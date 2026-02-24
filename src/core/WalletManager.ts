import {
  Connection,
  Keypair,
  PublicKey,
  LAMPORTS_PER_SOL,
} from '@solana/web3.js';
import bs58 from 'bs58';
import { logger } from '../utils/logger';
import { rpcEndpoint } from '../utils/config';

export class WalletManager {
  private keypair: Keypair;
  public readonly connection: Connection;
  public readonly publicKey: PublicKey;

  constructor() {
    const privateKeyEnv = process.env.WALLET_PRIVATE_KEY;
    if (!privateKeyEnv) {
      throw new Error(
        'WALLET_PRIVATE_KEY is not set. Please configure your .env file.'
      );
    }

    try {
      const decoded = bs58.decode(privateKeyEnv);
      this.keypair = Keypair.fromSecretKey(decoded);
    } catch {
      throw new Error('Invalid WALLET_PRIVATE_KEY — must be a valid base58 private key.');
    }

    this.publicKey = this.keypair.publicKey;
    this.connection = new Connection(rpcEndpoint, {
      commitment: 'confirmed',
      confirmTransactionInitialTimeout: 60_000,
    });

    logger.info(`Wallet loaded: ${this.publicKey.toBase58()}`);
  }

  getKeypair(): Keypair {
    return this.keypair;
  }

  async getBalance(): Promise<number> {
    const lamports = await this.connection.getBalance(this.publicKey);
    return lamports / LAMPORTS_PER_SOL;
  }

  async logBalance(): Promise<void> {
    const balance = await this.getBalance();
    logger.info(`Wallet balance: ${balance.toFixed(4)} SOL`);
  }
}
