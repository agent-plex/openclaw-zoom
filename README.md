# OpenClaw Zoom Plugin

An OpenClaw channel plugin that connects Zoom (chat messages, meeting events) to the OpenClaw messaging layer via WebSocket and REST API.

## Installation

```bash
npm install
```

## Configuration

The plugin requires four configuration fields. These can be provided via the OpenClaw config object or environment variables:

| Environment Variable | Config Key | Required | Description |
|---------------------|------------|----------|-------------|
| `ZOOM_CLIENT_ID` | `clientId` | ✅ | OAuth2 Client ID from Zoom Server-to-Server app |
| `ZOOM_CLIENT_SECRET` | `clientSecret` | ✅ | OAuth2 Client Secret from Zoom Server-to-Server app |
| `ZOOM_WEBHOOK_SECRET` | `webhookSecret` | ✅ | Webhook verification secret from Zoom app |
| `ZOOM_BOT_JID` | `botJid` | ✅ | Bot's Jabber ID (e.g., `bot@xmpp.zoom.us`) |
| `ZOOM_WEBSOCKET_URL` | `websocketUrl` | ❌ | WebSocket endpoint (default: `wss://ws.zoom.us/ws`) |
| `ZOOM_RECONNECT_BASE_MS` | `reconnectBaseMs` | ❌ | Base reconnect delay in ms (default: `1000`) |
| `ZOOM_RECONNECT_MAX_MS` | `reconnectMaxMs` | ❌ | Max reconnect delay in ms (default: `30000`) |
| `ZOOM_HEARTBEAT_INTERVAL_MS` | `heartbeatIntervalMs` | ❌ | Heartbeat interval in ms (default: `30000`) |

**Priority:** Plugin config object > Environment variables > Defaults

## Usage

Add the plugin to your OpenClaw configuration:

```javascript
{
  plugins: {
    zoom: {
      clientId: 'your-client-id',
      clientSecret: 'your-client-secret',
      webhookSecret: 'your-webhook-secret',
      botJid: 'your-bot@xmpp.zoom.us'
    }
  }
}
```

Or use environment variables:

```bash
export ZOOM_CLIENT_ID="your-client-id"
export ZOOM_CLIENT_SECRET="your-client-secret"
export ZOOM_WEBHOOK_SECRET="your-webhook-secret"
export ZOOM_BOT_JID="your-bot@xmpp.zoom.us"
```

## Architecture

The plugin follows a layered architecture:

```
┌─────────────────────────────────────────┐
│          OpenClaw Core                  │
└─────────────────┬───────────────────────┘
                  │
┌─────────────────▼───────────────────────┐
│       Plugin Entry (index.ts)           │
│   • Lifecycle management (init/start)   │
│   • Wires components together           │
└─────┬───────────────────────────┬───────┘
      │                           │
┌─────▼──────────┐       ┌────────▼────────┐
│ Channel Adapter│       │ WebSocket Mgr   │
│ • Parse events │       │ • Auto-reconnect│
│ • Format msgs  │       │ • Heartbeat     │
└────────────────┘       └────────┬────────┘
                                  │
                         ┌────────▼────────┐
                         │   OAuth Client  │
                         │ • Token refresh │
                         │ • Credentials   │
                         └─────────────────┘
                                  │
                         ┌────────▼────────┐
                         │   Config        │
                         │ • Env resolution│
                         │ • Validation    │
                         └─────────────────┘
```

**Flow:**
1. **Config** — Resolves configuration from plugin config → env vars → defaults
2. **OAuth** — Manages OAuth2 token lifecycle with automatic refresh
3. **WebSocket** — Maintains persistent connection to Zoom event stream
4. **Channel Adapter** — Converts between Zoom API formats and OpenClaw message formats
5. **Plugin Entry** — Coordinates all components and exposes OpenClaw plugin contract

## Development

### Type Check

```bash
npm run typecheck
```

### Run Tests

```bash
npm test
```

### Build

```bash
npm run build
```

## Features

- ✅ OAuth2 client credentials flow with automatic token refresh
- ✅ WebSocket connection with exponential backoff reconnect
- ✅ Heartbeat monitoring with automatic recovery
- ✅ Event stream parsing for chat messages and meeting events
- ✅ Bidirectional message formatting (Zoom ↔ OpenClaw)
- ✅ Comprehensive test coverage with vitest

## License

MIT
