# Feature Parity Matrix — `TASK-005`

| Domain / Task | Production Feature | Integrated Status | Verification Source |
|---|---|---|---|
| **Public** | Landing (`/`) with mascot docking, game art, partner role cards | **PRESERVED + REDESIGNED** | Browser QA + Vite build |
| **Public** | Rules (`/rules`) CMS + static `DEFAULT_PUBLIC_POLICY` fallback, Privacy (`/privacy`) | **PRESERVED + REDESIGNED** | Browser QA |
| **Member** | Dashboard (`/dashboard`) Hero, 4 KPIs, SVG earnings chart, Active Orders, Activity | **PRESERVED + REDESIGNED** | Browser QA |
| **Member** | Wallet (`/wallet`) Deposit Wizard, Crypto/IRT intents, Booster lock, `WALLET_ROLES` gate, `WithdrawModal` | **PRESERVED + REDESIGNED** | Browser QA |
| **Member** | Withdraw (`/withdraw`), Profile (`/profile`), KYC (`/profile/kyc`), Booster Hub (`/booster/settings`, `/settings`), Discord Commands (`/discord-commands`), Advertiser (`/advertiser`) | **PRESERVED** | Browser QA + SPA routing |
| **TASK-001** | Centralized `/KYCreview` (`owner`/`admin`/`manager` only), document review, assisted KYC | **PRESERVED** | `test:permissions` + Browser QA |
| **TASK-002** | Owner-only Site Treasury (`SiteTreasuryCards`, `TreasuryRequestTracker`, `AbortController`, non-owner `403` / omitted) | **PRESERVED** | `test:treasury-access` + Browser QA |
| **TASK-003** | Separated `/exchange` (Overview, no mutation handlers) & `/exchange/dashboard` (4 tabs, pagination, `Create Buy Order`), detail routes, legacy redirects | **PRESERVED + REDESIGNED** | `test:exchange:reorg` (`75/75`) + `test:exchange:frontend` (`20/20`) |
| **TASK-004** | 5-section Owner Finance Center (`/owner?tab=finance`: Overview, Accounts, Transactions, Payments, 4-group Advanced Accounting + read-only Integrity Inspection) | **PRESERVED** | `test:finance:{foundation,accounts,transactions,final}` |
| **Operations** | Staff (`/staff`), Management (`/management`), Orders (`/orders`), Admin (`/admin`), Owner (`/owner/*`) | **PRESERVED + REDESIGNED** | Browser QA |
