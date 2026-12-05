/**
 * frontend/src/utils/financeTransactionClassification.ts
 */

import { UnifiedTransactionCategory } from '../types/financeTransactions';

export const TRANSACTION_CATEGORY_META: Record<
  UnifiedTransactionCategory,
  { label: string; color: string; bg: string }
> = {
  MONEY_IN: {
    label: 'Money In',
    color: '#6EE7B7',
    bg: 'rgba(16, 185, 129, 0.16)',
  },
  MONEY_OUT: {
    label: 'Money Out',
    color: '#FDA4AF',
    bg: 'rgba(244, 63, 94, 0.16)',
  },
  INTERNAL_TRANSFER: {
    label: 'Internal Transfer',
    color: '#93C5FD',
    bg: 'rgba(59, 130, 246, 0.16)',
  },
  CURRENCY_EXCHANGE: {
    label: 'Currency Exchange',
    color: '#FCD34D',
    bg: 'rgba(245, 158, 11, 0.16)',
  },
  BALANCE_CORRECTION: {
    label: 'Balance Correction',
    color: '#C4B5FD',
    bg: 'rgba(139, 92, 246, 0.16)',
  },
  WITHDRAWAL: {
    label: 'Withdrawal',
    color: '#FDBA74',
    bg: 'rgba(249, 115, 22, 0.16)',
  },
};

export function formatTransactionStatusLabel(status: string): string {
  const upper = (status || '').toUpperCase();
  if (upper === 'COMPLETED') return 'Completed';
  if (upper === 'PENDING') return 'Pending';
  if (upper === 'PROCESSING') return 'Processing';
  if (upper === 'FAILED') return 'Failed';
  if (upper === 'REVERSED') return 'Reversed';
  if (upper === 'CANCELLED') return 'Cancelled';
  return status || 'Unknown';
}
