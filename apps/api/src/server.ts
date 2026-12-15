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
  server.listen(env.port, () => {
    startCleanup();
    console.info(JSON.stringify({ event: "api_ready" }));
  });
}
startServer().catch(() => {
  console.error(JSON.stringify({ event: "startup_failed" }));
  process.exit(1);
});
