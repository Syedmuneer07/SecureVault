import {
    useEffect,
    useRef,
    useState,
  } from "react";
  
  import type { FormEvent } from "react";
  
  import {
    Navigate,
    useNavigate,
  } from "react-router-dom";
  
  import {
    ShieldCheck,
    Eye,
    EyeOff,
    KeyRound,
    Download,
    AlertTriangle,
    CheckCircle2,
    LockKeyhole,
    LoaderCircle,
  } from "lucide-react";
  
  import { useAuth } from "../context/AuthContext";
  
  import { auth } from "../lib/firebase/auth";
  
  import {
    createVault,
  } from "../lib/crypto/vaultCrypto";
  
  import type {
    VaultConfig,
  } from "../lib/crypto/types";
  
  import {
    validateMasterPassword,
    MAX_MASTER_PASSWORD_LENGTH,
  } from "../lib/passwordStrength";
  
  import {
    fetchVaultStatus,
    fetchVaultConfig,
    saveVaultConfig,
  } from "../services/vault.service";
  
  import PasswordStrength from
    "../Components/PasswordStrength";
  
  import "../styles/vault-setup.css";
  
  type Stage =
    | "password"
    | "recovery"
    | "complete";
  
  interface PendingSetup {
    uid: string;
    config: VaultConfig;
    recoveryKey: string;
  }
  
  // Compare only the supported configuration fields.
  // Do not depend on JSON property ordering.
  const sameConfig = (
    first: VaultConfig,
    second: VaultConfig
  ): boolean => {
    const sameEnvelope = (
      a: VaultConfig["wrappedVaultKey"],
      b: VaultConfig["wrappedVaultKey"]
    ) =>
      a.version === b.version &&
      a.algorithm === b.algorithm &&
      a.ciphertext === b.ciphertext &&
      a.iv === b.iv;
  
    return (
      first.version === second.version &&
      first.kdf.algorithm === second.kdf.algorithm &&
      first.kdf.salt === second.kdf.salt &&
      first.kdf.memorySize === second.kdf.memorySize &&
      first.kdf.iterations === second.kdf.iterations &&
      first.kdf.parallelism === second.kdf.parallelism &&
      first.kdf.hashLength === second.kdf.hashLength &&
      sameEnvelope(
        first.wrappedVaultKey,
        second.wrappedVaultKey
      ) &&
      sameEnvelope(
        first.recoveryWrappedVaultKey,
        second.recoveryWrappedVaultKey
      )
    );
  };
  
  const VaultSetup = () => {
    const { user, logout } = useAuth();
  
    const navigate = useNavigate();
  
    const uid = user?.uid;
  
    const [stage, setStage] =
      useState<Stage>("password");
  
    const [password, setPassword] = useState("");
  
    const [confirmPassword, setConfirmPassword] =
      useState("");
  
    const [showPassword, setShowPassword] =
      useState(false);
  
    const [recoveryConfirmation, setRecoveryConfirmation] =
      useState("");
  
    const [recoverySaved, setRecoverySaved] =
      useState(false);
  
    const [pendingSetup, setPendingSetup] =
      useState<PendingSetup | null>(null);
  
    const [checking, setChecking] =
      useState(true);
  
    const [statusError, setStatusError] =
      useState(false);
  
    const [alreadyInitialized, setAlreadyInitialized] =
      useState(false);
  
    const [retry, setRetry] = useState(0);
  
    const [busy, setBusy] = useState(false);
  
    const [error, setError] = useState("");
  
    // Prevent duplicate asynchronous operations.
    const operationRunning = useRef(false);
  
    const mounted = useRef(false);
  
    // Tracks whether an initialization request
    // may already have reached the server.
    const commitAttempted = useRef(false);
  
    useEffect(() => {
      mounted.current = true;
  
      return () => {
        mounted.current = false;
      };
    }, []);
  
    const isCurrentSession = (
      expectedUid: string
    ) => {
      return (
        mounted.current &&
        auth.currentUser?.uid === expectedUid
      );
    };
  
    // Check that the user actually needs setup.
    useEffect(() => {
      if (!uid) return;
  
      const controller = new AbortController();
  
      let active = true;
  
      setChecking(true);
      setStatusError(false);
  
      const checkStatus = async () => {
        try {
          const response = await fetchVaultStatus(
            uid,
            controller.signal
          );
  
          if (!active) return;
  
          setAlreadyInitialized(
            response.vaultInitialized
          );
        } catch {
          if (active) {
            setStatusError(true);
          }
        } finally {
          if (active) {
            setChecking(false);
          }
        }
      };
  
      void checkStatus();
  
      return () => {
        active = false;
        controller.abort();
      };
    }, [uid, retry]);
  
    // Stage 1: Generate encryption configuration.
    const handlePasswordSubmit = async (
      event: FormEvent<HTMLFormElement>
    ) => {
      event.preventDefault();
  
      if (!uid || operationRunning.current) {
        return;
      }
  
      setError("");
  
      const validationError =
        validateMasterPassword(
          password,
          confirmPassword,
          [user?.email ?? "", "SecureVault"]
        );
  
      if (validationError) {
        setError(validationError);
        return;
      }
  
      operationRunning.current = true;
  
      setBusy(true);
  
      try {
        const result = await createVault(
          password,
          uid
        );
  
        if (!isCurrentSession(uid)) {
          return;
        }
  
        // Retain only what is needed for setup.
        // The active CryptoKey will be handled
        // by VaultContext in Step 9D.
        setPendingSetup({
          uid,
          config: result.config,
          recoveryKey: result.recoveryKey,
        });
  
        setStage("recovery");
  
        setPassword("");
        setConfirmPassword("");
        setShowPassword(false);
      } catch {
        if (isCurrentSession(uid)) {
          setError(
            "Unable to generate encryption keys. Please retry."
          );
        }
      } finally {
        operationRunning.current = false;
  
        if (isCurrentSession(uid)) {
          setBusy(false);
        }
      }
    };
  
    // Download recovery key locally.
    const downloadRecoveryKey = () => {
      if (
        !pendingSetup ||
        pendingSetup.uid !== auth.currentUser?.uid
      ) {
        return;
      }
  
      const content = [
        "SECUREVAULT RECOVERY KEY",
        "",
        `Account: ${user?.email ?? ""}`,
        `Account UID: ${pendingSetup.uid}`,
        "",
        "Recovery key:",
        pendingSetup.recoveryKey,
        "",
        "Keep this file private.",
        "Anyone with access to this key and your",
        "encrypted vault configuration may unlock",
        "your vault.",
        "",
        "Do not upload this file into SecureVault.",
      ].join("\n");
  
      const blob = new Blob(
        [content],
        { type: "text/plain;charset=utf-8" }
      );
  
      const url = URL.createObjectURL(blob);
  
      const link = document.createElement("a");
  
      link.href = url;
  
      link.download =
        "SecureVault-Recovery-Key.txt";
  
      document.body.appendChild(link);
  
      link.click();
  
      link.remove();
  
      window.setTimeout(() => {
        URL.revokeObjectURL(url);
      }, 1000);
    };
  
    const completeSetup = () => {
      setPendingSetup(null);
  
      setRecoveryConfirmation("");
  
      setRecoverySaved(false);
  
      setPassword("");
  
      setConfirmPassword("");
  
      setError("");
  
      setStage("complete");
    };
  
    // Stage 2: Confirm recovery key and persist config.
    const handleInitializeVault = async (
      event: FormEvent<HTMLFormElement>
    ) => {
      event.preventDefault();
  
      if (
        !uid ||
        !pendingSetup ||
        operationRunning.current
      ) {
        return;
      }
  
      if (
        pendingSetup.uid !== uid ||
        auth.currentUser?.uid !== uid
      ) {
        setError("Your account session changed.");
        return;
      }
  
      setError("");
  
      if (!recoverySaved) {
        setError(
          "Confirm that you have securely saved your recovery key."
        );
  
        return;
      }
  
      if (
        recoveryConfirmation.trim() !==
        pendingSetup.recoveryKey
      ) {
        setError("Recovery key does not match.");
  
        return;
      }
  
      operationRunning.current = true;
  
      commitAttempted.current = true;
  
      setBusy(true);
  
      try {
        const response = await saveVaultConfig(
          pendingSetup.config,
          uid
        );
  
        if (!isCurrentSession(uid)) {
          return;
        }
  
        if (!response.vaultInitialized) {
          throw new Error("Initialization unconfirmed");
        }
  
        completeSetup();
      } catch {
        if (!isCurrentSession(uid)) {
          return;
        }
  
        // A failed response does not necessarily
        // mean that MongoDB failed to save the config.
        try {
          const status = await fetchVaultStatus(uid);
  
          if (!isCurrentSession(uid)) {
            return;
          }
  
          if (status.vaultInitialized) {
            const existing =
              await fetchVaultConfig(uid);
  
            if (!isCurrentSession(uid)) {
              return;
            }
  
            if (
              sameConfig(
                existing.config,
                pendingSetup.config
              )
            ) {
              completeSetup();
              return;
            }
  
            setError(
              "A different vault has already been initialized. " +
              "This recovery key does not belong to that vault. " +
              "Do not replace your existing recovery key."
            );
  
            return;
          }
  
          setError(
            "Vault initialization was not confirmed. " +
            "Keep your recovery key and retry using the same configuration."
          );
        } catch {
          if (isCurrentSession(uid)) {
            setError(
              "Unable to confirm vault initialization. " +
              "Do not generate a new recovery key. " +
              "Check your connection and retry."
            );
          }
        }
      } finally {
        operationRunning.current = false;
  
        if (isCurrentSession(uid)) {
          setBusy(false);
        }
      }
    };
  
    const restartSetup = () => {
      if (
        operationRunning.current ||
        commitAttempted.current
      ) {
        return;
      }
  
      setPendingSetup(null);
  
      setRecoveryConfirmation("");
  
      setRecoverySaved(false);
  
      setError("");
  
      setStage("password");
    };
  
    const handleLogout = async () => {
      if (operationRunning.current) {
        return;
      }
  
      try {
        await logout();
  
        setPendingSetup(null);
  
        setPassword("");
  
        setConfirmPassword("");
  
        setRecoveryConfirmation("");
      } catch {
        setError("Unable to log out.");
      }
    };
  
    if (!user) {
      return <Navigate to="/login" replace />;
    }
  
    if (checking) {
      return (
        <div className="vault-setup-page">
          <div className="vault-setup-card">
            <LoaderCircle className="vault-spinner" />
            <p>Checking your vault...</p>
          </div>
        </div>
      );
    }
  
    if (statusError) {
      return (
        <div className="vault-setup-page">
          <div className="vault-setup-card">
            <h2>Unable to check vault status</h2>
  
            <button
              className="vault-primary-button"
              onClick={() =>
                setRetry((previous) => previous + 1)
              }
            >
              Retry
            </button>
          </div>
        </div>
      );
    }
  
    if (alreadyInitialized) {
      return (
        <Navigate to="/dashboard" replace />
      );
    }
  
    const stepNumber =
      stage === "password"
        ? 1
        : stage === "recovery"
          ? 2
          : 3;
  
    return (
      <main className="vault-setup-page">
        <section className="vault-setup-card">
  
          <header className="vault-setup-header">
            <ShieldCheck size={44} />
  
            <h1>SecureVault</h1>
  
            <p>Your private digital vault</p>
          </header>
  
          <div className="vault-steps">
            {["Password", "Recovery", "Complete"].map(
              (label, index) => (
                <div
                  key={label}
                  className={
                    index + 1 <= stepNumber
                      ? "vault-step active"
                      : "vault-step"
                  }
                >
                  <span>{index + 1}</span>
  
                  <small>{label}</small>
                </div>
              )
            )}
          </div>
  
          <div className="vault-progress">
            <div
              style={{
                width: `${stepNumber / 3 * 100}%`,
              }}
            />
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
  
          {/* STAGE 1: MASTER PASSWORD */}
  
          {stage === "password" && (
            <form onSubmit={handlePasswordSubmit}>
  
              <h2>Create your master password</h2>
  
              <p className="vault-description">
                This password protects your vault.
                It is separate from your login password
                and is never sent to our servers.
              </p>
  
              <label htmlFor="master-password">
                Master password
              </label>
  
              <div className="vault-password-input">
  
                <input
                  id="master-password"
                  type={
                    showPassword
                      ? "text"
                      : "password"
                  }
                  value={password}
                  onChange={(event) =>
                    setPassword(event.target.value)
                  }
                  placeholder="At least 16 characters"
                  autoComplete="new-password"
                  spellCheck={false}
                  maxLength={MAX_MASTER_PASSWORD_LENGTH}
                  disabled={busy}
                  required
                />
  
                <button
                  type="button"
                  aria-label={
                    showPassword
                      ? "Hide password"
                      : "Show password"
                  }
                  onClick={() =>
                    setShowPassword(
                      (previous) => !previous
                    )
                  }
                >
                  {showPassword
                    ? <EyeOff size={19} />
                    : <Eye size={19} />}
                </button>
  
              </div>
  
              <PasswordStrength
                password={password}
                userInputs={[
                  user.email ?? "",
                  "SecureVault",
                ]}
              />
  
              <label htmlFor="confirm-password">
                Confirm master password
              </label>
  
              <input
                id="confirm-password"
                type="password"
                value={confirmPassword}
                onChange={(event) =>
                  setConfirmPassword(
                    event.target.value
                  )
                }
                placeholder="Re-enter master password"
                autoComplete="new-password"
                maxLength={MAX_MASTER_PASSWORD_LENGTH}
                disabled={busy}
                required
              />
  
              <div className="vault-info">
                <LockKeyhole size={20} />
  
                <p>
                  Use a strong, unique passphrase.
                  SecureVault cannot retrieve your
                  master password if you forget it.
                </p>
              </div>
  
              <button
                type="submit"
                className="vault-primary-button"
                disabled={busy}
              >
                {busy ? (
                  <>
                    <LoaderCircle
                      className="vault-spinner"
                      size={18}
                    />
                    Generating encryption keys...
                  </>
                ) : (
                  "Continue"
                )}
              </button>
  
            </form>
          )}
  
          {/* STAGE 2: RECOVERY KEY */}
  
          {stage === "recovery" && pendingSetup && (
            <form onSubmit={handleInitializeVault}>
  
              <div className="vault-stage-icon recovery">
                <KeyRound size={32} />
              </div>
  
              <h2>Save your recovery key</h2>
  
              <p className="vault-description">
                Your recovery key can restore access
                to your vault if you forget your
                master password.
              </p>
  
              <div className="vault-recovery-key">
                {pendingSetup.recoveryKey}
              </div>
  
              <button
                type="button"
                className="vault-secondary-button"
                onClick={downloadRecoveryKey}
                disabled={busy}
              >
                <Download size={18} />
  
                Download recovery key
              </button>
  
              <div className="vault-warning">
                <AlertTriangle size={22} />
  
                <p>
                  Store this key somewhere safe outside
                  SecureVault. The downloaded file is
                  not encrypted. Do not share it.
                </p>
              </div>
  
              <label className="vault-checkbox">
  
                <input
                  type="checkbox"
                  checked={recoverySaved}
                  onChange={(event) =>
                    setRecoverySaved(
                      event.target.checked
                    )
                  }
                  disabled={busy}
                />
  
                <span>
                  I have securely saved my recovery key
                  and understand that losing both my
                  password and recovery key may result
                  in permanent loss of access.
                </span>
  
              </label>
  
              <label htmlFor="recovery-confirmation">
                Confirm recovery key
              </label>
  
              <input
                id="recovery-confirmation"
                type="password"
                value={recoveryConfirmation}
                onChange={(event) =>
                  setRecoveryConfirmation(
                    event.target.value
                  )
                }
                placeholder="Enter your saved recovery key"
                autoComplete="off"
                spellCheck={false}
                maxLength={64}
                disabled={busy}
                required
              />
  
              <button
                type="submit"
                className="vault-primary-button"
                disabled={busy || !recoverySaved}
              >
                {busy ? (
                  <>
                    <LoaderCircle
                      className="vault-spinner"
                      size={18}
                    />
  
                    Initializing vault...
                  </>
                ) : (
                  "Initialize vault"
                )}
              </button>
  
              <button
                type="button"
                className="vault-text-button"
                onClick={restartSetup}
                disabled={
                  busy || commitAttempted.current
                }
              >
                Start over
              </button>
  
            </form>
          )}
  
          {/* STAGE 3: COMPLETE */}
  
          {stage === "complete" && (
            <div className="vault-complete">
  
              <div className="vault-success-icon">
                <CheckCircle2 size={48} />
              </div>
  
              <h2>Your vault is ready!</h2>
  
              <p className="vault-description">
                Your vault has been initialized.
                Your encrypted key configuration
                is now securely stored.
              </p>
  
              <div className="vault-success-list">
  
                <p>
                  <CheckCircle2 size={18} />
                  Master password configured
                </p>
  
                <p>
                  <CheckCircle2 size={18} />
                  Recovery key confirmed
                </p>
  
                <p>
                  <CheckCircle2 size={18} />
                  Encrypted keys stored
                </p>
  
              </div>
  
              <button
                className="vault-primary-button"
                onClick={() =>
                  navigate("/dashboard", {
                    replace: true,
                  })
                }
              >
                Go to dashboard
              </button>
  
            </div>
          )}
  
          <button
            type="button"
            className="vault-text-button"
            onClick={handleLogout}
            disabled={busy}
          >
            Sign out
          </button>
  
        </section>
      </main>
    );
  };
  
  export default VaultSetup;