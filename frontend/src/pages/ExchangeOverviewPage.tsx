/**
 * frontend/src/pages/ExchangeOverviewPage.tsx
 *
 * Canonical Route: /exchange
 * Page Title: Exchange Overview
 *
 * Dedicated personal Exchange account overview:
 * - Exchange Eligibility, Role Capabilities & KYC Verification Status
 * - Central G4X Wallet balances (Total, Available, Reserved)
 * - Deterministic Buyer & Seller Reputation metrics
 * - Unified Buyer & Seller Activity Summaries (read-only summaries & navigation links)
 * - Historical Transaction History & Settlement Dossier links
 *
 * Operational actions (Marketplace browsing, Buy Order creation, Sell Offer submission,
 * Publish/Pause/Cancel controls, Active Trade management) live on /exchange/dashboard.
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import {
  fetchExchangeEligibility,
  getExchangeBuyerDashboard,
  getExchangeSellerDashboard,
} from '../services/exchangeMarketplace';
import type {
  BuyerDashboardData,
  ExchangeEligibilityResponse,
  SellerDashboardData,
  UserReputationSummary,
} from '../types/exchange';
import {
  ExchangeAuthSnapshot,
  ExchangeRequestTracker,
  IdentityScopedData,
  OverviewSection,
  createIdentityScoped,
  readIdentityScoped,
  resolveOverviewSection,
} from '../utils/exchangeStateGuard';
import {
  ExchangeOverviewHero,
  KycBadgeAppearance,
} from '../components/exchange/overview/ExchangeOverviewHero';
import {
  ExchangeEligibilityCard,
  ExchangeReputationCard,
  ExchangeWalletOverviewCard,
} from '../components/exchange/overview/ExchangePrimaryCards';
import { ExchangeMetricCardsGrid } from '../components/exchange/overview/ExchangeMetricCardsGrid';
import { ExchangeSummaryNavigation } from '../components/exchange/overview/ExchangeSummaryNavigation';
import {
  ConsolidatedHistoryEntry,
  ExchangeAccountSummarySection,
  ExchangeBuyerSummarySection,
  ExchangeSellerSummarySection,
  ExchangeTransactionHistorySection,
} from '../components/exchange/overview/ExchangeActivityCards';

type HistoryRoleFilter = 'ALL' | 'BUYER' | 'SELLER';

const KYC_BADGE_MAP: Record<string, KycBadgeAppearance> = {
  VERIFIED: { bg: 'rgba(16, 217, 160, 0.16)', color: '#10D9A0', label: 'KYC Verified' },
  APPROVED: { bg: 'rgba(16, 217, 160, 0.16)', color: '#10D9A0', label: 'KYC Verified' },
  PENDING_REVIEW: { bg: 'rgba(255, 176, 32, 0.16)', color: '#FFB020', label: 'KYC Pending Review' },
  NOT_SUBMITTED: { bg: 'rgba(107, 114, 128, 0.18)', color: '#D1D5DB', label: 'KYC Not Submitted' },
  REJECTED: { bg: 'rgba(239, 68, 68, 0.16)', color: '#EF4444', label: 'KYC Rejected' },
  EXPIRED: { bg: 'rgba(239, 68, 68, 0.16)', color: '#F87171', label: 'KYC Expired' },
};

export const ExchangeOverviewPage: React.FC = () => {
  const { user, status: authStatus } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const currentDiscordId = authStatus === 'authenticated' && user?.discordId ? user.discordId : null;

  const [activeSection, setActiveSection] = useState<OverviewSection>(() =>
    resolveOverviewSection(searchParams.get('section'), searchParams.get('tab'), searchParams.get('role'))
  );
  const [historyRoleFilter, setHistoryRoleFilter] = useState<HistoryRoleFilter>('ALL');

  const [scopedBuyerData, setScopedBuyerData] = useState<IdentityScopedData<BuyerDashboardData | null>>(() =>
    createIdentityScoped(null, null)
  );
  const [scopedSellerData, setScopedSellerData] = useState<IdentityScopedData<SellerDashboardData | null>>(() =>
    createIdentityScoped(null, null)
  );
  const [scopedEligibility, setScopedEligibility] = useState<IdentityScopedData<ExchangeEligibilityResponse | null>>(() =>
    createIdentityScoped(null, null)
  );
  const [scopedError, setScopedError] = useState<IdentityScopedData<string | null>>(() =>
    createIdentityScoped(null, null)
  );
  const [buyerLoading, setBuyerLoading] = useState<boolean>(false);
  const [sellerLoading, setSellerLoading] = useState<boolean>(false);
  const [eligibilityLoading, setEligibilityLoading] = useState<boolean>(false);

  // Independent request trackers per asynchronous resource + live auth snapshot ref
  const buyerTrackerRef = useRef<ExchangeRequestTracker>(new ExchangeRequestTracker({ requireAuth: true }));
  const sellerTrackerRef = useRef<ExchangeRequestTracker>(new ExchangeRequestTracker({ requireAuth: true }));
  const eligibilityTrackerRef = useRef<ExchangeRequestTracker>(new ExchangeRequestTracker({ requireAuth: true }));
  const activeAuthRef = useRef<ExchangeAuthSnapshot>({
    userId: currentDiscordId,
    status: authStatus,
  });
  activeAuthRef.current = { userId: currentDiscordId, status: authStatus };

  // Synchronously derive identity-bound private state during render before effects run
  const buyerData = readIdentityScoped(scopedBuyerData, currentDiscordId, null);
  const sellerData = readIdentityScoped(scopedSellerData, currentDiscordId, null);
  const eligibility = readIdentityScoped(scopedEligibility, currentDiscordId, null);
  const error = readIdentityScoped(scopedError, currentDiscordId, null);
  const loading = Boolean(currentDiscordId) && (buyerLoading || sellerLoading || eligibilityLoading);

  useEffect(() => {
    setActiveSection(
      resolveOverviewSection(searchParams.get('section'), searchParams.get('tab'), searchParams.get('role'))
    );
  }, [searchParams]);

  const updateSection = (section: OverviewSection) => {
    setActiveSection(section);
    const next = new URLSearchParams(searchParams);
    if (section === 'summary') {
      next.delete('section');
      next.delete('tab');
    } else {
      next.set('section', section);
    }
    setSearchParams(next);
  };

  useEffect(() => {
    buyerTrackerRef.current.invalidate();
    sellerTrackerRef.current.invalidate();
    eligibilityTrackerRef.current.invalidate();

    setScopedBuyerData(createIdentityScoped(currentDiscordId, null));
    setScopedSellerData(createIdentityScoped(currentDiscordId, null));
    setScopedEligibility(createIdentityScoped(currentDiscordId, null));
    setScopedError(createIdentityScoped(currentDiscordId, null));
    setHistoryRoleFilter('ALL');

    if (authStatus !== 'authenticated' || !currentDiscordId) {
      setBuyerLoading(false);
      setSellerLoading(false);
      setEligibilityLoading(false);
      return;
    }

    let aborted = false;
    const authSnapshot: ExchangeAuthSnapshot = { userId: currentDiscordId, status: authStatus };
    const capturedBuyer = buyerTrackerRef.current.beginRequest(authSnapshot);
    const capturedSeller = sellerTrackerRef.current.beginRequest(authSnapshot);
    const capturedElig = eligibilityTrackerRef.current.beginRequest(authSnapshot);

    setBuyerLoading(true);
    setSellerLoading(true);
    setEligibilityLoading(true);

    getExchangeBuyerDashboard()
      .then((buyerRes) => {
        if (aborted || !buyerTrackerRef.current.shouldAcceptResponse(capturedBuyer, activeAuthRef.current)) return;
        setScopedBuyerData(createIdentityScoped(currentDiscordId, buyerRes));
      })
      .catch((err: any) => {
        if (aborted || !buyerTrackerRef.current.shouldAcceptResponse(capturedBuyer, activeAuthRef.current)) return;
        setScopedBuyerData(createIdentityScoped(currentDiscordId, null));
        setScopedError(
          createIdentityScoped(
            currentDiscordId,
            err?.response?.data?.error || err?.message || 'Failed to load buyer overview.'
          )
        );
      })
      .finally(() => {
        if (!aborted && buyerTrackerRef.current.shouldAcceptResponse(capturedBuyer, activeAuthRef.current)) {
          setBuyerLoading(false);
        }
      });

    getExchangeSellerDashboard()
      .then((sellerRes) => {
        if (aborted || !sellerTrackerRef.current.shouldAcceptResponse(capturedSeller, activeAuthRef.current)) return;
        setScopedSellerData(createIdentityScoped(currentDiscordId, sellerRes));
      })
      .catch((err: any) => {
        if (aborted || !sellerTrackerRef.current.shouldAcceptResponse(capturedSeller, activeAuthRef.current)) return;
        setScopedSellerData(createIdentityScoped(currentDiscordId, null));
        setScopedError((prev) =>
          readIdentityScoped(prev, currentDiscordId, null)
            ? prev
            : createIdentityScoped(
                currentDiscordId,
                err?.response?.data?.error || err?.message || 'Failed to load seller overview.'
              )
        );
      })
      .finally(() => {
        if (!aborted && sellerTrackerRef.current.shouldAcceptResponse(capturedSeller, activeAuthRef.current)) {
          setSellerLoading(false);
        }
      });

    fetchExchangeEligibility()
      .then((eligRes) => {
        if (aborted || !eligibilityTrackerRef.current.shouldAcceptResponse(capturedElig, activeAuthRef.current)) return;
        setScopedEligibility(createIdentityScoped(currentDiscordId, eligRes));
      })
      .catch((err: any) => {
        if (aborted || !eligibilityTrackerRef.current.shouldAcceptResponse(capturedElig, activeAuthRef.current)) return;
        setScopedEligibility(createIdentityScoped(currentDiscordId, null));
        setScopedError((prev) =>
          readIdentityScoped(prev, currentDiscordId, null)
            ? prev
            : createIdentityScoped(
                currentDiscordId,
                err?.response?.data?.error || err?.message || 'Failed to load eligibility status.'
              )
        );
      })
      .finally(() => {
        if (!aborted && eligibilityTrackerRef.current.shouldAcceptResponse(capturedElig, activeAuthRef.current)) {
          setEligibilityLoading(false);
        }
      });

    return () => {
      aborted = true;
      buyerTrackerRef.current.invalidate();
      sellerTrackerRef.current.invalidate();
      eligibilityTrackerRef.current.invalidate();
    };
  }, [authStatus, currentDiscordId]);

  const wallet = buyerData?.summary?.wallet || sellerData?.summary?.wallet;
  const buyerRep: UserReputationSummary | undefined = buyerData?.summary?.reputation;
  const sellerRep: UserReputationSummary | undefined = sellerData?.summary?.reputation;

  const kycBadge =
    KYC_BADGE_MAP[eligibility?.kycStatus || buyerData?.summary?.badge?.kycStatus || 'NOT_SUBMITTED'] ||
    KYC_BADGE_MAP.NOT_SUBMITTED;

  // Consolidated historical transaction list across Buyer & Seller records
  const consolidatedHistory = useMemo(() => {
    const items: ConsolidatedHistoryEntry[] = [];

    const buyerHistory = buyerData?.tabs?.tradeHistory || [];
    for (const t of buyerHistory) {
      items.push({
        key: `buyer-${t.id}`,
        role: 'BUYER',
        tradeId: t.id,
        tradeCode: t.tradeCode,
        gameName: t.buyOrder?.game?.name || 'Game',
        currencyName: t.buyOrder?.currency?.name || 'Currency',
        unitLabel: t.buyOrder?.currency?.unitLabel || '',
        quantity: t.agreedQuantityDisplay || String(t.agreedQuantity || ''),
        totalUsd: t.totalTradeValueUsd || `$${((t.totalTradeValueCents || 0) / 100).toFixed(2)}`,
        status: t.status,
        counterparty: t.seller?.displayName || t.seller?.username || 'Seller',
        updatedAt: t.settledAt || t.cancelledAt || t.updatedAt || t.createdAt,
        settlementMethod: t.settlementMethod,
      });
    }

    const sellerCompleted = sellerData?.tabs?.completedTrades || [];
    for (const t of sellerCompleted) {
      items.push({
        key: `seller-${t.id}`,
        role: 'SELLER',
        tradeId: t.id,
        tradeCode: t.tradeCode,
        gameName: t.buyOrder?.game?.name || 'Game',
        currencyName: t.buyOrder?.currency?.name || 'Currency',
        unitLabel: t.buyOrder?.currency?.unitLabel || '',
        quantity: t.agreedQuantityDisplay || String(t.agreedQuantity || ''),
        totalUsd: t.netSellerPayoutUsd || t.totalTradeValueUsd || `$${((t.totalTradeValueCents || 0) / 100).toFixed(2)}`,
        status: t.status,
        counterparty: t.buyer?.displayName || t.buyer?.username || 'Buyer',
        updatedAt: t.settledAt || t.updatedAt || t.createdAt,
        settlementMethod: t.settlementMethod,
      });
    }

    items.sort((a, b) => new Date(b.updatedAt || 0).getTime() - new Date(a.updatedAt || 0).getTime());
    return items;
  }, [buyerData, sellerData]);

  const filteredHistory = useMemo(() => {
    if (historyRoleFilter === 'ALL') return consolidatedHistory;
    return consolidatedHistory.filter((item) => item.role === historyRoleFilter);
  }, [consolidatedHistory, historyRoleFilter]);

  if (authStatus === 'loading') {
    return (
      <div className="exov-page">
        <div className="exov-loading-shell">Loading Exchange Overview...</div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="exov-page">
        <div className="exov-container">
          <div className="exov-glass-card exov-guest-card">
            <span className="exov-badge exov-badge-account">G4X Currency Exchange</span>
            <h1 className="exov-hero-title" style={{ marginBottom: '0.25rem' }}>
              Exchange Overview
            </h1>
            <p className="exov-guest-desc">
              Sign in with Discord to view your personal Exchange account status, KYC verification, Central G4X Wallet balances, buyer and seller summaries, and transaction history. You can also browse live buy orders immediately on the Trading Dashboard.
            </p>
            <div className="exov-hero-actions" style={{ justifyContent: 'center' }}>
              <a href="/auth/discord" className="exov-btn-discord">
                Sign In with Discord
              </a>
              <Link to="/exchange/dashboard" className="exov-btn-primary">
                Open Trading Dashboard →
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="exov-page">
      <div className="exov-container">
        <ExchangeOverviewHero kycBadge={kycBadge} isSuspended={eligibility?.isSuspended} />

        {error && (
          <div className="exov-error-banner" role="alert">
            {error}
          </div>
        )}

        {/* Balanced 3-Column Primary Information Cards */}
        <div className="exov-primary-grid">
          <ExchangeEligibilityCard eligibility={eligibility} kycBadge={kycBadge} />
          <ExchangeWalletOverviewCard wallet={wallet} loading={loading} />
          <ExchangeReputationCard buyerRep={buyerRep} sellerRep={sellerRep} />
        </div>

        {/* Six Exchange KPI Cards */}
        <ExchangeMetricCardsGrid buyerData={buyerData} sellerData={sellerData} />

        {/* Glassmorphism Segmented Summary Navigation */}
        <ExchangeSummaryNavigation
          activeSection={activeSection}
          historyCount={consolidatedHistory.length}
          onSelectSection={updateSection}
        />

        {/* Active Section Body */}
        {activeSection === 'summary' && (
          <ExchangeAccountSummarySection
            buyerData={buyerData}
            sellerData={sellerData}
            consolidatedHistory={consolidatedHistory}
            onViewHistory={() => updateSection('history')}
          />
        )}

        {activeSection === 'buyer' && <ExchangeBuyerSummarySection buyerData={buyerData} />}

        {activeSection === 'seller' && <ExchangeSellerSummarySection sellerData={sellerData} />}

        {activeSection === 'history' && (
          <ExchangeTransactionHistorySection
            historyRoleFilter={historyRoleFilter}
            onChangeFilter={setHistoryRoleFilter}
            filteredHistory={filteredHistory}
          />
        )}
      </div>
    </div>
  );
};
