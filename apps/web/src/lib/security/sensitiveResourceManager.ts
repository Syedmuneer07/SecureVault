import {
  clearSensitiveBuffer,
} from "../crypto/cancellation";

import {
  VaultSessionExpiredError,
} from "./vaultSession";

import type {
  VaultSessionLease,
} from "./vaultSession";

export type SensitiveBuffer =
  | ArrayBuffer
  | Uint8Array;

export type CleanupCallback = () => void;

export type ResourceKind =
  | "buffer"
  | "object-url"
  | "callback";

interface ResourceEntry {
  readonly kind: ResourceKind;

  readonly cleanup: CleanupCallback;
}

export interface SensitiveResourceHandle {
  readonly id: string;

  readonly kind: ResourceKind;

  isDisposed: () => boolean;

  dispose: () => void;
}

export interface ManagedObjectUrl
  extends SensitiveResourceHandle {
  readonly url: string;
}

export interface ResourceStatistics {
  readonly total: number;

  readonly buffers: number;

  readonly objectUrls: number;

  readonly callbacks: number;

  readonly disposed: boolean;
}

export class SensitiveResourceManager {
  private readonly lease: VaultSessionLease;

  private readonly resources =
    new Map<string, ResourceEntry>();

  private disposed = false;

  private readonly handleSessionAbort = () => {
    this.disposeAll();
  };

  constructor(lease: VaultSessionLease) {
    lease.assertValid();

    this.lease = lease;

    lease.signal.addEventListener(
      "abort",
      this.handleSessionAbort,
      { once: true }
    );

    try {
      lease.assertValid();
    } catch (error) {
      this.disposeAll();

      throw error;
    }
  }

  get sessionId(): string {
    return this.lease.sessionId;
  }

  get uid(): string {
    return this.lease.uid;
  }

  get signal(): AbortSignal {
    return this.lease.signal;
  }

  isActive(): boolean {
    return (
      !this.disposed &&
      !this.lease.signal.aborted &&
      this.lease.isValid()
    );
  }

  assertActive(): void {
    if (this.disposed) {
      throw new VaultSessionExpiredError(
        "Sensitive resource manager is disposed."
      );
    }

    try {
      this.lease.assertValid();
    } catch (error) {
      this.disposeAll();

      throw error;
    }
  }

  private runCleanup(
    cleanup: CleanupCallback
  ): void {
    try {
      cleanup();
    } catch {
      // A failing cleanup callback must not
      // prevent other resources from being disposed.
      //
      // Never log sensitive resource contents.
    }
  }

  private registerResource(
    kind: ResourceKind,
    cleanup: CleanupCallback
  ): SensitiveResourceHandle {
    let id: string;

    try {
      this.assertActive();

      id = crypto.randomUUID();

      this.resources.set(id, {
        kind,
        cleanup,
      });
    } catch (error) {
      // The caller transferred ownership of the
      // resource, but registration failed.
      this.runCleanup(cleanup);

      throw error;
    }

    const handle: SensitiveResourceHandle = {
      id,

      kind,

      isDisposed: () =>
        !this.resources.has(id),

      dispose: () => {
        this.disposeResource(id);
      },
    };

    try {
      this.assertActive();

      return Object.freeze(handle);
    } catch (error) {
      this.disposeResource(id);

      throw error;
    }
  }

  trackBuffer(
    buffer: SensitiveBuffer
  ): SensitiveResourceHandle {
    return this.registerResource(
      "buffer",
      () => {
        clearSensitiveBuffer(buffer);
      }
    );
  }

  trackObjectUrl(
    url: string
  ): SensitiveResourceHandle {
    if (!url.startsWith("blob:")) {
      throw new Error(
        "Only Blob object URLs can be registered."
      );
    }

    return this.registerResource(
      "object-url",
      () => {
        URL.revokeObjectURL(url);
      }
    );
  }

  createObjectUrl(
    blob: Blob
  ): ManagedObjectUrl {
    this.assertActive();

    const url = URL.createObjectURL(blob);

    const handle = this.trackObjectUrl(url);

    return Object.freeze({
      ...handle,

      url,
    });
  }

  registerCleanup(
    cleanup: CleanupCallback
  ): SensitiveResourceHandle {
    if (typeof cleanup !== "function") {
      throw new Error(
        "A cleanup function is required."
      );
    }

    return this.registerResource(
      "callback",
      cleanup
    );
  }

  disposeResource(id: string): boolean {
    const resource = this.resources.get(id);

    if (!resource) {
      return false;
    }

    // Remove the entry before running cleanup.
    // This prevents repeated or recursive disposal.
    this.resources.delete(id);

    this.runCleanup(resource.cleanup);

    return true;
  }

  disposeAll(): void {
    if (this.disposed) {
      return;
    }

    // Mark disposed before executing callbacks.
    this.disposed = true;

    this.lease.signal.removeEventListener(
      "abort",
      this.handleSessionAbort
    );

    const resources = Array.from(
      this.resources.values()
    );

    this.resources.clear();

    // Revoke URLs and remove UI references first.
    for (const resource of resources) {
      if (resource.kind === "object-url") {
        this.runCleanup(resource.cleanup);
      }
    }

    for (const resource of resources) {
      if (resource.kind === "callback") {
        this.runCleanup(resource.cleanup);
      }
    }

    // Overwrite tracked plaintext buffers.
    for (const resource of resources) {
      if (resource.kind === "buffer") {
        this.runCleanup(resource.cleanup);
      }
    }
  }

  getStatistics(): ResourceStatistics {
    let buffers = 0;

    let objectUrls = 0;

    let callbacks = 0;

    for (const resource of this.resources.values()) {
      switch (resource.kind) {
        case "buffer":
          buffers += 1;
          break;

        case "object-url":
          objectUrls += 1;
          break;

        case "callback":
          callbacks += 1;
          break;
      }
    }

    return Object.freeze({
      total: this.resources.size,

      buffers,

      objectUrls,

      callbacks,

      disposed: this.disposed,
    });
  }
}