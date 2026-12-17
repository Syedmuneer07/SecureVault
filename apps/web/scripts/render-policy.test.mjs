import { readFileSync } from "node:fs";
import { parse } from "yaml";
import { expect, it } from "vitest";
import { checkImmutableAssets, checkWorkerResponse, documentPolicy, headerMatches, workerAsset, workerPath, workerPolicy } from "./render-policy.mjs";

const blueprint = parse(readFileSync(new URL("../../../render.yaml", import.meta.url), "utf8"));
const site = blueprint.services.find(service => service.runtime === "static" && service.rootDir === "apps/web");
const documents = ["/", "/index.html", "/login*", "/register*", "/dashboard*", "/documents*",
  "/credentials*", "/links*", "/favourites*", "/settings*", "/vault/*"];
const rules = name => site.headers.filter(header => header.name.toLowerCase() === name)
  .map(({ path, value }) => [path, value]);

const hsts = site.headers.find(rule => rule.name === "Strict-Transport-Security");
it("accepts only the configured HSTS or approved Render policy", () => {
  expect(headerMatches(hsts, "max-age=31536000")).toBe(true);
  expect(headerMatches(hsts, "max-age=315360000; includeSubdomains; preload")).toBe(true);
  expect(headerMatches(hsts, "max-age=315360000; includeSubDomains; preload")).toBe(true);
});

it("rejects missing, weaker, ambiguous, malformed and unapproved HSTS", () => {
  for (const value of [null, "", "max-age=0", "max-age=31535999; includeSubDomains; preload",
    "max-age=315360000", "max-age=315360000; preload", "max-age=315360000; includeSubDomains",
    "max-age=315360000x; includeSubDomains; preload", "max-age=31536000, max-age=0",
    "max-age=315360000; includeSubDomains; preload; max-age=0"]) {
    expect(headerMatches(hsts, value)).toBe(false);
  }
});

it("keeps document revalidation distinct from immutable caching and five-minute shared reuse", () => {
  const caches = site.headers.filter(rule => rule.name === "Cache-Control");
  for (const rule of caches) {
    const asset = rule.path === "/assets/*";
    expect(headerMatches(rule, "no-cache")).toBe(!asset);
    expect(headerMatches(rule, "public, max-age=31536000, immutable")).toBe(asset);
    for (const value of [null, "public, max-age=0, s-maxage=300", "max-age=0", "no-cache, immutable"]) {
      expect(headerMatches(rule, value)).toBe(false);
    }
  }
  expect(headerMatches({ name: "Content-Security-Policy", value: documentPolicy }, workerPolicy)).toBe(false);
});

it("requires Vite hash suffixes throughout the immutable asset directory", () => {
  checkImmutableAssets(["/assets/index-A123_b-c.css", "/assets/argon2.worker-DU8L1dKj.js"]);
  for (const path of ["/assets/logo.svg", "/assets/nested", "/assets/app.js", "/assets/app-v1.js"]) {
    expect(() => checkImmutableAssets([path])).toThrow();
  }
});

it("limits document CSP to SPA routes and gives only Argon2 permission to compile WASM", () => {
  const policies = rules("content-security-policy");
  expect(policies).toHaveLength(documents.length + 1);
  for (const path of documents) expect(policies).toContainEqual([path, documentPolicy]);
  expect(policies).toContainEqual([workerPath, workerPolicy]);
  expect(documentPolicy).not.toMatch(/unsafe-eval|unsafe-inline|\*/);
  expect(documentPolicy.split("; ")).toEqual(expect.arrayContaining([
    "default-src 'none'", "frame-ancestors 'none'", "worker-src 'self'",
    "script-src 'self' https://apis.google.com", "frame-src blob: https://vault-a1b75.firebaseapp.com"
  ]));
});

it("preserves global security headers, asset caching, document revalidation and SPA rewrite", () => {
  expect(site.headers).toHaveLength(29);
  for (const [name, value] of Object.entries({
    "x-content-type-options": "nosniff", "x-frame-options": "DENY",
    "referrer-policy": "no-referrer", "strict-transport-security": "max-age=31536000",
    "permissions-policy": "camera=(), microphone=(), geolocation=(), payment=(), usb=()"
  })) expect(rules(name)).toEqual([["/*", value]]);
  const cache = rules("cache-control");
  expect(cache).toContainEqual(["/assets/*", "public, max-age=31536000, immutable"]);
  for (const path of documents) expect(cache).toContainEqual([path, "no-cache"]);
  expect(site.routes).toContainEqual({ type: "rewrite", source: "/*", destination: "/index.html" });
});

it("matches new Vite hashes and rejects missing, ambiguous or renamed workers", () => {
  const paths = ["Ab_4-1z", "nextHash2027"].map(hash => "/assets/argon2.worker-" + hash + ".js");
  for (const path of paths) expect(workerAsset([path, "/assets/archive.worker-x.js"])).toBe(path);
  expect(() => workerAsset(paths)).toThrow();
  expect(() => workerAsset(["/assets/argon2.js"])).toThrow();
});

function response(policy, type = "text/javascript; charset=utf-8", status = 200) {
  const headers = new Headers({ "content-type": type });
  for (const value of policy) headers.append("content-security-policy", value);
  return new Response(null, { status, headers });
}

it("rejects a document policy on the worker even alongside a valid worker policy", () => {
  checkWorkerResponse(response([workerPolicy]));
  for (const policies of [[], [documentPolicy], [workerPolicy, documentPolicy],
    [workerPolicy.replace("wasm-unsafe-eval", "unsafe-eval")]]) {
    expect(() => checkWorkerResponse(response(policies))).toThrow();
  }
});

it("rejects an HTML fallback or failed worker request", () => {
  expect(() => checkWorkerResponse(response([workerPolicy], "text/html"))).toThrow();
  expect(() => checkWorkerResponse(response([workerPolicy], "application/javascript", 404))).toThrow();
});
