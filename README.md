# Hydration UI

Web app and supporting libraries for [Hydration](https://hydration.net) — a Polkadot-based DeFi platform (Omnipool, stableswaps, lending, cross-chain transfers).

The deployed artifact is the bundle in [`apps/main`](./apps/main); the rest of the workspaces support it.

## Prerequisites

- **Node** as in [`.nvmrc`](./.nvmrc) (`nvm use` picks it up)
- **pnpm** 12 (`packageManager: pnpm@12.25.1`): `npm install -g pnpm@12.25.1`

## Install

```sh
pnpm install
```

[`pnpm-workspace.yaml`](./pnpm-workspace.yaml) holds the supply-chain rules: versions younger than 7 days are refused, a release published with weaker trust evidence than earlier ones fails the install, and dependency install scripts run only when listed in `allowBuilds`. Each package must declare every package it imports; undeclared imports do not resolve.

## Run

All scripts are wired through [Turborepo](https://turbo.build/) at the root:

```sh
pnpm dev          # Start the app (apps/main) in dev mode at http://localhost:5173
pnpm build        # Type-check + bundle every workspace
pnpm preview      # Serve the production build of apps/main
pnpm lint         # ESLint + tsc --noEmit across all workspaces
pnpm lint:fix     # Auto-fix lint issues
```

To target a single workspace, use `--filter`:

```sh
pnpm --filter @galacticcouncil/main dev     # Run only the app
pnpm --filter @galacticcouncil/ui dev       # Run the UI Storybook (port 6006)
pnpm --filter @galacticcouncil/ui build     # Build only the UI package
```

## Layout

```
apps/
  main/             # Hydration web app (React 19 + Vite + TanStack Router)

packages/
  ui/               # Component library + design tokens (Storybook)
  utils/            # Shared TS utilities
  web3-connect/     # Wallet connectors (Substrate, EVM, Solana, Sui)
  money-market/     # Aave-based lending integration
  indexer/          # Backend clients (neckwork / indexer / multix)
  eslint-config/    # Shared ESLint + Prettier config
  typescript-config/# Shared tsconfig presets
```

For more on architecture, conventions, and AI-agent guidance, see [`CLAUDE.md`](./CLAUDE.md).

## Contributing

Open a PR against `master`. CI (`.github/workflows/ci.yml`) runs `pnpm build`, `pnpm lint` and `pnpm test` — both must pass.

## Issue reporting

For bugs or unexpected behaviour, open an issue at <https://github.com/galacticcouncil/hydration-ui/issues>.
