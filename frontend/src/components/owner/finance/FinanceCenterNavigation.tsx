/**
 * frontend/src/components/owner/finance/FinanceCenterNavigation.tsx
 */
import React from 'react';
import { FinanceCenterSection } from '../../../types/financeCenter';

export interface FinanceCenterNavItem {
  key: FinanceCenterSection;
  label: string;
  description: string;
}

export const FINANCE_CENTER_NAV_ITEMS: FinanceCenterNavItem[] = [
  {
    key: 'overview',
    label: 'Overview',
    description: 'Read-only financial snapshot, asset & liability separation, and recent activity',
  },
  {
    key: 'accounts',
    label: 'Accounts',
    description: 'Platform accounts, internal USD/Toman treasuries, user wallets, and account setup',
  },
  {
    key: 'transactions',
    label: 'Transactions',
    description: 'Internal transfers, currency exchange, and manual balance adjustments',
  },
  {
    key: 'payments',
    label: 'Payments & Withdrawals',
    description: 'User deposits, booster withdrawals, and platform payout operations',
  },
  {
    key: 'advanced',
    label: 'Advanced Accounting',
    description: 'Double-entry ledger, reconciliation, financial reports, snapshots, and audit trail',
  },
];

interface FinanceCenterNavigationProps {
  activeSection: FinanceCenterSection;
  onSelectSection: (section: FinanceCenterSection) => void;
}

export const FinanceCenterNavigation: React.FC<FinanceCenterNavigationProps> = ({
  activeSection,
  onSelectSection,
}) => {
  const activeItem = FINANCE_CENTER_NAV_ITEMS.find((item) => item.key === activeSection);

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '0.65rem',
        padding: '0.9rem 1rem',
        borderRadius: '12px',
        backgroundColor: 'rgba(15, 23, 42, 0.55)',
        border: '1px solid var(--border-subtle)',
      }}
    >
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '0.75rem',
        }}
      >
        <div>
          <h2 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 700, color: '#F8FAFC' }}>
            Finance Center
          </h2>
          {activeItem && (
            <p style={{ margin: '0.2rem 0 0', fontSize: '0.82rem', color: 'var(--text-muted)' }}>
              {activeItem.description}
            </p>
          )}
        </div>
        <span
          style={{
            fontSize: '0.72rem',
            fontWeight: 700,
            padding: '0.25rem 0.6rem',
            borderRadius: '999px',
            backgroundColor: 'rgba(16, 185, 129, 0.14)',
            color: '#34D399',
            border: '1px solid rgba(16, 185, 129, 0.35)',
          }}
        >
          OWNER ACCESS ONLY
        </span>
      </div>

      <nav
        aria-label="Finance Center Sections"
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: '0.45rem',
          borderTop: '1px solid var(--border-subtle)',
          paddingTop: '0.65rem',
        }}
      >
        {FINANCE_CENTER_NAV_ITEMS.map((item) => {
          const isActive = activeSection === item.key;
          return (
            <button
              key={item.key}
              type="button"
              data-finance-section={item.key}
              aria-current={isActive ? 'page' : undefined}
              onClick={() => onSelectSection(item.key)}
              style={{
                padding: '0.5rem 0.95rem',
                borderRadius: '8px',
                border: isActive ? '1px solid #8B5CF6' : '1px solid rgba(148, 163, 184, 0.2)',
                backgroundColor: isActive ? 'rgba(139, 92, 246, 0.18)' : 'rgba(15, 23, 42, 0.45)',
                color: isActive ? '#E9D5FF' : '#CBD5E1',
                fontWeight: isActive ? 700 : 600,
                fontSize: '0.84rem',
                cursor: 'pointer',
              }}
            >
              {item.label}
            </button>
          );
        })}
      </nav>
    </div>
  );
};
