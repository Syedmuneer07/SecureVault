import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight, ArrowRight, FolderClosed, HardDrive, KeyRound, Link2, Plus, Upload, Dices, ShieldCheck } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useVault } from "../context/VaultContext";
import { useStorage } from "../Components/AppShell";
import { useSensitiveResources } from "../hooks/useSensitiveResources";
import { Empty, FileIcon, PageHeader, Skeleton } from "../Components/UI";
import { operation } from "../lib/crypto/documents";
import { size } from "../lib/display";
import { summarize } from "../services/overview.service";
import { VAULT_SECURITY_CONFIG as policy } from "../config/vault.config";

const sections = [
  ["documents", "Documents", FolderClosed, "cyan"],
  ["links", "Saved links", Link2, "violet"],
  ["credentials", "Credentials", KeyRound, "mint"],
] as const;
const shortcuts = [
  ["/documents", "Upload document", Upload, "upload"],
  ["/links", "Save a link", Link2, "add"],
  ["/credentials", "Add credentials", Plus, "add"],
  ["/credentials", "Password generator", Dices, "generate"],
] as const;
type Stats = Record<string, Awaited<ReturnType<typeof summarize>>>;

export default function Dashboard() {
  const { user } = useAuth();
  const { usage } = useStorage();
  const { acquireSessionLease } = useVault();
  const { getResourceManager } = useSensitiveResources();
  const [data, setData] = useState<Stats>();
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const op = operation(acquireSessionLease(), controller.signal);
    const cleanup = getResourceManager().registerCleanup(() => {
      controller.abort();
      setData(undefined);
    });
    setFailed(false);
    void Promise.all(sections.map(async ([path]) => [path, await summarize(path, op)] as const))
      .then(results => { op.check(); setData(Object.fromEntries(results)); })
      .catch(() => { if (!op.signal.aborted) { controller.abort(); setFailed(true); } });
    return cleanup.dispose;
  }, [acquireSessionLease, getResourceManager, retry]);

  const name = user?.displayName || user?.email?.split("@")[0];
  return <>
    <PageHeader title={name ? "Welcome back, " + name : "Welcome back"} text="Here’s what’s in your vault."/>
    {failed && <div className="panel between" role="alert">Could not load your overview.
      <button onClick={() => setRetry(retry + 1)}>Retry</button></div>}
    <div className="stats">
      {sections.map(([path, label, Icon, color]) => <Link key={path} to={"/" + path} className="stat panel">
        <div className="between"><span className={"tile " + color}><Icon size={21}/></span><ArrowUpRight size={17}/></div>
        <strong>{data ? data[path].count : "—"}</strong><span>{label}</span>
      </Link>)}
      <Link to="/settings" className="stat panel">
        <div className="between"><span className="tile amber"><HardDrive size={21}/></span><ArrowUpRight size={17}/></div>
        <strong>{usage ? size(usage.used) : "—"}</strong>
        <span>{usage ? "Used of " + size(usage.quota) : "Storage used"}</span>
      </Link>
    </div>
    <div className="overview">
      <section className="panel recent">
        <div className="between"><h2>Recent documents</h2><Link to="/documents">View all <ArrowRight size={15}/></Link></div>
        {!data && !failed && <Skeleton/>}
        {data?.documents.skipped && <p role="alert">Some document names could not be verified.</p>}
        {data?.documents.count === 0 && <Empty>Upload a PDF or JPEG to see it here.</Empty>}
        {data?.documents.recent.map(row => <div key={row.id} className="recent-row">
          <FileIcon mime={row.mime}/><div><strong>{row.name}</strong><small>{size(row.plaintextSize)}</small></div>
          <time dateTime={row.createdAt}>{new Date(row.createdAt).toLocaleDateString(undefined,{month:"short", day:"numeric", year:"numeric"})}</time>
        </div>)}
      </section>
      <div className="stack">
        <section className="panel shortcuts"><h2>Quick actions</h2>
          {shortcuts.map(([path, label, Icon, action]) => <Link key={label} to={path} state={{ action }}>
            <Icon size={18}/>{label}<ArrowRight size={16}/>
          </Link>)}
        </section>
        <section className="panel session"><ShieldCheck size={22}/><div><strong>Vault unlocked</strong>
          <p>Locks after {policy.INACTIVITY_TIMEOUT_MS / 60000} minutes of inactivity or when you hide this tab.</p></div>
        </section>
      </div>
    </div>
  </>;
}
