import React from 'react';
import { Link } from 'react-router-dom';
import { Gamepad2, ArrowRight } from 'lucide-react';
import { ActiveOrder } from '../../types/dashboard';
import { OrderCard } from './OrderCard';

interface ActiveOrdersSectionProps {
  orders: ActiveOrder[];
  onViewDetails: (order: ActiveOrder) => void;
  onDiscordClick: (order: ActiveOrder) => void;
}

export const ActiveOrdersSection: React.FC<ActiveOrdersSectionProps> = ({
  orders = [],
  onViewDetails,
  onDiscordClick,
}) => {
  const safeOrders = Array.isArray(orders) ? orders : [];

  return (
    <div
      style={{
        backgroundColor: 'rgba(25, 26, 33, 0.65)',
        backdropFilter: 'blur(16px)',
        WebkitBackdropFilter: 'blur(16px)',
        border: '1px solid rgba(255, 255, 255, 0.08)',
        borderRadius: '16px',
        padding: '1.5rem',
        display: 'flex',
        flexDirection: 'column',
        gap: '1rem',
        boxSizing: 'border-box',
        height: '100%',
      }}
    >
      {/* ─── Header & View All ───────────────────────────────────────────── */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '0.5rem',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
          <div
            style={{
              width: '28px',
              height: '28px',
              borderRadius: '6px',
              backgroundColor: 'rgba(54, 201, 143, 0.12)',
              border: '1px solid rgba(54, 201, 143, 0.3)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Gamepad2 size={16} color="#36C98F" />
          </div>

          <h3
            style={{
              margin: 0,
              fontSize: '1.15rem',
              fontWeight: 800,
              color: '#F4F4F5',
              letterSpacing: '-0.01em',
            }}
          >
            Active Orders &amp; Runs
          </h3>

          <span
            style={{
              fontSize: '0.72rem',
              fontWeight: 800,
              padding: '2px 8px',
              borderRadius: '999px',
              backgroundColor: 'rgba(54, 201, 143, 0.15)',
              color: '#36C98F',
              border: '1px solid rgba(54, 201, 143, 0.35)',
            }}
          >
            {safeOrders.length} Active
          </span>
        </div>

        {/* View All Action */}
        <Link
          to="/orders"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '4px',
            fontSize: '0.8rem',
            fontWeight: 700,
            color: '#D6A600',
            textDecoration: 'none',
            transition: 'color 0.15s ease',
          }}
          onMouseEnter={(e) => (e.currentTarget.style.color = '#E5B800')}
          onMouseLeave={(e) => (e.currentTarget.style.color = '#D6A600')}
        >
          <span>View All</span>
          <ArrowRight size={13} />
        </Link>
      </div>

      {/* ─── Orders List ─────────────────────────────────────────────────── */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
        {safeOrders.length === 0 ? (
          <div
            style={{
              padding: '2.5rem 1rem',
              textAlign: 'center',
              backgroundColor: '#14151B',
              borderRadius: '12px',
              border: '1px dashed #292A33',
            }}
          >
            <p style={{ margin: 0, color: '#71717A', fontSize: '0.85rem' }}>
              No active orders currently running.
            </p>
          </div>
        ) : (
          safeOrders.map((order) => (
            <OrderCard
              key={order.id}
              order={order}
              onViewDetails={onViewDetails}
              onDiscordClick={onDiscordClick}
            />
          ))
        )}
      </div>
    </div>
  );
};
