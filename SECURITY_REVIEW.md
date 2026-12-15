# SecureVault internal security review — Step 15A

15 December 2026 · **Conditionally ready for deployment preparation. Production clearance remains open.** This is an internal source review with targeted tests. An independent professional audit is pending.

## Scope and threat model

Reviewed the React routes and contexts, session and crypto utilities, workers, API middleware, controllers, validators, models, MongoDB operations, R2 storage lifecycle, dependency locks and build output. Threats include unauthenticated requests, another account guessing a resource ID, stale tabs and asynchronous operations, replay of a staging capability, corrupted storage, concurrent writers, resource exhaustion and accidental secret disclosure. Trust boundaries include Firebase token verification, the delivered frontend, the browser and OS, server credentials and transactional MongoDB. An attacker controlling delivered JavaScript or the device can read unlocked data. Encryption does not hide account identifiers, object sizes, timestamps or access patterns.

## Findings and actions

Severity reflects potential impact. Package advisory ratings describe affected packages and do not establish reachability from a route.

| Severity | Affected files and impact | Action and verification |
| --- | --- | --- |
| Critical | API lockfile included critical cross-spawn and websocket-driver advisories. Affected dependency paths could expose server processes. | Updated compatible dependencies and removed unused nodemon. Repeat npm audit returned zero critical entries. |
| High | API mongoose and web Firebase dependency trees carried high advisories. Runtime packages classified as dev-only could also break production installs. | Updated both lockfiles, corrected API package groups. Zero high entries, builds and live round trips passed. |
| High | API routes and server lacked layered limits on costly authenticated storage and identity operations. Tiny pending uploads could consume many database rows. | Added per-IP and per-UID throttling, bounded JSON, timeout settings and a transactional cap of 50 outstanding uploads per account. HTTP and quota tests cover rejection. Distributed enforcement remains open. |
| High | services/document.service.ts and models/document.model.ts relied on time separation between orphan cleanup and publication. A stale cleanup decision could threaten availability under clock skew. | Added a majority-acknowledged cleanup claim and mutually exclusive candidate consumption. Mock tests cover both winners. Retest on an isolated replica set. |
| Medium | lib/firebase/config.ts initialized analytics on private routes, adding external code and potential navigation telemetry. | Removed Analytics initialization and measurement ID use. Checked source and built assets. No evidence of vault content transmission. |
| Medium | API document retries compared only the digest. An inconsistent wrapped key could be acknowledged as successful. Web retrieval could display stale metadata. | Compare IV and wrapped key too. Recheck document identity and decrypted fields before and after single transfers. Substitution and mid-transfer rename tests pass. A later rename is still possible. |
| Medium | services/record.service.ts relied on timely TTL deletion at the slot limit. | Reclaim only expired revision-zero drafts of that owner and kind at capacity. Tested with a simulated full account. |
| Medium | server.ts, config/env.ts, middleware and lib/api.ts had incomplete request controls and diagnostic exposure. | Centralized headers, strict origin and token syntax, safe errors, request IDs, redacted logs, no redirects on API and download fetches. Local HTTP and fetch tests pass. |
| Medium | lib/crypto/vaultCrypto.ts could continue setup after cancellation between awaits. | Check abort after each setup step. Mocked cancellation during key generation and logout during derivation pass. |
| Medium, open | API lockfile still has six moderate npm entries through Firebase Admin's Firestore dependency tree. | Track compatible fixes. Assess reachability and accept or remediate before release. |
| Low, open | services/firebaseAdmin.ts triggers an upstream Google authentication deprecation. | Validate service-account type and project and use the Admin SDK file credential. Live verification succeeded. The file route replaces the fromJSON warning with a keyFilename warning. Track SDK support without suppressing warnings. |

## Identity, cryptography and browser controls

- The public health endpoint returns a success flag. Sync and profile lookup derive the UID from the verified token. Sync can update identity metadata for a suspended user but denies access. Vault status, initialization and config retrieval scope by active profile and UID. Initialization conditionally writes once. Document list, usage, detail, rename, download, delete, reserve, complete and cancel use the authenticated UID. Record list, read, reserve, save and delete use UID and kind. Mutations reject unexpected owner fields. Absent deletes can return idempotent success without affecting another owner.
- Firebase verification requests revocation checks per [Firebase session guidance](https://firebase.google.com/docs/auth/admin/manage-sessions). Mock verifier failures cover invalid, expired and revoked tokens. HTTP tests also exercise missing tokens, unsynchronized, suspended and uninitialized profiles, scoped filters, missing resources and denial of a download signature. A verified token was used live for each account. No live revocation or foreign-account requests.
- Auth generation and session leases invalidate pending token retrieval, fetch, parsing and unlock. Failed sign-out blocks restoration until retry. Same-UID replacement differs from token refresh. BroadcastChannel and storage deliver lock-only events scoped by UID, age and nonce. Fallback is best effort when both transports are disabled. Route guards and lazy pages were reviewed. Previous browser evidence covers account switching, isolation, logout and protected routes. The full browser flows were not repeated after hardening.
- Version 1 uses Web Crypto AES-256-GCM, fresh 96-bit IVs, 128-bit tags and cryptographic randomness. Argon2id parameters are fixed at 65,536 KiB, three iterations, one lane, 32-byte output and 16-byte salt. Production password derivation uses a dedicated worker. Separate authenticated contexts bind password and recovery wraps to the UID, files and metadata to the UID and document ID, and records to owner, kind, ID, revision and purpose. Document metadata has no revision counter. Authenticated encryption alone cannot detect rollback of a valid historical snapshot.
- Active vault keys are non-extractable. Setup temporarily needs an extractable key for wrapping. Recovery uses a separate random 32-byte key. Tests cover wrong keys, tampering, substitution, wrapping, recovery and cancellation. Existing configurations and algorithms were preserved. Buffer clearing and worker termination reduce exposure but JavaScript strings, browser copies, clipboard history, downloads and OS memory cannot be reliably erased.
- Dashboard, favourites, settings, dialogs and record views use in-memory decrypted state. No application persistence of decrypted vault contents, persistent query cache, dangerous HTML sink, external link preview or favicon lookup found. Theme preference, pending logout flag and transient lock events are separate from vault content. Firebase may persist authentication state. Saved destinations accept HTTP(S) without embedded credentials. Opening a destination discloses its URL to the destination and browser history. Passwords are masked by default with a 15-second reveal timer. Clipboard copies leave app control. PDF iframe and JPEG image previews use disposable blob URLs and signature checks. A signature check cannot sanitize a PDF or protect a vulnerable viewer.

## Storage, quotas and recovery

1. Each transaction conditionally increments reserved ciphertext bytes on the active user. Used plus reserved plus requested size including the 16-byte tag must fit 1 GiB. Files are capped at 25 MiB plaintext. Pending sessions expire after 15 minutes. A periodic worker calls scoped cancellation to release reservations and sweeps staging objects older than one day, including late PUTs. Failed deletion remains retryable. Monitor backlog and stuck usage counters.
2. A local SDK test confirmed signed content length and type. Live uploads used the correct size. Provider rejection timing and oversized request bandwidth remain unverified. Treat [presigned URLs](https://developers.cloudflare.com/r2/api/s3/presigned-urls/) as reusable bearer capabilities until expiry. A PUT targets a random staging key only. Locking cannot invalidate an issued capability.
3. Finalization claims a four-minute lease, reads one snapshot, verifies type, byte count and SHA-256, writes those bytes to a separate random private key and reads back for verification. No conditional-copy assumption. Publication consumes the matching unexpired lease and candidate, transfers quota and creates the document in a majority transaction. The server checks ciphertext integrity against the supplied digest. Only the client authenticates GCM. Interrupted commits leave uncertain objects for later reconciliation. A cleanup claim blocks publication and cleanup skips referenced objects. The one-day grace period remains.
4. Records use unique owner/kind/slot indexes with 1,000 slots per kind, ten-minute drafts, TTL expiry and conditional revision updates. Simulated quota races, concurrent writers, failed deletes, lost lease, overlapping completion and cancellation, missing stage, incorrect size/hash, changed readback, staging replacement, expired or cancelled sessions, failed database insertion and cleanup conflicts passed. Mock transactions do not demonstrate real rollback, scheduler timing, failover or isolation.

## Verification evidence

| Environment | Result |
| --- | --- |
| apps/web · npm test | 268 passed across 21 files |
| apps/api · npm test | 68 passed across 5 files |
| Combined | 336 passed, including the original 304 |
| apps/web · npm run build | Passed. Main 405.24 kB. Lazy PasswordStrength 1,707.35 kB retains the Vite size warning. |
| apps/api · npm run build | TypeScript passed |
| Previous user-reported browser checks | 71/71 across Steps 10–14. Historical evidence only. |

**Approved live integration.** A loopback Express instance used real Firebase Admin and custom-token sign-in, Atlas and private R2. Automatic index creation and background sweeping were disabled. Two unique disposable UIDs each synced, initialized and read a synthetic vault, created, saved, read, decrypted and deleted a link and credential, and uploaded an encrypted synthetic PDF fixture. Each completed twice, downloaded, decrypted and matched the original bytes, checked usage, deleted twice and returned to zero used and reserved bytes. Atlas reported transactional topology, unique indexes on all five models and a TTL index on records. Both scoped database cleanups verified absence, both Firebase deletes succeeded and R2 stage and final delete calls succeeded. No independent bucket inventory or post-delete read was performed.

The live run preceded the final cleanup claim, expired draft reclamation, Mongoose return option spelling and final web changes. Subsequent verification was local. Live negative cases, staged URL replay, replacement, fault injection, concurrent database operations, expiry sweeps and quota saturation remain unverified. Use isolated test infrastructure for those checks.

## Desktop memory observations

Isolated headless Chrome, local production-style Vite fixture, synthetic PDF-signature bytes, real Web Crypto, preview creation and ZIP worker. A loopback PUT received the full ciphertext. Downloads used local Blob-backed responses, API responses were simulated and anchor clicks counted without writing files. CDP sampled main-isolate used heap plus backing storage approximately every 10 ms. Values are sampled MiB and can miss peaks. Forced GC followed each stage.

| Workload | Peak | After GC |
| --- | ---: | ---: |
| 25 MiB upload including local PUT | 76.6 | 1.0 |
| 25 MiB download and preview creation | 76.1 | 1.1 |
| Three simultaneous 25 MiB previews then five open/close cycles | 301.2 | 1.2 |
| Two 64 KiB documents in a ZIP | 1.5 | 1.2 |
| Four 25 MiB documents in a ZIP | 139.3 | 1.2 |
| Cancel after first large entry | 37.7 | 1.2 |
| Lock after first large entry | 37.2 | 1.2 |
| Three successive small ZIPs | 2.1 | 1.2 |

Zero tracked URLs, active archive workers and registered manager resources after disposal or session invalidation. No click on cancellation or lock. Successful download URLs normally survive up to 30 seconds. The fixture invalidated sessions to exercise early disposal. Worker heaps, native Blob storage, PDF rendering, GPU and process RSS are outside these figures. The multiple-preview stress peak warrants keeping the UI to one preview and testing constrained devices before release. No claim of mobile suitability or absence of leaks.

## API and hosting prerequisites

API middleware sends Helmet headers, deny framing, default-deny CSP, nosniff, no-referrer, restricted permissions, no-store, request IDs and production HSTS for one year. CORS checks the exact configured origin, including scheme and port. Requests without Origin still require authentication on protected endpoints. Uncompressed JSON is limited to 32 KiB. Server headers, request receipt, idle socket and keep-alive timeouts are 15, 30, 240 and 5 seconds respectively. These do not cancel every downstream task. Request logs contain only random ID, method, status and elapsed time. Keep proxy logs free of headers, query strings, credentials and payloads.

Per minute, the socket peer is limited to 600 requests and 60 failures. UID limits include sync 15, profile 90, vault 90 with initialization 5, document and each record router 240, upload reservations and completions 30 each, download signatures 90, record creation 30 and updates and deletes 60 each. Test under shared networks. Forwarded headers are ignored. A proxy can collapse all clients onto one limit. Per-process counters reset at restart and multiply across instances. Configure a trusted ingress, shared limits and monitoring before scaling.

**Frontend hosting is separate.** For Step 15B, replace example hosts with exact HTTPS origins. Test the following policy in report-only mode with sanitized local diagnostics before enforcement. Verify email authentication, token refresh, registration, recovery, lazy paths, previews, PUT, GET, Argon2 and ZIPs. Add an exact Firebase auth iframe origin only if required by a verified flow.

```http
Content-Security-Policy: default-src 'none'; base-uri 'none'; frame-ancestors 'none'; object-src 'none'; script-src 'self'; worker-src 'self'; style-src 'self'; font-src 'self'; img-src 'self' blob:; frame-src blob:; connect-src 'self' https://api.example.invalid https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://bucket.account.r2.cloudflarestorage.com; form-action 'self'
Referrer-Policy: no-referrer
X-Content-Type-Options: nosniff
X-Frame-Options: DENY
Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=()
Strict-Transport-Security: max-age=31536000
```

Use HTTPS throughout. For the Argon2 worker response alone allow `script-src 'self' 'wasm-unsafe-eval'` with default-src none if WebAssembly compilation requires it. Keep the document policy strict. See [MDN script-src](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/script-src). Serve HTML with revalidation and cache immutable hashed assets only. Verify exact R2 CORS origins and methods, private access and least privilege separately. No hosting or infrastructure policy was changed.

## Dependencies and secrets

Initial npm audit reported 12 API entries including two critical and one high, plus five high web entries. After compatible updates the web lockfile reports zero, API zero high or critical and six moderate entries involving glob, minimatch, rimraf, google-gax, gaxios and gcp-metadata. The non-forced dry run offered no installed-tree change. No user-controlled glob patterns identified in app routes. Recheck upstream advisories and lockfiles in CI. Avoid forcing incompatible transitive majors.

Pattern checks covered reachable Git blobs, current tracked and non-ignored source and web production files. Checked private key markers, credential-bearing MongoDB URIs, R2 assignments, AWS key identifiers, bearer JWTs and common GitHub tokens. No high-confidence match. This cannot exclude arbitrary secrets, deleted unreachable objects or exposure in remote systems. No rotation indicated by these checks. Rotate if exposure is discovered. Ignore rules cover local env files and common credential files. Restrict the Admin file and keep server secrets outside web build inputs. The Vite config limits exposed prefixes and checks allowed names. All [Vite public values](https://vite.dev/guide/env-and-mode) must be safe to disclose. A private value placed in an allowed public field could still leak. The built Firebase SDK retains analytics package names and a Tag Manager URL in shared policy constants. No application analytics initializer remains. Verify outbound traffic under the actual hosting CSP.

## Release gates and future work

- Before production, verify the final revision in isolated service integration tests covering concurrent quota and revision contention, real transaction rollback, candidate cleanup fencing, expired reservations, failed deletion retries, replay and signed-size enforcement. Check that sweeps run and alert on stuck objects and growing reservation balances.
- Validate HTTPS hosting headers, exact Firebase/API/R2 origins, proxy handling, production logs, shared rate enforcement, DNS policy, backups and restore procedures. Review the remaining moderate advisories.
- Repeat protected-route, authentication and vault workflows on the final built UI. Profile real rendering and large files on physical mobile devices. Screen reader and zoom checks remain pending.
- Arrange an independent security and cryptography audit before relying on the service for sensitive production data. Consider versioned metadata updates, memory-aware preview limits and a long-running integration suite. No Step 15B or 15C work, commit, push or deployment occurred.
