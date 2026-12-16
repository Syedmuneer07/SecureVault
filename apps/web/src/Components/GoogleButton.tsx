import { useState } from "react";
import { useAuth } from "../context/AuthContext";
import { googleError } from "../lib/firebase/google";

export function GoogleButton({ onError }: { onError: (message: string) => void }) {
  const { google, pending } = useAuth();
  return <>
    <button type="button" className="google-button" disabled={!!pending}
      aria-busy={pending === "google"} onClick={async () => {
        onError("");
        try { await google(); } catch (error) { onError(googleError(error)); }
      }}>
      <svg width="20" height="20" viewBox="0 0 18 18" aria-hidden="true">
        <path fill="#4285F4" d="M17.64 9.2c0-.63-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.91C16.65 14.25 17.64 11.94 17.64 9.2Z"/>
        <path fill="#34A853" d="M9 18c2.43 0 4.47-.81 5.96-2.18l-2.91-2.26c-.81.54-1.84.86-3.05.86a5.4 5.4 0 0 1-5.07-3.73H.92v2.33A9 9 0 0 0 9 18Z"/>
        <path fill="#FBBC05" d="M3.93 10.69a5.4 5.4 0 0 1 0-3.38V4.98H.92a9 9 0 0 0 0 8.04Z"/>
        <path fill="#EA4335" d="M9 3.58c1.32 0 2.51.45 3.45 1.35l2.59-2.59A8.68 8.68 0 0 0 9 0a9 9 0 0 0-8.08 4.98l3.01 2.33A5.4 5.4 0 0 1 9 3.58Z"/>
      </svg>
      {pending === "google" ? "Connecting..." : "Continue with Google"}
    </button>
    <small>Already use a password? Sign in with it first and link Google in Settings.</small>
    <div className="auth-divider">or use email</div>
  </>;
}

export function GoogleLink() {
  const { user, confirmLink, pending } = useAuth();
  const [continueLink, setContinueLink] = useState<(() => Promise<void>) | null>(null);
  const [error, setError] = useState("");
  const [linked, setLinked] = useState(false);
  if (!user) return null;
  if (linked || user.providerData.some(p => p.providerId === "google.com")) return <p role="status">Google connected</p>;
  if (!user.providerData.some(p => p.providerId === "password")) return null;
  return <details onToggle={e => {
    if (!e.currentTarget.open) {
      setContinueLink(null);
      setError("");
      e.currentTarget.querySelector("form")?.reset();
    }
  }}>
    <summary>Link Google</summary>
    <p>Only choose a Google account you control. It will be able to sign in to this account. Your master password stays separate.</p>
    {error && <p role="alert">{error}</p>}
    {continueLink ? <button disabled={!!pending} onClick={async () => {
      setError("");
      try { await continueLink(); setLinked(true); }
      catch (e) { setError(googleError(e)); }
      finally { setContinueLink(null); }
    }}>{pending ? "Connecting..." : "Choose Google account"}</button> :
      <form onSubmit={async e => {
        e.preventDefault();
        if (pending) return;
        const form = e.currentTarget;
        const field = form.elements.namedItem("accountPassword") as HTMLInputElement;
        const action = confirmLink(field.value);
        field.value = "";
        setError("");
        try {
          const next = await action;
          if (form.closest("details")?.open) setContinueLink(() => next);
        }
        catch (e) { setError(googleError(e)); }
      }}>
        <label>Account password<input name="accountPassword" type="password" autoComplete="current-password" required/></label>
        <button disabled={!!pending}>{pending ? "Checking..." : "Confirm password"}</button>
      </form>}
  </details>;
}
