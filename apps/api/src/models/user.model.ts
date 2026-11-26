import mongoose, { Schema } from "mongoose";
import type { InferSchemaType } from "mongoose";

const userSchema = new Schema(
  {
    firebaseUid: {
      type: String,
      required: true,
      unique: true,
      immutable: true,
    },

    email: {
      type: String,
      trim: true,
      default: null,
    },

    displayName: {
      type: String,
      trim: true,
      default: "",
    },

    photoURL: {
      type: String,
      default: "",
    },

    emailVerified: {
      type: Boolean,
      default: false,
    },

    role: {
      type: String,
      enum: ["user", "admin"],
      default: "user",
    },

    status: {
      type: String,
      enum: ["active", "suspended"],
      default: "active",
    },

    vaultInitialized: {
      type: Boolean,
      default: false,
    },

    lastLoginAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
  }
);

export type IUser = InferSchemaType<typeof userSchema>;

export const User = mongoose.model<IUser>(
  "User",
  userSchema
);