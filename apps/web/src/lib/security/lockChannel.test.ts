import { afterEach, expect, it, vi } from "vitest";
import { openLockChannel } from "./lockChannel";
import { VAULT_SECURITY_CONFIG } from "../../config/vault.config";

const key = VAULT_SECURITY_CONFIG.BROADCAST_CHANNEL_NAME;
afterEach(() => { vi.unstubAllGlobals(); });

function setup(fallback = false) {
  const events = new EventTarget();
  const lock = vi.fn();
  const postMessage = vi.fn();
  const setItem = vi.fn();
  let receive: (data: unknown) => void;
  vi.stubGlobal("window", events);
  vi.stubGlobal("localStorage", { setItem, removeItem: vi.fn() });
  vi.stubGlobal("BroadcastChannel", class {
    postMessage = postMessage;
    onmessage?: (event: { data: unknown }) => void;
    constructor() {
      if (fallback) throw new Error("disabled");
      receive = data => this.onmessage?.({ data });
    }
    close() {}
  });
  const channel = openLockChannel("test", lock);
  channel.send();
  const storage = (newValue: string) =>
    events.dispatchEvent(Object.assign(new Event("storage"), { key, newValue }));
  return { channel, lock, storage, receive: receive!, postMessage, raw: setItem.mock.calls[0][1] };
}

it("accepts only fresh account-specific locks and deduplicates across transports", () => {
  const { channel, lock, receive, storage, raw, postMessage } = setup();
  const valid = JSON.parse(raw);
  for (const change of [{ uid: "other" }, { type: "UNLOCK" }, { type: "LOGIN" },
    { id: "" }, { time: 0 }, { extra: true }]) receive({ ...valid, ...change });
  storage("broken");
  expect(lock).not.toHaveBeenCalled();
  receive(postMessage.mock.calls[0][0]);
  storage(raw);
  receive(valid);
  expect(lock).toHaveBeenCalledTimes(1);
  expect(postMessage).toHaveBeenCalledTimes(1);
  channel.close();
});

it("supports storage alone and removes the listener on close", () => {
  const { channel, lock, storage, raw } = setup(true);
  storage(raw);
  expect(lock).toHaveBeenCalledTimes(1);
  channel.close();
  storage(JSON.stringify({ ...JSON.parse(raw), id: crypto.randomUUID() }));
  expect(lock).toHaveBeenCalledTimes(1);
});
