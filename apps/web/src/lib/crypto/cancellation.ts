export interface CryptoOperationOptions {
  readonly signal?: AbortSignal;

  readonly assertValid?: () => void;
}

// Check whether the current cryptographic
// operation is still authorized.
export const checkCryptoOperation = (
  options?: CryptoOperationOptions
): void => {
  // Check cancellation before validating the session.
  options?.signal?.throwIfAborted();

  // Validate the current vault session.
  options?.assertValid?.();

  // Session validation itself may trigger locking.
  options?.signal?.throwIfAborted();
};

// Clear sensitive temporary byte buffers.
export const clearSensitiveBuffer = (
  buffer: ArrayBuffer | Uint8Array | null | undefined
): void => {
  if (!buffer) {
    return;
  }

  if (buffer instanceof Uint8Array) {
    buffer.fill(0);

    return;
  }

  new Uint8Array(buffer).fill(0);
};

// Identify cancellation errors.
export const isCryptoCancellationError = (
  error: unknown
): boolean => {
  if (error instanceof DOMException) {
    return error.name === "AbortError";
  }

  if (error instanceof Error) {
    return (
      error.name === "AbortError" ||
      error.name === "VaultSessionExpiredError"
    );
  }

  return false;
};