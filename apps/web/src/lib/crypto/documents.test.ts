import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { generateVaultKey } from "./keyManagement";
import { MAX_FILE_SIZE } from "./constants";
import { createVaultSession, createVaultSessionLease, invalidateVaultSession } from "../security/vaultSession";
import { SensitiveResourceManager } from "../security/sensitiveResourceManager";
import { operation, prepare, unseal, seal, validateFile, openFile, download } from "./documents";

const pdf = new File(["%PDF-1.4\nDummy content"], "private.pdf", { type: "application/pdf" });
const jpeg = new File([new Uint8Array([255, 216, 255, 224, 255, 217])], "test.JPEG", { type: "image/jpeg" });
const id = "dummy-document";
let session: ReturnType<typeof createVaultSession>;
let manager: SensitiveResourceManager;
let op: ReturnType<typeof operation>;
let controller: AbortController;

beforeEach(async () => {
  session = createVaultSession("dummy-owner", 1);
  const key = await generateVaultKey(false);
  const lease = createVaultSessionLease({ session, validateSession: () => true, resolveKey: () => key });
  manager = new SensitiveResourceManager(lease);
  controller = new AbortController();
  op = operation(lease, controller.signal);
});
afterEach(() => {
  invalidateVaultSession(session);
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it.each([pdf, jpeg, new File([jpeg], "image.jpg")])("accepts $name", async file => {
  expect(await validateFile(file, op)).toBe(file === pdf ? "application/pdf" : "image/jpeg");
});
it.each([new File([], "empty.pdf"), new File([pdf], "fake.jpg"), new File([jpeg], "fake.pdf"),
  new File([pdf], "bad.exe"), new File([pdf], "bad.pdf", { type: "text/html" })])("rejects $name", async file => {
  await expect(validateFile(file, op)).rejects.toThrow();
});
it("rejects oversized inputs before reading", async () => {
  const file = new File([pdf], pdf.name);
  Object.defineProperty(file, "size", { value: MAX_FILE_SIZE + 1 });
  await expect(validateFile(file, op)).rejects.toThrow(/25 MiB/);
});

async function fixture(file = pdf) {
  const { ciphertext, envelope } = await prepare(file, "Medical", id, op);
  const entry = { id, envelope, createdAt: "", plaintextSize: file.size, encryptedSize: ciphertext.byteLength };
  return { ciphertext, envelope, entry };
}

it("separates metadata keys and omits plaintext fields from completion", async () => {
  const { ciphertext, envelope } = await fixture();
  expect(ciphertext.byteLength).toBe(pdf.size + 16);
  expect(new TextDecoder().decode(ciphertext)).not.toContain("Dummy content");
  expect(JSON.stringify(envelope)).not.toMatch(/private\.pdf|Medical|application\/pdf/);
  const data = await unseal(envelope.metadata, id, op);
  expect(data).toEqual({ name: pdf.name, category: "Medical", mime: pdf.type });
  const fresh = await seal(data, id, op);
  expect(fresh.key).not.toEqual(envelope.metadata.key);
  await expect(unseal({ ...envelope.metadata, key: envelope.wrappedFileKey }, id, op)).rejects.toThrow();
  await expect(unseal(envelope.metadata, "other", op)).rejects.toThrow();
  await expect(unseal(envelope.metadata, id, { ...op, uid: "other" })).rejects.toThrow();
});

it("refuses an unsafe rename", async () => {
  await expect(seal({ name: "../file.pdf", mime: "application/pdf", category: "x" }, id, op)).rejects.toThrow();
});
it("cancels an outstanding file read", async () => {
  const task = prepare(pdf, "Bills", id, op);
  controller.abort();
  await expect(task).rejects.toMatchObject({ name: "AbortError" });
});
it("discards metadata after a vault lock", async () => {
  const { envelope } = await fixture();
  const result = unseal(envelope.metadata, id, op);
  invalidateVaultSession(session);
  await expect(result).rejects.toThrow();
});
it.each([pdf, jpeg])("opens $name from encrypted bytes and revokes on lock", async file => {
  const { ciphertext, entry } = await fixture(file);
  const preview = await openFile(entry, file === pdf ? "application/pdf" : "image/jpeg", ciphertext, op, manager);
  expect(await (await fetch(preview.url)).arrayBuffer()).toEqual(await file.arrayBuffer());
  invalidateVaultSession(session);
  expect(preview.isDisposed()).toBe(true);
  await expect(fetch(preview.url)).rejects.toThrow();
});
it("rejects altered data and mismatched identity", async () => {
  const { ciphertext, entry } = await fixture();
  await expect(openFile({ ...entry, id: "different" }, "application/pdf", ciphertext, op, manager)).rejects.toThrow();
  new Uint8Array(ciphertext)[0] ^= 1;
  await expect(openFile(entry, "application/pdf", ciphertext, op, manager)).rejects.toThrow(/Integrity/);
});
it("releases download URLs on a timer", async () => {
  const { ciphertext, entry } = await fixture();
  const preview = await openFile(entry, "application/pdf", ciphertext, op, manager);
  const anchor = { click: vi.fn(), download: "", href: "" };
  vi.stubGlobal("document", { createElement: () => anchor });
  vi.useFakeTimers();
  download(preview, pdf.name, op);
  expect(anchor.download).toBe(pdf.name);
  expect(anchor.href).toBe(preview.url);
  expect(anchor.click).toHaveBeenCalledOnce();
  vi.advanceTimersByTime(30000);
  expect(preview.isDisposed()).toBe(true);
});
it("does not click a download after cancellation", async () => {
  const { ciphertext, entry } = await fixture();
  const preview = await openFile(entry, "application/pdf", ciphertext, op, manager);
  const createElement = vi.fn();
  vi.stubGlobal("document", { createElement });
  controller.abort();
  expect(() => download(preview, pdf.name, op)).toThrow();
  expect(createElement).not.toHaveBeenCalled();
  expect(preview.isDisposed()).toBe(true);
});
