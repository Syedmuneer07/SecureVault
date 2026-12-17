# SecureVault production deployment and recovery

## Release gate

For v1.1.1, follow the [release checklist](RELEASE_CHECKLIST.md). Record the trusted revision and SHA-256 fingerprint before promotion. A metadata change can alter Settings and the entry script. The v1.1.0 deployment passed its own checks. The candidate correctly fails against that older deployment until the new assets exist. Never reuse the prior fingerprint to clear a new build.

Confirm Node 24 Linux builds before rollout. Include .gitattributes and all files under apps/web/scripts. Render needs the build-time scripts inside apps/web. Run hosted checks from the full repository because they also read render.yaml. Use exactly the public configuration from the approved build. Preserve the previous static release and backend revision for rollback.

The project owner confirmed the following Render Free deployment on 16 December 2026. Use the remaining sections to reproduce the configuration or recover a service.

| Component | Production setting |
| --- | --- |
| Static Site | https://securevault-web-g6nt.onrender.com |
| Web Service | https://securevault-api-du8a.onrender.com |
| VITE_API_BASE_URL | https://securevault-api-du8a.onrender.com/api/v1 |
| CLIENT_ORIGIN and R2 CORS allowed production origin | https://securevault-web-g6nt.onrender.com |
| Firebase authorized domain | securevault-web-g6nt.onrender.com |
| Health | GET https://securevault-api-du8a.onrender.com/health returned HTTP 200 |
| Static response headers | All 29 rules configured per owner |

For v1.0.0 the owner reported 54/54 hosted checks passed and confirmed replacement and revocation of the exposed Atlas, private R2 and Firebase Admin credentials. See the [evidence and outstanding maintenance](RELEASE_CHECKLIST.md).

For future changes, stop release on suspected active credential exposure or failed security checks. Obtain approval for the target services, test accounts, data, cleanup, cost limits and rollback plan before live testing. Keep production validation enabled. Repeat the smoke tests after deployment.

## 1. Plan hosting and costs

The existing GitHub repository supplies two Render services. A Static Site delivers the SPA. A Free Web Service runs Express and the cleanup loop. The browser signs in with Firebase and transfers ciphertext directly to R2. Render also reads staging bytes, writes final bytes and reads them back. Budget for those additional operations, network transfers and memory. Place Render near Atlas.

| Service | Budget and limitations |
| --- | --- |
| [Render Static Site](https://render.com/docs/static-sites) | Static hosting is free. Monitor workspace bandwidth and build allowances. Keep public files and private API secrets separate. |
| [Render Free](https://render.com/docs/free) | The Blueprint selects the free web service. After 15 minutes without inbound traffic it can sleep. The next request can take around a minute to wake the service. Check free usage allowances and memory before demonstrating large transfers. |
| [Firebase](https://firebase.google.com/pricing) | Check Auth quotas, request limits and enabled add-ons. Registration can consume quotas. Monitor abuse. |
| [Atlas](https://www.mongodb.com/pricing) | Include storage, connections, regional network charges, backups and recovery objectives. Free tiers can constrain capacity and backups. |
| [R2](https://developers.cloudflare.com/r2/pricing/) | Budget for stored bytes, operation classes, orphan staging and backup copies. Per-account app quota is not an account-wide billing cap. |
| [GitHub Actions](https://docs.github.com/en/billing/concepts/product-billing/github-actions) | Check included minutes and private repository limits. The workflow uses two Linux jobs and publishes no artifacts. |

Verify current prices, set budget alerts and account for domains, logs, static outbound IPs and shared rate storage. Do not assume a zero-cost production service. Never generate artificial traffic to prevent suspension.

## 2. Assess and rotate private credentials manually

Use a restricted incident record. Inventory repositories and history, shared files, terminals, messages, screenshots, support tickets, CI logs, backups and provider audit activity. Identify secrets by issuer, purpose and key ID only. If possible exposure cannot be narrowed, treat plausible private keys as compromised. For active misuse prioritize immediate containment, even if service must be interrupted.

1. Map each suspected credential to every local, backend, backup and automation consumer. Preserve redacted evidence. Never place secret text in an issue or command line.
2. Provision least-privilege replacements. For [Firebase Admin](https://cloud.google.com/iam/docs/key-rotation), create a replacement service-account key when file credentials are necessary. For [Atlas](https://www.mongodb.com/docs/atlas/security-add-mongodb-users/), use a replacement database principal with the required database permissions. For [R2](https://developers.cloudflare.com/r2/api/tokens/), issue a replacement bucket-scoped token and store both key fields.
3. Update the protected local file or hosting secret file and private variables on every consumer. Keep the same Firebase project, database, UID mappings, bucket and object keys. Keep key files outside source control. Do not overwrite existing vault configuration.
4. Restart or roll the backend under change approval. Verify readiness, token revocation checks, Atlas transactions and private R2 operations. Confirm the application is using the replacement identities through provider activity.
5. Use a disposable account to complete the smoke tests below, including decrypted file integrity, record updates, cleanup and reconnect after restart.
6. Revoke the old R2 token, remove the old Atlas principal, disable and retire the old Admin key. Review existing sessions, signed URLs and issued tokens until expiry. If identity compromise is suspected, assess session revocation and unexpected account changes.
7. Verify disabled status in provider consoles and confirm rejection using authorized non-mutating checks from an isolated client. Check every consumer again. Record UTC dates, operator, credential IDs, outcome and evidence location without secret values. Remove obsolete copies safely. Never roll back to suspected compromised credentials.

Firebase web configuration is public. Review [API restrictions](https://firebase.google.com/docs/projects/api-keys) independently. Firebase login credentials, vault master passwords and recovery keys have distinct purposes. Changing infrastructure credentials or resetting a login cannot secure copied vault key envelopes. For suspected vault-key exposure, stop and design a separately reviewed re-encryption and recovery plan.

## 3. Prepare GitHub and configuration

Review tracked and ignored files, lockfiles, audit results and push protection before publishing any source. Keep secret files outside the repository even when ignored. Require review of workflow and dependency changes. Protect the release branch. Disable provider auto-deploy and do not grant production secrets to PR previews. The GitHub workflow runs on pushes and pull requests with read-only contents permission, Node 24, lockfile installs, tests, builds and moderate-or-higher audit checks. It uses only synthetic frontend values and has no deployment step.

Use the confirmed origin mapping below without trailing slashes. Never temporarily allow all origins. Keep local development settings separate.

### Configuration reference

Use Node 24.x, npm and each app's own lockfile. Copy example files only for local development. Never copy private values into web settings, build arguments or committed YAML.

| Web build variable | Value |
| --- | --- |
| VITE_API_BASE_URL | Exact HTTPS API origin plus `/api/v1`. Local default `http://localhost:5000/api/v1`. No trailing slash. |
| VITE_FIREBASE_API_KEY | Web app API key from Firebase project settings. Never an Admin private key. |
| VITE_FIREBASE_AUTH_DOMAIN | Firebase web config authDomain hostname, without scheme |
| VITE_FIREBASE_PROJECT_ID | Must match the Admin project |
| VITE_FIREBASE_STORAGE_BUCKET | Firebase web config storageBucket. Document bytes use R2 independently. |
| VITE_FIREBASE_MESSAGING_SENDER_ID | Firebase messagingSenderId string |
| VITE_FIREBASE_APP_ID | Firebase web appId |
| SECUREVAULT_RELEASE | Set to 1 for the Static Site. Render also sets RENDER=true, which independently enables the release guard. Neither variable is sent to the browser. |

Vite exposes a limited set of public names and validates required fields at build time. Legacy measurement ID is ignored. Private key markers and MongoDB URI patterns are rejected in required fields. No name-based guard can recognize every private value. Never grant this project server secrets. Rebuild after public configuration changes. See [Vite environment handling](https://vite.dev/guide/env-and-mode).

| API runtime variable | Value |
| --- | --- |
| NODE_ENV | production on Render, development locally |
| PORT | Render injects it. Local default 5000. Port must be 1–65535. |
| CLIENT_ORIGIN | Exactly one HTTPS frontend origin in production. Local default http://localhost:5173. No path or trailing slash. |
| MONGODB_URI | Private Atlas SRV URI with database name and percent-encoded credentials. Require TLS and certificate validation. |
| FIREBASE_PROJECT_ID | Exact project ID, checked against the Admin file |
| FIREBASE_SERVICE_ACCOUNT_PATH | Protected service-account JSON file path. Render uses `/etc/secrets/firebase-admin.json`. Relative local paths resolve from apps/api. |
| R2_ACCOUNT_ID | 32 hexadecimal characters |
| R2_BUCKET_NAME | Dedicated private bucket, lowercase letters, digits and interior hyphens, length 3–63 |
| R2_ACCESS_KEY_ID and R2_SECRET_ACCESS_KEY | Private S3-compatible key pair from a restricted R2 token |
| R2_PRESIGNED_URL_EXPIRY | Seconds from 1 through 900, default 300. Shorten only after testing large uploads on slow devices. |
| TRUSTED_PROXY_CIDRS | Optional comma-separated verified ingress IP ranges with explicit prefix lengths. Leave empty unless the proxy chain is verified. |
| NODE_VERSION | Render runtime 24. Set on both Render services. CI also uses major 24. |

File cap, storage quota, request budgets and cleanup intervals are code constants. The old MAX_FILE_SIZE_MB field never changed the enforced cap and has been removed from the template. See [API limits](API.md) and [architecture](ARCHITECTURE.md).

### Render origin mapping

These confirmed service origins are configured in render.yaml. For manually managed services, enter the same settings in the dashboard. Changing a local Blueprint does not update existing dashboard settings.

| Setting | Required value |
| --- | --- |
| Firebase authorized domain | `securevault-web-g6nt.onrender.com` without scheme, port or path. Keep authDomain from the Firebase web configuration. |
| Web Service CLIENT_ORIGIN and private R2 AllowedOrigins | `https://securevault-web-g6nt.onrender.com`, exactly, without trailing slash |
| Static Site VITE_API_BASE_URL | `https://securevault-api-du8a.onrender.com/api/v1` |
| CSP connect-src | https://securevault-api-du8a.onrender.com and the existing bucket origin from apps/web/render-csp.txt. Do not use a shared onrender.com wildcard. |
| Atlas network access | Only the Web Service's Render region outbound IP ranges or verified dedicated egress. The Static Site never connects to Atlas. |

Use the existing Firebase project, Atlas cluster and private bucket for the planned portfolio. Confirm the intended database and bucket before first startup. Startup can build indexes and clean expired resources. Keep any separate staging tests isolated. Do not use shared production resources for destructive tests.

## 4. Configure Firebase

Select the existing project. Confirm its web app registration and copy only the six public Firebase values. Enable [email/password sign-in](https://firebase.google.com/docs/auth/web/password-auth). Add the precise production frontend hostname under Authentication authorized domains. Add localhost only for development. Avoid authorizing arbitrary preview domains. Restrict the browser key to required Firebase APIs and eligible referrers where compatible. Verify these rules with the no-referrer policy. Do not weaken global privacy headers to bypass a misconfigured restriction.

Provide a dedicated Admin service identity with minimal Firebase Auth user lookup permissions for revocation checks. Avoid project Owner and Editor. Keep user administration privileges separate for manual test account management. Store a valid service_account JSON through Render secret files, restrict local file access and never log the file. The API validates project identity and requests token revocation checks. Smoke-test correct-project sign-in, refresh and sign-out. Use a controlled disposable mailbox and unique random password.

### Google sign-in

For v1.1.0 the owner confirmed that Google authentication is enabled alongside Email/Password and all 11 document CSP rules were updated. The last reported frontend deployment was `262b3a8`. All 37 hosted manual checks passed with no unexpected CSP or CORS violations on the tested flows. The following instructions document the configuration for future deployments.

Keep Email/Password enabled. In Firebase Authentication → Sign-in method, enable Google, select the project support email and save. Keep one account per email address. Confirm the authorized domain `securevault-web-g6nt.onrender.com` and the web app's `VITE_FIREBASE_AUTH_DOMAIN=vault-a1b75.firebaseapp.com`. For a custom OAuth client, verify the exact redirect URI `https://vault-a1b75.firebaseapp.com/__/auth/handler`. Do not place a client secret in Vite. See [Google sign-in](https://firebase.google.com/docs/auth/web/google-signin) and [provider linking](https://firebase.google.com/docs/auth/web/account-linking).

Replace the document CSP value on all 11 paths in the manual table below with the updated single line from render-csp.txt. The only additions are `https://apis.google.com` for script-src and `https://vault-a1b75.firebaseapp.com` for frame-src. The first loads Firebase's Google API helper in the page's trust boundary. The second allows the project-specific auth iframe. Popup navigation does not require accounts.google.com in connect-src. Keep the worker policy, blob previews, frame denial and rewrite. No opener isolation header is set in this Blueprint. Check for externally added Cross-Origin-Opener-Policy: same-origin if popup communication fails. Avoid adding a second CSP as both policies would apply. Rebuild the web app with the release gate enabled to refresh its meta policy.

**Repeat after authentication or hosting changes**

1. Use disposable identities in desktop Chrome, Android Chrome and iOS Safari. Check both entry pages, cancellation, blocked popups, denied storage, offline retry and duplicate taps. Use a full browser when an embedded browser blocks OAuth.
2. Complete new-user setup, save the recovery key privately and sign out. Return through Google, reject an incorrect master password, unlock correctly and separately test recovery. Verify lock propagation and logout across tabs.
3. For an existing password account, record the UID privately, create synthetic content, unlock and use Settings → Link Google. Verify wrong passwords, cancellation and already-used Google accounts fail safely. Confirm both providers return the original UID, one vault and unchanged content.
4. Test direct sign-in for an existing email in isolation. Firebase may resolve a trusted Google identity without issuing a conflict, particularly for Google-hosted addresses. Check verified and unverified password accounts separately, including retained sign-in methods. Stop if the UID changes or an existing user sees setup. Never consolidate records by email.
5. Verify a second account cannot access the first vault, interrupt a pending operation by switching accounts, and check sync failures prevent access. Inspect CSP reports, auth iframe, previews, Argon2 and ZIP worker behavior. Remove only test fixtures.

## 5. Configure MongoDB Atlas

Use a transaction-capable replica set or sharded deployment with a named application database. Select a database-scoped user with read/write and collection/index initialization permissions. Avoid cluster administration. Use provider-managed TLS and a secret URI. Add only the [Render outbound ranges](https://render.com/docs/outbound-ip-addresses) for the chosen service region to the [Atlas access list](https://www.mongodb.com/docs/atlas/security/ip-access-list/). Shared egress can include other tenants. Prefer dedicated egress or supported private networking. Do not default to unrestricted network access. If narrow access is unavailable, change plan or network design before release.

Verify initialization and indexes before serving requests. Mongoose initializes models and the connection checks topology.

| Model | Indexes beyond the default _id |
| --- | --- |
| User | unique firebaseUid |
| DocumentUpload | unique id, unique objectKey, expiresAt, (owner, status). No TTL on uploads. |
| VaultDocument | unique id, unique objectKey, (owner, status, _id descending), (status, updatedAt) |
| DocumentCandidate | unique objectKey, cleanupAt |
| EncryptedRecord | unique id, unique (owner, kind, slot), (owner, kind, _id descending), expiresAt TTL of zero seconds |

Do not run destructive index synchronization. Investigate duplicate or missing indexes before accepting traffic.

## 6. Configure private Cloudflare R2

Use the existing private bucket. Leave public development access and public custom domains disabled. Restrict the API token to Object Read & Write on that bucket with the listing access needed by startup and staging cleanup. Keep the secret access key server-side. Verify the actual S3 host used by the SDK matches the exact CSP host. The usual form is `https://<bucket>.<account-id>.r2.cloudflarestorage.com`. The API uses region auto and the account endpoint.

Apply this [bucket CORS](https://developers.cloudflare.com/r2/buckets/cors/) rule manually after approval. Preserve any separately approved rules still required by other clients. For development use a separate bucket with the exact development origin.

```json
[
  {
    "AllowedOrigins": ["https://securevault-web-g6nt.onrender.com"],
    "AllowedMethods": ["GET", "PUT"],
    "AllowedHeaders": ["Content-Type", "Content-Length"],
    "ExposeHeaders": ["Content-Length", "Content-Type"],
    "MaxAgeSeconds": 300
  }
]
```

The browser sends application/octet-stream and supplies the byte count through its HTTP implementation. The SDK signs host, content type and length on PUT. Browser code must not set Host or Content-Length manually. Browser GET uses a signed URL without an Authorization header. Server-side list, read, write and delete requests do not require browser CORS. CORS alone cannot protect a leaked URL. Verify private access and that the browser receives Content-Length. Avoid logging query strings.

Staging keys use `sv1/stage/`. Final keys use `sv1/files/`. Only staging PUTs are issued to browsers. Do not configure a blanket lifecycle deletion policy for final objects. Track total objects, staging age, bytes, operations and billing separately.

## 7. Render API

Use [Render's Blueprint reference](https://render.com/docs/blueprint-spec) to review the root `render.yaml`. Prefer manual creation for the first approved staging service so a [secret file](https://render.com/docs/configure-environment-variables) can be attached before startup. The template disables automatic updates. Initial creation can still start a deployment and incur charges.

1. Choose the reviewed repository revision, a Node web service, root `apps/api`, Node 24.x, the Atlas-adjacent region, Free instance and Auto-Deploy Off. Set build to `npm ci --include=dev && npm run build` and start to `npm start` (node dist/server.js). Keep development tools available for TypeScript compilation.
2. Set private API settings from the table. Add the secret file named `firebase-admin.json` through the hosting dashboard. The Blueprint does not supply its contents. Keep Render's injected PORT. Listen on all interfaces. Enforce HTTPS at ingress.
3. Configure `/health` for health checks. Startup validates settings, initializes Firebase Admin, connects MongoDB, checks transactional topology and model indexes, and lists at most one R2 object before listening. Health returns a small success JSON. It is not continuous downstream readiness or a test of Firebase authentication.
4. Leave trust proxy disabled until the provider's ingress peers, hop paths and forwarded-header replacement behavior are verified. Outbound Atlas allowlist ranges are not ingress trust ranges. Only configure verified ingress CIDRs. If trust cannot be established, retain socket-based limits and add a trusted edge limiter. Test that changing client-forwarded headers cannot change observed client identity. Shared proxy addresses can throttle many users together.
5. Check structured startup and request events. Capture request ID, status, method and duration only. Disable proxy request-body, authorization and query-string capture. Investigate generic startup failures by checking settings privately. Keep the known Admin credential deprecation warning visible. Never paste logs containing sensitive fields.
6. Validate shutdown on approved staging. SIGTERM or SIGINT stops accepting connections, stops future cleanup ticks, awaits the current cleanup and HTTP drain, then disconnects MongoDB and destroys the R2 client. A 25-second deadline forces exit. Confirm the host termination window accommodates this. Retest interrupted uploads and retries. Avoid relying on in-flight operations surviving a release.

## 8. Render Static Site

1. Open the existing Render Static Site settings. Confirm root apps/web, NODE_VERSION=24, SKIP_INSTALL_DEPS=true, SECUREVAULT_RELEASE=1, build command npm ci --include=dev && npm run build, publish directory dist and Auto-Deploy Off. Configure VITE_API_BASE_URL and the six public Firebase settings only. Do not add server secrets.
2. For these existing services, check dashboard settings directly. If already managed by a Blueprint, review its change preview and keep Auto Sync disabled. Do not create a second pair of services.
3. The confirmed API origin and bucket origin are already in render.yaml and apps/web/render-csp.txt. Render [header values](https://render.com/docs/static-site-headers) are literal. CI checks the copies match because the Static Site build root excludes the parent Blueprint. The build enforces an HTTPS onrender.com API and standard R2 bucket URL. Review validation and policies together before introducing custom domains. For manual dashboard creation, copy all header rules from the Blueprint, expanding each documentPolicy alias to its full value. Configure **Redirects/Rewrites** with source `/*`, destination `/index.html`, action **Rewrite**. [Existing assets take priority](https://render.com/docs/redirects-rewrites). Missing asset paths may receive fallback HTML. Verify MIME types and nosniff. Hashed assets cache for one year and known HTML routes require revalidation. The release build also inserts a CSP meta element for unlisted fallback URLs. Frame denial uses HTTP headers.
4. Confirm delivered headers on HTML, hashed assets and both worker scripts. Require HTTPS, HSTS, nosniff, DENY framing, no-referrer and restricted device permissions. Document CSP limits scripts to self and the Google helper, styles, fonts and workers to self, frames to blob previews and the Firebase auth domain, images to self and blob, and connections to self, Identity Toolkit, Secure Token, API and R2. No inline script or general evaluation exception. Only the Argon2 worker response allows wasm-unsafe-eval to compile its WebAssembly. Check the hashed worker name continues to match the header rule. The API sends a separate restrictive Helmet policy.
5. The SDK receives its popup resolver only on Google actions. Verify the [Google sign-in settings](#google-sign-in) and check the deployed CSP and fallback meta policy together.
6. Confirm direct visits to /dashboard, /documents, /links, /credentials, /favourites, /settings, /vault/setup and /vault/unlock enforce sign-in and vault guards after a hard reload. Check login and registration rendering. Never substitute routing rules for API access control.

### Manual Static Site headers

In the existing Static Site, add one header per path and name. Replace conflicting rules. Copy values without YAML quoting. Use the entire single line in [render-csp.txt](apps/web/render-csp.txt) wherever the table specifies document policy. To copy it from PowerShell at the repository root run:

```powershell
Set-Clipboard -Value (Get-Content -Raw apps/web/render-csp.txt).Trim()
```

| Path | Header | Value |
| --- | --- | --- |
| `/*` | X-Content-Type-Options | `nosniff` |
| `/*` | X-Frame-Options | `DENY` |
| `/*` | Referrer-Policy | `no-referrer` |
| `/*` | Permissions-Policy | `camera=(), microphone=(), geolocation=(), payment=(), usb=()` |
| `/*` | Strict-Transport-Security | `max-age=31536000` |
| `/assets/*` | Cache-Control | `public, max-age=31536000, immutable` |
| `/assets/argon2.worker-*.js` | Content-Security-Policy | `default-src 'none'; script-src 'self' 'wasm-unsafe-eval'` |
| Each path below | Cache-Control | `no-cache` |
| Each path below | Content-Security-Policy | Document policy copied above |

```text
/
/index.html
/login*
/register*
/dashboard*
/documents*
/credentials*
/links*
/favourites*
/settings*
/vault/*
```

Keep the document CSP off the worker paths. Do not add a global CSP rule. The rewrite is source `/*`, destination `/index.html`, action **Rewrite**.

### Argon2 incident and release checks · 17 December 2026

The owner traced failed vault creation and unlocking to the document CSP on the Argon2 worker. The script downloaded successfully, but its response policy blocked WebAssembly compilation. The owner corrected the Render Static Site headers. Keep the 11 document policies above and exactly one CSP for `/assets/argon2.worker-*.js`.

```text
default-src 'none'; script-src 'self' 'wasm-unsafe-eval'
```

Remove overlapping document CSP rules from `/*`, `/assets/*` or JavaScript paths. Multiple enforced policies apply together, so adding a worker policy cannot override another policy that blocks compilation. Keep global non-CSP protections and asset cache rules. Never add WASM permissions to the document or allow general string evaluation. See [Render header paths](https://render.com/docs/static-site-headers) and [worker CSP behavior](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy#csp_in_workers).

Run the following from the repository root with Node 24 and development dependencies installed.

```sh
npm --prefix apps/web test
npm --prefix apps/web run build
npm --prefix apps/web run check:hosted-csp
npm --prefix apps/web run check:hosted-headers
```

Use the production environment and `SECUREVAULT_RELEASE=1` for a release build. Tests resolve YAML aliases and verify header scope and cache values. The build checks that the entry script references the emitted hashed worker. If bundling changes, inspect the emitted files and update discovery and Render paths together. Never pin a hash.

Both hosted commands use the local release build and read-only public requests. The CSP check verifies the homepage, entry script, worker and release assets. The full check also verifies every approved public document and compares effective headers against the Blueprint. A passing CSP check alone does not establish full header parity or successful key derivation.

### Step 17F approved document cache exception

Keep `Cache-Control: no-cache` in render.yaml and the Render dashboard. The only approved alternative is exactly `public, max-age=0, s-maxage=300`. It applies exclusively to the public Static Site at https://securevault-web-g6nt.onrender.com and these exact paths.

```text
/               /index.html    /login        /register
/dashboard      /documents     /credentials  /links
/favourites     /settings      /vault/setup  /vault/unlock
```

No prefix, wildcard, query string, redirect, other origin or additional route inherits approval. Require HTTP 200, HTML MIME, no Set-Cookie, an exact byte match to the trusted release shell and all required security headers. Missing, conflicting and additional cache directives fail. Never extend this policy to API responses, vault metadata, private R2 objects or decrypted data. Every hashed asset requires the exact immutable cache policy and a byte match. Public SVGs outside /assets/ are checked for integrity separately. Git enforces LF on those SVGs because Vite copies them verbatim.

**Mandatory release procedure**

1. Use a trusted checkout of the intended revision with the actual production frontend configuration. Run the commands below from the repository root with Node 24. Do not copy the hosted site into dist. A release build records a SHA-256 fingerprint over the relative paths and bytes of index.html, the hashed assets and public SVGs in `apps/web/node_modules/.securevault-release.sha256`, outside the published directory. Preserve that build and fingerprint together. A clean dependency install removes the fingerprint.

```powershell
npm.cmd --prefix apps/web ci --include=dev
if ($LASTEXITCODE) { throw "Installation failed" }
$env:SECUREVAULT_RELEASE = "1"
$env:VITE_API_BASE_URL = "https://securevault-api-du8a.onrender.com/api/v1"
npm.cmd --prefix apps/web run build
if ($LASTEXITCODE) { throw "Release build failed" }
Get-Content apps/web/node_modules/.securevault-release.sha256
```

2. Record the revision and fingerprint with the release evidence. Immediately after an approved deployment run both checks from the same build. Repeat from independent network locations with the same trusted fingerprint. A missing or changed reference is a failure. The local fingerprint detects changes to the build but cannot authenticate a compromised builder or tell whether the operator chose the correct revision.

```powershell
npm.cmd --prefix apps/web run check:hosted-csp
if ($LASTEXITCODE) { throw "Hosted CSP check failed" }
npm.cmd --prefix apps/web run check:hosted-headers
if ($LASTEXITCODE) { throw "Hosted release verification failed" }
```

3. Require matching fingerprints, the complete asset set, all 12 documents and zero failures. Record repository matches and approved exceptions separately. Stop on stale HTML, a missing or changed file, cookie, redirect, unexpected cache policy or security mismatch. Investigate deployment identity and CDN invalidation before clearance. Do not relax a check to accommodate a stale response.

The exception permits zero browser freshness and up to five minutes of shared reuse. Stale HTML can delay security fixes or reference older chunks. A successful check covers only the sampled edge and time. Repeat after the shared freshness interval if investigating inconsistent edges.

### Step 17E Vite development server patch · 17 December 2026

Use the updated frontend lockfile and restart any previously running development server after installing dependencies. [CVE-2026-140097](https://github.com/advisories/GHSA-p4f5-76q4-ffq7) affects Vite 8.3.0 through 8.3.6 on the 8.3 line. The lockfile selects 8.3.7 and Rolldown 1.2.19. Keep development servers bound to trusted local interfaces. Render publishes the static dist directory and does not need a Vite development server.

From the repository root, verify the resolved toolchain before building with the production settings above.

```sh
npm --prefix apps/web ci --include=dev
npm --prefix apps/web ls vite rolldown @vitejs/plugin-react vitest react react-dom typescript
npm --prefix apps/web audit
npm --prefix apps/web audit --omit=dev
npm --prefix apps/api audit
```

Repeat the worker and hosted checks above. The dependency patch does not resolve or waive the document caching discrepancy below.

### Step 17D hosted header audit · 17 December 2026

After the owner's corrections, all sampled security headers passed. Keep the existing Blueprint and dashboard CSP rules. The full check accepts the exact one-year HSTS baseline or the explicitly approved ten-year policy below. It still fails on the 12 HTML responses.

| Header and scope | Blueprint | Observed |
| --- | --- | --- |
| Strict-Transport-Security, all 14 paths | `max-age=31536000` | `max-age=315360000; includeSubdomains; preload` |
| Cache-Control, 12 HTML paths | `no-cache` | `public, max-age=0, s-maxage=300` |
| Cache-Control, entry script and worker | `public, max-age=31536000, immutable` | Same |

Ordinary and unique-query requests initially shared CDN hits and similar ages. After expiry, all 12 documents returned the same policy on EXPIRED responses. New paths under /login and /vault returned the same SPA entry and policy on MISS. Query strings alone did not force fresh responses. These results rule out a stale hit as the sole cause. They cannot distinguish missing or overlapping dashboard rules from handling at the Render edge.

The browser freshness lifetime is zero, but a shared cache may reuse HTML for 300 seconds without validation. This fails the intended [HTTP revalidation requirement](https://www.rfc-editor.org/rfc/rfc9111.html#section-5.2.2.4). [Render documents deploy invalidation](https://render.com/docs/static-sites#immediate-cache-invalidation), which does not guarantee revalidation on every reuse.

1. Compare the active Static Site [header rules](https://render.com/docs/static-site-headers) with all 11 document patterns above. Verify a single Cache-Control rule per pattern, including /index.html and /vault/*, and check for conflicting defaults or broader rules. Do not change the immutable asset rule.
2. If the saved configuration matches, ask Render to confirm how rewritten HTML and custom cache rules interact. Supply sanitized response headers and timestamps for an expired route and a fresh miss. Repeat the two hosted checks after approved changes.
3. Step 17F supersedes the previous strict comparison for verified public HTML only. The preferred configuration remains unchanged.

The build rejects unversioned filenames under /assets/ and copied public assets there. Vite generates hash suffixes. The name check alone cannot prove the bytes match, so compare deployed assets with the corresponding release build when auditing. The two public SVG files outside /assets/ are outside this rule.

## 9. Approved staging and production smoke tests

Use two newly created, identifiable disposable accounts with no personal files. Record sanitized outcomes and the exact revision. Never copy real signed URLs, email addresses or tokens into reports.

- Check HTTPS redirect, health, exact trusted CORS preflight and rejection of an unrelated origin. Inspect response headers, browser network requests and console for CSP errors.
- Register, sync and initialize once. Verify password strength feedback, Argon2 worker execution, lock, password unlock, recovery unlock, token refresh, logout, back navigation, cross-tab locking and account isolation.
- Upload a small synthetic PDF and JPEG. Verify signed PUT and GET, plaintext integrity locally, rename, close and reopen previews, save and delete. Verify usage and quota release. Check no private object is publicly available.
- Create, edit, read and delete a synthetic link and credential. Check stale edits, masking, timed reveal, favourites and safe external navigation. Verify cancellation, lock during transfer, ZIP extraction and duplicate names.
- Repeat on physical iOS Safari and Android Chrome. Check touch targets, keyboard focus, zoom, screen reader, background lock, clipboard behavior, PDF viewer memory and constrained-device downloads. Abort stress tests if the device becomes unstable.
- Remove only test-created resources through authorized controls. Verify those exact Firebase UIDs, database rows and object keys are gone. Stop rollout on any failed check.

## Operations and rollback

For v1.1.1, stop promotion on a failed hosted check, unexpected cache policy, worker error or authentication regression. Restore the last verified static deployment and, if needed, its matching API deployment. Retain corrected worker headers and current credentials. Use the archived v1.1.0 reference with the trusted verification tools. Repeat health, CORS, hosted integrity and manual smoke checks. No database or vault format rollback is expected.

**Free portfolio operation.** The Render Static Site can load while the Render backend sleeps. Allow time for the first API call and database reconnection. After a timeout, check health and refresh account or document state before retrying a write. Do not schedule artificial keep-alive requests. While asleep the API cannot release expired upload reservations, retry pending deletes or sweep abandoned objects. These can temporarily consume quota and storage beyond their expected deadlines. The worker resumes on startup and processes limited batches. Atlas draft TTL is independent of the API process. Confirm cleanup catches up after idle periods. Use synthetic demo data and review usage on the existing Atlas, Firebase and R2 accounts. Free hosting does not cap charges on those services.

**Cleanup.** Run an always-on API for trusted use. On startup and roughly every minute, the worker processes batches of up to 200 expired uploads, deleting documents and due candidates per category. It skips overlapping local ticks. Staging objects older than one day are swept approximately hourly. Attempt candidates normally become eligible after one day. The cleaner checks references before removal. Suspended instances delay reservation release, deletion retries and orphan collection. Atlas TTL independently cleans record drafts. Monitor oldest pending age, reserved-byte drift, due candidates, deleting backlog, cleanup warnings, operation costs, latency, RSS, database connections and 401/403/429/5xx rates. Configure provider alerts separately. A separate scheduled process would need a reviewed one-shot entry point and coordination. No such scheduler is currently included.

**Scaling.** Each process maintains independent per-IP and per-account windows. Deploys reset counters. Use a shared atomic rate store or equivalent trusted enforcement before scaling beyond one instance or depending on limits across restarts. Measure the memory and bandwidth of four simultaneous finalizations before choosing capacity. Maintain safety margins.

**Backups.** Define recovery point and time objectives. Schedule encrypted Atlas snapshots or supported exports and separate private copies of finalized objects with matching timestamps and retention. Retain UID mappings, encrypted key envelopes, indexes, metadata and an object inventory. Restrict backup access and periodically restore into an isolated database and bucket with no production cleanup access. Check reference completeness, index uniqueness, slot counts, quota totals and disposable test decryption. Record restore time. Database backups alone cannot recreate missing object bytes or user unlock secrets.

**Rollback.** Stop promotion on auth failures, CSP errors, missing objects, elevated error rates or usage drift. Pause writes at ingress if consistency is uncertain. Preserve evidence and capture a recovery point. Restore the last reviewed compatible frontend and API revisions with valid current secrets. Confirm origin and schema compatibility first. Do not restore old keys or blindly revert data. Reconcile incomplete attempts, references and quotas before reopening writes. Repeat smoke tests and document the incident and remediation.
