import React from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeftRight,
  ArrowRight,
  Coins,
  Hourglass,
  ShoppingCart,
  Tag,
  TrendingUp,
} from 'lucide-react';
import type { BuyerDashboardData, SellerDashboardData } from '../../../types/exchange';

interface ExchangeMetricCardsGridProps {
  buyerData: BuyerDashboardData | null;
  sellerData: SellerDashboardData | null;
}

/**
 * ExchangeMetricCardsGrid — Six KPI glass cards (4 columns Row 1 + 2 columns Row 2 on desktop).
 * Preserves all exact titles, financial calculations, counters, and action links.
 */
export const ExchangeMetricCardsGrid: React.FC<ExchangeMetricCardsGridProps> = ({
  buyerData,
  sellerData,
}) => {
  const pendingBuyerActions =
    (buyerData?.summary?.pendingPaymentsCount ?? 0) + (buyerData?.summary?.pendingApprovalsCount ?? 0);
  const activeTradesTotal =
    (buyerData?.summary?.activeTradesCount ?? 0) + (sellerData?.summary?.activeTradesCount ?? 0);

  return (
    <section className="exov-kpi-grid" aria-label="Exchange Key Metrics">
      {/* 1. Total Purchased (USD) */}
      <div className="exov-glass-card exov-kpi-card">
        <div className="exov-kpi-head">
          <span className="exov-kpi-label">Total Purchased (USD)</span>
          <span className="exov-kpi-icon" style={{ color: '#38BDF8' }} aria-hidden={true}>
            <Coins size={14} />
          </span>
        </div>
        <div className="exov-kpi-value exov-tabular" style={{ color: '#38BDF8' }}>
          {buyerData?.summary?.totalSpentUsd || '$0.00'}
        </div>
        <div className="exov-kpi-meta exov-tabular">
          {buyerData?.summary?.completedTradesCount ?? 0} completed buy trades
        </div>
      </div>

      {/* 2. Active Buy Orders */}
      <div className="exov-glass-card exov-kpi-card">
        <div className="exov-kpi-head">
          <span className="exov-kpi-label">Active Buy Orders</span>
          <span className="exov-kpi-icon" style={{ color: '#FFD000' }} aria-hidden={true}>
            <ShoppingCart size={14} />
          </span>
        </div>
        <div className="exov-kpi-value exov-tabular" style={{ color: '#FFD000' }}>
          {buyerData?.summary?.activeBuyOrdersCount ?? 0}
        </div>
        <div className="exov-kpi-meta">
          <Link to="/exchange/dashboard?tab=my_orders" className="exov-inline-link" style={{ color: '#FFD000', fontSize: '0.76rem' }}>
            <span>Manage Buy Orders</span>
            <ArrowRight size={12} aria-hidden={true} />
          </Link>
        </div>
      </div>

      {/* 3. Pending Buyer Actions */}
      <div className="exov-glass-card exov-kpi-card">
        <div className="exov-kpi-head">
          <span className="exov-kpi-label">Pending Buyer Actions</span>
          <span className="exov-kpi-icon" style={{ color: '#FFB020' }} aria-hidden={true}>
            <Hourglass size={14} />
          </span>
        </div>
        <div className="exov-kpi-value exov-tabular" style={{ color: '#FFB020' }}>
          {pendingBuyerActions}
        </div>
        <div className="exov-kpi-meta exov-tabular">
          {buyerData?.summary?.pendingPaymentsCount ?? 0} pay • {buyerData?.summary?.pendingApprovalsCount ?? 0} confirm
        </div>
      </div>

      {/* 4. Seller Earnings (Settled) */}
      <div className="exov-glass-card exov-kpi-card">
        <div className="exov-kpi-head">
          <span className="exov-kpi-label">Seller Earnings (Settled)</span>
          <span className="exov-kpi-icon" style={{ color: '#10D9A0' }} aria-hidden={true}>
            <TrendingUp size={14} />
          </span>
        </div>
        <div className="exov-kpi-value exov-tabular" style={{ color: '#10D9A0' }}>
          {sellerData?.summary?.totalEarningsUsd || '$0.00'}
        </div>
        <div className="exov-kpi-meta exov-tabular">
          Pending escrow: {sellerData?.summary?.pendingEarningsUsd || '$0.00'}
        </div>
      </div>

      {/* 5. Sell Offers */}
      <div className="exov-glass-card exov-kpi-card">
        <div className="exov-kpi-head">
          <span className="exov-kpi-label">Sell Offers</span>
          <span className="exov-kpi-icon" style={{ color: '#A78BFA' }} aria-hidden={true}>
            <Tag size={14} />
          </span>
        </div>
        <div className="exov-kpi-value exov-tabular" style={{ color: '#A78BFA' }}>
          {sellerData?.summary?.pendingOffersCount ?? 0} pending
        </div>
        <div className="exov-kpi-meta">
          <Link to="/exchange/dashboard?tab=my_offers" className="exov-inline-link" style={{ color: '#A78BFA', fontSize: '0.76rem' }}>
            <span>Manage Sell Offers</span>
            <ArrowRight size={12} aria-hidden={true} />
          </Link>
        </div>
      </div>

      {/* 6. Active Trades */}
      <div className="exov-glass-card exov-kpi-card">
        <div className="exov-kpi-head">
          <span className="exov-kpi-label">Active Trades</span>
          <span className="exov-kpi-icon" style={{ color: '#38BDF8' }} aria-hidden={true}>
            <ArrowLeftRight size={14} />
          </span>
        </div>
        <div className="exov-kpi-value exov-tabular" style={{ color: '#F5F3FA' }}>
          {activeTradesTotal}
        </div>
        <div className="exov-kpi-meta">
          <Link to="/exchange/dashboard?tab=active_trades" className="exov-inline-link" style={{ color: '#38BDF8', fontSize: '0.76rem' }}>
            <span>Open Active Trades</span>
            <ArrowRight size={12} aria-hidden={true} />
          </Link>
        </div>
      </div>
    </section>
  );
};
