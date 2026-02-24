# OpenPumpClaw (OpenClaw PumpFun)

OpenClaw-style TypeScript agent for high-volatility token monitoring and automated execution on pump.fun (Solana).

## Features

- Real-time feed monitoring (`newToken`, `tradeCreated`) via WebSocket
- Token qualification filters (liquidity, dev concentration, holder threshold, keyword blacklist)
- Strategy modes:
  - `SNIPER`: immediate entry when token passes filters
  - `MOMENTUM`: entry only after buy-pressure confirmation
  - `HYBRID`: monitored entry with momentum confirmation
- Position lifecycle management with:
  - take-profit
  - stop-loss
  - trailing stop
  - bonding-curve completion exit
- Daily loss circuit-breaker

## Project Structure

```text
src/
  agent/
    OpenClawAgent.ts
    strategies/
      SniperStrategy.ts
      MomentumStrategy.ts
      ExitStrategy.ts
  core/
    WalletManager.ts
    TxBuilder.ts
    RiskManager.ts
  monitors/
    WebSocketClient.ts
    PumpFunMonitor.ts
    TokenFilter.ts
  types/
    index.ts
  utils/
    config.ts
    helpers.ts
    logger.ts
  index.ts
```

## Setup

1. Install dependencies:

```bash
npm install
```

2. Create environment file:

```bash
cp .env.example .env
```

3. Fill `.env` values (RPC endpoint, wallet key, risk settings).

## Run

Development:

```bash
npm run dev
```

Build + start:

```bash
npm run build
npm start
```

Validation scripts:

```bash
npm run typecheck
npm run lint
```

## Configuration Notes

- `WALLET_PRIVATE_KEY` must be base58-encoded.
- Set `PAPER_TRADING=true` to simulate order flow without on-chain execution.
- Prefer private, low-latency RPC providers for production.
- `SLIPPAGE_BPS` and `BUY_AMOUNT_SOL` are critical for fills and risk.
- Use conservative defaults before increasing aggressiveness.

## Safety

- This is a high-risk automated trading system.
- Use a dedicated wallet with limited funds.
- Start in small size and monitor logs.
- Respect exchange/platform terms and your jurisdiction.

## Documentation

- Architecture: `docs/ARCHITECTURE.md`
- Contributing: `CONTRIBUTING.md`

## License

MIT
