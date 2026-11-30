export const CRYPTO_VERSION = 1;

export const AES_ALGORITHM = "AES-GCM";

export const AES_KEY_LENGTH = 256;

export const KEY_BYTES = 32;

export const IV_BYTES = 12;

export const SALT_BYTES = 16;

export const AUTH_TAG_LENGTH = 128;

export const ARGON2_CONFIG = {
  algorithm: "argon2id",
  memorySize: 65536,
  iterations: 3,
  parallelism: 1,
  hashLength: 32,
} as const;

export const MAX_FILE_SIZE = 25 * 1024 * 1024;