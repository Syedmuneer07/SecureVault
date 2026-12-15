import { Link as RouteLink } from "react-router-dom";
import { useState } from "react";

import {
  ShieldCheck,
  LockKeyhole,
  Unlock,
  FolderLock,
  KeyRound,
  Link,
  LogOut,
  CheckCircle2,
} from "lucide-react";

import { useAuth } from "../context/AuthContext";
import { useVault } from "../context/VaultContext";
import SensitiveResourceTest from
  "../Components/SensitiveResourceTest";
import {
  encryptFile,
  decryptFile,
} from "../lib/crypto/fileEncryption";

import { bytesToText } from "../lib/crypto/encoding";

import {
  VAULT_SECURITY_CONFIG,
} from "../config/vault.config";

import {
  clearSensitiveBuffer,
  isCryptoCancellationError,
} from "../lib/crypto/cancellation";

import type {
  CryptoOperationOptions,
} from "../lib/crypto/cancellation";

import "../styles/dashboard.css";

const Dashboard = () => {
  const { user } = useAuth();

  const {
    isUnlocked,
    lock,
    logout,
    acquireSessionLease,
  } = useVault();

  const [testResult, setTestResult] = useState("");

  const [error, setError] = useState("");

  const [testing, setTesting] = useState(false);

  const [signingOut, setSigningOut] = useState(false);

  // Development-only encryption test.
  // No actual user data is involved.
  const testVaultEncryption = async () => {
  if (
    !import.meta.env.DEV ||
    !user ||
    testing
  ) {
    return;
  }

  setTesting(true);

  setError("");

  setTestResult("");

  let decrypted: ArrayBuffer | null = null;

  try {
    // Acquire a lease for the current session.
    const lease = acquireSessionLease();

    lease.assertValid();

    // Connect the session to cryptographic cancellation.
    const options: CryptoOperationOptions = {
      signal: lease.signal,

      assertValid: lease.assertValid,
    };

    const originalText =
      "SecureVault encryption session test";

    const documentId = crypto.randomUUID();

    const file = new File(
      [originalText],
      "vault-test.txt",
      {
        type: "text/plain",
      }
    );

    // Encrypt with cancellation support.
    const encrypted = await encryptFile(
      file,
      lease.getKey(),
      lease.uid,
      documentId,
      options
    );

    lease.assertValid();

    // Decrypt with cancellation support.
    decrypted = await decryptFile(
      encrypted,
      lease.getKey(),
      lease.uid,
      documentId,
      options
    );

    lease.assertValid();

    const result = bytesToText(
      new Uint8Array(decrypted)
    );

    if (result !== originalText) {
      throw new Error(
        "Decrypted content does not match."
      );
    }

    lease.assertValid();

    setTestResult(
      "Session-bound encryption and cancellation checks successful."
    );
  } catch (error) {
    if (isCryptoCancellationError(error)) {
      // Cancellation is expected when locking
      // or signing out of the vault.
      return;
    }

    setError(
      "Unable to complete the encryption test."
    );
  } finally {
    clearSensitiveBuffer(decrypted);

    setTesting(false);
  }
};

  
  const handleLogout = async () => {
    setSigningOut(true);
    setError("");

    try {
      await logout();
    } catch {
      setError("Unable to sign out.");
    } finally {
      setSigningOut(false);
    }
  };

  const modules = [
    {
      title: "Documents",
      description:
        "Store and manage encrypted documents.",
      icon: FolderLock,
      milestone: "Step 10",
    },
    {
      title: "Important Links",
      description:
        "Organize your important websites.",
      icon: Link,
      milestone: "Step 11",
    },
    {
      title: "Password Vault",
      description:
        "Manage your encrypted credentials.",
      icon: KeyRound,
      milestone: "Step 12",
    },
  ];

  return (
    <main className="secure-dashboard">
      <header className="dashboard-header">
        <div className="dashboard-brand">
          <ShieldCheck size={32} />

          <h1>SecureVault</h1>
        </div>

        <div className="dashboard-actions">
          <button
            className="dashboard-lock-button"
            onClick={lock}
          >
            <LockKeyhole size={18} />

            Lock vault
          </button>

          <button
            className="dashboard-logout-button"
            onClick={handleLogout}
            disabled={signingOut}
          >
            <LogOut size={18} />

            {signingOut ? "Logging out..." : "Logout"}
          </button>
        </div>
      </header>

      <section className="dashboard-content">
        <div className="dashboard-welcome">
          <h2>Welcome to your vault</h2>

          <p>{user?.email}</p>
        </div>

        <div className="dashboard-session-card">
          <div className="dashboard-session-icon">
            <Unlock size={26} />
          </div>

          <div>
            <h3>
              {isUnlocked
                ? "Vault unlocked"
                : "Vault locked"}
            </h3>

            <p>
              Automatically locks after{" "}
              {VAULT_SECURITY_CONFIG.INACTIVITY_TIMEOUT_MS /
                60000}{" "}
              minutes of inactivity.
            </p>
          </div>
        </div>

        <div className="dashboard-grid">
          {modules.map((module) => {
            const Icon = module.icon;

            return (
              <article
                key={module.title}
                className="dashboard-module"
              >
                <div className="dashboard-module-icon">
                  <Icon size={28} />
                </div>

                <h3>{module.title}</h3>

                <p>{module.description}</p>

                {module.title === "Documents" ? (
                  <RouteLink className="dashboard-coming-soon" to="/documents">Open documents &rarr;</RouteLink>
                ) : <span className="dashboard-coming-soon">
                  Coming in {module.milestone}
                </span>}
              </article>
            );
          })}
        </div>

        {error && (
          <div
            className="vault-error"
            role="alert"
          >
            {error}
          </div>
        )}

        {import.meta.env.DEV && (
          <section className="dashboard-test">
            <h3>Development encryption test</h3>

            <p>
              Verify session-bound encryption and
              decryption using temporary test data.
            </p>

            <button
              className="vault-primary-button"
              onClick={testVaultEncryption}
              disabled={testing || !isUnlocked}
            >
              {testing
                ? "Testing encryption..."
                : "Test vault encryption"}
            </button>

            {testResult && (
              <div className="dashboard-test-success">
                <CheckCircle2 size={20} />

                {testResult}
              </div>
            )}
          </section>
        )}
                {/* Step 9E.2D - Sensitive resource verification */}
        {import.meta.env.DEV && (
          <SensitiveResourceTest />
        )}

      </section>
    </main>
  );
};

export default Dashboard;