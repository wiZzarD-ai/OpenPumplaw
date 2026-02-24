import { BondingCurveState } from '../types';

export const LAMPORTS_PER_SOL = 1_000_000_000n;
export const TOKEN_DECIMALS = 6;

export function lamportsToSol(lamports: bigint | number): number {
  return Number(lamports) / Number(LAMPORTS_PER_SOL);
}

export function solToLamports(sol: number): bigint {
  return BigInt(Math.floor(sol * Number(LAMPORTS_PER_SOL)));
}

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function shortAddress(address: string): string {
  return `${address.slice(0, 4)}…${address.slice(-4)}`;
}

export function formatSol(amount: number, decimals = 4): string {
  return `${amount.toFixed(decimals)} SOL`;
}

export function formatPercent(percent: number): string {
  const sign = percent >= 0 ? '+' : '';
  return `${sign}${percent.toFixed(2)}%`;
}

export function computePriceFromCurve(curve: BondingCurveState): number {
  if (curve.virtualTokenReserves === 0n) return 0;
  return (
    Number(curve.virtualSolReserves) / Number(LAMPORTS_PER_SOL) /
    (Number(curve.virtualTokenReserves) / 10 ** TOKEN_DECIMALS)
  );
}

export function estimateBuyOutput(
  curve: BondingCurveState,
  solAmountLamports: bigint
): bigint {
  const k = curve.virtualSolReserves * curve.virtualTokenReserves;
  const newSol = curve.virtualSolReserves + solAmountLamports;
  const newTokens = k / newSol;
  return curve.virtualTokenReserves - newTokens;
}

export function estimateSellOutput(
  curve: BondingCurveState,
  tokenAmount: bigint
): bigint {
  const k = curve.virtualSolReserves * curve.virtualTokenReserves;
  const newTokens = curve.virtualTokenReserves + tokenAmount;
  const newSol = k / newTokens;
  return curve.virtualSolReserves - newSol;
}

export function applySlippage(amount: bigint, slippageBps: number): bigint {
  return (amount * BigInt(10_000 - slippageBps)) / 10_000n;
}

export function retryWithBackoff<T>(
  fn: () => Promise<T>,
  maxRetries = 3,
  baseDelayMs = 500
): Promise<T> {
  return fn().catch(async (err) => {
    if (maxRetries <= 0) throw err;
    await sleep(baseDelayMs);
    return retryWithBackoff(fn, maxRetries - 1, baseDelayMs * 2);
  });
}
