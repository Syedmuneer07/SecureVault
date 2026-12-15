import { randomUUID } from "node:crypto";
import type { ErrorRequestHandler, RequestHandler } from "express";
import { rateLimit } from "express-rate-limit";

export const requestContext: RequestHandler = (req, res, next) => {
  const requestId = randomUUID();
  const start = performance.now();
  res.set({
    "X-Request-ID": requestId,
    "Cache-Control": "no-store",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
  });
  res.once("finish", () => {
    // Deliberately omit paths, query strings, headers, account identifiers and exception text.
    console.info(JSON.stringify({ event: "http", requestId, method: req.method,
      status: res.statusCode, ms: Math.round(performance.now() - start) }));
  });
  next();
};

const base = {
  windowMs: 60000,
  standardHeaders: "draft-8" as const,
  legacyHeaders: false,
  message: { success: false, code: "RATE_LIMITED" },
};

export function ipLimit(limit: number, failuresOnly = false) {
  return rateLimit({ ...base, limit, skipSuccessfulRequests: failuresOnly,
    // Express trusts only the socket peer. Ignore forwarded headers from all clients.
    validate: { xForwardedForHeader: false, forwardedHeader: false } });
}

export function accountLimit(limit: number): RequestHandler {
  return rateLimit({ ...base, limit, keyGenerator: req => "account:" + req.user!.uid });
}

export const noInput: RequestHandler = (req, res, next) => {
  if (Object.keys(req.query).length || (req.body !== undefined &&
      (!req.body || Array.isArray(req.body) || Object.keys(req.body).length))) {
    res.status(400).json({ success: false, code: "INVALID_REQUEST" });
    return;
  }
  next();
};

export const handleError: ErrorRequestHandler = (error, _req, res, _next) => {
  if (res.headersSent) { res.end(); return; }
  const status = [400, 413, 415].includes(error?.status) ? error.status : 500;
  const code = status === 413 ? "BODY_TOO_LARGE" : status === 415 ? "UNSUPPORTED_MEDIA_TYPE"
    : status === 400 ? "INVALID_REQUEST" : "INTERNAL_ERROR";
  res.status(status).json({ success: false, code });
};
