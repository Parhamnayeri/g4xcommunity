/**
 * frontend/src/components/owner/finance/FinanceQuickActions.tsx
 *
 * Safe Quick Actions for TASK-004.1: routes to existing preserved workflows
 * without introducing premature TASK-004.2/004.3 mutation modals.
 */
import React from 'react';
import { FinanceCenterSection } from '../../../types/financeCenter';
import { FinancialSubTab } from '../../admin/FinancialManagementWorkspace';

interface FinanceQuickActionsProps {
  onNavigateSection: (section: FinanceCenterSection, initialSubTab?: FinancialSubTab) => void;
}

export const FinanceQuickActions: React.FC<FinanceQuickActionsProps> = ({
  onNavigateSection,
}) => {
  const actions: {
    key: string;
    label: string;
    hint: string;
    section: FinanceCenterSection;
    subTab: FinancialSubTab;
  }[] = [
    {
      key: 'add-money',
      label: '+ Add Money / Adjustment',
      hint: 'Open Manual Adjustments',
      section: 'transactions',
      subTab: 'adjustments',
    },
    {
      key: 'withdraw-money',
      label: 'Withdraw Money',
      hint: 'Open Withdrawal Operations',
      section: 'payments',
      subTab: 'withdrawals',
    },
    {
      key: 'transfer-money',
      label: 'Transfer Money',
      hint: 'Open Transfers & Exchange',
      section: 'transactions',
      subTab: 'transfers',
    },
    {
      key: 'add-account',
      label: 'Manage / Add Account',
      hint: 'Open All Accounts',
      section: 'accounts',
      subTab: 'accounts',
    },
  ];

  return (
    <div
      style={{
        padding: '0.9rem 1rem',
        borderRadius: '10px',
        backgroundColor: 'rgba(15, 23, 42, 0.55)',
        border: '1px solid var(--border-subtle)',
        display: 'flex',
        flexDirection: 'column',
        gap: '0.6rem',
      }}
    >
      <div style={{ fontSize: '0.88rem', fontWeight: 700, color: '#F8FAFC' }}>Quick Actions</div>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(185px, 1fr))',
          gap: '0.65rem',
        }}
      >
        {actions.map((action) => (
          <button
            key={action.key}
            type="button"
            data-quick-action={action.key}
            onClick={() => onNavigateSection(action.section, action.subTab)}
            style={{
              textAlign: 'left',
              padding: '0.7rem 0.85rem',
              borderRadius: '8px',
              border: '1px solid rgba(139, 92, 246, 0.3)',
              backgroundColor: 'rgba(30, 41, 59, 0.55)',
              color: '#F8FAFC',
              cursor: 'pointer',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.2rem',
            }}
          >
            <span style={{ fontSize: '0.84rem', fontWeight: 700 }}>{action.label}</span>
            <span style={{ fontSize: '0.72rem', color: '#94A3B8' }}>{action.hint}</span>
          </button>
        ))}
      </div>
    </div>
  );
};
