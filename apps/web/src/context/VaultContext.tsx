import {
  createContext,
  useContext,
  useState,
  useRef,
  useEffect,
  useCallback,
  useMemo,
} from "react";

import type { ReactNode } from "react";

import { onAuthStateChanged } from "firebase/auth";

import { useAuth } from "./AuthContext";

import { auth } from "../lib/firebase/auth";

import {
  unlockVault as decryptVaultKey,
  unlockWithRecoveryKey,
} from "../lib/crypto/vaultCrypto";

import { fetchVaultConfig } from "../services/vault.service";

import { VAULT_SECURITY_CONFIG } from "../config/vault.config";

import {
  createVaultSession,
  invalidateVaultSession,
  createVaultSessionLease,
  VaultSessionExpiredError,
} from "../lib/security/vaultSession";

import type {
  VaultSession,
  VaultSessionLease,
} from "../lib/security/vaultSession";

export type LockReason =
  | "initial"
  | "manual"
  | "inactivity"
  | "session-expired"
  | "tab-hidden"
  | "account-changed"
  | "logout"
  | "remote-lock";

interface VaultContextType {
  isUnlocked: boolean;

  isUnlocking: boolean;

  lockReason: LockReason;

  retryAt: number;

  unlock: (masterPassword: string) => Promise<void>;

  unlockWithRecovery: (recoveryKey: string) => Promise<void>;

  lock: () => void;

  getVaultKey: () => CryptoKey;

  acquireSessionLease: () => VaultSessionLease;

  registerActivity: () => void;

  logout: () => Promise<void>;
}

interface VaultProviderProps {
  children: ReactNode;
}

// interface VaultSession {
//     uid: string;
//     unlockedAt: number;
//     lastActivityAt: number;
// }

type UnlockMethod = "password" | "recovery";

const VaultContext = createContext<VaultContextType | undefined>(undefined);

const VaultSessionProvider = ({ children }: VaultProviderProps) => {
  const { user, logout: authLogout } = useAuth();

  const uid = user?.uid;

  // The actual key is never persisted.
  const vaultKeyRef = useRef<CryptoKey | null>(null);

  const sessionRef = useRef<VaultSession | null>(null);

  // Invalidates asynchronous operations
  // that started before a lock or logout.
  const generationRef = useRef(0);

  const operationRef = useRef(false);

  const mountedRef = useRef(false);

  const retryAtRef = useRef(0);

  const unlockControllerRef = useRef<AbortController | null>(null);

  const channelRef = useRef<BroadcastChannel | null>(null);

  const [isUnlocked, setIsUnlocked] = useState(false);

  const [isUnlocking, setIsUnlocking] = useState(false);

  const [lockReason, setLockReason] = useState<LockReason>("initial");

  const [retryAt, setRetryAt] = useState(0);

  // Internal lock implementation.
  const lockInternal = useCallback(
    (reason: LockReason, broadcast = false) => {
      // Invalidate previous async operations.
      generationRef.current += 1;

      // Capture the old session before clearing it.
      const previousSession = sessionRef.current;

      const previousUnlockController = unlockControllerRef.current;

      // Remove active session references first.
      vaultKeyRef.current = null;

      sessionRef.current = null;

      unlockControllerRef.current = null;

      // Notify all operations using the old session.
      invalidateVaultSession(previousSession);

      // Cancel an ongoing unlock operation.
      previousUnlockController?.abort();

      if (mountedRef.current) {
        setIsUnlocked(false);

        setLockReason(reason);
      }

      // Synchronize manual lock and logout across tabs.
      if (broadcast && uid) {
        try {
          channelRef.current?.postMessage({
            type: "LOCK_VAULT",
            uid,
          });
        } catch {
          // Local locking still succeeds.
        }
      }
    },
    [uid],
  );

  // Manual locking.
  const lock = useCallback(() => {
    lockInternal("manual", true);
  }, [lockInternal]);

  // Check whether the current session expired.
  const checkSession = useCallback(() => {
    const session = sessionRef.current;

    if (!mountedRef.current || !session || !vaultKeyRef.current) {
      return false;
    }

    // Reject sessions that have already been invalidated.
    if (
      session.controller.signal.aborted ||
      session.generation !== generationRef.current
    ) {
      lockInternal("session-expired");

      return false;
    }

    // Verify account ownership.
    if (!uid || session.uid !== uid || auth.currentUser?.uid !== uid) {
      lockInternal("account-changed");

      return false;
    }

    // Enforce visibility policy.
    if (
      VAULT_SECURITY_CONFIG.LOCK_ON_TAB_HIDDEN &&
      document.visibilityState !== "visible"
    ) {
      lockInternal("tab-hidden");

      return false;
    }

    const now = performance.now();

    const sessionDuration = now - session.unlockedAt;

    const inactivityDuration = now - session.lastActivityAt;

    // Maximum unlocked session duration.
    if (sessionDuration >= VAULT_SECURITY_CONFIG.MAX_SESSION_DURATION_MS) {
      lockInternal("session-expired");

      return false;
    }

    // Maximum inactivity duration.
    if (inactivityDuration >= VAULT_SECURITY_CONFIG.INACTIVITY_TIMEOUT_MS) {
      lockInternal("inactivity");

      return false;
    }

    return true;
  }, [uid, lockInternal]);

  // Called only after genuine user activity.
  const registerActivity = useCallback(() => {
    if (!checkSession()) {
      return;
    }

    if (sessionRef.current) {
      sessionRef.current.lastActivityAt = performance.now();
    }
  }, [checkSession]);

  // Retrieve the active key.
  // Always validate the session first.
  const getVaultKey = useCallback(() => {
    if (!checkSession() || !vaultKeyRef.current) {
      throw new Error("Vault is locked.");
    }

    return vaultKeyRef.current;
  }, [checkSession]);
  const acquireSessionLease = useCallback((): VaultSessionLease => {
    if (!checkSession()) {
      throw new VaultSessionExpiredError(
        "Unlock your vault before continuing.",
      );
    }

    const session = sessionRef.current;

    if (!session || !vaultKeyRef.current) {
      throw new VaultSessionExpiredError();
    }

    const expectedSessionId = session.id;

    const expectedGeneration = session.generation;

    const expectedUid = session.uid;

    // Capture the authenticated Firebase user instance.
    const expectedAuthUser = auth.currentUser;

    return createVaultSessionLease({
      session,

      validateSession: () => {
        if (!mountedRef.current) {
          return false;
        }

        const currentSession = sessionRef.current;

        if (!currentSession) {
          return false;
        }

        if (
          currentSession.id !== expectedSessionId ||
          currentSession.uid !== expectedUid ||
          currentSession.generation !== expectedGeneration ||
          generationRef.current !== expectedGeneration ||
          auth.currentUser !== expectedAuthUser ||
          auth.currentUser?.uid !== expectedUid
        ) {
          return false;
        }

        return checkSession();
      },

      resolveKey: () => vaultKeyRef.current,
    });
  }, [checkSession]);

  // Shared password/recovery unlock logic.
  const performUnlock = useCallback(
    async (credential: string, method: UnlockMethod): Promise<void> => {
      if (!uid || auth.currentUser?.uid !== uid) {
        throw new Error("Authentication required.");
      }

      if (operationRef.current) {
        throw new Error("An unlock operation is already running.");
      }

      if (Date.now() < retryAtRef.current) {
        throw new Error("Please wait before trying again.");
      }

      if (vaultKeyRef.current) {
        throw new Error("Lock the vault before unlocking again.");
      }

      if (!credential) {
        throw new Error("Enter your vault credential.");
      }

      if (document.visibilityState !== "visible") {
        throw new Error("Return to the active browser tab.");
      }

      operationRef.current = true;

      const controller = new AbortController();

      unlockControllerRef.current = controller;

      setIsUnlocking(true);

      const operationGeneration = ++generationRef.current;

      const isCurrentOperation = () =>
        mountedRef.current &&
        !controller.signal.aborted &&
        generationRef.current === operationGeneration &&
        auth.currentUser?.uid === uid;

      try {
        // Fetch only the encrypted configuration.
        const response = await fetchVaultConfig(uid, controller.signal);

        if (!isCurrentOperation()) {
          throw new Error("Unlock cancelled.");
        }

        // Decrypt the vault key locally.
        const key =
          method === "password"
            ? await decryptVaultKey(
                credential,
                response.config,
                uid,
                controller.signal,
              )
            : await unlockWithRecoveryKey(
                credential,
                response.config,
                uid,
                controller.signal,
              );

        // Prevent an old async operation
        // from restoring a locked vault.
        if (!isCurrentOperation() || document.visibilityState !== "visible") {
          throw new Error("Unlock cancelled.");
        }

        // Defensive validation.
        if (
          key.extractable ||
          key.type !== "secret" ||
          key.algorithm.name !== "AES-GCM" ||
          (key.algorithm as AesKeyAlgorithm).length !== 256 ||
          !key.usages.includes("wrapKey") ||
          !key.usages.includes("unwrapKey")
        ) {
          throw new Error("Invalid vault encryption key.");
        }

        // Create a unique session for this successful unlock.
        const newSession = createVaultSession(uid, operationGeneration);

        // Store the active encryption key.
        vaultKeyRef.current = key;

        // Store the new session.
        sessionRef.current = newSession;

        retryAtRef.current = 0;

        setRetryAt(0);

        setIsUnlocked(true);
      } catch {
        if (!isCurrentOperation()) {
          throw new Error("Unlock cancelled.");
        }

        const failedSession = sessionRef.current;

        vaultKeyRef.current = null;

        sessionRef.current = null;

        invalidateVaultSession(failedSession);

        setIsUnlocked(false);

        const nextAttempt =
          Date.now() + VAULT_SECURITY_CONFIG.FAILED_UNLOCK_DELAY_MS;

        retryAtRef.current = nextAttempt;

        setRetryAt(nextAttempt);

        throw new Error(
          method === "password"
            ? "Unable to unlock vault. Check your master password or connection."
            : "Unable to unlock vault. Check your recovery key or connection.",
        );
      } finally {
        if (unlockControllerRef.current === controller) {
          unlockControllerRef.current = null;
        }

        operationRef.current = false;

        if (mountedRef.current) {
          setIsUnlocking(false);
        }
      }
    },
    [uid],
  );

  const unlock = useCallback(
    (masterPassword: string) => performUnlock(masterPassword, "password"),
    [performUnlock],
  );

  const unlockWithRecovery = useCallback(
    (recoveryKey: string) => performUnlock(recoveryKey.trim(), "recovery"),
    [performUnlock],
  );

  // Always lock before signing out.
  const logout = useCallback(async () => {
    lockInternal("logout", true);

    await authLogout();
  }, [authLogout, lockInternal]);

  // Provider lifecycle and Firebase account changes.
  useEffect(() => {
    mountedRef.current = true;

    const unsubscribe = onAuthStateChanged(
        auth,
        (currentUser) => {
            if (currentUser?.uid !== uid) {
                lockInternal("account-changed");
            }
        }
    );

    return () => {
        mountedRef.current = false;

        generationRef.current += 1;

        const previousSession =
            sessionRef.current;

        const previousUnlockController =
            unlockControllerRef.current;

        vaultKeyRef.current = null;

        sessionRef.current = null;

        unlockControllerRef.current = null;

        invalidateVaultSession(previousSession);

        previousUnlockController?.abort();

        unsubscribe();
    };
}, [uid, lockInternal]);

  // Automatic inactivity and maximum session locking.
  useEffect(() => {
    if (!isUnlocked) {
      return;
    }

    const timer = window.setInterval(
      checkSession,
      VAULT_SECURITY_CONFIG.SESSION_CHECK_INTERVAL_MS,
    );

    const handleActivity = (event: Event) => {
      if (event.isTrusted && document.visibilityState === "visible") {
        registerActivity();
      }
    };

    const events = ["pointerdown", "keydown", "wheel", "touchstart"] as const;

    events.forEach((eventName) => {
      window.addEventListener(eventName, handleActivity, { passive: true });
    });

    window.addEventListener("focus", checkSession);

    return () => {
      window.clearInterval(timer);

      events.forEach((eventName) => {
        window.removeEventListener(eventName, handleActivity);
      });

      window.removeEventListener("focus", checkSession);
    };
  }, [isUnlocked, checkSession, registerActivity]);

  // Lock when the tab is hidden.
  // Also invalidate an in-progress unlock.
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (
        VAULT_SECURITY_CONFIG.LOCK_ON_TAB_HIDDEN &&
        document.visibilityState !== "visible"
      ) {
        if (vaultKeyRef.current || operationRef.current) {
          lockInternal("tab-hidden");
        }
      } else {
        checkSession();
      }
    };

    const handlePageHide = () => {
      lockInternal("tab-hidden");
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);

    window.addEventListener("pagehide", handlePageHide);

    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);

      window.removeEventListener("pagehide", handlePageHide);
    };
  }, [checkSession, lockInternal]);

  // Cross-tab manual lock and logout synchronization.
  useEffect(() => {
    if (!uid || typeof BroadcastChannel === "undefined") {
      return;
    }

    const channel = new BroadcastChannel(
      VAULT_SECURITY_CONFIG.BROADCAST_CHANNEL_NAME,
    );

    channelRef.current = channel;

    channel.onmessage = (event) => {
      if (event.data?.type === "LOCK_VAULT" && event.data?.uid === uid) {
        lockInternal("remote-lock");
      }
    };

    return () => {
      channel.close();

      channelRef.current = null;
    };
  }, [uid, lockInternal]);

 const value = useMemo<VaultContextType>(
    () => ({
        isUnlocked,
        isUnlocking,
        lockReason,
        retryAt,
        unlock,
        unlockWithRecovery,
        lock,
        getVaultKey,
        acquireSessionLease,
        registerActivity,
        logout,
    }),
    [
        isUnlocked,
        isUnlocking,
        lockReason,
        retryAt,
        unlock,
        unlockWithRecovery,
        lock,
        getVaultKey,
        acquireSessionLease,
        registerActivity,
        logout,
    ]
);

  return (
    <VaultContext.Provider value={value}>{children}</VaultContext.Provider>
  );
};

// Remount the entire vault session whenever
// the authenticated account changes.
export const VaultProvider = ({ children }: VaultProviderProps) => {
  const { user } = useAuth();

  return (
    <VaultSessionProvider key={user?.uid ?? "anonymous"}>
      {children}
    </VaultSessionProvider>
  );
};

export const useVault = () => {
  const context = useContext(VaultContext);

  if (!context) {
    throw new Error("useVault must be used inside VaultProvider");
  }

  return context;
};
