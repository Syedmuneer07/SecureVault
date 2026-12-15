import { beforeEach, it, expect } from "vitest";
import { generateVaultKey } from "./keyManagement";
import { operation } from "./documents";
import { decryptPassword, encryptRecord, decryptRecord, website, type Item } from "./records";
import { createVaultSession, createVaultSessionLease, invalidateVaultSession } from "../security/vaultSession";

const fields = { title: "Dummy", url: "https://example.invalid/test", description: "demo", tags: "a,b",
  favourite: true, notes: "private", category: "Tests" };
const target = { id: "record-one", revision: 1 };
let op: ReturnType<typeof operation>;
let item: Item;
let session: ReturnType<typeof createVaultSession>;
let controller: AbortController;
beforeEach(async () => {
  const key = await generateVaultKey(false);
  session = createVaultSession("owner", 1);
  controller = new AbortController();
  op = operation(createVaultSessionLease({ session, validateSession: () => true, resolveKey: () => key }), controller.signal);
  item = { ...target, envelope: await encryptRecord("links", target, fields, op) };
});

it("round trips links and randomizes each write", async () => {
  expect((await decryptRecord("links", item, op)).fields).toEqual(fields);
  expect(JSON.stringify(item)).not.toContain(fields.url);
  const again = await encryptRecord("links", target, fields, op);
  expect(again.data.iv).not.toBe(item.envelope.data.iv);
  expect(again.key.ciphertext).not.toBe(item.envelope.key.ciphertext);
});
it("rejects wrong keys and changed owners", async () => {
  const other = await generateVaultKey(false);
  await expect(decryptRecord("links", item, { ...op, getKey: () => other })).rejects.toThrow();
  await expect(decryptRecord("links", item, { ...op, uid: "other" })).rejects.toThrow();
});
it("rejects changed type, id, revision or ciphertext", async () => {
  await expect(decryptRecord("credentials", item, op)).rejects.toThrow();
  await expect(decryptRecord("links", { ...item, id: "other" }, op)).rejects.toThrow();
  await expect(decryptRecord("links", { ...item, revision: 2 }, op)).rejects.toThrow();
  const data = item.envelope.data;
  data.ciphertext = (data.ciphertext.startsWith("A") ? "B" : "A") + data.ciphertext.slice(1);
  await expect(decryptRecord("links", item, op)).rejects.toThrow();
});
it.each(["lock", "cancel"])("rejects stale decrypted results after %s", async mode => {
  const work = decryptRecord("links", item, op);
  if (mode === "lock") invalidateVaultSession(session);
  else controller.abort();
  await expect(work).rejects.toThrow();
});
it.each(["javascript:alert(1)", "data:text/plain,test", "file:///a", "//example.invalid", "ftp://example.invalid",
  "https://user:pass@example.invalid", "http:\\bad", "https://bad host"])("rejects %s", input => {
  expect(() => website(input)).toThrow();
});
it("permits HTTP and HTTPS", () => {
  for (const protocol of ["http", "https"]) expect(website(protocol + "://example.invalid/")).toContain(protocol + "://");
});

const account = { title: "Dummy", username: "example", category: "Tests", favourite: false, notes: "", url: "" };
it("keeps the password encrypted during list decryption and accepts short third-party passwords", async () => {
  const envelope = await encryptRecord("credentials", target, account, op, "abc");
  const row = await decryptRecord("credentials", { ...target, envelope }, op);
  expect(row.fields).toEqual(account);
  expect(row.fields).not.toHaveProperty("password");
  expect(await decryptPassword(row, op)).toBe("abc");
  expect(envelope.secret?.iv).not.toBe(envelope.data.iv);
});
it("rejects swapped password and summary payloads", async () => {
  const envelope = await encryptRecord("credentials", target, account, op, "test");
  await expect(decryptPassword({ ...target, envelope: { ...envelope, secret: envelope.data } }, op)).rejects.toThrow();
});
it("rejects a password reveal completed after lock", async () => {
  const envelope = await encryptRecord("credentials", target, account, op, "test");
  const pending = decryptPassword({ ...target, envelope }, op);
  invalidateVaultSession(session);
  await expect(pending).rejects.toThrow();
});
