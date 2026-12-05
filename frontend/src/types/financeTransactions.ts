/**
 * frontend/src/types/financeTransactions.ts — TASK-004.3 types
 */

export type UnifiedTransactionCategory =
  | 'MONEY_IN'
  | 'MONEY_OUT'
  | 'INTERNAL_TRANSFER'
  | 'CURRENCY_EXCHANGE'
  | 'BALANCE_CORRECTION'
  | 'WITHDRAWAL';

export interface UnifiedTransactionRecord {
  id: string;
  reference: string;
  recordKind: 'TRANSACTION' | 'TRANSFER';
  category: UnifiedTransactionCategory;
  accountId: string;
  accountName: string;
  sourceAccountId: string | null;
  sourceAccountName: string | null;
  destinationAccountId: string | null;
  destinationAccountName: string | null;
  moneyInAmount: number | null;
  moneyOutAmount: number | null;
  sourceAmount: number | null;
  sourceCurrency: string | null;
  destinationAmount: number | null;
  destinationCurrency: string | null;
  currency: string;
  exchangeRate: number | null;
  feeAmount: number;
  status: string;
  reason: string;
  description: string | null;
  attachmentUrl: string | null;
  actorName: string | null;
  orderRef: string | null;
  createdAt: string;
}

export interface UnifiedTransactionsSummary {
  externalMoneyInByCurrency: Record<string, number>;
  externalMoneyOutByCurrency: Record<string, number>;
  internalTransferVolumeByCurrency: Record<string, number>;
  currencyExchangeSourceVolumeByCurrency: Record<string, number>;
  pendingCount: number;
  totalMatchedCount: number;
}

export interface UnifiedTransactionsResponse {
  success: boolean;
  transactions: UnifiedTransactionRecord[];
  summary: UnifiedTransactionsSummary;
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface PaymentsSummaryResponse {
  success: boolean;
  summary: {
    pendingDepositReviewsCount: number;
    pendingBoosterWithdrawalsCount: number;
    pendingBoosterWithdrawalsUsdCents: number;
    pendingPlatformWithdrawalsCount: number;
    processingPaymentsCount: number;
    recentCompletedPaymentsCount: number;
  };
}

export type PaymentSubsection =
  | 'deposits'
  | 'booster_withdrawals'
  | 'platform_withdrawals'
  | 'user_wallets';
