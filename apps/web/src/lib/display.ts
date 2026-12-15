export type Theme = "dark" | "light" | "system";
export function themePreference(value: unknown): Theme {
  return value === "light" || value === "system" ? value : "dark";
}
export function size(bytes: number) {
  if (bytes < 1024) return bytes + " B";
  const power = Math.min(3, Math.floor(Math.log2(bytes) / 10));
  return Number((bytes / 1024 ** power).toFixed(1)) + " " + ["B", "KiB", "MiB", "GiB"][power];
}
export const sortOptions = { newest: "Newest first", oldest: "Oldest first", name: "Name A–Z", size: "Largest first" };
export function sorted<T extends { name: string; createdAt: string; plaintextSize: number }>(rows: T[], by: string) {
  return [...rows].sort((a,b) => by === "name" ? a.name.localeCompare(b.name, undefined, { numeric: true })
    : by === "size" ? b.plaintextSize - a.plaintextSize
    : (Date.parse(b.createdAt) - Date.parse(a.createdAt)) * (by === "oldest" ? -1 : 1));
}
