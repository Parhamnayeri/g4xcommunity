import React from 'react';
import { Award, ChevronRight, Zap, Target } from 'lucide-react';

interface PromotionalCardProps {
  onViewRewards: () => void;
  advertiserRank?: string | null;
}

const RANK_COMMISSION_SUMMARY: Record<string, string> = {
  BRONZE: 'Bronze (14.99% direct order fee)',
  SILVER: 'Silver (12.99% direct order fee)',
  GOLD: 'Gold (10.99% direct order fee)',
  DIAMOND: 'Diamond (8.99% direct order fee)',
  FOUNDING_ADVERTISER: 'Founding Advertiser (8.99% fee)',
  OFFICIAL_PARTNERS: 'Official Partners (6.99% fee)',
};

export const PromotionalCard: React.FC<PromotionalCardProps> = ({
  onViewRewards,
  advertiserRank,
}) => {
  const rankKey = advertiserRank ? advertiserRank.toUpperCase() : null;
  const activeRankLabel = rankKey ? RANK_COMMISSION_SUMMARY[rankKey] || rankKey : null;

  return (
    <div
      style={{
        borderRadius: '16px',
        padding: '1.5rem',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        boxSizing: 'border-box',
        height: '100%',
        position: 'relative',
        overflow: 'hidden',
        background: 'linear-gradient(135deg, rgba(25, 26, 33, 0.7) 0%, rgba(23, 24, 34, 0.55) 55%, rgba(31, 27, 42, 0.65) 100%)',
        backdropFilter: 'blur(16px)',
        WebkitBackdropFilter: 'blur(16px)',
        border: '1px solid rgba(255, 255, 255, 0.1)',
      }}
    >
      {/* Subtle gold & purple ambient backlight */}
      <div
        style={{
          position: 'absolute',
          top: '-20px',
          right: '-20px',
          width: '160px',
          height: '160px',
          background: 'radial-gradient(circle, rgba(214, 166, 0, 0.18) 0%, rgba(167, 139, 250, 0.08) 50%, transparent 75%)',
          pointerEvents: 'none',
        }}
      />

      {/* Decorative Technical Grid SVG */}
      <div
        style={{
          position: 'absolute',
          right: '15px',
          bottom: '15px',
          opacity: 0.06,
          pointerEvents: 'none',
        }}
      >
        <svg width="120" height="120" viewBox="0 0 100 100" fill="none" stroke="#D6A600">
          <polygon points="50 5, 90 25, 90 75, 50 95, 10 75, 10 25" strokeWidth="1.5" />
          <polygon points="50 20, 80 35, 80 65, 50 80, 20 65, 20 35" strokeWidth="1" />
          <circle cx="50" cy="50" r="10" fill="rgba(214, 166, 0, 0.3)" />
        </svg>
      </div>

      <div style={{ position: 'relative', zIndex: 2 }}>
        {/* Badge Pill */}
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.4rem',
            padding: '0.25rem 0.65rem',
            borderRadius: '999px',
            backgroundColor: 'rgba(214, 166, 0, 0.12)',
            border: '1px solid rgba(214, 166, 0, 0.35)',
            fontSize: '0.72rem',
            fontWeight: 800,
            color: '#D6A600',
            textTransform: 'uppercase',
            letterSpacing: '0.06em',
            marginBottom: '0.85rem',
          }}
        >
          <Award size={13} color="#D6A600" />
          <span>Commercial Rank Policy</span>
        </div>

        {/* Title */}
        <h3
          style={{
            margin: '0 0 0.5rem 0',
            fontSize: '1.35rem',
            fontWeight: 900,
            color: '#F4F4F5',
            letterSpacing: '-0.02em',
            lineHeight: 1.25,
          }}
        >
          {activeRankLabel ? `Active Rank: ${activeRankLabel}` : 'G4X Partner & Rank Schedule'}
        </h3>

        {/* Description */}
        <p
          style={{
            margin: '0 0 1.25rem 0',
            fontSize: '0.85rem',
            color: '#A1A1AA',
            lineHeight: 1.5,
            maxWidth: '360px',
          }}
        >
          Commercial advertiser ranks govern direct boost commission rates and are manually assigned by G4X Management.
        </p>

        {/* Policy Highlights */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem', marginBottom: '1.5rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.78rem', color: '#D4D4D8' }}>
            <Zap size={14} color="#D6A600" />
            <span>Direct Advertiser tiers range from 14.99% (Bronze) to 6.99% (Official Partners)</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.78rem', color: '#D4D4D8' }}>
            <Target size={14} color="#36C98F" />
            <span>No automated volume promotions — ranks require Management review</span>
          </div>
        </div>
      </div>

      {/* CTA Button */}
      <div style={{ position: 'relative', zIndex: 2 }}>
        <button
          type="button"
          onClick={onViewRewards}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.5rem',
            padding: '0.65rem 1.25rem',
            borderRadius: '10px',
            backgroundColor: '#D6A600',
            color: '#0B0C10',
            border: 'none',
            fontSize: '0.85rem',
            fontWeight: 800,
            cursor: 'pointer',
            transition: 'all 0.18s ease',
            boxShadow: '0 4px 16px rgba(214, 166, 0, 0.35)',
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.backgroundColor = '#E5B800';
            e.currentTarget.style.transform = 'translateY(-1px)';
            e.currentTarget.style.boxShadow = '0 6px 20px rgba(214, 166, 0, 0.5)';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.backgroundColor = '#D6A600';
            e.currentTarget.style.transform = 'none';
            e.currentTarget.style.boxShadow = '0 4px 16px rgba(214, 166, 0, 0.35)';
          }}
        >
          <span>View Rank Schedule</span>
          <ChevronRight size={15} />
        </button>
      </div>
    </div>
  );
};
