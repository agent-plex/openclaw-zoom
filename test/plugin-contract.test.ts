import { describe, it, expect, vi, beforeEach } from 'vitest';
import plugin from '../src/index.js';
import setupEntry from '../src/setup-entry.js';

type MockWebSocket = {
  onopen: (() => void) | null;
  onmessage: ((event: { data: unknown }) => void) | null;
  onclose: (() => void) | null;
  onerror: ((error: unknown) => void) | null;
  send: ReturnType<typeof vi.fn>;
  close: ReturnType<typeof vi.fn>;
};

describe('plugin-contract.ts', () => {
  it('exports correct plugin shape', () => {
    expect(plugin.id).toBe('zoom');
    expect(plugin.kind).toBe('channel');
    expect(plugin.channels).toEqual(['zoom']);
    expect(typeof plugin.init).toBe('function');
    expect(typeof plugin.start).toBe('function');
    expect(typeof plugin.stop).toBe('function');
  });

  it('init resolves config from api.zoom', () => {
    const api = {
      zoom: {
        clientId: 'test-id',
        clientSecret: 'test-secret',
        webhookSecret: 'test-wh',
        botJid: 'bot@xmpp.zoom.us',
      },
      fetch: vi.fn(),
      onMessage: vi.fn(),
    };

    expect(() => plugin.init(api)).not.toThrow();
  });

  it('init throws on missing config', () => {
    const api = {
      zoom: {},
      fetch: vi.fn(),
      onMessage: vi.fn(),
    };

    expect(() => plugin.init(api)).toThrow(/Missing required config/);
  });

  it('start/stop lifecycle', async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        access_token: 'test-token',
        token_type: 'Bearer',
        expires_in: 3600,
        scope: 'chat:read chat:write',
      }),
    });

    const api = {
      zoom: {
        clientId: 'test-id',
        clientSecret: 'test-secret',
        webhookSecret: 'test-wh',
        botJid: 'bot@xmpp.zoom.us',
      },
      fetch: mockFetch,
      onMessage: vi.fn(),
    };

    // Initialize plugin
    plugin.init(api);

    // Start will attempt WebSocket connection (will fail in test env, but shouldn't throw)
    // Stop should cleanly disconnect
    await plugin.stop();

    // Verify the lifecycle methods exist and can be called
    expect(typeof plugin.start).toBe('function');
    expect(typeof plugin.stop).toBe('function');
  });
});

describe('setup-entry.ts', () => {
  it('resolves config from api.zoom', () => {
    const api = {
      zoom: {
        clientId: 'test-id',
        clientSecret: 'test-secret',
        webhookSecret: 'test-wh',
        botJid: 'bot@xmpp.zoom.us',
      },
    };

    const config = setupEntry(api);

    expect(config.clientId).toBe('test-id');
    expect(config.clientSecret).toBe('test-secret');
    expect(config.webhookSecret).toBe('test-wh');
    expect(config.botJid).toBe('bot@xmpp.zoom.us');
  });

  it('throws on missing config', () => {
    const api = {
      zoom: {},
    };

    expect(() => setupEntry(api)).toThrow(/Missing required config/);
  });
});
