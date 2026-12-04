# Nematollah upgrade v2

The preserved Nematollah_Full_Project.zip is a separate, unchanged source snapshot. SHA-256: a1937a4453da81ad502319d6b5717b9e307b9b089675a734edea427c27c1f9c6.

## Operational scope

Inventory, customers, suppliers, repairs, employees, attendance, paid expenses/payroll, invoices, payments, stock movements and audit records are server-backed. Demo records and browser-local business storage are removed. EGP is stored in integer piastres. Enter the applicable product tax explicitly; no legal rate is assumed.

Checkout locks inventory, checks the displayed total against current server prices/taxes, allocates discounts before line tax rounding, generates unique invoices, and deduplicates repeated requests. Staff cannot discount or see purchase costs/expenses/other cashiers' invoices. Managers manage stock, payments and full returns. Administrators manage accounts and backups. Role/status/password changes revoke sessions. Platform OAuth, storage proxy and analytics integrations are disabled.

Card, bank, wallet and credit sales are unpaid until a manager verifies external receipt. Cash checkout confirms manual collection. Refund actions record a refund already completed outside this application; they do not send money. Only full invoice returns are supported. Repair estimates are operational estimates, not paid invoices. Payroll records actual paid expenses, not statutory payroll calculations. Invoices are store invoices, not ETA-certified eReceipts.

## Setup and release

Node22+, pnpm10.4.1. Copy .env.example to .env and supply new credentials. Run `pnpm install --frozen-lockfile`, `pnpm db:migrate`, `pnpm check`, `pnpm test`, `pnpm build`. Database migrations need a temporary schema administrator; runtime credentials need SELECT, INSERT, UPDATE and DELETE only on the specific application database. Never use root in a hosted app.

Migrations are reviewed SQL in drizzle/ and recorded by SHA-256 in __drizzle_migrations. Automatic drizzle generate/push is disabled because these operational tables are maintained in SQL. Never edit an applied migration. Add a new numbered migration and journal entry. TiDB DDL is not transactionally rolled back: investigate a partial migration before retrying.

For integration verification use a separate database named nematollah_upgrade_test with no real records, set TEST_PASSWORD to a synthetic password and JWT_SECRET to a test-only secret, and run `pnpm exec tsx scripts/verify-operations.ts` after migrations. The script creates synthetic users and records and intentionally refuses other database names.

## Backup and restore

Administrators can download operational JSON from Access & audit. These exports contain private business data, exclude login credentials, and should be stored securely.

For full database recovery run `node scripts/backup.mjs export /secure/path/backup.json` with the source DATABASE_URL. This contains password hashes and must be kept private. Provision a separate destination database, apply migrations, set DATABASE_URL to it and RESTORE_DATABASE to its exact name, then run `node scripts/backup.mjs restore /secure/path/backup.json`. The restore refuses the production database name and nonempty destination tables; it never clears live data. Migration history remains the current destination's history. Compare counts, invoice totals, payments and stock movements before switching production credentials. Take a fresh backup before each release; schedule daily backups through your infrastructure provider and test recovery periodically.

Rollback code using the prior Vercel production deployment. Do not drop the additive ops_ tables during rollback. The old prototype does not display upgraded operations. Keep the v2 data and redeploy a corrected v2 release. Reverting code alone is not a data restore.

## Operating limits

The store is one shared business workspace, not multiple isolated tenants. Monetary limits and role checks are enforced on the server. History tables in the UI show up to 10,000 records (sale lines up to 100,000); full backups include all records and overview totals aggregate the entire history. No offline writes; temporary connection failures must be resolved before completing a sale. Large stores should add server pagination before growing beyond these list sizes. Audit history is append-only through the app but database administrators can alter it.

Optional MFA, automated off-site backup scheduling, payment processor integration, tax-authority certification, partial item returns, and repair billing are not enabled in this release. Do not describe these as implemented. Registration requires administrator approval and identity verification. Preserve your database-provider and Vercel account recovery methods.
