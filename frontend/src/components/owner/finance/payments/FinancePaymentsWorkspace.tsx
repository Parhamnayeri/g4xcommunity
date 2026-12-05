/**
 * frontend/src/components/owner/finance/payments/FinancePaymentsWorkspace.tsx
 *
 * Consolidated Payments & Withdrawals workspace (TASK-004.3):
 *  1. User Deposits (AdminDepositInvoicesSection)
 *  2. Booster Withdrawals (WithdrawalQueueWorkspace)
 *  3. Platform Withdrawals (PlatformWithdrawalsSection)
 *  4. User Wallets (UserBoosterWalletControlsSection)
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../../../../hooks/useAuth';
import { fetchOwnerFinanceAccounts } from '../../../../services/ownerFinanceAccounts';
import { fetchOwnerPaymentsSummary } from '../../../../services/ownerFinanceTransactions';
import { FinancialAccountItem } from '../../../../types/financialAccounts';
import {
  PaymentSubsection,
  PaymentsSummaryResponse,
} from '../../../../types/financeTransactions';
import {
  FinanceRequestTracker,
  IdentityScopedFinanceState,
  resolveIdentityScopedFinanceState,
} from '../../../../utils/financeCenterStateGuard';
import { formatUsdCents } from '../../../../utils/financeCenterStateGuard';
import { AdminDepositInvoicesSection } from '../../../admin/AdminDepositInvoicesSection';
import { WithdrawalQueueWorkspace } from '../../../admin/WithdrawalQueueWorkspace';
import { PlatformWithdrawalsSection } from '../../../admin/PlatformWithdrawalsSection';
import { UserBoosterWalletControlsSection } from '../../../admin/UserBoosterWalletControlsSection';
import { FinancePaymentNavigation } from './FinancePaymentNavigation';

const VALID_PAYMENT_SUBS: readonly PaymentSubsection[] = [
  'deposits',
  'booster_withdrawals',
  'platform_withdrawals',
  'user_wallets',
] as const;

function resolvePaymentSub(raw: string | null): PaymentSubsection {
  if (!raw) return 'deposits';
  const normalized = raw.trim().toLowerCase() as PaymentSubsection;
  return VALID_PAYMENT_SUBS.includes(normalized) ? normalized : 'deposits';
}

export const FinancePaymentsWorkspace: React.FC = () => {
  const { user, hasRole } = useAuth();
  const isOwner = hasRole('owner');
  const currentDiscordId = user?.discordId || null;

  const [searchParams, setSearchParams] = useSearchParams();
  const activeSub = resolvePaymentSub(searchParams.get('sub'));

  const [scopedSummary, setScopedSummary] =
    useState<IdentityScopedFinanceState<PaymentsSummaryResponse> | null>(null);
  const [scopedAccounts, setScopedAccounts] =
    useState<IdentityScopedFinanceState<FinancialAccountItem[]> | null>(null);

  const trackerRef = useRef(new FinanceRequestTracker());

  useEffect(() => {
    trackerRef.current.invalidateAll();
    if (!isOwner || !currentDiscordId) {
      setScopedSummary(null);
      setScopedAccounts(null);
    }
  }, [isOwner, currentDiscordId]);

  const visibleSummary = resolveIdentityScopedFinanceState(
    scopedSummary,
    currentDiscordId,
    isOwner
  );
  const visibleAccounts =
    resolveIdentityScopedFinanceState(scopedAccounts, currentDiscordId, isOwner) || [];

  const loadPaymentsContext = useCallback(async () => {
    if (!isOwner || !currentDiscordId) return;
    const sumGen = trackerRef.current.begin('payments-summary');
    const accGen = trackerRef.current.begin('payments-accounts');

    fetchOwnerPaymentsSummary()
      .then((res) => {
        if (!trackerRef.current.isCurrent('payments-summary', sumGen)) return;
        setScopedSummary({ ownerDiscordId: currentDiscordId, data: res });
      })
      .catch(() => {});

    fetchOwnerFinanceAccounts()
      .then((res) => {
        if (!trackerRef.current.isCurrent('payments-accounts', accGen)) return;
        setScopedAccounts({ ownerDiscordId: currentDiscordId, data: res.accounts || [] });
      })
      .catch(() => {});
  }, [isOwner, currentDiscordId]);

  useEffect(() => {
    if (isOwner && currentDiscordId) {
      void loadPaymentsContext();
    }
  }, [isOwner, currentDiscordId, loadPaymentsContext]);

  const handleSelectSub = (sub: PaymentSubsection) => {
    const next = new URLSearchParams(searchParams);
    next.set('tab', 'finance');
    next.set('section', 'payments');
    next.set('sub', sub);
    setSearchParams(next);
  };

  if (!isOwner || !currentDiscordId) {
    return null;
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      {visibleSummary && (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(185px, 1fr))',
            gap: '0.75rem',
          }}
        >
          <SummaryCard
            label="Pending Deposit Reviews"
            value={String(visibleSummary.summary.pendingDepositReviewsCount)}
            color="#93C5FD"
          />
          <SummaryCard
            label="Pending Booster Withdrawals"
            value={`${visibleSummary.summary.pendingBoosterWithdrawalsCount} (${formatUsdCents(
              visibleSummary.summary.pendingBoosterWithdrawalsUsdCents
            )})`}
            color="#FDE68A"
          />
          <SummaryCard
            label="Pending Platform Withdrawals"
            value={String(visibleSummary.summary.pendingPlatformWithdrawalsCount)}
            color="#FDBA74"
          />
          <SummaryCard
            label="Currently Processing"
            value={String(visibleSummary.summary.processingPaymentsCount)}
            color="#C4B5FD"
          />
          <SummaryCard
            label="Recently Completed (7d)"
            value={String(visibleSummary.summary.recentCompletedPaymentsCount)}
            color="#6EE7B7"
          />
        </div>
      )}

      <FinancePaymentNavigation activeSub={activeSub} onSelectSub={handleSelectSub} />

      {activeSub === 'deposits' && <AdminDepositInvoicesSection />}

      {activeSub === 'booster_withdrawals' && (
        <WithdrawalQueueWorkspace
          canReview
          canEditMetadata
          title="Booster Withdrawals Queue"
          subtitle="Review, approve, reject, and verify booster withdrawal requests using authoritative reserved-fund & dual-authorization rules."
        />
      )}

      {activeSub === 'platform_withdrawals' && (
        <PlatformWithdrawalsSection
          accounts={visibleAccounts}
          onRefreshWorkspace={() => void loadPaymentsContext()}
        />
      )}

      {activeSub === 'user_wallets' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          <div
            style={{
              padding: '0.75rem 0.95rem',
              borderRadius: '8px',
              backgroundColor: 'rgba(245, 158, 11, 0.12)',
              border: '1px solid rgba(245, 158, 11, 0.35)',
              fontSize: '0.78rem',
              color: '#FDE68A',
            }}
          >
            User wallet balances represent platform liabilities owed to users/boosters, not
            business-owned spendable cash.
          </div>
          <UserBoosterWalletControlsSection
            onRefreshParent={() => void loadPaymentsContext()}
          />
        </div>
      )}
    </div>
  );
};

const SummaryCard: React.FC<{ label: string; value: string; color: string }> = ({
  label,
  value,
  color,
}) => (
  <div
    style={{
      padding: '0.8rem 0.95rem',
      borderRadius: '10px',
      backgroundColor: 'rgba(15, 23, 42, 0.62)',
      border: '1px solid var(--border-subtle)',
    }}
  >
    <div style={{ fontSize: '0.74rem', fontWeight: 700, color }}>{label}</div>
    <div style={{ fontSize: '1.05rem', fontWeight: 800, color: '#F8FAFC', marginTop: '0.25rem' }}>
      {value}
    </div>
  </div>
);
