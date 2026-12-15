import { z } from "zod";
import { generateEncryptionKey, encryptText, decryptText } from "./aes";
import { unwrapKey, wrapKey } from "./keyManagement";
import type { EncryptedPayload, WrappedKey } from "./types";
import type { Operation } from "./documents";

export type Kind = "links" | "credentials";
export type Identity = { id: string; revision: number };
export type Envelope = { key: WrappedKey; data: EncryptedPayload; secret?: EncryptedPayload };
export type Item = Identity & { envelope: Envelope };
export class InputError extends Error {}

export function website(value: string) {
  try {
    const url = new URL(value);
    if (/^https?:\/\/[^/]/i.test(value) && ["http:", "https:"].includes(url.protocol) &&
        !url.username && !url.password && !/[\s\\\u0000-\u001f]/.test(value)) return url.href;
  } catch { /* Show the same validation message for all invalid URLs. */ }
  throw new InputError("Enter a full HTTP or HTTPS URL without embedded credentials.");
}

const common = {
  title: z.string().trim().min(1).max(160),
  url: z.string().trim().max(2048),
  category: z.string().trim().min(1).max(80),
  favourite: z.boolean(),
  notes: z.string().max(3000),
};
const link = z.strictObject({ ...common, description: z.string().max(1000), tags: z.string().max(500) });
const account = z.strictObject({ ...common, username: z.string().max(512) });
export type Summary = z.infer<typeof link> | z.infer<typeof account>;
export type Row = Item & { fields: Summary };

export function validate(kind: Kind, fields: Summary) {
  const parsed = (kind === "links" ? link : account).safeParse(fields);
  if (!parsed.success) throw new InputError("Check the title, category and field lengths.");
  if (kind === "links" || parsed.data.url) website(parsed.data.url);
  if (new TextEncoder().encode(JSON.stringify(parsed.data)).length > 14320)
    throw new InputError("Shorten the notes or description.");
  return parsed.data;
}

function context(kind: Kind, { id, revision }: Identity, op: Operation, purpose: string) {
  return JSON.stringify(["securevault", 1, "record", kind, op.uid, id, revision, purpose]);
}

export function validatePassword(password?: string): asserts password is string {
  if (!password || new TextEncoder().encode(password).length > 6128)
    throw new InputError("Enter a password up to 6128 bytes.");
}

export async function encryptRecord(kind: Kind, target: Identity, fields: Summary, op: Operation, password?: string) {
  op.check();
  const data = validate(kind, fields);
  const key = await generateEncryptionKey(true, op);
  const wrapped = await wrapKey(key, op.getKey(), context(kind, target, op, "key"), op);
  const result: Envelope = {
    key: wrapped,
    data: await encryptText(JSON.stringify(data), key, context(kind, target, op, "fields"), op),
  };
  if (kind === "credentials") {
    validatePassword(password);
    result.secret = await encryptText(password, key, context(kind, target, op, "password"), op);
  }
  op.check();
  return result;
}

async function decryptPart(kind: Kind, item: Item, op: Operation, secret: boolean) {
  op.check();
  const key = await unwrapKey(item.envelope.key, op.getKey(), context(kind, item, op, "key"), ["decrypt"], false, op);
  const payload = secret ? item.envelope.secret : item.envelope.data;
  if (!payload) throw new Error("Missing ciphertext");
  const text = await decryptText(payload, key, context(kind, item, op, secret ? "password" : "fields"), op);
  op.check();
  return text;
}

export async function decryptRecord(kind: Kind, item: Item, op: Operation): Promise<Row> {
  const text = await decryptPart(kind, item, op, false);
  op.check();
  return { id: item.id, revision: item.revision, envelope: item.envelope,
    fields: validate(kind, JSON.parse(text)) };
}

export const decryptPassword = (item: Item, op: Operation) => decryptPart("credentials", item, op, true);
