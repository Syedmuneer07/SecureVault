import { z } from "zod";
import { decryptText, encryptText, generateEncryptionKey } from "./aes";
import { wrapKey, unwrapKey } from "./keyManagement";
import { encryptFile, decryptFile } from "./fileEncryption";
import { MAX_FILE_SIZE } from "./constants";
import { bytesToBase64 } from "./encoding";
import { clearSensitiveBuffer, checkCryptoOperation } from "./cancellation";
import type { EncryptedFile, WrappedKey, EncryptedPayload } from "./types";
import type { VaultSessionLease } from "../security/vaultSession";
import type { SensitiveResourceManager } from "../security/sensitiveResourceManager";
import { matchesPreviewSignature, createSecurePreview, type SecurePreview } from "../security/securePreview";

const fields = z.strictObject({
  name: z.string().trim().min(1).max(240).regex(/^[^\\/:*?"<>|\u0000-\u001f\u202a-\u202e\u2066-\u2069]+$/),
  category: z.string().trim().min(1).max(60),
  mime: z.enum(["application/pdf", "image/jpeg"]),
}).refine(({ name, mime }) => mime === "application/pdf" ? /\.pdf$/i.test(name) : /\.jpe?g$/i.test(name));

export type Fields = z.infer<typeof fields>;
type Metadata = { key: WrappedKey; payload: EncryptedPayload };
export type Entry = Pick<EncryptedFile, "plaintextSize" | "encryptedSize"> & {
  id: string;
  createdAt: string;
  envelope: Omit<EncryptedFile, "ciphertext" | "plaintextSize" | "encryptedSize"> &
    { metadata: Metadata; digest: string };
};

export class FileError extends Error {}

export function operation(lease: VaultSessionLease, signal: AbortSignal) {
  const options = { signal: AbortSignal.any([lease.signal, signal]), assertValid: lease.assertValid };
  return { ...options, sessionSignal: lease.signal, uid: lease.uid, getKey: lease.getKey, check: () => checkCryptoOperation(options) };
}
export type Operation = ReturnType<typeof operation>;

export async function validateFile(file: File, op: Operation): Promise<Fields["mime"]> {
  op.check();
  if (!file.size || file.size > MAX_FILE_SIZE) throw new FileError("Choose a nonempty file up to 25 MiB.");
  const mime = /\.pdf$/i.test(file.name) ? "application/pdf" : "image/jpeg";
  if (!/\.(pdf|jpe?g)$/i.test(file.name) || (file.type && file.type !== mime))
    throw new FileError("Choose a PDF, JPG or JPEG file with a matching type.");
  const header = await file.slice(0, 5).arrayBuffer();
  try {
    op.check();
    if (!matchesPreviewSignature(header, mime)) throw new FileError("The file signature does not match its extension.");
    return mime;
  } finally { clearSensitiveBuffer(header); }
}

function context(op: Operation, id: string, wrapping = false) {
  return JSON.stringify(["securevault", 1, wrapping ? "document-metadata-key" : "document-metadata", op.uid, id]);
}

export async function seal(data: Fields, id: string, op: Operation): Promise<Metadata> {
  op.check();
  const parsed = fields.safeParse(data);
  if (!parsed.success) throw new FileError("Check the name and category. Keep the original file extension.");
  const key = await generateEncryptionKey(true, op);
  const wrapped = await wrapKey(key, op.getKey(), context(op, id, true), op);
  const payload = await encryptText(JSON.stringify(parsed.data), key, context(op, id), op);
  op.check();
  return { key: wrapped, payload };
}

export async function unseal(metadata: Metadata, id: string, op: Operation): Promise<Fields> {
  op.check();
  const key = await unwrapKey(metadata.key, op.getKey(), context(op, id, true), ["decrypt"], false, op);
  const text = await decryptText(metadata.payload, key, context(op, id), op);
  op.check();
  return fields.parse(JSON.parse(text));
}

async function checksum(buffer: ArrayBuffer) {
  return bytesToBase64(new Uint8Array(await crypto.subtle.digest("SHA-256", buffer)));
}

export async function prepare(file: File, category: string, id: string, op: Operation) {
  const mime = await validateFile(file, op);
  op.check();
  const metadata = await seal({ name: file.name, category, mime }, id, op);
  op.check();
  const { ciphertext, version, algorithm, iv, wrappedFileKey } = await encryptFile(file, op.getKey(), op.uid, id, op);
  try {
    op.check();
    const digest = await checksum(ciphertext);
    op.check();
    return { ciphertext, envelope: { version, algorithm, iv, wrappedFileKey, metadata, digest } };
  } catch (error) {
    clearSensitiveBuffer(ciphertext);
    throw error;
  }
}

export async function decryptDocument(entry: Entry, ciphertext: ArrayBuffer, op: Operation) {
  op.check();
  if (await checksum(ciphertext) !== entry.envelope.digest) throw new Error("Integrity check failed");
  op.check();
  const plaintext = await decryptFile({ ...entry.envelope, ciphertext, plaintextSize: entry.plaintextSize,
    encryptedSize: entry.encryptedSize }, op.getKey(), op.uid, entry.id, op);
  try {
    op.check();
    return plaintext;
  } catch (error) {
    clearSensitiveBuffer(plaintext);
    throw error;
  }
}

export async function openFile(entry: Entry, mime: Fields["mime"], ciphertext: ArrayBuffer,
  op: Operation, manager: SensitiveResourceManager) {
  const plaintext = await decryptDocument(entry, ciphertext, op);
  try {
    op.check();
    return createSecurePreview(plaintext, mime, manager);
  } finally { clearSensitiveBuffer(plaintext); }
}

export function download(preview: Pick<SecurePreview, "url" | "dispose" | "isDisposed">, name: string, op: Operation) {
  try {
    op.check();
    if (preview.isDisposed()) throw new Error("Expired download");
    const link = document.createElement("a");
    link.href = preview.url;
    link.download = name;
    link.click();
    setTimeout(preview.dispose, 30000);
  } catch (error) {
    preview.dispose();
    throw error;
  }
}
