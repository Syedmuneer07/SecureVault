export interface EncryptedPayload {
    version: 1;
    algorithm: "AES-GCM";
    ciphertext: string;
    iv: string;
  }
  
  export interface WrappedKey {
    version: 1;
    algorithm: "AES-GCM";
    ciphertext: string;
    iv: string;
  }
  
  export interface KdfConfig {
    algorithm: "argon2id";
    salt: string;
    memorySize: number;
    iterations: number;
    parallelism: number;
    hashLength: number;
  }
  
  export interface VaultConfig {
    version: 1;
    kdf: KdfConfig;
    wrappedVaultKey: WrappedKey;
    recoveryWrappedVaultKey: WrappedKey;
  }
  
  export interface EncryptedFile {
    version: 1;
    algorithm: "AES-GCM";
    ciphertext: ArrayBuffer;
    iv: string;
    wrappedFileKey: WrappedKey;
    plaintextSize: number;
    encryptedSize: number;
  }
  
  export interface VaultSetupResult {
    vaultKey: CryptoKey;
    config: VaultConfig;
    recoveryKey: string;
  }