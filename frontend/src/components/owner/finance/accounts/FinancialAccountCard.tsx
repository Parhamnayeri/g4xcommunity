/**
 * frontend/src/components/owner/finance/accounts/FinancialAccountCard.tsx
 */
import React, { useState } from 'react';
import {
  getAccountCapabilities,
  UnifiedAccountAdapterItem,
} from '../../../../utils/financialAccountCapabilities';
import {
  formatMinorUnitsForDisplay,
  maskSensitiveIdentifier,
} from '../../../../utils/financialAmountUtils';

interface FinancialAccountCardProps {
  account: UnifiedAccountAdapterItem;
  onAddMoney: (account: UnifiedAccountAdapterItem) => void;
  onMoneyOut: (account: UnifiedAccountAdapterItem) => void;
  onEdit: (account: UnifiedAccountAdapterItem) => void;
  onCorrectBalance: (account: UnifiedAccountAdapterItem) => void;
  onViewHistory: (account: UnifiedAccountAdapterItem) => void;
  onToggleStatus: (account: UnifiedAccountAdapterItem) => void;
  onNavigateTransfer: () => void;
}

const TYPE_LABELS: Record<string, string> = {
  G4X_DIRECT: 'Platform · G4X Direct',
  ELDORADO: 'Platform · Eldorado',
  SKYCOACH: 'Platform · Skycoach',
  OVERGEAR: 'Platform · Overgear',
  KINGBOOST: 'Platform · Kingboost',
  USD_WALLET: 'USD Wallet',
  TOMAN_WALLET: 'Toman Wallet',
  BANK_ACCOUNT: 'Bank Account',
  CASH_ACCOUNT: 'Cash Vault',
  SITE_TREASURY_USDT: 'Site Treasury (USDT)',
  SITE_TREASURY_IRT: 'Site Treasury (IRT)',
};

export const FinancialAccountCard: React.FC<FinancialAccountCardProps> = ({
  account,
  onAddMoney,
  onMoneyOut,
  onEdit,
  onCorrectBalance,
  onViewHistory,
  onToggleStatus,
  onNavigateTransfer,
}) => {
  const [manageOpen, setManageOpen] = useState(false);
  const caps = getAccountCapabilities(account);

  const statusColor =
    account.status === 'ACTIVE'
      ? '#34D399'
      : account.status === 'INACTIVE'
      ? '#FBBF24'
      : '#FDA4AF';

  return (
    <div
      data-account-card={account.accountRef}
      style={{
        padding: '1rem',
        borderRadius: '11px',
        backgroundColor: 'rgba(15, 23, 42, 0.68)',
        border:
          account.status === 'ACTIVE'
            ? '1px solid rgba(148, 163, 184, 0.22)'
            : '1px solid rgba(245, 158, 11, 0.35)',
        display: 'flex',
        flexDirection: 'column',
        gap: '0.7rem',
        position: 'relative',
      }}
    >
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.5rem' }}>
        <div>
          <div style={{ fontSize: '0.96rem', fontWeight: 700, color: '#F8FAFC' }}>
            {account.name}
          </div>
          <div style={{ fontSize: '0.75rem', color: '#94A3B8', marginTop: '0.15rem' }}>
            {TYPE_LABELS[account.accountType] || account.accountType} · {account.currencyLabel}
          </div>
        </div>
        <span
          style={{
            fontSize: '0.7rem',
            fontWeight: 700,
            padding: '0.2rem 0.55rem',
            borderRadius: '999px',
            color: statusColor,
            backgroundColor: 'rgba(30, 41, 59, 0.85)',
            border: `1px solid ${statusColor}55`,
          }}
        >
          {account.status}
        </span>
      </div>

      {/* Primary Balance */}
      <div>
        <div style={{ fontSize: '1.3rem', fontWeight: 800, color: '#F8FAFC' }}>
          {formatMinorUnitsForDisplay(account.currentBalance, account.currency)}
        </div>
        {account.source === 'FINANCIAL_ACCOUNT' && (
          <div style={{ fontSize: '0.75rem', color: '#94A3B8', marginTop: '0.2rem' }}>
            Available: {formatMinorUnitsForDisplay(account.availableBalance, account.currency)}
            {account.reservedBalance > 0 && (
              <> · Reserved: {formatMinorUnitsForDisplay(account.reservedBalance, account.currency)}</>
            )}
          </div>
        )}
      </div>

      {/* Masked Bank Info where applicable */}
      {account.accountType === 'BANK_ACCOUNT' && (
        <div
          style={{
            fontSize: '0.74rem',
            color: '#CBD5E1',
            padding: '0.45rem 0.6rem',
            borderRadius: '7px',
            backgroundColor: 'rgba(30, 41, 59, 0.55)',
          }}
        >
          <div>Bank: {account.bankName || '—'}</div>
          <div>
            Acct: {maskSensitiveIdentifier(account.accountNumber)} · Card:{' '}
            {maskSensitiveIdentifier(account.cardNumber)}
          </div>
        </div>
      )}

      {/* Last Updated */}
      {account.updatedAt && (
        <div style={{ fontSize: '0.7rem', color: '#64748B' }}>
          Updated: {new Date(account.updatedAt).toLocaleString()}
        </div>
      )}

      {caps.disabledReason && (
        <div style={{ fontSize: '0.72rem', color: '#FBBF24' }}>{caps.disabledReason}</div>
      )}

      {/* Actions */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem', marginTop: 'auto' }}>
        {caps.canMoneyIn && (
          <button
            type="button"
            data-action="add-money"
            onClick={() => onAddMoney(account)}
            style={{
              flex: '1 1 90px',
              padding: '0.42rem 0.65rem',
              borderRadius: '7px',
              border: '1px solid rgba(16, 185, 129, 0.45)',
              backgroundColor: 'rgba(16, 185, 129, 0.16)',
              color: '#6EE7B7',
              fontWeight: 700,
              fontSize: '0.78rem',
              cursor: 'pointer',
            }}
          >
            + Add Money
          </button>
        )}

        <button
          type="button"
          data-action="money-out"
          disabled={!caps.canMoneyOut}
          onClick={() => onMoneyOut(account)}
          style={{
            flex: '1 1 90px',
            padding: '0.42rem 0.65rem',
            borderRadius: '7px',
            border: '1px solid rgba(244, 63, 94, 0.4)',
            backgroundColor: caps.canMoneyOut ? 'rgba(244, 63, 94, 0.14)' : 'rgba(30, 41, 59, 0.4)',
            color: caps.canMoneyOut ? '#FDA4AF' : '#64748B',
            fontWeight: 700,
            fontSize: '0.78rem',
            cursor: caps.canMoneyOut ? 'pointer' : 'not-allowed',
          }}
        >
          Money Out
        </button>

        {(caps.canEdit || caps.canCorrectBalance || caps.canViewHistory || caps.canToggleStatus) && (
          <div style={{ position: 'relative' }}>
            <button
              type="button"
              data-action="manage-menu"
              onClick={() => setManageOpen((prev) => !prev)}
              style={{
                padding: '0.42rem 0.7rem',
                borderRadius: '7px',
                border: '1px solid rgba(148, 163, 184, 0.3)',
                backgroundColor: 'rgba(30, 41, 59, 0.7)',
                color: '#E2E8F0',
                fontWeight: 600,
                fontSize: '0.78rem',
                cursor: 'pointer',
              }}
            >
              Manage &#9662;
            </button>

            {manageOpen && (
              <div
                style={{
                  position: 'absolute',
                  right: 0,
                  bottom: '110%',
                  minWidth: '175px',
                  zIndex: 20,
                  borderRadius: '8px',
                  backgroundColor: '#0F172A',
                  border: '1px solid rgba(148, 163, 184, 0.35)',
                  boxShadow: '0 10px 25px rgba(0,0,0,0.45)',
                  display: 'flex',
                  flexDirection: 'column',
                  padding: '0.3rem',
                  gap: '0.2rem',
                }}
              >
                {caps.canEdit && (
                  <button
                    type="button"
                    data-manage-item="edit"
                    onClick={() => {
                      setManageOpen(false);
                      onEdit(account);
                    }}
                    style={menuItemStyle}
                  >
                    Edit Account
                  </button>
                )}
                {caps.canCorrectBalance && (
                  <button
                    type="button"
                    data-manage-item="correct-balance"
                    onClick={() => {
                      setManageOpen(false);
                      onCorrectBalance(account);
                    }}
                    style={menuItemStyle}
                  >
                    Correct Balance
                  </button>
                )}
                {caps.canViewHistory && (
                  <button
                    type="button"
                    data-manage-item="history"
                    onClick={() => {
                      setManageOpen(false);
                      onViewHistory(account);
                    }}
                    style={menuItemStyle}
                  >
                    View History
                  </button>
                )}
                {caps.canTransfer && (
                  <button
                    type="button"
                    data-manage-item="transfer"
                    onClick={() => {
                      setManageOpen(false);
                      onNavigateTransfer();
                    }}
                    style={menuItemStyle}
                  >
                    Transfer Funds
                  </button>
                )}
                {caps.canToggleStatus && (
                  <button
                    type="button"
                    data-manage-item="toggle-status"
                    onClick={() => {
                      setManageOpen(false);
                      onToggleStatus(account);
                    }}
                    style={{
                      ...menuItemStyle,
                      color: account.status === 'ACTIVE' ? '#FBBF24' : '#34D399',
                    }}
                  >
                    {account.status === 'ACTIVE' ? 'Deactivate Account' : 'Activate Account'}
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

const menuItemStyle: React.CSSProperties = {
  textAlign: 'left',
  padding: '0.42rem 0.65rem',
  borderRadius: '6px',
  border: 'none',
  backgroundColor: 'transparent',
  color: '#E2E8F0',
  fontSize: '0.78rem',
  fontWeight: 600,
  cursor: 'pointer',
};
