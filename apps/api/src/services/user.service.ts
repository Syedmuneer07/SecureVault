import type { DecodedIdToken } from "firebase-admin/auth";
import { User } from "../models/user.model.js";

export const syncUser = async (
  firebaseUser: DecodedIdToken
) => {
  const update = {
    $set: {
      email: firebaseUser.email ?? null,
      displayName: firebaseUser.name ?? "",
      photoURL: firebaseUser.picture ?? "",
      emailVerified: firebaseUser.email_verified ?? false,
      lastLoginAt: new Date(),
    },

    $setOnInsert: {
      firebaseUid: firebaseUser.uid,
      role: "user",
      status: "active",
      vaultInitialized: false,
    },
  };

  try {
    return await User.findOneAndUpdate(
      { firebaseUid: firebaseUser.uid },
      update,
      {
        upsert: true,
        returnDocument: "after",
        runValidators: true,
        setDefaultsOnInsert: true,
      }
    );
  } catch (error) {
    // Handle concurrent requests creating the same user.
    if ((error as { code?: number }).code === 11000) {
      return await User.findOneAndUpdate(
        { firebaseUid: firebaseUser.uid },
        { $set: update.$set },
        {
          returnDocument: "after",
          runValidators: true,
        }
      );
    }

    throw error;
  }
};