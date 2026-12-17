import React from 'react';
import { Gamepad2, ArrowUpRight, Calendar, Sparkles } from 'lucide-react';

interface WelcomeHeroProps {
  displayName: string;
  onViewOrders: () => void;
  onWithdrawFunds: () => void;
}

export const WelcomeHero: React.FC<WelcomeHeroProps> = ({
  displayName,
  onViewOrders,
  onWithdrawFunds,
}) => {
  // Format current date
  const todayFormatted = new Intl.DateTimeFormat('en-US', {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date());

  return (
    <div
      style={{
        position: 'relative',
        borderRadius: '16px',
        background: 'linear-gradient(135deg, rgba(20, 21, 27, 0.65) 0%, rgba(25, 26, 33, 0.5) 65%, rgba(16, 17, 23, 0.65) 100%)',
        backdropFilter: 'blur(20px)',
        WebkitBackdropFilter: 'blur(20px)',
        border: '1px solid rgba(255, 255, 255, 0.1)',
        padding: '1.75rem 2rem',
        overflow: 'hidden',
        boxShadow: '0 12px 36px rgba(0, 0, 0, 0.45)',
      }}
    >
      {/* Subtle gaming geometric background mesh & ambient gold glow */}
      <div
        style={{
          position: 'absolute',
          top: 0,
          right: 0,
          width: '420px',
          height: '100%',
          background: 'radial-gradient(ellipse at 85% 30%, rgba(214, 166, 0, 0.12) 0%, rgba(167, 139, 250, 0.05) 50%, transparent 80%)',
          pointerEvents: 'none',
        }}
      />

      {/* Official G4X Favicon Mascot Logo in Gold Line-Art Watermark */}
      <div
        style={{
          position: 'absolute',
          right: '3.5%',
          top: '50%',
          transform: 'translateY(-50%)',
          width: '210px',
          height: '210px',
          opacity: 0.22,
          pointerEvents: 'none',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
        className="hero-gamepad-silhouette"
      >
        <img
          src="/assets/favicon-gold-lines.png"
          alt="G4X Favicon Logo"
          style={{
            width: '100%',
            height: '100%',
            objectFit: 'contain',
            filter: 'drop-shadow(0 0 16px rgba(214, 166, 0, 0.45))',
          }}
          onError={(e) => {
            const target = e.currentTarget;
            if (!target.src.endsWith('/favicon-gold-lines.png')) {
              target.src = '/favicon-gold-lines.png';
            }
          }}
        />
      </div>

      <div
        style={{
          position: 'relative',
          zIndex: 2,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '1.25rem',
        }}
      >
        {/* Left: Date, Greeting & Subtitle */}
        <div style={{ maxWidth: '640px' }}>
          {/* Current Date Pill */}
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.4rem',
              padding: '0.25rem 0.65rem',
              borderRadius: '999px',
              backgroundColor: 'rgba(255, 255, 255, 0.04)',
              border: '1px solid #292A33',
              fontSize: '0.75rem',
              color: '#A1A1AA',
              fontWeight: 600,
              marginBottom: '0.65rem',
            }}
          >
            <Calendar size={13} color="#D6A600" />
            <span>{todayFormatted}</span>
          </div>

          <h1
            style={{
              margin: '0 0 0.35rem 0',
              fontSize: '1.85rem',
              fontWeight: 900,
              letterSpacing: '-0.02em',
              color: '#F4F4F5',
              lineHeight: 1.2,
            }}
          >
            Welcome back, <span style={{ color: '#D6A600' }}>{displayName || 'Boss'}</span>
          </h1>

          <p
            style={{
              margin: 0,
              fontSize: '0.92rem',
              color: '#A1A1AA',
              lineHeight: 1.5,
            }}
          >
            Your gaming business at a glance.
          </p>
        </div>

        {/* Right: Primary & Secondary Actions */}
        <div className="hero-actions-container" style={{ display: 'flex', alignItems: 'center', gap: '0.85rem', flexWrap: 'wrap' }}>
          {/* Secondary CTA: Withdraw Funds */}
          <button
            type="button"
            onClick={onWithdrawFunds}
            className="hero-withdraw-btn"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.5rem',
              padding: '0.68rem 1.35rem',
              borderRadius: '9999px',
              backgroundColor: '#440e62',
              color: '#F4F4F5',
              border: '1.5px solid rgba(168, 85, 247, 0.45)',
              fontWeight: 700,
              fontSize: '0.85rem',
              cursor: 'pointer',
              transition: 'all 0.2s ease',
              boxShadow: '0 4px 14px rgba(68, 14, 98, 0.4)',
            }}
            onMouseDown={(e) => {
              e.currentTarget.style.backgroundColor = 'transparent';
              e.currentTarget.style.borderColor = '#D6A600';
              e.currentTarget.style.color = '#D6A600';
              const icon = e.currentTarget.querySelector('svg');
              if (icon) icon.style.stroke = '#D6A600';
            }}
            onMouseUp={(e) => {
              e.currentTarget.style.backgroundColor = 'transparent';
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.borderColor = '#D6A600';
              e.currentTarget.style.color = '#D6A600';
              e.currentTarget.style.boxShadow = '0 6px 20px rgba(214, 166, 0, 0.35)';
              e.currentTarget.style.transform = 'translateY(-1px)';
              const icon = e.currentTarget.querySelector('svg');
              if (icon) icon.style.stroke = '#D6A600';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.backgroundColor = '#440e62';
              e.currentTarget.style.borderColor = 'rgba(168, 85, 247, 0.45)';
              e.currentTarget.style.color = '#F4F4F5';
              e.currentTarget.style.boxShadow = '0 4px 14px rgba(68, 14, 98, 0.4)';
              e.currentTarget.style.transform = 'none';
              const icon = e.currentTarget.querySelector('svg');
              if (icon) icon.style.stroke = '#F4F4F5';
            }}
          >
            <span>Withdraw Funds</span>
            <ArrowUpRight size={15} color="#F4F4F5" style={{ transition: 'stroke 0.2s ease' }} />
          </button>

          {/* Primary CTA: View Orders */}
          <button
            type="button"
            onClick={onViewOrders}
            className="hero-orders-btn"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.5rem',
              padding: '0.68rem 1.45rem',
              borderRadius: '9999px',
              backgroundColor: '#D6A600',
              color: '#0B0C10',
              border: 'none',
              fontWeight: 800,
              fontSize: '0.85rem',
              cursor: 'pointer',
              boxShadow: '0 4px 16px rgba(214, 166, 0, 0.4)',
              transition: 'all 0.2s ease',
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.backgroundColor = '#E5B800';
              e.currentTarget.style.color = '#440e62';
              e.currentTarget.style.boxShadow = '0 6px 22px rgba(214, 166, 0, 0.55)';
              e.currentTarget.style.transform = 'translateY(-1px)';
              const icon = e.currentTarget.querySelector('svg');
              if (icon) icon.style.stroke = '#440e62';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.backgroundColor = '#D6A600';
              e.currentTarget.style.color = '#0B0C10';
              e.currentTarget.style.boxShadow = '0 4px 16px rgba(214, 166, 0, 0.4)';
              e.currentTarget.style.transform = 'none';
              const icon = e.currentTarget.querySelector('svg');
              if (icon) icon.style.stroke = '#0B0C10';
            }}
          >
            <Gamepad2 size={16} style={{ transition: 'stroke 0.2s ease' }} />
            <span>View Orders</span>
          </button>
        </div>
      </div>

      <style>{`
        .hero-withdraw-btn:active {
          background-color: transparent !important;
          border-color: #D6A600 !important;
          color: #D6A600 !important;
          box-shadow: 0 0 18px rgba(214, 166, 0, 0.45) !important;
          transform: scale(0.98) !important;
        }
        .hero-withdraw-btn:active span,
        .hero-withdraw-btn:active svg {
          color: #D6A600 !important;
          stroke: #D6A600 !important;
        }
        @media (max-width: 640px) {
          .hero-gamepad-silhouette {
            display: none !important;
          }
          .hero-actions-container {
            width: 100% !important;
          }
          .hero-withdraw-btn,
          .hero-orders-btn {
            flex: 1 1 auto !important;
            justify-content: center !important;
            text-align: center !important;
          }
        }
      `}</style>
    </div>
  );
};
