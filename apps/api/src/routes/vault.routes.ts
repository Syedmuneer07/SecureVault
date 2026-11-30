import { Router } from "express";

import {
  authenticate,
} from "../middleware/auth.middleware.js";

import {
  requireActiveAccount,
  requireInitializedVault,
} from "../middleware/account.middleware.js";

import {
  validateBody,
} from "../middleware/validate.middleware.js";

import {
  vaultConfigValidator,
} from "../validators/vault.validator.js";

import {
  initializeVaultController,
  getVaultConfigController,
  getVaultStatusController,
} from "../controllers/vault.controller.js";

const router = Router();

// Prevent caching of sensitive vault responses.
router.use((_req, res, next) => {
  res.setHeader("Cache-Control", "no-store");
  next();
});

// All vault routes require authentication.
router.use(authenticate);
router.use(requireActiveAccount);

// Check initialization status.
router.get(
  "/status",
  getVaultStatusController
);

// Initialize a new vault.
router.post(
  "/config",
  validateBody(vaultConfigValidator),
  initializeVaultController
);

// Retrieve encrypted vault configuration.
router.get(
  "/config",
  requireInitializedVault,
  getVaultConfigController
);

export default router;