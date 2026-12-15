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

import type {
  VaultSession,
  VaultSessionLease,
} from "./vaultSession";

describe("SensitiveResourceManager", () => {
  let session: VaultSession;

  let lease: VaultSessionLease;

  let manager: SensitiveResourceManager;

  let key: CryptoKey;

  beforeEach(async () => {
    session = createVaultSession(
      "test-user",
      1
    );

    key = await crypto.subtle.generateKey(
      {
        name: "AES-GCM",

        length: 256,
      },
      false,
      ["wrapKey", "unwrapKey"]
    );

    lease = createVaultSessionLease({
      session,

      validateSession: () =>
        !session.controller.signal.aborted,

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

  it("creates an active resource manager", () => {
    expect(manager.isActive()).toBe(true);

    expect(manager.sessionId).toBe(
      session.id
    );
  });

  it("exposes the correct user ID", () => {
    expect(manager.uid).toBe("test-user");
  });

  it("uses the session abort signal", () => {
    expect(manager.signal).toBe(
      lease.signal
    );
  });

  it("starts with no resources", () => {
    expect(manager.getStatistics()).toEqual({
      total: 0,

      buffers: 0,

      objectUrls: 0,

      callbacks: 0,

      disposed: false,
    });
  });

  it("registers a Uint8Array buffer", () => {
    manager.trackBuffer(
      new Uint8Array([1, 2, 3])
    );

    expect(
      manager.getStatistics().buffers
    ).toBe(1);
  });

  it("clears a registered Uint8Array", () => {
    const buffer = new Uint8Array([
      1, 2, 3,
    ]);

    manager.trackBuffer(buffer);

    manager.disposeAll();

    expect(Array.from(buffer)).toEqual([
      0, 0, 0,
    ]);
  });

  it("clears a registered ArrayBuffer", () => {
    const buffer =
      new Uint8Array([4, 5, 6]).buffer;

    manager.trackBuffer(buffer);

    manager.disposeAll();

    expect(
      Array.from(new Uint8Array(buffer))
    ).toEqual([0, 0, 0]);
  });

  it("clears only the registered typed-array range", () => {
    const bytes = new Uint8Array([
      1, 2, 3, 4,
    ]);

    const view = bytes.subarray(1, 3);

    manager.trackBuffer(view);

    manager.disposeAll();

    expect(Array.from(bytes)).toEqual([
      1, 0, 0, 4,
    ]);
  });

  it("disposes an individual resource", () => {
    const buffer = new Uint8Array([9]);

    const handle =
      manager.trackBuffer(buffer);

    handle.dispose();

    expect(buffer[0]).toBe(0);

    expect(handle.isDisposed()).toBe(true);

    expect(
      manager.getStatistics().total
    ).toBe(0);
  });

  it("does not dispose the same resource twice", () => {
    const cleanup = vi.fn();

    const handle =
      manager.registerCleanup(cleanup);

    handle.dispose();

    handle.dispose();

    manager.disposeAll();

    expect(cleanup).toHaveBeenCalledTimes(1);
  });

  it("returns false for unknown resources", () => {
    expect(
      manager.disposeResource("unknown-id")
    ).toBe(false);
  });

  it("creates a managed object URL", () => {
    const blob = new Blob(["test"]);

    const handle =
      manager.createObjectUrl(blob);

    expect(handle.url.startsWith("blob:"))
      .toBe(true);

    expect(
      manager.getStatistics().objectUrls
    ).toBe(1);
  });

  it("revokes object URLs during disposal", () => {
    const revokeSpy = vi.spyOn(
      URL,
      "revokeObjectURL"
    );

    const handle =
      manager.createObjectUrl(
        new Blob(["test"])
      );

    manager.disposeAll();

    expect(revokeSpy)
      .toHaveBeenCalledWith(handle.url);
  });

  it("registers an existing Blob URL", () => {
    const url = URL.createObjectURL(
      new Blob(["test"])
    );

    const handle =
      manager.trackObjectUrl(url);

    expect(handle.kind).toBe("object-url");

    expect(
      manager.getStatistics().objectUrls
    ).toBe(1);
  });

  it("rejects non-Blob URLs", () => {
    expect(() =>
      manager.trackObjectUrl(
        "https://example.com/file.pdf"
      )
    ).toThrow();
  });

  it("executes registered cleanup callbacks", () => {
    const cleanup = vi.fn();

    manager.registerCleanup(cleanup);

    manager.disposeAll();

    expect(cleanup).toHaveBeenCalledTimes(1);
  });

  it("continues cleanup when a callback throws", () => {
    const cleanup = vi.fn();

    const buffer = new Uint8Array([8]);

    manager.registerCleanup(() => {
      throw new Error("Cleanup failed");
    });

    manager.registerCleanup(cleanup);

    manager.trackBuffer(buffer);

    expect(() =>
      manager.disposeAll()
    ).not.toThrow();

    expect(cleanup).toHaveBeenCalledTimes(1);

    expect(buffer[0]).toBe(0);
  });

  it("automatically disposes on session abort", () => {
    const buffer = new Uint8Array([7]);

    manager.trackBuffer(buffer);

    invalidateVaultSession(session);

    expect(buffer[0]).toBe(0);

    expect(manager.isActive()).toBe(false);

    expect(
      manager.getStatistics().disposed
    ).toBe(true);
  });

  it("automatically revokes URLs on session abort", () => {
    const revokeSpy = vi.spyOn(
      URL,
      "revokeObjectURL"
    );

    const handle =
      manager.createObjectUrl(
        new Blob(["test"])
      );

    invalidateVaultSession(session);

    expect(revokeSpy)
      .toHaveBeenCalledWith(handle.url);
  });

  it("rejects resource registration after disposal", () => {
    manager.disposeAll();

    expect(() =>
      manager.trackBuffer(
        new Uint8Array([1])
      )
    ).toThrow();
  });

  it("clears a late buffer when registration fails", () => {
    const lateBuffer = new Uint8Array([
      1, 2, 3,
    ]);

    invalidateVaultSession(session);

    expect(() =>
      manager.trackBuffer(lateBuffer)
    ).toThrow();

    expect(Array.from(lateBuffer)).toEqual([
      0, 0, 0,
    ]);
  });

  it("revokes a late object URL when registration fails", () => {
    const url = URL.createObjectURL(
      new Blob(["late"])
    );

    const revokeSpy = vi.spyOn(
      URL,
      "revokeObjectURL"
    );

    invalidateVaultSession(session);

    expect(() =>
      manager.trackObjectUrl(url)
    ).toThrow();

    expect(revokeSpy)
      .toHaveBeenCalledWith(url);
  });

  it("rejects a manager created from an expired lease", () => {
    invalidateVaultSession(session);

    expect(() =>
      new SensitiveResourceManager(lease)
    ).toThrow();
  });

  it("disposes multiple managers for the same session", () => {
    const secondManager =
      new SensitiveResourceManager(lease);

    const firstBuffer =
      new Uint8Array([1]);

    const secondBuffer =
      new Uint8Array([2]);

    manager.trackBuffer(firstBuffer);

    secondManager.trackBuffer(
      secondBuffer
    );

    invalidateVaultSession(session);

    expect(firstBuffer[0]).toBe(0);

    expect(secondBuffer[0]).toBe(0);

    expect(secondManager.isActive())
      .toBe(false);
  });

  it("does not affect resources from another session", () => {
    const secondSession =
      createVaultSession("test-user", 2);

    const secondLease =
      createVaultSessionLease({
        session: secondSession,

        validateSession: () => true,

        resolveKey: () => key,
      });

    const secondManager =
      new SensitiveResourceManager(
        secondLease
      );

    const buffer =
      new Uint8Array([9]);

    try {
      secondManager.trackBuffer(buffer);

      invalidateVaultSession(session);

      expect(buffer[0]).toBe(9);

      expect(secondManager.isActive())
        .toBe(true);
    } finally {
      secondManager.disposeAll();

      invalidateVaultSession(
        secondSession
      );
    }
  });

  it("cannot reactivate a disposed manager", () => {
    manager.disposeAll();

    expect(() =>
      manager.assertActive()
    ).toThrow();

    expect(manager.isActive()).toBe(false);
  });

  it("returns immutable resource handles", () => {
    const handle = manager.trackBuffer(
      new Uint8Array([1])
    );

    expect(Object.isFrozen(handle))
      .toBe(true);
  });

  it("removes all resources after disposal", () => {
    manager.trackBuffer(
      new Uint8Array([1])
    );

    manager.createObjectUrl(
      new Blob(["test"])
    );

    manager.registerCleanup(() => {});

    manager.disposeAll();

    expect(manager.getStatistics()).toEqual({
      total: 0,

      buffers: 0,

      objectUrls: 0,

      callbacks: 0,

      disposed: true,
    });
  });

  it("supports repeated disposeAll calls safely", () => {
    const cleanup = vi.fn();

    manager.registerCleanup(cleanup);

    manager.disposeAll();

    manager.disposeAll();

    expect(cleanup).toHaveBeenCalledTimes(1);
  });

  it("handles recursive disposal safely", () => {
    const cleanup = vi.fn(() => {
      manager.disposeAll();
    });

    manager.registerCleanup(cleanup);

    manager.disposeAll();

    expect(cleanup).toHaveBeenCalledTimes(1);
  });
});