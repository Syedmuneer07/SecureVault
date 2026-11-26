import express from "express";
import cors from "cors";
import helmet from "helmet";

import env from "./config/env.js";
import { connectDatabase } from "./config/database.js";
import userRoutes from "./routes/user.routes.js";
import { checkR2Connection } from "./services/r2Storage.service.js";
import { User } from "./models/user.model.js";

const app = express();

app.use(helmet());

app.use(
  cors({
    origin: env.clientOrigin,
  })
);

app.use(express.json());

// Public route
app.get("/health", (_req, res) => {
  res.json({
    success: true,
    message: "SecureVault API is running",
    environment: env.nodeEnv,
  });
});

// User routes
app.use("/api/v1", userRoutes);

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