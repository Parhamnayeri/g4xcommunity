/**
 * frontend/src/components/owner/finance/transactions/FinanceTransactionFilters.tsx
 */
import React from 'react';
import { TransactionQueryFilters } from '../../../../services/ownerFinanceTransactions';
import { UnifiedAccountAdapterItem } from '../../../../utils/financialAccountCapabilities';

interface FinanceTransactionFiltersProps {
  filters: TransactionQueryFilters;
  accounts: UnifiedAccountAdapterItem[];
  loading: boolean;
  onChange: (next: TransactionQueryFilters) => void;
  onRefresh: () => void;
  onOpenTransfer: () => void;
  csvUrl: string;
}

export const FinanceTransactionFilters: React.FC<FinanceTransactionFiltersProps> = ({
  filters,
  accounts,
  loading,
  onChange,
  onRefresh,
  onOpenTransfer,
  csvUrl,
}) => {
  const inputStyle: React.CSSProperties = {
    padding: '0.42rem 0.65rem',
    borderRadius: '7px',
    border: '1px solid rgba(148, 163, 184, 0.25)',
    backgroundColor: 'rgba(15, 23, 42, 0.78)',
    color: '#F8FAFC',
    fontSize: '0.8rem',
  };

  return (
    <div
      style={{
        padding: '0.85rem 1rem',
        borderRadius: '10px',
        backgroundColor: 'rgba(15, 23, 42, 0.55)',
        border: '1px solid var(--border-subtle)',
        display: 'flex',
        flexDirection: 'column',
        gap: '0.65rem',
      }}
    >
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', alignItems: 'center' }}>
        <input
          type="text"
          aria-label="Search transactions"
          placeholder="Search reference, reason, account..."
          value={filters.search || ''}
          onChange={(e) => onChange({ ...filters, search: e.target.value, page: 1 })}
          style={{ ...inputStyle, minWidth: '190px', flex: '1 1 190px' }}
        />

        <select
          aria-label="Filter by category"
          value={filters.category || 'ALL'}
          onChange={(e) => onChange({ ...filters, category: e.target.value, page: 1 })}
          style={inputStyle}
        >
          <option value="ALL">All Categories</option>
          <option value="MONEY_IN">Money In</option>
          <option value="MONEY_OUT">Money Out</option>
          <option value="INTERNAL_TRANSFER">Internal Transfers</option>
          <option value="CURRENCY_EXCHANGE">Currency Exchange</option>
          <option value="BALANCE_CORRECTION">Balance Corrections</option>
          <option value="WITHDRAWAL">Withdrawals</option>
        </select>

        <select
          aria-label="Filter by account"
          value={filters.accountId || 'ALL'}
          onChange={(e) => onChange({ ...filters, accountId: e.target.value, page: 1 })}
          style={inputStyle}
        >
          <option value="ALL">All Accounts</option>
          {accounts
            .filter((a) => a.source === 'FINANCIAL_ACCOUNT')
            .map((acc) => (
              <option key={acc.id} value={acc.id}>
                {acc.name}
              </option>
            ))}
        </select>

        <select
          aria-label="Filter by currency"
          value={filters.currency || 'ALL'}
          onChange={(e) => onChange({ ...filters, currency: e.target.value, page: 1 })}
          style={inputStyle}
        >
          <option value="ALL">All Currencies</option>
          <option value="USD">USD</option>
          <option value="IRR">Toman (IRT)</option>
        </select>

        <select
          aria-label="Filter by status"
          value={filters.status || 'ALL'}
          onChange={(e) => onChange({ ...filters, status: e.target.value, page: 1 })}
          style={inputStyle}
        >
          <option value="ALL">All Statuses</option>
          <option value="COMPLETED">Completed</option>
          <option value="PENDING">Pending</option>
          <option value="FAILED">Failed</option>
          <option value="REVERSED">Reversed</option>
        </select>
      </div>

      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '0.5rem',
        }}
      >
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', alignItems: 'center' }}>
          <input
            type="date"
            aria-label="From date"
            value={filters.fromDate || ''}
            onChange={(e) => onChange({ ...filters, fromDate: e.target.value, page: 1 })}
            style={inputStyle}
          />
          <span style={{ fontSize: '0.76rem', color: '#94A3B8' }}>to</span>
          <input
            type="date"
            aria-label="To date"
            value={filters.toDate || ''}
            onChange={(e) => onChange({ ...filters, toDate: e.target.value, page: 1 })}
            style={inputStyle}
          />
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', alignItems: 'center' }}>
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            style={{
              padding: '0.42rem 0.8rem',
              borderRadius: '7px',
              border: '1px solid rgba(148, 163, 184, 0.3)',
              backgroundColor: 'rgba(30, 41, 59, 0.7)',
              color: '#E2E8F0',
              fontSize: '0.8rem',
              fontWeight: 600,
              cursor: loading ? 'not-allowed' : 'pointer',
            }}
          >
            {loading ? 'Loading...' : 'Refresh'}
          </button>

          <a
            href={csvUrl}
            data-testid="export-csv-link"
            style={{
              padding: '0.42rem 0.8rem',
              borderRadius: '7px',
              border: '1px solid rgba(148, 163, 184, 0.3)',
              backgroundColor: 'rgba(30, 41, 59, 0.7)',
              color: '#E2E8F0',
              fontSize: '0.8rem',
              fontWeight: 600,
              textDecoration: 'none',
            }}
          >
            Export CSV
          </a>

          <button
            type="button"
            data-testid="open-transfer-modal-btn"
            onClick={onOpenTransfer}
            style={{
              padding: '0.44rem 0.9rem',
              borderRadius: '7px',
              border: 'none',
              backgroundColor: '#7C3AED',
              color: '#FFFFFF',
              fontSize: '0.8rem',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            Transfer Money
          </button>
        </div>
      </div>
    </div>
  );
};
