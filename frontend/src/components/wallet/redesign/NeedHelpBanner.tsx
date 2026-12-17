import React from 'react';
import { Info, Headphones } from 'lucide-react';

export const NeedHelpBanner: React.FC = () => {
  return (
    <div
      style={{
        borderRadius: '16px',
        background: 'linear-gradient(90deg, rgba(88, 28, 135, 0.45) 0%, rgba(30, 27, 75, 0.65) 50%, rgba(15, 23, 42, 0.65) 100%)',
        backdropFilter: 'blur(16px)',
        WebkitBackdropFilter: 'blur(16px)',
        border: '1px solid rgba(167, 139, 250, 0.25)',
        boxShadow: '0 8px 30px rgba(0, 0, 0, 0.4)',
        padding: '1.25rem 1.75rem',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: '1rem',
      }}
    >
      {/* Left: Info icon in purple badge + text */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
        <div
          style={{
            width: '38px',
            height: '38px',
            borderRadius: '10px',
            backgroundColor: 'rgba(139, 92, 246, 0.25)',
            border: '1px solid rgba(167, 139, 250, 0.4)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
          }}
        >
          <Info size={18} color="#C4B5FD" />
        </div>

        <div>
          <div style={{ fontSize: '0.95rem', fontWeight: 800, color: '#FFFFFF', marginBottom: '0.15rem' }}>
            Need help?
          </div>
          <div style={{ fontSize: '0.8rem', color: '#A7A0B8' }}>
            Check our FAQ or contact support for instantaneous deposit verification
          </div>
        </div>
      </div>

      {/* Right: Contact Support Button */}
      <a
        href="https://discord.gg/g4x"
        target="_blank"
        rel="noreferrer"
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '0.5rem',
          padding: '0.65rem 1.25rem',
          borderRadius: '10px',
          backgroundColor: 'rgba(255, 255, 255, 0.06)',
          border: '1px solid rgba(255, 255, 255, 0.15)',
          color: '#FFFFFF',
          fontSize: '0.82rem',
          fontWeight: 700,
          textDecoration: 'none',
          transition: 'all 0.2s ease',
        }}
        onMouseEnter={(e) => {
          e.currentTarget.style.backgroundColor = 'rgba(139, 92, 246, 0.25)';
          e.currentTarget.style.borderColor = '#8B5CF6';
          e.currentTarget.style.transform = 'translateY(-1px)';
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.backgroundColor = 'rgba(255, 255, 255, 0.06)';
          e.currentTarget.style.borderColor = 'rgba(255, 255, 255, 0.15)';
          e.currentTarget.style.transform = 'none';
        }}
      >
        <Headphones size={15} color="#C4B5FD" />
        <span>Contact Support</span>
      </a>
    </div>
  );
};
