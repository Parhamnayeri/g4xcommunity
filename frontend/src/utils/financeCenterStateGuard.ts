/**
 * frontend/src/utils/financeCenterStateGuard.ts
 *
 * Pure state-isolation, request-generation tracking, URL section resolution,
 * and currency formatting helpers for Owner Finance Center (TASK-004.1).
 */

import { FinanceCenterSection } from '../types/financeCenter';

export const VALID_FINANCE_CENTER_SECTIONS: readonly FinanceCenterSection[] = [
  'overview',
  'accounts',
  'transactions',
  'payments',
  'advanced',
] as const;

export function resolveFinanceSection(
  rawSection: string | null | undefined
): FinanceCenterSection {
  if (!rawSection) return 'overview';
  const normalized = rawSection.trim().toLowerCase() as FinanceCenterSection;
  return VALID_FINANCE_CENTER_SECTIONS.includes(normalized) ? normalized : 'overview';
}

export interface IdentityScopedFinanceState<T> {
  ownerDiscordId: string;
  data: T;
}

/**
 * Prevents previous-owner financial state from rendering during an account
 * switch, logout, or Owner role revocation — including before React effects run.
 */
export function resolveIdentityScopedFinanceState<T>(
  scoped: IdentityScopedFinanceState<T> | null,
  currentDiscordId: string | null | undefined,
  isOwner: boolean
): T | null {
  if (!isOwner || !currentDiscordId || !scoped) {
    return null;
  }
  if (scoped.ownerDiscordId !== currentDiscordId) {
    return null;
  }
  return scoped.data;
}

/**
 * Tracks independent request generations per resource key so delayed or
 * out-of-order responses cannot overwrite newer state or leak across identities.
 */
export class FinanceRequestTracker {
  private generations = new Map<string, number>();

  begin(resourceKey: string): number {
    const next = (this.generations.get(resourceKey) || 0) + 1;
    this.generations.set(resourceKey, next);
    return next;
  }

  isCurrent(resourceKey: string, generation: number): boolean {
    return this.generations.get(resourceKey) === generation;
  }

  invalidate(resourceKey: string): void {
    const next = (this.generations.get(resourceKey) || 0) + 1;
    this.generations.set(resourceKey, next);
  }

  invalidateAll(): void {
    for (const [key, val] of this.generations.entries()) {
      this.generations.set(key, val + 1);
    }
  }
}

export function formatUsdCents(cents: number): string {
  const safe = Number.isFinite(cents) ? cents : 0;
  return `$${(safe / 100).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatToman(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return `${safe.toLocaleString()} Toman`;
}

export function formatUsdt(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return `${safe.toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} USDT`;
}

export function formatFinanceAmount(amount: number, currency: string): string {
  const upper = (currency || '').toUpperCase();
  if (upper === 'USD') return formatUsdCents(amount);
  if (upper === 'IRR' || upper === 'IRT' || upper === 'TOMAN') return formatToman(amount);
  if (upper === 'USDT') return formatUsdt(amount);
  return `${(Number.isFinite(amount) ? amount : 0).toLocaleString()} ${currency}`;
}
