/**
 * frontend/src/components/owner/finance/accounts/AccountTransactionModal.tsx
 *
 * Shared Money In / Money Out modal for FinancialAccount and Site Treasury (TASK-004.2).
 * Uses human-readable amounts, live estimated balance preview, explicit confirmation,
 * workflow redirects for specialized flows, and stable idempotency keys.
 */
import React, { useMemo, useRef, useState } from 'react';
import {
  createStableIdempotencyKey,
  recordOwnerAccountAdjustment,
} from '../../../../services/ownerFinanceAccounts';
import { adjustOwnerTreasury } from '../../../../services/withdraw';
import {
  getAccountCapabilities,
  MONEY_IN_CATEGORIES,
  MONEY_OUT_CATEGORIES,
  UnifiedAccountAdapterItem,
} from '../../../../utils/financialAccountCapabilities';
import {
  formatMinorUnitsForDisplay,
  parseHumanAmountToUnits,
} from '../../../../utils/financialAmountUtils';
import { FinanceCenterSection } from '../../../../types/financeCenter';
import { FinancialSubTab } from '../../../admin/FinancialManagementWorkspace';

interface AccountTransactionModalProps {
  direction: 'IN' | 'OUT';
  accounts: UnifiedAccountAdapterItem[];
  initialAccount?: UnifiedAccountAdapterItem | null;
  onClose: () => void;
  onSuccess: () => Promise<void> | void;
  onRedirectWorkflow: (section: FinanceCenterSection, subTab?: FinancialSubTab) => void;
}

export const AccountTransactionModal: React.FC<AccountTransactionModalProps> = ({
  direction,
  accounts,
  initialAccount,
  onClose,
  onSuccess,
  onRedirectWorkflow,
}) => {
  const eligibleAccounts = useMemo(
    () =>
      accounts.filter((acc) => {
        const caps = getAccountCapabilities(acc);
        return direction === 'IN' ? caps.canMoneyIn : caps.canMoneyOut;
      }),
    [accounts, direction]
  );

  const [selectedKey, setSelectedKey] = useState<string>(
    initialAccount?.key || eligibleAccounts[0]?.key || ''
  );
  const selectedAccount = useMemo(
    () =>
      eligibleAccounts.find((a) => a.key === selectedKey) ||
      (initialAccount && initialAccount.key === selectedKey ? initialAccount : eligibleAccounts[0]) ||
      null,
    [eligibleAccounts, selectedKey, initialAccount]
  );

  const categories = direction === 'IN' ? MONEY_IN_CATEGORIES : MONEY_OUT_CATEGORIES;
  const [categoryKey, setCategoryKey] = useState<string>(categories[0].key);
  const selectedCategory = categories.find((c) => c.key === categoryKey) || categories[0];

  const [amountInput, setAmountInput] = useState('');
  const [reasonNote, setReasonNote] = useState('');
  const [description, setDescription] = useState('');
  const [externalRef, setExternalRef] = useState('');
  const [confirmed, setConfirmed] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inFlightRef = useRef(false);

  // Stable idempotency key per logical payload (reused on retry of identical payload)
  const idempotencyRef = useRef<{ signature: string; key: string } | null>(null);

  const parsedAmount = useMemo(() => {
    if (!selectedAccount || !amountInput.trim()) {
      return { valid: false, minorUnits: 0, error: undefined };
    }
    return parseHumanAmountToUnits(amountInput, selectedAccount.currency);
  }, [amountInput, selectedAccount]);

  const insufficientFunds =
    direction === 'OUT' &&
    selectedAccount != null &&
    parsedAmount.valid &&
    parsedAmount.minorUnits > selectedAccount.availableBalance;

  const estimatedCurrentAfter = useMemo(() => {
    if (!selectedAccount || !parsedAmount.valid) return null;
    return direction === 'IN'
      ? selectedAccount.currentBalance + parsedAmount.minorUnits
      : selectedAccount.currentBalance - parsedAmount.minorUnits;
  }, [selectedAccount, parsedAmount, direction]);

  const estimatedAvailableAfter = useMemo(() => {
    if (!selectedAccount || !parsedAmount.valid) return null;
    return direction === 'IN'
      ? selectedAccount.availableBalance + parsedAmount.minorUnits
      : selectedAccount.availableBalance - parsedAmount.minorUnits;
  }, [selectedAccount, parsedAmount, direction]);

  const canSubmit =
    !submitting &&
    selectedAccount != null &&
    !selectedCategory.redirectSection &&
    parsedAmount.valid &&
    !insufficientFunds &&
    reasonNote.trim().length >= 3 &&
    confirmed;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (inFlightRef.current || !canSubmit || !selectedAccount) return;
    inFlightRef.current = true;
    setError(null);

    const combinedReason = `[${selectedCategory.label}] ${reasonNote.trim()}`;
    const descParts = [description.trim(), externalRef.trim() ? `Ref: ${externalRef.trim()}` : ''].filter(Boolean);
    const combinedDesc = descParts.join(' · ') || undefined;

    const payloadSig = `${selectedAccount.key}|${direction}|${parsedAmount.minorUnits}|${combinedReason}|${combinedDesc || ''}`;
    if (!idempotencyRef.current || idempotencyRef.current.signature !== payloadSig) {
      idempotencyRef.current = {
        signature: payloadSig,
        key: createStableIdempotencyKey(direction === 'IN' ? 'in' : 'out'),
      };
    }

    setSubmitting(true);
    try {
      if (selectedAccount.source === 'SITE_TREASURY') {
        const treasuryCurrency = selectedAccount.currency === 'USDT' ? 'USDT' : 'IRT';
        await adjustOwnerTreasury({
          currency: treasuryCurrency,
          action: direction === 'IN' ? 'DEPOSIT' : 'WITHDRAW',
          amount: parsedAmount.minorUnits,
          description: combinedReason,
        });
      } else {
        await recordOwnerAccountAdjustment(selectedAccount.id, {
          adjustmentType: direction === 'IN' ? 'CREDIT' : 'DEBIT',
          amount: parsedAmount.minorUnits,
          reason: combinedReason,
          description: combinedDesc,
          idempotencyKey: idempotencyRef.current.key,
        });
      }

      await onSuccess();
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Failed to record financial movement.');
    } finally {
      inFlightRef.current = false;
      setSubmitting(false);
    }
  };

  return (
    <div
      style={overlayStyle}
      role="dialog"
      aria-modal="true"
      aria-label={direction === 'IN' ? 'Add Money' : 'Record Money Out'}
    >
      <div style={modalStyle}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h3 style={{ margin: 0, fontSize: '1.05rem', color: '#F8FAFC' }}>
            {direction === 'IN' ? '+ Add Money (Money In)' : 'Record Money Out'}
          </h3>
          <button type="button" onClick={onClose} style={closeBtnStyle}>
            &times;
          </button>
        </div>

        {direction === 'OUT' && (
          <div style={{ fontSize: '0.76rem', color: '#FBBF24' }}>
            Note: Recording Money Out updates bookkeeping records; it does not initiate an automated bank or crypto payout.
          </div>
        )}

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          <label style={labelStyle}>
            <span>Financial Account *</span>
            <select
              value={selectedAccount?.key || ''}
              onChange={(e) => {
                setSelectedKey(e.target.value);
                setConfirmed(false);
              }}
              style={inputStyle}
            >
              {eligibleAccounts.map((acc) => (
                <option key={acc.key} value={acc.key}>
                  {acc.name} ({acc.currencyLabel} — Avail:{' '}
                  {formatMinorUnitsForDisplay(acc.availableBalance, acc.currency)})
                </option>
              ))}
            </select>
          </label>

          <label style={labelStyle}>
            <span>{direction === 'IN' ? 'Source Category *' : 'Expense / Destination Category *'}</span>
            <select
              value={categoryKey}
              onChange={(e) => {
                setCategoryKey(e.target.value);
                setConfirmed(false);
              }}
              style={inputStyle}
            >
              {categories.map((cat) => (
                <option key={cat.key} value={cat.key}>
                  {cat.label}
                </option>
              ))}
            </select>
            <span style={{ fontSize: '0.72rem', color: '#94A3B8' }}>
              {selectedCategory.description}
            </span>
          </label>

          {selectedCategory.redirectSection ? (
            <div
              style={{
                padding: '0.85rem',
                borderRadius: '8px',
                backgroundColor: 'rgba(139, 92, 246, 0.14)',
                border: '1px solid rgba(139, 92, 246, 0.4)',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.5rem',
              }}
            >
              <div style={{ fontSize: '0.8rem', color: '#E9D5FF' }}>
                {selectedCategory.redirectNotice}
              </div>
              <button
                type="button"
                data-testid="redirect-workflow-btn"
                onClick={() => {
                  onClose();
                  onRedirectWorkflow(
                    selectedCategory.redirectSection!,
                    selectedCategory.redirectSubTab
                  );
                }}
                style={primaryBtnStyle}
              >
                Open Dedicated Workflow &rarr;
              </button>
            </div>
          ) : (
            <>
              <label style={labelStyle}>
                <span>Amount ({selectedAccount?.currencyLabel || ''}) *</span>
                <input
                  type="text"
                  inputMode="decimal"
                  required
                  value={amountInput}
                  onChange={(e) => {
                    setAmountInput(e.target.value);
                    setConfirmed(false);
                  }}
                  placeholder={selectedAccount?.currency === 'IRR' ? 'e.g. 5000000' : 'e.g. 100.50'}
                  style={inputStyle}
                />
                {amountInput.trim() && !parsedAmount.valid && (
                  <span style={{ fontSize: '0.74rem', color: '#FDA4AF' }}>
                    {parsedAmount.error}
                  </span>
                )}
                {insufficientFunds && selectedAccount && (
                  <span style={{ fontSize: '0.74rem', color: '#FDA4AF' }}>
                    Amount exceeds available balance (
                    {formatMinorUnitsForDisplay(
                      selectedAccount.availableBalance,
                      selectedAccount.currency
                    )}
                    ).
                  </span>
                )}
              </label>

              <label style={labelStyle}>
                <span>Reason * (min 3 characters)</span>
                <input
                  type="text"
                  required
                  value={reasonNote}
                  onChange={(e) => {
                    setReasonNote(e.target.value);
                    setConfirmed(false);
                  }}
                  placeholder={
                    direction === 'IN'
                      ? 'e.g. Owner capital injection for operations'
                      : 'e.g. Monthly server hosting invoice'
                  }
                  style={inputStyle}
                />
              </label>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.6rem' }}>
                <label style={labelStyle}>
                  <span>Additional Notes (Optional)</span>
                  <input
                    type="text"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    style={inputStyle}
                  />
                </label>
                <label style={labelStyle}>
                  <span>External Reference (Optional)</span>
                  <input
                    type="text"
                    value={externalRef}
                    onChange={(e) => setExternalRef(e.target.value)}
                    placeholder="Tx hash / receipt #"
                    style={inputStyle}
                  />
                </label>
              </div>

              {/* Live Preview */}
              {selectedAccount && parsedAmount.valid && !insufficientFunds && (
                <div
                  data-testid="tx-preview"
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
                  <div style={{ fontWeight: 700, color: '#F8FAFC' }}>
                    Estimated Preview (Not Committed Until Confirmed)
                  </div>
                  <div>
                    Account: <strong>{selectedAccount.name}</strong> ({direction === 'IN' ? 'Money In' : 'Money Out'})
                  </div>
                  <div>
                    Current Recorded:{' '}
                    {formatMinorUnitsForDisplay(
                      selectedAccount.currentBalance,
                      selectedAccount.currency
                    )}{' '}
                    &rarr; Estimated Afterward:{' '}
                    <strong>
                      {formatMinorUnitsForDisplay(
                        estimatedCurrentAfter ?? selectedAccount.currentBalance,
                        selectedAccount.currency
                      )}
                    </strong>
                  </div>
                  {selectedAccount.source === 'FINANCIAL_ACCOUNT' && (
                    <div>
                      Available:{' '}
                      {formatMinorUnitsForDisplay(
                        selectedAccount.availableBalance,
                        selectedAccount.currency
                      )}{' '}
                      &rarr; Estimated Available:{' '}
                      <strong>
                        {formatMinorUnitsForDisplay(
                          estimatedAvailableAfter ?? selectedAccount.availableBalance,
                          selectedAccount.currency
                        )}
                      </strong>
                    </div>
                  )}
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
                <span>I confirm this {direction === 'IN' ? 'Money In' : 'Money Out'} preview is accurate.</span>
              </label>

              {error && <div style={errorBoxStyle}>{error}</div>}

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
                <button
                  type="button"
                  onClick={onClose}
                  style={secondaryBtnStyle}
                  disabled={submitting}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  data-testid="confirm-tx-btn"
                  disabled={!canSubmit}
                  style={{
                    ...primaryBtnStyle,
                    opacity: canSubmit ? 1 : 0.5,
                    cursor: canSubmit ? 'pointer' : 'not-allowed',
                  }}
                >
                  {submitting
                    ? 'Recording...'
                    : direction === 'IN'
                    ? 'Confirm Money In'
                    : 'Confirm Money Out'}
                </button>
              </div>
            </>
          )}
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
  maxWidth: '540px',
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
