import {
  captureClock,
} from "./sessionClock";

import type {
  ClockSnapshot,
} from "./sessionClock";

export interface VaultSession {
  readonly id: string;

  readonly uid: string;

  readonly generation: number;

  readonly unlockedAt: ClockSnapshot;

  lastActivityAt: ClockSnapshot;

  lastCheckedAt: ClockSnapshot;

  readonly controller: AbortController;
}

export interface VaultSessionLease {
  readonly sessionId: string;

  readonly uid: string;

  readonly generation: number;

  readonly signal: AbortSignal;

  isValid: () => boolean;

  assertValid: () => void;

  getKey: () => CryptoKey;
}

export interface CreateLeaseOptions {
  session: VaultSession;

  validateSession: () => boolean;

  resolveKey: () => CryptoKey | null;
}

export class VaultSessionExpiredError extends Error {
  readonly code = "VAULT_SESSION_EXPIRED";

  constructor(
    message = "Vault session is no longer valid."
  ) {
    super(message);

    this.name = "VaultSessionExpiredError";
  }
}

// Create a new session after successful unlocking.
export const createVaultSession = (
  uid: string,
  generation: number
): VaultSession => {
  if (!uid) {
    throw new Error(
      "A user ID is required to create a vault session."
    );
  }

  if (
    !Number.isSafeInteger(generation) ||
    generation < 0
  ) {
    throw new Error(
      "Invalid vault session generation."
    );
  }

  const now = captureClock();

  return {
    id: crypto.randomUUID(),

    uid,

    generation,

    unlockedAt: now,

    lastActivityAt: now,

    lastCheckedAt: now,

    controller: new AbortController(),
  };
};

// Invalidate all leases associated with a session.
export const invalidateVaultSession = (
  session: VaultSession | null
): void => {
  if (!session) {
    return;
  }

  if (!session.controller.signal.aborted) {
    session.controller.abort();
  }
};

// Create a lease bound to a specific session.
export const createVaultSessionLease = ({
  session,
  validateSession,
  resolveKey,
}: CreateLeaseOptions): VaultSessionLease => {
  const sessionId = session.id;

  const uid = session.uid;

  const generation = session.generation;

  const signal = session.controller.signal;

  const isValid = (): boolean => {
    if (signal.aborted) {
      return false;
    }

    try {
      if (!validateSession()) {
        return false;
      }

      return (
        !signal.aborted &&
        resolveKey() !== null
      );
    } catch {
      return false;
    }
  };

  const assertValid = (): void => {
    if (!isValid()) {
      throw new VaultSessionExpiredError();
    }
  };

  const getKey = (): CryptoKey => {
    assertValid();

    const key = resolveKey();

    if (!key || signal.aborted) {
      throw new VaultSessionExpiredError();
    }

    return key;
  };

  return Object.freeze({
    sessionId,

    uid,

    generation,

    signal,

    isValid,

    assertValid,

    getKey,
  });
};