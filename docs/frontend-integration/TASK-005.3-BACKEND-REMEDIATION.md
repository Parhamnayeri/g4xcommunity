# TASK-005.3 — Backend Financial Integrity, Dependency Audit & CI Remediation Report

**Repository:** `https://github.com/Parhamnayeri/g4xcommunity`  
**Branch:** `fix/task-005-3-backend-release-blockers`  
**Pull Request (Backend):** `https://github.com/Parhamnayeri/g4xcommunity/pull/19`  
**Companion Frontend PR (Kept in Draft / Untouched):** `https://github.com/Parhamnayeri/g4xcommunity/pull/18` (`feat/task-005-frontend-production-integration`, HEAD `6348062c49001321581490a44a106772e303ca64`)  
**Original Baseline (`origin/main`):** `dc492a4efac63a9d7f8e817b8d5a0c99076ce8db`  
**Latest Code Implementation Commit (`test(finance)`):** `b9a0a01c8b206bfe008b9e768d3b4eece0c53ef0`  
**Verification Environment Safety:** All verification suites executed against disposable isolated SQLite databases with live financial gates disabled (`ESCROW_RELEASE_ENABLED=false`, `FINANCE_V2_LIVE_CREDITS_ENABLED=false`, `FINANCE_V2_LIVE_PAYOUTS_ENABLED=false`, `FINANCE_V2_P2P_SETTLEMENT_ENABLED=false`, `NOWPAYMENTS_LIVE_COLLECTION_ENABLED=false`, `RAIDERIO_LIVE_SYNC_ENABLED=false`).

---

## 1. Remediation Commit History

All changes were implemented on an isolated worktree branched cleanly from `origin/main` (`dc492a4efac63a9d7f8e817b8d5a0c99076ce8db`) without modifying `feat/task-005-frontend-production-integration` or production frontend UI components:

| Commit SHA | Message | Scope |
| :--- | :--- | :--- |
| `da889d5bb5ed0882a7d99a1684c20aeac5159670` | `fix(finance): align withdrawal fee policy and regression tests` | Fix A — USDT withdrawal fee policy expectation ($0.30 / 4970 net cents) |
| `830964c7646439fd0c90dea466b1f28033c5ca14` | `fix(withdrawal): enforce independent payout approval` | Fix B — IRT dual-reviewer authorization hardening & regression tests |
| `6a7e63614a2e680fee166137c6cf7a5562fdfb7c` | `fix(withdrawal): ensure atomic cancel and reject transitions` | Fix C — Atomic CAS & SQLite retry on cancel/reject + concurrency tests |
| `d3dc1f356674e590896d0bdd4cf61d16ec40553b` | `fix(exchange): preserve wallet and ledger consistency` | Fix D — `WalletV2` / legacy `Wallet` conditional debit, refund/settlement/dispute parity |
| `a2fe7a105336d8435d994b280f047edc30fcfa95` | `test(regression): update verified outdated assertions` | Aligned verified outdated regression expectations across legacy suites |
| `915211ec417020b8c80b16fe5c826ecf11385b53` | `test(orders): align Discord embed title and footer assertions` | Aligned `discord_order_suite.ts` #7 with `orderDiscordService.ts` embed layout |
| `2d9dbb5cf6a9167280701723d9f2e61ed1c6eb1f` | `fix(deps): resolve production dependency audit findings` | Resolved `GHSA-7589-6fvf-x4pw` (`effect`) and `GHSA-37g9-w4hg-h9qr` (`ws`) |
| `b9a0a01c8b206bfe008b9e768d3b4eece0c53ef0` | `test(finance): verify financial lifecycle compatibility` | Added `ExchangeEscrow` CAS guard in `adminCancelAndRefundTrade` + lifecycle tests `8.9`–`8.13` |
| *(HEAD commit)* | `docs(release): complete TASK-005.3 remediation report` | This remediation and release verification report |

---

## 2. Root Causes, Reproduction Evidence & Financial Behavior Before/After

### 2.1 Fix A — USDT Withdrawal Fee Inconsistency (Classification: B — Confirmed outdated test expectation)
- **Reproduction:** On unmodified `dc492a4`, `npm run test:beta:acceptance` Scenario 3.4 failed expecting `4960` net cents on a `5000`-cent gross USDT withdrawal while application logic returned `4970` cents.
- **Root Cause:** Authoritative withdrawal fee policy uses a `$0.30` (`30` cents) fixed USDT fee (`5000 - 30 = 4970` net cents), whereas Scenario 3.4 in `src/test/beta_web_and_core_acceptance_suite.ts` still asserted the legacy `$0.40` (`4960` cents) value.
- **Fix (`da889d5bb5ed0882a7d99a1684c20aeac5159670`):** Preserved the `$0.30` (`30` cents) backend integer minor-unit fee policy and updated `src/test/beta_web_and_core_acceptance_suite.ts` Scenario 3.4 expectation to `4970` cents.
- **Result:** `npm run test:beta:acceptance` passes `16 PASSED / 0 FAILED` (Exit `0`).

### 2.2 Fix B — IRT Dual Reviewer Validation (`reconcileIrtBankPayout`) (Classification: A — Confirmed application defect)
- **Reproduction:** `npm run test:withdraw` assertion `#83` failed; `reconcileIrtBankPayout` in `src/services/financeV2/payoutVerificationService.ts` allowed self-review or bypass of `FINANCE_V2_IRT_DUAL_AUTHORIZATION === 'true'` when options omitted dual-authorization flags or supplied an unauthorized/identical reviewer ID.
- **Root Cause:** `reconcileIrtBankPayout` lacked strict validation that:
  1. Primary `actorId` exists and holds `WITHDRAWAL_REVIEW` or `FINANCE_ADJUST` permission.
  2. `secondReviewerId` cannot equal `actorId`.
  3. Secondary reviewer holds `FINANCE_ADJUST` permission.
  4. `FINANCE_V2_IRT_DUAL_AUTHORIZATION === 'true'` cannot be bypassed via omitted options or `allowSingleReviewer`.
  5. Audit records capture the actual `secondReviewerId || undefined`.
- **Before -> After:** Previously, missing options or self-supplied second reviewer IDs could clear reconciliation/audit validation. After `830964c7646439fd0c90dea466b1f28033c5ca14`:
  - `reconcileIrtBankPayout` enforces primary permission checks, unconditionally rejects `secondReviewerId === actorId`, validates secondary `FINANCE_ADJUST` permission, enforces environment-level `FINANCE_V2_IRT_DUAL_AUTHORIZATION === 'true'` even when `requireDualAuthorization` is omitted or `allowSingleReviewer` is passed, and records genuine `secondReviewerId`.
  - `adminExecuteManualPayout` in `src/services/financeV2/boosterWithdrawalService.ts` forwards `requireDualAuthorization`.
  - Added regression assertions `87b`–`87g` in `src/test/withdraw_phase3_suite.ts` covering identical reviewer IDs, missing required second reviewer, unauthorized second reviewer, two valid independent reviewers, single-review compatibility when allowed, and zero financial mutation on rejection.
- **Result:** Assertions `#82`–`#87g` pass in `test:withdraw` (`120 PASSED | 0 FAILED`, Exit `0`).

### 2.3 Fix C — Concurrent Withdrawal Cancel & Reject (`boosterCancelWithdrawal` / `adminRejectWithdrawal`) (Classification: A — Confirmed application defect)
- **Reproduction:** `npm run test:withdraw` assertion `#100` exposed race conditions under concurrent `boosterCancelWithdrawal` and `adminRejectWithdrawal` on the same request, risking double reserve release, duplicate `WITHDRAWAL_REVERSE` / `AVAILABLE_RELEASE` ledger entries, or `SQLITE_BUSY` / write-conflict failures.
- **Root Cause:** State transitions were checked prior to update without atomic conditional database Compare-And-Swap (`updateMany`) across competing terminal states (`CANCELLED` / `REJECTED`) and lacked SQLite transient-lock retry handling inside transaction boundaries.
- **Before -> After (`6a7e63614a2e680fee166137c6cf7a5562fdfb7c`):**
  - Added `runWithdrawalTxWithRetry` in `src/services/financeV2/boosterWithdrawalService.ts` (up to 5 attempts retrying transient `P2034` / `SQLITE_BUSY` / `database is locked` / `write conflict` / `deadlock`; never retries domain errors).
  - Hardened `adminRejectWithdrawal` and `boosterCancelWithdrawal` with database-level conditional `updateMany` CAS transitions across permitted prior states plus latest-state recheck on `count === 0` so competing operations fail deterministically with domain errors instead of releasing funds twice.
  - Guarded `QUOTED` cancellation with atomic CAS and ensured balance reversals target `request.boosterId`.
  - Added 10-iteration concurrency and retry-idempotency regression tests `#101`–`#102` in `src/test/withdraw_phase3_suite.ts`.
- **Concurrency Result:** In `#101`–`#102`, across all 10 independent concurrent cancel-vs-reject iterations and retry paths, exactly one operation wins, the competing operation returns a predictable domain error, reserved funds are released once, zero duplicate ledger entries occur, and zero negative balances occur (`120 PASSED | 0 FAILED`, Exit `0`).

### 2.4 Fix D — Exchange Wallet & Legacy Wallet Lifecycle Consistency (`payTradeWithWallet` & Escrow Release/Refund) (Classification: A — Confirmed application defect)
- **Reproduction:** `payTradeWithWallet` in `src/services/exchangePaymentService.ts` checked `WalletV2.availableCents` while attempting to decrement both `WalletV2` and legacy `Wallet.balanceUsd`. When `WalletV2` held sufficient funds (`>= buyerTotalPayableCents`) but legacy `Wallet.balanceUsd` was lower, SQLite threw `CHECK constraint failed: wallets_positive_balances_check`. Conversely, blindly skipping legacy debit required ensuring downstream refunds/settlements/disputes never over-credit a legacy wallet that was not debited.
- **Before -> After (`d3dc1f356674e590896d0bdd4cf61d16ec40553b` + `b9a0a01c8b206bfe008b9e768d3b4eece0c53ef0`):**
  1. **`payTradeWithWallet` (`src/services/exchangePaymentService.ts`):**
     - Wrapped in `runExchangeTxWithRetry`.
     - Requires at least one wallet record (`Wallet` or `WalletV2`); rejects if both are missing without fabricating records.
     - Executes atomic `ExchangeTrade` CAS (`AWAITING_PAYMENT -> PAYMENT_CONFIRMED`) before balance debit.
     - Treats `WalletV2.availableCents` as authoritative whenever `WalletV2` exists; mirrors the debit onto legacy `Wallet` only if `wallet.balanceUsd >= totalPayableCents`.
     - Records `legacyWalletDebited` boolean in `ExchangeTradeEvent.metadataJson`.
     - Supports legacy-only wallets when `WalletV2` does not exist without fabricating `WalletV2`.
  2. **Escrow Cancel/Refund, Settlement & Dispute Parity (`src/services/exchangePaymentService.ts`, `src/services/exchangeSettlementService.ts`, `src/services/exchangeDisputeService.ts`):**
     - Added shared helpers `wasLegacyWalletDebitedForTrade` and `releaseBuyerWalletEscrowReservation`.
     - `adminCancelAndRefundTrade`, `approveFinalExchangeSettlement`, `resolveDisputeFullRefund`, and `resolveDisputePartialSplit` consult `wasLegacyWalletDebitedForTrade` so a trade that only debited `WalletV2` releases/credits only `WalletV2` and never mints phantom legacy `Wallet.balanceUsd`.
     - Historical pre-PR #19 trades lacking the `legacyWalletDebited` metadata flag default to symmetric `Wallet` + `WalletV2` reversal behavior (`8.11`).
     - Added atomic `tx.exchangeEscrow.updateMany({ where: { id: escrow.id, status: 'RESERVED' } })` CAS inside `adminCancelAndRefundTrade` before refunding buyer balances (`if (count === 0)` throws `409`), preventing concurrent double refunds (`8.13`).
  3. **Purchasing-Power Isolation Verified:** Checked across `payTradeWithWallet`, `payOrderFromWallet` (`src/services/orderLifecycleService.ts`), `boosterWithdrawalService.ts`, `walletRoutes.ts`, and `advertiserRoutes.ts`: whenever `WalletV2` exists, `WalletV2.availableCents` governs spend/withdrawal capacity, preventing leftover legacy `Wallet.balanceUsd` from duplicating purchasing power (`8.12`).

---

## 3. Classification of Existing Baseline Regression Suites (`TASK-005.3` Section 8)

All pre-existing failures observed prior to `fix/task-005-3-backend-release-blockers` were audited against authoritative policies on `dc492a4`:

| Suite | Assertion / Area | Classification | Authoritative Policy & Action Taken |
| :--- | :--- | :--- | :--- |
| `test:beta:acceptance` | Scenario 3.4 (`4960` vs `4970`) | **B** — Outdated expectation | Updated test to `$0.30` authoritative fee policy (`4970` cents). |
| `test:withdraw` | #83 IRT dual-reviewer bypass | **A** — App defect | Hardened `reconcileIrtBankPayout` + forwarded options + tests `87b`–`87g`. |
| `test:withdraw` | #100 Concurrent cancel vs reject | **A** — App defect | Added DB CAS + `runWithdrawalTxWithRetry` + tests `#101`–`#102`. |
| `test:withdraw` | #65 CSS token count in `tokens.css` | **B** — Outdated expectation | Updated #65 to assert 13 CSS token declarations in `frontend/src/styles/tokens.css` (`a2fe7a1`); verified not redesign-only. |
| `test:wallet` | Booster deposit capability / endpoint | **B** — Outdated expectation | Updated to match booster deposit-lock policy (`user.canDeposit === false`, `403 DEPOSIT_LOCKED_FOR_BOOSTER`) without weakening deposit permissions. |
| `test:spa-routing` | `/legacy*` routes | **B** — Outdated expectation | Aligned to Express `302 -> /` redirect policy (`server.ts`). |
| `test:native-admin` | `/KYCreview`, Admin advertiser queue, KYC doc permissions, Create Game text | **B** — Outdated expectation | Aligned to TASK-001 centralized `/KYCreview`, `admin` `200` / `staff` `403` on advertiser queue, `manager`/`admin` `200` & `staff`/`booster` `403` on KYC doc, and current button copy (`Create New Game` / `Create Game`). |
| `test:order-workspace` / `test:order-workspace:api` | Staff read-only view, assign permission, audit log masking, incomplete roster rejection | **B** — Outdated expectation | Aligned with `authorizationService.ts` (`ORDER_VIEW_PERMITTED` read-only with `auditLogs: []` and `403` on mutations, `staff` `assign` permission, `requireCompleteRegisteredRoster: true`, modal labels `Details & Actions` / `Activity Log` / `Confirm`). |
| `test:orders` | #7 Discord embed title & footer | **B** — Outdated expectation | Aligned with `orderDiscordService.ts` (`Order #<id>` in `embed.footer.text`, game name in `embed.title`/`description`). |

---

## 4. Dependency Security Remediation (`TASK-005.3.1`)

### 4.1 Audit Findings Before Remediation
On commit `915211ec417020b8c80b16fe5c826ecf11385b53`, GitHub Actions run `https://github.com/Parhamnayeri/g4xcommunity/actions/runs/50911079650` passed Steps 1–26 and failed exclusively on Step 27 (`npm audit --omit=dev`, Exit `1`), reporting **4 high-severity vulnerabilities**:
1. **`GHSA-7589-6fvf-x4pw`** — `effect <=3.22.0` (`Schema.TemplateLiteral` ReDoS; patched `>=3.22.1`). Pulled via `prisma@6.19.3 -> @prisma/config@6.19.3` (which pinned `"effect": "3.21.0"`).
2. **`GHSA-37g9-w4hg-h9qr`** — `ws 8.0.0 - 8.22.2` (installed `8.22.0`; DoS via unbounded automatic pong; patched `>=8.23.0`). Pulled via `discord.js@14.27.0 -> @discordjs/ws@1.2.3` (`ws@"^8.17.0"`).

### 4.2 Remediation & Version Matrix (`2d9dbb5cf6a9167280701723d9f2e61ed1c6eb1f`)
No `--force` audit flags, Prisma v7 breaking major upgrade, CI severity lowering, or audit suppression were used.

| Package | Before | After | Resolution Mechanism |
| :--- | :--- | :--- | :--- |
| `prisma` | `6.19.3` | `6.19.3` | Unchanged (final Prisma v6 release) |
| `@prisma/client` | `6.19.3` | `6.19.3` | Unchanged, aligned with `prisma@6.19.3` |
| `@prisma/config` | `6.19.3` | `6.19.3` | Parent preserved; narrow nested override applied |
| `effect` | `3.21.0` | `3.22.6` | Scoped `overrides["@prisma/config"].effect = "^3.22.1"` in `package.json` |
| `ws` | `8.22.0` | `8.23.4` | Compatible lockfile update (`npm update ws --package-lock-only`) |

- **Audit Before (`915211ec`):** `npm audit --omit=dev` -> **4 high vulnerabilities** (Exit `1`).
- **Audit After (`2d9dbb5c` & `b9a0a01c`):** `npm audit --omit=dev` -> **`found 0 vulnerabilities`** (Exit `0`).
- **Note on Dev Dependencies:** Full `npm audit` (including devDependencies) locally shows `4 vulnerabilities (3 moderate, 1 critical)` outside production runtime; CI enforces `npm audit --omit=dev`.
- **Compatibility Guard:** `scripts/test-dependency-compatibility.cjs` was extended to assert `effect >= 3.22.1 && < 4.0.0` under `@prisma/config` and `ws >= 8.23.0 && < 9.0.0` under `@discordjs/ws`.

---

## 5. Files Modified (`dc492a4efac63a9d7f8e817b8d5a0c99076ce8db..HEAD`)

- `package.json`
- `package-lock.json`
- `scripts/test-dependency-compatibility.cjs`
- `scripts/test-native-admin.cjs`
- `scripts/test-order-workspace.cjs`
- `src/services/exchangeDisputeService.ts`
- `src/services/exchangePaymentService.ts`
- `src/services/exchangeSettlementService.ts`
- `src/services/financeV2/boosterWithdrawalService.ts`
- `src/services/financeV2/payoutVerificationService.ts`
- `src/test/beta_web_and_core_acceptance_suite.ts`
- `src/test/discord_order_suite.ts`
- `src/test/exchange_phase5_payment_and_escrow_suite.ts`
- `src/test/native_admin_migration_suite.ts`
- `src/test/order_workspace_suite.ts`
- `src/test/spa_routing_suite.ts`
- `src/test/wallet_phase5_suite.ts`
- `src/test/withdraw_phase3_suite.ts`
- `docs/frontend-integration/TASK-005.3-BACKEND-REMEDIATION.md` (new report)

No production frontend files under `frontend/src/` were altered.

---

## 6. Clean Install, Prisma Compatibility & Full Verification Results

### 6.1 Clean Isolated Worktree Verification (Commit `b9a0a01c8b206bfe008b9e768d3b4eece0c53ef0`)
Executed in a fresh detached worktree (`wt-clean-verify`) with zero pre-existing `node_modules` (subsequently removed):
- `npm ci`: Exit `0`
- `npx prisma generate`: Exit `0` (`Generated Prisma Client (v6.19.3)`)
- `npm run build` (`prisma generate && tsc && vite build`): Exit `0` (`179 modules transformed`)
- `npm audit --omit=dev`: Exit `0` (`found 0 vulnerabilities`)
- `npm ls prisma @prisma/client @prisma/config effect ws`: Exit `0` (`prisma@6.19.3`, `@prisma/client@6.19.3`, `@prisma/config@6.19.3`, `effect@3.22.6`, `ws@8.23.4`)
- `npm run test:dependency-compatibility`: Exit `0` (4/4 compatibility checks passed)

### 6.2 Regression, Database, Concurrency & Wallet Lifecycle Verification (Commit `b9a0a01c8b206bfe008b9e768d3b4eece0c53ef0`)
Each DB-backed suite ran against its own freshly migrated (`prisma migrate deploy`) and seeded (`src/database/seed.ts`) disposable SQLite file:

| Suite / Command | Observed Result | Exit Code |
| :--- | :--- | :---: |
| `npx tsc --noEmit` | Clean TypeScript check | `0` |
| `npm run build` | `prisma generate && tsc && vite build` succeeded | `0` |
| `npm run test:dependency-compatibility` | 4/4 compatibility checks passed | `0` |
| `npm run test:permissions` | `27 PASSED / 0 FAILED` | `0` |
| `npm run test:treasury-access` | `ALL TASK-002 SITE TREASURY SECURITY TESTS PASSED (100%)` | `0` |
| `npm run test:exchange:reorg` | `75 passed, 0 failed` | `0` |
| `npm run test:exchange:frontend` | `20 passed, 0 failed` | `0` |
| `npm run test:finance:foundation` | Backend + frontend behavioral assertions passed | `0` |
| `npm run test:finance:accounts` | Backend + frontend behavioral assertions passed | `0` |
| `npm run test:finance:transactions` | Backend + frontend behavioral assertions passed | `0` |
| `npm run test:finance:final` | Backend + frontend final suites passed | `0` |
| `npm run test:discord-order-workflow` | `35 PASSED, 0 FAILED` | `0` |
| `npm run test:beta:acceptance` | `Total: 16 \| Passed: 16 \| Failed: 0` | `0` |
| `npm run test:withdraw` | `120 PASSED \| 0 FAILED` (incl. Fix B `87b`–`87g` & Fix C concurrency `#101`–`#102`) | `0` |
| `npm run test:orders` | `20 PASSED \| 0 FAILED` | `0` |
| `npm run test:security` | `17 PASSED / 0 FAILED` | `0` |
| `npm run test:integrity` | `14 PASSED / 0 FAILED` | `0` |
| `npm run test:escrow` | `17 PASSED / 0 FAILED` | `0` |
| `npm run test:payments` | `Passed: 60, Failed: 0` | `0` |
| `npm run test:dashboard` | `34 PASSED \| 0 FAILED` | `0` |
| `npm run test:migration:safety` | `All 28 Migration & Reconciliation Safety Tests Passed! (100%)` | `0` |
| `npx ts-node src/test/exchange_phase5_payment_and_escrow_suite.ts` | `75 PASSED, 0 FAILED` (incl. Scenarios `8.1`–`8.13`) | `0` |
| `npm run test:wallet` | `ALL WEBSITE PHASE 5 TESTS COMPLETED SUCCESSFULLY (7/7 suites)` | `0` |
| `npm run test:spa-routing` | `103 passed` | `0` |
| `npm run test:native-admin` | `53 native admin checks passed` (isolated `task3_s6.db`) | `0` |
| `npm run test:native-admin:react` | `12 React migration checks passed` | `0` |
| `npm run test:order-workspace` | `16 regression checks passed` | `0` |
| `npm run test:order-workspace:api` | `40 API regression checks passed` (isolated `task2_s6.db`) | `0` |
| `npm run test:rules-cms` | `60 PASSED, 0 FAILED` | `0` |
| `npm run test:discord-commands` | `160/160 tests passed` | `0` |
| `npm run test:booster-hub` | `27 PASSED, 0 FAILED` | `0` |
| `npm run test:beta:operational` | `Beta Operational Suite: 6 \| Passed: 6 \| Failed: 0` | `0` |
| `npm audit --omit=dev` | `found 0 vulnerabilities` | `0` |

**Explicitly Noted Incomplete / Excluded Local Checks:**
- `npm run test:discord-lab:safety` was stopped after >2 minutes with no progress locally and is **not** counted as passed.
- GitHub Actions CI for this final commit will be monitored immediately after pushing and recorded on PR #19 and in the final TASK-005.3.1 response.

---

## 7. Remaining Issues & Readiness for `TASK-005.4`

- **Backend / CI Release Blockers:** Resolved on `fix/task-005-3-backend-release-blockers` (pending final GitHub Actions CI run confirmation on the pushed HEAD).
- **Frontend Scope Deferred to `TASK-005.4` (Intentional Out-of-Scope Items):**
  - Pre-existing `npx tsc -p frontend/tsconfig.json --noEmit` errors (9 errors present on `dc492a4` across `ExchangeOperationsWorkspace.tsx`, `AdminPage.tsx`, `ExchangeTradeDetailPage.tsx`, and `ExchangeTransactionDetailsPage.tsx`; note `npm run build` runs `tsc` using root `tsconfig.json` and passes cleanly).
  - Rebasing / synchronizing PR #18 (`feat/task-005-frontend-production-integration`, currently Draft) onto updated `main` after PR #19 is reviewed and merged, followed by final browser E2E and `TASK-005.4` verification.
- **Readiness Verdict:** Backend fixes and dependency security remediation are complete for PR #19 merge review once the final pushed commit passes all GitHub Actions CI checks. Once PR #19 merges to `main`, `TASK-005.4` can safely synchronize PR #18.

---

## 8. Rollback Instructions

If PR #19 introduces any unexpected issue after merge to `main`:
1. Revert the PR #19 merge commit (or revert commits `b9a0a01c` through `da889d5b` in reverse order) back to baseline `dc492a4efac63a9d7f8e817b8d5a0c99076ce8db`:
   ```bash
   git revert --no-commit dc492a4efac63a9d7f8e817b8d5a0c99076ce8db..HEAD
   # Or revert individual feature/fix merge commit cleanly:
   git revert -m 1 <PR19_MERGE_COMMIT_SHA>
   ```
2. Run `npm ci && npx prisma generate && npm run build` to restore exact prior lockfile and build state. No schema migrations or irreversible database changes were introduced by PR #19 (`prisma/schema.prisma` and `prisma/migrations/` are unchanged).
