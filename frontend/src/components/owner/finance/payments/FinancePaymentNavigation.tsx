/**
 * frontend/src/components/owner/finance/payments/FinancePaymentNavigation.tsx
 */
import React from 'react';
import { PaymentSubsection } from '../../../../types/financeTransactions';

export const PAYMENT_SUBSECTIONS: {
  key: PaymentSubsection;
  label: string;
  description: string;
}[] = [
  {
    key: 'deposits',
    label: 'User Deposits',
    description: 'User funding & NOWPayments deposit verification lifecycle',
  },
  {
    key: 'booster_withdrawals',
    label: 'Booster Withdrawals',
    description: 'Booster withdrawal review queue, dual authorization & settlement',
  },
  {
    key: 'platform_withdrawals',
    label: 'Platform Withdrawals',
    description: 'Platform payout & bank/crypto withdrawal lifecycle',
  },
  {
    key: 'user_wallets',
    label: 'User Wallets',
    description: 'User & booster wallet controls (platform liabilities, not spendable cash)',
  },
];

interface FinancePaymentNavigationProps {
  activeSub: PaymentSubsection;
  onSelectSub: (sub: PaymentSubsection) => void;
}

export const FinancePaymentNavigation: React.FC<FinancePaymentNavigationProps> = ({
  activeSub,
  onSelectSub,
}) => {
  return (
    <div
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        gap: '0.5rem',
        borderBottom: '1px solid var(--border-subtle)',
        paddingBottom: '0.65rem',
      }}
    >
      {PAYMENT_SUBSECTIONS.map((item) => {
        const isActive = activeSub === item.key;
        return (
          <button
            key={item.key}
            type="button"
            data-payment-sub={item.key}
            onClick={() => onSelectSub(item.key)}
            style={{
              padding: '0.48rem 0.95rem',
              borderRadius: '8px',
              border: isActive ? '1px solid #8B5CF6' : '1px solid rgba(148, 163, 184, 0.22)',
              backgroundColor: isActive ? 'rgba(139, 92, 246, 0.18)' : 'rgba(15, 23, 42, 0.5)',
              color: isActive ? '#E9D5FF' : '#CBD5E1',
              fontWeight: isActive ? 700 : 600,
              fontSize: '0.82rem',
              cursor: 'pointer',
            }}
          >
            {item.label}
          </button>
        );
      })}
    </div>
  );
};
