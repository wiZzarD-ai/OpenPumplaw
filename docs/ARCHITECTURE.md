# Architecture

## Runtime pipeline

1. `PumpFunMonitor` consumes websocket events (`newToken`, `tradeCreated`)
2. `TokenFilter` enriches + validates token snapshots
3. `OpenClawAgent` routes qualified opportunities to strategy logic
4. `SniperStrategy` / `MomentumStrategy` decides entry timing
5. `TxBuilder` signs and sends buy/sell transactions
6. `ExitStrategy` closes positions on risk signals
7. `RiskManager` enforces circuit breaker and daily loss limits

## Key design goals

- Event-driven flow
- Deterministic risk checks
- Isolated modules for easy strategy extension
- Strict env-based configuration

## Extension points

- Add strategy mode in `src/agent/strategies/`
- Add new token signals in `src/monitors/`
- Add additional risk controls in `src/core/RiskManager.ts`

