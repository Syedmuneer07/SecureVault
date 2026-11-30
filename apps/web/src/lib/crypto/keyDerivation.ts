import { argon2id } from "hash-wasm";

import {
  ARGON2_CONFIG,
  SALT_BYTES,
  AES_ALGORITHM,
} from "./constants";

import {
  randomBytes,
  bytesToBase64,
  base64ToBytes,
  textToBytes,
} from "./encoding";

import type { KdfConfig } from "./types";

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
  config: KdfConfig
): Promise<CryptoKey> => {
  // Validate parameters before running expensive KDF.
  // Version 1 supports these exact parameters.
  if (
    config.algorithm !== "argon2id" ||
    config.memorySize !== ARGON2_CONFIG.memorySize ||
    config.iterations !== ARGON2_CONFIG.iterations ||
    config.parallelism !== ARGON2_CONFIG.parallelism ||
    config.hashLength !== ARGON2_CONFIG.hashLength
  ) {
    throw new Error("Unsupported KDF configuration");
  }

  const salt = base64ToBytes(config.salt);

  if (salt.byteLength !== SALT_BYTES) {
    throw new Error("Invalid salt");
  }

  const passwordBytes = textToBytes(password);

  let derivedBytes: Uint8Array | undefined;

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

    return await crypto.subtle.importKey(
      "raw",
      new Uint8Array(derivedBytes),
      { name: AES_ALGORITHM },
      false,
      ["wrapKey", "unwrapKey"]
    );
  } finally {
    passwordBytes.fill(0);
    derivedBytes?.fill(0);
  }
};