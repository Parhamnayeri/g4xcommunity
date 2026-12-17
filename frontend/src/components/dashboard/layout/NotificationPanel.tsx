import React from 'react';
import { Bell, Check, Clock, Package, DollarSign, Info } from 'lucide-react';
import { DashboardNotification } from '../../../types/dashboard';

interface NotificationPanelProps {
  notifications: DashboardNotification[];
  onClose: () => void;
  onMarkAllAsRead: () => void;
  onItemClick: (id: number) => void;
}

export const NotificationPanel: React.FC<NotificationPanelProps> = ({
  notifications = [],
  onClose: _onClose,
  onMarkAllAsRead,
  onItemClick,
}) => {
  const safeNotifications = Array.isArray(notifications) ? notifications : [];
  const unreadCount = safeNotifications.filter((n) => !n.read).length;

  return (
    <div
      style={{
        position: 'absolute',
        top: '120%',
        right: 0,
        width: '340px',
        maxWidth: '90vw',
        backgroundColor: '#191A21',
        border: '1px solid #292A33',
        borderRadius: '14px',
        boxShadow: '0 20px 45px rgba(0, 0, 0, 0.75)',
        zIndex: 150,
        overflow: 'hidden',
        animation: 'popoverFadeIn 0.18s cubic-bezier(0.16, 1, 0.3, 1)',
      }}
    >
      {/* Header */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '0.85rem 1rem',
          borderBottom: '1px solid #292A33',
          backgroundColor: '#14151B',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <Bell size={16} color="#D6A600" />
          <span style={{ fontSize: '0.9rem', fontWeight: 800, color: '#F4F4F5' }}>
            Notifications
          </span>
          {unreadCount > 0 && (
            <span
              style={{
                fontSize: '0.7rem',
                fontWeight: 800,
                backgroundColor: 'rgba(214, 166, 0, 0.2)',
                color: '#D6A600',
                padding: '1px 6px',
                borderRadius: '999px',
                border: '1px solid rgba(214, 166, 0, 0.4)',
              }}
            >
              {unreadCount} new
            </span>
          )}
        </div>

        {unreadCount > 0 && (
          <button
            type="button"
            onClick={onMarkAllAsRead}
            style={{
              background: 'none',
              border: 'none',
              color: '#A1A1AA',
              fontSize: '0.75rem',
              fontWeight: 600,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '4px',
              padding: '2px 6px',
              borderRadius: '4px',
            }}
            onMouseEnter={(e) => (e.currentTarget.style.color = '#D6A600')}
            onMouseLeave={(e) => (e.currentTarget.style.color = '#A1A1AA')}
          >
            <Check size={12} />
            <span>Mark read</span>
          </button>
        )}
      </div>

      {/* Notifications List */}
      <div style={{ maxHeight: '340px', overflowY: 'auto' }}>
        {safeNotifications.length === 0 ? (
          <div style={{ padding: '1.75rem 1rem', textAlign: 'center', color: '#71717A', fontSize: '0.82rem', lineHeight: 1.5 }}>
            No notifications — live portal alerts are unavailable here yet. Use Exchange or Orders pages for status updates.
          </div>
        ) : (
          safeNotifications.map((item) => {
            const getIcon = () => {
              switch (item.type) {
                case 'order':
                  return <Package size={15} color="#36C98F" />;
                case 'finance':
                  return <DollarSign size={15} color="#D6A600" />;
                default:
                  return <Info size={15} color="#38BDF8" />;
              }
            };

            return (
              <div
                key={item.id}
                onClick={() => onItemClick(item.id)}
                style={{
                  display: 'flex',
                  gap: '0.75rem',
                  padding: '0.85rem 1rem',
                  borderBottom: '1px solid rgba(41, 42, 51, 0.5)',
                  backgroundColor: item.read ? 'transparent' : 'rgba(214, 166, 0, 0.04)',
                  cursor: 'pointer',
                  transition: 'background-color 0.15s ease',
                  position: 'relative',
                }}
                onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = '#20212A')}
                onMouseLeave={(e) =>
                  (e.currentTarget.style.backgroundColor = item.read ? 'transparent' : 'rgba(214, 166, 0, 0.04)')
                }
              >
                {!item.read && (
                  <span
                    style={{
                      position: 'absolute',
                      left: '4px',
                      top: '50%',
                      transform: 'translateY(-50%)',
                      width: '4px',
                      height: '4px',
                      borderRadius: '50%',
                      backgroundColor: '#D6A600',
                    }}
                  />
                )}

                <div
                  style={{
                    width: '32px',
                    height: '32px',
                    borderRadius: '8px',
                    backgroundColor: '#14151B',
                    border: '1px solid #292A33',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  {getIcon()}
                </div>

                <div style={{ flex: 1, minWidth: 0 }}>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'baseline',
                      marginBottom: '2px',
                    }}
                  >
                    <h5
                      style={{
                        margin: 0,
                        fontSize: '0.82rem',
                        fontWeight: item.read ? 600 : 700,
                        color: '#F4F4F5',
                      }}
                    >
                      {item.title}
                    </h5>
                    <span
                      style={{
                        fontSize: '0.68rem',
                        color: '#71717A',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '2px',
                        flexShrink: 0,
                      }}
                    >
                      <Clock size={10} />
                      {item.timeAgo}
                    </span>
                  </div>

                  <p
                    style={{
                      margin: 0,
                      fontSize: '0.75rem',
                      color: '#A1A1AA',
                      lineHeight: 1.35,
                    }}
                  >
                    {item.message}
                  </p>
                </div>
              </div>
            );
          })
        )}
      </div>

      <style>{`
        @keyframes popoverFadeIn {
          from { opacity: 0; transform: translateY(-8px); }
          to { opacity: 1; transform: translateY(0); }
        }
      `}</style>
    </div>
  );
};
