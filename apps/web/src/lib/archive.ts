import { AUTH_TAG_LENGTH, MAX_FILE_SIZE } from "./crypto/constants";
import type { Row } from "../services/document.service";

export const archiveLimits = { count: 20, total: 100 * 1024 ** 2, file: MAX_FILE_SIZE } as const;
type Candidate = Pick<Row, "id" | "plaintextSize" | "encryptedSize" | "mime">;

export function eligible(row: Candidate) {
  return Number.isSafeInteger(row.plaintextSize) && row.plaintextSize > 0 &&
    row.plaintextSize <= archiveLimits.file && row.encryptedSize === row.plaintextSize + AUTH_TAG_LENGTH / 8 &&
    (row.mime === "application/pdf" || row.mime === "image/jpeg");
}

export function selection(visible: Candidate[]) {
  return new Set(visible.filter(eligible).map(row => row.id));
}

export function validateArchive(rows: Candidate[]) {
  if (!rows.length) return "Select at least one document.";
  if (rows.length > archiveLimits.count) return "Select at most " + archiveLimits.count + " documents.";
  if (!rows.every(eligible) || new Set(rows.map(row => row.id)).size !== rows.length)
    return "Invalid selection. Refresh and select distinct PDFs or JPEGs up to 25 MiB each.";
  if (rows.reduce((total, row) => total + row.plaintextSize, 0) > archiveLimits.total)
    return "Reduce the selection to " + archiveLimits.total / 1048576 + " MiB or less.";
  return "";
}

const reserved = /^(con|prn|aux|nul|clock\$|conin\$|conout\$|com[0-9]|lpt[0-9]) *(\.|$)/i;
const encoder = new TextEncoder();
function truncate(text: string, limit: number) {
  let result = "";
  for (const character of text) {
    limit -= encoder.encode(character).length;
    if (limit < 0) break;
    result += character;
  }
  return result.replace(/[ .]+$/g, "");
}

export function archiveNames(rows: Pick<Row, "name" | "mime">[]) {
  const used = new Set<string>();
  return rows.map(({ name, mime }) => {
    const normalized = name.normalize("NFKC").replace(/[\p{C}]/gu, "").trim().replace(/[ .]+$/g, "");
    const extension = mime === "application/pdf" ? ".pdf" : /\.jpeg$/i.test(normalized) ? ".jpeg" : ".jpg";
    let stem = normalized.replace(/\.(pdf|jpe?g)$/i, "")
      .replace(/[\\/:*?"<>|\u2044\u2215]+/g, "_").replace(/\.{2,}/g, "_")
      .replace(/^[ .]+|[ .]+$/g, "") || "Document";
    if (reserved.test(stem)) stem = "_" + stem;
    for (let n = 1; ; n++) {
      const suffix = (n === 1 ? "" : " (" + n + ")") + extension;
      const entry = truncate(stem, 180 - suffix.length) + suffix;
      const key = entry.toUpperCase().normalize("NFC");
      if (!used.has(key)) {
        used.add(key);
        return entry;
      }
    }
  });
}
