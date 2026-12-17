import React, { useEffect, useState, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { Button } from '../components/ui/Button';
import { GameServiceCard } from '../components/landing/GameServiceCard';
import { PartnerRoleCard, PartnerRoleConfig } from '../components/landing/PartnerRoleCard';
import { fetchPublicData } from '../services/auth';
import { Game, PublicConfig } from '../types/games';
import { useAuth } from '../hooks/useAuth';

export const LandingPage: React.FC = () => {
  const { user } = useAuth();
  const [games, setGames] = useState<Game[]>([]);
  const [config, setConfig] = useState<PublicConfig>({});
  const [loading, setLoading] = useState(true);
  const [cardsVisible, setCardsVisible] = useState(() =>
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  );
  const [partnersVisible, setPartnersVisible] = useState(() =>
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  );
  const [heroLeadershipShow, setHeroLeadershipShow] = useState(false);
  const [heroCountdownKey, setHeroCountdownKey] = useState(0);
  const heroTimerRef = useRef<NodeJS.Timeout | null>(null);
  const servicesGridRef = useRef<HTMLDivElement>(null);
  const partnersGridRef = useRef<HTMLDivElement>(null);

  // Trigger staggered partner card entrance animation once when entering viewport
  useEffect(() => {
    if (partnersVisible) return;

    const target = partnersGridRef.current;
    if (!target || typeof IntersectionObserver === 'undefined') {
      setPartnersVisible(true);
      return;
    }

    let raf1 = 0;
    let raf2 = 0;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          raf1 = requestAnimationFrame(() => {
            raf2 = requestAnimationFrame(() => setPartnersVisible(true));
          });
          observer.disconnect();
        }
      },
      { threshold: 0.04, rootMargin: '0px 0px -20px 0px' }
    );

    observer.observe(target);
    return () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
      observer.disconnect();
    };
  }, [partnersVisible]);

  // Trigger staggered card entrance animation once when entering viewport
  useEffect(() => {
    if (cardsVisible || loading || games.length === 0) return;

    const target = servicesGridRef.current;
    if (!target || typeof IntersectionObserver === 'undefined') {
      setCardsVisible(true);
      return;
    }

    let raf1 = 0;
    let raf2 = 0;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          // Double-rAF ensures the initial opacity:0 state paints before transitioning
          raf1 = requestAnimationFrame(() => {
            raf2 = requestAnimationFrame(() => setCardsVisible(true));
          });
          observer.disconnect();
        }
      },
      { threshold: 0.04, rootMargin: '0px 0px -20px 0px' }
    );

    observer.observe(target);
    return () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
      observer.disconnect();
    };
  }, [cardsVisible, loading, games.length]);

  // Scroll-driven Logo Animation Refs
  const heroMascotAnchorRef = useRef<HTMLDivElement>(null);
  const mascotFixedRef = useRef<HTMLDivElement>(null);
  const mascotImageRef = useRef<HTMLImageElement>(null);
  const mascotGlowRef = useRef<HTMLDivElement>(null);
  const scrollTRef = useRef(0);

  const triggerHeroLeadership = () => {
    if (scrollTRef.current > 0.25) return;
    if (heroTimerRef.current) {
      clearTimeout(heroTimerRef.current);
    }
    setHeroLeadershipShow(true);
    setHeroCountdownKey((k) => k + 1);

    heroTimerRef.current = setTimeout(() => {
      setHeroLeadershipShow(false);
    }, 10000);
  };

  // Scroll-driven logo motion towards header logo (red arrow path)
  useEffect(() => {
    let animFrame: number;

    const updateLogoPosition = () => {
      const fixedWrapper = mascotFixedRef.current;
      const anchor = heroMascotAnchorRef.current;
      const img = mascotImageRef.current;
      const glow = mascotGlowRef.current;
      const slot = document.getElementById('header-logo-slot');

      if (!fixedWrapper || !anchor || !img || !slot) return;

      const scrollY = window.scrollY;
      const threshold = 240; // Pixels of scroll to reach the header
      const t = Math.min(1, Math.max(0, scrollY / threshold));
      scrollTRef.current = t;

      // Close leadership modal if user scrolls down
      if (scrollY > 30 && heroLeadershipShow) {
        setHeroLeadershipShow(false);
      }

      // Smoothstep curve for natural organic acceleration & deceleration
      const ease = t * t * (3 - 2 * t);

      // Measure coordinates in viewport
      const slotRect = slot.getBoundingClientRect();
      const anchorRect = anchor.getBoundingClientRect();

      // Viewport coordinates of hero mascot center at scrollY = 0:
      const heroX = anchorRect.left + anchorRect.width / 2;
      const heroY = anchorRect.top + anchorRect.height / 2 + scrollY;

      // Viewport coordinates of target slot center in sticky header:
      const targetX = slotRect.left + slotRect.width / 2;
      const targetY = slotRect.top + slotRect.height / 2;

      // Arc curve: gentle downward-left dip matching the red arrow trajectory
      const arc = Math.sin(t * Math.PI) * 35;

      // Interpolate viewport center:
      const currentX = heroX + ease * (targetX - heroX);
      const currentY = (heroY - scrollY) + ease * (targetY - (heroY - scrollY)) + arc;

      // Initial size 280px, target size matches slot (approx 40px)
      const initialSize = 280;
      const targetSize = slotRect.height || 40;
      const targetScale = targetSize / initialSize;
      const currentScale = 1 - ease * (1 - targetScale);

      // Center the 280px fixed box at (currentX, currentY)
      fixedWrapper.style.transform = `translate3d(${currentX - 140}px, ${currentY - 140}px, 0) scale(${currentScale})`;
      fixedWrapper.style.opacity = heroLeadershipShow ? '0' : '1';

      // Drop-shadow refinement as it docks in the header
      if (t >= 0.85) {
        img.style.filter = 'drop-shadow(0 2px 8px rgba(0,0,0,0.85)) drop-shadow(0 0 10px rgba(250,204,21,0.5))';
      } else {
        img.style.filter = 'drop-shadow(0 15px 35px rgba(0,0,0,0.95)) drop-shadow(0 0 35px rgba(250,204,21,0.45))';
      }

      // Ambient glow fades as the mascot leaves the hero section
      if (glow) {
        glow.style.opacity = `${Math.max(0, 1 - t * 2.5)}`;
      }
    };

    const onScroll = () => {
      cancelAnimationFrame(animFrame);
      animFrame = requestAnimationFrame(updateLogoPosition);
    };

    const onResize = () => {
      cancelAnimationFrame(animFrame);
      animFrame = requestAnimationFrame(updateLogoPosition);
    };

    // Initial positioning
    updateLogoPosition();

    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onResize, { passive: true });

    return () => {
      cancelAnimationFrame(animFrame);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onResize);
    };
  }, [heroLeadershipShow]);

  useEffect(() => {
    return () => {
      if (heroTimerRef.current) {
        clearTimeout(heroTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    let mounted = true;
    fetchPublicData()
      .then((data) => {
        if (mounted) {
          setGames(data.games || []);
          setConfig(data.config || {});
          setLoading(false);
        }
      })
      .catch(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, []);

  const bookingUrl = config.bookingDestination || '/dashboard';
  const discordUrl = config.discordInviteUrl || '/auth/discord';

  return (
    <div style={{ position: 'relative', overflow: 'hidden' }}>
      {/* Background Decorative Radial Glows */}
      <div
        style={{
          position: 'absolute',
          top: '-150px',
          left: '50%',
          transform: 'translateX(-50%)',
          width: '800px',
          height: '500px',
          background: 'radial-gradient(ellipse, rgba(124, 58, 237, 0.22) 0%, rgba(13, 11, 18, 0) 70%)',
          pointerEvents: 'none',
          zIndex: 0,
        }}
      />

      {/* ─── Hero Section ──────────────────────────────────────────────────────── */}
      <section
        style={{
          position: 'relative',
          padding: '5rem 0 4.5rem 0',
          textAlign: 'center',
          zIndex: 1,
        }}
      >
        <div className="container" style={{ maxWidth: '920px' }}>
          {/* Badge */}
          <div style={{ display: 'inline-flex', marginBottom: '1.5rem' }}>
            <span className="badge badge-purple" style={{ padding: '0.4rem 1rem', fontSize: '0.82rem' }}>
              ✦ High-Performance Gaming Services &amp; Marketplace
            </span>
          </div>

          {/* Moving Mascot Logo (Portaled directly to document.body with zIndex: 99999 to guarantee it sits ON TOP of the header bar) */}
          {typeof document !== 'undefined' && document.body
            ? createPortal(
                <div
                  ref={mascotFixedRef}
                  onClick={(e) => {
                    if (scrollTRef.current > 0.35) {
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    } else {
                      triggerHeroLeadership();
                    }
                  }}
                  onMouseEnter={() => {
                    if (scrollTRef.current < 0.2) {
                      triggerHeroLeadership();
                    }
                  }}
                  style={{
                    position: 'fixed',
                    top: 0,
                    left: 0,
                    width: '280px',
                    height: '280px',
                    zIndex: 99999, // GUARANTEED ON TOP OF HEADER (header is zIndex 50)
                    pointerEvents: heroLeadershipShow ? 'none' : 'auto',
                    cursor: 'pointer',
                    transformOrigin: 'center center',
                    willChange: 'transform',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <img
                    ref={mascotImageRef}
                    src="/assets/g4x-mascot-hd.png"
                    alt="G4X Community Mascot Logo"
                    style={{
                      width: '100%',
                      height: '100%',
                      objectFit: 'contain',
                      filter: 'drop-shadow(0 15px 35px rgba(0,0,0,0.95)) drop-shadow(0 0 35px rgba(250,204,21,0.45))',
                      transition: heroLeadershipShow ? 'opacity 0.45s cubic-bezier(0.16, 1, 0.3, 1)' : 'none',
                      opacity: heroLeadershipShow ? 0 : 1,
                    }}
                  />
                </div>,
                document.body
              )
            : null}

          {/* Logo Anchor / Reservation in Hero Section */}
          <div
            ref={heroMascotAnchorRef}
            onMouseEnter={triggerHeroLeadership}
            onClick={(e) => {
              if (scrollTRef.current >= 0.85) {
                window.scrollTo({ top: 0, behavior: 'smooth' });
              } else {
                triggerHeroLeadership();
              }
            }}
            style={{
              position: 'relative',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              margin: '0 auto 1.5rem auto',
              maxWidth: '440px',
              minHeight: '280px',
              width: '100%',
              cursor: 'pointer',
            }}
          >
            {/* Ambient pulsing golden-purple glow */}
            <div
              ref={mascotGlowRef}
              style={{
                position: 'absolute',
                inset: '-15px',
                background: 'radial-gradient(circle, rgba(250, 204, 21, 0.45) 0%, rgba(139, 92, 246, 0.4) 50%, transparent 72%)',
                filter: 'blur(32px)',
                borderRadius: '50%',
                zIndex: 0,
                pointerEvents: 'none',
                transition: 'opacity 0.2s ease',
              }}
            />
            
            {/* Invisible structural space reservation (prevents any layout jump) */}
            <div style={{ width: '280px', height: '280px', pointerEvents: 'none' }} />

            {/* Leadership Core Box overlay on Mascot (10 Seconds Display) - Transparent Rectangle */}
            <div
              className="leadership-core-box"
              style={{
                position: 'absolute',
                inset: 0,
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'center',
                alignItems: 'center',
                zIndex: 2,
                opacity: heroLeadershipShow ? 1 : 0,
                visibility: heroLeadershipShow ? 'visible' : 'hidden',
                transform: heroLeadershipShow ? 'scale(1)' : 'scale(0.9)',
                transition: 'all 0.45s cubic-bezier(0.16, 1, 0.3, 1)',
                pointerEvents: heroLeadershipShow ? 'auto' : 'none',
                background: 'rgba(20, 16, 32, 0.4)',
                border: '1px solid rgba(168, 85, 247, 0.45)',
                borderRadius: '4px',
                padding: '1.5rem 1.75rem',
                boxShadow: '0 8px 30px rgba(0, 0, 0, 0.4), 0 0 20px rgba(168, 85, 247, 0.25)',
                backdropFilter: 'blur(16px)',
                WebkitBackdropFilter: 'blur(16px)',
                textAlign: 'center',
                overflow: 'hidden',
              }}
              onClick={(e) => e.stopPropagation()}
            >
              {/* Glowing subtle top accent line */}
              <div
                style={{
                  position: 'absolute',
                  top: 0,
                  left: '10%',
                  right: '10%',
                  height: '1px',
                  background: 'linear-gradient(90deg, transparent, rgba(250, 204, 21, 0.8), rgba(168, 85, 247, 0.8), transparent)',
                }}
              />

              {/* Quote text */}
              <p
                style={{
                  margin: '0 0 0.65rem 0',
                  fontSize: '1.05rem',
                  lineHeight: 1.6,
                  color: '#f8fafc',
                  fontStyle: 'italic',
                  maxWidth: '380px',
                }}
              >
                &ldquo;Building a transparent, secure, and competitive gaming infrastructure for boosters and players worldwide.&rdquo;
              </p>

              <span
                style={{
                  fontSize: '0.82rem',
                  color: 'rgba(255, 255, 255, 0.75)',
                  fontStyle: 'normal',
                  fontWeight: 500,
                }}
              >
                — G4X Leadership Core
              </span>

              {/* 10s Countdown progress bar */}
              <div
                key={heroCountdownKey}
                style={{
                  position: 'absolute',
                  bottom: 0,
                  left: 0,
                  height: '3.5px',
                  background: 'linear-gradient(90deg, #facc15, #a855f7, #6366f1)',
                  boxShadow: '0 0 10px rgba(168, 85, 247, 0.8)',
                  animation: heroLeadershipShow ? 'g4xLeadershipCountdown 10s linear forwards' : 'none',
                }}
              />
            </div>
          </div>

          {/* Short Supporting Description */}
          <p
            style={{
              fontSize: '1.15rem',
              color: 'var(--text-muted)',
              lineHeight: 1.6,
              maxWidth: '720px',
              margin: '0 auto 2.5rem auto',
            }}
          >
            The verified gaming boost ecosystem. Connect directly with high-tier mythic boosters, vetted pilots and certified exchangers with double-entry ledger security.
          </p>

          {/* CTAs */}
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent: 'center',
              gap: '1.25rem',
            }}
          >
            <a href={bookingUrl} style={{ textDecoration: 'none' }}>
              <Button
                variant="cta"
                size="lg"
                className="btn-book-boost"
                style={{
                  borderRadius: '9999px',
                  padding: '0.85rem 2.25rem',
                  fontSize: '1rem',
                  fontWeight: 800,
                  boxShadow: '0 0 24px rgba(250, 204, 21, 0.45)',
                }}
              >
                Book a Boost
              </Button>
            </a>
            <a href={discordUrl} style={{ textDecoration: 'none' }}>
              <Button
                variant="purple"
                size="lg"
                className="btn-join-discord"
                style={{
                  borderRadius: '9999px',
                  padding: '0.85rem 2.25rem',
                  fontSize: '1rem',
                  fontWeight: 800,
                  boxShadow: '0 0 24px rgba(61, 13, 87, 0.45)',
                }}
              >
                Join Our Discord
              </Button>
            </a>
          </div>

          {/* Trust Metric Highlights */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
              gap: '1.25rem',
              marginTop: '4rem',
              borderTop: '1px solid var(--border-subtle)',
              paddingTop: '2.5rem',
            }}
          >
            <div>
              <div style={{ fontSize: '1.9rem', fontWeight: 800, color: 'var(--accent-lime)' }}>100%</div>
              <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                Double-Entry Accounting
              </div>
            </div>
            <div>
              <div style={{ fontSize: '1.9rem', fontWeight: 800, color: '#ffffff' }}>Verified</div>
              <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                Discord Auth &amp; Pilots
              </div>
            </div>
            <div>
              <div style={{ fontSize: '1.9rem', fontWeight: 800, color: 'var(--accent-lime)' }}>24/7</div>
              <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                Escrow Protected Payouts
              </div>
            </div>
            <div>
              <div style={{ fontSize: '1.9rem', fontWeight: 800, color: '#ffffff' }}>Multi-Game</div>
              <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                Live Catalog
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ─── Supported Services Section ────────────────────────────────────────── */}
      <section
        id="services"
        style={{
          padding: '5rem 0',
          backgroundColor: 'var(--bg-surface)',
          backdropFilter: 'blur(16px)',
          WebkitBackdropFilter: 'blur(16px)',
          borderTop: '1px solid var(--border-subtle)',
          borderBottom: '1px solid var(--border-subtle)',
        }}
      >
        <div className="container">
          <div style={{ textAlign: 'center', marginBottom: '3.5rem' }}>
            <span className="badge badge-lime" style={{ marginBottom: '0.75rem' }}>
              Service Catalog
            </span>
            <h2 style={{ fontSize: '2.2rem', marginBottom: '0.75rem' }}>Supported Games &amp; Services</h2>
            <p style={{ maxWidth: '600px', margin: '0 auto', fontSize: '0.98rem' }}>
              Explore our verified booster services. All services operate under strict quality guidelines and escrow safety rules.
            </p>
          </div>

          {loading ? (
            <div style={{ textAlign: 'center', padding: '3rem 0', color: 'var(--text-muted)' }}>
              Loading supported games catalog...
            </div>
          ) : games.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '2rem 0', color: 'var(--text-muted)' }}>
              No games currently enabled. Check back shortly.
            </div>
          ) : (
            <div ref={servicesGridRef} className="g4x-games-grid">
              {games.map((game, index) => (
                <GameServiceCard
                  key={game.slug}
                  game={game}
                  index={index}
                  bookingUrl={bookingUrl}
                  isVisible={cardsVisible}
                />
              ))}
            </div>
          )}
        </div>
      </section>

      {/* ─── Become a Booster / Join the Team ─────────────────────────────────── */}
      <section
        id="recruitment"
        style={{
          padding: '5.5rem 0',
          position: 'relative',
        }}
      >
        <div className="container">
          <div style={{ textAlign: 'center', marginBottom: '2.5rem' }}>
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.45rem',
                padding: '0.35rem 0.95rem',
                borderRadius: '9999px',
                border: '1px solid rgba(251, 191, 36, 0.4)',
                background: 'rgba(251, 191, 36, 0.08)',
                color: '#fbbf24',
                fontSize: '0.72rem',
                fontWeight: 700,
                letterSpacing: '0.08em',
                textTransform: 'uppercase',
                marginBottom: '0.85rem',
              }}
            >
              <span style={{ fontSize: '0.8rem' }}>✦</span> PARTNER PROGRAM
            </div>
            <h2
              style={{
                fontSize: '2.5rem',
                fontWeight: 800,
                color: '#ffffff',
                marginBottom: '0.5rem',
                letterSpacing: '-0.02em',
              }}
            >
              Become a Part of <span style={{ color: '#c084fc' }}>G4X</span>
            </h2>
            <p
              style={{
                maxWidth: '650px',
                margin: '0 auto 1.25rem auto',
                fontSize: '0.98rem',
                color: 'rgba(255, 255, 255, 0.65)',
              }}
            >
              Choose your role. Grow with the ecosystem.
            </p>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '0.75rem',
                marginTop: '0.5rem',
              }}
            >
              <span
                style={{
                  width: '40px',
                  height: '1px',
                  background: 'linear-gradient(90deg, transparent, rgba(168, 85, 247, 0.6))',
                }}
              />
              <span style={{ color: '#a855f7', fontSize: '0.75rem' }}>✦</span>
              <span
                style={{
                  width: '40px',
                  height: '1px',
                  background: 'linear-gradient(90deg, rgba(168, 85, 247, 0.6), transparent)',
                }}
              />
            </div>
          </div>

          <div ref={partnersGridRef} className="grid-3" style={{ gap: '1.25rem' }}>
            {(
              [
                {
                  id: 'booster',
                  cardClass: 'partner-card-booster',
                  buttonClass: 'btn-role-booster',
                  iconSrc: '/assets/roles/booster-icon.webp',
                  iconAlt: 'Booster Shield',
                  iconGlow: 'drop-shadow(0 0 12px rgba(132, 204, 22, 0.45))',
                  badgeEmoji: '👑',
                  badgeLabel: 'ELITE / COMPETITIVE',
                  badgeStyle: {
                    backgroundColor: 'rgba(132, 204, 22, 0.12)',
                    border: '1px solid rgba(132, 204, 22, 0.5)',
                    color: '#bef264',
                  },
                  titlePrefix: 'Become a',
                  titleHighlight: 'Booster',
                  titleHighlightColor: '#a3e635',
                  description:
                    'Demonstrate your high-tier in-game rating, mythic raiding logs or competitive rank. Earn reliable, automated payouts with transparent allocations.',
                  checklistColor: '#a3e635',
                  checklist: [
                    'Direct order claims on Discord',
                    'Fair booster pool split algorithms',
                    'USDT & Banking withdrawal methods',
                  ],
                  ctaText: 'Apply as Booster',
                  href: user ? '/profile' : '/auth/discord',
                },
                {
                  id: 'advertiser',
                  cardClass: 'partner-card-advertiser',
                  buttonClass: 'btn-role-advertiser',
                  iconSrc: '/assets/roles/advertiser-icon.webp',
                  iconAlt: 'Advertiser Megaphone',
                  iconGlow: 'drop-shadow(0 0 12px rgba(168, 85, 247, 0.45))',
                  badgeEmoji: '📈',
                  badgeLabel: 'GROWTH / BUSINESS',
                  badgeStyle: {
                    backgroundColor: 'rgba(168, 85, 247, 0.15)',
                    border: '1px solid rgba(168, 85, 247, 0.5)',
                    color: '#d8b4fe',
                  },
                  titlePrefix: 'Become an',
                  titleHighlight: 'Advertiser',
                  titleHighlightColor: '#c084fc',
                  description:
                    'Bring boost clients into the G4X network. Enjoy structured rank progression (Bronze to Founding Partner) with escalating commission basis points.',
                  checklistColor: '#c084fc',
                  checklist: [
                    'Tiered commission structures',
                    'Instant customer order routing',
                    'Automated balance accounting',
                  ],
                  ctaText: 'Apply as Advertiser',
                  href: user ? '/advertiser' : '/auth/discord',
                },
                {
                  id: 'exchanger',
                  cardClass: 'partner-card-exchanger',
                  buttonClass: 'btn-role-exchanger',
                  iconSrc: '/assets/roles/exchanger-icon.webp',
                  iconAlt: 'Exchanger Gem',
                  iconGlow: 'drop-shadow(0 0 12px rgba(245, 158, 11, 0.45))',
                  badgeEmoji: '⇄',
                  badgeLabel: 'TRADE / EXCHANGE',
                  badgeStyle: {
                    backgroundColor: 'rgba(245, 158, 11, 0.14)',
                    border: '1px solid rgba(245, 158, 11, 0.5)',
                    color: '#fde047',
                  },
                  titlePrefix: 'Become an',
                  titleHighlight: 'Exchanger',
                  titleHighlightColor: '#fbbf24',
                  description:
                    'Facilitate in-game gold and currency settlement across multiple realms. Provide liquidity and trade safely in our protected escrow marketplace.',
                  checklistColor: '#fbbf24',
                  checklist: [
                    'P2P gold market verification',
                    'Guaranteed payment escrow',
                    'Multi-realm trading opportunities',
                  ],
                  ctaText: 'Apply as Exchanger',
                  href: user ? '/exchange' : '/auth/discord',
                },
              ] satisfies PartnerRoleConfig[]
            ).map((role, index) => (
              <PartnerRoleCard
                key={role.id}
                role={role}
                index={index}
                isVisible={partnersVisible}
              />
            ))}
          </div>
        </div>
      </section>

      {/* ─── Security & Double-Entry Ledger Callout ────────────────────────────── */}
      <section
        style={{
          padding: '4rem 0',
          backgroundColor: 'rgba(24, 21, 36, 0.5)',
          backdropFilter: 'blur(16px)',
          WebkitBackdropFilter: 'blur(16px)',
          borderTop: '1px solid var(--border-subtle)',
        }}
      >
        <div className="container" style={{ maxWidth: '800px', textAlign: 'center' }}>
          <div
            style={{
              display: 'inline-flex',
              padding: '0.4rem 0.9rem',
              borderRadius: 'var(--radius-full)',
              backgroundColor: 'rgba(204, 255, 0, 0.1)',
              color: 'var(--accent-lime)',
              fontSize: '0.82rem',
              fontWeight: 700,
              marginBottom: '1rem',
              border: '1px solid rgba(204, 255, 0, 0.25)',
            }}
          >
            🛡️ Institutional Financial Integrity
          </div>
          <h2 style={{ fontSize: '1.8rem', marginBottom: '0.75rem' }}>
            Zero Compromise Security
          </h2>
          <p style={{ fontSize: '0.95rem', color: 'var(--text-muted)', lineHeight: 1.6, marginBottom: '2rem' }}>
            All operations are backed by immutable double-entry ledger bookkeeping, 24-hour escrow release holding periods, and timing-safe OwnerGate authentication.
          </p>
          <a href={user ? '/dashboard' : '/auth/discord'} className="btn btn-outline btn-sm">
            Explore Member Platform &rarr;
          </a>
        </div>
      </section>

      <style>{`
        @media (max-width: 640px) {
          .btn-book-boost,
          .btn-join-discord {
            width: 100% !important;
            padding: 0.75rem 1.25rem !important;
          }
          section {
            padding: 2.75rem 0 !important;
          }
        }
      `}</style>
    </div>
  );
};
