import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';

export interface KycBadgeAppearance {
  bg: string;
  color: string;
  label: string;
}

interface ExchangeOverviewHeroProps {
  kycBadge: KycBadgeAppearance;
  isSuspended?: boolean;
}

/**
 * ExchangeOverviewHero — Full-width purple-to-gold glassmorphic hero banner
 * with secondary Central Wallet CTA, primary gold Open Trading Dashboard CTA,
 * and decorative 3D controller artwork on the right.
 */
export const ExchangeOverviewHero: React.FC<ExchangeOverviewHeroProps> = ({
  kycBadge,
  isSuspended = false,
}) => {
  return (
    <section className="exov-hero" aria-labelledby="exchange-overview-heading">
      <div className="exov-hero-content">
        <div className="exov-badges-row">
          <span className="exov-badge exov-badge-account">
            Personal Exchange Account
          </span>
          <span
            className="exov-badge"
            style={{
              backgroundColor: kycBadge.bg,
              color: kycBadge.color,
              border: `1px solid ${kycBadge.color}40`,
            }}
          >
            {kycBadge.label}
          </span>
          {isSuspended && (
            <span className="exov-badge exov-badge-suspended">
              Exchange Suspended
            </span>
          )}
        </div>

        <h1 id="exchange-overview-heading" className="exov-hero-title">
          Exchange Overview
        </h1>
        <p className="exov-hero-desc">
          Your unified Exchange account status, Central G4X Wallet balances, buyer &amp; seller summaries, reputation metrics, and complete transaction history.
        </p>

        <div className="exov-hero-actions">
          <Link to="/wallet" className="exov-btn-secondary">
            <span>Central Wallet</span>
            <ArrowRight size={15} aria-hidden={true} />
          </Link>
          <Link to="/exchange/dashboard" className="exov-btn-primary">
            <span>Open Trading Dashboard</span>
            <ArrowRight size={16} strokeWidth={2.5} aria-hidden={true} />
          </Link>
        </div>
      </div>

      <div className="exov-hero-art" aria-hidden="true">
        <div className="exov-hero-art-glow" />
        <img
          src="/assets/exchange-hero-controller.jpg"
          alt=""
          className="exov-hero-controller-img"
          loading="eager"
          decoding="async"
        />
      </div>
    </section>
  );
};
