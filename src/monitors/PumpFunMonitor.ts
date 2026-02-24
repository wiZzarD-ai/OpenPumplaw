import EventEmitter from 'eventemitter3';
import { WebSocketClient } from './WebSocketClient';
import { TokenFilter } from './TokenFilter';
import { PumpFunNewTokenEvent, PumpFunTradeEvent, TokenSnapshot, AgentConfig } from '../types';
import { logger } from '../utils/logger';
import { pumpfunWsUrl } from '../utils/config';

export type MonitorEvents = {
  qualifiedToken: [snapshot: TokenSnapshot, event: PumpFunNewTokenEvent];
  trade: [event: PumpFunTradeEvent];
};

export class PumpFunMonitor extends EventEmitter<MonitorEvents> {
  private ws: WebSocketClient;
  private filter: TokenFilter;
  private seen = new Set<string>();

  constructor(config: AgentConfig) {
    super();
    this.ws = new WebSocketClient(pumpfunWsUrl);
    this.filter = new TokenFilter(config);

    this.ws.on('newToken', (data) => this._onNewToken(data));
    this.ws.on('trade', (data) => this._onTrade(data));

    this.ws.on('connected', () => logger.info('Monitor: feed connected'));
    this.ws.on('disconnected', () => logger.warn('Monitor: feed disconnected'));
  }

  start(): void {
    logger.info('Starting pump.fun monitor…');
    this.ws.connect();
  }

  stop(): void {
    this.ws.disconnect();
  }

  watchMint(mint: string): void {
    this.ws.subscribeToToken(mint);
  }

  unwatchMint(mint: string): void {
    this.ws.unsubscribeFromToken(mint);
  }

  private async _onNewToken(data: any): Promise<void> {
    const mint: string = data?.mint;
    if (!mint || this.seen.has(mint)) return;
    this.seen.add(mint);

    logger.debug(`New token detected: ${data.symbol ?? '?'} (${mint})`);

    const snapshot = await this.filter.fetchSnapshot(mint);
    if (!snapshot) return;

    const { ok, reason } = this.filter.passes(snapshot);
    if (!ok) {
      logger.debug(`Token ${snapshot.meta.symbol} filtered out: ${reason}`);
      return;
    }

    logger.info(
      `✓ Qualified token: ${snapshot.meta.name} (${snapshot.meta.symbol}) — mktcap: ${snapshot.marketCapSol.toFixed(2)} SOL`
    );
    this.emit('qualifiedToken', snapshot, data as PumpFunNewTokenEvent);
  }

  private _onTrade(data: any): void {
    this.emit('trade', data as PumpFunTradeEvent);
  }
}
