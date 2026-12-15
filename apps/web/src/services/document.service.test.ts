import { bytesToBase64 } from "../lib/crypto/encoding";
﻿import { afterEach, expect, it, vi } from "vitest";
import { operation, unseal } from "../lib/crypto/documents";
import { generateVaultKey } from "../lib/crypto/keyManagement";
import { createVaultSession, createVaultSessionLease, invalidateVaultSession } from "../lib/security/vaultSession";
import { SensitiveResourceManager } from "../lib/security/sensitiveResourceManager";
import { prepare, seal } from "../lib/crypto/documents";
import { upload, retrieve } from "./document.service";

const api = vi.hoisted(() => vi.fn());
vi.mock("../lib/api", () => ({ apiRequest: api }));
afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

it.each(["success", "cancel", "lock"])("handles %s during a dummy PUT", async mode => {
  const file = new File(["%PDF-dummy plaintext"], "secret.pdf");
  const key = await generateVaultKey(false);
  const session = createVaultSession("dummy", 1);
  const controller = new AbortController();
  const lease = createVaultSessionLease({ session, resolveKey: () => key, validateSession: () => true });
  const op = operation(lease, controller.signal);
  api.mockResolvedValueOnce({ id: "server-id", url: "https://example.invalid/stage" });
  let sent = new ArrayBuffer(0);
  const header = vi.fn();
  const progress = vi.fn();
  vi.stubGlobal("XMLHttpRequest", class {
    upload = { onprogress: (_e: { loaded: number }) => {} };
    status = 200;
    onabort = () => {};
    onload = () => {};
    onloadend = () => {};
    open = vi.fn();
    setRequestHeader = header;
    abort() { this.onabort(); this.onloadend(); }
    send(data: ArrayBuffer) {
      sent = data.slice(0);
      this.upload.onprogress({ loaded: data.byteLength });
      if (mode === "cancel") controller.abort();
      else if (mode === "lock") invalidateVaultSession(session);
      else { this.onload(); this.onloadend(); }
    }
  });
  const task = upload(file, "Private", op, progress);
  if (mode === "success") {
    await task;
    const [path, options] = api.mock.calls[1];
    expect(path).toBe("/documents/uploads/server-id/complete");
    const envelope = JSON.parse(options.body);
    expect(await unseal(envelope.metadata, "server-id", op)).toMatchObject({ name: file.name, category: "Private" });
    expect(envelope.digest).toBe(bytesToBase64(new Uint8Array(await crypto.subtle.digest("SHA-256", sent))));
  } else {
    await expect(task).rejects.toThrow();
    if (mode === "cancel") expect(api.mock.calls[1][1].method).toBe("DELETE");
    else expect(api).toHaveBeenCalledTimes(1);
  }
  expect(header).toHaveBeenCalledWith("Content-Type", "application/octet-stream");
  expect(progress).toHaveBeenCalledWith(expect.stringContaining("100%"));
  expect(sent.byteLength).toBe(file.size + 16);
  expect(new TextDecoder().decode(sent)).not.toContain("plaintext");
  expect(JSON.stringify(api.mock.calls)).not.toMatch(/secret\.pdf|Private|dummy plaintext/);
});

it("rejects a rename during download before exposing a preview URL", async () => {
  const key = await generateVaultKey(false);
  const session = createVaultSession("dummy", 1);
  const lease = createVaultSessionLease({ session, resolveKey: () => key, validateSession: () => true });
  const op = operation(lease, new AbortController().signal);
  const manager = new SensitiveResourceManager(lease);
  const file = new File(["%PDF-dummy plaintext"], "dummy.pdf");
  const fields = { name: file.name, category: "Test", mime: "application/pdf" } as const;
  const { ciphertext, envelope } = await prepare(file, fields.category, "id", op);
  const row = { ...fields, id: "id", plaintextSize: file.size, encryptedSize: ciphertext.byteLength,
    envelope, createdAt: new Date().toISOString() };
  const metadata = await seal({ ...fields, name: "changed.pdf" }, row.id, op);
  api.mockResolvedValueOnce({ document: row }).mockResolvedValueOnce({ url: "https://example.invalid" })
    .mockResolvedValueOnce({ document: { ...row, envelope: { ...envelope, metadata } } });
  vi.stubGlobal("fetch", async () => new Response(ciphertext, { headers: { "content-length": String(ciphertext.byteLength) } }));
  await expect(retrieve(row, op, manager)).rejects.toThrow("Metadata changed");
  expect(manager.getStatistics().total).toBe(0);
  invalidateVaultSession(session);
});
