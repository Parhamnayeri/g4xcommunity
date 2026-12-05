/**
 * frontend/src/components/owner/finance/FinanceOverview.tsx
 */
import React from 'react';
import {
  FinanceCenterSection,
  OwnerFinanceCenterOverviewResponse,
} from '../../../types/financeCenter';
import { FinancialSubTab } from '../../admin/FinancialManagementWorkspace';
import { FinanceSummaryCards } from './FinanceSummaryCards';
import { FinanceAccountSummary } from './FinanceAccountSummary';
import { FinanceRecentActivity } from './FinanceRecentActivity';
import { FinanceQuickActions } from './FinanceQuickActions';
import { AccountsModalRequest } from './accounts/FinanceAccountsWorkspace';
import { formatUsdCents } from '../../../utils/financeCenterStateGuard';

interface FinanceOverviewProps {
  overview: OwnerFinanceCenterOverviewResponse | null;
  loading: boolean;
  error: string | null;
  onRefresh: () => void;
  onNavigateSection: (section: FinanceCenterSection, initialSubTab?: FinancialSubTab) => void;
  onOpenAccountModal?: (req: AccountsModalRequest) => void;
  onOpenTransferModal?: () => void;
}

export const FinanceOverview: React.FC<FinanceOverviewProps> = ({
  overview,
  loading,
  error,
  onRefresh,
  onNavigateSection,
  onOpenAccountModal,
  onOpenTransferModal,
}) => {
  if (loading && !overview) {
    return (
      <div
        style={{
          padding: '2rem',
          borderRadius: '10px',
          backgroundColor: 'rgba(15, 23, 42, 0.5)',
          border: '1px solid var(--border-subtle)',
          color: '#CBD5E1',
          textAlign: 'center',
        }}
      >
        Loading Owner Finance Center overview...
      </div>
    );
  }

  if (error) {
    return (
      <div
        role="alert"
        style={{
          padding: '1.25rem',
          borderRadius: '10px',
          backgroundColor: 'rgba(127, 29, 29, 0.25)',
          border: '1px solid rgba(248, 113, 113, 0.45)',
          color: '#FECACA',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '1rem',
        }}
      >
        <span>{error}</span>
        <button
          type="button"
          onClick={onRefresh}
          style={{
            padding: '0.4rem 0.85rem',
            borderRadius: '7px',
            border: '1px solid rgba(248, 113, 113, 0.5)',
            backgroundColor: 'rgba(248, 113, 113, 0.15)',
            color: '#FEE2E2',
            cursor: 'pointer',
            fontWeight: 600,
          }}
        >
          Retry
        </button>
      </div>
    );
  }

  if (!overview) {
    return null;
  }

  const { pendingAndAlerts } = overview;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '0.5rem',
        }}
      >
        <div style={{ fontSize: '0.76rem', color: '#94A3B8' }}>
          Read-only snapshot generated at {new Date(overview.generatedAt).toLocaleString()}
        </div>
        <button
          type="button"
          onClick={onRefresh}
          disabled={loading}
          style={{
            padding: '0.35rem 0.75rem',
            borderRadius: '7px',
            border: '1px solid rgba(148, 163, 184, 0.3)',
            backgroundColor: 'rgba(30, 41, 59, 0.6)',
            color: '#E2E8F0',
            fontSize: '0.78rem',
            fontWeight: 600,
            cursor: loading ? 'not-allowed' : 'pointer',
          }}
        >
          {loading ? 'Refreshing...' : 'Refresh Overview'}
        </button>
      </div>

      <FinanceSummaryCards overview={overview} />

      <FinanceQuickActions
        onNavigateSection={onNavigateSection}
        onOpenAccountModal={onOpenAccountModal}
        onOpenTransferModal={onOpenTransferModal}
      />

      {/* Pending Operations & Alerts */}
      <div
        style={{
          padding: '0.9rem 1rem',
          borderRadius: '10px',
          backgroundColor: 'rgba(15, 23, 42, 0.55)',
          border: '1px solid var(--border-subtle)',
          display: 'flex',
          flexWrap: 'wrap',
          gap: '1rem',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem', fontSize: '0.82rem' }}>
          <span style={{ color: '#FDE68A' }}>
            <strong>Pending Booster Withdrawals:</strong>{' '}
            {pendingAndAlerts.pendingBoosterWithdrawalsCount} (
            {formatUsdCents(pendingAndAlerts.pendingBoosterWithdrawalsUsdCents)})
          </span>
          <span style={{ color: '#CBD5E1' }}>
            <strong>Pending Platform Withdrawals:</strong>{' '}
            {pendingAndAlerts.pendingPlatformWithdrawalsCount}
          </span>
          <span style={{ color: '#CBD5E1' }}>
            <strong>Pending Deposit Reviews:</strong>{' '}
            {pendingAndAlerts.pendingDepositReviewsCount}
          </span>
          <span
            style={{
              color:
                pendingAndAlerts.openReconciliationDiscrepanciesCount > 0 ? '#FDA4AF' : '#6EE7B7',
            }}
          >
            <strong>Reconciliation Discrepancies:</strong>{' '}
            {pendingAndAlerts.openReconciliationDiscrepanciesCount}
          </span>
        </div>
        <button
          type="button"
          onClick={() => onNavigateSection('payments', 'withdrawals')}
          style={{
            padding: '0.35rem 0.75rem',
            borderRadius: '7px',
            border: '1px solid rgba(245, 158, 11, 0.4)',
            backgroundColor: 'rgba(245, 158, 11, 0.14)',
            color: '#FDE68A',
            fontSize: '0.78rem',
            fontWeight: 600,
            cursor: 'pointer',
          }}
        >
          Review Payments &amp; Withdrawals &rarr;
        </button>
      </div>

      <FinanceAccountSummary
        overview={overview}
        onOpenAccounts={() => onNavigateSection('accounts', 'accounts')}
      />

      <FinanceRecentActivity
        transactions={overview.recentActivity}
        onViewAllTransactions={() => onNavigateSection('transactions', 'transfers')}
      />
    </div>
  );
};
