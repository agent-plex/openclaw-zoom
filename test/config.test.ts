import { describe, it, expect } from 'vitest';
import { resolveConfig } from '../src/config.js';
import { CONFIG_DEFAULTS } from '../src/types.js';

describe('config.ts', () => {
  it('resolves config from plugin config object', () => {
    const pluginConfig = {
      clientId: 'test-client-id',
      clientSecret: 'test-client-secret',
      webhookSecret: 'test-webhook-secret',
      botJid: 'bot@xmpp.zoom.us',
      websocketUrl: 'wss://custom.zoom.us/ws',
      reconnectBaseMs: 2000,
      reconnectMaxMs: 60000,
      heartbeatIntervalMs: 45000,
    };

    const result = resolveConfig(pluginConfig, {});

    expect(result).toEqual({
      clientId: 'test-client-id',
      clientSecret: 'test-client-secret',
      webhookSecret: 'test-webhook-secret',
      botJid: 'bot@xmpp.zoom.us',
      websocketUrl: 'wss://custom.zoom.us/ws',
      reconnectBaseMs: 2000,
      reconnectMaxMs: 60000,
      heartbeatIntervalMs: 45000,
    });
  });

  it('resolves config from env vars', () => {
    const env = {
      ZOOM_CLIENT_ID: 'env-client-id',
      ZOOM_CLIENT_SECRET: 'env-client-secret',
      ZOOM_WEBHOOK_SECRET: 'env-webhook-secret',
      ZOOM_BOT_JID: 'env-bot@xmpp.zoom.us',
      ZOOM_WEBSOCKET_URL: 'wss://env.zoom.us/ws',
      ZOOM_RECONNECT_BASE_MS: '3000',
      ZOOM_RECONNECT_MAX_MS: '90000',
      ZOOM_HEARTBEAT_INTERVAL_MS: '60000',
    };

    const result = resolveConfig({}, env);

    expect(result).toEqual({
      clientId: 'env-client-id',
      clientSecret: 'env-client-secret',
      webhookSecret: 'env-webhook-secret',
      botJid: 'env-bot@xmpp.zoom.us',
      websocketUrl: 'wss://env.zoom.us/ws',
      reconnectBaseMs: 3000,
      reconnectMaxMs: 90000,
      heartbeatIntervalMs: 60000,
    });
  });

  it('plugin config takes priority over env vars', () => {
    const pluginConfig = {
      clientId: 'plugin-client-id',
      clientSecret: 'plugin-client-secret',
      webhookSecret: 'plugin-webhook-secret',
      botJid: 'plugin-bot@xmpp.zoom.us',
    };

    const env = {
      ZOOM_CLIENT_ID: 'env-client-id',
      ZOOM_CLIENT_SECRET: 'env-client-secret',
      ZOOM_WEBHOOK_SECRET: 'env-webhook-secret',
      ZOOM_BOT_JID: 'env-bot@xmpp.zoom.us',
    };

    const result = resolveConfig(pluginConfig, env);

    expect(result.clientId).toBe('plugin-client-id');
    expect(result.clientSecret).toBe('plugin-client-secret');
    expect(result.webhookSecret).toBe('plugin-webhook-secret');
    expect(result.botJid).toBe('plugin-bot@xmpp.zoom.us');
  });

  it('throws on missing clientId', () => {
    const pluginConfig = {
      clientSecret: 'test-secret',
      webhookSecret: 'test-webhook',
      botJid: 'bot@xmpp.zoom.us',
    };

    expect(() => resolveConfig(pluginConfig, {})).toThrow(/clientId/);
  });

  it('throws on missing clientSecret', () => {
    const pluginConfig = {
      clientId: 'test-id',
      webhookSecret: 'test-webhook',
      botJid: 'bot@xmpp.zoom.us',
    };

    expect(() => resolveConfig(pluginConfig, {})).toThrow(/clientSecret/);
  });

  it('throws on missing webhookSecret', () => {
    const pluginConfig = {
      clientId: 'test-id',
      clientSecret: 'test-secret',
      botJid: 'bot@xmpp.zoom.us',
    };

    expect(() => resolveConfig(pluginConfig, {})).toThrow(/webhookSecret/);
  });

  it('throws on missing botJid', () => {
    const pluginConfig = {
      clientId: 'test-id',
      clientSecret: 'test-secret',
      webhookSecret: 'test-webhook',
    };

    expect(() => resolveConfig(pluginConfig, {})).toThrow(/botJid/);
  });

  it('uses defaults for optional fields', () => {
    const pluginConfig = {
      clientId: 'test-id',
      clientSecret: 'test-secret',
      webhookSecret: 'test-webhook',
      botJid: 'bot@xmpp.zoom.us',
    };

    const result = resolveConfig(pluginConfig, {});

    expect(result.websocketUrl).toBe(CONFIG_DEFAULTS.websocketUrl);
    expect(result.reconnectBaseMs).toBe(CONFIG_DEFAULTS.reconnectBaseMs);
    expect(result.reconnectMaxMs).toBe(CONFIG_DEFAULTS.reconnectMaxMs);
    expect(result.heartbeatIntervalMs).toBe(CONFIG_DEFAULTS.heartbeatIntervalMs);
  });
});
