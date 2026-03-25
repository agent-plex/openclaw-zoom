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
  websocketUrl: "wss://ws.zoom.us/ws",
  reconnectBaseMs: 1000,
  reconnectMaxMs: 30000,
  heartbeatIntervalMs: 30000,
} as const;

// === Message Types ===

export interface ZoomInboundMessage {
  type: "chat.message";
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
  | "meeting.started"
  | "meeting.ended"
  | "participant.joined"
  | "participant.left"
  | "chat.message";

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

export type WSState =
  | "disconnected"
  | "connecting"
  | "connected"
  | "reconnecting";

export interface WSManagerOptions {
  url: string;
  getToken: () => Promise<string>;
  reconnectBaseMs: number;
  reconnectMaxMs: number;
  heartbeatIntervalMs: number;
}
