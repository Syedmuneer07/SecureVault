import { isIP } from "node:net";
import dotenv from "dotenv";
import path from "node:path";

dotenv.config({
  quiet: true,
  path: path.resolve(process.cwd(), ".env"),
});

const env = {
  nodeEnv: process.env.NODE_ENV || "development",

  port: Number(process.env.PORT || 5000),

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
  
  trustedProxies: process.env.TRUSTED_PROXY_CIDRS?.trim()
    ? process.env.TRUSTED_PROXY_CIDRS.split(",").map(value => value.trim()) : [],
};

for (const cidr of env.trustedProxies) {
  const [ip, bits] = cidr.split("/");
  if (!isIP(ip) || !/^[^/]+\/[1-9]\d{0,2}$/.test(cidr) || Number(bits) > (isIP(ip) === 4 ? 32 : 128))
    throw new Error("Invalid trusted proxy range");
}

const origin = URL.parse(env.clientOrigin);
// This portfolio uses separate Render subdomains. Keep local development unchanged.
if (process.env.RENDER === "true") {
  if (env.nodeEnv !== "production")
    throw new Error("Render requires NODE_ENV=production");
  if (!process.env.CLIENT_ORIGIN)
    throw new Error("CLIENT_ORIGIN is missing on the Render Web Service");
  if (env.clientOrigin !== env.clientOrigin.trim() || /["']/.test(env.clientOrigin))
    throw new Error("Remove surrounding whitespace and quotes from CLIENT_ORIGIN");
  if (!/^https:\/\/[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.onrender\.com$/.test(env.clientOrigin))
    throw new Error("CLIENT_ORIGIN must be the HTTPS Render Static Site origin without a path or trailing slash");
  if (origin?.hostname === process.env.RENDER_EXTERNAL_HOSTNAME)
    throw new Error("CLIENT_ORIGIN points to this Web Service instead of the Static Site");
}
if (!origin || origin.origin !== env.clientOrigin || !["http:", "https:"].includes(origin.protocol) ||
    !["production","development","test"].includes(env.nodeEnv) ||
    (env.nodeEnv === "production" && (!process.env.CLIENT_ORIGIN || origin.protocol !== "https:" ||
      !env.firebaseProjectId.trim() || origin.hostname.endsWith(".invalid") ||
      !env.r2AccessKeyId.trim() || !env.r2SecretAccessKey.trim())) ||
    !Number.isInteger(env.port) || env.port < 1 || env.port > 65535 ||
    !/^mongodb(\+srv)?:\/\//.test(env.mongodbUri) || !env.firebaseServiceAccount ||
    !/^[a-f0-9]{32}$/i.test(env.r2AccountId) || !/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/.test(env.r2BucketName)) {
  throw new Error("Invalid server configuration");
}

export default env;
