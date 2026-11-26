import { getApps, initializeApp, cert } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import fs from "node:fs";
import path from "node:path";
import env from "../config/env.js";

if (getApps().length === 0) {
  if (!env.firebaseServiceAccount) {
    throw new Error(
      "FIREBASE_SERVICE_ACCOUNT_PATH is not configured"
    );
  }

  const serviceAccountPath = path.resolve(
    process.cwd(),
    env.firebaseServiceAccount
  );

  const serviceAccount = JSON.parse(
    fs.readFileSync(serviceAccountPath, "utf-8")
  );

  initializeApp({
    credential: cert(serviceAccount),
  });

  console.log("Firebase Admin initialized successfully");
}

export const adminAuth = getAuth();