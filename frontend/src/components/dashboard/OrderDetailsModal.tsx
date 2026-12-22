import React from 'react';
import { X, Gamepad2, User, MessageSquare, Copy } from 'lucide-react';
import { ActiveOrder } from '../../types/dashboard';

interface OrderDetailsModalProps {
  order: ActiveOrder;
  onClose: () => void;
}

export const OrderDetailsModal: React.FC<OrderDetailsModalProps> = ({ order, onClose }) => {
  const [copied, setCopied] = React.useState(false);

  const handleCopyRef = () => {
    navigator.clipboard.writeText(order.orderRef);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 2000,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '1rem',
      }}
    >
      {/* Backdrop */}
      <div
        onClick={onClose}
        style={{
          position: 'fixed',
          inset: 0,
          backgroundColor: 'rgba(5, 6, 10, 0.85)',
          backdropFilter: 'blur(12px)',
          WebkitBackdropFilter: 'blur(12px)',
        }}
      />

      {/* Modal Surface */}
      <div
        style={{
          position: 'relative',
          width: '560px',
          maxWidth: '100%',
          background: 'linear-gradient(135deg, rgba(20, 21, 27, 0.78) 0%, rgba(30, 20, 45, 0.72) 100%)',
          backdropFilter: 'blur(24px)',
          WebkitBackdropFilter: 'blur(24px)',
          border: '1px solid rgba(255, 255, 255, 0.12)',
          borderRadius: '16px',
          boxShadow: '0 24px 60px rgba(0, 0, 0, 0.8), 0 0 35px rgba(68, 14, 98, 0.35)',
          overflow: 'hidden',
          zIndex: 2001,
          animation: 'modalZoomIn 0.2s cubic-bezier(0.16, 1, 0.3, 1)',
        }}
      >
        {/* Modal Header */}
        <div
          style={{
            padding: '1.25rem 1.5rem',
            borderBottom: '1px solid rgba(255, 255, 255, 0.08)',
            backgroundColor: 'rgba(255, 255, 255, 0.04)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
            <div
              style={{
                width: '32px',
                height: '32px',
                borderRadius: '8px',
                backgroundColor: 'rgba(214, 166, 0, 0.12)',
                border: '1px solid rgba(214, 166, 0, 0.3)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Gamepad2 size={18} color="#D6A600" />
            </div>

            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800, color: '#F4F4F5' }}>
                  Order Details
                </h3>
                <span
                  style={{
                    fontFamily: 'monospace',
                    fontSize: '0.75rem',
                    color: '#D6A600',
                    fontWeight: 700,
                  }}
                >
                  #{order.orderRef}
                </span>
              </div>
              <span style={{ fontSize: '0.75rem', color: '#71717A' }}>
                {order.game} • {order.serviceTitle}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            style={{
              background: 'none',
              border: 'none',
              color: '#A1A1AA',
              cursor: 'pointer',
              padding: '4px',
              borderRadius: '6px',
            }}
            onMouseEnter={(e) => (e.currentTarget.style.color = '#F4F4F5')}
            onMouseLeave={(e) => (e.currentTarget.style.color = '#A1A1AA')}
            aria-label="Close modal"
          >
            <X size={20} />
          </button>
        </div>

        {/* Modal Body */}
        <div style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          {/* Key Metrics Strip */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: '1fr 1fr 1fr',
              gap: '0.75rem',
              backgroundColor: '#14151B',
              padding: '1rem',
              borderRadius: '12px',
              border: '1px solid #292A33',
            }}
          >
            <div>
              <div style={{ fontSize: '0.7rem', color: '#71717A', textTransform: 'uppercase' }}>Status</div>
              <div style={{ fontSize: '0.9rem', fontWeight: 800, color: order.statusColor, marginTop: '2px' }}>
                {order.status}
              </div>
            </div>

            <div>
              <div style={{ fontSize: '0.7rem', color: '#71717A', textTransform: 'uppercase' }}>Payout</div>
              <div style={{ fontSize: '0.95rem', fontWeight: 900, color: '#D6A600', marginTop: '2px' }}>
                {order.earnings}
              </div>
            </div>

            <div>
              <div style={{ fontSize: '0.7rem', color: '#71717A', textTransform: 'uppercase' }}>Deadline</div>
              <div style={{ fontSize: '0.9rem', fontWeight: 700, color: '#F4F4F5', marginTop: '2px' }}>
                {order.remainingTime}
              </div>
            </div>
          </div>

          {/* Progress Bar (authoritative run progress only) */}
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', marginBottom: '4px' }}>
              <span style={{ color: '#A1A1AA' }}>Execution Progress</span>
              <span style={{ color: order.progressPercentage !== null ? '#D6A600' : '#71717A', fontWeight: 800 }}>
                {order.progressPercentage !== null ? `${order.progressPercentage}%` : 'Not tracked by run count'}
              </span>
            </div>
            {order.progressPercentage !== null ? (
              <div
                style={{
                  width: '100%',
                  height: '6px',
                  borderRadius: '999px',
                  backgroundColor: '#14151B',
                  overflow: 'hidden',
                  border: '1px solid #292A33',
                }}
              >
                <div
                  style={{
                    width: `${Math.max(0, Math.min(100, order.progressPercentage))}%`,
                    height: '100%',
                    backgroundColor: '#D6A600',
                    borderRadius: '999px',
                  }}
                />
              </div>
            ) : (
              <div
                style={{
                  fontSize: '0.72rem',
                  color: '#71717A',
                  padding: '0.4rem 0.65rem',
                  backgroundColor: '#14151B',
                  borderRadius: '8px',
                  border: '1px solid #292A33',
                }}
              >
                Run count telemetry unavailable for this order type.
              </div>
            )}
          </div>

          {/* Customer & Discord Details */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '0.65rem 0.85rem',
                backgroundColor: '#14151B',
                borderRadius: '8px',
                border: '1px solid #292A33',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.82rem', color: '#A1A1AA' }}>
                <User size={15} color="#A1A1AA" />
                <span>Customer Handle:</span>
              </div>
              <span style={{ fontSize: '0.82rem', fontWeight: 700, color: '#F4F4F5' }}>
                {order.customerName}
              </span>
            </div>

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '0.65rem 0.85rem',
                backgroundColor: '#14151B',
                borderRadius: '8px',
                border: '1px solid #292A33',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.82rem', color: '#A1A1AA' }}>
                <MessageSquare size={15} color="#818cf8" />
                <span>Discord Coordination:</span>
              </div>
              <a
                href={order.discordUrl}
                target="_blank"
                rel="noreferrer"
                style={{
                  fontSize: '0.82rem',
                  fontWeight: 700,
                  color: '#818cf8',
                  textDecoration: 'none',
                }}
              >
                {order.discordChannel}
              </a>
            </div>
          </div>

          {/* Operational Notes */}
          <div>
            <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#71717A', marginBottom: '4px' }}>
              Execution Notes:
            </div>
            <div
              style={{
                padding: '0.75rem',
                backgroundColor: '#14151B',
                borderRadius: '8px',
                border: '1px solid #292A33',
                fontSize: '0.8rem',
                color: '#D4D4D8',
                lineHeight: 1.45,
              }}
            >
              {order.notes}
            </div>
          </div>
        </div>

        {/* Modal Footer */}
        <div
          style={{
            padding: '1rem 1.5rem',
            borderTop: '1px solid #292A33',
            backgroundColor: '#14151B',
            display: 'flex',
            justifyContent: 'flex-end',
            gap: '0.75rem',
          }}
        >
          <button
            type="button"
            onClick={handleCopyRef}
            style={{
              padding: '0.55rem 1rem',
              borderRadius: '8px',
              backgroundColor: '#191A21',
              color: '#F4F4F5',
              border: '1px solid #292A33',
              fontSize: '0.82rem',
              fontWeight: 700,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '0.4rem',
            }}
          >
            <Copy size={14} />
            <span>{copied ? 'Copied!' : 'Copy Reference'}</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            style={{
              padding: '0.55rem 1.25rem',
              borderRadius: '8px',
              backgroundColor: '#D6A600',
              color: '#0B0C10',
              border: 'none',
              fontSize: '0.82rem',
              fontWeight: 800,
              cursor: 'pointer',
            }}
          >
            Close Details
          </button>
        </div>
      </div>

      <style>{`
        @keyframes modalZoomIn {
          from { opacity: 0; transform: scale(0.96); }
          to { opacity: 1; transform: scale(1); }
        }
      `}</style>
    </div>
  );
};
