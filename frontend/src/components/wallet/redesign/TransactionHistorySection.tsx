import React, { useState, useEffect, useCallback } from 'react';
import { Clock, CreditCard, Bitcoin, Building2, ChevronRight, ChevronDown, Search, Filter, ShieldCheck, X } from 'lucide-react';
import { DepositHistoryItem, LedgerHistoryItem } from '../../../types/wallet';
import { fetchDepositHistory, fetchLedgerActivity } from '../../../services/wallet';

interface TransactionHistorySectionProps {
  refreshTrigger: number;
}

export const TransactionHistorySection: React.FC<TransactionHistorySectionProps> = ({
  refreshTrigger,
}) => {
  const [activeTab, setActiveTab] = useState<'deposits' | 'ledger'>('deposits');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'COMPLETED' | 'PENDING' | 'REJECTED'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  
  // Data states
  const [deposits, setDeposits] = useState<DepositHistoryItem[]>([]);
  const [ledgerEntries, setLedgerEntries] = useState<LedgerHistoryItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedDeposit, setSelectedDeposit] = useState<DepositHistoryItem | null>(null);

  // Fetch deposits
  const loadDeposits = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchDepositHistory(1, 15);
      setDeposits(res && res.success && Array.isArray(res.deposits) ? res.deposits : []);
    } catch {
      setDeposits([]);
    } finally {
      setLoading(false);
    }
  }, []);

  // Fetch ledger
  const loadLedger = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchLedgerActivity(1, 15);
      setLedgerEntries(res && res.success && Array.isArray(res.entries) ? res.entries : []);
    } catch {
      setLedgerEntries([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (activeTab === 'deposits') {
      loadDeposits();
    } else {
      loadLedger();
    }
  }, [activeTab, loadDeposits, loadLedger, refreshTrigger]);

  // Method icon helper
  const getMethodIcon = (methodStr: string) => {
    const m = (methodStr || '').toUpperCase();
    if (m.includes('CRYPTO') || m.includes('NOWPAYMENT') || m.includes('USDT') || m.includes('BTC')) {
      return (
        <div style={{ width: '40px', height: '40px', borderRadius: '10px', background: 'linear-gradient(135deg, #F59E0B 0%, #D97706 100%)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <Bitcoin size={20} color="#FFFFFF" />
        </div>
      );
    }
    if (m.includes('BANK') || m.includes('PAYA') || m.includes('SATNA')) {
      return (
        <div style={{ width: '40px', height: '40px', borderRadius: '10px', background: 'linear-gradient(135deg, #0EA5E9 0%, #1E3A8A 100%)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <Building2 size={20} color="#FFFFFF" />
        </div>
      );
    }
    return (
      <div style={{ width: '40px', height: '40px', borderRadius: '10px', background: 'linear-gradient(135deg, #8B5CF6 0%, #6D28D9 100%)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <CreditCard size={20} color="#FFFFFF" />
      </div>
    );
  };

  // Status badge helper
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
    if (s.includes('REJECT') || s.includes('CANCEL')) {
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
          Rejected
        </span>
      );
    }
    return (
      <span
        style={{
          padding: '0.35rem 0.85rem',
          borderRadius: '999px',
          backgroundColor: 'rgba(139, 92, 246, 0.18)',
          border: '1px solid rgba(139, 92, 246, 0.4)',
          color: '#C4B5FD',
          fontSize: '0.78rem',
          fontWeight: 800,
        }}
      >
        Pending
      </span>
    );
  };

  // Filter deposits
  const filteredDeposits = deposits.filter((item) => {
    const s = (item.status || '').toUpperCase();
    if (statusFilter === 'COMPLETED' && !s.includes('CONFIRMED') && !s.includes('APPROVED') && !s.includes('COMPLETED')) return false;
    if (statusFilter === 'PENDING' && (s.includes('CONFIRMED') || s.includes('REJECT'))) return false;
    if (statusFilter === 'REJECTED' && !s.includes('REJECT') && !s.includes('CANCEL')) return false;

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchRef = (item.fundingRef || item.id?.toString() || '').toLowerCase().includes(q);
      const matchEvidence = (item.evidenceRef || '').toLowerCase().includes(q);
      if (!matchRef && !matchEvidence) return false;
    }
    return true;
  });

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
        {/* Title */}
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
              Your recent deposit requests
            </p>
          </div>
        </div>

        {/* Right Controls: Filter Dropdown & Search */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
          {/* Status Filter Dropdown matching screenshot */}
          <div style={{ position: 'relative' }}>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as any)}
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
            <ChevronDown size={14} color="#A7A0B8" style={{ position: 'absolute', right: '0.75rem', top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }} />
          </div>

          {/* Sub-tab pills */}
          <div
            style={{
              display: 'flex',
              backgroundColor: 'rgba(21, 17, 33, 0.7)',
              padding: '3px',
              borderRadius: '10px',
              border: '1px solid rgba(255, 255, 255, 0.08)',
            }}
          >
            <button
              type="button"
              onClick={() => setActiveTab('deposits')}
              style={{
                padding: '0.45rem 0.95rem',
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
            <button
              type="button"
              onClick={() => setActiveTab('ledger')}
              style={{
                padding: '0.45rem 0.95rem',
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

      {/* ─── List Items Row ──────────────────────────────────────────────── */}
      <div style={{ padding: '1rem 1.5rem' }}>
        {activeTab === 'deposits' ? (
          filteredDeposits.length === 0 ? (
            <div style={{ padding: '3rem 1rem', textAlign: 'center', color: '#A7A0B8', fontSize: '0.88rem' }}>
              No deposit transactions found matching the selected filter.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
              {filteredDeposits.map((item) => {
                const amountText = item.creditedAmountUsd || item.expectedUsd || `$${(item.expectedUsdCents / 100).toFixed(2)}`;
                const dateText = item.date ? new Date(item.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : 'Recent';
                const timeText = item.date ? new Date(item.date).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '14:30';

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
                    onMouseEnter={(e) => {
                      e.currentTarget.style.backgroundColor = 'rgba(25, 20, 38, 0.9)';
                      e.currentTarget.style.borderColor = 'rgba(139, 92, 246, 0.35)';
                      e.currentTarget.style.transform = 'translateY(-1px)';
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.backgroundColor = 'rgba(21, 17, 33, 0.65)';
                      e.currentTarget.style.borderColor = 'rgba(255, 255, 255, 0.06)';
                      e.currentTarget.style.transform = 'none';
                    }}
                  >
                    {/* Left: Icon, Method Title & Date */}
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
                          {dateText} • {timeText}
                        </div>
                      </div>
                    </div>

                    {/* Right: Amount, Status Badge & Chevron */}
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
        ) : (
          /* Ledger Journal View */
          ledgerEntries.length === 0 ? (
            <div style={{ padding: '3rem 1rem', textAlign: 'center', color: '#A7A0B8', fontSize: '0.88rem' }}>
              No ledger activity recorded yet.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
              {ledgerEntries.map((entry) => (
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
                    <div style={{ width: '40px', height: '40px', borderRadius: '10px', backgroundColor: 'rgba(139, 92, 246, 0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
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
                    <span style={{ fontSize: '0.72rem', color: '#71717A' }}>
                      Bal: {entry.balanceAfterAvailableUsd || '$1,250.00'}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )
        )}
      </div>

      {/* ─── Footer Action: View All Transactions ───────────────────────── */}
      <div
        style={{
          padding: '1rem 1.5rem',
          borderTop: '1px solid rgba(255, 255, 255, 0.06)',
          textAlign: 'center',
          backgroundColor: 'rgba(10, 8, 16, 0.35)',
        }}
      >
        <button
          type="button"
          onClick={() => {
            setStatusFilter('ALL');
            loadDeposits();
          }}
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
            transition: 'color 0.15s ease',
          }}
          onMouseEnter={(e) => (e.currentTarget.style.color = '#FFFFFF')}
          onMouseLeave={(e) => (e.currentTarget.style.color = '#C4B5FD')}
        >
          <span>View All Transactions</span>
          <ChevronRight size={15} />
        </button>
      </div>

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
            {/* Header */}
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

            {/* Content */}
            <div style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ fontSize: '0.82rem', color: '#A7A0B8' }}>Reference ID:</span>
                <span style={{ fontSize: '0.85rem', fontWeight: 800, color: '#FFFFFF', fontFamily: 'monospace' }}>
                  {selectedDeposit.fundingRef || `#${selectedDeposit.id}`}
                </span>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ fontSize: '0.82rem', color: '#A7A0B8' }}>Credited Amount:</span>
                <span style={{ fontSize: '1.15rem', fontWeight: 900, color: '#D6A600' }}>
                  {selectedDeposit.creditedAmountUsd || selectedDeposit.expectedUsd || '$1,250.00'}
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
