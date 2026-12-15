import { archiveNames, validateArchive } from "../lib/archive";
import { decryptDocument, download, FileError, type Operation } from "../lib/crypto/documents";
import { matchesPreviewSignature } from "../lib/security/securePreview";
import type { SensitiveResourceManager } from "../lib/security/sensitiveResourceManager";
import { currentDocument, fetchCiphertext, type Row } from "./document.service";

export type ArchiveProgress = { completed: number; total: number; stage: string };

function startWorker(op: Operation, manager: SensitiveResourceManager) {
  const worker = new Worker(new URL("../workers/archive.worker.ts", import.meta.url), { type: "module" });
  let stopped = false;
  let rejectPending: ((error: Error) => void) | undefined;
  const stop = () => {
    if (stopped) return;
    stopped = true;
    worker.terminate();
    rejectPending?.(new Error("ZIP worker stopped"));
    rejectPending = undefined;
  };
  const cleanup = manager.registerCleanup(stop);
  op.signal.addEventListener("abort", stop, { once: true });
  worker.onerror = worker.onmessageerror = stop;
  return {
    async send(entry: { name: string; buffer: ArrayBuffer } | null) {
      op.check();
      if (stopped) throw new Error("ZIP worker unavailable");
      const result = await new Promise<unknown>((resolve, reject) => {
        rejectPending = reject;
        worker.onmessage = event => {
          rejectPending = undefined;
          resolve(event.data);
        };
        worker.postMessage(entry, entry ? [entry.buffer] : []);
      });
      op.check();
      if (entry && result !== "added") throw new Error("Cannot add entry");
      return result;
    },
    dispose() {
      op.signal.removeEventListener("abort", stop);
      cleanup.dispose();
    },
  };
}

export async function downloadArchive(rows: Row[], op: Operation, manager: SensitiveResourceManager,
  report: (progress: ArchiveProgress) => void) {
  op.check();
  const invalid = validateArchive(rows);
  if (invalid) throw new FileError(invalid);
  const names = archiveNames(rows);
  // Stored entries use a 30-byte local header, 16-byte data descriptor,
  // 46-byte directory record, two UTF-8 names and a 22-byte archive trailer.
  const encoder = new TextEncoder();
  const expectedBytes = rows.reduce((n, row, i) =>
    n + row.plaintextSize + 92 + 2 * encoder.encode(names[i]).length, 22);
  const worker = startWorker(op, manager);
  let completed = 0;
  let stage = "Preparing ZIP";
  function progress(label: string) {
    op.check();
    stage = label;
    report({ completed, total: rows.length, stage });
  }

  try {
    for (const row of rows) {
      progress("Checking document " + (completed + 1));
      const entry = await currentDocument(row, op);
      progress("Downloading 0%");
      const bytes = await fetchCiphertext(entry, op, percent => progress("Downloading " + percent + "%"));
      let plaintext: ArrayBuffer;
      try {
        progress("Verifying and decrypting");
        plaintext = await decryptDocument(entry, bytes, op);
      } finally { new Uint8Array(bytes).fill(0); }
      try {
        op.check();
        if (!matchesPreviewSignature(plaintext, row.mime)) throw new Error("Invalid signature");
        progress("Adding to ZIP");
        await worker.send({ name: names[completed], buffer: plaintext });
        op.check();
        completed++;
      } finally {
        // A successful transfer detaches the main-thread buffer.
        if (plaintext.byteLength) new Uint8Array(plaintext).fill(0);
      }
    }
    progress("Finishing ZIP");
    const archive = await worker.send(null);
    op.check();
    if (!(archive instanceof Blob) || archive.type !== "application/zip" ||
        archive.size !== expectedBytes)
      throw new Error("Incomplete archive");
    const url = manager.createObjectUrl(archive);
    const today = new Date();
    const day = new Date(+today - today.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    download(url, "SecureVault-Documents-" + day + ".zip", op);
  } catch {
    op.check();
    throw new FileError(stage + " failed after " + completed + " of " + rows.length +
      " documents. No partial archive was downloaded. Refresh the list and retry.");
  } finally { worker.dispose(); }
}
