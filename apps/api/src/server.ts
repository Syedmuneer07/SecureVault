import { RecordModel } from "./models/record.model.js";
import { recordRoutes } from "./routes/record.routes.js";
import documentRoutes from "./routes/document.routes.js";
import { startCleanup } from "./services/document.service.js";
import { Candidate, Upload, VaultDocument } from "./models/document.model.js";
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

app.use("/api/v1/credentials", recordRoutes("credentials"));
app.use("/api/v1/links", recordRoutes("links"));
app.use("/api/v1/documents", documentRoutes);
app.use(((error, _req, res, _next) => {
  res.status(error?.status === 413 ? 413 : 400).json({ success: false, code: "INVALID_REQUEST" });
}) as express.ErrorRequestHandler);

const startServer = async (): Promise<void> => {
  try {
    await connectDatabase();

    await Promise.all([RecordModel.init(), User.init(), Upload.init(), Candidate.init(), VaultDocument.init()]);

    await checkR2Connection();
    startCleanup();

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