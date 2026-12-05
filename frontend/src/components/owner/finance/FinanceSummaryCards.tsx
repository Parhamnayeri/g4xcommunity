/**
 * frontend/src/components/owner/finance/FinanceSummaryCards.tsx
 */
import React from 'react';
import { OwnerFinanceCenterOverviewResponse } from '../../../types/financeCenter';
import { formatToman, formatUsdCents, formatUsdt } from '../../../utils/financeCenterStateGuard';

interface FinanceSummaryCardsProps {
  overview: OwnerFinanceCenterOverviewResponse;
}

export const FinanceSummaryCards: React.FC<FinanceSummaryCardsProps> = ({ overview }) => {
  const { summary } = overview;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
          gap: '0.85rem',
        }}
      >
        {/* Operating USD Assets (excludes clearing accounts) */}
        <div
          style={{
            padding: '1rem',
            borderRadius: '10px',
            backgroundColor: 'rgba(15, 23, 42, 0.65)',
            border: '1px solid rgba(59, 130, 246, 0.35)',
          }}
        >
          <div style={{ fontSize: '0.76rem', color: '#93C5FD', fontWeight: 700 }}>
            Operating USD Balance (Assets)
          </div>
          <div style={{ fontSize: '1.35rem', fontWeight: 800, color: '#F8FAFC', marginTop: '0.3rem' }}>
            {formatUsdCents(summary.operatingUsd.totalCents)}
          </div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.35rem' }}>
            Available: {formatUsdCents(summary.operatingUsd.availableCents)} · Reserved:{' '}
            {formatUsdCents(summary.operatingUsd.reservedCents)}
          </div>
          <div style={{ fontSize: '0.72rem', color: '#94A3B8', marginTop: '0.2rem' }}>
            {summary.operatingUsd.accountCount} operating USD accounts (clearing excluded)
          </div>
        </div>

        {/* Operating Toman Assets (excludes clearing accounts) */}
        <div
          style={{
            padding: '1rem',
            borderRadius: '10px',
            backgroundColor: 'rgba(15, 23, 42, 0.65)',
            border: '1px solid rgba(16, 185, 129, 0.35)',
          }}
        >
          <div style={{ fontSize: '0.76rem', color: '#6EE7B7', fontWeight: 700 }}>
            Operating Toman Balance (Assets)
          </div>
          <div style={{ fontSize: '1.35rem', fontWeight: 800, color: '#F8FAFC', marginTop: '0.3rem' }}>
            {formatToman(summary.operatingToman.totalToman)}
          </div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.35rem' }}>
            Available: {formatToman(summary.operatingToman.availableToman)}
          </div>
          <div style={{ fontSize: '0.72rem', color: '#94A3B8', marginTop: '0.2rem' }}>
            Rate: 1 USD = {summary.exchangeRate.usdToToman.toLocaleString()} Toman ({summary.exchangeRate.source})
          </div>
        </div>

        {/* Separate Site Treasury (USDT & IRT) */}
        <div
          style={{
            padding: '1rem',
            borderRadius: '10px',
            backgroundColor: 'rgba(15, 23, 42, 0.65)',
            border: '1px solid rgba(245, 158, 11, 0.35)',
          }}
        >
          <div style={{ fontSize: '0.76rem', color: '#FCD34D', fontWeight: 700 }}>
            Site Treasury Config (Separate Store)
          </div>
          <div style={{ fontSize: '1.1rem', fontWeight: 800, color: '#F8FAFC', marginTop: '0.3rem' }}>
            {formatUsdt(summary.treasury.siteUsdt)}
          </div>
          <div style={{ fontSize: '0.95rem', fontWeight: 700, color: '#E2E8F0', marginTop: '0.2rem' }}>
            {formatToman(summary.treasury.siteIrt)}
          </div>
          <div style={{ fontSize: '0.72rem', color: '#94A3B8', marginTop: '0.25rem' }}>
            USDT &amp; Site IRT are tracked separately from USD &amp; Toman bank accounts
          </div>
        </div>

        {/* User Liabilities (NEVER mixed with platform assets) */}
        <div
          style={{
            padding: '1rem',
            borderRadius: '10px',
            backgroundColor: 'rgba(15, 23, 42, 0.65)',
            border: '1px solid rgba(244, 63, 94, 0.35)',
          }}
        >
          <div style={{ fontSize: '0.76rem', color: '#FDA4AF', fontWeight: 700 }}>
            User Wallet Liabilities (Not Assets)
          </div>
          <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#F8FAFC', marginTop: '0.3rem' }}>
            {formatUsdCents(
              summary.liabilities.walletV2AvailableCents +
                summary.liabilities.walletV2ReservedCents +
                summary.liabilities.walletV2PendingEarningsCents
            )}
          </div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.35rem' }}>
            V2 Avail: {formatUsdCents(summary.liabilities.walletV2AvailableCents)} · Pending Withdrawals:{' '}
            {formatUsdCents(summary.liabilities.pendingBoosterWithdrawalsUsdCents)}
          </div>
          <div style={{ fontSize: '0.72rem', color: '#94A3B8', marginTop: '0.2rem' }}>
            V1: {formatUsdCents(summary.liabilities.walletV1BalanceUsdCents)} ·{' '}
            {formatUsdt(summary.liabilities.walletV1BalanceUsdt)} ·{' '}
            {formatToman(summary.liabilities.walletV1BalanceIrt)}
          </div>
        </div>

        {/* Net Profit & Order Fee Revenue */}
        <div
          style={{
            padding: '1rem',
            borderRadius: '10px',
            backgroundColor: 'rgba(15, 23, 42, 0.65)',
            border: '1px solid rgba(148, 163, 184, 0.3)',
          }}
        >
          <div style={{ fontSize: '0.76rem', color: '#CBD5E1', fontWeight: 700 }}>
            Net Profit (All-Time)
          </div>
          <div style={{ fontSize: '1.05rem', fontWeight: 700, color: '#FBBF24', marginTop: '0.35rem' }}>
            Explicitly Unavailable
          </div>
          <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginTop: '0.3rem' }}>
            {summary.netProfit.reason}
          </div>
          <div style={{ fontSize: '0.72rem', color: '#94A3B8', marginTop: '0.25rem' }}>
            Completed Order Fee Revenue (USD):{' '}
            {formatUsdCents(summary.treasury.completedOrderFeeRevenueUsdCents)}
          </div>
        </div>
      </div>
    </div>
  );
};
