import React from 'react';
import { Wallet } from 'lucide-react';

export const WalletHeaderBanner: React.FC = () => {
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        position: 'relative',
        padding: '0.5rem 0 1.25rem 0',
      }}
      className="wallet-header-banner"
    >
      {/* Left: Icon, Title & Subtitle */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', zIndex: 2 }}>
        <div
          style={{
            width: '48px',
            height: '48px',
            borderRadius: '14px',
            background: 'linear-gradient(135deg, rgba(139, 92, 246, 0.35) 0%, rgba(91, 33, 182, 0.45) 100%)',
            border: '1px solid rgba(167, 139, 250, 0.35)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            boxShadow: '0 8px 24px rgba(139, 92, 246, 0.35)',
          }}
        >
          <Wallet size={24} color="#C4B5FD" />
        </div>

        <div>
          <h1
            style={{
              margin: '0 0 0.25rem 0',
              fontSize: '1.95rem',
              fontWeight: 900,
              letterSpacing: '-0.02em',
              color: '#FFFFFF',
              lineHeight: 1.2,
            }}
          >
            Wallet
          </h1>
          <p
            style={{
              margin: 0,
              fontSize: '0.9rem',
              color: '#A7A0B8',
              fontWeight: 500,
            }}
          >
            Manage your balance and make a deposit
          </p>
        </div>
      </div>

      {/* Right: 3D Floating Wallet Artwork with Ambient Gold & Purple Glow */}
      <div
        className="wallet-header-3d-artwork"
        style={{
          position: 'relative',
          width: '200px',
          height: '110px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'flex-end',
          pointerEvents: 'none',
        }}
      >
        {/* Ambient backlight glow */}
        <div
          style={{
            position: 'absolute',
            right: '-10px',
            top: '-20px',
            width: '160px',
            height: '140px',
            background: 'radial-gradient(circle, rgba(245, 185, 66, 0.25) 0%, rgba(139, 92, 246, 0.25) 45%, transparent 75%)',
            filter: 'blur(20px)',
            pointerEvents: 'none',
          }}
        />

        {/* Floating 3D Vector Wallet & Coins Artwork */}
        <svg
          width="180"
          height="110"
          viewBox="0 0 180 110"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          style={{
            filter: 'drop-shadow(0 14px 28px rgba(0, 0, 0, 0.6))',
            transform: 'rotate(-4deg)',
          }}
        >
          <defs>
            <linearGradient id="walletGrad1" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#8B5CF6" />
              <stop offset="60%" stopColor="#581C87" />
              <stop offset="100%" stopColor="#2E1065" />
            </linearGradient>
            <linearGradient id="walletFlap" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#A78BFA" />
              <stop offset="100%" stopColor="#6D28D9" />
            </linearGradient>
            <linearGradient id="goldCoin" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#FDE047" />
              <stop offset="50%" stopColor="#EAB308" />
              <stop offset="100%" stopColor="#CA8A04" />
            </linearGradient>
            <linearGradient id="goldCoinBack" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#FEF08A" />
              <stop offset="100%" stopColor="#B45309" />
            </linearGradient>
          </defs>

          {/* Floating Gold Coin 1 (Top Left) */}
          <g transform="translate(38, 18) rotate(-15)">
            <ellipse cx="14" cy="14" rx="12" ry="8" fill="url(#goldCoinBack)" opacity="0.6" />
            <circle cx="12" cy="12" r="11" fill="url(#goldCoin)" />
            <circle cx="12" cy="12" r="8" stroke="#FEF08A" strokeWidth="1.2" strokeDasharray="2 2" fill="none" />
            <circle cx="12" cy="12" r="3" fill="#FEF08A" opacity="0.8" />
          </g>

          {/* Floating Gold Coin 2 (Top Right) */}
          <g transform="translate(136, 6) rotate(20)">
            <circle cx="14" cy="14" r="13" fill="url(#goldCoin)" />
            <circle cx="14" cy="14" r="9.5" stroke="#FEF08A" strokeWidth="1.2" fill="none" />
            <path d="M12 10H16M14 10V18M12 18H16" stroke="#FEF08A" strokeWidth="1.5" strokeLinecap="round" />
          </g>

          {/* Wallet Base Body */}
          <rect x="55" y="32" width="105" height="68" rx="18" fill="url(#walletGrad1)" stroke="rgba(255, 255, 255, 0.18)" strokeWidth="1.5" />
          
          {/* Inner cash/card peeking */}
          <rect x="68" y="24" width="78" height="20" rx="6" fill="#3B0764" stroke="rgba(214, 166, 0, 0.5)" strokeWidth="1" />
          
          {/* Wallet Flap Overlay */}
          <path
            d="M55 45 C55 45, 95 38, 125 48 C145 54, 155 68, 155 78 C155 88, 142 98, 130 98 L55 98 Z"
            fill="url(#walletFlap)"
            opacity="0.95"
            stroke="rgba(255, 255, 255, 0.22)"
            strokeWidth="1.5"
          />

          {/* Gold Snap Clasp */}
          <circle cx="126" cy="74" r="8" fill="url(#goldCoin)" stroke="#FEF08A" strokeWidth="1.5" filter="drop-shadow(0 2px 6px rgba(0,0,0,0.5))" />
          <circle cx="126" cy="74" r="3" fill="#FEF08A" />

          {/* Edge highlights */}
          <path d="M60 36 L150 36" stroke="rgba(255, 255, 255, 0.35)" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      </div>

      <style>{`
        @media (max-width: 640px) {
          .wallet-header-3d-artwork {
            display: none !important;
          }
        }
      `}</style>
    </div>
  );
};
