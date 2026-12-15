import { afterEach, describe, expect, it, vi } from "vitest";
import type { User } from "firebase/auth";
import { authSession } from "./authSession";
import { apiRequest } from "../api";
import { auth } from "../firebase/auth";

vi.mock("../firebase/auth", () => ({ auth: { currentUser: null } }));

function start() {
  const getIdToken = vi.fn(async () => "dummy");
  const user = { uid: "test", getIdToken } as unknown as User;
  Object.assign(auth, { currentUser: user });
  authSession.observe(user);
  return { user, getIdToken };
}

afterEach(() => {
  authSession.finishLogout();
  vi.unstubAllGlobals();
});

describe("authentication lifecycle", () => {
  it("blocks observer restoration and requests through failed sign-out until retry", async () => {
    const { user, getIdToken } = start();
    const old = authSession.signal;
    const generation = authSession.generation;
    authSession.blockLogout();
    expect(old.aborted).toBe(true);
    expect(authSession.observe(user)).toBe(false);
    await expect(apiRequest("/me")).rejects.toMatchObject({ name: "AbortError" });
    expect(getIdToken).not.toHaveBeenCalled();
    authSession.blockLogout();
    authSession.finishLogout();
    authSession.observe(user);
    expect(authSession.matches(user, generation)).toBe(false);
    expect(authSession.matches(user, authSession.generation)).toBe(true);
  });

  it("distinguishes token refresh from same-UID replacement", () => {
    const { user } = start();
    const old = authSession.signal;
    authSession.observe(user);
    expect(old.aborted).toBe(false);
    start();
    expect(old.aborted).toBe(true);
  });

  it.each(["token", "fetch", "parse"])("rejects a same-account restart during %s", async stage => {
    const { user, getIdToken } = start();
    function restart() {
      authSession.observe(null);
      authSession.observe(user);
    }
    if (stage === "token") getIdToken.mockImplementation(async () => {
      restart();
      return "stale";
    });
    const json = vi.fn(async () => {
      if (stage === "parse") restart();
      return { ok: true };
    });
    const fetchMock = vi.fn(async () => {
      if (stage === "fetch") restart();
      return { ok: true, json };
    });
    vi.stubGlobal("fetch", fetchMock);
    await expect(apiRequest("/me")).rejects.toMatchObject({ name: "AbortError" });
    expect(fetchMock).toHaveBeenCalledTimes(stage === "token" ? 0 : 1);
    expect(json).toHaveBeenCalledTimes(stage === "parse" ? 1 : 0);
  });

  it.each(["caller", "logout"])("aborts in-flight fetch on %s", async source => {
    start();
    const controller = new AbortController();
    vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
      if (source === "caller") controller.abort();
      else authSession.blockLogout();
      expect(init.signal?.aborted).toBe(true);
      return Response.json({});
    });
    await expect(apiRequest("/me", { signal: controller.signal })).rejects.toMatchObject({ name: "AbortError" });
  });

  it("rejects an unexpected owner before token retrieval", async () => {
    const { getIdToken } = start();
    await expect(apiRequest("/me", {}, "other")).rejects.toThrow();
    expect(getIdToken).not.toHaveBeenCalled();
  });
});

it("prevents redirect, cache and referrer overrides on authenticated calls", async () => {
  start();
  vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
    expect(init).toMatchObject({ redirect: "error", cache: "no-store", referrerPolicy: "no-referrer" });
    return Response.json({});
  });
  await apiRequest("/me", { redirect: "follow", cache: "force-cache", referrerPolicy: "unsafe-url" });
});
