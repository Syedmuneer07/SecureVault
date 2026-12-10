import { argon2id } from "hash-wasm";

import {
  AES_ALGORITHM,
  ARGON2_CONFIG,
  SALT_BYTES,
  KEY_BYTES,
} from "./constants";

import {
  base64ToBytes,
  textToBytes,
} from "./encoding";

import type { KdfConfig } from "./types";

export const validateKdfConfig = (
  config: KdfConfig
): void => {
  if (
    config.algorithm !== ARGON2_CONFIG.algorithm ||
    config.memorySize !== ARGON2_CONFIG.memorySize ||
    config.iterations !== ARGON2_CONFIG.iterations ||
    config.parallelism !== ARGON2_CONFIG.parallelism ||
    config.hashLength !== ARGON2_CONFIG.hashLength
  ) {
    throw new Error("Unsupported KDF configuration.");
  }

  const salt = base64ToBytes(config.salt);

  if (salt.byteLength !== SALT_BYTES) {
    throw new Error("Invalid KDF salt.");
  }
};

export const deriveKeyCore = async (
  password: string,
  config: KdfConfig
): Promise<CryptoKey> => {
  validateKdfConfig(config);

  if (!password || password.length > 128) {
    throw new Error("Invalid password length.");
  }

  const passwordBytes = textToBytes(password);

  const salt = base64ToBytes(config.salt);

  let derivedBytes: Uint8Array | null = null;

  try {
    derivedBytes = await argon2id({
      password: passwordBytes,

      salt,

      parallelism: config.parallelism,

      iterations: config.iterations,

      memorySize: config.memorySize,

      hashLength: config.hashLength,

      outputType: "binary",
    });

    if (derivedBytes.byteLength !== KEY_BYTES) {
      throw new Error("Invalid derived key length.");
    }

    // Explicit ArrayBuffer-backed copy for Web Crypto.
    const keyBytes = new Uint8Array(derivedBytes);

    try {
      return await crypto.subtle.importKey(
        "raw",
        keyBytes,
        {
          name: AES_ALGORITHM,
        },
        false,
        ["wrapKey", "unwrapKey"]
      );
    } finally {
      keyBytes.fill(0);
    }
  } finally {
    passwordBytes.fill(0);

    derivedBytes?.fill(0);
  }
};