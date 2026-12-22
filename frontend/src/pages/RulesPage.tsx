import React, { useEffect, useState, useMemo, useCallback, useRef } from 'react';
import { fetchPublicPolicy } from '../services/policy';
import { PolicyVersion } from '../types/policy';
import { LoadingState } from '../components/ui/LoadingState';
import { ErrorState } from '../components/ui/ErrorState';

export const RulesPage: React.FC = () => {
  const [policy, setPolicy] = useState<PolicyVersion | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [copiedSection, setCopiedSection] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const requestGenRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);

  const loadPolicy = useCallback(async () => {
    if (abortRef.current) {
      abortRef.current.abort();
    }
    const controller = new AbortController();
    abortRef.current = controller;
    const reqGen = ++requestGenRef.current;

    setLoading(true);
    setError(null);

    try {
      const res = await fetchPublicPolicy({ signal: controller.signal });
      if (reqGen !== requestGenRef.current || controller.signal.aborted) return;

      if (res && res.success && res.policy && Array.isArray(res.policy.sections)) {
        if (res.policy.status && res.policy.status !== 'PUBLISHED') {
          setPolicy(null);
          setError('No active published policy version is currently available.');
        } else {
          setPolicy(res.policy);
        }
      } else {
        setPolicy(null);
        setError('No active published policy document was returned by the server.');
      }
    } catch (err: unknown) {
      if (
        (err instanceof Error && err.name === 'AbortError') ||
        reqGen !== requestGenRef.current ||
        controller.signal.aborted
      ) {
        return;
      }
      setPolicy(null);
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to load the authoritative G4X Policy & Rules document.'
      );
    } finally {
      if (reqGen === requestGenRef.current && !controller.signal.aborted) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    void loadPolicy();
    return () => {
      if (abortRef.current) {
        abortRef.current.abort();
      }
    };
  }, [loadPolicy]);

  const handleCopyLink = (sectionKey: string) => {
    const url = `${window.location.origin}/rules#${sectionKey}`;
    navigator.clipboard.writeText(url).then(() => {
      setCopiedSection(sectionKey);
      setTimeout(() => setCopiedSection(null), 2500);
    });
  };

  const formattedEffectiveDate = useMemo(() => {
    if (!policy?.effectiveDate) return 'Effective date unavailable';
    try {
      return new Date(policy.effectiveDate).toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      });
    } catch {
      return policy.effectiveDate;
    }
  }, [policy?.effectiveDate]);

  const activeSections = useMemo(() => {
    return (policy?.sections || []).filter((s) => s.isActive);
  }, [policy]);

  // Filter sections based on search query and category
  const filteredSections = useMemo(() => {
    return activeSections.filter((sec) => {
      if (selectedCategory !== 'all' && sec.sectionKey !== selectedCategory) {
        return false;
      }
      if (!searchQuery.trim()) return true;
      const query = searchQuery.toLowerCase();
      const matchTitle = sec.title.toLowerCase().includes(query);
      const matchContent = sec.content?.toLowerCase().includes(query);
      const matchSub = sec.subsections.some(
        (sub) =>
          sub.title.toLowerCase().includes(query) ||
          sub.content?.toLowerCase().includes(query)
      );
      return matchTitle || matchContent || matchSub;
    });
  }, [activeSections, selectedCategory, searchQuery]);

  // Get visual theme per section number matching the mockup
  const getSectionTheme = (secNum: number) => {
    switch (secNum) {
      case 1:
        return {
          icon: '⚖️',
          accent: '#fbbf24',
          border: '1.5px solid rgba(251, 191, 36, 0.65)',
          glow: '0 0 28px rgba(251, 191, 36, 0.22), 0 10px 32px rgba(0, 0, 0, 0.45)',
          bg: 'linear-gradient(135deg, rgba(0, 0, 0, 0.6) 17%, rgba(68, 14, 98, 0.45) 57%, rgba(255, 170, 0, 0.18) 90%)',
          badgeBg: 'rgba(251, 191, 36, 0.14)',
          badgeColor: '#fbbf24',
        };
      case 2:
        return {
          icon: '⚔️',
          accent: '#c084fc',
          border: '1.5px solid rgba(168, 85, 247, 0.65)',
          glow: '0 0 28px rgba(168, 85, 247, 0.25), 0 10px 32px rgba(0, 0, 0, 0.45)',
          bg: 'linear-gradient(135deg, rgba(0, 0, 0, 0.6) 17%, rgba(68, 14, 98, 0.5) 57%, rgba(30, 10, 50, 0.4) 90%)',
          badgeBg: 'rgba(168, 85, 247, 0.16)',
          badgeColor: '#d8b4fe',
        };
      case 3:
        return {
          icon: '📢',
          accent: '#e879f9',
          border: '1.5px solid rgba(232, 121, 249, 0.65)',
          glow: '0 0 28px rgba(232, 121, 249, 0.22), 0 10px 32px rgba(0, 0, 0, 0.45)',
          bg: 'linear-gradient(135deg, rgba(0, 0, 0, 0.6) 17%, rgba(88, 14, 110, 0.45) 57%, rgba(255, 170, 0, 0.15) 90%)',
          badgeBg: 'rgba(232, 121, 249, 0.14)',
          badgeColor: '#f5d0fe',
        };
      case 4:
        return {
          icon: '💎',
          accent: '#f59e0b',
          border: '1.5px solid rgba(245, 158, 11, 0.85)',
          glow: '0 0 35px rgba(245, 158, 11, 0.35), 0 12px 36px rgba(0, 0, 0, 0.5)',
          bg: 'linear-gradient(135deg, rgba(245, 158, 11, 0.28) 0%, rgba(180, 83, 9, 0.35) 45%, rgba(18, 10, 28, 0.75) 100%)',
          badgeBg: 'rgba(245, 158, 11, 0.22)',
          badgeColor: '#fde047',
        };
      case 5:
        return {
          icon: '👛',
          accent: '#c084fc',
          border: '1.5px solid rgba(168, 85, 247, 0.65)',
          glow: '0 0 28px rgba(168, 85, 247, 0.25), 0 10px 32px rgba(0, 0, 0, 0.45)',
          bg: 'linear-gradient(135deg, rgba(0, 0, 0, 0.6) 17%, rgba(68, 14, 98, 0.45) 57%, rgba(255, 170, 0, 0.15) 90%)',
          badgeBg: 'rgba(168, 85, 247, 0.16)',
          badgeColor: '#d8b4fe',
        };
      case 6:
        return {
          icon: '🪪',
          accent: '#38bdf8',
          border: '1.5px solid rgba(56, 189, 248, 0.65)',
          glow: '0 0 28px rgba(56, 189, 248, 0.22), 0 10px 32px rgba(0, 0, 0, 0.45)',
          bg: 'linear-gradient(135deg, rgba(0, 0, 0, 0.6) 17%, rgba(14, 40, 75, 0.45) 57%, rgba(68, 14, 98, 0.35) 90%)',
          badgeBg: 'rgba(56, 189, 248, 0.16)',
          badgeColor: '#7dd3fc',
        };
      default:
        return {
          icon: '📜',
          accent: '#c084fc',
          border: '1px solid rgba(255, 255, 255, 0.12)',
          glow: '0 8px 32px rgba(0, 0, 0, 0.4)',
          bg: 'linear-gradient(135deg, rgba(0, 0, 0, 0.55) 17%, rgba(68, 14, 98, 0.42) 57%, rgba(255, 170, 0, 0.15) 90%)',
          badgeBg: 'rgba(255, 255, 255, 0.1)',
          badgeColor: '#ffffff',
        };
    }
  };

  if (loading) {
    return (
      <div style={{ minHeight: '70vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '3rem 1rem' }}>
        <LoadingState message="Loading official G4X Policy & Rules..." />
      </div>
    );
  }

  if (error || !policy) {
    return (
      <div style={{ minHeight: '70vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '3rem 1rem' }}>
        <ErrorState
          title="Official Policy & Rules Unavailable"
          message={
            error ||
            'The authoritative published policy document could not be loaded right now. Please try again.'
          }
          onRetry={() => void loadPolicy()}
        />
      </div>
    );
  }

  return (
    <div
      style={{
        position: 'relative',
        overflow: 'hidden',
        minHeight: '100vh',
        padding: '3rem 0 6rem',
      }}
    >
      {/* Background Decorative Radial Glows (matching landing page spectrum) */}
      <div
        style={{
          position: 'absolute',
          top: '-160px',
          left: '50%',
          transform: 'translateX(-50%)',
          width: '950px',
          height: '600px',
          background: 'radial-gradient(ellipse, rgba(124, 58, 237, 0.32) 0%, rgba(13, 11, 18, 0) 70%)',
          pointerEvents: 'none',
          zIndex: 0,
        }}
      />
      <div
        style={{
          position: 'absolute',
          top: '32%',
          right: '-150px',
          width: '720px',
          height: '720px',
          background: 'radial-gradient(circle, rgba(68, 14, 98, 0.28) 0%, transparent 60%)',
          pointerEvents: 'none',
          zIndex: 0,
        }}
      />
      <div
        style={{
          position: 'absolute',
          bottom: '8%',
          left: '-150px',
          width: '720px',
          height: '720px',
          background: 'radial-gradient(circle, rgba(255, 170, 0, 0.16) 0%, transparent 60%)',
          pointerEvents: 'none',
          zIndex: 0,
        }}
      />

      <div className="container print-policy" style={{ maxWidth: '1040px', position: 'relative', zIndex: 1 }}>
        {/* Centered Hero Header matching uploaded mockup */}
        <div style={{ textAlign: 'center', marginBottom: '2.5rem' }}>
          {/* Badge */}
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.45rem',
              padding: '0.35rem 1rem',
              borderRadius: '9999px',
              border: '1px solid rgba(251, 191, 36, 0.4)',
              background: 'rgba(251, 191, 36, 0.08)',
              color: '#fbbf24',
              fontSize: '0.74rem',
              fontWeight: 700,
              letterSpacing: '0.08em',
              textTransform: 'uppercase',
              marginBottom: '1rem',
            }}
          >
            <span>✦</span> Policy &amp; Rules
          </div>

          {/* Centered Large Title */}
          <h1
            style={{
              fontSize: '3rem',
              fontWeight: 800,
              margin: '0 0 0.85rem',
              color: '#ffffff',
              letterSpacing: '-0.02em',
              lineHeight: 1.15,
            }}
          >
            G4X <span style={{ color: '#c084fc' }}>Community</span>
            <br />
            Official Policy &amp; Rules
          </h1>

          <p
            style={{
              color: 'rgba(255, 255, 255, 0.72)',
              fontSize: '1rem',
              lineHeight: 1.6,
              maxWidth: '650px',
              margin: '0 auto 2rem auto',
            }}
          >
            This authoritative policy document governs all activities, services, orders, communications, and financial operations within the G4X Community platform and official Discord server.
          </p>

          {/* Interactive Search Bar (matching mockup) */}
          <div
            style={{
              maxWidth: '640px',
              margin: '0 auto 1.75rem auto',
              position: 'relative',
              display: 'flex',
              alignItems: 'center',
            }}
          >
            <input
              type="text"
              placeholder="Search policy, rules, or keywords..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              style={{
                width: '100%',
                padding: '0.85rem 3.5rem 0.85rem 1.4rem',
                borderRadius: '9999px',
                background: 'rgba(20, 14, 32, 0.75)',
                backdropFilter: 'blur(16px)',
                WebkitBackdropFilter: 'blur(16px)',
                border: '1.5px solid rgba(168, 85, 247, 0.45)',
                color: '#ffffff',
                fontSize: '0.94rem',
                outline: 'none',
                boxShadow: '0 0 20px rgba(168, 85, 247, 0.2), 0 8px 32px rgba(0, 0, 0, 0.4)',
                transition: 'border-color 0.25s ease, box-shadow 0.25s ease',
              }}
              onFocus={(e) => {
                e.currentTarget.style.borderColor = 'rgba(192, 132, 252, 0.85)';
                e.currentTarget.style.boxShadow = '0 0 28px rgba(168, 85, 247, 0.4), 0 8px 32px rgba(0, 0, 0, 0.5)';
              }}
              onBlur={(e) => {
                e.currentTarget.style.borderColor = 'rgba(168, 85, 247, 0.45)';
                e.currentTarget.style.boxShadow = '0 0 20px rgba(168, 85, 247, 0.2), 0 8px 32px rgba(0, 0, 0, 0.4)';
              }}
            />
            <button
              type="button"
              aria-label="Search"
              style={{
                position: 'absolute',
                right: '6px',
                width: '38px',
                height: '38px',
                borderRadius: '50%',
                background: 'linear-gradient(135deg, #c084fc 0%, #a855f7 100%)',
                border: 'none',
                color: '#ffffff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                boxShadow: '0 0 12px rgba(168, 85, 247, 0.5)',
              }}
            >
              🔍
            </button>
          </div>

          {/* Quick Info Bar matching mockup */}
          <div
            style={{
              maxWidth: '820px',
              margin: '0 auto',
              background:
                'linear-gradient(135deg, rgba(0, 0, 0, 0.55) 17%, rgba(68, 14, 98, 0.38) 57%, rgba(255, 170, 0, 0.12) 90%)',
              backdropFilter: 'blur(16px)',
              WebkitBackdropFilter: 'blur(16px)',
              border: '1px solid rgba(255, 255, 255, 0.1)',
              borderRadius: '9999px',
              padding: '0.65rem 1.4rem',
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '1.25rem',
              fontSize: '0.8rem',
              color: 'rgba(255, 255, 255, 0.75)',
              boxShadow: '0 8px 24px rgba(0, 0, 0, 0.35)',
            }}
          >
            <span><strong style={{ color: '#fbbf24' }}>✦</strong> {policy.title}</span>
            <span><strong style={{ color: '#c084fc' }}>✦</strong> {activeSections.length} Active Sections</span>
            <span><strong style={{ color: '#38bdf8' }}>✦</strong> Effective: <strong style={{ color: '#ffffff' }}>{formattedEffectiveDate}</strong></span>
            <span><strong style={{ color: '#a3e635' }}>✦</strong> Version {policy.versionNumber}.0 Published</span>
            <button
              type="button"
              onClick={() => window.print()}
              style={{
                background: 'none',
                border: 'none',
                color: '#ffffff',
                cursor: 'pointer',
                fontWeight: 600,
                fontSize: '0.8rem',
                padding: 0,
              }}
            >
              🖨️ Print / Save PDF
            </button>
          </div>
        </div>

        {/* Category Switcher Tabs matching mockup */}
        <div
          className="no-print"
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '0.65rem',
            marginBottom: '2.5rem',
          }}
        >
          <button
            type="button"
            onClick={() => setSelectedCategory('all')}
            style={{
              padding: '0.5rem 1.15rem',
              borderRadius: '9999px',
              fontSize: '0.84rem',
              fontWeight: 600,
              cursor: 'pointer',
              border: selectedCategory === 'all' ? '1.5px solid #c084fc' : '1px solid rgba(255, 255, 255, 0.12)',
              background: selectedCategory === 'all' ? 'rgba(168, 85, 247, 0.25)' : 'rgba(255, 255, 255, 0.05)',
              color: selectedCategory === 'all' ? '#ffffff' : 'rgba(255, 255, 255, 0.7)',
              backdropFilter: 'blur(12px)',
              transition: 'all 0.22s ease',
              boxShadow: selectedCategory === 'all' ? '0 0 16px rgba(168, 85, 247, 0.4)' : 'none',
            }}
          >
            All Sections ({activeSections.length})
          </button>

          {activeSections.map((sec) => {
            const isSelected = selectedCategory === sec.sectionKey;
            const theme = getSectionTheme(sec.sectionNumber);
            return (
              <button
                key={sec.id}
                type="button"
                onClick={() => {
                  setSelectedCategory(sec.sectionKey);
                  const el = document.getElementById(sec.sectionKey);
                  if (el) el.scrollIntoView({ behavior: 'smooth' });
                }}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.4rem',
                  padding: '0.5rem 1.15rem',
                  borderRadius: '9999px',
                  fontSize: '0.84rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                  border: isSelected ? `1.5px solid ${theme.accent}` : '1px solid rgba(255, 255, 255, 0.12)',
                  background: isSelected ? theme.badgeBg : 'rgba(255, 255, 255, 0.05)',
                  color: isSelected ? '#ffffff' : 'rgba(255, 255, 255, 0.7)',
                  backdropFilter: 'blur(12px)',
                  transition: 'all 0.22s ease',
                  boxShadow: isSelected ? `0 0 16px ${theme.accent}55` : 'none',
                }}
              >
                <span>{theme.icon}</span>
                <span>{sec.title.replace(/^\d+\.\s*/, '')}</span>
              </button>
            );
          })}
        </div>

        {/* Section Cards */}
        {filteredSections.length === 0 ? (
          <div
            style={{
              textAlign: 'center',
              padding: '3rem 1.5rem',
              background: 'rgba(255, 255, 255, 0.04)',
              borderRadius: '20px',
              border: '1px solid rgba(255, 255, 255, 0.1)',
            }}
          >
            <div style={{ fontSize: '2rem', marginBottom: '0.75rem' }}>🔍</div>
            <h3 style={{ color: '#ffffff', marginBottom: '0.5rem' }}>No matching rules found</h3>
            <p style={{ color: 'rgba(255, 255, 255, 0.65)', fontSize: '0.92rem', marginBottom: '1.25rem' }}>
              No rules or policies match "{searchQuery}". Try a different keyword or reset filters.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setSelectedCategory('all');
              }}
              style={{
                padding: '0.5rem 1.25rem',
                borderRadius: '9999px',
                background: 'linear-gradient(135deg, #c084fc 0%, #a855f7 100%)',
                color: '#ffffff',
                border: 'none',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              Reset Search &amp; Filters
            </button>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '2.25rem' }}>
            {filteredSections.map((sec) => {
              const theme = getSectionTheme(sec.sectionNumber);

              return (
                <section key={sec.id} id={sec.sectionKey} style={{ scrollMarginTop: '5rem' }}>
                  <div
                    className="rules-card-box"
                    style={{
                      position: 'relative',
                      background: theme.bg,
                      backdropFilter: 'blur(16px)',
                      WebkitBackdropFilter: 'blur(16px)',
                      border: theme.border,
                      borderRadius: '24px',
                      padding: '2.2rem 2.4rem',
                      overflow: 'hidden',
                      boxShadow: theme.glow,
                      transition: 'all 0.28s ease',
                    }}
                  >
                    {/* Header Row: Number + Icon + Title on left, Link button on right */}
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        borderBottom: '1px solid rgba(255, 255, 255, 0.08)',
                        paddingBottom: '1.1rem',
                        marginBottom: '1.4rem',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
                        <span
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            width: '34px',
                            height: '34px',
                            borderRadius: '10px',
                            backgroundColor: theme.badgeBg,
                            color: theme.badgeColor,
                            fontSize: '0.95rem',
                            fontWeight: 800,
                            border: `1px solid ${theme.accent}44`,
                          }}
                        >
                          {sec.sectionNumber}.
                        </span>
                        <span style={{ fontSize: '1.25rem' }}>{theme.icon}</span>
                        <h2
                          style={{
                            fontSize: '1.4rem',
                            fontWeight: 800,
                            margin: 0,
                            color: theme.accent,
                            letterSpacing: '-0.01em',
                          }}
                        >
                          {sec.title.replace(/^\d+\.\s*/, '')}
                        </h2>
                      </div>

                      {/* Link Button (preserves Link / Copied functionality) */}
                      <button
                        type="button"
                        className="no-print"
                        onClick={() => handleCopyLink(sec.sectionKey)}
                        title="Copy link to this section"
                        style={{
                          fontSize: '0.75rem',
                          padding: '0.35rem 0.95rem',
                          borderRadius: '9999px',
                          background: 'rgba(255, 255, 255, 0.08)',
                          border: '1px solid rgba(255, 255, 255, 0.16)',
                          color: '#ffffff',
                          cursor: 'pointer',
                          fontWeight: 600,
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.35rem',
                          transition: 'all 0.2s ease',
                          backdropFilter: 'blur(8px)',
                        }}
                      >
                        {copiedSection === sec.sectionKey ? '✓ Copied' : '🔗 Link'}
                      </button>
                    </div>

                    {/* Section Lead Description */}
                    {sec.content && (
                      <p
                        style={{
                          fontSize: '0.94rem',
                          color: 'rgba(255, 255, 255, 0.8)',
                          lineHeight: 1.65,
                          marginBottom: '1.6rem',
                        }}
                      >
                        {sec.content}
                      </p>
                    )}

                    {/* Subsections with authentic verbatim text */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
                      {sec.subsections
                        .filter((sub: any) => sub.isActive)
                        .map((sub: any) => {
                          return (
                            <div key={sub.id}>
                              <h3
                                style={{
                                  fontSize: '1.08rem',
                                  fontWeight: 700,
                                  margin: '0 0 0.55rem',
                                  color: '#ffffff',
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: '0.5rem',
                                }}
                              >
                                <span style={{ color: theme.accent, fontSize: '0.9rem' }}>✔</span>
                                {sub.title}
                              </h3>

                              {/* Render table if contentType is TABLE or JSON data present */}
                              {sub.contentType === 'TABLE' && sub.tableDataJson ? (
                                (() => {
                                  try {
                                    const tbl = JSON.parse(sub.tableDataJson);
                                    return (
                                      <div style={{ margin: '1.15rem 0', overflowX: 'auto' }}>
                                        <table
                                          style={{
                                            width: '100%',
                                            borderCollapse: 'collapse',
                                            borderRadius: '12px',
                                            overflow: 'hidden',
                                            background: 'rgba(0, 0, 0, 0.35)',
                                            border: '1px solid rgba(255, 255, 255, 0.08)',
                                          }}
                                        >
                                          <thead>
                                            <tr style={{ background: 'rgba(68, 14, 98, 0.55)' }}>
                                              {tbl.headers.map((h: string, idx: number) => (
                                                <th
                                                  key={idx}
                                                  style={{
                                                    padding: '0.75rem 1rem',
                                                    textAlign: 'left',
                                                    fontSize: '0.8rem',
                                                    fontWeight: 700,
                                                    letterSpacing: '0.05em',
                                                    color: '#ffffff',
                                                    textTransform: 'uppercase',
                                                    borderBottom: '1px solid rgba(255, 255, 255, 0.1)',
                                                  }}
                                                >
                                                  {h}
                                                </th>
                                              ))}
                                            </tr>
                                          </thead>
                                          <tbody>
                                            {tbl.rows.map((row: string[], rIdx: number) => (
                                              <tr
                                                key={rIdx}
                                                style={{
                                                  borderBottom:
                                                    rIdx === tbl.rows.length - 1
                                                      ? 'none'
                                                      : '1px solid rgba(255, 255, 255, 0.05)',
                                                }}
                                              >
                                                {row.map((cell: string, cIdx: number) => (
                                                  <td
                                                    key={cIdx}
                                                    style={{
                                                      padding: '0.75rem 1rem',
                                                      fontSize: '0.88rem',
                                                      fontWeight: cIdx === 0 ? 600 : 700,
                                                      color: cIdx === 1 ? '#fbbf24' : '#ffffff',
                                                    }}
                                                  >
                                                    {cell}
                                                  </td>
                                                ))}
                                              </tr>
                                            ))}
                                          </tbody>
                                        </table>
                                      </div>
                                    );
                                  } catch {
                                    return (
                                      <div
                                        style={{
                                          fontSize: '0.92rem',
                                          color: 'rgba(255, 255, 255, 0.75)',
                                          lineHeight: 1.68,
                                          whiteSpace: 'pre-line',
                                        }}
                                      >
                                        {sub.content}
                                      </div>
                                    );
                                  }
                                })()
                              ) : (
                                <div
                                  style={{
                                    fontSize: '0.92rem',
                                    color: 'rgba(255, 255, 255, 0.75)',
                                    lineHeight: 1.68,
                                    whiteSpace: 'pre-line',
                                    paddingLeft: '1.4rem',
                                  }}
                                >
                                  {sub.content}
                                </div>
                              )}
                            </div>
                          );
                        })}
                    </div>
                  </div>
                </section>
              );
            })}
          </div>
        )}

        {/* Footer Acknowledgement Notice */}
        <div
          className="no-print"
          style={{
            marginTop: '4rem',
            textAlign: 'center',
            padding: '1.75rem',
            borderTop: '1px solid rgba(255, 255, 255, 0.08)',
            color: 'rgba(255, 255, 255, 0.55)',
            fontSize: '0.85rem',
          }}
        >
          <p style={{ margin: 0 }}>
            G4X Community · Version {policy?.versionNumber || 1}.0 · Questions or disputes? Open a ticket via the official G4X Discord server.
          </p>
        </div>
      </div>

      <style>{`
        .rules-card-box:hover {
          transform: translateY(-3px);
        }
      `}</style>
    </div>
  );
};
