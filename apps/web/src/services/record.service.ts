import { z } from "zod";
import { apiRequest } from "../lib/api";
import { decryptRecord, encryptRecord, validate, validatePassword, type Identity, type Item, type Kind, type Row, type Summary } from "../lib/crypto/records";
import type { Operation } from "../lib/crypto/documents";

const pageSchema = z.object({
  next: z.string().regex(/^[a-f0-9]{24}$/).nullable(),
  items: z.array(z.unknown()).max(50),
});
const reservation = z.object({ id: z.uuidv4(), revision: z.literal(0) });
const identity = z.object({ id: z.uuidv4(), revision: z.int().positive() });

export function recordService(kind: Kind, op: Operation) {
  async function request<T>(path: string, method = "GET", body?: unknown): Promise<T> {
    op.check();
    const result = await apiRequest("/" + kind + path, {
      method, signal: op.signal, headers: body ? { "Content-Type": "application/json" } : {},
      body: body ? JSON.stringify(body) : undefined,
    }, op.uid);
    op.check();
    return result;
  }
  return {
    async list() {
      const rows: Row[] = [];
      let unreadable = 0;
      const seen = new Set<string>();
      let next: string | null = null;
      do {
        const page = pageSchema.parse(await request(next ? "?before=" + next : ""));
        if (page.next && seen.has(page.next)) throw new Error("Repeated cursor");
        if (page.next) seen.add(page.next);
        for (const item of page.items) {
          try {
            identity.parse(item);
            const row = await decryptRecord(kind, item as Item, op);
            op.check();
            rows.push(row);
          } catch {
            op.check();
            unreadable++;
          }
        }
        next = page.next;
      } while (next);
      op.check();
      return { rows, unreadable };
    },
    async save(fields: Summary, existing?: Identity, password?: string) {
      validate(kind, fields);
      if (kind === "credentials") validatePassword(password);
      const { id, revision } = existing ? identity.parse(existing) : reservation.parse(await request("", "POST"));
      op.check();
      const envelope = await encryptRecord(kind, { id, revision: revision + 1 }, fields, op, password);
      return request("/" + id, "PUT", { revision, envelope });
    },
    remove: ({ id, revision }: Identity) => request("/" + id, "DELETE", { revision }),
  };
}
