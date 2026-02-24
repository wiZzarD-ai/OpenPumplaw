import { PublicKey } from '@solana/web3.js';
import { TokenSnapshot, Position, AgentConfig } from '../../types';
import { TxBuilder, PUMP_PROGRAM_ID } from '../../core/TxBuilder';
import { logger } from '../../utils/logger';
import { estimateBuyOutput, solToLamports, shortAddress } from '../../utils/helpers';
import { v4 as uuidv4 } from 'uuid';

function deriveBondingCurve(mint: PublicKey): PublicKey {
  const [pda] = PublicKey.findProgramAddressSync(
    [Buffer.from('bonding-curve'), mint.toBuffer()],
    PUMP_PROGRAM_ID
  );
  return pda;
}

function deriveAssociatedBondingCurve(mint: PublicKey, bondingCurve: PublicKey): PublicKey {
  const [pda] = PublicKey.findProgramAddressSync(
    [bondingCurve.toBuffer(), Buffer.from('associated-bonding-curve'), mint.toBuffer()],
    PUMP_PROGRAM_ID
  );
  return pda;
}

export class SniperStrategy {
  constructor(
    private txBuilder: TxBuilder,
    private config: AgentConfig
  ) {}

  async execute(snapshot: TokenSnapshot): Promise<Position | null> {
    const mint = new PublicKey(snapshot.meta.mint);
    const bondingCurve = deriveBondingCurve(mint);
    const associatedBondingCurve = deriveAssociatedBondingCurve(mint, bondingCurve);

    const solLamports = solToLamports(this.config.buyAmountSol);
    const estimatedTokens = estimateBuyOutput(snapshot.curve, solLamports);

    logger.info(
      `SNIPE ${snapshot.meta.symbol} | ` +
      `Buying ${this.config.buyAmountSol} SOL | ` +
      `~${(Number(estimatedTokens) / 1e6).toFixed(0)} tokens`
    );

    const result = await this.txBuilder.buy(
      mint,
      bondingCurve,
      associatedBondingCurve,
      this.config.buyAmountSol,
      estimatedTokens
    );

    if (!result.success || !result.txSignature) {
      logger.error(`Snipe failed for ${snapshot.meta.symbol}: ${result.error}`);
      return null;
    }

    const entryPrice = snapshot.pricePerToken;
    const position: Position = {
      id: uuidv4(),
      mint: snapshot.meta.mint,
      symbol: snapshot.meta.symbol,
      entryPriceSol: entryPrice,
      entryTimestamp: Date.now(),
      tokenAmount: estimatedTokens,
      solSpent: this.config.buyAmountSol,
      highestPriceSol: entryPrice,
      status: 'OPEN',
    };

    logger.info(
      `Position opened | ${snapshot.meta.symbol} | ` +
      `entry: ${entryPrice.toExponential(4)} SOL | ` +
      `tx: ${shortAddress(result.txSignature)}`
    );

    return position;
  }
}
