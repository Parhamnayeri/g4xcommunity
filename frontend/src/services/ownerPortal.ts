/**
 * frontend/src/services/ownerPortal.ts — Owner Portal Client Services
 */

import { apiRequest } from './api';
import { normalizePagination } from './operations';
import {
  OwnerOverviewResponse,
  FeatureGateItem,
  FinancialConfigResponse,
  WalletsLedgersResponse,
  OwnerAuditLogItem,
  SecurityHealthResponse,
  OwnerBackupsResponse,
} from '../types/ownerPortal';
import { AdminFinanceOverviewResponse } from '../types/adminPortal';
import { OwnerFinanceCenterOverviewResponse } from '../types/financeCenter';

export async function fetchOwnerOverview(): Promise<OwnerOverviewResponse> {
  return apiRequest<OwnerOverviewResponse>('/api/owner/overview');
}

export async function fetchOwnerFinanceCenterOverview(): Promise<OwnerFinanceCenterOverviewResponse> {
  return apiRequest<OwnerFinanceCenterOverviewResponse>('/api/owner/finance-center/overview');
}

export async function fetchOwnerFeatureGates(): Promise<{
  success: boolean;
  gates: FeatureGateItem[];
  policyNotice: string;
}> {
  return apiRequest('/api/owner/feature-gates');
}

export async function fetchOwnerFinancialConfig(): Promise<FinancialConfigResponse> {
  return apiRequest<FinancialConfigResponse>('/api/owner/financial-config');
}

export async function updateOwnerFinancialConfig(
  configs: Record<string, string | number>,
  reason: string
): Promise<{ success: boolean; message: string; updatedKeys: string[] }> {
  return apiRequest('/api/owner/financial-config', {
    method: 'PUT',
    body: JSON.stringify({ configs, reason }),
  });
}

export async function fetchOwnerWalletsLedgers(params?: {
  page?: number;
  limit?: number;
}): Promise<WalletsLedgersResponse> {
  const query = new URLSearchParams();
  if (params?.page) query.set('page', String(params.page));
  if (params?.limit) query.set('limit', String(params.limit));
  const res = await apiRequest<any>(`/api/owner/wallets-ledgers?${query.toString()}`);
  return {
    ...res,
    ledgerEntries: Array.isArray(res?.ledgerEntries) ? res.ledgerEntries : [],
    wallets: Array.isArray(res?.wallets) ? res.wallets : [],
    pagination: normalizePagination(res, params?.limit || 25),
  };
}

export async function fetchOwnerAuditLogs(params?: {
  page?: number;
  limit?: number;
  action?: string;
  entityType?: string;
  actorId?: string;
}): Promise<{
  logs: OwnerAuditLogItem[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
}> {
  const query = new URLSearchParams();
  if (params?.page) query.set('page', String(params.page));
  if (params?.limit) query.set('limit', String(params.limit));
  if (params?.action) query.set('action', params.action);
  if (params?.entityType) query.set('entityType', params.entityType);
  if (params?.actorId) query.set('actorId', params.actorId);
  const res = await apiRequest<any>(`/api/owner/audit-logs?${query.toString()}`);
  return {
    logs: Array.isArray(res?.logs) ? res.logs : [],
    pagination: normalizePagination(res, params?.limit || 25),
  };
}

export async function fetchOwnerSecurityHealth(): Promise<SecurityHealthResponse> {
  return apiRequest<SecurityHealthResponse>('/api/owner/security-health');
}

export async function fetchOwnerBackups(): Promise<OwnerBackupsResponse> {
  return apiRequest<OwnerBackupsResponse>('/api/owner/backups');
}

export async function triggerOwnerBackup(): Promise<{ success: boolean; backup: any }> {
  return apiRequest('/api/owner/backups/run', {
    method: 'POST',
    body: JSON.stringify({}),
  });
}

export async function restoreOwnerBackup(
  snapshotFilename: string,
  confirmPhrase: string,
  restoreStorage: boolean = false
): Promise<{ success: boolean; report: any }> {
  return apiRequest('/api/owner/backups/restore', {
    method: 'POST',
    body: JSON.stringify({ snapshotFilename, confirmPhrase, restoreStorage }),
  });
}

export async function fetchOwnerFinanceOverview(): Promise<AdminFinanceOverviewResponse> {
  return apiRequest<AdminFinanceOverviewResponse>('/api/owner/finance/overview');
}

