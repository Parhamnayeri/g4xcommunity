/**
 * frontend/src/pages/ExchangeTradingDashboardPage.tsx
 *
 * Canonical Route: /exchange/dashboard
 * Page Title: Exchange Trading Dashboard
 * G4X In-Game Currency & Items Exchange — Operational Marketplace & Trading Workspace.
 *
 * Studio Dark Theme:
 *  - Primary dark background: #09090B / #13151C / #1E202B
 *  - Accents: Gold #FACC15, Purple #8B5CF6, Green #10B981, Red #EF4444
 *
 * Features:
 *  - Real-time catalog filtering (Game, Currency, Region, Delivery Method, Price, Capacity, Sort)
 *  - Eligibility Strip with 8-State KYC status & one-click Apply / Create Buy Order
 *  - Public Buy Order Listings cards & table with visual capacity progress bars
 *  - Zero PII exposure (safe public profile cards with reputation score)
 *  - "View Order Details" modal with exact integer fee calculation breakdown
 *  - "Create Buy Order" studio modal with cascading catalog selectors & capacity previews
 *  - "My Buy Orders" management sub-tab (Publish, Pause, Resume, Cancel)
 *  - Embedded legacy WoW Gold & P2P tab for full backward compatibility
 */

import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useNavigate, Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import {
  ExchangeBuyOrderItem,
  ExchangeEligibilityResponse,
  ExchangeGameItem,
  ExchangeCurrencyItem,
  ExchangeRegionItem,
  ExchangeDeliveryMethodItem,
  CreateBuyOrderPayload,
  ExchangeSellOfferItem,
  ExchangeTradeItem,
} from '../types/exchange';
import {
  fetchPublicCatalog,
  fetchExchangeEligibility,
  submitExchangeKyc,
  fetchMarketplaceOrders,
  fetchMyBuyOrders,
  createBuyOrder,
  transitionBuyOrderStatus,
  fetchMySellOffers,
  fetchTrades,
  withdrawSellOffer,
} from '../services/exchangeMarketplace';

import {
  ExchangeAuthSnapshot,
  ExchangeRequestTracker,
  IdentityScopedData,
  TERMINAL_TRADE_STATUSES,
  TradingDashboardTab,
  createIdentityScoped,
  readIdentityScoped,
  resolveTradingTab,
} from '../utils/exchangeStateGuard';

export const ExchangeTradingDashboardPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user, status, hasRole } = useAuth();
  const isAuthenticated = status === 'authenticated';
  const currentDiscordId = isAuthenticated && user?.discordId ? user.discordId : null;
  const hasPrivilegedBuyerRole = hasRole('staff', 'management', 'manager', 'admin', 'owner');

  // Independent request trackers per async resource + live auth snapshot ref
  const catalogTrackerRef = useRef<ExchangeRequestTracker>(new ExchangeRequestTracker({ requireAuth: false }));
  const marketplaceTrackerRef = useRef<ExchangeRequestTracker>(new ExchangeRequestTracker({ requireAuth: false }));
  const eligibilityTrackerRef = useRef<ExchangeRequestTracker>(new ExchangeRequestTracker({ requireAuth: true }));
  const myOrdersTrackerRef = useRef<ExchangeRequestTracker>(new ExchangeRequestTracker({ requireAuth: true }));
  const myOffersTrackerRef = useRef<ExchangeRequestTracker>(new ExchangeRequestTracker({ requireAuth: true }));
  const myTradesTrackerRef = useRef<ExchangeRequestTracker>(new ExchangeRequestTracker({ requireAuth: true }));

  const activeAuthRef = useRef<ExchangeAuthSnapshot>({
    userId: currentDiscordId,
    status,
  });
  activeAuthRef.current = { userId: currentDiscordId, status };

  // Navigation Tabs
  const [activeTab, setActiveTabState] = useState<TradingDashboardTab>(() =>
    resolveTradingTab(searchParams.get('tab'))
  );
  const [showClosedTrades, setShowClosedTrades] = useState(false);

  // Identity-scoped private Phase 4 & Dashboard State
  const [scopedMyOffers, setScopedMyOffers] = useState<IdentityScopedData<ExchangeSellOfferItem[]>>(() =>
    createIdentityScoped(null, [])
  );
  const [myOffersLoading, setMyOffersLoading] = useState(false);
  const [scopedMyTrades, setScopedMyTrades] = useState<IdentityScopedData<ExchangeTradeItem[]>>(() =>
    createIdentityScoped(null, [])
  );
  const [myTradesLoading, setMyTradesLoading] = useState(false);

  // Public Catalog State
  const [catalogGames, setCatalogGames] = useState<ExchangeGameItem[]>([]);
  const [catalogCurrencies, setCatalogCurrencies] = useState<ExchangeCurrencyItem[]>([]);
  const [catalogRegions, setCatalogRegions] = useState<ExchangeRegionItem[]>([]);
  const [catalogDeliveryMethods, setCatalogDeliveryMethods] = useState<ExchangeDeliveryMethodItem[]>([]);

  // Identity-scoped Eligibility State
  const [scopedEligibility, setScopedEligibility] = useState<IdentityScopedData<ExchangeEligibilityResponse | null>>(() =>
    createIdentityScoped(null, null)
  );

  // Marketplace Orders State & Pagination
  const [orders, setOrders] = useState<ExchangeBuyOrderItem[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(true);
  const [ordersTotal, setOrdersTotal] = useState(0);
  const [ordersPage, setOrdersPage] = useState(1);
  const [ordersLimit] = useState(20);

  // Identity-scoped My Buy Orders State
  const [scopedMyOrders, setScopedMyOrders] = useState<IdentityScopedData<ExchangeBuyOrderItem[]>>(() =>
    createIdentityScoped(null, [])
  );
  const [myOrdersLoading, setMyOrdersLoading] = useState(false);
  const [myOrdersStatusFilter, setMyOrdersStatusFilter] = useState('ALL');

  // Filter Bar State
  const [filterGameId, setFilterGameId] = useState<string>('');
  const [filterCurrencyId, setFilterCurrencyId] = useState<string>('');
  const [filterRegionId, setFilterRegionId] = useState<string>('');
  const [filterDeliveryMethodId, setFilterDeliveryMethodId] = useState<string>('');
  const [filterMinPriceUsd, setFilterMinPriceUsd] = useState<string>('');
  const [filterMaxPriceUsd, setFilterMaxPriceUsd] = useState<string>('');
  const [filterSort, setFilterSort] = useState<string>('price_desc');

  // Identity-scoped Private Modals & Feedback
  const [scopedSelectedOrderDetails, setScopedSelectedOrderDetails] = useState<{
    ownerUserId: string | null;
    ownerStatus: typeof status;
    value: ExchangeBuyOrderItem | null;
  }>({ ownerUserId: null, ownerStatus: status, value: null });
  const [scopedCreateModalOpen, setScopedCreateModalOpen] = useState<IdentityScopedData<boolean>>(() =>
    createIdentityScoped(null, false)
  );
  const [scopedKycModalOpen, setScopedKycModalOpen] = useState<IdentityScopedData<boolean>>(() =>
    createIdentityScoped(null, false)
  );
  const [kycNotes, setKycNotes] = useState('');
  const [kycSubmitting, setKycSubmitting] = useState(false);
  const [scopedFeedbackMessage, setScopedFeedbackMessage] = useState<
    IdentityScopedData<{ type: 'success' | 'error'; text: string } | null>
  >(() => createIdentityScoped(null, null));

  // Synchronous pre-effect identity-bound derived values
  const eligibility = readIdentityScoped(scopedEligibility, currentDiscordId, null);
  const myOrders = readIdentityScoped(scopedMyOrders, currentDiscordId, []);
  const myOffers = readIdentityScoped(scopedMyOffers, currentDiscordId, []);
  const myTrades = readIdentityScoped(scopedMyTrades, currentDiscordId, []);
  const isCreateModalOpen = readIdentityScoped(scopedCreateModalOpen, currentDiscordId, false);
  const isKycModalOpen = readIdentityScoped(scopedKycModalOpen, currentDiscordId, false);
  const feedbackMessage = readIdentityScoped(scopedFeedbackMessage, currentDiscordId, null);
  const selectedOrderDetails =
    scopedSelectedOrderDetails.ownerUserId === currentDiscordId &&
    scopedSelectedOrderDetails.ownerStatus === status
      ? scopedSelectedOrderDetails.value
      : null;

  const setIsCreateModalOpen = useCallback(
    (open: boolean) => {
      const uid = activeAuthRef.current.userId;
      setScopedCreateModalOpen(createIdentityScoped(uid, Boolean(uid && open)));
    },
    []
  );

  const setIsKycModalOpen = useCallback(
    (open: boolean) => {
      const uid = activeAuthRef.current.userId;
      setScopedKycModalOpen(createIdentityScoped(uid, Boolean(uid && open)));
    },
    []
  );

  const setSelectedOrderDetails = useCallback(
    (order: ExchangeBuyOrderItem | null) => {
      setScopedSelectedOrderDetails({
        ownerUserId: activeAuthRef.current.userId,
        ownerStatus: activeAuthRef.current.status,
        value: order,
      });
    },
    []
  );

  const setFeedbackMessage = useCallback(
    (msg: { type: 'success' | 'error'; text: string } | null) => {
      setScopedFeedbackMessage(createIdentityScoped(activeAuthRef.current.userId, msg));
    },
    []
  );

  // ───────────────────────────────────────────────────────────────────────────
  // Data Loaders (Independent Trackers Per Resource)
  // ───────────────────────────────────────────────────────────────────────────

  const loadCatalog = useCallback(async () => {
    const captured = catalogTrackerRef.current.beginRequest(activeAuthRef.current);
    try {
      const data = await fetchPublicCatalog();
      if (!catalogTrackerRef.current.shouldAcceptResponse(captured, activeAuthRef.current)) return;
      setCatalogGames(data.games || []);
      setCatalogCurrencies(data.currencies || []);
      setCatalogRegions(data.regions || []);
      setCatalogDeliveryMethods(data.deliveryMethods || []);
    } catch (err) {
      if (!catalogTrackerRef.current.shouldAcceptResponse(captured, activeAuthRef.current)) return;
      console.error('Failed to load exchange catalog:', err);
    }
  }, []);

  const setActiveTab = useCallback(
    (tab: TradingDashboardTab) => {
      setActiveTabState(tab);
      const next = new URLSearchParams(searchParams);
      if (tab === 'marketplace') {
        next.delete('tab');
      } else {
        next.set('tab', tab);
      }
      setSearchParams(next);
    },
    [searchParams, setSearchParams]
  );

  const loadEligibility = useCallback(async () => {
    const reqUserId = currentDiscordId;
    if (!reqUserId || status !== 'authenticated') {
      eligibilityTrackerRef.current.invalidate();
      setScopedEligibility(createIdentityScoped(null, null));
      return;
    }
    const captured = eligibilityTrackerRef.current.beginRequest({ userId: reqUserId, status });
    try {
      const data = await fetchExchangeEligibility();
      if (!eligibilityTrackerRef.current.shouldAcceptResponse(captured, activeAuthRef.current)) return;
      setScopedEligibility(createIdentityScoped(reqUserId, data));
    } catch (err) {
      if (!eligibilityTrackerRef.current.shouldAcceptResponse(captured, activeAuthRef.current)) return;
      console.error('Failed to load exchange eligibility:', err);
      setScopedEligibility(createIdentityScoped(reqUserId, null));
    }
  }, [currentDiscordId, status]);

  const loadMarketplaceOrders = useCallback(async () => {
    const captured = marketplaceTrackerRef.current.beginRequest(activeAuthRef.current);
    setOrdersLoading(true);
    try {
      const minPriceCents = filterMinPriceUsd ? Math.round(parseFloat(filterMinPriceUsd) * 100) : undefined;
      const maxPriceCents = filterMaxPriceUsd ? Math.round(parseFloat(filterMaxPriceUsd) * 100) : undefined;

      const data = await fetchMarketplaceOrders({
        gameId: filterGameId || undefined,
        currencyId: filterCurrencyId || undefined,
        regionId: filterRegionId || undefined,
        deliveryMethodId: filterDeliveryMethodId || undefined,
        minPriceCents,
        maxPriceCents,
        sort: filterSort,
        page: ordersPage,
        limit: ordersLimit,
      });

      if (!marketplaceTrackerRef.current.shouldAcceptResponse(captured, activeAuthRef.current)) return;
      setOrders(data.orders || []);
      setOrdersTotal(data.total || 0);
    } catch (err) {
      if (!marketplaceTrackerRef.current.shouldAcceptResponse(captured, activeAuthRef.current)) return;
      console.error('Failed to load marketplace orders:', err);
    } finally {
      if (marketplaceTrackerRef.current.shouldAcceptResponse(captured, activeAuthRef.current)) {
        setOrdersLoading(false);
      }
    }
  }, [
    filterGameId,
    filterCurrencyId,
    filterRegionId,
    filterDeliveryMethodId,
    filterMinPriceUsd,
    filterMaxPriceUsd,
    filterSort,
    ordersPage,
    ordersLimit,
  ]);

  const loadMyOrders = useCallback(async () => {
    const reqUserId = currentDiscordId;
    if (!reqUserId || status !== 'authenticated') {
      myOrdersTrackerRef.current.invalidate();
      setScopedMyOrders(createIdentityScoped(null, []));
      setMyOrdersLoading(false);
      return;
    }
    const captured = myOrdersTrackerRef.current.beginRequest({ userId: reqUserId, status });
    setMyOrdersLoading(true);
    try {
      const res = await fetchMyBuyOrders({
        status: myOrdersStatusFilter !== 'ALL' ? myOrdersStatusFilter : undefined,
      });
      if (!myOrdersTrackerRef.current.shouldAcceptResponse(captured, activeAuthRef.current)) return;
      setScopedMyOrders(createIdentityScoped(reqUserId, res.orders || []));
    } catch (err) {
      if (!myOrdersTrackerRef.current.shouldAcceptResponse(captured, activeAuthRef.current)) return;
      console.error('Failed to load my buy orders:', err);
      setScopedMyOrders(createIdentityScoped(reqUserId, []));
    } finally {
      if (myOrdersTrackerRef.current.shouldAcceptResponse(captured, activeAuthRef.current)) {
        setMyOrdersLoading(false);
      }
    }
  }, [currentDiscordId, status, myOrdersStatusFilter]);

  const loadMyOffers = useCallback(async () => {
    const reqUserId = currentDiscordId;
    if (!reqUserId || status !== 'authenticated') {
      myOffersTrackerRef.current.invalidate();
      setScopedMyOffers(createIdentityScoped(null, []));
      setMyOffersLoading(false);
      return;
    }
    const captured = myOffersTrackerRef.current.beginRequest({ userId: reqUserId, status });
    setMyOffersLoading(true);
    try {
      const res = await fetchMySellOffers();
      if (!myOffersTrackerRef.current.shouldAcceptResponse(captured, activeAuthRef.current)) return;
      setScopedMyOffers(createIdentityScoped(reqUserId, res?.offers || []));
    } catch (err: any) {
      if (!myOffersTrackerRef.current.shouldAcceptResponse(captured, activeAuthRef.current)) return;
      console.error('Failed to load my sell offers:', err);
      setScopedMyOffers(createIdentityScoped(reqUserId, []));
    } finally {
      if (myOffersTrackerRef.current.shouldAcceptResponse(captured, activeAuthRef.current)) {
        setMyOffersLoading(false);
      }
    }
  }, [currentDiscordId, status]);

  const loadMyTrades = useCallback(async () => {
    const reqUserId = currentDiscordId;
    if (!reqUserId || status !== 'authenticated') {
      myTradesTrackerRef.current.invalidate();
      setScopedMyTrades(createIdentityScoped(null, []));
      setMyTradesLoading(false);
      return;
    }
    const captured = myTradesTrackerRef.current.beginRequest({ userId: reqUserId, status });
    setMyTradesLoading(true);
    try {
      const res = await fetchTrades();
      if (!myTradesTrackerRef.current.shouldAcceptResponse(captured, activeAuthRef.current)) return;
      setScopedMyTrades(createIdentityScoped(reqUserId, res?.trades || []));
    } catch (err: any) {
      if (!myTradesTrackerRef.current.shouldAcceptResponse(captured, activeAuthRef.current)) return;
      console.error('Failed to load active trades:', err);
      setScopedMyTrades(createIdentityScoped(reqUserId, []));
    } finally {
      if (myTradesTrackerRef.current.shouldAcceptResponse(captured, activeAuthRef.current)) {
        setMyTradesLoading(false);
      }
    }
  }, [currentDiscordId, status]);

  // Clear all private user-scoped state & modals whenever auth status or Discord ID changes
  useEffect(() => {
    eligibilityTrackerRef.current.invalidate();
    myOrdersTrackerRef.current.invalidate();
    myOffersTrackerRef.current.invalidate();
    myTradesTrackerRef.current.invalidate();

    setScopedEligibility(createIdentityScoped(currentDiscordId, null));
    setScopedMyOrders(createIdentityScoped(currentDiscordId, []));
    setScopedMyOffers(createIdentityScoped(currentDiscordId, []));
    setScopedMyTrades(createIdentityScoped(currentDiscordId, []));
    setScopedSelectedOrderDetails({ ownerUserId: currentDiscordId, ownerStatus: status, value: null });
    setScopedCreateModalOpen(createIdentityScoped(currentDiscordId, false));
    setScopedKycModalOpen(createIdentityScoped(currentDiscordId, false));
    setScopedFeedbackMessage(createIdentityScoped(currentDiscordId, null));
    setKycNotes('');
    setShowClosedTrades(false);

    if (!currentDiscordId || status !== 'authenticated') {
      setMyOrdersLoading(false);
      setMyOffersLoading(false);
      setMyTradesLoading(false);
    }

    return () => {
      eligibilityTrackerRef.current.invalidate();
      myOrdersTrackerRef.current.invalidate();
      myOffersTrackerRef.current.invalidate();
      myTradesTrackerRef.current.invalidate();
    };
  }, [currentDiscordId, status]);

  // Sync URL ?tab= and ?action= query parameters
  useEffect(() => {
    const paramTab = searchParams.get('tab');
    setActiveTabState(resolveTradingTab(paramTab));
    const action = (searchParams.get('action') || '').toLowerCase();
    if (isAuthenticated && currentDiscordId && action === 'apply-kyc') {
      setScopedKycModalOpen(createIdentityScoped(currentDiscordId, true));
    } else if (isAuthenticated && currentDiscordId && action === 'create-order') {
      setScopedCreateModalOpen(createIdentityScoped(currentDiscordId, true));
    }
  }, [searchParams, isAuthenticated, currentDiscordId]);

  const handleWithdrawOffer = async (offerId: string) => {
    if (!window.confirm('Are you sure you want to withdraw this sell offer?')) return;
    try {
      await withdrawSellOffer(offerId);
      loadMyOffers();
    } catch (err: any) {
      alert(err?.message || 'Failed to withdraw offer');
    }
  };

  useEffect(() => {
    loadCatalog();
    return () => {
      catalogTrackerRef.current.invalidate();
    };
  }, [loadCatalog]);

  useEffect(() => {
    loadEligibility();
  }, [loadEligibility]);

  useEffect(() => {
    if (activeTab === 'marketplace') {
      loadMarketplaceOrders();
    } else if (activeTab === 'my_orders') {
      loadMyOrders();
    } else if (activeTab === 'my_offers') {
      loadMyOffers();
    } else if (activeTab === 'active_trades') {
      loadMyTrades();
    }
  }, [activeTab, loadMarketplaceOrders, loadMyOrders, loadMyOffers, loadMyTrades]);

  // Filtered Currencies based on selected game
  const availableCurrencies = useMemo(() => {
    if (!filterGameId) return catalogCurrencies;
    return catalogCurrencies.filter((c) => c.gameId === filterGameId);
  }, [catalogCurrencies, filterGameId]);

  // Filtered Regions based on selected game
  const availableRegions = useMemo(() => {
    if (!filterGameId) return catalogRegions;
    return catalogRegions.filter((r) => !r.gameId || r.gameId === filterGameId);
  }, [catalogRegions, filterGameId]);

  // ───────────────────────────────────────────────────────────────────────────
  // KYC Application Handler
  // ───────────────────────────────────────────────────────────────────────────
  const handleSubmitKyc = async (e: React.FormEvent) => {
    e.preventDefault();
    setKycSubmitting(true);
    try {
      const res = await submitExchangeKyc({ notes: kycNotes });
      setFeedbackMessage({ type: 'success', text: res.message });
      setIsKycModalOpen(false);
      setKycNotes('');
      await loadEligibility();
    } catch (err: any) {
      setFeedbackMessage({ type: 'error', text: err.message || 'Failed to submit KYC application' });
    } finally {
      setKycSubmitting(false);
    }
  };

  // ───────────────────────────────────────────────────────────────────────────
  // Status Transition Handler for My Orders
  // ───────────────────────────────────────────────────────────────────────────
  const handleTransition = async (orderId: string, action: 'PUBLISH' | 'PAUSE' | 'RESUME' | 'CANCEL') => {
    try {
      await transitionBuyOrderStatus(orderId, action);
      setFeedbackMessage({ type: 'success', text: `Order successfully updated via ${action}` });
      await loadMyOrders();
      if (activeTab === 'marketplace') await loadMarketplaceOrders();
    } catch (err: any) {
      setFeedbackMessage({ type: 'error', text: err.message || `Failed to ${action} order` });
    }
  };

  return (
    <div style={{ maxWidth: '1360px', margin: '0 auto', padding: '24px 16px', color: '#F4F4F5' }}>
      {/* Toast Feedback */}
      {feedbackMessage && (
        <div
          style={{
            position: 'fixed',
            top: '20px',
            right: '20px',
            zIndex: 9999,
            backgroundColor: feedbackMessage.type === 'success' ? '#064E3B' : '#7F1D1D',
            color: '#FFFFFF',
            padding: '14px 22px',
            borderRadius: '8px',
            boxShadow: '0 10px 25px rgba(0,0,0,0.5)',
            border: `1px solid ${feedbackMessage.type === 'success' ? '#10B981' : '#EF4444'}`,
            display: 'flex',
            alignItems: 'center',
            gap: '12px',
          }}
        >
          <span>{feedbackMessage.type === 'success' ? '✓' : '⚠️'}</span>
          <span style={{ fontSize: '0.95rem', fontWeight: 500 }}>{feedbackMessage.text}</span>
          <button
            onClick={() => setFeedbackMessage(null)}
            style={{
              background: 'none',
              border: 'none',
              color: '#FFFFFF',
              cursor: 'pointer',
              fontWeight: 700,
              marginLeft: '12px',
            }}
          >
            ✕
          </button>
        </div>
      )}

      {/* ─── Hero Header & Eligibility Strip ─── */}
      <div
        style={{
          background: 'linear-gradient(135deg, #13151C 0%, #1E202B 100%)',
          borderRadius: '14px',
          border: '1px solid #272A37',
          padding: '28px',
          marginBottom: '24px',
          boxShadow: '0 8px 32px rgba(0, 0, 0, 0.35)',
        }}
      >
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '20px' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '8px' }}>
              <span
                style={{
                  background: 'rgba(250, 204, 21, 0.15)',
                  color: '#FACC15',
                  fontSize: '0.75rem',
                  fontWeight: 700,
                  letterSpacing: '0.08em',
                  padding: '4px 10px',
                  borderRadius: '6px',
                  border: '1px solid rgba(250, 204, 21, 0.3)',
                }}
              >
                G4X EXCHANGE TRADING DASHBOARD
              </span>
              <span style={{ color: '#4B5563' }}>•</span>
              <span style={{ fontSize: '0.8rem', color: '#9CA3AF' }}>MULTI-GAME PRECISION ENGINE</span>
            </div>
            <h1 style={{ margin: '0 0 8px 0', fontSize: '2.1rem', fontWeight: 800, color: '#FFFFFF', letterSpacing: '-0.02em' }}>
              Exchange Trading Dashboard
            </h1>
            <p style={{ margin: 0, color: '#9CA3AF', fontSize: '0.95rem', maxWidth: '780px', lineHeight: 1.6 }}>
              Browse live Marketplace Buy Orders, post buy requests, submit sell offers, and manage active P2P currency trades.
              Transparent pricing, exact integer settlement, and zero hidden platform slippage.
            </p>
          </div>

          {/* Action Buttons */}
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '8px' }}>
            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
              <Link
                to="/exchange"
                style={{
                  backgroundColor: '#1E202B',
                  color: '#E5E7EB',
                  fontWeight: 600,
                  fontSize: '0.9rem',
                  padding: '12px 16px',
                  borderRadius: '8px',
                  border: '1px solid #374151',
                  textDecoration: 'none',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                }}
              >
                ← Exchange Overview
              </Link>
              {eligibility?.canCreateBuyOrder || (hasPrivilegedBuyerRole && !eligibility?.isSuspended) ? (
                <button
                  onClick={() => setIsCreateModalOpen(true)}
                  style={{
                    backgroundColor: '#FACC15',
                    color: '#09090B',
                    fontWeight: 700,
                    fontSize: '0.95rem',
                    padding: '12px 24px',
                    borderRadius: '8px',
                    border: 'none',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    boxShadow: '0 4px 14px rgba(250, 204, 21, 0.35)',
                    transition: 'all 0.15s ease-in-out',
                  }}
                >
                  <span style={{ fontSize: '1.2rem', lineHeight: 1 }}>+</span> Create Buy Order
                </button>
              ) : (
                <button
                  onClick={() => setIsKycModalOpen(true)}
                  style={{
                    backgroundColor: '#8B5CF6',
                    color: '#FFFFFF',
                    fontWeight: 600,
                    fontSize: '0.9rem',
                    padding: '12px 20px',
                    borderRadius: '8px',
                    border: 'none',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    boxShadow: '0 4px 14px rgba(139, 92, 246, 0.35)',
                  }}
                >
                  🛡️ Apply for Exchanger Role
                </button>
              )}
            </div>
            <span style={{ fontSize: '0.75rem', color: '#6B7280' }}>
              {eligibility?.canCreateBuyOrder || (hasPrivilegedBuyerRole && !eligibility?.isSuspended)
                ? (eligibility?.hasPrivilegedBuyerRole || hasPrivilegedBuyerRole) && !eligibility?.hasExchangerRole
                  ? 'Staff / Management / Admin / Owner account — Buy Game Currency enabled'
                  : 'Active Exchanger account ready to place buy orders'
                : 'Exchangers require approved KYC (or Staff/Management/Admin/Owner role) to buy currency'}
            </span>
          </div>
        </div>

        {/* ─── Eligibility Status Strip ─── */}
        {isAuthenticated && eligibility && (
          <div
            style={{
              marginTop: '22px',
              paddingTop: '16px',
              borderTop: '1px solid rgba(255, 255, 255, 0.08)',
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '12px',
              fontSize: '0.85rem',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '16px', flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{ color: '#9CA3AF' }}>Buyer Access:</span>
                {eligibility.kycStatus === 'APPROVED' ? (
                  <span
                    style={{
                      backgroundColor: 'rgba(16, 185, 129, 0.15)',
                      color: '#10B981',
                      padding: '3px 10px',
                      borderRadius: '999px',
                      fontWeight: 600,
                      border: '1px solid rgba(16, 185, 129, 0.3)',
                    }}
                  >
                    ✓ Verified Exchanger
                  </span>
                ) : eligibility.hasPrivilegedBuyerRole || hasPrivilegedBuyerRole ? (
                  <span
                    style={{
                      backgroundColor: 'rgba(16, 185, 129, 0.15)',
                      color: '#10B981',
                      padding: '3px 10px',
                      borderRadius: '999px',
                      fontWeight: 600,
                      border: '1px solid rgba(16, 185, 129, 0.3)',
                    }}
                  >
                    ✓ Staff / Management Buyer
                  </span>
                ) : eligibility.kycStatus === 'PENDING_REVIEW' || eligibility.kycStatus === 'UNDER_REVIEW' ? (
                  <span
                    style={{
                      backgroundColor: 'rgba(250, 204, 21, 0.15)',
                      color: '#FACC15',
                      padding: '3px 10px',
                      borderRadius: '999px',
                      fontWeight: 600,
                      border: '1px solid rgba(250, 204, 21, 0.3)',
                    }}
                  >
                    ⏳ KYC Under Review
                  </span>
                ) : eligibility.kycStatus === 'REJECTED' ? (
                  <span
                    style={{
                      backgroundColor: 'rgba(239, 68, 68, 0.15)',
                      color: '#EF4444',
                      padding: '3px 10px',
                      borderRadius: '999px',
                      fontWeight: 600,
                      border: '1px solid rgba(239, 68, 68, 0.3)',
                    }}
                  >
                    ✕ KYC Rejected
                  </span>
                ) : (
                  <span
                    style={{
                      backgroundColor: 'rgba(107, 114, 128, 0.2)',
                      color: '#D1D5DB',
                      padding: '3px 10px',
                      borderRadius: '999px',
                      fontWeight: 600,
                      border: '1px solid rgba(107, 114, 128, 0.3)',
                    }}
                  >
                    Standard Member (Seller Eligible)
                  </span>
                )}
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{ color: '#9CA3AF' }}>Selling Rights:</span>
                <span style={{ color: eligibility.canSubmitSellOffer ? '#10B981' : '#EF4444', fontWeight: 600 }}>
                  {eligibility.canSubmitSellOffer ? '✓ Permitted (All G4X Roles)' : '✕ Restricted'}
                </span>
              </div>
            </div>

            {eligibility.blockingReasons.length > 0 && !eligibility.canCreateBuyOrder && (
              <div style={{ color: '#F87171', fontSize: '0.8rem' }}>
                Note: {eligibility.blockingReasons[0]}
              </div>
            )}
          </div>
        )}
      </div>

      {/* ─── Navigation Tabs ─── */}
      <div
        style={{
          display: 'flex',
          gap: '12px',
          borderBottom: '1px solid #272A37',
          marginBottom: '24px',
          flexWrap: 'wrap',
        }}
      >
        <button
          onClick={() => setActiveTab('marketplace')}
          style={{
            padding: '12px 20px',
            background: 'none',
            border: 'none',
            borderBottom: activeTab === 'marketplace' ? '3px solid #FACC15' : '3px solid transparent',
            color: activeTab === 'marketplace' ? '#FACC15' : '#9CA3AF',
            fontWeight: activeTab === 'marketplace' ? 700 : 500,
            cursor: 'pointer',
            fontSize: '0.95rem',
          }}
        >
          Marketplace ({ordersTotal})
        </button>

        {isAuthenticated && (
          <>
            <button
              onClick={() => setActiveTab('my_orders')}
              style={{
                padding: '12px 20px',
                background: 'none',
                border: 'none',
                borderBottom: activeTab === 'my_orders' ? '3px solid #FACC15' : '3px solid transparent',
                color: activeTab === 'my_orders' ? '#FACC15' : '#9CA3AF',
                fontWeight: activeTab === 'my_orders' ? 700 : 500,
                cursor: 'pointer',
                fontSize: '0.95rem',
              }}
            >
              My Buy Orders
            </button>

            <button
              onClick={() => setActiveTab('my_offers')}
              style={{
                padding: '12px 20px',
                background: 'none',
                border: 'none',
                borderBottom: activeTab === 'my_offers' ? '3px solid #FACC15' : '3px solid transparent',
                color: activeTab === 'my_offers' ? '#FACC15' : '#9CA3AF',
                fontWeight: activeTab === 'my_offers' ? 700 : 500,
                cursor: 'pointer',
                fontSize: '0.95rem',
              }}
            >
              My Sell Offers ({myOffers.length})
            </button>

            <button
              onClick={() => setActiveTab('active_trades')}
              style={{
                padding: '12px 20px',
                background: 'none',
                border: 'none',
                borderBottom: activeTab === 'active_trades' ? '3px solid #FACC15' : '3px solid transparent',
                color: activeTab === 'active_trades' ? '#FACC15' : '#9CA3AF',
                fontWeight: activeTab === 'active_trades' ? 700 : 500,
                cursor: 'pointer',
                fontSize: '0.95rem',
              }}
            >
              Active Trades ({myTrades.filter((t) => !TERMINAL_TRADE_STATUSES.has(t.status)).length})
            </button>
          </>
        )}

        <Link
          to="/exchange?section=history"
          style={{
            marginLeft: 'auto',
            padding: '8px 16px',
            backgroundColor: '#1E202B',
            color: '#E5E7EB',
            border: '1px solid #374151',
            borderRadius: '6px',
            fontWeight: 700,
            fontSize: '0.85rem',
            textDecoration: 'none',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            alignSelf: 'center',
          }}
        >
          📜 Transaction History →
        </Link>
      </div>

      {/* ─────────────────────────────────────────────────────────────────────────
          TAB 1: MARKETPLACE BUY ORDERS
          ───────────────────────────────────────────────────────────────────────── */}
      {activeTab === 'marketplace' && (
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px', flexWrap: 'wrap', gap: '8px' }}>
            <div>
              <h2 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 800, color: '#FFFFFF' }}>
                Marketplace Buy Orders
              </h2>
              <p style={{ margin: '3px 0 0 0', fontSize: '0.84rem', color: '#9CA3AF' }}>
                Select an active buyer request to inspect pricing terms and submit your sell offer.
              </p>
            </div>
          </div>

          {/* Filter Bar */}
          <div
            style={{
              background: '#13151C',
              border: '1px solid #272A37',
              borderRadius: '10px',
              padding: '18px',
              marginBottom: '20px',
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
              gap: '14px',
              alignItems: 'end',
            }}
          >
            {/* Game Filter */}
            <div>
              <label style={{ display: 'block', fontSize: '0.75rem', color: '#9CA3AF', marginBottom: '6px', fontWeight: 600 }}>
                GAME
              </label>
              <select
                value={filterGameId}
                onChange={(e) => {
                  setFilterGameId(e.target.value);
                  setFilterCurrencyId('');
                  setOrdersPage(1);
                }}
                style={{
                  width: '100%',
                  padding: '9px 12px',
                  backgroundColor: '#1E202B',
                  border: '1px solid #272A37',
                  borderRadius: '6px',
                  color: '#FFFFFF',
                  fontSize: '0.85rem',
                }}
              >
                <option value="">All Games</option>
                {catalogGames.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Currency Filter */}
            <div>
              <label style={{ display: 'block', fontSize: '0.75rem', color: '#9CA3AF', marginBottom: '6px', fontWeight: 600 }}>
                CURRENCY / ITEM
              </label>
              <select
                value={filterCurrencyId}
                onChange={(e) => {
                  setFilterCurrencyId(e.target.value);
                  setOrdersPage(1);
                }}
                style={{
                  width: '100%',
                  padding: '9px 12px',
                  backgroundColor: '#1E202B',
                  border: '1px solid #272A37',
                  borderRadius: '6px',
                  color: '#FFFFFF',
                  fontSize: '0.85rem',
                }}
              >
                <option value="">All Currencies</option>
                {availableCurrencies.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.unitLabel})
                  </option>
                ))}
              </select>
            </div>

            {/* Region Filter */}
            <div>
              <label style={{ display: 'block', fontSize: '0.75rem', color: '#9CA3AF', marginBottom: '6px', fontWeight: 600 }}>
                REGION / SERVER
              </label>
              <select
                value={filterRegionId}
                onChange={(e) => {
                  setFilterRegionId(e.target.value);
                  setOrdersPage(1);
                }}
                style={{
                  width: '100%',
                  padding: '9px 12px',
                  backgroundColor: '#1E202B',
                  border: '1px solid #272A37',
                  borderRadius: '6px',
                  color: '#FFFFFF',
                  fontSize: '0.85rem',
                }}
              >
                <option value="">All Regions</option>
                {availableRegions.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name} ({r.code})
                  </option>
                ))}
              </select>
            </div>

            {/* Delivery Method Filter */}
            <div>
              <label style={{ display: 'block', fontSize: '0.75rem', color: '#9CA3AF', marginBottom: '6px', fontWeight: 600 }}>
                DELIVERY METHOD
              </label>
              <select
                value={filterDeliveryMethodId}
                onChange={(e) => {
                  setFilterDeliveryMethodId(e.target.value);
                  setOrdersPage(1);
                }}
                style={{
                  width: '100%',
                  padding: '9px 12px',
                  backgroundColor: '#1E202B',
                  border: '1px solid #272A37',
                  borderRadius: '6px',
                  color: '#FFFFFF',
                  fontSize: '0.85rem',
                }}
              >
                <option value="">All Methods</option>
                {catalogDeliveryMethods.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Price Range Filter */}
            <div>
              <label style={{ display: 'block', fontSize: '0.75rem', color: '#9CA3AF', marginBottom: '6px', fontWeight: 600 }}>
                PRICE RANGE (USD)
              </label>
              <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                <input
                  type="number"
                  placeholder="Min"
                  value={filterMinPriceUsd}
                  onChange={(e) => {
                    setFilterMinPriceUsd(e.target.value);
                    setOrdersPage(1);
                  }}
                  style={{
                    width: '50%',
                    padding: '9px 8px',
                    backgroundColor: '#1E202B',
                    border: '1px solid #272A37',
                    borderRadius: '6px',
                    color: '#FFFFFF',
                    fontSize: '0.85rem',
                  }}
                />
                <span style={{ color: '#6B7280' }}>-</span>
                <input
                  type="number"
                  placeholder="Max"
                  value={filterMaxPriceUsd}
                  onChange={(e) => {
                    setFilterMaxPriceUsd(e.target.value);
                    setOrdersPage(1);
                  }}
                  style={{
                    width: '50%',
                    padding: '9px 8px',
                    backgroundColor: '#1E202B',
                    border: '1px solid #272A37',
                    borderRadius: '6px',
                    color: '#FFFFFF',
                    fontSize: '0.85rem',
                  }}
                />
              </div>
            </div>

            {/* Sort Dropdown */}
            <div>
              <label style={{ display: 'block', fontSize: '0.75rem', color: '#9CA3AF', marginBottom: '6px', fontWeight: 600 }}>
                SORT BY
              </label>
              <select
                value={filterSort}
                onChange={(e) => {
                  setFilterSort(e.target.value);
                  setOrdersPage(1);
                }}
                style={{
                  width: '100%',
                  padding: '9px 12px',
                  backgroundColor: '#1E202B',
                  border: '1px solid #272A37',
                  borderRadius: '6px',
                  color: '#FFFFFF',
                  fontSize: '0.85rem',
                }}
              >
                <option value="price_desc">Highest Price First</option>
                <option value="price_asc">Lowest Price First</option>
                <option value="newest">Newest Orders</option>
                <option value="oldest">Oldest Orders</option>
              </select>
            </div>
          </div>

          {/* Listings List */}
          {ordersLoading ? (
            <div style={{ textAlign: 'center', padding: '60px', color: '#9CA3AF' }}>
              Loading active marketplace listings...
            </div>
          ) : orders.length === 0 ? (
            <div
              style={{
                textAlign: 'center',
                padding: '60px',
                background: '#13151C',
                borderRadius: '10px',
                border: '1px solid #272A37',
              }}
            >
              <div style={{ fontSize: '2.5rem', marginBottom: '12px' }}>🪙</div>
              <h3 style={{ margin: '0 0 8px 0', color: '#FFFFFF', fontSize: '1.2rem' }}>No active buy orders found</h3>
              <p style={{ margin: '0 0 16px 0', color: '#9CA3AF', fontSize: '0.9rem' }}>
                Try adjusting your filters, or create the first buy order for this currency!
              </p>
              {eligibility?.canCreateBuyOrder && (
                <button
                  onClick={() => setIsCreateModalOpen(true)}
                  style={{
                    backgroundColor: '#FACC15',
                    color: '#09090B',
                    fontWeight: 700,
                    padding: '10px 20px',
                    borderRadius: '8px',
                    border: 'none',
                    cursor: 'pointer',
                  }}
                >
                  + Create Buy Order
                </button>
              )}
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              {orders.map((order) => {
                // Capacity calculations
                const totalBig = BigInt(order.totalCapacityBaseUnits || '0');
                const remainingBig = BigInt(order.remainingCapacityBaseUnits || '0');
                const percentRemaining = totalBig > 0n ? Number((remainingBig * 100n) / totalBig) : 0;

                // Multiplier label calculation
                const multiplier = BigInt(order.currency.unitMultiplier || '1');
                const humanRemainingUnits = multiplier > 1n ? (remainingBig / multiplier).toString() : remainingBig.toString();
                const humanTotalUnits = multiplier > 1n ? (totalBig / multiplier).toString() : totalBig.toString();

                return (
                  <div
                    key={order.id}
                    style={{
                      background: '#13151C',
                      border: '1px solid #272A37',
                      borderRadius: '12px',
                      padding: '20px',
                      display: 'flex',
                      flexWrap: 'wrap',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: '20px',
                      transition: 'border-color 0.15s ease',
                    }}
                  >
                    {/* Left: Game & Currency info */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: '16px', minWidth: '260px' }}>
                      <div
                        style={{
                          width: '52px',
                          height: '52px',
                          borderRadius: '10px',
                          backgroundColor: '#1E202B',
                          border: '1px solid #272A37',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          overflow: 'hidden',
                        }}
                      >
                        {order.game.iconUrl ? (
                          <img src={order.game.iconUrl} alt={order.game.name} style={{ width: '32px', height: '32px' }} />
                        ) : (
                          <span style={{ fontSize: '1.4rem' }}>🎮</span>
                        )}
                      </div>

                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                          <span style={{ fontSize: '0.8rem', color: '#9CA3AF', fontWeight: 600 }}>{order.game.name}</span>
                          {order.region && (
                            <span
                              style={{
                                backgroundColor: 'rgba(59, 130, 246, 0.15)',
                                color: '#60A5FA',
                                fontSize: '0.7rem',
                                padding: '2px 8px',
                                borderRadius: '4px',
                                fontWeight: 600,
                              }}
                            >
                              {order.region.name}
                            </span>
                          )}
                          <span
                            style={{
                              backgroundColor: 'rgba(255, 255, 255, 0.06)',
                              color: '#9CA3AF',
                              fontSize: '0.7rem',
                              padding: '2px 8px',
                              borderRadius: '4px',
                              fontFamily: 'monospace',
                            }}
                          >
                            {order.orderCode}
                          </span>
                        </div>

                        <div style={{ fontSize: '1.25rem', fontWeight: 700, color: '#FFFFFF' }}>
                          {order.currency.name}
                        </div>

                        <div style={{ fontSize: '0.8rem', color: '#6B7280', marginTop: '2px' }}>
                          Unit: {order.currency.unitLabel}
                        </div>
                      </div>
                    </div>

                    {/* Middle: Capacity Progress Bar & Trade Limits */}
                    <div style={{ flex: '1 1 240px', minWidth: '220px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', marginBottom: '6px' }}>
                        <span style={{ color: '#9CA3AF' }}>Available Capacity:</span>
                        <span style={{ color: '#FACC15', fontWeight: 700 }}>
                          {humanRemainingUnits} / {humanTotalUnits} {order.currency.unitLabel}s
                        </span>
                      </div>

                      {/* Progress bar */}
                      <div
                        style={{
                          width: '100%',
                          height: '8px',
                          backgroundColor: '#1E202B',
                          borderRadius: '4px',
                          overflow: 'hidden',
                          marginBottom: '8px',
                        }}
                      >
                        <div
                          style={{
                            width: `${percentRemaining}%`,
                            height: '100%',
                            backgroundColor: percentRemaining > 20 ? '#10B981' : '#F59E0B',
                            borderRadius: '4px',
                            transition: 'width 0.3s ease',
                          }}
                        />
                      </div>

                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', color: '#6B7280' }}>
                        <span>
                          Min Trade: {(BigInt(order.minTradeBaseUnits) / multiplier).toString()} {order.currency.unitLabel}
                        </span>
                        <span>
                          Max Trade: {(BigInt(order.maxTradeBaseUnits) / multiplier).toString()} {order.currency.unitLabel}
                        </span>
                      </div>
                    </div>

                    {/* Middle Right: Unit Price */}
                    <div style={{ textAlign: 'right', minWidth: '150px' }}>
                      <div style={{ fontSize: '0.75rem', color: '#9CA3AF', textTransform: 'uppercase', fontWeight: 600 }}>
                        BUYING PRICE
                      </div>
                      <div style={{ fontSize: '1.6rem', fontWeight: 800, color: '#10B981', letterSpacing: '-0.02em' }}>
                        ${order.pricePerUnitUsd}
                      </div>
                      <div style={{ fontSize: '0.75rem', color: '#6B7280' }}>per {order.currency.unitLabel}</div>
                    </div>

                    {/* Right: Buyer Profile (Zero PII) & Actions */}
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '10px', minWidth: '170px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <div style={{ textAlign: 'right' }}>
                          <div style={{ fontSize: '0.85rem', fontWeight: 600, color: '#FFFFFF' }}>
                            {order.buyer.displayName || order.buyer.username}
                          </div>
                          <div style={{ fontSize: '0.7rem', color: '#10B981' }}>
                            Reputation: {order.buyer.reputationScore}%
                          </div>
                        </div>
                        <div
                          style={{
                            width: '32px',
                            height: '32px',
                            borderRadius: '50%',
                            backgroundColor: '#8B5CF6',
                            color: '#FFFFFF',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontWeight: 700,
                            fontSize: '0.8rem',
                          }}
                        >
                          {(order.buyer.displayName || order.buyer.username).substring(0, 2).toUpperCase()}
                        </div>
                      </div>

                      <div style={{ display: 'flex', gap: '8px' }}>
                        <button
                          onClick={() => setSelectedOrderDetails(order)}
                          style={{
                            backgroundColor: '#1E202B',
                            color: '#D1D5DB',
                            border: '1px solid #272A37',
                            borderRadius: '6px',
                            padding: '8px 14px',
                            fontSize: '0.8rem',
                            fontWeight: 600,
                            cursor: 'pointer',
                          }}
                        >
                          View Details
                        </button>

                        <button
                          onClick={() => navigate(`/exchange/orders/${order.id}`)}
                          style={{
                            backgroundColor: '#FACC15',
                            color: '#09090B',
                            border: 'none',
                            borderRadius: '6px',
                            padding: '8px 16px',
                            fontSize: '0.8rem',
                            fontWeight: 700,
                            cursor: 'pointer',
                          }}
                        >
                          Sell to Buyer
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {ordersTotal > ordersLimit && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                marginTop: '18px',
                padding: '12px 16px',
                backgroundColor: '#13151C',
                borderRadius: '10px',
                border: '1px solid #272A37',
              }}
            >
              <button
                type="button"
                disabled={ordersPage <= 1}
                onClick={() => setOrdersPage((p) => Math.max(1, p - 1))}
                style={{
                  padding: '7px 14px',
                  borderRadius: '6px',
                  border: '1px solid #374151',
                  backgroundColor: ordersPage <= 1 ? '#18181B' : '#1E202B',
                  color: ordersPage <= 1 ? '#52525B' : '#E5E7EB',
                  cursor: ordersPage <= 1 ? 'not-allowed' : 'pointer',
                  fontWeight: 600,
                  fontSize: '0.84rem',
                }}
              >
                ← Previous Page
              </button>
              <span style={{ fontSize: '0.84rem', color: '#9CA3AF', fontWeight: 600 }}>
                Page {ordersPage} of {Math.max(1, Math.ceil(ordersTotal / ordersLimit))} ({ordersTotal} total orders)
              </span>
              <button
                type="button"
                disabled={ordersPage >= Math.ceil(ordersTotal / ordersLimit)}
                onClick={() => setOrdersPage((p) => p + 1)}
                style={{
                  padding: '7px 14px',
                  borderRadius: '6px',
                  border: '1px solid #374151',
                  backgroundColor: ordersPage >= Math.ceil(ordersTotal / ordersLimit) ? '#18181B' : '#1E202B',
                  color: ordersPage >= Math.ceil(ordersTotal / ordersLimit) ? '#52525B' : '#E5E7EB',
                  cursor: ordersPage >= Math.ceil(ordersTotal / ordersLimit) ? 'not-allowed' : 'pointer',
                  fontWeight: 600,
                  fontSize: '0.84rem',
                }}
              >
                Next Page →
              </button>
            </div>
          )}
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────────────────
          TAB 2: MY BUY ORDERS (EXCHANGER MANAGEMENT)
          ───────────────────────────────────────────────────────────────────────── */}
      {activeTab === 'my_orders' && (
        <div>
          {/* Status Filter for My Orders */}
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: '18px',
              flexWrap: 'wrap',
              gap: '12px',
            }}
          >
            <div style={{ display: 'flex', gap: '8px' }}>
              {['ALL', 'ACTIVE', 'DRAFT', 'PAUSED', 'COMPLETED', 'CANCELLED', 'EXPIRED'].map((st) => (
                <button
                  key={st}
                  onClick={() => setMyOrdersStatusFilter(st)}
                  style={{
                    backgroundColor: myOrdersStatusFilter === st ? '#FACC15' : '#1E202B',
                    color: myOrdersStatusFilter === st ? '#09090B' : '#9CA3AF',
                    border: '1px solid #272A37',
                    padding: '6px 14px',
                    borderRadius: '6px',
                    fontSize: '0.8rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  {st}
                </button>
              ))}
            </div>

            {eligibility?.canCreateBuyOrder && (
              <button
                onClick={() => setIsCreateModalOpen(true)}
                style={{
                  backgroundColor: '#FACC15',
                  color: '#09090B',
                  fontWeight: 700,
                  fontSize: '0.85rem',
                  padding: '8px 18px',
                  borderRadius: '6px',
                  border: 'none',
                  cursor: 'pointer',
                }}
              >
                + New Order
              </button>
            )}
          </div>

          {/* Orders List */}
          {myOrdersLoading ? (
            <div style={{ textAlign: 'center', padding: '60px', color: '#9CA3AF' }}>Loading your orders...</div>
          ) : myOrders.length === 0 ? (
            <div
              style={{
                textAlign: 'center',
                padding: '60px',
                background: '#13151C',
                borderRadius: '10px',
                border: '1px solid #272A37',
              }}
            >
              <h3 style={{ margin: '0 0 8px 0', color: '#FFFFFF' }}>No orders found</h3>
              <p style={{ margin: 0, color: '#9CA3AF', fontSize: '0.9rem' }}>
                You have not created any buy orders with status {myOrdersStatusFilter}.
              </p>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              {myOrders.map((order) => {
                const totalBig = BigInt(order.totalCapacityBaseUnits || '0');
                const filledBig = BigInt(order.filledCapacityBaseUnits || '0');
                const remainingBig = BigInt(order.remainingCapacityBaseUnits || '0');
                const multiplier = BigInt(order.currency.unitMultiplier || '1');

                return (
                  <div
                    key={order.id}
                    style={{
                      background: '#13151C',
                      border: '1px solid #272A37',
                      borderRadius: '12px',
                      padding: '20px',
                      display: 'flex',
                      flexWrap: 'wrap',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: '16px',
                    }}
                  >
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '4px' }}>
                        <span
                          style={{
                            backgroundColor:
                              order.status === 'ACTIVE'
                                ? 'rgba(16, 185, 129, 0.15)'
                                : order.status === 'PAUSED'
                                ? 'rgba(245, 158, 11, 0.15)'
                                : 'rgba(107, 114, 128, 0.15)',
                            color:
                              order.status === 'ACTIVE'
                                ? '#10B981'
                                : order.status === 'PAUSED'
                                ? '#F59E0B'
                                : '#9CA3AF',
                            padding: '2px 8px',
                            borderRadius: '4px',
                            fontSize: '0.75rem',
                            fontWeight: 700,
                          }}
                        >
                          {order.status}
                        </span>
                        <span style={{ fontSize: '0.8rem', color: '#9CA3AF', fontFamily: 'monospace' }}>
                          {order.orderCode}
                        </span>
                        <span style={{ color: '#4B5563' }}>•</span>
                        <span style={{ fontSize: '0.8rem', color: '#9CA3AF' }}>{order.game.name}</span>
                      </div>

                      <div style={{ fontSize: '1.2rem', fontWeight: 700, color: '#FFFFFF' }}>
                        {order.currency.name} @ ${order.pricePerUnitUsd} / {order.currency.unitLabel}
                      </div>

                      <div style={{ fontSize: '0.8rem', color: '#9CA3AF', marginTop: '4px' }}>
                        Capacity: {(remainingBig / multiplier).toString()} / {(totalBig / multiplier).toString()} {order.currency.unitLabel}s remaining
                        ({(filledBig / multiplier).toString()} filled)
                      </div>
                    </div>

                    {/* Action buttons */}
                    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                      {order.status === 'DRAFT' && (
                        <button
                          onClick={() => handleTransition(order.id, 'PUBLISH')}
                          style={{
                            backgroundColor: '#10B981',
                            color: '#FFFFFF',
                            border: 'none',
                            borderRadius: '6px',
                            padding: '8px 14px',
                            fontSize: '0.8rem',
                            fontWeight: 600,
                            cursor: 'pointer',
                          }}
                        >
                          Publish Live
                        </button>
                      )}

                      {['ACTIVE', 'PARTIALLY_FILLED'].includes(order.status) && (
                        <button
                          onClick={() => handleTransition(order.id, 'PAUSE')}
                          style={{
                            backgroundColor: '#F59E0B',
                            color: '#09090B',
                            border: 'none',
                            borderRadius: '6px',
                            padding: '8px 14px',
                            fontSize: '0.8rem',
                            fontWeight: 600,
                            cursor: 'pointer',
                          }}
                        >
                          Pause Order
                        </button>
                      )}

                      {order.status === 'PAUSED' && (
                        <button
                          onClick={() => handleTransition(order.id, 'RESUME')}
                          style={{
                            backgroundColor: '#10B981',
                            color: '#FFFFFF',
                            border: 'none',
                            borderRadius: '6px',
                            padding: '8px 14px',
                            fontSize: '0.8rem',
                            fontWeight: 600,
                            cursor: 'pointer',
                          }}
                        >
                          Resume Order
                        </button>
                      )}

                      {!['COMPLETED', 'CANCELLED', 'EXPIRED'].includes(order.status) && (
                        <button
                          onClick={() => handleTransition(order.id, 'CANCEL')}
                          style={{
                            backgroundColor: '#EF4444',
                            color: '#FFFFFF',
                            border: 'none',
                            borderRadius: '6px',
                            padding: '8px 14px',
                            fontSize: '0.8rem',
                            fontWeight: 600,
                            cursor: 'pointer',
                          }}
                        >
                          Cancel Order
                        </button>
                      )}

                      <button
                        onClick={() => setSelectedOrderDetails(order)}
                        style={{
                          backgroundColor: '#1E202B',
                          color: '#D1D5DB',
                          border: '1px solid #272A37',
                          borderRadius: '6px',
                          padding: '8px 14px',
                          fontSize: '0.8rem',
                          fontWeight: 600,
                          cursor: 'pointer',
                        }}
                      >
                        Inspect
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────────────────
          TAB: MY SELL OFFERS
          ───────────────────────────────────────────────────────────────────────── */}
      {activeTab === 'my_offers' && (
        <div style={{ backgroundColor: '#13151C', borderRadius: '12px', border: '1px solid #272A37', padding: '24px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '20px' }}>
            <div>
              <h2 style={{ fontSize: '1.3rem', fontWeight: 800, color: '#FFFFFF', margin: 0 }}>
                My Submitted Sell Offers
              </h2>
              <p style={{ fontSize: '0.85rem', color: '#9CA3AF', margin: '4px 0 0 0' }}>
                Track the status of your offers submitted to buy orders.
              </p>
            </div>
            <button
              onClick={loadMyOffers}
              disabled={myOffersLoading}
              style={{ padding: '6px 14px', backgroundColor: '#1E202B', color: '#D1D5DB', border: '1px solid #374151', borderRadius: '6px', fontSize: '0.8rem', cursor: 'pointer' }}
            >
              {myOffersLoading ? 'Refreshing...' : '↻ Refresh'}
            </button>
          </div>

          {myOffersLoading ? (
            <div style={{ textAlign: 'center', padding: '40px', color: '#FACC15' }}>Loading your sell offers...</div>
          ) : myOffers.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '40px', color: '#9CA3AF', backgroundColor: '#1E202B', borderRadius: '8px' }}>
              <p style={{ margin: '0 0 12px 0' }}>
                You have not submitted any sell offers yet. Browse Marketplace Buy Orders to sell in-game currency or items.
              </p>
              <button
                type="button"
                onClick={() => setActiveTab('marketplace')}
                style={{
                  background: 'none',
                  border: 'none',
                  color: '#FACC15',
                  fontWeight: 700,
                  cursor: 'pointer',
                  fontSize: '0.88rem',
                }}
              >
                Browse Marketplace Buy Orders →
              </button>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {myOffers.map((offer) => {
                const multBig = BigInt(offer.buyOrder?.currency?.unitMultiplier || '1');
                const units = (BigInt(offer.offeredAmountBaseUnits) / multBig).toString();

                return (
                  <div
                    key={offer.id}
                    style={{
                      backgroundColor: '#1E202B',
                      borderRadius: '10px',
                      padding: '16px',
                      border: '1px solid #272A37',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      flexWrap: 'wrap',
                      gap: '16px',
                    }}
                  >
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
                        <span style={{ fontWeight: 800, color: '#FFFFFF', fontSize: '1rem' }}>
                          {offer.offerCode}
                        </span>
                        <span
                          style={{
                            padding: '2px 8px',
                            borderRadius: '4px',
                            fontSize: '0.75rem',
                            fontWeight: 700,
                            backgroundColor:
                              offer.status === 'PENDING'
                                ? 'rgba(250, 204, 21, 0.15)'
                                : offer.status === 'ACCEPTED'
                                ? 'rgba(16, 185, 129, 0.15)'
                                : 'rgba(239, 68, 68, 0.15)',
                            color:
                              offer.status === 'PENDING'
                                ? '#FACC15'
                                : offer.status === 'ACCEPTED'
                                ? '#10B981'
                                : '#EF4444',
                          }}
                        >
                          {offer.status}
                        </span>
                      </div>
                      <div style={{ fontSize: '0.85rem', color: '#D1D5DB' }}>
                        Order: <Link to={`/exchange/orders/${offer.buyOrderId}`} style={{ color: '#FACC15', textDecoration: 'none', fontWeight: 600 }}>{offer.buyOrder?.orderCode || 'View Order'}</Link> • {offer.buyOrder?.game?.name || ''} ({offer.buyOrder?.currency?.name || ''})
                      </div>
                      <div style={{ fontSize: '0.8rem', color: '#9CA3AF', marginTop: '4px' }}>
                        Delivery Method: {offer.deliveryMethod?.name || 'In-Game'} (~{offer.estimatedDeliveryMinutes}m) • Submitted: {new Date(offer.createdAt).toLocaleString()}
                      </div>
                      {offer.rejectionReason && (
                        <div style={{ fontSize: '0.8rem', color: '#EF4444', marginTop: '4px' }}>
                          Rejection Reason: {offer.rejectionReason}
                        </div>
                      )}
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
                      <div style={{ textAlign: 'right' }}>
                        <div style={{ fontSize: '1.2rem', fontWeight: 800, color: '#10B981' }}>
                          {units} {offer.buyOrder?.currency?.unitLabel || 'Units'}
                        </div>
                        <div style={{ fontSize: '0.75rem', color: '#6B7280' }}>
                          Offered Amount
                        </div>
                      </div>

                      {offer.status === 'PENDING' ? (
                        <button
                          onClick={() => handleWithdrawOffer(offer.id)}
                          style={{
                            padding: '8px 14px',
                            backgroundColor: 'rgba(239, 68, 68, 0.15)',
                            color: '#EF4444',
                            border: '1px solid #EF4444',
                            borderRadius: '6px',
                            fontWeight: 600,
                            fontSize: '0.85rem',
                            cursor: 'pointer',
                          }}
                        >
                          Withdraw
                        </button>
                      ) : offer.trade ? (
                        <Link
                          to={`/exchange/trades/${offer.trade.id}`}
                          style={{
                            padding: '8px 16px',
                            backgroundColor: '#8B5CF6',
                            color: '#FFFFFF',
                            borderRadius: '6px',
                            textDecoration: 'none',
                            fontWeight: 700,
                            fontSize: '0.85rem',
                          }}
                        >
                          View Trade →
                        </Link>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────────────────
          TAB: ACTIVE TRADES
          ───────────────────────────────────────────────────────────────────────── */}
      {activeTab === 'active_trades' && (() => {
        const ongoingTrades = myTrades.filter((t) => !TERMINAL_TRADE_STATUSES.has(t.status));
        const displayedTrades = showClosedTrades ? myTrades : ongoingTrades;

        return (
          <div style={{ backgroundColor: '#13151C', borderRadius: '12px', border: '1px solid #272A37', padding: '24px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '20px', flexWrap: 'wrap', gap: '12px' }}>
              <div>
                <h2 style={{ fontSize: '1.3rem', fontWeight: 800, color: '#FFFFFF', margin: 0 }}>
                  Active Trades
                </h2>
                <p style={{ fontSize: '0.85rem', color: '#9CA3AF', margin: '4px 0 0 0' }}>
                  Ongoing buyer &amp; seller P2P trades requiring payment, delivery, or confirmation. Historical settled trades live in{' '}
                  <Link to="/exchange?section=history" style={{ color: '#FACC15', textDecoration: 'none', fontWeight: 600 }}>
                    Transaction History →
                  </Link>
                </p>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  onClick={() => setShowClosedTrades((v) => !v)}
                  style={{
                    padding: '6px 12px',
                    backgroundColor: showClosedTrades ? 'rgba(250, 204, 21, 0.14)' : '#1E202B',
                    color: showClosedTrades ? '#FACC15' : '#D1D5DB',
                    border: '1px solid #374151',
                    borderRadius: '6px',
                    fontSize: '0.8rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  {showClosedTrades ? `Showing All (${myTrades.length})` : `Active Only (${ongoingTrades.length})`}
                </button>
                <button
                  onClick={loadMyTrades}
                  disabled={myTradesLoading}
                  style={{ padding: '6px 14px', backgroundColor: '#1E202B', color: '#D1D5DB', border: '1px solid #374151', borderRadius: '6px', fontSize: '0.8rem', cursor: 'pointer' }}
                >
                  {myTradesLoading ? 'Refreshing...' : '↻ Refresh'}
                </button>
              </div>
            </div>

            {myTradesLoading ? (
              <div style={{ textAlign: 'center', padding: '40px', color: '#FACC15' }}>Loading active trades...</div>
            ) : displayedTrades.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '40px', color: '#9CA3AF', backgroundColor: '#1E202B', borderRadius: '8px' }}>
                <p style={{ margin: '0 0 12px 0' }}>
                  No active trades found right now. Accept an offer on your buy order or submit a sell offer on Marketplace Buy Orders to start trading.
                </p>
                <div style={{ display: 'flex', gap: '14px', justifyContent: 'center', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    onClick={() => setActiveTab('marketplace')}
                    style={{
                      background: 'none',
                      border: 'none',
                      color: '#FACC15',
                      fontWeight: 700,
                      cursor: 'pointer',
                      fontSize: '0.88rem',
                    }}
                  >
                    Browse Marketplace Buy Orders →
                  </button>
                  <Link
                    to="/exchange?section=history"
                    style={{ color: '#38BDF8', fontWeight: 600, textDecoration: 'none', fontSize: '0.88rem' }}
                  >
                    View Transaction History →
                  </Link>
                </div>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                {displayedTrades.map((t) => {
                  const multBig = BigInt(t.unitMultiplierSnapshot || '1');
                  const units = (BigInt(t.quantityBaseUnits) / multBig).toString();
                  const totalUsd = (t.grossValueCents / 100).toFixed(2);

                  return (
                    <div
                      key={t.id}
                      style={{
                        backgroundColor: '#1E202B',
                        borderRadius: '10px',
                        padding: '16px',
                        border: '1px solid #272A37',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        flexWrap: 'wrap',
                        gap: '16px',
                      }}
                    >
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
                          <span style={{ fontWeight: 800, color: '#FFFFFF', fontSize: '1rem' }}>
                            {t.tradeCode}
                          </span>
                          <span
                            style={{
                              padding: '2px 8px',
                              borderRadius: '4px',
                              fontSize: '0.75rem',
                              fontWeight: 700,
                              backgroundColor:
                                t.status === 'AWAITING_PAYMENT'
                                  ? 'rgba(250, 204, 21, 0.15)'
                                  : t.status === 'COMPLETED'
                                  ? 'rgba(16, 185, 129, 0.15)'
                                  : 'rgba(239, 68, 68, 0.15)',
                              color:
                                t.status === 'AWAITING_PAYMENT'
                                  ? '#FACC15'
                                  : t.status === 'COMPLETED'
                                  ? '#10B981'
                                  : '#EF4444',
                            }}
                          >
                            {t.status}
                          </span>
                        </div>
                        <div style={{ fontSize: '0.85rem', color: '#D1D5DB' }}>
                          {t.game?.name} • {t.currency?.name} ({units} {t.unitLabelSnapshot}s)
                        </div>
                        <div style={{ fontSize: '0.75rem', color: '#6B7280', marginTop: '4px' }}>
                          Order: {t.buyOrder?.orderCode || ''} • Created: {new Date(t.createdAt).toLocaleString()}
                        </div>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
                        <div style={{ textAlign: 'right' }}>
                          <div style={{ fontSize: '1.2rem', fontWeight: 800, color: '#10B981' }}>
                            ${totalUsd}
                          </div>
                          <div style={{ fontSize: '0.75rem', color: '#6B7280' }}>
                            Gross Total
                          </div>
                        </div>

                        <Link
                          to={`/exchange/trades/${t.id}`}
                          style={{
                            padding: '8px 16px',
                            backgroundColor: '#FACC15',
                            color: '#000000',
                            borderRadius: '6px',
                            textDecoration: 'none',
                            fontWeight: 700,
                            fontSize: '0.85rem',
                          }}
                        >
                          Trade Details →
                        </Link>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );
      })()}

      {/* ─────────────────────────────────────────────────────────────────────────
          ORDER DETAILS MODAL (WITH PRICING CALCULATOR PREVIEW)
          ───────────────────────────────────────────────────────────────────────── */}
      {selectedOrderDetails && (
        <div
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: 'rgba(0, 0, 0, 0.8)',
            backdropFilter: 'blur(4px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 9999,
            padding: '16px',
          }}
        >
          <div
            style={{
              backgroundColor: '#13151C',
              border: '1px solid #272A37',
              borderRadius: '14px',
              maxWidth: '620px',
              width: '100%',
              padding: '24px',
              maxHeight: '90vh',
              overflowY: 'auto',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '18px' }}>
              <div>
                <span style={{ fontSize: '0.75rem', color: '#9CA3AF', fontFamily: 'monospace' }}>
                  {selectedOrderDetails.orderCode}
                </span>
                <h2 style={{ margin: '2px 0 0 0', fontSize: '1.35rem', color: '#FFFFFF' }}>
                  {selectedOrderDetails.game.name} — {selectedOrderDetails.currency.name}
                </h2>
              </div>
              <button
                onClick={() => setSelectedOrderDetails(null)}
                style={{
                  background: 'none',
                  border: 'none',
                  color: '#9CA3AF',
                  fontSize: '1.4rem',
                  cursor: 'pointer',
                }}
              >
                ✕
              </button>
            </div>

            {/* Price & Summary */}
            <div
              style={{
                backgroundColor: '#1E202B',
                border: '1px solid #272A37',
                borderRadius: '8px',
                padding: '16px',
                marginBottom: '18px',
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                gap: '12px',
              }}
            >
              <div>
                <div style={{ fontSize: '0.75rem', color: '#9CA3AF' }}>UNIT PRICE</div>
                <div style={{ fontSize: '1.4rem', fontWeight: 700, color: '#10B981' }}>
                  ${selectedOrderDetails.pricePerUnitUsd}
                </div>
                <div style={{ fontSize: '0.75rem', color: '#6B7280' }}>per {selectedOrderDetails.currency.unitLabel}</div>
              </div>

              <div>
                <div style={{ fontSize: '0.75rem', color: '#9CA3AF' }}>STATUS</div>
                <div style={{ fontSize: '1rem', fontWeight: 600, color: '#FFFFFF', marginTop: '4px' }}>
                  {selectedOrderDetails.status}
                </div>
                {selectedOrderDetails.region && (
                  <div style={{ fontSize: '0.75rem', color: '#60A5FA', marginTop: '2px' }}>
                    Region: {selectedOrderDetails.region.name}
                  </div>
                )}
              </div>
            </div>

            {/* Buyer Instructions */}
            {selectedOrderDetails.instructions && (
              <div style={{ marginBottom: '18px' }}>
                <div style={{ fontSize: '0.8rem', color: '#9CA3AF', fontWeight: 600, marginBottom: '6px' }}>
                  BUYER INSTRUCTIONS
                </div>
                <div
                  style={{
                    backgroundColor: '#1E202B',
                    border: '1px solid #272A37',
                    borderRadius: '6px',
                    padding: '12px',
                    fontSize: '0.85rem',
                    color: '#D1D5DB',
                    lineHeight: 1.5,
                  }}
                >
                  {selectedOrderDetails.instructions}
                </div>
              </div>
            )}

            {/* Fee Preview Breakdown */}
            {selectedOrderDetails.pricingPreview && (
              <div
                style={{
                  backgroundColor: 'rgba(139, 92, 246, 0.08)',
                  border: '1px solid rgba(139, 92, 246, 0.25)',
                  borderRadius: '8px',
                  padding: '14px',
                  marginBottom: '18px',
                  fontSize: '0.8rem',
                }}
              >
                <div style={{ fontWeight: 700, color: '#A78BFA', marginBottom: '8px' }}>
                  FEE CALCULATION SIMULATOR (FOR MIN TRADE UNIT)
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
                  <span style={{ color: '#9CA3AF' }}>Gross Trade Value:</span>
                  <span style={{ color: '#FFFFFF', fontWeight: 600 }}>${selectedOrderDetails.pricingPreview.grossUsd}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
                  <span style={{ color: '#9CA3AF' }}>
                    Seller Platform Fee ({selectedOrderDetails.pricingPreview.sellerCommissionBps / 100}%):
                  </span>
                  <span style={{ color: '#EF4444' }}>-${selectedOrderDetails.pricingPreview.sellerFeeUsd}</span>
                </div>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    paddingTop: '6px',
                    borderTop: '1px solid rgba(139, 92, 246, 0.2)',
                    fontWeight: 700,
                  }}
                >
                  <span style={{ color: '#FFFFFF' }}>Net Seller Payout:</span>
                  <span style={{ color: '#10B981' }}>${selectedOrderDetails.pricingPreview.netSellerUsd}</span>
                </div>
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button
                onClick={() => setSelectedOrderDetails(null)}
                style={{
                  backgroundColor: '#1E202B',
                  color: '#FFFFFF',
                  border: '1px solid #272A37',
                  borderRadius: '6px',
                  padding: '9px 18px',
                  cursor: 'pointer',
                  fontWeight: 600,
                }}
              >
                Close
              </button>

              <button
                onClick={() => {
                  const orderId = selectedOrderDetails.id;
                  setSelectedOrderDetails(null);
                  navigate(`/exchange/orders/${orderId}`);
                }}
                style={{
                  backgroundColor: '#FACC15',
                  color: '#09090B',
                  border: 'none',
                  borderRadius: '6px',
                  padding: '9px 18px',
                  cursor: 'pointer',
                  fontWeight: 700,
                }}
              >
                Open Order Page &amp; Sell →
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────────────────
          CREATE BUY ORDER MODAL
          ───────────────────────────────────────────────────────────────────────── */}
      {isCreateModalOpen && (
        <CreateBuyOrderModal
          catalogGames={catalogGames}
          catalogCurrencies={catalogCurrencies}
          catalogRegions={catalogRegions}
          catalogDeliveryMethods={catalogDeliveryMethods}
          onClose={() => setIsCreateModalOpen(false)}
          onCreated={async (newOrder) => {
            setIsCreateModalOpen(false);
            setActiveTab('my_orders');
            setFeedbackMessage({
              type: 'success',
              text: `Order ${newOrder.orderCode} successfully created!`,
            });
            await Promise.all([loadMarketplaceOrders(), loadMyOrders()]);
          }}
        />
      )}

      {/* ─────────────────────────────────────────────────────────────────────────
          EXCHANGER KYC APPLICATION MODAL
          ───────────────────────────────────────────────────────────────────────── */}
      {isKycModalOpen && (
        <div
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: 'rgba(0, 0, 0, 0.8)',
            backdropFilter: 'blur(4px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 9999,
            padding: '16px',
          }}
        >
          <div
            style={{
              backgroundColor: '#13151C',
              border: '1px solid #272A37',
              borderRadius: '14px',
              maxWidth: '540px',
              width: '100%',
              padding: '24px',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <h2 style={{ margin: 0, fontSize: '1.25rem', color: '#FFFFFF' }}>🛡️ Apply for Exchanger Role</h2>
              <button
                onClick={() => setIsKycModalOpen(false)}
                style={{ background: 'none', border: 'none', color: '#9CA3AF', fontSize: '1.4rem', cursor: 'pointer' }}
              >
                ✕
              </button>
            </div>

            <p style={{ fontSize: '0.85rem', color: '#9CA3AF', lineHeight: 1.5, marginBottom: '18px' }}>
              Exchangers have verified purchasing authority to publish live buy orders on the G4X Exchange Marketplace.
              Please submit your trader verification details below for review by our compliance team.
            </p>

            <form onSubmit={handleSubmitKyc}>
              <div style={{ marginBottom: '16px' }}>
                <label style={{ display: 'block', fontSize: '0.8rem', color: '#9CA3AF', marginBottom: '6px', fontWeight: 600 }}>
                  Application Notes &amp; Trading Experience
                </label>
                <textarea
                  rows={4}
                  required
                  placeholder="Provide your trading background, expected volume, preferred games, and any community references..."
                  value={kycNotes}
                  onChange={(e) => setKycNotes(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '10px',
                    backgroundColor: '#1E202B',
                    border: '1px solid #272A37',
                    borderRadius: '6px',
                    color: '#FFFFFF',
                    fontSize: '0.85rem',
                    boxSizing: 'border-box',
                  }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
                <button
                  type="button"
                  onClick={() => setIsKycModalOpen(false)}
                  style={{
                    backgroundColor: '#1E202B',
                    color: '#FFFFFF',
                    border: '1px solid #272A37',
                    borderRadius: '6px',
                    padding: '9px 18px',
                    cursor: 'pointer',
                    fontWeight: 600,
                  }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={kycSubmitting}
                  style={{
                    backgroundColor: '#8B5CF6',
                    color: '#FFFFFF',
                    border: 'none',
                    borderRadius: '6px',
                    padding: '9px 20px',
                    cursor: 'pointer',
                    fontWeight: 700,
                  }}
                >
                  {kycSubmitting ? 'Submitting...' : 'Submit Application'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

// ─────────────────────────────────────────────────────────────────────────────
// CREATE BUY ORDER STUDIO MODAL COMPONENT
// ─────────────────────────────────────────────────────────────────────────────

interface CreateBuyOrderModalProps {
  catalogGames: ExchangeGameItem[];
  catalogCurrencies: ExchangeCurrencyItem[];
  catalogRegions: ExchangeRegionItem[];
  catalogDeliveryMethods: ExchangeDeliveryMethodItem[];
  onClose: () => void;
  onCreated: (order: ExchangeBuyOrderItem) => void;
}

const CreateBuyOrderModal: React.FC<CreateBuyOrderModalProps> = ({
  catalogGames,
  catalogCurrencies,
  catalogRegions,
  catalogDeliveryMethods,
  onClose,
  onCreated,
}) => {
  const [gameId, setGameId] = useState(catalogGames[0]?.id || '');
  const [currencyId, setCurrencyId] = useState('');
  const [regionId, setRegionId] = useState('');
  const [pricePerUnitUsd, setPricePerUnitUsd] = useState('1.00');
  const [minTradeUnits, setMinTradeUnits] = useState('1');
  const [maxTradeUnits, setMaxTradeUnits] = useState('100');
  const [totalCapacityUnits, setTotalCapacityUnits] = useState('1000');
  const [selectedDeliveryMethods, setSelectedDeliveryMethods] = useState<string[]>([]);
  const [instructions, setInstructions] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Auto-select currency when game changes
  const availableCurrencies = useMemo(() => {
    return catalogCurrencies.filter((c) => c.gameId === gameId);
  }, [catalogCurrencies, gameId]);

  useEffect(() => {
    if (availableCurrencies.length > 0 && !availableCurrencies.find((c) => c.id === currencyId)) {
      setCurrencyId(availableCurrencies[0].id);
    }
  }, [availableCurrencies, currencyId]);

  // Selected Currency Item
  const activeCurrency = useMemo(() => {
    return catalogCurrencies.find((c) => c.id === currencyId);
  }, [catalogCurrencies, currencyId]);

  // Regions for selected game
  const availableRegions = useMemo(() => {
    return catalogRegions.filter((r) => !r.gameId || r.gameId === gameId);
  }, [catalogRegions, gameId]);

  // Delivery methods available
  useEffect(() => {
    if (catalogDeliveryMethods.length > 0 && selectedDeliveryMethods.length === 0) {
      setSelectedDeliveryMethods([catalogDeliveryMethods[0].id]);
    }
  }, [catalogDeliveryMethods, selectedDeliveryMethods.length]);

  const toggleDeliveryMethod = (id: string) => {
    setSelectedDeliveryMethods((prev) =>
      prev.includes(id) ? prev.filter((m) => m !== id) : [...prev, id]
    );
  };

  const handleCreate = async (publishImmediately: boolean) => {
    setErrorMsg('');
    if (!gameId || !currencyId) {
      setErrorMsg('Please select a game and currency');
      return;
    }
    if (selectedDeliveryMethods.length === 0) {
      setErrorMsg('Please select at least one accepted delivery method');
      return;
    }

    const priceCents = Math.round(parseFloat(pricePerUnitUsd) * 100);
    if (isNaN(priceCents) || priceCents <= 0) {
      setErrorMsg('Price per unit must be greater than $0.00');
      return;
    }

    const multiplier = BigInt(activeCurrency?.unitMultiplier || '1');
    const minUnitsNum = BigInt(minTradeUnits || '1');
    const maxUnitsNum = BigInt(maxTradeUnits || '1');
    const totalUnitsNum = BigInt(totalCapacityUnits || '1');

    if (minUnitsNum > maxUnitsNum) {
      setErrorMsg('Min trade units cannot exceed Max trade units');
      return;
    }
    if (totalUnitsNum < minUnitsNum) {
      setErrorMsg('Total capacity cannot be less than Min trade units');
      return;
    }

    const minBaseUnits = (minUnitsNum * multiplier).toString();
    const maxBaseUnits = (maxUnitsNum * multiplier).toString();
    const totalBaseUnits = (totalUnitsNum * multiplier).toString();

    setSubmitting(true);
    try {
      const payload: CreateBuyOrderPayload = {
        gameId,
        currencyId,
        regionId: regionId || null,
        pricePerUnitCents: priceCents,
        minTradeBaseUnits: minBaseUnits,
        maxTradeBaseUnits: maxBaseUnits,
        totalCapacityBaseUnits: totalBaseUnits,
        acceptedDeliveryMethodIds: selectedDeliveryMethods,
        instructions: instructions.trim() || undefined,
        publishImmediately,
      };

      const res = await createBuyOrder(payload);
      onCreated(res.order);
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to create buy order');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: 'rgba(0, 0, 0, 0.85)',
        backdropFilter: 'blur(5px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 9999,
        padding: '16px',
      }}
    >
      <div
        style={{
          backgroundColor: '#13151C',
          border: '1px solid #272A37',
          borderRadius: '14px',
          maxWidth: '680px',
          width: '100%',
          padding: '26px',
          maxHeight: '92vh',
          overflowY: 'auto',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
          <div>
            <span style={{ fontSize: '0.75rem', color: '#FACC15', fontWeight: 700, letterSpacing: '0.05em' }}>
              EXCHANGER STUDIO
            </span>
            <h2 style={{ margin: '2px 0 0 0', fontSize: '1.4rem', color: '#FFFFFF' }}>Create New Buy Order</h2>
          </div>
          <button
            onClick={onClose}
            style={{ background: 'none', border: 'none', color: '#9CA3AF', fontSize: '1.4rem', cursor: 'pointer' }}
          >
            ✕
          </button>
        </div>

        {errorMsg && (
          <div
            style={{
              backgroundColor: 'rgba(239, 68, 68, 0.15)',
              border: '1px solid #EF4444',
              color: '#FCA5A5',
              padding: '10px 14px',
              borderRadius: '6px',
              fontSize: '0.85rem',
              marginBottom: '16px',
            }}
          >
            ⚠️ {errorMsg}
          </div>
        )}

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px', marginBottom: '14px' }}>
          {/* Game Selection */}
          <div>
            <label style={{ display: 'block', fontSize: '0.8rem', color: '#9CA3AF', marginBottom: '6px', fontWeight: 600 }}>
              Game
            </label>
            <select
              value={gameId}
              onChange={(e) => setGameId(e.target.value)}
              style={{
                width: '100%',
                padding: '10px',
                backgroundColor: '#1E202B',
                border: '1px solid #272A37',
                borderRadius: '6px',
                color: '#FFFFFF',
                fontSize: '0.85rem',
              }}
            >
              {catalogGames.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>
          </div>

          {/* Currency Selection */}
          <div>
            <label style={{ display: 'block', fontSize: '0.8rem', color: '#9CA3AF', marginBottom: '6px', fontWeight: 600 }}>
              Currency / Item
            </label>
            <select
              value={currencyId}
              onChange={(e) => setCurrencyId(e.target.value)}
              style={{
                width: '100%',
                padding: '10px',
                backgroundColor: '#1E202B',
                border: '1px solid #272A37',
                borderRadius: '6px',
                color: '#FFFFFF',
                fontSize: '0.85rem',
              }}
            >
              {availableCurrencies.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.unitLabel})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px', marginBottom: '14px' }}>
          {/* Region Selection */}
          <div>
            <label style={{ display: 'block', fontSize: '0.8rem', color: '#9CA3AF', marginBottom: '6px', fontWeight: 600 }}>
              Region / Server (Optional)
            </label>
            <select
              value={regionId}
              onChange={(e) => setRegionId(e.target.value)}
              style={{
                width: '100%',
                padding: '10px',
                backgroundColor: '#1E202B',
                border: '1px solid #272A37',
                borderRadius: '6px',
                color: '#FFFFFF',
                fontSize: '0.85rem',
              }}
            >
              <option value="">All Regions / Global</option>
              {availableRegions.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name} ({r.code})
                </option>
              ))}
            </select>
          </div>

          {/* Unit Price in USD */}
          <div>
            <label style={{ display: 'block', fontSize: '0.8rem', color: '#9CA3AF', marginBottom: '6px', fontWeight: 600 }}>
              Buying Price (USD per {activeCurrency?.unitLabel || 'Unit'})
            </label>
            <div style={{ position: 'relative' }}>
              <span style={{ position: 'absolute', left: '12px', top: '10px', color: '#9CA3AF', fontSize: '0.9rem' }}>$</span>
              <input
                type="number"
                step="0.01"
                min="0.01"
                required
                value={pricePerUnitUsd}
                onChange={(e) => setPricePerUnitUsd(e.target.value)}
                style={{
                  width: '100%',
                  padding: '10px 10px 10px 28px',
                  backgroundColor: '#1E202B',
                  border: '1px solid #272A37',
                  borderRadius: '6px',
                  color: '#FFFFFF',
                  fontSize: '0.85rem',
                  boxSizing: 'border-box',
                }}
              />
            </div>
          </div>
        </div>

        {/* Quantities in Trade Units */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '12px', marginBottom: '16px' }}>
          <div>
            <label style={{ display: 'block', fontSize: '0.75rem', color: '#9CA3AF', marginBottom: '6px', fontWeight: 600 }}>
              Min Trade ({activeCurrency?.unitLabel || 'Units'})
            </label>
            <input
              type="number"
              min="1"
              required
              value={minTradeUnits}
              onChange={(e) => setMinTradeUnits(e.target.value)}
              style={{
                width: '100%',
                padding: '9px',
                backgroundColor: '#1E202B',
                border: '1px solid #272A37',
                borderRadius: '6px',
                color: '#FFFFFF',
                fontSize: '0.85rem',
                boxSizing: 'border-box',
              }}
            />
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '0.75rem', color: '#9CA3AF', marginBottom: '6px', fontWeight: 600 }}>
              Max Trade ({activeCurrency?.unitLabel || 'Units'})
            </label>
            <input
              type="number"
              min="1"
              required
              value={maxTradeUnits}
              onChange={(e) => setMaxTradeUnits(e.target.value)}
              style={{
                width: '100%',
                padding: '9px',
                backgroundColor: '#1E202B',
                border: '1px solid #272A37',
                borderRadius: '6px',
                color: '#FFFFFF',
                fontSize: '0.85rem',
                boxSizing: 'border-box',
              }}
            />
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '0.75rem', color: '#9CA3AF', marginBottom: '6px', fontWeight: 600 }}>
              Total Capacity ({activeCurrency?.unitLabel || 'Units'})
            </label>
            <input
              type="number"
              min="1"
              required
              value={totalCapacityUnits}
              onChange={(e) => setTotalCapacityUnits(e.target.value)}
              style={{
                width: '100%',
                padding: '9px',
                backgroundColor: '#1E202B',
                border: '1px solid #272A37',
                borderRadius: '6px',
                color: '#FFFFFF',
                fontSize: '0.85rem',
                boxSizing: 'border-box',
              }}
            />
          </div>
        </div>

        {/* Accepted Delivery Methods */}
        <div style={{ marginBottom: '16px' }}>
          <label style={{ display: 'block', fontSize: '0.8rem', color: '#9CA3AF', marginBottom: '8px', fontWeight: 600 }}>
            Accepted Delivery Methods
          </label>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
            {catalogDeliveryMethods.map((m) => {
              const isChecked = selectedDeliveryMethods.includes(m.id);
              return (
                <button
                  type="button"
                  key={m.id}
                  onClick={() => toggleDeliveryMethod(m.id)}
                  style={{
                    backgroundColor: isChecked ? 'rgba(250, 204, 21, 0.15)' : '#1E202B',
                    color: isChecked ? '#FACC15' : '#9CA3AF',
                    border: `1px solid ${isChecked ? '#FACC15' : '#272A37'}`,
                    padding: '6px 14px',
                    borderRadius: '6px',
                    fontSize: '0.8rem',
                    cursor: 'pointer',
                    fontWeight: 500,
                  }}
                >
                  {isChecked ? '✓ ' : '+ '} {m.name}
                </button>
              );
            })}
          </div>
        </div>

        {/* Trade Instructions */}
        <div style={{ marginBottom: '20px' }}>
          <label style={{ display: 'block', fontSize: '0.8rem', color: '#9CA3AF', marginBottom: '6px', fontWeight: 600 }}>
            Trade Instructions (Optional)
          </label>
          <textarea
            rows={2}
            placeholder="e.g. In-game mail to character 'Aethelgard', or meet in Orgrimmar bank..."
            value={instructions}
            onChange={(e) => setInstructions(e.target.value)}
            style={{
              width: '100%',
              padding: '10px',
              backgroundColor: '#1E202B',
              border: '1px solid #272A37',
              borderRadius: '6px',
              color: '#FFFFFF',
              fontSize: '0.85rem',
              boxSizing: 'border-box',
            }}
          />
        </div>

        {/* Buttons */}
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
          <button
            type="button"
            onClick={onClose}
            style={{
              backgroundColor: '#1E202B',
              color: '#FFFFFF',
              border: '1px solid #272A37',
              borderRadius: '6px',
              padding: '10px 18px',
              cursor: 'pointer',
              fontWeight: 600,
            }}
          >
            Cancel
          </button>

          <button
            type="button"
            disabled={submitting}
            onClick={() => handleCreate(false)}
            style={{
              backgroundColor: '#374151',
              color: '#FFFFFF',
              border: 'none',
              borderRadius: '6px',
              padding: '10px 18px',
              cursor: 'pointer',
              fontWeight: 600,
            }}
          >
            Save Draft
          </button>

          <button
            type="button"
            disabled={submitting}
            onClick={() => handleCreate(true)}
            style={{
              backgroundColor: '#FACC15',
              color: '#09090B',
              border: 'none',
              borderRadius: '6px',
              padding: '10px 22px',
              cursor: 'pointer',
              fontWeight: 700,
            }}
          >
            {submitting ? 'Creating...' : 'Publish Live'}
          </button>
        </div>
      </div>
    </div>
  );
};
