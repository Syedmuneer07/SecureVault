import {
    describe,
    it,
    expect,
  } from "vitest";
  
  import { randomBytes } from "node:crypto";
  
  import {
    vaultConfigValidator,
  } from "./vault.validator.js";
  
  const createValidConfig = () => ({
    version: 1,
  
    kdf: {
      algorithm: "argon2id",
      salt: randomBytes(16).toString("base64"),
      memorySize: 65536,
      iterations: 3,
      parallelism: 1,
      hashLength: 32,
    },
  
    wrappedVaultKey: {
      version: 1,
      algorithm: "AES-GCM",
      ciphertext: randomBytes(48).toString("base64"),
      iv: randomBytes(12).toString("base64"),
    },
  
    recoveryWrappedVaultKey: {
      version: 1,
      algorithm: "AES-GCM",
      ciphertext: randomBytes(48).toString("base64"),
      iv: randomBytes(12).toString("base64"),
    },
  });
  
  describe("Vault configuration validation", () => {
    it("accepts a correctly structured configuration", () => {
      expect(
        vaultConfigValidator.safeParse(
          createValidConfig()
        ).success
      ).toBe(true);
    });
  
    it("rejects unsupported versions", () => {
      const config = {
        ...createValidConfig(),
        version: 2,
      };
  
      expect(
        vaultConfigValidator.safeParse(config).success
      ).toBe(false);
    });
  
    it("rejects plaintext master passwords", () => {
      const config = {
        ...createValidConfig(),
        masterPassword: "secret-password",
      };
  
      expect(
        vaultConfigValidator.safeParse(config).success
      ).toBe(false);
    });
  
    it("rejects plaintext recovery keys", () => {
      const config = {
        ...createValidConfig(),
        recoveryKey: "secret-recovery-key",
      };
  
      expect(
        vaultConfigValidator.safeParse(config).success
      ).toBe(false);
    });
  
    it("rejects unexpected user IDs", () => {
      const config = {
        ...createValidConfig(),
        userId: "another-user",
      };
  
      expect(
        vaultConfigValidator.safeParse(config).success
      ).toBe(false);
    });
  
    it("rejects excessive Argon2 memory", () => {
      const config = createValidConfig();
  
      config.kdf.memorySize = 999999999;
  
      expect(
        vaultConfigValidator.safeParse(config).success
      ).toBe(false);
    });
  
    it("rejects an invalid salt", () => {
      const config = createValidConfig();
  
      config.kdf.salt = "invalid-salt";
  
      expect(
        vaultConfigValidator.safeParse(config).success
      ).toBe(false);
    });
  
    it("rejects an invalid IV length", () => {
      const config = createValidConfig();
  
      config.wrappedVaultKey.iv =
        randomBytes(8).toString("base64");
  
      expect(
        vaultConfigValidator.safeParse(config).success
      ).toBe(false);
    });
  
    it("rejects an invalid wrapped key length", () => {
      const config = createValidConfig();
  
      config.wrappedVaultKey.ciphertext =
        randomBytes(32).toString("base64");
  
      expect(
        vaultConfigValidator.safeParse(config).success
      ).toBe(false);
    });
  
    it("rejects an unsupported encryption algorithm", () => {
      const config = createValidConfig();
  
      config.wrappedVaultKey.algorithm = "AES-CBC";
  
      expect(
        vaultConfigValidator.safeParse(config).success
      ).toBe(false);
    });
  
    it("rejects noncanonical Base64", () => {
      const config = createValidConfig();
  
      config.kdf.salt = "!!!!!!!!!!!!!!!!!!!!!!!!";
  
      expect(
        vaultConfigValidator.safeParse(config).success
      ).toBe(false);
    });
  
    it("rejects missing recovery configuration", () => {
      const {
        recoveryWrappedVaultKey: _removed,
        ...config
      } = createValidConfig();
  
      expect(
        vaultConfigValidator.safeParse(config).success
      ).toBe(false);
    });
  });