/**
 * frontend/src/components/owner/finance/accounts/EditFinancialAccountModal.tsx
 */
import React, { useState } from 'react';
import { updateOwnerFinanceAccount } from '../../../../services/ownerFinanceAccounts';
import { UnifiedAccountAdapterItem } from '../../../../utils/financialAccountCapabilities';

interface EditFinancialAccountModalProps {
  account: UnifiedAccountAdapterItem;
  onClose: () => void;
  onSuccess: () => Promise<void> | void;
}

export const EditFinancialAccountModal: React.FC<EditFinancialAccountModalProps> = ({
  account,
  onClose,
  onSuccess,
}) => {
  const [name, setName] = useState(account.name);
  const [bankName, setBankName] = useState(account.bankName || '');
  const [accountNumber, setAccountNumber] = useState(account.accountNumber || '');
  const [iban, setIban] = useState(account.iban || '');
  const [cardNumber, setCardNumber] = useState(account.cardNumber || '');
  const [notes, setNotes] = useState(account.notes || '');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError(null);

    if (!name.trim()) {
      setError('Account name cannot be empty.');
      return;
    }

    setSubmitting(true);
    try {
      await updateOwnerFinanceAccount(account.id, {
        name: name.trim(),
        bankName: account.accountType === 'BANK_ACCOUNT' ? bankName.trim() : undefined,
        accountNumber: account.accountType === 'BANK_ACCOUNT' ? accountNumber.trim() : undefined,
        iban: account.accountType === 'BANK_ACCOUNT' ? iban.trim() : undefined,
        cardNumber: account.accountType === 'BANK_ACCOUNT' ? cardNumber.trim() : undefined,
        notes: notes.trim(),
      });
      await onSuccess();
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Failed to update account metadata.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div style={overlayStyle} role="dialog" aria-modal="true" aria-label="Edit Financial Account">
      <div style={modalStyle}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h3 style={{ margin: 0, fontSize: '1.05rem', color: '#F8FAFC' }}>
            Edit Account: {account.name}
          </h3>
          <button type="button" onClick={onClose} style={closeBtnStyle}>
            &times;
          </button>
        </div>

        <div style={{ fontSize: '0.78rem', color: '#94A3B8' }}>
          Currency ({account.currencyLabel}) and recorded balances cannot be edited directly here.
        </div>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          <label style={labelStyle}>
            <span>Account Name *</span>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              style={inputStyle}
            />
          </label>

          {account.accountType === 'BANK_ACCOUNT' && (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.65rem' }}>
              <label style={labelStyle}>
                <span>Bank Name</span>
                <input
                  type="text"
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
                <span>IBAN</span>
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
            <span>Notes / Description</span>
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              style={inputStyle}
            />
          </label>

          {error && <div style={errorBoxStyle}>{error}</div>}

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
            <button type="button" onClick={onClose} style={secondaryBtnStyle} disabled={submitting}>
              Cancel
            </button>
            <button type="submit" style={primaryBtnStyle} disabled={submitting}>
              {submitting ? 'Saving...' : 'Save Changes'}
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
