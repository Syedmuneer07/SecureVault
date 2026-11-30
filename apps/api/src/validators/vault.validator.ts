import { z } from "zod";

// Validate canonical Base64 and decoded byte length.
const base64OfLength = (expectedBytes: number) => {
  const expectedLength =
    4 * Math.ceil(expectedBytes / 3);

  return z
    .string()
    .length(expectedLength)
    .refine(
      (value) => {
        try {
          const decoded = Buffer.from(value, "base64");

          return (
            decoded.length === expectedBytes &&
            decoded.toString("base64") === value
          );
        } catch {
          return false;
        }
      },
      {
        message: "Invalid Base64 encoding or byte length",
      }
    );
};

export const wrappedKeyValidator = z
  .object({
    version: z.literal(1),

    algorithm: z.literal("AES-GCM"),

    ciphertext: base64OfLength(48),

    iv: base64OfLength(12),
  })
  .strict();

export const kdfValidator = z
  .object({
    algorithm: z.literal("argon2id"),

    salt: base64OfLength(16),

    memorySize: z.literal(65536),

    iterations: z.literal(3),

    parallelism: z.literal(1),

    hashLength: z.literal(32),
  })
  .strict();

export const vaultConfigValidator = z
  .object({
    version: z.literal(1),

    kdf: kdfValidator,

    wrappedVaultKey: wrappedKeyValidator,

    recoveryWrappedVaultKey: wrappedKeyValidator,
  })
  .strict();

export type VaultConfigInput = z.infer<
  typeof vaultConfigValidator
>;