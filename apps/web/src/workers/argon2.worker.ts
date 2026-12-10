import {
    deriveKeyCore,
  } from "../lib/crypto/keyDerivationCore";
  
  import type {
    KdfConfig,
  } from "../lib/crypto/types";
  
  interface DeriveKeyRequest {
    type: "DERIVE_KEY";
    password: string;
    config: KdfConfig;
  }
  
  type DeriveKeyResponse =
    | {
        type: "SUCCESS";
        key: CryptoKey;
      }
    | {
        type: "ERROR";
        message: string;
      };
  
  // A small explicit worker interface avoids
  // conflicting DOM and WebWorker type declarations.
  const workerScope = self as unknown as {
    onmessage:
      | ((event: MessageEvent<DeriveKeyRequest>) => void)
      | null;
  
    postMessage: (response: DeriveKeyResponse) => void;
  };
  
  let running = false;
  
  workerScope.onmessage = async (
    event: MessageEvent<DeriveKeyRequest>
  ) => {
    if (running) {
      return;
    }
  
    running = true;
  
    const request = event.data;
  
    try {
      if (request.type !== "DERIVE_KEY") {
        throw new Error("Invalid worker request.");
      }
  
      const key = await deriveKeyCore(
        request.password,
        request.config
      );
  
      workerScope.postMessage({
        type: "SUCCESS",
        key,
      });
    } catch {
      // Do not return sensitive inputs or internal details.
      workerScope.postMessage({
        type: "ERROR",
        message: "Password key derivation failed.",
      });
    } finally {
      request.password = "";
    }
  };