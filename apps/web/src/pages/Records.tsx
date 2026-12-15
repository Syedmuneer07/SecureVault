import CredentialPassword from "../Components/CredentialPassword";
import { VAULT_SECURITY_CONFIG } from "../config/vault.config";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, LockKeyhole, Star } from "lucide-react";
import { useVault } from "../context/VaultContext";
import { useSensitiveResources } from "../hooks/useSensitiveResources";
import { ApiError } from "../lib/api";
import { operation, type Operation } from "../lib/crypto/documents";
import { decryptPassword, InputError, website, type Kind, type Row, type Summary } from "../lib/crypto/records";
import { recordService } from "../services/record.service";
import "../styles/records.css";

type Draft = { fields: Summary; source?: Row; password?: string };
const blank = { title: "", url: "", category: "General", favourite: false, notes: "" };

export default function Records({ kind }: { kind: Kind }) {
  const links = kind === "links";
  const noun = links ? "link" : "credential";
  const { lock, logout, acquireSessionLease } = useVault();
  const { getResourceManager } = useSensitiveResources();
  const [rows, setRows] = useState<Row[]>([]);
  const [draft, setDraft] = useState<Draft>();
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [stars, setStars] = useState(false);
  const [message, setMessage] = useState("");
  const [warning, setWarning] = useState("");
  const [busy, setBusy] = useState(false);
  const [revealed, setRevealed] = useState<{ id: string; value: string }>();
  useEffect(() => {
    if (!revealed) return;
    const timer = window.setTimeout(() => setRevealed(undefined), VAULT_SECURITY_CONFIG.PASSWORD_REVEAL_MS);
    return () => window.clearTimeout(timer);
  }, [revealed]);

  const active = useRef<Operation | null>(null);
  const pending = useRef(false);

  async function refresh(op: Operation) {
    const { rows, unreadable } = await recordService(kind, op).list();
    op.check();
    setRows(rows);
    setWarning(unreadable ? unreadable + " encrypted records could not be verified and are hidden." : "");
  }

  async function run(work: (op: Operation) => Promise<void>) {
    const op = active.current;
    if (!op || pending.current) return;
    pending.current = true;
    setRevealed(undefined);
    setBusy(true);
    setMessage("");
    try {
      op.check();
      await work(op);
      op.check();
    } catch (error) {
      if (!op.signal.aborted) setMessage(error instanceof InputError ? error.message :
        error instanceof ApiError && error.code === "RECORD_LIMIT" ? "Record limit reached. Remove an entry or wait for unused reservations to expire." :
        error instanceof ApiError && error.status === 409 ? "This entry changed or is unavailable. Close the editor and refresh before retrying." :
        "Action failed. Check your connection or browser permissions and refresh.");
    } finally {
      if (active.current === op) {
        pending.current = false;
        setBusy(false);
      }
    }
  }

  useEffect(() => {
    const controller = new AbortController();
    active.current = operation(acquireSessionLease(), controller.signal);
    const cleanup = getResourceManager().registerCleanup(() => {
      active.current = null;
      pending.current = false;
      controller.abort();
      setRevealed(undefined);
      setRows([]);
      setDraft(undefined);
      setCategory("");
      setSearch("");
      setStars(false);
      setMessage("");
    });
    void run(refresh);
    return cleanup.dispose;
  }, [kind, acquireSessionLease, getResourceManager]);

  function edit(row?: Row) {
    void run(async op => {
      const fields = row?.fields ?? (links ? { ...blank, description: "", tags: "" } : { ...blank, username: "" });
      const password = !links && row ? await decryptPassword(row, op) : "";
      op.check();
      setDraft({ fields, source: row, password });
    });
  }

  function passwordAction(row: Row, action: "copy" | "show") {
    void run(async op => {
      const password = await decryptPassword(row, op);
      op.check();
      if (action === "copy") await copy(password, op);
      else setRevealed({ id: row.id, value: password });
    });
  }

  async function copy(value: string, op: Operation) {
    op.check();
    await navigator.clipboard.writeText(value);
    op.check();
    setMessage("Copied. Clipboard history may retain this value outside SecureVault.");
  }

  const categories = [...new Set(rows.map(row => row.fields.category))].sort();
  const visible = rows.filter(({ fields: f }) => {
    const text = [f.title, f.url, "username" in f ? f.username : [f.description, f.tags, f.notes].join(" ")].join(" ");
    return (!category || category === f.category) && (!stars || f.favourite) &&
      text.toLowerCase().includes(search.trim().toLowerCase());
  });
  const fields = draft?.fields;
  function change(patch: Partial<Summary>) {
    if (draft) setDraft({ ...draft, fields: { ...draft.fields, ...patch } });
  }

  return <div className="secure-dashboard records">
    <header className="dashboard-header">
      <Link to="/dashboard"><ArrowLeft size={18}/> Dashboard</Link>
      <div className="dashboard-actions">
        <button onClick={lock}><LockKeyhole size={16}/> Lock vault</button>
        <button onClick={() => void logout()}>Logout</button>
      </div>
    </header>
    <main className="dashboard-content">
      <div className="record-head">
        <div><h1>{links ? "Important Links" : "Password Vault"}</h1>
          <p>{links ? "Saved privately. Websites load only when you open them." : "Passwords stay encrypted until you request them."}</p>
        </div>
        {!draft && <button className="accent" disabled={busy} onClick={() => edit()}>+ Add {noun}</button>}
      </div>
      {!links && <small>Copied values can remain in your system clipboard or clipboard history. Revealed passwords hide after {VAULT_SECURITY_CONFIG.PASSWORD_REVEAL_MS / 1000} seconds.</small>}
      <p role="status">{message || (busy ? "Working…" : "")}</p>
      {warning && <p role="alert">{warning}</p>}
      {draft && fields ? <form className="record-panel" spellCheck={false} autoComplete="off" onSubmit={event => {
        event.preventDefault();
        void run(async op => {
          await recordService(kind, op).save(draft.fields, draft.source, draft.password);
          op.check();
          setDraft(undefined);
          setCategory("");
          setSearch("");
          setStars(false);
          await refresh(op);
        });
      }}>
        <h2>{draft.source ? "Edit" : "Add"} {noun}</h2>
        <fieldset disabled={busy}>
          <label>Title<input autoFocus required maxLength={160} value={fields.title} onChange={e => change({ title: e.target.value })}/></label>
          <label>Website URL{!links && " (optional)"}<input required={links} type="url" placeholder="https://example.com" maxLength={2048}
            value={fields.url} onChange={e => change({ url: e.target.value })}/></label>
          {"username" in fields && <>
            <label>Username or email<input autoComplete="off" maxLength={512} value={fields.username}
              onChange={e => change({ username: e.target.value })}/></label>
            <CredentialPassword value={draft.password ?? ""} shown={revealed?.id === "editor"}
              toggle={() => {
                if (!active.current) return;
                active.current.check();
                setRevealed(revealed ? undefined : { id: "editor", value: "" });
              }}
              change={password => {
                if (active.current && !active.current.signal.aborted) setDraft({ ...draft, password });
              }}/>
          </>}
          {"description" in fields && <>
            <label>Description<textarea maxLength={1000} value={fields.description} onChange={e => change({ description: e.target.value })}/></label>
            <label>Tags, separated by commas<input maxLength={500} value={fields.tags} onChange={e => change({ tags: e.target.value })}/></label>
          </>}
          <label>Category<input required list="record-categories" maxLength={80} value={fields.category} onChange={e => change({ category: e.target.value })}/></label>
          <datalist id="record-categories">{categories.map(c => <option key={c} value={c}/>)}</datalist>
          <label>Private notes<textarea maxLength={3000} spellCheck={false} value={fields.notes} onChange={e => change({ notes: e.target.value })}/></label>
          <label className="check"><input type="checkbox" checked={fields.favourite} onChange={e => change({ favourite: e.target.checked })}/> Favourite</label>
          <div className="record-actions"><button className="accent">Save {noun}</button>
            <button type="button" onClick={() => { setRevealed(undefined); setDraft(undefined); setMessage(""); }}>Cancel</button></div>
        </fieldset>
      </form> : <>
        <div className="record-tools">
          <input type="search" spellCheck={false} autoComplete="off" aria-label="Search" placeholder={links ? "Search links, tags and notes" : "Search title, username or website"}
            value={search} onChange={e => setSearch(e.target.value)}/>
          <select aria-label="Category" value={category} onChange={e => setCategory(e.target.value)}>
            <option value="">All categories</option>{categories.map(c => <option key={c}>{c}</option>)}
          </select>
          <button aria-pressed={stars} onClick={() => setStars(!stars)}><Star size={16}/> Favourites</button>
          <button disabled={busy} onClick={() => void run(refresh)}>Refresh</button>
        </div>
        {!busy && !visible.length && <p className="record-panel">{rows.length ? "No matching entries." : "Add your first " + noun + " to get started."}</p>}
        <div className="record-grid">{visible.map(row => {
          const f = row.fields;
          return <article key={row.id} className="record-panel">
            <div className="record-head"><span>{f.category}</span>{f.favourite && <Star aria-label="Favourite" size={18}/>}</div>
            <h2>{f.title}</h2>
            {f.url && <p>{f.url}</p>}
            {"description" in f && <><p>{f.description}</p><small>{f.tags}</small></>}
            {"username" in f && <>
              <p>{f.username}</p>
              <code>{revealed?.id === row.id ? revealed.value : "************"}</code>
            </>}
            {f.notes && <details><summary>Private notes</summary><p>{f.notes}</p></details>}
            <fieldset className="record-actions" disabled={busy}>
              {f.url && <button onClick={() => void run(async op => {
                op.check();
                window.open(website(f.url), "_blank", "noopener,noreferrer");
              })}>Open site</button>}
              {"username" in f && <>
                <button onClick={() => revealed?.id === row.id ? setRevealed(undefined) : passwordAction(row, "show")}>
                  {revealed?.id === row.id ? "Hide" : "Reveal"} password
                </button>
                {f.username && <button onClick={() => void run(op => copy(f.username, op))}>Copy username</button>}
                <button onClick={() => passwordAction(row, "copy")}>Copy password</button>
              </>}
              {links && <button onClick={() => void run(op => copy(f.url, op))}>Copy URL</button>}
              <button onClick={() => edit(row)}>Edit</button>
              <button className="danger" onClick={() => {
                if (window.confirm("Delete this " + noun + " permanently?")) void run(async op => {
                  await recordService(kind, op).remove(row);
                  op.check();
                  setCategory("");
                  await refresh(op);
                });
              }}>Delete</button>
            </fieldset>
          </article>;
        })}</div>
      </>}
    </main>
  </div>;
}
