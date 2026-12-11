import {
  AES_ALGORITHM,
  CRYPTO_VERSION,
  MAX_FILE_SIZE,
  AUTH_TAG_LENGTH,
} from "./constants";

import {
  generateEncryptionKey,
  encryptBytes,
  decryptBytes,
} from "./aes";

import {
  wrapKey,
  unwrapKey,
} from "./keyManagement";

import type {
  EncryptedFile,
} from "./types";

import {
  checkCryptoOperation,
  clearSensitiveBuffer,
} from "./cancellation";

import type {
  CryptoOperationOptions,
} from "./cancellation";

// Preserve the existing authenticated data format.
const fileContext = (
  uid: string,
  documentId: string
): string => {
  return JSON.stringify([
    "securevault",
    1,
    "document",
    uid,
    documentId,
  ]);
};

// Preserve the existing file-key wrapping context.
const fileKeyContext = (
  uid: string,
  documentId: string
): string => {
  return JSON.stringify([
    "securevault",
    1,
    "document-key",
    uid,
    documentId,
  ]);
};

// Encrypt a file using a unique AES-256 file key.
export const encryptFile = async (
  file: File,
  vaultKey: CryptoKey,
  uid: string,
  documentId: string,
  options?: CryptoOperationOptions
): Promise<EncryptedFile> => {
  checkCryptoOperation(options);

  if (!uid || !documentId) {
    throw new Error(
      "User ID and document ID are required."
    );
  }

  if (file.size === 0) {
    throw new Error(
      "Empty files cannot be encrypted."
    );
  }

  if (file.size > MAX_FILE_SIZE) {
    throw new Error(
      "File exceeds the maximum allowed size."
    );
  }

  let plaintext: ArrayBuffer | null = null;

  let ciphertext: ArrayBuffer | null = null;

  try {
    // Step 1: Generate a unique file key.
    const fileKey = await generateEncryptionKey(
      true,
      options
    );

    checkCryptoOperation(options);

    // Step 2: Wrap the file key using the vault key.
    const wrappedFileKey = await wrapKey(
      fileKey,
      vaultKey,
      fileKeyContext(uid, documentId),
      options
    );

    checkCryptoOperation(options);

    // Step 3: Read the original file.
    plaintext = await file.arrayBuffer();

    checkCryptoOperation(options);
    

    if (plaintext.byteLength !== file.size) {
      throw new Error(
        "Unexpected file buffer size."
      );
    }

    // Step 4: Encrypt the file contents.
    const encrypted = await encryptBytes(
      plaintext,
      fileKey,
      fileContext(uid, documentId),
      options
    );

    ciphertext = encrypted.ciphertext;

    checkCryptoOperation(options);

    // Step 5: Verify the encrypted size.
    const expectedEncryptedSize =
      file.size + AUTH_TAG_LENGTH / 8;

    if (
      ciphertext.byteLength !== expectedEncryptedSize
    ) {
      throw new Error(
        "Unexpected encrypted file size."
      );
    }

    // Step 6: Return the authorized result.
    checkCryptoOperation(options);

    return {
      version: CRYPTO_VERSION,
      algorithm: AES_ALGORITHM,
      ciphertext,
      iv: encrypted.iv,
      wrappedFileKey,
      plaintextSize: file.size,
      encryptedSize: ciphertext.byteLength,
    };
  } catch (error) {
    // Discard incomplete or cancelled ciphertext.
    clearSensitiveBuffer(ciphertext);

    throw error;
  } finally {
    // Always clear the temporary plaintext copy.
    clearSensitiveBuffer(plaintext);
  }
};

// Decrypt an encrypted file.
export const decryptFile = async (
  encryptedFile: EncryptedFile,
  vaultKey: CryptoKey,
  uid: string,
  documentId: string,
  options?: CryptoOperationOptions
): Promise<ArrayBuffer> => {
  checkCryptoOperation(options);

  if (!uid || !documentId) {
    throw new Error(
      "User ID and document ID are required."
    );
  }

  if (
    encryptedFile.version !== CRYPTO_VERSION ||
    encryptedFile.algorithm !== AES_ALGORITHM
  ) {
    throw new Error(
      "Unsupported encrypted file format."
    );
  }

  const authenticationTagBytes =
    AUTH_TAG_LENGTH / 8;

  if (
    !Number.isSafeInteger(
      encryptedFile.plaintextSize
    ) ||
    encryptedFile.plaintextSize <= 0 ||
    encryptedFile.plaintextSize > MAX_FILE_SIZE
  ) {
    throw new Error(
      "Invalid plaintext file size."
    );
  }

  if (
    !Number.isSafeInteger(
      encryptedFile.encryptedSize
    ) ||
    encryptedFile.encryptedSize !==
      encryptedFile.ciphertext.byteLength ||
    encryptedFile.encryptedSize >
      MAX_FILE_SIZE + authenticationTagBytes ||
    encryptedFile.encryptedSize !==
      encryptedFile.plaintextSize +
        authenticationTagBytes
  ) {
    throw new Error(
      "Invalid encrypted file size."
    );
  }

  let plaintext: ArrayBuffer | null = null;

  try {
    // Step 1: Recover the individual file key.
    const fileKey = await unwrapKey(
      encryptedFile.wrappedFileKey,
      vaultKey,
      fileKeyContext(uid, documentId),
      ["decrypt"],
      false,
      options
    );

    checkCryptoOperation(options);

    // Step 2: Decrypt the file.
    plaintext = await decryptBytes(
      encryptedFile.ciphertext,
      fileKey,
      encryptedFile.iv,
      fileContext(uid, documentId),
      options
    );

    // Step 3: Reject stale plaintext.
    checkCryptoOperation(options);

    if (
      plaintext.byteLength !==
      encryptedFile.plaintextSize
    ) {
      throw new Error(
        "Unexpected decrypted file size."
      );
    }

    // Step 4: Final session validation.
    checkCryptoOperation(options);

    return plaintext;
  } catch (error) {
    // Never retain a plaintext buffer from
    // a failed or cancelled operation.
    clearSensitiveBuffer(plaintext);

    throw error;
  }
};