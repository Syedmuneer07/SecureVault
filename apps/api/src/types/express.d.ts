import type { DecodedIdToken } from "firebase-admin/auth";

declare global {
  namespace Express {
    interface Request {
      user?: DecodedIdToken;

      appUser?: {
        id: string;
        firebaseUid: string;
        role: "user" | "admin";
        status: "active" | "suspended";
        vaultInitialized: boolean;
      };
    }
  }
}

export {};