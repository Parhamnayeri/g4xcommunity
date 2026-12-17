import React, { useState, useMemo } from 'react';
import { Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { LoadingState } from '../ui/LoadingState';
import { Header } from './Header';
import { Footer } from './Footer';
import { DashboardSidebar } from '../dashboard/layout/DashboardSidebar';
import { DashboardHeader } from '../dashboard/layout/DashboardHeader';
import { RewardsModal } from '../dashboard/RewardsModal';
import type {
  DashboardNotification,
  DashboardUser,
} from '../../types/dashboard';

export const DashboardLayout: React.FC = () => {
  const { user, status, logout, loginUrl } = useAuth();
  const navigate = useNavigate();

  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [rewardsOpen, setRewardsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [notifications, setNotifications] = useState<DashboardNotification[]>([]);

  const currentUser: DashboardUser = useMemo(() => {
    const primaryRole = (user?.roles?.[0] || 'member').toUpperCase();
    const roleSummary = user?.roles?.length ? user.roles.slice(0, 2).join(' / ').toUpperCase() : 'MEMBER';
    return {
      id: user?.discordId || '',
      username: user?.username || 'member',
      displayName: user?.displayName || user?.username || 'Member',
      avatarUrl: '',
      role: primaryRole,
      roleBadge: roleSummary,
      vendorTier: user?.advertiserRank || 'G4X Member',
      email: '',
      discordTag: user?.username ? `@${user.username}` : '',
      memberSince: '',
    };
  }, [user]);

  const handleMarkAllRead = () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  };

  React.useEffect(() => {
    setIsMobileOpen(false);
    setRewardsOpen(false);
    setSearchQuery('');
    setNotifications([]);
  }, [user?.discordId]);

  if (status === 'loading') {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', minHeight: '100vh' }}>
        <Header />
        <main style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <LoadingState message="Verifying session and permissions..." />
        </main>
        <Footer />
      </div>
    );
  }

  // Enforce strict authentication gate on protected layout (never bypassed)
  if (status === 'unauthenticated' || !user) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', minHeight: '100vh' }}>
        <Header />
        <main style={{ flex: 1, padding: '4rem 1.5rem', textAlign: 'center' }}>
          <div className="container" style={{ maxWidth: '500px' }}>
            <div className="card-surface" style={{ padding: '2.5rem' }}>
              <div
                style={{
                  width: '54px',
                  height: '54px',
                  borderRadius: '50%',
                  backgroundColor: 'rgba(124, 58, 237, 0.2)',
                  color: 'var(--primary-purple)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  margin: '0 auto 1.5rem',
                }}
              >
                🔒
              </div>
              <h2 style={{ marginBottom: '0.75rem', fontSize: '1.4rem' }}>Authentication Required</h2>
              <p style={{ marginBottom: '2rem', fontSize: '0.9rem' }}>
                You must sign in with your verified Discord account to access this section of the G4X Portal.
              </p>
              <a href={loginUrl} className="btn btn-cta" style={{ width: '100%' }}>
                Sign In with Discord
              </a>
            </div>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  return (
    <div
      style={{
        display: 'flex',
        minHeight: '100vh',
        backgroundColor: 'transparent',
        color: '#F4F4F5',
        fontFamily: 'Inter, system-ui, sans-serif',
      }}
    >
      <DashboardSidebar
        isMobileOpen={isMobileOpen}
        onMobileClose={() => setIsMobileOpen(false)}
        onLearnMoreClick={() => setRewardsOpen(true)}
        isCollapsed={isCollapsed}
        onToggleCollapse={() => setIsCollapsed(!isCollapsed)}
      />

      <div
        style={{
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          minWidth: 0,
          backgroundColor: 'transparent',
        }}
      >
        <DashboardHeader
          user={currentUser}
          notifications={notifications}
          onMobileMenuToggle={() => setIsMobileOpen(true)}
          onLogout={() => {
            logout();
            navigate('/');
          }}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          onMarkAllNotificationsRead={handleMarkAllRead}
        />

        <main
          style={{
            flex: 1,
            padding: '1.75rem 2rem',
            width: '100%',
            maxWidth: '1600px',
            margin: '0 auto',
            boxSizing: 'border-box',
          }}
          className="dashboard-main-content-container"
        >
          <Outlet />
        </main>
      </div>

      {rewardsOpen && (
        <RewardsModal
          advertiserRank={user?.advertiserRank}
          onClose={() => setRewardsOpen(false)}
        />
      )}

      <style>{`
        @media (max-width: 768px) {
          .dashboard-main-content-container {
            padding: 1.25rem 0.85rem !important;
          }
        }
        @media (max-width: 480px) {
          .dashboard-main-content-container {
            padding: 0.85rem 0.5rem !important;
          }
        }
      `}</style>
    </div>
  );
};
export default DashboardLayout;
