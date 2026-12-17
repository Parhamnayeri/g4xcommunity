import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ShieldCheck, Star, Wallet } from 'lucide-react';
import type {
  BuyerDashboardData,
  ExchangeEligibilityResponse,
  UserReputationSummary,
} from '../../../types/exchange';
import type { KycBadgeAppearance } from './ExchangeOverviewHero';

export type ExchangeWalletInfo = NonNullable<BuyerDashboardData['summary']['wallet']>;

interface ExchangeEligibilityCardProps {
  eligibility: ExchangeEligibilityResponse | null;
  kycBadge: KycBadgeAppearance;
}

export const ExchangeEligibilityCard: React.FC<ExchangeEligibilityCardProps> = ({
  eligibility,
  kycBadge,
}) => {
  return (
    <section className="exov-glass-card exov-primary-card" aria-label="Eligibility & Verification Status">
      <div>
        <div className="exov-card-header-row">
          <div className="exov-card-kicker">
            <span className="exov-card-kicker-icon" aria-hidden={true}>
              <ShieldCheck size={15} />
            </span>
            <span>Eligibility &amp; Verification Status</span>
          </div>
        </div>

        <div className="exov-kv-list">
          <div className="exov-kv-row">
            <span className="exov-kv-label">Exchanger Role:</span>
            <span
              className="exov-kv-val"
              style={{ color: eligibility?.hasExchangerRole ? '#10D9A0' : '#D4D4D8' }}
            >
              {eligibility ? (eligibility.hasExchangerRole ? 'Verified Exchanger' : 'Not Assigned') : '—'}
            </span>
          </div>

          <div className="exov-kv-row">
            <span className="exov-kv-label">Buy Order Creation:</span>
            <span
              className="exov-kv-val"
              style={{ color: eligibility?.canCreateBuyOrder ? '#10D9A0' : '#FFB020' }}
            >
              {eligibility ? (eligibility.canCreateBuyOrder ? 'Enabled' : 'Restricted') : '—'}
            </span>
          </div>

          <div className="exov-kv-row">
            <span className="exov-kv-label">Sell Offers (Exchanger):</span>
            <span
              className="exov-kv-val"
              style={{ color: eligibility?.canSubmitSellOffer ? '#10D9A0' : '#FFB020' }}
            >
              {eligibility ? (eligibility.canSubmitSellOffer ? 'Enabled' : 'Restricted') : '—'}
            </span>
          </div>

          <div className="exov-kv-row">
            <span className="exov-kv-label">KYC Status:</span>
            <span className="exov-kv-val" style={{ color: kycBadge.color }}>
              {kycBadge.label}
            </span>
          </div>
        </div>

        {eligibility && eligibility.blockingReasons && eligibility.blockingReasons.length > 0 && (
          <div className="exov-blocking-box">{eligibility.blockingReasons[0]}</div>
        )}
      </div>

      <div className="exov-card-footer">
        {!eligibility?.hasExchangerRole && (
          <Link
            to="/exchange/dashboard?action=apply-kyc"
            className="exov-inline-link"
            style={{ color: '#FFD000' }}
          >
            <span>Apply for Exchanger / KYC</span>
            <ArrowRight size={13} aria-hidden={true} />
          </Link>
        )}
        <Link to="/profile/kyc" className="exov-inline-link" style={{ color: '#38BDF8' }}>
          <span>View Personal KYC</span>
          <ArrowRight size={13} aria-hidden={true} />
        </Link>
      </div>
    </section>
  );
};

interface ExchangeWalletOverviewCardProps {
  wallet: ExchangeWalletInfo | undefined;
  loading: boolean;
}

export const ExchangeWalletOverviewCard: React.FC<ExchangeWalletOverviewCardProps> = ({
  wallet,
  loading,
}) => {
  return (
    <section className="exov-glass-card exov-primary-card" aria-label="Central G4X Wallet">
      <div>
        <div className="exov-card-header-row">
          <div className="exov-card-kicker">
            <span className="exov-card-kicker-icon" aria-hidden={true}>
              <Wallet size={15} />
            </span>
            <span>Central G4X Wallet</span>
          </div>
          {wallet?.isFrozen && (
            <span style={{ fontSize: '0.72rem', fontWeight: 700, color: '#EF4444' }}>
              FROZEN
            </span>
          )}
        </div>

        <div className="exov-wallet-total-label">Total balance</div>
        <div className="exov-wallet-total exov-tabular">
          {wallet ? wallet.balanceUsdFormatted : loading ? '...' : '$0.00'}
        </div>

        <div className="exov-wallet-subgrid">
          <div className="exov-wallet-subtile">
            <span className="exov-wallet-sublabel">Available</span>
            <strong className="exov-tabular" style={{ color: '#10D9A0', fontSize: '0.92rem' }}>
              {wallet?.availableBalanceFormatted || '$0.00'}
            </strong>
          </div>
          <div className="exov-wallet-subtile">
            <span className="exov-wallet-sublabel">Reserved</span>
            <strong className="exov-tabular" style={{ color: '#FFB020', fontSize: '0.92rem' }}>
              {wallet?.reservedBalanceFormatted || '$0.00'}
            </strong>
          </div>
        </div>
      </div>

      <div className="exov-card-footer">
        <span style={{ fontSize: '0.78rem', color: '#91899F' }}>
          Unified across Exchange &amp; Platform
        </span>
        <Link to="/wallet" className="exov-inline-link" style={{ color: '#38BDF8' }}>
          <span>Wallet Details</span>
          <ArrowRight size={13} aria-hidden={true} />
        </Link>
      </div>
    </section>
  );
};

interface ExchangeReputationCardProps {
  buyerRep?: UserReputationSummary;
  sellerRep?: UserReputationSummary;
}

export const ExchangeReputationCard: React.FC<ExchangeReputationCardProps> = ({
  buyerRep,
  sellerRep,
}) => {
  return (
    <section className="exov-glass-card exov-primary-card" aria-label="Exchange Reputation">
      <div>
        <div className="exov-card-header-row">
          <div className="exov-card-kicker">
            <span className="exov-card-kicker-icon" aria-hidden={true}>
              <Star size={15} />
            </span>
            <span>Exchange Reputation</span>
          </div>
        </div>

        <div className="exov-rep-tiles">
          <div className="exov-rep-tile">
            <div className="exov-rep-tile-title">BUYER TRUST</div>
            <div className="exov-rep-tile-pct exov-tabular" style={{ color: '#38BDF8' }}>
              {buyerRep ? `${buyerRep.completionRatePercent}%` : '—'}
            </div>
            <div className="exov-rep-tile-sub exov-tabular">
              {buyerRep ? `${buyerRep.completedTradesCount} settled` : 'No trades yet'}
            </div>
          </div>

          <div className="exov-rep-tile">
            <div className="exov-rep-tile-title">SELLER TRUST</div>
            <div className="exov-rep-tile-pct exov-tabular" style={{ color: '#10D9A0' }}>
              {sellerRep ? `${sellerRep.completionRatePercent}%` : '—'}
            </div>
            <div className="exov-rep-tile-sub exov-tabular">
              {sellerRep ? `${sellerRep.completedTradesCount} settled` : 'No trades yet'}
            </div>
          </div>
        </div>
      </div>

      <div className="exov-card-footer" style={{ borderTopColor: 'rgba(190, 160, 230, 0.12)' }}>
        <div className="exov-rep-badges">
          {buyerRep && (
            <span
              className="exov-rep-badge"
              style={{
                backgroundColor: 'rgba(56, 189, 248, 0.14)',
                border: '1px solid rgba(56, 189, 248, 0.28)',
                color: buyerRep.tierColor || '#38BDF8',
              }}
            >
              Buyer: {buyerRep.tier} ({buyerRep.rating.toFixed(1)}★)
            </span>
          )}
          {sellerRep && (
            <span
              className="exov-rep-badge"
              style={{
                backgroundColor: 'rgba(16, 217, 160, 0.14)',
                border: '1px solid rgba(16, 217, 160, 0.28)',
                color: sellerRep.tierColor || '#10D9A0',
              }}
            >
              Seller: {sellerRep.tier} ({sellerRep.rating.toFixed(1)}★)
            </span>
          )}
        </div>
      </div>
    </section>
  );
};
