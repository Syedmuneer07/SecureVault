import {
  describe,
  it,
  expect,
  beforeEach,
  vi,
} from "vitest";

import {
  checkCryptoOperation,
  clearSensitiveBuffer,
  isCryptoCancellationError,
} from "./cancellation";

import {
  generateEncryptionKey,
  encryptBytes,
  decryptBytes,
  encryptText,
  decryptText,
} from "./aes";

import {
  generateVaultKey,
  wrapKey,
  unwrapKey,
} from "./keyManagement";

import {
  encryptFile,
  decryptFile,
} from "./fileEncryption";

import {
  textToBytes,
  bytesToText,
} from "./encoding";

import {
  createVaultSession,
  invalidateVaultSession,
  createVaultSessionLease,
  VaultSessionExpiredError,
} from "../security/vaultSession";

import type {
  EncryptedFile,
} from "./types";

describe("SecureVault cryptographic cancellation", () => {
  const UID = "cancellation-test-user";

  const DOCUMENT_ID = "cancellation-test-document";

  const CONTEXT = "securevault-cancellation-test";

  const TEST_TEXT = "Temporary cryptographic test data";

  let vaultKey: CryptoKey;

  let encryptionKey: CryptoKey;

  let file: File;

  beforeEach(async () => {
    vaultKey = await generateVaultKey(false);

    encryptionKey =
      await generateEncryptionKey(true);

    file = new File(
      [TEST_TEXT],
      "test.txt",
      {
        type: "text/plain",
      }
    );
  });

  it("allows an active operation", () => {
    const controller = new AbortController();

    expect(() =>
      checkCryptoOperation({
        signal: controller.signal,
      })
    ).not.toThrow();
  });

  it("rejects an already aborted operation", () => {
    const controller = new AbortController();

    controller.abort();

    expect(() =>
      checkCryptoOperation({
        signal: controller.signal,
      })
    ).toThrow();
  });

  it("executes the session validation callback", () => {
    const assertValid = vi.fn();

    checkCryptoOperation({
      assertValid,
    });

    expect(assertValid).toHaveBeenCalledOnce();
  });

  it("rejects an expired session", () => {
    expect(() =>
      checkCryptoOperation({
        assertValid: () => {
          throw new VaultSessionExpiredError();
        },
      })
    ).toThrow(VaultSessionExpiredError);
  });

  it("detects cancellation during session validation", () => {
    const controller = new AbortController();

    expect(() =>
      checkCryptoOperation({
        signal: controller.signal,

        assertValid: () => {
          controller.abort();
        },
      })
    ).toThrow();
  });

  it("clears a sensitive ArrayBuffer", () => {
    const bytes = new Uint8Array([
      10, 20, 30, 40,
    ]);

    clearSensitiveBuffer(bytes.buffer);

    expect(Array.from(bytes)).toEqual([
      0, 0, 0, 0,
    ]);
  });

  it("clears a sensitive Uint8Array", () => {
    const bytes = new Uint8Array([
      1, 2, 3,
    ]);

    clearSensitiveBuffer(bytes);

    expect(Array.from(bytes)).toEqual([
      0, 0, 0,
    ]);
  });

  it("handles missing buffers safely", () => {
    expect(() =>
      clearSensitiveBuffer(null)
    ).not.toThrow();

    expect(() =>
      clearSensitiveBuffer(undefined)
    ).not.toThrow();
  });

  it("identifies cancellation errors", () => {
    expect(
      isCryptoCancellationError(
        new DOMException(
          "Cancelled",
          "AbortError"
        )
      )
    ).toBe(true);

    expect(
      isCryptoCancellationError(
        new VaultSessionExpiredError()
      )
    ).toBe(true);

    expect(
      isCryptoCancellationError(
        new Error("Unexpected failure")
      )
    ).toBe(false);
  });

  it("rejects cancelled key generation", async () => {
    const controller = new AbortController();

    controller.abort();

    await expect(
      generateEncryptionKey(
        false,
        {
          signal: controller.signal,
        }
      )
    ).rejects.toMatchObject({
      name: "AbortError",
    });
  });

  it("rejects cancelled binary encryption", async () => {
    const controller = new AbortController();

    controller.abort();

    await expect(
      encryptBytes(
        textToBytes(TEST_TEXT),
        encryptionKey,
        CONTEXT,
        {
          signal: controller.signal,
        }
      )
    ).rejects.toMatchObject({
      name: "AbortError",
    });
  });

  it("rejects cancelled binary decryption", async () => {
    const encrypted = await encryptBytes(
      textToBytes(TEST_TEXT),
      encryptionKey,
      CONTEXT
    );

    const controller = new AbortController();

    controller.abort();

    await expect(
      decryptBytes(
        encrypted.ciphertext,
        encryptionKey,
        encrypted.iv,
        CONTEXT,
        {
          signal: controller.signal,
        }
      )
    ).rejects.toMatchObject({
      name: "AbortError",
    });
  });

  it("rejects cancelled text encryption", async () => {
    const controller = new AbortController();

    controller.abort();

    await expect(
      encryptText(
        TEST_TEXT,
        encryptionKey,
        CONTEXT,
        {
          signal: controller.signal,
        }
      )
    ).rejects.toMatchObject({
      name: "AbortError",
    });
  });

  it("rejects cancelled text decryption", async () => {
    const encrypted = await encryptText(
      TEST_TEXT,
      encryptionKey,
      CONTEXT
    );

    const controller = new AbortController();

    controller.abort();

    await expect(
      decryptText(
        encrypted,
        encryptionKey,
        CONTEXT,
        {
          signal: controller.signal,
        }
      )
    ).rejects.toMatchObject({
      name: "AbortError",
    });
  });

  it("rejects cancelled key wrapping", async () => {
    const controller = new AbortController();

    controller.abort();

    await expect(
      wrapKey(
        encryptionKey,
        vaultKey,
        CONTEXT,
        {
          signal: controller.signal,
        }
      )
    ).rejects.toMatchObject({
      name: "AbortError",
    });
  });

  it("rejects cancelled key unwrapping", async () => {
    const wrapped = await wrapKey(
      encryptionKey,
      vaultKey,
      CONTEXT
    );

    const controller = new AbortController();

    controller.abort();

    await expect(
      unwrapKey(
        wrapped,
        vaultKey,
        CONTEXT,
        ["decrypt"],
        false,
        {
          signal: controller.signal,
        }
      )
    ).rejects.toMatchObject({
      name: "AbortError",
    });
  });

  it("rejects file encryption before it starts", async () => {
    const controller = new AbortController();

    controller.abort();

    await expect(
      encryptFile(
        file,
        vaultKey,
        UID,
        DOCUMENT_ID,
        {
          signal: controller.signal,
        }
      )
    ).rejects.toMatchObject({
      name: "AbortError",
    });
  });

  it("rejects file decryption before it starts", async () => {
    const encrypted = await encryptFile(
      file,
      vaultKey,
      UID,
      DOCUMENT_ID
    );

    const controller = new AbortController();

    controller.abort();

    await expect(
      decryptFile(
        encrypted,
        vaultKey,
        UID,
        DOCUMENT_ID,
        {
          signal: controller.signal,
        }
      )
    ).rejects.toMatchObject({
      name: "AbortError",
    });
  });

  it("rejects encryption when cancelled during file reading", async () => {
    const controller = new AbortController();

    const plaintext = await file.arrayBuffer();

    const readSpy = vi
      .spyOn(file, "arrayBuffer")
      .mockImplementationOnce(async () => {
        controller.abort();

        return plaintext;
      });

    try {
      await expect(
        encryptFile(
          file,
          vaultKey,
          UID,
          DOCUMENT_ID,
          {
            signal: controller.signal,
          }
        )
      ).rejects.toMatchObject({
        name: "AbortError",
      });

      // The temporary plaintext must be cleared.
      expect(
        new Uint8Array(plaintext).every(
          (byte) => byte === 0
        )
      ).toBe(true);
    } finally {
      readSpy.mockRestore();
    }
  });

  it("clears plaintext when cancellation occurs during decryption", async () => {
    const encrypted = await encryptBytes(
      textToBytes(TEST_TEXT),
      encryptionKey,
      CONTEXT
    );

    const controller = new AbortController();

    const plaintext = textToBytes(TEST_TEXT);

    const decryptSpy = vi
      .spyOn(crypto.subtle, "decrypt")
      .mockImplementationOnce(async () => {
        controller.abort();

        return plaintext.buffer;
      });

    try {
      await expect(
        decryptBytes(
          encrypted.ciphertext,
          encryptionKey,
          encrypted.iv,
          CONTEXT,
          {
            signal: controller.signal,
          }
        )
      ).rejects.toMatchObject({
        name: "AbortError",
      });

      expect(
        plaintext.every(
          (byte) => byte === 0
        )
      ).toBe(true);
    } finally {
      decryptSpy.mockRestore();
    }
  });

  it("rejects encryption results after session invalidation", async () => {
    const session = createVaultSession(
      UID,
      1
    );

    const lease = createVaultSessionLease({
      session,

      validateSession: () => true,

      resolveKey: () => vaultKey,
    });

    const originalEncrypt =
      crypto.subtle.encrypt.bind(
        crypto.subtle
      );

    const encryptSpy = vi
      .spyOn(crypto.subtle, "encrypt")
      .mockImplementationOnce(
        async (...args) => {
          const result =
            await originalEncrypt(...args);

          invalidateVaultSession(session);

          return result;
        }
      );

    try {
      await expect(
        encryptFile(
          file,
          lease.getKey(),
          lease.uid,
          DOCUMENT_ID,
          {
            signal: lease.signal,

            assertValid: lease.assertValid,
          }
        )
      ).rejects.toMatchObject({
        name: "AbortError",
      });

      expect(lease.isValid()).toBe(false);
    } finally {
      encryptSpy.mockRestore();
    }
  });

  it("successfully encrypts and decrypts with an active lease", async () => {
    const session = createVaultSession(
      UID,
      1
    );

    const lease = createVaultSessionLease({
      session,

      validateSession: () => true,

      resolveKey: () => vaultKey,
    });

    const options = {
      signal: lease.signal,

      assertValid: lease.assertValid,
    };

    const encrypted = await encryptFile(
      file,
      lease.getKey(),
      lease.uid,
      DOCUMENT_ID,
      options
    );

    const decrypted = await decryptFile(
      encrypted,
      lease.getKey(),
      lease.uid,
      DOCUMENT_ID,
      options
    );

    try {
      expect(
        bytesToText(
          new Uint8Array(decrypted)
        )
      ).toBe(TEST_TEXT);
    } finally {
      clearSensitiveBuffer(decrypted);

      invalidateVaultSession(session);
    }
  });

  it("preserves compatibility without cancellation options", async () => {
    const encrypted: EncryptedFile =
      await encryptFile(
        file,
        vaultKey,
        UID,
        DOCUMENT_ID
      );

    const decrypted = await decryptFile(
      encrypted,
      vaultKey,
      UID,
      DOCUMENT_ID
    );

    try {
      expect(
        bytesToText(
          new Uint8Array(decrypted)
        )
      ).toBe(TEST_TEXT);
    } finally {
      clearSensitiveBuffer(decrypted);
    }
  });

  it("does not clear caller-owned ciphertext during cancelled decryption", async () => {
    const encrypted = await encryptFile(
      file,
      vaultKey,
      UID,
      DOCUMENT_ID
    );

    const originalCiphertext =
      new Uint8Array(
        encrypted.ciphertext
      ).slice();

    const controller = new AbortController();

    controller.abort();

    await expect(
      decryptFile(
        encrypted,
        vaultKey,
        UID,
        DOCUMENT_ID,
        {
          signal: controller.signal,
        }
      )
    ).rejects.toMatchObject({
      name: "AbortError",
    });

    expect(
      new Uint8Array(encrypted.ciphertext)
    ).toEqual(originalCiphertext);
  });
});