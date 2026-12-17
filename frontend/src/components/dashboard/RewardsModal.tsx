import React from 'react';
import { X, Crown, Check, Zap, Award, Sparkles } from 'lucide-react';

interface RewardsModalProps {
  onClose: () => void;
}

export const RewardsModal: React.FC<RewardsModalProps> = ({ onClose }) => {
  const tiers = [
    {
      name: 'Bronze Vendor',
      threshold: '$500+ Volume',
      payoutSpeed: 'Standard 24h',
      commission: '15% Fee',
      perks: ['Standard order claiming', 'Basic Discord channel sync'],
      isCurrent: false,
      color: '#A1A1AA',
    },
    {
      name: 'Silver Specialist',
      threshold: '$1,500+ Volume',
      payoutSpeed: 'Priority 12h',
      commission: '12% Fee',
      perks: ['Early Mythic+ access', 'Priority support assistance'],
      isCurrent: false,
      color: '#38BDF8',
    },
    {
      name: 'Gold Elite',
      threshold: '$3,000+ Volume',
      payoutSpeed: 'Express 4h',
      commission: '8% Fee',
      perks: ['Direct raid carry bookings', 'Reduced dispute hold', 'Exclusive gear badges'],
      isCurrent: false,
      color: '#F5B942',
    },
    {
      name: 'Diamond VIP Grandmaster',
      threshold: '$4,500+ Volume',
      payoutSpeed: 'Instant 1h',
      commission: '5% VIP Fee',
      perks: ['0% IRT withdrawal spread', 'VIP private client dispatch', 'Double-entry audit certificate'],
      isCurrent: true,
      color: '#D6A600',
    },
  ];

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 2000,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '1rem',
      }}
    >
      <div
        onClick={onClose}
        style={{
          position: 'fixed',
          inset: 0,
          backgroundColor: 'rgba(5, 6, 10, 0.65)',
          backdropFilter: 'blur(12px)',
          WebkitBackdropFilter: 'blur(12px)',
        }}
      />

      <div
        style={{
          position: 'relative',
          width: '740px',
          maxWidth: '100%',
          maxHeight: '90vh',
          background: 'linear-gradient(135deg, rgba(20, 21, 27, 0.78) 0%, rgba(30, 20, 45, 0.72) 100%)',
          backdropFilter: 'blur(24px)',
          WebkitBackdropFilter: 'blur(24px)',
          border: '1px solid rgba(255, 255, 255, 0.12)',
          borderRadius: '16px',
          boxShadow: '0 24px 60px rgba(0, 0, 0, 0.8), 0 0 35px rgba(68, 14, 98, 0.35)',
          overflowY: 'auto',
          zIndex: 2001,
          animation: 'modalZoomIn 0.2s cubic-bezier(0.16, 1, 0.3, 1)',
        }}
      >
        {/* Header */}
        <div
          style={{
            padding: '1.25rem 1.5rem',
            borderBottom: '1px solid rgba(255, 255, 255, 0.08)',
            backgroundColor: 'rgba(255, 255, 255, 0.04)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
            <Crown size={20} color="#D6A600" />
            <div>
              <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 900, color: '#F4F4F5' }}>
                G4X Vendor Reward Tiers
              </h3>
              <p style={{ margin: 0, fontSize: '0.75rem', color: '#A1A1AA' }}>
                Unlock lower transaction fees and instant payout dispatch
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            style={{
              background: 'none',
              border: 'none',
              color: '#A1A1AA',
              cursor: 'pointer',
              padding: '4px',
            }}
          >
            <X size={20} />
          </button>
        </div>

        {/* Tiers Grid */}
        <div style={{ padding: '1.5rem', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '1rem' }}>
          {tiers.map((tier) => (
            <div
              key={tier.name}
              style={{
                backgroundColor: '#14151B',
                border: `1.5px solid ${tier.isCurrent ? '#D6A600' : '#292A33'}`,
                borderRadius: '12px',
                padding: '1.25rem',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                position: 'relative',
              }}
            >
              {tier.isCurrent && (
                <span
                  style={{
                    position: 'absolute',
                    top: '-10px',
                    right: '16px',
                    backgroundColor: '#D6A600',
                    color: '#0B0C10',
                    fontSize: '0.68rem',
                    fontWeight: 900,
                    padding: '2px 8px',
                    borderRadius: '999px',
                    textTransform: 'uppercase',
                  }}
                >
                  Your Active Tier
                </span>
              )}

              <div>
                <h4 style={{ margin: '0 0 0.35rem 0', fontSize: '1rem', fontWeight: 800, color: tier.color }}>
                  {tier.name}
                </h4>
                <div style={{ fontSize: '0.75rem', color: '#71717A', marginBottom: '0.85rem' }}>
                  {tier.threshold}
                </div>

                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    padding: '0.45rem 0.65rem',
                    backgroundColor: '#191A21',
                    borderRadius: '8px',
                    marginBottom: '0.85rem',
                    fontSize: '0.78rem',
                  }}
                >
                  <span style={{ color: '#A1A1AA' }}>Platform Fee:</span>
                  <strong style={{ color: '#F4F4F5' }}>{tier.commission}</strong>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                  {tier.perks.map((p, idx) => (
                    <div key={idx} style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.75rem', color: '#D4D4D8' }}>
                      <Check size={13} color={tier.color} />
                      <span>{p}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Footer */}
        <div
          style={{
            padding: '1rem 1.5rem',
            borderTop: '1px solid #292A33',
            backgroundColor: '#14151B',
            display: 'flex',
            justifyContent: 'flex-end',
          }}
        >
          <button
            type="button"
            onClick={onClose}
            style={{
              padding: '0.55rem 1.5rem',
              borderRadius: '8px',
              backgroundColor: '#D6A600',
              color: '#0B0C10',
              border: 'none',
              fontSize: '0.85rem',
              fontWeight: 800,
              cursor: 'pointer',
            }}
          >
            Got It
          </button>
        </div>
      </div>
    </div>
  );
};
