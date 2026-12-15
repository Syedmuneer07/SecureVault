import mongoose, { Schema } from "mongoose";
import { envelope, identifier, limit, type Kind } from "../validators/record.validator.js";

const schema = new Schema({
  owner: { type: String, required: true, immutable: true },
  kind: { type: String, required: true, immutable: true, enum: ["links", "credentials"] },
  id: { type: String, required: true, immutable: true, unique: true,
    validate: (id: string) => identifier.safeParse(id).success },
  slot: { type: Number, immutable: true, required: true, min: 0, max: limit - 1, validate: Number.isInteger },
  revision: { type: Number, required: true, min: 0, default: 0 },
  expiresAt: Date,
  envelope: { type: Schema.Types.Mixed, validate: function(this: { kind: Kind }, value: unknown) {
    return envelope(this.kind).safeParse(value).success;
  } },
}, { timestamps: true, strict: "throw", id: false, versionKey: false });

// Slots enforce the cap even when simultaneous requests choose the same free slot.
schema.index({ owner: 1, kind: 1, slot: 1 }, { unique: true });
schema.index({ owner: 1, kind: 1, _id: -1 });
schema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
export const RecordModel = mongoose.model("EncryptedRecord", schema);
