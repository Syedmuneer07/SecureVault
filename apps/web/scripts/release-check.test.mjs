import { readFileSync } from "node:fs";
import { parse } from "yaml";
import { expect, it } from "vitest";
import { checkAsset, documentCache, fingerprint, origin, routes, verifyHosted, verifyReference } from "./release-check.mjs";
import { documentPolicy } from "./render-policy.mjs";

const shell = Buffer.from('<div id="root"></div>');
const cdn = "public, max-age=0, s-maxage=300";
const immutable = "public, max-age=31536000, immutable";
const asset = "/assets/index-12345678.js";
const headers = parse(readFileSync(new URL("../../../render.yaml", import.meta.url), "utf8"))
  .services.find(service => service.runtime === "static").headers;

function fixture(path = "/", cache = cdn, body = shell) {
  const h = new Headers({ "Content-Type": "text/html; charset=utf-8" });
  for (const rule of headers) if (rule.path === "/*") h.set(rule.name, rule.value);
  if (path !== asset) h.set("Content-Security-Policy", documentPolicy);
  if (cache !== null) h.set("Cache-Control", cache);
  return { status: 200, url: origin + path, headers: h, arrayBuffer: async () => body };
}

it.each([["no-cache", "repository"], [cdn, "approved CDN exception"]])("classifies %s on verified pages", (cache, label) => {
  expect(routes).toHaveLength(12);
  for (const path of routes) expect(documentCache(path, fixture(path, cache), shell, shell)).toBe(label);
});

it.each([null, "", "public, max-age=0, s-maxage=301", "public, max-age=1, s-maxage=300",
  cdn + ", stale-if-error=60", cdn + ", no-cache", "public, max-age=0, s-maxage=300s",
  "max-age=0", "no-cache, no-cache", immutable])("rejects document cache %s", cache => {
  expect(() => documentCache("/", fixture("/", cache), shell, shell)).toThrow();
});

it("rejects combined duplicate headers and cookies even on an exact shell", () => {
  for (const [key, value] of [["Cache-Control", "no-cache"], ["Set-Cookie", ""]]) {
    const response = fixture();
    response.headers.append(key, value);
    expect(() => documentCache("/", response, shell, shell)).toThrow();
  }
});

it.each(["/api/v1/me", "/api/v1/vault/status", asset, "/vault/unknown", "/login-extra",
  "https://storage.invalid/private", "blob:https://example.invalid/file", "/?user=1"])("rejects %s", path => {
  expect(() => documentCache(path, fixture(path), shell, shell)).toThrow();
});

it("rejects non-200, redirects, other origins and incorrect MIME types", () => {
  for (const change of [{status: 304}, {redirected: true}, {url: "https://other.invalid/"}]) {
    expect(() => documentCache("/", {...fixture(), ...change}, shell, shell)).toThrow();
  }
  for (const type of ["text/plain", "text/htmlx", "application/json", ""]) {
    const response = fixture();
    response.headers.set("Content-Type", type);
    expect(() => documentCache("/", response, shell, shell)).toThrow();
  }
});

it("fails closed on missing or modified build references", () => {
  const files = new Map([["/index.html", shell], [asset, Buffer.from("original")]]);
  const id = fingerprint(files);
  verifyReference(files, id);
  expect(() => verifyReference(files, null)).toThrow();
  files.set(asset, Buffer.from("changed"));
  expect(() => verifyReference(files, id)).toThrow();
  files.delete(asset);
  expect(() => verifyReference(files, id)).toThrow();
});

it("rejects stale or personalized HTML even with an approved cache value", () => {
  for (const body of ["stale release", "personalized", shell.toString() + " "]) {
    expect(() => documentCache("/", fixture(), shell, Buffer.from(body))).toThrow();
  }
});

it("requires matching assets and exact immutable caching", () => {
  checkAsset(asset, fixture(asset, immutable), shell, shell);
  expect(() => checkAsset(asset, fixture(asset), shell, shell)).toThrow();
  expect(() => checkAsset(asset, {...fixture(asset, immutable), status: 404}, shell, shell)).toThrow();
  expect(() => checkAsset(asset, fixture(asset, immutable), shell, Buffer.from("modified"))).toThrow();
});

it("rejects security header drift and a release with a stale lazy asset", async () => {
  const files = new Map([["/index.html", shell], [asset, shell]]);
  const verify = get => verifyHosted(files, headers, "/unused", ["/", asset], get);
  const get = path => fixture(path, path === asset ? immutable : cdn);
  await expect(verify(get)).resolves.toHaveLength(2);
  await expect(verify(path => path === asset
    ? new Response("Not found", { status: 404 }) : get(path))).rejects.toThrow("returned HTTP 404");
  for (const name of ["Content-Security-Policy", "Strict-Transport-Security", "Referrer-Policy"]) {
    await expect(verify(path => {
      const r = get(path);
      r.headers.delete(name);
      return r;
    })).rejects.toThrow();
  }
  await expect(verify(path => path === asset ? fixture(path, immutable, Buffer.from("old")) : get(path))).rejects.toThrow();
});
