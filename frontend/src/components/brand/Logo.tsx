import React from 'react';
import { Link, useLocation } from 'react-router-dom';

export interface LogoProps {
  size?: 'sm' | 'md' | 'lg';
  showSubtitle?: boolean;
}

export const Logo: React.FC<LogoProps> = ({ size = 'md' }) => {
  const height = size === 'sm' ? 32 : size === 'lg' ? 46 : 40;
  const location = useLocation();
  const isHomePage = location.pathname === '/';

  // On the Home/Landing page, the hero mascot itself animates and docks into this slot as the logo!
  if (isHomePage) {
    return (
      <Link
        to="/"
        id="header-logo-slot"
        onClick={(e) => {
          e.preventDefault();
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          height: `${height}px`,
          width: `${height}px`,
          textDecoration: 'none',
          flexShrink: 0,
          cursor: 'pointer',
        }}
        aria-label="G4X Boosting Community"
      >
        {/* Placeholder slot in header for the docked mascot */}
      </Link>
    );
  }

  // On other pages (Rules, Dashboard, Wallet, etc.), render the standard static logo
  return (
    <Link
      to="/"
      id="header-brand-logo"
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        textDecoration: 'none',
        flexShrink: 0,
      }}
      aria-label="G4X Boosting Community"
    >
      <img
        src="/assets/g4x-nav-logo.png"
        alt="G4X Boosting Community"
        style={{
          height: `${height}px`,
          width: 'auto',
          objectFit: 'contain',
          filter: 'drop-shadow(0 0 12px rgba(250, 204, 21, 0.45))',
          maskImage: 'radial-gradient(ellipse 95% 90% at 50% 50%, #000 80%, transparent 100%)',
          WebkitMaskImage: 'radial-gradient(ellipse 95% 90% at 50% 50%, #000 80%, transparent 100%)',
          transition: 'transform 0.2s ease',
        }}
        onError={(e) => {
          (e.target as HTMLImageElement).src = '/assets/g4x-logo.png';
        }}
      />
    </Link>
  );
};


