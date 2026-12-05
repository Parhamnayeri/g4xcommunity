/**
 * frontend/src/components/owner/finance/transactions/FinanceTransactionSummary.tsx
 */
import React from 'react';
import { UnifiedTransactionsSummary } from '../../../../types/financeTransactions';
import { formatMinorUnitsForDisplay } from '../../../../utils/financialAmountUtils';

interface FinanceTransactionSummaryProps {
  summary: UnifiedTransactionsSummary;
}

function renderCurrencyMap(map: Record<string, number>, emptyText: string) {
  const entries = Object.entries(map).filter(([, val]) => val > 0);
  if (entries.length === 0) return emptyText;
  return entries.map(([curr, val]) => formatMinorUnitsForDisplay(val, curr)).join(' · ');
}

export const FinanceTransactionSummary: React.FC<FinanceTransactionSummaryProps> = ({
  summary,
}) => {
  const cards = [
    {
      label: 'External Money In',
      value: renderCurrencyMap(summary.externalMoneyInByCurrency, 'None'),
      note: 'Excludes internal transfers & corrections',
      border: 'rgba(16, 185, 129, 0.35)',
      color: '#6EE7B7',
    },
    {
      label: 'External Money Out',
      value: renderCurrencyMap(summary.externalMoneyOutByCurrency, 'None'),
      note: 'Expenses & withdrawals (excl. transfers)',
      border: 'rgba(244, 63, 94, 0.35)',
      color: '#FDA4AF',
    },
    {
      label: 'Internal Transfer Volume',
      value: renderCurrencyMap(summary.internalTransferVolumeByCurrency, 'None'),
      note: 'Not counted as revenue or expense',
      border: 'rgba(59, 130, 246, 0.35)',
      color: '#93C5FD',
    },
    {
      label: 'Currency Exchange Volume',
      value: renderCurrencyMap(summary.currencyExchangeSourceVolumeByCurrency, 'None'),
      note: `Matched: ${summary.totalMatchedCount} · Pending: ${summary.pendingCount}`,
      border: 'rgba(245, 158, 11, 0.35)',
      color: '#FCD34D',
    },
  ];

  return (
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
        gap: '0.75rem',
      }}
    >
      {cards.map((c) => (
        <div
          key={c.label}
          style={{
            padding: '0.85rem 1rem',
            borderRadius: '10px',
            backgroundColor: 'rgba(15, 23, 42, 0.62)',
            border: `1px solid ${c.border}`,
          }}
        >
          <div style={{ fontSize: '0.74rem', fontWeight: 700, color: c.color }}>{c.label}</div>
          <div style={{ fontSize: '1.05rem', fontWeight: 800, color: '#F8FAFC', marginTop: '0.25rem' }}>
            {c.value}
          </div>
          <div style={{ fontSize: '0.71rem', color: '#94A3B8', marginTop: '0.2rem' }}>{c.note}</div>
        </div>
      ))}
    </div>
  );
};
