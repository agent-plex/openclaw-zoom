import {
  CONFIG_DEFAULTS,
  type ZoomPluginConfig,
  type ResolvedConfig,
} from "./types.js";

function parseNumber(
  pluginValue: number | undefined,
  envValue: string | undefined,
  fallback: number
): number {
  if (typeof pluginValue === "number") {
    return pluginValue;
  }
  if (envValue !== undefined) {
    const parsed = Number(envValue);
    if (!Number.isNaN(parsed)) {
      return parsed;
    }
  }
  return fallback;
}

function requireField(value: string | undefined, fieldName: string): string {
  if (!value) {
    throw new Error(`Missing required config: ${fieldName}`);
  }
  return value;
}

export function resolveConfig(
  pluginConfig: ZoomPluginConfig = {},
  env: Record<string, string | undefined> = process.env
): ResolvedConfig {
  const clientId = requireField(
    pluginConfig.clientId ?? env.ZOOM_CLIENT_ID,
    "clientId"
  );
  const clientSecret = requireField(
    pluginConfig.clientSecret ?? env.ZOOM_CLIENT_SECRET,
    "clientSecret"
  );
  const webhookSecret = requireField(
    pluginConfig.webhookSecret ?? env.ZOOM_WEBHOOK_SECRET,
    "webhookSecret"
  );
  const botJid = requireField(pluginConfig.botJid ?? env.ZOOM_BOT_JID, "botJid");

  const websocketUrl =
    pluginConfig.websocketUrl ??
    env.ZOOM_WEBSOCKET_URL ??
    CONFIG_DEFAULTS.websocketUrl;

  const reconnectBaseMs = parseNumber(
    pluginConfig.reconnectBaseMs,
    env.ZOOM_RECONNECT_BASE_MS,
    CONFIG_DEFAULTS.reconnectBaseMs
  );
  const reconnectMaxMs = parseNumber(
    pluginConfig.reconnectMaxMs,
    env.ZOOM_RECONNECT_MAX_MS,
    CONFIG_DEFAULTS.reconnectMaxMs
  );
  const heartbeatIntervalMs = parseNumber(
    pluginConfig.heartbeatIntervalMs,
    env.ZOOM_HEARTBEAT_INTERVAL_MS,
    CONFIG_DEFAULTS.heartbeatIntervalMs
  );

  return {
    clientId,
    clientSecret,
    webhookSecret,
    botJid,
    websocketUrl,
    reconnectBaseMs,
    reconnectMaxMs,
    heartbeatIntervalMs,
  };
}
