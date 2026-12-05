/**
 * frontend/src/components/owner/finance/transactions/FinanceTransactionTable.tsx
 */
import React from 'react';
import { UnifiedTransactionRecord } from '../../../../types/financeTransactions';
import {
  formatTransactionStatusLabel,
  TRANSACTION_CATEGORY_META,
} from '../../../../utils/financeTransactionClassification';
import { formatMinorUnitsForDisplay } from '../../../../utils/financialAmountUtils';

interface FinanceTransactionTableProps {
  transactions: UnifiedTransactionRecord[];
  onSelectTransaction: (tx: UnifiedTransactionRecord) => void;
}

export const FinanceTransactionTable: React.FC<FinanceTransactionTableProps> = ({
  transactions,
  onSelectTransaction,
}) => {
  if (transactions.length === 0) {
    return (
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
        No transactions match your selected filters.
      </div>
    );
  }

  return (
    <div
      style={{
        padding: '0.75rem',
        borderRadius: '10px',
        backgroundColor: 'rgba(15, 23, 42, 0.6)',
        border: '1px solid var(--border-subtle)',
        overflowX: 'auto',
      }}
    >
      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
        <thead>
          <tr style={{ textAlign: 'left', color: '#94A3B8', borderBottom: '1px solid var(--border-subtle)' }}>
            <th style={{ padding: '0.5rem' }}>Date</th>
            <th style={{ padding: '0.5rem' }}>Reference</th>
            <th style={{ padding: '0.5rem' }}>Category</th>
            <th style={{ padding: '0.5rem' }}>Account / Flow</th>
            <th style={{ padding: '0.5rem' }}>Money In</th>
            <th style={{ padding: '0.5rem' }}>Money Out</th>
            <th style={{ padding: '0.5rem' }}>Status</th>
            <th style={{ padding: '0.5rem' }}>Reason</th>
            <th style={{ padding: '0.5rem' }}></th>
          </tr>
        </thead>
        <tbody>
          {transactions.map((tx) => {
            const meta = TRANSACTION_CATEGORY_META[tx.category] || {
              label: tx.category,
              color: '#CBD5E1',
              bg: 'rgba(148, 163, 184, 0.16)',
            };
            const isTransfer = tx.recordKind === 'TRANSFER';
            const inDisplay =
              tx.moneyInAmount != null
                ? formatMinorUnitsForDisplay(tx.moneyInAmount, tx.destinationCurrency || tx.currency)
                : isTransfer && tx.destinationAmount != null && tx.destinationCurrency
                ? formatMinorUnitsForDisplay(tx.destinationAmount, tx.destinationCurrency)
                : '—';
            const outDisplay =
              tx.moneyOutAmount != null
                ? formatMinorUnitsForDisplay(tx.moneyOutAmount, tx.sourceCurrency || tx.currency)
                : isTransfer && tx.sourceAmount != null && tx.sourceCurrency
                ? formatMinorUnitsForDisplay(tx.sourceAmount, tx.sourceCurrency)
                : '—';

            return (
              <tr key={tx.id} style={{ borderBottom: '1px solid rgba(148, 163, 184, 0.12)' }}>
                <td style={{ padding: '0.5rem', color: '#94A3B8', whiteSpace: 'nowrap' }}>
                  {new Date(tx.createdAt).toLocaleString()}
                </td>
                <td style={{ padding: '0.5rem', fontFamily: 'monospace', color: '#CBD5E1' }}>
                  {tx.reference}
                </td>
                <td style={{ padding: '0.5rem' }}>
                  <span
                    style={{
                      padding: '0.18rem 0.5rem',
                      borderRadius: '999px',
                      fontSize: '0.72rem',
                      fontWeight: 700,
                      color: meta.color,
                      backgroundColor: meta.bg,
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {meta.label}
                  </span>
                </td>
                <td style={{ padding: '0.5rem', color: '#F8FAFC' }}>{tx.accountName}</td>
                <td style={{ padding: '0.5rem', color: '#6EE7B7', fontWeight: 700 }}>
                  {inDisplay}
                </td>
                <td style={{ padding: '0.5rem', color: '#FDA4AF', fontWeight: 700 }}>
                  {outDisplay}
                </td>
                <td style={{ padding: '0.5rem', color: '#CBD5E1' }}>
                  {formatTransactionStatusLabel(tx.status)}
                </td>
                <td style={{ padding: '0.5rem', color: '#E2E8F0', maxWidth: '220px' }}>
                  {tx.reason}
                </td>
                <td style={{ padding: '0.5rem' }}>
                  <button
                    type="button"
                    data-tx-detail={tx.reference}
                    onClick={() => onSelectTransaction(tx)}
                    style={{
                      padding: '0.28rem 0.6rem',
                      borderRadius: '6px',
                      border: '1px solid rgba(148, 163, 184, 0.3)',
                      backgroundColor: 'rgba(30, 41, 59, 0.7)',
                      color: '#E2E8F0',
                      fontSize: '0.74rem',
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    Details
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
};
