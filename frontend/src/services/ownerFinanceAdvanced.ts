import { apiRequest } from './api';
import type { OwnerFinanceIntegrityResponse } from '../types/financeAdvanced';

export async function fetchOwnerFinanceIntegrity(): Promise<OwnerFinanceIntegrityResponse> {
  return apiRequest<OwnerFinanceIntegrityResponse>('/api/owner/finance-center/integrity');
}
