import React, { useState, useRef, useEffect } from 'react';
import { Search, Bell, Menu, ChevronDown, Crown } from 'lucide-react';
import { DashboardUser, DashboardNotification } from '../../../types/dashboard';
import { NotificationPanel } from './NotificationPanel';
import { ProfileDropdown } from './ProfileDropdown';

interface DashboardHeaderProps {
  user: DashboardUser;
  notifications: DashboardNotification[];
  onMobileMenuToggle: () => void;
  onLogout: () => void;
  searchQuery: string;
  onSearchChange: (query: string) => void;
  onMarkAllNotificationsRead: () => void;
}

export const DashboardHeader: React.FC<DashboardHeaderProps> = ({
  user,
  notifications,
  onMobileMenuToggle,
  onLogout,
  searchQuery,
  onSearchChange,
  onMarkAllNotificationsRead,
}) => {
  const [profileOpen, setProfileOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const profileRef = useRef<HTMLDivElement>(null);
  const notificationsRef = useRef<HTMLDivElement>(null);

  const safeNotifications = Array.isArray(notifications) ? notifications : [];
  const unreadCount = safeNotifications.filter((n) => !n.read).length;

  // Reset menus immediately on user change or logout
  useEffect(() => {
    setProfileOpen(false);
    setNotificationsOpen(false);
  }, [user.id]);

  // Close dropdowns when clicking outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setProfileOpen(false);
      }
      if (notificationsRef.current && !notificationsRef.current.contains(e.target as Node)) {
        setNotificationsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  return (
    <header
      style={{
        height: '70px',
        backgroundColor: 'rgba(14, 15, 20, 0.75)',
        backdropFilter: 'blur(20px)',
        WebkitBackdropFilter: 'blur(20px)',
        borderBottom: '1px solid rgba(255, 255, 255, 0.08)',
        padding: '0 1.5rem',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '1rem',
        position: 'sticky',
        top: 0,
        zIndex: 40,
        boxSizing: 'border-box',
      }}
    >
      {/* Left: Mobile Menu Button + Honest Search Status */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', flex: 1, maxWidth: '520px' }}>
        {/* Mobile Hamburger Button */}
        <button
          type="button"
          onClick={onMobileMenuToggle}
          className="dashboard-mobile-menu-btn"
          style={{
            display: 'none',
            background: 'none',
            border: 'none',
            color: '#F4F4F5',
            cursor: 'pointer',
            padding: '6px',
            borderRadius: '8px',
          }}
          aria-label="Open sidebar"
        >
          <Menu size={22} />
        </button>

        {/* Global Search Box — explicitly marked unavailable until backend cross-section search exists */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.65rem',
            backgroundColor: 'rgba(20, 21, 27, 0.45)',
            backdropFilter: 'blur(12px)',
            WebkitBackdropFilter: 'blur(12px)',
            border: '1px solid rgba(255, 255, 255, 0.06)',
            borderRadius: '10px',
            padding: '0.45rem 0.85rem',
            width: '100%',
            opacity: 0.75,
          }}
          title="Global cross-portal search is unavailable; use filters inside each workspace"
        >
          <Search size={16} color="#71717A" style={{ flexShrink: 0 }} />
          <input
            type="text"
            placeholder="Global search unavailable — use page filters"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            disabled
            aria-label="Global search unavailable"
            style={{
              background: 'transparent',
              border: 'none',
              outline: 'none',
              color: '#A1A1AA',
              fontSize: '0.82rem',
              width: '100%',
              cursor: 'not-allowed',
            }}
          />
          <span
            style={{
              fontSize: '0.65rem',
              fontWeight: 700,
              backgroundColor: 'rgba(255, 255, 255, 0.05)',
              color: '#71717A',
              padding: '2px 6px',
              borderRadius: '4px',
              border: '1px solid rgba(255, 255, 255, 0.08)',
              flexShrink: 0,
              textTransform: 'uppercase',
            }}
            className="search-shortcut-badge"
          >
            Unavailable
          </span>
        </div>
      </div>

      {/* Right: Notification Bell + User Profile Dropdown */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
        {/* Notification Bell */}
        <div ref={notificationsRef} style={{ position: 'relative' }}>
          <button
            type="button"
            onClick={() => {
              setNotificationsOpen(!notificationsOpen);
              setProfileOpen(false);
            }}
            style={{
              width: '40px',
              height: '40px',
              borderRadius: '10px',
              backgroundColor: notificationsOpen ? 'rgba(214, 166, 0, 0.15)' : 'rgba(20, 21, 27, 0.65)',
              backdropFilter: 'blur(12px)',
              WebkitBackdropFilter: 'blur(12px)',
              border: '1px solid',
              borderColor: notificationsOpen ? '#D6A600' : 'rgba(255, 255, 255, 0.08)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              color: '#F4F4F5',
              position: 'relative',
              transition: 'all 0.15s ease',
            }}
            aria-label="View notifications"
          >
            <Bell size={18} color={notificationsOpen ? '#D6A600' : '#A1A1AA'} />
            {unreadCount > 0 && (
              <span
                style={{
                  position: 'absolute',
                  top: '8px',
                  right: '8px',
                  width: '8px',
                  height: '8px',
                  borderRadius: '50%',
                  backgroundColor: '#D6A600',
                  boxShadow: '0 0 8px #D6A600',
                }}
              />
            )}
          </button>

          {notificationsOpen && (
            <NotificationPanel
              notifications={safeNotifications}
              onClose={() => setNotificationsOpen(false)}
              onMarkAllAsRead={onMarkAllNotificationsRead}
              onItemClick={(_id) => {
                setNotificationsOpen(false);
              }}
            />
          )}
        </div>

        {/* User Profile Pill Trigger */}
        <div ref={profileRef} style={{ position: 'relative' }}>
          <button
            type="button"
            onClick={() => {
              setProfileOpen(!profileOpen);
              setNotificationsOpen(false);
            }}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.65rem',
              backgroundColor: profileOpen ? 'rgba(32, 33, 42, 0.75)' : 'rgba(20, 21, 27, 0.65)',
              backdropFilter: 'blur(12px)',
              WebkitBackdropFilter: 'blur(12px)',
              border: '1px solid',
              borderColor: profileOpen ? '#D6A600' : 'rgba(255, 255, 255, 0.08)',
              borderRadius: '10px',
              padding: '0.35rem 0.65rem',
              cursor: 'pointer',
              transition: 'all 0.15s ease',
            }}
            aria-expanded={profileOpen}
          >
            {/* Avatar Initials Badge */}
            <div
              style={{
                width: '32px',
                height: '32px',
                borderRadius: '8px',
                backgroundColor: '#191A21',
                border: '1px solid #D6A600',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontWeight: 900,
                fontSize: '0.85rem',
                color: '#D6A600',
                flexShrink: 0,
              }}
            >
              {user.displayName.substring(0, 2).toUpperCase()}
            </div>

            {/* Username & Role Badge */}
            <div style={{ textAlign: 'left', display: 'flex', flexDirection: 'column' }} className="header-user-text">
              <span style={{ fontSize: '0.85rem', fontWeight: 800, color: '#F4F4F5', lineHeight: 1.2 }}>
                {user.displayName}
              </span>
              <span
                style={{
                  fontSize: '0.65rem',
                  fontWeight: 800,
                  color: '#D6A600',
                  textTransform: 'uppercase',
                  letterSpacing: '0.04em',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '3px',
                }}
              >
                <Crown size={10} color="#D6A600" />
                {user.role}
              </span>
            </div>

            <ChevronDown
              size={14}
              color="#A1A1AA"
              style={{
                transform: profileOpen ? 'rotate(180deg)' : 'none',
                transition: 'transform 0.2s ease',
              }}
            />
          </button>

          {profileOpen && (
            <ProfileDropdown
              user={user}
              onClose={() => setProfileOpen(false)}
              onLogout={onLogout}
            />
          )}
        </div>
      </div>

      <style>{`
        @media (max-width: 960px) {
          .dashboard-mobile-menu-btn {
            display: flex !important;
          }
        }
        @media (max-width: 600px) {
          .search-shortcut-badge {
            display: none !important;
          }
          .header-user-text {
            display: none !important;
          }
        }
      `}</style>
    </header>
  );
};
