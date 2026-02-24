# Operations Runbook

This runbook captures daily operations for running OpenPumplaw in production-like environments.

## Pre-flight checklist

- `.env` is present and contains a dedicated wallet key
- RPC endpoint is low-latency and healthy
- `BUY_AMOUNT_SOL`, `MAX_POSITIONS`, and daily loss limits are conservative
- machine clock is synced (NTP enabled)

## Startup

```bash
npm run build
npm start
```

## Runtime monitoring

- Watch `openclaw.log` (if `LOG_TO_FILE=true`) for:
  - repeated WebSocket reconnect loops
  - transaction failures (`BUY failed`, `SELL failed`)
  - circuit-breaker activation
- Track:
  - open position count
  - average execution latency
  - daily realized PnL

## Incident handling

### 1) WebSocket unstable

- verify upstream `PUMPFUN_WS_URL`
- validate outbound network and DNS
- restart service if reconnect count keeps growing

### 2) Elevated transaction failures

- check RPC health and rate limits
- raise slippage only if justified by volatility
- reduce `BUY_AMOUNT_SOL` to lower execution risk

### 3) Unexpected drawdown

- confirm circuit breaker fired as expected
- stop process and inspect recent exits
- tighten risk parameters before restart

## Safe shutdown

Send `SIGTERM` and wait for graceful stop:

```bash
pkill -TERM -f "node dist/index.js"
```

The agent stops monitoring and exits cleanly.

## Post-incident review

- export logs around event window
- capture config snapshot used during incident
- write a short RCA with action items

