import { expect, it } from "vitest";
import { size, sorted, themePreference } from "./display";

it("accepts known themes and falls back to dark", () => {
  expect(["dark","system","light","invalid",null].map(themePreference)).toEqual(["dark","system","light","dark","dark"]);
});
it("formats quota and document storage using binary units", () => {
  expect([0,1024,25 * 1048576,1073741824].map(size)).toEqual(["0 B","1 KiB","25 MiB","1 GiB"]);
});
it("orders document views without reordering the source", () => {
  const items = [{ name:"Item 10", plaintextSize:12, createdAt:"2026-12-15" },
    { name:"Item 2", plaintextSize:15, createdAt:"2026-12-14" }];
  expect(sorted(items, "name")[0]).toBe(items[1]);
  expect(sorted(items, "size")[0]).toBe(items[1]);
  expect(sorted(items, "oldest")[0]).toBe(items[1]);
  expect(sorted(items, "newest")[0]).toBe(items[0]);
  expect(items[0].name).toBe("Item 10");
});
