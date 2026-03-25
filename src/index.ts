import { resolveConfig } from "./config.js";
import { OAuthClient } from "./oauth.js";
import { WebSocketManager } from "./websocket-manager.js";
import { ChannelAdapter } from "./channel-adapter.js";
import type { ZoomInboundMessage } from "./types.js";

type OpenClawApi = {
  zoom?: Record<string, unknown>;
  fetch?: typeof fetch;
  onMessage?: (message: ZoomInboundMessage) => void;
};

let apiRef: OpenClawApi | null = null;
let oauth: OAuthClient | null = null;
let ws: WebSocketManager | null = null;
let adapter: ChannelAdapter | null = null;
let wsEventHandler: ((event: unknown) => void) | null = null;

const plugin = {
  id: "zoom" as const,
  kind: "channel" as const,
  channels: ["zoom"] as const,
  init(api: OpenClawApi): void {
    const config = resolveConfig((api.zoom ?? {}) as Record<string, unknown>);

    apiRef = api;
    oauth = new OAuthClient(
      config.clientId,
      config.clientSecret,
      api.fetch ?? fetch
    );
    ws = new WebSocketManager({
      url: config.websocketUrl,
      getToken: () => {
        if (!oauth) {
          throw new Error("OAuth client not initialized");
        }
        return oauth.getToken();
      },
      reconnectBaseMs: config.reconnectBaseMs,
      reconnectMaxMs: config.reconnectMaxMs,
      heartbeatIntervalMs: config.heartbeatIntervalMs,
    });
    adapter = new ChannelAdapter();
  },
  async start(): Promise<void> {
    if (!ws || !adapter || !apiRef) {
      throw new Error("Plugin not initialized");
    }

    if (!wsEventHandler) {
      wsEventHandler = (event: unknown) => {
        const parsed = adapter?.parseInbound(event as never);
        if (parsed) {
          apiRef?.onMessage?.(parsed);
        }
      };
      ws.on("event", wsEventHandler);
    }

    await ws.connect();
  },
  async stop(): Promise<void> {
    if (wsEventHandler && ws) {
      ws.off("event", wsEventHandler);
      wsEventHandler = null;
    }
    ws?.disconnect();
  },
};

export default plugin;
