import { accountLimit } from "../middleware/security.js";
import { Router, type RequestHandler } from "express";
import { z } from "zod";
import { authenticate } from "../middleware/auth.middleware.js";
import { requireActiveAccount, requireInitializedVault } from "../middleware/account.middleware.js";
import { identifier, page, revision, write, type Kind } from "../validators/record.validator.js";
import { records, RecordError } from "../services/record.service.js";

const empty = z.strictObject({});
export function recordRoutes(kind: Kind) {
  const router = Router();
  router.use((_req, res, next) => { res.set("Cache-Control", "no-store"); next(); });
  router.use(authenticate, accountLimit(240), requireActiveAccount, requireInitializedVault);
  const handle: RequestHandler = async (req, res) => {
    try {
      const service = records(req.user!.uid, kind);
      const id = req.params.id === undefined ? undefined : identifier.parse(req.params.id);
      if (id || req.method !== "GET") empty.parse(req.query);
      if (req.method !== "PUT" && req.method !== "DELETE" && req.body !== undefined) empty.parse(req.body);
      let result;
      if (!id) result = req.method === "POST" ? await service.reserve() : await service.list(page.parse(req.query).before);
      else if (req.method === "PUT") result = await service.save(id, write(kind).parse(req.body));
      else if (req.method === "DELETE") result = await service.remove(id, z.strictObject({ revision }).parse(req.body).revision);
      else result = await service.read(id);
      res.json({ success: true, ...result });
    } catch (error) {
      if (error instanceof z.ZodError) res.status(400).json({ success: false, code: "INVALID_REQUEST" });
      else if (error instanceof RecordError) res.status(error.status).json({ success: false, code: error.code });
      else res.status(503).json({ success: false, code: "RECORD_OPERATION_FAILED" });
    }
  };
  router.route("/").get(handle).post(accountLimit(30), handle);
  router.route("/:id").get(handle).put(accountLimit(60), handle).delete(accountLimit(60), handle);
  return router;
}
