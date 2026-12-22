/**
 * frontend/src/utils/financialAmountUtils.ts
 *
 * Exact currency conversion, validation, and sensitive identifier masking helpers
 * for Owner Finance Center Accounts (TASK-004.2).
 * Avoids floating-point rounding bugs by parsing decimal strings directly.
 */

export type SupportedAccountCurrency = 'USD' | 'IRR' | 'USDT';

export interface ParsedAmountResult {
  valid: boolean;
  minorUnits: number; // USD: cents; IRR: integer Tomans; USDT: float up to 2 decimals
  error?: string;
}

/**
 * Parses a human-entered decimal string into authoritative backend units:
 * - USD: integer cents ("100.50" -> 10050, "1" -> 100, "0.01" -> 1)
 * - IRR: integer Tomans ("2500000" -> 2500000; fractional Toman rejected)
 * - USDT: decimal number with up to 2 decimal places ("450.25" -> 450.25)
 */
export function parseHumanAmountToUnits(
  rawInput: string,
  currency: SupportedAccountCurrency,
  options?: { allowZero?: boolean }
): ParsedAmountResult {
  const allowZero = options?.allowZero === true;
  const trimmed = (rawInput || '').trim().replace(/,/g, '');

  if (!trimmed) {
    return { valid: false, minorUnits: 0, error: 'Amount is required.' };
  }

  // Reject exponent notation, signs, whitespace, or non-numeric characters
  if (/e/i.test(trimmed) || trimmed.startsWith('-') || trimmed.startsWith('+')) {
    return {
      valid: false,
      minorUnits: 0,
      error: 'Enter a valid non-negative number without scientific notation.',
    };
  }

  if (!/^\d+(\.\d+)?$/.test(trimmed)) {
    return { valid: false, minorUnits: 0, error: 'Invalid numeric amount format.' };
  }

  const [wholePart, fracPart = ''] = trimmed.split('.');

  if (currency === 'IRR') {
    if (fracPart.length > 0 && Number(fracPart) !== 0) {
      return {
        valid: false,
        minorUnits: 0,
        error: 'Toman amounts must be whole numbers without decimals.',
      };
    }
    const toman = Number(wholePart);
    if (!Number.isSafeInteger(toman)) {
      return { valid: false, minorUnits: 0, error: 'Toman amount is out of safe integer range.' };
    }
    if (!allowZero && toman <= 0) {
      return { valid: false, minorUnits: 0, error: 'Amount must be greater than zero.' };
    }
    return { valid: true, minorUnits: toman };
  }

  if (currency === 'USD') {
    if (fracPart.length > 2) {
      return {
        valid: false,
        minorUnits: 0,
        error: 'USD amounts support at most 2 decimal places (cents).',
      };
    }
    const paddedFrac = fracPart.padEnd(2, '0');
    const cents = Number(wholePart) * 100 + Number(paddedFrac);
    if (!Number.isSafeInteger(cents)) {
      return { valid: false, minorUnits: 0, error: 'USD amount is out of safe integer range.' };
    }
    if (!allowZero && cents <= 0) {
      return { valid: false, minorUnits: 0, error: 'Amount must be greater than zero.' };
    }
    return { valid: true, minorUnits: cents };
  }

  // USDT (2 decimal places max per existing /api/owner/treasury/adjust)
  if (fracPart.length > 2) {
    return {
      valid: false,
      minorUnits: 0,
      error: 'USDT treasury amounts support at most 2 decimal places.',
    };
  }
  const usdtVal = Number(`${wholePart}.${fracPart.padEnd(2, '0')}`);
  if (!Number.isFinite(usdtVal)) {
    return { valid: false, minorUnits: 0, error: 'USDT amount is invalid.' };
  }
  if (!allowZero && usdtVal <= 0) {
    return { valid: false, minorUnits: 0, error: 'Amount must be greater than zero.' };
  }
  return { valid: true, minorUnits: usdtVal };
}

export function formatMinorUnitsForDisplay(
  amount: number,
  currency: string
): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const upper = (currency || '').toUpperCase();
  if (upper === 'USD') {
    return `$${(safe / 100).toLocaleString(undefined, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })} USD`;
  }
  if (upper === 'IRR' || upper === 'IRT' || upper === 'TOMAN') {
    return `${Math.round(safe).toLocaleString()} Toman`;
  }
  if (upper === 'USDT') {
    return `${safe.toLocaleString(undefined, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })} USDT`;
  }
  return `${safe.toLocaleString()} ${currency}`;
}

export function maskSensitiveIdentifier(value: string | null | undefined): string {
  if (!value) return '—';
  const clean = value.trim();
  if (clean.length <= 4) return '••••';
  return `•••• ${clean.slice(-4)}`;
}

export function formatUsdDisplay(raw?: string | null): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '$0.00';
  if (trimmed.startsWith('$') || trimmed.startsWith('-$')) return trimmed;
  if (trimmed.startsWith('-')) return `-$${trimmed.slice(1)}`;
  return `$${trimmed}`;
}

