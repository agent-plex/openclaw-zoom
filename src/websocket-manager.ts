import { EventEmitter } from "node:events";
import { WebSocket } from "ws";
import type {
  WSManagerOptions,
  WSState,
  ZoomEvent,
  ZoomEventType,
} from "./types.js";

type WSLike = {
  onopen: (() => void) | null;
  onmessage: ((event: { data: unknown }) => void) | null;
  onclose: (() => void) | null;
  onerror: ((error: unknown) => void) | null;
  send(data: string): void;
  close(): void;
};

type WSConstructor = new (url: string) => WSLike;

const EVENT_TYPES: Set<ZoomEventType> = new Set([
  "meeting.started",
  "meeting.ended",
  "participant.joined",
  "participant.left",
  "chat.message",
]);

export class WebSocketManager extends EventEmitter {
  private state: WSState = "disconnected";
  private socket: WSLike | null = null;
  private reconnectAttempt = 0;
  private reconnectTimer: NodeJS.Timeout | null = null;
  private heartbeatTimer: NodeJS.Timeout | null = null;
  private pongTimeout: NodeJS.Timeout | null = null;
  private shouldReconnect = true;

  constructor(
    private options: WSManagerOptions,
    private WSImpl: WSConstructor = WebSocket as unknown as WSConstructor
  ) {
    super();
  }

  async connect(): Promise<void> {
    this.shouldReconnect = true;
    if (this.state === "connected" || this.state === "connecting") {
      return;
    }
    this.clearReconnectTimer();
    this.state = this.reconnectAttempt > 0 ? "reconnecting" : "connecting";
    this.openSocket();
  }

  disconnect(): void {
    this.shouldReconnect = false;
    this.clearReconnectTimer();
    this.clearHeartbeat();
    this.state = "disconnected";
    const current = this.socket;
    this.socket = null;
    if (current) {
      current.close();
    }
  }

  getState(): WSState {
    return this.state;
  }

  private openSocket(): void {
    try {
      const socket = new this.WSImpl(this.options.url);
      this.socket = socket;

      socket.onopen = () => {
        void this.handleOpen(socket);
      };
      socket.onmessage = (event) => {
        this.handleMessage(event.data);
      };
      socket.onclose = () => {
        this.handleClose();
      };
      socket.onerror = (error) => {
        const err = error instanceof Error ? error : new Error("WebSocket error");
        this.emit("error", err);
      };
    } catch (error) {
      const err =
        error instanceof Error ? error : new Error("Failed to construct WebSocket");
      this.emit("error", err);
      this.scheduleReconnect();
    }
  }

  private async handleOpen(socket: WSLike): Promise<void> {
    try {
      const token = await this.options.getToken();
      socket.send(JSON.stringify({ type: "auth", token }));
      this.state = "connected";
      this.reconnectAttempt = 0;
      this.startHeartbeat();
      this.emit("connected");
    } catch (error) {
      const err = error instanceof Error ? error : new Error("Auth failed");
      this.emit("error", err);
      socket.close();
    }
  }

  private handleMessage(data: unknown): void {
    const rawText =
      typeof data === "string"
        ? data
        : Buffer.isBuffer(data)
          ? data.toString("utf8")
          : undefined;
    if (!rawText) {
      return;
    }

    try {
      const parsed = JSON.parse(rawText) as {
        type?: string;
        payload?: unknown;
        timestamp?: string;
      };

      if (parsed.type === "pong") {
        this.clearPongTimeout();
        return;
      }

      if (parsed.type && EVENT_TYPES.has(parsed.type as ZoomEventType)) {
        const event: ZoomEvent = {
          type: parsed.type as ZoomEventType,
          payload: parsed.payload,
          timestamp: parsed.timestamp ?? new Date().toISOString(),
        };
        this.emit("event", event);
      }
    } catch (error) {
      const err =
        error instanceof Error ? error : new Error("Failed to parse WebSocket message");
      this.emit("error", err);
    }
  }

  private handleClose(): void {
    this.clearHeartbeat();
    this.socket = null;
    if (this.state !== "disconnected") {
      this.emit("disconnected");
    }
    if (!this.shouldReconnect) {
      this.state = "disconnected";
      return;
    }
    this.scheduleReconnect();
  }

  private scheduleReconnect(): void {
    if (!this.shouldReconnect || this.reconnectTimer) {
      return;
    }
    this.state = "reconnecting";
    const delay = this.getReconnectDelay(this.reconnectAttempt);
    this.reconnectAttempt += 1;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      if (!this.shouldReconnect) {
        return;
      }
      this.state = "connecting";
      this.openSocket();
    }, delay);
  }

  private getReconnectDelay(attempt: number): number {
    const baseDelay = Math.min(
      this.options.reconnectBaseMs * 2 ** attempt,
      this.options.reconnectMaxMs
    );
    const jitterFactor = 1 + (Math.random() * 0.4 - 0.2);
    return Math.max(0, Math.floor(baseDelay * jitterFactor));
  }

  private startHeartbeat(): void {
    this.clearHeartbeat();
    this.heartbeatTimer = setInterval(() => {
      if (!this.socket || this.state !== "connected") {
        return;
      }
      this.socket.send(JSON.stringify({ type: "ping" }));
      this.clearPongTimeout();
      this.pongTimeout = setTimeout(() => {
        if (this.socket) {
          this.socket.close();
        }
      }, 10_000);
    }, this.options.heartbeatIntervalMs);
  }

  private clearReconnectTimer(): void {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private clearPongTimeout(): void {
    if (this.pongTimeout) {
      clearTimeout(this.pongTimeout);
      this.pongTimeout = null;
    }
  }

  private clearHeartbeat(): void {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    this.clearPongTimeout();
  }
}
