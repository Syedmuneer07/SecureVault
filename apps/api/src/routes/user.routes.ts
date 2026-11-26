import { Router } from "express";

import { authenticate } from "../middleware/auth.middleware.js";

import {
  synchronizeUser,
  getCurrentUser,
} from "../controllers/user.controller.js";

const router = Router();

router.post("/users/sync", authenticate, synchronizeUser);

router.get("/me", authenticate, getCurrentUser);

export default router;