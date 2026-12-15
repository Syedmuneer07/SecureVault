import {
    createKdfConfig,
    deriveKeyFromPassword,
  } from "./keyDerivation";
  
  import {
    generateVaultKey,
    wrapKey,
    unwrapKey,
  } from "./keyManagement";
  
  import {
    randomBytes,
    bytesToBase64,
    base64ToBytes,
  } from "./encoding";
  
  import {
    KEY_BYTES,
    AES_ALGORITHM,
    CRYPTO_VERSION,
  } from "./constants";
  
  import type {
    VaultConfig,
    VaultSetupResult,
  } from "./types";
  
  const passwordContext = (uid: string) =>
    JSON.stringify(["securevault", 1, "password-wrap", uid]);
  
  const recoveryContext = (uid: string) =>
    JSON.stringify(["securevault", 1, "recovery-wrap", uid]);
  
  const importRecoveryKey = async (
    bytes: Uint8Array<ArrayBuffer>
  ): Promise<CryptoKey> => {
    if (bytes.byteLength !== KEY_BYTES) {
      throw new Error("Invalid recovery key");
    }
  
    return crypto.subtle.importKey(
      "raw",
      bytes,
      { name: AES_ALGORITHM },
      false,
      ["wrapKey", "unwrapKey"]
    );
  };
  
  // Create a new vault.
  export const createVault = async (
    masterPassword: string,
    uid: string,
    signal?: AbortSignal
  ): Promise<VaultSetupResult> => {
    if (masterPassword.length < 16) {
      throw new Error(
        "Master password must contain at least 16 characters"
      );
    }
  
    signal?.throwIfAborted();
    const kdf = createKdfConfig();
  
    const kek = await deriveKeyFromPassword(
      masterPassword,
      kdf,
      signal
    );
    
    signal?.throwIfAborted();
  
    const temporaryVaultKey = await generateVaultKey();
    signal?.throwIfAborted();
  
    const wrappedVaultKey = await wrapKey(
      temporaryVaultKey,
      kek,
      passwordContext(uid)
    );
    signal?.throwIfAborted();
  
    const recoveryBytes = randomBytes(KEY_BYTES);
  
    try {
      const recoveryCryptoKey = await importRecoveryKey(
        recoveryBytes
      );
      signal?.throwIfAborted();
  
      const recoveryWrappedVaultKey = await wrapKey(
        temporaryVaultKey,
        recoveryCryptoKey,
        recoveryContext(uid)
      );
      signal?.throwIfAborted();
  
      const config: VaultConfig = {
        version: CRYPTO_VERSION,
        kdf,
        wrappedVaultKey,
        recoveryWrappedVaultKey,
      };
  
      // Use a non-extractable vault key while unlocked.
      const vaultKey = await unwrapKey(
        wrappedVaultKey,
        kek,
        passwordContext(uid),
        ["wrapKey", "unwrapKey"]
      );
      signal?.throwIfAborted();
  
      return {
        vaultKey,
        config,
        recoveryKey: bytesToBase64(recoveryBytes),
      };
    } finally {
      recoveryBytes.fill(0);
    }
  };
  
  // Unlock an existing vault.
  export const unlockVault = async (
    masterPassword: string,
    config: VaultConfig,
    uid: string,
    signal?: AbortSignal
  ): Promise<CryptoKey> => {
    if (config.version !== CRYPTO_VERSION) {
      throw new Error(
        "Unsupported vault version"
      );
    }
  
    signal?.throwIfAborted();
  
    const kek = await deriveKeyFromPassword(
      masterPassword,
      config.kdf,
      signal
    );
  
    signal?.throwIfAborted();
  
    const vaultKey = await unwrapKey(
      config.wrappedVaultKey,
      kek,
      passwordContext(uid),
      ["wrapKey", "unwrapKey"]
    );
  
    signal?.throwIfAborted();
  
    return vaultKey;
  };
  
  // Recover access using the recovery key.
  export const unlockWithRecoveryKey = async (
    recoveryKey: string,
    config: VaultConfig,
    uid: string,
    signal?: AbortSignal
  ): Promise<CryptoKey> => {
    if (config.version !== CRYPTO_VERSION) {
      throw new Error(
        "Unsupported vault version"
      );
    }
  
    signal?.throwIfAborted();
  
    const recoveryBytes = base64ToBytes(
      recoveryKey.trim()
    );
  
    try {
      const key = await importRecoveryKey(
        recoveryBytes
      );
  
      signal?.throwIfAborted();
  
      const vaultKey = await unwrapKey(
        config.recoveryWrappedVaultKey,
        key,
        recoveryContext(uid),
        ["wrapKey", "unwrapKey"]
      );
  
      signal?.throwIfAborted();
  
      return vaultKey;
    } finally {
      recoveryBytes.fill(0);
    }
  };