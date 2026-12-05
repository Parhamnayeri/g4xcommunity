/**
 * frontend/src/components/owner/finance/transactions/FinanceTransactionDetails.tsx
 */
import React from 'react';
import { UnifiedTransactionRecord } from '../../../../types/financeTransactions';
import {
  formatTransactionStatusLabel,
  TRANSACTION_CATEGORY_META,
} from '../../../../utils/financeTransactionClassification';
import { formatMinorUnitsForDisplay } from '../../../../utils/financialAmountUtils';

interface FinanceTransactionDetailsProps {
  transaction: UnifiedTransactionRecord;
  onClose: () => void;
  onOpenAdvancedLedger: () => void;
}

export const FinanceTransactionDetails: React.FC<FinanceTransactionDetailsProps> = ({
  transaction,
  onClose,
  onOpenAdvancedLedger,
}) => {
  const meta = TRANSACTION_CATEGORY_META[transaction.category] || {
    label: transaction.category,
    color: '#CBD5E1',
    bg: 'rgba(148, 163, 184, 0.16)',
  };

  return (
    <div style={overlayStyle} role="dialog" aria-modal="true" aria-label="Transaction Details">
      <div style={modalStyle}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <h3 style={{ margin: 0, fontSize: '1.05rem', color: '#F8FAFC' }}>
              Transaction Details
            </h3>
            <div style={{ fontSize: '0.78rem', fontFamily: 'monospace', color: '#94A3B8', marginTop: '0.2rem' }}>
              {transaction.reference}
            </div>
          </div>
          <button type="button" onClick={onClose} style={closeBtnStyle}>
            &times;
          </button>
        </div>

        <div style={detailGridStyle}>
          <div>
            <strong>Category:</strong>{' '}
            <span style={{ color: meta.color, fontWeight: 700 }}>{meta.label}</span>
          </div>
          <div>
            <strong>Status:</strong> {formatTransactionStatusLabel(transaction.status)}
          </div>
          <div>
            <strong>Timestamp:</strong> {new Date(transaction.createdAt).toLocaleString()}
          </div>
          <div>
            <strong>Responsible Actor:</strong> {transaction.actorName || 'System'}
          </div>

          {transaction.recordKind === 'TRANSFER' ? (
            <>
              <div>
                <strong>Source Account:</strong> {transaction.sourceAccountName}
              </div>
              <div>
                <strong>Destination Account:</strong> {transaction.destinationAccountName}
              </div>
              <div>
                <strong>Amount Sent:</strong>{' '}
                {transaction.sourceAmount != null && transaction.sourceCurrency
                  ? formatMinorUnitsForDisplay(transaction.sourceAmount, transaction.sourceCurrency)
                  : '—'}
              </div>
              <div>
                <strong>Amount Received:</strong>{' '}
                {transaction.destinationAmount != null && transaction.destinationCurrency
                  ? formatMinorUnitsForDisplay(
                      transaction.destinationAmount,
                      transaction.destinationCurrency
                    )
                  : '—'}
              </div>
              {transaction.exchangeRate != null && (
                <div>
                  <strong>Exchange Rate:</strong> {transaction.exchangeRate.toLocaleString()}
                </div>
              )}
              {transaction.feeAmount > 0 && transaction.sourceCurrency && (
                <div>
                  <strong>Transfer Fee:</strong>{' '}
                  {formatMinorUnitsForDisplay(transaction.feeAmount, transaction.sourceCurrency)}
                </div>
              )}
            </>
          ) : (
            <>
              <div>
                <strong>Account:</strong> {transaction.accountName}
              </div>
              <div>
                <strong>Amount:</strong>{' '}
                {transaction.moneyInAmount != null
                  ? `+${formatMinorUnitsForDisplay(transaction.moneyInAmount, transaction.currency)}`
                  : transaction.moneyOutAmount != null
                  ? `-${formatMinorUnitsForDisplay(transaction.moneyOutAmount, transaction.currency)}`
                  : '—'}
              </div>
            </>
          )}

          <div>
            <strong>Reason:</strong> {transaction.reason}
          </div>
          {transaction.description && (
            <div>
              <strong>Description:</strong> {transaction.description}
            </div>
          )}
          {transaction.orderRef && (
            <div>
              <strong>Order Reference:</strong> {transaction.orderRef}
            </div>
          )}
          {transaction.attachmentUrl && (
            <div>
              <strong>Receipt / Evidence:</strong> {transaction.attachmentUrl}
            </div>
          )}
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '0.25rem' }}>
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenAdvancedLedger();
            }}
            style={secondaryBtnStyle}
          >
            View Double-Entry Ledger &rarr;
          </button>
          <button type="button" onClick={onClose} style={primaryBtnStyle}>
            Close
          </button>
        </div>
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
  padding: '1.25rem',
  borderRadius: '12px',
  backgroundColor: '#0F172A',
  border: '1px solid rgba(148, 163, 184, 0.3)',
  display: 'flex',
  flexDirection: 'column',
  gap: '0.85rem',
};

const detailGridStyle: React.CSSProperties = {
  padding: '0.85rem',
  borderRadius: '8px',
  backgroundColor: 'rgba(30, 41, 59, 0.55)',
  fontSize: '0.82rem',
  color: '#E2E8F0',
  display: 'flex',
  flexDirection: 'column',
  gap: '0.4rem',
};

const closeBtnStyle: React.CSSProperties = {
  background: 'none',
  border: 'none',
  color: '#94A3B8',
  fontSize: '1.35rem',
  cursor: 'pointer',
};

const primaryBtnStyle: React.CSSProperties = {
  padding: '0.45rem 0.95rem',
  borderRadius: '8px',
  border: 'none',
  backgroundColor: '#7C3AED',
  color: '#FFFFFF',
  fontWeight: 700,
  fontSize: '0.82rem',
  cursor: 'pointer',
};

const secondaryBtnStyle: React.CSSProperties = {
  padding: '0.45rem 0.9rem',
  borderRadius: '8px',
  border: '1px solid rgba(148, 163, 184, 0.3)',
  backgroundColor: 'transparent',
  color: '#E2E8F0',
  fontWeight: 600,
  fontSize: '0.82rem',
  cursor: 'pointer',
};
