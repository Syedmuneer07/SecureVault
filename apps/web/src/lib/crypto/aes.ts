import {
    AES_ALGORITHM,
    AES_KEY_LENGTH,
    IV_BYTES,
    AUTH_TAG_LENGTH,
    CRYPTO_VERSION,
  } from "./constants";
  
  import {
    randomBytes,
    bytesToBase64,
    base64ToBytes,
    textToBytes,
    bytesToText,
  } from "./encoding";
  
  import type { EncryptedPayload } from "./types";
  
  // Generate an AES-256 encryption key.
  export const generateEncryptionKey = async (
    extractable = false
  ): Promise<CryptoKey> => {
    return crypto.subtle.generateKey(
      {
        name: AES_ALGORITHM,
        length: AES_KEY_LENGTH,
      },
      extractable,
      ["encrypt", "decrypt"]
    );
  };
  
  // Encrypt binary data.
  export const encryptBytes = async (
    data: BufferSource,
    key: CryptoKey,
    context: string
  ) => {
    const iv = randomBytes(IV_BYTES);
  
    const ciphertext = await crypto.subtle.encrypt(
      {
        name: AES_ALGORITHM,
        iv,
        tagLength: AUTH_TAG_LENGTH,
        additionalData: textToBytes(context),
      },
      key,
      data
    );
  
    return {
      ciphertext,
      iv: bytesToBase64(iv),
    };
  };
  
  // Decrypt binary data.
  export const decryptBytes = async (
    ciphertext: BufferSource,
    ivBase64: string,
    key: CryptoKey,
    context: string
  ): Promise<ArrayBuffer> => {
    const iv = base64ToBytes(ivBase64);
  
    if (iv.byteLength !== IV_BYTES) {
      throw new Error("Invalid encryption IV");
    }
  
    return crypto.subtle.decrypt(
      {
        name: AES_ALGORITHM,
        iv,
        tagLength: AUTH_TAG_LENGTH,
        additionalData: textToBytes(context),
      },
      key,
      ciphertext
    );
  };
  
  // Encrypt text.
  export const encryptText = async (
    text: string,
    key: CryptoKey,
    context: string
  ): Promise<EncryptedPayload> => {
    const result = await encryptBytes(
      textToBytes(text),
      key,
      context
    );
  
    return {
      version: CRYPTO_VERSION,
      algorithm: AES_ALGORITHM,
      ciphertext: bytesToBase64(
        new Uint8Array(result.ciphertext)
      ),
      iv: result.iv,
    };
  };
  
  // Decrypt text.
  export const decryptText = async (
    payload: EncryptedPayload,
    key: CryptoKey,
    context: string
  ): Promise<string> => {
    if (
      payload.version !== CRYPTO_VERSION ||
      payload.algorithm !== AES_ALGORITHM
    ) {
      throw new Error("Unsupported encryption format");
    }
  
    const decrypted = await decryptBytes(
      base64ToBytes(payload.ciphertext),
      payload.iv,
      key,
      context
    );
  
    return bytesToText(decrypted);
  };