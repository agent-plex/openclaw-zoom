import { describe, it, expect } from 'vitest';
import { ChannelAdapter } from '../src/channel-adapter.js';
import type { ZoomEvent, ZoomOutboundMessage, ResolvedConfig } from '../src/types.js';

describe('channel-adapter.ts', () => {
  const adapter = new ChannelAdapter();

  it('parses chat.message event', () => {
    const event: ZoomEvent = {
      type: 'chat.message',
      payload: {
        channelId: 'ch123',
        sender: {
          jid: 'user@zoom.us',
          name: 'Test User',
        },
        message: 'Hello world',
      },
      timestamp: '2026-03-24T12:00:00Z',
    };

    const result = adapter.parseInbound(event);

    expect(result).toEqual({
      type: 'chat.message',
      channelId: 'ch123',
      senderId: 'user@zoom.us',
      senderName: 'Test User',
      text: 'Hello world',
      timestamp: '2026-03-24T12:00:00Z',
      raw: event.payload,
    });
  });

  it('returns null for meeting events', () => {
    const event: ZoomEvent = {
      type: 'meeting.started',
      payload: {
        meetingId: 'mtg123',
        hostId: 'host@zoom.us',
      },
      timestamp: '2026-03-24T12:00:00Z',
    };

    const result = adapter.parseInbound(event);

    expect(result).toBeNull();
  });

  it('returns null for malformed payload', () => {
    const event: ZoomEvent = {
      type: 'chat.message',
      payload: {
        // Missing required fields
        channelId: 'ch123',
      },
      timestamp: '2026-03-24T12:00:00Z',
    };

    const result = adapter.parseInbound(event);

    expect(result).toBeNull();
  });

  it('formats outbound message', () => {
    const msg: ZoomOutboundMessage = {
      channelId: 'ch123',
      text: 'Hello from OpenClaw',
    };

    const config: ResolvedConfig = {
      clientId: 'test-id',
      clientSecret: 'test-secret',
      webhookSecret: 'test-webhook',
      botJid: 'bot@xmpp.zoom.us',
      websocketUrl: 'wss://ws.zoom.us/ws',
      reconnectBaseMs: 1000,
      reconnectMaxMs: 30000,
      heartbeatIntervalMs: 30000,
    };

    const result = adapter.formatOutbound(msg, config);

    expect(result.url).toBe('https://api.zoom.us/v2/im/chat/messages');
    expect(result.headers).toEqual({
      'Content-Type': 'application/json',
    });
    expect(result.body).toEqual({
      robot_jid: 'bot@xmpp.zoom.us',
      to_jid: 'ch123',
      account_id: 'me',
      content: {
        body: [{ type: 'text', text: 'Hello from OpenClaw' }],
      },
    });
  });

  it('includes reply_main_message_id when replyToId set', () => {
    const msg: ZoomOutboundMessage = {
      channelId: 'ch123',
      text: 'Reply message',
      replyToId: 'msg456',
    };

    const config: ResolvedConfig = {
      clientId: 'test-id',
      clientSecret: 'test-secret',
      webhookSecret: 'test-webhook',
      botJid: 'bot@xmpp.zoom.us',
      websocketUrl: 'wss://ws.zoom.us/ws',
      reconnectBaseMs: 1000,
      reconnectMaxMs: 30000,
      heartbeatIntervalMs: 30000,
    };

    const result = adapter.formatOutbound(msg, config);

    expect(result.body).toHaveProperty('reply_main_message_id', 'msg456');
  });
});
