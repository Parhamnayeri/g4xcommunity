import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { History, ArrowRight, RefreshCw } from 'lucide-react';
import { DashboardHistoricalOrder } from '../../types/dashboard';
import { fetchOrderHistory } from '../../services/dashboard';
import {
  IdentityRequestTracker,
  createIdentityScoped,
  readIdentityScoped,
  IdentityScopedValue,
} from '../../utils/userStateGuard';

export interface OrderHistorySectionProps {
  userId?: string | null;
  approvedGames?: { gameSlug: string; gameName: string }[];
}

export const OrderHistorySection: React.FC<OrderHistorySectionProps> = ({
  userId = null,
  approvedGames = [],
}) => {
  const trackerRef = useRef<IdentityRequestTracker>(new IdentityRequestTracker());
  const effectiveUserId = userId ?? '__current__';
  if (trackerRef.current.getActiveUser() !== effectiveUserId) {
    trackerRef.current.setActiveUser(effectiveUserId);
  }

  const [scopedHistory, setScopedHistory] = useState<
    IdentityScopedValue<{
      orders: DashboardHistoricalOrder[];
      totalPages: number;
      total: number;
      discoveredGames: Record<string, string>;
    }>
  >(() =>
    createIdentityScoped(effectiveUserId, {
      orders: [],
      totalPages: 1,
      total: 0,
      discoveredGames: {},
    })
  );

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<'all' | 'completed' | 'cancelled'>('all');
  const [gameFilter, setGameFilter] = useState<string>('all');
  const [page, setPage] = useState(1);

  const currentData = readIdentityScoped(scopedHistory, effectiveUserId, {
    orders: [],
    totalPages: 1,
    total: 0,
    discoveredGames: {},
  });

  // Reset filters and page synchronously on user switch
  useEffect(() => {
    setStatusFilter('all');
    setGameFilter('all');
    setPage(1);
    setError(null);
  }, [effectiveUserId]);

  const loadHistory = useCallback(async () => {
    const req = trackerRef.current.begin('history', effectiveUserId);
    setLoading(true);
    setError(null);
    try {
      const res = await fetchOrderHistory({
        page,
        limit: 8,
        status: statusFilter,
        gameSlug: gameFilter,
        signal: req.signal,
      });
      if (!trackerRef.current.isCurrent('history', req.generation, req.expectedUserId)) {
        return;
      }
      const nextOrders = res.orders || [];
      setScopedHistory((prev) => {
        const prevVal = readIdentityScoped(prev, effectiveUserId, {
          orders: [],
          totalPages: 1,
          total: 0,
          discoveredGames: {},
        });
        const mergedGames = { ...prevVal.discoveredGames };
        for (const o of nextOrders) {
          if (o.gameSlug && o.gameDisplayName) {
            mergedGames[o.gameSlug] = o.gameDisplayName;
          }
        }
        return createIdentityScoped(effectiveUserId, {
          orders: nextOrders,
          totalPages: Math.max(1, res.pagination?.totalPages || 1),
          total: res.pagination?.total || 0,
          discoveredGames: mergedGames,
        });
      });
    } catch (err: unknown) {
      if (
        (err instanceof Error && err.name === 'AbortError') ||
        !trackerRef.current.isCurrent('history', req.generation, req.expectedUserId)
      ) {
        return;
      }
      setError(err instanceof Error ? err.message : 'Failed to load order history');
    } finally {
      if (trackerRef.current.isCurrent('history', req.generation, req.expectedUserId)) {
        setLoading(false);
      }
    }
  }, [page, statusFilter, gameFilter, effectiveUserId]);

  useEffect(() => {
    void loadHistory();
    return () => {
      trackerRef.current.invalidate('history');
    };
  }, [loadHistory]);

  const gameOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const g of approvedGames) {
      if (g.gameSlug && g.gameName) {
        map.set(g.gameSlug, g.gameName);
      }
    }
    for (const [slug, name] of Object.entries(currentData.discoveredGames)) {
      if (!map.has(slug)) {
        map.set(slug, name);
      }
    }
    return Array.from(map.entries()).map(([slug, name]) => ({ slug, name }));
  }, [approvedGames, currentData.discoveredGames]);

  const handleStatusChange = (status: 'all' | 'completed' | 'cancelled') => {
    setStatusFilter(status);
    setPage(1);
  };

  const handleGameChange = (slug: string) => {
    setGameFilter(slug);
    setPage(1);
  };

  return (
    <div
      style={{
        backgroundColor: 'rgba(25, 26, 33, 0.65)',
        backdropFilter: 'blur(16px)',
        WebkitBackdropFilter: 'blur(16px)',
        border: '1px solid rgba(255, 255, 255, 0.08)',
        borderRadius: '16px',
        padding: '1.5rem',
        display: 'flex',
        flexDirection: 'column',
        gap: '1rem',
        boxSizing: 'border-box',
      }}
    >
      {/* Header and Filter bar */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '0.75rem',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
          <div
            style={{
              width: '28px',
              height: '28px',
              borderRadius: '6px',
              backgroundColor: 'rgba(214, 166, 0, 0.12)',
              border: '1px solid rgba(214, 166, 0, 0.3)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <History size={16} color="#D6A600" />
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 800, color: '#F4F4F5' }}>
                Complete Order History
              </h3>
              <span
                style={{
                  fontSize: '0.7rem',
                  fontWeight: 800,
                  backgroundColor: 'rgba(214, 166, 0, 0.12)',
                  color: '#D6A600',
                  border: '1px solid rgba(214, 166, 0, 0.25)',
                  padding: '2px 8px',
                  borderRadius: '999px',
                }}
              >
                {currentData.total} Total
              </span>
            </div>
            <p style={{ margin: 0, fontSize: '0.8rem', color: '#71717A' }}>
              Completed and closed boost orders across your G4X account.
            </p>
          </div>
        </div>

        {/* Game & Status Filters + Workspace Link */}
        <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '0.6rem' }}>
          <select
            aria-label="Filter order history by game"
            value={gameFilter}
            onChange={(e) => handleGameChange(e.target.value)}
            style={{
              backgroundColor: 'rgba(20, 21, 27, 0.85)',
              color: '#F4F4F5',
              border: '1px solid rgba(255, 255, 255, 0.12)',
              borderRadius: '8px',
              padding: '0.4rem 0.7rem',
              fontSize: '0.78rem',
              fontWeight: 600,
              outline: 'none',
            }}
          >
            <option value="all">All Games</option>
            {gameOptions.map((g) => (
              <option key={g.slug} value={g.slug}>
                {g.name}
              </option>
            ))}
          </select>

          <div
            style={{
              display: 'inline-flex',
              backgroundColor: 'rgba(20, 21, 27, 0.7)',
              padding: '3px',
              borderRadius: '8px',
              border: '1px solid rgba(255, 255, 255, 0.08)',
              gap: '2px',
            }}
          >
            {(['all', 'completed', 'cancelled'] as const).map((status) => {
              const isActive = statusFilter === status;
              return (
                <button
                  key={status}
                  type="button"
                  onClick={() => handleStatusChange(status)}
                  style={{
                    padding: '4px 10px',
                    fontSize: '0.75rem',
                    fontWeight: 700,
                    borderRadius: '6px',
                    border: 'none',
                    cursor: 'pointer',
                    backgroundColor: isActive ? '#D6A600' : 'transparent',
                    color: isActive ? '#0B0C10' : '#A1A1AA',
                    textTransform: 'capitalize',
                  }}
                >
                  {status}
                </button>
              );
            })}
          </div>

          <Link
            to="/orders"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              fontSize: '0.78rem',
              fontWeight: 700,
              color: '#D6A600',
              textDecoration: 'none',
              padding: '0.35rem 0.6rem',
              borderRadius: '8px',
              backgroundColor: 'rgba(214, 166, 0, 0.08)',
              border: '1px solid rgba(214, 166, 0, 0.25)',
            }}
          >
            <span>Orders Workspace</span>
            <ArrowRight size={13} />
          </Link>
        </div>
      </div>

      {loading ? (
        <div
          style={{
            padding: '2.25rem',
            textAlign: 'center',
            color: '#A1A1AA',
            fontSize: '0.85rem',
            backgroundColor: 'rgba(14, 15, 20, 0.45)',
            borderRadius: '12px',
            border: '1px solid rgba(255, 255, 255, 0.06)',
          }}
        >
          Loading historical orders...
        </div>
      ) : error ? (
        <div
          role="alert"
          style={{
            padding: '1.5rem',
            borderRadius: '12px',
            backgroundColor: 'rgba(239, 68, 68, 0.08)',
            border: '1px solid rgba(239, 68, 68, 0.25)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '1rem',
          }}
        >
          <div style={{ color: '#FCA5A5', fontSize: '0.85rem' }}>{error}</div>
          <button
            type="button"
            onClick={() => void loadHistory()}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.4rem',
              padding: '0.45rem 0.85rem',
              borderRadius: '8px',
              border: '1px solid rgba(255, 255, 255, 0.15)',
              backgroundColor: 'rgba(20, 21, 27, 0.8)',
              color: '#F4F4F5',
              fontSize: '0.78rem',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            <RefreshCw size={13} />
            <span>Retry</span>
          </button>
        </div>
      ) : currentData.orders.length === 0 ? (
        <div
          style={{
            padding: '2.25rem 1rem',
            textAlign: 'center',
            color: '#71717A',
            fontSize: '0.85rem',
            backgroundColor: 'rgba(14, 15, 20, 0.45)',
            borderRadius: '12px',
            border: '1px dashed rgba(255, 255, 255, 0.1)',
          }}
        >
          No past orders matching the selected filters.
        </div>
      ) : (
        <div style={{ overflowX: 'auto' }}>
          <table
            style={{
              width: '100%',
              borderCollapse: 'collapse',
              fontSize: '0.82rem',
              textAlign: 'left',
            }}
          >
            <thead>
              <tr style={{ borderBottom: '1px solid rgba(255, 255, 255, 0.08)', color: '#A1A1AA' }}>
                <th style={{ padding: '0.65rem 0.75rem' }}>Order Ref</th>
                <th style={{ padding: '0.65rem 0.75rem' }}>Game &amp; Service</th>
                <th style={{ padding: '0.65rem 0.75rem' }}>Your Role</th>
                <th style={{ padding: '0.65rem 0.75rem' }}>Status</th>
                <th style={{ padding: '0.65rem 0.75rem', textAlign: 'right' }}>Amount</th>
                <th style={{ padding: '0.65rem 0.75rem' }}>Completed / Created</th>
              </tr>
            </thead>
            <tbody>
              {currentData.orders.map((o) => {
                const isCompleted = o.status === 'completed';
                return (
                  <tr
                    key={o.id}
                    style={{
                      borderBottom: '1px solid rgba(255, 255, 255, 0.05)',
                    }}
                  >
                    <td style={{ padding: '0.7rem 0.75rem', fontFamily: 'monospace', fontWeight: 700, color: '#F4F4F5' }}>
                      #{o.orderRef}
                    </td>
                    <td style={{ padding: '0.7rem 0.75rem' }}>
                      <div style={{ fontWeight: 600, color: '#F4F4F5' }}>{o.serviceDisplayName}</div>
                      <div style={{ fontSize: '0.74rem', color: '#A1A1AA' }}>{o.gameDisplayName}</div>
                    </td>
                    <td style={{ padding: '0.7rem 0.75rem' }}>
                      <span
                        style={{
                          fontSize: '0.7rem',
                          fontWeight: 700,
                          padding: '2px 8px',
                          borderRadius: '999px',
                          backgroundColor:
                            o.userRelation === 'booster' ? 'rgba(214, 166, 0, 0.14)' : 'rgba(124, 58, 237, 0.16)',
                          color: o.userRelation === 'booster' ? '#D6A600' : '#C084FC',
                          border: `1px solid ${
                            o.userRelation === 'booster' ? 'rgba(214, 166, 0, 0.3)' : 'rgba(124, 58, 237, 0.35)'
                          }`,
                          textTransform: 'capitalize',
                        }}
                      >
                        {o.userRelation}
                      </span>
                    </td>
                    <td style={{ padding: '0.7rem 0.75rem' }}>
                      <span
                        style={{
                          fontSize: '0.72rem',
                          fontWeight: 700,
                          padding: '2px 8px',
                          borderRadius: '999px',
                          backgroundColor: isCompleted ? 'rgba(54, 201, 143, 0.12)' : 'rgba(239, 68, 68, 0.12)',
                          color: isCompleted ? '#36C98F' : '#F87171',
                          border: `1px solid ${
                            isCompleted ? 'rgba(54, 201, 143, 0.3)' : 'rgba(239, 68, 68, 0.3)'
                          }`,
                        }}
                      >
                        {isCompleted ? 'Completed' : o.status}
                      </span>
                    </td>
                    <td
                      style={{
                        padding: '0.7rem 0.75rem',
                        textAlign: 'right',
                        fontWeight: 700,
                        color: isCompleted ? '#D6A600' : '#A1A1AA',
                      }}
                    >
                      ${o.amountUsd} USD
                    </td>
                    <td style={{ padding: '0.7rem 0.75rem', color: '#A1A1AA', fontSize: '0.78rem' }}>
                      {o.completedAt
                        ? new Date(o.completedAt).toLocaleDateString()
                        : new Date(o.createdAt).toLocaleDateString()}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          {/* Pagination Controls */}
          {currentData.totalPages > 1 && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                paddingTop: '0.85rem',
                marginTop: '0.5rem',
                borderTop: '1px solid rgba(255, 255, 255, 0.08)',
              }}
            >
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                style={{
                  padding: '0.4rem 0.85rem',
                  borderRadius: '8px',
                  border: '1px solid rgba(255, 255, 255, 0.12)',
                  backgroundColor: 'rgba(20, 21, 27, 0.8)',
                  color: page <= 1 ? '#52525B' : '#F4F4F5',
                  fontSize: '0.78rem',
                  fontWeight: 700,
                  cursor: page <= 1 ? 'not-allowed' : 'pointer',
                }}
              >
                &larr; Previous
              </button>
              <span style={{ fontSize: '0.8rem', color: '#A1A1AA' }}>
                Page <strong style={{ color: '#F4F4F5' }}>{page}</strong> of{' '}
                <strong style={{ color: '#F4F4F5' }}>{currentData.totalPages}</strong>
              </span>
              <button
                type="button"
                disabled={page >= currentData.totalPages}
                onClick={() => setPage((p) => Math.min(currentData.totalPages, p + 1))}
                style={{
                  padding: '0.4rem 0.85rem',
                  borderRadius: '8px',
                  border: '1px solid rgba(255, 255, 255, 0.12)',
                  backgroundColor: 'rgba(20, 21, 27, 0.8)',
                  color: page >= currentData.totalPages ? '#52525B' : '#F4F4F5',
                  fontSize: '0.78rem',
                  fontWeight: 700,
                  cursor: page >= currentData.totalPages ? 'not-allowed' : 'pointer',
                }}
              >
                Next &rarr;
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default OrderHistorySection;
