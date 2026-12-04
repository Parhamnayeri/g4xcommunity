import { SiteTreasuryData, WithdrawalOverviewResponse } from '../types/withdraw';

export interface TreasuryAuthSnapshot {
  userId: string | null;
  isOwner: boolean;
  status: 'loading' | 'authenticated' | 'unauthenticated' | 'error';
}

export interface CapturedTreasuryRequest {
  generation: number;
  expectedUserId: string | null;
  expectedIsOwner: boolean;
}

export interface TreasuryResolution {
  accept: boolean;
  nextTreasury: SiteTreasuryData | null;
}

/**
 * Tracks request generations and binds async withdrawal overview responses
 * to the exact authenticated user identity and Owner authorization snapshot
 * that initiated the request, preventing stale or out-of-order responses
 * from repopulating privileged treasury state.
 */
export class TreasuryRequestTracker {
  private generation = 0;

  public get currentGeneration(): number {
    return this.generation;
  }

  public invalidate(): number {
    this.generation += 1;
    return this.generation;
  }

  public beginRequest(auth: TreasuryAuthSnapshot): CapturedTreasuryRequest {
    this.generation += 1;
    return {
      generation: this.generation,
      expectedUserId: auth.userId,
      expectedIsOwner: auth.isOwner,
    };
  }

  public resolveTreasuryUpdate(
    captured: CapturedTreasuryRequest,
    currentAuth: TreasuryAuthSnapshot,
    response: Pick<WithdrawalOverviewResponse, 'success' | 'siteTreasury'>
  ): TreasuryResolution {
    if (captured.generation !== this.generation) {
      return { accept: false, nextTreasury: null };
    }

    if (
      currentAuth.status !== 'authenticated' ||
      !currentAuth.userId ||
      !currentAuth.isOwner ||
      currentAuth.userId !== captured.expectedUserId ||
      !captured.expectedIsOwner
    ) {
      return { accept: false, nextTreasury: null };
    }

    if (!response.success || !response.siteTreasury || !response.siteTreasury.isOwner) {
      return { accept: true, nextTreasury: null };
    }

    return { accept: true, nextTreasury: response.siteTreasury };
  }
}
