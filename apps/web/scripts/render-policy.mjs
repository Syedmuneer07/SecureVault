import { readFileSync } from "node:fs";
import { matchesGlob } from "node:path";

export const documentPolicy = readFileSync(new URL("../render-csp.txt", import.meta.url), "utf8").trim();
export const workerPath = "/assets/argon2.worker-*.js";
export const workerPolicy = "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'";

export function headerMatches(rule, actual) {
  if (rule.name.toLowerCase() === "strict-transport-security") {
    // Render's approved 10-year policy is the only exception to the Blueprint.
    return rule.value === "max-age=31536000" && (actual === rule.value ||
      /^max-age=315360000;[ \t]*includesubdomains;[ \t]*preload$/i.test(actual ?? ""));
  }
  return actual === rule.value;
}

export function checkImmutableAssets(paths) {
  // Vite's default output uses an eight-character content hash. Do not allow
  // copied public files or fixed names to inherit the one-year asset policy.
  for (const path of paths) {
    if (!/^\/assets\/[\w.-]+-[\w-]{8}\.[a-z0-9]+$/i.test(path)) {
      throw new Error("Review unversioned or unexpected immutable asset: " + path);
    }
  }
}

export function workerAsset(paths) {
  const workers = paths.filter(path => matchesGlob(path, workerPath));
  if (workers.length !== 1 || !/^\/assets\/argon2\.worker-[\w-]+\.js$/.test(workers[0])) {
    throw new Error("Expected one hashed Argon2 worker. Review Vite output and the Render CSP path.");
  }
  return workers[0];
}

export function checkWorkerResponse(response) {
  const { status, headers } = response;
  if (status !== 200 || !/^(application|text)\/javascript(?:;|$)/i.test(headers.get("content-type") ?? "")) {
    throw new Error("Expected HTTP 200 and JavaScript MIME type for the Argon2 worker.");
  }
  // Fetch combines repeated headers. Reject a second policy even if the first allows WASM.
  if (headers.get("content-security-policy") !== workerPolicy) {
    throw new Error("Argon2 needs exactly its worker CSP. Check for overlapping Render rules.");
  }
}
