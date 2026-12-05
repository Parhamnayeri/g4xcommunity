# Owner Finance Center — Financial Architecture & Treasury Overlap Audit

**Audit Baseline Commit:** `f7afcc433cb16d92717249d92db74cd29a4b362b`  
**Phase:** `TASK-004.1` (Foundation, Financial Architecture Audit, Navigation & Read-Only Overview)

---

## 1. Executive Summary

The G4X Community platform currently spreads financial state across multiple database models, services, and legacy UI workspaces (`FinancialManagementWorkspace` with 15 sub-tabs and `AdminFinanceOverviewWorkspace`). Several balance stores track overlapping concepts under different tables or currencies, and some legacy overview aggregators include technical clearing accounts or conflate order-level fee revenue with net profit.

`TASK-004.1` establishes a clean **Owner Finance Center** at `/owner?tab=finance` with 5 primary sections (`overview`, `accounts`, `transactions`, `payments`, `advanced`), a strict **read-only, non-overlapping Overview** backed by `GET /api/owner/finance-center/overview`, and preserved access to all existing financial workflows via scoped adapters.

---

## 2. Authoritative Financial Source-of-Truth Matrix

| Domain | Prisma Model(s) | Backend Service(s) | Primary Route(s) | Unit / Precision |
| :--- | :--- | :--- | :--- | :--- |
| **Platform & Internal Accounts** | `FinancialAccount` | `src/services/financialAccountService.ts` | `/api/admin/financial-accounts*` (`financialAccountRoutes.ts`), `/api/owner/finance-center/overview` | `USD`: integer cents (`BigInt`); `IRR`: integer Tomans (`BigInt`) |
| **Financial Transactions** | `FinancialTransaction` | `src/services/financialAccountService.ts` | `/api/admin/financial-accounts/transactions`, `/api/admin/financial-accounts/:id/transactions` | `USD`: integer cents; `IRR`: integer Tomans |
| **Double-Entry Ledger (Phase 1)** | `FinancialLedgerEntry` | `src/services/financialLedgerService.ts` | `/api/admin/financial-ledger*` (`financialLedgerRoutes.ts`) | `USD` cents / `IRR` Tomans |
| **Internal Transfers & FX** | `InternalTransfer`, `ExchangeRate` | `src/services/financialTransferService.ts` | `/api/admin/financial-accounts/transfers*`, `/exchange-rates*` | Source/Dest minor units + float rate |
| **Platform Withdrawals** | `PlatformWithdrawal` | `src/services/financialTransferService.ts` | `/api/admin/financial-accounts/withdrawals*` | `USD` cents / `IRR` Tomans |
| **Balance Reconciliation** | `BalanceReconciliationRecord` | `src/services/financialLedgerService.ts` | `/api/admin/financial-ledger/reconciliations*` | `USD` cents / `IRR` Tomans |
| **Legacy Platform Accounts** | `PlatformAccount`, `Order` | `src/web/adminPortalRoutes.ts` (`handleOwnerFinanceOverview`) | `/api/owner/finance/overview` | `USD` integer cents |
| **Site Treasury Config** | `SystemFinancialConfig` (`site_treasury_usdt`, `site_treasury_irt`, `admin_usd_irt_rate`) | `src/web/ownerPortalRoutes.ts` | `/api/owner/treasury`, `/api/owner/treasury/adjust`, `/api/owner/overview` | `USDT`: decimal string; `IRT`: rounded integer Toman |
| **User Wallets (V1)** | `Wallet` (`balanceUsd`, `escrowUsd`, `balanceUsdt`, `balanceIrt`) | `src/web/routes.ts`, `src/services/*` | `/api/withdrawals/overview`, `/api/owner/wallets-ledgers` | `USD`/`USDT`: float dollars; `IRT`: float Tomans |
| **User & Booster Wallets (V2)** | `WalletV2`, `LedgerEntryV2` | `src/web/routes.ts`, `src/web/adminPortalRoutes.ts` | `/api/owner/wallets-ledgers`, `/api/admin/wallets-v2*` | `USD` integer cents (`*Cents`) |
| **Advertiser Funding / Deposits** | `AdvertiserFundingRequest`, `DepositIntent` | `src/web/routes.ts`, `src/web/adminPortalRoutes.ts` | `/api/admin/funding-requests*`, `/api/deposits*` | `targetUsdCents` (cents) + `externalAmountUnits` |
| **Booster Withdrawals** | `BoosterWithdrawalRequest` | `src/web/routes.ts` | `/api/admin/withdrawals*`, `/api/withdrawals*` | `requestedUsdCents`, `netUsdCents` (cents) |
| **Snapshots, Analytics & Reports** | `FinancialSnapshot` | `src/services/financialSnapshotsAndAnalyticsService.ts` | `/api/admin/financial-analytics*`, `/api/admin/financial-reports*` | `USD` cents / `IRR` Tomans |

---

## 3. Currency & Precision Conventions

1. **USD (`currency: 'USD'`):**
   - Stored as **integer cents** (`1 USD = 100 minor units`) in `FinancialAccount`, `FinancialTransaction`, `FinancialLedgerEntry`, `InternalTransfer`, `PlatformWithdrawal`, `BalanceReconciliationRecord`, `WalletV2`, `PlatformAccount`, `BoosterWithdrawalRequest`, `AdvertiserFundingRequest`, and `Order`.
   - Legacy `Wallet` (`wallets` table) stores `balanceUsd` and `escrowUsd` as `Float` dollars — converted to integer cents (`Math.round(val * 100)`) only when displaying side-by-side liability totals.
2. **Toman / IRR (`currency: 'IRR'`):**
   - In `FinancialAccount`, `FinancialTransaction`, `FinancialLedgerEntry`, `InternalTransfer`, `PlatformWithdrawal`, and `BalanceReconciliationRecord`, the `currency` code `'IRR'` is **documented and formatted as integer Tomans (`IRT`)**, where `1 Toman = 10 Rials` (`formatFinancialAmount` in `src/services/financialAccountService.ts` formats `'IRR'` as `${num} تومان`).
   - `SystemFinancialConfig` key `site_treasury_irt` also stores Toman values.
3. **USDT:**
   - `SystemFinancialConfig` key `site_treasury_usdt` stores a decimal string representing USDT.
   - **Rule:** USD and USDT are distinct assets/currencies and must **never** be summed together.
4. **Exchange Rate:**
   - Stored in `ExchangeRate` (`fromCurrency: 'USD'`, `toCurrency: 'IRR'`) and mirrored to `SystemFinancialConfig` (`key: 'admin_usd_irt_rate'`, fallback `90000`).

---

## 4. Account & Treasury Overlap Findings

### Overlap 1 — Technical Clearing Accounts Included in Legacy Sums
- `financialAccountService.ts` (`ensureDefaultFinancialAccounts`) seeds 12 canonical `FinancialAccount` rows:
  - **5 `PLATFORM` (USD):** `g4x_direct`, `eldorado_main`, `skycoach_main`, `overgear_main`, `kingboost_main`
  - **7 `INTERNAL`:** `wallet_usd_treasury` (`USD`), `wallet_toman_main`, `bank_mellat_corporate`, `bank_saman_ops`, `cash_tehran_vault` (`IRR`/Tomans), plus **2 technical clearing accounts**: `clearing_adjustment_usd` (`USD`) and `clearing_adjustment_irr` (`IRR`).
- **Issue:** `getPlatformBalanceOverview()` sums all `INTERNAL` USD accounts (including `clearing_adjustment_usd`), and `getTomanAccountsOverview()` sums all `IRR` accounts (including `clearing_adjustment_irr`).
- **TASK-004.1 Resolution:** The Finance Center Overview filters `clearing_adjustment_usd` and `clearing_adjustment_irr` out of spendable USD and Toman operating totals and displays technical clearing balances separately with an explanatory note.

### Overlap 2 — Dual External Platform Balance Stores (`FinancialAccount` vs. `PlatformAccount`)
- External platform balances exist in **two separate models**:
  1. `FinancialAccount` rows with `category: 'PLATFORM'` (manually/operationally tracked via `FinancialTransaction`, `InternalTransfer`, `PlatformWithdrawal`).
  2. `PlatformAccount` rows queried by `/api/owner/finance/overview` (`adminPortalRoutes.ts`), which also includes `g2g_main` and computes `G4X Direct` available balance from `Order` fee revenue rather than `FinancialAccount.currentBalance`.
- **TASK-004.1 Resolution:** Do not merge or sum `FinancialAccount` Platform balances with `PlatformAccount` balances. The Overview lists `FinancialAccount` Platform accounts as the operational account view and surfaces `PlatformAccount` totals separately when needed for reconciliation.

### Overlap 3 — `wallet_usd_treasury` vs. `site_treasury_usdt`
- `wallet_usd_treasury` (`FinancialAccount`, `USD`) and `site_treasury_usdt` (`SystemFinancialConfig`, `USDT`) are unlinked and denominated in different currencies (`USD` vs. `USDT`). They are displayed in separate sections.

### Overlap 4 — `FinancialAccount` Toman Accounts vs. `site_treasury_irt`
- `wallet_toman_main` / bank / cash `IRR` accounts in `FinancialAccount` and `site_treasury_irt` in `SystemFinancialConfig` are separate unlinked stores. Both are displayed distinctly without summing across systems.

---

## 5. Assets vs. User Liabilities & Net Profit Policy

- **Platform-Controlled Assets:** `FinancialAccount` (`PLATFORM` and non-clearing `INTERNAL` accounts), `SystemFinancialConfig` (`site_treasury_usdt`, `site_treasury_irt`).
- **User & Booster Liabilities (NOT Platform Assets):**
  - `WalletV2` (`availableCents`, `reservedCents`, `pendingEarningsCents`, `confirmedEarningsCents`)
  - Legacy `Wallet` (`balanceUsd`, `escrowUsd`, `balanceUsdt`, `balanceIrt`)
  - Pending `BoosterWithdrawalRequest` (`RESERVED`, `UNDER_ADMIN_REVIEW`, `PROCESSING`, `REQUESTED`, `USER_CONFIRMED`) and pending `PlatformWithdrawal` (`PENDING`, `PROCESSING`).
- **Net Profit Policy:**
  - `/api/owner/finance/overview` computes `netPlatformProfitMinor` strictly from `Order` fee revenue (`platformFeesMinor`), and `financialSnapshotsAndAnalyticsService.ts` `getProfitAndLossReport` only computes order-level `gross - fees - booster`. Neither incorporates all operating expenses, FX losses, or manual adjustments.
  - Therefore, **All-Time Net Profit is explicitly marked as Unavailable** on the Finance Center Overview rather than fabricated from gross volume or fee revenue.

---

## 6. Authorization & Security Audit Matrix

| Route Group / File | Middleware / Guard | Permitted Roles | Security Notes |
| :--- | :--- | :--- | :--- |
| `/api/owner/overview`, `/treasury`, `/treasury/adjust`, `/finance/overview`, `/finance-center/overview`, `/financial-config`, `/wallets-ledgers`, `/audit-logs`, `/security-health`, `/backups*` | `requireAuth` + `requireOwnerPortalAccess` (`adminPortalRoutes.ts` / `ownerPortalRoutes.ts`) | `owner` ONLY (`403` for `admin`, `manager`, `staff`, `member`) | Strict Owner-only enforcement; `Cache-Control: no-store` on `/api/owner/finance-center/overview`. |
| `/api/admin/financial-accounts*` (`financialAccountRoutes.ts`) | `requireAdminPortalAccess` (`adminPortalRoutes.ts`) | `owner`, `manager`, `admin` | **TASK-004.2 Security Finding:** Mutating endpoints (`POST /adjustments`, `POST /transfers`, `POST /withdrawals`, `POST /`, `PATCH /:id`) currently rely on `requireAdminPortalAccess` without `requireCsrf` or `requireFinancialTier('FINANCIAL_ADMIN')`. Flagged for hardening in TASK-004.2/004.3. |
| `/api/admin/financial-ledger*` (`financialLedgerRoutes.ts`) | `requireAdminPortalAccess` + `requireFinancialTier` | Tiered (`owner` / `manager` / `admin`) | Enforces `FINANCIAL_VIEWER` / `FINANCIAL_ADMIN` tier checks. |
| `/api/admin/financial-reports*` (`financialReportingRoutes.ts`) | `requireAdminPortalAccess` | `owner`, `manager`, `admin` | Read/export reporting endpoints. |
| `/api/admin/financial-analytics*` (`financialAnalyticsRoutes.ts`) | `resolveSessionUser` + `hasFinancialPermission` | Tiered | Enforces financial permission tier checks. |

---

## 7. Phase Scope & Handoff Boundaries

- **TASK-004.1 (This Phase):** Architecture audit, 5-section Finance Center navigation (`overview`, `accounts`, `transactions`, `payments`, `advanced`), read-only Overview backed by `GET /api/owner/finance-center/overview`, identity-scoped pre-effect frontend state isolation, and scoped adapter preservation of all 15 legacy `FinancialManagementWorkspace` workflows + `AdminFinanceOverviewWorkspace`.
- **TASK-004.2 (Next Phase):** Unified account management, account creation, Money In, Money Out, balance correction, and tightening CSRF/tier guards on mutating account routes.
- **TASK-004.3:** Unified Transfers, Transaction History, Payments, and Withdrawal workflows.
- **TASK-004.4:** Advanced accounting reorganization, legacy cleanup, final security audit, and full regression verification.
