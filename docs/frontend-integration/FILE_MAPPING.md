# File Mapping — `TASK-005` (`g4x-frontend-lab` -> `g4xcommunity`)

- **Source (`g4x-frontend-lab` `main`)**: `c58330871dfe66408ebcb5319c02d79e22f0dcf7`
- **Target (`g4xcommunity` `main`)**: `dc492a4efac63a9d7f8e817b8d5a0c99076ce8db`
- **Integration Branch**: `feat/task-005-frontend-production-integration`

## 1. Copied / Added Visual & Design System Files
- `frontend/public/favicon.ico`, `favicon.png`, `favicon-gold-lines.png`, `frontend/public/assets/**` (32 files) — **COPY**
- `frontend/src/styles/tokens.css`, `global.css`, `components.css`, `exchangeOverview.css` — **COPY / MERGE**
- `frontend/src/components/admin/navigation/{adminNavigationConfig.ts,AdminWorkspaceNavigation.tsx}` — **NEW**
- `frontend/src/components/owner/navigation/{ownerNavigationConfig.ts,OwnerWorkspaceNavigation.tsx}` — **NEW**
- `frontend/src/components/dashboard/**` (10 widgets + 5 layout components) — **NEW** (relocated type imports to `frontend/src/types/dashboard.ts`)
- `frontend/src/components/exchange/overview/**` (5 overview components) — **NEW**
- `frontend/src/components/landing/{GameServiceCard.tsx,PartnerRoleCard.tsx}` — **NEW**
- `frontend/src/components/ui/GlowCrackButton.tsx` — **NEW**
- `frontend/src/components/wallet/redesign/**` (11 deposit wizard/overview components) — **NEW**
- `frontend/src/utils/defaultPublicPolicy.ts` — **NEW** (static public rules fallback extracted from `mock/initialPolicy.ts`, zero mock runtime)

## 2. Manually Merged / Reconciled Files
- `package.json`, `package-lock.json` — Added `"lucide-react": "^0.574.0"` (latest available in registry; `^1.80.0` not published in registry). Preserved all backend/Prisma/Vite/React 18 dependencies.
- `frontend/index.html`, `frontend/src/main.tsx` — Merged favicon links, dark gradient body, and `exchangeOverview.css` import.
- `frontend/src/App.tsx` — Merged routes while **excluding** `DevLoginPage`, `DevToolbar`, `config/env`, and `/auth/discord` mock redirect.
- `frontend/src/components/layout/DashboardLayout.tsx` — Merged `DashboardSidebar` + `DashboardHeader` + `RewardsModal`; stripped `config/env`, `mock/dashboardData`, and `/dev/login` redirect.
- `frontend/src/components/dashboard/layout/{SidebarItem.tsx,DashboardSidebar.tsx}` — Reconciled exact active route highlighting for `/exchange` (`/exchange/transactions/*`) vs `/exchange/dashboard` (`/exchange/orders/*`, `/exchange/trades/*`).
- `frontend/src/pages/{DashboardPage.tsx,RulesPage.tsx,WalletPage.tsx,LandingPage.tsx}` — Stripped `mock/` and `config/env` imports; cleaned unused `TS6133` variables.
- `frontend/src/types/dashboard.ts`, `auth.ts`, `games.ts` — Added compatible UI interfaces (`DashboardUser`, `KpiCardData`, `ChartDataPoint`, `ActiveOrder`, `RecentActivityItem`, `DashboardNotification`, `Game.imageUrl`).
- `frontend/src/pages/{AdminPage.tsx,OwnerPage.tsx,ProfileKycPage.tsx,ExchangeOverviewPage.tsx,ExchangeTradeDetailPage.tsx}`, `components/brand/Logo.tsx`, `components/layout/{Header.tsx,Footer.tsx}`, `components/wallet/CryptoDepositPanel.tsx`, `components/admin/ExchangeOperationsWorkspace.tsx` — Integrated redesigned UI & TS fixes.
- `src/test/exchange_reorganization_suite.ts` — Updated static source checks to include extracted `ExchangePrimaryCards.tsx` and `DashboardSidebar.tsx`.

## 3. Preserved Authoritative Production Files
- `frontend/src/hooks/useAuth.tsx` — Preserved production session & strict RBAC (`hasRole`, `hasPermission`).
- `frontend/src/services/api.ts` — Preserved production `fetch`, `credentials: 'include'`, and CSRF token handling.
- `frontend/src/pages/WithdrawPage.tsx`, `frontend/src/components/withdraw/SiteTreasuryCards.tsx` — Preserved `TreasuryRequestTracker`, `AbortController`, and Owner-only Site Treasury isolation.
- All backend `src/**`, `prisma/**`, `vite.config.ts` — Preserved untouched (except `src/test/exchange_reorganization_suite.ts` source-file check).

## 4. Excluded Mock / Dev-Only Files (Never Shipped)
- `src/config/env.ts`
- `src/mock/dashboardData.ts`, `devRouteCatalog.ts`, `initialPolicy.ts`, `mockData.ts`, `mockManager.ts`, `mockProfiles.ts`
- `src/components/common/DevToolbar.tsx`
- `src/pages/DevLoginPage.tsx`
- `public/_redirects`, `vite.config.mts`, `run-frontend.bat`
