/**
 * frontend/src/components/owner/finance/FinanceRecentActivity.tsx
 */
import React from 'react';
import { FinanceCenterRecentTransactionItem } from '../../../types/financeCenter';
import { formatFinanceAmount } from '../../../utils/financeCenterStateGuard';

interface FinanceRecentActivityProps {
  transactions: FinanceCenterRecentTransactionItem[];
  onViewAllTransactions: () => void;
}

export const FinanceRecentActivity: React.FC<FinanceRecentActivityProps> = ({
  transactions,
  onViewAllTransactions,
}) => {
  return (
    <div
      style={{
        padding: '1rem',
        borderRadius: '10px',
        backgroundColor: 'rgba(15, 23, 42, 0.6)',
        border: '1px solid var(--border-subtle)',
        display: 'flex',
        flexDirection: 'column',
        gap: '0.75rem',
      }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '0.75rem',
        }}
      >
        <div>
          <h3 style={{ margin: 0, fontSize: '0.96rem', fontWeight: 700, color: '#F8FAFC' }}>
            Recent Financial Activity
          </h3>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
            Latest recorded FinancialTransaction entries across accounts
          </div>
        </div>
        <button
          type="button"
          onClick={onViewAllTransactions}
          style={{
            padding: '0.38rem 0.75rem',
            borderRadius: '7px',
            border: '1px solid rgba(148, 163, 184, 0.3)',
            backgroundColor: 'rgba(30, 41, 59, 0.6)',
            color: '#E2E8F0',
            fontWeight: 600,
            fontSize: '0.78rem',
            cursor: 'pointer',
          }}
        >
          View All Transactions &rarr;
        </button>
      </div>

      {transactions.length === 0 ? (
        <div style={{ fontSize: '0.82rem', color: '#94A3B8', padding: '0.75rem 0' }}>
          No financial transactions recorded yet.
        </div>
      ) : (
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
            <thead>
              <tr style={{ textAlign: 'left', color: '#94A3B8', borderBottom: '1px solid var(--border-subtle)' }}>
                <th style={{ padding: '0.45rem 0.5rem' }}>Ref</th>
                <th style={{ padding: '0.45rem 0.5rem' }}>Account</th>
                <th style={{ padding: '0.45rem 0.5rem' }}>Type</th>
                <th style={{ padding: '0.45rem 0.5rem' }}>Amount</th>
                <th style={{ padding: '0.45rem 0.5rem' }}>Status</th>
                <th style={{ padding: '0.45rem 0.5rem' }}>Date</th>
              </tr>
            </thead>
            <tbody>
              {transactions.map((tx) => (
                <tr key={tx.id} style={{ borderBottom: '1px solid rgba(148, 163, 184, 0.12)' }}>
                  <td style={{ padding: '0.45rem 0.5rem', fontFamily: 'monospace', color: '#CBD5E1' }}>
                    {tx.transactionRef}
                  </td>
                  <td style={{ padding: '0.45rem 0.5rem', color: '#F8FAFC' }}>{tx.accountName}</td>
                  <td style={{ padding: '0.45rem 0.5rem', color: '#CBD5E1' }}>{tx.type}</td>
                  <td
                    style={{
                      padding: '0.45rem 0.5rem',
                      fontWeight: 700,
                      color: tx.direction === 'CREDIT' ? '#34D399' : '#FDA4AF',
                    }}
                  >
                    {tx.direction === 'CREDIT' ? '+' : '-'}
                    {formatFinanceAmount(tx.amount, tx.currency)}
                  </td>
                  <td style={{ padding: '0.45rem 0.5rem', color: '#CBD5E1' }}>{tx.status}</td>
                  <td style={{ padding: '0.45rem 0.5rem', color: '#94A3B8' }}>
                    {new Date(tx.createdAt).toLocaleString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
