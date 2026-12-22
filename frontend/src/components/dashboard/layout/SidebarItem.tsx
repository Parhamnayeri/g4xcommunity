import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { LucideIcon } from 'lucide-react';

interface SidebarItemProps {
  to: string;
  label: string;
  icon: LucideIcon;
  badge?: string | number;
  badgeColor?: string;
  isCollapsed?: boolean;
  isActive?: boolean;
  onClick?: () => void;
}

export const SidebarItem: React.FC<SidebarItemProps> = ({
  to,
  label,
  icon: Icon,
  badge,
  badgeColor = '#D6A600',
  isCollapsed = false,
  isActive: isActiveProp,
  onClick,
}) => {
  const location = useLocation();
  const isActive =
    isActiveProp !== undefined
      ? isActiveProp
      : location.pathname === to || (to !== '/dashboard' && location.pathname.startsWith(to));

  return (
    <Link
      to={to}
      onClick={onClick}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: isCollapsed ? '0' : '0.75rem',
        justifyContent: isCollapsed ? 'center' : 'flex-start',
        padding: isCollapsed ? '0.7rem 0' : '0.65rem 0.85rem',
        borderRadius: '10px',
        textDecoration: 'none',
        position: 'relative',
        backgroundColor: isActive ? 'rgba(214, 166, 0, 0.12)' : 'transparent',
        color: isActive ? '#D6A600' : '#A1A1AA',
        border: isActive ? '1px solid rgba(214, 166, 0, 0.3)' : '1px solid transparent',
        transition: 'all 0.18s cubic-bezier(0.16, 1, 0.3, 1)',
        fontWeight: isActive ? 700 : 500,
        fontSize: '0.88rem',
      }}
      title={isCollapsed ? label : undefined}
      onMouseEnter={(e) => {
        if (!isActive) {
          e.currentTarget.style.backgroundColor = 'rgba(255, 255, 255, 0.04)';
          e.currentTarget.style.color = '#F4F4F5';
        }
      }}
      onMouseLeave={(e) => {
        if (!isActive) {
          e.currentTarget.style.backgroundColor = 'transparent';
          e.currentTarget.style.color = '#A1A1AA';
        }
      }}
    >
      {/* Active Gold Left Indicator Pill */}
      {isActive && (
        <span
          style={{
            position: 'absolute',
            left: 0,
            top: '20%',
            bottom: '20%',
            width: '3px',
            backgroundColor: '#D6A600',
            borderRadius: '0 4px 4px 0',
            boxShadow: '0 0 8px rgba(214, 166, 0, 0.6)',
          }}
        />
      )}

      <Icon
        size={19}
        strokeWidth={isActive ? 2.2 : 1.8}
        color={isActive ? '#D6A600' : '#A1A1AA'}
        style={{ flexShrink: 0 }}
      />

      {!isCollapsed && (
        <span style={{ flex: 1, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
          {label}
        </span>
      )}

      {!isCollapsed && badge !== undefined && (
        <span
          style={{
            fontSize: '0.7rem',
            fontWeight: 800,
            padding: '2px 7px',
            borderRadius: '999px',
            backgroundColor: isActive ? 'rgba(214, 166, 0, 0.25)' : 'rgba(255, 255, 255, 0.08)',
            color: badgeColor,
            border: `1px solid ${isActive ? 'rgba(214, 166, 0, 0.4)' : 'rgba(255, 255, 255, 0.12)'}`,
          }}
        >
          {badge}
        </span>
      )}
    </Link>
  );
};
