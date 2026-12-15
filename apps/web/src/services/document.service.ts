import { MAX_FILE_SIZE } from "../lib/crypto/constants";
import { apiRequest } from "../lib/api";
import { prepare, openFile, seal, unseal, validateFile, type Fields, type Entry, type Operation } from "../lib/crypto/documents";
import type { SensitiveResourceManager } from "../lib/security/sensitiveResourceManager";

export type Row = Entry & Fields;
export type Usage = { used: number; reserved: number; quota: number };

async function request<T>(op: Operation, path: string, method = "GET", body?: unknown): Promise<T> {
  op.check();
  const data = await apiRequest("/documents" + path, {
    method, signal: op.signal, headers: body ? { "Content-Type": "application/json" } : {},
    body: body ? JSON.stringify(body) : undefined,
  }, op.uid);
  op.check();
  return data;
}

export const getUsage = (op: Operation) => request<Usage>(op, "/usage");

export async function load(op: Operation) {
  const usage = await getUsage(op);
  const rows: Row[] = [];
  let next: string | null = null;
  let unreadable = 0;
  do {
    const page: { items: Entry[]; next: string | null } = await request(op, next ? "?before=" + next : "");
    for (const item of page.items) {
      try {
        const data = await unseal(item.envelope.metadata, item.id, op);
        op.check();
        rows.push({ ...item, ...data });
      } catch {
        op.check();
        unreadable++;
      }
    }
    next = page.next;
  } while (next);
  op.check();
  return { rows, usage, unreadable };
}

function put(url: string, bytes: ArrayBuffer, op: Operation, report: (message: string) => void) {
  return new Promise<void>((resolve, reject) => {
    op.check();
    const xhr = new XMLHttpRequest();
    const abort = () => xhr.abort();
    xhr.upload.onprogress = event => {
      try {
        op.check();
        report("Uploading · " + Math.round(100 * event.loaded / bytes.byteLength) + "%");
      } catch { abort(); }
    };
    xhr.onload = () => xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error("Upload failed"));
    xhr.onerror = xhr.ontimeout = xhr.onabort = () => reject(new Error("Transfer interrupted"));
    xhr.onloadend = () => op.signal.removeEventListener("abort", abort);
    xhr.open("PUT", url);
    xhr.timeout = 900000;
    xhr.setRequestHeader("Content-Type", "application/octet-stream");
    op.signal.addEventListener("abort", abort, { once: true });
    xhr.send(bytes);
  });
}

export async function upload(file: File, category: string, op: Operation, report: (message: string) => void) {
  await validateFile(file, op);
  const { id, url } = await request<{ id: string; url: string }>(op, "/uploads", "POST", { plaintextSize: file.size });
  try {
    op.check();
    report("Encrypting on this device…");
    const { ciphertext, envelope } = await prepare(file, category, id, op);
    try {
      op.check();
      await put(url, ciphertext, op, report);
    } finally { new Uint8Array(ciphertext).fill(0); }
    op.check();
    report("Verifying upload…");
    await request(op, "/uploads/" + id + "/complete", "POST", envelope);
  } catch (error) {
    // Only release this reservation while the original vault lease remains valid.
    // Expiration handles lock, logout and lost create responses.
    try {
      op.assertValid();
      await apiRequest("/documents/uploads/" + id, { method: "DELETE", signal: AbortSignal.any([op.sessionSignal, AbortSignal.timeout(5000)]) }, op.uid);
    } catch { /* cleanup worker retries */ }
    throw error;
  }
}

export async function currentDocument(row: Row, op: Operation) {
  const { document } = await request<{ document: Entry }>(op, "/" + row.id);
  op.check();
  if (document.id !== row.id || document.plaintextSize !== row.plaintextSize ||
      document.encryptedSize !== row.encryptedSize || document.envelope.digest !== row.envelope.digest)
    throw new Error("Document changed");
  const fields = await unseal(document.envelope.metadata, document.id, op);
  op.check();
  if (fields.mime !== row.mime || fields.name !== row.name || fields.category !== row.category)
    throw new Error("Metadata changed");
  return document;
}

export async function fetchCiphertext(row: Entry, op: Operation, progress?: (percent: number) => void) {
  const { url } = await request<{ url: string }>(op, "/" + row.id + "/download", "POST");
  op.check();
  if (!Number.isSafeInteger(row.encryptedSize) || row.encryptedSize < 17 || row.encryptedSize > MAX_FILE_SIZE + 16)
    throw new Error("Invalid download size");
  const response = await fetch(url, { redirect: "error", cache: "no-store", credentials: "omit", signal: op.signal, referrerPolicy: "no-referrer" });
  op.check();
  if (!response.ok || Number(response.headers.get("content-length")) !== row.encryptedSize) {
    void response.body?.cancel().catch(() => undefined);
    throw new Error("Unexpected object");
  }
  if (!response.body) throw new Error("Missing download body");
  const reader = response.body.getReader();
  const bytes = new Uint8Array(row.encryptedSize);
  let offset = 0;
  let last = -1;
  try {
    while (true) {
      const { value, done } = await reader.read();
      op.check();
      if (done) break;
      if (offset + value.length > bytes.length) throw new Error("Oversized object");
      bytes.set(value, offset);
      offset += value.length;
      const percent = Math.floor(offset * 100 / bytes.length);
      if (percent !== last) progress?.(percent);
      last = percent;
    }
    if (offset !== bytes.length) throw new Error("Incomplete download");
    return bytes.buffer;
  } catch (error) {
    bytes.fill(0);
    void reader.cancel().catch(() => undefined);
    throw error;
  } finally { reader.releaseLock(); }
}

export async function retrieve(row: Row, op: Operation, manager: SensitiveResourceManager, progress?: (percent: number) => void) {
  const entry = await currentDocument(row, op);
  op.check();
  const bytes = await fetchCiphertext(entry, op, progress);
  try {
    op.check();
    // Refuse to display a stale name or category after a long transfer.
    await currentDocument(row, op);
    op.check();
    return await openFile(entry, row.mime, bytes, op, manager);
  } finally { new Uint8Array(bytes).fill(0); }
}

export async function rename(row: Row, name: string, category: string, op: Operation) {
  const metadata = await seal({ name, category, mime: row.mime }, row.id, op);
  await request(op, "/" + row.id, "PATCH", { metadata });
}

export const remove = (row: Row, op: Operation) => request(op, "/" + row.id, "DELETE");
