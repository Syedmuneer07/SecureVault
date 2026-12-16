import { getApp, getApps, initializeApp, cert } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import fs from "node:fs";
import path from "node:path";
import env from "../config/env.js";

function initializeAdmin() {
  if (getApps().length) return getApp();
  const file = path.resolve(process.cwd(), env.firebaseServiceAccount);
  let contents: string;
  try {
    contents = fs.readFileSync(file, "utf8");
  } catch (error) {
    // Never forward filesystem paths, JSON excerpts or SDK exception messages.
    if ((error as NodeJS.ErrnoException).code === "ENOENT")
      throw new Error("FIREBASE_FILE_MISSING: check FIREBASE_SERVICE_ACCOUNT_PATH and secret filename");
    throw new Error("FIREBASE_FILE_UNREADABLE: check secret file permissions and mount");
  }
  if (!contents.trim()) throw new Error("FIREBASE_FILE_EMPTY");
  let account;
  try {
    account = JSON.parse(contents);
  } catch {
    throw new Error("FIREBASE_INVALID_JSON: use the original service account JSON file");
  }
  if (account?.type !== "service_account" || typeof account.project_id !== "string" ||
      !account.project_id.trim() || typeof account.client_email !== "string" ||
      !account.client_email.trim() || typeof account.private_key !== "string" || !account.private_key.trim())
    throw new Error("FIREBASE_INVALID_SERVICE_ACCOUNT: missing or invalid service account fields");
  if (env.firebaseProjectId && env.firebaseProjectId !== account.project_id)
    throw new Error("FIREBASE_PROJECT_MISMATCH: check FIREBASE_PROJECT_ID against project_id");
  try {
    return initializeApp({ credential: cert(file), projectId: account.project_id });
  } catch {
    throw new Error("FIREBASE_SDK_REJECTED: verify the service account file and private key format");
  }
}

export const adminAuth = getAuth(initializeAdmin());
