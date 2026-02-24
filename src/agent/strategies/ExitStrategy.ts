import { PublicKey } from '@solana/web3.js';
import { Position, CloseReason, TokenSnapshot } from '../../types';
import { TxBuilder, PUMP_PROGRAM_ID } from '../../core/TxBuilder';
import { estimateSellOutput, solToLamports, lamportsToSol, shortAddress } from '../../utils/helpers';
import { logger } from '../../utils/logger';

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

export class ExitStrategy {
  constructor(private txBuilder: TxBuilder) {}

  async close(
    position: Position,
    snapshot: TokenSnapshot,
    reason: CloseReason
  ): Promise<Position> {
    const mint = new PublicKey(position.mint);
    const bondingCurve = deriveBondingCurve(mint);
    const associatedBondingCurve = deriveAssociatedBondingCurve(mint, bondingCurve);

    const estimatedSolOut = estimateSellOutput(snapshot.curve, position.tokenAmount);
    const currentPrice = snapshot.pricePerToken;

    const pnlSol = lamportsToSol(estimatedSolOut) - position.solSpent;
    const pnlPercent = (pnlSol / position.solSpent) * 100;

    logger.info(
      `EXIT ${position.symbol} | reason: ${reason} | ` +
      `PnL: ${pnlSol >= 0 ? '+' : ''}${pnlSol.toFixed(4)} SOL (${pnlPercent.toFixed(1)}%)`
    );

    const result = await this.txBuilder.sell(
      mint,
      bondingCurve,
      associatedBondingCurve,
      position.tokenAmount,
      estimatedSolOut
    );

    const closed: Position = {
      ...position,
      status: 'CLOSED',
      pnlSol: result.success ? pnlSol : undefined,
      pnlPercent: result.success ? pnlPercent : undefined,
      closeReason: reason,
      closedAt: Date.now(),
    };

    if (result.success && result.txSignature) {
      logger.info(`Position closed | tx: ${shortAddress(result.txSignature)}`);
    } else {
      logger.error(`Exit failed for ${position.symbol}: ${result.error}`);
    }

    return closed;
  }
}
