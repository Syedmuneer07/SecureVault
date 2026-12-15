import { expect, it, vi } from "vitest";
import { AuthLifecycle } from "../security/authSession";
import { createVault, unlockVault } from "./vaultCrypto";

const state = vi.hoisted(() => ({ controller: new AbortController(), wrap: vi.fn() }));
vi.mock("./keyDerivation", () => ({ createKdfConfig: () => ({}), deriveKeyFromPassword: async () => ({}) }));
vi.mock("./keyManagement", () => ({
  generateVaultKey: async () => { state.controller.abort(); return {}; },
  wrapKey: state.wrap,
}));
it("stops setup before wrapping if the session ends during key generation", async () => {
  await expect(createVault("synthetic fixture", "dummy", state.controller.signal))
    .rejects.toMatchObject({ name: "AbortError" });
  expect(state.wrap).not.toHaveBeenCalled();
});

it("discards a pending password derivation at logout", async () => {
  const auth = new AuthLifecycle();
  const config = { version: 1 } as Parameters<typeof unlockVault>[1];
  const pending = unlockVault("synthetic fixture", config, "dummy", auth.signal);
  auth.blockLogout();
  await expect(pending).rejects.toMatchObject({ name: "AbortError" });
});
