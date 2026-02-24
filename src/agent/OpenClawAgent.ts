import { PublicKey } from '@solana/web3.js';
import { WalletManager } from '../core/WalletManager';
import { TxBuilder } from '../core/TxBuilder';
import { RiskManager } from '../core/RiskManager';
import { PumpFunMonitor } from '../monitors/PumpFunMonitor';
import { TokenFilter } from '../monitors/TokenFilter';
import { SniperStrategy } from './strategies/SniperStrategy';
import { MomentumStrategy } from './strategies/MomentumStrategy';
import { ExitStrategy } from './strategies/ExitStrategy';
import {
  AgentConfig,
  CloseReason,
  Position,
  PumpFunNewTokenEvent,
  PumpFunTradeEvent,
  TokenSnapshot,
} from '../types';
import { formatPercent, formatSol } from '../utils/helpers';
import { logger } from '../utils/logger';

export class OpenClawAgent {
  private readonly wallet: WalletManager;
  private readonly txBuilder: TxBuilder;
  private readonly risk: RiskManager;
  private readonly monitor: PumpFunMonitor;
  private readonly filter: TokenFilter;
  private readonly sniper: SniperStrategy;
  private readonly momentum: MomentumStrategy;
  private readonly exit: ExitStrategy;

  private readonly openPositions = new Map<string, Position>();
  private readonly watchlist = new Map<string, TokenSnapshot>();
  private tickTimer: NodeJS.Timeout | null = null;
  private running = false;
  private entering = new Set<string>();
  private exiting = new Set<string>();

  constructor(private readonly config: AgentConfig) {
    this.wallet = new WalletManager();
    this.txBuilder = new TxBuilder(
      this.wallet.connection,
      this.wallet.getKeypair(),
      this.config.slippageBps,
      this.config.paperTrading
    );
    this.risk = new RiskManager(this.config);
    this.monitor = new PumpFunMonitor(this.config);
    this.filter = new TokenFilter(this.config);
    this.sniper = new SniperStrategy(this.txBuilder, this.config);
    this.momentum = new MomentumStrategy();
    this.exit = new ExitStrategy(this.txBuilder);

    this.monitor.on('qualifiedToken', (snapshot, event) => {
      void this.onQualifiedToken(snapshot, event);
    });
    this.monitor.on('trade', (event) => {
      this.onTrade(this.normalizeTradeEvent(event));
    });
  }

  async start(): Promise<void> {
    if (this.running) return;
    this.running = true;

    logger.info(
      `OpenClaw starting | strategy=${this.config.strategy} | buy=${formatSol(
        this.config.buyAmountSol
      )} | maxPositions=${this.config.maxPositions} | paper=${this.config.paperTrading}`
    );
    await this.wallet.logBalance();

    this.monitor.start();
    this.tickTimer = setInterval(() => {
      void this.tick();
    }, 4_000);
  }

  async stop(): Promise<void> {
    this.running = false;
    this.monitor.stop();
    if (this.tickTimer) {
      clearInterval(this.tickTimer);
      this.tickTimer = null;
    }
    logger.info('OpenClaw stopped.');
  }

  private async onQualifiedToken(
    snapshot: TokenSnapshot,
    _event: PumpFunNewTokenEvent
  ): Promise<void> {
    if (!this.running) return;
    if (this.openPositions.has(snapshot.meta.mint)) return;
    if (this.entering.has(snapshot.meta.mint)) return;
    if (!this.risk.canOpenPosition(this.openPositions.size)) return;

    // Always subscribe to the token feed for momentum/trade updates.
    this.monitor.watchMint(snapshot.meta.mint);
    this.watchlist.set(snapshot.meta.mint, snapshot);

    if (this.config.strategy === 'SNIPER') {
      await this.tryEnter(snapshot);
      return;
    }

    if (this.config.strategy === 'HYBRID') {
      // Hybrid waits for momentum confirmation, but keep snapshot in watchlist.
      logger.debug(`HYBRID watchlist: ${snapshot.meta.symbol}`);
      return;
    }

    // MOMENTUM strategy: wait for momentum signal from live trade flow.
    logger.debug(`MOMENTUM watchlist: ${snapshot.meta.symbol}`);
  }

  private onTrade(event: PumpFunTradeEvent): void {
    if (!this.running) return;
    if (!event?.mint) return;
    this.momentum.recordTrade(event);

    if (this.config.strategy === 'SNIPER') return;
    if (this.openPositions.has(event.mint)) return;
    if (!this.watchlist.has(event.mint)) return;
    if (!this.momentum.hasMomentum(event.mint)) return;

    const snapshot = this.watchlist.get(event.mint);
    if (!snapshot) return;
    void this.tryEnter(snapshot);
  }

  private async tryEnter(snapshot: TokenSnapshot): Promise<void> {
    const mint = snapshot.meta.mint;
    if (!this.running) return;
    if (!this.risk.canOpenPosition(this.openPositions.size)) return;
    if (this.openPositions.has(mint)) return;
    if (this.entering.has(mint)) return;

    this.entering.add(mint);
    try {
      const fresh = await this.filter.fetchSnapshot(mint);
      if (!fresh) return;

      const pass = this.filter.passes(fresh);
      if (!pass.ok) {
        logger.debug(`Entry blocked for ${fresh.meta.symbol}: ${pass.reason}`);
        return;
      }

      const position = await this.sniper.execute(fresh);
      if (!position) return;

      this.openPositions.set(mint, position);
      this.watchlist.delete(mint);
      this.momentum.clear(mint);
      this.monitor.watchMint(mint);
      logger.info(`OPEN ${position.symbol} | mint=${mint}`);
    } finally {
      this.entering.delete(mint);
    }
  }

  private async tick(): Promise<void> {
    if (!this.running) return;
    if (this.openPositions.size === 0) return;

    const positions = [...this.openPositions.values()];
    for (const position of positions) {
      try {
        const snapshot = await this.filter.fetchSnapshot(position.mint);
        if (!snapshot) continue;
        await this.maybeExit(position, snapshot);
      } catch (err: any) {
        logger.warn(`Tick error for ${position.symbol}: ${err?.message ?? err}`);
      }
    }
  }

  private async maybeExit(position: Position, snapshot: TokenSnapshot): Promise<void> {
    if (position.status !== 'OPEN') return;
    if (this.exiting.has(position.mint)) return;

    const currentPrice = snapshot.pricePerToken;
    if (currentPrice > position.highestPriceSol) {
      position.highestPriceSol = currentPrice;
    }

    let reason: CloseReason | null = null;
    if (snapshot.curve.complete) reason = 'BONDING_COMPLETE';
    else if (this.risk.shouldTakeProfit(position, currentPrice)) reason = 'TAKE_PROFIT';
    else if (this.risk.shouldStopLoss(position, currentPrice)) reason = 'STOP_LOSS';
    else if (this.risk.shouldTrailingStop(position, currentPrice)) reason = 'TRAILING_STOP';

    if (!reason) {
      const pnlPercent =
        ((currentPrice - position.entryPriceSol) / Math.max(position.entryPriceSol, 1e-12)) * 100;
      logger.debug(`HOLD ${position.symbol} | pnl=${formatPercent(pnlPercent)}`);
      return;
    }

    this.exiting.add(position.mint);
    try {
      const closed = await this.exit.close(position, snapshot, reason);
      this.openPositions.delete(position.mint);
      this.monitor.unwatchMint(position.mint);
      this.risk.recordClose(closed);
      this.risk.printStats();
    } finally {
      this.exiting.delete(position.mint);
    }
  }

  private normalizeTradeEvent(raw: PumpFunTradeEvent): PumpFunTradeEvent {
    // Keep this adapter conservative: only patch obviously missing fields.
    const txType = raw.txType ?? ((raw as any).isBuy ? 'buy' : 'sell');
    const isBuy = raw.isBuy ?? txType === 'buy';
    return {
      ...raw,
      txType,
      isBuy,
      timestamp: raw.timestamp ?? Date.now(),
    };
  }

  getStatus(): {
    running: boolean;
    openPositions: number;
    watchedMints: number;
    wallet: string;
  } {
    return {
      running: this.running,
      openPositions: this.openPositions.size,
      watchedMints: this.watchlist.size,
      wallet: this.wallet.publicKey.toBase58(),
    };
  }
}

