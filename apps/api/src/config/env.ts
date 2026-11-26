import dotenv from "dotenv";
import path from "node:path";

dotenv.config({
  path: path.resolve(process.cwd(), ".env"),
});

const env = {
  nodeEnv: process.env.NODE_ENV || "development",

  port: Number(process.env.PORT) || 5000,

  clientOrigin:
    process.env.CLIENT_ORIGIN || "http://localhost:5173",

  mongodbUri: process.env.MONGODB_URI || "",

  firebaseProjectId:
    process.env.FIREBASE_PROJECT_ID || "",

  firebaseServiceAccount:
    process.env.FIREBASE_SERVICE_ACCOUNT_PATH || "",

  r2AccountId: process.env.R2_ACCOUNT_ID || "",

  r2BucketName: process.env.R2_BUCKET_NAME || "",

  r2AccessKeyId: process.env.R2_ACCESS_KEY_ID || "",

  r2SecretAccessKey: process.env.R2_SECRET_ACCESS_KEY || "",

  r2PresignedUrlExpiry: Number(
    process.env.R2_PRESIGNED_URL_EXPIRY || 300
  ),
  
  maxFileSizeMB: Number(
    process.env.MAX_FILE_SIZE_MB || 25
  ),
};
console.log("Working directory:", process.cwd());

console.log(
  "Firebase environment variable:",
  process.env.FIREBASE_SERVICE_ACCOUNT_PATH
);

console.log(
  "Firebase config value:",
  env.firebaseServiceAccount
);

export default env;