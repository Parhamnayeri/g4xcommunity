import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Logo } from '../brand/Logo';
import { useAuth } from '../../hooks/useAuth';
import { Button } from '../ui/Button';

export const Header: React.FC = () => {
  const { user, status, logout, hasRole, loginUrl } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const [userDropdownOpen, setUserDropdownOpen] = useState(false);
  const [portalsDropdownOpen, setPortalsDropdownOpen] = useState(false);

  const canWallet = hasRole('advertiser', 'exchanger', 'booster', 'pilot', 'staff', 'manager', 'management', 'admin', 'owner');
  const canAdvertiser = hasRole('advertiser', 'admin', 'owner', 'staff', 'manager', 'management');
  const canCommands = hasRole('advertiser', 'exchanger', 'staff', 'manager', 'management', 'admin', 'owner');
  const canStaff = hasRole('staff', 'manager', 'management', 'admin', 'owner');
  const canManagement = hasRole('manager', 'management', 'admin', 'owner');
  const canKycReview = hasRole('owner', 'admin', 'manager', 'management');
  const canAdmin = hasRole('admin', 'manager', 'management', 'owner');
  const canOwner = hasRole('owner');

  return (
    <header
      style={{
        position: 'sticky',
        top: 0,
        zIndex: 50,
        backgroundColor: 'rgba(13, 11, 18, 0.5)',
        backdropFilter: 'blur(16px)',
        WebkitBackdropFilter: 'blur(16px)',
        borderBottom: '1px solid var(--border-subtle)',
        transition: 'all 0.2s ease',
      }}
    >
      <div
        className="container"
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          height: '74px',
        }}
      >
        <Logo />

        {/* Desktop Navigation Links */}
        <nav
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '1.25rem',
          }}
          className="desktop-nav"
        >
          <Link to="/" className="header-nav-link">
            Home
          </Link>
          <a href="/#services" className="header-nav-link">
            Services
          </a>
          <a href="/#recruitment" className="header-nav-link">
            Join Team
          </a>
          <Link to="/rules" className="header-nav-link">
            Rules
          </Link>
          <Link to="/privacy" className="header-nav-link">
            Privacy
          </Link>

          {/* Role-Gated Portals Dropdown (Authenticated users only) */}
          {status === 'authenticated' && user && (
            <div
              style={{ position: 'relative' }}
              onMouseEnter={() => setPortalsDropdownOpen(true)}
              onMouseLeave={() => setPortalsDropdownOpen(false)}
            >
              <button
                type="button"
                onClick={() => setPortalsDropdownOpen(!portalsDropdownOpen)}
                className="header-nav-link"
                style={{
                  background: 'linear-gradient(135deg, rgba(124, 58, 237, 0.22), rgba(168, 85, 247, 0.12))',
                  border: '1px solid rgba(168, 85, 247, 0.4)',
                  borderRadius: '8px',
                  color: '#f3e8ff',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.4rem',
                  fontWeight: 700,
                  padding: '0.4rem 0.85rem',
                }}
              >
                <span style={{ fontSize: '1rem' }}>⚡</span>
                <span>Portals</span>
                <svg
                  width="12"
                  height="12"
                  viewBox="0 0 20 20"
                  fill="currentColor"
                  style={{
                    transform: portalsDropdownOpen ? 'rotate(180deg)' : 'none',
                    transition: 'transform 0.2s ease',
                  }}
                >
                  <path fillRule="evenodd" d="M5.293 7.293a1 1 0 011.414 0L10 10.586l3.293-3.293a1 1 0 111.414 1.414l-4 4a1 1 0 01-1.414 0l-4-4a1 1 0 010-1.414z" clipRule="evenodd" />
                </svg>
              </button>

              {portalsDropdownOpen && (
                <div
                  style={{
                    position: 'absolute',
                    top: '100%',
                    right: '-120px',
                    paddingTop: '0.5rem',
                    zIndex: 200,
                    width: '620px',
                    maxWidth: '90vw',
                  }}
                >
                  <div
                    style={{
                      backgroundColor: '#120f1d',
                      border: '1px solid rgba(168, 85, 247, 0.35)',
                      borderRadius: '12px',
                      boxShadow: '0 16px 40px rgba(0, 0, 0, 0.7), 0 0 20px rgba(124, 58, 237, 0.2)',
                      padding: '1.25rem',
                      display: 'grid',
                      gridTemplateColumns: '1fr 1fr',
                      gap: '1rem',
                    }}
                  >
                    {/* Column 1: Core & Finance */}
                    <div>
                      <div style={{ fontSize: '0.72rem', fontWeight: 800, color: '#c084fc', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: '0.5rem' }}>
                        💼 Member &amp; Finance
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                        <Link to="/dashboard" onClick={() => setPortalsDropdownOpen(false)} className="portal-dropdown-item">
                          <span className="portal-icon">📊</span>
                          <div>
                            <div className="portal-title">Member Dashboard</div>
                            <div className="portal-sub">Overview, earnings &amp; active orders</div>
                          </div>
                        </Link>
                        {canWallet && (
                          <>
                            <Link to="/wallet" onClick={() => setPortalsDropdownOpen(false)} className="portal-dropdown-item">
                              <span className="portal-icon">💰</span>
                              <div>
                                <div className="portal-title">Unified Wallet</div>
                                <div className="portal-sub">Deposits, balances &amp; ledger</div>
                              </div>
                            </Link>
                            <Link to="/withdraw" onClick={() => setPortalsDropdownOpen(false)} className="portal-dropdown-item">
                              <span className="portal-icon">💳</span>
                              <div>
                                <div className="portal-title">Withdrawals</div>
                                <div className="portal-sub">USDT BEP20 &amp; IRT payout rails</div>
                              </div>
                            </Link>
                          </>
                        )}
                        <Link to="/profile" onClick={() => setPortalsDropdownOpen(false)} className="portal-dropdown-item">
                          <span className="portal-icon">👤</span>
                          <div>
                            <div className="portal-title">Profile &amp; Characters</div>
                            <div className="portal-sub">Identity, contacts &amp; WoW roster</div>
                          </div>
                        </Link>
                        <Link to="/profile/kyc" onClick={() => setPortalsDropdownOpen(false)} className="portal-dropdown-item">
                          <span className="portal-icon">🛡️</span>
                          <div>
                            <div className="portal-title">My KYC Verification</div>
                            <div className="portal-sub">Submit &amp; check verification status</div>
                          </div>
                        </Link>
                      </div>

                      <div style={{ fontSize: '0.72rem', fontWeight: 800, color: '#38bdf8', textTransform: 'uppercase', letterSpacing: '0.08em', marginTop: '0.75rem', marginBottom: '0.5rem' }}>
                        🛒 Marketplace &amp; Partners
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                        <Link to="/exchange" onClick={() => setPortalsDropdownOpen(false)} className="portal-dropdown-item">
                          <span className="portal-icon">🪙</span>
                          <div>
                            <div className="portal-title">Exchange Overview</div>
                            <div className="portal-sub">Marketplace eligibility &amp; order book</div>
                          </div>
                        </Link>
                        <Link to="/exchange/dashboard" onClick={() => setPortalsDropdownOpen(false)} className="portal-dropdown-item">
                          <span className="portal-icon">💱</span>
                          <div>
                            <div className="portal-title">Exchange Trading Dashboard</div>
                            <div className="portal-sub">Buy orders, sell offers &amp; trades</div>
                          </div>
                        </Link>
                        {canAdvertiser && (
                          <Link to="/advertiser" onClick={() => setPortalsDropdownOpen(false)} className="portal-dropdown-item">
                            <span className="portal-icon">📢</span>
                            <div>
                              <div className="portal-title">Advertiser Portal</div>
                              <div className="portal-sub">Create orders, rank &amp; funding</div>
                            </div>
                          </Link>
                        )}
                      </div>
                    </div>

                    {/* Column 2: Operations & Governance */}
                    <div>
                      <div style={{ fontSize: '0.72rem', fontWeight: 800, color: '#34d399', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: '0.5rem' }}>
                        ⚡ Operations
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                        <Link to="/booster/settings" onClick={() => setPortalsDropdownOpen(false)} className="portal-dropdown-item">
                          <span className="portal-icon">⚔️</span>
                          <div>
                            <div className="portal-title">Booster Hub</div>
                            <div className="portal-sub">Cleared games, queue &amp; runs</div>
                          </div>
                        </Link>
                        <Link to="/orders" onClick={() => setPortalsDropdownOpen(false)} className="portal-dropdown-item">
                          <span className="portal-icon">📦</span>
                          <div>
                            <div className="portal-title">Order Workspace</div>
                            <div className="portal-sub">Track execution &amp; assignments</div>
                          </div>
                        </Link>
                        {canStaff && (
                          <Link to="/staff" onClick={() => setPortalsDropdownOpen(false)} className="portal-dropdown-item">
                            <span className="portal-icon">⚡</span>
                            <div>
                              <div className="portal-title">Staff Portal</div>
                              <div className="portal-sub">Proof verification &amp; disputes</div>
                            </div>
                          </Link>
                        )}
                        {canManagement && (
                          <Link to="/management" onClick={() => setPortalsDropdownOpen(false)} className="portal-dropdown-item">
                            <span className="portal-icon">💼</span>
                            <div>
                              <div className="portal-title">Management Portal</div>
                              <div className="portal-sub">Operations oversight &amp; rosters</div>
                            </div>
                          </Link>
                        )}
                        {canKycReview && (
                          <Link to="/KYCreview" onClick={() => setPortalsDropdownOpen(false)} className="portal-dropdown-item">
                            <span className="portal-icon">🔍</span>
                            <div>
                              <div className="portal-title">KYC Review</div>
                              <div className="portal-sub">Protected identity review queue</div>
                            </div>
                          </Link>
                        )}
                      </div>

                      {(canAdmin || canOwner || canCommands) && (
                        <>
                          <div style={{ fontSize: '0.72rem', fontWeight: 800, color: '#fbbf24', textTransform: 'uppercase', letterSpacing: '0.08em', marginTop: '0.75rem', marginBottom: '0.5rem' }}>
                            👑 Administration &amp; Tools
                          </div>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                            {canAdmin && (
                              <Link to="/admin" onClick={() => setPortalsDropdownOpen(false)} className="portal-dropdown-item">
                                <span className="portal-icon">🛡️</span>
                                <div>
                                  <div className="portal-title">Admin Hub</div>
                                  <div className="portal-sub">Users, queues &amp; financial oversight</div>
                                </div>
                              </Link>
                            )}
                            {canOwner && (
                              <>
                                <Link to="/owner" onClick={() => setPortalsDropdownOpen(false)} className="portal-dropdown-item" style={{ borderLeft: '2px solid #fbbf24' }}>
                                  <span className="portal-icon">👑</span>
                                  <div>
                                    <div className="portal-title" style={{ color: '#fbbf24' }}>Owner Portal</div>
                                    <div className="portal-sub">Executive governance &amp; security</div>
                                  </div>
                                </Link>
                                <Link to="/owner/finance" onClick={() => setPortalsDropdownOpen(false)} className="portal-dropdown-item" style={{ borderLeft: '2px solid #fbbf24' }}>
                                  <span className="portal-icon">🏛️</span>
                                  <div>
                                    <div className="portal-title" style={{ color: '#fbbf24' }}>Owner Finance Center</div>
                                    <div className="portal-sub">Accounts, transfers &amp; integrity</div>
                                  </div>
                                </Link>
                              </>
                            )}
                            {canCommands && (
                              <Link to="/discord-commands" onClick={() => setPortalsDropdownOpen(false)} className="portal-dropdown-item">
                                <span className="portal-icon">🤖</span>
                                <div>
                                  <div className="portal-title">Discord Commands</div>
                                  <div className="portal-sub">Role-authorized bot command catalog</div>
                                </div>
                              </Link>
                            )}
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </nav>

        {/* Right: Auth State / Discord Profile */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
          {status === 'loading' ? (
            <div
              style={{
                width: '32px',
                height: '32px',
                borderRadius: '50%',
                border: '2px solid var(--border-subtle)',
                borderTopColor: 'var(--primary-purple)',
                animation: 'spin 0.8s linear infinite',
              }}
            />
          ) : user ? (
            <div style={{ position: 'relative' }}>
              <button
                type="button"
                onClick={() => setUserDropdownOpen(!userDropdownOpen)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.65rem',
                  backgroundColor: 'var(--bg-surface)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: 'var(--radius-sm)',
                  padding: '0.4rem 0.8rem',
                  cursor: 'pointer',
                  color: 'var(--text-primary)',
                  transition: 'border-color var(--transition-fast)',
                }}
                aria-expanded={userDropdownOpen}
              >
                <div
                  style={{
                    width: '30px',
                    height: '30px',
                    borderRadius: '50%',
                    backgroundColor: 'var(--primary-purple)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontWeight: 700,
                    fontSize: '0.85rem',
                    color: '#fff',
                  }}
                >
                  {(user.displayName || user.username).substring(0, 2).toUpperCase()}
                </div>
                <div style={{ textAlign: 'left', display: 'flex', flexDirection: 'column' }}>
                  <span style={{ fontSize: '0.85rem', fontWeight: 600 }}>
                    {user.displayName || user.username}
                  </span>
                  {user.roles && user.roles.length > 0 && (
                    <span
                      style={{
                        fontSize: '0.68rem',
                        color: 'var(--accent-lime)',
                        textTransform: 'uppercase',
                        fontWeight: 700,
                      }}
                    >
                      {user.roles[0]}
                    </span>
                  )}
                </div>
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 20 20"
                  fill="currentColor"
                  style={{
                    transform: userDropdownOpen ? 'rotate(180deg)' : 'none',
                    transition: 'transform 0.2s ease',
                    color: 'var(--text-muted)',
                  }}
                >
                  <path
                    fillRule="evenodd"
                    d="M5.293 7.293a1 1 0 011.414 0L10 10.586l3.293-3.293a1 1 0 111.414 1.414l-4 4a1 1 0 01-1.414 0l-4-4a1 1 0 010-1.414z"
                    clipRule="evenodd"
                  />
                </svg>
              </button>

              {userDropdownOpen && (
                <div
                  style={{
                    position: 'absolute',
                    top: '110%',
                    right: 0,
                    width: '230px',
                    backgroundColor: 'var(--bg-surface)',
                    border: '1px solid var(--border-subtle)',
                    borderRadius: 'var(--radius-md)',
                    boxShadow: '0 12px 30px rgba(0, 0, 0, 0.6)',
                    padding: '0.5rem',
                    zIndex: 101,
                  }}
                >
                  <div
                    style={{
                      padding: '0.5rem 0.75rem',
                      borderBottom: '1px solid var(--border-subtle)',
                      marginBottom: '0.35rem',
                    }}
                  >
                    <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Signed in as</div>
                    <div style={{ fontSize: '0.9rem', fontWeight: 700, color: '#fff' }}>
                      {user.username}
                    </div>
                  </div>

                  <Link
                    to="/dashboard"
                    onClick={() => setUserDropdownOpen(false)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.5rem',
                      padding: '0.6rem 0.75rem',
                      borderRadius: 'var(--radius-sm)',
                      fontSize: '0.85rem',
                      color: 'var(--text-primary)',
                    }}
                  >
                    Portal Overview
                  </Link>

                  <Link
                    to="/exchange"
                    onClick={() => setUserDropdownOpen(false)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.5rem',
                      padding: '0.6rem 0.75rem',
                      borderRadius: 'var(--radius-sm)',
                      fontSize: '0.85rem',
                      color: '#FACC15',
                    }}
                  >
                    💱 Exchange
                  </Link>

                  <Link
                    to="/exchange/dashboard"
                    onClick={() => setUserDropdownOpen(false)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.5rem',
                      padding: '0.6rem 0.75rem',
                      borderRadius: 'var(--radius-sm)',
                      fontSize: '0.85rem',
                      color: '#38BDF8',
                    }}
                  >
                    📊 Exchange Dashboard
                  </Link>

                  {canAdvertiser && (
                    <Link
                      to="/advertiser"
                      onClick={() => setUserDropdownOpen(false)}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.5rem',
                        padding: '0.6rem 0.75rem',
                        borderRadius: 'var(--radius-sm)',
                        fontSize: '0.85rem',
                        color: 'var(--accent-lime)',
                      }}
                    >
                      📢 Advertiser Portal
                    </Link>
                  )}

                  {canCommands && (
                    <Link
                      to="/discord-commands"
                      onClick={() => setUserDropdownOpen(false)}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.5rem',
                        padding: '0.6rem 0.75rem',
                        borderRadius: 'var(--radius-sm)',
                        fontSize: '0.85rem',
                        color: 'var(--accent-lime)',
                      }}
                    >
                      🤖 Discord Commands
                    </Link>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setUserDropdownOpen(false);
                      logout();
                    }}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.5rem',
                      width: '100%',
                      padding: '0.6rem 0.75rem',
                      borderRadius: 'var(--radius-sm)',
                      fontSize: '0.85rem',
                      color: 'var(--status-danger)',
                      backgroundColor: 'transparent',
                      border: 'none',
                      cursor: 'pointer',
                      textAlign: 'left',
                    }}
                  >
                    Sign Out
                  </button>
                </div>
              )}
            </div>
          ) : (
            <a href={loginUrl} style={{ textDecoration: 'none' }}>
              <Button
                variant="purple"
                size="sm"
                leftIcon={
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028c.462-.63.874-1.295 1.226-1.994.021-.041.001-.09-.041-.106a13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.929 1.793 8.18 1.793 12.061 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.894.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.028zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z" />
                  </svg>
                }
              >
                Login with Discord
              </Button>
            </a>
          )}

          <button
            type="button"
            className="mobile-toggle"
            onClick={() => setMenuOpen(!menuOpen)}
            style={{
              display: 'none',
              background: 'none',
              border: 'none',
              color: 'var(--text-primary)',
              cursor: 'pointer',
              padding: '0.4rem',
            }}
            aria-label="Toggle navigation"
          >
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              {menuOpen ? (
                <path d="M18 6L6 18M6 6l12 12" />
              ) : (
                <path d="M4 6h16M4 12h16M4 18h16" />
              )}
            </svg>
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {menuOpen && (
        <div
          style={{
            borderTop: '1px solid var(--border-subtle)',
            backgroundColor: 'var(--bg-surface)',
            padding: '1rem 1.5rem',
            display: 'flex',
            flexDirection: 'column',
            gap: '1rem',
          }}
        >
          <Link to="/" onClick={() => setMenuOpen(false)} className="mobile-nav-link">
            Home
          </Link>
          <a href="/#services" onClick={() => setMenuOpen(false)} className="mobile-nav-link">
            Supported Services
          </a>
          <a href="/#recruitment" onClick={() => setMenuOpen(false)} className="mobile-nav-link">
            Join the Team
          </a>
          <Link to="/rules" onClick={() => setMenuOpen(false)} className="mobile-nav-link">
            Rules &amp; Guidelines
          </Link>
          <Link to="/privacy" onClick={() => setMenuOpen(false)} className="mobile-nav-link">
            Privacy Policy
          </Link>
          {canCommands && (
            <Link to="/discord-commands" onClick={() => setMenuOpen(false)} className="mobile-nav-link">
              🤖 Discord Commands Guide
            </Link>
          )}
          {status === 'authenticated' && user && (
            <div style={{ borderTop: '1px solid rgba(255,255,255,0.08)', paddingTop: '0.75rem', marginTop: '0.25rem' }}>
              <div style={{ fontSize: '0.8rem', fontWeight: 800, color: 'var(--accent-lime)', marginBottom: '0.5rem' }}>
                ⚡ Authorized Portals
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
                <Link to="/dashboard" onClick={() => setMenuOpen(false)} className="mobile-nav-link" style={{ fontSize: '0.85rem' }}>
                  📊 Dashboard
                </Link>
                {canWallet && (
                  <>
                    <Link to="/wallet" onClick={() => setMenuOpen(false)} className="mobile-nav-link" style={{ fontSize: '0.85rem' }}>
                      💰 Wallet
                    </Link>
                    <Link to="/withdraw" onClick={() => setMenuOpen(false)} className="mobile-nav-link" style={{ fontSize: '0.85rem' }}>
                      💳 Withdraw
                    </Link>
                  </>
                )}
                <Link to="/exchange/dashboard" onClick={() => setMenuOpen(false)} className="mobile-nav-link" style={{ fontSize: '0.85rem' }}>
                  🪙 Exchange Dash
                </Link>
                {canAdvertiser && (
                  <Link to="/advertiser" onClick={() => setMenuOpen(false)} className="mobile-nav-link" style={{ fontSize: '0.85rem' }}>
                    📢 Advertiser
                  </Link>
                )}
                <Link to="/orders" onClick={() => setMenuOpen(false)} className="mobile-nav-link" style={{ fontSize: '0.85rem' }}>
                  📦 Orders
                </Link>
                {canStaff && (
                  <Link to="/staff" onClick={() => setMenuOpen(false)} className="mobile-nav-link" style={{ fontSize: '0.85rem' }}>
                    ⚡ Staff
                  </Link>
                )}
                {canManagement && (
                  <Link to="/management" onClick={() => setMenuOpen(false)} className="mobile-nav-link" style={{ fontSize: '0.85rem' }}>
                    💼 Management
                  </Link>
                )}
                {canKycReview && (
                  <Link to="/KYCreview" onClick={() => setMenuOpen(false)} className="mobile-nav-link" style={{ fontSize: '0.85rem' }}>
                    🔍 KYC Review
                  </Link>
                )}
                {canAdmin && (
                  <Link to="/admin" onClick={() => setMenuOpen(false)} className="mobile-nav-link" style={{ fontSize: '0.85rem' }}>
                    🛡️ Admin
                  </Link>
                )}
                {canOwner && (
                  <Link to="/owner" onClick={() => setMenuOpen(false)} className="mobile-nav-link" style={{ fontSize: '0.85rem', color: '#fbbf24' }}>
                    👑 Owner
                  </Link>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      <style>{`
        .portal-dropdown-item {
          display: flex;
          align-items: center;
          gap: 0.65rem;
          padding: 0.45rem 0.6rem;
          border-radius: 8px;
          text-decoration: none;
          background: rgba(255, 255, 255, 0.02);
          border: 1px solid rgba(255, 255, 255, 0.04);
          transition: all 0.18s ease;
        }
        .portal-dropdown-item:hover {
          background: rgba(168, 85, 247, 0.15);
          border-color: rgba(168, 85, 247, 0.35);
          transform: translateX(-2px);
        }
        .portal-icon {
          font-size: 1.15rem;
          flex-shrink: 0;
        }
        .portal-title {
          font-size: 0.8rem;
          font-weight: 700;
          color: #ffffff;
          line-height: 1.2;
        }
        .portal-sub {
          font-size: 0.68rem;
          color: var(--text-muted);
          margin-top: 2px;
        }
        .header-nav-link {
          position: relative;
          font-size: 0.92rem;
          font-weight: 600;
          color: rgba(255, 255, 255, 0.8) !important;
          text-decoration: none;
          padding: 0.4rem 0.75rem;
          border-radius: 8px;
          transition: all 0.22s cubic-bezier(0.16, 1, 0.3, 1);
          display: inline-flex;
          align-items: center;
        }
        .header-nav-link:hover {
          color: #c084fc !important;
          background: rgba(168, 85, 247, 0.12);
          text-shadow: 0 0 12px rgba(192, 132, 252, 0.75), 0 0 24px rgba(168, 85, 247, 0.45);
          transform: translateY(-1px);
        }
        .header-nav-link::after {
          content: '';
          position: absolute;
          bottom: 2px;
          left: 50%;
          transform: translateX(-50%) scaleX(0);
          width: 65%;
          height: 2px;
          background: linear-gradient(90deg, transparent, #c084fc, transparent);
          border-radius: 9999px;
          box-shadow: 0 0 8px rgba(168, 85, 247, 0.8);
          transition: transform 0.25s cubic-bezier(0.16, 1, 0.3, 1);
          pointer-events: none;
        }
        .header-nav-link:hover::after {
          transform: translateX(-50%) scaleX(1);
        }
        .mobile-nav-link {
          font-size: 1rem;
          font-weight: 600;
          color: rgba(255, 255, 255, 0.82) !important;
          text-decoration: none;
          padding: 0.5rem 0.75rem;
          border-radius: 8px;
          transition: all 0.2s ease;
          display: block;
        }
        .mobile-nav-link:hover {
          color: #c084fc !important;
          background: rgba(168, 85, 247, 0.15);
          text-shadow: 0 0 10px rgba(192, 132, 252, 0.6);
        }
        @media (max-width: 768px) {
          .desktop-nav {
            display: none !important;
          }
          .mobile-toggle {
            display: block !important;
          }
        }
      `}</style>
    </header>
  );
};
