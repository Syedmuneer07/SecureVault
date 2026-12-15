import { beforeEach, expect, it, vi } from "vitest";
import { records } from "./record.service.js";
import { identifier, limit, write } from "../validators/record.validator.js";

const model = vi.hoisted(() => ({
  deleteMany: vi.fn(), distinct: vi.fn(), create: vi.fn(), find: vi.fn(), findOne: vi.fn(), updateOne: vi.fn(), deleteOne: vi.fn(),
}));
vi.mock("../models/record.model.js", () => ({ RecordModel: model }));

const format = { version: 1, algorithm: "AES-GCM", iv: Buffer.alloc(12).toString("base64") } as const;
const key = { ...format, ciphertext: Buffer.alloc(48).toString("base64") };
const input = { revision: 0, envelope: { key, data: { ...key } } };
const links = records("a", "links");
beforeEach(() => { vi.resetAllMocks(); model.deleteMany.mockResolvedValue({ deletedCount: 0 }); model.distinct.mockResolvedValue([]); });

it("validates exact versioned encrypted envelopes", () => {
  const schema = write("links");
  expect(schema.safeParse(input).success).toBe(true);
  for (const extra of [{ title: "bad" }, { key: { ...key, iv: "invalid" } },
    { key: { ...key, version: 2 } }, { data: { ...key, ciphertext: Buffer.alloc(14337).toString("base64") } },
    { data: { ...key, ciphertext: "plain text" } }]) {
    expect(schema.safeParse({ ...input, envelope: { ...input.envelope, ...extra } }).success).toBe(false);
  }
  expect(schema.safeParse({ ...input, owner: "b" }).success).toBe(false);
});
it.each(["bad", "123", "../a", { $ne: null }])("rejects invalid id %j", id => {
  expect(identifier.safeParse(id).success).toBe(false);
});
it("enforces the quota including drafts", async () => {
  model.distinct.mockResolvedValue(Array.from({ length: limit }, (_, i) => i));
  await expect(links.reserve()).rejects.toMatchObject({ code: "RECORD_LIMIT" });
  expect(model.create).not.toHaveBeenCalled();
});
it("retries a concurrent slot collision", async () => {
  model.create.mockRejectedValueOnce({ code: 11000 });
  model.distinct.mockResolvedValueOnce([]).mockResolvedValueOnce([0]);
  const { id } = await links.reserve();
  expect(identifier.parse(id)).toBe(id);
  expect(model.create.mock.calls[1][0]).toMatchObject({ owner: "a", kind: "links", slot: 1, id });
});
it("scopes reads, lists and writes and uses revision checks for create, update and delete", async () => {
  const { id } = await links.reserve();
  const scope = { owner: "a", kind: "links" };
  const item = { id, revision: 1, envelope: input.envelope };
  model.updateOne.mockResolvedValue({ modifiedCount: 1 });
  expect(await links.save(id, input)).toEqual({ id, revision: 1 });
  expect(model.updateOne.mock.calls[0][0]).toMatchObject({ ...scope, id, revision: 0, expiresAt: { $gt: expect.any(Date) } });
  model.findOne.mockReturnValue({ select: () => ({ lean: () => item }) });
  expect(await links.read(id)).toEqual({ item });
  expect(model.findOne.mock.calls[0][0]).toMatchObject({ ...scope, id });
  model.find.mockReturnValue({ select: () => ({ sort: () => ({ limit: () => ({ lean: () => [item] }) }) }) });
  expect(await links.list()).toEqual({ items: [item], next: null });
  expect(model.find.mock.calls[0][0]).toEqual({ ...scope, revision: { $gt: 0 } });
  await links.save(id, item);
  expect(model.updateOne.mock.calls[1][0]).toEqual({ ...scope, id, revision: 1 });
  model.deleteOne.mockResolvedValue({ deletedCount: 1 });
  await links.remove(id, 2);
  expect(model.deleteOne).toHaveBeenCalledWith({ ...scope, id, revision: 2 });
});
it("rejects cross-owner reads and writes", async () => {
  const other = records("b", "links");
  model.findOne.mockImplementation(filter => ({ select: () => ({ lean: () => filter.owner === "b" ? null : input }) }));
  model.updateOne.mockImplementation(filter => ({ modifiedCount: filter.owner === "b" ? 0 : 1 }));
  model.deleteOne.mockImplementation(filter => ({ deletedCount: filter.owner === "b" ? 0 : 1 }));
  await expect(other.read("id")).rejects.toMatchObject({ status: 404 });
  await expect(other.save("id", input)).rejects.toMatchObject({ status: 409 });
  await expect(other.remove("id", 1)).rejects.toMatchObject({ status: 409 });
});
it("only one concurrent writer wins the revision", async () => {
  let current = 1;
  model.updateOne.mockImplementation((filter, update) => {
    if (current !== filter.revision) return { modifiedCount: 0 };
    current += update.$inc.revision;
    return { modifiedCount: 1 };
  });
  const results = await Promise.allSettled([1, 1].map(revision => links.save("id", { ...input, revision })));
  expect(results.map(r => r.status)).toEqual(["fulfilled", "rejected"]);
});

it("requires a separately encrypted secret with a distinct IV only for credentials", () => {
  const schema = write("credentials");
  const secret = { ...key, iv: Buffer.alloc(12, 1).toString("base64") };
  const body = { ...input, envelope: { ...input.envelope, secret } };
  expect(schema.safeParse(body).success).toBe(true);
  expect(write("links").safeParse(body).success).toBe(false);
  expect(schema.safeParse(input).success).toBe(false);
  expect(schema.safeParse({ ...input, envelope: { ...input.envelope, secret: key } }).success).toBe(false);
  expect(schema.safeParse({ ...body, password: "dummy" }).success).toBe(false);
});
it("keeps credentials in their own quota and ownership scope", async () => {
  const credentials = records("a", "credentials");
  await credentials.reserve();
  expect(model.distinct).toHaveBeenCalledWith("slot", { owner: "a", kind: "credentials" });
  model.deleteOne.mockResolvedValue({ deletedCount: 0 });
  await expect(credentials.remove("id", 1)).rejects.toMatchObject({ status: 409 });
  expect(model.deleteOne).toHaveBeenCalledWith({ owner: "a", kind: "credentials", id: "id", revision: 1 });
});

it("reclaims expired drafts only within the full quota scope", async () => {
  model.distinct.mockResolvedValueOnce(Array.from({ length: limit }, (_, i) => i));
  model.deleteMany.mockResolvedValueOnce({ deletedCount: 1 });
  await links.reserve();
  expect(model.deleteMany).toHaveBeenCalledWith({ owner: "a", kind: "links", revision: 0,
    expiresAt: { $lte: expect.any(Date) } });
  expect(model.create).toHaveBeenCalledOnce();
});
