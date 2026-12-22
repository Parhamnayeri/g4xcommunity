import React, { useRef, useCallback } from 'react';
import { Card } from '../ui/Card';
import { GlowCrackButton } from '../ui/GlowCrackButton';
import { Game } from '../../types/games';

export interface GameServiceCardProps {
  game: Game;
  index: number;
  bookingUrl: string;
  isVisible: boolean;
}

const FALLBACK_IMAGES: Record<string, string> = {
  wow_midnight: '/assets/games/wow-midnight.webp',
  rainbow_six_siege: '/assets/games/r6-siege.webp',
  wow_classic_tbc: '/assets/games/wow-tbc.webp',
  wow_forever: '/assets/games/wow-forever.webp',
  aion_2: '/assets/games/aion2.webp',
  path_of_exile_2: '/assets/games/poe2.webp',
};

const INDEX_IMAGES = [
  '/assets/games/wow-midnight.webp',
  '/assets/games/r6-siege.webp',
  '/assets/games/wow-tbc.webp',
  '/assets/games/wow-forever.webp',
  '/assets/games/aion2.webp',
  '/assets/games/poe2.webp',
];

const PARTICLES = [1, 2, 3, 4, 5] as const;

/**
 * G4X Arcane Energy Card
 * Signature portal activation effect with rotating conic-gradient orbit border,
 * zero-re-render pointer parallax, diagonal light sweep, upward particles,
 * and preserved layered dark-purple bottom artwork fade.
 */
export const GameServiceCard: React.FC<GameServiceCardProps> = ({
  game,
  index,
  bookingUrl,
  isVisible,
}) => {
  const frameRef = useRef<HTMLDivElement>(null);

  const imageSrc =
    game.imageUrl || FALLBACK_IMAGES[game.slug] || INDEX_IMAGES[index] || null;

  const activeServices = game.services?.filter((s) => s.isActive) ?? [];

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const el = frameRef.current;
      if (!el) return;

      const rect = el.getBoundingClientRect();
      if (!rect.width || !rect.height) return;

      const relX = (e.clientX - rect.left) / rect.width;
      const relY = (e.clientY - rect.top) / rect.height;

      // Normalized [-1, 1] offsets from center for subtle artwork parallax
      const nx = Math.max(-1, Math.min(1, (relX - 0.5) * 2));
      const ny = Math.max(-1, Math.min(1, (relY - 0.5) * 2));

      el.style.setProperty('--gx', `${(nx * 7.5).toFixed(2)}px`);
      el.style.setProperty('--gy', `${(ny * 7.5).toFixed(2)}px`);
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
        transitionDelay: isVisible ? `${index * 85}ms` : '0ms',
      }}
    >
      <div
        ref={frameRef}
        className="g4x-game-card-frame"
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
      >
        {/* Outer Arcane Energy Orbit Glow (activates only on hover) */}
        <div className="g4x-arcane-orbit-aura" aria-hidden="true">
          <div className="g4x-arcane-orbit-spinner" />
        </div>

        <Card highlight="none" className="g4x-game-card">
          {/* Pointer-reactive purple/gold light reflection */}
          <div className="g4x-arcane-pointer-glow" aria-hidden="true" />

          {/* Masked Rotating Conic-Gradient Arcane Border (3s linear infinite on hover) */}
          <div className="g4x-arcane-border" aria-hidden="true">
            <div className="g4x-arcane-border-spinner" />
          </div>

          {/* Lightweight Floating Purple & Gold Particles (active only on hover) */}
          <div className="g4x-arcane-particles" aria-hidden="true">
            {PARTICLES.map((id) => (
              <span key={id} className={`g4x-particle g4x-particle-${id}`} />
            ))}
          </div>

          {/* Top Image Section with edge-to-edge artwork & fixed layered fade */}
          {imageSrc && (
            <div className="g4x-game-card-media">
              <div className="g4x-game-card-parallax">
                <img
                  src={imageSrc}
                  alt={game.displayName}
                  className="g4x-game-card-img"
                  loading="lazy"
                />
              </div>

              {/* Moving Diagonal Light Reflection across artwork on hover */}
              <div className="g4x-game-card-sweep" aria-hidden="true" />

              {/* Fixed layered dark-purple gradient overlay (unscaled on image hover) */}
              <div className="g4x-game-card-fade-overlay" aria-hidden="true" />

              {/* Floating Status Badges inside top corners */}
              <div className="g4x-game-card-badges">
                <span className="badge badge-purple g4x-game-card-badge-category">
                  {game.serviceCategory.replace('_', ' ')}
                </span>
                <span className="badge badge-green g4x-game-card-badge-active">
                  ACTIVE
                </span>
              </div>
            </div>
          )}

          {/* Bottom Content Area — preserves all labels, typography, and actions */}
          <div className="g4x-game-card-body">
            <h3 className="g4x-game-card-title">{game.displayName}</h3>

            <p className="g4x-game-card-desc">
              {game.description ||
                `High-tier boosting, keystone runs and professional coaching for ${game.displayName}.`}
            </p>

            {activeServices.length > 0 && (
              <div className="g4x-game-card-categories">
                <div className="g4x-game-card-categories-label">
                  FEATURED CATEGORIES:
                </div>
                <div className="g4x-game-card-tags">
                  {activeServices.map((service) => (
                    <span key={service.serviceKey} className="g4x-game-card-tag">
                      {service.displayName}
                    </span>
                  ))}
                </div>
              </div>
            )}

            <div className="g4x-game-card-actions">
              <GlowCrackButton href={bookingUrl} className="g4x-game-card-cta">
                Inquire &amp; Book <span className="arrow">&rarr;</span>
              </GlowCrackButton>
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
};
