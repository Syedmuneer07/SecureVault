import express from "express";
import cors from "cors";
import helmet from "helmet";

import env from "./config/env.js";

import {
  connectDatabase,
} from "./config/database.js";

import {
  checkR2Connection,
} from "./services/r2Storage.service.js";

import { User } from "./models/user.model.js";

import userRoutes from "./routes/user.routes.js";
import vaultRoutes from "./routes/vault.routes.js";

const app = express();

app.disable("x-powered-by");

app.use(helmet());

app.use(
  cors({
    origin: env.clientOrigin,
  })
);

app.use(express.json({ limit: "32kb" }));

app.get("/health", (_req, res) => {
  res.status(200).json({
    success: true,
    message: "SecureVault API is running",
    environment: env.nodeEnv,
  });
});

app.use("/api/v1", userRoutes);

app.use("/api/v1/vault", vaultRoutes);

const startServer = async (): Promise<void> => {
  try {
    await connectDatabase();

    await User.init();

    await checkR2Connection();

    app.listen(env.port, () => {
      console.log(
        `SecureVault API running on http://localhost:${env.port}`
      );
    });
  } catch (error) {
    console.error(
      "Server startup failed:",
      error instanceof Error
        ? error.message
        : "Unknown error"
    );

    process.exit(1);
  }
};

startServer();