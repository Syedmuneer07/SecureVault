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
  } from "./encoding";
  
  import type { WrappedKey } from "./types";
  
  // Generate a temporary extractable vault key.
  // Extractability is needed during initial wrapping.
  export const generateVaultKey = async (
    extractable = true
  ): Promise<CryptoKey> => {
    return crypto.subtle.generateKey(
      {
        name: AES_ALGORITHM,
        length: AES_KEY_LENGTH,
      },
      extractable,
      ["wrapKey", "unwrapKey"]
    );
  };
  
  // Encrypt one cryptographic key using another.
  export const wrapKey = async (
    keyToWrap: CryptoKey,
    wrappingKey: CryptoKey,
    context: string
  ): Promise<WrappedKey> => {
    const iv = randomBytes(IV_BYTES);
  
    const wrapped = await crypto.subtle.wrapKey(
      "raw",
      keyToWrap,
      wrappingKey,
      {
        name: AES_ALGORITHM,
        iv,
        tagLength: AUTH_TAG_LENGTH,
        additionalData: textToBytes(context),
      }
    );
  
    return {
      version: CRYPTO_VERSION,
      algorithm: AES_ALGORITHM,
      ciphertext: bytesToBase64(
        new Uint8Array(wrapped)
      ),
      iv: bytesToBase64(iv),
    };
  };
  
  // Recover an encrypted key.
  export const unwrapKey = async (
    wrappedKey: WrappedKey,
    wrappingKey: CryptoKey,
    context: string,
    usages: KeyUsage[],
    extractable = false
  ): Promise<CryptoKey> => {
    if (
      wrappedKey.version !== CRYPTO_VERSION ||
      wrappedKey.algorithm !== AES_ALGORITHM
    ) {
      throw new Error("Unsupported key format");
    }
  
    const iv = base64ToBytes(wrappedKey.iv);
  
    const ciphertext = base64ToBytes(
      wrappedKey.ciphertext
    );
  
    if (
      iv.byteLength !== IV_BYTES ||
      ciphertext.byteLength !== 48
    ) {
      throw new Error("Invalid wrapped key");
    }
  
    return crypto.subtle.unwrapKey(
      "raw",
      ciphertext,
      wrappingKey,
      {
        name: AES_ALGORITHM,
        iv,
        tagLength: AUTH_TAG_LENGTH,
        additionalData: textToBytes(context),
      },
      {
        name: AES_ALGORITHM,
        length: AES_KEY_LENGTH,
      },
      extractable,
      usages
    );
  };