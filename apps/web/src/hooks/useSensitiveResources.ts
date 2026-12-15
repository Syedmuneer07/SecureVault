import {
  useCallback,
  useEffect,
  useRef,
} from "react";

import {
  useVault,
} from "../context/VaultContext";

import {
  VaultSessionExpiredError,
} from "../lib/security/vaultSession";

import type {
  SensitiveResourceManager,
} from "../lib/security/sensitiveResourceManager";

export const useSensitiveResources = () => {
  const {
    isUnlocked,

    createResourceManager,
  } = useVault();

  const managerRef =
    useRef<SensitiveResourceManager | null>(
      null
    );

  const mountedRef = useRef(false);

  const disposeResources = useCallback(() => {
    const manager = managerRef.current;

    managerRef.current = null;

    manager?.disposeAll();
  }, []);

  useEffect(() => {
    mountedRef.current = true;

    return () => {
      mountedRef.current = false;

      disposeResources();
    };
  }, [disposeResources]);

  useEffect(() => {
    if (!isUnlocked) {
      disposeResources();
    }
  }, [
    isUnlocked,
    disposeResources,
  ]);

  const getResourceManager = useCallback(
    (): SensitiveResourceManager => {
      if (
        !mountedRef.current ||
        !isUnlocked
      ) {
        throw new VaultSessionExpiredError(
          "Unlock your vault before accessing sensitive resources."
        );
      }

      const existing = managerRef.current;

      if (existing) {
        try {
          existing.assertActive();

          return existing;
        } catch {
          disposeResources();

          // Do not silently move an old operation
          // into a newly unlocked session.
          throw new VaultSessionExpiredError();
        }
      }

      const manager =
        createResourceManager();

      managerRef.current = manager;

      return manager;
    },
    [
      isUnlocked,
      createResourceManager,
      disposeResources,
    ]
  );

  return {
    getResourceManager,

    disposeResources,
  };
};