import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { ShieldCheck, Layers, Gamepad2 } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import {
  fetchDashboardOverview,
  fetchEarningsChart,
  fetchWalletTransactions,
} from '../services/dashboard';
import {
  DashboardOverviewResponse,
  EarningsOverviewChartData,
  DashboardTransaction,
  ActiveOrder,
  KpiCardData,
  RecentActivityItem,
} from '../types/dashboard';
import {
  IdentityRequestTracker,
  createIdentityScoped,
  readIdentityScoped,
  IdentityScopedValue,
} from '../utils/userStateGuard';
import { formatUsdDisplay } from '../utils/financialAmountUtils';
import { WelcomeHero } from '../components/dashboard/WelcomeHero';
import { KpiCard } from '../components/dashboard/KpiCard';
import { EarningsOverviewSection } from '../components/dashboard/EarningsOverviewSection';
import { ActiveOrdersSection } from '../components/dashboard/ActiveOrdersSection';
import { OrderEarningsBreakdown } from '../components/dashboard/OrderEarningsBreakdown';
import { OrderHistorySection } from '../components/dashboard/OrderHistorySection';
import { RecentActivitySection } from '../components/dashboard/RecentActivitySection';
import { PromotionalCard } from '../components/dashboard/PromotionalCard';
import { OrderDetailsModal } from '../components/dashboard/OrderDetailsModal';
import { RewardsModal } from '../components/dashboard/RewardsModal';
import { QuickWithdrawModal } from '../components/dashboard/QuickWithdrawModal';
import { LoadingState } from '../components/ui/LoadingState';
import { ErrorState } from '../components/ui/ErrorState';

function formatOrderStatus(raw: string): { label: string; color: string } {
  const s = (raw || '').trim().toLowerCase();
  if (!s) return { label: 'Unknown', color: '#71717A' };
  if (s === 'in_progress' || s === 'in progress') {
    return { label: 'In Progress', color: '#36C98F' };
  }
  if (s === 'pending_review' || s === 'pending review' || s === 'awaiting_review' || s === 'review') {
    return { label: 'Pending Review', color: '#F5B942' };
  }
  if (s === 'completed' || s === 'done') {
    return { label: 'Completed', color: '#A78BFA' };
  }
  if (s === 'assigned' || s === 'claimed') {
    return { label: 'Assigned', color: '#38BDF8' };
  }
  // Preserve unrecognized status verbatim instead of masking as Assigned
  return {
    label: raw.trim().replace(/_/g, ' '),
    color: '#A1A1AA',
  };
}

function classifyTransactionActivity(tx: DashboardTransaction): RecentActivityItem {
  const entryUpper = (tx.entryType || '').toUpperCase();
  const isCredit = tx.direction === 'CREDIT';

  let type: RecentActivityItem['type'] = 'system_alert';
  let status: RecentActivityItem['status'] = isCredit ? 'success' : 'info';
  let statusColor = isCredit ? '#36C98F' : '#A78BFA';

  if (entryUpper.includes('WITHDRAWAL')) {
    type = 'withdrawal_pending';
    status = entryUpper.includes('CANCEL') || entryUpper.includes('REVERS') ? 'info' : 'warning';
    statusColor = status === 'warning' ? '#F5B942' : '#38BDF8';
  } else if (entryUpper.includes('ESCROW_RELEASE') || entryUpper.includes('COMMISSION')) {
    type = 'order_completed';
    status = 'success';
    statusColor = '#36C98F';
  } else if (entryUpper.includes('ORDER') || entryUpper.includes('PAYOUT')) {
    type = 'order_payment';
    status = isCredit ? 'success' : 'warning';
    statusColor = isCredit ? '#36C98F' : '#F5B942';
  } else if (entryUpper.includes('DEPOSIT') || entryUpper.includes('FUND') || entryUpper.includes('IRT')) {
    type = 'order_payment';
    status = 'info';
    statusColor = '#38BDF8';
  } else if (entryUpper.includes('FREEZE') || entryUpper.includes('DISPUTE') || entryUpper.includes('HOLD')) {
    type = 'system_alert';
    status = 'warning';
    statusColor = '#F5B942';
  }

  return {
    id: tx.id,
    type,
    title: tx.entryType ? tx.entryType.replace(/_/g, ' ') : 'Ledger Entry',
    description: tx.description || tx.entryRef,
    timestamp: new Date(tx.createdAt).toLocaleDateString(),
    amount: `${isCredit ? '+' : '-'}${tx.amountUsd}`,
    status,
    statusColor,
  };
}

export const DashboardPage: React.FC = () => {
  const navigate = useNavigate();
  const { user, status } = useAuth();
  const currentUserId = status === 'authenticated' ? user?.discordId ?? null : null;

  const trackerRef = useRef<IdentityRequestTracker>(new IdentityRequestTracker());
  if (trackerRef.current.getActiveUser() !== currentUserId) {
    trackerRef.current.setActiveUser(currentUserId);
  }

  const [scopedOverview, setScopedOverview] = useState<IdentityScopedValue<DashboardOverviewResponse | null>>(() =>
    createIdentityScoped(null, null)
  );
  const [scopedChart, setScopedChart] = useState<IdentityScopedValue<EarningsOverviewChartData | null>>(() =>
    createIdentityScoped(null, null)
  );
  const [scopedTransactions, setScopedTransactions] = useState<IdentityScopedValue<DashboardTransaction[]>>(() =>
    createIdentityScoped(null, [])
  );

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [txError, setTxError] = useState<string | null>(null);

  const [selectedOrder, setSelectedOrder] = useState<ActiveOrder | null>(null);
  const [rewardsOpen, setRewardsOpen] = useState(false);
  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const [notificationMsg, setNotificationMsg] = useState<string | null>(null);
  const notifyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Synchronous identity-scoped read prevents previous-user flash before effects run
  const overview = readIdentityScoped(scopedOverview, currentUserId, null);
  const chartData = readIdentityScoped(scopedChart, currentUserId, null);
  const transactions = readIdentityScoped(scopedTransactions, currentUserId, []);

  // Reset user-scoped modals/feedback immediately on account switch or logout
  useEffect(() => {
    setSelectedOrder(null);
    setRewardsOpen(false);
    setWithdrawOpen(false);
    setNotificationMsg(null);
    setError(null);
    setTxError(null);
    if (notifyTimerRef.current) {
      clearTimeout(notifyTimerRef.current);
      notifyTimerRef.current = null;
    }
    if (!currentUserId) {
      setScopedOverview(createIdentityScoped(null, null));
      setScopedChart(createIdentityScoped(null, null));
      setScopedTransactions(createIdentityScoped(null, []));
      setLoading(false);
    }
  }, [currentUserId]);

  const loadDashboard = useCallback(async () => {
    if (!currentUserId) {
      setLoading(false);
      return;
    }
    const ovReq = trackerRef.current.begin('overview', currentUserId);
    const txReq = trackerRef.current.begin('transactions', currentUserId);

    setLoading(true);
    setError(null);
    setTxError(null);

    const overviewPromise = fetchDashboardOverview({ signal: ovReq.signal })
      .then((ovRes) => {
        if (!trackerRef.current.isCurrent('overview', ovReq.generation, ovReq.expectedUserId)) {
          return;
        }
        setScopedOverview(createIdentityScoped(ovReq.expectedUserId, ovRes));
        setScopedChart(createIdentityScoped(ovReq.expectedUserId, ovRes.earningsChart || null));
      })
      .catch((err: unknown) => {
        if (
          (err instanceof Error && err.name === 'AbortError') ||
          !trackerRef.current.isCurrent('overview', ovReq.generation, ovReq.expectedUserId)
        ) {
          return;
        }
        setScopedOverview(createIdentityScoped(ovReq.expectedUserId, null));
        setScopedChart(createIdentityScoped(ovReq.expectedUserId, null));
        setError(err instanceof Error ? err.message : 'Failed to load dashboard overview.');
      })
      .finally(() => {
        if (trackerRef.current.isCurrent('overview', ovReq.generation, ovReq.expectedUserId)) {
          setLoading(false);
        }
      });

    const txPromise = fetchWalletTransactions({ page: 1, limit: 6, signal: txReq.signal })
      .then((txRes) => {
        if (!trackerRef.current.isCurrent('transactions', txReq.generation, txReq.expectedUserId)) {
          return;
        }
        setScopedTransactions(
          createIdentityScoped(
            txReq.expectedUserId,
            Array.isArray(txRes.transactions) ? txRes.transactions : []
          )
        );
      })
      .catch((err: unknown) => {
        if (
          (err instanceof Error && err.name === 'AbortError') ||
          !trackerRef.current.isCurrent('transactions', txReq.generation, txReq.expectedUserId)
        ) {
          return;
        }
        setScopedTransactions(createIdentityScoped(txReq.expectedUserId, []));
        setTxError(err instanceof Error ? err.message : 'Unable to load recent activity.');
      });

    await Promise.all([overviewPromise, txPromise]);
  }, [currentUserId]);

  useEffect(() => {
    if (status === 'authenticated' && currentUserId) {
      void loadDashboard();
    }
    return () => {
      trackerRef.current.invalidateAll();
    };
  }, [status, currentUserId, loadDashboard]);

  const handleRangeChange = async (range: '7d' | '30d' | '90d' | 'all') => {
    if (!currentUserId) return;
    const req = trackerRef.current.begin('chart', currentUserId);
    try {
      const res = await fetchEarningsChart(range, { signal: req.signal });
      if (!trackerRef.current.isCurrent('chart', req.generation, req.expectedUserId)) {
        return;
      }
      if (res) {
        setScopedChart(createIdentityScoped(req.expectedUserId, res));
      }
    } catch {
      // Obsolete or aborted range fetch never overwrites newer chart state
    }
  };

  const kpiCards: KpiCardData[] = useMemo(() => {
    const w = overview?.wallet;
    const activeCount = overview?.counts?.activeOrdersCount ?? 0;
    return [
      {
        id: 'kpi_available_balance',
        title: 'Available Balance',
        amount: formatUsdDisplay(w?.availableUsd),
        amountCents: w?.availableCents || 0,
        statusText: 'Available',
        description: 'Ready for withdrawal',
        accentColor: '#D6A600',
        iconName: 'wallet',
      },
      {
        id: 'kpi_active_orders',
        title: 'Active Orders',
        amount: String(activeCount),
        amountCents: activeCount,
        description: 'Currently running',
        accentColor: '#36C98F',
        iconName: 'gamepad',
      },
      {
        id: 'kpi_pending_withdrawals',
        title: 'Pending Withdrawals',
        amount: formatUsdDisplay(w?.pendingWithdrawalsUsd),
        amountCents: w?.pendingWithdrawalsCents || 0,
        description: 'Processing',
        accentColor: '#F5B942',
        iconName: 'clock',
      },
      {
        id: 'kpi_total_earnings',
        title: 'Total Earnings',
        amount: formatUsdDisplay(w?.totalEarningsUsd || w?.lifetimeEarnedUsd),
        amountCents: w?.totalEarningsCents || w?.lifetimeEarnedCents || 0,
        description: 'Lifetime earnings',
        accentColor: '#A78BFA',
        iconName: 'trending-up',
      },
    ];
  }, [overview]);

  const activeOrders: ActiveOrder[] = useMemo(() => {
    return (overview?.activeOrders || []).map((o) => {
      const st = formatOrderStatus(o.status);
      const pct =
        o.runsCount > 0
          ? Math.min(100, Math.max(0, Math.round((o.completedRunsCount / o.runsCount) * 100)))
          : null;
      return {
        id: o.id,
        orderRef: o.orderRef,
        game: o.gameDisplayName,
        gameSlug: o.gameSlug || 'unknown',
        serviceTitle: o.serviceDisplayName,
        status: st.label,
        statusColor: st.color,
        remainingTime: o.runsCount > 0 ? `${o.completedRunsCount}/${o.runsCount} runs` : 'Active',
        earnings: o.payoutUsd,
        earningsCents: o.payoutCents,
        role: o.assignmentRole || o.userRelation,
        discordChannel: o.channelUrl || `#order-${o.orderRef.toLowerCase()}`,
        discordUrl: o.channelUrl && o.channelUrl.startsWith('http') ? o.channelUrl : 'https://discord.com',
        customerName: o.userRelation,
        notes: `${o.gameDisplayName} — ${o.serviceDisplayName} (${o.orderMode})`,
        progressPercentage: pct,
        createdAt: o.createdAt,
      };
    });
  }, [overview]);

  const recentActivities: RecentActivityItem[] = useMemo(() => {
    return transactions.map(classifyTransactionActivity);
  }, [transactions]);

  const showNotification = (msg: string) => {
    setNotificationMsg(msg);
    if (notifyTimerRef.current) {
      clearTimeout(notifyTimerRef.current);
    }
    notifyTimerRef.current = setTimeout(() => setNotificationMsg(null), 4500);
  };

  const handleDiscordClick = (order: ActiveOrder) => {
    if (navigator?.clipboard?.writeText) {
      void navigator.clipboard.writeText(order.discordChannel);
    }
    showNotification(`Copied ${order.discordChannel} to clipboard!`);
    if (order.discordUrl && order.discordUrl.startsWith('http')) {
      window.open(order.discordUrl, '_blank', 'noopener,noreferrer');
    }
  };

  if (loading && !overview) {
    return <LoadingState message="Loading your G4X Member Dashboard..." />;
  }

  if (error && !overview) {
    return (
      <ErrorState
        title="Dashboard Unavailable"
        message={error}
        onRetry={() => void loadDashboard()}
      />
    );
  }

  const displayName = overview?.profile?.displayName || user?.displayName || user?.username || 'Member';
  const profile = overview?.profile;
  const wallet = overview?.wallet;

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '1.75rem',
        paddingBottom: '2.5rem',
      }}
    >
      {notificationMsg && (
        <div
          style={{
            position: 'fixed',
            bottom: '24px',
            left: '50%',
            transform: 'translateX(-50%)',
            backgroundColor: '#191A21',
            border: '1px solid #D6A600',
            color: '#F4F4F5',
            padding: '10px 18px',
            borderRadius: '999px',
            fontSize: '0.85rem',
            fontWeight: 700,
            boxShadow: '0 12px 30px rgba(0, 0, 0, 0.75)',
            zIndex: 3000,
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            animation: 'toastSlideUp 0.25s ease',
          }}
        >
          <span style={{ color: '#D6A600' }}>⚡</span>
          <span>{notificationMsg}</span>
        </div>
      )}

      {/* SECTION 1: Welcome Hero */}
      <section id="welcome-hero">
        <WelcomeHero
          displayName={displayName}
          onViewOrders={() => {
            const el = document.getElementById('active-orders-section');
            if (el) {
              el.scrollIntoView({ behavior: 'smooth' });
            } else {
              navigate('/orders');
            }
          }}
          onWithdrawFunds={() => setWithdrawOpen(true)}
        />
      </section>

      {/* SECTION 2: 4 KPI Cards */}
      <section id="kpi-cards-grid">
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(4, 1fr)',
            gap: '1rem',
          }}
          className="dashboard-kpi-grid"
        >
          {kpiCards.map((card) => (
            <KpiCard key={card.id} card={card} />
          ))}
        </div>
      </section>

      {/* SECTION 2B: Account Standing & Detailed Wallet Summary (Baseline Parity) */}
      <section id="account-wallet-breakdown">
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr 1.6fr',
            gap: '1.25rem',
          }}
          className="dashboard-secondary-grid"
        >
          {/* Member Standing & Approved Games */}
          <div
            style={{
              backgroundColor: 'rgba(25, 26, 33, 0.65)',
              backdropFilter: 'blur(16px)',
              WebkitBackdropFilter: 'blur(16px)',
              border: '1px solid rgba(255, 255, 255, 0.08)',
              borderRadius: '16px',
              padding: '1.25rem 1.5rem',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.85rem',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
                <ShieldCheck size={17} color="#D6A600" />
                <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 800, color: '#F4F4F5' }}>
                  Account &amp; Game Eligibility
                </h3>
              </div>
              <span
                style={{
                  fontSize: '0.7rem',
                  fontWeight: 800,
                  padding: '2px 8px',
                  borderRadius: '999px',
                  backgroundColor: 'rgba(54, 201, 143, 0.14)',
                  color: '#36C98F',
                  border: '1px solid rgba(54, 201, 143, 0.3)',
                  textTransform: 'uppercase',
                }}
              >
                {profile?.registrationStatus || 'Active'}
              </span>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
              {(profile?.roles || user?.roles || []).map((role) => (
                <span
                  key={role}
                  style={{
                    fontSize: '0.7rem',
                    fontWeight: 700,
                    padding: '2px 8px',
                    borderRadius: '6px',
                    backgroundColor: 'rgba(124, 58, 237, 0.15)',
                    color: '#C084FC',
                    border: '1px solid rgba(124, 58, 237, 0.3)',
                    textTransform: 'uppercase',
                  }}
                >
                  {role}
                </span>
              ))}
              {profile?.advertiserRank && (
                <span
                  style={{
                    fontSize: '0.7rem',
                    fontWeight: 700,
                    padding: '2px 8px',
                    borderRadius: '6px',
                    backgroundColor: 'rgba(214, 166, 0, 0.15)',
                    color: '#D6A600',
                    border: '1px solid rgba(214, 166, 0, 0.35)',
                  }}
                >
                  Rank: {profile.advertiserRank}
                </span>
              )}
            </div>

            <div>
              <div style={{ fontSize: '0.74rem', color: '#71717A', marginBottom: '0.4rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                <Gamepad2 size={13} color="#A1A1AA" />
                <span>Approved Games ({profile?.approvedGames?.length ?? 0})</span>
              </div>
              {profile?.approvedGames && profile.approvedGames.length > 0 ? (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
                  {profile.approvedGames.map((g) => (
                    <span
                      key={`${g.gameSlug}-${g.approvalType}`}
                      style={{
                        fontSize: '0.72rem',
                        fontWeight: 600,
                        padding: '3px 8px',
                        borderRadius: '8px',
                        backgroundColor: 'rgba(20, 21, 27, 0.8)',
                        color: '#E4E4E7',
                        border: '1px solid rgba(255, 255, 255, 0.08)',
                      }}
                    >
                      {g.gameName} ({g.approvalType})
                    </span>
                  ))}
                </div>
              ) : (
                <div style={{ fontSize: '0.78rem', color: '#71717A' }}>
                  No game approvals recorded yet.
                </div>
              )}
            </div>
          </div>

          {/* Authoritative Wallet Sub-Buckets */}
          <div
            style={{
              backgroundColor: 'rgba(25, 26, 33, 0.65)',
              backdropFilter: 'blur(16px)',
              WebkitBackdropFilter: 'blur(16px)',
              border: '1px solid rgba(255, 255, 255, 0.08)',
              borderRadius: '16px',
              padding: '1.25rem 1.5rem',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.85rem',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
                <Layers size={17} color="#36C98F" />
                <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 800, color: '#F4F4F5' }}>
                  Wallet Settlement &amp; Escrow Breakdown
                </h3>
              </div>
              <span style={{ fontSize: '0.74rem', color: '#A1A1AA' }}>
                {overview?.counts?.completedOrdersCount ?? 0} completed orders • {overview?.counts?.totalTransactionsCount ?? 0} ledger entries
              </span>
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))',
                gap: '0.75rem',
              }}
            >
              {[
                { label: 'Eligible Withdrawal', value: formatUsdDisplay(wallet?.eligibleWithdrawalUsd), color: '#D6A600' },
                { label: 'Reserved Balance', value: formatUsdDisplay(wallet?.reservedUsd), color: '#F5B942' },
                { label: '24h Escrow Hold', value: formatUsdDisplay(wallet?.pendingEarningsUsd), color: '#38BDF8' },
                { label: 'Confirmed Earnings', value: formatUsdDisplay(wallet?.confirmedEarningsUsd), color: '#36C98F' },
                { label: 'Total Paid Out', value: formatUsdDisplay(wallet?.totalPaidUsd || wallet?.paidUsd), color: '#A78BFA' },
                { label: 'Refunded', value: formatUsdDisplay(wallet?.refundedUsd), color: '#A1A1AA' },
              ].map((item) => (
                <div
                  key={item.label}
                  style={{
                    backgroundColor: 'rgba(14, 15, 20, 0.55)',
                    border: '1px solid rgba(255, 255, 255, 0.06)',
                    borderRadius: '10px',
                    padding: '0.65rem 0.8rem',
                  }}
                >
                  <div style={{ fontSize: '0.7rem', color: '#A1A1AA', marginBottom: '2px' }}>{item.label}</div>
                  <div style={{ fontSize: '1rem', fontWeight: 800, color: item.color }}>{item.value}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 3: Earnings Overview & Active Orders */}
      <section id="main-content-grid">
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1.25fr 1fr',
            gap: '1.25rem',
            alignItems: 'stretch',
          }}
          className="dashboard-main-grid"
        >
          <div id="earnings-overview-section" style={{ minWidth: 0 }}>
            <EarningsOverviewSection
              chartData={chartData}
              onRangeChange={handleRangeChange}
            />
          </div>

          <div id="active-orders-section" style={{ minWidth: 0 }}>
            <ActiveOrdersSection
              orders={activeOrders}
              onViewDetails={(order) => setSelectedOrder(order)}
              onDiscordClick={handleDiscordClick}
            />
          </div>
        </div>
      </section>

      {/* SECTION 4: Order Earnings Breakdown (Restored Baseline Feature) */}
      <section id="order-earnings-breakdown-section">
        <OrderEarningsBreakdown
          key={currentUserId || 'anon-breakdown'}
          items={overview?.orderEarningsBreakdown || []}
        />
      </section>

      {/* SECTION 5: Complete Paginated Order History (Restored Baseline Feature) */}
      <section id="order-history-section">
        <OrderHistorySection
          key={currentUserId || 'anon-history'}
          userId={currentUserId}
          approvedGames={overview?.profile?.approvedGames || []}
        />
      </section>

      {/* SECTIONS 6 & 7: Recent Activity & Promotional / Commercial Rank Card */}
      <section id="activity-and-promo-grid">
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1.25fr 1fr',
            gap: '1.25rem',
            alignItems: 'stretch',
          }}
          className="dashboard-secondary-grid"
        >
          <div id="recent-activity-section" style={{ minWidth: 0 }}>
            {txError ? (
              <div
                role="alert"
                style={{
                  backgroundColor: 'rgba(25, 26, 33, 0.65)',
                  border: '1px solid rgba(239, 68, 68, 0.3)',
                  borderRadius: '16px',
                  padding: '1.5rem',
                  color: '#FCA5A5',
                  fontSize: '0.85rem',
                }}
              >
                {txError}
              </div>
            ) : (
              <RecentActivitySection activities={recentActivities} />
            )}
          </div>

          <div id="promotional-card-section" style={{ minWidth: 0 }}>
            <PromotionalCard
              advertiserRank={overview?.profile?.advertiserRank ?? user?.advertiserRank}
              onViewRewards={() => setRewardsOpen(true)}
            />
          </div>
        </div>
      </section>

      {selectedOrder && (
        <OrderDetailsModal
          order={selectedOrder}
          onClose={() => setSelectedOrder(null)}
        />
      )}

      {rewardsOpen && (
        <RewardsModal
          key={currentUserId || 'guest'}
          advertiserRank={overview?.profile?.advertiserRank ?? user?.advertiserRank}
          onClose={() => setRewardsOpen(false)}
        />
      )}

      {withdrawOpen && (
        <QuickWithdrawModal
          key={currentUserId || 'guest'}
          onClose={() => setWithdrawOpen(false)}
          onSuccess={(message) => {
            showNotification(message);
            void loadDashboard();
          }}
        />
      )}

      <style>{`
        @keyframes toastSlideUp {
          from { opacity: 0; transform: translate(-50%, 20px); }
          to { opacity: 1; transform: translate(-50%, 0); }
        }
        @media (max-width: 1200px) {
          .dashboard-kpi-grid {
            grid-template-columns: repeat(2, 1fr) !important;
          }
        }
        @media (max-width: 960px) {
          .dashboard-main-grid,
          .dashboard-secondary-grid {
            grid-template-columns: 1fr !important;
          }
        }
        @media (max-width: 600px) {
          .dashboard-kpi-grid {
            grid-template-columns: 1fr !important;
          }
        }
      `}</style>
    </div>
  );
};
export default DashboardPage;
