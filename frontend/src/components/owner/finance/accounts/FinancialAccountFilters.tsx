/**
 * frontend/src/components/owner/finance/accounts/FinancialAccountFilters.tsx
 */
import React from 'react';

interface FinancialAccountFiltersProps {
  search: string;
  onSearchChange: (val: string) => void;
  accountType: string;
  onAccountTypeChange: (val: string) => void;
  currency: string;
  onCurrencyChange: (val: string) => void;
  status: string;
  onStatusChange: (val: string) => void;
  loading: boolean;
  onRefresh: () => void;
  onAddAccount: () => void;
}

export const FinancialAccountFilters: React.FC<FinancialAccountFiltersProps> = ({
  search,
  onSearchChange,
  accountType,
  onAccountTypeChange,
  currency,
  onCurrencyChange,
  status,
  onStatusChange,
  loading,
  onRefresh,
  onAddAccount,
}) => {
  const inputStyle: React.CSSProperties = {
    padding: '0.45rem 0.7rem',
    borderRadius: '8px',
    border: '1px solid rgba(148, 163, 184, 0.25)',
    backgroundColor: 'rgba(15, 23, 42, 0.75)',
    color: '#F8FAFC',
    fontSize: '0.82rem',
  };

  return (
    <div
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        gap: '0.6rem',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '0.85rem 1rem',
        borderRadius: '10px',
        backgroundColor: 'rgba(15, 23, 42, 0.55)',
        border: '1px solid var(--border-subtle)',
      }}
    >
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.55rem', flex: 1 }}>
        <input
          type="text"
          aria-label="Search accounts by name"
          placeholder="Search account name..."
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
          style={{ ...inputStyle, minWidth: '180px', flex: '1 1 180px' }}
        />

        <select
          aria-label="Filter by account type"
          value={accountType}
          onChange={(e) => onAccountTypeChange(e.target.value)}
          style={inputStyle}
        >
          <option value="ALL">All Types</option>
          <option value="PLATFORM">Platform Accounts</option>
          <option value="BANK_ACCOUNT">Bank Accounts</option>
          <option value="USD_WALLET">USD Wallets</option>
          <option value="TOMAN_WALLET">Toman Wallets</option>
          <option value="CASH_ACCOUNT">Cash Accounts</option>
          <option value="SITE_TREASURY">Site Treasury</option>
        </select>

        <select
          aria-label="Filter by currency"
          value={currency}
          onChange={(e) => onCurrencyChange(e.target.value)}
          style={inputStyle}
        >
          <option value="ALL">All Currencies</option>
          <option value="USD">USD</option>
          <option value="IRR">Toman (IRT)</option>
          <option value="USDT">USDT</option>
        </select>

        <select
          aria-label="Filter by status"
          value={status}
          onChange={(e) => onStatusChange(e.target.value)}
          style={inputStyle}
        >
          <option value="ALL">All Statuses</option>
          <option value="ACTIVE">Active</option>
          <option value="INACTIVE">Inactive</option>
          <option value="SUSPENDED">Suspended</option>
        </select>
      </div>

      <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
        <button
          type="button"
          onClick={onRefresh}
          disabled={loading}
          style={{
            padding: '0.45rem 0.85rem',
            borderRadius: '8px',
            border: '1px solid rgba(148, 163, 184, 0.3)',
            backgroundColor: 'rgba(30, 41, 59, 0.7)',
            color: '#E2E8F0',
            fontWeight: 600,
            fontSize: '0.82rem',
            cursor: loading ? 'not-allowed' : 'pointer',
          }}
        >
          {loading ? 'Refreshing...' : 'Refresh'}
        </button>

        <button
          type="button"
          data-testid="add-account-btn"
          onClick={onAddAccount}
          style={{
            padding: '0.48rem 0.95rem',
            borderRadius: '8px',
            border: '1px solid rgba(139, 92, 246, 0.6)',
            backgroundColor: '#7C3AED',
            color: '#FFFFFF',
            fontWeight: 700,
            fontSize: '0.82rem',
            cursor: 'pointer',
          }}
        >
          + Add Account
        </button>
      </div>
    </div>
  );
};
