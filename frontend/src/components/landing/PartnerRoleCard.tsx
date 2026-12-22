import React, { useRef, useCallback } from 'react';

export interface PartnerRoleConfig {
  id: 'booster' | 'advertiser' | 'exchanger';
  cardClass: string;
  buttonClass: string;
  iconSrc: string;
  iconAlt: string;
  iconGlow: string;
  badgeEmoji: string;
  badgeLabel: string;
  badgeStyle: React.CSSProperties;
  titlePrefix: string;
  titleHighlight: string;
  titleHighlightColor: string;
  description: string;
  checklistColor: string;
  checklist: string[];
  ctaText: string;
  href: string;
}

export interface PartnerRoleCardProps {
  role: PartnerRoleConfig;
  index: number;
  isVisible: boolean;
}

const PARTICLES = [1, 2, 3, 4, 5] as const;

/**
 * Reusable Partner Role Card with G4X Arcane Energy Orbit border,
 * zero-re-render pointer parallax & spotlight, diagonal light sweep,
 * floating particles, and staggered viewport entrance.
 */
export const PartnerRoleCard: React.FC<PartnerRoleCardProps> = ({
  role,
  index,
  isVisible,
}) => {
  const frameRef = useRef<HTMLDivElement>(null);

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const el = frameRef.current;
      if (!el) return;

      const rect = el.getBoundingClientRect();
      if (!rect.width || !rect.height) return;

      const relX = (e.clientX - rect.left) / rect.width;
      const relY = (e.clientY - rect.top) / rect.height;

      const nx = Math.max(-1, Math.min(1, (relX - 0.5) * 2));
      const ny = Math.max(-1, Math.min(1, (relY - 0.5) * 2));

      el.style.setProperty('--gx', `${(nx * 6).toFixed(2)}px`);
      el.style.setProperty('--gy', `${(ny * 6).toFixed(2)}px`);
      el.style.setProperty('--px', `${(relX * 100).toFixed(1)}%`);
      el.style.setProperty('--py', `${(relY * 100).toFixed(1)}%`);
    },
    []
  );

  const handlePointerLeave = useCallback(() => {
    const el = frameRef.current;
    if (!el) return;

    el.style.setProperty('--gx', '0px');
    el.style.setProperty('--gy', '0px');
    el.style.setProperty('--px', '50%');
    el.style.setProperty('--py', '50%');
  }, []);

  return (
    <div
      className={`g4x-game-card-reveal${isVisible ? ' is-visible' : ''}`}
      style={{
        transitionDelay: isVisible ? `${index * 95}ms` : '0ms',
      }}
    >
      <div
        ref={frameRef}
        className={`g4x-game-card-frame g4x-partner-frame g4x-partner-theme-${role.id}`}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
      >
        {/* Outer Arcane Energy Orbit Glow (activates only on hover) */}
        <div className="g4x-arcane-orbit-aura" aria-hidden="true">
          <div className="g4x-arcane-orbit-spinner g4x-partner-spinner" />
        </div>

        <div className={`partner-role-card ${role.cardClass} g4x-partner-surface`}>
          {/* Pointer-reactive ambient spotlight */}
          <div
            className="g4x-arcane-pointer-glow g4x-partner-pointer-glow"
            aria-hidden="true"
          />

          {/* Masked Rotating Conic-Gradient Arcane Border */}
          <div className="g4x-arcane-border" aria-hidden="true">
            <div className="g4x-arcane-border-spinner g4x-partner-spinner" />
          </div>

          {/* Diagonal Light Sweep across the card on hover */}
          <div className="g4x-partner-card-sweep" aria-hidden="true" />

          {/* Lightweight Floating Particles (active only on hover) */}
          <div className="g4x-arcane-particles" aria-hidden="true">
            {PARTICLES.map((id) => (
              <span key={id} className={`g4x-particle g4x-particle-${id}`} />
            ))}
          </div>

          {/* Top Row: 3D Floating Icon (with pointer parallax) + Pill Badge */}
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'flex-start',
              marginBottom: '1rem',
              position: 'relative',
              zIndex: 2,
            }}
          >
            <div className="g4x-partner-icon-parallax">
              <img
                src={role.iconSrc}
                alt={role.iconAlt}
                className="partner-role-icon"
                style={{ filter: role.iconGlow }}
              />
            </div>
            <span
              className="g4x-partner-badge"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.35rem',
                padding: '0.3rem 0.75rem',
                borderRadius: '9999px',
                fontSize: '0.68rem',
                fontWeight: 700,
                letterSpacing: '0.05em',
                ...role.badgeStyle,
              }}
            >
              <span>{role.badgeEmoji}</span> {role.badgeLabel}
            </span>
          </div>

          {/* Title & Description */}
          <h3
            style={{
              fontSize: '1.35rem',
              fontWeight: 700,
              marginBottom: '0.65rem',
              color: '#ffffff',
              position: 'relative',
              zIndex: 2,
            }}
          >
            {role.titlePrefix}{' '}
            <span style={{ color: role.titleHighlightColor }}>
              {role.titleHighlight}
            </span>
          </h3>
          <p
            style={{
              fontSize: '0.84rem',
              lineHeight: 1.5,
              marginBottom: '1.4rem',
              color: 'rgba(255, 255, 255, 0.72)',
              minHeight: '48px',
              position: 'relative',
              zIndex: 2,
            }}
          >
            {role.description}
          </p>

          {/* Checklist */}
          <ul
            style={{
              listStyle: 'none',
              padding: 0,
              margin: '0 0 1.6rem 0',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.55rem',
              fontSize: '0.81rem',
              color: 'rgba(255, 255, 255, 0.88)',
              position: 'relative',
              zIndex: 2,
            }}
          >
            {role.checklist.map((item) => (
              <li key={item} style={{ display: 'flex', alignItems: 'center' }}>
                <span
                  style={{
                    color: role.checklistColor,
                    fontWeight: 800,
                    marginRight: '0.5rem',
                  }}
                >
                  ✔
                </span>{' '}
                {item}
              </li>
            ))}
          </ul>

          {/* Bottom Action */}
          <div
            style={{
              marginTop: 'auto',
              position: 'relative',
              zIndex: 2,
            }}
          >
            <a href={role.href} className={`${role.buttonClass} g4x-partner-cta`}>
              <span>{role.ctaText}</span>{' '}
              <span className="arrow">&rarr;</span>
            </a>
          </div>
        </div>
      </div>
    </div>
  );
};
