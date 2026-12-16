import { beforeEach, expect, it, vi } from "vitest";
import type { User } from "firebase/auth";
import { browserPopupRedirectResolver, GoogleAuthProvider } from "firebase/auth";
import { auth } from "./auth";
import { authSession } from "../security/authSession";
import { authorizeLink, googleError, googleSignIn } from "./google";

const sdk = vi.hoisted(() => ({
  popup: vi.fn(), link: vi.fn(), confirm: vi.fn(), remove: vi.fn(), before: vi.fn(),
}));
vi.mock("./auth", () => ({ auth: { currentUser: null } }));
vi.mock("firebase/auth", async importOriginal => ({
  ...await importOriginal<typeof import("firebase/auth")>(),
  beforeAuthStateChanged: sdk.before, signInWithPopup: sdk.popup,
  linkWithPopup: sdk.link, reauthenticateWithCredential: sdk.confirm,
}));

const owner = { uid: "owner", email: "test@example.invalid", providerData: [{ providerId: "password" }] } as User;
function observe(user: User | null) {
  Object.assign(auth, { currentUser: user });
  authSession.observe(user);
}
function prepare() {
  observe(owner);
  return authorizeLink(owner, authSession.generation, "synthetic");
}
beforeEach(() => {
  vi.resetAllMocks();
  authSession.finishLogout();
  observe(null);
  sdk.before.mockReturnValue(sdk.remove);
  sdk.confirm.mockResolvedValue({ user: owner });
  sdk.link.mockResolvedValue({ user: owner });
});

it("uses the popup resolver and account chooser without adding Google API scopes", async () => {
  sdk.popup.mockResolvedValue({ user: owner, credential: { accessToken: "discard" } });
  expect(await googleSignIn()).toBeUndefined();
  expect(sdk.popup).toHaveBeenCalledWith(auth, expect.any(GoogleAuthProvider), browserPopupRedirectResolver);
  const provider = sdk.popup.mock.calls[0][1];
  expect(provider.getCustomParameters()).toEqual({ prompt: "select_account" });
  expect(provider.getScopes()).toEqual(new GoogleAuthProvider().getScopes());
  expect(sdk.remove).toHaveBeenCalledOnce();
});

it("blocks stale popup commits after a session change", async () => {
  sdk.popup.mockImplementation(async () => {
    observe(owner);
    sdk.before.mock.calls[0][1]({ uid: "other" });
  });
  await expect(googleSignIn()).rejects.toThrow();
  expect(sdk.remove).toHaveBeenCalledOnce();
});

it("never uses sign-in to link an already active user", async () => {
  observe(owner);
  await expect(googleSignIn()).rejects.toThrow();
  expect(sdk.popup).not.toHaveBeenCalled();
});

it("requires password proof before linking to the exact current Firebase user", async () => {
  const link = await prepare();
  expect(sdk.confirm).toHaveBeenCalledWith(owner, expect.objectContaining({ providerId: "password" }));
  expect(sdk.link).not.toHaveBeenCalled();
  await link();
  expect(sdk.link).toHaveBeenCalledWith(owner, expect.any(GoogleAuthProvider), browserPopupRedirectResolver);
  expect(auth.currentUser?.uid).toBe("owner");
  await expect(link()).rejects.toThrow();
  expect(sdk.link).toHaveBeenCalledOnce();
});

it("does not link after failed password confirmation", async () => {
  sdk.confirm.mockRejectedValue({ code: "auth/invalid-credential" });
  await expect(prepare()).rejects.toBeDefined();
  expect(sdk.link).not.toHaveBeenCalled();
});

it("rejects a different UID even when email matches", async () => {
  sdk.link.mockResolvedValue({ user: { ...owner, uid: "other" } });
  await expect((await prepare())()).rejects.toThrow("Account changed");
});

it("rejects a switched account during reauthentication", async () => {
  sdk.confirm.mockImplementation(async () => {
    observe({ ...owner, uid: "other" } as User);
    return { user: owner };
  });
  await expect(prepare()).rejects.toThrow();
  expect(sdk.link).not.toHaveBeenCalled();
});

it("expires unused confirmations", async () => {
  const link = await prepare();
  const clock = vi.spyOn(Date, "now").mockReturnValue(Date.now() + 121000);
  try { await expect(link()).rejects.toThrow("expired"); }
  finally { clock.mockRestore(); }
  expect(sdk.link).not.toHaveBeenCalled();
});

it("rejects a late link result after logout", async () => {
  const link = await prepare();
  sdk.link.mockImplementation(async () => {
    authSession.blockLogout();
    return { user: owner };
  });
  await expect(link()).rejects.toThrow();
});

it.each([
  ["popup-closed-by-user", "cancelled"], ["cancelled-popup-request", "cancelled"],
  ["internal-error", "could not load"],
  ["popup-blocked", "Allow popups"], ["unauthorized-domain", "unavailable"],
  ["operation-not-allowed", "unavailable"], ["network-request-failed", "connection"],
  ["account-exists-with-different-credential", "Settings"],
  ["credential-already-in-use", "another sign-in"], ["unknown", "could not finish"],
])("handles %s without exposing provider details or auto-linking", async (code, hint) => {
  const failure = { code: "auth/" + code, message: "sensitive details" };
  sdk.popup.mockRejectedValue(failure);
  await expect(googleSignIn()).rejects.toBe(failure);
  expect(googleError(failure)).toContain(hint);
  expect(googleError(failure)).not.toContain(failure.message);
  expect(sdk.remove).toHaveBeenCalledOnce();
  expect(sdk.link).not.toHaveBeenCalled();
});
