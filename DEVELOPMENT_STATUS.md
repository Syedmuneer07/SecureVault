# SecureVault development status

## Step 17G · v1.1.1 Security & Deployment Hardening · 17 December 2026

Release candidate pending approval. The published v1.1.0 tag remains at 0f33ac8. Both application manifests and root lockfile versions are 1.1.1. No changes to API v1, authentication, UID ownership, database schemas, KDF parameters or vault and recovery formats.

**Published reference.** Before the version bump, both hosted commands passed against the Step 17F v1.1.0 reference below. Those checks covered 12 HTML routes, 29 immutable assets and two SVGs. The historical 15/15 manual production checks were reported by the owner.

**Candidate.** The workspace and isolated LF-normalized build produced the same SHA-256 fingerprint, `5a02b6ae1a3d6cbc65968d9005f428526c18de021629842762c7e180e2b9d8b3`. The isolated copy included the intended untracked scripts and used clean npm ci installs on Windows with Node 24. Case-sensitive imports and Linux binding entries were checked. Native Linux execution remains pending. Both production builds and API configuration validation passed. Local Chrome exercised Argon2 and ZIP with synthetic data.

Final results were 322 frontend and 84 backend tests passed (406 total, 35 more than v1.1.0). A repeated run timed out on one mocked upload and failed a cancellation assertion. The affected file passed 4/4 in isolation and the full rerun passed without timeout changes. All three npm audits reported zero known vulnerabilities at check time. The lazy password strength chunk warning remains.

**Hosted gate still open.** The version displayed in Settings changed the bundle graph. The live site references index-CApZqQdE.js while this build references index-FBLsHVyc.js. Both candidate checks exited 1 on the undeployed AppShell-D2EyhQTA.js (HTTP 404). The validator now reports HTTP status before header differences on error pages. Do not publish until the [release checklist](RELEASE_CHECKLIST.md) passes after authorized deployment.

## Step 17F · Approved public HTML cache exception verified · 17 December 2026

The owner approved exactly `public, max-age=0, s-maxage=300` for 12 enumerated public SPA documents. The preferred `no-cache` rules remain in render.yaml. Both policies require HTTP 200, HTML MIME, exact route and origin, no redirect or Set-Cookie, required security headers and byte equality with the intended release shell. API responses, private storage and decrypted content are outside this exception.

Both read-only hosted checks passed from one network location against release SHA-256 `a6da684abd3fe4b985af1cbf64be3328e18956bc8451be9451d8bbafe7aa3a65`. All 12 documents used the approved exception and zero used the preferred policy. The 29 hashed assets matched the build and immutable policy. Both public SVGs matched. All 43 responses used the approved stronger Render HSTS. The first check caught mixed Windows line endings in the local favicon. Pinning public SVGs to LF preserved tracked bytes and strict comparisons.

Local checks passed 322 web and 84 API tests (406 total, 26 new cases), both production builds and all three npm audits. The existing Vite chunk size warning remains. Earlier cache failures are historical. Shared HTML can still be reused for five minutes. Follow the [mandatory release procedure](DEPLOYMENT.md#step-17f-approved-document-cache-exception) after every deployment. No deployment or multi-location verification occurred in this run.

## Step 17E · Vite security patch verified · 17 December 2026

The frontend now requires Vite ^8.3.7 and locks 8.3.7, the first patched 8.3 release for [CVE-2026-140097](https://github.com/advisories/GHSA-p4f5-76q4-ffq7). The installed 8.3.6 was affected. The published package requires Rolldown ~1.2.18 and the lockfile resolves 1.2.19 with matching platform bindings. No application dependency or protocol changes were needed.

After a clean frontend install, 296 web tests and 84 API tests passed (380 total). Both production builds passed. Frontend full, frontend runtime-only and backend npm audits each reported zero known vulnerabilities. Local headless Chrome ran the compiled Argon2 worker under its CSP and the ZIP worker with synthetic data. Key derivation and ZIP extraction passed.

Read-only checks matched all 29 rebuilt assets to hosted bytes and immutable caching. Hosted CSP passed. The full header check still fails on 12 document Cache-Control values as described in Step 17D. No cache exception, release or redeployment occurred. The owner's previous 15/15 production regression checks remain historical evidence.

## Step 17D · Hosted security headers verified, document caching open · 17 December 2026

After the owner corrected Render, read-only checks confirmed all 14 sampled paths serve the approved stronger HSTS policy. The previously missing security headers and immutable asset caching pass. The worker CSP check passes. The full hosted check still fails on 12 document Cache-Control values. Fresh misses and expired entries returned the same five-minute shared-cache lifetime. No exception has been approved. See the [deployment audit](DEPLOYMENT.md#step-17d-hosted-header-audit--17-december-2026).

The 29 hashed assets in the release build matched the corresponding public files byte for byte. Local checks passed 296 web and 84 backend tests (380 total) and both production builds. The API npm audit reported zero advisories. The web audit reported one critical [Vite development server advisory](https://github.com/advisories/GHSA-p4f5-76q4-ffq7) affecting 8.3.6. Keep the development server off untrusted networks and upgrade to a patched version (8.3.7 or later on the 8.3 line) in a separate dependency update.

## Historical v1.1.0 Argon2 worker incident · 17 December 2026

The document CSP applied to the Argon2 worker blocked WebAssembly compilation during setup and unlock. The owner corrected the Render worker rule and reported HTTP 200 for backend health, HTTP 204 for API CORS preflight, HTTP 200 with JavaScript MIME for the worker and 15/15 manual production regression checks passed.

Local checks passed 292 web and 84 API tests (376 total), including five new deployment regressions. Both production builds passed. The repository retains the original 29 rules, including 11 document CSP rules and a single hash-independent worker policy. No cryptography, authentication or production configuration was changed during this audit.

Read-only hosted checks found the expected document CSP, no CSP on the application entry script and the exact worker policy on the current hashed JavaScript worker. The broader comparison found missing X-Frame-Options, Referrer-Policy and Permissions-Policy, different cache behavior and stronger HSTS. Full header parity remains open. See the [deployment runbook](DEPLOYMENT.md) for repeatable checks and remediation.

## Step 16 — Complete · v1.1.0 Google Sign-In · 16 December 2026

Step 16H closes implementation and verification. The feature branch is an ancestor of main and its tree matches `262b3a8`, the last frontend deployment reported by the owner. Release preparation aligns the two package versions to 1.1.0 after that deployment. The tag and GitHub publication await approval.

**Local release checks.** 287 frontend tests and 84 API tests passed (371/371, including 19 Google regression tests). Both production builds and API environment validation passed. Both npm audits reported zero vulnerabilities. The lazy password strength chunk still triggers a size warning.

**Owner verification.** 25/25 local and 37/37 hosted manual checks passed. The owner enabled Firebase Google authentication, updated 11 Render document policies and verified provider linking, UID continuity, existing records, account isolation, recovery and browser compatibility. The [release checklist](RELEASE_CHECKLIST.md) records scope and limitations. These results supersede the earlier simulated browser checks for release tracking.

## Step 15C.3 — Complete · 16 December 2026

SecureVault is deployed on Render Free. The owner verified 54/54 hosted checks, HTTP 200 on /health, all 29 header rules, Firebase and R2 origin settings, two-account isolation, desktop and mobile layouts and test data cleanup. The owner confirmed rotation and revocation of the exposed Atlas, R2 and Firebase Admin credentials.

The local closure run passed 268 frontend and 84 backend tests (352 total), both production builds and API production configuration validation. The earlier 336 total predates the expanded API suite. The web build warned about the deferred password strength chunk. No release tag was created during preparation.

See the [v1.0.0 checklist](RELEASE_CHECKLIST.md) for ongoing work on independent review, restoration, monitoring, cold starts and browser memory.

## Historical checkpoint — Render origin alignment

All entries below describe earlier states. Step 15C.3 supersedes their deployment holds, credential warnings and test totals.

The confirmed dashboard settings and exact header rules are in [DEPLOYMENT.md](DEPLOYMENT.md). The Blueprint and frontend policy use the confirmed backend origin and original R2 host. Local development values remain unchanged.

The local release build with SECUREVAULT_RELEASE=1 and the confirmed API URL passed, as did backend compilation and all 336 tests (268 web and 68 API). Production-mode local CORS preflight accepted the frontend and denied an unrelated origin. Local Chrome verified SPA navigation and a separate mocked fixture exercised the worker and preview policies. Hosted deployment and end-to-end connectivity remain unverified.

**Release blocked.** The Atlas password, R2 key pair and Firebase Admin private key exposed outside Git require replacement and revocation. No credentials or provider settings were changed.

Render commit 89e4dff passed the origin check and failed at Firebase Admin initialization. The remote cause remains unconfirmed. Local diagnostics now distinguish file access, JSON, account fields, project mismatch and SDK rejection without logging values. API tests passed 84/84 including eight synthetic initialization checks. TypeScript compilation passed.

## Historical checkpoint — Step 15C.2 Render-only portfolio configuration

16 December 2026. Both services now target Render. The Static Site builds apps/web with Node 24 and publishes dist. The Free Web Service runs apps/api with its existing health check and graceful shutdown. Automatic deployments are off for both. The existing GitHub repository, Firebase project, MongoDB Atlas cluster and private R2 bucket remain the intended dependencies. No cloud resources were created or changed.

**Deployment remains blocked.** An Atlas password was exposed outside Git. Treat it as compromised. Rotation remains deferred. Do not publish until the credential is replaced and old access is confirmed disabled. See the [release gate](DEPLOYMENT.md#release-gate) for the remaining checks.

- The two-service Blueprint passed local validation against the current official Render schema. The Static Site has a catch-all rewrite, common security headers, HTML revalidation, immutable asset caching and a dedicated Argon2 worker policy. The former frontend hosting configuration was removed. CI checks the document policy mirror used inside the static build root.
- Both npm test suites passed, 268 web and 68 API (336 total). Both builds passed. Main JS 404.77 kB, gzip 125.66 kB. The lazy PasswordStrength chunk still triggers a size warning.
- Synthetic builds rejected unresolved CSP origins, a mismatched API host and a self-referencing service. The matched Render fixture built successfully. The API accepted a distinct HTTPS Render site and rejected HTTP, wildcard, same-service, trailing-slash and placeholder origins.
- Local Chrome with simulated Render headers and rewrites checked all ten application paths and an unknown route. All eight protected paths redirected to login. A separate synthetic fixture covered a mocked Firebase rejection, password strength, Argon2 setup and unlock, encryption, PDF blob iframe creation and ZIP assembly. No CSP violations were reported. This does not establish provider delivery, full PDF rendering or live authentication.
- Before approval replace the reserved origin placeholders in both policy copies, configure service-specific environment settings and validate Firebase authorized domains, exact API and R2 CORS, Atlas egress, hosting limits and Blueprint sync settings. Repeat hosted smoke checks, cleanup after idle, backup recovery, device and accessibility testing. Independent audit remains pending. No commit, push or deployment occurred.

## Historical checkpoint — Step 15C free-tier portfolio preparation

16 December 2026. **Ready for local source review before GitHub push. Deployment remains blocked.** Selected Vercel Hobby and Render Free with the existing Atlas, Firebase and private R2 services. See [the runbook](DEPLOYMENT.md#operations-and-rollback) for cold starts, delayed quota release, cleanup backlog and provider limits.

- The restored local configuration passed the compiled API startup check on loopback. Firebase Admin initialized, Atlas connected, all five collections were readable with their expected indexes, R2 listing succeeded and GET /health returned 200. The process stopped cleanly. Automatic collection and index creation and the background cleaner were disabled in the temporary verification harness. Write permissions and the earlier failed replacement configuration remain unverified.
- Web 268/268 and API 68/68 passed, 336 total. Both production builds passed. The web entry is 404.77 kB and the lazy password-strength chunk still triggers a size warning.
- Actual local environment files and the configured Admin file were protected from Git. Both example files remain tracked. The local non-shallow history scan covered 295 reachable blobs and commit messages. No high-confidence private credential matches were found in those checks, the working files or web artifacts. This excludes neither external exposure nor secrets in unexamined remote references.
- **Unresolved risk.** An Atlas password appeared in the IDE selection shared outside Git. Treat it as compromised. Rotation is deferred by request. Replace the exposed credential and confirm revocation before deploying. Other possible credential exposures remain under review. No secrets or account identifiers are recorded here.
- Confirm GitHub provider integrations cannot auto-deploy before pushing. Production origin placeholders, ingress and CORS verification, real hosted checks, backup recovery, mobile testing and independent review remain open. No commit, push, deployment, paid provisioning, cloud configuration change or credential rotation was performed.

## Historical checkpoint — Step 15B production preparation

16 December 2026. **Local preparation complete. Deployment remains blocked.** Step 15C has not started. The earlier checkpoints below are historical.

- Prepared the Vercel SPA configuration in apps/web, Render API Blueprint at repository root, safe environment examples and a read-only GitHub Actions verification matrix. No cloud configuration, infrastructure, credentials or user data changed.
- [README](README.md), [architecture](ARCHITECTURE.md), [API contract](API.md), [security policy](SECURITY.md) and [manual deployment runbook](DEPLOYMENT.md) document the implementation. [The internal review](SECURITY_REVIEW.md) remains the prior verification record.
- Verified existing installs and isolated clean npm ci installs with synthetic public configuration on Windows, Node 24.14.0 and npm 11.9.0. Web 268/268 and API 68/68 passed (336 total). Both builds passed. Both npm audits reported zero vulnerabilities. Main JS 404.77 kB (125.66 kB gzip). The lazy PasswordStrength chunk still warns at 1,707.35 kB.
- Vercel, Render and GitHub workflow files passed local schema checks. Synthetic release settings rejected unresolved origins and accepted matched HTTPS origins. Valid API configuration and a scoped proxy range passed. Invalid HTTP production origin, zero port, unrestricted /0 proxy, missing Firebase project and empty R2 secret were rejected. A simulated SIGTERM with local service doubles drained cleanup before disconnect and client destruction.
- Isolated Chrome tested local header and rewrite emulation. Eight protected direct visits redirected to login, and registration and login rendered. A separate CSP fixture covered a mocked Firebase invalid-credential response, strength evaluation, Argon2 setup and unlock, blob iframe creation, encryption and ZIP assembly. After disabling the Zod dynamic-code probe, the fixture reported no CSP violations. No hosted authentication, native PDF rendering or actual provider header behavior was verified.
- Local pattern scans of 32 web and 35 API output files found no high-confidence private credentials or server-setting names in the web output. This does not resolve the previously reported possible external exposure. Historical 71/71 user checks, 14/14 service scenarios and 6/6 controlled fault checks were not rerun in this step.
- Before publication resolve exposure and rotate affected private credentials manually. Replace reserved hostnames, confirm provider settings and costs, verify production ingress and rate limits, test real hosted origins and physical devices, and validate cleanup, backup restoration and monitoring. Hosted CI execution, independent professional review and explicit approval remain outstanding.

## Historical checkpoint — Step 15A.1 critical release verification

15 December 2026. **Conditionally ready for Step 15B preparation.** Production clearance is pending. See [the current review and manual rotation checklist](SECURITY_REVIEW.md).

- All 336 existing tests passed again, 268 web and 68 API. Both production builds passed. Main JS 405.24 kB.
- Compatible API lockfile updates cleared the six moderate entries. Both npm audits report zero findings. The optional MongoDB metadata peer warning and Firebase Admin deprecation remain.
- Two disposable accounts exercised the final hardened API with Firebase, Atlas and private R2. Concurrent and repeated completion, staging replacement and reuse, byte integrity, cancellation, quota contention, owner isolation, scoped expiry, draft TTL and published-object protection passed. Controlled local fault injection verified transaction rollback and retry-safe deletion with live backing services.
- Verified both Firebase accounts absent, both database scopes empty and all nine tracked R2 keys absent. No existing user data or infrastructure configuration changed.
- Chrome repeated four-width UI and memory checks with synthetic fixtures. Fifty sequential previews showed one active URL per open, zero tracked resources after each close and 1.2 MiB after forced collection per batch. Lock disposed the open preview synchronously. Native renderer and physical mobile profiling remain open.
- Possible off-repository credential exposure remains unresolved. No credentials were rotated. Production install, hosting controls, real browser authentication, operational recovery, accessibility and independent audit remain pending. Steps 15B and 15C have not started.

## Historical checkpoint — Step 15A internal review

Step 15A hardening and scoped verification are complete. Deployment preparation is conditional on the open items in [SECURITY_REVIEW.md](SECURITY_REVIEW.md). Production clearance remains open. The latest run passed 268 frontend and 68 backend tests (336 total). Both builds passed. Main JavaScript is 405.24 kB. The Step 14 baseline was 412.59 kB after an 80.7% reduction.

| User-reported module and UI live checks | Passed |
| --- | ---: |
| Step 10 — Documents | 16/16 |
| Steps 11 and 12 — Important Links and Password Vault | 19/19 |
| Step 13 — Bulk ZIP downloads | 16/16 |
| Step 14 — Application UI and UX | 20/20 |
| **Total** | **71/71** |

Step 14 implementation and user-reported live verification remain complete. The following historical entries reflect the checks available at each milestone.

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

The user reports all 19 live browser checks passed for Important Links and Password Vault. Advanced backend checks for concurrent updates, quota enforcement and draft expiration remain pending.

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

## Step 14 - Application UI and UX

Implemented a guarded application shell, collapsible sidebar, mobile drawer, overview, document list/grid, link and credential libraries, favourites, settings and branded authentication flows. The original shield logo, dark/light/system themes, Lucide icons and system font stack use local assets. Only the appearance preference is newly persisted. No new dependencies, backend changes, vault configuration changes or encryption format changes.

The overview uses existing authenticated cursor pages for counts. It opens metadata for at most five recent documents and never decrypts credential passwords. Large accounts require multiple requests. Account password registration still checks eight characters locally. Its previous error incorrectly said twelve. Master password validation and recovery confirmation are unchanged.

### Files under apps/web

- Added src/Components/{AppShell,UI,UI.test}.tsx, src/context/Theme.tsx, src/lib/{display,display.test}.ts, src/pages/Settings.tsx and src/services/overview.service{,.test}.ts.
- Updated index.html, public/favicon.svg, src/{App.tsx,main.tsx,index.css}, src/Components/{CredentialPassword,PasswordStrength,ProtectedRoute,VaultSetupGuard}.tsx, src/pages/{Dashboard,Documents,Login,Records,Register,VaultSetup,VaultUnlock}.tsx, src/services/document.service.ts and src/styles/{dashboard,documents,records,vault-setup,vault-unlock}.css.

### Verification

- Final run passed 264 frontend tests across 20 files and 40 backend tests across 3 files, 304 total. Both production builds passed. Added 13 tests for sorting, formatting, preferences, accessible markup, text contrast, pagination, minimal decryption and cancellation.
- Vite main JavaScript decreased from 2,140.78 kB (946.38 kB gzip) at Step 13 to 412.59 kB (129.23 kB gzip). The full password strength dictionaries now load separately when required. Vite still warns about this lazy chunk at 1,707.35 kB (811.59 kB gzip). ZIP orchestration also loads on demand. No change to warning thresholds.
- Local headless Chrome with mocked authentication and service fixtures checked ten routes at 1440, 820, 390 and 320 CSS pixels. No page overflow was detected. Checked long names, document grid, editor focus after fixing an initial focus issue, mobile drawer Escape, reduced motion, appearance switching, dashboard shortcuts and 24-character password generation. This was a local layout check, not a live Firebase, Atlas or R2 integration run.

### User-reported live verification

All 20 Step 14 browser checks passed. Navigation and appearance passed 6/6, vault functionality passed 8/8, and security regression passed 6/6.

The user verified document management, bulk ZIP downloads, Important Links, Password Vault, favourites and settings in the redesigned interface. Registration, recovery, cross-tab locking, logout, account isolation and protected route enforcement also passed.

### Pending verification

Advanced backend integration testing, physical mobile-device verification, browser memory profiling and formal security auditing remain pending. Screen-reader and zoom checks on target devices also remain open.

## Step 15A — Final Security Hardening and Integration Testing

15 December 2026. See [the internal security review](SECURITY_REVIEW.md) for severity, controls, evidence and release gates.

- Added API request limits, strict origin and input handling, safe diagnostics, security headers and timeouts. Hardened upload retries, orphan cleanup, draft reclamation, cancellation and single-document metadata checks. Removed Analytics initialization. Existing vault formats are unchanged.
- Local regression passed all 304 existing tests plus 32 new tests. Both npm test commands and both npm run build commands passed. The lazy PasswordStrength chunk still triggers a size warning.
- Approved live checks used two disposable Firebase accounts with Atlas and private R2. Both completed encrypted record and document round trips, retries and usage verification. Scoped cleanup succeeded. Live testing preceded the last cleanup and UI refinements.
- Simulated rejection, race and failure cases are separate from live checks. Desktop Chrome measured 76.6 MiB for a local 25 MiB upload, 76.1 MiB for download, 301.2 MiB for preview stress and 139.3 MiB for a 100 MiB ZIP. These are sampled main-isolate figures. Worker and native memory remain unmeasured.
- npm audit reported zero web findings and six moderate API entries. No critical or high findings remain in those reports. No high-confidence secret scan hits.
- Pending work includes isolated backend contention, replay, expiry and failure testing, final hosting and ingress verification, dependency risk review, final UI regression, physical mobile and full browser memory profiling, accessibility and an independent audit. Steps 15B and 15C have not started.
