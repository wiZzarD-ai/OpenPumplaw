import WebSocket from 'ws';
import EventEmitter from 'eventemitter3';
import { logger } from '../utils/logger';
import { sleep } from '../utils/helpers';

export type WsEvents = {
  newToken: [data: any];
  trade: [data: any];
  connected: [];
  disconnected: [];
};

export class WebSocketClient extends EventEmitter<WsEvents> {
  private ws: WebSocket | null = null;
  private reconnectAttempts = 0;
  private readonly maxReconnectAttempts = 10;
  private readonly baseReconnectDelayMs = 1_000;
  private shouldRun = false;
  private pingInterval: NodeJS.Timeout | null = null;

  constructor(private readonly url: string) {
    super();
  }

  connect(): void {
    this.shouldRun = true;
    this._connect();
  }

  private _connect(): void {
    logger.info(`Connecting to pump.fun WebSocket…`);
    this.ws = new WebSocket(this.url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; OpenClaw/1.0)',
        Origin: 'https://pump.fun',
      },
    });

    this.ws.on('open', () => {
      logger.info('WebSocket connected to pump.fun');
      this.reconnectAttempts = 0;
      this.emit('connected');
      this._subscribe();
      this._startPing();
    });

    this.ws.on('message', (raw: WebSocket.RawData) => {
      this._handleMessage(raw.toString());
    });

    this.ws.on('close', (code, reason) => {
      logger.warn(`WebSocket closed (${code}): ${reason}`);
      this._stopPing();
      this.emit('disconnected');
      if (this.shouldRun) this._scheduleReconnect();
    });

    this.ws.on('error', (err) => {
      logger.error(`WebSocket error: ${err.message}`);
    });
  }

  private _subscribe(): void {
    // Subscribe to new token creations and all trades
    const subscriptions = [
      { method: 'subscribeNewToken' },
      { method: 'subscribeTokenTrade', keys: [] },
    ];
    for (const sub of subscriptions) {
      this.ws?.send(JSON.stringify(sub));
    }
  }

  private _handleMessage(raw: string): void {
    // socket.io framing: "42[event, data]"
    if (raw.startsWith('42')) {
      try {
        const payload = JSON.parse(raw.slice(2));
        const [event, data] = payload;
        if (event === 'newToken') this.emit('newToken', data);
        else if (event === 'tradeCreated') this.emit('trade', data);
      } catch {
        // ignore parse errors
      }
    }
  }

  private _startPing(): void {
    this.pingInterval = setInterval(() => {
      if (this.ws?.readyState === WebSocket.OPEN) {
        this.ws.send('2'); // socket.io ping
      }
    }, 25_000);
  }

  private _stopPing(): void {
    if (this.pingInterval) {
      clearInterval(this.pingInterval);
      this.pingInterval = null;
    }
  }

  private async _scheduleReconnect(): Promise<void> {
    if (this.reconnectAttempts >= this.maxReconnectAttempts) {
      logger.error('Max reconnect attempts reached. Giving up.');
      return;
    }
    const delay = this.baseReconnectDelayMs * Math.pow(2, this.reconnectAttempts);
    logger.info(`Reconnecting in ${delay}ms (attempt ${this.reconnectAttempts + 1})…`);
    await sleep(delay);
    this.reconnectAttempts++;
    this._connect();
  }

  subscribeToToken(mint: string): void {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ method: 'subscribeTokenTrade', keys: [mint] }));
    }
  }

  unsubscribeFromToken(mint: string): void {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ method: 'unsubscribeTokenTrade', keys: [mint] }));
    }
  }

  disconnect(): void {
    this.shouldRun = false;
    this._stopPing();
    this.ws?.close();
  }
}
