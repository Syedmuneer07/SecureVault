# SecureVault HTTP API

Paths below use the prefix `/api/v1` except the root health route. Browser requests send an ID token in the Authorization header using the Bearer scheme. Obtain it through Firebase Auth. Never log or paste it. Every protected route uses the verified UID. Owner IDs, object paths and absolute storage URLs are never request fields.

## Conventions

- **T** requires a valid, non-revoked token. **A** adds a synchronized active profile. **V** adds an initialized vault. The API cannot determine whether a browser currently holds a decrypted key.
- Send uncompressed JSON up to 32 KiB with Content-Type application/json. A dash means omit the body. Only listed queries are supported. No-input handlers also accept an empty object. Object schemas reject extra fields.
- Success is HTTP 200 with `success: true` plus the listed fields unless specified. A dash in the result means only success. Times are ISO strings when present. Sizes are bytes. Error JSON has `success: false` with a code and/or message. Vault validation can include field paths and issue codes. Responses use no-store and X-Request-ID.
- Common failures include 400 malformed or invalid input, 401 missing or rejected token, 403 untrusted origin or suspension, 404 unsynchronized profile, 409 vault required, 413 body too large, 415 unsupported media or encoding, 429 throttled, 500 server or profile failure and 503 storage or record failure. Middleware can reject requests before route validation. Use Retry-After when present. Do not retry non-idempotent reservations blindly.
- Per-minute IP limits are 600 requests and 60 failed requests. Account limits below apply in addition. Dash in the limit column means no additional per-route limit. All counters are in memory per API instance. CORS preflight is handled before authentication for the exact configured origin.

## Service and account

| Method and path | Access | Body | Result | UID/min | Specific failures |
| --- | --- | --- | --- | ---: | --- |
| GET /health (root) | Public | — | success only, process liveness | — | Common middleware errors |
| POST /users/sync | T | — | message, user | 15 | 403 suspended, 500 sync failure |
| GET /me | A | — | user | 90 | 404 missing, 403 suspended |
| GET /vault/status | A | — | vaultInitialized, vaultInitializedAt when present | — | 403 access denied |
| POST /vault/config | A | Config | **201**, message, vaultInitialized, vaultInitializedAt | 5 | 400 schema, 409 already initialized or conflict |
| GET /vault/config | V | — | config | — | 404 missing config |

All vault routes share another 90 requests/minute per UID. No queries are required. Public profile fields when available are _id, firebaseUid, email, emailVerified, displayName, photoURL, role, status, vaultInitialized, vaultInitializedAt and lastLoginAt. Sync derives identity from the token. Initialization is one-time and cannot overwrite a vault.

## Encrypted schemas

The following is schema notation. Binary strings use canonical padded Base64. Brackets indicate decoded byte lengths. Version and algorithm literals are exact.

```text
Payload(N) = {version: 1, algorithm: "AES-GCM", iv: B64[12], ciphertext: B64[N]}
Wrapped    = Payload(48)
Config     = {version: 1, kdf, wrappedVaultKey: Wrapped, recoveryWrappedVaultKey: Wrapped}
kdf        = {algorithm: "argon2id", salt: B64[16], memorySize: 65536,
              iterations: 3, parallelism: 1, hashLength: 32}
Metadata   = {key: Wrapped, payload: Payload(17..4096)}
DocumentEnvelope = {version: 1, algorithm: "AES-GCM", iv: B64[12],
                    wrappedFileKey: Wrapped, metadata: Metadata, digest: B64[32]}
LinkEnvelope = {key: Wrapped, data: Payload(17..14336)}
CredentialEnvelope = {key: Wrapped, data: Payload(17..14336), secret: Payload(17..6144)}
```

Digest is SHA-256 of encrypted file bytes. The credential data and secret IVs must differ. File contents travel directly to private storage. Names, MIME types, categories, destinations, notes, usernames and passwords are encrypted inside client-generated envelopes. Operational IDs, sizes, timestamps, revisions, cryptographic parameters and temporary transfer capabilities remain visible to the relevant services.

## Documents

All routes here require **V** and share 240 requests/minute per UID. IDs are UUIDv4. Only the list accepts a query. A page contains up to 50 items newest database ID first. Supply `before` as the previous non-null next cursor, exactly 24 lowercase hexadecimal characters. A missing foreign resource cannot be distinguished reliably from absence. Document summaries contain id, plaintextSize, encryptedSize, envelope, createdAt, updatedAt and may include MongoDB _id.

| Method and path | Body or query | Result | Extra UID/min | Specific failures |
| --- | --- | --- | ---: | --- |
| POST /documents/uploads | {plaintextSize} integer 1–26214400 | id, encryptedSize, expiresAt, url for PUT | 30 | 409 quota or pending cap |
| POST /documents/uploads/:id/complete | DocumentEnvelope | id | 30 | 409 unavailable or expired, 503 busy or verification failure |
| DELETE /documents/uploads/:id | — | — | — | Absent upload succeeds |
| GET /documents | optional ?before | items, next cursor or null | — | 400 invalid page |
| GET /documents/usage | — | used, reserved, quota | — | 503 accounting lookup |
| GET /documents/:id | — | document | — | 404 unavailable |
| POST /documents/:id/download | — | url for GET | 90 | 404 unavailable |
| PATCH /documents/:id | {metadata: Metadata} | — | — | 404 unavailable |
| DELETE /documents/:id | — | — | — | 503 retryable failure, absent succeeds |

Example reservation body and subsequent usage response for a new test account with one pending file.

```json
{"plaintextSize":4096}
```

```json
{"success":true,"used":0,"reserved":4112,"quota":1073741824}
```

PUT exactly plaintextSize + 16 ciphertext bytes with Content-Type application/octet-stream. The HTTP implementation supplies Content-Length. Do not attach Firebase authorization to storage requests. Complete before session expiry. A matching retry can acknowledge a committed document. Refresh the list on uncertain outcomes. Issued staging URLs remain usable until signature expiry but cannot write the published key.

## Important Links and Password Vault

Each row covers both literal paths. **V** is required. Each kind has a separate 240/minute UID limit, 1,000 slots and its own envelope schema. Record IDs are UUIDv4. The only query is the same optional list cursor as documents. Revisions are integers from 0 through 2147483646 on input.

| Method | Paths | Body or query | Result | Extra UID/min | Specific failures |
| --- | --- | --- | --- | ---: | --- |
| POST | /links · /credentials | — | id, revision 0 | 30 | 409 full or busy |
| GET | /links · /credentials | optional ?before | items, next cursor or null | — | 400 invalid page |
| GET | /links/:id · /credentials/:id | — | item | — | 404 missing or draft |
| PUT | /links/:id · /credentials/:id | {revision, envelope} | id, revision incremented | 60 | 409 stale, missing or expired draft |
| DELETE | /links/:id · /credentials/:id | {revision} | id | 60 | 409 missing or changed |

Items contain id, revision and envelope. A draft occupies a slot for ten minutes. Encrypt for the next revision while submitting the current revision. For example, a synthetic reservation response is shown below.

```json
{"success":true,"id":"11111111-1111-4111-8111-111111111111","revision":0}
```

Use `{"revision":0}` to discard that draft. For saved records reload on conflicts before editing again. Search, favourites, password reveal, preview and ZIP assembly run in the browser. There are no separate server endpoints for them.
