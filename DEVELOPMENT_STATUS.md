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

Implemented encrypted documents. The user subsequently reported successful essential browser verification.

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

### User-reported live verification

The user reports all 16 essential Step 10 live browser checks passed, including PDF and JPEG uploads, secure previews, decrypted downloads and integrity, rename, categorization, search, deletion and storage usage, invalid signatures, oversized inputs, cancellation, locking during operations, preview cleanup and multi-user isolation. These checks were performed by the user.

Advanced integration remains unverified for quota contention, simultaneous completes, staging replay, failed deletion retry, expiry and orphan cleanup. Retain the Step 9 browser checklist.

## Steps 11 and 12 - 15 December 2026

Implemented Important Links and Password Vault through shared protected pages and an encrypted record API. No ZIP changes.

### Files under apps

- API added src/models/record.model.ts, src/validators/record.validator.ts, src/routes/record.routes.ts and src/services/record.{service,test}.ts. Updated src/server.ts.
- Web added src/pages/Records.tsx, src/styles/records.css, src/Components/CredentialPassword.tsx, src/lib/crypto/records{,.test}.ts, src/lib/passwordGenerator{,.test}.ts and src/services/record.service{,.test}.ts. Updated src/App.tsx, src/pages/Dashboard.tsx, src/styles/dashboard.css and src/config/vault.config.ts.

### Architecture

- Both /api/v1/links and /api/v1/credentials support POST / for a 10-minute draft ID, PUT /:id for encrypted creation or update, GET / for cursor pages of 50, GET /:id for details and DELETE /:id. PUT and DELETE require the expected revision. Drafts count until saved or removed by MongoDB TTL.
- EncryptedRecord uses a unique UUID, an owner/type/slot unique index enforcing 1,000 entries per owner per type, an owner/type/pagination index and draft expiry. The API sees owner, type, ID, slot, revision, timestamps, ciphertext lengths, IVs, wrapped key and access patterns.
- Fresh AES-256-GCM keys per save, wrapped by the vault key. AAD binds version, type, owner, ID, revision and purpose. Link and credential summaries including notes are decrypted in memory for local use. Passwords have separate authenticated ciphertext decrypted for edit, reveal or copy. Document and vault formats unchanged.
- Explicit clipboard actions only. Clipboard history remains outside app control. Reveal defaults to 15 seconds. Generator defaults to 24 characters with all classes selected and ambiguous characters excluded. JavaScript strings cannot be reliably wiped. Client validation restricts URLs to HTTP(S) and no automatic external previews are requested.

### Verification

Step 11 checkpoint passed 194 web and 38 API tests plus both builds. Final Step 12 checkpoint passed 209 web tests in 15 files and 40 API tests in 3 files, 249 total. Both production builds passed. Existing Vite large main chunk warning remains. Used dummy records, Web Crypto, mocked API and database calls and offline Mongoose draft validation.

The user reports completing all 19 live browser verification checks for Important Links and Password Vault. Advanced backend checks for concurrent updates, quota enforcement and draft expiration remain pending.

## Step 13 - Secure bulk ZIP downloads

Implemented on the Documents page. Select all covers eligible visible rows. Changing filters or refreshing clears selection. A failed or cancelled archive can be retried. No backend changes.

### Files under apps/web

- Added src/lib/archive.ts, src/lib/archive.test.ts, src/lib/archiveWriter.ts, src/workers/archive.worker.ts, src/services/archive.service.ts and src/services/archive.service.test.ts.
- Updated package.json, package-lock.json, src/pages/Documents.tsx, src/styles/documents.css, src/services/document.service.ts and src/lib/crypto/documents.ts.

### Decisions and limits

- Pinned fflate 0.8.3 from the local npm cache. Its streaming ZipPassThrough writer stores PDFs and JPEGs without recompression in a disposable worker. The writer snapshots each transferred file into Blob parts and clears its mutable input. The final size check assumes the current stored entry format and must be retested on library upgrades.
- Maximum 20 files, 100 MiB total plaintext, 25 MiB per file. One active file at a time. The archive Blob, ciphertext, plaintext, browser copies and Web Crypto allocations can exceed 100 MiB of memory. Peak browser memory was not measured.
- Existing authenticated details and presigned download routes supply encrypted metadata and ciphertext. Check sizes, digest, AES-GCM authentication, signatures, session validity and final ZIP length before release. Flat names are normalized, limited to 180 UTF-8 bytes and deduplicated case-insensitively.
- On cancellation or lock, abort transfers, terminate the worker and reject stale results. Download URLs expire locally after 30 seconds or earlier on resource disposal. Native crypto may finish after cancellation. Browser-managed memory cannot be reliably erased. The ZIP is plaintext and the operating system controls downloaded copies.

### Verification and next milestone

Final local run passed 251 web tests across 17 files and 40 API tests across 3 files, 291 total. Both production builds passed with the existing Vite main chunk warning. The 42 new tests include real dummy crypto, mocked network and worker transport, byte comparisons, failure, cancellation, stale replies and URL cleanup. A separate Node worker harness ran the built worker with 20 dummy files totaling 100 MiB and verified every extracted byte.

The user reports all 16 Step 13 live browser checks passed, including all 9 functional checks and all 7 security and cancellation checks. They verified ZIP extraction and original file integrity, document count and aggregate size limits, duplicate filenames, cancellation, vault locking, cross-tab locking, logout protection, network failure handling and successful retry.

### Pending verification

Advanced backend integration checks, browser memory profiling and formal security auditing remain pending.

Next milestone is Step 14 UI improvements, pending instruction.
