# Owner Finance Center — User Guide

Welcome to the G4X Owner Finance Center (`/owner?tab=finance`). This guide explains how to manage daily treasury operations and specialist accounting in plain language.

---

## 1. Navigation Overview (5 Primary Sections)

1. **Overview (`?section=overview`)**: Your daily executive snapshot — total USD and Toman balances across active accounts, pending deposit/withdrawal counts, recent movements, and quick shortcuts.
2. **Accounts (`?section=accounts`)**: Manage your operational USD and Toman (IRR) wallets, bank accounts, and platform accounts. Create new accounts, record **Money In**, record **Money Out**, or perform a **Balance Correction**.
3. **Transactions (`?section=transactions`)**: View a single deduplicated history of all financial movements, filter by account/currency/type, inspect details, export CSVs, and execute **Internal Transfers** (same-currency or USD ↔ Toman conversion).
4. **Payments (`?section=payments`)**: Review and process pending client deposit reviews, booster withdrawals, and platform withdrawals.
5. **Advanced (`?section=advanced&view=...`)**: Specialist accounting tools organized into 4 groups:
   - **Reports & Analytics**: Financial Reports & P&L, Historical Snapshots, Advanced Analytics.
   - **Accounting & Reconciliation**: General Ledger & Journal, Balance Reconciliation, Technical Clearing Accounts, Treasury Solvency & Reserves.
   - **Treasury & Financial Settings**: Exchange Rates (USD/IRR), Automated Reporting & Gates.
   - **Security & Audit**: Financial Audit Logs, Financial Integrity Inspection.

---

## 2. Key Financial Concepts

### Cash Balance vs. Revenue vs. Profit
- **Cash Balance**: How much money is currently sitting in a specific wallet or bank account.
- **Gross Order Volume**: Total client order value processed on the platform. Most of this pays boosters or passes through escrow — it is **not** platform profit.
- **Platform Fee Revenue & P&L**: Earned fees minus operating costs.
- **Internal Transfers**: Moving money between two of your own accounts (e.g., USD Wallet → Toman Bank) changes *where* your cash sits, not how much you earned.
- **Capital & Balance Corrections**: Owner capital injections or reconciliation adjustments update cash balances without inflating earned profit.

### Manual Record Mode vs. Live Automated Payouts
By default, live automated payout, escrow release, and collection gates (`ESCROW_RELEASE_ENABLED`, `FINANCE_V2_LIVE_PAYOUTS_ENABLED`, `NOWPAYMENTS_LIVE_COLLECTION_ENABLED`) are **disabled** (`false`).
- Recording **Money In**, **Money Out**, **Internal Transfers**, or **Balance Corrections** updates your internal G4X accounting records; it does **not** automatically send money over external bank networks or blockchains.
- You can verify the live status of these safety gates anytime under **Advanced → Security & Audit → Financial Integrity Inspection** (`?section=advanced&view=integrity`).

---

## 3. Common Daily Workflows

- **Adding a New Wallet or Bank Account**: Go to **Accounts → + Add Account**, select currency (`USD` or `IRR`/Toman), enter the opening balance, and save.
- **Recording Income or Expenses**: On any account card in **Accounts**, click **Money In** or **Money Out**, enter the amount, choose the movement class (e.g., Revenue, Capital, Expense), and provide a clear reason.
- **Moving Money Between Accounts (or Converting USD ↔ Toman)**: Go to **Transactions → Transfer Funds** (or click **Transfer** on an account card), pick the source and destination accounts, review the live FX preview if cross-currency, and confirm.
- **Fixing a Balance Mismatch**: First record a **Balance Reconciliation** under **Advanced → Accounting & Reconciliation → Balance Reconciliation** against your bank/wallet statement, then use **Balance Correction** on the account in **Accounts** if an adjustment is required.
