import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { checkImmutableAssets, documentPolicy, workerAsset } from "./render-policy.mjs";
import { fingerprint, origin, routes, verifyHosted, verifyReference } from "./release-check.mjs";

const hosted = process.argv.includes("--hosted");
const release = process.env.RENDER === "true" || process.env.SECUREVAULT_RELEASE === "1";
const dist = new URL("../dist/", import.meta.url);
const receipt = new URL("../node_modules/.securevault-release.sha256", import.meta.url);
const files = new Map();
function include(path) {
  files.set(path, readFileSync(new URL(path.slice(1), dist)));
}
include("/index.html");
const emitted = readdirSync(new URL("assets/", dist)).map(file => "/assets/" + file);
checkImmutableAssets(emitted);
if (existsSync(new URL("../public/assets/", import.meta.url))) {
  throw new Error("Keep unprocessed public files outside the immutable assets directory.");
}
for (const path of emitted) include(path);
for (const path of ["/favicon.svg", "/icons.svg"]) include(path);

const html = files.get("/index.html").toString();
if (hosted || release) {
  const fallback = documentPolicy.replace("frame-ancestors 'none'; ", "");
  if (!html.includes(`<meta http-equiv="Content-Security-Policy" content="${fallback}">`)) {
    throw new Error("Missing or inconsistent release HTML fallback policy.");
  }
}
for (const [, path] of html.matchAll(/\b(?:href|src)="([^"]+)"/g)) {
  if (!files.has(path)) throw new Error("HTML references an unknown release asset");
}
const entry = html.match(/<script\b[^>]*\bsrc="(\/assets\/[\w.-]+\.js)"/)?.[1];
if (!entry) throw new Error("Could not locate the Vite entry script.");
const script = files.get(entry).toString();
const worker = workerAsset([...new Set(script.match(/\/assets\/argon2\.worker-[\w-]+\.js/g) ?? [])]);
if (workerAsset(emitted) !== worker) throw new Error("Argon2 worker reference differs from build output.");

if (!hosted) {
  if (release) writeFileSync(receipt, fingerprint(files));
  console.log("Built Argon2 asset matched Render path", worker);
} else {
  await checkHostedRelease().catch(error => {
    console.error("Hosted verification failed:", error.message);
    process.exitCode = 1;
  });
}

async function checkHostedRelease() {
  verifyReference(files, existsSync(receipt) && readFileSync(receipt, "utf8"));
  const { parse } = await import("yaml");
  const config = parse(readFileSync(new URL("../../../render.yaml", import.meta.url), "utf8"));
  const { headers } = config.services.find(s => s.runtime === "static" && s.rootDir === "apps/web");
  const pages = process.argv.includes("--headers") ? routes : ["/"];
  const assets = [...files.keys()].filter(path => path !== "/index.html");
  const results = await verifyHosted(files, headers, worker, [...assets, ...pages], path =>
    fetch(origin + path, { redirect: "error", signal: AbortSignal.timeout(20000), cache: "no-store" }));
  console.log("Verified release SHA-256", fingerprint(files));
  for (const row of results.filter(row => pages.includes(row.path))) {
    console.log(row.path, "Cache-Control:", row.cache);
  }
  const approved = results.filter(row => row.hsts === "approved Render").length;
  console.log("HSTS repository:", results.length - approved, "approved Render:", approved);
  console.log("Verified HTML:", pages.length, "hashed immutable assets:", emitted.length,
    "public SVGs:", assets.length - emitted.length, "Argon2 CSP:", worker);
}
