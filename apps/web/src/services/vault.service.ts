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

export const fetchVaultStatus = async (
  uid?: string,
  signal?: AbortSignal
): Promise<VaultStatusResponse> => {
  return apiRequest(
    "/vault/status",
    {
      signal,
    },
    uid
  );
};

export const saveVaultConfig = async (
  config: VaultConfig,
  uid?: string
): Promise<VaultInitializeResponse> => {
  return apiRequest(
    "/vault/config",
    {
      method: "POST",

      headers: {
        "Content-Type": "application/json",
      },

      body: JSON.stringify(config),
    },
    uid
  );
};

export const fetchVaultConfig = async (
  uid?: string
): Promise<VaultConfigResponse> => {
  return apiRequest(
    "/vault/config",
    {},
    uid
  );
};