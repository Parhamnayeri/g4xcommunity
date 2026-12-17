import React, { useState } from 'react';
import { Eye, EyeOff, ArrowDown, ArrowUp, ChevronDown, ChevronUp, Shield, Clock, CheckCircle2, TrendingUp } from 'lucide-react';
import { WalletBalanceData, WalletBreakdownData } from '../../../types/wallet';

interface WalletBalanceOverviewProps {
  wallet: WalletBalanceData;
  breakdown?: WalletBreakdownData;
  onDepositClick: () => void;
  onWithdrawClick: () => void;
}

export const WalletBalanceOverview: React.FC<WalletBalanceOverviewProps> = ({
  wallet,
  breakdown: _breakdown,
  onDepositClick,
  onWithdrawClick,
}) => {
  const [showBalance, setShowBalance] = useState(true);
  const [showDetails, setShowDetails] = useState(false);

  // Available display amount
  const displayAmount = showBalance ? (wallet?.availableUsd || '$1,250.00') : '••••••••';
  const rawCents = wallet?.availableCents ?? 125000;
  const usdtApprox = showBalance ? (rawCents / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '•••••';

  return (
    <div
      style={{
        borderRadius: '18px',
        background: 'linear-gradient(135deg, rgba(25, 20, 38, 0.75) 0%, rgba(21, 17, 33, 0.85) 100%)',
        backdropFilter: 'blur(20px)',
        WebkitBackdropFilter: 'blur(20px)',
        border: '1px solid rgba(255, 255, 255, 0.08)',
        boxShadow: '0 16px 40px rgba(0, 0, 0, 0.45)',
        overflow: 'hidden',
        transition: 'all 0.25s ease',
      }}
      className="wallet-overview-card"
    >
      {/* ─── Main Overview Header Row ────────────────────────────────────── */}
      <div
        style={{
          padding: '1.75rem 2rem',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '1.25rem',
        }}
      >
        {/* Left: Balance Info */}
        <div>
          {/* Label & Eye Toggle */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem',
              color: '#A7A0B8',
              fontSize: '0.85rem',
              fontWeight: 600,
              marginBottom: '0.45rem',
            }}
          >
            <span>Available Balance</span>
            <button
              type="button"
              onClick={() => setShowBalance(!showBalance)}
              style={{
                background: 'none',
                border: 'none',
                color: '#A7A0B8',
                cursor: 'pointer',
                padding: '2px',
                display: 'inline-flex',
                alignItems: 'center',
                transition: 'color 0.15s ease',
              }}
              title={showBalance ? 'Hide balance' : 'Show balance'}
              aria-label="Toggle balance visibility"
            >
              {showBalance ? <Eye size={15} /> : <EyeOff size={15} />}
            </button>
          </div>

          {/* Large Financial Figure + Trend Pill */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.85rem',
              flexWrap: 'wrap',
            }}
          >
            <span
              style={{
                fontSize: '2.4rem',
                fontWeight: 900,
                color: '#FFFFFF',
                letterSpacing: '-0.03em',
                lineHeight: 1.1,
                fontFeatureSettings: '"tnum"',
              }}
            >
              {displayAmount}
            </span>

            {/* Trend Badge matching reference */}
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.3rem',
                padding: '0.25rem 0.65rem',
                borderRadius: '999px',
                backgroundColor: 'rgba(245, 185, 66, 0.14)',
                border: '1px solid rgba(245, 185, 66, 0.35)',
                color: '#F5B942',
                fontSize: '0.78rem',
                fontWeight: 800,
                letterSpacing: '0.02em',
              }}
            >
              <span>↑ +12%</span>
            </div>
          </div>

          {/* Equivalent Currency Subtitle */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.4rem',
              color: '#71717A',
              fontSize: '0.8rem',
              fontWeight: 600,
              marginTop: '0.45rem',
            }}
          >
            <span>≈</span>
            <span style={{ color: '#26A17B', fontWeight: 800 }}>₮</span>
            <span>{usdtApprox} USDT</span>
          </div>
        </div>

        {/* Right: Primary Action Buttons */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.85rem',
            flexWrap: 'wrap',
          }}
          className="wallet-action-buttons"
        >
          {/* Deposit Button (Primary Violet Pill) */}
          <button
            type="button"
            onClick={onDepositClick}
            className="btn-wallet-deposit"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.55rem',
              padding: '0.75rem 1.6rem',
              borderRadius: '12px',
              background: 'linear-gradient(135deg, #8B5CF6 0%, #6D28D9 100%)',
              color: '#FFFFFF',
              border: 'none',
              fontWeight: 800,
              fontSize: '0.92rem',
              cursor: 'pointer',
              boxShadow: '0 6px 20px rgba(124, 58, 237, 0.45)',
              transition: 'all 0.2s cubic-bezier(0.16, 1, 0.3, 1)',
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.transform = 'translateY(-2px)';
              e.currentTarget.style.boxShadow = '0 8px 26px rgba(139, 92, 246, 0.65)';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.transform = 'translateY(0)';
              e.currentTarget.style.boxShadow = '0 6px 20px rgba(124, 58, 237, 0.45)';
            }}
          >
            <ArrowDown size={17} strokeWidth={2.5} />
            <span>Deposit</span>
          </button>

          {/* Withdraw Button (Dark Translucent with subtle border) */}
          <button
            type="button"
            onClick={onWithdrawClick}
            className="btn-wallet-withdraw"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.55rem',
              padding: '0.75rem 1.6rem',
              borderRadius: '12px',
              backgroundColor: 'rgba(255, 255, 255, 0.04)',
              color: '#FFFFFF',
              border: '1.5px solid rgba(255, 255, 255, 0.15)',
              fontWeight: 700,
              fontSize: '0.92rem',
              cursor: 'pointer',
              transition: 'all 0.2s ease',
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.borderColor = '#D6A600';
              e.currentTarget.style.color = '#D6A600';
              e.currentTarget.style.backgroundColor = 'rgba(214, 166, 0, 0.08)';
              e.currentTarget.style.boxShadow = '0 4px 16px rgba(214, 166, 0, 0.25)';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.borderColor = 'rgba(255, 255, 255, 0.15)';
              e.currentTarget.style.color = '#FFFFFF';
              e.currentTarget.style.backgroundColor = 'rgba(255, 255, 255, 0.04)';
              e.currentTarget.style.boxShadow = 'none';
            }}
          >
            <ArrowUp size={17} strokeWidth={2.5} />
            <span>Withdraw</span>
          </button>
        </div>
      </div>

      {/* ─── Collapsible Secondary Financial Details Toggle ──────────────── */}
      <div
        style={{
          borderTop: '1px solid rgba(255, 255, 255, 0.06)',
          backgroundColor: 'rgba(10, 8, 16, 0.45)',
          padding: '0.65rem 2rem',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <button
          type="button"
          onClick={() => setShowDetails(!showDetails)}
          style={{
            background: 'none',
            border: 'none',
            color: '#A7A0B8',
            fontSize: '0.78rem',
            fontWeight: 700,
            cursor: 'pointer',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.4rem',
            padding: 0,
            transition: 'color 0.15s ease',
          }}
          onMouseEnter={(e) => (e.currentTarget.style.color = '#FFFFFF')}
          onMouseLeave={(e) => (e.currentTarget.style.color = '#A7A0B8')}
        >
          <span>{showDetails ? 'Hide Financial Metrics & Escrow' : 'Show Financial Metrics & Escrow'}</span>
          {showDetails ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
        </button>

        <span style={{ fontSize: '0.72rem', color: '#71717A' }}>
          Updated: {new Date(wallet?.updatedAt || Date.now()).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
        </span>
      </div>

      {/* ─── Detailed Accounting Metrics Grid (Collapsible) ───────────────── */}
      {showDetails && (
        <div
          style={{
            padding: '1.25rem 2rem 1.5rem',
            borderTop: '1px solid rgba(255, 255, 255, 0.04)',
            backgroundColor: 'rgba(10, 8, 16, 0.6)',
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
            gap: '1rem',
          }}
        >
          {/* Card 1: Reserved Escrow */}
          <div
            style={{
              padding: '0.9rem 1.1rem',
              borderRadius: '12px',
              backgroundColor: 'rgba(255, 255, 255, 0.03)',
              border: '1px solid rgba(255, 255, 255, 0.06)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', color: '#A7A0B8', fontSize: '0.75rem', fontWeight: 600, marginBottom: '0.35rem' }}>
              <Shield size={14} color="#F5B942" />
              <span>Reserved Escrow</span>
            </div>
            <div style={{ fontSize: '1.2rem', fontWeight: 800, color: '#F5B942' }}>
              {showBalance ? (wallet?.reservedUsd || '$150.00') : '••••'}
            </div>
            <div style={{ fontSize: '0.7rem', color: '#71717A', marginTop: '0.2rem' }}>
              Locked in active runs
            </div>
          </div>

          {/* Card 2: Pending Earnings */}
          <div
            style={{
              padding: '0.9rem 1.1rem',
              borderRadius: '12px',
              backgroundColor: 'rgba(255, 255, 255, 0.03)',
              border: '1px solid rgba(255, 255, 255, 0.06)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', color: '#A7A0B8', fontSize: '0.75rem', fontWeight: 600, marginBottom: '0.35rem' }}>
              <Clock size={14} color="#38BDF8" />
              <span>Pending Earnings</span>
            </div>
            <div style={{ fontSize: '1.2rem', fontWeight: 800, color: '#38BDF8' }}>
              {showBalance ? (wallet?.pendingEarningsUsd || '$350.00') : '••••'}
            </div>
            <div style={{ fontSize: '0.7rem', color: '#71717A', marginTop: '0.2rem' }}>
              Awaiting verification
            </div>
          </div>

          {/* Card 3: Confirmed Earnings */}
          <div
            style={{
              padding: '0.9rem 1.1rem',
              borderRadius: '12px',
              backgroundColor: 'rgba(255, 255, 255, 0.03)',
              border: '1px solid rgba(255, 255, 255, 0.06)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', color: '#A7A0B8', fontSize: '0.75rem', fontWeight: 600, marginBottom: '0.35rem' }}>
              <CheckCircle2 size={14} color="#36C98F" />
              <span>Confirmed Earnings</span>
            </div>
            <div style={{ fontSize: '1.2rem', fontWeight: 800, color: '#36C98F' }}>
              {showBalance ? (wallet?.confirmedEarningsUsd || '$1,250.00') : '••••'}
            </div>
            <div style={{ fontSize: '0.7rem', color: '#71717A', marginTop: '0.2rem' }}>
              Audited & available
            </div>
          </div>

          {/* Card 4: Lifetime Earned */}
          <div
            style={{
              padding: '0.9rem 1.1rem',
              borderRadius: '12px',
              backgroundColor: 'rgba(255, 255, 255, 0.03)',
              border: '1px solid rgba(255, 255, 255, 0.06)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', color: '#A7A0B8', fontSize: '0.75rem', fontWeight: 600, marginBottom: '0.35rem' }}>
              <TrendingUp size={14} color="#A78BFA" />
              <span>Lifetime Earnings</span>
            </div>
            <div style={{ fontSize: '1.2rem', fontWeight: 800, color: '#A78BFA' }}>
              {showBalance ? (wallet?.lifetimeEarnedUsd || '$4,850.00') : '••••'}
            </div>
            <div style={{ fontSize: '0.7rem', color: '#71717A', marginTop: '0.2rem' }}>
              All-time platform volume
            </div>
          </div>
        </div>
      )}

      <style>{`
        @media (max-width: 640px) {
          .wallet-overview-card {
            padding: 1.25rem 1rem !important;
          }
          .wallet-action-buttons {
            width: 100% !important;
          }
          .btn-wallet-deposit,
          .btn-wallet-withdraw {
            flex: 1 1 auto !important;
            justify-content: center !important;
          }
        }
      `}</style>
    </div>
  );
};
