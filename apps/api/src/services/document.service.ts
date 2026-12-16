import { isDeepStrictEqual } from "node:util";
﻿import mongoose from "mongoose";
import { randomUUID } from "node:crypto";
import { Candidate, Upload, VaultDocument as Doc } from "../models/document.model.js";
import { User } from "../models/user.model.js";
import { quota, type Envelope } from "../validators/document.validator.js";
import { finalize, sweepStaging } from "./documentStorage.js";
import { generateUploadUrl, generateDownloadUrl, deleteObject } from "./r2Storage.service.js";

export class DocumentError extends Error {
  constructor(readonly status: number, readonly code: string) { super(code); }
}
const transaction = <T>(work: (session: mongoose.ClientSession) => Promise<T>) =>
  mongoose.connection.transaction(work, { writeConcern: { w: "majority" } });

export const scope = (owner: string, id: string) => ({ owner, id });
const active = (firebaseUid: string) => ({ firebaseUid, status: "active" as const, vaultInitialized: true });
const removeStage = (key: string) => deleteObject(key).catch(() => undefined);

export async function reserve(owner: string, plaintextSize: number) {
  const encryptedSize = plaintextSize + 16;
  const id = randomUUID();
  const objectKey = "sv1/stage/" + randomUUID();
  const expiresAt = new Date(Date.now() + 15 * 60_000);
  const url = await generateUploadUrl(objectKey, encryptedSize);
  await transaction(async session => {
    // A conditional write on the same account serializes competing reservations.
    const result = await User.updateOne({
      ...active(owner),
      $expr: { $lte: [{ $add: [
        { $ifNull: ["$documentBytes", 0] }, { $ifNull: ["$reservedBytes", 0] }, encryptedSize,
      ] }, quota] },
    }, { $inc: { reservedBytes: encryptedSize } }, { session });
    if (!result.modifiedCount) throw new DocumentError(409, "QUOTA_EXCEEDED");
    if (await Upload.countDocuments({ owner }).session(session) >= 50)
      throw new DocumentError(409, "TOO_MANY_UPLOADS");
    await Upload.create([{ owner, id, objectKey, plaintextSize, encryptedSize, expiresAt, status: "pending" }], { session });
  });
  return { id, encryptedSize, expiresAt, url };
}

export async function cancel(owner: string, id: string) {
  const key = await transaction(async session => {
    const upload = await Upload.findOneAndDelete(scope(owner, id), { session });
    if (!upload) return;
    const result = await User.updateOne({ firebaseUid: owner, reservedBytes: { $gte: upload.encryptedSize } },
      { $inc: { reservedBytes: -upload.encryptedSize } }, { session });
    if (!result.modifiedCount) throw new Error("Reservation mismatch");
    return upload.objectKey;
  });
  if (key) await removeStage(key);
}

let running = 0;
export async function publish(owner: string, id: string, envelope: Envelope) {
  const filter = scope(owner, id);
  const attempt = randomUUID();
  const now = new Date();
  if (running >= 4) throw new DocumentError(503, "BUSY");
  running++;
  try {
    const upload = await Upload.findOneAndUpdate({
      ...filter, expiresAt: { $gt: now },
      $or: [{ status: "pending" }, { leaseUntil: { $lte: now } }],
    }, { $set: { status: "finalizing", attempt, leaseUntil: new Date(+now + 240000) } }, { returnDocument: "after" });
    if (!upload) {
      const prior = await Doc.findOne({ ...filter, status: "ready" });
      if (prior && prior.envelope.digest === envelope.digest &&
          prior.envelope.iv === envelope.iv && isDeepStrictEqual(prior.envelope.wrappedFileKey, envelope.wrappedFileKey)) return { id };
      throw new DocumentError(409, "UPLOAD_UNAVAILABLE");
    }
    const objectKey = "sv1/files/" + attempt;
    const { plaintextSize, encryptedSize } = upload;
    try {
      await Candidate.create({ owner, objectKey, cleanupAt: new Date(Date.now() + 86400000) });
      await finalize(upload.objectKey, objectKey, encryptedSize, envelope.digest);
      await transaction(async session => {
        const result = await Upload.deleteOne({ ...filter, attempt, status: "finalizing",
          expiresAt: { $gt: new Date() }, leaseUntil: { $gt: new Date() } }, { session });
        if (!result.deletedCount) throw new DocumentError(409, "UPLOAD_EXPIRED");
        const usage = await User.updateOne({ ...active(owner), reservedBytes: { $gte: encryptedSize } },
          { $inc: { reservedBytes: -encryptedSize, documentBytes: encryptedSize } }, { session });
        if (!usage.modifiedCount) throw new Error("Reservation mismatch");
        const candidate = await Candidate.deleteOne({ owner, objectKey, cleaning: { $ne: true } }, { session });
        if (!candidate.deletedCount) throw new Error("Missing candidate");
        await Doc.create([{ ...filter, objectKey, plaintextSize, encryptedSize, envelope, status: "ready" }], { session });
      });
    } catch (error) {
      // A commit acknowledgement can be lost. Only the later orphan scan may discard the candidate.
      await Upload.updateOne({ ...filter, attempt }, { $set: { status: "pending" }, $unset: { attempt: 1, leaseUntil: 1 } });
      throw error;
    }
    await removeStage(upload.objectKey);
    return { id };
  } finally { running--; }
}

export async function erase(owner: string, id: string) {
  const filter = scope(owner, id);
  const doc = await Doc.findOneAndUpdate(filter, { $set: { status: "deleting" } }, { returnDocument: "after" });
  if (!doc) return;
  await deleteObject(doc.objectKey);
  await transaction(async session => {
    const result = await Doc.deleteOne({ ...filter, status: "deleting" }, { session });
    if (!result.deletedCount) return;
    const usage = await User.updateOne({ firebaseUid: owner, documentBytes: { $gte: doc.encryptedSize } },
      { $inc: { documentBytes: -doc.encryptedSize } }, { session });
    if (!usage.modifiedCount) throw new Error("Usage mismatch");
  });
}

export async function usage(owner: string) {
  const account = await User.findOne(active(owner)).select("documentBytes reservedBytes").orFail();
  return { used: account.documentBytes ?? 0, reserved: account.reservedBytes ?? 0, quota };
}

const fields = "id plaintextSize encryptedSize envelope createdAt updatedAt";
export async function list(owner: string, before?: string) {
  const docs = await Doc.find({ owner, status: "ready", ...(before ? { _id: { $lt: before } } : {}) })
    .select(fields).sort({ _id: -1 }).limit(51).lean();
  return { items: docs.slice(0, 50), next: docs.length > 50 ? String(docs[49]._id) : null };
}

export async function details(owner: string, id: string, download = false) {
  const doc = await Doc.findOne({ ...scope(owner, id), status: "ready" })
    .select(download ? "objectKey" : fields).lean();
  if (!doc) throw new DocumentError(404, "NOT_FOUND");
  return download ? { url: await generateDownloadUrl(doc.objectKey) } : { document: doc };
}

export async function rename(owner: string, id: string, metadata: Envelope["metadata"]) {
  const result = await Doc.updateOne({ ...scope(owner, id), status: "ready" },
    { $set: { "envelope.metadata": metadata } });
  if (!result.matchedCount) throw new DocumentError(404, "NOT_FOUND");
}

export async function cleanCandidates() {
  const pending = await Candidate.find({ cleanupAt: { $lte: new Date() } }).sort({ cleanupAt: 1 }).limit(200).lean();
  for (const { owner, objectKey } of pending) {
    try {
      // Exclude publication atomically before checking references or touching R2.
      const claim = await Candidate.updateOne({ owner, objectKey, cleanupAt: { $lte: new Date() } },
        { $set: { cleaning: true } }, { writeConcern: { w: "majority" } });
      if (!claim.matchedCount) continue;
      if (await Doc.exists({ owner, objectKey })) continue;
      await deleteObject(objectKey);
      await Candidate.deleteOne({ owner, objectKey });
    } catch {
      await Candidate.updateOne({ owner, objectKey }, { $set: { cleanupAt: new Date(Date.now() + 3600000) } });
    }
  }
}

export function startCleanup() {
  let busy = false;
  let nextScan = 0;
  async function run() {
    if (busy) return;
    busy = true;
    try {
      const expired = await Upload.find({ expiresAt: { $lte: new Date() } }).limit(200).lean();
      for (const row of expired) await cancel(row.owner, row.id).catch(() => undefined);
      const deleting = await Doc.find({ status: "deleting" }).sort({ updatedAt: 1 }).limit(200).lean();
      for (const row of deleting) await erase(row.owner, row.id).catch(() => undefined);
      await cleanCandidates();
      if (Date.now() >= nextScan) {
        await sweepStaging();
        nextScan = Date.now() + 3600000;
      }
    } catch { console.warn("Document cleanup will retry"); }
    finally { busy = false; }
  }
  let active = run();
  const timer = setInterval(() => {
    if (!busy) active = run();
  }, 60000).unref();
  return () => {
    clearInterval(timer);
    return active;
  };
}
