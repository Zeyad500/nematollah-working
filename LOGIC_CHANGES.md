# Nematollah: restored design and retained logic

## Interface restoration — 29 November 2026

Restored the supplied reference's mint background, forest-green sidebar, circular branding, pill search and profile menu, navigation labels, breadcrumb, Executive Dashboard header, rounded cards and two-row/eight-card dashboard. Forms and tables share the same green theme. The stock-alert page is available again. New expense/payroll, stock-ledger and account tools remain accessible through the profile menu. The login design is unchanged.

Values come from real records; the reference image's sample stock and alert counts are not copied. The last card is named **Recorded balance** because the application tracks receipts across cash, bank, card and wallet. It is not a reconciled cash drawer or bank balance. No opening balances are currently recorded.

## Logic changes retained from the upgrade

| Area | Current behavior |
| --- | --- |
| Business data | Inventory, contacts, repairs, employees, attendance, expenses, sales, invoices and payments persist in TiDB and are shared across sessions. Browser demo records are no longer authoritative. |
| Checkout | The server checks prices, quantities, discounts and tax. Money uses integer piastres. A sale, invoice, stock deduction, payment and audit entry are committed together. Duplicate checkout requests reuse the original result. |
| Stock | Transactions lock stock to prevent concurrent overselling. Edits detect outdated versions. Adjustments require a reason and create stock-movement history. IMEI stock is limited to one unit. |
| Payments | Cash checkout records manual collection. Bank/card/wallet/credit invoices remain unpaid until a manager verifies receipt. The application does not transfer money. |
| Returns | Managers can record full returns/refunds or void unpaid sales, restoring stock and preserving history. Duplicate reversals are rejected. Partial returns are not implemented. |
| Access | Staff, manager and administrator permissions are enforced on the server. Staff do not receive purchase costs, expense data or other cashiers' invoices. Registration requires admin approval. |
| Authentication | Passwords are hashed, login attempts are limited, sessions expire, and role/status/password changes revoke old sessions. Internal errors hide implementation details. |
| Operational records | Repair status, customer/supplier details, employee attendance, paid expenses and payroll entries are stored and auditable. Archive/restore replaces destructive deletion. |
| Reporting | Server totals cover all history rather than only the visible list. Today/month/year use Cairo calendar boundaries. Revenue excludes tax and returned/voided sales. Net profit deducts item cost and recorded expenses. |
| Backups | Admin operational exports and full database backup/restore scripts are supplied. Restore refuses the production database and nonempty destinations. Automatic off-site scheduling is not enabled. |

## Corrections made with this design restoration

- Discount allocation now uses proportional largest remainders with a stable product-ID tie-break. It cannot put a negative net value/tax on a cheap or free last item, and scanning order does not change the total.
- Dashboard daily, monthly and year-to-date figures are calculated on the server using Cairo dates, including daylight-saving boundaries.
- Today's/monthly/yearly sales include completed checkouts whether paid or unpaid, excluding returned/voided invoices. They do not include separate repair estimates as revenue.
- Outstanding invoices show unpaid total and count. Recorded balance is all recorded receipts minus refunds and paid expenses, with no assumed opening balance.

## Verification and boundaries

29 November: TypeScript and production build pass; 25 unit/API tests pass. Desktop (1297×763) and mobile (390×844) checks use local read-only fixtures; all 12 module destinations and the product form open without JavaScript errors or horizontal mobile overflow. Earlier 20 November isolated TiDB verification passed 15 operational scenarios, plus backup restore and password-change checks. Those earlier checks are not represented as a fresh full end-to-end run.

The original `Nematollah_Full_Project.zip` remains unchanged. SHA-256: `a1937a4453da81ad502319d6b5717b9e307b9b089675a734edea427c27c1f9c6`. This upgrade modifies the separate working project only. Restoring and running any source copy independently requires its own database and credentials; this archive contains no active credentials.

Still outside this release: optional MFA, scheduled off-site backups, integrated payment processing, tax-authority certification, partial returns and repair billing. The system represents one shared business workspace. The UI caps history lists at 10,000 records (100,000 sale lines), while summary totals and full backups cover all records.

## Production release

Restored-design deployment: `dpl_5MFibJmPDJTUzAKnqbMXoB7CxJ9i` (READY). Live address: https://nematollah-store-suite-kappa.vercel.app . No database migration or business-data replacement was required for this design restoration.

## Larger-data test follow-up — 29 November 2026

The requested fivefold synthetic dataset exposed horizontal dashboard overflow on narrow phones when currency totals became large. KPI grid tracks now allow shrinking, currency type scales on phones, and screens narrower than 361px use one card per row. The desktop mint/forest-green design and all business logic remain unchanged. See the separate Nematollah Test Report for live usage results and timing measurements.
