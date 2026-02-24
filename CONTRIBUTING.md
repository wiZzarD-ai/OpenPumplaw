# Contributing

Thanks for your interest in improving OpenClaw PumpFun.

## Development workflow

1. Fork and create a feature branch:

```bash
git checkout -b feat/my-feature
```

2. Install dependencies:

```bash
npm install
```

3. Validate locally:

```bash
npm run typecheck
npm run lint
npm run build
```

4. Open a pull request with:
- problem statement
- implementation summary
- risks and rollback notes

## Commit style

- `feat:` new feature
- `fix:` bug fix
- `refactor:` non-functional refactor
- `docs:` documentation-only change

## Security

- Never commit private keys.
- Never include `.env` in PRs.
- Use dedicated wallets with limited balances for testing.

