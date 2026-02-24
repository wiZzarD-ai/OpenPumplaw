import axios from 'axios';
import { TokenSnapshot, AgentConfig } from '../types';
import { logger } from '../utils/logger';
import { pumpfunApiUrl } from '../utils/config';

export class TokenFilter {
  constructor(private config: AgentConfig) {}

  async fetchSnapshot(mint: string): Promise<TokenSnapshot | null> {
    try {
      const { data } = await axios.get(`${pumpfunApiUrl}/coins/${mint}`, {
        timeout: 5_000,
      });
      return this._parseSnapshot(data);
    } catch (err: any) {
      logger.debug(`Failed to fetch snapshot for ${mint}: ${err.message}`);
      return null;
    }
  }

  private _parseSnapshot(raw: any): TokenSnapshot {
    return {
      meta: {
        mint: raw.mint,
        name: raw.name ?? '',
        symbol: raw.symbol ?? '',
        uri: raw.uri ?? '',
        creator: raw.creator ?? '',
        createdAt: raw.created_timestamp ?? Date.now(),
        description: raw.description,
        twitter: raw.twitter,
        telegram: raw.telegram,
        website: raw.website,
      },
      curve: {
        virtualSolReserves: BigInt(raw.virtual_sol_reserves ?? 0),
        virtualTokenReserves: BigInt(raw.virtual_token_reserves ?? 0),
        realSolReserves: BigInt(raw.real_sol_reserves ?? 0),
        realTokenReserves: BigInt(raw.real_token_reserves ?? 0),
        tokenTotalSupply: BigInt(raw.total_supply ?? 0),
        complete: raw.complete ?? false,
      },
      holderCount: raw.holder_count ?? 0,
      devHoldPercent: raw.king_of_the_hill_timestamp ? 0 : (raw.creator_percentage ?? 0) * 100,
      marketCapSol: raw.market_cap ?? 0,
      pricePerToken: raw.usd_market_cap ? raw.usd_market_cap / 1_000_000_000 : 0,
      volumeSol24h: raw.volume_24h ?? 0,
      ageMs: Date.now() - (raw.created_timestamp ?? Date.now()),
    };
  }

  passes(snapshot: TokenSnapshot): { ok: boolean; reason?: string } {
    const { meta, curve, holderCount, devHoldPercent, marketCapSol } = snapshot;

    if (curve.complete) {
      return { ok: false, reason: 'Bonding curve already complete (migrated to Raydium)' };
    }

    const realSolInCurve =
      Number(curve.realSolReserves) / 1_000_000_000;
    if (realSolInCurve < this.config.minLiquiditySol) {
      return {
        ok: false,
        reason: `Liquidity too low: ${realSolInCurve.toFixed(2)} SOL < ${this.config.minLiquiditySol} SOL`,
      };
    }

    if (devHoldPercent > this.config.maxDevHoldPercent) {
      return {
        ok: false,
        reason: `Dev holds too much: ${devHoldPercent.toFixed(1)}% > ${this.config.maxDevHoldPercent}%`,
      };
    }

    if (holderCount < this.config.minHolderCount) {
      return {
        ok: false,
        reason: `Too few holders: ${holderCount} < ${this.config.minHolderCount}`,
      };
    }

    const nameLower = `${meta.name} ${meta.symbol} ${meta.description ?? ''}`.toLowerCase();
    for (const kw of this.config.blacklistKeywords) {
      if (nameLower.includes(kw.toLowerCase())) {
        return { ok: false, reason: `Blacklisted keyword: "${kw}"` };
      }
    }

    return { ok: true };
  }
}
