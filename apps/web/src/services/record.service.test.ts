import { beforeEach, expect, it, vi } from "vitest";
import { recordService } from "./record.service";
import { generateVaultKey } from "../lib/crypto/keyManagement";
import { operation } from "../lib/crypto/documents";
import { createVaultSession, createVaultSessionLease } from "../lib/security/vaultSession";
import { decryptPassword } from "../lib/crypto/records";

const api = vi.hoisted(() => vi.fn());
vi.mock("../lib/api", () => ({ apiRequest: api }));
let op: ReturnType<typeof operation>;
beforeEach(async () => {
  api.mockReset();
  const key = await generateVaultKey(false);
  const session = createVaultSession("dummy", 1);
  op = operation(createVaultSessionLease({ session, validateSession: () => true, resolveKey: () => key }), session.controller.signal);
});

const common = { title: "private title", notes: "private notes", category: "private category",
  url: "https://example.invalid", favourite: true };
it.each(["links", "credentials"] as const)("sends ciphertext only and reads paged %s locally", async kind => {
  const service = recordService(kind, op);
  const fields = kind === "links" ? { ...common, tags: "private tags", description: "private description" }
    : { ...common, username: "private username" };
  const id = crypto.randomUUID();
  api.mockResolvedValueOnce({ id, revision: 0 });
  await service.save(fields, undefined, kind === "links" ? undefined : "private password");
  expect(api.mock.calls[0][1].body).toBeUndefined();
  const [path, options, owner] = api.mock.calls[1];
  expect(owner).toBe("dummy");
  expect(path).toBe("/" + kind + "/" + id);
  expect(JSON.stringify(api.mock.calls)).not.toMatch(/private |example\.invalid/);
  const { envelope, revision } = JSON.parse(options.body);
  expect(revision).toBe(0);
  const cursor = "a".repeat(24);
  api.mockResolvedValueOnce({ items: [{ envelope, id, revision: 1 }], next: cursor })
    .mockResolvedValueOnce({ items: [], next: null });
  const result = await service.list();
  expect(api.mock.calls[3][0]).toBe("/" + kind + "?before=" + cursor);
  expect(result.rows[0].fields).toEqual(fields);
  if (kind === "credentials") expect(await decryptPassword(result.rows[0], op)).toBe("private password");
});
it("does not reserve invalid submissions", async () => {
  await expect(recordService("credentials", op).save({ ...common, username: "dummy" })).rejects.toThrow();
  expect(api).not.toHaveBeenCalled();
});
