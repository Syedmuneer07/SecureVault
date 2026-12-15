import { expect, it } from "vitest";
import { archiveLimits, archiveNames, selection, validateArchive } from "./archive";
import { archiveWriter } from "./archiveWriter";
import { unzipSync } from "fflate";

function candidate(id: string, plaintextSize = 100) {
  return { id, plaintextSize, encryptedSize: plaintextSize + 16, mime: "application/pdf" as const };
}

it("selects only eligible visible documents", () => {
  const rows = [candidate("hidden"), candidate("visible"), candidate("invalid", 0)];
  expect([...selection(rows.slice(1))]).toEqual(["visible"]);
});
it("rejects empty or duplicate selections and inconsistent ciphertext sizes", () => {
  const row = candidate("a");
  for (const list of [[], [row, row], [{ ...row, encryptedSize: 100 }]]) expect(validateArchive(list)).toBeTruthy();
});
it("limits count to 20", () => {
  const rows = Array.from({ length: 20 }, (_, i) => candidate(String(i)));
  expect(validateArchive(rows)).toBe("");
  expect(validateArchive([...rows, candidate("extra")])).toContain("20");
});
it("allows 100 MiB and rejects one byte over", () => {
  const rows = Array.from({ length: 4 }, (_, i) => candidate(String(i), archiveLimits.file));
  expect(validateArchive(rows)).toBe("");
  expect(validateArchive([...rows, candidate("extra", 1)])).toContain("100 MiB");
});
it.each([-1, 0, 1.5, NaN, 25 * 1048576 + 1])("rejects invalid individual size %s", size => {
  expect(validateArchive([candidate("x", size)])).toBeTruthy();
});

const names = (...list: string[]) => archiveNames(list.map(name => ({ name, mime: "application/pdf" })));
it.each(["../notes.pdf", "..\\..\\nested.pdf", "/root.pdf", "C:\\folder\\a.pdf", "\\\\host\\share.pdf",
  "a\u0000b\u202e.pdf", "x:stream.pdf", "....pdf", "a\uff0fb.pdf"])("flattens %j", path => {
  expect(names(path)[0]).not.toMatch(/[\\/:\p{C}]|\.\.|^[. ]/u);
});
it.each(["CON", "prn", "NUL", "Aux", "COM1", "LPT9", "com\u00b2", "nul .extra"])("escapes Windows device %s", stem => {
  expect(names(stem + ".pdf")[0]).toMatch(/^_/);
});
it("resolves nested case collisions and normalizes trailing spaces", () => {
  expect(names("A.pdf", "a (2).pdf", "a .PDF.  ", "A.pdf")).toEqual(["A.pdf", "a (2).pdf", "a (3).pdf", "A (4).pdf"]);
});
it("limits UTF-8 bytes including suffix and preserves extension", () => {
  const row = { name: "\u20ac".repeat(240) + ".JPEG", mime: "image/jpeg" as const };
  const entries = archiveNames([row, row]);
  expect(entries[1]).toMatch(/ \(2\)\.jpeg$/);
  for (const entry of entries) expect(new TextEncoder().encode(entry).length).toBeLessThanOrEqual(180);
});
it("wipes input after taking a ZIP snapshot", async () => {
  const writer = archiveWriter();
  const bytes = new TextEncoder().encode("%PDF-dummy");
  const original = bytes.slice();
  writer.add("dummy.pdf", bytes.buffer);
  expect(bytes.every(byte => byte === 0)).toBe(true);
  const zip = new Uint8Array(await writer.finish().arrayBuffer());
  expect(unzipSync(zip)["dummy.pdf"]).toEqual(original);
});
