export type IntegrityCheckStatus =
  | 'PASSED'
  | 'WARNING'
  | 'FAILED'
  | 'NOT_CHECKED'
  | 'UNAVAILABLE';

export interface IntegrityCheckResult {
  id: string;
  title: string;
  status: IntegrityCheckStatus;
  scope: string;
  dataSource: string;
  summary: string;
  metrics: Record<string, number | string | boolean>;
  details?: string[];
}

export interface OwnerFinanceIntegrityResponse {
  success: boolean;
  readOnly: boolean;
  checkedAt: string;
  overallStatus: IntegrityCheckStatus;
  summaryCounts: {
    passed: number;
    warning: number;
    failed: number;
    notChecked: number;
    unavailable: number;
  };
  checks: IntegrityCheckResult[];
  safetyFlags: {
    ESCROW_RELEASE_ENABLED: boolean;
    FINANCE_V2_LIVE_PAYOUTS_ENABLED: boolean;
    NOWPAYMENTS_LIVE_COLLECTION_ENABLED: boolean;
  };
}
