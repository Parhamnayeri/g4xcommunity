/**
 * frontend/src/types/financeCenter.ts — Types for Owner Finance Center (TASK-004.1)
 */

export type FinanceCenterSection =
  | 'overview'
  | 'accounts'
  | 'transactions'
  | 'payments'
  | 'advanced';

export interface FinanceCenterAccountSummaryItem {
  id: string;
  code: string;
  name: string;
  category: string;
  accountType: string;
  currency: 'USD' | 'IRR' | string;
  availableBalance: number;
  reservedBalance: number;
  currentBalance: number;
  status: string;
  isClearing: boolean;
}

export interface FinanceCenterLegacyPlatformSummaryItem {
  id: number;
  code: string;
  name: string;
  currency: string;
  availableMinor: number;
  pendingMinor: number;
  totalMinor: number;
}

export interface FinanceCenterRecentTransactionItem {
  id: string;
  transactionRef: string;
  accountId: string;
  accountCode: string;
  accountName: string;
  accountCategory: string;
  type: string;
  direction: 'CREDIT' | 'DEBIT' | string;
  amount: number;
  currency: 'USD' | 'IRR' | string;
  status: string;
  reason: string;
  description: string | null;
  orderRef: string | null;
  createdAt: string;
}

export interface OwnerFinanceCenterOverviewResponse {
  success: boolean;
  generatedAt: string;
  ownerId: string;
  summary: {
    operatingUsd: {
      availableCents: number;
      reservedCents: number;
      totalCents: number;
      platformTotalCents: number;
      internalTotalCents: number;
      accountCount: number;
    };
    operatingToman: {
      availableToman: number;
      reservedToman: number;
      totalToman: number;
      accountCount: number;
    };
    clearing: {
      usdCents: number;
      toman: number;
      note: string;
    };
    treasury: {
      siteUsdt: number;
      siteIrt: number;
      completedOrderGrossUsdCents: number;
      completedOrderFeeRevenueUsdCents: number;
    };
    liabilities: {
      walletV2AvailableCents: number;
      walletV2ReservedCents: number;
      walletV2FrozenCents: number;
      walletV2PendingEarningsCents: number;
      walletV2ConfirmedEarningsCents: number;
      walletV1BalanceUsdCents: number;
      walletV1EscrowUsdCents: number;
      walletV1BalanceUsdt: number;
      walletV1BalanceIrt: number;
      pendingBoosterWithdrawalsCount: number;
      pendingBoosterWithdrawalsUsdCents: number;
      pendingPlatformWithdrawalsCount: number;
    };
    netProfit: {
      available: false;
      reason: string;
    };
    exchangeRate: {
      usdToToman: number;
      source: string;
      effectiveAt: string | null;
    };
  };
  accountGroups: {
    platformAccounts: FinanceCenterAccountSummaryItem[];
    internalUsdAccounts: FinanceCenterAccountSummaryItem[];
    tomanAccounts: FinanceCenterAccountSummaryItem[];
    clearingAccounts: FinanceCenterAccountSummaryItem[];
    legacyPlatformAccounts: FinanceCenterLegacyPlatformSummaryItem[];
  };
  recentActivity: FinanceCenterRecentTransactionItem[];
  pendingAndAlerts: {
    pendingBoosterWithdrawalsCount: number;
    pendingBoosterWithdrawalsUsdCents: number;
    pendingPlatformWithdrawalsCount: number;
    pendingDepositReviewsCount: number;
    openReconciliationDiscrepanciesCount: number;
    inactiveOrSuspendedAccountsCount: number;
  };
}
