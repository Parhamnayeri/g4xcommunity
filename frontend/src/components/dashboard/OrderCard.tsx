import React from 'react';
import { Clock, DollarSign, MessageSquare, ChevronRight, Swords, ShieldAlert } from 'lucide-react';
import { ActiveOrder } from '../../types/dashboard';

interface OrderCardProps {
  order: ActiveOrder;
  onViewDetails: (order: ActiveOrder) => void;
  onDiscordClick: (order: ActiveOrder) => void;
}

export const OrderCard: React.FC<OrderCardProps> = ({
  order,
  onViewDetails,
  onDiscordClick,
}) => {
  // Game emblem / icon color badge
  const isWoW = order.gameSlug === 'wow';

  return (
    <div
      style={{
        backgroundColor: 'rgba(20, 21, 27, 0.65)',
        backdropFilter: 'blur(12px)',
        WebkitBackdropFilter: 'blur(12px)',
        border: '1px solid rgba(255, 255, 255, 0.08)',
        borderRadius: '12px',
        padding: '1.15rem',
        display: 'flex',
        flexDirection: 'column',
        gap: '0.85rem',
        transition: 'all 0.18s ease',
        boxSizing: 'border-box',
        position: 'relative',
        overflow: 'hidden',
      }}
      onMouseEnter={(e) => {
        e.currentTarget.style.borderColor = '#D6A600';
        e.currentTarget.style.backgroundColor = 'rgba(32, 33, 42, 0.8)';
        e.currentTarget.style.transform = 'translateY(-1px)';
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.borderColor = 'rgba(255, 255, 255, 0.08)';
        e.currentTarget.style.backgroundColor = 'rgba(20, 21, 27, 0.65)';
        e.currentTarget.style.transform = 'none';
      }}
    >
      {/* Top Header: Game Emblem + Game Name & Order Ref + Status */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
          {/* Game Icon Pill */}
          <div
            style={{
              width: '34px',
              height: '34px',
              borderRadius: '8px',
              backgroundColor: isWoW ? 'rgba(56, 189, 248, 0.12)' : 'rgba(239, 68, 68, 0.12)',
              border: `1px solid ${isWoW ? 'rgba(56, 189, 248, 0.35)' : 'rgba(239, 68, 68, 0.35)'}`,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            {isWoW ? (
              <Swords size={18} color="#38BDF8" />
            ) : (
              <ShieldAlert size={18} color="#F87171" />
            )}
          </div>

          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span style={{ fontSize: '0.82rem', fontWeight: 800, color: '#F4F4F5' }}>
                {order.game}
              </span>
              <span
                style={{
                  fontSize: '0.68rem',
                  fontWeight: 700,
                  fontFamily: 'monospace',
                  color: '#71717A',
                }}
              >
                #{order.orderRef}
              </span>
            </div>

            <div style={{ fontSize: '0.72rem', color: '#A1A1AA' }}>
              Role: <strong style={{ color: '#D6A600' }}>{order.role}</strong>
            </div>
          </div>
        </div>

        {/* Status Badge */}
        <span
          style={{
            fontSize: '0.7rem',
            fontWeight: 800,
            padding: '3px 8px',
            borderRadius: '999px',
            backgroundColor: `${order.statusColor}18`,
            color: order.statusColor,
            border: `1px solid ${order.statusColor}40`,
            display: 'inline-flex',
            alignItems: 'center',
            gap: '4px',
            flexShrink: 0,
          }}
        >
          <span
            style={{
              width: '5px',
              height: '5px',
              borderRadius: '50%',
              backgroundColor: order.statusColor,
            }}
          />
          {order.status}
        </span>
      </div>

      {/* Middle: Service Title & Earnings Highlight */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '0.55rem 0.75rem',
          backgroundColor: 'rgba(25, 26, 33, 0.7)',
          borderRadius: '8px',
          border: '1px solid rgba(255, 255, 255, 0.06)',
        }}
      >
        <div style={{ minWidth: 0, flex: 1, paddingRight: '0.5rem' }}>
          <div
            style={{
              fontSize: '0.88rem',
              fontWeight: 800,
              color: '#F4F4F5',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
          >
            {order.serviceTitle}
          </div>
          <div
            style={{
              fontSize: '0.72rem',
              color: '#71717A',
              display: 'flex',
              alignItems: 'center',
              gap: '4px',
              marginTop: '2px',
            }}
          >
            <Clock size={12} color="#F5B942" />
            <span>{order.remainingTime}</span>
          </div>
        </div>

        {/* Earnings */}
        <div style={{ textAlign: 'right', flexShrink: 0 }}>
          <div style={{ fontSize: '0.68rem', color: '#71717A', textTransform: 'uppercase' }}>
            Earnings
          </div>
          <div style={{ fontSize: '1.1rem', fontWeight: 900, color: '#D6A600' }}>
            {order.earnings}
          </div>
        </div>
      </div>

      {/* Bottom Actions: View Details & Discord */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginTop: '0.15rem' }}>
        <button
          type="button"
          onClick={() => onViewDetails(order)}
          style={{
            flex: 1,
            padding: '0.45rem 0.75rem',
            borderRadius: '8px',
            backgroundColor: '#20212A',
            color: '#F4F4F5',
            border: '1px solid #292A33',
            fontSize: '0.78rem',
            fontWeight: 700,
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '0.35rem',
            transition: 'all 0.15s ease',
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.borderColor = '#D6A600';
            e.currentTarget.style.color = '#D6A600';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.borderColor = '#292A33';
            e.currentTarget.style.color = '#F4F4F5';
          }}
        >
          <span>View Details</span>
          <ChevronRight size={13} />
        </button>

        <button
          type="button"
          onClick={() => onDiscordClick(order)}
          style={{
            padding: '0.45rem 0.85rem',
            borderRadius: '8px',
            backgroundColor: 'rgba(88, 101, 242, 0.15)',
            color: '#818cf8',
            border: '1px solid rgba(88, 101, 242, 0.35)',
            fontSize: '0.78rem',
            fontWeight: 700,
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '0.35rem',
            transition: 'all 0.15s ease',
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.backgroundColor = 'rgba(88, 101, 242, 0.28)';
            e.currentTarget.style.borderColor = '#818cf8';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.backgroundColor = 'rgba(88, 101, 242, 0.15)';
            e.currentTarget.style.borderColor = 'rgba(88, 101, 242, 0.35)';
          }}
          title={`Join ${order.discordChannel}`}
        >
          <MessageSquare size={13} />
          <span>Discord</span>
        </button>
      </div>
    </div>
  );
};
