/**
 * frontend/src/utils/financeTransferCapabilities.ts
 *
 * Authoritative transfer eligibility & preview calculations matching
 * src/services/financialTransferAndWithdrawalService.ts (TASK-004.3).
 */

import { UnifiedAccountAdapterItem } from './financialAccountCapabilities';

export function isTransferEligibleSource(acc: UnifiedAccountAdapterItem): boolean {
  return (
    acc.source === 'FINANCIAL_ACCOUNT' &&
    !acc.isTechnical &&
    acc.status === 'ACTIVE' &&
    acc.availableBalance > 0
  );
}

export function isTransferEligibleDestination(
  acc: UnifiedAccountAdapterItem,
  source: UnifiedAccountAdapterItem | null
): boolean {
  if (acc.source !== 'FINANCIAL_ACCOUNT' || acc.isTechnical || acc.status !== 'ACTIVE') {
    return false;
  }
  if (!source) return true;
  if (acc.id === source.id) return false;
  return (
    (source.currency === 'USD' || source.currency === 'IRR') &&
    (acc.currency === 'USD' || acc.currency === 'IRR')
  );
}

export interface TransferPreviewCalculation {
  isCrossCurrency: boolean;
  netSourceMinor: number;
  estimatedDestMinor: number;
  sourceBalanceAfterMinor: number;
  sourceAvailableAfterMinor: number;
  destBalanceAfterMinor: number;
}

export function computeTransferPreview(
  source: UnifiedAccountAdapterItem,
  dest: UnifiedAccountAdapterItem,
  sourceAmountMinor: number,
  feeAmountMinor: number,
  exchangeRate: number | null
): TransferPreviewCalculation | null {
  if (sourceAmountMinor <= 0 || feeAmountMinor < 0 || feeAmountMinor >= sourceAmountMinor) {
    return null;
  }

  const isCrossCurrency = source.currency !== dest.currency;
  const netSourceMinor = sourceAmountMinor - feeAmountMinor;

  let estimatedDestMinor: number;
  if (!isCrossCurrency) {
    estimatedDestMinor = netSourceMinor;
  } else {
    if (!exchangeRate || !Number.isFinite(exchangeRate) || exchangeRate <= 0) {
      return null;
    }
    if (source.currency === 'USD' && dest.currency === 'IRR') {
      estimatedDestMinor = Math.round((netSourceMinor / 100) * exchangeRate);
    } else if (source.currency === 'IRR' && dest.currency === 'USD') {
      estimatedDestMinor = Math.round((netSourceMinor / exchangeRate) * 100);
    } else {
      estimatedDestMinor = Math.round(netSourceMinor * exchangeRate);
    }
  }

  if (estimatedDestMinor <= 0) return null;

  return {
    isCrossCurrency,
    netSourceMinor,
    estimatedDestMinor,
    sourceBalanceAfterMinor: source.currentBalance - sourceAmountMinor,
    sourceAvailableAfterMinor: source.availableBalance - sourceAmountMinor,
    destBalanceAfterMinor: dest.currentBalance + estimatedDestMinor,
  };
}
