import { accountLimit, noInput } from "../middleware/security.js";
import { Router } from "express";

import { authenticate } from "../middleware/auth.middleware.js";

import {
  synchronizeUser,
  getCurrentUser,
} from "../controllers/user.controller.js";

const router = Router();

router.post("/users/sync", authenticate, accountLimit(15), noInput, synchronizeUser);

router.get("/me", authenticate, accountLimit(90), noInput, getCurrentUser);

export default router;