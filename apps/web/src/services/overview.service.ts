import { apiRequest } from "../lib/api";
import { unseal, type Entry, type Operation } from "../lib/crypto/documents";

export type Recent = Pick<Entry, "id" | "createdAt" | "plaintextSize"> & { name: string; mime: string };
export async function summarize(path: "links" | "credentials" | "documents", op: Operation) {
  let count = 0;
  let next: string | null = null;
  const cursors = new Set<string>();
  const recent: Recent[] = [];
  let skipped = false;
  do {
    op.check();
    const page = await apiRequest("/" + path + (next ? "?before=" + next : ""), { signal: op.signal }, op.uid);
    op.check();
    if (!Array.isArray(page.items)) throw new Error("Invalid list");
    count += page.items.length;
    // Document pages are newest first. Only open the first five metadata envelopes.
    if (path === "documents" && !next) {
      for (const item of page.items.slice(0, 5) as Entry[]) {
        try {
          const { name, mime } = await unseal(item.envelope.metadata, item.id, op);
          op.check();
          recent.push({ id: item.id, createdAt: item.createdAt, plaintextSize: item.plaintextSize, name, mime });
        } catch { op.check(); skipped = true; }
      }
    }
    next = page.next;
    if (next !== null) {
      if (!/^[0-9a-f]{24}$/.test(next) || cursors.has(next)) throw new Error("Invalid cursor");
      cursors.add(next);
    }
  } while (next);
  op.check();
  return { count, recent, skipped };
}
