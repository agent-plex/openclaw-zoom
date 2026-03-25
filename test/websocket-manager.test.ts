import { describe, it, expect, vi, beforeEach } from 'vitest';
import { WebSocketManager } from '../src/websocket-manager.js';
import type { WSManagerOptions, ZoomEvent } from '../src/types.js';

type MockWebSocket = {
  onopen: (() => void) | null;
  onmessage: ((event: { data: unknown }) => void) | null;
  onclose: (() => void) | null;
  onerror: ((error: unknown) => void) | null;
  send: ReturnType<typeof vi.fn>;
  close: ReturnType<typeof vi.fn>;
};

describe('websocket-manager.ts', () => {
  let mockWS: MockWebSocket;
  let WSConstructor: any;
  let getTokenFn: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    mockWS = {
      onopen: null,
      onmessage: null,
      onclose: null,
      onerror: null,
      send: vi.fn(),
      close: vi.fn(),
    };

    WSConstructor = vi.fn(function(this: any) {
      return mockWS;
    });
    getTokenFn = vi.fn().mockResolvedValue('test-token');
  });

  it('connects and emits connected', async () => {
    const options: WSManagerOptions = {
      url: 'wss://test.zoom.us/ws',
      getToken: getTokenFn,
      reconnectBaseMs: 1000,
      reconnectMaxMs: 30000,
      heartbeatIntervalMs: 30000,
    };

    const manager = new WebSocketManager(options, WSConstructor as any);

    const connectedPromise = new Promise<void>(resolve => {
      manager.on('connected', resolve);
    });

    await manager.connect();

    // Trigger onopen
    if (mockWS.onopen) {
      await mockWS.onopen();
    }

    await connectedPromise;

    expect(manager.getState()).toBe('connected');
  });

  it('emits event for chat.message', async () => {
    const options: WSManagerOptions = {
      url: 'wss://test.zoom.us/ws',
      getToken: getTokenFn,
      reconnectBaseMs: 1000,
      reconnectMaxMs: 30000,
      heartbeatIntervalMs: 30000,
    };

    const manager = new WebSocketManager(options, WSConstructor as any);

    const eventPromise = new Promise<ZoomEvent>(resolve => {
      manager.on('event', resolve);
    });

    await manager.connect();

    // Trigger onopen
    if (mockWS.onopen) {
      await mockWS.onopen();
    }

    // Send a chat message
    const chatMessage = {
      type: 'chat.message',
      payload: {
        channelId: 'ch123',
        sender: { jid: 'user@zoom.us', name: 'Test User' },
        message: 'Hello',
      },
      timestamp: '2026-03-24T12:00:00Z',
    };

    if (mockWS.onmessage) {
      mockWS.onmessage({ data: JSON.stringify(chatMessage) });
    }

    const event = await eventPromise;

    expect(event.type).toBe('chat.message');
    expect(event.timestamp).toBe('2026-03-24T12:00:00Z');
  });

  it('reconnects on close', async () => {
    vi.useFakeTimers();

    const options: WSManagerOptions = {
      url: 'wss://test.zoom.us/ws',
      getToken: getTokenFn,
      reconnectBaseMs: 1000,
      reconnectMaxMs: 30000,
      heartbeatIntervalMs: 30000,
    };

    const manager = new WebSocketManager(options, WSConstructor as any);

    await manager.connect();

    // Trigger onopen
    if (mockWS.onopen) {
      await mockWS.onopen();
    }

    expect(WSConstructor).toHaveBeenCalledTimes(1);

    // Trigger close
    if (mockWS.onclose) {
      mockWS.onclose();
    }

    expect(manager.getState()).toBe('reconnecting');

    // Fast-forward past reconnect delay
    await vi.advanceTimersByTimeAsync(2000);

    // Should create a new WebSocket
    expect(WSConstructor).toHaveBeenCalledTimes(2);

    vi.useRealTimers();
  });

  it('disconnect prevents reconnect', async () => {
    vi.useFakeTimers();

    const options: WSManagerOptions = {
      url: 'wss://test.zoom.us/ws',
      getToken: getTokenFn,
      reconnectBaseMs: 1000,
      reconnectMaxMs: 30000,
      heartbeatIntervalMs: 30000,
    };

    const manager = new WebSocketManager(options, WSConstructor as any);

    await manager.connect();

    // Trigger onopen
    if (mockWS.onopen) {
      await mockWS.onopen();
    }

    expect(WSConstructor).toHaveBeenCalledTimes(1);

    // Disconnect
    manager.disconnect();

    // Trigger close
    if (mockWS.onclose) {
      mockWS.onclose();
    }

    expect(manager.getState()).toBe('disconnected');

    // Fast-forward past reconnect delay
    await vi.advanceTimersByTimeAsync(2000);

    // Should NOT create a new WebSocket
    expect(WSConstructor).toHaveBeenCalledTimes(1);

    vi.useRealTimers();
  });

  it('sends auth on connect', async () => {
    const options: WSManagerOptions = {
      url: 'wss://test.zoom.us/ws',
      getToken: getTokenFn,
      reconnectBaseMs: 1000,
      reconnectMaxMs: 30000,
      heartbeatIntervalMs: 30000,
    };

    const manager = new WebSocketManager(options, WSConstructor as any);

    await manager.connect();

    // Trigger onopen
    if (mockWS.onopen) {
      await mockWS.onopen();
    }

    expect(mockWS.send).toHaveBeenCalledWith(
      JSON.stringify({ type: 'auth', token: 'test-token' })
    );
    expect(getTokenFn).toHaveBeenCalledTimes(1);
  });
});
