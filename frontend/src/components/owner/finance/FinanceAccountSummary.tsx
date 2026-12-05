/**
 * frontend/src/components/owner/finance/FinanceAccountSummary.tsx
 */
import React from 'react';
import {
  FinanceCenterAccountSummaryItem,
  OwnerFinanceCenterOverviewResponse,
} from '../../../types/financeCenter';
import {
  formatFinanceAmount,
  formatToman,
  formatUsdCents,
} from '../../../utils/financeCenterStateGuard';

interface FinanceAccountSummaryProps {
  overview: OwnerFinanceCenterOverviewResponse;
  onOpenAccounts: () => void;
}

const AccountGroupCard: React.FC<{
  title: string;
  subtitle: string;
  accounts: FinanceCenterAccountSummaryItem[];
  emptyText: string;
}> = ({ title, subtitle, accounts, emptyText }) => (
  <div
    style={{
      padding: '1rem',
      borderRadius: '10px',
      backgroundColor: 'rgba(15, 23, 42, 0.6)',
      border: '1px solid var(--border-subtle)',
      display: 'flex',
      flexDirection: 'column',
      gap: '0.6rem',
    }}
  >
    <div>
      <div style={{ fontSize: '0.92rem', fontWeight: 700, color: '#F8FAFC' }}>{title}</div>
      <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{subtitle}</div>
    </div>

    {accounts.length === 0 ? (
      <div style={{ fontSize: '0.8rem', color: '#94A3B8', padding: '0.5rem 0' }}>{emptyText}</div>
    ) : (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
        {accounts.map((acc) => (
          <div
            key={acc.id}
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '0.75rem',
              padding: '0.45rem 0.6rem',
              borderRadius: '7px',
              backgroundColor: 'rgba(30, 41, 59, 0.5)',
            }}
          >
            <div>
              <div style={{ fontSize: '0.83rem', fontWeight: 600, color: '#E2E8F0' }}>
                {acc.name}
              </div>
              <div style={{ fontSize: '0.71rem', color: '#94A3B8' }}>
                {acc.code} · {acc.accountType} · {acc.status}
              </div>
            </div>
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: '0.86rem', fontWeight: 700, color: '#F8FAFC' }}>
                {formatFinanceAmount(acc.currentBalance, acc.currency)}
              </div>
              {acc.reservedBalance !== 0 && (
                <div style={{ fontSize: '0.7rem', color: '#FBBF24' }}>
                  Avail: {formatFinanceAmount(acc.availableBalance, acc.currency)}
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
    )}
  </div>
);

export const FinanceAccountSummary: React.FC<FinanceAccountSummaryProps> = ({
  overview,
  onOpenAccounts,
}) => {
  const { accountGroups, summary } = overview;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '0.75rem',
        }}
      >
        <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 700, color: '#F8FAFC' }}>
          Account &amp; Treasury Breakdown
        </h3>
        <button
          type="button"
          onClick={onOpenAccounts}
          style={{
            padding: '0.4rem 0.8rem',
            borderRadius: '7px',
            border: '1px solid rgba(139, 92, 246, 0.45)',
            backgroundColor: 'rgba(139, 92, 246, 0.14)',
            color: '#DDD6FE',
            fontWeight: 600,
            fontSize: '0.8rem',
            cursor: 'pointer',
          }}
        >
          Manage Accounts &rarr;
        </button>
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))',
          gap: '0.85rem',
        }}
      >
        <AccountGroupCard
          title="Platform Accounts (USD)"
          subtitle="Operational FinancialAccount records (G4X Direct, Eldorado, Skycoach, Overgear, Kingboost, custom)"
          accounts={accountGroups.platformAccounts}
          emptyText="No active platform accounts found."
        />

        <AccountGroupCard
          title="Internal USD Treasury Accounts"
          subtitle="Operating internal USD accounts (excluding technical clearing)"
          accounts={accountGroups.internalUsdAccounts}
          emptyText="No active internal USD accounts found."
        />

        <AccountGroupCard
          title="Toman Accounts (IRT)"
          subtitle="Operational Toman wallet, corporate bank, and Tehran vault accounts"
          accounts={accountGroups.tomanAccounts}
          emptyText="No active Toman accounts found."
        />
      </div>

      {/* Technical Clearing & Legacy Platform Reconciliation Notice */}
      <div
        style={{
          padding: '0.75rem 0.95rem',
          borderRadius: '8px',
          backgroundColor: 'rgba(30, 41, 59, 0.45)',
          border: '1px solid rgba(148, 163, 184, 0.2)',
          fontSize: '0.78rem',
          color: '#CBD5E1',
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          gap: '0.5rem',
        }}
      >
        <span>
          <strong>Technical Clearing (Excluded from Assets):</strong>{' '}
          {formatUsdCents(summary.clearing.usdCents)} USD · {formatToman(summary.clearing.toman)}
        </span>
        <span>
          <strong>Legacy PlatformAccount Store:</strong>{' '}
          {accountGroups.legacyPlatformAccounts.length} tracked records (kept separate for
          reconciliation)
        </span>
      </div>
    </div>
  );
};
