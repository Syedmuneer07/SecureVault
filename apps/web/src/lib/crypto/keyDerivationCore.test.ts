import {
    describe,
    it,
    expect,
  } from "vitest";
  
  import {
    deriveKeyCore,
    validateKdfConfig,
  } from "./keyDerivationCore";
  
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
    bytesToBase64,
    randomBytes,
  } from "./encoding";
  
  import type {
    KdfConfig,
  } from "./types";
  
  const PASSWORD =
    "SecureVault-Cryptographic-Test-Only";
  
  const CONTEXT =
    "securevault-kdf-test";
  
  describe("Argon2id key derivation", () => {
    it("generates a valid KDF configuration", () => {
      const config = createKdfConfig();
  
      expect(config.algorithm).toBe("argon2id");
  
      expect(config.memorySize).toBe(65536);
  
      expect(config.iterations).toBe(3);
  
      expect(config.hashLength).toBe(32);
    });
  
    it("generates a unique salt for each configuration", () => {
      const first = createKdfConfig();
  
      const second = createKdfConfig();
  
      expect(first.salt).not.toBe(second.salt);
    });
  
    it("rejects excessive memory settings", () => {
      const config = {
        ...createKdfConfig(),
        memorySize: 999999999,
      };
  
      expect(() =>
        validateKdfConfig(config)
      ).toThrow();
    });
  
    it("rejects an invalid salt length", () => {
      const config = {
        ...createKdfConfig(),
        salt: bytesToBase64(randomBytes(8)),
      };
  
      expect(() =>
        validateKdfConfig(config)
      ).toThrow();
    });
  
    it("rejects unsupported algorithms", () => {
      const config = {
        ...createKdfConfig(),
        algorithm: "unsupported",
      } as unknown as KdfConfig;
  
      expect(() =>
        validateKdfConfig(config)
      ).toThrow();
    });
  
    it("rejects empty passwords", async () => {
      await expect(
        deriveKeyCore("", createKdfConfig())
      ).rejects.toThrow();
    });
  
    it("returns a non-extractable AES-256 key", async () => {
      const key = await deriveKeyCore(
        PASSWORD,
        createKdfConfig()
      );
  
      expect(key.extractable).toBe(false);
  
      expect(key.type).toBe("secret");
  
      expect(key.algorithm.name).toBe("AES-GCM");
  
      expect(
        (key.algorithm as AesKeyAlgorithm).length
      ).toBe(256);
  
      expect(key.usages).toContain("wrapKey");
  
      expect(key.usages).toContain("unwrapKey");
    });
  
    it("prevents exporting the derived key", async () => {
      const key = await deriveKeyCore(
        PASSWORD,
        createKdfConfig()
      );
  
      await expect(
        crypto.subtle.exportKey("raw", key)
      ).rejects.toThrow();
    });
  
    it("derives compatible keys using the same password and salt", async () => {
      const config = createKdfConfig();
  
      const first = await deriveKeyCore(
        PASSWORD,
        config
      );
  
      const second = await deriveKeyCore(
        PASSWORD,
        config
      );
  
      const vaultKey = await generateVaultKey();
  
      const wrapped = await wrapKey(
        vaultKey,
        first,
        CONTEXT
      );
  
      const unwrapped = await unwrapKey(
        wrapped,
        second,
        CONTEXT,
        ["wrapKey", "unwrapKey"]
      );
  
      expect(unwrapped.extractable).toBe(false);
    });
  
    it("rejects an incorrect password during unwrapping", async () => {
      const config = createKdfConfig();
  
      const correctKey = await deriveKeyCore(
        PASSWORD,
        config
      );
  
      const wrongKey = await deriveKeyCore(
        "Incorrect-Test-Password",
        config
      );
  
      const vaultKey = await generateVaultKey();
  
      const wrapped = await wrapKey(
        vaultKey,
        correctKey,
        CONTEXT
      );
  
      await expect(
        unwrapKey(
          wrapped,
          wrongKey,
          CONTEXT,
          ["wrapKey", "unwrapKey"]
        )
      ).rejects.toThrow();
    });
  
    it("rejects an already cancelled derivation", async () => {
      const controller = new AbortController();
  
      controller.abort();
  
      await expect(
        deriveKeyFromPassword(
          PASSWORD,
          createKdfConfig(),
          controller.signal
        )
      ).rejects.toMatchObject({
        name: "AbortError",
      });
    });
  });