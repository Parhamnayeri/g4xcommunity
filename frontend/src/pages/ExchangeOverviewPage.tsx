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

type HistoryRoleFilter = 'ALL' | 'BUYER' | 'SELLER';

const STATUS_BADGE_MAP: Record<string, { bg: string; color: string; label: string }> = {
  AWAITING_PAYMENT: { bg: 'rgba(245, 158, 11, 0.16)', color: '#F59E0B', label: 'Awaiting Payment' },
  PAYMENT_PENDING_VERIFICATION: { bg: 'rgba(56, 189, 248, 0.16)', color: '#38BDF8', label: 'Payment Verification' },
  PAYMENT_CONFIRMED_ESCROW: { bg: 'rgba(16, 185, 129, 0.16)', color: '#10B981', label: 'Escrow Funded' },
  CURRENCY_DELIVERED: { bg: 'rgba(167, 139, 250, 0.16)', color: '#A78BFA', label: 'Delivery Reported' },
  PROOF_SUBMITTED: { bg: 'rgba(99, 102, 241, 0.16)', color: '#818CF8', label: 'Proof Submitted' },
  APPROVED_READY_FOR_SETTLEMENT: { bg: 'rgba(16, 185, 129, 0.2)', color: '#34D399', label: 'Ready for Settlement' },
  SETTLED: { bg: 'rgba(16, 185, 129, 0.22)', color: '#10B981', label: 'Settled' },
  DISPUTED: { bg: 'rgba(239, 68, 68, 0.18)', color: '#EF4444', label: 'Disputed' },
  CANCELLED: { bg: 'rgba(107, 114, 128, 0.18)', color: '#9CA3AF', label: 'Cancelled' },
  REFUNDED: { bg: 'rgba(107, 114, 128, 0.18)', color: '#9CA3AF', label: 'Refunded' },
  ACTIVE: { bg: 'rgba(16, 185, 129, 0.16)', color: '#10B981', label: 'Active' },
  DRAFT: { bg: 'rgba(156, 163, 175, 0.16)', color: '#D1D5DB', label: 'Draft' },
  PAUSED: { bg: 'rgba(245, 158, 11, 0.16)', color: '#F59E0B', label: 'Paused' },
  PARTIALLY_FILLED: { bg: 'rgba(56, 189, 248, 0.16)', color: '#38BDF8', label: 'Partially Filled' },
  FULLY_RESERVED: { bg: 'rgba(167, 139, 250, 0.16)', color: '#A78BFA', label: 'Fully Reserved' },
  COMPLETED: { bg: 'rgba(16, 185, 129, 0.18)', color: '#10B981', label: 'Completed' },
  PENDING: { bg: 'rgba(245, 158, 11, 0.16)', color: '#F59E0B', label: 'Pending' },
  ACCEPTED: { bg: 'rgba(16, 185, 129, 0.16)', color: '#10B981', label: 'Accepted' },
  REJECTED: { bg: 'rgba(239, 68, 68, 0.16)', color: '#EF4444', label: 'Rejected' },
  WITHDRAWN: { bg: 'rgba(107, 114, 128, 0.16)', color: '#9CA3AF', label: 'Withdrawn' },
  EXPIRED: { bg: 'rgba(107, 114, 128, 0.16)', color: '#9CA3AF', label: 'Expired' },
};

const KYC_BADGE_MAP: Record<string, { bg: string; color: string; label: string }> = {
  VERIFIED: { bg: 'rgba(16, 185, 129, 0.16)', color: '#10B981', label: 'KYC Verified' },
  PENDING_REVIEW: { bg: 'rgba(245, 158, 11, 0.16)', color: '#F59E0B', label: 'KYC Pending Review' },
  NOT_SUBMITTED: { bg: 'rgba(107, 114, 128, 0.18)', color: '#D1D5DB', label: 'KYC Not Submitted' },
  REJECTED: { bg: 'rgba(239, 68, 68, 0.16)', color: '#EF4444', label: 'KYC Rejected' },
  EXPIRED: { bg: 'rgba(239, 68, 68, 0.16)', color: '#F87171', label: 'KYC Expired' },
};

function renderStatusPill(status: string | undefined | null) {
  const key = String(status || 'UNKNOWN').toUpperCase();
  const cfg = STATUS_BADGE_MAP[key] || {
    bg: 'rgba(148, 163, 184, 0.15)',
    color: '#CBD5E1',
    label: key.replace(/_/g, ' '),
  };
  return (
    <span
      style={{
        display: 'inline-block',
        padding: '0.22rem 0.6rem',
        borderRadius: '9999px',
        fontSize: '0.72rem',
        fontWeight: 700,
        backgroundColor: cfg.bg,
        color: cfg.color,
        whiteSpace: 'nowrap',
      }}
    >
      {cfg.label}
    </span>
  );
}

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

  const kycBadge = KYC_BADGE_MAP[eligibility?.kycStatus || buyerData?.summary?.badge?.kycStatus || 'NOT_SUBMITTED'] ||
    KYC_BADGE_MAP.NOT_SUBMITTED;

  // Consolidated historical transaction list across Buyer & Seller records
  const consolidatedHistory = useMemo(() => {
    const items: Array<{
      key: string;
      role: 'BUYER' | 'SELLER';
      tradeId: string;
      tradeCode: string;
      gameName: string;
      currencyName: string;
      unitLabel: string;
      quantity: string;
      totalUsd: string;
      status: string;
      counterparty: string;
      updatedAt: string;
      settlementMethod?: string;
    }> = [];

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
      <div style={{ minHeight: '70vh', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#A1A1AA' }}>
        Loading Exchange Overview...
      </div>
    );
  }

  if (!user) {
    return (
      <div style={{ maxWidth: '960px', margin: '0 auto', padding: '3rem 1.25rem', color: '#F4F4F5' }}>
        <div
          style={{
            backgroundColor: '#16141D',
            border: '1px solid #27272A',
            borderRadius: '16px',
            padding: '2.25rem',
            textAlign: 'center',
          }}
        >
          <span
            style={{
              display: 'inline-block',
              fontSize: '0.75rem',
              fontWeight: 700,
              textTransform: 'uppercase',
              letterSpacing: '0.06em',
              color: '#FACC15',
              marginBottom: '0.75rem',
            }}
          >
            G4X Currency Exchange
          </span>
          <h1 style={{ fontSize: '2rem', fontWeight: 800, margin: '0 0 0.75rem 0' }}>
            Exchange Overview
          </h1>
          <p style={{ color: '#A1A1AA', maxWidth: '580px', margin: '0 auto 1.75rem auto', lineHeight: 1.6 }}>
            Sign in with Discord to view your personal Exchange account status, KYC verification, Central G4X Wallet balances, buyer and seller summaries, and transaction history. You can also browse live buy orders immediately on the Trading Dashboard.
          </p>
          <div style={{ display: 'flex', gap: '0.85rem', justifyContent: 'center', flexWrap: 'wrap' }}>
            <a
              href="/auth/discord"
              style={{
                padding: '0.75rem 1.4rem',
                borderRadius: '10px',
                backgroundColor: '#5865F2',
                color: '#FFFFFF',
                fontWeight: 700,
                textDecoration: 'none',
              }}
            >
              Sign In with Discord
            </a>
            <Link
              to="/exchange/dashboard"
              style={{
                padding: '0.75rem 1.4rem',
                borderRadius: '10px',
                backgroundColor: '#FACC15',
                color: '#0D0B12',
                fontWeight: 800,
                textDecoration: 'none',
              }}
            >
              Open Trading Dashboard →
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div style={{ minHeight: '100vh', backgroundColor: '#0D0B12', color: '#F4F4F5', padding: '1.5rem 1.25rem 3rem' }}>
      <div style={{ maxWidth: '1280px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
        {/* ─── Top Header ─── */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-start',
            flexWrap: 'wrap',
            gap: '1rem',
            backgroundColor: '#16141D',
            border: '1px solid #27272A',
            borderRadius: '14px',
            padding: '1.35rem 1.5rem',
          }}
        >
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', marginBottom: '0.4rem', flexWrap: 'wrap' }}>
              <span
                style={{
                  fontSize: '0.72rem',
                  fontWeight: 700,
                  textTransform: 'uppercase',
                  letterSpacing: '0.06em',
                  padding: '0.2rem 0.55rem',
                  borderRadius: '9999px',
                  backgroundColor: 'rgba(250, 204, 21, 0.14)',
                  color: '#FACC15',
                }}
              >
                Personal Exchange Account
              </span>
              <span
                style={{
                  fontSize: '0.72rem',
                  fontWeight: 700,
                  padding: '0.2rem 0.55rem',
                  borderRadius: '9999px',
                  backgroundColor: kycBadge.bg,
                  color: kycBadge.color,
                }}
              >
                {kycBadge.label}
              </span>
              {eligibility?.isSuspended && (
                <span
                  style={{
                    fontSize: '0.72rem',
                    fontWeight: 700,
                    padding: '0.2rem 0.55rem',
                    borderRadius: '9999px',
                    backgroundColor: 'rgba(239, 68, 68, 0.18)',
                    color: '#EF4444',
                  }}
                >
                  Exchange Suspended
                </span>
              )}
            </div>
            <h1 style={{ fontSize: '1.75rem', fontWeight: 800, margin: '0 0 0.35rem 0', letterSpacing: '-0.02em' }}>
              Exchange Overview
            </h1>
            <p style={{ margin: 0, color: '#A1A1AA', fontSize: '0.9rem', maxWidth: '680px' }}>
              Your unified Exchange account status, Central G4X Wallet balances, buyer & seller summaries, reputation metrics, and complete transaction history.
            </p>
          </div>

          <div style={{ display: 'flex', gap: '0.7rem', alignItems: 'center', flexWrap: 'wrap' }}>
            <Link
              to="/wallet"
              style={{
                padding: '0.62rem 1rem',
                borderRadius: '10px',
                backgroundColor: '#27272A',
                color: '#E4E4E7',
                fontWeight: 600,
                fontSize: '0.86rem',
                textDecoration: 'none',
                border: '1px solid #3F3F46',
              }}
            >
              Central Wallet →
            </Link>
            <Link
              to="/exchange/dashboard"
              style={{
                padding: '0.65rem 1.25rem',
                borderRadius: '10px',
                backgroundColor: '#FACC15',
                color: '#0D0B12',
                fontWeight: 800,
                fontSize: '0.88rem',
                textDecoration: 'none',
                boxShadow: '0 4px 14px rgba(250, 204, 21, 0.25)',
              }}
            >
              Open Trading Dashboard →
            </Link>
          </div>
        </div>

        {error && (
          <div
            style={{
              backgroundColor: 'rgba(239, 68, 68, 0.12)',
              border: '1px solid rgba(239, 68, 68, 0.35)',
              color: '#FCA5A5',
              padding: '0.9rem 1.15rem',
              borderRadius: '10px',
              fontSize: '0.88rem',
            }}
          >
            {error}
          </div>
        )}

        {/* ─── Top Cards: Account Eligibility / KYC + Central Wallet + Buyer & Seller Reputation ─── */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))',
            gap: '1rem',
          }}
        >
          {/* Card 1: Personal Exchange Eligibility & KYC */}
          <div
            style={{
              backgroundColor: '#16141D',
              border: '1px solid #27272A',
              borderRadius: '12px',
              padding: '1.15rem 1.25rem',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              gap: '0.75rem',
            }}
          >
            <div>
              <div style={{ fontSize: '0.78rem', fontWeight: 700, color: '#9CA3AF', textTransform: 'uppercase', marginBottom: '0.5rem' }}>
                Eligibility & Verification Status
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem', fontSize: '0.86rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ color: '#A1A1AA' }}>Exchanger Role:</span>
                  <span style={{ fontWeight: 700, color: eligibility?.hasExchangerRole ? '#10B981' : '#D4D4D8' }}>
                    {eligibility ? (eligibility.hasExchangerRole ? 'Verified Exchanger' : 'Not Assigned') : '—'}
                  </span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ color: '#A1A1AA' }}>Buy Order Creation:</span>
                  <span style={{ fontWeight: 700, color: eligibility?.canCreateBuyOrder ? '#10B981' : '#F59E0B' }}>
                    {eligibility ? (eligibility.canCreateBuyOrder ? 'Enabled' : 'Restricted') : '—'}
                  </span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ color: '#A1A1AA' }}>Sell Offers (Exchanger):</span>
                  <span style={{ fontWeight: 700, color: eligibility?.canSubmitSellOffer ? '#10B981' : '#F59E0B' }}>
                    {eligibility ? (eligibility.canSubmitSellOffer ? 'Enabled' : 'Restricted') : '—'}
                  </span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ color: '#A1A1AA' }}>KYC Status:</span>
                  <span style={{ fontWeight: 700, color: kycBadge.color }}>{kycBadge.label}</span>
                </div>
              </div>
              {eligibility && eligibility.blockingReasons && eligibility.blockingReasons.length > 0 && (
                <div
                  style={{
                    marginTop: '0.65rem',
                    padding: '0.55rem 0.7rem',
                    borderRadius: '8px',
                    backgroundColor: 'rgba(245, 158, 11, 0.1)',
                    border: '1px solid rgba(245, 158, 11, 0.28)',
                    fontSize: '0.78rem',
                    color: '#FCD34D',
                  }}
                >
                  {eligibility.blockingReasons[0]}
                </div>
              )}
            </div>
            <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap', paddingTop: '0.25rem' }}>
              {!eligibility?.hasExchangerRole && (
                <Link
                  to="/exchange/dashboard?action=apply-kyc"
                  style={{
                    fontSize: '0.8rem',
                    fontWeight: 700,
                    color: '#FACC15',
                    textDecoration: 'none',
                  }}
                >
                  Apply for Exchanger / KYC →
                </Link>
              )}
              <Link
                to="/profile/kyc"
                style={{
                  fontSize: '0.8rem',
                  fontWeight: 600,
                  color: '#38BDF8',
                  textDecoration: 'none',
                }}
              >
                View Personal KYC →
              </Link>
            </div>
          </div>

          {/* Card 2: Central G4X Wallet */}
          <div
            style={{
              backgroundColor: '#16141D',
              border: '1px solid #27272A',
              borderRadius: '12px',
              padding: '1.15rem 1.25rem',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              gap: '0.75rem',
            }}
          >
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                <span style={{ fontSize: '0.78rem', fontWeight: 700, color: '#9CA3AF', textTransform: 'uppercase' }}>
                  Central G4X Wallet
                </span>
                {wallet?.isFrozen && (
                  <span style={{ fontSize: '0.72rem', fontWeight: 700, color: '#EF4444' }}>FROZEN</span>
                )}
              </div>
              <div style={{ fontSize: '1.8rem', fontWeight: 800, color: '#10B981', marginBottom: '0.5rem' }}>
                {wallet ? wallet.balanceUsdFormatted : loading ? '...' : '$0.00'}
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.84rem', color: '#D4D4D8' }}>
                <span>Available: <strong style={{ color: '#34D399' }}>{wallet?.availableBalanceFormatted || '$0.00'}</strong></span>
                <span>Reserved: <strong style={{ color: '#F59E0B' }}>{wallet?.reservedBalanceFormatted || '$0.00'}</strong></span>
              </div>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.78rem', color: '#71717A' }}>
              <span>Unified across Exchange & Platform</span>
              <Link to="/wallet" style={{ color: '#38BDF8', fontWeight: 700, textDecoration: 'none' }}>
                Wallet Details →
              </Link>
            </div>
          </div>

          {/* Card 3: Buyer & Seller Reputation */}
          <div
            style={{
              backgroundColor: '#16141D',
              border: '1px solid #27272A',
              borderRadius: '12px',
              padding: '1.15rem 1.25rem',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              gap: '0.75rem',
            }}
          >
            <div>
              <div style={{ fontSize: '0.78rem', fontWeight: 700, color: '#9CA3AF', textTransform: 'uppercase', marginBottom: '0.55rem' }}>
                Exchange Reputation
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <div style={{ backgroundColor: '#1E1B29', borderRadius: '8px', padding: '0.65rem 0.75rem', border: '1px solid #27272A' }}>
                  <div style={{ fontSize: '0.72rem', color: '#9CA3AF', fontWeight: 700, marginBottom: '0.2rem' }}>BUYER TRUST</div>
                  <div style={{ fontSize: '1.15rem', fontWeight: 800, color: '#38BDF8' }}>
                    {buyerRep ? `${buyerRep.completionRatePercent}%` : '—'}
                  </div>
                  <div style={{ fontSize: '0.74rem', color: '#A1A1AA' }}>
                    {buyerRep ? `${buyerRep.completedTradesCount} settled` : 'No trades yet'}
                  </div>
                </div>
                <div style={{ backgroundColor: '#1E1B29', borderRadius: '8px', padding: '0.65rem 0.75rem', border: '1px solid #27272A' }}>
                  <div style={{ fontSize: '0.72rem', color: '#9CA3AF', fontWeight: 700, marginBottom: '0.2rem' }}>SELLER TRUST</div>
                  <div style={{ fontSize: '1.15rem', fontWeight: 800, color: '#10B981' }}>
                    {sellerRep ? `${sellerRep.completionRatePercent}%` : '—'}
                  </div>
                  <div style={{ fontSize: '0.74rem', color: '#A1A1AA' }}>
                    {sellerRep ? `${sellerRep.completedTradesCount} settled` : 'No trades yet'}
                  </div>
                </div>
              </div>
            </div>
            <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
              {buyerRep && (
                <span
                  style={{
                    fontSize: '0.72rem',
                    padding: '0.18rem 0.55rem',
                    borderRadius: '9999px',
                    backgroundColor: 'rgba(56, 189, 248, 0.14)',
                    color: buyerRep.tierColor || '#38BDF8',
                    fontWeight: 700,
                  }}
                >
                  Buyer: {buyerRep.tier} ({buyerRep.rating.toFixed(1)}★)
                </span>
              )}
              {sellerRep && (
                <span
                  style={{
                    fontSize: '0.72rem',
                    padding: '0.18rem 0.55rem',
                    borderRadius: '9999px',
                    backgroundColor: 'rgba(16, 185, 129, 0.14)',
                    color: sellerRep.tierColor || '#10B981',
                    fontWeight: 700,
                  }}
                >
                  Seller: {sellerRep.tier} ({sellerRep.rating.toFixed(1)}★)
                </span>
              )}
            </div>
          </div>
        </div>

        {/* ─── Buyer & Seller Key Activity Metrics ─── */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(185px, 1fr))',
            gap: '0.85rem',
          }}
        >
          <div style={{ backgroundColor: '#16141D', border: '1px solid #27272A', borderRadius: '10px', padding: '0.95rem 1.05rem' }}>
            <div style={{ fontSize: '0.75rem', color: '#9CA3AF', fontWeight: 600 }}>Total Purchased (USD)</div>
            <div style={{ fontSize: '1.35rem', fontWeight: 800, color: '#38BDF8', marginTop: '0.2rem' }}>
              {buyerData?.summary?.totalSpentUsd || '$0.00'}
            </div>
            <div style={{ fontSize: '0.74rem', color: '#71717A', marginTop: '0.15rem' }}>
              {buyerData?.summary?.completedTradesCount ?? 0} completed buy trades
            </div>
          </div>

          <div style={{ backgroundColor: '#16141D', border: '1px solid #27272A', borderRadius: '10px', padding: '0.95rem 1.05rem' }}>
            <div style={{ fontSize: '0.75rem', color: '#9CA3AF', fontWeight: 600 }}>Active Buy Orders</div>
            <div style={{ fontSize: '1.35rem', fontWeight: 800, color: '#FACC15', marginTop: '0.2rem' }}>
              {buyerData?.summary?.activeBuyOrdersCount ?? 0}
            </div>
            <div style={{ fontSize: '0.74rem', color: '#71717A', marginTop: '0.15rem' }}>
              <Link to="/exchange/dashboard?tab=my_orders" style={{ color: '#FACC15', textDecoration: 'none' }}>
                Manage Buy Orders →
              </Link>
            </div>
          </div>

          <div style={{ backgroundColor: '#16141D', border: '1px solid #27272A', borderRadius: '10px', padding: '0.95rem 1.05rem' }}>
            <div style={{ fontSize: '0.75rem', color: '#9CA3AF', fontWeight: 600 }}>Pending Buyer Actions</div>
            <div style={{ fontSize: '1.35rem', fontWeight: 800, color: '#F59E0B', marginTop: '0.2rem' }}>
              {(buyerData?.summary?.pendingPaymentsCount ?? 0) + (buyerData?.summary?.pendingApprovalsCount ?? 0)}
            </div>
            <div style={{ fontSize: '0.74rem', color: '#71717A', marginTop: '0.15rem' }}>
              {buyerData?.summary?.pendingPaymentsCount ?? 0} pay • {buyerData?.summary?.pendingApprovalsCount ?? 0} confirm
            </div>
          </div>

          <div style={{ backgroundColor: '#16141D', border: '1px solid #27272A', borderRadius: '10px', padding: '0.95rem 1.05rem' }}>
            <div style={{ fontSize: '0.75rem', color: '#9CA3AF', fontWeight: 600 }}>Seller Earnings (Settled)</div>
            <div style={{ fontSize: '1.35rem', fontWeight: 800, color: '#10B981', marginTop: '0.2rem' }}>
              {sellerData?.summary?.totalEarningsUsd || '$0.00'}
            </div>
            <div style={{ fontSize: '0.74rem', color: '#71717A', marginTop: '0.15rem' }}>
              Pending escrow: {sellerData?.summary?.pendingEarningsUsd || '$0.00'}
            </div>
          </div>

          <div style={{ backgroundColor: '#16141D', border: '1px solid #27272A', borderRadius: '10px', padding: '0.95rem 1.05rem' }}>
            <div style={{ fontSize: '0.75rem', color: '#9CA3AF', fontWeight: 600 }}>Sell Offers</div>
            <div style={{ fontSize: '1.35rem', fontWeight: 800, color: '#A78BFA', marginTop: '0.2rem' }}>
              {sellerData?.summary?.pendingOffersCount ?? 0} pending
            </div>
            <div style={{ fontSize: '0.74rem', color: '#71717A', marginTop: '0.15rem' }}>
              <Link to="/exchange/dashboard?tab=my_offers" style={{ color: '#A78BFA', textDecoration: 'none' }}>
                Manage Sell Offers →
              </Link>
            </div>
          </div>

          <div style={{ backgroundColor: '#16141D', border: '1px solid #27272A', borderRadius: '10px', padding: '0.95rem 1.05rem' }}>
            <div style={{ fontSize: '0.75rem', color: '#9CA3AF', fontWeight: 600 }}>Active Trades</div>
            <div style={{ fontSize: '1.35rem', fontWeight: 800, color: '#E4E4E7', marginTop: '0.2rem' }}>
              {(buyerData?.summary?.activeTradesCount ?? 0) + (sellerData?.summary?.activeTradesCount ?? 0)}
            </div>
            <div style={{ fontSize: '0.74rem', color: '#71717A', marginTop: '0.15rem' }}>
              <Link to="/exchange/dashboard?tab=active_trades" style={{ color: '#38BDF8', textDecoration: 'none' }}>
                Open Active Trades →
              </Link>
            </div>
          </div>
        </div>

        {/* ─── Section Navigation ─── */}
        <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap', borderBottom: '1px solid #27272A', paddingBottom: '0.75rem' }}>
          {(
            [
              { key: 'summary', label: 'Account Summary' },
              { key: 'buyer', label: 'Buyer Summary' },
              { key: 'seller', label: 'Seller Summary' },
              { key: 'history', label: `Transaction History (${consolidatedHistory.length})` },
            ] as const
          ).map((tab) => {
            const active = activeSection === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => updateSection(tab.key)}
                style={{
                  padding: '0.55rem 1rem',
                  borderRadius: '8px',
                  border: active ? '1px solid rgba(250, 204, 21, 0.55)' : '1px solid #27272A',
                  backgroundColor: active ? 'rgba(250, 204, 21, 0.14)' : '#16141D',
                  color: active ? '#FACC15' : '#A1A1AA',
                  fontWeight: 700,
                  fontSize: '0.85rem',
                  cursor: 'pointer',
                }}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* ─── Section 1: Unified Account Summary ─── */}
        {activeSection === 'summary' && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: '1.15rem' }}>
            {/* Buyer Snapshot */}
            <div style={{ backgroundColor: '#16141D', border: '1px solid #27272A', borderRadius: '12px', padding: '1.25rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.9rem' }}>
                <h2 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700 }}>Buyer Activity Summary</h2>
                <Link to="/exchange/dashboard?tab=my_orders" style={{ fontSize: '0.8rem', color: '#38BDF8', textDecoration: 'none', fontWeight: 600 }}>
                  Trading Dashboard →
                </Link>
              </div>
              {(!buyerData ||
                ((buyerData.tabs.activeTrades?.length || 0) === 0 &&
                  (buyerData.tabs.myBuyOrders?.length || 0) === 0)) ? (
                <div style={{ padding: '1.25rem', borderRadius: '10px', backgroundColor: '#12101A', border: '1px dashed #27272A', textAlign: 'center' }}>
                  <p style={{ margin: '0 0 0.7rem 0', color: '#9CA3AF', fontSize: '0.86rem' }}>
                    You have no active buyer orders or ongoing buy trades yet.
                  </p>
                  <Link
                    to="/exchange/dashboard?tab=my_orders"
                    style={{ color: '#FACC15', fontWeight: 700, fontSize: '0.85rem', textDecoration: 'none' }}
                  >
                    Post a Buy Order on Trading Dashboard →
                  </Link>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                  {(buyerData.tabs.activeTrades || []).slice(0, 3).map((t: any) => (
                    <div
                      key={t.id}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: '0.75rem',
                        padding: '0.75rem',
                        borderRadius: '8px',
                        backgroundColor: '#1E1B29',
                        border: '1px solid #27272A',
                      }}
                    >
                      <div>
                        <div style={{ fontWeight: 700, fontSize: '0.88rem' }}>
                          {t.buyOrder?.game?.name} — {t.agreedQuantityDisplay} {t.buyOrder?.currency?.unitLabel}
                        </div>
                        <div style={{ fontSize: '0.76rem', color: '#9CA3AF' }}>
                          {t.tradeCode} • {t.totalTradeValueUsd}
                        </div>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                        {renderStatusPill(t.status)}
                        <Link to={`/exchange/trades/${t.id}`} style={{ fontSize: '0.78rem', color: '#38BDF8', fontWeight: 700, textDecoration: 'none' }}>
                          Open
                        </Link>
                      </div>
                    </div>
                  ))}
                  {(buyerData.tabs.myBuyOrders || []).slice(0, 3).map((o: any) => (
                    <div
                      key={o.id}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: '0.75rem',
                        padding: '0.75rem',
                        borderRadius: '8px',
                        backgroundColor: '#1A1824',
                        border: '1px solid #27272A',
                      }}
                    >
                      <div>
                        <div style={{ fontWeight: 700, fontSize: '0.86rem' }}>
                          Order {o.orderCode} • {o.game?.name} ({o.currency?.name})
                        </div>
                        <div style={{ fontSize: '0.75rem', color: '#9CA3AF' }}>
                          Remaining: {o.remainingQuantityDisplay} {o.currency?.unitLabel} • {o.pricePerUnitUsd}
                        </div>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                        {renderStatusPill(o.status)}
                        <Link to={`/exchange/orders/${o.id}`} style={{ fontSize: '0.78rem', color: '#FACC15', fontWeight: 700, textDecoration: 'none' }}>
                          Details
                        </Link>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Seller Snapshot */}
            <div style={{ backgroundColor: '#16141D', border: '1px solid #27272A', borderRadius: '12px', padding: '1.25rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.9rem' }}>
                <h2 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700 }}>Seller Activity Summary</h2>
                <Link to="/exchange/dashboard?tab=marketplace" style={{ fontSize: '0.8rem', color: '#10B981', textDecoration: 'none', fontWeight: 600 }}>
                  Browse Marketplace →
                </Link>
              </div>
              {(!sellerData ||
                ((sellerData.tabs.activeTrades?.length || 0) === 0 &&
                  (sellerData.tabs.mySellOffers?.length || 0) === 0)) ? (
                <div style={{ padding: '1.25rem', borderRadius: '10px', backgroundColor: '#12101A', border: '1px dashed #27272A', textAlign: 'center' }}>
                  <p style={{ margin: '0 0 0.7rem 0', color: '#9CA3AF', fontSize: '0.86rem' }}>
                    You have no active sell offers or ongoing sell trades.
                  </p>
                  <Link
                    to="/exchange/dashboard?tab=marketplace"
                    style={{ color: '#10B981', fontWeight: 700, fontSize: '0.85rem', textDecoration: 'none' }}
                  >
                    Find Buy Orders to Sell on Trading Dashboard →
                  </Link>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                  {(sellerData.tabs.activeTrades || []).slice(0, 3).map((t: any) => (
                    <div
                      key={t.id}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: '0.75rem',
                        padding: '0.75rem',
                        borderRadius: '8px',
                        backgroundColor: '#1E1B29',
                        border: '1px solid #27272A',
                      }}
                    >
                      <div>
                        <div style={{ fontWeight: 700, fontSize: '0.88rem' }}>
                          {t.buyOrder?.game?.name} — {t.agreedQuantityDisplay} {t.buyOrder?.currency?.unitLabel}
                        </div>
                        <div style={{ fontSize: '0.76rem', color: '#9CA3AF' }}>
                          {t.tradeCode} • Payout: {t.netSellerPayoutUsd || t.totalTradeValueUsd}
                        </div>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                        {renderStatusPill(t.status)}
                        <Link to={`/exchange/trades/${t.id}`} style={{ fontSize: '0.78rem', color: '#10B981', fontWeight: 700, textDecoration: 'none' }}>
                          Open
                        </Link>
                      </div>
                    </div>
                  ))}
                  {(sellerData.tabs.mySellOffers || []).slice(0, 3).map((offer: any) => (
                    <div
                      key={offer.id}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: '0.75rem',
                        padding: '0.75rem',
                        borderRadius: '8px',
                        backgroundColor: '#1A1824',
                        border: '1px solid #27272A',
                      }}
                    >
                      <div>
                        <div style={{ fontWeight: 700, fontSize: '0.86rem' }}>
                          Offer on {offer.buyOrder?.orderCode || 'Buy Order'} ({offer.buyOrder?.game?.name || 'Game'})
                        </div>
                        <div style={{ fontSize: '0.75rem', color: '#9CA3AF' }}>
                          Offered Qty: {offer.offeredQuantityDisplay || offer.offeredQuantity} • {offer.totalPriceUsd || ''}
                        </div>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                        {renderStatusPill(offer.status)}
                        <Link to={`/exchange/orders/${offer.buyOrderId}`} style={{ fontSize: '0.78rem', color: '#FACC15', fontWeight: 700, textDecoration: 'none' }}>
                          Order
                        </Link>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {sellerData?.summary?.totalCurrencySold && sellerData.summary.totalCurrencySold.length > 0 && (
                <div style={{ marginTop: '0.95rem', paddingTop: '0.85rem', borderTop: '1px solid #27272A' }}>
                  <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#9CA3AF', marginBottom: '0.45rem' }}>
                    TOTAL CURRENCY SOLD
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }}>
                    {sellerData.summary.totalCurrencySold.map((v, idx) => (
                      <span
                        key={`${v.gameName}-${v.currencyName}-${idx}`}
                        style={{
                          fontSize: '0.78rem',
                          padding: '0.28rem 0.6rem',
                          borderRadius: '8px',
                          backgroundColor: '#1E1B29',
                          border: '1px solid #27272A',
                          color: '#E4E4E7',
                        }}
                      >
                        {v.gameName}: <strong>{v.formattedVolume}</strong> {v.unitLabel}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Recent Transaction History Card */}
            <div style={{ backgroundColor: '#16141D', border: '1px solid #27272A', borderRadius: '12px', padding: '1.25rem', gridColumn: '1 / -1' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.85rem', flexWrap: 'wrap', gap: '0.5rem' }}>
                <h2 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700 }}>Recent Transaction History</h2>
                <button
                  type="button"
                  onClick={() => updateSection('history')}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: '#FACC15',
                    fontWeight: 700,
                    fontSize: '0.84rem',
                    cursor: 'pointer',
                  }}
                >
                  View Full Transaction History →
                </button>
              </div>
              {consolidatedHistory.length === 0 ? (
                <p style={{ margin: 0, color: '#9CA3AF', fontSize: '0.86rem' }}>
                  No historical settled or cancelled Exchange trades recorded yet.
                </p>
              ) : (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))', gap: '0.7rem' }}>
                  {consolidatedHistory.slice(0, 6).map((item) => (
                    <div
                      key={item.key}
                      style={{
                        backgroundColor: '#1E1B29',
                        border: '1px solid #27272A',
                        borderRadius: '9px',
                        padding: '0.8rem 0.9rem',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: '0.6rem',
                      }}
                    >
                      <div>
                        <div style={{ fontSize: '0.78rem', fontWeight: 700, color: item.role === 'BUYER' ? '#38BDF8' : '#10B981' }}>
                          {item.role} • {item.tradeCode}
                        </div>
                        <div style={{ fontSize: '0.86rem', fontWeight: 700 }}>
                          {item.gameName} ({item.quantity} {item.unitLabel})
                        </div>
                        <div style={{ fontSize: '0.75rem', color: '#9CA3AF' }}>
                          {item.totalUsd} • {item.counterparty}
                        </div>
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '0.35rem' }}>
                        {renderStatusPill(item.status)}
                        <Link
                          to={`/exchange/transactions/${item.tradeId}`}
                          style={{ fontSize: '0.76rem', color: '#FACC15', fontWeight: 700, textDecoration: 'none' }}
                        >
                          View Dossier →
                        </Link>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ─── Section 2: Buyer Summary ─── */}
        {activeSection === 'buyer' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <div style={{ backgroundColor: '#16141D', border: '1px solid #27272A', borderRadius: '12px', padding: '1.25rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.9rem', flexWrap: 'wrap', gap: '0.5rem' }}>
                <h2 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700 }}>My Buy Orders Summary</h2>
                <Link to="/exchange/dashboard?tab=my_orders" style={{ color: '#FACC15', fontWeight: 700, fontSize: '0.84rem', textDecoration: 'none' }}>
                  Manage Buy Orders on Trading Dashboard →
                </Link>
              </div>
              {(!buyerData?.tabs?.myBuyOrders || buyerData.tabs.myBuyOrders.length === 0) ? (
                <div style={{ color: '#9CA3AF', fontSize: '0.88rem' }}>
                  No buy orders created yet.{' '}
                  <Link to="/exchange/dashboard?tab=my_orders" style={{ color: '#FACC15', fontWeight: 700, textDecoration: 'none' }}>
                    Create your first Buy Order →
                  </Link>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                  {buyerData.tabs.myBuyOrders.map((o: any) => (
                    <div
                      key={o.id}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        gap: '0.75rem',
                        padding: '0.8rem 0.95rem',
                        borderRadius: '9px',
                        backgroundColor: '#1E1B29',
                        border: '1px solid #27272A',
                      }}
                    >
                      <div>
                        <div style={{ fontWeight: 700 }}>
                          {o.orderCode} • {o.game?.name} ({o.currency?.name})
                        </div>
                        <div style={{ fontSize: '0.78rem', color: '#9CA3AF' }}>
                          Remaining: {o.remainingQuantityDisplay} / {o.requestedQuantityDisplay} {o.currency?.unitLabel} • Price: {o.pricePerUnitUsd}
                        </div>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                        {renderStatusPill(o.status)}
                        <Link to={`/exchange/orders/${o.id}`} style={{ fontSize: '0.8rem', color: '#38BDF8', fontWeight: 700, textDecoration: 'none' }}>
                          View Order →
                        </Link>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div style={{ backgroundColor: '#16141D', border: '1px solid #27272A', borderRadius: '12px', padding: '1.25rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.9rem', flexWrap: 'wrap', gap: '0.5rem' }}>
                <h2 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700 }}>Active Buyer Trades & Pending Actions</h2>
                <Link to="/exchange/dashboard?tab=active_trades" style={{ color: '#38BDF8', fontWeight: 700, fontSize: '0.84rem', textDecoration: 'none' }}>
                  Manage Active Trades →
                </Link>
              </div>
              {(!buyerData?.tabs?.activeTrades || buyerData.tabs.activeTrades.length === 0) ? (
                <div style={{ color: '#9CA3AF', fontSize: '0.88rem' }}>
                  No active buyer trades right now.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                  {buyerData.tabs.activeTrades.map((t: any) => (
                    <div
                      key={t.id}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        gap: '0.75rem',
                        padding: '0.8rem 0.95rem',
                        borderRadius: '9px',
                        backgroundColor: '#1E1B29',
                        border: '1px solid #27272A',
                      }}
                    >
                      <div>
                        <div style={{ fontWeight: 700 }}>
                          {t.tradeCode} • {t.buyOrder?.game?.name} — {t.agreedQuantityDisplay} {t.buyOrder?.currency?.unitLabel}
                        </div>
                        <div style={{ fontSize: '0.78rem', color: '#9CA3AF' }}>
                          Seller: {t.seller?.displayName || t.seller?.username || 'Seller'} • Value: {t.totalTradeValueUsd}
                        </div>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                        {renderStatusPill(t.status)}
                        <Link to={`/exchange/trades/${t.id}`} style={{ fontSize: '0.8rem', color: '#38BDF8', fontWeight: 700, textDecoration: 'none' }}>
                          Trade Room →
                        </Link>
                        <Link to={`/exchange/transactions/${t.id}`} style={{ fontSize: '0.8rem', color: '#A1A1AA', textDecoration: 'none' }}>
                          Dossier
                        </Link>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ─── Section 3: Seller Summary ─── */}
        {activeSection === 'seller' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <div style={{ backgroundColor: '#16141D', border: '1px solid #27272A', borderRadius: '12px', padding: '1.25rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.9rem', flexWrap: 'wrap', gap: '0.5rem' }}>
                <h2 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700 }}>My Sell Offers Summary</h2>
                <Link to="/exchange/dashboard?tab=my_offers" style={{ color: '#10B981', fontWeight: 700, fontSize: '0.84rem', textDecoration: 'none' }}>
                  Manage Sell Offers on Trading Dashboard →
                </Link>
              </div>
              {(!sellerData?.tabs?.mySellOffers || sellerData.tabs.mySellOffers.length === 0) ? (
                <div style={{ color: '#9CA3AF', fontSize: '0.88rem' }}>
                  No sell offers submitted yet.{' '}
                  <Link to="/exchange/dashboard?tab=marketplace" style={{ color: '#10B981', fontWeight: 700, textDecoration: 'none' }}>
                    Find Buy Orders to Sell →
                  </Link>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                  {sellerData.tabs.mySellOffers.map((offer: any) => (
                    <div
                      key={offer.id}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        gap: '0.75rem',
                        padding: '0.8rem 0.95rem',
                        borderRadius: '9px',
                        backgroundColor: '#1E1B29',
                        border: '1px solid #27272A',
                      }}
                    >
                      <div>
                        <div style={{ fontWeight: 700 }}>
                          {offer.buyOrder?.orderCode || 'Buy Order'} • {offer.buyOrder?.game?.name} ({offer.buyOrder?.currency?.name})
                        </div>
                        <div style={{ fontSize: '0.78rem', color: '#9CA3AF' }}>
                          Qty: {offer.offeredQuantityDisplay || offer.offeredQuantity} • {offer.totalPriceUsd || ''}
                        </div>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                        {renderStatusPill(offer.status)}
                        <Link to={`/exchange/orders/${offer.buyOrderId}`} style={{ fontSize: '0.8rem', color: '#FACC15', fontWeight: 700, textDecoration: 'none' }}>
                          View Order →
                        </Link>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div style={{ backgroundColor: '#16141D', border: '1px solid #27272A', borderRadius: '12px', padding: '1.25rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.9rem', flexWrap: 'wrap', gap: '0.5rem' }}>
                <h2 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700 }}>Active Seller Trades</h2>
                <Link to="/exchange/dashboard?tab=active_trades" style={{ color: '#10B981', fontWeight: 700, fontSize: '0.84rem', textDecoration: 'none' }}>
                  Open Active Trades →
                </Link>
              </div>
              {(!sellerData?.tabs?.activeTrades || sellerData.tabs.activeTrades.length === 0) ? (
                <div style={{ color: '#9CA3AF', fontSize: '0.88rem' }}>No active seller trades right now.</div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                  {sellerData.tabs.activeTrades.map((t: any) => (
                    <div
                      key={t.id}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        gap: '0.75rem',
                        padding: '0.8rem 0.95rem',
                        borderRadius: '9px',
                        backgroundColor: '#1E1B29',
                        border: '1px solid #27272A',
                      }}
                    >
                      <div>
                        <div style={{ fontWeight: 700 }}>
                          {t.tradeCode} • {t.buyOrder?.game?.name} — {t.agreedQuantityDisplay} {t.buyOrder?.currency?.unitLabel}
                        </div>
                        <div style={{ fontSize: '0.78rem', color: '#9CA3AF' }}>
                          Buyer: {t.buyer?.displayName || t.buyer?.username || 'Buyer'} • Payout: {t.netSellerPayoutUsd || t.totalTradeValueUsd}
                        </div>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                        {renderStatusPill(t.status)}
                        <Link to={`/exchange/trades/${t.id}`} style={{ fontSize: '0.8rem', color: '#10B981', fontWeight: 700, textDecoration: 'none' }}>
                          Trade Room →
                        </Link>
                        <Link to={`/exchange/transactions/${t.id}`} style={{ fontSize: '0.8rem', color: '#A1A1AA', textDecoration: 'none' }}>
                          Dossier
                        </Link>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ─── Section 4: Transaction History ─── */}
        {activeSection === 'history' && (
          <div style={{ backgroundColor: '#16141D', border: '1px solid #27272A', borderRadius: '12px', padding: '1.25rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '1rem' }}>
              <div>
                <h2 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 800 }}>Transaction History</h2>
                <p style={{ margin: '0.2rem 0 0 0', fontSize: '0.82rem', color: '#9CA3AF' }}>
                  Settled, completed, cancelled, and refunded P2P exchange transactions with verified financial dossiers.
                </p>
              </div>
              <div style={{ display: 'flex', gap: '0.4rem' }}>
                {(['ALL', 'BUYER', 'SELLER'] as const).map((roleOption) => (
                  <button
                    key={roleOption}
                    type="button"
                    onClick={() => setHistoryRoleFilter(roleOption)}
                    style={{
                      padding: '0.38rem 0.8rem',
                      borderRadius: '8px',
                      border: '1px solid #27272A',
                      backgroundColor: historyRoleFilter === roleOption ? '#FACC15' : '#1E1B29',
                      color: historyRoleFilter === roleOption ? '#0D0B12' : '#D4D4D8',
                      fontWeight: 700,
                      fontSize: '0.78rem',
                      cursor: 'pointer',
                    }}
                  >
                    {roleOption}
                  </button>
                ))}
              </div>
            </div>

            {filteredHistory.length === 0 ? (
              <div style={{ padding: '2rem', textAlign: 'center', color: '#9CA3AF', fontSize: '0.9rem' }}>
                No transaction history entries found for this filter.{' '}
                <Link to="/exchange/dashboard" style={{ color: '#FACC15', fontWeight: 700, textDecoration: 'none' }}>
                  Open Trading Dashboard →
                </Link>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                {filteredHistory.map((item) => (
                  <div
                    key={item.key}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      gap: '0.75rem',
                      padding: '0.9rem 1rem',
                      borderRadius: '10px',
                      backgroundColor: '#1E1B29',
                      border: '1px solid #27272A',
                    }}
                  >
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.2rem' }}>
                        <span
                          style={{
                            fontSize: '0.72rem',
                            fontWeight: 800,
                            padding: '0.15rem 0.45rem',
                            borderRadius: '6px',
                            backgroundColor: item.role === 'BUYER' ? 'rgba(56, 189, 248, 0.16)' : 'rgba(16, 185, 129, 0.16)',
                            color: item.role === 'BUYER' ? '#38BDF8' : '#10B981',
                          }}
                        >
                          {item.role}
                        </span>
                        <span style={{ fontWeight: 700, fontSize: '0.92rem' }}>{item.tradeCode}</span>
                        {renderStatusPill(item.status)}
                      </div>
                      <div style={{ fontSize: '0.84rem', color: '#E4E4E7' }}>
                        {item.gameName} — {item.quantity} {item.unitLabel} • <strong>{item.totalUsd}</strong>
                      </div>
                      <div style={{ fontSize: '0.75rem', color: '#9CA3AF' }}>
                        Counterparty: {item.counterparty} {item.settlementMethod ? `• ${item.settlementMethod}` : ''}
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: '0.6rem', alignItems: 'center' }}>
                      <Link
                        to={`/exchange/trades/${item.tradeId}`}
                        style={{
                          padding: '0.45rem 0.85rem',
                          borderRadius: '8px',
                          backgroundColor: '#27272A',
                          color: '#E4E4E7',
                          fontSize: '0.8rem',
                          fontWeight: 600,
                          textDecoration: 'none',
                        }}
                      >
                        Trade Room
                      </Link>
                      <Link
                        to={`/exchange/transactions/${item.tradeId}`}
                        style={{
                          padding: '0.45rem 0.85rem',
                          borderRadius: '8px',
                          backgroundColor: 'rgba(250, 204, 21, 0.16)',
                          color: '#FACC15',
                          fontSize: '0.8rem',
                          fontWeight: 700,
                          textDecoration: 'none',
                        }}
                      >
                        Transaction Dossier →
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
