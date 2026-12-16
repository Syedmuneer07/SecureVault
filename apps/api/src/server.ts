import mongoose from "mongoose";
import { r2Client } from "./config/r2.js";
import { createServer } from "node:http";
import { app } from "./app.js";
import env from "./config/env.js";
import { connectDatabase } from "./config/database.js";
import { checkR2Connection } from "./services/r2Storage.service.js";
import { startCleanup } from "./services/document.service.js";
import { RecordModel } from "./models/record.model.js";
import { Candidate, Upload, VaultDocument } from "./models/document.model.js";
import { User } from "./models/user.model.js";

async function startServer() {
  await connectDatabase();
  await Promise.all([RecordModel.init(), User.init(), Upload.init(), Candidate.init(), VaultDocument.init()]);
  await checkR2Connection();
  const server = createServer({ requestTimeout: 30000, headersTimeout: 15000, keepAliveTimeout: 5000 }, app);
  server.setTimeout(240000);
  server.on("error", () => {
    console.error(JSON.stringify({ event: "listen_failed" }));
    process.exit(1);
  });
  server.listen(env.port, "0.0.0.0", () => {
    const stopCleanup = startCleanup();
    let draining = false;
    function shutdown() {
      if (draining) return;
      draining = true;
      const deadline = setTimeout(() => process.exit(1), 25000);
      const drained = new Promise<void>((resolve, reject) =>
        server.close(error => error ? reject(error) : resolve()));
      void Promise.all([drained, stopCleanup()])
        .then(() => mongoose.disconnect())
        .then(() => {
          r2Client.destroy();
          clearTimeout(deadline);
          console.info(JSON.stringify({ event: "api_stopped" }));
        })
        .catch(() => {
          console.error(JSON.stringify({ event: "shutdown_failed" }));
          process.exit(1);
        });
    }
    process.once("SIGTERM", shutdown);
    process.once("SIGINT", shutdown);
    console.info(JSON.stringify({ event: "api_ready" }));
  });
}
startServer().catch(() => {
  console.error(JSON.stringify({ event: "startup_failed" }));
  process.exit(1);
});
