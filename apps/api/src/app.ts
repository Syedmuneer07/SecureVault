import express from "express";
import cors from "cors";
import helmet from "helmet";
import env from "./config/env.js";
import { handleError, ipLimit, requestContext } from "./middleware/security.js";
import userRoutes from "./routes/user.routes.js";
import vaultRoutes from "./routes/vault.routes.js";
import { recordRoutes } from "./routes/record.routes.js";
import documentRoutes from "./routes/document.routes.js";

export const app = express();
app.disable("x-powered-by");
app.disable("etag");
app.set("trust proxy", env.trustedProxies?.length ? env.trustedProxies : false);
app.use(requestContext);
app.use(
  helmet({
    contentSecurityPolicy: {
      useDefaults: false,
      directives: {
        defaultSrc: ["'none'"],
        frameAncestors: ["'none'"],
        baseUri: ["'none'"],
        formAction: ["'none'"],
      },
    },
    frameguard: { action: "deny" },
    strictTransportSecurity:
      env.nodeEnv === "production"
        ? { maxAge: 31536000, includeSubDomains: false }
        : false,
    referrerPolicy: { policy: "no-referrer" },
  }),
);
app.use(ipLimit(600), ipLimit(60, true));
app.use((req, res, next) => {
  if (
    req.headers.origin !== undefined &&
    req.headers.origin !== env.clientOrigin
  ) {
    res.status(403).json({ success: false, code: "ORIGIN_DENIED" });
    return;
  }
  next();
});
app.use(
  cors({
    origin: env.clientOrigin,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
    allowedHeaders: ["Authorization", "Content-Type"],
    exposedHeaders: ["X-Request-ID", "Retry-After"],
  }),
);
app.use((req, res, next) => {
  if (
    (req.headers["transfer-encoding"] ||
      Number(req.headers["content-length"]) > 0) &&
    !req.is("application/json")
  ) {
    res.status(415).json({ success: false, code: "UNSUPPORTED_MEDIA_TYPE" });
    return;
  }
  next();
});
app.use(express.json({ limit: "32kb", inflate: false }));
app.get("/health", (_req, res) => {
  res.json({ success: true });
});
app.use("/api/v1", userRoutes);
app.use("/api/v1/vault", vaultRoutes);
app.use("/api/v1/credentials", recordRoutes("credentials"));
app.use("/api/v1/links", recordRoutes("links"));
app.use("/api/v1/documents", documentRoutes);
app.use((_req, res) => {
  res.status(404).json({ success: false, code: "NOT_FOUND" });
});
app.use(handleError);
