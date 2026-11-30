import { User } from "../models/user.model.js";

import type {
  VaultConfigInput,
} from "../validators/vault.validator.js";

// Initialize the vault exactly once.
export const initializeVault = async (
  userId: string,
  firebaseUid: string,
  config: VaultConfigInput
) => {
  return User.findOneAndUpdate(
    {
      _id: userId,
      firebaseUid,
      status: "active",
      vaultInitialized: false,

      // Prevent overwriting an existing configuration.
      vaultConfig: { $exists: false },
    },

    {
      $set: {
        vaultConfig: config,
        vaultInitialized: true,
        vaultInitializedAt: new Date(),
      },
    },

    {
      new: true,
      runValidators: true,
      upsert: false,
    }
  ).select(
    "_id vaultInitialized vaultInitializedAt"
  );
};

// Retrieve the encrypted vault configuration.
export const getVaultConfig = async (
  userId: string,
  firebaseUid: string
) => {
  return User.findOne({
    _id: userId,
    firebaseUid,
    status: "active",
    vaultInitialized: true,
  })
    .select("vaultInitialized +vaultConfig")
    .lean();
};

// Retrieve vault status without key envelopes.
export const getVaultStatus = async (
  userId: string,
  firebaseUid: string
) => {
  return User.findOne({
    _id: userId,
    firebaseUid,
    status: "active",
  })
    .select(
      "vaultInitialized vaultInitializedAt"
    )
    .lean();
};