import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Clock, ShoppingBag, Store } from 'lucide-react';
import type { BuyerDashboardData, SellerDashboardData } from '../../../types/exchange';

export interface ConsolidatedHistoryEntry {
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
}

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

export function renderExchangeStatusPill(status: string | undefined | null) {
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
        padding: '0.24rem 0.65rem',
        borderRadius: '9999px',
        fontSize: '0.72rem',
        fontWeight: 700,
        backgroundColor: cfg.bg,
        color: cfg.color,
        border: `1px solid ${cfg.color}30`,
        whiteSpace: 'nowrap',
      }}
    >
      {cfg.label}
    </span>
  );
}

interface ExchangeAccountSummarySectionProps {
  buyerData: BuyerDashboardData | null;
  sellerData: SellerDashboardData | null;
  consolidatedHistory: ConsolidatedHistoryEntry[];
  onViewHistory: () => void;
}

export const ExchangeAccountSummarySection: React.FC<ExchangeAccountSummarySectionProps> = ({
  buyerData,
  sellerData,
  consolidatedHistory,
  onViewHistory,
}) => {
  const hasBuyerActivity = Boolean(
    buyerData &&
      ((buyerData.tabs.activeTrades?.length || 0) > 0 ||
        (buyerData.tabs.myBuyOrders?.length || 0) > 0)
  );
  const hasSellerActivity = Boolean(
    sellerData &&
      ((sellerData.tabs.activeTrades?.length || 0) > 0 ||
        (sellerData.tabs.mySellOffers?.length || 0) > 0)
  );

  return (
    <>
      <div className="exov-activity-grid">
        {/* Buyer Snapshot */}
        <section className="exov-glass-card exov-section-card" aria-label="Buyer Activity Summary">
          <div className="exov-section-head">
            <div className="exov-section-title-group">
              <span className="exov-section-icon" style={{ color: '#38BDF8' }} aria-hidden={true}>
                <ShoppingBag size={16} />
              </span>
              <h2 className="exov-section-title">Buyer Activity Summary</h2>
            </div>
            <Link
              to="/exchange/dashboard?tab=my_orders"
              className="exov-inline-link"
              style={{ color: '#38BDF8' }}
            >
              <span>Trading Dashboard</span>
              <ArrowRight size={13} aria-hidden={true} />
            </Link>
          </div>

          {!hasBuyerActivity ? (
            <div className="exov-empty-box">
              <p className="exov-empty-text">
                You have no active buyer orders or ongoing buy trades yet.
              </p>
              <Link
                to="/exchange/dashboard?tab=my_orders"
                className="exov-inline-link"
                style={{ color: '#FFD000' }}
              >
                <span>Post a Buy Order on Trading Dashboard</span>
                <ArrowRight size={13} aria-hidden={true} />
              </Link>
            </div>
          ) : (
            <div className="exov-rows-stack">
              {(buyerData?.tabs.activeTrades || []).slice(0, 3).map((t: any) => (
                <div key={t.id} className="exov-activity-row">
                  <div className="exov-activity-row-main">
                    <div className="exov-activity-row-title">
                      {t.buyOrder?.game?.name || t.game?.name || 'Exchange Trade'} —{' '}
                      {t.agreedQuantityDisplay || t.quantityBaseUnits || ''}{' '}
                      {t.buyOrder?.currency?.unitLabel || t.unitLabelSnapshot || ''}
                    </div>
                    <div className="exov-activity-row-sub exov-tabular">
                      {t.tradeCode} • {t.totalTradeValueUsd || `$${((t.grossValueCents || 0) / 100).toFixed(2)}`}
                    </div>
                  </div>
                  <div className="exov-activity-row-actions">
                    {renderExchangeStatusPill(t.status)}
                    <Link
                      to={`/exchange/trades/${t.id}`}
                      className="exov-inline-link"
                      style={{ color: '#38BDF8', fontSize: '0.78rem' }}
                    >
                      Open
                    </Link>
                  </div>
                </div>
              ))}

              {(buyerData?.tabs.myBuyOrders || []).slice(0, 3).map((o: any) => (
                <div key={o.id} className="exov-activity-row">
                  <div className="exov-activity-row-main">
                    <div className="exov-activity-row-title">
                      Order {o.orderCode} • {o.game?.name} ({o.currency?.name})
                    </div>
                    <div className="exov-activity-row-sub exov-tabular">
                      Remaining: {o.remainingQuantityDisplay} {o.currency?.unitLabel} • {o.pricePerUnitUsd}
                    </div>
                  </div>
                  <div className="exov-activity-row-actions">
                    {renderExchangeStatusPill(o.status)}
                    <Link
                      to={`/exchange/orders/${o.id}`}
                      className="exov-inline-link"
                      style={{ color: '#FFD000', fontSize: '0.78rem' }}
                    >
                      Details
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Seller Snapshot */}
        <section className="exov-glass-card exov-section-card" aria-label="Seller Activity Summary">
          <div className="exov-section-head">
            <div className="exov-section-title-group">
              <span className="exov-section-icon" style={{ color: '#10D9A0' }} aria-hidden={true}>
                <Store size={16} />
              </span>
              <h2 className="exov-section-title">Seller Activity Summary</h2>
            </div>
            <Link
              to="/exchange/dashboard?tab=marketplace"
              className="exov-inline-link"
              style={{ color: '#10D9A0' }}
            >
              <span>Browse Marketplace</span>
              <ArrowRight size={13} aria-hidden={true} />
            </Link>
          </div>

          {!hasSellerActivity ? (
            <div className="exov-empty-box">
              <p className="exov-empty-text">
                You have no active sell offers or ongoing sell trades.
              </p>
              <Link
                to="/exchange/dashboard?tab=marketplace"
                className="exov-inline-link"
                style={{ color: '#10D9A0' }}
              >
                <span>Find Buy Orders to Sell on Trading Dashboard</span>
                <ArrowRight size={13} aria-hidden={true} />
              </Link>
            </div>
          ) : (
            <div className="exov-rows-stack">
              {(sellerData?.tabs.activeTrades || []).slice(0, 3).map((t: any) => (
                <div key={t.id} className="exov-activity-row">
                  <div className="exov-activity-row-main">
                    <div className="exov-activity-row-title">
                      {t.buyOrder?.game?.name || t.game?.name || 'Exchange Trade'} —{' '}
                      {t.agreedQuantityDisplay || t.quantityBaseUnits || ''}{' '}
                      {t.buyOrder?.currency?.unitLabel || t.unitLabelSnapshot || ''}
                    </div>
                    <div className="exov-activity-row-sub exov-tabular">
                      {t.tradeCode} • Payout: {t.netSellerPayoutUsd || t.totalTradeValueUsd || `$${((t.netSellerCents || 0) / 100).toFixed(2)}`}
                    </div>
                  </div>
                  <div className="exov-activity-row-actions">
                    {renderExchangeStatusPill(t.status)}
                    <Link
                      to={`/exchange/trades/${t.id}`}
                      className="exov-inline-link"
                      style={{ color: '#10D9A0', fontSize: '0.78rem' }}
                    >
                      Open
                    </Link>
                  </div>
                </div>
              ))}

              {(sellerData?.tabs.mySellOffers || []).slice(0, 3).map((offer: any) => (
                <div key={offer.id} className="exov-activity-row">
                  <div className="exov-activity-row-main">
                    <div className="exov-activity-row-title">
                      Offer on {offer.buyOrder?.orderCode || 'Buy Order'} ({offer.buyOrder?.game?.name || 'Game'})
                    </div>
                    <div className="exov-activity-row-sub exov-tabular">
                      Offered Qty: {offer.offeredQuantityDisplay || offer.offeredQuantity} • {offer.totalPriceUsd || ''}
                    </div>
                  </div>
                  <div className="exov-activity-row-actions">
                    {renderExchangeStatusPill(offer.status)}
                    <Link
                      to={`/exchange/orders/${offer.buyOrderId}`}
                      className="exov-inline-link"
                      style={{ color: '#FFD000', fontSize: '0.78rem' }}
                    >
                      Order
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}

          {sellerData?.summary?.totalCurrencySold && sellerData.summary.totalCurrencySold.length > 0 && (
            <div style={{ paddingTop: '0.85rem', borderTop: '1px solid rgba(190, 160, 230, 0.12)' }}>
              <div style={{ fontSize: '0.74rem', fontWeight: 700, color: '#91899F', marginBottom: '0.5rem' }}>
                TOTAL CURRENCY SOLD
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }}>
                {sellerData.summary.totalCurrencySold.map((v, idx) => (
                  <span key={`${v.gameName}-${v.currencyName}-${idx}`} className="exov-volume-chip exov-tabular">
                    {v.gameName}: <strong>{v.formattedVolume}</strong> {v.unitLabel}
                  </span>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Recent Transaction History Card */}
      <section className="exov-glass-card exov-section-card" aria-label="Recent Transaction History">
        <div className="exov-section-head">
          <div className="exov-section-title-group">
            <span className="exov-section-icon" style={{ color: '#FFD000' }} aria-hidden={true}>
              <Clock size={16} />
            </span>
            <h2 className="exov-section-title">Recent Transaction History</h2>
          </div>
          <button
            type="button"
            onClick={onViewHistory}
            className="exov-text-action"
          >
            <span>View Full Transaction History</span>
            <ArrowRight size={14} aria-hidden={true} />
          </button>
        </div>

        {consolidatedHistory.length === 0 ? (
          <p style={{ margin: 0, color: '#91899F', fontSize: '0.86rem' }}>
            No historical settled or cancelled Exchange trades recorded yet.
          </p>
        ) : (
          <div className="exov-history-grid">
            {consolidatedHistory.slice(0, 6).map((item) => (
              <div key={item.key} className="exov-activity-row">
                <div className="exov-activity-row-main">
                  <div
                    style={{
                      fontSize: '0.76rem',
                      fontWeight: 700,
                      color: item.role === 'BUYER' ? '#38BDF8' : '#10D9A0',
                    }}
                  >
                    {item.role} • {item.tradeCode}
                  </div>
                  <div className="exov-activity-row-title" style={{ marginTop: '0.15rem' }}>
                    {item.gameName} ({item.quantity} {item.unitLabel})
                  </div>
                  <div className="exov-activity-row-sub exov-tabular">
                    {item.totalUsd} • {item.counterparty}
                  </div>
                </div>
                <div
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'flex-end',
                    gap: '0.35rem',
                  }}
                >
                  {renderExchangeStatusPill(item.status)}
                  <Link
                    to={`/exchange/transactions/${item.tradeId}`}
                    className="exov-inline-link"
                    style={{ color: '#FFD000', fontSize: '0.76rem' }}
                  >
                    <span>View Dossier</span>
                    <ArrowRight size={12} aria-hidden={true} />
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </>
  );
};

export const ExchangeBuyerSummarySection: React.FC<{ buyerData: BuyerDashboardData | null }> = ({
  buyerData,
}) => {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <section className="exov-glass-card exov-section-card">
        <div className="exov-section-head">
          <h2 className="exov-section-title" style={{ fontSize: '1.08rem' }}>
            My Buy Orders Summary
          </h2>
          <Link
            to="/exchange/dashboard?tab=my_orders"
            className="exov-inline-link"
            style={{ color: '#FFD000', fontSize: '0.84rem' }}
          >
            <span>Manage Buy Orders on Trading Dashboard</span>
            <ArrowRight size={13} aria-hidden={true} />
          </Link>
        </div>

        {!buyerData?.tabs?.myBuyOrders || buyerData.tabs.myBuyOrders.length === 0 ? (
          <div style={{ color: '#91899F', fontSize: '0.88rem' }}>
            No buy orders created yet.{' '}
            <Link
              to="/exchange/dashboard?tab=my_orders"
              className="exov-inline-link"
              style={{ color: '#FFD000' }}
            >
              Create your first Buy Order →
            </Link>
          </div>
        ) : (
          <div className="exov-rows-stack">
            {buyerData.tabs.myBuyOrders.map((o: any) => (
              <div key={o.id} className="exov-activity-row">
                <div className="exov-activity-row-main">
                  <div className="exov-activity-row-title">
                    {o.orderCode} • {o.game?.name} ({o.currency?.name})
                  </div>
                  <div className="exov-activity-row-sub exov-tabular">
                    Remaining: {o.remainingQuantityDisplay} / {o.requestedQuantityDisplay} {o.currency?.unitLabel} • Price: {o.pricePerUnitUsd}
                  </div>
                </div>
                <div className="exov-activity-row-actions">
                  {renderExchangeStatusPill(o.status)}
                  <Link
                    to={`/exchange/orders/${o.id}`}
                    className="exov-inline-link"
                    style={{ color: '#38BDF8', fontSize: '0.8rem' }}
                  >
                    View Order →
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="exov-glass-card exov-section-card">
        <div className="exov-section-head">
          <h2 className="exov-section-title" style={{ fontSize: '1.08rem' }}>
            Active Buyer Trades &amp; Pending Actions
          </h2>
          <Link
            to="/exchange/dashboard?tab=active_trades"
            className="exov-inline-link"
            style={{ color: '#38BDF8', fontSize: '0.84rem' }}
          >
            <span>Manage Active Trades</span>
            <ArrowRight size={13} aria-hidden={true} />
          </Link>
        </div>

        {!buyerData?.tabs?.activeTrades || buyerData.tabs.activeTrades.length === 0 ? (
          <div style={{ color: '#91899F', fontSize: '0.88rem' }}>
            No active buyer trades right now.
          </div>
        ) : (
          <div className="exov-rows-stack">
            {buyerData.tabs.activeTrades.map((t: any) => (
              <div key={t.id} className="exov-activity-row">
                <div className="exov-activity-row-main">
                  <div className="exov-activity-row-title">
                    {t.tradeCode} • {t.buyOrder?.game?.name || t.game?.name || 'Exchange Trade'} —{' '}
                    {t.agreedQuantityDisplay || t.quantityBaseUnits || ''}{' '}
                    {t.buyOrder?.currency?.unitLabel || t.unitLabelSnapshot || ''}
                  </div>
                  <div className="exov-activity-row-sub exov-tabular">
                    Seller: {t.seller?.displayName || t.seller?.username || 'Seller'} • Value:{' '}
                    {t.totalTradeValueUsd || `$${((t.grossValueCents || 0) / 100).toFixed(2)}`}
                  </div>
                </div>
                <div className="exov-activity-row-actions">
                  {renderExchangeStatusPill(t.status)}
                  <Link
                    to={`/exchange/trades/${t.id}`}
                    className="exov-inline-link"
                    style={{ color: '#38BDF8', fontSize: '0.8rem' }}
                  >
                    Trade Room →
                  </Link>
                  <Link
                    to={`/exchange/transactions/${t.id}`}
                    className="exov-inline-link"
                    style={{ color: '#B5AEC3', fontSize: '0.8rem' }}
                  >
                    Dossier
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};

export const ExchangeSellerSummarySection: React.FC<{ sellerData: SellerDashboardData | null }> = ({
  sellerData,
}) => {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <section className="exov-glass-card exov-section-card">
        <div className="exov-section-head">
          <h2 className="exov-section-title" style={{ fontSize: '1.08rem' }}>
            My Sell Offers Summary
          </h2>
          <Link
            to="/exchange/dashboard?tab=my_offers"
            className="exov-inline-link"
            style={{ color: '#10D9A0', fontSize: '0.84rem' }}
          >
            <span>Manage Sell Offers on Trading Dashboard</span>
            <ArrowRight size={13} aria-hidden={true} />
          </Link>
        </div>

        {!sellerData?.tabs?.mySellOffers || sellerData.tabs.mySellOffers.length === 0 ? (
          <div style={{ color: '#91899F', fontSize: '0.88rem' }}>
            No sell offers submitted yet.{' '}
            <Link
              to="/exchange/dashboard?tab=marketplace"
              className="exov-inline-link"
              style={{ color: '#10D9A0' }}
            >
              Find Buy Orders to Sell →
            </Link>
          </div>
        ) : (
          <div className="exov-rows-stack">
            {sellerData.tabs.mySellOffers.map((offer: any) => (
              <div key={offer.id} className="exov-activity-row">
                <div className="exov-activity-row-main">
                  <div className="exov-activity-row-title">
                    {offer.buyOrder?.orderCode || 'Buy Order'} • {offer.buyOrder?.game?.name} (
                    {offer.buyOrder?.currency?.name})
                  </div>
                  <div className="exov-activity-row-sub exov-tabular">
                    Qty: {offer.offeredQuantityDisplay || offer.offeredQuantity} • {offer.totalPriceUsd || ''}
                  </div>
                </div>
                <div className="exov-activity-row-actions">
                  {renderExchangeStatusPill(offer.status)}
                  <Link
                    to={`/exchange/orders/${offer.buyOrderId}`}
                    className="exov-inline-link"
                    style={{ color: '#FFD000', fontSize: '0.8rem' }}
                  >
                    View Order →
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="exov-glass-card exov-section-card">
        <div className="exov-section-head">
          <h2 className="exov-section-title" style={{ fontSize: '1.08rem' }}>
            Active Seller Trades
          </h2>
          <Link
            to="/exchange/dashboard?tab=active_trades"
            className="exov-inline-link"
            style={{ color: '#10D9A0', fontSize: '0.84rem' }}
          >
            <span>Open Active Trades</span>
            <ArrowRight size={13} aria-hidden={true} />
          </Link>
        </div>

        {!sellerData?.tabs?.activeTrades || sellerData.tabs.activeTrades.length === 0 ? (
          <div style={{ color: '#91899F', fontSize: '0.88rem' }}>No active seller trades right now.</div>
        ) : (
          <div className="exov-rows-stack">
            {sellerData.tabs.activeTrades.map((t: any) => (
              <div key={t.id} className="exov-activity-row">
                <div className="exov-activity-row-main">
                  <div className="exov-activity-row-title">
                    {t.tradeCode} • {t.buyOrder?.game?.name || t.game?.name || 'Exchange Trade'} —{' '}
                    {t.agreedQuantityDisplay || t.quantityBaseUnits || ''}{' '}
                    {t.buyOrder?.currency?.unitLabel || t.unitLabelSnapshot || ''}
                  </div>
                  <div className="exov-activity-row-sub exov-tabular">
                    Buyer: {t.buyer?.displayName || t.buyer?.username || 'Buyer'} • Payout:{' '}
                    {t.netSellerPayoutUsd || t.totalTradeValueUsd || `$${((t.netSellerCents || 0) / 100).toFixed(2)}`}
                  </div>
                </div>
                <div className="exov-activity-row-actions">
                  {renderExchangeStatusPill(t.status)}
                  <Link
                    to={`/exchange/trades/${t.id}`}
                    className="exov-inline-link"
                    style={{ color: '#10D9A0', fontSize: '0.8rem' }}
                  >
                    Trade Room →
                  </Link>
                  <Link
                    to={`/exchange/transactions/${t.id}`}
                    className="exov-inline-link"
                    style={{ color: '#B5AEC3', fontSize: '0.8rem' }}
                  >
                    Dossier
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};

export const ExchangeTransactionHistorySection: React.FC<{
  historyRoleFilter: 'ALL' | 'BUYER' | 'SELLER';
  onChangeFilter: (filter: 'ALL' | 'BUYER' | 'SELLER') => void;
  filteredHistory: ConsolidatedHistoryEntry[];
}> = ({ historyRoleFilter, onChangeFilter, filteredHistory }) => {
  return (
    <section className="exov-glass-card exov-section-card" aria-label="Transaction History">
      <div className="exov-section-head">
        <div>
          <h2 className="exov-section-title" style={{ fontSize: '1.12rem' }}>
            Transaction History
          </h2>
          <p style={{ margin: '0.25rem 0 0 0', fontSize: '0.82rem', color: '#91899F' }}>
            Settled, completed, cancelled, and refunded P2P exchange transactions with verified financial dossiers.
          </p>
        </div>

        <div className="exov-history-filters">
          {(['ALL', 'BUYER', 'SELLER'] as const).map((roleOption) => {
            const active = historyRoleFilter === roleOption;
            return (
              <button
                key={roleOption}
                type="button"
                onClick={() => onChangeFilter(roleOption)}
                className={`exov-filter-pill${active ? ' is-active' : ''}`}
              >
                {roleOption}
              </button>
            );
          })}
        </div>
      </div>

      {filteredHistory.length === 0 ? (
        <div className="exov-empty-box">
          <p className="exov-empty-text" style={{ marginBottom: 0 }}>
            No transaction history entries found for this filter.{' '}
            <Link to="/exchange/dashboard" className="exov-inline-link" style={{ color: '#FFD000' }}>
              Open Trading Dashboard →
            </Link>
          </p>
        </div>
      ) : (
        <div className="exov-rows-stack">
          {filteredHistory.map((item) => (
            <div key={item.key} className="exov-activity-row">
              <div className="exov-activity-row-main">
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '0.25rem' }}>
                  <span
                    style={{
                      fontSize: '0.72rem',
                      fontWeight: 800,
                      padding: '0.16rem 0.5rem',
                      borderRadius: '6px',
                      backgroundColor: item.role === 'BUYER' ? 'rgba(56, 189, 248, 0.16)' : 'rgba(16, 217, 160, 0.16)',
                      color: item.role === 'BUYER' ? '#38BDF8' : '#10D9A0',
                    }}
                  >
                    {item.role}
                  </span>
                  <span style={{ fontWeight: 700, fontSize: '0.92rem' }}>{item.tradeCode}</span>
                  {renderExchangeStatusPill(item.status)}
                </div>
                <div style={{ fontSize: '0.84rem', color: '#F5F3FA' }}>
                  {item.gameName} — {item.quantity} {item.unitLabel} •{' '}
                  <strong className="exov-tabular">{item.totalUsd}</strong>
                </div>
                <div className="exov-activity-row-sub">
                  Counterparty: {item.counterparty} {item.settlementMethod ? `• ${item.settlementMethod}` : ''}
                </div>
              </div>

              <div className="exov-activity-row-actions">
                <Link
                  to={`/exchange/trades/${item.tradeId}`}
                  className="exov-btn-secondary"
                  style={{ minHeight: '36px', padding: '0.45rem 0.85rem', fontSize: '0.8rem', borderRadius: '9px' }}
                >
                  Trade Room
                </Link>
                <Link
                  to={`/exchange/transactions/${item.tradeId}`}
                  className="exov-btn-secondary"
                  style={{
                    minHeight: '36px',
                    padding: '0.45rem 0.85rem',
                    fontSize: '0.8rem',
                    borderRadius: '9px',
                    backgroundColor: 'rgba(255, 208, 0, 0.14)',
                    borderColor: 'rgba(255, 208, 0, 0.35)',
                    color: '#FFD000',
                    fontWeight: 700,
                  }}
                >
                  Transaction Dossier →
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
};
