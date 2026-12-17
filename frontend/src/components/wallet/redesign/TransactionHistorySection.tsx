import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  Clock,
  CreditCard,
  Bitcoin,
  Building2,
  ChevronRight,
  ChevronDown,
  ShieldCheck,
  RefreshCw,
  AlertCircle,
  Lock,
  X,
} from 'lucide-react';
import { DepositHistoryItem, LedgerHistoryItem } from '../../../types/wallet';
import { fetchDepositHistory, fetchLedgerActivity } from '../../../services/wallet';
import { WithdrawalHistoryTable } from '../../withdraw/WithdrawalHistoryTable';
import {
  IdentityRequestTracker,
  createIdentityScoped,
  readIdentityScoped,
  IdentityScopedValue,
} from '../../../utils/userStateGuard';

interface TransactionHistorySectionProps {
  refreshTrigger: number;
  userId?: string | null;
  canDeposit?: boolean;
  onBalanceSync?: () => void;
}

type HistoryTab = 'deposits' | 'withdrawals' | 'ledger';

export const TransactionHistorySection: React.FC<TransactionHistorySectionProps> = ({
  refreshTrigger,
  userId = null,
  canDeposit = true,
  onBalanceSync,
}) => {
  const effectiveUserId = userId ?? '__current__';
  const trackerRef = useRef<IdentityRequestTracker>(new IdentityRequestTracker());
  if (trackerRef.current.getActiveUser() !== effectiveUserId) {
    trackerRef.current.setActiveUser(effectiveUserId);
  }

  const defaultTab: HistoryTab = canDeposit ? 'deposits' : 'withdrawals';
  const [activeTab, setActiveTab] = useState<HistoryTab>(defaultTab);
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'COMPLETED' | 'PENDING' | 'REJECTED'>('ALL');
  const [page, setPage] = useState<number>(1);
  const [limit, setLimit] = useState<number>(10);
  const [showAllMode, setShowAllMode] = useState<boolean>(false);

  const [scopedDeposits, setScopedDeposits] = useState<
    IdentityScopedValue<{
      items: DepositHistoryItem[];
      total: number;
      totalPages: number;
    }>
  >(() => createIdentityScoped(effectiveUserId, { items: [], total: 0, totalPages: 1 }));

  const [scopedLedger, setScopedLedger] = useState<
    IdentityScopedValue<{
      items: LedgerHistoryItem[];
      total: number;
      totalPages: number;
    }>
  >(() => createIdentityScoped(effectiveUserId, { items: [], total: 0, totalPages: 1 }));

  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<{ message: string; isForbidden: boolean } | null>(null);
  const [selectedDeposit, setSelectedDeposit] = useState<DepositHistoryItem | null>(null);

  const depositsData = readIdentityScoped(scopedDeposits, effectiveUserId, {
    items: [],
    total: 0,
    totalPages: 1,
  });
  const ledgerData = readIdentityScoped(scopedLedger, effectiveUserId, {
    items: [],
    total: 0,
    totalPages: 1,
  });

  // Reset tab, pagination, filters, and open detail modals immediately on identity change
  useEffect(() => {
    setActiveTab(canDeposit ? 'deposits' : 'withdrawals');
    setStatusFilter('ALL');
    setPage(1);
    setLimit(10);
    setShowAllMode(false);
    setSelectedDeposit(null);
    setError(null);
  }, [effectiveUserId, canDeposit]);

  const loadDeposits = useCallback(async () => {
    if (!canDeposit) return;
    const req = trackerRef.current.begin('wallet-deposits', effectiveUserId);
    setLoading(true);
    setError(null);
    try {
      const res = await fetchDepositHistory(page, limit, { signal: req.signal });
      if (!trackerRef.current.isCurrent('wallet-deposits', req.generation, req.expectedUserId)) {
        return;
      }
      if (res && res.success && Array.isArray(res.deposits)) {
        setScopedDeposits(
          createIdentityScoped(req.expectedUserId, {
            items: res.deposits,
            total: res.total ?? res.deposits.length,
            totalPages: Math.max(1, res.totalPages ?? 1),
          })
        );
      } else {
        setError({
          message: 'Failed to retrieve authoritative deposit history.',
          isForbidden: false,
        });
      }
    } catch (err: unknown) {
      if (
        (err instanceof Error && err.name === 'AbortError') ||
        !trackerRef.current.isCurrent('wallet-deposits', req.generation, req.expectedUserId)
      ) {
        return;
      }
      const statusCode = (err as { status?: number } | null)?.status;
      setScopedDeposits(createIdentityScoped(req.expectedUserId, { items: [], total: 0, totalPages: 1 }));
      setError({
        message:
          statusCode === 403
            ? 'Deposit history access is restricted for this account role.'
            : err instanceof Error
              ? err.message
              : 'Unable to load deposit history.',
        isForbidden: statusCode === 403,
      });
    } finally {
      if (trackerRef.current.isCurrent('wallet-deposits', req.generation, req.expectedUserId)) {
        setLoading(false);
      }
    }
  }, [canDeposit, effectiveUserId, page, limit]);

  const loadLedger = useCallback(async () => {
    const req = trackerRef.current.begin('wallet-ledger', effectiveUserId);
    setLoading(true);
    setError(null);
    try {
      const res = await fetchLedgerActivity(page, limit, { signal: req.signal });
      if (!trackerRef.current.isCurrent('wallet-ledger', req.generation, req.expectedUserId)) {
        return;
      }
      if (res && res.success && Array.isArray(res.entries)) {
        setScopedLedger(
          createIdentityScoped(req.expectedUserId, {
            items: res.entries,
            total: res.total ?? res.entries.length,
            totalPages: Math.max(1, res.totalPages ?? 1),
          })
        );
      } else {
        setError({
          message: 'Failed to retrieve wallet ledger entries.',
          isForbidden: false,
        });
      }
    } catch (err: unknown) {
      if (
        (err instanceof Error && err.name === 'AbortError') ||
        !trackerRef.current.isCurrent('wallet-ledger', req.generation, req.expectedUserId)
      ) {
        return;
      }
      const statusCode = (err as { status?: number } | null)?.status;
      setScopedLedger(createIdentityScoped(req.expectedUserId, { items: [], total: 0, totalPages: 1 }));
      setError({
        message:
          statusCode === 403
            ? 'Ledger history access is restricted for this account role.'
            : err instanceof Error
              ? err.message
              : 'Unable to load wallet ledger.',
        isForbidden: statusCode === 403,
      });
    } finally {
      if (trackerRef.current.isCurrent('wallet-ledger', req.generation, req.expectedUserId)) {
        setLoading(false);
      }
    }
  }, [effectiveUserId, page, limit]);

  useEffect(() => {
    if (activeTab === 'deposits') {
      if (canDeposit) {
        void loadDeposits();
      }
    } else if (activeTab === 'ledger') {
      void loadLedger();
    } else {
      setLoading(false);
      setError(null);
    }
    return () => {
      trackerRef.current.invalidate('wallet-deposits');
      trackerRef.current.invalidate('wallet-ledger');
    };
  }, [activeTab, canDeposit, loadDeposits, loadLedger, refreshTrigger]);

  const handleTabChange = (nextTab: HistoryTab) => {
    if (nextTab === 'deposits' && !canDeposit) return;
    setActiveTab(nextTab);
    setPage(1);
    setShowAllMode(false);
    setLimit(10);
    setError(null);
  };

  const handleStatusFilterChange = (nextStatus: 'ALL' | 'COMPLETED' | 'PENDING' | 'REJECTED') => {
    setStatusFilter(nextStatus);
    setPage(1);
  };

  const handleViewAllTransactions = () => {
    setStatusFilter('ALL');
    setPage(1);
    setShowAllMode(true);
    setLimit(50);
    if (activeTab === 'withdrawals') {
      setActiveTab('ledger');
    }
  };

  const filteredDeposits = React.useMemo(() => {
    if (statusFilter === 'ALL') return depositsData.items;
    return depositsData.items.filter((d) => {
      const s = (d.status || '').toUpperCase();
      if (statusFilter === 'COMPLETED') {
        return s.includes('CONFIRMED') || s.includes('APPROVED') || s.includes('COMPLETED');
      }
      if (statusFilter === 'REJECTED') {
        return s.includes('REJECT') || s.includes('CANCEL') || s.includes('FAILED') || s.includes('EXPIRED');
      }
      return (
        !s.includes('CONFIRMED') &&
        !s.includes('APPROVED') &&
        !s.includes('COMPLETED') &&
        !s.includes('REJECT') &&
        !s.includes('CANCEL') &&
        !s.includes('FAILED') &&
        !s.includes('EXPIRED')
      );
    });
  }, [depositsData.items, statusFilter]);

  const activeTotal = activeTab === 'deposits' ? depositsData.total : ledgerData.total;
  const activeTotalPages = activeTab === 'deposits' ? depositsData.totalPages : ledgerData.totalPages;

  const getMethodIcon = (methodStr: string) => {
    const m = (methodStr || '').toUpperCase();
    if (m.includes('CRYPTO') || m.includes('NOWPAYMENT') || m.includes('USDT') || m.includes('BTC')) {
      return (
        <div
          style={{
            width: '40px',
            height: '40px',
            borderRadius: '10px',
            background: 'linear-gradient(135deg, #F59E0B 0%, #D97706 100%)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Bitcoin size={20} color="#FFFFFF" />
        </div>
      );
    }
    if (m.includes('BANK') || m.includes('PAYA') || m.includes('SATNA')) {
      return (
        <div
          style={{
            width: '40px',
            height: '40px',
            borderRadius: '10px',
            background: 'linear-gradient(135deg, #0EA5E9 0%, #1E3A8A 100%)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Building2 size={20} color="#FFFFFF" />
        </div>
      );
    }
    return (
      <div
        style={{
          width: '40px',
          height: '40px',
          borderRadius: '10px',
          background: 'linear-gradient(135deg, #8B5CF6 0%, #6D28D9 100%)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <CreditCard size={20} color="#FFFFFF" />
      </div>
    );
  };

  const renderStatusBadge = (status: string) => {
    const s = (status || '').toUpperCase();
    if (s.includes('CONFIRMED') || s.includes('APPROVED') || s.includes('COMPLETED')) {
      return (
        <span
          style={{
            padding: '0.35rem 0.85rem',
            borderRadius: '999px',
            backgroundColor: 'rgba(16, 185, 129, 0.15)',
            border: '1px solid rgba(16, 185, 129, 0.35)',
            color: '#10B981',
            fontSize: '0.78rem',
            fontWeight: 800,
          }}
        >
          Completed
        </span>
      );
    }
    if (s.includes('REJECT') || s.includes('CANCEL') || s.includes('FAILED') || s.includes('EXPIRED')) {
      return (
        <span
          style={{
            padding: '0.35rem 0.85rem',
            borderRadius: '999px',
            backgroundColor: 'rgba(239, 68, 68, 0.15)',
            border: '1px solid rgba(239, 68, 68, 0.35)',
            color: '#EF4444',
            fontSize: '0.78rem',
            fontWeight: 800,
          }}
        >
          {status}
        </span>
      );
    }
    return (
      <span
        style={{
          padding: '0.35rem 0.85rem',
          borderRadius: '999px',
          backgroundColor: 'rgba(245, 185, 66, 0.15)',
          border: '1px solid rgba(245, 185, 66, 0.35)',
          color: '#F5B942',
          fontSize: '0.78rem',
          fontWeight: 800,
        }}
      >
        {status || 'Pending'}
      </span>
    );
  };

  return (
    <section
      id="transaction-history-section"
      style={{
        borderRadius: '18px',
        background: 'linear-gradient(135deg, rgba(25, 20, 38, 0.75) 0%, rgba(21, 17, 33, 0.85) 100%)',
        backdropFilter: 'blur(20px)',
        WebkitBackdropFilter: 'blur(20px)',
        border: '1px solid rgba(255, 255, 255, 0.08)',
        boxShadow: '0 16px 40px rgba(0, 0, 0, 0.45)',
        overflow: 'hidden',
      }}
    >
      {/* ─── Header Row ─────────────────────────────────────────────────── */}
      <div
        style={{
          padding: '1.5rem 2rem',
          borderBottom: '1px solid rgba(255, 255, 255, 0.08)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '1rem',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
          <div
            style={{
              width: '42px',
              height: '42px',
              borderRadius: '12px',
              background: 'linear-gradient(135deg, rgba(139, 92, 246, 0.3) 0%, rgba(91, 33, 182, 0.4) 100%)',
              border: '1px solid rgba(167, 139, 250, 0.3)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Clock size={20} color="#C4B5FD" />
          </div>
          <div>
            <h2 style={{ fontSize: '1.25rem', fontWeight: 800, color: '#FFFFFF', margin: 0 }}>
              Transaction History
            </h2>
            <p style={{ fontSize: '0.82rem', color: '#A7A0B8', margin: 0 }}>
              {activeTab === 'deposits'
                ? `Deposit requests (${depositsData.total} total)`
                : activeTab === 'withdrawals'
                  ? 'Withdrawal requests & settlement queue'
                  : `Immutable wallet ledger (${ledgerData.total} entries)`}
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
          {activeTab === 'deposits' && (
            <div style={{ position: 'relative' }}>
              <select
                aria-label="Filter deposits by status"
                value={statusFilter}
                onChange={(e) =>
                  handleStatusFilterChange(e.target.value as 'ALL' | 'COMPLETED' | 'PENDING' | 'REJECTED')
                }
                style={{
                  appearance: 'none',
                  WebkitAppearance: 'none',
                  padding: '0.55rem 2.2rem 0.55rem 1rem',
                  borderRadius: '10px',
                  backgroundColor: 'rgba(21, 17, 33, 0.8)',
                  border: '1px solid rgba(255, 255, 255, 0.12)',
                  color: '#FFFFFF',
                  fontSize: '0.82rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  outline: 'none',
                }}
              >
                <option value="ALL">All Statuses</option>
                <option value="COMPLETED">Completed</option>
                <option value="PENDING">Pending</option>
                <option value="REJECTED">Rejected</option>
              </select>
              <ChevronDown
                size={14}
                color="#A7A0B8"
                style={{
                  position: 'absolute',
                  right: '0.75rem',
                  top: '50%',
                  transform: 'translateY(-50%)',
                  pointerEvents: 'none',
                }}
              />
            </div>
          )}

          {/* Sub-tab pills */}
          <div
            style={{
              display: 'flex',
              backgroundColor: 'rgba(21, 17, 33, 0.7)',
              padding: '3px',
              borderRadius: '10px',
              border: '1px solid rgba(255, 255, 255, 0.08)',
              gap: '2px',
            }}
          >
            {canDeposit && (
              <button
                type="button"
                onClick={() => handleTabChange('deposits')}
                style={{
                  padding: '0.45rem 0.9rem',
                  borderRadius: '8px',
                  backgroundColor: activeTab === 'deposits' ? '#8B5CF6' : 'transparent',
                  color: activeTab === 'deposits' ? '#FFFFFF' : '#A7A0B8',
                  border: 'none',
                  fontSize: '0.8rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  transition: 'all 0.15s ease',
                }}
              >
                Deposit Requests
              </button>
            )}
            <button
              type="button"
              onClick={() => handleTabChange('withdrawals')}
              style={{
                padding: '0.45rem 0.9rem',
                borderRadius: '8px',
                backgroundColor: activeTab === 'withdrawals' ? '#8B5CF6' : 'transparent',
                color: activeTab === 'withdrawals' ? '#FFFFFF' : '#A7A0B8',
                border: 'none',
                fontSize: '0.8rem',
                fontWeight: 700,
                cursor: 'pointer',
                transition: 'all 0.15s ease',
              }}
            >
              Withdrawals
            </button>
            <button
              type="button"
              onClick={() => handleTabChange('ledger')}
              style={{
                padding: '0.45rem 0.9rem',
                borderRadius: '8px',
                backgroundColor: activeTab === 'ledger' ? '#8B5CF6' : 'transparent',
                color: activeTab === 'ledger' ? '#FFFFFF' : '#A7A0B8',
                border: 'none',
                fontSize: '0.8rem',
                fontWeight: 700,
                cursor: 'pointer',
                transition: 'all 0.15s ease',
              }}
            >
              Ledger Activity
            </button>
          </div>
        </div>
      </div>

      {/* ─── Tab Body ─────────────────────────────────────────────────────── */}
      <div style={{ padding: '1rem 1.5rem' }}>
        {activeTab === 'withdrawals' ? (
          <WithdrawalHistoryTable
            key={effectiveUserId}
            lastUpdated={refreshTrigger}
            onBalanceSync={onBalanceSync}
          />
        ) : loading ? (
          <div style={{ padding: '3rem 1rem', textAlign: 'center', color: '#A7A0B8', fontSize: '0.88rem' }}>
            Loading {activeTab === 'deposits' ? 'deposit requests' : 'ledger entries'}...
          </div>
        ) : error ? (
          <div
            role="alert"
            style={{
              padding: '1.5rem',
              borderRadius: '14px',
              backgroundColor: error.isForbidden ? 'rgba(139, 92, 246, 0.1)' : 'rgba(239, 68, 68, 0.1)',
              border: `1px solid ${error.isForbidden ? 'rgba(139, 92, 246, 0.35)' : 'rgba(239, 68, 68, 0.35)'}`,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '1rem',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', color: '#FCA5A5', fontSize: '0.86rem' }}>
              {error.isForbidden ? <Lock size={18} color="#C4B5FD" /> : <AlertCircle size={18} color="#EF4444" />}
              <span>{error.message}</span>
            </div>
            {!error.isForbidden && (
              <button
                type="button"
                onClick={() => (activeTab === 'deposits' ? void loadDeposits() : void loadLedger())}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.4rem',
                  padding: '0.45rem 0.9rem',
                  borderRadius: '8px',
                  border: '1px solid rgba(255, 255, 255, 0.2)',
                  backgroundColor: 'rgba(255, 255, 255, 0.08)',
                  color: '#FFFFFF',
                  fontSize: '0.78rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                <RefreshCw size={14} />
                <span>Retry</span>
              </button>
            )}
          </div>
        ) : activeTab === 'deposits' ? (
          filteredDeposits.length === 0 ? (
            <div style={{ padding: '3rem 1rem', textAlign: 'center', color: '#A7A0B8', fontSize: '0.88rem' }}>
              No deposit transactions found matching the selected filter.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
              {filteredDeposits.map((item) => {
                const amountText =
                  item.creditedAmountUsd ||
                  item.expectedUsd ||
                  `$${((item.expectedUsdCents ?? 0) / 100).toFixed(2)}`;
                const dateText = item.date
                  ? new Date(item.date).toLocaleDateString('en-US', {
                      month: 'short',
                      day: 'numeric',
                      year: 'numeric',
                    })
                  : '—';
                const timeText = item.date
                  ? new Date(item.date).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                  : '—';

                return (
                  <div
                    key={item.id || item.fundingRef}
                    onClick={() => setSelectedDeposit(item)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '1rem 1.25rem',
                      borderRadius: '14px',
                      backgroundColor: 'rgba(21, 17, 33, 0.65)',
                      border: '1px solid rgba(255, 255, 255, 0.06)',
                      cursor: 'pointer',
                      transition: 'all 0.2s cubic-bezier(0.16, 1, 0.3, 1)',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                      {getMethodIcon(item.fundingMethod)}

                      <div>
                        <div style={{ fontSize: '0.92rem', fontWeight: 800, color: '#FFFFFF', letterSpacing: '-0.01em' }}>
                          {item.fundingMethod === 'MANUAL_CARD'
                            ? 'Card to Card (IRT)'
                            : item.fundingMethod === 'CRYPTO' || item.fundingMethod === 'NOWPAYMENTS'
                              ? 'Crypto (NOWPayments)'
                              : item.fundingMethod || 'Deposit'}
                        </div>
                        <div style={{ fontSize: '0.75rem', color: '#A7A0B8', marginTop: '0.2rem' }}>
                          {dateText} • {timeText} • {item.fundingRef}
                        </div>
                      </div>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '1.25rem' }}>
                      <span style={{ fontSize: '1.05rem', fontWeight: 900, color: '#FFFFFF', letterSpacing: '-0.01em' }}>
                        {amountText}
                      </span>

                      {renderStatusBadge(item.status)}

                      <ChevronRight size={18} color="#71717A" />
                    </div>
                  </div>
                );
              })}
            </div>
          )
        ) : ledgerData.items.length === 0 ? (
          <div style={{ padding: '3rem 1rem', textAlign: 'center', color: '#A7A0B8', fontSize: '0.88rem' }}>
            No ledger activity recorded yet.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
            {ledgerData.items.map((entry) => (
              <div
                key={entry.id || entry.entryRef}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '1rem 1.25rem',
                  borderRadius: '14px',
                  backgroundColor: 'rgba(21, 17, 33, 0.65)',
                  border: '1px solid rgba(255, 255, 255, 0.06)',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                  <div
                    style={{
                      width: '40px',
                      height: '40px',
                      borderRadius: '10px',
                      backgroundColor: 'rgba(139, 92, 246, 0.15)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <ShieldCheck size={20} color="#A78BFA" />
                  </div>
                  <div>
                    <div style={{ fontSize: '0.9rem', fontWeight: 800, color: '#FFFFFF' }}>
                      {entry.description || entry.entryType}
                    </div>
                    <div style={{ fontSize: '0.75rem', color: '#A7A0B8', fontFamily: 'monospace' }}>
                      {entry.entryRef} • {new Date(entry.createdAt).toLocaleDateString()}
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                  <span
                    style={{
                      fontSize: '1.05rem',
                      fontWeight: 900,
                      color: entry.direction === 'CREDIT' ? '#10B981' : '#F87171',
                    }}
                  >
                    {entry.direction === 'CREDIT' ? `+${entry.amountUsd}` : `-${entry.amountUsd}`}
                  </span>
                  <span style={{ fontSize: '0.72rem', color: '#A7A0B8' }}>
                    Bal: {entry.balanceAfterAvailableUsd ?? '—'}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Server-Side Pagination Controls for Deposits & Ledger */}
        {activeTab !== 'withdrawals' && !loading && !error && (activeTotalPages > 1 || activeTotal > limit) && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginTop: '1rem',
              paddingTop: '0.85rem',
              borderTop: '1px solid rgba(255, 255, 255, 0.08)',
              flexWrap: 'wrap',
              gap: '0.75rem',
            }}
          >
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              style={{
                padding: '0.45rem 0.9rem',
                borderRadius: '8px',
                backgroundColor: 'rgba(21, 17, 33, 0.8)',
                border: '1px solid rgba(255, 255, 255, 0.14)',
                color: page <= 1 ? '#52525B' : '#FFFFFF',
                fontSize: '0.8rem',
                fontWeight: 700,
                cursor: page <= 1 ? 'not-allowed' : 'pointer',
              }}
            >
              &larr; Previous
            </button>

            <span style={{ fontSize: '0.82rem', color: '#A7A0B8' }}>
              Page <strong style={{ color: '#FFFFFF' }}>{page}</strong> of{' '}
              <strong style={{ color: '#FFFFFF' }}>{activeTotalPages}</strong> ({activeTotal} records)
            </span>

            <button
              type="button"
              disabled={page >= activeTotalPages}
              onClick={() => setPage((p) => Math.min(activeTotalPages, p + 1))}
              style={{
                padding: '0.45rem 0.9rem',
                borderRadius: '8px',
                backgroundColor: 'rgba(21, 17, 33, 0.8)',
                border: '1px solid rgba(255, 255, 255, 0.14)',
                color: page >= activeTotalPages ? '#52525B' : '#FFFFFF',
                fontSize: '0.8rem',
                fontWeight: 700,
                cursor: page >= activeTotalPages ? 'not-allowed' : 'pointer',
              }}
            >
              Next &rarr;
            </button>
          </div>
        )}
      </div>

      {/* ─── Footer Action: View All Transactions (Ledger 50/page) ──────────── */}
      {activeTab !== 'withdrawals' && (
        <div
          style={{
            padding: '1rem 1.5rem',
            borderTop: '1px solid rgba(255, 255, 255, 0.06)',
            textAlign: 'center',
            backgroundColor: 'rgba(10, 8, 16, 0.35)',
          }}
        >
          {!showAllMode ? (
            <button
              type="button"
              onClick={handleViewAllTransactions}
              style={{
                background: 'none',
                border: 'none',
                color: '#C4B5FD',
                fontSize: '0.85rem',
                fontWeight: 800,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.4rem',
              }}
            >
              <span>View All Transactions (50 / page)</span>
              <ChevronRight size={15} />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                setShowAllMode(false);
                setLimit(10);
                setPage(1);
              }}
              style={{
                background: 'none',
                border: 'none',
                color: '#A7A0B8',
                fontSize: '0.82rem',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              Show Compact View (10 / page)
            </button>
          )}
        </div>
      )}

      {/* ─── Deposit Details Modal ───────────────────────────────────────── */}
      {selectedDeposit && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 3000,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '1rem',
          }}
        >
          <div
            onClick={() => setSelectedDeposit(null)}
            style={{
              position: 'fixed',
              inset: 0,
              backgroundColor: 'rgba(5, 6, 10, 0.75)',
              backdropFilter: 'blur(12px)',
            }}
          />

          <div
            style={{
              position: 'relative',
              width: '500px',
              maxWidth: '100%',
              borderRadius: '16px',
              background: 'linear-gradient(135deg, rgba(25, 20, 38, 0.95) 0%, rgba(18, 14, 28, 0.98) 100%)',
              border: '1.5px solid rgba(139, 92, 246, 0.35)',
              boxShadow: '0 24px 60px rgba(0, 0, 0, 0.85)',
              overflow: 'hidden',
              zIndex: 3001,
            }}
          >
            <div
              style={{
                padding: '1.25rem 1.5rem',
                borderBottom: '1px solid rgba(255, 255, 255, 0.08)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 800, color: '#FFFFFF' }}>
                Deposit Receipt Details
              </h3>
              <button
                type="button"
                onClick={() => setSelectedDeposit(null)}
                style={{ background: 'none', border: 'none', color: '#A7A0B8', cursor: 'pointer' }}
              >
                <X size={20} />
              </button>
            </div>

            <div style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ fontSize: '0.82rem', color: '#A7A0B8' }}>Reference ID:</span>
                <span style={{ fontSize: '0.85rem', fontWeight: 800, color: '#FFFFFF', fontFamily: 'monospace' }}>
                  {selectedDeposit.fundingRef || `#${selectedDeposit.id}`}
                </span>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ fontSize: '0.82rem', color: '#A7A0B8' }}>Credited / Expected Amount:</span>
                <span style={{ fontSize: '1.15rem', fontWeight: 900, color: '#D6A600' }}>
                  {selectedDeposit.creditedAmountUsd || selectedDeposit.expectedUsd || '$0.00'}
                </span>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ fontSize: '0.82rem', color: '#A7A0B8' }}>Status:</span>
                <div>{renderStatusBadge(selectedDeposit.status)}</div>
              </div>

              {selectedDeposit.evidenceRef && (
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ fontSize: '0.82rem', color: '#A7A0B8' }}>Tracking Number:</span>
                  <span style={{ fontSize: '0.85rem', fontWeight: 700, color: '#FFFFFF', fontFamily: 'monospace' }}>
                    {selectedDeposit.evidenceRef}
                  </span>
                </div>
              )}

              {selectedDeposit.payerIdentifier && (
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ fontSize: '0.82rem', color: '#A7A0B8' }}>Payer Identifier:</span>
                  <span style={{ fontSize: '0.85rem', fontWeight: 700, color: '#FFFFFF' }}>
                    {selectedDeposit.payerIdentifier}
                  </span>
                </div>
              )}

              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ fontSize: '0.82rem', color: '#A7A0B8' }}>Submission Date:</span>
                <span style={{ fontSize: '0.85rem', color: '#FFFFFF' }}>
                  {new Date(selectedDeposit.date).toLocaleString()}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};

export default TransactionHistorySection;
