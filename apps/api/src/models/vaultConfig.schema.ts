import { Schema } from "mongoose";

const wrappedKeySchema = new Schema(
  {
    version: {
      type: Number,
      required: true,
      enum: [1],
    },

    algorithm: {
      type: String,
      required: true,
      enum: ["AES-GCM"],
    },

    ciphertext: {
      type: String,
      required: true,
      minlength: 64,
      maxlength: 64,
    },

    iv: {
      type: String,
      required: true,
      minlength: 16,
      maxlength: 16,
    },
  },
  {
    _id: false,
    strict: "throw",
  }
);

const kdfSchema = new Schema(
  {
    algorithm: {
      type: String,
      required: true,
      enum: ["argon2id"],
    },

    salt: {
      type: String,
      required: true,
      minlength: 24,
      maxlength: 24,
    },

    memorySize: {
      type: Number,
      required: true,
      enum: [65536],
    },

    iterations: {
      type: Number,
      required: true,
      enum: [3],
    },

    parallelism: {
      type: Number,
      required: true,
      enum: [1],
    },

    hashLength: {
      type: Number,
      required: true,
      enum: [32],
    },
  },
  {
    _id: false,
    strict: "throw",
  }
);

export const vaultConfigSchema = new Schema(
  {
    version: {
      type: Number,
      required: true,
      enum: [1],
    },

    kdf: {
      type: kdfSchema,
      required: true,
    },

    wrappedVaultKey: {
      type: wrappedKeySchema,
      required: true,
    },

    recoveryWrappedVaultKey: {
      type: wrappedKeySchema,
      required: true,
    },
  },
  {
    _id: false,
    strict: "throw",
  }
);