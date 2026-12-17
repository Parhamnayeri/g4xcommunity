import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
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
import { WelcomeHero } from '../components/dashboard/WelcomeHero';
import { KpiCard } from '../components/dashboard/KpiCard';
import { EarningsOverviewSection } from '../components/dashboard/EarningsOverviewSection';
import { ActiveOrdersSection } from '../components/dashboard/ActiveOrdersSection';
import { RecentActivitySection } from '../components/dashboard/RecentActivitySection';
import { PromotionalCard } from '../components/dashboard/PromotionalCard';
import { OrderDetailsModal } from '../components/dashboard/OrderDetailsModal';
import { RewardsModal } from '../components/dashboard/RewardsModal';
import { QuickWithdrawModal } from '../components/dashboard/QuickWithdrawModal';
import { LoadingState } from '../components/ui/LoadingState';
import { ErrorState } from '../components/ui/ErrorState';

function mapGameSlug(slug: string): ActiveOrder['gameSlug'] {
  const s = (slug || '').toLowerCase();
  if (s.includes('diablo')) return 'diablo4';
  if (s.includes('poe')) return 'poe2';
  if (s.includes('tarkov')) return 'tarkov';
  return 'wow';
}

function formatOrderStatus(raw: string): { label: ActiveOrder['status']; color: string } {
  const s = (raw || '').toLowerCase();
  if (s.includes('progress')) return { label: 'In Progress', color: '#36C98F' };
  if (s.includes('review')) return { label: 'Pending Review', color: '#F5B942' };
  if (s.includes('complet') || s === 'done') return { label: 'Completed', color: '#A78BFA' };
  return { label: 'Assigned', color: '#38BDF8' };
}

export const DashboardPage: React.FC = () => {
  const navigate = useNavigate();
  const { user, status } = useAuth();

  const [overview, setOverview] = useState<DashboardOverviewResponse | null>(null);
  const [chartData, setChartData] = useState<EarningsOverviewChartData | null>(null);
  const [transactions, setTransactions] = useState<DashboardTransaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedOrder, setSelectedOrder] = useState<ActiveOrder | null>(null);
  const [rewardsOpen, setRewardsOpen] = useState(false);
  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const [notificationMsg, setNotificationMsg] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [ovRes, txRes] = await Promise.all([
        fetchDashboardOverview(),
        fetchWalletTransactions({ page: 1, limit: 6 }).catch(() => ({ success: false, transactions: [], pagination: { page: 1, limit: 6, total: 0, totalPages: 1 } })),
      ]);
      setOverview(ovRes);
      setChartData(ovRes.earningsChart || null);
      setTransactions(Array.isArray(txRes.transactions) ? txRes.transactions : []);
    } catch (err: any) {
      setOverview(null);
      setError(err?.message || 'Failed to load dashboard overview.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (status === 'authenticated') {
      loadDashboard();
    }
  }, [status, user, loadDashboard]);

  const handleRangeChange = async (range: '30d' | '90d' | 'all') => {
    try {
      const res = await fetchEarningsChart(range);
      if (res) {
        setChartData(res);
      }
    } catch {
      // Keep current chart on range fetch failure
    }
  };

  const kpiCards: KpiCardData[] = useMemo(() => {
    const w = overview?.wallet;
    const activeCount = overview?.counts?.activeOrdersCount ?? 0;
    return [
      {
        id: 'kpi_available_balance',
        title: 'Available Balance',
        amount: w?.availableUsd || '$0.00',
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
        amount: w?.pendingWithdrawalsUsd || '$0.00',
        amountCents: w?.pendingWithdrawalsCents || 0,
        description: 'Processing',
        accentColor: '#F5B942',
        iconName: 'clock',
      },
      {
        id: 'kpi_total_earnings',
        title: 'Total Earnings',
        amount: w?.totalEarningsUsd || w?.lifetimeEarnedUsd || '$0.00',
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
      const pct = o.runsCount > 0 ? Math.min(100, Math.round((o.completedRunsCount / o.runsCount) * 100)) : 50;
      return {
        id: o.id,
        orderRef: o.orderRef,
        game: o.gameDisplayName,
        gameSlug: mapGameSlug(o.gameSlug),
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
    return transactions.map((tx) => ({
      id: tx.id,
      type: tx.direction === 'CREDIT' ? 'order_payment' : 'withdrawal_pending',
      title: tx.entryType.replace(/_/g, ' '),
      description: tx.description || tx.entryRef,
      timestamp: new Date(tx.createdAt).toLocaleDateString(),
      amount: `${tx.direction === 'CREDIT' ? '+' : '-'}${tx.amountUsd}`,
      status: tx.direction === 'CREDIT' ? 'success' : 'warning',
      statusColor: tx.direction === 'CREDIT' ? '#36C98F' : '#F5B942',
    }));
  }, [transactions]);

  const showNotification = (msg: string) => {
    setNotificationMsg(msg);
    setTimeout(() => setNotificationMsg(null), 4000);
  };

  const handleDiscordClick = (order: ActiveOrder) => {
    if (navigator?.clipboard?.writeText) {
      navigator.clipboard.writeText(order.discordChannel);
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
        onRetry={loadDashboard}
      />
    );
  }

  const displayName = overview?.profile?.displayName || user?.displayName || user?.username || 'Member';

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

      {/* SECTIONS 6 & 7: Recent Activity & Promotional Card */}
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
            <RecentActivitySection activities={recentActivities} />
          </div>

          <div id="promotional-card-section" style={{ minWidth: 0 }}>
            <PromotionalCard onViewRewards={() => setRewardsOpen(true)} />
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
        <RewardsModal onClose={() => setRewardsOpen(false)} />
      )}

      {withdrawOpen && (
        <QuickWithdrawModal
          availableAmount={kpiCards[0]?.amount || '$0.00'}
          onClose={() => setWithdrawOpen(false)}
          onSuccess={(amt) => {
            showNotification(`$${amt} withdrawal request submitted!`);
            loadDashboard();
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
