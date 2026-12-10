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

import {
  encryptFile,
  decryptFile,
} from "../lib/crypto/fileEncryption";

import {
  bytesToText,
} from "../lib/crypto/encoding";

import {
  VAULT_SECURITY_CONFIG,
} from "../config/vault.config";

import "../styles/dashboard.css";

const Dashboard = () => {
  const { user } = useAuth();

  const {
    isUnlocked,
    lock,
    logout,
    getVaultKey,
  } = useVault();

  const [testResult, setTestResult] =
    useState("");

  const [error, setError] =
    useState("");

  const [testing, setTesting] =
    useState(false);

  const [signingOut, setSigningOut] =
    useState(false);

  // Development-only encryption test.
  // No actual user data is involved.
  const testVaultEncryption = async () => {
    if (!user || testing) {
      return;
    }

    setTesting(true);

    setError("");

    setTestResult("");

    let decrypted: ArrayBuffer | null = null;

    try {
      const vaultKey = getVaultKey();

      const originalText =
        "SecureVault encryption session test";

      const documentId = crypto.randomUUID();

      const file = new File(
        [originalText],
        "vault-test.txt",
        { type: "text/plain" }
      );

      const encrypted = await encryptFile(
        file,
        vaultKey,
        user.uid,
        documentId
      );

      // Verify that the original session
      // is still active.
      if (getVaultKey() !== vaultKey) {
        throw new Error(
          "Vault session changed."
        );
      }

      decrypted = await decryptFile(
        encrypted,
        vaultKey,
        user.uid,
        documentId
      );

      // Check again before using plaintext.
      if (getVaultKey() !== vaultKey) {
        throw new Error(
          "Vault session changed."
        );
      }

      const result = bytesToText(
        new Uint8Array(decrypted)
      );

      if (result !== originalText) {
        throw new Error(
          "Decrypted content does not match."
        );
      }

      setTestResult(
        "Vault encryption and decryption successful."
      );
    } catch {
      setError(
        "Encryption test failed or the vault session ended."
      );
    } finally {
      if (decrypted) {
        new Uint8Array(decrypted).fill(0);
      }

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

            Logout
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

                <span className="dashboard-coming-soon">
                  Coming in {module.milestone}
                </span>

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
              Verify the active vault key using
              temporary test data.
            </p>

            <button
              className="vault-primary-button"
              onClick={testVaultEncryption}
              disabled={testing}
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

      </section>

    </main>
  );
};

export default Dashboard;