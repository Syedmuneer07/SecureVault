import { useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Eye, EyeOff, FileText, FileImage, Search, X, Inbox } from "lucide-react";
import { size } from "../lib/display";
import type { Usage } from "../services/document.service";

export function Brand() {
  return <span className="brand"><img src="/favicon.svg" width="34" height="38" alt=""/><span>SecureVault</span></span>;
}
export function PageHeader({ title, text, children }: { title: string; text: string; children?: ReactNode }) {
  return <header className="page-head"><div><h1>{title}</h1><p>{text}</p></div>{children}</header>;
}
export function Skeleton() {
  return <div className="skeleton" role="status" aria-label="Loading"><i/><i/><i/></div>;
}
export function Empty({ children }: { children: ReactNode }) {
  return <div className="empty"><Inbox size={32}/><p>{children}</p></div>;
}
export function FileIcon({ mime }: { mime: string }) {
  const pdf = mime === "application/pdf";
  const Icon = pdf ? FileText : FileImage;
  return <span className={"tile " + (pdf ? "coral" : "violet")}><Icon size={21} aria-label={pdf ? "PDF" : "JPEG"}/></span>;
}
export function SearchInput({ label, value, change, disabled }: {
  label: string; value: string; change: (s: string) => void; disabled?: boolean;
}) {
  return <label className="search"><Search size={17}/><input type="search" spellCheck={false} autoComplete="off"
    disabled={disabled} aria-label={label} placeholder={label} value={value} onChange={e => change(e.target.value)}/></label>;
}
export function PasswordInput({ label, value, change, creating }: {
  label: string; value: string; change: (s: string) => void; creating?: boolean;
}) {
  const [shown, setShown] = useState(false);
  const id = useId();
  return <><label htmlFor={id}>{label}</label>
    <div className="vault-password-input">
      <input id={id} type={shown ? "text" : "password"} autoComplete={creating ? "new-password" : "current-password"}
        value={value} spellCheck={false} required onChange={e => change(e.target.value)}/>
      <button type="button" aria-label={(shown ? "Hide " : "Show ") + label.toLowerCase()} onClick={() => setShown(!shown)}>
        {shown ? <EyeOff size={18}/> : <Eye size={18}/>}
      </button>
    </div></>;
}

export function StorageIndicator({ usage }: { usage?: Usage | null }) {
  if (usage === null) return <small>Storage unavailable</small>;
  if (!usage) return <span role="status">Checking storage…</span>;
  return <div className="storage"><div className="between"><strong>Storage</strong>
    <small>{Number((usage.used * 100 / usage.quota).toFixed(1))}% used</small></div>
    <progress value={usage.used + usage.reserved} max={usage.quota} aria-label="Storage including reservations"/>
    <small>{size(usage.used)} of {size(usage.quota)}{usage.reserved > 0 && " · " + size(usage.reserved) + " reserved"}</small>
  </div>;
}

type DialogProps = { title: string; close: () => void; busy?: boolean; children: ReactNode; variant?: string };
export function Dialog({ title, close, busy, children, variant = "" }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const focused = useRef(false);
  const id = useId();
  useLayoutEffect(() => {
    const el = ref.current!;
    el.showModal();
    focused.current = false;
    return () => el.close();
  }, []);
  useLayoutEffect(() => {
    if (busy || focused.current) return;
    const field = ref.current?.querySelector<HTMLElement>("[data-initial]:enabled");
    if (field) {
      field.focus();
      focused.current = true;
    }
  }, [busy]);
  return <dialog ref={ref} aria-labelledby={id} className={"modal " + variant}
    onCancel={event => { event.preventDefault(); if (!busy) close(); }}>
    <div className="between"><h2 id={id}>{title}</h2>
      <button type="button" className="icon" aria-label="Close dialog" disabled={busy} onClick={close}><X size={19}/></button>
    </div>
    {children}
  </dialog>;
}
export function ConfirmDelete({ noun, close, remove }: { noun: string; close: () => void; remove: () => void }) {
  return <Dialog title={"Delete " + noun + "?"} close={close}>
    <p>This permanently removes the selected {noun} from your vault. You cannot undo this action.</p>
    <div className="actions"><button data-initial onClick={close}>Cancel</button>
      <button className="destructive" onClick={() => { close(); remove(); }}>Delete {noun}</button></div>
  </Dialog>;
}
