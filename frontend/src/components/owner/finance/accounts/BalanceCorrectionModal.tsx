/**
 * frontend/src/components/owner/finance/accounts/BalanceCorrectionModal.tsx
 *
 * Atomic Balance Correction modal (TASK-004.2).
 * Calculates discrepancy between observed actual balance and recorded balance,
 * enforces reserved balance protection, and rejects stale concurrent previews.
 */
import React, { useMemo, useRef, useState } from 'react';
import {
  correctOwnerAccountBalance,
  createStableIdempotencyKey,
} from '../../../../services/ownerFinanceAccounts';
import { UnifiedAccountAdapterItem } from '../../../../utils/financialAccountCapabilities';
import {
  formatMinorUnitsForDisplay,
  parseHumanAmountToUnits,
} from '../../../../utils/financialAmountUtils';

interface BalanceCorrectionModalProps {
  account: UnifiedAccountAdapterItem;
  onClose: () => void;
  onSuccess: () => Promise<void> | void;
}

export const BalanceCorrectionModal: React.FC<BalanceCorrectionModalProps> = ({
  account,
  onClose,
  onSuccess,
}) => {
  const [observedInput, setObservedInput] = useState('');
  const [reason, setReason] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inFlightRef = useRef(false);

  const idempotencyRef = useRef<{ sig: string; key: string } | null>(null);

  const parsedObserved = useMemo(() => {
    if (!observedInput.trim()) return { valid: false, minorUnits: 0, error: undefined };
    return parseHumanAmountToUnits(observedInput, account.currency, { allowZero: true });
  }, [observedInput, account.currency]);

  const diff = parsedObserved.valid
    ? parsedObserved.minorUnits - account.currentBalance
    : 0;

  const violatesReserved =
    parsedObserved.valid && diff < 0 && Math.abs(diff) > account.availableBalance;

  const canSubmit =
    !submitting &&
    parsedObserved.valid &&
    diff !== 0 &&
    !violatesReserved &&
    reason.trim().length >= 3 &&
    confirmed;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (inFlightRef.current || !canSubmit) return;
    inFlightRef.current = true;
    setError(null);

    const sig = `${account.id}|${account.currentBalance}|${parsedObserved.minorUnits}|${reason.trim()}`;
    if (!idempotencyRef.current || idempotencyRef.current.sig !== sig) {
      idempotencyRef.current = { sig, key: createStableIdempotencyKey('corr') };
    }

    setSubmitting(true);
    try {
      await correctOwnerAccountBalance(account.id, {
        observedBalanceMinor: parsedObserved.minorUnits,
        expectedRecordedBalanceMinor: account.currentBalance,
        reason: reason.trim(),
        idempotencyKey: idempotencyRef.current.key,
      });
      await onSuccess();
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Failed to apply balance correction.');
    } finally {
      inFlightRef.current = false;
      setSubmitting(false);
    }
  };

  return (
    <div style={overlayStyle} role="dialog" aria-modal="true" aria-label="Correct Account Balance">
      <div style={modalStyle}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h3 style={{ margin: 0, fontSize: '1.05rem', color: '#F8FAFC' }}>
            Correct Balance: {account.name}
          </h3>
          <button type="button" onClick={onClose} style={closeBtnStyle}>
            &times;
          </button>
        </div>

        <div
          style={{
            padding: '0.75rem',
            borderRadius: '8px',
            backgroundColor: 'rgba(30, 41, 59, 0.6)',
            fontSize: '0.8rem',
            color: '#CBD5E1',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.2rem',
          }}
        >
          <div>
            Current Recorded Balance:{' '}
            <strong>{formatMinorUnitsForDisplay(account.currentBalance, account.currency)}</strong>
          </div>
          <div>
            Available Balance:{' '}
            <strong>{formatMinorUnitsForDisplay(account.availableBalance, account.currency)}</strong>
          </div>
          <div>
            Protected Reserved Balance:{' '}
            <strong>{formatMinorUnitsForDisplay(account.reservedBalance, account.currency)}</strong>
          </div>
        </div>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          <label style={labelStyle}>
            <span>Observed Actual Balance ({account.currencyLabel}) *</span>
            <input
              type="text"
              inputMode="decimal"
              required
              value={observedInput}
              onChange={(e) => {
                setObservedInput(e.target.value);
                setConfirmed(false);
              }}
              placeholder={account.currency === 'IRR' ? 'e.g. 25000000' : 'e.g. 1250.00'}
              style={inputStyle}
            />
            {observedInput.trim() && !parsedObserved.valid && (
              <span style={{ fontSize: '0.74rem', color: '#FDA4AF' }}>{parsedObserved.error}</span>
            )}
          </label>

          {parsedObserved.valid && (
            <div
              data-testid="correction-preview"
              style={{
                padding: '0.75rem',
                borderRadius: '8px',
                backgroundColor: 'rgba(15, 23, 42, 0.8)',
                border: '1px solid rgba(139, 92, 246, 0.35)',
                fontSize: '0.8rem',
                color: '#E2E8F0',
              }}
            >
              {diff === 0 ? (
                <span style={{ color: '#6EE7B7' }}>
                  Observed balance matches recorded balance. No adjustment needed.
                </span>
              ) : (
                <>
                  <div>
                    Difference:{' '}
                    <strong style={{ color: diff > 0 ? '#34D399' : '#FDA4AF' }}>
                      {diff > 0 ? '+' : '-'}
                      {formatMinorUnitsForDisplay(Math.abs(diff), account.currency)}
                    </strong>
                  </div>
                  <div>
                    Required Adjustment:{' '}
                    <strong>{diff > 0 ? 'Money In' : 'Money Out'}</strong> of{' '}
                    {formatMinorUnitsForDisplay(Math.abs(diff), account.currency)}
                  </div>
                  <div>
                    Estimated Corrected Balance:{' '}
                    <strong>
                      {formatMinorUnitsForDisplay(parsedObserved.minorUnits, account.currency)}
                    </strong>
                  </div>
                </>
              )}
              {violatesReserved && (
                <div style={{ color: '#FDA4AF', marginTop: '0.35rem' }}>
                  Cannot reduce account below protected reserved funds (
                  {formatMinorUnitsForDisplay(account.reservedBalance, account.currency)}).
                </div>
              )}
            </div>
          )}

          <label style={labelStyle}>
            <span>Correction Reason *</span>
            <input
              type="text"
              required
              value={reason}
              onChange={(e) => {
                setReason(e.target.value);
                setConfirmed(false);
              }}
              placeholder="e.g. Bank statement reconciliation mismatch"
              style={inputStyle}
            />
          </label>

          <label
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem',
              fontSize: '0.8rem',
              color: '#E2E8F0',
              cursor: 'pointer',
            }}
          >
            <input
              type="checkbox"
              checked={confirmed}
              onChange={(e) => setConfirmed(e.target.checked)}
            />
            <span>I confirm recording this audited balance correction.</span>
          </label>

          {error && <div style={errorBoxStyle}>{error}</div>}

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
            <button type="button" onClick={onClose} style={secondaryBtnStyle} disabled={submitting}>
              Cancel
            </button>
            <button
              type="submit"
              disabled={!canSubmit}
              style={{
                ...primaryBtnStyle,
                opacity: canSubmit ? 1 : 0.5,
                cursor: canSubmit ? 'pointer' : 'not-allowed',
              }}
            >
              {submitting ? 'Applying...' : 'Confirm Balance Correction'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

const overlayStyle: React.CSSProperties = {
  position: 'fixed',
  inset: 0,
  backgroundColor: 'rgba(2, 6, 23, 0.78)',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  padding: '1rem',
  zIndex: 60,
};

const modalStyle: React.CSSProperties = {
  width: '100%',
  maxWidth: '500px',
  padding: '1.25rem',
  borderRadius: '12px',
  backgroundColor: '#0F172A',
  border: '1px solid rgba(148, 163, 184, 0.3)',
  display: 'flex',
  flexDirection: 'column',
  gap: '0.8rem',
};

const labelStyle: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: '0.3rem',
  fontSize: '0.8rem',
  color: '#CBD5E1',
};

const inputStyle: React.CSSProperties = {
  padding: '0.48rem 0.68rem',
  borderRadius: '7px',
  border: '1px solid rgba(148, 163, 184, 0.3)',
  backgroundColor: 'rgba(15, 23, 42, 0.85)',
  color: '#F8FAFC',
  fontSize: '0.84rem',
};

const closeBtnStyle: React.CSSProperties = {
  background: 'none',
  border: 'none',
  color: '#94A3B8',
  fontSize: '1.35rem',
  cursor: 'pointer',
};

const errorBoxStyle: React.CSSProperties = {
  padding: '0.55rem 0.75rem',
  borderRadius: '7px',
  backgroundColor: 'rgba(127, 29, 29, 0.35)',
  border: '1px solid rgba(248, 113, 113, 0.45)',
  color: '#FECACA',
  fontSize: '0.8rem',
};

const primaryBtnStyle: React.CSSProperties = {
  padding: '0.5rem 1rem',
  borderRadius: '8px',
  border: 'none',
  backgroundColor: '#7C3AED',
  color: '#FFFFFF',
  fontWeight: 700,
  fontSize: '0.84rem',
  cursor: 'pointer',
};

const secondaryBtnStyle: React.CSSProperties = {
  padding: '0.5rem 1rem',
  borderRadius: '8px',
  border: '1px solid rgba(148, 163, 184, 0.3)',
  backgroundColor: 'transparent',
  color: '#E2E8F0',
  fontWeight: 600,
  fontSize: '0.84rem',
  cursor: 'pointer',
};
