import mongoose from "mongoose";
import env from "./env.js";
import dns from "node:dns"
if (env.nodeEnv === "development") dns.setServers(['8.8.8.8', '1.1.1.1']);

export const connectDatabase = async (): Promise<void> => {
  if (!env.mongodbUri) {
    throw new Error("MONGODB_URI is not configured");
  }

  await mongoose.connect(env.mongodbUri, { serverSelectionTimeoutMS: 15000 });
  const hello = await mongoose.connection.db!.admin().command({ hello: 1 });
  if (!hello.setName && hello.msg !== "isdbgrid") throw new Error("MongoDB transactions required");
};
