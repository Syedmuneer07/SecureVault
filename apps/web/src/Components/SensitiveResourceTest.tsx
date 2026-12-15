import {
  useRef,
  useState,
} from "react";

import {
  useVault,
} from "../context/VaultContext";

import {
  useSensitiveResources,
} from "../hooks/useSensitiveResources";

import {
  createSecurePreview,
} from "../lib/security/securePreview";

import {
  clearSensitiveBuffer,
  isCryptoCancellationError,
} from "../lib/crypto/cancellation";

import {
  encryptFile,
  decryptFile,
} from "../lib/crypto/fileEncryption";

import type {
  CryptoOperationOptions,
} from "../lib/crypto/cancellation";

import type {
  SecurePreview,
} from "../lib/security/securePreview";

import {
  base64ToBytes,
} from "../lib/crypto/encoding";

// A small PNG used only for development testing.
const TEST_PNG_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jKZkAAAAASUVORK5CYII=";

const SensitiveResourceTest = () => {
  const {
    acquireSessionLease,
  } = useVault();

  const {
    getResourceManager,

    disposeResources,
  } = useSensitiveResources();

  const previewRef =
    useRef<SecurePreview | null>(null);

  const runningRef = useRef(false);

  const [previewUrl, setPreviewUrl] =
    useState<string | null>(null);

  const [testing, setTesting] =
    useState(false);

  const [result, setResult] =
    useState("");

  const [error, setError] =
    useState("");

  const closePreview = () => {
    previewRef.current?.dispose();

    previewRef.current = null;

    setPreviewUrl(null);

    disposeResources();

    setResult(
      "Sensitive resources disposed."
    );
  };

  const runResourceTest = async () => {
    if (
      !import.meta.env.DEV ||
      runningRef.current
    ) {
      return;
    }

    runningRef.current = true;

    setTesting(true);

    setResult("");

    setError("");

    let decrypted: ArrayBuffer | null =
      null;

    let pendingPreview: SecurePreview | null =
      null;

    let canUpdateUI = true;

    try {
      // Remove any resources from a previous test.
      previewRef.current?.dispose();

      previewRef.current = null;

      setPreviewUrl(null);

      disposeResources();

      // Capture the session before async work.
      const lease = acquireSessionLease();

      const manager = getResourceManager();

      lease.assertValid();

      manager.assertActive();

      manager.registerCleanup(() => {
        canUpdateUI = false;
      });

      const options: CryptoOperationOptions = {
        signal: lease.signal,

        assertValid: () => {
          lease.assertValid();

          manager.assertActive();
        },
      };

      // Register a dummy sensitive buffer.
      const trackedBuffer = new Uint8Array([
        10, 20, 30, 40, 50,
      ]);

      manager.trackBuffer(trackedBuffer);

      // Verify this buffer is overwritten
      // when the session is invalidated.
      manager.registerCleanup(() => {
        queueMicrotask(() => {
          console.log(
            "[Sensitive Resources] Tracked buffer cleared:",
            trackedBuffer.every(
              (byte) => byte === 0
            )
          );

          console.log(
            "[Sensitive Resources] Remaining resources:",
            manager.getStatistics().total
          );

          console.log(
            "[Sensitive Resources] Manager disposed:",
            manager.getStatistics().disposed
          );
        });
      });

      // Create a harmless development test file.
      const imageBytes =
        base64ToBytes(TEST_PNG_BASE64);

      const file = new File(
        [imageBytes],
        "secure-preview-test.png",
        { type: "image/png" }
      );

      clearSensitiveBuffer(imageBytes);

      const documentId =
        crypto.randomUUID();

      // Encrypt using our existing crypto layer.
      const encrypted = await encryptFile(
        file,
        lease.getKey(),
        lease.uid,
        documentId,
        options
      );

      options.assertValid?.();

      // Decrypt using the same session.
      decrypted = await decryptFile(
        encrypted,
        lease.getKey(),
        lease.uid,
        documentId,
        options
      );

      options.assertValid?.();

      // Create a session-bound preview.
      pendingPreview = createSecurePreview(
        decrypted,
        "image/png",
        manager
      );

      const bufferCleared =
        new Uint8Array(decrypted).every(
          (byte) => byte === 0
        );

      console.log(
        "[Sensitive Resources] Original plaintext cleared:",
        bufferCleared
      );

      if (!bufferCleared) {
        throw new Error(
          "Plaintext cleanup verification failed."
        );
      }

      options.assertValid?.();

      const preview = pendingPreview;

      manager.registerCleanup(() => {
        previewRef.current = null;

        setPreviewUrl(null);

        console.log(
          "[Sensitive Resources] Preview disposed:",
          preview.isDisposed()
        );

        // Test only: check whether a new fetch
        // through the revoked URL is rejected.
        void fetch(preview.url)
          .then((response) => {
            void response.body?.cancel();

            console.log(
              "[Sensitive Resources] Revoked URL inaccessible:",
              false
            );
          })
          .catch(() => {
            console.log(
              "[Sensitive Resources] Revoked URL inaccessible:",
              true
            );
          });
      });

      options.assertValid?.();

      previewRef.current = preview;

      setPreviewUrl(preview.url);

      pendingPreview = null;

      setResult(
        "Secure preview created successfully. Lock the vault to verify automatic cleanup."
      );

      console.log(
        "[Sensitive Resources] Active resources:",
        manager.getStatistics()
      );
    } catch (err) {
      pendingPreview?.dispose();

      if (
        canUpdateUI &&
        !isCryptoCancellationError(err)
      ) {
        setError(
          "Unable to complete the sensitive resource test."
        );
      }

      disposeResources();
    } finally {
      clearSensitiveBuffer(decrypted);

      runningRef.current = false;

      if (canUpdateUI) {
        setTesting(false);
      }
    }
  };

  if (!import.meta.env.DEV) {
    return null;
  }

  return (
    <section
      style={{
        marginTop: "24px",
        padding: "20px",
        border: "1px solid #334155",
        borderRadius: "12px",
      }}
    >
      <h2>
        Sensitive Resource Verification
      </h2>

      <p>
        Development-only test for secure
        preview creation and automatic
        resource disposal.
      </p>

      <div
        style={{
          display: "flex",
          gap: "12px",
          flexWrap: "wrap",
          marginTop: "16px",
        }}
      >
        <button
          type="button"
          onClick={runResourceTest}
          disabled={testing}
        >
          {testing
            ? "Testing..."
            : "Create secure preview"}
        </button>

        <button
          type="button"
          onClick={closePreview}
          disabled={!previewUrl || testing}
        >
          Dispose preview
        </button>
      </div>

      {previewUrl && (
        <div
          style={{
            marginTop: "20px",
            padding: "16px",
            border: "1px solid #475569",
            borderRadius: "8px",
          }}
        >
          <p>Decrypted PNG preview</p>

          <img
            src={previewUrl}
            alt="Secure test preview"
            style={{
              width: "100px",
              height: "100px",
              imageRendering: "pixelated",
              border: "1px solid #64748b",
            }}
          />
        </div>
      )}

      {result && (
        <p
          role="status"
          style={{
            color: "#4ade80",
            marginTop: "12px",
          }}
        >
          {result}
        </p>
      )}

      {error && (
        <p
          role="alert"
          style={{
            color: "#f87171",
            marginTop: "12px",
          }}
        >
          {error}
        </p>
      )}
    </section>
  );
};

export default SensitiveResourceTest;