import { apiRequest } from './api';
import {
  DashboardOverviewResponse,
  DashboardOrdersHistoryResponse,
  DashboardTransactionsResponse,
} from '../types/dashboard';

export async function fetchDashboardOverview(
  options?: { signal?: AbortSignal }
): Promise<DashboardOverviewResponse> {
  return await apiRequest<DashboardOverviewResponse>('/api/dashboard/overview', {
    signal: options?.signal,
  });
}

export async function fetchOrderHistory(params: {
  page?: number;
  limit?: number;
  status?: string;
  gameSlug?: string;
  signal?: AbortSignal;
} = {}): Promise<DashboardOrdersHistoryResponse> {
  const query = new URLSearchParams();
  if (params.page) query.set('page', String(params.page));
  if (params.limit) query.set('limit', String(params.limit));
  if (params.status && params.status !== 'all') query.set('status', params.status);
  if (params.gameSlug && params.gameSlug !== 'all') query.set('gameSlug', params.gameSlug);

  const endpoint = `/api/dashboard/orders/history${query.toString() ? '?' + query.toString() : ''}`;
  return await apiRequest<DashboardOrdersHistoryResponse>(endpoint, {
    signal: params.signal,
  });
}

export async function fetchWalletTransactions(params: {
  page?: number;
  limit?: number;
  signal?: AbortSignal;
} = {}): Promise<DashboardTransactionsResponse> {
  const query = new URLSearchParams();
  if (params.page) query.set('page', String(params.page));
  if (params.limit) query.set('limit', String(params.limit));

  const endpoint = `/api/dashboard/transactions${query.toString() ? '?' + query.toString() : ''}`;
  return await apiRequest<DashboardTransactionsResponse>(endpoint, {
    signal: params.signal,
  });
}

export async function fetchEarningsChart(
  range: '7d' | '30d' | '90d' | 'all' = '30d',
  options?: { signal?: AbortSignal }
) {
  return await apiRequest<{ success: boolean } & import('../types/dashboard').EarningsOverviewChartData>(
    `/api/dashboard/earnings-chart?range=${range}`,
    { signal: options?.signal }
  );
}
