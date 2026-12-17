import React from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Clock, DollarSign, ShieldCheck, ArrowRight, Activity } from 'lucide-react';
import { RecentActivityItem } from '../../types/dashboard';

interface RecentActivitySectionProps {
  activities: RecentActivityItem[];
}

export const RecentActivitySection: React.FC<RecentActivitySectionProps> = ({ activities = [] }) => {
  const safeActivities = Array.isArray(activities) ? activities : [];

  const getIcon = (item: RecentActivityItem) => {
    switch (item.type) {
      case 'order_completed':
        return <CheckCircle2 size={16} color="#36C98F" />;
      case 'withdrawal_pending':
        return <Clock size={16} color="#F5B942" />;
      case 'order_payment':
        return <DollarSign size={16} color="#36C98F" />;
      case 'kyc_verified':
      default:
        return <ShieldCheck size={16} color="#38BDF8" />;
    }
  };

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
              backgroundColor: 'rgba(214, 166, 0, 0.12)',
              border: '1px solid rgba(214, 166, 0, 0.3)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Activity size={16} color="#D6A600" />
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
            Recent Activity
          </h3>
        </div>

        <Link
          to="/wallet"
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

      {/* ─── Activities List ─────────────────────────────────────────────── */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
        {safeActivities.length === 0 ? (
          <div
            style={{
              padding: '1.5rem 1rem',
              textAlign: 'center',
              backgroundColor: '#14151B',
              borderRadius: '10px',
              border: '1px dashed #292A33',
            }}
          >
            <p style={{ margin: 0, color: '#71717A', fontSize: '0.85rem' }}>
              No recent activity recorded.
            </p>
          </div>
        ) : (
          safeActivities.map((act) => (
          <div
            key={act.id}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '0.75rem 0.95rem',
              backgroundColor: 'rgba(20, 21, 27, 0.65)',
              backdropFilter: 'blur(12px)',
              WebkitBackdropFilter: 'blur(12px)',
              border: '1px solid rgba(255, 255, 255, 0.06)',
              borderRadius: '10px',
              transition: 'all 0.15s ease',
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.backgroundColor = 'rgba(32, 33, 42, 0.8)';
              e.currentTarget.style.borderColor = 'rgba(255, 255, 255, 0.15)';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.backgroundColor = 'rgba(20, 21, 27, 0.65)';
              e.currentTarget.style.borderColor = 'rgba(255, 255, 255, 0.06)';
            }}
          >
            {/* Left: Icon + Title & Description */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', minWidth: 0, flex: 1 }}>
              <div
                style={{
                  width: '32px',
                  height: '32px',
                  borderRadius: '8px',
                  backgroundColor: '#191A21',
                  border: '1px solid #292A33',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                {getIcon(act)}
              </div>

              <div style={{ minWidth: 0, flex: 1 }}>
                <div
                  style={{
                    fontSize: '0.84rem',
                    fontWeight: 700,
                    color: '#F4F4F5',
                    marginBottom: '2px',
                  }}
                >
                  {act.title}
                </div>
                <div
                  style={{
                    fontSize: '0.74rem',
                    color: '#A1A1AA',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}
                >
                  {act.description}
                </div>
              </div>
            </div>

            {/* Right: Amount & Timestamp */}
            <div style={{ textAlign: 'right', flexShrink: 0, marginLeft: '0.85rem' }}>
              {act.amount && (
                <div
                  style={{
                    fontSize: '0.88rem',
                    fontWeight: 800,
                    color: act.statusColor,
                  }}
                >
                  {act.amount}
                </div>
              )}
              <div style={{ fontSize: '0.7rem', color: '#71717A', marginTop: '2px' }}>
                {act.timestamp}
              </div>
            </div>
          </div>
        )))}
      </div>
    </div>
  );
};
