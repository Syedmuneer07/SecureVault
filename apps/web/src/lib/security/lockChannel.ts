import { VAULT_SECURITY_CONFIG } from "../../config/vault.config";

const name = VAULT_SECURITY_CONFIG.BROADCAST_CHANNEL_NAME;
const lifetime = 60_000;

export function openLockChannel(uid: string, lock: () => void) {
  let channel: BroadcastChannel | undefined;
  let closed = false;
  const seen = new Set<string>();

  function receive(data: unknown) {
    if (closed || !data || typeof data !== "object") return;
    const message = data as Record<string, unknown>;
    const { type, id, time } = message;
    if (Object.keys(data).length !== 4 || type !== "LOCK_VAULT" ||
        message.uid !== uid || typeof id !== "string" ||
        !/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id) ||
        typeof time !== "number" || !Number.isSafeInteger(time) ||
        Math.abs(Date.now() - time) > lifetime || seen.has(id)) return;
    if (seen.size >= 256) seen.delete(seen.values().next().value!);
    seen.add(id);
    lock();
  }

  function storage(event: StorageEvent) {
    if (event.key !== name || !event.newValue || event.newValue.length > 1024) return;
    try { receive(JSON.parse(event.newValue)); } catch { /* malformed event */ }
  }

  try {
    channel = new BroadcastChannel(name);
    channel.onmessage = event => receive(event.data);
  } catch { /* Storage events still work in restricted browsers. */ }
  window.addEventListener("storage", storage);

  return {
    send() {
      if (closed) return;
      const message = { type: "LOCK_VAULT", uid, id: crypto.randomUUID(), time: Date.now() };
      try { channel?.postMessage(message); } catch { /* use storage below */ }
      // Send on both transports for tabs with different capabilities.
      try {
        localStorage.setItem(name, JSON.stringify(message));
        localStorage.removeItem(name);
      } catch { /* Local invalidation never depends on storage access. */ }
    },
    close() {
      closed = true;
      window.removeEventListener("storage", storage);
      channel?.close();
    },
  };
}
