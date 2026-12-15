# SecureVault development status

## Step 9E.2E — 15 December 2026

Implemented authentication lifecycle and cross-tab locking on top of Step 9E.2D. Browser verification remains open.

### Changes under apps/web/src

- Added lib/security/authSession.ts and authSession.test.ts for generation tracking, invalidation and API race tests.
- Added lib/security/lockChannel.ts and lockChannel.test.ts for validated lock-only messages over BroadcastChannel and storage events.
- Modified context/AuthContext.tsx, context/VaultContext.tsx, lib/api.ts and pages/VaultSetup.tsx.
- Authentication changes abort the previous generation. Vault invalidation cancels unlock and disposes lease-bound resources. A failed logout blocks access until retry. A sessionStorage flag carries the block across same-tab reloads where available.
- Existing clock thresholds, crypto formats and backend remain unchanged.

### Verification

Baseline 149 frontend tests in 8 files. Final 159 in 10 files. Backend vault validator 12 passed on both runs. Both TypeScript builds and the Vite production build passed on both runs. Vite still warns about the large main chunk.

### Pending browser checks with dummy accounts

1. Use two visible windows on the same origin. Lock one and verify the other locks and revokes previews. Repeat with BroadcastChannel disabled. Verify another UID ignores the message.
2. During password and recovery unlock, trigger logout or a remote lock. Confirm late results cannot unlock. Repeat with slow API requests and same-UID re-login.
3. Simulate rejected Firebase sign-out with a test double. Confirm protected routes remain unavailable after reload and until explicit retry succeeds.
4. Check normal token refresh, account switching, hidden-tab locking and sleep/resume.

### Limits and next step

Storage events briefly write UID, timestamp, random ID and lock type. Delivery is best effort, with a 60-second freshness window and 256 remembered IDs per listener. Blocked storage limits reload protection. A failed sign-out may leave Firebase authenticated elsewhere. Client abort cannot undo server work already received. No live service or browser integration tests were run. Formal audit, exhaustive React lifecycle tests and recovery reset remain deferred.

## Step 10A and 10B - 15 December 2026

Implemented encrypted documents. Live integration and browser checks remain pending approval. Step 11 has not started.

### Files

- API added src/models/document.model.ts, src/validators/document.validator.ts, src/routes/document.routes.ts and src/services/{document.service,documentStorage,document.test}.ts. Modified package.json, src/server.ts, src/models/user.model.ts and src/services/r2Storage.service.ts.
- Web added src/pages/Documents.tsx, src/styles/documents.css, src/lib/crypto/documents{,.test}.ts and src/services/document.service{,.test}.ts. Modified src/App.tsx and src/pages/Dashboard.tsx.

### Decisions and operational requirements

- Protected /documents loads from the dashboard. File contents reuse version 1 file crypto. Metadata uses independent wrapped keys and authenticated contexts. Local search decrypts paginated metadata in memory. Lost or unreadable metadata is skipped with a warning.
- Under /api/v1/documents use POST /uploads, POST /uploads/:id/complete, DELETE /uploads/:id, GET /, GET /usage, GET /:id, POST /:id/download, PATCH /:id and DELETE /:id.
- User documentBytes and reservedBytes start at zero. MongoDB transactions require a replica set or sharded cluster. VaultDocument, DocumentUpload and DocumentCandidate track publication, reservations and orphan cleanup. Quota defaults to 1 GiB including pending ciphertext. File limit is 25 MiB plus 16 bytes for the tag.
- The API verifies staged ciphertext size and SHA-256, writes the verified snapshot to a unique final key and verifies it again. Four concurrent finalizations per process. The digest is client supplied. Only clients authenticate plaintext and check file signatures.
- Use a private dedicated R2 bucket with trusted web origin CORS for PUT and GET and Content-Type allowed. Reserve sv1/stage/ and sv1/files/ for this application. Upload reservations last 15 minutes. Signed URLs respect configured expiry, which can be shorter. The running API checks expired uploads, failed deletions and abandoned candidates every minute. Candidates become eligible after 24 hours. An hourly sweep removes staging objects older than 24 hours. No TTL-only cleanup.
- The API sees owner, opaque IDs, ciphertext, sizes, hashes, timestamps and activity. R2 sees opaque keys, encrypted bytes, size and request information. Signed URLs remain usable until expiry or object removal. Cancellation cannot reverse a committed publication. Downloads leave plaintext outside vault control. PDF display depends on browser support.

### Verification and next steps

Backend checkpoint passed 27 source tests and tsc. Final run passed 180 frontend tests in 12 files and 28 backend tests in 2 files. Web tsc and Vite plus API tsc passed. Existing large main bundle warning remains. Dummy files, mocked database and storage, and offline signing were used. No live services or browser interactions were tested.

Before release use approved isolated test infrastructure and dummy users. Check PDF/JPEG pick and drop, invalid signatures and size limits, quota reservations, cancellation and expiry, preview and byte-identical download, rename, categories, search and confirmed delete. Repeat lock and logout during transfers. Verify owner isolation, simultaneous completes, staging replay, failed deletion retry and orphan cleanup. Retain the Step 9 browser checklist above.

Next milestone is Step 11 Important Links, pending instruction.
