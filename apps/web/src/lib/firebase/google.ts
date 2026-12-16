import {
  beforeAuthStateChanged, browserPopupRedirectResolver, EmailAuthProvider,
  GoogleAuthProvider, linkWithPopup, reauthenticateWithCredential, signInWithPopup,
} from "firebase/auth";
import type { User } from "firebase/auth";
import { authSession } from "../security/authSession";
import { auth } from "./auth";

function provider() {
  const google = new GoogleAuthProvider();
  google.setCustomParameters({ prompt: "select_account" });
  return google;
}

// Guard Firebase's commit point, before the observer or persistence receives a late popup.
export async function googleSignIn() {
  if (auth.currentUser || authSession.signingOut) throw new Error("Session changed");
  const signal = authSession.signal;
  const remove = beforeAuthStateChanged(auth, next => {
    if (next && (signal.aborted || auth.currentUser || authSession.signingOut)) {
      throw new Error("Session changed");
    }
  });
  try {
    await signInWithPopup(auth, provider(), browserPopupRedirectResolver);
  } finally {
    remove();
  }
}

function assertOwner(user: User, generation: number) {
  if (!authSession.matches(user, generation) || auth.currentUser !== user ||
      !user.providerData.some(p => p.providerId === "password")) {
    throw new Error("Session changed");
  }
}

// Reauthenticate first. A second explicit click opens the popup with fresh user activation.
export async function authorizeLink(user: User, generation: number, password: string) {
  assertOwner(user, generation);
  if (!user.email || !password) throw new Error("Missing credentials");
  const result = await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, password));
  assertOwner(user, generation);
  if (result.user.uid !== user.uid) throw new Error("Account changed");
  return linkOnce(user, generation);
}

function linkOnce(user: User, generation: number) {
  const expires = Date.now() + 120000;
  let used = false;
  return async () => {
    assertOwner(user, generation);
    if (used || Date.now() >= expires) throw new Error("Confirmation expired");
    used = true;
    const uid = user.uid;
    const linked = await linkWithPopup(user, provider(), browserPopupRedirectResolver);
    assertOwner(user, generation);
    if (linked.user.uid !== uid) throw new Error("Account changed");
  };
}

export function googleError(error: unknown) {
  switch ((error as { code?: string } | null)?.code) {
    case "auth/popup-closed-by-user":
    case "auth/cancelled-popup-request": return "Google sign-in was cancelled. Try again when ready.";
    case "auth/popup-blocked": return "Allow popups for this site and try again.";
    case "auth/internal-error": return "Google could not load. Check your connection and browser privacy settings.";
    case "auth/network-request-failed": return "Check your connection and try again.";
    case "auth/unauthorized-domain":
    case "auth/operation-not-allowed": return "Google sign-in is unavailable on this site. Contact the site owner.";
    case "auth/account-exists-with-different-credential":
    case "auth/email-already-in-use": return "Sign in with your existing account password, unlock your vault and link Google in Settings.";
    case "auth/credential-already-in-use": return "This Google account belongs to another sign-in. Choose a different account.";
    case "auth/provider-already-linked": return "Google is already linked. Refresh to see your account.";
    case "auth/invalid-credential":
    case "auth/wrong-password": return "Check your account password and try again.";
    default: return "Google authentication could not finish. Check your account and try again.";
  }
}
