import { Position, AgentConfig, DailyStats } from '../types';
import { logger } from '../utils/logger';

export class RiskManager {
  private dailyStats: DailyStats;
  private config: AgentConfig;
  private halted = false;

  constructor(config: AgentConfig) {
    this.config = config;
    this.dailyStats = this.freshStats();
  }

  private freshStats(): DailyStats {
    return {
      date: new Date().toISOString().slice(0, 10),
      tradesExecuted: 0,
      wins: 0,
      losses: 0,
      totalPnlSol: 0,
      largestWinSol: 0,
      largestLossSol: 0,
    };
  }

  private rolloverIfNewDay(): void {
    const today = new Date().toISOString().slice(0, 10);
    if (this.dailyStats.date !== today) {
      logger.info('Rolling over daily stats for new day.');
      this.dailyStats = this.freshStats();
      this.halted = false;
    }
  }

  isHalted(): boolean {
    this.rolloverIfNewDay();
    return this.halted;
  }

  canOpenPosition(openPositions: number): boolean {
    if (this.isHalted()) {
      logger.warn('Circuit breaker active — agent is halted for today.');
      return false;
    }
    if (openPositions >= this.config.maxPositions) {
      logger.debug(`Max positions reached (${openPositions}/${this.config.maxPositions})`);
      return false;
    }
    return true;
  }

  shouldTakeProfit(position: Position, currentPriceSol: number): boolean {
    const pnlPercent =
      ((currentPriceSol - position.entryPriceSol) / position.entryPriceSol) * 100;
    return pnlPercent >= this.config.takeProfitPercent;
  }

  shouldStopLoss(position: Position, currentPriceSol: number): boolean {
    const pnlPercent =
      ((currentPriceSol - position.entryPriceSol) / position.entryPriceSol) * 100;
    return pnlPercent <= -this.config.stopLossPercent;
  }

  shouldTrailingStop(position: Position, currentPriceSol: number): boolean {
    if (!this.config.trailingStopEnabled) return false;
    const drawdownFromHigh =
      ((position.highestPriceSol - currentPriceSol) / position.highestPriceSol) * 100;
    return drawdownFromHigh >= this.config.trailingStopPercent;
  }

  recordClose(position: Position): void {
    this.rolloverIfNewDay();
    const pnl = position.pnlSol ?? 0;
    this.dailyStats.tradesExecuted++;
    this.dailyStats.totalPnlSol += pnl;

    if (pnl >= 0) {
      this.dailyStats.wins++;
      if (pnl > this.dailyStats.largestWinSol) this.dailyStats.largestWinSol = pnl;
    } else {
      this.dailyStats.losses++;
      if (pnl < this.dailyStats.largestLossSol) this.dailyStats.largestLossSol = pnl;
    }

    if (this.dailyStats.totalPnlSol <= -this.config.maxDailyLossSol) {
      logger.error(
        `Circuit breaker triggered! Daily loss: ${this.dailyStats.totalPnlSol.toFixed(4)} SOL`
      );
      this.halted = true;
    }
  }

  printStats(): void {
    const { wins, losses, tradesExecuted, totalPnlSol } = this.dailyStats;
    const wr = tradesExecuted > 0 ? ((wins / tradesExecuted) * 100).toFixed(1) : '0.0';
    logger.info(
      `Daily stats — Trades: ${tradesExecuted} | W/L: ${wins}/${losses} | WR: ${wr}% | PnL: ${totalPnlSol.toFixed(4)} SOL`
    );
  }
}
