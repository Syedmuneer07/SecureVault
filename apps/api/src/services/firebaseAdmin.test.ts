import { beforeEach, expect, it, vi } from "vitest";

const fake = vi.hoisted(() => ({
  read: vi.fn(), cert: vi.fn(), init: vi.fn(), auth: vi.fn(),
}));
vi.mock("../config/env.js", () => ({ default: {
  firebaseServiceAccount: "private-marker.json", firebaseProjectId: "demo",
} }));
vi.mock("node:fs", () => ({ default: { readFileSync: fake.read } }));
vi.mock("firebase-admin/app", () => ({
  getApps: () => [], getApp: vi.fn(), cert: fake.cert, initializeApp: fake.init,
}));
vi.mock("firebase-admin/auth", () => ({ getAuth: fake.auth }));

const fixture = {
  type: "service_account", project_id: "demo", client_email: "test@example.invalid",
  private_key: "private-marker",
};
beforeEach(() => {
  vi.resetModules();
  vi.resetAllMocks();
  fake.read.mockReturnValue(JSON.stringify(fixture));
});

it.each([
  ["FILE_MISSING", () => fake.read.mockImplementation(() => { throw Object.assign(Error("private-marker"), { code: "ENOENT" }); })],
  ["FILE_UNREADABLE", () => fake.read.mockImplementation(() => { throw Error("private-marker"); })],
  ["FILE_EMPTY", () => fake.read.mockReturnValue("  ")],
  ["INVALID_JSON", () => fake.read.mockReturnValue("{private-marker")],
  ["INVALID_SERVICE_ACCOUNT", () => fake.read.mockReturnValue(JSON.stringify({ ...fixture, client_email: "" }))],
  ["PROJECT_MISMATCH", () => fake.read.mockReturnValue(JSON.stringify({ ...fixture, project_id: "other" }))],
  ["SDK_REJECTED", () => fake.cert.mockImplementation(() => { throw Error("private-marker"); })],
] as const)("reports FIREBASE_%s without exposing credentials", async (code, arrange) => {
  arrange();
  const load = import("./firebaseAdmin.js");
  await expect(load).rejects.toThrow("FIREBASE_" + code);
  await expect(load).rejects.not.toThrow("private-marker");
  expect(fake.auth).not.toHaveBeenCalled();
});

it("passes the validated file path and project to the SDK", async () => {
  fake.cert.mockReturnValue("dummy");
  await import("./firebaseAdmin.js");
  expect(fake.cert).toHaveBeenCalledWith(expect.stringMatching(/private-marker\.json$/));
  expect(fake.init).toHaveBeenCalledWith({ credential: "dummy", projectId: "demo" });
  expect(fake.auth).toHaveBeenCalledOnce();
});
