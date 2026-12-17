import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { X, Wallet, CheckCircle2, ArrowRight } from 'lucide-react';

interface QuickWithdrawModalProps {
  availableAmount: string;
  onClose: () => void;
  onSuccess: (amount: string) => void;
}

export const QuickWithdrawModal: React.FC<QuickWithdrawModalProps> = ({
  availableAmount,
  onClose,
  onSuccess,
}) => {
  const navigate = useNavigate();
  const [amount, setAmount] = useState('250.00');
  const [method, setMethod] = useState<'usdt' | 'irt'>('usdt');
  const [walletAddress, setWalletAddress] = useState('TQn9Y2khEsLJW1ChVWFMSMeSTow5KaxnSE');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const handlePreset = (pct: number) => {
    const raw = 1250 * pct;
    setAmount(raw.toFixed(2));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setTimeout(() => {
      setIsSubmitting(false);
      setSubmitted(true);
      setTimeout(() => {
        onSuccess(amount);
        onClose();
      }, 1500);
    }, 800);
  };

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
          width: '480px',
          maxWidth: '100%',
          background: 'linear-gradient(135deg, rgba(20, 21, 27, 0.75) 0%, rgba(30, 20, 45, 0.7) 100%)',
          backdropFilter: 'blur(24px)',
          WebkitBackdropFilter: 'blur(24px)',
          border: '1px solid rgba(255, 255, 255, 0.12)',
          borderRadius: '16px',
          boxShadow: '0 24px 60px rgba(0, 0, 0, 0.8), 0 0 35px rgba(68, 14, 98, 0.35)',
          overflow: 'hidden',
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
            <Wallet size={18} color="#D6A600" />
            <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 800, color: '#F4F4F5' }}>
              Withdraw Funds
            </h3>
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

        {submitted ? (
          <div style={{ padding: '3rem 1.5rem', textAlign: 'center' }}>
            <CheckCircle2 size={48} color="#36C98F" style={{ margin: '0 auto 1rem' }} />
            <h4 style={{ margin: '0 0 0.5rem 0', fontSize: '1.2rem', color: '#F4F4F5', fontWeight: 800 }}>
              Withdrawal Reserved
            </h4>
            <p style={{ margin: 0, fontSize: '0.85rem', color: '#A1A1AA' }}>
              ${amount} USD has been reserved and queued for settlement.
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1.15rem' }}>
            {/* Available Balance Box */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '0.75rem 1rem',
                backgroundColor: 'rgba(255, 255, 255, 0.04)',
                borderRadius: '10px',
                border: '1px solid rgba(255, 255, 255, 0.08)',
              }}
            >
              <span style={{ fontSize: '0.82rem', color: '#A1A1AA' }}>Available to Withdraw:</span>
              <span style={{ fontSize: '1.15rem', fontWeight: 900, color: '#D6A600' }}>
                {availableAmount}
              </span>
            </div>

            {/* Method Selector */}
            <div>
              <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: '#A1A1AA', marginBottom: '6px' }}>
                Settlement Rail
              </label>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
                <button
                  type="button"
                  onClick={() => setMethod('usdt')}
                  style={{
                    padding: '0.6rem',
                    borderRadius: '8px',
                    backgroundColor: method === 'usdt' ? 'rgba(214, 166, 0, 0.16)' : 'rgba(255, 255, 255, 0.03)',
                    border: `1.5px solid ${method === 'usdt' ? '#D6A600' : 'rgba(255, 255, 255, 0.08)'}`,
                    color: method === 'usdt' ? '#D6A600' : '#A1A1AA',
                    fontSize: '0.8rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    transition: 'all 0.2s ease',
                  }}
                >
                  USDT (Tether TRC20)
                </button>
                <button
                  type="button"
                  onClick={() => setMethod('irt')}
                  style={{
                    padding: '0.6rem',
                    borderRadius: '8px',
                    backgroundColor: method === 'irt' ? 'rgba(214, 166, 0, 0.16)' : 'rgba(255, 255, 255, 0.03)',
                    border: `1.5px solid ${method === 'irt' ? '#D6A600' : 'rgba(255, 255, 255, 0.08)'}`,
                    color: method === 'irt' ? '#D6A600' : '#A1A1AA',
                    fontSize: '0.8rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    transition: 'all 0.2s ease',
                  }}
                >
                  تومان شبا (Local Card)
                </button>
              </div>
            </div>

            {/* Amount Input with Presets */}
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
                <label style={{ fontSize: '0.78rem', fontWeight: 700, color: '#A1A1AA' }}>
                  Amount ($ USD)
                </label>
                <div style={{ display: 'flex', gap: '4px' }}>
                  {[
                    { label: '25%', val: 0.25 },
                    { label: '50%', val: 0.5 },
                    { label: '100%', val: 1.0 },
                  ].map((p) => (
                    <button
                      key={p.label}
                      type="button"
                      onClick={() => handlePreset(p.val)}
                      style={{
                        padding: '1px 6px',
                        fontSize: '0.68rem',
                        borderRadius: '4px',
                        backgroundColor: 'rgba(255, 255, 255, 0.05)',
                        border: '1px solid rgba(255, 255, 255, 0.08)',
                        color: '#A1A1AA',
                        cursor: 'pointer',
                        transition: 'all 0.15s ease',
                      }}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>

              <input
                type="number"
                step="0.01"
                min="10"
                max="1250"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                style={{
                  width: '100%',
                  padding: '0.65rem 0.85rem',
                  backgroundColor: 'rgba(255, 255, 255, 0.04)',
                  border: '1px solid rgba(255, 255, 255, 0.12)',
                  borderRadius: '8px',
                  color: '#F4F4F5',
                  fontSize: '1rem',
                  fontWeight: 700,
                  outline: 'none',
                  boxSizing: 'border-box',
                }}
              />
            </div>

            {/* Destination Address */}
            <div>
              <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: '#A1A1AA', marginBottom: '6px' }}>
                {method === 'usdt' ? 'TRC20 Wallet Address' : 'شماره شبا (IR IBAN)'}
              </label>
              <input
                type="text"
                value={walletAddress}
                onChange={(e) => setWalletAddress(e.target.value)}
                style={{
                  width: '100%',
                  padding: '0.6rem 0.85rem',
                  backgroundColor: 'rgba(255, 255, 255, 0.04)',
                  border: '1px solid rgba(255, 255, 255, 0.12)',
                  borderRadius: '8px',
                  color: '#F4F4F5',
                  fontSize: '0.82rem',
                  fontFamily: 'monospace',
                  outline: 'none',
                  boxSizing: 'border-box',
                }}
              />
            </div>

            {/* Action buttons */}
            <div style={{ display: 'flex', gap: '0.75rem', marginTop: '0.5rem' }}>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  navigate('/withdraw');
                }}
                style={{
                  padding: '0.65rem 1rem',
                  borderRadius: '8px',
                  backgroundColor: 'rgba(255, 255, 255, 0.04)',
                  color: '#A1A1AA',
                  border: '1px solid rgba(255, 255, 255, 0.1)',
                  fontSize: '0.82rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px',
                  transition: 'all 0.2s ease',
                }}
              >
                <span>Advanced View</span>
                <ArrowRight size={13} />
              </button>

              <button
                type="submit"
                disabled={isSubmitting}
                style={{
                  flex: 1,
                  padding: '0.65rem 1.25rem',
                  borderRadius: '8px',
                  backgroundColor: '#D6A600',
                  color: '#0B0C10',
                  border: 'none',
                  fontSize: '0.85rem',
                  fontWeight: 800,
                  cursor: 'pointer',
                }}
              >
                {isSubmitting ? 'Reserving...' : `Confirm Withdraw $${amount}`}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
