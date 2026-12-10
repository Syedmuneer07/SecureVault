import { apiRequest } from "../lib/api";

import type { VaultConfig } from "../lib/crypto/types";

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

// Check whether the user's vault is initialized.
export const fetchVaultStatus = async (
    uid?: string,
    signal?: AbortSignal
): Promise<VaultStatusResponse> => {
    return apiRequest(
        "/vault/status",
        {
            method: "GET",
            signal,
        },
        uid
    );
};

// Save the encrypted vault configuration.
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

// Retrieve the encrypted vault configuration.
export const fetchVaultConfig = async (
    uid?: string,
    signal?: AbortSignal
): Promise<VaultConfigResponse> => {
    return apiRequest(
        "/vault/config",
        {
            method: "GET",
            cache: "no-store",
            signal,
        },
        uid
    );
};