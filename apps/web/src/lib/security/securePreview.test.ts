import {
  describe,
  it,
  expect,
  beforeEach,
  afterEach,
  vi,
} from "vitest";

import {
  createVaultSession,
  createVaultSessionLease,
  invalidateVaultSession,
} from "./vaultSession";

import {
  SensitiveResourceManager,
} from "./sensitiveResourceManager";

import {
  createSecurePreview,
  isSupportedPreviewType,
  matchesPreviewSignature,
} from "./securePreview";

import type {
  VaultSession,
} from "./vaultSession";

describe("Secure preview", () => {
  let session: VaultSession;

  let manager: SensitiveResourceManager;

  const createPdfBuffer = (): ArrayBuffer => {
    return new TextEncoder()
      .encode("%PDF-1.7 test document")
      .buffer;
  };

  const createJpegBuffer = (): ArrayBuffer => {
    return new Uint8Array([
      0xff, 0xd8, 0xff, 0xe0,
      0x00, 0x10,
    ]).buffer;
  };

  const createPngBuffer = (): ArrayBuffer => {
    return new Uint8Array([
      0x89, 0x50, 0x4e, 0x47,
      0x0d, 0x0a, 0x1a, 0x0a,
      0x01, 0x02, 0x03,
    ]).buffer;
  };

  const isCleared = (
    buffer: ArrayBuffer
  ): boolean => {
    return new Uint8Array(buffer).every(
      (byte) => byte === 0
    );
  };

  beforeEach(async () => {
    session = createVaultSession(
      "preview-user",
      1
    );

    const key =
      await crypto.subtle.generateKey(
        {
          name: "AES-GCM",

          length: 256,
        },
        false,
        ["wrapKey", "unwrapKey"]
      );

    const lease =
      createVaultSessionLease({
        session,

        validateSession: () => true,

        resolveKey: () => key,
      });

    manager =
      new SensitiveResourceManager(lease);
  });

  afterEach(() => {
    manager.disposeAll();

    invalidateVaultSession(session);

    vi.restoreAllMocks();
  });

  it("supports PDF previews", () => {
    expect(
      isSupportedPreviewType(
        "application/pdf"
      )
    ).toBe(true);
  });

  it("supports JPEG previews", () => {
    expect(
      isSupportedPreviewType("image/jpeg")
    ).toBe(true);
  });

  it("supports PNG previews", () => {
    expect(
      isSupportedPreviewType("image/png")
    ).toBe(true);
  });

  it("rejects HTML previews", () => {
    expect(
      isSupportedPreviewType("text/html")
    ).toBe(false);
  });

  it("rejects SVG previews", () => {
    expect(
      isSupportedPreviewType(
        "image/svg+xml"
      )
    ).toBe(false);
  });

  it("validates PDF signatures", () => {
    expect(
      matchesPreviewSignature(
        createPdfBuffer(),
        "application/pdf"
      )
    ).toBe(true);
  });

  it("validates JPEG signatures", () => {
    expect(
      matchesPreviewSignature(
        createJpegBuffer(),
        "image/jpeg"
      )
    ).toBe(true);
  });

  it("validates PNG signatures", () => {
    expect(
      matchesPreviewSignature(
        createPngBuffer(),
        "image/png"
      )
    ).toBe(true);
  });

  it("rejects mismatched file signatures", () => {
    expect(
      matchesPreviewSignature(
        createPdfBuffer(),
        "image/png"
      )
    ).toBe(false);
  });

  it("creates a secure PDF preview", () => {
    const buffer = createPdfBuffer();

    const size = buffer.byteLength;

    const preview = createSecurePreview(
      buffer,
      "application/pdf",
      manager
    );

    expect(preview.mimeType).toBe(
      "application/pdf"
    );

    expect(preview.size).toBe(size);

    expect(preview.url.startsWith("blob:"))
      .toBe(true);
  });

  it("creates a secure JPEG preview", () => {
    const preview = createSecurePreview(
      createJpegBuffer(),
      "image/jpeg",
      manager
    );

    expect(preview.mimeType)
      .toBe("image/jpeg");
  });

  it("creates a secure PNG preview", () => {
    const preview = createSecurePreview(
      createPngBuffer(),
      "image/png",
      manager
    );

    expect(preview.mimeType)
      .toBe("image/png");
  });

  it("clears original plaintext immediately", () => {
    const buffer = createPdfBuffer();

    createSecurePreview(
      buffer,
      "application/pdf",
      manager
    );

    expect(isCleared(buffer)).toBe(true);
  });

  it("clears plaintext after unsupported MIME type", () => {
    const buffer = createPdfBuffer();

    expect(() =>
      createSecurePreview(
        buffer,
        "text/html",
        manager
      )
    ).toThrow();

    expect(isCleared(buffer)).toBe(true);
  });

  it("clears plaintext after signature mismatch", () => {
    const buffer = createPdfBuffer();

    expect(() =>
      createSecurePreview(
        buffer,
        "image/png",
        manager
      )
    ).toThrow();

    expect(isCleared(buffer)).toBe(true);
  });

  it("rejects empty documents", () => {
    expect(() =>
      createSecurePreview(
        new ArrayBuffer(0),
        "application/pdf",
        manager
      )
    ).toThrow();
  });

  it("revokes preview URL on explicit disposal", () => {
    const revokeSpy = vi.spyOn(
      URL,
      "revokeObjectURL"
    );

    const preview = createSecurePreview(
      createPdfBuffer(),
      "application/pdf",
      manager
    );

    preview.dispose();

    expect(revokeSpy)
      .toHaveBeenCalledWith(preview.url);

    expect(preview.isDisposed()).toBe(true);
  });

  it("revokes preview URL on session abort", () => {
    const preview = createSecurePreview(
      createPdfBuffer(),
      "application/pdf",
      manager
    );

    invalidateVaultSession(session);

    expect(preview.isDisposed()).toBe(true);
  });

  it("rejects previews after session expiration", () => {
    const buffer = createPdfBuffer();

    invalidateVaultSession(session);

    expect(() =>
      createSecurePreview(
        buffer,
        "application/pdf",
        manager
      )
    ).toThrow();

    expect(isCleared(buffer)).toBe(true);
  });

  it("retains Blob contents after original buffer cleanup", async () => {
    const buffer = createPdfBuffer();

    const expected =
      new Uint8Array(buffer).slice();

    const preview = createSecurePreview(
      buffer,
      "application/pdf",
      manager
    );

    expect(isCleared(buffer)).toBe(true);

    const response =
      await fetch(preview.url);

    const result = new Uint8Array(
      await response.arrayBuffer()
    );

    try {
      expect(Array.from(result)).toEqual(
        Array.from(expected)
      );
    } finally {
      result.fill(0);

      expected.fill(0);
    }
  });

  it("prevents new fetches after preview revocation", async () => {
    const preview = createSecurePreview(
      createPdfBuffer(),
      "application/pdf",
      manager
    );

    preview.dispose();

    await expect(
      fetch(preview.url)
    ).rejects.toThrow();
  });

  it("does not retain the original plaintext buffer", () => {
    createSecurePreview(
      createPdfBuffer(),
      "application/pdf",
      manager
    );

    const stats = manager.getStatistics();

    expect(stats.buffers).toBe(0);

    expect(stats.objectUrls).toBe(1);
  });

  it("supports independent preview disposal", () => {
    const first = createSecurePreview(
      createPdfBuffer(),
      "application/pdf",
      manager
    );

    const second = createSecurePreview(
      createPngBuffer(),
      "image/png",
      manager
    );

    first.dispose();

    expect(first.isDisposed()).toBe(true);

    expect(second.isDisposed()).toBe(false);

    expect(manager.isActive()).toBe(true);
  });

  it("returns immutable preview handles", () => {
    const preview = createSecurePreview(
      createPdfBuffer(),
      "application/pdf",
      manager
    );

    expect(Object.isFrozen(preview))
      .toBe(true);
  });
});