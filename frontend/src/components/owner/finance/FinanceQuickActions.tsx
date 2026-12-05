/**
 * frontend/src/components/owner/finance/FinanceQuickActions.tsx
 *
 * Overview Quick Actions (TASK-004.2):
 * - Add Money -> AccountTransactionModal (Money In)
 * - Record Money Out -> AccountTransactionModal (Money Out)
 * - Transfer Money -> existing Transfers & Exchange workflow (until TASK-004.3)
 * - Add Account -> CreateFinancialAccountModal
 */
import React from 'react';
import { FinanceCenterSection } from '../../../types/financeCenter';
import { FinancialSubTab } from '../../admin/FinancialManagementWorkspace';
import { AccountsModalRequest } from './accounts/FinanceAccountsWorkspace';

interface FinanceQuickActionsProps {
  onNavigateSection: (section: FinanceCenterSection, initialSubTab?: FinancialSubTab) => void;
  onOpenAccountModal?: (req: AccountsModalRequest) => void;
  onOpenTransferModal?: () => void;
}

export const FinanceQuickActions: React.FC<FinanceQuickActionsProps> = ({
  onNavigateSection,
  onOpenAccountModal,
  onOpenTransferModal,
}) => {
  const actions: {
    key: string;
    label: string;
    hint: string;
    onClick: () => void;
  }[] = [
    {
      key: 'add-money',
      label: '+ Add Money',
      hint: 'Record incoming money to an account',
      onClick: () => {
        if (onOpenAccountModal) {
          onOpenAccountModal({ type: 'money-in' });
        } else {
          onNavigateSection('accounts');
        }
      },
    },
    {
      key: 'withdraw-money',
      label: 'Record Money Out',
      hint: 'Record outgoing money (bookkeeping)',
      onClick: () => {
        if (onOpenAccountModal) {
          onOpenAccountModal({ type: 'money-out' });
        } else {
          onNavigateSection('accounts');
        }
      },
    },
    {
      key: 'transfer-money',
      label: 'Transfer Money',
      hint: 'Move funds between business accounts',
      onClick: () => {
        if (onOpenTransferModal) {
          onOpenTransferModal();
        } else {
          onNavigateSection('transactions');
        }
      },
    },
    {
      key: 'add-account',
      label: '+ Add Account',
      hint: 'Create a new financial account',
      onClick: () => {
        if (onOpenAccountModal) {
          onOpenAccountModal({ type: 'create' });
        } else {
          onNavigateSection('accounts');
        }
      },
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
            onClick={action.onClick}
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
