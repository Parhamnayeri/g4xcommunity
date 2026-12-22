import React from 'react';
import { Link } from 'react-router-dom';
import { User, Wallet, Settings, Shield, LogOut, ChevronRight, Crown } from 'lucide-react';
import { DashboardUser } from '../../../types/dashboard';

interface ProfileDropdownProps {
  user: DashboardUser;
  onClose: () => void;
  onLogout: () => void;
}

export const ProfileDropdown: React.FC<ProfileDropdownProps> = ({ user, onClose, onLogout }) => {
  return (
    <div
      style={{
        position: 'absolute',
        top: '120%',
        right: 0,
        width: '260px',
        backgroundColor: '#191A21',
        border: '1px solid #292A33',
        borderRadius: '14px',
        boxShadow: '0 20px 45px rgba(0, 0, 0, 0.75)',
        zIndex: 150,
        overflow: 'hidden',
        animation: 'popoverFadeIn 0.18s cubic-bezier(0.16, 1, 0.3, 1)',
      }}
    >
      {/* User Header Summary */}
      <div
        style={{
          padding: '1rem',
          backgroundColor: '#14151B',
          borderBottom: '1px solid #292A33',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', marginBottom: '0.5rem' }}>
          <div
            style={{
              width: '38px',
              height: '38px',
              borderRadius: '10px',
              backgroundColor: '#20212A',
              border: '1.5px solid #D6A600',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontWeight: 800,
              fontSize: '1rem',
              color: '#D6A600',
            }}
          >
            {user.displayName.substring(0, 2).toUpperCase()}
          </div>

          <div style={{ minWidth: 0, flex: 1 }}>
            <div
              style={{
                fontSize: '0.92rem',
                fontWeight: 800,
                color: '#F4F4F5',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {user.displayName}
            </div>
            <div
              style={{
                fontSize: '0.72rem',
                color: '#71717A',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {user.discordTag}
            </div>
          </div>
        </div>

        {/* Tier badge */}
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '4px',
            padding: '2px 8px',
            borderRadius: '999px',
            backgroundColor: 'rgba(214, 166, 0, 0.12)',
            border: '1px solid rgba(214, 166, 0, 0.3)',
            fontSize: '0.68rem',
            fontWeight: 800,
            color: '#D6A600',
            textTransform: 'uppercase',
            letterSpacing: '0.05em',
          }}
        >
          <Crown size={11} color="#D6A600" />
          <span>{user.vendorTier}</span>
        </div>
      </div>

      {/* Navigation Options */}
      <div style={{ padding: '0.4rem', display: 'flex', flexDirection: 'column', gap: '2px' }}>
        <Link
          to="/profile"
          onClick={onClose}
          style={menuItemStyle}
          onMouseEnter={hoverIn}
          onMouseLeave={hoverOut}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
            <User size={16} color="#A1A1AA" />
            <span>My Profile</span>
          </div>
          <ChevronRight size={14} color="#71717A" />
        </Link>

        <Link
          to="/wallet"
          onClick={onClose}
          style={menuItemStyle}
          onMouseEnter={hoverIn}
          onMouseLeave={hoverOut}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
            <Wallet size={16} color="#A1A1AA" />
            <span>Wallet &amp; Payouts</span>
          </div>
          <ChevronRight size={14} color="#71717A" />
        </Link>

        <Link
          to="/profile/kyc"
          onClick={onClose}
          style={menuItemStyle}
          onMouseEnter={hoverIn}
          onMouseLeave={hoverOut}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
            <Shield size={16} color="#A1A1AA" />
            <span>KYC Verification</span>
          </div>
          <ChevronRight size={14} color="#71717A" />
        </Link>

        <Link
          to="/booster/settings"
          onClick={onClose}
          style={menuItemStyle}
          onMouseEnter={hoverIn}
          onMouseLeave={hoverOut}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
            <Settings size={16} color="#A1A1AA" />
            <span>Booster Settings</span>
          </div>
          <ChevronRight size={14} color="#71717A" />
        </Link>
      </div>

      {/* Sign Out Button */}
      <div style={{ padding: '0.4rem', borderTop: '1px solid #292A33' }}>
        <button
          type="button"
          onClick={() => {
            onClose();
            onLogout();
          }}
          style={{
            ...menuItemStyle,
            width: '100%',
            color: '#F87171',
            cursor: 'pointer',
            border: 'none',
            backgroundColor: 'transparent',
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.backgroundColor = 'rgba(248, 113, 113, 0.12)';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.backgroundColor = 'transparent';
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
            <LogOut size={16} color="#F87171" />
            <span>Sign Out</span>
          </div>
        </button>
      </div>
    </div>
  );
};

const menuItemStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  padding: '0.55rem 0.75rem',
  borderRadius: '8px',
  textDecoration: 'none',
  fontSize: '0.85rem',
  color: '#F4F4F5',
  transition: 'background-color 0.15s ease',
};

const hoverIn = (e: React.MouseEvent<HTMLElement>) => {
  e.currentTarget.style.backgroundColor = '#20212A';
};

const hoverOut = (e: React.MouseEvent<HTMLElement>) => {
  e.currentTarget.style.backgroundColor = 'transparent';
};
