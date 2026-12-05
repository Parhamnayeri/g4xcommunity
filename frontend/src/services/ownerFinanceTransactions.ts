/**
 * frontend/src/services/ownerFinanceTransactions.ts
 *
 * Owner-exclusive Finance Center Transfers, Consolidated Transactions,
 * Export, and Payments Summary client APIs (TASK-004.3).
 */

import { apiRequest } from './api';
import {
  PaymentsSummaryResponse,
  UnifiedTransactionsResponse,
} from '../types/financeTransactions';
import { InternalTransferItem } from '../types/financialAccounts';

export interface TransactionQueryFilters {
  category?: string;
  accountId?: string;
  currency?: string;
  status?: string;
  fromDate?: string;
  toDate?: string;
  search?: string;
  page?: number;
  limit?: number;
}

export async function fetchOwnerExchangeRate(
  from: string,
  to: string
): Promise<{
  success: boolean;
  fromCurrency: string;
  toCurrency: string;
  numericRate: number;
  source: string;
  effectiveAt: string | null;
  rateRef: string;
}> {
  return apiRequest(
    `/api/owner/finance-center/exchange-rate?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`,
    { cache: 'no-store' }
  );
}

export async function executeOwnerTransfer(payload: {
  sourceAccountId: string;
  destinationAccountId: string;
  sourceAmount: number;
  feeAmount?: number;
  exchangeRate?: number;
  description: string;
  attachmentUrl?: string;
  idempotencyKey: string;
}): Promise<{ success: boolean; message: string; transfer: InternalTransferItem }> {
  return apiRequest('/api/owner/finance-center/transfers', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function buildTransactionsQueryString(filters: TransactionQueryFilters): string {
  const query = new URLSearchParams();
  if (filters.category && filters.category !== 'ALL') query.set('category', filters.category);
  if (filters.accountId && filters.accountId !== 'ALL') query.set('accountId', filters.accountId);
  if (filters.currency && filters.currency !== 'ALL') query.set('currency', filters.currency);
  if (filters.status && filters.status !== 'ALL') query.set('status', filters.status);
  if (filters.fromDate) query.set('fromDate', filters.fromDate);
  if (filters.toDate) query.set('toDate', filters.toDate);
  if (filters.search?.trim()) query.set('search', filters.search.trim());
  if (filters.page) query.set('page', String(filters.page));
  if (filters.limit) query.set('limit', String(filters.limit));
  return query.toString();
}

export async function fetchOwnerTransactions(
  filters: TransactionQueryFilters
): Promise<UnifiedTransactionsResponse> {
  const qs = buildTransactionsQueryString(filters);
  return apiRequest<UnifiedTransactionsResponse>(
    `/api/owner/finance-center/transactions${qs ? `?${qs}` : ''}`,
    { cache: 'no-store' }
  );
}

export function getOwnerTransactionsCsvUrl(filters: TransactionQueryFilters): string {
  const qs = buildTransactionsQueryString({ ...filters, page: undefined, limit: undefined });
  return `/api/owner/finance-center/transactions/export-csv${qs ? `?${qs}` : ''}`;
}

export async function fetchOwnerPaymentsSummary(): Promise<PaymentsSummaryResponse> {
  return apiRequest<PaymentsSummaryResponse>('/api/owner/finance-center/payments-summary', {
    cache: 'no-store',
  });
}
