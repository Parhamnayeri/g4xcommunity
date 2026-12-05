/**
 * frontend/src/components/owner/finance/accounts/FinanceAccountsWorkspace.tsx
 *
 * Unified Owner Accounts & Money In/Out workspace (TASK-004.2).
 * Groups Platform, Bank, Wallets & Treasury, and Cash accounts while keeping
 * Technical Clearing accounts excluded from operating actions.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '../../../../hooks/useAuth';
import {
  fetchOwnerFinanceAccounts,
  OwnerFinanceAccountsResponse,
  setOwnerFinanceAccountStatus,
} from '../../../../services/ownerFinanceAccounts';
import {
  adaptFinancialAccount,
  adaptSiteTreasuryAccounts,
  UnifiedAccountAdapterItem,
} from '../../../../utils/financialAccountCapabilities';
import {
  FinanceRequestTracker,
  IdentityScopedFinanceState,
  resolveIdentityScopedFinanceState,
} from '../../../../utils/financeCenterStateGuard';
import { FinanceCenterSection } from '../../../../types/financeCenter';
import { FinancialSubTab } from '../../../admin/FinancialManagementWorkspace';
import { FinancialAccountFilters } from './FinancialAccountFilters';
import { FinancialAccountCard } from './FinancialAccountCard';
import { CreateFinancialAccountModal } from './CreateFinancialAccountModal';
import { EditFinancialAccountModal } from './EditFinancialAccountModal';
import { AccountTransactionModal } from './AccountTransactionModal';
import { BalanceCorrectionModal } from './BalanceCorrectionModal';
import { AccountHistoryDrawer } from './AccountHistoryDrawer';

export type AccountsModalRequest =
  | { type: 'create' }
  | { type: 'money-in'; account?: UnifiedAccountAdapterItem | null }
  | { type: 'money-out'; account?: UnifiedAccountAdapterItem | null }
  | null;

interface FinanceAccountsWorkspaceProps {
  onNavigateSection: (section: FinanceCenterSection, initialSubTab?: FinancialSubTab) => void;
  externalModalRequest?: AccountsModalRequest;
  onConsumeExternalModal?: () => void;
  onOpenTransferForAccount?: (accountId: string) => void;
  onViewAccountTransactions?: (accountId: string) => void;
}

export const FinanceAccountsWorkspace: React.FC<FinanceAccountsWorkspaceProps> = ({
  onNavigateSection,
  externalModalRequest,
  onConsumeExternalModal,
  onOpenTransferForAccount,
  onViewAccountTransactions,
}) => {
  const { user, hasRole } = useAuth();
  const isOwner = hasRole('owner');
  const currentDiscordId = user?.discordId || null;

  const [scopedData, setScopedData] =
    useState<IdentityScopedFinanceState<OwnerFinanceAccountsResponse> | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [search, setSearch] = useState('');
  const [accountType, setAccountType] = useState('ALL');
  const [currency, setCurrency] = useState('ALL');
  const [status, setStatus] = useState('ALL');

  // Active modals
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [editingAccount, setEditingAccount] = useState<UnifiedAccountAdapterItem | null>(null);
  const [txModalState, setTxModalState] = useState<{
    direction: 'IN' | 'OUT';
    account?: UnifiedAccountAdapterItem | null;
  } | null>(null);
  const [correctingAccount, setCorrectingAccount] = useState<UnifiedAccountAdapterItem | null>(null);
  const [historyAccount, setHistoryAccount] = useState<UnifiedAccountAdapterItem | null>(null);

  const trackerRef = useRef(new FinanceRequestTracker());

  // Reset modals and invalidate stale requests on identity change / logout / role revocation
  useEffect(() => {
    trackerRef.current.invalidateAll();
    setShowCreateModal(false);
    setEditingAccount(null);
    setTxModalState(null);
    setCorrectingAccount(null);
    setHistoryAccount(null);
    if (!isOwner || !currentDiscordId) {
      setScopedData(null);
      setError(null);
      setLoading(false);
    }
  }, [isOwner, currentDiscordId]);

  const visibleData = resolveIdentityScopedFinanceState(scopedData, currentDiscordId, isOwner);

  const loadAccounts = useCallback(async () => {
    if (!isOwner || !currentDiscordId) return;
    const gen = trackerRef.current.begin('accounts');
    setLoading(true);
    setError(null);
    try {
      const res = await fetchOwnerFinanceAccounts();
      if (!trackerRef.current.isCurrent('accounts', gen)) return;
      setScopedData({ ownerDiscordId: currentDiscordId, data: res });
    } catch (err: any) {
      if (!trackerRef.current.isCurrent('accounts', gen)) return;
      setScopedData(null);
      setError(err?.message || 'Failed to load financial accounts.');
    } finally {
      if (trackerRef.current.isCurrent('accounts', gen)) {
        setLoading(false);
      }
    }
  }, [isOwner, currentDiscordId]);

  useEffect(() => {
    if (isOwner && currentDiscordId) {
      void loadAccounts();
    }
  }, [isOwner, currentDiscordId, loadAccounts]);

  // Handle Overview Quick Actions forwarded from OwnerFinanceCenter
  useEffect(() => {
    if (!externalModalRequest || !isOwner || !currentDiscordId) return;
    if (externalModalRequest.type === 'create') {
      setShowCreateModal(true);
    } else if (externalModalRequest.type === 'money-in') {
      setTxModalState({ direction: 'IN', account: externalModalRequest.account || null });
    } else if (externalModalRequest.type === 'money-out') {
      setTxModalState({ direction: 'OUT', account: externalModalRequest.account || null });
    }
    onConsumeExternalModal?.();
  }, [externalModalRequest, isOwner, currentDiscordId, onConsumeExternalModal]);

  const allUnifiedAccounts = useMemo(() => {
    if (!visibleData) return [];
    const faItems = visibleData.accounts.map(adaptFinancialAccount);
    const treasuryItems = adaptSiteTreasuryAccounts(visibleData.siteTreasury);
    return [...faItems, ...treasuryItems];
  }, [visibleData]);

  const filteredAccounts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allUnifiedAccounts.filter((acc) => {
      if (acc.isTechnical) return false;
      if (q && !acc.name.toLowerCase().includes(q)) return false;
      if (accountType !== 'ALL') {
        if (accountType === 'PLATFORM' && acc.group !== 'PLATFORM') return false;
        if (accountType === 'SITE_TREASURY' && acc.source !== 'SITE_TREASURY') return false;
        if (
          !['PLATFORM', 'SITE_TREASURY'].includes(accountType) &&
          acc.accountType !== accountType
        ) {
          return false;
        }
      }
      if (currency !== 'ALL' && acc.currency !== currency) return false;
      if (status !== 'ALL' && acc.status !== status) return false;
      return true;
    });
  }, [allUnifiedAccounts, search, accountType, currency, status]);

  const technicalAccounts = useMemo(
    () => allUnifiedAccounts.filter((a) => a.isTechnical),
    [allUnifiedAccounts]
  );

  const grouped = useMemo(
    () => ({
      PLATFORM: filteredAccounts.filter((a) => a.group === 'PLATFORM'),
      BANK: filteredAccounts.filter((a) => a.group === 'BANK'),
      WALLET_TREASURY: filteredAccounts.filter((a) => a.group === 'WALLET_TREASURY'),
      CASH: filteredAccounts.filter((a) => a.group === 'CASH'),
    }),
    [filteredAccounts]
  );

  const handleToggleStatus = async (acc: UnifiedAccountAdapterItem) => {
    const nextStatus = acc.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    const ok = window.confirm(
      `Are you sure you want to set '${acc.name}' to ${nextStatus}?`
    );
    if (!ok) return;
    try {
      await setOwnerFinanceAccountStatus(acc.id, nextStatus);
      await loadAccounts();
    } catch (err: any) {
      setError(err?.message || 'Failed to update account status.');
    }
  };

  if (!isOwner || !currentDiscordId) {
    return null;
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <FinancialAccountFilters
        search={search}
        onSearchChange={setSearch}
        accountType={accountType}
        onAccountTypeChange={setAccountType}
        currency={currency}
        onCurrencyChange={setCurrency}
        status={status}
        onStatusChange={setStatus}
        loading={loading}
        onRefresh={() => void loadAccounts()}
        onAddAccount={() => setShowCreateModal(true)}
      />

      {error && (
        <div
          role="alert"
          style={{
            padding: '0.85rem 1rem',
            borderRadius: '8px',
            backgroundColor: 'rgba(127, 29, 29, 0.3)',
            border: '1px solid rgba(248, 113, 113, 0.45)',
            color: '#FECACA',
          }}
        >
          {error}
        </div>
      )}

      {loading && !visibleData ? (
        <div style={{ padding: '2rem', textAlign: 'center', color: '#CBD5E1' }}>
          Loading financial accounts...
        </div>
      ) : filteredAccounts.length === 0 ? (
        <div
          style={{
            padding: '1.5rem',
            borderRadius: '10px',
            backgroundColor: 'rgba(15, 23, 42, 0.5)',
            border: '1px solid var(--border-subtle)',
            color: '#94A3B8',
            textAlign: 'center',
          }}
        >
          No accounts match your current filters.
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          {(
            [
              { key: 'PLATFORM', title: 'Platform Accounts' },
              { key: 'BANK', title: 'Bank Accounts' },
              { key: 'WALLET_TREASURY', title: 'Wallets & Treasury' },
              { key: 'CASH', title: 'Cash Accounts' },
            ] as const
          ).map(({ key, title }) => {
            const list = grouped[key];
            if (list.length === 0) return null;
            return (
              <section key={key} style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                <h3 style={{ margin: 0, fontSize: '0.98rem', fontWeight: 700, color: '#F8FAFC' }}>
                  {title} ({list.length})
                </h3>
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(275px, 1fr))',
                    gap: '0.85rem',
                  }}
                >
                  {list.map((acc) => (
                    <FinancialAccountCard
                      key={acc.key}
                      account={acc}
                      onAddMoney={(item) => setTxModalState({ direction: 'IN', account: item })}
                      onMoneyOut={(item) => setTxModalState({ direction: 'OUT', account: item })}
                      onEdit={(item) => setEditingAccount(item)}
                      onCorrectBalance={(item) => setCorrectingAccount(item)}
                      onViewHistory={(item) => setHistoryAccount(item)}
                      onToggleStatus={(item) => void handleToggleStatus(item)}
                      onNavigateTransfer={() =>
                        onOpenTransferForAccount
                          ? onOpenTransferForAccount(acc.id)
                          : onNavigateSection('transactions')
                      }
                    />
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      )}

      {/* Technical Accounting Notice */}
      {technicalAccounts.length > 0 && (
        <div
          style={{
            padding: '0.8rem 1rem',
            borderRadius: '8px',
            backgroundColor: 'rgba(30, 41, 59, 0.45)',
            border: '1px solid rgba(148, 163, 184, 0.22)',
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '0.5rem',
            fontSize: '0.78rem',
            color: '#CBD5E1',
          }}
        >
          <span>
            <strong>Technical Accounting Accounts ({technicalAccounts.length}):</strong>{' '}
            Clearing and system control accounts are excluded from daily Money In/Out and
            managed in Advanced Accounting.
          </span>
          <button
            type="button"
            onClick={() => onNavigateSection('advanced', 'ledger')}
            style={{
              padding: '0.35rem 0.7rem',
              borderRadius: '7px',
              border: '1px solid rgba(148, 163, 184, 0.3)',
              backgroundColor: 'rgba(15, 23, 42, 0.65)',
              color: '#E2E8F0',
              fontSize: '0.76rem',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            Open Advanced Accounting &rarr;
          </button>
        </div>
      )}

      {/* Modals */}
      {showCreateModal && (
        <CreateFinancialAccountModal
          onClose={() => setShowCreateModal(false)}
          onSuccess={loadAccounts}
        />
      )}

      {editingAccount && (
        <EditFinancialAccountModal
          account={editingAccount}
          onClose={() => setEditingAccount(null)}
          onSuccess={loadAccounts}
        />
      )}

      {txModalState && (
        <AccountTransactionModal
          direction={txModalState.direction}
          accounts={allUnifiedAccounts}
          initialAccount={txModalState.account}
          onClose={() => setTxModalState(null)}
          onSuccess={loadAccounts}
          onRedirectWorkflow={onNavigateSection}
        />
      )}

      {correctingAccount && (
        <BalanceCorrectionModal
          account={correctingAccount}
          onClose={() => setCorrectingAccount(null)}
          onSuccess={loadAccounts}
        />
      )}

      {historyAccount && (
        <AccountHistoryDrawer
          account={historyAccount}
          onClose={() => setHistoryAccount(null)}
          onViewAllTransactions={
            onViewAccountTransactions
              ? () => onViewAccountTransactions(historyAccount.id)
              : undefined
          }
        />
      )}
    </div>
  );
};
