import dotenv from 'dotenv';
import { AgentConfig } from '../types';

dotenv.config();

function getEnv(key: string, fallback?: string): string {
  const val = process.env[key] ?? fallback;
  if (val === undefined) throw new Error(`Missing required env var: ${key}`);
  return val;
}

function getEnvNumber(key: string, fallback: number): number {
  const val = process.env[key];
  const parsed = val !== undefined ? parseFloat(val) : fallback;
  if (!Number.isFinite(parsed)) {
    throw new Error(`Invalid number for env var ${key}: ${val}`);
  }
  return parsed;
}

function getEnvBool(key: string, fallback: boolean): boolean {
  const val = process.env[key];
  if (val === undefined) return fallback;
  return val.toLowerCase() === 'true';
}

function getEnvEnum<T extends string>(
  key: string,
  allowed: readonly T[],
  fallback: T
): T {
  const raw = (process.env[key] ?? fallback).toString().toUpperCase() as T;
  if (!allowed.includes(raw)) {
    throw new Error(`Invalid value for ${key}: ${raw}. Allowed: ${allowed.join(', ')}`);
  }
  return raw;
}

function assertRange(name: string, value: number, min: number, max: number): number {
  if (value < min || value > max) {
    throw new Error(`${name} out of range (${min}-${max}): ${value}`);
  }
  return value;
}

const strategy = getEnvEnum('STRATEGY', ['SNIPER', 'MOMENTUM', 'HYBRID'] as const, 'SNIPER');
const buyAmountSol = assertRange('BUY_AMOUNT_SOL', getEnvNumber('BUY_AMOUNT_SOL', 0.05), 0.0001, 10_000);
const maxPositions = assertRange('MAX_POSITIONS', getEnvNumber('MAX_POSITIONS', 5), 1, 200);
const slippageBps = assertRange('SLIPPAGE_BPS', getEnvNumber('SLIPPAGE_BPS', 1000), 1, 9_500);
const takeProfitPercent = assertRange(
  'TAKE_PROFIT_PERCENT',
  getEnvNumber('TAKE_PROFIT_PERCENT', 200),
  1,
  10_000
);
const stopLossPercent = assertRange(
  'STOP_LOSS_PERCENT',
  getEnvNumber('STOP_LOSS_PERCENT', 30),
  1,
  100
);
const maxDailyLossSol = assertRange(
  'MAX_DAILY_LOSS_SOL',
  getEnvNumber('MAX_DAILY_LOSS_SOL', 0.5),
  0.001,
  1_000
);
const trailingStopPercent = assertRange(
  'TRAILING_STOP_PERCENT',
  getEnvNumber('TRAILING_STOP_PERCENT', 15),
  1,
  100
);
const minLiquiditySol = assertRange(
  'MIN_LIQUIDITY_SOL',
  getEnvNumber('MIN_LIQUIDITY_SOL', 10),
  0,
  100_000
);
const maxDevHoldPercent = assertRange(
  'MAX_DEV_HOLD_PERCENT',
  getEnvNumber('MAX_DEV_HOLD_PERCENT', 20),
  0,
  100
);
const minHolderCount = assertRange(
  'MIN_HOLDER_COUNT',
  getEnvNumber('MIN_HOLDER_COUNT', 20),
  0,
  5_000_000
);

export const config: AgentConfig = {
  strategy,
  buyAmountSol,
  maxPositions,
  slippageBps,
  takeProfitPercent,
  stopLossPercent,
  maxDailyLossSol,
  trailingStopEnabled: getEnvBool('TRAILING_STOP_ENABLED', true),
  trailingStopPercent,
  minLiquiditySol,
  maxDevHoldPercent,
  minHolderCount,
  blacklistKeywords: getEnv('BLACKLIST_KEYWORDS', '').split(',').filter(Boolean),
};

export const rpcEndpoint = getEnv('RPC_ENDPOINT', 'https://api.mainnet-beta.solana.com');
export const rpcWsEndpoint = getEnv(
  'RPC_WEBSOCKET_ENDPOINT',
  'wss://api.mainnet-beta.solana.com'
);
export const pumpfunWsUrl = getEnv(
  'PUMPFUN_WS_URL',
  'wss://frontend-api.pump.fun/socket.io/?EIO=4&transport=websocket'
);
export const pumpfunApiUrl = getEnv('PUMPFUN_API_URL', 'https://frontend-api.pump.fun');
