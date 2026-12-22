/**
 * frontend/src/utils/userStateGuard.ts
 *
 * Reusable identity-scoped state and per-resource request-generation guard
 * for Dashboard, Wallet, Rules, and protected member workspaces.
 * Prevents stale, out-of-order, aborted, or cross-user responses from leaking
 * across account switches, logouts, or rapid filter/tab changes.
 */

export interface IdentityScopedValue<T> {
  ownerUserId: string | null;
  value: T;
}

export function createIdentityScoped<T>(
  ownerUserId: string | null,
  value: T
): IdentityScopedValue<T> {
  return { ownerUserId, value };
}

/**
 * Synchronously resolves identity-bound state before React effects run so
 * previous-user data never flashes under a newly logged-in or logged-out session.
 */
export function readIdentityScoped<T>(
  scoped: IdentityScopedValue<T>,
  currentUserId: string | null | undefined,
  fallback: T
): T {
  if (!currentUserId || scoped.ownerUserId !== currentUserId) {
    return fallback;
  }
  return scoped.value;
}

export interface StartedResourceRequest {
  generation: number;
  expectedUserId: string | null;
  signal: AbortSignal;
}

interface TrackedChannel {
  generation: number;
  controller: AbortController | null;
}

/**
 * Tracks independent request generations and AbortControllers per resource key,
 * plus the currently active authenticated identity.
 */
export class IdentityRequestTracker {
  private activeUserId: string | null = null;
  private channels = new Map<string, TrackedChannel>();

  public setActiveUser(userId: string | null): void {
    if (this.activeUserId !== userId) {
      this.activeUserId = userId;
      this.invalidateAll();
    }
  }

  public getActiveUser(): string | null {
    return this.activeUserId;
  }

  public begin(key: string, expectedUserId: string | null = this.activeUserId): StartedResourceRequest {
    const existing = this.channels.get(key);
    if (existing?.controller) {
      try {
        existing.controller.abort();
      } catch {
        // Ignore abort errors on teardown
      }
    }
    const nextGen = (existing?.generation ?? 0) + 1;
    const controller = new AbortController();
    this.channels.set(key, { generation: nextGen, controller });
    return {
      generation: nextGen,
      expectedUserId,
      signal: controller.signal,
    };
  }

  public isCurrent(
    key: string,
    generation: number,
    expectedUserId: string | null = this.activeUserId
  ): boolean {
    if (!this.activeUserId || expectedUserId !== this.activeUserId) {
      return false;
    }
    const entry = this.channels.get(key);
    return Boolean(entry && entry.generation === generation && !entry.controller?.signal.aborted);
  }

  public invalidate(key: string): void {
    const existing = this.channels.get(key);
    if (existing?.controller) {
      try {
        existing.controller.abort();
      } catch {
        // Ignore abort errors
      }
    }
    this.channels.set(key, {
      generation: (existing?.generation ?? 0) + 1,
      controller: null,
    });
  }

  public invalidateAll(): void {
    for (const [key, entry] of this.channels.entries()) {
      if (entry.controller) {
        try {
          entry.controller.abort();
        } catch {
          // Ignore abort errors
        }
      }
      this.channels.set(key, {
        generation: entry.generation + 1,
        controller: null,
      });
    }
  }
}
