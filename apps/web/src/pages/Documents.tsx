import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { CloudUpload, LayoutGrid, List, RefreshCw, Download, Pencil, Trash2, Eye, FileArchive } from "lucide-react";
import { useVault } from "../context/VaultContext";
import { useSensitiveResources } from "../hooks/useSensitiveResources";
import { operation, download, FileError, type Operation } from "../lib/crypto/documents";
import type { SecurePreview } from "../lib/security/securePreview";
import { ApiError } from "../lib/api";
import * as docs from "../services/document.service";
import { archiveLimits, eligible, selection, validateArchive } from "../lib/archive";
import type { ArchiveProgress } from "../services/archive.service";
import "../styles/documents.css";

import { ConfirmDelete, Dialog, Empty, FileIcon, PageHeader, SearchInput, Skeleton, StorageIndicator } from "../Components/UI";
import { useStorage } from "../Components/AppShell";
import { size, sorted, sortOptions } from "../lib/display";

export default function Documents() {
  const { acquireSessionLease } = useVault();
  const { getResourceManager } = useSensitiveResources();
  const [rows, setRows] = useState<docs.Row[]>([]);
  const { usage, setUsage } = useStorage();
  const [deleting, setDeleting] = useState<docs.Row>();
  const [sort, setSort] = useState("newest");
  const [grid, setGrid] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const [uploadDialog, setUploadDialog] = useState(location.state?.action === "upload");
  useEffect(() => {
    if (location.state?.action === "upload") navigate("/documents", { replace: true, state: null });
  }, [location,navigate]);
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


  async function refresh(op: Operation) {
    const data = await docs.load(op).catch(error => {
      if (!op.signal.aborted) setUsage(null);
      throw error;
    });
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
      setDeleting(undefined);
      setPreview(undefined);
      setSearch("");
      setCategory("General");
      setFilter("");
    });
    void run("Loading documents…", refresh);
    return cleanup.dispose;
  }, [getResourceManager, acquireSessionLease, setUsage]);



  function upload(file?: File) {
    if (!file || controller.current) return;
    setUploadDialog(false);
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
      const result = await docs.retrieve(row, op, getResourceManager(), percent => {
        op.check();
        setBusy(percent === 100 ? "Decrypting..." : "Downloading " + percent + "%");
      });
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
  const visible = sorted(rows.filter(row => (!filter || row.category === filter) &&
    (row.name + " " + row.category).toLowerCase().includes(search.trim().toLowerCase())), sort);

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
      const { downloadArchive } = await import("../services/archive.service");
      op.check();
      await downloadArchive(chosen, op, getResourceManager(), setProgress);
      op.check();
      setSelected(new Set());
      setNotice("ZIP ready. Download requested for " + chosen.length + " documents.");
    }, "zip");
  }

  const dropZone = <section className="doc-drop" onDragOver={event => event.preventDefault()} onDrop={event => {
        event.preventDefault();
        if (busy) return;
        if (event.dataTransfer.files.length !== 1) setError("Drop one file at a time.");
        else upload(event.dataTransfer.files[0]);
      }}>
        <CloudUpload size={34}/>
        <div><strong>Drop a file here</strong><p>PDF or JPEG · Up to 25 MiB</p></div>
        <label>Upload category
          <input autoComplete="off" spellCheck={false} value={category} maxLength={60} disabled={!!busy} list="categories" onChange={e => setCategory(e.target.value)}/>
        </label>
        <datalist id="categories">{categories.map(c => <option value={c} key={c}/>)}</datalist>
        <input type="file" hidden ref={picker} accept=".pdf,.jpg,.jpeg" onChange={e => {
          upload(e.target.files?.[0]);
          e.target.value = "";
        }}/>
        <button className="primary" disabled={!!busy} onClick={() => picker.current?.click()}>Choose file</button>
      </section>;

  return <div className="documents">
      <PageHeader title="Documents" text="Upload, preview and download files encrypted on this device.">
        <StorageIndicator usage={usage}/>
      </PageHeader>
      {uploadDialog ? <Dialog title="Upload document" close={() => setUploadDialog(false)}>{dropZone}</Dialog> : dropZone}
      <div className="doc-status" role="status">{progress ? null : busy || notice}
        {uploading && <button onClick={() => controller.current?.abort()}>Cancel upload</button>}
      </div>
      {error && <p role="alert">{error}</p>}
      <div className="tools">
        <SearchInput label="Search documents" disabled={!!busy} value={search} change={value => { choose(new Set()); setSearch(value); }}/>
        <select disabled={!!busy} aria-label="Filter by category" value={filter} onChange={e => { choose(new Set()); setFilter(e.target.value); }}>
          <option value="">All categories</option>
          {categories.map(c => <option key={c}>{c}</option>)}
        </select>
        <select aria-label="Sort documents" value={sort} disabled={!!busy} onChange={event => setSort(event.target.value)}>
          {Object.entries(sortOptions).map(([value,label]) => <option value={value} key={value}>{label}</option>)}
        </select>
        <div className="actions">
          <button className="icon" aria-label="List view" title="List view" aria-pressed={!grid} onClick={() => setGrid(false)}><List size={19}/></button>
          <button className="icon" aria-label="Grid view" title="Grid view" aria-pressed={grid} onClick={() => setGrid(true)}><LayoutGrid size={18}/></button>
          <button className="icon" aria-label="Refresh documents" title="Refresh" disabled={!!busy} onClick={() => void run("Refreshing...", refresh)}><RefreshCw size={17}/></button>
        </div>
      </div>
      {!!rows.length && <section className="doc-bulk" aria-label="Bulk download">
        <div className="doc-bulk-tools">
          <strong>{chosen.length} selected &middot; {size(totalBytes)}</strong>
          <button disabled={frozen || !visible.some(eligible)} onClick={() => choose(selection(visible))}>Select all visible</button>
          <button disabled={frozen || !chosen.length} onClick={() => choose(new Set())}>Clear selection</button>
          <button className="primary" disabled={frozen || !!issue} onClick={saveZip}><FileArchive size={17}/>Download ZIP</button>
        </div>
        {!!chosen.length && <><p>Up to {archiveLimits.count} files and {archiveLimits.total / 1048576} MiB total. Changing filters clears your selection.</p>
        <p className="doc-warning">This ZIP contains unencrypted documents. Downloaded copies are outside SecureVault's protection.</p></>}
        {!!chosen.length && issue && <p role="alert">{issue}</p>}
        {progress && <div className="doc-bulk-tools">
          <span role="status">{progress.completed} of {progress.total} added &middot; {progress.stage}</span>
          <progress aria-label="Documents added to ZIP" max={progress.total} value={progress.completed}/>
          <button onClick={() => controller.current?.abort()}>Cancel ZIP</button>
        </div>}
      </section>}
      {busy && !rows.length && <Skeleton/>}
      {!busy && !visible.length && !error && <Empty>{rows.length ? "No matching documents." : "Your first upload will appear here."}</Empty>}
      <div className={grid ? "doc-grid" : "doc-list"}>
        {visible.map(row => <article className="doc-row panel" key={row.id}>
          <label className="select-doc">
            <input type="checkbox" aria-label={"Select " + row.name} disabled={frozen || !eligible(row)}
              checked={selected.has(row.id)} onChange={event => {
                const ids = new Set(selected);
                if (event.target.checked) ids.add(row.id);
                else ids.delete(row.id);
                choose(ids);
              }}/>
          </label>
          <FileIcon mime={row.mime}/>
          <div className="doc-name"><strong>{row.name}</strong>
            <p>{row.category} · {size(row.plaintextSize)} · <time dateTime={row.createdAt}>{new Date(row.createdAt).toLocaleString()}</time></p>
          </div>
          <fieldset className="actions" disabled={!!busy}>
            <button aria-label="Preview" title="Preview" className="icon" onClick={() => open(row, false)}><Eye size={18}/></button>
            <button aria-label="Download" title="Download" className="icon" onClick={() => open(row, true)}><Download size={18}/></button>
            <button aria-label="Rename" title="Rename" className="icon" onClick={() => { setError(""); setEditing(row); }}><Pencil size={17}/></button>
            <button aria-label="Delete" title="Delete" className="icon danger" onClick={() => setDeleting(row)}><Trash2 size={17}/></button>
          </fieldset>
        </article>)}
      </div>
      {editing && <Dialog title="Rename document" busy={!!busy} close={() => setEditing(undefined)}>
        <form autoComplete="off" spellCheck={false} onSubmit={event => {
          event.preventDefault();
          void run("Saving…", async op => {
            await docs.rename(editing, editing.name, editing.category, op);
            op.check();
            setEditing(undefined);
            setFilter("");
            await refresh(op);
          });
        }}>
          <label>Filename<input data-initial required maxLength={240} value={editing.name}
            onChange={e => setEditing({ ...editing, name: e.target.value })}/></label>
          <label>Category<input required maxLength={60} list="categories" value={editing.category}
            onChange={e => setEditing({ ...editing, category: e.target.value })}/></label>
          {error && <p role="alert">{error}</p>}
          <div className="actions">
            <button type="button" disabled={!!busy} onClick={() => setEditing(undefined)}>Cancel</button>
            <button className="primary" disabled={!!busy}>{busy || "Save changes"}</button>
          </div>
        </form>
      </Dialog>}
      {deleting && <ConfirmDelete noun="document" close={() => setDeleting(undefined)} remove={() => void run("Deleting…", async op => {
        await docs.remove(deleting, op);
        op.check();
        setFilter("");
        await refresh(op);
      })}/>}
      {preview && !preview.isDisposed() && <Dialog variant="preview" title="Document preview" close={() => {
        preview.dispose();
        setPreview(undefined);
      }}>
        {preview.mimeType === "application/pdf" ? <iframe src={preview.url} title="PDF preview"/> :
          <img src={preview.url} alt="Document preview"/>}
      </Dialog>}
  </div>;
}
