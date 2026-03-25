# OpenClaw Zoom Plugin — Implementation Spec

## Purpose
An OpenClaw channel plugin that connects Zoom (chat messages, meeting events) to the OpenClaw messaging layer via WebSocket and REST API.

## Dependencies
```bash
npm install typescript vitest @types/node ws
npm install -D @types/ws
```

## Build
```bash
npx tsc --noEmit
npm test
```

## tsconfig.json
```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "lib": ["ES2022"],
    "strict": true,
    "declaration": true,
    "rootDir": ".",
    "outDir": "dist",
    "esModuleInterop": true,
    "forceConsistentCasingInFileNames": true,
    "skipLibCheck": true
  },
  "include": ["src"],
  "exclude": ["test", "dist", "node_modules"]
}
```

## package.json scripts
```json
{
  "test": "vitest run",
  "build": "tsc",
  "typecheck": "tsc --noEmit"
}
```

---

## File List

### src/types.ts
All shared types and interfaces.

```typescript
// === Config Types ===

export interface ZoomPluginConfig {
  clientId?: string;
  clientSecret?: string;
  webhookSecret?: string;
  botJid?: string;
  websocketUrl?: string;
  reconnectBaseMs?: number;
  reconnectMaxMs?: number;
  heartbeatIntervalMs?: number;
}

export interface ResolvedConfig {
  clientId: string;
  clientSecret: string;
  webhookSecret: string;
  botJid: string;
  websocketUrl: string;
  reconnectBaseMs: number;
  reconnectMaxMs: number;
  heartbeatIntervalMs: number;
}

export const CONFIG_DEFAULTS = {
  websocketUrl: 'wss://ws.zoom.us/ws',
  reconnectBaseMs: 1000,
  reconnectMaxMs: 30000,
  heartbeatIntervalMs: 30000,
} as const;

// === Message Types ===

export interface ZoomInboundMessage {
  type: 'chat.message';
  channelId: string;
  senderId: string;
  senderName: string;
  text: string;
  timestamp: string;
  raw: unknown;
}

export interface ZoomOutboundMessage {
  channelId: string;
  text: string;
  replyToId?: string;
}

// === Event Types ===

export type ZoomEventType =
  | 'meeting.started'
  | 'meeting.ended'
  | 'participant.joined'
  | 'participant.left'
  | 'chat.message';

export interface ZoomEvent {
  type: ZoomEventType;
  payload: unknown;
  timestamp: string;
}

// === OAuth Types ===

export interface OAuthTokenResponse {
  access_token: string;
  token_type: string;
  expires_in: number;
  scope: string;
}

export interface TokenState {
  accessToken: string;
  expiresAt: number;
}

// === WebSocket Types ===

export type WSState = 'disconnected' | 'connecting' | 'connected' | 'reconnecting';

export interface WSManagerOptions {
  url: string;
  getToken: () => Promise<string>;
  reconnectBaseMs: number;
  reconnectMaxMs: number;
  heartbeatIntervalMs: number;
}
```

### src/config.ts
Config resolution: plugin config → env vars → defaults.

```typescript
import { CONFIG_DEFAULTS, type ZoomPluginConfig, type ResolvedConfig } from './types.js';

/**
 * Resolve config from plugin config object, environment variables, and defaults.
 * Priority: pluginConfig > env vars > defaults.
 * Throws if any required field is missing after resolution.
 *
 * Required fields: clientId, clientSecret, webhookSecret, botJid
 * Optional fields (have defaults): websocketUrl, reconnectBaseMs, reconnectMaxMs, heartbeatIntervalMs
 */
export function resolveConfig(
  pluginConfig: ZoomPluginConfig = {},
  env: Record<string, string | undefined> = process.env
): ResolvedConfig {
  // Implementation:
  // 1. For each field, check pluginConfig first, then env var, then default
  // 2. For required fields (clientId, clientSecret, webhookSecret, botJid): throw Error("Missing required config: <FIELD_NAME>") if not found
  // 3. Env var names: ZOOM_CLIENT_ID, ZOOM_CLIENT_SECRET, ZOOM_WEBHOOK_SECRET, ZOOM_BOT_JID
  // 4. For optional numeric fields: parse env var as number, fall back to CONFIG_DEFAULTS
  // 5. Return a complete ResolvedConfig
}
```

### src/oauth.ts
OAuth2 client credentials flow for Zoom Server-to-Server app.

```typescript
import type { TokenState, OAuthTokenResponse } from './types.js';

/**
 * Manages OAuth2 tokens for Zoom API access.
 * Uses client_credentials grant with Basic auth.
 * Token URL: https://zoom.us/oauth/token
 * Auto-refreshes 60 seconds before expiry.
 *
 * Constructor takes: clientId, clientSecret, fetchFn (optional, defaults to global fetch)
 * 
 * Methods:
 *   getToken(): Promise<string> — returns valid access token, refreshes if needed
 *   invalidate(): void — clears cached token, forces refresh on next call
 *
 * Implementation details:
 *   - POST to https://zoom.us/oauth/token with grant_type=account_credentials&account_id=me
 *   - Authorization header: Basic base64(clientId:clientSecret)
 *   - Content-Type: application/x-www-form-urlencoded
 *   - Cache token, refresh when Date.now() >= expiresAt - 60000
 *   - If fetch fails or returns non-ok, throw Error("OAuth token request failed: <status>")
 */
export class OAuthClient {
  private token: TokenState | null = null;
  
  constructor(
    private clientId: string,
    private clientSecret: string,
    private fetchFn: typeof fetch = fetch
  ) {}

  async getToken(): Promise<string> { /* implement */ }
  invalidate(): void { /* implement */ }
}
```

### src/websocket-manager.ts
WebSocket connection with reconnect and heartbeat.

```typescript
import { EventEmitter } from 'node:events';
import type { WSState, WSManagerOptions, ZoomEvent, ZoomEventType } from './types.js';

/**
 * Manages a WebSocket connection to Zoom's event stream.
 * 
 * Features:
 *   - Exponential backoff reconnect (base * 2^attempt, capped at max)
 *   - Heartbeat ping every heartbeatIntervalMs; if no pong within 10s, reconnect
 *   - Emits typed events: 'event' (ZoomEvent), 'connected', 'disconnected', 'error'
 *   - connect() initiates connection, disconnect() cleanly closes
 *
 * Constructor takes WSManagerOptions + optional WebSocket constructor (for testing).
 * Default WebSocket: import('ws').WebSocket
 *
 * Events emitted:
 *   'event': (event: ZoomEvent) — parsed Zoom event from WS message
 *   'connected': () — WebSocket opened and authenticated
 *   'disconnected': () — WebSocket closed (before reconnect)
 *   'error': (error: Error) — connection or parse error
 *
 * Methods:
 *   connect(): Promise<void> — start connection loop
 *   disconnect(): void — stop reconnecting and close socket
 *   getState(): WSState — current connection state
 *
 * Implementation:
 *   - On open: send JSON { type: 'auth', token: await getToken() }
 *   - On message: parse JSON, if type matches ZoomEventType emit 'event', otherwise ignore
 *   - On close/error: if not manually disconnected, schedule reconnect
 *   - Reconnect delay: min(reconnectBaseMs * 2^attempt, reconnectMaxMs) with jitter (±20%)
 *   - Reset attempt counter on successful connection
 *   - Heartbeat: setInterval sending { type: 'ping' }, expect { type: 'pong' } within 10s
 */
export class WebSocketManager extends EventEmitter {
  private state: WSState = 'disconnected';
  // implement
}
```

### src/channel-adapter.ts
Bridges Zoom events to OpenClaw message format.

```typescript
import type { ZoomEvent, ZoomInboundMessage, ZoomOutboundMessage, ResolvedConfig } from './types.js';

/**
 * Converts between Zoom API formats and OpenClaw message formats.
 *
 * Methods:
 *   parseInbound(event: ZoomEvent): ZoomInboundMessage | null
 *     - Only handles type === 'chat.message'
 *     - Extracts: channelId from payload.channelId, senderId from payload.sender.jid,
 *       senderName from payload.sender.name, text from payload.message, 
 *       timestamp from event.timestamp, raw = event.payload
 *     - Returns null for non-chat events or malformed payloads
 *
 *   formatOutbound(msg: ZoomOutboundMessage, config: ResolvedConfig): { url: string; body: object; headers: Record<string, string> }
 *     - URL: https://api.zoom.us/v2/im/chat/messages
 *     - Body: { robot_jid: config.botJid, to_jid: msg.channelId, account_id: 'me', content: { body: [{ type: 'text', text: msg.text }] } }
 *     - If msg.replyToId: add reply_main_message_id to body
 *     - Headers: Content-Type application/json (auth added separately)
 */
export class ChannelAdapter {
  // implement
}
```

### src/index.ts
OpenClaw plugin entry point.

```typescript
import { resolveConfig } from './config.js';
import { OAuthClient } from './oauth.js';
import { WebSocketManager } from './websocket-manager.js';
import { ChannelAdapter } from './channel-adapter.js';
import type { ResolvedConfig } from './types.js';

/**
 * OpenClaw plugin contract. Must export:
 *   id: 'zoom'
 *   kind: 'channel'
 *   channels: ['zoom']
 *   init(api: object): void — resolve config from api.zoom, create OAuth + WS + adapter
 *   start(): Promise<void> — connect WebSocket, wire event→message pipeline
 *   stop(): Promise<void> — disconnect WebSocket, cleanup
 *
 * init() behavior:
 *   1. Call resolveConfig(api.zoom) — this may throw if config missing
 *   2. Create OAuthClient(config.clientId, config.clientSecret, api.fetch || fetch)
 *   3. Create WebSocketManager({ url: config.websocketUrl, getToken: () => oauth.getToken(), ...config })
 *   4. Create ChannelAdapter()
 *   5. Store all on module-level variables
 *
 * start() behavior:
 *   1. Call ws.connect()
 *   2. Listen for ws 'event' → adapter.parseInbound() → if non-null, call api.onMessage(msg)
 *
 * stop() behavior:
 *   1. Call ws.disconnect()
 */
const plugin = {
  id: 'zoom' as const,
  kind: 'channel' as const,
  channels: ['zoom'] as const,
  init(api: any): void { /* implement */ },
  async start(): Promise<void> { /* implement */ },
  async stop(): Promise<void> { /* implement */ },
};

export default plugin;
```

### src/setup-entry.ts
Alternative entry for plugin setup.

```typescript
import { resolveConfig } from './config.js';
import type { ResolvedConfig } from './types.js';

/**
 * Default export: function that receives api object, resolves config, returns config.
 * Throws if required config is missing.
 * This is the plugin setup hook — OpenClaw calls it during registration.
 */
export default function setupEntry(api: any): ResolvedConfig {
  return resolveConfig(api.zoom);
}
```

---

## Test Requirements

All tests use vitest. Import { describe, it, expect, vi } from 'vitest'.

### test/config.test.ts
1. "resolves config from plugin config object" — pass full config, verify all fields
2. "resolves config from env vars" — set env vars, pass empty config, verify resolution
3. "plugin config takes priority over env vars" — pass both, verify plugin wins
4. "throws on missing clientId" — pass config without clientId, expect Error containing "clientId"
5. "throws on missing clientSecret" — same pattern
6. "throws on missing webhookSecret" — same pattern
7. "throws on missing botJid" — same pattern
8. "uses defaults for optional fields" — pass only required fields, verify defaults match CONFIG_DEFAULTS

### test/oauth.test.ts
1. "fetches token on first call" — mock fetch returning { access_token: 'tok', expires_in: 3600 }, verify getToken() returns 'tok'
2. "caches token on subsequent calls" — call twice, verify fetch called once
3. "refreshes expired token" — set expiresAt to past, call getToken, verify fetch called again
4. "throws on failed request" — mock fetch returning { ok: false, status: 401 }, expect Error
5. "invalidate forces refresh" — get token, invalidate, get again, verify 2 fetch calls

### test/websocket-manager.test.ts
1. "connects and emits connected" — mock WebSocket, trigger onopen, verify 'connected' event emitted
2. "emits event for chat.message" — send WS message with type 'chat.message', verify 'event' emitted with parsed ZoomEvent
3. "reconnects on close" — trigger onclose, verify new WebSocket created after delay
4. "disconnect prevents reconnect" — call disconnect(), trigger onclose, verify no new WebSocket
5. "sends auth on connect" — verify first WS message is { type: 'auth', token: 'test-token' }

### test/channel-adapter.test.ts
1. "parses chat.message event" — pass valid event, verify ZoomInboundMessage fields
2. "returns null for meeting events" — pass meeting.started event, verify null returned
3. "returns null for malformed payload" — pass event with missing fields, verify null
4. "formats outbound message" — verify URL, body structure, headers
5. "includes reply_main_message_id when replyToId set" — verify field present

### test/plugin-contract.test.ts
1. "exports correct plugin shape" — verify id, kind, channels, init/start/stop types
2. "init resolves config from api.zoom" — pass api with all 4 required fields (clientId: 'test-id', clientSecret: 'test-secret', webhookSecret: 'test-wh', botJid: 'bot@xmpp.zoom.us'), verify no throw
3. "init throws on missing config" — pass empty api.zoom, expect Error
4. "start/stop lifecycle" — mock fetch + WebSocket, call init→start→stop, verify WebSocket created and closed

**CRITICAL: Every test that calls init() or setupEntry() MUST pass all 4 required config fields: clientId, clientSecret, webhookSecret, botJid. Tests WILL fail if any are missing.**

---

## README.md

Include:
- Project title and 1-line description
- Installation (npm install)
- Configuration (table of env vars: ZOOM_CLIENT_ID, ZOOM_CLIENT_SECRET, ZOOM_WEBHOOK_SECRET, ZOOM_BOT_JID)
- Usage (add to OpenClaw config)
- Architecture (brief: config → oauth → websocket → channel adapter → OpenClaw)
- Development (npm test, npm run build)
