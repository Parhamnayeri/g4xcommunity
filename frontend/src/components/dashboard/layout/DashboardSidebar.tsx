import React, { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  Wallet,
  CreditCard,
  User,
  Settings,
  ChevronLeft,
  ChevronRight,
  TrendingUp,
  Sparkles,
  ShieldCheck,
  Crown,
  Megaphone,
  Briefcase,
  FileCheck,
  Bot,
  X,
  ExternalLink,
} from 'lucide-react';
import { SidebarItem } from './SidebarItem';
import { useAuth } from '../../../hooks/useAuth';

interface DashboardSidebarProps {
  isMobileOpen: boolean;
  onMobileClose: () => void;
  onLearnMoreClick: () => void;
  isCollapsed: boolean;
  onToggleCollapse: () => void;
}

export const DashboardSidebar: React.FC<DashboardSidebarProps> = ({
  isMobileOpen,
  onMobileClose,
  onLearnMoreClick,
  isCollapsed,
  onToggleCollapse,
}) => {
  const { hasRole } = useAuth();
  const location = useLocation();
  const [showMorePortals, setShowMorePortals] = useState(false);

  const canUseWallet = hasRole('advertiser', 'exchanger', 'booster', 'pilot', 'staff', 'manager', 'management', 'admin', 'owner');
  const canUseAdvertiser = hasRole('advertiser', 'admin', 'owner', 'staff', 'manager', 'management');
  const canUseCommands = hasRole('advertiser', 'exchanger', 'staff', 'manager', 'management', 'admin', 'owner');
  const canUseStaff = hasRole('staff', 'manager', 'management', 'admin', 'owner');
  const canUseManagement = hasRole('manager', 'management', 'admin', 'owner');
  const canUseKycReview = hasRole('owner', 'admin', 'manager', 'management');
  const canUseAdmin = hasRole('admin', 'manager', 'management', 'owner');
  const canUseOwner = hasRole('owner');

  const sidebarContent = (
    <aside
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        backgroundColor: 'rgba(14, 15, 20, 0.75)',
        backdropFilter: 'blur(20px)',
        WebkitBackdropFilter: 'blur(20px)',
        borderRight: '1px solid rgba(255, 255, 255, 0.08)',
        padding: isCollapsed ? '1.25rem 0.5rem' : '1.25rem 0.85rem',
        width: isCollapsed ? '76px' : '240px',
        transition: 'width 0.22s cubic-bezier(0.16, 1, 0.3, 1), padding 0.22s ease',
        boxSizing: 'border-box',
        overflowY: 'auto',
        overflowX: 'hidden',
        position: 'relative',
        zIndex: 50,
      }}
    >
      {/* Brand Logo & Header */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: isCollapsed ? 'center' : 'space-between',
          marginBottom: '1.75rem',
          paddingBottom: '1rem',
          borderBottom: '1px solid #292A33',
        }}
      >
        <Link
          to="/"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.65rem',
            textDecoration: 'none',
          }}
        >
          <div
            style={{
              width: '36px',
              height: '36px',
              borderRadius: '9px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
              filter: 'drop-shadow(0 0 8px rgba(214, 166, 0, 0.45))',
            }}
          >
            <img
              src="/favicon.png"
              alt="G4X Core"
              style={{
                width: '32px',
                height: '32px',
                objectFit: 'contain',
              }}
              onError={(e) => {
                const target = e.currentTarget;
                if (!target.src.endsWith('/favicon.ico')) {
                  target.src = '/favicon.ico';
                }
              }}
            />
          </div>

          {!isCollapsed && (
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              <div
                style={{
                  fontSize: '1.1rem',
                  fontWeight: 900,
                  letterSpacing: '0.04em',
                  color: '#F4F4F5',
                  lineHeight: 1.1,
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px',
                }}
              >
                G4X <span style={{ color: '#D6A600' }}>CORE</span>
              </div>
              <div
                style={{
                  fontSize: '0.65rem',
                  fontWeight: 700,
                  textTransform: 'uppercase',
                  letterSpacing: '0.12em',
                  color: '#A1A1AA',
                }}
              >
                Gaming Services
              </div>
            </div>
          )}
        </Link>

        <button
          type="button"
          onClick={onMobileClose}
          className="mobile-close-btn"
          style={{
            display: 'none',
            background: 'none',
            border: 'none',
            color: '#A1A1AA',
            cursor: 'pointer',
            padding: '4px',
          }}
          aria-label="Close navigation"
        >
          <X size={20} />
        </button>
      </div>

      {/* Main Navigation */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
        {!isCollapsed && (
          <div
            style={{
              fontSize: '0.68rem',
              fontWeight: 800,
              textTransform: 'uppercase',
              letterSpacing: '0.09em',
              color: '#71717A',
              padding: '0 0.5rem 0.35rem',
            }}
          >
            Menu
          </div>
        )}

        <SidebarItem
          to="/dashboard"
          label="Overview"
          icon={LayoutDashboard}
          isCollapsed={isCollapsed}
          onClick={onMobileClose}
        />

        {canUseWallet && (
          <>
            <SidebarItem
              to="/wallet"
              label="Wallet"
              icon={Wallet}
              isCollapsed={isCollapsed}
              onClick={onMobileClose}
            />
            <SidebarItem
              to="/withdraw"
              label="Withdraw"
              icon={CreditCard}
              isCollapsed={isCollapsed}
              onClick={onMobileClose}
            />
          </>
        )}

        <SidebarItem
          to="/profile"
          label="My Profile"
          icon={User}
          isCollapsed={isCollapsed}
          onClick={onMobileClose}
        />

        <SidebarItem
          to="/booster/settings"
          label="Booster Hub"
          icon={Settings}
          isCollapsed={isCollapsed}
          onClick={onMobileClose}
        />

        <SidebarItem
          to="/exchange/dashboard"
          label="Trading Dashboard"
          icon={Sparkles}
          isCollapsed={isCollapsed}
          isActive={
            location.pathname.startsWith('/exchange/dashboard') ||
            location.pathname.startsWith('/exchange/orders') ||
            location.pathname.startsWith('/exchange/trades')
          }
          onClick={onMobileClose}
        />

        {/* Role-gated Portals Section */}
        {!isCollapsed && (
          <div style={{ marginTop: '0.75rem', paddingTop: '0.75rem', borderTop: '1px solid #292A33' }}>
            <button
              type="button"
              onClick={() => setShowMorePortals(!showMorePortals)}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                width: '100%',
                background: 'none',
                border: 'none',
                color: '#71717A',
                fontSize: '0.68rem',
                fontWeight: 800,
                textTransform: 'uppercase',
                letterSpacing: '0.09em',
                padding: '0 0.5rem 0.4rem',
                cursor: 'pointer',
              }}
            >
              <span>Portals</span>
              <span style={{ fontSize: '0.75rem' }}>{showMorePortals ? '▴' : '▾'}</span>
            </button>

            {showMorePortals && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem', marginTop: '0.25rem' }}>
                <SidebarItem
                  to="/exchange"
                  label="Exchange Overview"
                  icon={TrendingUp}
                  isCollapsed={isCollapsed}
                  isActive={
                    location.pathname === '/exchange' ||
                    location.pathname.startsWith('/exchange/transactions')
                  }
                  onClick={onMobileClose}
                />
                {canUseAdvertiser && (
                  <SidebarItem
                    to="/advertiser"
                    label="Advertiser Portal"
                    icon={Megaphone}
                    isCollapsed={isCollapsed}
                    onClick={onMobileClose}
                  />
                )}
                {canUseCommands && (
                  <SidebarItem
                    to="/discord-commands"
                    label="Discord Commands"
                    icon={Bot}
                    isCollapsed={isCollapsed}
                    onClick={onMobileClose}
                  />
                )}
                {canUseStaff && (
                  <SidebarItem
                    to="/staff"
                    label="Staff Operations"
                    icon={ShieldCheck}
                    isCollapsed={isCollapsed}
                    onClick={onMobileClose}
                  />
                )}
                {canUseManagement && (
                  <SidebarItem
                    to="/management"
                    label="Management"
                    icon={Briefcase}
                    isCollapsed={isCollapsed}
                    onClick={onMobileClose}
                  />
                )}
                {canUseKycReview && (
                  <SidebarItem
                    to="/KYCreview"
                    label="KYC Review"
                    icon={FileCheck}
                    isCollapsed={isCollapsed}
                    onClick={onMobileClose}
                  />
                )}
                {canUseAdmin && (
                  <SidebarItem
                    to="/admin"
                    label="Admin Hub"
                    icon={Crown}
                    badge="Admin"
                    badgeColor="#A78BFA"
                    isCollapsed={isCollapsed}
                    onClick={onMobileClose}
                  />
                )}
                {canUseOwner && (
                  <SidebarItem
                    to="/owner"
                    label="Owner Portal"
                    icon={Crown}
                    badge="Owner"
                    badgeColor="#D6A600"
                    isCollapsed={isCollapsed}
                    onClick={onMobileClose}
                  />
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Bottom Promotional Card */}
      {!isCollapsed && (
        <div
          style={{
            marginTop: '1.25rem',
            padding: '1rem',
            borderRadius: '12px',
            background: 'linear-gradient(135deg, rgba(25, 26, 33, 0.65) 0%, rgba(20, 21, 27, 0.55) 100%)',
            backdropFilter: 'blur(16px)',
            WebkitBackdropFilter: 'blur(16px)',
            border: '1px solid rgba(255, 255, 255, 0.08)',
            position: 'relative',
            overflow: 'hidden',
          }}
        >
          <div
            style={{
              position: 'absolute',
              top: '-15px',
              right: '-15px',
              width: '60px',
              height: '60px',
              background: 'radial-gradient(circle, rgba(214, 166, 0, 0.25) 0%, transparent 70%)',
              pointerEvents: 'none',
            }}
          />

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', marginBottom: '0.35rem' }}>
            <Sparkles size={15} color="#D6A600" />
            <h4
              style={{
                margin: 0,
                fontSize: '0.85rem',
                fontWeight: 800,
                color: '#F4F4F5',
                letterSpacing: '-0.01em',
              }}
            >
              Grow Your Gaming Business
            </h4>
          </div>

          <p
            style={{
              margin: '0 0 0.85rem 0',
              fontSize: '0.75rem',
              color: '#A1A1AA',
              lineHeight: 1.4,
            }}
          >
            Higher earnings, bigger opportunities.
          </p>

          <button
            type="button"
            onClick={onLearnMoreClick}
            style={{
              width: '100%',
              padding: '0.45rem 0.75rem',
              borderRadius: '8px',
              backgroundColor: '#D6A600',
              color: '#0B0C10',
              border: 'none',
              fontSize: '0.78rem',
              fontWeight: 800,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '0.35rem',
              transition: 'background-color 0.18s ease, transform 0.15s ease',
            }}
          >
            <span>Learn More</span>
            <ExternalLink size={12} />
          </button>
        </div>
      )}

      {/* Desktop Collapse Toggle */}
      <div
        style={{
          marginTop: '1rem',
          paddingTop: '0.75rem',
          borderTop: '1px solid #292A33',
          display: 'flex',
          justifyContent: isCollapsed ? 'center' : 'flex-end',
        }}
        className="desktop-collapse-container"
      >
        <button
          type="button"
          onClick={onToggleCollapse}
          style={{
            background: 'rgba(255, 255, 255, 0.04)',
            border: '1px solid #292A33',
            color: '#A1A1AA',
            borderRadius: '8px',
            width: '28px',
            height: '28px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            transition: 'all 0.15s ease',
          }}
          title={isCollapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
        >
          {isCollapsed ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
        </button>
      </div>

      <style>{`
        @media (max-width: 960px) {
          .desktop-collapse-container {
            display: none !important;
          }
          .mobile-close-btn {
            display: block !important;
          }
        }
      `}</style>
    </aside>
  );

  return (
    <>
      <div
        className="dashboard-sidebar-desktop"
        style={{
          height: '100vh',
          position: 'sticky',
          top: 0,
          flexShrink: 0,
        }}
      >
        {sidebarContent}
      </div>

      {isMobileOpen && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 1000,
            display: 'flex',
          }}
        >
          <div
            onClick={onMobileClose}
            style={{
              position: 'fixed',
              inset: 0,
              backgroundColor: 'rgba(0, 0, 0, 0.75)',
              backdropFilter: 'blur(6px)',
              WebkitBackdropFilter: 'blur(6px)',
            }}
          />
          <div
            style={{
              position: 'relative',
              width: '260px',
              maxWidth: '85vw',
              height: '100%',
              zIndex: 1001,
              animation: 'drawerSlideIn 0.25s cubic-bezier(0.16, 1, 0.3, 1)',
            }}
          >
            {sidebarContent}
          </div>
          <style>{`
            @keyframes drawerSlideIn {
              from { transform: translateX(-100%); }
              to { transform: translateX(0); }
            }
          `}</style>
        </div>
      )}

      <style>{`
        @media (max-width: 960px) {
          .dashboard-sidebar-desktop {
            display: none !important;
          }
        }
      `}</style>
    </>
  );
};
