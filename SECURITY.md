# Security Policy

## Supported versions

This project is early-stage. Security fixes are applied to the latest `main` branch.

## Reporting a vulnerability

Please do **not** open public issues for sensitive vulnerabilities.

Instead, report privately with:

- impacted component(s)
- clear reproduction steps
- expected impact
- proof-of-concept (if available)

Until a dedicated security mailbox is configured, open a private GitHub security advisory in this repository.

## Scope

High-priority security topics include:

- wallet private key leakage paths
- unsafe transaction signing behavior
- unauthorized trade execution vectors
- dependency supply-chain concerns
- RPC/WebSocket endpoint spoofing risks

## Operational recommendations

- use dedicated low-balance wallets
- rotate credentials after incidents
- keep `.env` out of source control
- use private RPC providers with access control

