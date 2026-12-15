import { getApp, getApps, initializeApp, cert } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import fs from "node:fs";
import path from "node:path";
import env from "../config/env.js";

function initializeAdmin() {
  if (getApps().length) return getApp();
  try {
    const file = path.resolve(process.cwd(), env.firebaseServiceAccount);
    const account = JSON.parse(fs.readFileSync(file, "utf8"));
    if (account.type !== "service_account" || !account.project_id ||
        (env.firebaseProjectId && env.firebaseProjectId !== account.project_id)) throw new Error();
    // Use the Admin SDK's supported file form, not GoogleAuth.fromJSON.
    return initializeApp({ credential: cert(file), projectId: account.project_id });
  } catch {
    throw new Error("Invalid Firebase Admin configuration");
  }
}

export const adminAuth = getAuth(initializeAdmin());
