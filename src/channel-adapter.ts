import type {
  ResolvedConfig,
  ZoomEvent,
  ZoomInboundMessage,
  ZoomOutboundMessage,
} from "./types.js";

type ChatPayload = {
  channelId?: unknown;
  sender?: {
    jid?: unknown;
    name?: unknown;
  };
  message?: unknown;
};

export class ChannelAdapter {
  parseInbound(event: ZoomEvent): ZoomInboundMessage | null {
    if (event.type !== "chat.message") {
      return null;
    }

    const payload = event.payload as ChatPayload;
    const channelId =
      typeof payload?.channelId === "string" ? payload.channelId : null;
    const senderId =
      typeof payload?.sender?.jid === "string" ? payload.sender.jid : null;
    const senderName =
      typeof payload?.sender?.name === "string" ? payload.sender.name : null;
    const text = typeof payload?.message === "string" ? payload.message : null;

    if (!channelId || !senderId || !senderName || !text) {
      return null;
    }

    return {
      type: "chat.message",
      channelId,
      senderId,
      senderName,
      text,
      timestamp: event.timestamp,
      raw: event.payload,
    };
  }

  formatOutbound(
    msg: ZoomOutboundMessage,
    config: ResolvedConfig
  ): { url: string; body: object; headers: Record<string, string> } {
    const body: Record<string, unknown> = {
      robot_jid: config.botJid,
      to_jid: msg.channelId,
      account_id: "me",
      content: {
        body: [{ type: "text", text: msg.text }],
      },
    };

    if (msg.replyToId) {
      body.reply_main_message_id = msg.replyToId;
    }

    return {
      url: "https://api.zoom.us/v2/im/chat/messages",
      body,
      headers: {
        "Content-Type": "application/json",
      },
    };
  }
}
