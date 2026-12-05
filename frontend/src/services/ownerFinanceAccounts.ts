/**
 * frontend/src/services/ownerFinanceAccounts.ts
 *
 * Owner-exclusive Finance Center Accounts API client (TASK-004.2).
 */

import { apiRequest } from './api';
import {
  CreateAccountPayload,
  FinancialAccountItem,
  FinancialAccountStatus,
  FinancialTransactionItem,
  UpdateAccountPayload,
} from '../types/financialAccounts';

export interface OwnerFinanceAccountsResponse {
  success: boolean;
  count: number;
  accounts: FinancialAccountItem[];
  siteTreasury: {
    usdtBalance: number;
    irtBalance: number;
  };
}

export function createStableIdempotencyKey(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

export async function fetchOwnerFinanceAccounts(): Promise<OwnerFinanceAccountsResponse> {
  return apiRequest<OwnerFinanceAccountsResponse>('/api/owner/finance-center/accounts', {
    cache: 'no-store',
  });
}

export async function createOwnerFinanceAccount(
  payload: CreateAccountPayload
): Promise<{ success: boolean; message: string; account: FinancialAccountItem }> {
  return apiRequest('/api/owner/finance-center/accounts', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateOwnerFinanceAccount(
  idOrRef: string,
  payload: UpdateAccountPayload
): Promise<{ success: boolean; message: string; account: FinancialAccountItem }> {
  return apiRequest(`/api/owner/finance-center/accounts/${encodeURIComponent(idOrRef)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export async function setOwnerFinanceAccountStatus(
  idOrRef: string,
  status: FinancialAccountStatus
): Promise<{ success: boolean; message: string; account: FinancialAccountItem }> {
  return apiRequest(`/api/owner/finance-center/accounts/${encodeURIComponent(idOrRef)}/status`, {
    method: 'POST',
    body: JSON.stringify({ status }),
  });
}

export async function recordOwnerAccountAdjustment(
  idOrRef: string,
  payload: {
    adjustmentType: 'CREDIT' | 'DEBIT';
    amount: number;
    reason: string;
    description?: string;
    attachmentUrl?: string;
    idempotencyKey: string;
  }
): Promise<{ success: boolean; message: string; transaction: FinancialTransactionItem }> {
  return apiRequest(`/api/owner/finance-center/accounts/${encodeURIComponent(idOrRef)}/adjustments`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function correctOwnerAccountBalance(
  idOrRef: string,
  payload: {
    observedBalanceMinor: number;
    expectedRecordedBalanceMinor: number;
    reason: string;
    attachmentUrl?: string;
    idempotencyKey: string;
  }
): Promise<{
  success: boolean;
  noChange: boolean;
  account: FinancialAccountItem;
  transaction: FinancialTransactionItem | null;
  reconciliationRef: string | null;
}> {
  return apiRequest(
    `/api/owner/finance-center/accounts/${encodeURIComponent(idOrRef)}/correct-balance`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    }
  );
}

export async function fetchOwnerAccountTransactions(
  idOrRef: string,
  params?: { page?: number; limit?: number; direction?: string }
): Promise<{
  success: boolean;
  transactions: FinancialTransactionItem[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
}> {
  const query = new URLSearchParams();
  if (params?.page) query.set('page', String(params.page));
  if (params?.limit) query.set('limit', String(params.limit));
  if (params?.direction) query.set('direction', params.direction);
  const qs = query.toString();
  return apiRequest(
    `/api/owner/finance-center/accounts/${encodeURIComponent(idOrRef)}/transactions${qs ? `?${qs}` : ''}`,
    { cache: 'no-store' }
  );
}
