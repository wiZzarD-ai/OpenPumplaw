export interface TokenMeta {
  mint: string;
  name: string;
  symbol: string;
  uri: string;
  creator: string;
  createdAt: number;
  description?: string;
  twitter?: string;
  telegram?: string;
  website?: string;
}

export interface BondingCurveState {
  virtualSolReserves: bigint;
  virtualTokenReserves: bigint;
  realSolReserves: bigint;
  realTokenReserves: bigint;
  tokenTotalSupply: bigint;
  complete: boolean;
}

export interface TokenSnapshot {
  meta: TokenMeta;
  curve: BondingCurveState;
  holderCount: number;
  devHoldPercent: number;
  marketCapSol: number;
  pricePerToken: number;
  volumeSol24h: number;
  ageMs: number;
}

export interface Position {
  id: string;
  mint: string;
  symbol: string;
  entryPriceSol: number;
  entryTimestamp: number;
  tokenAmount: bigint;
  solSpent: number;
  highestPriceSol: number;
  status: 'OPEN' | 'CLOSED';
  pnlSol?: number;
  pnlPercent?: number;
  closeReason?: CloseReason;
  closedAt?: number;
}

export type CloseReason =
  | 'TAKE_PROFIT'
  | 'STOP_LOSS'
  | 'TRAILING_STOP'
  | 'BONDING_COMPLETE'
  | 'MANUAL'
  | 'MAX_HOLD_TIME';

export interface TradeResult {
  success: boolean;
  txSignature?: string;
  tokensReceived?: bigint;
  solAmount: number;
  error?: string;
}

export interface AgentConfig {
  strategy: 'SNIPER' | 'MOMENTUM' | 'HYBRID';
  paperTrading: boolean;
  buyAmountSol: number;
  maxPositions: number;
  slippageBps: number;
  takeProfitPercent: number;
  stopLossPercent: number;
  maxDailyLossSol: number;
  trailingStopEnabled: boolean;
  trailingStopPercent: number;
  minLiquiditySol: number;
  maxDevHoldPercent: number;
  minHolderCount: number;
  blacklistKeywords: string[];
}

export interface PumpFunNewTokenEvent {
  signature: string;
  mint: string;
  traderPublicKey: string;
  txType: 'create';
  initialBuy: number;
  solAmount: number;
  tokenAmount: number;
  bondingCurveKey: string;
  vTokensInBondingCurve: number;
  vSolInBondingCurve: number;
  marketCapSol: number;
  name: string;
  symbol: string;
  uri: string;
  pool: string;
}

export interface PumpFunTradeEvent {
  signature: string;
  mint: string;
  traderPublicKey: string;
  txType: 'buy' | 'sell';
  tokenAmount: number;
  solAmount: number;
  isBuy: boolean;
  bondingCurveKey: string;
  vTokensInBondingCurve: number;
  vSolInBondingCurve: number;
  marketCapSol: number;
  name: string;
  symbol: string;
  pool: string;
  timestamp: number;
}

export interface DailyStats {
  date: string;
  tradesExecuted: number;
  wins: number;
  losses: number;
  totalPnlSol: number;
  largestWinSol: number;
  largestLossSol: number;
}
