/**
 * frontend/src/components/owner/finance/transactions/AccountTransferModal.tsx
 *
 * Simplified Transfer Money modal (TASK-004.3) supporting same-currency
 * and authoritative cross-currency transfers via executeOwnerTransfer.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createStableIdempotencyKey } from '../../../../services/ownerFinanceAccounts';
import {
  executeOwnerTransfer,
  fetchOwnerExchangeRate,
} from '../../../../services/ownerFinanceTransactions';
import { UnifiedAccountAdapterItem } from '../../../../utils/financialAccountCapabilities';
import {
  formatMinorUnitsForDisplay,
  parseHumanAmountToUnits,
} from '../../../../utils/financialAmountUtils';
import {
  computeTransferPreview,
  isTransferEligibleDestination,
  isTransferEligibleSource,
} from '../../../../utils/financeTransferCapabilities';

interface AccountTransferModalProps {
  accounts: UnifiedAccountAdapterItem[];
  initialSourceAccount?: UnifiedAccountAdapterItem | null;
  onClose: () => void;
  onSuccess: (transferRef?: string) => Promise<void> | void;
}

export const AccountTransferModal: React.FC<AccountTransferModalProps> = ({
  accounts,
  initialSourceAccount,
  onClose,
  onSuccess,
}) => {
  const sourceCandidates = useMemo(
    () => accounts.filter(isTransferEligibleSource),
    [accounts]
  );

  const [sourceId, setSourceId] = useState<string>(
    initialSourceAccount && isTransferEligibleSource(initialSourceAccount)
      ? initialSourceAccount.id
      : sourceCandidates[0]?.id || ''
  );

  const sourceAccount = useMemo(
    () => sourceCandidates.find((a) => a.id === sourceId) || sourceCandidates[0] || null,
    [sourceCandidates, sourceId]
  );

  const destCandidates = useMemo(
    () => accounts.filter((a) => isTransferEligibleDestination(a, sourceAccount)),
    [accounts, sourceAccount]
  );

  const [destId, setDestId] = useState<string>(destCandidates[0]?.id || '');
  const destAccount = useMemo(
    () => destCandidates.find((a) => a.id === destId) || destCandidates[0] || null,
    [destCandidates, destId]
  );

  const [amountInput, setAmountInput] = useState('');
  const [feeInput, setFeeInput] = useState('0');
  const [reason, setReason] = useState('');
  const [externalRef, setExternalRef] = useState('');
  const [confirmed, setConfirmed] = useState(false);

  const [rateInfo, setRateInfo] = useState<{
    rate: number;
    source: string;
    effectiveAt: string | null;
  } | null>(null);
  const [rateError, setRateError] = useState<string | null>(null);
  const [loadingRate, setLoadingRate] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inFlightRef = useRef(false);
  const idempotencyRef = useRef<{ sig: string; key: string } | null>(null);

  useEffect(() => {
    if (destAccount && destAccount.id !== destId) {
      setDestId(destAccount.id);
    }
  }, [destAccount, destId]);

  const isCrossCurrency =
    sourceAccount != null &&
    destAccount != null &&
    sourceAccount.currency !== destAccount.currency;

  useEffect(() => {
    let active = true;
    if (!isCrossCurrency || !sourceAccount || !destAccount) {
      setRateInfo(null);
      setRateError(null);
      setLoadingRate(false);
      return;
    }

    setLoadingRate(true);
    setRateError(null);
    fetchOwnerExchangeRate(sourceAccount.currency, destAccount.currency)
      .then((res) => {
        if (!active) return;
        setRateInfo({
          rate: res.numericRate,
          source: res.source,
          effectiveAt: res.effectiveAt,
        });
      })
      .catch((err: any) => {
        if (!active) return;
        setRateInfo(null);
        setRateError(err?.message || 'Authoritative exchange rate is unavailable.');
      })
      .finally(() => {
        if (active) setLoadingRate(false);
      });

    return () => {
      active = false;
    };
  }, [isCrossCurrency, sourceAccount, destAccount]);

  const parsedAmount = useMemo(() => {
    if (!sourceAccount || !amountInput.trim()) {
      return { valid: false, minorUnits: 0, error: undefined };
    }
    return parseHumanAmountToUnits(amountInput, sourceAccount.currency);
  }, [amountInput, sourceAccount]);

  const parsedFee = useMemo(() => {
    if (!sourceAccount) return { valid: true, minorUnits: 0 };
    if (!feeInput.trim() || feeInput.trim() === '0') return { valid: true, minorUnits: 0 };
    return parseHumanAmountToUnits(feeInput, sourceAccount.currency, { allowZero: true });
  }, [feeInput, sourceAccount]);

  const insufficientFunds =
    sourceAccount != null &&
    parsedAmount.valid &&
    parsedAmount.minorUnits > sourceAccount.availableBalance;

  const preview = useMemo(() => {
    if (!sourceAccount || !destAccount || !parsedAmount.valid || !parsedFee.valid) {
      return null;
    }
    return computeTransferPreview(
      sourceAccount,
      destAccount,
      parsedAmount.minorUnits,
      parsedFee.minorUnits,
      isCrossCurrency ? rateInfo?.rate ?? null : 1
    );
  }, [sourceAccount, destAccount, parsedAmount, parsedFee, isCrossCurrency, rateInfo]);

  const canSubmit =
    !submitting &&
    sourceAccount != null &&
    destAccount != null &&
    sourceAccount.id !== destAccount.id &&
    parsedAmount.valid &&
    parsedFee.valid &&
    !insufficientFunds &&
    (!isCrossCurrency || (rateInfo != null && !loadingRate && !rateError)) &&
    preview != null &&
    reason.trim().length >= 3 &&
    confirmed;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (inFlightRef.current || !canSubmit || !sourceAccount || !destAccount) return;
    inFlightRef.current = true;
    setError(null);

    const fullDesc = externalRef.trim()
      ? `${reason.trim()} (Ref: ${externalRef.trim()})`
      : reason.trim();

    const sig = `${sourceAccount.id}|${destAccount.id}|${parsedAmount.minorUnits}|${parsedFee.minorUnits}|${fullDesc}`;
    if (!idempotencyRef.current || idempotencyRef.current.sig !== sig) {
      idempotencyRef.current = { sig, key: createStableIdempotencyKey('trf') };
    }

    setSubmitting(true);
    try {
      const res = await executeOwnerTransfer({
        sourceAccountId: sourceAccount.id,
        destinationAccountId: destAccount.id,
        sourceAmount: parsedAmount.minorUnits,
        feeAmount: parsedFee.minorUnits,
        exchangeRate: isCrossCurrency ? rateInfo?.rate : undefined,
        description: fullDesc,
        idempotencyKey: idempotencyRef.current.key,
      });
      await onSuccess(res.transfer?.transferRef);
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Failed to execute internal transfer.');
    } finally {
      inFlightRef.current = false;
      setSubmitting(false);
    }
  };

  return (
    <div style={overlayStyle} role="dialog" aria-modal="true" aria-label="Transfer Money">
      <div style={modalStyle}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h3 style={{ margin: 0, fontSize: '1.05rem', color: '#F8FAFC' }}>Transfer Money</h3>
          <button type="button" onClick={onClose} style={closeBtnStyle}>
            &times;
          </button>
        </div>

        <div style={{ fontSize: '0.76rem', color: '#94A3B8' }}>
          Records an internal accounting transfer between business FinancialAccounts. It does not automatically wire funds between external banks.
        </div>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          <label style={labelStyle}>
            <span>From Account (Source) *</span>
            <select
              value={sourceAccount?.id || ''}
              onChange={(e) => {
                setSourceId(e.target.value);
                setConfirmed(false);
              }}
              style={inputStyle}
            >
              {sourceCandidates.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.name} ({acc.currencyLabel} — Avail:{' '}
                  {formatMinorUnitsForDisplay(acc.availableBalance, acc.currency)})
                </option>
              ))}
            </select>
          </label>

          <label style={labelStyle}>
            <span>To Account (Destination) *</span>
            <select
              value={destAccount?.id || ''}
              onChange={(e) => {
                setDestId(e.target.value);
                setConfirmed(false);
              }}
              style={inputStyle}
            >
              {destCandidates.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.name} ({acc.currencyLabel})
                </option>
              ))}
            </select>
          </label>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.6rem' }}>
            <label style={labelStyle}>
              <span>Amount ({sourceAccount?.currencyLabel || ''}) *</span>
              <input
                type="text"
                inputMode="decimal"
                required
                value={amountInput}
                onChange={(e) => {
                  setAmountInput(e.target.value);
                  setConfirmed(false);
                }}
                placeholder={sourceAccount?.currency === 'IRR' ? 'e.g. 5000000' : 'e.g. 500.00'}
                style={inputStyle}
              />
            </label>

            <label style={labelStyle}>
              <span>Transfer Fee ({sourceAccount?.currencyLabel || ''})</span>
              <input
                type="text"
                inputMode="decimal"
                value={feeInput}
                onChange={(e) => {
                  setFeeInput(e.target.value);
                  setConfirmed(false);
                }}
                placeholder="0"
                style={inputStyle}
              />
            </label>
          </div>

          {amountInput.trim() && !parsedAmount.valid && (
            <div style={{ fontSize: '0.74rem', color: '#FDA4AF' }}>{parsedAmount.error}</div>
          )}
          {insufficientFunds && sourceAccount && (
            <div style={{ fontSize: '0.74rem', color: '#FDA4AF' }}>
              Insufficient available balance (
              {formatMinorUnitsForDisplay(sourceAccount.availableBalance, sourceAccount.currency)}
              ).
            </div>
          )}

          {isCrossCurrency && (
            <div
              data-testid="fx-rate-box"
              style={{
                padding: '0.65rem 0.75rem',
                borderRadius: '8px',
                backgroundColor: 'rgba(245, 158, 11, 0.12)',
                border: '1px solid rgba(245, 158, 11, 0.35)',
                fontSize: '0.78rem',
                color: '#FDE68A',
              }}
            >
              {loadingRate && 'Fetching authoritative exchange rate...'}
              {rateError && <span style={{ color: '#FDA4AF' }}>{rateError}</span>}
              {rateInfo && (
                <span>
                  Authoritative Rate: <strong>1 USD = {rateInfo.rate.toLocaleString()} Toman</strong>{' '}
                  ({rateInfo.source})
                </span>
              )}
            </div>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.6rem' }}>
            <label style={labelStyle}>
              <span>Transfer Reason * (min 3 chars)</span>
              <input
                type="text"
                required
                value={reason}
                onChange={(e) => {
                  setReason(e.target.value);
                  setConfirmed(false);
                }}
                placeholder="e.g. Move Eldorado payout to USD Treasury"
                style={inputStyle}
              />
            </label>

            <label style={labelStyle}>
              <span>External Reference (Optional)</span>
              <input
                type="text"
                value={externalRef}
                onChange={(e) => setExternalRef(e.target.value)}
                placeholder="Receipt / Wire ID"
                style={inputStyle}
              />
            </label>
          </div>

          {preview && sourceAccount && destAccount && !insufficientFunds && (
            <div
              data-testid="transfer-preview"
              style={{
                padding: '0.75rem',
                borderRadius: '8px',
                backgroundColor: 'rgba(30, 41, 59, 0.7)',
                border: '1px solid rgba(148, 163, 184, 0.25)',
                fontSize: '0.78rem',
                color: '#E2E8F0',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.25rem',
              }}
            >
              <div style={{ fontWeight: 700, color: '#F8FAFC' }}>Transfer Preview</div>
              <div>
                Sending:{' '}
                <strong>{formatMinorUnitsForDisplay(parsedAmount.minorUnits, sourceAccount.currency)}</strong>{' '}
                from <strong>{sourceAccount.name}</strong>
                {parsedFee.minorUnits > 0 && (
                  <> (Fee: {formatMinorUnitsForDisplay(parsedFee.minorUnits, sourceAccount.currency)})</>
                )}
              </div>
              <div>
                Estimated Received:{' '}
                <strong>
                  {formatMinorUnitsForDisplay(preview.estimatedDestMinor, destAccount.currency)}
                </strong>{' '}
                into <strong>{destAccount.name}</strong>
              </div>
              <div>
                {sourceAccount.name} afterward:{' '}
                {formatMinorUnitsForDisplay(preview.sourceBalanceAfterMinor, sourceAccount.currency)} ·{' '}
                {destAccount.name} afterward:{' '}
                {formatMinorUnitsForDisplay(preview.destBalanceAfterMinor, destAccount.currency)}
              </div>
            </div>
          )}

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
            <span>I confirm this transfer preview and reason are accurate.</span>
          </label>

          {error && <div style={errorBoxStyle}>{error}</div>}

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
            <button type="button" onClick={onClose} style={secondaryBtnStyle} disabled={submitting}>
              Cancel
            </button>
            <button
              type="submit"
              data-testid="confirm-transfer-btn"
              disabled={!canSubmit}
              style={{
                ...primaryBtnStyle,
                opacity: canSubmit ? 1 : 0.5,
                cursor: canSubmit ? 'pointer' : 'not-allowed',
              }}
            >
              {submitting ? 'Transferring...' : 'Confirm Transfer'}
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
  maxWidth: '560px',
  maxHeight: '90vh',
  overflowY: 'auto',
  padding: '1.25rem',
  borderRadius: '12px',
  backgroundColor: '#0F172A',
  border: '1px solid rgba(148, 163, 184, 0.3)',
  display: 'flex',
  flexDirection: 'column',
  gap: '0.75rem',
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
