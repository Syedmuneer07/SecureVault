import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { unzipSync } from "fflate";
import { generateVaultKey } from "../lib/crypto/keyManagement";
import { operation, prepare } from "../lib/crypto/documents";
import { createVaultSession, createVaultSessionLease, invalidateVaultSession } from "../lib/security/vaultSession";
import { SensitiveResourceManager } from "../lib/security/sensitiveResourceManager";
import { archiveWriter } from "../lib/archiveWriter";
import { downloadArchive } from "./archive.service";
import type { Row } from "./document.service";

const api = vi.hoisted(() => vi.fn());
vi.mock("../lib/api", () => ({ apiRequest: api }));
const pdf = new File(["%PDF-test data"], "Private.pdf", { type: "application/pdf" });
const jpeg = new File([new Uint8Array([255,216,255,224,1,2,255,217])], "sample.jpg", { type: "image/jpeg" });
let session: ReturnType<typeof createVaultSession>;
let op: ReturnType<typeof operation>;
let controller: AbortController;
let manager: SensitiveResourceManager;
let rows: Row[];
let ciphertext: ArrayBuffer[];
let truncate = false;
let beforeReply: (final: boolean) => void;
const terminate = vi.fn();
const anchor = { click: vi.fn(), download: "", href: "" };
const transfer = vi.fn();

class FakeWorker {
  writer = archiveWriter();
  terminate = terminate;
  onmessage = (_event: { data: unknown }) => {};
  postMessage(input: { name: string; buffer: ArrayBuffer } | null, transfer: Transferable[]) {
    const data = structuredClone(input, { transfer });
    queueMicrotask(() => {
      if (data) this.writer.add(data.name, data.buffer);
      const result = data ? "added" : this.writer.finish();
      beforeReply(!data);
      // Deliver even late replies to exercise the session fence.
      this.onmessage({ data: truncate && result instanceof Blob ? result.slice(0, -1, result.type) : result });
    });
  }
}
beforeEach(async () => {
  vi.resetAllMocks();
  truncate = false;
  beforeReply = () => {};
  session = createVaultSession("dummy", 1);
  const key = await generateVaultKey(false);
  const lease = createVaultSessionLease({ session, validateSession: () => true, resolveKey: () => key });
  manager = new SensitiveResourceManager(lease);
  controller = new AbortController();
  op = operation(lease, controller.signal);
  rows = [];
  ciphertext = [];
  for (const file of [pdf, jpeg]) {
    const id = crypto.randomUUID();
    const prepared = await prepare(file, "Test", id, op);
    rows.push({ id, name: file.name, category: "Test", mime: file === pdf ? "application/pdf" : "image/jpeg",
      createdAt: "", plaintextSize: file.size, encryptedSize: prepared.ciphertext.byteLength, envelope: prepared.envelope });
    ciphertext.push(prepared.ciphertext);
  }
  api.mockImplementation((path: string) => {
    const index = rows.findIndex(row => path.includes(row.id));
    return path.endsWith("/download") ? { url: String(index) } : { document: rows[index] };
  });
  transfer.mockImplementation((url: string) => {
    const bytes = ciphertext[Number(url)];
    return new Response(bytes, { headers: { "Content-Length": String(bytes.byteLength) } });
  });
  vi.stubGlobal("Worker", FakeWorker);
  vi.stubGlobal("document", { createElement: () => anchor });
  vi.stubGlobal("fetch", transfer);
});
afterEach(() => {
  invalidateVaultSession(session);
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
const run = () => downloadArchive(rows, op, manager, vi.fn());

it("verifies both files, creates one correct archive, and revokes its URL on lock", async () => {
  const create = vi.spyOn(URL, "createObjectURL");
  const revoke = vi.spyOn(URL, "revokeObjectURL");
  const report = vi.fn();
  await downloadArchive(rows, op, manager, report);
  expect(report).toHaveBeenLastCalledWith({ completed: 2, total: 2, stage: "Finishing ZIP" });
  expect(transfer).toHaveBeenCalledTimes(2);
  expect(terminate).toHaveBeenCalledOnce();
  expect(anchor.click).toHaveBeenCalledOnce();
  expect(anchor.download).toMatch(/^SecureVault-Documents-\d{4}-\d{2}-\d{2}\.zip$/);
  const blob = create.mock.calls[0][0] as Blob;
  const entries = unzipSync(new Uint8Array(await blob.arrayBuffer()));
  expect(Object.keys(entries)).toEqual([pdf.name, jpeg.name]);
  for (const file of [pdf, jpeg]) expect(entries[file.name]).toEqual(new Uint8Array(await file.arrayBuffer()));
  invalidateVaultSession(session);
  expect(revoke).toHaveBeenCalledWith(anchor.href);
});
it("rejects oversize selections before starting the API or worker", async () => {
  rows[0].plaintextSize = 26 * 1048576;
  await expect(run()).rejects.toThrow();
  expect(api).not.toHaveBeenCalled();
  expect(terminate).not.toHaveBeenCalled();
});
it.each(["network", "decryption", "metadata", "short", "extra"])("discards the first entry after a second-file %s failure", async reason => {
  if (reason === "network") transfer.mockImplementation((url: string) => url === "1" ? Promise.reject(new Error("failed")) :
    new Response(ciphertext[0], { headers: { "Content-Length": String(ciphertext[0].byteLength) } }));
  if (reason === "decryption") rows[1].envelope.iv = rows[0].envelope.iv;
  if (reason === "metadata") rows[1].name = "changed.jpg";
  if (reason === "short") ciphertext[1] = ciphertext[1].slice(1);
  if (reason === "extra") ciphertext[1] = new ArrayBuffer(rows[1].encryptedSize + 1);
  await expect(run()).rejects.toThrow("after 1 of 2");
  expect(anchor.click).not.toHaveBeenCalled();
  expect(terminate).toHaveBeenCalledOnce();
});
it.each(["cancel", "lock", "late archive"])("rejects %s while the worker runs", async reason => {
  beforeReply = final => {
    if (reason === "cancel") controller.abort();
    else if (reason === "lock" || final) invalidateVaultSession(session);
  };
  await expect(run()).rejects.toThrow();
  expect(terminate).toHaveBeenCalledOnce();
  expect(anchor.click).not.toHaveBeenCalled();
});
it("passes the lock signal to active transfers", async () => {
  transfer.mockImplementation((_url, options: RequestInit) => {
    invalidateVaultSession(session);
    options.signal!.throwIfAborted();
  });
  await expect(run()).rejects.toThrow();
  expect(transfer.mock.calls[0][1].signal.aborted).toBe(true);
  expect(anchor.click).not.toHaveBeenCalled();
});
it("rejects invalidation immediately before the click", async () => {
  const original = manager.createObjectUrl.bind(manager);
  vi.spyOn(manager, "createObjectUrl").mockImplementation(blob => {
    const url = original(blob);
    invalidateVaultSession(session);
    return url;
  });
  await expect(run()).rejects.toThrow();
  expect(anchor.click).not.toHaveBeenCalled();
});

it("does not release a ZIP with a truncated directory", async () => {
  truncate = true;
  await expect(run()).rejects.toThrow("Finishing ZIP failed");
  expect(anchor.click).not.toHaveBeenCalled();
  expect(terminate).toHaveBeenCalledOnce();
});
