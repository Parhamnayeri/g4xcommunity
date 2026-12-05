/**
 * frontend/src/components/owner/finance/accounts/CreateFinancialAccountModal.tsx
 */
import React, { useRef, useState } from 'react';
import { createOwnerFinanceAccount } from '../../../../services/ownerFinanceAccounts';
import { FinancialAccountType, FinancialCurrency } from '../../../../types/financialAccounts';
import { CREATABLE_ACCOUNT_TYPES } from '../../../../utils/financialAccountCapabilities';
import { parseHumanAmountToUnits } from '../../../../utils/financialAmountUtils';

interface CreateFinancialAccountModalProps {
  onClose: () => void;
  onSuccess: () => Promise<void> | void;
}

export const CreateFinancialAccountModal: React.FC<CreateFinancialAccountModalProps> = ({
  onClose,
  onSuccess,
}) => {
  const [name, setName] = useState('');
  const [accountType, setAccountType] = useState<FinancialAccountType>('BANK_ACCOUNT');
  const [currency, setCurrency] = useState<FinancialCurrency>('IRR');
  const [openingBalanceInput, setOpeningBalanceInput] = useState('0');
  const [bankName, setBankName] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [iban, setIban] = useState('');
  const [cardNumber, setCardNumber] = useState('');
  const [notes, setNotes] = useState('');
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [customRef, setCustomRef] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inFlightRef = useRef(false);

  const selectedTypeMeta =
    CREATABLE_ACCOUNT_TYPES.find((t) => t.accountType === accountType) ||
    CREATABLE_ACCOUNT_TYPES[0];

  const handleTypeChange = (nextType: FinancialAccountType) => {
    setAccountType(nextType);
    const meta = CREATABLE_ACCOUNT_TYPES.find((t) => t.accountType === nextType);
    if (meta && !meta.supportedCurrencies.includes(currency)) {
      setCurrency(meta.supportedCurrencies[0]);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (inFlightRef.current || submitting) return;
    setError(null);

    const trimmedName = name.trim();
    if (!trimmedName) {
      setError('Account name is required.');
      return;
    }

    if (selectedTypeMeta.requiresBankDetails && !bankName.trim()) {
      setError('Bank name is required for Bank Accounts.');
      return;
    }

    const parsedOpening = parseHumanAmountToUnits(
      openingBalanceInput || '0',
      currency,
      { allowZero: true }
    );
    if (!parsedOpening.valid) {
      setError(parsedOpening.error || 'Invalid opening balance.');
      return;
    }

    inFlightRef.current = true;
    setSubmitting(true);
    try {
      await createOwnerFinanceAccount({
        name: trimmedName,
        category: selectedTypeMeta.category,
        accountType,
        currency,
        openingBalance: parsedOpening.minorUnits,
        accountRef: customRef.trim() || undefined,
        bankName: selectedTypeMeta.requiresBankDetails ? bankName.trim() || undefined : undefined,
        accountNumber: selectedTypeMeta.requiresBankDetails
          ? accountNumber.trim() || undefined
          : undefined,
        iban: selectedTypeMeta.requiresBankDetails ? iban.trim() || undefined : undefined,
        cardNumber: selectedTypeMeta.requiresBankDetails
          ? cardNumber.trim() || undefined
          : undefined,
        notes: notes.trim() || undefined,
      });
      await onSuccess();
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Failed to create financial account.');
    } finally {
      inFlightRef.current = false;
      setSubmitting(false);
    }
  };

  return (
    <div style={overlayStyle} role="dialog" aria-modal="true" aria-label="Create Financial Account">
      <div style={modalStyle}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h3 style={{ margin: 0, fontSize: '1.05rem', color: '#F8FAFC' }}>Add Financial Account</h3>
          <button type="button" onClick={onClose} style={closeBtnStyle}>
            &times;
          </button>
        </div>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          <label style={labelStyle}>
            <span>Account Name *</span>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Mellat Operations Account"
              style={inputStyle}
            />
          </label>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.65rem' }}>
            <label style={labelStyle}>
              <span>Account Type *</span>
              <select
                value={accountType}
                onChange={(e) => handleTypeChange(e.target.value as FinancialAccountType)}
                style={inputStyle}
              >
                {CREATABLE_ACCOUNT_TYPES.map((t) => (
                  <option key={t.accountType} value={t.accountType}>
                    {t.label}
                  </option>
                ))}
              </select>
            </label>

            <label style={labelStyle}>
              <span>Currency *</span>
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value as FinancialCurrency)}
                style={inputStyle}
              >
                {selectedTypeMeta.supportedCurrencies.map((c) => (
                  <option key={c} value={c}>
                    {c === 'IRR' ? 'Toman (IRT)' : c}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label style={labelStyle}>
            <span>Opening Balance ({currency === 'IRR' ? 'Toman' : 'USD'})</span>
            <input
              type="text"
              inputMode="decimal"
              value={openingBalanceInput}
              onChange={(e) => setOpeningBalanceInput(e.target.value)}
              placeholder={currency === 'IRR' ? '0' : '0.00'}
              style={inputStyle}
            />
          </label>

          {selectedTypeMeta.requiresBankDetails && (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.65rem' }}>
              <label style={labelStyle}>
                <span>Bank Name *</span>
                <input
                  type="text"
                  required
                  value={bankName}
                  onChange={(e) => setBankName(e.target.value)}
                  style={inputStyle}
                />
              </label>
              <label style={labelStyle}>
                <span>Account Number</span>
                <input
                  type="text"
                  value={accountNumber}
                  onChange={(e) => setAccountNumber(e.target.value)}
                  style={inputStyle}
                />
              </label>
              <label style={labelStyle}>
                <span>IBAN (Sheba)</span>
                <input
                  type="text"
                  value={iban}
                  onChange={(e) => setIban(e.target.value)}
                  style={inputStyle}
                />
              </label>
              <label style={labelStyle}>
                <span>Card Number</span>
                <input
                  type="text"
                  value={cardNumber}
                  onChange={(e) => setCardNumber(e.target.value)}
                  style={inputStyle}
                />
              </label>
            </div>
          )}

          <label style={labelStyle}>
            <span>Description / Notes</span>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional description of how this account is used"
              style={inputStyle}
            />
          </label>

          <div>
            <button
              type="button"
              onClick={() => setShowAdvanced((v) => !v)}
              style={{
                background: 'none',
                border: 'none',
                color: '#A78BFA',
                fontSize: '0.78rem',
                cursor: 'pointer',
                padding: 0,
              }}
            >
              {showAdvanced ? '▾ Hide Advanced Options' : '▸ Advanced Options'}
            </button>
            {showAdvanced && (
              <label style={{ ...labelStyle, marginTop: '0.5rem' }}>
                <span>Custom Account Reference (Optional, auto-generated if empty)</span>
                <input
                  type="text"
                  value={customRef}
                  onChange={(e) => setCustomRef(e.target.value)}
                  placeholder="e.g. bank_mellat_secondary"
                  style={inputStyle}
                />
              </label>
            )}
          </div>

          {error && <div style={errorBoxStyle}>{error}</div>}

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '0.25rem' }}>
            <button type="button" onClick={onClose} style={secondaryBtnStyle} disabled={submitting}>
              Cancel
            </button>
            <button type="submit" style={primaryBtnStyle} disabled={submitting}>
              {submitting ? 'Creating...' : 'Create Account'}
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
  maxWidth: '540px',
  maxHeight: '90vh',
  overflowY: 'auto',
  padding: '1.25rem',
  borderRadius: '12px',
  backgroundColor: '#0F172A',
  border: '1px solid rgba(148, 163, 184, 0.3)',
  display: 'flex',
  flexDirection: 'column',
  gap: '0.85rem',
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
