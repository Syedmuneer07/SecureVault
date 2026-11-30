import {
    generateEncryptionKey,
    encryptBytes,
    decryptBytes,
  } from "./aes";
  
  import {
    wrapKey,
    unwrapKey,
  } from "./keyManagement";
  
  import {
    MAX_FILE_SIZE,
    CRYPTO_VERSION,
    AES_ALGORITHM,
  } from "./constants";
  
  import type { EncryptedFile } from "./types";
  
  const fileContext = (
    uid: string,
    documentId: string
  ) =>
    JSON.stringify([
      "securevault",
      1,
      "document",
      uid,
      documentId,
    ]);
  
  const fileKeyContext = (
    uid: string,
    documentId: string
  ) =>
    JSON.stringify([
      "securevault",
      1,
      "document-key",
      uid,
      documentId,
    ]);
  
  // Encrypt a document.
  export const encryptFile = async (
    file: File,
    vaultKey: CryptoKey,
    uid: string,
    documentId: string
  ): Promise<EncryptedFile> => {
    if (file.size === 0) {
      throw new Error("File is empty");
    }
  
    if (file.size > MAX_FILE_SIZE) {
      throw new Error("File exceeds the 25 MB limit");
    }
  
    // Every document receives its own random key.
    const fileKey = await generateEncryptionKey(true);
  
    const wrappedFileKey = await wrapKey(
      fileKey,
      vaultKey,
      fileKeyContext(uid, documentId)
    );
  
    const plaintext = await file.arrayBuffer();
  
    try {
      const encrypted = await encryptBytes(
        plaintext,
        fileKey,
        fileContext(uid, documentId)
      );
  
      return {
        version: CRYPTO_VERSION,
        algorithm: AES_ALGORITHM,
        ciphertext: encrypted.ciphertext,
        iv: encrypted.iv,
        wrappedFileKey,
        plaintextSize: file.size,
        encryptedSize: encrypted.ciphertext.byteLength,
      };
    } finally {
      new Uint8Array(plaintext).fill(0);
    }
  };
  
  // Decrypt a document.
  export const decryptFile = async (
    encryptedFile: EncryptedFile,
    vaultKey: CryptoKey,
    uid: string,
    documentId: string
  ): Promise<ArrayBuffer> => {
    if (
      encryptedFile.version !== CRYPTO_VERSION ||
      encryptedFile.algorithm !== AES_ALGORITHM
    ) {
      throw new Error("Unsupported file encryption format");
    }
  
    if (
      encryptedFile.ciphertext.byteLength !==
        encryptedFile.encryptedSize ||
      encryptedFile.encryptedSize >
        MAX_FILE_SIZE + 16 ||
      encryptedFile.encryptedSize !==
        encryptedFile.plaintextSize + 16
    ) {
      throw new Error("Invalid encrypted file size");
    }
  
    const fileKey = await unwrapKey(
      encryptedFile.wrappedFileKey,
      vaultKey,
      fileKeyContext(uid, documentId),
      ["decrypt"]
    );
  
    return decryptBytes(
      encryptedFile.ciphertext,
      encryptedFile.iv,
      fileKey,
      fileContext(uid, documentId)
    );
  };