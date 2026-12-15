import {
    useState,
    useEffect,
  } from "react";
  
  import type { FormEvent } from "react";
  
  import {
    Navigate,
  } from "react-router-dom";
  
  import {
    ShieldCheck,
    LockKeyhole,
    KeyRound,
    Eye,
    EyeOff,
    LoaderCircle,
    AlertTriangle,
    LogOut,
  } from "lucide-react";
  
  import { useAuth } from "../context/AuthContext";
  
  import {
    useVault,
  } from "../context/VaultContext";
  
  import type {
    LockReason,
  } from "../context/VaultContext";
  
  import "../styles/vault-setup.css";
  
  import "../styles/vault-unlock.css";
  
  type UnlockMode =
    | "password"
    | "recovery";
  
  const LOCK_MESSAGES: Record<LockReason, string> = {
  initial:
    "Enter your master password to unlock your vault.",

  manual:
    "Your vault has been securely locked.",

  inactivity:
    "Your vault was locked due to inactivity.",

  "session-expired":
    "Your vault session has expired. Please unlock again.",

  "tab-hidden":
    "Your vault was locked because the page became inactive.",

  "account-changed":
    "Your account session changed. Please unlock again.",

  logout:
    "Your vault was locked during sign out.",

  "remote-lock":
    "Your vault was locked from another browser tab.",

  "device-suspended":
    "Your vault was locked because device or browser activity was suspended.",

  "clock-anomaly":
    "Your vault was locked because an unexpected system clock change was detected.",
};
  
  const VaultUnlock = () => {
    const { user } = useAuth();
  
    const {
      isUnlocked,
      isUnlocking,
      lockReason,
      retryAt,
      unlock,
      unlockWithRecovery,
      logout,
    } = useVault();
  
    const [mode, setMode] =
      useState<UnlockMode>("password");
  
    const [credential, setCredential] =
      useState("");
  
    const [showCredential, setShowCredential] =
      useState(false);
  
    const [error, setError] =
      useState("");
  
    const [now, setNow] =
      useState(Date.now());
  
    const [signingOut, setSigningOut] =
      useState(false);
  
    const retrySeconds = Math.max(
      0,
      Math.ceil((retryAt - now) / 1000)
    );
  
    const busy = isUnlocking || signingOut;
  
    // Update failed unlock countdown.
    useEffect(() => {
      setNow(Date.now());
  
      if (retryAt <= Date.now()) {
        return;
      }
  
      const timer = window.setInterval(() => {
        const currentTime = Date.now();
  
        setNow(currentTime);
  
        if (currentTime >= retryAt) {
          window.clearInterval(timer);
        }
      }, 200);
  
      return () => {
        window.clearInterval(timer);
      };
    }, [retryAt]);
  
    // Hide and clear entered credentials
    // when the user leaves the browser tab.
    useEffect(() => {
      const handleVisibilityChange = () => {
        if (
          document.visibilityState !== "visible"
        ) {
          setCredential("");
  
          setShowCredential(false);
        }
      };
  
      document.addEventListener(
        "visibilitychange",
        handleVisibilityChange
      );
  
      return () => {
        document.removeEventListener(
          "visibilitychange",
          handleVisibilityChange
        );
      };
    }, []);
  
    const handleUnlock = async (
      event: FormEvent<HTMLFormElement>
    ) => {
      event.preventDefault();
  
      if (busy || retrySeconds > 0) {
        return;
      }
  
      setError("");
  
      if (!credential) {
        setError(
          mode === "password"
            ? "Enter your master password."
            : "Enter your recovery key."
        );
  
        return;
      }
  
      const submittedCredential = credential;
  
      // Clear the input immediately.
      setCredential("");
  
      setShowCredential(false);
  
      try {
        if (mode === "password") {
          await unlock(submittedCredential);
        } else {
          await unlockWithRecovery(
            submittedCredential
          );
        }
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Unable to unlock your vault."
        );
      }
    };
  
    const switchMode = () => {
      if (busy) {
        return;
      }
  
      setCredential("");
  
      setShowCredential(false);
  
      setError("");
  
      setMode((previous) =>
        previous === "password"
          ? "recovery"
          : "password"
      );
    };
  
    const handleLogout = async () => {
      setError("");
  
      setCredential("");
  
      setShowCredential(false);
  
      setSigningOut(true);
  
      try {
        await logout();
      } catch {
        setError("Unable to sign out.");
      } finally {
        setSigningOut(false);
      }
    };
  
    if (!user) {
      return (
        <Navigate
          to="/login"
          replace
        />
      );
    }
  
    if (isUnlocked) {
      return (
        <Navigate
          to="/dashboard"
          replace
        />
      );
    }
  
    return (
      <main className="vault-setup-page">
        <section className="vault-setup-card vault-unlock-card">
  
          <header className="vault-setup-header">
            <ShieldCheck size={44} />
  
            <h1>SecureVault</h1>
  
            <p>Your private digital vault</p>
          </header>
  
          <div className="vault-unlock-icon">
            {mode === "password" ? (
              <LockKeyhole size={36} />
            ) : (
              <KeyRound size={36} />
            )}
          </div>
  
          <div className="vault-unlock-heading">
            <h2>
              {mode === "password"
                ? "Your vault is locked"
                : "Unlock with recovery key"}
            </h2>
  
            <p className="vault-description">
              {mode === "password"
                ? LOCK_MESSAGES[lockReason]
                : "Enter the recovery key you saved during vault setup."}
            </p>
          </div>
  
          <div className="vault-account">
            <span>Signed in as</span>
  
            <strong>{user.email}</strong>
          </div>
  
          {error && (
            <div
              className="vault-error"
              role="alert"
            >
              <AlertTriangle size={18} />
  
              <span>{error}</span>
            </div>
          )}
  
          <form onSubmit={handleUnlock}>
  
            <label htmlFor="vault-credential">
              {mode === "password"
                ? "Master password"
                : "Recovery key"}
            </label>
  
            <div className="vault-password-input">
  
              <input
                id="vault-credential"
                type={
                  showCredential
                    ? "text"
                    : "password"
                }
                value={credential}
                onChange={(event) =>
                  setCredential(
                    event.target.value
                  )
                }
                placeholder={
                  mode === "password"
                    ? "Enter master password"
                    : "Enter recovery key"
                }
                autoComplete="off"
                spellCheck={false}
                autoCapitalize="none"
                maxLength={
                  mode === "password"
                    ? 128
                    : 64
                }
                disabled={busy}
                required
              />
  
              <button
                type="button"
                disabled={busy}
                aria-label={
                  showCredential
                    ? "Hide credential"
                    : "Show credential"
                }
                onClick={() =>
                  setShowCredential(
                    (previous) => !previous
                  )
                }
              >
                {showCredential ? (
                  <EyeOff size={19} />
                ) : (
                  <Eye size={19} />
                )}
              </button>
  
            </div>
  
            <button
              type="submit"
              className="vault-primary-button"
              disabled={
                busy ||
                retrySeconds > 0
              }
            >
              {isUnlocking ? (
                <>
                  <LoaderCircle
                    className="vault-spinner"
                    size={18}
                  />
  
                  Unlocking vault...
                </>
              ) : retrySeconds > 0 ? (
                `Try again in ${retrySeconds}s`
              ) : (
                <>
                  <LockKeyhole size={18} />
  
                  Unlock vault
                </>
              )}
            </button>
  
          </form>
  
          <button
            type="button"
            className="vault-text-button vault-mode-switch"
            onClick={switchMode}
            disabled={busy}
          >
            {mode === "password"
              ? "Forgot master password? Use recovery key"
              : "Back to master password"}
          </button>
  
          {mode === "recovery" && (
            <div className="vault-warning">
              <AlertTriangle size={20} />
  
              <p>
                Your recovery key grants access to
                your encrypted vault. Never share
                it with anyone.
              </p>
            </div>
          )}
  
          <div className="vault-unlock-footer">
  
            <ShieldCheck size={18} />
  
            <p>
              Your vault credential stays on
              your device. Decryption happens
              locally in your browser.
            </p>
  
          </div>
  
          <button
            type="button"
            className="vault-text-button vault-signout"
            onClick={handleLogout}
            disabled={signingOut}
          >
            <LogOut size={16} />
  
            {signingOut
              ? "Signing out..."
              : "Sign out"}
          </button>
  
        </section>
      </main>
    );
  };
  
  export default VaultUnlock;