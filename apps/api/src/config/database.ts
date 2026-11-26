import mongoose from "mongoose";
import env from "./env.js";
import dns from "node:dns"
dns.setServers(['8.8.8.8', '1.1.1.1']);

export const connectDatabase = async (): Promise<void> => {
  if (!env.mongodbUri) {
    throw new Error("MONGODB_URI is not configured");
  }

  try {
    await mongoose.connect(env.mongodbUri);

    console.log("MongoDB connected successfully");
  } catch (error) {
    console.error("MongoDB connection failed:", error);
    process.exit(1);
  }
};