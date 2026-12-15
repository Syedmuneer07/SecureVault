import { beforeEach, expect, it, vi } from "vitest";
import { operation } from "../lib/crypto/documents";
import { createVaultSession, createVaultSessionLease, invalidateVaultSession } from "../lib/security/vaultSession";
import { summarize } from "./overview.service";

const mocks = vi.hoisted(() => ({ api: vi.fn(), unseal: vi.fn() }));
vi.mock("../lib/api", () => ({ apiRequest: mocks.api }));
vi.mock("../lib/crypto/documents", async original => ({
  ...await original<typeof import("../lib/crypto/documents")>(), unseal: mocks.unseal,
}));
let session: ReturnType<typeof createVaultSession>;
let op: ReturnType<typeof operation>;
const cursor = "b".repeat(24);
beforeEach(async () => {
  vi.resetAllMocks();
  session = createVaultSession("test-user", 1);
  const key = await crypto.subtle.generateKey({ name:"AES-GCM", length:256 }, false, ["encrypt"]);
  op = operation(createVaultSessionLease({ session, validateSession: () => true, resolveKey: () => key }), session.controller.signal);
});
it.each(["links","credentials"] as const)("counts %s across pages without opening records", async path => {
  mocks.api.mockResolvedValueOnce({ items: [{},{}], next:cursor }).mockResolvedValueOnce({ items:[{}], next:null });
  expect(await summarize(path,op)).toEqual({ count:3, recent:[], skipped:false });
  expect(mocks.api).toHaveBeenLastCalledWith("/" + path + "?before=" + cursor, { signal: op.signal }, "test-user");
  expect(mocks.unseal).not.toHaveBeenCalled();
});
it("retains only recent display fields and flags unreadable metadata", async () => {
  mocks.api.mockResolvedValue({ items:Array.from({length:9}, (_,id) => ({ id, envelope:{ metadata:{} } })), next:null });
  mocks.unseal.mockRejectedValueOnce(new Error()).mockResolvedValue({ name:"dummy.pdf", mime:"application/pdf", category:"hidden" });
  const result = await summarize("documents", op);
  expect(result.count).toBe(9);
  expect(result.recent).toHaveLength(4);
  expect(result.skipped).toBe(true);
  expect(result.recent[0]).not.toHaveProperty("category");
  expect(result.recent[0]).not.toHaveProperty("envelope");
  expect(mocks.unseal).toHaveBeenCalledTimes(5);
});
it("discards results after session invalidation", async () => {
  mocks.api.mockResolvedValue({ items:[], next:null });
  const result = summarize("documents",op);
  invalidateVaultSession(session);
  await expect(result).rejects.toThrow();
});
it("rejects repeated pagination cursors", async () => {
  mocks.api.mockResolvedValue({ items:[], next:cursor });
  await expect(summarize("links",op)).rejects.toThrow("Invalid cursor");
});
