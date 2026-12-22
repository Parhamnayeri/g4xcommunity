import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { LoadingState } from '../components/ui/LoadingState';
import { ErrorState } from '../components/ui/ErrorState';
import { Card } from '../components/ui/Card';
import { WalletOverviewResponse } from '../types/wallet';
import { fetchWalletOverview } from '../services/wallet';
import { WithdrawModal } from '../components/wallet/WithdrawModal';
import {
  IdentityRequestTracker,
  createIdentityScoped,
  readIdentityScoped,
  IdentityScopedValue,
} from '../utils/userStateGuard';

// Redesigned Fintech Components (Card to Card & NOWPayments)
import { WalletHeaderBanner } from '../components/wallet/redesign/WalletHeaderBanner';
import { WalletBalanceOverview } from '../components/wallet/redesign/WalletBalanceOverview';
import { DepositWizard } from '../components/wallet/redesign/DepositWizard';
import { TransactionHistorySection } from '../components/wallet/redesign/TransactionHistorySection';
import { NeedHelpBanner } from '../components/wallet/redesign/NeedHelpBanner';

export const WALLET_ROLES = ['advertiser', 'exchanger', 'booster', 'pilot', 'staff', 'manager', 'management', 'admin', 'owner'];

export const WalletPage: React.FC = () => {
  const { user, status, hasRole, loginUrl } = useAuth();
  const currentUserId = status === 'authenticated' ? user?.discordId ?? null : null;

  const trackerRef = useRef<IdentityRequestTracker>(new IdentityRequestTracker());
  if (trackerRef.current.getActiveUser() !== currentUserId) {
    trackerRef.current.setActiveUser(currentUserId);
  }

  const [scopedOverview, setScopedOverview] = useState<IdentityScopedValue<WalletOverviewResponse | null>>(() =>
    createIdentityScoped(null, null)
  );
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshTrigger, setRefreshTrigger] = useState<number>(0);
  const [notification, setNotification] = useState<{ message: string; type: 'success' | 'info' } | null>(null);
  const [showWithdrawModal, setShowWithdrawModal] = useState(false);
  const notifyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Synchronous pre-effect identity isolation
  const data = readIdentityScoped(scopedOverview, currentUserId, null);

  useEffect(() => {
    setShowWithdrawModal(false);
    setNotification(null);
    setError(null);
    if (notifyTimerRef.current) {
      clearTimeout(notifyTimerRef.current);
      notifyTimerRef.current = null;
    }
    if (!currentUserId) {
      setScopedOverview(createIdentityScoped(null, null));
      setLoading(false);
    }
  }, [currentUserId]);

  const loadOverview = useCallback(
    async (isSilent = false) => {
      if (!currentUserId) {
        setLoading(false);
        return;
      }
      const req = trackerRef.current.begin('wallet-overview', currentUserId);
      if (!isSilent) setLoading(true);
      setError(null);

      try {
        const res = await fetchWalletOverview({ signal: req.signal });
        if (!trackerRef.current.isCurrent('wallet-overview', req.generation, req.expectedUserId)) {
          return;
        }
        if (res && res.success) {
          setScopedOverview(createIdentityScoped(req.expectedUserId, res));
        } else {
          setScopedOverview(createIdentityScoped(req.expectedUserId, null));
          setError(res?.error || 'Failed to retrieve authoritative wallet overview.');
        }
      } catch (err: unknown) {
        if (
          (err instanceof Error && err.name === 'AbortError') ||
          !trackerRef.current.isCurrent('wallet-overview', req.generation, req.expectedUserId)
        ) {
          return;
        }
        const statusCode = (err as { status?: number } | null)?.status;
        if (statusCode === 401) {
          window.location.href = loginUrl;
          return;
        }
        setScopedOverview(createIdentityScoped(req.expectedUserId, null));
        setError(err instanceof Error ? err.message : 'Unable to connect to financial wallet services.');
      } finally {
        if (trackerRef.current.isCurrent('wallet-overview', req.generation, req.expectedUserId)) {
          setLoading(false);
        }
      }
    },
    [currentUserId, loginUrl]
  );

  useEffect(() => {
    if (status === 'authenticated' && currentUserId) {
      void loadOverview();
    } else if (status === 'unauthenticated') {
      setScopedOverview(createIdentityScoped(null, null));
      setLoading(false);
    }
    return () => {
      trackerRef.current.invalidateAll();
    };
  }, [loadOverview, status, currentUserId]);

  const showNotification = (message: string, type: 'success' | 'info' = 'success') => {
    setNotification({ message, type });
    if (notifyTimerRef.current) {
      clearTimeout(notifyTimerRef.current);
    }
    notifyTimerRef.current = setTimeout(() => {
      setNotification(null);
    }, 5000);
  };

  const handleDepositSuccess = () => {
    showNotification('Deposit request queued! It is now pending verification.');
    setRefreshTrigger((prev) => prev + 1);
    void loadOverview(true);
  };

  // RBAC Guard (Authoritative WALLET_ROLES check)
  const userRoles = (user?.roles || []).map((r) => r.toLowerCase());
  const isOwner = hasRole('owner');
  const hasWalletAccess = isOwner || WALLET_ROLES.some((r) => userRoles.includes(r));

  if (status === 'loading' || (loading && !data && !error && hasWalletAccess)) {
    return <LoadingState message="Loading your G4X Unified USD Wallet & Ledger..." />;
  }

  if (!hasWalletAccess) {
    return (
      <div style={{ minHeight: '80vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '2rem' }}>
        <Card style={{ maxWidth: '580px', padding: '2.5rem', textAlign: 'center', backgroundColor: 'var(--bg-surface)' }}>
          <div
            style={{
              width: '64px',
              height: '64px',
              borderRadius: '50%',
              backgroundColor: 'rgba(239, 68, 68, 0.15)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '2rem',
              margin: '0 auto 1.25rem',
            }}
          >
            🚫
          </div>
          <h2 style={{ fontSize: '1.4rem', fontWeight: 900, color: 'var(--text-primary)', marginBottom: '0.75rem' }}>
            Access Denied
          </h2>
          <p style={{ fontSize: '0.9rem', color: 'var(--text-muted)', lineHeight: 1.5, marginBottom: '1.5rem' }}>
            The Unified Wallet is reserved for authorized platform members.
            Your current account roles do not include wallet access.
          </p>
          <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'center', flexWrap: 'wrap' }}>
            <Link to="/dashboard" className="btn btn-outline btn-sm">
              &larr; Return to Dashboard
            </Link>
          </div>
        </Card>
      </div>
    );
  }

  if (error || !data) {
    return (
      <ErrorState
        title="Wallet Services Unavailable"
        message={error || 'Unable to connect to G4X financial ledger services.'}
        onRetry={() => void loadOverview()}
      />
    );
  }

  const canDeposit = data.user?.canDeposit !== false;

  const safeRatesAndPolicies = data.ratesAndPolicies || {
    adminUsdIrtRate: null,
    incomingIrtFeeRate: null,
    isCryptoActive: false,
    cryptoLiveCollectionEnabled: false,
    liveCreditsEnabled: false,
    quoteTtlMinutes: 15,
  };

  const safeBankDetails = data.bankDetails || {
    bankName: 'Not configured',
    cardNumber: '',
    accountHolder: '',
    iban: '',
    isConfigured: false,
  };

  return (
    <div
      style={{
        minHeight: '100vh',
        backgroundColor: 'transparent',
        padding: '1.25rem 1.5rem 4rem',
      }}
    >
      <div
        style={{
          maxWidth: '1160px',
          margin: '0 auto',
          display: 'flex',
          flexDirection: 'column',
          gap: '1.75rem',
        }}
      >
        {notification && (
          <div
            style={{
              position: 'fixed',
              bottom: '24px',
              left: '50%',
              transform: 'translateX(-50%)',
              backgroundColor: '#191426',
              border: '1.5px solid #8B5CF6',
              color: '#FFFFFF',
              padding: '12px 22px',
              borderRadius: '999px',
              fontSize: '0.88rem',
              fontWeight: 700,
              boxShadow: '0 14px 40px rgba(0, 0, 0, 0.85), 0 0 20px rgba(139, 92, 246, 0.4)',
              zIndex: 3500,
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              animation: 'toastSlideUp 0.25s ease',
            }}
          >
            <span style={{ color: '#D6A600' }}>⚡</span>
            <span>{notification.message}</span>
          </div>
        )}

        <WalletHeaderBanner />

        {data.wallet.isFrozen && (
          <Card
            style={{
              padding: '1rem 1.25rem',
              border: '1px solid rgba(239, 68, 68, 0.45)',
              backgroundColor: 'rgba(239, 68, 68, 0.1)',
              color: '#fca5a5',
              fontSize: '0.88rem',
            }}
          >
            <strong>Wallet Frozen:</strong> Withdrawals are currently disabled ({data.wallet.frozenUsd || '$0.00'} frozen). Contact management for review.
          </Card>
        )}

        {/* SECTION 1: Wallet Overview (Balance Card) */}
        <section id="wallet-balance-section">
          <WalletBalanceOverview
            wallet={data.wallet}
            breakdown={data.breakdown}
            canDeposit={canDeposit}
            onDepositClick={() => {
              const el = document.getElementById('deposit-funds-section');
              if (el) el.scrollIntoView({ behavior: 'smooth' });
            }}
            onWithdrawClick={() => {
              if (!data.wallet.isFrozen) {
                setShowWithdrawModal(true);
              }
            }}
          />
        </section>

        {/* SECTION 2: Deposit Center (or Booster Deposit Lock Notice) */}
        {canDeposit ? (
          <DepositWizard
            key={currentUserId || 'anon'}
            userId={currentUserId}
            bankDetails={safeBankDetails}
            ratesAndPolicies={safeRatesAndPolicies}
            onDepositSuccess={handleDepositSuccess}
          />
        ) : (
          <Card
            style={{
              padding: '1.75rem',
              backgroundColor: 'var(--bg-surface)',
              border: '1px solid rgba(124, 58, 237, 0.35)',
              borderRadius: '12px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '1.25rem', flexWrap: 'wrap' }}>
              <div
                style={{
                  width: '54px',
                  height: '54px',
                  borderRadius: '50%',
                  backgroundColor: 'rgba(124, 58, 237, 0.15)',
                  border: '1px solid rgba(124, 58, 237, 0.3)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '1.6rem',
                }}
              >
                🔒
              </div>
              <div style={{ flex: 1, minWidth: '260px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.25rem' }}>
                  <h3 style={{ fontSize: '1.15rem', fontWeight: 800, color: 'var(--text-primary)', margin: 0 }}>
                    Wallet Deposits Locked for Booster Accounts
                  </h3>
                  <span className="badge badge-purple" style={{ fontSize: '0.68rem' }}>
                    Automatic Order Credits Only
                  </span>
                </div>
                <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', margin: 0, lineHeight: 1.5 }}>
                  Direct wallet deposits are restricted to Advertisers, Exchangers, and Management. As a Booster, your wallet balance
                  is automatically credited from completed orders, referrals, and performance bonuses. You can withdraw
                  your available liquid earnings anytime using <strong>Withdraw Funds</strong>.
                </p>
              </div>
              <div>
                <button
                  type="button"
                  onClick={() => setShowWithdrawModal(true)}
                  disabled={Boolean(data.wallet.isFrozen) || parseFloat(data.wallet.availableUsd.replace(/[^0-9.-]/g, '')) <= 0}
                  className="btn btn-primary"
                  style={{
                    backgroundColor: 'var(--accent-lime, #D6A600)',
                    color: '#000',
                    fontWeight: 800,
                    padding: '0.7rem 1.4rem',
                    border: 'none',
                  }}
                >
                  💸 Withdraw Funds &rarr;
                </button>
              </div>
            </div>
          </Card>
        )}

        {/* SECTION 3: Consolidated Transaction History (Deposits, Withdrawals, Ledger) */}
        <TransactionHistorySection
          key={`history-${currentUserId || 'anon'}`}
          refreshTrigger={refreshTrigger}
          userId={currentUserId}
          canDeposit={canDeposit}
          onBalanceSync={() => void loadOverview(true)}
        />

        {/* SECTION 4: Need Help Support Banner */}
        <NeedHelpBanner />

        <WithdrawModal
          key={`withdraw-${currentUserId || 'anon'}`}
          isOpen={showWithdrawModal}
          onClose={() => setShowWithdrawModal(false)}
          availableUsd={data.wallet.availableUsd}
          isFrozen={data.wallet.isFrozen}
          frozenUsd={data.wallet.frozenUsd}
          defaultPayoutAddress={data.wallet.payoutAddress}
          defaultPayoutMethod={data.wallet.payoutMethod}
          onSuccess={(msg) => {
            showNotification(msg, 'success');
            setRefreshTrigger((prev) => prev + 1);
            void loadOverview(true);
          }}
        />
      </div>

      <style>{`
        @keyframes toastSlideUp {
          from { opacity: 0; transform: translate(-50%, 20px); }
          to { opacity: 1; transform: translate(-50%, 0); }
        }
      `}</style>
    </div>
  );
};

export default WalletPage;
