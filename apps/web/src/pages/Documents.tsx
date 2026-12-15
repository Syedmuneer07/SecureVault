import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, CloudUpload, FileText, LockKeyhole, RefreshCw } from "lucide-react";
import { useVault } from "../context/VaultContext";
import { useSensitiveResources } from "../hooks/useSensitiveResources";
import { operation, download, FileError, type Operation } from "../lib/crypto/documents";
import type { SecurePreview } from "../lib/security/securePreview";
import { ApiError } from "../lib/api";
import * as docs from "../services/document.service";
import { archiveLimits, eligible, selection, validateArchive } from "../lib/archive";
import { downloadArchive, type ArchiveProgress } from "../services/archive.service";
import "../styles/documents.css";

const size = (n: number) => n < 1024 ? n + " B" : n < 1048576
  ? Math.ceil(n / 1024) + " KiB" : (n / 1048576).toFixed(1) + " MiB";

export default function Documents() {
  const { acquireSessionLease, lock, logout } = useVault();
  const { getResourceManager } = useSensitiveResources();
  const [rows, setRows] = useState<docs.Row[]>([]);
  const [usage, setUsage] = useState<docs.Usage>();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("");
  const [category, setCategory] = useState("General");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [uploading, setUploading] = useState(false);
  const [selected, setSelected] = useState(new Set<string>());
  const [progress, setProgress] = useState<ArchiveProgress>();
  const [notice, setNotice] = useState("");
  const [preview, setPreview] = useState<SecurePreview>();
  const [editing, setEditing] = useState<docs.Row>();
  const controller = useRef<AbortController | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);

  async function refresh(op: Operation) {
    const data = await docs.load(op);
    op.check();
    setRows(data.rows);
    setSelected(new Set());
    setUsage(data.usage);
    if (data.unreadable) setError(data.unreadable + " document(s) could not be authenticated and are hidden.");
  }

  async function run(label: string, work: (op: Operation) => Promise<void>, mode: "upload" | "zip" | "default" = "default") {
    if (controller.current) return;
    const current = new AbortController();
    controller.current = current;
    setNotice("");
    setBusy(label);
    setUploading(mode === "upload");
    setError("");
    try {
      const op = operation(acquireSessionLease(), current.signal);
      await work(op);
    } catch (err) {
      if (controller.current === current) {
        setError(current.signal.aborted && mode === "zip" ? "ZIP cancelled. No archive downloaded."
          : current.signal.aborted ? "Cancelled. Refresh to check for any changes already saved."
          : err instanceof FileError ? err.message
          : err instanceof ApiError && err.code === "QUOTA_EXCEEDED" ? "Storage limit reached. Delete a file or wait for pending uploads to expire."
          : "Could not complete this action. Refresh to check the latest document status.");
      }
    } finally {
      if (controller.current === current) {
        controller.current = null;
        setBusy("");
        setUploading(false);
        setProgress(undefined);
      }
    }
  }

  useEffect(() => {
    const cleanup = getResourceManager().registerCleanup(() => {
      const pending = controller.current;
      controller.current = null;
      pending?.abort();
      setRows([]);
      setProgress(undefined);
      setSelected(new Set());
      setNotice("");
      setBusy("");
      setError("");
      setEditing(undefined);
      setPreview(undefined);
      setSearch("");
      setCategory("General");
      setFilter("");
    });
    void run("Loading documents…", refresh);
    return cleanup.dispose;
  }, [getResourceManager, acquireSessionLease]);

  useEffect(() => {
    if (preview && !preview.isDisposed()) dialog.current?.showModal();
  }, [preview]);

  function upload(file?: File) {
    if (!file) return;
    void run("Checking file…", async op => {
      await docs.upload(file, category.trim() || "General", op, setBusy);
      op.check();
      setFilter("");
      setSearch("");
      await refresh(op);
    }, "upload");
  }

  function open(row: docs.Row, save: boolean) {
    void run("Decrypting…", async op => {
      const result = await docs.retrieve(row, op, getResourceManager());
      try {
        op.check();
        if (save) download(result, row.name, op);
        else setPreview(result);
      } catch (err) {
        result.dispose();
        throw err;
      }
    });
  }

  const categories = [...new Set(rows.map(row => row.category))].sort();
  const visible = rows.filter(row => (!filter || row.category === filter) &&
    (row.name + " " + row.category).toLowerCase().includes(search.trim().toLowerCase()));

  const chosen = visible.filter(row => selected.has(row.id));
  const totalBytes = chosen.reduce((total, row) => total + row.plaintextSize, 0);
  const issue = validateArchive(chosen);
  const frozen = !!busy || !!editing;
  function choose(ids: Set<string>) {
    setNotice("");
    setSelected(ids);
  }

  function saveZip() {
    void run("Preparing ZIP", async op => {
      await downloadArchive(chosen, op, getResourceManager(), setProgress);
      op.check();
      setSelected(new Set());
      setNotice("ZIP ready. Download requested for " + chosen.length + " documents.");
    }, "zip");
  }

  return <div className="secure-dashboard documents">
    <header className="dashboard-header">
      <Link to="/dashboard"><ArrowLeft size={18}/> Dashboard</Link>
      <div className="dashboard-actions">
        <button onClick={lock}><LockKeyhole size={16}/> Lock vault</button>
        <button onClick={() => void logout()}>Logout</button>
      </div>
    </header>
    <main className="dashboard-content">
      <div className="doc-heading">
        <div><h1>Documents</h1><p>Files and names are encrypted on this device.</p></div>
        {usage && <div className="doc-storage">
          <strong>{size(usage.used)} of {size(usage.quota)}</strong>
          <progress value={usage.used + usage.reserved} max={usage.quota} aria-label="Storage including reservations"/>
          {size(usage.reserved)} reserved for uploads
        </div>}
      </div>
      <section className="doc-drop" onDragOver={event => event.preventDefault()} onDrop={event => {
        event.preventDefault();
        if (busy) return;
        if (event.dataTransfer.files.length !== 1) setError("Drop one file at a time.");
        else upload(event.dataTransfer.files[0]);
      }}>
        <CloudUpload size={34}/>
        <div><strong>Drop a file here</strong><p>PDF or JPEG · Up to 25 MiB</p></div>
        <label>Upload category
          <input value={category} maxLength={60} disabled={!!busy} list="categories" onChange={e => setCategory(e.target.value)}/>
        </label>
        <datalist id="categories">{categories.map(c => <option value={c} key={c}/>)}</datalist>
        <input type="file" hidden ref={picker} accept=".pdf,.jpg,.jpeg" onChange={e => {
          upload(e.target.files?.[0]);
          e.target.value = "";
        }}/>
        <button className="primary" disabled={!!busy} onClick={() => picker.current?.click()}>Choose file</button>
      </section>
      <div className="doc-status" role="status">{progress ? null : busy || notice}
        {uploading && <button onClick={() => controller.current?.abort()}>Cancel upload</button>}
      </div>
      {error && <p role="alert">{error}</p>}
      <div className="doc-tools">
        <input type="search" disabled={!!busy} placeholder="Search documents" aria-label="Search documents" value={search} onChange={e => { choose(new Set()); setSearch(e.target.value); }}/>
        <select disabled={!!busy} aria-label="Filter by category" value={filter} onChange={e => { choose(new Set()); setFilter(e.target.value); }}>
          <option value="">All categories</option>
          {categories.map(c => <option key={c}>{c}</option>)}
        </select>
        <button disabled={!!busy} onClick={() => void run("Refreshing…", refresh)}><RefreshCw size={16}/> Refresh</button>
      </div>
      {!!rows.length && <section className="doc-bulk" aria-label="Bulk download">
        <div className="doc-bulk-tools">
          <strong>{chosen.length} selected &middot; {size(totalBytes)}</strong>
          <button disabled={frozen || !visible.some(eligible)} onClick={() => choose(selection(visible))}>Select all visible</button>
          <button disabled={frozen || !chosen.length} onClick={() => choose(new Set())}>Clear selection</button>
          <button className="primary" disabled={frozen || !!issue} onClick={saveZip}>Download ZIP</button>
        </div>
        <p>Up to {archiveLimits.count} files and {archiveLimits.total / 1048576} MiB total. Changing filters clears your selection.</p>
        <p className="doc-warning">This ZIP contains unencrypted documents. Downloaded copies are outside SecureVault's protection.</p>
        {!!chosen.length && issue && <p role="alert">{issue}</p>}
        {progress && <div className="doc-bulk-tools">
          <span role="status">{progress.completed} of {progress.total} added &middot; {progress.stage}</span>
          <progress aria-label="Documents added to ZIP" max={progress.total} value={progress.completed}/>
          <button onClick={() => controller.current?.abort()}>Cancel ZIP</button>
        </div>}
      </section>}
      {!busy && !visible.length && !error && <p className="doc-empty">{rows.length ? "No matching documents." : "Your first upload will appear here."}</p>}
      {visible.map(row => <article className="doc-row" key={row.id}>
        <input type="checkbox" aria-label={"Select " + row.name} disabled={frozen || !eligible(row)}
          checked={selected.has(row.id)} onChange={event => {
            const ids = new Set(selected);
            if (event.target.checked) ids.add(row.id);
            else ids.delete(row.id);
            choose(ids);
          }}/>
        <FileText size={24}/>
        {editing?.id === row.id ? <form autoComplete="off" onSubmit={event => {
          event.preventDefault();
          void run("Saving…", async op => {
            await docs.rename(row, editing.name, editing.category, op);
            op.check();
            setEditing(undefined);
            setFilter("");
            await refresh(op);
          });
        }}>
          <input aria-label="Filename" required maxLength={240} value={editing.name}
            onChange={e => setEditing({ ...editing, name: e.target.value })}/>
          <input aria-label="Category" required maxLength={60} list="categories" value={editing.category}
            onChange={e => setEditing({ ...editing, category: e.target.value })}/>
          <button className="primary" disabled={!!busy}>Save</button>
          <button type="button" onClick={() => setEditing(undefined)}>Cancel</button>
        </form> : <>
          <div className="doc-name"><strong>{row.name}</strong>
            <p>{row.category} · {size(row.plaintextSize)} · {new Date(row.createdAt).toLocaleDateString()}</p>
          </div>
          <fieldset disabled={!!busy}>
            <button onClick={() => open(row, false)}>Preview</button>
            <button onClick={() => open(row, true)}>Download</button>
            <button onClick={() => setEditing(row)}>Rename</button>
            <button className="danger" onClick={() => {
              if (window.confirm("Permanently delete “" + row.name + "”?")) void run("Deleting…", async op => {
                await docs.remove(row, op);
                op.check();
                setFilter("");
                await refresh(op);
              });
            }}>Delete</button>
          </fieldset>
        </>}
      </article>)}
      {preview && !preview.isDisposed() && <dialog ref={dialog} aria-label="Document preview" onClose={() => {
        preview.dispose();
        setPreview(undefined);
      }}>
        <button onClick={() => dialog.current?.close()}>Close preview</button>
        {preview.mimeType === "application/pdf" ? <iframe src={preview.url} title="PDF preview"/> :
          <img src={preview.url} alt="Document preview"/>}
      </dialog>}
    </main>
  </div>;
}
