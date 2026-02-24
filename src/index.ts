import { OpenClawAgent } from './agent/OpenClawAgent';
import { config } from './utils/config';
import { logger } from './utils/logger';

async function main(): Promise<void> {
  const agent = new OpenClawAgent(config);
  await agent.start();

  const statusInterval = setInterval(() => {
    const status = agent.getStatus();
    logger.info(
      `Status | running=${status.running} | openPositions=${status.openPositions} | watchlist=${status.watchedMints} | wallet=${status.wallet}`
    );
  }, 60_000);

  const shutdown = async (signal: string) => {
    logger.warn(`Received ${signal}, shutting down…`);
    clearInterval(statusInterval);
    await agent.stop();
    process.exit(0);
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

main().catch((err) => {
  logger.error(`Fatal startup error: ${err?.stack ?? err}`);
  process.exit(1);
});

