# Frontend Production Integration Plan (`TASK-005`)

## 1. Repository Baseline & Commit SHAs
- **Authoritative Target Repository (`Parhamnayeri/g4xcommunity`)**:
  - Branch: `main` -> Integration Branch: `feat/task-005-frontend-production-integration`
  - Starting Commit SHA: `dc492a4efac63a9d7f8e817b8d5a0c99076ce8db`
- **Visual Source Repository (`kimiakhosravanii/g4x-frontend-lab`)**:
  - Branch: `main`
  - Source Commit SHA: `c58330871dfe66408ebcb5319c02d79e22f0dcf7`
- **Authoritative Rules**:
  - Production repo is authoritative for backend, APIs, auth/sessions, RBAC, financial logic, DB schema, Discord integrations, and TASK-001 through TASK-004 protections.
  - `g4x-frontend-lab` is authoritative for visual design tokens, gradient canvas, glassmorphism, redesigned layouts/components, responsive styling, and public artwork/favicons.

---

## 2. Pre-Integration Baseline (`dc492a4efac63a9d7f8e817b8d5a0c99076ce8db`)
- `npx tsc --noEmit`: **PASS** (`exit 0`)
- `npx tsc -p frontend/tsconfig.json --noEmit`: **9 pre-existing errors** in 4 untouched files (`ExchangeOperationsWorkspace.tsx`, `AdminPage.tsx`, `ExchangeTradeDetailPage.tsx`, `ExchangeTransactionDetailsPage.tsx`); **0 errors** in Finance Center files.
- `npm run build:frontend`: **PASS** (`exit 0`)
- `npm run test:finance:foundation` / `accounts` / `transactions` / `final`: **PASS**
- `npm run test:permissions` (`27/27`), `test:treasury-access`, `test:exchange:reorg` (`75/75`), `test:exchange:frontend` (`20/20`), `test:escrow` (`17/17`), `test:dependency-compatibility`: **PASS**
- Pre-existing baseline failures (unrelated to TASK-005):
  - `test:spa-routing`: fails on `/legacy` redirect (`exit 1`); all concrete routes pass.
  - `test:native-admin`: requires isolated `task3*.db` / `release_fixture.db` env.
  - `test:native-admin:react`: stale assertion expecting `/management/kyc` after TASK-001 centralized KYC at `/KYCreview`.
  - `test:order-workspace`: pre-existing `['view_diagnostics', 'assign']` vs `['view_diagnostics']` assertion mismatch.
  - `test:security` / `test:integrity`: fail locally without isolated HTTP/DB env due to `.env` `COOKIE_SECURE=true` and local dev SQLite lacking CHECK constraint.

---

## 3. Structural Comparison Summary
Comparing `frontend/src/` vs `g4x-frontend-lab/src/` (CRLF/LF normalized):
- **Identical**: 166 files
- **Modified (in both)**: 25 files
- **Only in `g4x-frontend-lab`**: 48 files (39 redesigned UI/navigation/type/style files + 9 mock/dev-only files)
- **Only in Production `frontend/src`**: 0 files
- **Public Assets (`public/`)**: 0 in production vs 33 in `g4x-frontend-lab` (32 brand/game/role/rules `.webp`/`.png`/`.ico` assets + 1 Netlify `_redirects` file to exclude).

---

## 4. Security & Dependency Differences
- **Mock / Dev Isolation (CRITICAL)**:
  - `g4x-frontend-lab` contains `src/mock/*` (`mockManager.ts`, `mockData.ts`, `mockProfiles.ts`, `dashboardData.ts`, `devRouteCatalog.ts`, `initialPolicy.ts`), `src/config/env.ts`, `src/pages/DevLoginPage.tsx`, and `src/components/common/DevToolbar.tsx`.
  - Production MUST **exclude** all 9 mock/dev files and strip all imports of `config/env`, `mock/*`, `DevToolbar`, and `DevLoginPage` from `App.tsx`, `useAuth.tsx`, `api.ts`, `DashboardLayout.tsx`, `DashboardPage.tsx`, `RulesPage.tsx`, `WalletPage.tsx`, `WithdrawPage.tsx`, `components/dashboard/**`, and `components/wallet/redesign/**`.
  - Pure TypeScript interfaces from `mock/dashboardData.ts` (`ActiveOrder`, `KpiCardData`, `RecentActivityItem`, `ChartDataPoint`, `DashboardUser`, `DashboardNotification`) will be relocated to `frontend/src/types/dashboard.ts`.
  - Static fallback policy `DEFAULT_PUBLIC_POLICY` from `mock/initialPolicy.ts` will be moved to `frontend/src/utils/defaultPublicPolicy.ts` (zero mock runtime).
- **Dependencies**:
  - Add `"lucide-react": "^1.80.0"` to root `package.json` `dependencies` (matching `g4x-frontend-lab`).
  - Preserve React `18.3.1`, `react-router-dom`, Vite `8.3.5`, TypeScript `5.3.3`, Prisma, Discord.js, and production `vite.config.ts` (including `/api`, `/auth`, `/OwnerGate`, `/ownergate`, `/legacy` proxies and `frontend/dist` output).

---

## 5. Route & API Contract Comparison
- All 34+ production routes (`/`, `/rules`, `/privacy`, `/dashboard`, `/wallet`, `/withdraw`, `/profile`, `/profile/kyc`, `/booster/settings`, `/settings`, `/discord-commands`, `/advertiser`, `/exchange`, `/exchange/dashboard`, `/exchange/orders/:id`, `/exchange/trades/:tradeId`, `/exchange/transactions/:tradeId`, `/exchanger`, `/exchanger-portal`, `/exchange-portal`, `/gold-exchange`, `/orders`, `/staff`, `/management`, `/management/orders`, `/management/applications`, `/KYCreview`, `/admin`, `/admin/applications`, `/admin/games`, `/admin/discord`, `/admin/orders`, `/owner`, `/owner/exchange`, `/owner/orders`, `/owner/finance`, `/owner/games`, `/owner/discord`, `/owner/users`, `/owner/website`) are preserved.
- `/dev/login` is **NOT** registered in production `App.tsx`.
- `/management/kyc` redirects to `/KYCreview` if retained, keeping `/KYCreview` as the single authoritative KYC Review portal.
- All backend API paths, CSRF headers (`x-csrf-token`), `credentials: 'include'`, `TreasuryRequestTracker`, `ExchangeRequestTracker`, and `FinanceRequestTracker` remain intact.

---

## 6. File Classification Matrix

| Category / Files | Classification | Rationale |
|---|---|---|
| `public/assets/**`, `public/favicon*` (32 files) | **COPY** | Brand logos, mascot, game/role/rules artwork, favicons |
| `public/_redirects` | **EXCLUDE** | Netlify-specific; Express serves `frontend/dist` |
| `index.html` | **MERGE** | Copy favicon links & body gradient/dark styling; preserve production title/metadata |
| `src/config/env.ts`, `src/mock/*` (6 files), `DevToolbar.tsx`, `DevLoginPage.tsx`, `vite-env.d.ts` | **EXCLUDE** | Mock/dev-only runtime must never ship in production |
| `src/styles/tokens.css`, `global.css`, `components.css`, `exchangeOverview.css` | **COPY / MERGE** | Adopt lab design system while preserving production workspace modal/grid classes |
| `src/main.tsx` | **MERGE** | Import `tokens.css`, `global.css`, `components.css`, `exchangeOverview.css` |
| `src/components/dashboard/**` (15 files), `wallet/redesign/**` (11 files), `exchange/overview/**` (5 files), `landing/*` (2 files), `ui/GlowCrackButton.tsx`, `admin/navigation/*` (2 files), `owner/navigation/*` (2 files) | **NEW** (with type import cleanup) | Transfer redesigned UI; point dashboard types to `frontend/src/types/dashboard.ts` |
| `src/hooks/useAuth.tsx`, `src/services/api.ts` | **PRESERVE** | Authoritative production auth, session cookies, CSRF, and error handling |
| `src/App.tsx` | **MERGE** | Preserve all production routes; omit `DevLoginPage`, `DevToolbar`, `config/env` |
| `src/components/layout/{DashboardLayout,Header,Footer}.tsx`, `src/components/brand/Logo.tsx` | **MERGE** | Adopt redesigned shell & glassmorphism; strip mock/env imports; keep strict auth & `hasRole` gates |
| `src/pages/{DashboardPage,LandingPage,RulesPage,WalletPage,ExchangeOverviewPage,AdminPage,OwnerPage}.tsx` | **MERGE** | Adopt redesigned layouts & navigation; strip mock/env imports; keep production API & TASK-001–004 guards |
| `src/pages/{WithdrawPage,ProfileKycPage,ExchangeTradeDetailPage}.tsx`, `src/components/wallet/CryptoDepositPanel.tsx`, `src/components/admin/ExchangeOperationsWorkspace.tsx` | **INSPECT & MERGE** | Inspect exact diffs; preserve `TreasuryRequestTracker` & production contracts |
| `src/types/{auth,games}.ts` | **MERGE** | Additive compatible UI fields only (e.g. `Game.imageUrl`) |
| Remaining 166 identical `frontend/src/**` files | **PRESERVE** | Already identical across both repos |

---

## 7. Integration Risks & Mitigations
1. **Mock type leakage (`mock/dashboardData.ts`)**: Mitigated by moving pure TS interfaces into `frontend/src/types/dashboard.ts` and deleting all `mock/` imports.
2. **Global CSS collision with Owner Finance / Admin workspaces**: Mitigated by verifying `global.css` preserves `.studio-modal-card-*` and `.order-workspace-grid`, and testing all portals visually.
3. **Bundle security**: Mitigated by verifying `frontend/dist` contains zero references to `mockManager`, `mockProfiles`, `DevToolbar`, `DevLoginPage`, or `hasRole = () => true`.
