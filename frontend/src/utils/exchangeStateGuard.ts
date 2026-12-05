export type OverviewSection = 'summary' | 'buyer' | 'seller' | 'history';
export type TradingDashboardTab = 'marketplace' | 'my_orders' | 'my_offers' | 'active_trades';

export const TERMINAL_TRADE_STATUSES = new Set(['SETTLED', 'COMPLETED', 'CANCELLED', 'REFUNDED']);

export function resolveOverviewSection(
  sectionParam: string | null,
  tabParam: string | null,
  roleParam: string | null
): OverviewSection {
  const section = (sectionParam || '').toLowerCase();
  const tab = (tabParam || '').toLowerCase();
  const role = (roleParam || '').toUpperCase();

  if (section === 'history' || tab === 'tradehistory' || tab === 'history') return 'history';
  if (section === 'buyer' || role === 'BUYER') return 'buyer';
  if (section === 'seller' || role === 'SELLER') return 'seller';
  return 'summary';
}

export function resolveTradingTab(tabParam: string | null): TradingDashboardTab {
  const normalized = (tabParam || '').toLowerCase();
  if (normalized === 'my_orders') return 'my_orders';
  if (normalized === 'my_offers') return 'my_offers';
  if (normalized === 'active_trades' || normalized === 'my_trades') return 'active_trades';
  return 'marketplace';
}

export interface ExchangeAuthSnapshot {
  userId: string | null;
  status: 'loading' | 'authenticated' | 'unauthenticated' | 'error';
}

export interface CapturedExchangeRequest {
  generation: number;
  expectedUserId: string | null;
}

export interface ExchangeRequestTrackerOptions {
  requireAuth?: boolean;
}

export interface IdentityScopedData<T> {
  ownerUserId: string | null;
  value: T;
}

export function createIdentityScoped<T>(ownerUserId: string | null, value: T): IdentityScopedData<T> {
  return { ownerUserId, value };
}

/**
 * Returns the identity-bound value ONLY when `currentUserId` matches the identity
 * that owns the value, preventing pre-effect flashes across account switches or logout.
 */
export function readIdentityScoped<T>(
  scoped: IdentityScopedData<T>,
  currentUserId: string | null,
  fallback: T
): T {
  if (!currentUserId || scoped.ownerUserId !== currentUserId) {
    return fallback;
  }
  return scoped.value;
}

/**
 * Tracks independent async Exchange requests against both resource-specific generation
 * numbers and (for private resources) authenticated user identity so obsolete, aborted,
 * delayed, or cross-user responses never overwrite active UI state.
 */
export class ExchangeRequestTracker {
  private generation = 0;
  private readonly requireAuth: boolean;

  constructor(options?: ExchangeRequestTrackerOptions) {
    this.requireAuth = options?.requireAuth ?? true;
  }

  public get currentGeneration(): number {
    return this.generation;
  }

  public invalidate(): number {
    this.generation += 1;
    return this.generation;
  }

  public beginRequest(auth: ExchangeAuthSnapshot): CapturedExchangeRequest {
    this.generation += 1;
    return {
      generation: this.generation,
      expectedUserId: auth.status === 'authenticated' ? auth.userId : null,
    };
  }

  public shouldAcceptResponse(
    captured: CapturedExchangeRequest,
    currentAuth: ExchangeAuthSnapshot
  ): boolean {
    if (captured.generation !== this.generation) {
      return false;
    }
    if (!this.requireAuth) {
      return true;
    }
    if (currentAuth.status !== 'authenticated' || !currentAuth.userId) {
      return false;
    }
    return captured.expectedUserId === currentAuth.userId;
  }
}
