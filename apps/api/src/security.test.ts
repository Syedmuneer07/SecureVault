import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { once } from "node:events";
import { randomUUID } from "node:crypto";
import { app } from "./app.js";

const fake = vi.hoisted(() => ({
  verify: vi.fn(async (uid: string) => {
    if (["expired", "revoked", "invalid"].includes(uid)) throw Error("private-detail");
    return { uid };
  }),
  read: vi.fn(() => Object.assign(Promise.resolve(null), { select: () => ({ lean: async () => null }) })),
  write: vi.fn(async () => ({ modifiedCount: 0, deletedCount: 0, matchedCount: 0 })),
  claim: vi.fn(async () => null),
  sign: vi.fn(),
}));
vi.mock("./config/env.js", () => ({ default: { nodeEnv: "production", clientOrigin: "https://ui.invalid" } }));
vi.mock("./services/firebaseAdmin.js", () => ({ adminAuth: { verifyIdToken: fake.verify } }));
vi.mock("./config/r2.js", () => ({ r2Client: {}, R2_BUCKET: "test" }));
vi.mock("./services/r2Storage.service.js", () => ({ generateDownloadUrl: fake.sign }));
vi.mock("./models/user.model.js", () => ({ User: {
  findOne: ({ firebaseUid: uid }: { firebaseUid: string }) => ({ select: () => ({ lean: async () =>
    uid === "missing" ? null : { _id: "1", firebaseUid: uid, vaultInitialized: uid !== "empty",
      status: uid === "suspended" ? uid : "active" } }) }),
} }));
vi.mock("./models/document.model.js", () => ({
  VaultDocument: { findOne: fake.read, findOneAndUpdate: fake.claim, updateOne: fake.write },
  Upload: { findOneAndDelete: fake.claim, findOneAndUpdate: fake.claim },
  Candidate: {},
}));
vi.mock("./models/record.model.js", () => ({
  RecordModel: { findOne: fake.read, deleteOne: fake.write, updateOne: fake.write },
}));
vi.mock("mongoose", () => ({ default: { connection: { transaction: (fn: () => unknown) => fn() } } }));
const logs = vi.spyOn(console, "info").mockImplementation(() => {});
const server = app.listen(0, "127.0.0.1");
let base: string;
beforeAll(async () => {
  if (!server.listening) await once(server, "listening");
  const address = server.address();
  if (!address || typeof address === "string") throw Error();
  base = "http://127.0.0.1:" + address.port + "/api/v1/";
});
afterAll(() => { server.close(); logs.mockRestore(); });
const request = (path: string, uid = "alice", method = "GET", body?: string, headers = {}) =>
  fetch(base + path, { method, body, headers: { "content-type": "application/json",
    ...(uid ? { authorization: "Bearer " + uid } : {}), ...headers } });

it.each(["", "invalid", "revoked", "expired", "bad token"])("rejects token '%s'", async uid => {
  const res = await request("documents", uid);
  expect(res.status).toBe(401);
  if (uid && !uid.includes(" ")) expect(fake.verify).toHaveBeenLastCalledWith(uid, true);
  expect(await res.text()).not.toContain("private-detail");
});
it.each([["missing",404],["suspended",403],["empty",409]] as const)("blocks %s profiles", async (uid, status) => {
  expect((await request("links", uid)).status).toBe(status);
});
it("protects errors and permits only exact origins", async () => {
  const origin = "https://ui.invalid";
  const denied = await request("links", "", "GET", undefined, { origin: origin + ".invalid" });
  expect(denied.status).toBe(403);
  expect(denied.headers.has("access-control-allow-origin")).toBe(false);
  const { headers } = await request("links", "", "GET", undefined, { origin });
  expect(headers.get("access-control-allow-origin")).toBe(origin);
  expect(headers.get("x-request-id")).not.toBe(denied.headers.get("x-request-id"));
  expect(headers.get("cache-control")).toBe("no-store");
  expect(headers.get("content-security-policy")).toContain("frame-ancestors 'none'");
  expect(headers.get("strict-transport-security")).toContain("31536000");
  expect(headers.get("x-content-type-options")).toBe("nosniff");
});
it("bounds and redacts bodies, headers and query strings", async () => {
  const response = await request("links?x=private-marker", "private-marker", "POST", "{private-marker");
  expect(response.status).toBe(400);
  expect(await response.text()).not.toContain("private-marker");
  expect((await request("links","alice","POST"," ".repeat(33000))).status).toBe(413);
  expect((await request("links","alice","POST","{}",{"content-type":"text/plain"})).status).toBe(415);
  expect(logs.mock.calls.length).toBeGreaterThan(0);
  expect(JSON.stringify(logs.mock.calls)).not.toContain("private-marker");
});
const id = randomUUID();
const key = { version: 1, algorithm: "AES-GCM", iv: Buffer.alloc(12).toString("base64"),
  ciphertext: Buffer.alloc(48).toString("base64") };
it.each(["links","credentials"])("scopes %s reads, updates and deletes", async kind => {
  const path = kind + "/" + id;
  const scope = { owner: "alice", kind, id };
  expect((await request(path)).status).toBe(404);
  expect(fake.read).toHaveBeenLastCalledWith(expect.objectContaining(scope));
  const secret = kind === "links" ? undefined : { ...key, iv: Buffer.alloc(12,1).toString("base64") };
  const body = JSON.stringify({ revision: 1, envelope: { key, data: key, secret } });
  expect((await request(path,"alice","PUT",body)).status).toBe(409);
  expect(fake.write).toHaveBeenLastCalledWith(expect.objectContaining(scope),expect.anything());
  expect((await request(path,"alice","DELETE",'{"revision":1}')).status).toBe(409);
  expect(fake.write).toHaveBeenLastCalledWith({ ...scope, revision: 1 });
});
it("scopes document and upload operations and never signs absent objects", async () => {
  const path = "documents/" + id;
  const filter = expect.objectContaining({ owner: "alice", id });
  expect((await request(path + "/download","alice","POST")).status).toBe(404);
  expect(fake.read).toHaveBeenLastCalledWith(filter);
  expect(fake.sign).not.toHaveBeenCalled();
  const metadata = { key, payload: key };
  expect((await request(path,"alice","PATCH",JSON.stringify({ metadata }))).status).toBe(404);
  expect(fake.write).toHaveBeenLastCalledWith(filter, expect.anything());
  expect((await request(path,"alice","DELETE")).status).toBe(200);
  expect(fake.claim).toHaveBeenLastCalledWith(filter, expect.anything(), expect.anything());
  const upload = "documents/uploads/" + id;
  expect((await request(upload,"alice","DELETE")).status).toBe(200);
  expect(fake.claim).toHaveBeenLastCalledWith(filter,expect.anything());
  const envelope = { version: 1, algorithm: key.algorithm, iv: key.iv, metadata, wrappedFileKey: key,
    digest: Buffer.alloc(32).toString("base64") };
  expect((await request(upload + "/complete","alice","POST",JSON.stringify(envelope))).status).toBe(409);
  expect(fake.claim).toHaveBeenLastCalledWith(filter,expect.anything(),expect.anything());
  expect((await request("documents/uploads","alice","POST",'{"owner":"other","plaintextSize":5}')).status).toBe(400);
});
it("limits initialization per verified account", async () => {
  for (let i = 0; i < 5; i++) expect((await request("vault/config","empty","POST","{}")).status).toBe(400);
  expect((await request("vault/config","empty","POST","{}")).status).toBe(429);
  expect((await request("vault/config","other","POST","{}")).status).toBe(400);
});
it("ignores spoofed forwarded addresses for repeated failures", async () => {
  let status = 0;
  for (let i = 1; i <= 61 && status !== 429; i++)
    status = (await request("links","","GET",undefined,{"x-forwarded-for":"192.0.2."+i})).status;
  expect(status).toBe(429);
});
