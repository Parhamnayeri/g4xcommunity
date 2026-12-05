/**
 * frontend/src/components/owner/finance/transactions/FinanceTransactionsWorkspace.tsx
 *
 * Consolidated Transactions & Transfer Money workspace (TASK-004.3).
 * Uses server-side deduplicated transactions, independent request tracking,
 * identity-scoped state isolation, and URL query param integration (`?accountId=`).
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../../../../hooks/useAuth';
import { fetchOwnerFinanceAccounts } from '../../../../services/ownerFinanceAccounts';
import {
  fetchOwnerTransactions,
  getOwnerTransactionsCsvUrl,
  TransactionQueryFilters,
} from '../../../../services/ownerFinanceTransactions';
import {
  UnifiedTransactionRecord,
  UnifiedTransactionsResponse,
} from '../../../../types/financeTransactions';
import { FinanceCenterSection } from '../../../../types/financeCenter';
import {
  adaptFinancialAccount,
  UnifiedAccountAdapterItem,
} from '../../../../utils/financialAccountCapabilities';
import {
  FinanceRequestTracker,
  IdentityScopedFinanceState,
  resolveIdentityScopedFinanceState,
} from '../../../../utils/financeCenterStateGuard';
import { FinancialSubTab } from '../../../admin/FinancialManagementWorkspace';
import { FinanceTransactionSummary } from './FinanceTransactionSummary';
import { FinanceTransactionFilters } from './FinanceTransactionFilters';
import { FinanceTransactionTable } from './FinanceTransactionTable';
import { FinanceTransactionDetails } from './FinanceTransactionDetails';
import { AccountTransferModal } from './AccountTransferModal';

interface FinanceTransactionsWorkspaceProps {
  onNavigateSection: (section: FinanceCenterSection, initialSubTab?: FinancialSubTab) => void;
  externalTransferRequest?: { accountId?: string } | null;
  onConsumeExternalTransfer?: () => void;
}

export const FinanceTransactionsWorkspace: React.FC<FinanceTransactionsWorkspaceProps> = ({
  onNavigateSection,
  externalTransferRequest,
  onConsumeExternalTransfer,
}) => {
  const { user, hasRole } = useAuth();
  const isOwner = hasRole('owner');
  const currentDiscordId = user?.discordId || null;

  const [searchParams, setSearchParams] = useSearchParams();
  const urlAccountId = searchParams.get('accountId') || 'ALL';

  const [filters, setFilters] = useState<TransactionQueryFilters>({
    category: 'ALL',
    accountId: urlAccountId,
    currency: 'ALL',
    status: 'ALL',
    page: 1,
    limit: 20,
  });

  useEffect(() => {
    setFilters((prev) =>
      prev.accountId === urlAccountId ? prev : { ...prev, accountId: urlAccountId, page: 1 }
    );
  }, [urlAccountId]);

  const [scopedTxData, setScopedTxData] =
    useState<IdentityScopedFinanceState<UnifiedTransactionsResponse> | null>(null);
  const [scopedAccounts, setScopedAccounts] =
    useState<IdentityScopedFinanceState<UnifiedAccountAdapterItem[]> | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [selectedTx, setSelectedTx] = useState<UnifiedTransactionRecord | null>(null);
  const [transferModalSource, setTransferModalSource] = useState<
    UnifiedAccountAdapterItem | null | undefined
  >(undefined); // undefined = closed, null = open no preselect, item = open with preselect

  const trackerRef = useRef(new FinanceRequestTracker());

  useEffect(() => {
    trackerRef.current.invalidateAll();
    setSelectedTx(null);
    setTransferModalSource(undefined);
    if (!isOwner || !currentDiscordId) {
      setScopedTxData(null);
      setScopedAccounts(null);
      setError(null);
      setLoading(false);
    }
  }, [isOwner, currentDiscordId]);

  const visibleTxData = resolveIdentityScopedFinanceState(
    scopedTxData,
    currentDiscordId,
    isOwner
  );
  const visibleAccounts =
    resolveIdentityScopedFinanceState(scopedAccounts, currentDiscordId, isOwner) || [];

  const loadAccounts = useCallback(async () => {
    if (!isOwner || !currentDiscordId) return;
    const gen = trackerRef.current.begin('tx-accounts');
    try {
      const res = await fetchOwnerFinanceAccounts();
      if (!trackerRef.current.isCurrent('tx-accounts', gen)) return;
      setScopedAccounts({
        ownerDiscordId: currentDiscordId,
        data: (res.accounts || []).map(adaptFinancialAccount),
      });
    } catch {
      // non-fatal for table; transfer selector will show available accounts
    }
  }, [isOwner, currentDiscordId]);

  const loadTransactions = useCallback(async () => {
    if (!isOwner || !currentDiscordId) return;
    const gen = trackerRef.current.begin('transactions');
    setLoading(true);
    setError(null);
    try {
      const res = await fetchOwnerTransactions(filters);
      if (!trackerRef.current.isCurrent('transactions', gen)) return;
      setScopedTxData({ ownerDiscordId: currentDiscordId, data: res });
    } catch (err: any) {
      if (!trackerRef.current.isCurrent('transactions', gen)) return;
      setScopedTxData(null);
      setError(err?.message || 'Failed to load financial transactions.');
    } finally {
      if (trackerRef.current.isCurrent('transactions', gen)) {
        setLoading(false);
      }
    }
  }, [isOwner, currentDiscordId, filters]);

  useEffect(() => {
    if (isOwner && currentDiscordId) {
      void loadAccounts();
    }
  }, [isOwner, currentDiscordId, loadAccounts]);

  useEffect(() => {
    if (isOwner && currentDiscordId) {
      void loadTransactions();
    }
  }, [isOwner, currentDiscordId, loadTransactions]);

  useEffect(() => {
    if (!externalTransferRequest || !isOwner || !currentDiscordId) return;
    const preselected = externalTransferRequest.accountId
      ? visibleAccounts.find((a) => a.id === externalTransferRequest.accountId) || null
      : null;
    setTransferModalSource(preselected);
    onConsumeExternalTransfer?.();
  }, [externalTransferRequest, visibleAccounts, isOwner, currentDiscordId, onConsumeExternalTransfer]);

  const handleFiltersChange = (next: TransactionQueryFilters) => {
    setFilters(next);
    const nextParams = new URLSearchParams(searchParams);
    if (next.accountId && next.accountId !== 'ALL') {
      nextParams.set('accountId', next.accountId);
    } else {
      nextParams.delete('accountId');
    }
    setSearchParams(nextParams);
  };

  const csvUrl = useMemo(() => getOwnerTransactionsCsvUrl(filters), [filters]);

  if (!isOwner || !currentDiscordId) {
    return null;
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      {visibleTxData && <FinanceTransactionSummary summary={visibleTxData.summary} />}

      <FinanceTransactionFilters
        filters={filters}
        accounts={visibleAccounts}
        loading={loading}
        onChange={handleFiltersChange}
        onRefresh={() => void loadTransactions()}
        onOpenTransfer={() => setTransferModalSource(null)}
        csvUrl={csvUrl}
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

      {loading && !visibleTxData ? (
        <div style={{ padding: '2rem', textAlign: 'center', color: '#CBD5E1' }}>
          Loading consolidated transactions...
        </div>
      ) : (
        visibleTxData && (
          <>
            <FinanceTransactionTable
              transactions={visibleTxData.transactions}
              onSelectTransaction={(tx) => setSelectedTx(tx)}
            />

            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                fontSize: '0.8rem',
                color: '#94A3B8',
              }}
            >
              <span>
                Page {visibleTxData.pagination.page} of {visibleTxData.pagination.totalPages} (
                {visibleTxData.pagination.total} logical movements)
              </span>
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <button
                  type="button"
                  disabled={(filters.page || 1) <= 1 || loading}
                  onClick={() =>
                    setFilters((prev) => ({ ...prev, page: Math.max(1, (prev.page || 1) - 1) }))
                  }
                  style={pageBtnStyle}
                >
                  Previous
                </button>
                <button
                  type="button"
                  disabled={
                    (filters.page || 1) >= visibleTxData.pagination.totalPages || loading
                  }
                  onClick={() =>
                    setFilters((prev) => ({
                      ...prev,
                      page: Math.min(
                        visibleTxData.pagination.totalPages,
                        (prev.page || 1) + 1
                      ),
                    }))
                  }
                  style={pageBtnStyle}
                >
                  Next
                </button>
              </div>
            </div>
          </>
        )
      )}

      {selectedTx && (
        <FinanceTransactionDetails
          transaction={selectedTx}
          onClose={() => setSelectedTx(null)}
          onOpenAdvancedLedger={() => onNavigateSection('advanced', 'ledger')}
        />
      )}

      {transferModalSource !== undefined && (
        <AccountTransferModal
          accounts={visibleAccounts}
          initialSourceAccount={transferModalSource}
          onClose={() => setTransferModalSource(undefined)}
          onSuccess={async () => {
            await Promise.all([loadAccounts(), loadTransactions()]);
          }}
        />
      )}
    </div>
  );
};

const pageBtnStyle: React.CSSProperties = {
  padding: '0.38rem 0.75rem',
  borderRadius: '7px',
  border: '1px solid rgba(148, 163, 184, 0.3)',
  backgroundColor: 'rgba(30, 41, 59, 0.7)',
  color: '#E2E8F0',
  fontSize: '0.78rem',
  fontWeight: 600,
  cursor: 'pointer',
};
