import {
  AES_ALGORITHM,
  AES_KEY_LENGTH,
  IV_BYTES,
  AUTH_TAG_LENGTH,
  CRYPTO_VERSION,
} from "./constants";

import {
  randomBytes,
  textToBytes,
  bytesToText,
  bytesToBase64,
  base64ToBytes,
} from "./encoding";

import type {
  EncryptedPayload,
} from "./types";

import {
  checkCryptoOperation,
  clearSensitiveBuffer,
} from "./cancellation";

import type {
  CryptoOperationOptions,
} from "./cancellation";

// Generate an AES-256 encryption key.
export const generateEncryptionKey = async (
  extractable = false,
  options?: CryptoOperationOptions
): Promise<CryptoKey> => {
  checkCryptoOperation(options);

  const key = await crypto.subtle.generateKey(
    {
      name: AES_ALGORITHM,
      length: AES_KEY_LENGTH,
    },
    extractable,
    ["encrypt", "decrypt"]
  );

  checkCryptoOperation(options);

  return key;
};

// Encrypt binary data using AES-256-GCM.
export const encryptBytes = async (
  data: BufferSource,
  key: CryptoKey,
  context: string,
  options?: CryptoOperationOptions
): Promise<{
  ciphertext: ArrayBuffer;
  iv: string;
}> => {
  checkCryptoOperation(options);

  const iv = randomBytes(IV_BYTES);

  const additionalData = textToBytes(context);

  let ciphertext: ArrayBuffer | null = null;

  try {
    checkCryptoOperation(options);

    ciphertext = await crypto.subtle.encrypt(
      {
        name: AES_ALGORITHM,
        iv,
        additionalData,
        tagLength: AUTH_TAG_LENGTH,
      },
      key,
      data
    );

    // Reject results if the session ended
    // while Web Crypto was running.
    checkCryptoOperation(options);

    return {
      ciphertext,
      iv: bytesToBase64(iv),
    };
  } catch (error) {
    clearSensitiveBuffer(ciphertext);

    throw error;
  } finally {
    clearSensitiveBuffer(iv);

    clearSensitiveBuffer(additionalData);
  }
};

// Decrypt binary data using AES-256-GCM.
export const decryptBytes = async (
  ciphertext: BufferSource,
  key: CryptoKey,
  ivBase64: string,
  context: string,
  options?: CryptoOperationOptions
): Promise<ArrayBuffer> => {
  checkCryptoOperation(options);

  const iv = base64ToBytes(ivBase64);

  if (iv.byteLength !== IV_BYTES) {
    throw new Error("Invalid encryption IV.");
  }

  const additionalData = textToBytes(context);

  let plaintext: ArrayBuffer | null = null;

  try {
    checkCryptoOperation(options);

    plaintext = await crypto.subtle.decrypt(
      {
        name: AES_ALGORITHM,
        iv,
        additionalData,
        tagLength: AUTH_TAG_LENGTH,
      },
      key,
      ciphertext
    );

    // Never return plaintext from an expired session.
    checkCryptoOperation(options);

    return plaintext;
  } catch (error) {
    // If cancellation occurred during decryption,
    // clear the generated plaintext before throwing.
    clearSensitiveBuffer(plaintext);

    throw error;
  } finally {
    clearSensitiveBuffer(iv);

    clearSensitiveBuffer(additionalData);
  }
};

// Encrypt text.
export const encryptText = async (
  text: string,
  key: CryptoKey,
  context: string,
  options?: CryptoOperationOptions
): Promise<EncryptedPayload> => {
  checkCryptoOperation(options);

  const plaintext = textToBytes(text);

  let ciphertext: ArrayBuffer | null = null;

  try {
    const encrypted = await encryptBytes(
      plaintext,
      key,
      context,
      options
    );

    ciphertext = encrypted.ciphertext;

    checkCryptoOperation(options);

    return {
      version: CRYPTO_VERSION,
      algorithm: AES_ALGORITHM,
      ciphertext: bytesToBase64(
        new Uint8Array(ciphertext)
      ),
      iv: encrypted.iv,
    };
  } finally {
    clearSensitiveBuffer(plaintext);

    // The returned ciphertext is a Base64 string.
    // The temporary binary copy is no longer needed.
    clearSensitiveBuffer(ciphertext);
  }
};

// Decrypt text.
export const decryptText = async (
  payload: EncryptedPayload,
  key: CryptoKey,
  context: string,
  options?: CryptoOperationOptions
): Promise<string> => {
  checkCryptoOperation(options);

  if (
    payload.version !== CRYPTO_VERSION ||
    payload.algorithm !== AES_ALGORITHM
  ) {
    throw new Error(
      "Unsupported encrypted payload."
    );
  }

  const ciphertext = base64ToBytes(
    payload.ciphertext
  );

  let plaintext: ArrayBuffer | null = null;

  try {
    plaintext = await decryptBytes(
      ciphertext,
      key,
      payload.iv,
      context,
      options
    );

    checkCryptoOperation(options);

    const text = bytesToText(
      new Uint8Array(plaintext)
    );

    checkCryptoOperation(options);

    return text;
  } finally {
    clearSensitiveBuffer(plaintext);

    clearSensitiveBuffer(ciphertext);
  }
};