import {
  AES_ALGORITHM,
  AES_KEY_LENGTH,
  KEY_BYTES,
  IV_BYTES,
  AUTH_TAG_LENGTH,
  CRYPTO_VERSION,
} from "./constants";

import {
  randomBytes,
  textToBytes,
  bytesToBase64,
  base64ToBytes,
} from "./encoding";

import type {
  WrappedKey,
} from "./types";

import {
  checkCryptoOperation,
  clearSensitiveBuffer,
} from "./cancellation";

import type {
  CryptoOperationOptions,
} from "./cancellation";

// Generate the main vault key.
export const generateVaultKey = async (
  extractable = true,
  options?: CryptoOperationOptions
): Promise<CryptoKey> => {
  checkCryptoOperation(options);

  const key = await crypto.subtle.generateKey(
    {
      name: AES_ALGORITHM,
      length: AES_KEY_LENGTH,
    },
    extractable,
    ["wrapKey", "unwrapKey"]
  );

  checkCryptoOperation(options);

  return key;
};

// Encrypt a key using another AES-GCM key.
export const wrapKey = async (
  keyToWrap: CryptoKey,
  wrappingKey: CryptoKey,
  context: string,
  options?: CryptoOperationOptions
): Promise<WrappedKey> => {
  checkCryptoOperation(options);

  const iv = randomBytes(IV_BYTES);

  const additionalData = textToBytes(context);

  let wrappedBytes: ArrayBuffer | null = null;

  try {
    checkCryptoOperation(options);

    wrappedBytes = await crypto.subtle.wrapKey(
      "raw",
      keyToWrap,
      wrappingKey,
      {
        name: AES_ALGORITHM,
        iv,
        additionalData,
        tagLength: AUTH_TAG_LENGTH,
      }
    );

    checkCryptoOperation(options);

    return {
      version: CRYPTO_VERSION,
      algorithm: AES_ALGORITHM,
      ciphertext: bytesToBase64(
        new Uint8Array(wrappedBytes)
      ),
      iv: bytesToBase64(iv),
    };
  } finally {
    clearSensitiveBuffer(wrappedBytes);

    clearSensitiveBuffer(iv);

    clearSensitiveBuffer(additionalData);
  }
};

// Recover a wrapped encryption key.
export const unwrapKey = async (
  wrappedKey: WrappedKey,
  wrappingKey: CryptoKey,
  context: string,
  usages: KeyUsage[],
  extractable = false,
  options?: CryptoOperationOptions
): Promise<CryptoKey> => {
  checkCryptoOperation(options);

  if (
    wrappedKey.version !== CRYPTO_VERSION ||
    wrappedKey.algorithm !== AES_ALGORITHM
  ) {
    throw new Error(
      "Unsupported wrapped key configuration."
    );
  }

  const iv = base64ToBytes(wrappedKey.iv);

  const ciphertext = base64ToBytes(
    wrappedKey.ciphertext
  );

  const additionalData = textToBytes(context);

  try {
    if (iv.byteLength !== IV_BYTES) {
      throw new Error("Invalid wrapped key IV.");
    }

    const expectedWrappedSize =
      KEY_BYTES + AUTH_TAG_LENGTH / 8;

    if (
      ciphertext.byteLength !== expectedWrappedSize
    ) {
      throw new Error(
        "Invalid wrapped key ciphertext length."
      );
    }

    checkCryptoOperation(options);

    const key = await crypto.subtle.unwrapKey(
      "raw",
      ciphertext,
      wrappingKey,
      {
        name: AES_ALGORITHM,
        iv,
        additionalData,
        tagLength: AUTH_TAG_LENGTH,
      },
      {
        name: AES_ALGORITHM,
        length: AES_KEY_LENGTH,
      },
      extractable,
      usages
    );

    checkCryptoOperation(options);

    return key;
  } finally {
    clearSensitiveBuffer(ciphertext);

    clearSensitiveBuffer(iv);

    clearSensitiveBuffer(additionalData);
  }
};