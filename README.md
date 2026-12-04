# Nematollah — working source

This repository contains the upgraded working source from Nematollah_Upgrade_v2.zip (29 November 2026), including the restored mint interface and mobile layout fixes.

## Live dashboard

[Open Nematollah Store Management](https://nematollah-store-suite-kappa.vercel.app/dashboard)

The live application requires its own approved account. GitHub collaboration access does not sign you into the store.

## Collaboration

Edit and commit code here. This repository is public and is not connected to automatic production deployment. Changes reach the live system only when the owner deploys them manually. The preserved original source archive is maintained separately and is not part of this repository.

## Local setup

Use Node.js 22 or later and pnpm 10.4.1.

1. Copy `.env.example` to `.env`.
2. Configure a separate development database and a new JWT secret. Production credentials and customer data are not included.
3. Run `pnpm install --frozen-lockfile`.
4. Run `pnpm db:migrate` against the development database.
5. Run `pnpm dev`.

Before handing changes back, run `pnpm check`, `pnpm test`, and `pnpm build`.

Read [UPGRADE_HANDOVER.md](UPGRADE_HANDOVER.md) for database setup and operational limitations and [LOGIC_CHANGES.md](LOGIC_CHANGES.md) for the implemented behavior.

Never commit credentials, database exports, or real customer records. Repository access does not grant access to Vercel, TiDB, or the live store.
