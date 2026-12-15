import { randomUUID } from "node:crypto";
import { RecordModel as Model } from "../models/record.model.js";
import { limit, type Kind, type Write } from "../validators/record.validator.js";

export class RecordError extends Error {
  constructor(readonly status: number, readonly code: string) { super(code); }
}
const projection = "id revision envelope -_id";

export function records(owner: string, kind: Kind) {
  const scope = { owner, kind };
  const ready = { ...scope, revision: { $gt: 0 } };
  return {
    async reserve() {
      for (let retry = 0; retry < 4; retry++) {
        const taken = new Set(await Model.distinct("slot", scope));
        let slot = 0;
        while (taken.has(slot)) slot++;
        if (slot >= limit && retry === 0) {
          // TTL sweeps are asynchronous. Reclaim only expired drafts in this account and kind.
          const expired = await Model.deleteMany({ ...scope, revision: 0, expiresAt: { $lte: new Date() } });
          if (expired.deletedCount) continue;
        }
        if (slot >= limit) throw new RecordError(409, "RECORD_LIMIT");
        const id = randomUUID();
        try {
          await Model.create({ ...scope, id, slot, expiresAt: new Date(Date.now() + 600000) });
          return { id, revision: 0 };
        } catch (error) {
          if ((error as { code?: number }).code !== 11000) throw error;
        }
      }
      throw new RecordError(409, "RESERVATION_BUSY");
    },
    async list(before?: string) {
      const batch = await Model.find({ ...ready, ...(before ? { _id: { $lt: before } } : {}) })
        .select("id revision envelope").sort({ _id: -1 }).limit(51).lean();
      return { items: batch.slice(0, 50).map(({ id, revision, envelope }) => ({ id, revision, envelope })),
        next: batch.length > 50 ? String(batch[49]._id) : null };
    },
    async read(id: string) {
      const item = await Model.findOne({ ...ready, id }).select(projection).lean();
      if (!item) throw new RecordError(404, "NOT_FOUND");
      return { item };
    },
    async save(id: string, { revision, envelope }: Write) {
      // Claim the draft or replace exactly the revision the client decrypted.
      const result = await Model.updateOne({ ...scope, id, revision,
        ...(revision === 0 ? { expiresAt: { $gt: new Date() } } : {}) },
        { $set: { envelope }, $inc: { revision: 1 }, $unset: { expiresAt: 1 } });
      if (!result.modifiedCount) throw new RecordError(409, "RECORD_CHANGED");
      return { id, revision: revision + 1 };
    },
    async remove(id: string, revision: number) {
      const result = await Model.deleteOne({ ...scope, id, revision });
      if (!result.deletedCount) throw new RecordError(409, "RECORD_CHANGED");
      return { id };
    },
  };
}
