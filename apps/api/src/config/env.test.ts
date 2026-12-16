import { afterEach, beforeEach, expect, it, vi } from "vitest";

vi.mock("dotenv", () => ({ default: { config: () => {} } }));

beforeEach(() => {
  vi.resetModules();
  const settings = {
    RENDER: "true", NODE_ENV: "production", PORT: "10000",
    RENDER_EXTERNAL_HOSTNAME: "api.onrender.com",
    CLIENT_ORIGIN: "https://site.onrender.com", TRUSTED_PROXY_CIDRS: "",
    MONGODB_URI: "mongodb+srv://example.invalid/db",
    FIREBASE_PROJECT_ID: "demo", FIREBASE_SERVICE_ACCOUNT_PATH: "dummy.json",
    R2_ACCOUNT_ID: "a".repeat(32), R2_BUCKET_NAME: "test-bucket",
    R2_ACCESS_KEY_ID: "dummy", R2_SECRET_ACCESS_KEY: "dummy",
  };
  for (const [key, value] of Object.entries(settings)) vi.stubEnv(key, value);
});
afterEach(() => { vi.unstubAllEnvs(); });

it("accepts a distinct Render Static Site origin", async () => {
  expect((await import("./env.js")).default.clientOrigin).toBe("https://site.onrender.com");
});

it.each([
  ["NODE_ENV", "development", "NODE_ENV=production"],
  ["CLIENT_ORIGIN", undefined, "CLIENT_ORIGIN is missing"],
  ["CLIENT_ORIGIN", '"https://site.onrender.com"', "whitespace and quotes"],
  ["CLIENT_ORIGIN", "https://site.onrender.com ", "whitespace and quotes"],
  ["CLIENT_ORIGIN", "https://site.onrender.com/", "without a path"],
  ["CLIENT_ORIGIN", "https://api.onrender.com", "this Web Service"],
  ["CLIENT_ORIGIN", "https://site.onrender.com/?private-marker", "without a path"],
])("diagnoses rejected Render settings without echoing input (case %#)", async (key, value, expected) => {
  vi.stubEnv(key, value);
  const result = import("./env.js");
  await expect(result).rejects.toThrow(expected);
  if (value) await expect(result).rejects.not.toThrow(value);
});
