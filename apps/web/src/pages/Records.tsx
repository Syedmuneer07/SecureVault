import CredentialPassword from "../Components/CredentialPassword";
import { VAULT_SECURITY_CONFIG } from "../config/vault.config";
import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Dialog, ConfirmDelete, PageHeader, SearchInput, Skeleton, Empty } from "../Components/UI";
import { Star, Plus, Copy, ExternalLink, Dices, Eye, EyeOff, Link2, KeyRound, Pencil, RefreshCw, Trash2 } from "lucide-react";
import { useVault } from "../context/VaultContext";
import { useSensitiveResources } from "../hooks/useSensitiveResources";
import { ApiError } from "../lib/api";
import { operation, type Operation } from "../lib/crypto/documents";
import { decryptPassword, InputError, website, type Kind, type Row, type Summary } from "../lib/crypto/records";
import { recordService } from "../services/record.service";
import "../styles/records.css";

type Draft = { fields: Summary; source?: Row; password?: string };
const blank = { title: "", url: "", category: "General", favourite: false, notes: "" };

export default function Records({ kind, favourites = false }: { kind: Kind; favourites?: boolean }) {
  const [tab, setTab] = useState(kind);
  return <Library key={tab} kind={tab} favourites={favourites} switchTab={setTab}/>;
}

function Library({ kind, favourites, switchTab }: { kind: Kind; favourites: boolean; switchTab: (kind: Kind) => void }) {
  const location = useLocation();
  const navigate = useNavigate();
  const [deleting, setDeleting] = useState<Row>();
  const [generated, setGenerated] = useState<string>();
  const [loaded, setLoaded] = useState(false);
  const links = kind === "links";
  const noun = links ? "link" : "credential";
  const { acquireSessionLease } = useVault();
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
    setLoaded(true);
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
      setGenerated(undefined);
      setDeleting(undefined);
      setLoaded(false);
      setDraft(undefined);
      setCategory("");
      setSearch("");
      setStars(false);
      setMessage("");
    });
    void run(refresh);
    return cleanup.dispose;
  }, [kind, acquireSessionLease, getResourceManager]);

  useEffect(() => {
    const action = location.state?.action;
    if ((!loaded && !message) || busy || !action) return;
    navigate(location.pathname, { replace: true, state: null });
    if (action === "add") edit();
    if (action === "generate" && !links) setGenerated("");
  }, [loaded, message, busy, location, navigate, links]);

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
    return (!category || category === f.category) && (!(stars || favourites) || f.favourite) &&
      text.toLowerCase().includes(search.trim().toLowerCase());
  });
  const fields = draft?.fields;
  function change(patch: Partial<Summary>) {
    if (draft) setDraft({ ...draft, fields: { ...draft.fields, ...patch } });
  }

  const title = favourites ? "Favourites" : links ? "Important Links" : "Password Vault";
  const closeEditor = () => { setRevealed(undefined); setDraft(undefined); setMessage(""); };
  const toggle = (id: string) => {
    if (!active.current) return;
    active.current.check();
    setRevealed(revealed ? undefined : { id, value: "" });
  };
  return <div className="records">
    <PageHeader title={title} text={favourites ? "Starred entries from your vault." : links
      ? "Keep useful websites, tags and private notes together." : "Manage your sign-ins and generate unique passwords."}>
      {favourites ? <div className="actions">
        <button aria-pressed={links} onClick={() => switchTab("links")}>Links</button>
        <button aria-pressed={!links} onClick={() => switchTab("credentials")}>Passwords</button>
      </div> : <div className="actions">
        {!links && <button disabled={busy} onClick={() => { setRevealed(undefined); setMessage(""); setGenerated(""); }}><Dices size={17}/>Generator</button>}
        <button className="primary" disabled={busy} onClick={() => edit()}><Plus size={17}/>Add {noun}</button>
      </div>}
    </PageHeader>
    {!links && <small>Passwords hide after {VAULT_SECURITY_CONFIG.PASSWORD_REVEAL_MS / 1000} seconds. Clipboard history may keep copied values outside SecureVault.</small>}
    {message && !draft && generated === undefined && <p className="notice" role="status">{message}</p>}
    {warning && <p role="alert">{warning}</p>}
    {generated !== undefined && <Dialog title="Password generator" close={() => {
      setGenerated(undefined); setRevealed(undefined); setMessage("");
    }} busy={busy}>
      <CredentialPassword generator value={generated} shown={revealed?.id === "generator"} toggle={() => toggle("generator")} change={setGenerated}/>
      <p>Clipboard history may retain copied passwords.</p>
      {message && <p role="status">{message}</p>}
      <div className="actions">
        <button disabled={!generated || busy} onClick={() => void run(op => copy(generated, op))}><Copy size={16}/>Copy password</button>
        <button className="primary" disabled={!generated || busy} onClick={() => void run(async op => {
          op.check();
          setDraft({ fields: { ...blank, username: "" }, password: generated });
          setGenerated(undefined);
        })}>Use in new credential</button>
      </div>
    </Dialog>}
    {deleting && <ConfirmDelete noun={noun} close={() => setDeleting(undefined)} remove={() => void run(async op => {
      await recordService(kind, op).remove(deleting);
      op.check();
      setCategory("");
      await refresh(op);
    })}/>}
    {draft && fields && <Dialog title={(draft.source ? "Edit " : "Add ") + noun} close={closeEditor} busy={busy}>
      <form spellCheck={false} autoComplete="off" onSubmit={event => {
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
        <fieldset disabled={busy}>
          <label>Title<input data-initial required maxLength={160} value={fields.title} onChange={e => change({ title: e.target.value })}/></label>
          <label>Website URL{!links && " (optional)"}<input required={links} type="url" placeholder="https://example.com" maxLength={2048}
            value={fields.url} onChange={e => change({ url: e.target.value })}/></label>
          {"username" in fields && <>
            <label>Username or email<input autoComplete="off" maxLength={512} value={fields.username}
              onChange={e => change({ username: e.target.value })}/></label>
            <CredentialPassword value={draft.password ?? ""} shown={revealed?.id === "editor"}
              toggle={() => toggle("editor")}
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
          {message && <p role="alert">{message}</p>}
          <div className="actions">
            <button type="button" onClick={closeEditor}>Cancel</button>
            <button className="primary">{busy ? "Saving…" : "Save " + noun}</button>
          </div>
        </fieldset>
      </form>
    </Dialog>}
    <div className="tools">
      <SearchInput label={links ? "Search links, tags and notes" : "Search title, username or website"} value={search} change={setSearch}/>
      <select aria-label="Category" value={category} onChange={e => setCategory(e.target.value)}>
        <option value="">All categories</option>{categories.map(c => <option key={c}>{c}</option>)}
      </select>
      {!favourites && <button aria-pressed={stars} onClick={() => setStars(!stars)}><Star size={16}/> Favourites</button>}
      <button className="icon" aria-label="Refresh entries" title="Refresh" disabled={busy} onClick={() => void run(refresh)}><RefreshCw size={17}/></button>
    </div>
    {busy && !loaded && <Skeleton/>}
    {loaded && !visible.length && <Empty>{favourites || stars ? "No favourites match this view. Mark an entry as a favourite when editing it." :
      rows.length ? "No matching entries." : "Add your first " + noun + " to get started."}</Empty>}
    <div className={links ? "record-grid" : "stack"}>{visible.map(row => {
      const f = row.fields;
      const open = revealed?.id === row.id;
      return <article key={row.id} className={"panel record " + (links ? "bookmark" : "account")}>
        <div className="record-title">
          <span className={"tile " + (links ? "violet" : "mint")}>{links ? <Link2 size={20}/> : <KeyRound size={20}/>}</span>
          <div><h2>{f.title} {f.favourite && <Star className="amber" size={16} fill="currentColor" aria-label="Favourite"/>}</h2>
            <small>{f.category}</small></div>
        </div>
        <div className="record-info">
          {f.url && <p dir="ltr">{f.url}</p>}
          {"description" in f && <>{f.description && <p>{f.description}</p>}
            <div className="tags">{f.tags.split(",").map(t => t.trim()).filter(Boolean).map((t,i) => <span key={i}>{t}</span>)}</div></>}
          {"username" in f && <>
            {f.username && <div className="secret"><span>{f.username}</span>
              <button className="icon" title="Copy username" aria-label="Copy username" disabled={busy} onClick={() => void run(op => copy(f.username, op))}><Copy size={16}/></button>
            </div>}
            <div className="secret"><code>{open ? revealed.value : "••••••••••••"}</code>
              <button className="icon" title={open ? "Hide password" : "Reveal password"} aria-label={open ? "Hide password" : "Reveal password"}
                disabled={busy} onClick={() => open ? setRevealed(undefined) : passwordAction(row,"show")}>{open ? <EyeOff size={17}/> : <Eye size={17}/>}</button>
              <button className="icon" title="Copy password" aria-label="Copy password" disabled={busy} onClick={() => passwordAction(row,"copy")}><Copy size={16}/></button>
            </div>
          </>}
          {f.notes && <details><summary>Private notes</summary><p>{f.notes}</p></details>}
        </div>
        <fieldset className="actions" disabled={busy}>
          {f.url && <button onClick={() => void run(async op => {
            op.check();
            window.open(website(f.url), "_blank", "noopener,noreferrer");
          })}><ExternalLink size={16}/>Open site</button>}
          {links && <button className="icon" title="Copy URL" aria-label="Copy URL" onClick={() => void run(op => copy(f.url,op))}><Copy size={17}/></button>}
          <button className="icon" aria-label={"Edit " + noun} title="Edit" onClick={() => edit(row)}><Pencil size={17}/></button>
          <button className="icon danger" aria-label={"Delete " + noun} title="Delete" onClick={() => { setRevealed(undefined); setDeleting(row); }}><Trash2 size={17}/></button>
        </fieldset>
      </article>;
    })}</div>
  </div>;
}
