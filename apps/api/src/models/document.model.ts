import mongoose, { Schema } from "mongoose";
import { complete, maxSize, type Envelope } from "../validators/document.validator.js";

const base = {
  owner: { type: String, required: true, immutable: true },
  id: { type: String, required: true, immutable: true, unique: true, match: /^[a-f0-9-]{36}$/ },
  objectKey: { type: String, required: true, immutable: true, unique: true, match: /^sv1\/(stage|files)\/[a-f0-9-]{36}$/ },
  plaintextSize: { type: Number, required: true, immutable: true, min: 1, max: maxSize, validate: Number.isSafeInteger },
  encryptedSize: { type: Number, required: true, immutable: true, min: 17, max: maxSize + 16,
    validate: function(this: {plaintextSize: number}, size: number) { return size === this.plaintextSize + 16; } },
} as const;
const options = { timestamps: true, strict: "throw", id: false } as const;
const upload = new Schema({
  ...base,
  expiresAt: { type: Date, required: true, immutable: true },
  status: { type: String, enum: ["pending", "finalizing"], required: true },
  attempt: String,
  leaseUntil: Date,
}, options);
upload.index({ expiresAt: 1 });
upload.index({ owner: 1, status: 1 });
const document = new Schema({
  ...base,
  status: { type: String, enum: ["ready", "deleting"], required: true },
  envelope: { type: Schema.Types.Mixed, required: true,
    validate: (value: Envelope) => complete.safeParse(value).success },
}, options);
document.index({ owner: 1, status: 1, _id: -1 });
document.index({ status: 1, updatedAt: 1 });
export const Upload = mongoose.model("DocumentUpload", upload);
export const VaultDocument = mongoose.model("VaultDocument", document);

// Created before each R2 final write and consumed atomically with publication.
// A failed or interrupted attempt remains eligible for owner-scoped cleanup.
const candidate = new Schema({
  owner: base.owner,
  objectKey: { ...base.objectKey, match: /^sv1\/files\/[a-f0-9-]{36}$/ },
  cleaning: Boolean,
  cleanupAt: { type: Date, required: true, index: true },
}, options);
export const Candidate = mongoose.model("DocumentCandidate", candidate);
