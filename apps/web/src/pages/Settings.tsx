import { GoogleLink } from "../Components/GoogleButton";
import { Laptop, LockKeyhole, Moon, Sun, LogOut } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useVault } from "../context/VaultContext";
import { useTheme } from "../context/Theme";
import { useStorage } from "../Components/AppShell";
import { PageHeader, StorageIndicator } from "../Components/UI";
import { VAULT_SECURITY_CONFIG as config } from "../config/vault.config";
import { archiveLimits } from "../lib/archive";
import { size } from "../lib/display";
import { version } from "../../package.json";

export default function Settings() {
  const { user } = useAuth();
  const { lock, logout } = useVault();
  const { theme, setTheme } = useTheme();
  const { usage } = useStorage();
  return <>
    <PageHeader title="Settings" text="Manage your account, appearance and vault session."/>
    <div className="settings">
      <section className="panel"><h2>Account</h2><strong>{user?.email}</strong>
        <p>{user?.emailVerified ? "Email verified" : "Email not verified"}</p>
        {user?.metadata?.creationTime && <p>Member since {new Date(user.metadata.creationTime).toLocaleDateString()}</p>}
        <GoogleLink key={user?.uid}/>
        <button onClick={() => void logout()}><LogOut size={16}/>Sign out</button>
      </section>
      <section className="panel"><h2>Appearance</h2><p>Choose a theme for this browser.</p>
        <div className="actions">{([["dark", Moon], ["light", Sun], ["system", Laptop]] as const).map(([value,Icon]) =>
          <button key={value} aria-pressed={theme === value} onClick={() => setTheme(value)}><Icon size={17}/>{value[0].toUpperCase() + value.slice(1)}</button>)}</div>
      </section>
      <section className="panel"><h2>Vault security</h2>
        <p>Auto-lock after {config.INACTIVITY_TIMEOUT_MS / 60000} minutes of inactivity. Maximum session time is {config.MAX_SESSION_DURATION_MS / 60000} minutes.</p>
        {config.LOCK_ON_TAB_HIDDEN && <p>Hiding this tab locks it. Manual lock and sign-out also request a lock in other tabs for this account.</p>}
        <p>Master password changes and recovery key rotation are unavailable in this version.</p>
        <button onClick={lock}><LockKeyhole size={16}/>Lock vault</button>
      </section>
      <section className="panel"><StorageIndicator usage={usage}/>
        <p>Upload PDFs and JPEGs up to {size(archiveLimits.file)} each.</p>
        <p>Each ZIP can contain up to {archiveLimits.count} documents totalling {size(archiveLimits.total)}.</p>
      </section>
      <section className="panel"><h2>About SecureVault</h2>
        <p>Version {version} · React, TypeScript, Node.js, Firebase, MongoDB and Cloudflare R2.</p>
        <p>Argon2id and Web Crypto protect vault data with AES-256-GCM. The service can see operational metadata such as file sizes and timestamps. Clipboard history and downloaded files are outside the vault’s protection. A formal security audit is pending.</p>
      </section>
    </div>
  </>;
}
