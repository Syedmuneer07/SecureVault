import type { KdfConfig } from "./types";

type WorkerResponse =
  | {
      type: "SUCCESS";
      key: CryptoKey;
    }
  | {
      type: "ERROR";
      message: string;
    };

const DERIVATION_TIMEOUT_MS = 120_000;

export const deriveKeyInWorker = (
  password: string,
  config: KdfConfig,
  signal?: AbortSignal
): Promise<CryptoKey> => {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(
        new DOMException(
          "Key derivation cancelled.",
          "AbortError"
        )
      );

      return;
    }

    const worker = new Worker(
      new URL(
        "../../workers/argon2.worker.ts",
        import.meta.url
      ),
      {
        type: "module",
      }
    );

    let settled = false;

    let timeoutId:
      | ReturnType<typeof setTimeout>
      | undefined;

    const cleanup = () => {
      if (timeoutId !== undefined) {
        clearTimeout(timeoutId);
      }

      signal?.removeEventListener(
        "abort",
        handleAbort
      );

      worker.onmessage = null;

      worker.onerror = null;

      worker.onmessageerror = null;

      worker.terminate();
    };

    const succeed = (key: CryptoKey) => {
      if (settled) return;

      settled = true;

      cleanup();

      resolve(key);
    };

    const fail = (error: Error) => {
      if (settled) return;

      settled = true;

      cleanup();

      reject(error);
    };

    const handleAbort = () => {
      fail(
        new DOMException(
          "Key derivation cancelled.",
          "AbortError"
        )
      );
    };

    worker.onmessage = (
      event: MessageEvent<WorkerResponse>
    ) => {
      const response = event.data;

      if (response.type === "SUCCESS") {
        if (
          !response.key ||
          response.key.extractable ||
          response.key.type !== "secret" ||
          response.key.algorithm.name !== "AES-GCM" ||
          (response.key.algorithm as AesKeyAlgorithm)
            .length !== 256 ||
          !response.key.usages.includes("wrapKey") ||
          !response.key.usages.includes("unwrapKey")
        ) {
          fail(
            new Error("Invalid derived key.")
          );

          return;
        }

        succeed(response.key);
      } else {
        fail(
          new Error("Key derivation failed.")
        );
      }
    };

    worker.onerror = () => {
      fail(
        new Error("Cryptographic worker failed.")
      );
    };

    worker.onmessageerror = () => {
      fail(
        new Error("Invalid worker response.")
      );
    };

    signal?.addEventListener(
      "abort",
      handleAbort,
      { once: true }
    );

    timeoutId = setTimeout(() => {
      fail(
        new Error("Key derivation timed out.")
      );
    }, DERIVATION_TIMEOUT_MS);

    if (signal?.aborted) {
      handleAbort();
      return;
    }

    try {
      worker.postMessage({
        type: "DERIVE_KEY",
        password,
        config,
      });
    } catch {
      fail(
        new Error("Unable to start key derivation.")
      );
    }
  });
};