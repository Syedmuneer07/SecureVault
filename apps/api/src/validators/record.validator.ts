import { z } from "zod";

export type Kind = "links" | "credentials";
export const limit = 1000;
export const identifier = z.uuidv4();
export const page = z.strictObject({ before: z.string().regex(/^[a-f0-9]{24}$/).optional() });
export const revision = z.int().min(0).max(2147483646);
const binary = (min: number, max = min) => z.string().max(Math.ceil(max / 3) * 4)
  .refine(value => {
    const bytes = Buffer.from(value, "base64");
    return bytes.length >= min && bytes.length <= max && bytes.toString("base64") === value;
  });
const format = { version: z.literal(1), algorithm: z.literal("AES-GCM"), iv: binary(12) };
const payload = (max: number) => z.strictObject({ ...format, ciphertext: binary(17, max) });
const common = {
  key: z.strictObject({ ...format, ciphertext: binary(48) }),
  data: payload(14336),
};
export const envelope = (kind: Kind) => kind === "links" ? z.strictObject(common)
  : z.strictObject({ ...common, secret: payload(6144) }).refine(v => v.data.iv !== v.secret.iv);
export const write = (kind: Kind) => z.strictObject({ revision, envelope: envelope(kind) });
export type Write = z.infer<ReturnType<typeof write>>;
