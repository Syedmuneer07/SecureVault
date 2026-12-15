import { Suspense, useEffect, useState } from "react";
import { NavLink, Outlet, useLocation, useOutletContext } from "react-router-dom";
import { FolderClosed, KeyRound, LayoutDashboard, Link2, LockKeyhole, LogOut, Menu, Moon, PanelLeft, Settings2, ShieldCheck, Star, Sun } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useVault } from "../context/VaultContext";
import { useTheme } from "../context/Theme";
import { operation } from "../lib/crypto/documents";
import { getUsage, type Usage } from "../services/document.service";
import { Brand, Dialog, Skeleton, StorageIndicator } from "./UI";
import "../styles/dashboard.css";

const navigation = [
  ["/dashboard", "Overview", LayoutDashboard], ["/documents", "Documents", FolderClosed],
  ["/links", "Important Links", Link2], ["/credentials", "Password Vault", KeyRound],
  ["/favourites", "Favourites", Star], ["/settings", "Settings", Settings2],
] as const;
type StorageState = { usage?: Usage | null; setUsage: (u: Usage | null) => void };
export const useStorage = () => useOutletContext<StorageState>();

export default function AppShell() {
  const { user } = useAuth();
  const { acquireSessionLease, lock, logout } = useVault();
  const { pathname } = useLocation();
  const { light, setTheme } = useTheme();
  const [collapsed, setCollapsed] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const [usage, setUsage] = useState<Usage | null>();
  const inDocuments = pathname === "/documents";
  const current = navigation.find(([path]) => pathname === path)?.[1];
  useEffect(() => {
    setDrawer(false);
    document.title = current + " · SecureVault";
    window.scrollTo(0, 0);
    return () => { document.title = "SecureVault"; };
  }, [current]);
  useEffect(() => {
    if (inDocuments) return; // The document list refresh supplies usage here.
    const controller = new AbortController();
    const op = operation(acquireSessionLease(), controller.signal);
    void getUsage(op).then(data => { op.check(); setUsage(data); })
      .catch(() => { if (!op.signal.aborted) setUsage(null); });
    return () => controller.abort();
  }, [acquireSessionLease, inDocuments]);

  function sidebar(compact: boolean) {
    return <>
      <div className="sidebar-brand"><Brand/></div>
      <nav aria-label="Vault navigation">
        {navigation.map(([path,label,Icon]) => <NavLink key={path} to={path} aria-label={label}
          title={compact ? label : undefined} onClick={() => setDrawer(false)}><Icon size={19}/><span>{label}</span></NavLink>)}
      </nav>
      <div className="side-end">
        {!compact && <StorageIndicator usage={usage}/>}
        <div className="profile"><span className="avatar">{(user?.displayName || user?.email || "U")[0].toUpperCase()}</span>
          {!compact && <div><strong>{user?.displayName || "My account"}</strong><small>{user?.email}</small></div>}
        </div>
        <button className="quiet" aria-label="Sign out" onClick={() => void logout()}><LogOut size={18}/><span>Sign out</span></button>
      </div>
    </>;
  }
  return <div className={"shell" + (collapsed ? " compact" : "")}>
    <a className="skip" href="#workspace">Skip to content</a>
    <aside className="sidebar">{sidebar(collapsed)}</aside>
    {drawer && <Dialog variant="drawer" title="Navigation" close={() => setDrawer(false)}>{sidebar(false)}</Dialog>}
    <div className="workspace">
      <header className="topbar">
        <button className="icon desktop" aria-expanded={!collapsed} aria-label="Toggle sidebar" onClick={() => setCollapsed(!collapsed)}><PanelLeft size={20}/></button>
        <button className="icon mobile" aria-expanded={drawer} aria-label="Open navigation" onClick={() => setDrawer(true)}><Menu size={22}/></button>
        <span className="crumb">My vault <span>/</span> <strong>{current}</strong></span>
        <span className="status"><ShieldCheck size={16}/> Unlocked</span>
        <button className="icon" aria-label={light ? "Use dark theme" : "Use light theme"} onClick={() => setTheme(light ? "dark" : "light")}>
          {light ? <Moon size={19}/> : <Sun size={19}/>}
        </button>
        <button onClick={lock}><LockKeyhole size={16}/> Lock vault</button>
      </header>
      <main id="workspace" tabIndex={-1}><Suspense fallback={<Skeleton/>}><Outlet context={{ usage, setUsage }}/></Suspense></main>
    </div>
  </div>;
}
