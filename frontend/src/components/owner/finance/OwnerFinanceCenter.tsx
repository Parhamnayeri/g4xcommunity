/**
 * frontend/src/components/owner/finance/OwnerFinanceCenter.tsx
 *
 * Root Finance Center container for `/owner?tab=finance` (TASK-004.1–004.3).
 * Manages the 5 primary URL-synced sections (`overview`, `accounts`,
 * `transactions`, `payments`, `advanced`), strict identity-scoped state
 * isolation, and consolidated Transfers, Transactions, and Payments workspaces.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../../../hooks/useAuth';
import { fetchOwnerFinanceCenterOverview } from '../../../services/ownerPortal';
import {
  FinanceCenterSection,
  OwnerFinanceCenterOverviewResponse,
} from '../../../types/financeCenter';
import {
  FinanceRequestTracker,
  IdentityScopedFinanceState,
  resolveFinanceSection,
  resolveIdentityScopedFinanceState,
} from '../../../utils/financeCenterStateGuard';
import {
  FinancialManagementWorkspace,
  FinancialSubTab,
} from '../../admin/FinancialManagementWorkspace';
import { AdminFinanceOverviewWorkspace } from '../../admin/AdminFinanceOverviewWorkspace';
import { FinanceCenterNavigation } from './FinanceCenterNavigation';
import { FinanceOverview } from './FinanceOverview';
import {
  AccountsModalRequest,
  FinanceAccountsWorkspace,
} from './accounts/FinanceAccountsWorkspace';
import { FinanceTransactionsWorkspace } from './transactions/FinanceTransactionsWorkspace';
import { FinancePaymentsWorkspace } from './payments/FinancePaymentsWorkspace';

const WALLETS_SUB_TABS: FinancialSubTab[] = ['wallets'];
const ADVANCED_SUB_TABS: FinancialSubTab[] = [
  'ledger',
  'reconciliation',
  'reports',
  'snapshots',
  'analytics',
  'automated',
  'audit',
];

interface OwnerFinanceCenterProps {
  onNavigateTab?: (tab: string) => void;
}

export const OwnerFinanceCenter: React.FC<OwnerFinanceCenterProps> = ({ onNavigateTab }) => {
  const { user, hasRole } = useAuth();
  const isOwner = hasRole('owner');
  const currentDiscordId = user?.discordId || null;

  const [searchParams, setSearchParams] = useSearchParams();
  const activeSection = resolveFinanceSection(searchParams.get('section'));

  const [accountsMode, setAccountsMode] = useState<'operational' | 'wallets' | 'solvency'>(
    'operational'
  );
  const [sectionSubTabOverrides, setSectionSubTabOverrides] = useState<
    Partial<Record<FinanceCenterSection, FinancialSubTab>>
  >({});
  const [pendingAccountModal, setPendingAccountModal] = useState<AccountsModalRequest>(null);
  const [pendingTransferRequest, setPendingTransferRequest] = useState<{
    accountId?: string;
  } | null>(null);

  const [scopedOverview, setScopedOverview] =
    useState<IdentityScopedFinanceState<OwnerFinanceCenterOverviewResponse> | null>(null);
  const [loadingOverview, setLoadingOverview] = useState<boolean>(false);
  const [overviewError, setOverviewError] = useState<string | null>(null);

  const requestTrackerRef = useRef<FinanceRequestTracker>(new FinanceRequestTracker());

  const visibleOverview = resolveIdentityScopedFinanceState(
    scopedOverview,
    currentDiscordId,
    isOwner
  );

  const loadOverview = useCallback(async () => {
    if (!isOwner || !currentDiscordId) {
      requestTrackerRef.current.invalidateAll();
      setScopedOverview(null);
      setOverviewError(null);
      setLoadingOverview(false);
      return;
    }

    const gen = requestTrackerRef.current.begin('overview');
    setLoadingOverview(true);
    setOverviewError(null);

    try {
      const data = await fetchOwnerFinanceCenterOverview();
      if (!requestTrackerRef.current.isCurrent('overview', gen)) {
        return;
      }
      setScopedOverview({ ownerDiscordId: currentDiscordId, data });
    } catch (err: any) {
      if (!requestTrackerRef.current.isCurrent('overview', gen)) {
        return;
      }
      setScopedOverview(null);
      setOverviewError(err?.message || 'Failed to load Owner Finance Center overview');
    } finally {
      if (requestTrackerRef.current.isCurrent('overview', gen)) {
        setLoadingOverview(false);
      }
    }
  }, [isOwner, currentDiscordId]);

  useEffect(() => {
    if (!isOwner || !currentDiscordId) {
      requestTrackerRef.current.invalidateAll();
      setScopedOverview(null);
      setPendingAccountModal(null);
      setPendingTransferRequest(null);
      setOverviewError(null);
      setLoadingOverview(false);
      return;
    }
    if (activeSection === 'overview') {
      void loadOverview();
    }
  }, [isOwner, currentDiscordId, activeSection, loadOverview]);

  const handleSelectSection = useCallback(
    (section: FinanceCenterSection, initialSubTab?: FinancialSubTab) => {
      if (initialSubTab) {
        setSectionSubTabOverrides((prev) => ({ ...prev, [section]: initialSubTab }));
      }
      if (section === 'accounts') {
        setAccountsMode(initialSubTab === 'wallets' ? 'wallets' : 'operational');
      }
      const next = new URLSearchParams(searchParams);
      next.set('tab', 'finance');
      next.set('section', section);
      if (section !== 'transactions') {
        next.delete('accountId');
      }
      if (section === 'payments') {
        if (initialSubTab === 'withdrawals') next.set('sub', 'booster_withdrawals');
        else if (initialSubTab === 'deposits') next.set('sub', 'deposits');
      } else {
        next.delete('sub');
      }
      setSearchParams(next);
    },
    [searchParams, setSearchParams]
  );

  const handleOpenAccountModalFromOverview = useCallback(
    (req: AccountsModalRequest) => {
      setPendingAccountModal(req);
      handleSelectSection('accounts');
    },
    [handleSelectSection]
  );

  const handleOpenTransferModal = useCallback(
    (accountId?: string) => {
      setPendingTransferRequest({ accountId });
      handleSelectSection('transactions');
    },
    [handleSelectSection]
  );

  const handleViewAccountTransactions = useCallback(
    (accountId: string) => {
      const next = new URLSearchParams(searchParams);
      next.set('tab', 'finance');
      next.set('section', 'transactions');
      next.set('accountId', accountId);
      next.delete('sub');
      setSearchParams(next);
    },
    [searchParams, setSearchParams]
  );

  if (!isOwner || !currentDiscordId) {
    return (
      <div
        role="alert"
        style={{
          padding: '1.25rem',
          borderRadius: '10px',
          backgroundColor: 'rgba(127, 29, 29, 0.25)',
          border: '1px solid rgba(248, 113, 113, 0.45)',
          color: '#FECACA',
        }}
      >
        Owner authorization is required to access the Finance Center.
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <FinanceCenterNavigation
        activeSection={activeSection}
        onSelectSection={(sec) => handleSelectSection(sec)}
      />

      {activeSection === 'overview' && (
        <FinanceOverview
          overview={visibleOverview}
          loading={loadingOverview}
          error={overviewError}
          onRefresh={() => void loadOverview()}
          onNavigateSection={handleSelectSection}
          onOpenAccountModal={handleOpenAccountModalFromOverview}
          onOpenTransferModal={() => handleOpenTransferModal()}
        />
      )}

      {activeSection === 'accounts' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => setAccountsMode('operational')}
              style={accountsSubModeBtnStyle(accountsMode === 'operational')}
            >
              Business Accounts &amp; Treasury
            </button>
            <button
              type="button"
              onClick={() => setAccountsMode('wallets')}
              style={accountsSubModeBtnStyle(accountsMode === 'wallets')}
            >
              User &amp; Booster Wallets
            </button>
            <button
              type="button"
              onClick={() => setAccountsMode('solvency')}
              style={accountsSubModeBtnStyle(accountsMode === 'solvency')}
            >
              Solvency &amp; Platform Exposure
            </button>
          </div>

          {accountsMode === 'operational' && (
            <FinanceAccountsWorkspace
              key={`accounts-unified-${currentDiscordId}`}
              onNavigateSection={handleSelectSection}
              externalModalRequest={pendingAccountModal}
              onConsumeExternalModal={() => setPendingAccountModal(null)}
              onOpenTransferForAccount={(accId) => handleOpenTransferModal(accId)}
              onViewAccountTransactions={(accId) => handleViewAccountTransactions(accId)}
            />
          )}

          {accountsMode === 'wallets' && (
            <FinancialManagementWorkspace
              key={`wallets-${currentDiscordId}`}
              onNavigateTab={onNavigateTab}
              initialSubTab="wallets"
              allowedSubTabs={WALLETS_SUB_TABS}
              hidePrimaryTabBar
            />
          )}

          {accountsMode === 'solvency' && (
            <AdminFinanceOverviewWorkspace
              key={`solvency-${currentDiscordId}`}
              onNavigateTab={onNavigateTab}
            />
          )}
        </div>
      )}

      {activeSection === 'transactions' && (
        <FinanceTransactionsWorkspace
          key={`transactions-unified-${currentDiscordId}`}
          onNavigateSection={handleSelectSection}
          externalTransferRequest={pendingTransferRequest}
          onConsumeExternalTransfer={() => setPendingTransferRequest(null)}
        />
      )}

      {activeSection === 'payments' && (
        <FinancePaymentsWorkspace key={`payments-unified-${currentDiscordId}`} />
      )}

      {activeSection === 'advanced' && (
        <FinancialManagementWorkspace
          key={`advanced-${currentDiscordId}`}
          onNavigateTab={onNavigateTab}
          initialSubTab={sectionSubTabOverrides.advanced || 'ledger'}
          allowedSubTabs={ADVANCED_SUB_TABS}
        />
      )}
    </div>
  );
};

function accountsSubModeBtnStyle(active: boolean): React.CSSProperties {
  return {
    padding: '0.45rem 0.9rem',
    borderRadius: '8px',
    border: active ? '1px solid #8B5CF6' : '1px solid var(--border-subtle)',
    backgroundColor: active ? 'rgba(139, 92, 246, 0.16)' : 'rgba(15, 23, 42, 0.45)',
    color: active ? '#E9D5FF' : 'var(--text-muted)',
    fontWeight: 700,
    fontSize: '0.82rem',
    cursor: 'pointer',
  };
}
