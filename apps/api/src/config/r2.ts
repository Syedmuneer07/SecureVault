import { S3Client } from "@aws-sdk/client-s3";
import env from "./env.js";

if (
  !env.r2AccountId ||
  !env.r2BucketName ||
  !env.r2AccessKeyId ||
  !env.r2SecretAccessKey
) {
  throw new Error(
    "Cloudflare R2 configuration is incomplete"
  );
}

if (
  !Number.isInteger(env.r2PresignedUrlExpiry) ||
  env.r2PresignedUrlExpiry < 1 ||
  env.r2PresignedUrlExpiry > 900
) {
  throw new Error("Invalid presigned URL expiry");
}

export const r2Client = new S3Client({
  region: "auto",

  endpoint:
    `https://${env.r2AccountId}.r2.cloudflarestorage.com`,

  credentials: {
    accessKeyId: env.r2AccessKeyId,
    secretAccessKey: env.r2SecretAccessKey,
  },

  requestChecksumCalculation: "WHEN_REQUIRED",
  responseChecksumValidation: "WHEN_REQUIRED",
});

export const R2_BUCKET = env.r2BucketName;