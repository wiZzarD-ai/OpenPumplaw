import { PumpFunTradeEvent, TokenSnapshot } from '../../types';
import { logger } from '../../utils/logger';

interface MomentumWindow {
  mint: string;
  buyVolumeSol: number;
  sellVolumeSol: number;
  tradeCount: number;
  windowStartMs: number;
}

/**
 * MomentumStrategy watches trade activity on a token after initial detection.
 * It signals a buy when buy pressure significantly outweighs sells within a
 * rolling time window (default: 30 seconds).
 */
export class MomentumStrategy {
  private windows = new Map<string, MomentumWindow>();
  private readonly windowMs: number;
  private readonly minBuyVolumeRatio: number;
  private readonly minTrades: number;

  constructor(
    windowMs = 30_000,
    minBuyVolumeRatio = 0.7,
    minTrades = 5
  ) {
    this.windowMs = windowMs;
    this.minBuyVolumeRatio = minBuyVolumeRatio;
    this.minTrades = minTrades;
  }

  recordTrade(event: PumpFunTradeEvent): void {
    const now = Date.now();
    let window = this.windows.get(event.mint);

    if (!window || now - window.windowStartMs > this.windowMs) {
      window = {
        mint: event.mint,
        buyVolumeSol: 0,
        sellVolumeSol: 0,
        tradeCount: 0,
        windowStartMs: now,
      };
      this.windows.set(event.mint, window);
    }

    if (event.isBuy) {
      window.buyVolumeSol += event.solAmount / 1_000_000_000;
    } else {
      window.sellVolumeSol += event.solAmount / 1_000_000_000;
    }
    window.tradeCount++;
  }

  hasMomentum(mint: string): boolean {
    const window = this.windows.get(mint);
    if (!window) return false;

    const now = Date.now();
    if (now - window.windowStartMs > this.windowMs) return false;
    if (window.tradeCount < this.minTrades) return false;

    const totalVolume = window.buyVolumeSol + window.sellVolumeSol;
    if (totalVolume === 0) return false;

    const buyRatio = window.buyVolumeSol / totalVolume;

    if (buyRatio >= this.minBuyVolumeRatio) {
      logger.debug(
        `Momentum detected for ${mint}: ` +
        `${(buyRatio * 100).toFixed(0)}% buy pressure | ` +
        `${window.tradeCount} trades | ` +
        `${window.buyVolumeSol.toFixed(3)} SOL bought`
      );
      return true;
    }
    return false;
  }

  clear(mint: string): void {
    this.windows.delete(mint);
  }
}
