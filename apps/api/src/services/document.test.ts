import { beforeEach, expect, it, vi } from "vitest";
import { createHash } from "node:crypto";
import { complete, create, maxSize, quota } from "../validators/document.validator.js";
import { cleanCandidates, cancel, details, erase, publish, reserve } from "./document.service.js";
import { finalize } from "./documentStorage.js";

const db = vi.hoisted(() => ({
  candidates: vi.fn(), exists: vi.fn(), discard: vi.fn(), claim: vi.fn(), consume: vi.fn(), reserve: vi.fn(), cancel: vi.fn(), reset: vi.fn(),
  account: vi.fn(), find: vi.fn(), insert: vi.fn(), deleting: vi.fn(), remove: vi.fn(),
  send: vi.fn(), deleteObject: vi.fn(),
}));
vi.mock("mongoose", () => ({ default: { connection: {
  transaction: (work: () => Promise<unknown>) => work(),
} } }));
vi.mock("../models/user.model.js", () => ({ User: { updateOne: db.account } }));
vi.mock("../models/document.model.js", () => ({
  Candidate: { create: vi.fn(), find: db.candidates, deleteOne: db.discard },
  Upload: { create: db.reserve, findOneAndUpdate: db.claim, deleteOne: db.consume,
    findOneAndDelete: db.cancel, updateOne: db.reset },
  VaultDocument: { exists: db.exists, findOne: db.find, create: db.insert, findOneAndUpdate: db.deleting, deleteOne: db.remove },
}));
vi.mock("../config/r2.js", () => ({ r2Client: { send: db.send }, R2_BUCKET: "dummy" }));
vi.mock("./r2Storage.service.js", () => ({
  generateUploadUrl: async () => "dummy", generateDownloadUrl: vi.fn(), deleteObject: db.deleteObject,
}));

const bytes = Buffer.alloc(21, 7);
const digest = createHash("sha256").update(bytes).digest("base64");
const format = { version: 1, algorithm: "AES-GCM", iv: Buffer.alloc(12).toString("base64") } as const;
const wrapped = { ...format, ciphertext: Buffer.alloc(48).toString("base64") };
const envelope = { ...format, digest, wrappedFileKey: wrapped, metadata: { key: wrapped, payload: wrapped } };
const upload = { objectKey: "stage", plaintextSize: 5, encryptedSize: 21 };
function object(body = bytes) {
  return { ContentType: "application/octet-stream", ContentLength: body.length,
    Body: { transformToByteArray: async () => body } };
}
beforeEach(() => {
  vi.resetAllMocks();
  db.discard.mockResolvedValue({ deletedCount: 1 });
  db.deleteObject.mockResolvedValue(undefined);
  db.account.mockResolvedValue({ modifiedCount: 1 });
});

it.each([0, -1, maxSize + 1, 1.5])("rejects size %s", plaintextSize => {
  expect(create.safeParse({ plaintextSize }).success).toBe(false);
});
it("rejects client keys, names and invalid IVs", () => {
  expect(complete.safeParse(envelope).success).toBe(true);
  for (const extra of [{ objectKey: "abc" }, { filename: "x" }, { iv: "xx" }])
    expect(complete.safeParse({ ...envelope, ...extra }).success).toBe(false);
});
it("reserves the tag at the limit and includes existing reservations", async () => {
  await reserve("a", maxSize);
  const [filter, update] = db.account.mock.calls[0];
  expect(filter.firebaseUid).toBe("a");
  expect(filter.$expr.$lte).toEqual([{ $add: [{ $ifNull: ["$documentBytes", 0] },
    { $ifNull: ["$reservedBytes", 0] }, maxSize + 16] }, quota]);
  expect(update.$inc.reservedBytes).toBe(maxSize + 16);
});
it("does not create a session when quota is exhausted", async () => {
  db.account.mockResolvedValue({ modifiedCount: 0 });
  await expect(reserve("a", 10)).rejects.toMatchObject({ code: "QUOTA_EXCEEDED" });
  expect(db.reserve).not.toHaveBeenCalled();
});
it("scopes a missing download to the owner", async () => {
  db.find.mockReturnValue({ select: () => ({ lean: async () => null }) });
  await expect(details("b", "id", true)).rejects.toMatchObject({ status: 404 });
  expect(db.find).toHaveBeenCalledWith({ owner: "b", id: "id", status: "ready" });
});
it("releases a cancelled reservation only once", async () => {
  db.cancel.mockResolvedValueOnce(upload);
  await cancel("a", "id");
  await cancel("a", "id");
  expect(db.account).toHaveBeenCalledTimes(1);
  expect(db.cancel.mock.calls[0][0]).toEqual({ owner: "a", id: "id" });
});
it("keeps deletion retryable after R2 failure", async () => {
  db.deleting.mockResolvedValue(upload);
  db.deleteObject.mockRejectedValueOnce(new Error());
  await expect(erase("a", "id")).rejects.toThrow();
  expect(db.remove).not.toHaveBeenCalled();
  db.remove.mockResolvedValue({ deletedCount: 1 });
  await erase("a", "id");
  expect(db.account).toHaveBeenCalledTimes(1);
});
it("publishes the verified snapshot to a distinct key and retries without writing again", async () => {
  db.claim.mockResolvedValueOnce(upload);
  db.consume.mockResolvedValue({ deletedCount: 1 });
  db.send.mockResolvedValueOnce(object()).mockResolvedValueOnce({}).mockResolvedValueOnce(object());
  db.find.mockResolvedValue({ envelope });
  await publish("a", "id", envelope);
  await publish("a", "id", envelope);
  const target = db.send.mock.calls[1][0].input;
  expect(target.Body).toEqual(bytes);
  expect(target.Key).toMatch(/^sv1\/files\//);
  expect(db.insert).toHaveBeenCalledTimes(1);
  expect(db.consume.mock.calls[0][0].attempt).toBe(db.claim.mock.calls[0][1].$set.attempt);
  expect(db.claim.mock.calls[0][0].expiresAt.$gt).toBeInstanceOf(Date);
});
it("rejects a lost finalization lease", async () => {
  db.claim.mockResolvedValue(upload);
  db.consume.mockResolvedValue({ deletedCount: 0 });
  db.send.mockResolvedValueOnce(object()).mockResolvedValueOnce({}).mockResolvedValueOnce(object());
  await expect(publish("a", "id", envelope)).rejects.toMatchObject({ status: 409 });
  expect(db.insert).not.toHaveBeenCalled();
});
it.each([20, 21])("rejects size or digest mismatch (%s bytes)", async size => {
  db.send.mockResolvedValue(object(Buffer.alloc(size)));
  await expect(finalize("stage", "final", 21, digest)).rejects.toThrow();
  expect(db.send).toHaveBeenCalledTimes(1);
});
it("checks final object integrity before publication", async () => {
  db.send.mockResolvedValueOnce(object()).mockResolvedValueOnce({}).mockResolvedValueOnce(object(Buffer.alloc(21)));
  await expect(finalize("stage", "final", 21, digest)).rejects.toThrow();
});

it("only cleans recorded orphan attempts and skips referenced files", async () => {
  const keys = ["live", "orphan"].map(objectKey => ({ owner: "a", objectKey }));
  db.candidates.mockReturnValue({ sort: () => ({ limit: () => ({ lean: async () => keys }) }) });
  db.exists.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
  await cleanCandidates();
  expect(db.deleteObject.mock.calls).toEqual([["orphan"]]);
  expect(db.discard.mock.calls).toEqual([[keys[1]]]);
});
