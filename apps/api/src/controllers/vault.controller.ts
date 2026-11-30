import type { Request, Response } from "express";

import {
  initializeVault,
  getVaultConfig,
  getVaultStatus,
} from "../services/vault.service.js";

import type {
  VaultConfigInput,
} from "../validators/vault.validator.js";

// POST /vault/config
export const initializeVaultController = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const user = req.appUser;

    if (!user) {
      res.status(401).json({
        success: false,
        message: "Authentication required",
      });

      return;
    }

    if (user.vaultInitialized) {
      res.status(409).json({
        success: false,
        message: "Vault is already initialized",
        code: "VAULT_ALREADY_INITIALIZED",
      });

      return;
    }

    const config = req.body as VaultConfigInput;

    const result = await initializeVault(
      user.id,
      user.firebaseUid,
      config
    );

    if (!result) {
      res.status(409).json({
        success: false,
        message: "Vault initialization conflict",
        code: "VAULT_INITIALIZATION_CONFLICT",
      });

      return;
    }

    res.status(201).json({
      success: true,
      message: "Vault initialized successfully",
      vaultInitialized: true,
      vaultInitializedAt: result.vaultInitializedAt,
    });
  } catch {
    res.status(500).json({
      success: false,
      message: "Unable to initialize vault",
    });
  }
};

// GET /vault/config
export const getVaultConfigController = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const user = req.appUser;

    if (!user) {
      res.status(401).json({
        success: false,
        message: "Authentication required",
      });

      return;
    }

    const result = await getVaultConfig(
      user.id,
      user.firebaseUid
    );

    if (!result || !result.vaultConfig) {
      res.status(404).json({
        success: false,
        message: "Vault configuration unavailable",
      });

      return;
    }

    res.status(200).json({
      success: true,
      config: result.vaultConfig,
    });
  } catch {
    res.status(500).json({
      success: false,
      message: "Unable to retrieve vault configuration",
    });
  }
};

// GET /vault/status
export const getVaultStatusController = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const user = req.appUser;

    if (!user) {
      res.status(401).json({
        success: false,
        message: "Authentication required",
      });

      return;
    }

    const result = await getVaultStatus(
      user.id,
      user.firebaseUid
    );

    if (!result) {
      res.status(403).json({
        success: false,
        message: "Account unavailable",
      });

      return;
    }

    res.status(200).json({
      success: true,
      vaultInitialized: result.vaultInitialized,
      vaultInitializedAt: result.vaultInitializedAt,
    });
  } catch {
    res.status(500).json({
      success: false,
      message: "Unable to retrieve vault status",
    });
  }
};