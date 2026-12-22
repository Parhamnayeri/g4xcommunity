import React from 'react';
import { Wallet, Gamepad2, Clock, TrendingUp } from 'lucide-react';
import { KpiCardData } from '../../types/dashboard';

interface KpiCardProps {
  card: KpiCardData;
}

export const KpiCard: React.FC<KpiCardProps> = ({ card }) => {
  const renderIcon = () => {
    switch (card.iconName) {
      case 'wallet':
        return <Wallet size={20} color={card.accentColor} />;
      case 'gamepad':
        return <Gamepad2 size={20} color={card.accentColor} />;
      case 'clock':
        return <Clock size={20} color={card.accentColor} />;
      case 'trending-up':
      default:
        return <TrendingUp size={20} color={card.accentColor} />;
    }
  };

  return (
    <div
      style={{
        backgroundColor: 'rgba(25, 26, 33, 0.65)',
        backdropFilter: 'blur(16px)',
        WebkitBackdropFilter: 'blur(16px)',
        border: '1px solid rgba(255, 255, 255, 0.08)',
        borderRadius: '14px',
        padding: '1.25rem 1.35rem',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        minHeight: '136px',
        position: 'relative',
        transition: 'transform 0.18s ease, border-color 0.18s ease, box-shadow 0.18s ease, background-color 0.18s ease',
        boxSizing: 'border-box',
      }}
      onMouseEnter={(e) => {
        e.currentTarget.style.borderColor = card.accentColor;
        e.currentTarget.style.backgroundColor = 'rgba(32, 33, 42, 0.8)';
        e.currentTarget.style.transform = 'translateY(-2px)';
        e.currentTarget.style.boxShadow = `0 8px 24px rgba(0, 0, 0, 0.4), 0 0 12px ${card.accentColor}20`;
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.borderColor = 'rgba(255, 255, 255, 0.08)';
        e.currentTarget.style.backgroundColor = 'rgba(255, 26, 33, 0.65)';
        e.currentTarget.style.transform = 'none';
        e.currentTarget.style.boxShadow = 'none';
      }}
    >
      {/* Top Row: Title + Icon Badge */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.75rem' }}>
        <span
          style={{
            fontSize: '0.85rem',
            fontWeight: 700,
            color: '#A1A1AA',
            letterSpacing: '0.01em',
          }}
        >
          {card.title}
        </span>

        {/* Icon Pill with subtle tint */}
        <div
          style={{
            width: '36px',
            height: '36px',
            borderRadius: '10px',
            backgroundColor: 'rgba(255, 255, 255, 0.03)',
            border: '1px solid rgba(255, 255, 255, 0.06)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
          }}
        >
          {renderIcon()}
        </div>
      </div>

      {/* Middle: Main Metric Display & Optional Status Badge */}
      <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.65rem', marginBottom: '0.5rem' }}>
        <span
          style={{
            fontSize: '1.75rem',
            fontWeight: 900,
            color: '#F4F4F5',
            letterSpacing: '-0.02em',
            fontFamily: 'Inter, system-ui, sans-serif',
          }}
        >
          {card.amount}
        </span>

        {card.statusText && (
          <span
            style={{
              fontSize: '0.7rem',
              fontWeight: 800,
              padding: '2px 7px',
              borderRadius: '999px',
              backgroundColor: 'rgba(214, 166, 0, 0.15)',
              color: '#D6A600',
              border: '1px solid rgba(214, 166, 0, 0.35)',
              textTransform: 'uppercase',
              letterSpacing: '0.05em',
            }}
          >
            {card.statusText}
          </span>
        )}
      </div>

      {/* Bottom Row: Description & Trend Indicator */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          fontSize: '0.78rem',
          color: '#71717A',
          gap: '0.5rem',
          flexWrap: 'wrap',
        }}
      >
        <span>{card.description}</span>

        {card.trendText && (
          <span
            style={{
              fontWeight: 700,
              color: card.trendPositive ? '#36C98F' : '#A1A1AA',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '2px',
            }}
          >
            {card.trendPositive && '↗ '}
            {card.trendText}
          </span>
        )}
      </div>
    </div>
  );
};
