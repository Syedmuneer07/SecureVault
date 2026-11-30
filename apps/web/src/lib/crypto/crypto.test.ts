import {
    describe,
    it,
    expect,
    beforeAll,
  } from "vitest";
  
  import {
    createVault,
    unlockVault,
    unlockWithRecoveryKey,
  } from "./vaultCrypto";
  
  import {
    encryptFile,
    decryptFile,
  } from "./fileEncryption";
  
  import {
    generateEncryptionKey,
    encryptText,
    decryptText,
  } from "./aes";
  
  import {
    bytesToText,
  } from "./encoding";
  
  import type {
    VaultSetupResult,
  } from "./types";
  
  const UID = "test-firebase-user";
  
  const PASSWORD =
    "SecureVault-Test-Master-Password-2026";
  
  const DOCUMENT_ID = "test-document-001";
  
  let vault: VaultSetupResult;
  
  beforeAll(async () => {
    vault = await createVault(PASSWORD, UID);
  }, 30000);
  
  describe("SecureVault cryptography", () => {
    it("creates a vault configuration", () => {
      expect(vault.config.version).toBe(1);
  
      expect(
        vault.config.wrappedVaultKey.ciphertext
      ).toBeTruthy();
  
      expect(
        vault.config.recoveryWrappedVaultKey.ciphertext
      ).toBeTruthy();
  
      expect(vault.recoveryKey).toBeTruthy();
    });
  
    it("keeps the active vault key non-extractable", async () => {
      expect(vault.vaultKey.extractable).toBe(false);
  
      await expect(
        crypto.subtle.exportKey("raw", vault.vaultKey)
      ).rejects.toThrow();
    });
  
    it("does not include secrets in vault config", () => {
      const serialized = JSON.stringify(vault.config);
  
      expect(serialized).not.toContain(PASSWORD);
  
      expect(serialized).not.toContain(
        vault.recoveryKey
      );
    });
  
    it("encrypts and decrypts text", async () => {
      const key = await generateEncryptionKey();
  
      const text = "My private information";
  
      const encrypted = await encryptText(
        text,
        key,
        "test-text"
      );
  
      expect(encrypted.ciphertext).not.toBe(text);
  
      const decrypted = await decryptText(
        encrypted,
        key,
        "test-text"
      );
  
      expect(decrypted).toBe(text);
    });
  
    it("generates different IVs", async () => {
      const key = await generateEncryptionKey();
  
      const first = await encryptText(
        "same data",
        key,
        "test-iv"
      );
  
      const second = await encryptText(
        "same data",
        key,
        "test-iv"
      );
  
      expect(first.iv).not.toBe(second.iv);
  
      expect(first.ciphertext).not.toBe(
        second.ciphertext
      );
    });
  
    it("unlocks with the correct password", async () => {
      const key = await unlockVault(
        PASSWORD,
        vault.config,
        UID
      );
  
      expect(key).toBeTruthy();
  
      expect(key.extractable).toBe(false);
    }, 30000);
  
    it("rejects an incorrect master password", async () => {
      await expect(
        unlockVault(
          "incorrect-password",
          vault.config,
          UID
        )
      ).rejects.toThrow();
    }, 30000);
  
    it("rejects another user's UID", async () => {
      await expect(
        unlockVault(
          PASSWORD,
          vault.config,
          "another-user"
        )
      ).rejects.toThrow();
    }, 30000);
  
    it("encrypts and decrypts a document", async () => {
      const content = "SecureVault document test";
  
      const file = new File(
        [content],
        "test.pdf",
        { type: "application/pdf" }
      );
  
      const encrypted = await encryptFile(
        file,
        vault.vaultKey,
        UID,
        DOCUMENT_ID
      );
  
      expect(encrypted.encryptedSize).toBe(
        file.size + 16
      );
  
      const decrypted = await decryptFile(
        encrypted,
        vault.vaultKey,
        UID,
        DOCUMENT_ID
      );
  
      expect(bytesToText(decrypted)).toBe(content);
    });
  
    it("rejects modified ciphertext", async () => {
      const file = new File(
        ["private document"],
        "test.pdf"
      );
  
      const encrypted = await encryptFile(
        file,
        vault.vaultKey,
        UID,
        DOCUMENT_ID
      );
  
      const bytes = new Uint8Array(
        encrypted.ciphertext
      );
  
      // Deliberately modify the encrypted data.
      bytes[0] ^= 1;
  
      await expect(
        decryptFile(
          encrypted,
          vault.vaultKey,
          UID,
          DOCUMENT_ID
        )
      ).rejects.toThrow();
    });
  
    it("rejects a different document ID", async () => {
      const file = new File(
        ["private document"],
        "test.pdf"
      );
  
      const encrypted = await encryptFile(
        file,
        vault.vaultKey,
        UID,
        DOCUMENT_ID
      );
  
      await expect(
        decryptFile(
          encrypted,
          vault.vaultKey,
          UID,
          "another-document"
        )
      ).rejects.toThrow();
    });
  
    it("recovers and decrypts an existing document", async () => {
      const file = new File(
        ["recovery test"],
        "test.pdf"
      );
  
      const encrypted = await encryptFile(
        file,
        vault.vaultKey,
        UID,
        DOCUMENT_ID
      );
  
      const recoveredKey =
        await unlockWithRecoveryKey(
          vault.recoveryKey,
          vault.config,
          UID
        );
  
      const decrypted = await decryptFile(
        encrypted,
        recoveredKey,
        UID,
        DOCUMENT_ID
      );
  
      expect(bytesToText(decrypted)).toBe(
        "recovery test"
      );
    });
  
    it("rejects an incorrect recovery key", async () => {
      const incorrectKey = btoa(
        String.fromCharCode(...new Uint8Array(32))
      );
  
      await expect(
        unlockWithRecoveryKey(
          incorrectKey,
          vault.config,
          UID
        )
      ).rejects.toThrow();
    });
  
    it("rejects unsupported KDF parameters", async () => {
      const invalidConfig = {
        ...vault.config,
        kdf: {
          ...vault.config.kdf,
          memorySize: 999999999,
        },
      };
  
      await expect(
        unlockVault(
          PASSWORD,
          invalidConfig,
          UID
        )
      ).rejects.toThrow(
        "Unsupported KDF configuration"
      );
    });
  });