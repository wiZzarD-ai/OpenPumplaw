import {
  Connection,
  Keypair,
  PublicKey,
  Transaction,
  TransactionInstruction,
  SystemProgram,
  LAMPORTS_PER_SOL,
  ComputeBudgetProgram,
  sendAndConfirmTransaction,
} from '@solana/web3.js';
import {
  getAssociatedTokenAddress,
  createAssociatedTokenAccountInstruction,
  TOKEN_PROGRAM_ID,
  ASSOCIATED_TOKEN_PROGRAM_ID,
} from '@solana/spl-token';
import { TradeResult } from '../types';
import { logger } from '../utils/logger';
import { retryWithBackoff, solToLamports, applySlippage } from '../utils/helpers';

// pump.fun program IDs
export const PUMP_PROGRAM_ID = new PublicKey('6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P');
export const PUMP_FEE_ACCOUNT = new PublicKey('CebN5WGQ4jvEPvsVU4EoHEpgznyQHeP9pNjYC8T8LSAB');
export const PUMP_EVENT_AUTHORITY = new PublicKey('Ce6TQqeHC9p8KetsN6JsjHK7UTZk7nasjjnr7XxXp9F1');

const GLOBAL_ACCOUNT = new PublicKey('4wTV1YmiEkRvAtNtsSGPtUrqRYQMe5zP9QKsyaRFTAEv');
const MINT_AUTHORITY = new PublicKey('TSLvdd1pWpHVjahSpsvCXUbgwsL3JAcvokwaKt1eokM');

export class TxBuilder {
  constructor(
    private connection: Connection,
    private payer: Keypair,
    private slippageBps: number,
    private paperTrading = false
  ) {}

  private async getOrCreateATA(mint: PublicKey): Promise<PublicKey> {
    const ata = await getAssociatedTokenAddress(mint, this.payer.publicKey);
    const info = await this.connection.getAccountInfo(ata);
    if (!info) {
      logger.debug(`Creating ATA for ${mint.toBase58()}`);
    }
    return ata;
  }

  async buy(
    mint: PublicKey,
    bondingCurve: PublicKey,
    associatedBondingCurve: PublicKey,
    solAmountSol: number,
    minTokensOut: bigint
  ): Promise<TradeResult> {
    const solLamports = solToLamports(solAmountSol);
    const minOut = applySlippage(minTokensOut, this.slippageBps);

    if (this.paperTrading) {
      const simSig = `paper-buy-${Date.now()}`;
      logger.info(
        `[PAPER] BUY ${mint.toBase58()} amount=${solAmountSol} minOut=${minOut.toString()}`
      );
      return {
        success: true,
        txSignature: simSig,
        tokensReceived: minOut,
        solAmount: solAmountSol,
      };
    }

    return retryWithBackoff(async () => {
      try {
        const ata = await this.getOrCreateATA(mint);
        const tx = new Transaction();

        // Priority fee for faster inclusion
        tx.add(
          ComputeBudgetProgram.setComputeUnitPrice({ microLamports: 150_000 }),
          ComputeBudgetProgram.setComputeUnitLimit({ units: 200_000 })
        );

        // Create ATA if needed
        const ataInfo = await this.connection.getAccountInfo(ata);
        if (!ataInfo) {
          tx.add(
            createAssociatedTokenAccountInstruction(
              this.payer.publicKey,
              ata,
              this.payer.publicKey,
              mint
            )
          );
        }

        // Build buy instruction (pump.fun buy discriminator: [102,6,61,18,1,218,235,234])
        const buyData = Buffer.alloc(24);
        Buffer.from([102, 6, 61, 18, 1, 218, 235, 234]).copy(buyData, 0);
        buyData.writeBigUInt64LE(minOut, 8);
        buyData.writeBigUInt64LE(solLamports, 16);

        tx.add(
          new TransactionInstruction({
            programId: PUMP_PROGRAM_ID,
            keys: [
              { pubkey: GLOBAL_ACCOUNT, isSigner: false, isWritable: false },
              { pubkey: PUMP_FEE_ACCOUNT, isSigner: false, isWritable: true },
              { pubkey: mint, isSigner: false, isWritable: false },
              { pubkey: bondingCurve, isSigner: false, isWritable: true },
              { pubkey: associatedBondingCurve, isSigner: false, isWritable: true },
              { pubkey: ata, isSigner: false, isWritable: true },
              { pubkey: this.payer.publicKey, isSigner: true, isWritable: true },
              { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
              { pubkey: TOKEN_PROGRAM_ID, isSigner: false, isWritable: false },
              { pubkey: PUMP_EVENT_AUTHORITY, isSigner: false, isWritable: false },
              { pubkey: PUMP_PROGRAM_ID, isSigner: false, isWritable: false },
            ],
            data: buyData,
          })
        );

        const sig = await sendAndConfirmTransaction(this.connection, tx, [this.payer], {
          commitment: 'confirmed',
        });

        logger.info(`BUY tx confirmed: ${sig}`);
        return { success: true, txSignature: sig, solAmount: solAmountSol };
      } catch (err: any) {
        logger.error(`BUY failed: ${err.message}`);
        return { success: false, error: err.message, solAmount: solAmountSol };
      }
    });
  }

  async sell(
    mint: PublicKey,
    bondingCurve: PublicKey,
    associatedBondingCurve: PublicKey,
    tokenAmount: bigint,
    minSolOut: bigint
  ): Promise<TradeResult> {
    const minSol = applySlippage(minSolOut, this.slippageBps);

    if (this.paperTrading) {
      const simSig = `paper-sell-${Date.now()}`;
      logger.info(
        `[PAPER] SELL ${mint.toBase58()} tokens=${tokenAmount.toString()} minSol=${minSol.toString()}`
      );
      return {
        success: true,
        txSignature: simSig,
        solAmount: Number(minSol) / Number(LAMPORTS_PER_SOL),
      };
    }

    return retryWithBackoff(async () => {
      try {
        const ata = await this.getOrCreateATA(mint);
        const tx = new Transaction();

        tx.add(
          ComputeBudgetProgram.setComputeUnitPrice({ microLamports: 150_000 }),
          ComputeBudgetProgram.setComputeUnitLimit({ units: 200_000 })
        );

        // Build sell instruction (pump.fun sell discriminator: [51,230,133,164,1,127,131,173])
        const sellData = Buffer.alloc(24);
        Buffer.from([51, 230, 133, 164, 1, 127, 131, 173]).copy(sellData, 0);
        sellData.writeBigUInt64LE(tokenAmount, 8);
        sellData.writeBigUInt64LE(minSol, 16);

        tx.add(
          new TransactionInstruction({
            programId: PUMP_PROGRAM_ID,
            keys: [
              { pubkey: GLOBAL_ACCOUNT, isSigner: false, isWritable: false },
              { pubkey: PUMP_FEE_ACCOUNT, isSigner: false, isWritable: true },
              { pubkey: mint, isSigner: false, isWritable: false },
              { pubkey: bondingCurve, isSigner: false, isWritable: true },
              { pubkey: associatedBondingCurve, isSigner: false, isWritable: true },
              { pubkey: ata, isSigner: false, isWritable: true },
              { pubkey: this.payer.publicKey, isSigner: true, isWritable: true },
              { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
              { pubkey: ASSOCIATED_TOKEN_PROGRAM_ID, isSigner: false, isWritable: false },
              { pubkey: TOKEN_PROGRAM_ID, isSigner: false, isWritable: false },
              { pubkey: PUMP_EVENT_AUTHORITY, isSigner: false, isWritable: false },
              { pubkey: PUMP_PROGRAM_ID, isSigner: false, isWritable: false },
            ],
            data: sellData,
          })
        );

        const sig = await sendAndConfirmTransaction(this.connection, tx, [this.payer], {
          commitment: 'confirmed',
        });

        logger.info(`SELL tx confirmed: ${sig}`);
        return {
          success: true,
          txSignature: sig,
          solAmount: Number(minSol) / Number(LAMPORTS_PER_SOL),
        };
      } catch (err: any) {
        logger.error(`SELL failed: ${err.message}`);
        return { success: false, error: err.message, solAmount: 0 };
      }
    });
  }
}
