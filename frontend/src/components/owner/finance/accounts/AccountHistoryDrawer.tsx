/**
 * frontend/src/components/owner/finance/accounts/AccountHistoryDrawer.tsx
 *
 * Individual account transaction history drawer (TASK-004.2).
 * Displays human-readable Money In / Money Out labels with pagination.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { fetchOwnerAccountTransactions } from '../../../../services/ownerFinanceAccounts';
import { FinancialTransactionItem } from '../../../../types/financialAccounts';
import { UnifiedAccountAdapterItem } from '../../../../utils/financialAccountCapabilities';
import { formatMinorUnitsForDisplay } from '../../../../utils/financialAmountUtils';
import { FinanceRequestTracker } from '../../../../utils/financeCenterStateGuard';

interface AccountHistoryDrawerProps {
  account: UnifiedAccountAdapterItem;
  onClose: () => void;
  onViewAllTransactions?: () => void;
}

export const AccountHistoryDrawer: React.FC<AccountHistoryDrawerProps> = ({
  account,
  onClose,
  onViewAllTransactions,
}) => {
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [transactions, setTransactions] = useState<FinancialTransactionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const trackerRef = useRef(new FinanceRequestTracker());

  const loadHistory = useCallback(
    async (targetPage: number) => {
      const gen = trackerRef.current.begin(`history:${account.id}`);
      setLoading(true);
      setError(null);
      try {
        const res = await fetchOwnerAccountTransactions(account.id, {
          page: targetPage,
          limit: 10,
        });
        if (!trackerRef.current.isCurrent(`history:${account.id}`, gen)) return;
        setTransactions(res.transactions || []);
        setTotalPages(res.pagination?.totalPages || 1);
      } catch (err: any) {
        if (!trackerRef.current.isCurrent(`history:${account.id}`, gen)) return;
        setTransactions([]);
        setError(err?.message || 'Failed to load account transaction history.');
      } finally {
        if (trackerRef.current.isCurrent(`history:${account.id}`, gen)) {
          setLoading(false);
        }
      }
    },
    [account.id]
  );

  useEffect(() => {
    void loadHistory(page);
  }, [loadHistory, page]);

  return (
    <div style={overlayStyle} role="dialog" aria-modal="true" aria-label="Account History">
      <div style={drawerStyle}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <h3 style={{ margin: 0, fontSize: '1.05rem', color: '#F8FAFC' }}>
              {account.name} — Transaction History
            </h3>
            <div style={{ fontSize: '0.78rem', color: '#94A3B8', marginTop: '0.2rem' }}>
              Current: {formatMinorUnitsForDisplay(account.currentBalance, account.currency)} ·
              Available: {formatMinorUnitsForDisplay(account.availableBalance, account.currency)} ·{' '}
              {account.status}
            </div>
          </div>
          <button type="button" onClick={onClose} style={closeBtnStyle}>
            &times;
          </button>
        </div>

        {loading && (
          <div style={{ padding: '1.25rem', color: '#CBD5E1', textAlign: 'center' }}>
            Loading transactions...
          </div>
        )}

        {error && (
          <div style={{ padding: '0.85rem', color: '#FECACA', backgroundColor: 'rgba(127,29,29,0.3)', borderRadius: '8px' }}>
            {error}
          </div>
        )}

        {!loading && !error && transactions.length === 0 && (
          <div style={{ padding: '1.25rem', color: '#94A3B8' }}>
            No transactions recorded for this account yet.
          </div>
        )}

        {!loading && !error && transactions.length > 0 && (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
              <thead>
                <tr style={{ textAlign: 'left', color: '#94A3B8', borderBottom: '1px solid var(--border-subtle)' }}>
                  <th style={{ padding: '0.45rem' }}>Date</th>
                  <th style={{ padding: '0.45rem' }}>Movement</th>
                  <th style={{ padding: '0.45rem' }}>Amount</th>
                  <th style={{ padding: '0.45rem' }}>Reason</th>
                  <th style={{ padding: '0.45rem' }}>Status</th>
                  <th style={{ padding: '0.45rem' }}>Reference</th>
                </tr>
              </thead>
              <tbody>
                {transactions.map((tx) => (
                  <tr key={tx.id} style={{ borderBottom: '1px solid rgba(148,163,184,0.12)' }}>
                    <td style={{ padding: '0.45rem', color: '#94A3B8' }}>
                      {new Date(tx.createdAt).toLocaleString()}
                    </td>
                    <td
                      style={{
                        padding: '0.45rem',
                        fontWeight: 700,
                        color: tx.direction === 'CREDIT' ? '#34D399' : '#FDA4AF',
                      }}
                    >
                      {tx.direction === 'CREDIT' ? 'Money In' : 'Money Out'}
                    </td>
                    <td style={{ padding: '0.45rem', fontWeight: 700, color: '#F8FAFC' }}>
                      {formatMinorUnitsForDisplay(tx.amount, tx.currency)}
                    </td>
                    <td style={{ padding: '0.45rem', color: '#E2E8F0' }}>
                      <div>{tx.reason}</div>
                      {tx.description && (
                        <div style={{ fontSize: '0.72rem', color: '#94A3B8' }}>{tx.description}</div>
                      )}
                    </td>
                    <td style={{ padding: '0.45rem', color: '#CBD5E1' }}>{tx.status}</td>
                    <td style={{ padding: '0.45rem', fontFamily: 'monospace', color: '#CBD5E1' }}>
                      {tx.transactionRef}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 'auto', flexWrap: 'wrap', gap: '0.5rem' }}>
          <span style={{ fontSize: '0.78rem', color: '#94A3B8' }}>
            Page {page} of {totalPages}
          </span>
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            {onViewAllTransactions && (
              <button
                type="button"
                data-testid="drawer-view-all-tx-btn"
                onClick={() => {
                  onClose();
                  onViewAllTransactions();
                }}
                style={{
                  ...pageBtnStyle,
                  border: '1px solid rgba(139, 92, 246, 0.5)',
                  color: '#DDD6FE',
                }}
              >
                View All Transactions &rarr;
              </button>
            )}
            <button
              type="button"
              disabled={page <= 1 || loading}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              style={pageBtnStyle}
            >
              Previous
            </button>
            <button
              type="button"
              disabled={page >= totalPages || loading}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              style={pageBtnStyle}
            >
              Next
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

const overlayStyle: React.CSSProperties = {
  position: 'fixed',
  inset: 0,
  backgroundColor: 'rgba(2, 6, 23, 0.78)',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  padding: '1rem',
  zIndex: 60,
};

const drawerStyle: React.CSSProperties = {
  width: '100%',
  maxWidth: '760px',
  maxHeight: '88vh',
  overflowY: 'auto',
  padding: '1.25rem',
  borderRadius: '12px',
  backgroundColor: '#0F172A',
  border: '1px solid rgba(148, 163, 184, 0.3)',
  display: 'flex',
  flexDirection: 'column',
  gap: '0.85rem',
};

const closeBtnStyle: React.CSSProperties = {
  background: 'none',
  border: 'none',
  color: '#94A3B8',
  fontSize: '1.35rem',
  cursor: 'pointer',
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
