import { Zip, ZipPassThrough } from "fflate";

// Runs in a disposable worker. Blob snapshots let us wipe each transferred
// plaintext buffer without retaining a second mutable copy of every entry.
export function archiveWriter() {
  const parts: Blob[] = [];
  let complete = false;
  const zip = new Zip((error, chunk, final) => {
    if (error) throw error;
    parts.push(new Blob([chunk]));
    complete = final;
  });
  return {
    add(name: string, buffer: ArrayBuffer) {
      const bytes = new Uint8Array(buffer);
      try {
        const entry = new ZipPassThrough(name);
        zip.add(entry);
        entry.push(bytes, true);
      } finally { bytes.fill(0); }
    },
    finish() {
      zip.end();
      if (!complete) throw new Error("Incomplete archive");
      const blob = new Blob(parts, { type: "application/zip" });
      parts.length = 0;
      return blob;
    },
  };
}
