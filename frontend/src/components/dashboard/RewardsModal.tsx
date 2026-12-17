import React from 'react';
import { X, Crown, Check } from 'lucide-react';

interface RewardsModalProps {
  onClose: () => void;
  advertiserRank?: string | null;
}

export const RewardsModal: React.FC<RewardsModalProps> = ({ onClose, advertiserRank }) => {
  const normalizedRank = advertiserRank ? advertiserRank.toUpperCase() : null;
  const tiers = [
    {
      key: 'BRONZE',
      name: 'Bronze',
      threshold: 'Default approved advertiser rank',
      commission: '14.99% (1,499 bps)',
      perks: ['Standard direct advertiser boost commission', 'Manual rank progression upon Management review'],
      isCurrent: normalizedRank === 'BRONZE',
      color: '#A1A1AA',
    },
    {
      key: 'SILVER',
      name: 'Silver',
      threshold: 'Management-assigned tier',
      commission: '12.99% (1,299 bps)',
      perks: ['Reduced direct advertiser order fee', 'Manually granted & audited by Management'],
      isCurrent: normalizedRank === 'SILVER',
      color: '#38BDF8',
    },
    {
      key: 'GOLD',
      name: 'Gold',
      threshold: 'Management-assigned tier',
      commission: '10.99% (1,099 bps)',
      perks: ['Lower commission on direct advertiser orders', 'Manually granted & audited by Management'],
      isCurrent: normalizedRank === 'GOLD',
      color: '#F5B942',
    },
    {
      key: 'DIAMOND',
      name: 'Diamond',
      threshold: 'Management-assigned tier',
      commission: '8.99% (899 bps)',
      perks: ['Preferential 8.99% direct advertiser fee', 'Standard withdrawal & quote rules still apply'],
      isCurrent: normalizedRank === 'DIAMOND',
      color: '#D6A600',
    },
    {
      key: 'FOUNDING_ADVERTISER',
      name: 'Founding Advertiser',
      threshold: 'Early G4X partner designation',
      commission: '8.99% (899 bps)',
      perks: ['Reserved for founding G4X advertisers', 'Manually assigned by Owner / Management'],
      isCurrent: normalizedRank === 'FOUNDING_ADVERTISER',
      color: '#C084FC',
    },
    {
      key: 'OFFICIAL_PARTNERS',
      name: 'Official Partners',
      threshold: 'Partner-level commercial contract',
      commission: '6.99% (699 bps)',
      perks: ['Lowest direct advertiser order fee schedule', 'Requires formal Management/Owner approval'],
      isCurrent: normalizedRank === 'OFFICIAL_PARTNERS',
      color: '#36C98F',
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
                G4X Commercial Advertiser Rank Schedule
              </h3>
              <p style={{ margin: 0, fontSize: '0.75rem', color: '#A1A1AA' }}>
                Manually assigned commercial commission rates for direct advertiser orders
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
