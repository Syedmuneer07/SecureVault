import {
  clearSensitiveBuffer,
} from "../crypto/cancellation";

import type {
  SensitiveResourceManager,
  ManagedObjectUrl,
  SensitiveResourceHandle,
} from "./sensitiveResourceManager";

export const SUPPORTED_PREVIEW_TYPES = [
  "application/pdf",
  "image/jpeg",
  "image/png",
] as const;

export type SupportedPreviewType =
  (typeof SUPPORTED_PREVIEW_TYPES)[number];

export interface SecurePreview {
  readonly url: string;

  readonly mimeType: SupportedPreviewType;

  readonly size: number;

  isDisposed: () => boolean;

  dispose: () => void;
}

export const isSupportedPreviewType = (
  mimeType: string
): mimeType is SupportedPreviewType => {
  return SUPPORTED_PREVIEW_TYPES.includes(
    mimeType as SupportedPreviewType
  );
};

export const matchesPreviewSignature = (
  buffer: ArrayBuffer,
  mimeType: SupportedPreviewType
): boolean => {
  const bytes = new Uint8Array(buffer);

  switch (mimeType) {
    case "application/pdf":
      // %PDF-
      return (
        bytes.length >= 5 &&
        bytes[0] === 0x25 &&
        bytes[1] === 0x50 &&
        bytes[2] === 0x44 &&
        bytes[3] === 0x46 &&
        bytes[4] === 0x2d
      );

    case "image/jpeg":
      return (
        bytes.length >= 3 &&
        bytes[0] === 0xff &&
        bytes[1] === 0xd8 &&
        bytes[2] === 0xff
      );

    case "image/png":
      return (
        bytes.length >= 8 &&
        bytes[0] === 0x89 &&
        bytes[1] === 0x50 &&
        bytes[2] === 0x4e &&
        bytes[3] === 0x47 &&
        bytes[4] === 0x0d &&
        bytes[5] === 0x0a &&
        bytes[6] === 0x1a &&
        bytes[7] === 0x0a
      );

    default:
      return false;
  }
};

/**
 * Takes ownership of the supplied plaintext buffer.
 *
 * The buffer is overwritten before this function
 * returns, whether preview creation succeeds or fails.
 *
 * The Blob URL remains registered until the preview
 * or its resource manager is disposed.
 */
export const createSecurePreview = (
  plaintext: ArrayBuffer,
  mimeType: string,
  manager: SensitiveResourceManager
): SecurePreview => {
  let bufferHandle:
    | SensitiveResourceHandle
    | null = null;

  let objectUrl:
    | ManagedObjectUrl
    | null = null;

  try {
    manager.assertActive();

    bufferHandle =
      manager.trackBuffer(plaintext);

    if (!isSupportedPreviewType(mimeType)) {
      throw new Error(
        "Unsupported document preview type."
      );
    }

    if (
      !matchesPreviewSignature(
        plaintext,
        mimeType
      )
    ) {
      throw new Error(
        "Document signature does not match its type."
      );
    }

    const size = plaintext.byteLength;

    if (size === 0) {
      throw new Error(
        "Cannot preview an empty document."
      );
    }

    manager.assertActive();

    // Blob creation takes a snapshot of the bytes.
    const blob = new Blob(
      [plaintext],
      { type: mimeType }
    );

    manager.assertActive();

    objectUrl =
      manager.createObjectUrl(blob);

    manager.assertActive();

    const previewHandle = objectUrl;

    return Object.freeze({
      url: previewHandle.url,

      mimeType,

      size,

      isDisposed:
        previewHandle.isDisposed,

      dispose:
        previewHandle.dispose,
    });
  } catch (error) {
    objectUrl?.dispose();

    throw error;
  } finally {
    bufferHandle?.dispose();

    // Also cover failures that happened
    // before successful buffer registration.
    clearSensitiveBuffer(plaintext);
  }
};