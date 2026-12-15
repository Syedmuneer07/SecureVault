import { accountLimit } from "../middleware/security.js";
import { Router, type RequestHandler } from "express";
import { z } from "zod";
import { authenticate } from "../middleware/auth.middleware.js";
import { requireActiveAccount, requireInitializedVault } from "../middleware/account.middleware.js";
import * as schema from "../validators/document.validator.js";
import * as docs from "../services/document.service.js";

const router = Router();
router.use((_req, res, next) => { res.set("Cache-Control", "no-store"); next(); });
router.use(authenticate, accountLimit(240), requireActiveAccount, requireInitializedVault);

type Input = { owner: string; id: string; body: unknown; before?: string };
function handler(work: (input: Input) => Promise<unknown>, body = false, list = false): RequestHandler {
  return async (req, res) => {
    try {
      const owner = req.user!.uid;
      const id = req.params.id === undefined ? "" : schema.id.parse(req.params.id);
      const empty = z.strictObject({});
      if (!body && req.body !== undefined) empty.parse(req.body);
      const { before } = list ? schema.page.parse(req.query) : { ...empty.parse(req.query), before: undefined };
      const data = await work({ owner, id, body: req.body, before });
      res.json({ success: true, ...(data ?? {}) });
    } catch (error) {
      if (error instanceof z.ZodError) res.status(400).json({ success: false, code: "INVALID_REQUEST" });
      else if (error instanceof docs.DocumentError) res.status(error.status).json({ success: false, code: error.code });
      else res.status(503).json({ success: false, code: "DOCUMENT_OPERATION_FAILED" });
    }
  };
}
router.post("/uploads", accountLimit(30), handler(({ owner, body }) => docs.reserve(owner, schema.create.parse(body).plaintextSize), true));
router.post("/uploads/:id/complete", accountLimit(30), handler(({ owner, id, body }) => docs.publish(owner, id, schema.complete.parse(body)), true));
router.delete("/uploads/:id", handler(({ owner, id }) => docs.cancel(owner, id)));
router.get("/", handler(({ owner, before }) => docs.list(owner, before), false, true));
router.get("/usage", handler(({ owner }) => docs.usage(owner)));
router.get("/:id", handler(({ owner, id }) => docs.details(owner, id)));
router.post("/:id/download", accountLimit(90), handler(({ owner, id }) => docs.details(owner, id, true)));
router.patch("/:id", handler(({ owner, id, body }) => docs.rename(owner, id, schema.update.parse(body).metadata), true));
router.delete("/:id", handler(({ owner, id }) => docs.erase(owner, id)));
export default router;
