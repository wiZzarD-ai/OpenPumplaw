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
  return val !== undefined ? parseFloat(val) : fallback;
}

function getEnvBool(key: string, fallback: boolean): boolean {
  const val = process.env[key];
  if (val === undefined) return fallback;
  return val.toLowerCase() === 'true';
}

export const config: AgentConfig = {
  strategy: (getEnv('STRATEGY', 'SNIPER') as AgentConfig['strategy']),
  paperTrading: getEnvBool('PAPER_TRADING', false),
  buyAmountSol: getEnvNumber('BUY_AMOUNT_SOL', 0.05),
  maxPositions: getEnvNumber('MAX_POSITIONS', 5),
  slippageBps: getEnvNumber('SLIPPAGE_BPS', 1000),
  takeProfitPercent: getEnvNumber('TAKE_PROFIT_PERCENT', 200),
  stopLossPercent: getEnvNumber('STOP_LOSS_PERCENT', 30),
  maxDailyLossSol: getEnvNumber('MAX_DAILY_LOSS_SOL', 0.5),
  trailingStopEnabled: getEnvBool('TRAILING_STOP_ENABLED', true),
  trailingStopPercent: getEnvNumber('TRAILING_STOP_PERCENT', 15),
  minLiquiditySol: getEnvNumber('MIN_LIQUIDITY_SOL', 10),
  maxDevHoldPercent: getEnvNumber('MAX_DEV_HOLD_PERCENT', 20),
  minHolderCount: getEnvNumber('MIN_HOLDER_COUNT', 20),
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
