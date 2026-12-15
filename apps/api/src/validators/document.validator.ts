import { z } from "zod";

export const maxSize = 25 * 1024 ** 2;
export const quota = 1024 ** 3;
export const id = z.uuidv4();
export const create = z.strictObject({ plaintextSize: z.int().min(1).max(maxSize) });
export const page = z.strictObject({ before: z.string().regex(/^[0-9a-f]{24}$/).optional() });
const binary = (min: number, max = min) => z.base64().max(4 * Math.ceil(max / 3))
  .refine(value => {
    const bytes = Buffer.from(value, "base64");
    return bytes.length >= min && bytes.length <= max && bytes.toString("base64") === value;
  });
const format = { version: z.literal(1), algorithm: z.literal("AES-GCM"), iv: binary(12) };
const wrapped = z.strictObject({ ...format, ciphertext: binary(48) });
export const metadata = z.strictObject({
  key: wrapped,
  payload: z.strictObject({ ...format, ciphertext: binary(17, 4096) }),
});
export const update = z.strictObject({ metadata });
export const complete = z.strictObject({
  ...format, wrappedFileKey: wrapped, metadata, digest: binary(32),
});
export type Envelope = z.infer<typeof complete>;
