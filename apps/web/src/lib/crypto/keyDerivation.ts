import {
  ARGON2_CONFIG,
  SALT_BYTES,
} from "./constants";

import {
  randomBytes,
  bytesToBase64,
} from "./encoding";

import type {
  KdfConfig,
} from "./types";

import {
  deriveKeyCore,
  validateKdfConfig,
} from "./keyDerivationCore";

import {
  deriveKeyInWorker,
} from "./keyDerivationClient";

export const createKdfConfig = (): KdfConfig => {
  return {
    ...ARGON2_CONFIG,

    salt: bytesToBase64(
      randomBytes(SALT_BYTES)
    ),
  };
};

export const deriveKeyFromPassword = async (
  password: string,
  config: KdfConfig,
  signal?: AbortSignal
): Promise<CryptoKey> => {
  validateKdfConfig(config);

  if (signal?.aborted) {
    throw new DOMException(
      "Key derivation cancelled.",
      "AbortError"
    );
  }

  // Existing Node.js-based Vitest crypto tests.
  if (
    import.meta.env.MODE === "test" &&
    typeof window === "undefined"
  ) {
    const key = await deriveKeyCore(
      password,
      config
    );

    if (signal?.aborted) {
      throw new DOMException(
        "Key derivation cancelled.",
        "AbortError"
      );
    }

    return key;
  }

  // Do not silently fall back to the main
  // browser thread in production.
  if (typeof Worker === "undefined") {
    throw new Error(
      "This browser does not support Web Workers."
    );
  }

  return deriveKeyInWorker(
    password,
    config,
    signal
  );
};