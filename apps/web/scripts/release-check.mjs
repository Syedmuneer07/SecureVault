import { createHash } from "node:crypto";
import { checkImmutableAssets, checkWorkerResponse, documentPolicy, headerMatches, workerPath } from "./render-policy.mjs";

export const origin = "https://securevault-web-g6nt.onrender.com";
export const routes = Object.freeze([
  "/", "/index.html", "/login", "/register", "/dashboard", "/documents", "/credentials",
  "/links", "/favourites", "/settings", "/vault/setup", "/vault/unlock"
]);
const cdn = "public, max-age=0, s-maxage=300";
const immutable = "public, max-age=31536000, immutable";

export function fingerprint(files) {
  const hash = createHash("sha256");
  for (const path of [...files.keys()].sort()) {
    const bytes = files.get(path);
    if (!bytes.length) throw new Error("Empty release file: " + path);
    hash.update(JSON.stringify([path, bytes.length])).update(bytes);
  }
  return hash.digest("hex");
}

export function verifyReference(files, receipt) {
  if (!files.has("/index.html") || !receipt || receipt !== fingerprint(files)) {
    throw new Error("Missing or modified release build. Rebuild the intended revision in release mode.");
  }
}

function checkBytes(path, response, expected, bytes) {
  if (response.status !== 200 || response.redirected || response.url !== origin + path) {
    throw new Error("Unexpected release URL or status: " + path);
  }
  if (response.headers.has("set-cookie")) throw new Error("Set-Cookie on public release: " + path);
  if (!expected?.length || !expected.equals(bytes)) throw new Error("Release bytes differ: " + path);
}

export function documentCache(path, response, shell, bytes) {
  if (!routes.includes(path)) throw new Error("Outside public SPA allowlist");
  checkBytes(path, response, shell, bytes);
  const type = response.headers.get("content-type") ?? "";
  if (!/^text\/html(?:;[ \t]*charset=(?:utf-8|"utf-8"))?$/i.test(type)) {
    throw new Error("Invalid HTML MIME: " + path);
  }
  const policy = response.headers.get("cache-control");
  if (policy === "no-cache") return "repository";
  if (policy === cdn) return "approved CDN exception";
  throw new Error("Invalid document Cache-Control: " + path);
}

export function checkAsset(path, response, expected, bytes) {
  checkBytes(path, response, expected, bytes);
  if (path.startsWith("/assets/")) {
    checkImmutableAssets([path]);
    if (response.headers.get("cache-control") !== immutable) {
      throw new Error("Invalid immutable Cache-Control: " + path);
    }
  }
}

// All requests are derived from the local build and exact route list, never hosted HTML.
export async function verifyHosted(files, headers, worker, paths, get) {
  const results = [];
  for (const path of paths) {
    const page = routes.includes(path);
    if (!page && !files.has(path)) throw new Error("Unknown release asset");
    const response = await get(path);
    const bytes = Buffer.from(await response.arrayBuffer());
    // Error pages can lack site headers. Report the missing release file first.
    if (response.status !== 200) throw new Error(path + " returned HTTP " + response.status);
    const rules = headers.filter(rule => rule.path === workerPath ? path === worker :
      rule.path.endsWith("*") ? path.startsWith(rule.path.slice(0, -1)) : path === rule.path);
    const caches = rules.filter(r => r.name.toLowerCase() === "cache-control");
    const expected = page ? "no-cache" : path.startsWith("/assets/") ? immutable : null;
    if (caches.length !== Number(!!expected) || (expected && caches[0].value !== expected)) {
      throw new Error("Missing or conflicting repository cache rule: " + path);
    }
    let hsts = "repository";
    for (const rule of rules) {
      if (rule.name === "Cache-Control" && page) continue;
      const actual = response.headers.get(rule.name);
      if (!headerMatches(rule, actual)) throw new Error(path + " invalid " + rule.name);
      if (rule.name === "Strict-Transport-Security" && actual !== rule.value) hsts = "approved Render";
    }
    if (page && response.headers.get("content-security-policy") !== documentPolicy) {
      throw new Error("Document CSP mismatch: " + path);
    }
    if (path === worker) checkWorkerResponse(response);
    else if (!page && response.headers.has("content-security-policy")) {
      throw new Error("Unexpected asset CSP: " + path);
    }
    let cache = expected ? "repository" : "outside cache rules";
    if (page) cache = documentCache(path, response, files.get("/index.html"), bytes);
    else checkAsset(path, response, files.get(path), bytes);
    results.push({ path, cache, hsts });
  }
  return results;
}
