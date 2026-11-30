import { apiRequest } from "../lib/api";

import type {
  VaultConfig,
} from "../lib/crypto/types";

export interface VaultStatusResponse {
  success: boolean;
  vaultInitialized: boolean;
  vaultInitializedAt: string | null;
}

export interface VaultConfigResponse {
  success: boolean;
  config: VaultConfig;
}

export interface VaultInitializeResponse {
  success: boolean;
  message: string;
  vaultInitialized: boolean;
  vaultInitializedAt: string;
}

export const fetchVaultStatus =
  async (): Promise<VaultStatusResponse> => {
    return apiRequest("/vault/status", {
      cache: "no-store",
    });
  };

export const saveVaultConfig = async (
  config: VaultConfig
): Promise<VaultInitializeResponse> => {
  return apiRequest("/vault/config", {
    method: "POST",

    headers: {
      "Content-Type": "application/json",
    },

    body: JSON.stringify(config),

    cache: "no-store",
  });
};

export const fetchVaultConfig =
  async (): Promise<VaultConfigResponse> => {
    return apiRequest("/vault/config", {
      cache: "no-store",
    });
  };