# SecureVault

**A client-encrypted vault for documents, credentials and important links.** SecureVault separates account sign-in from vault unlock. Users can organize private records and download documents together without sending the vault master password or decrypted files to the application API.

[Architecture](ARCHITECTURE.md) · [HTTP API](API.md) · [Security](SECURITY.md) · [Deployment](DEPLOYMENT.md) · [Verification history](SECURITY_REVIEW.md)

[Open SecureVault](https://securevault-web-g6nt.onrender.com) · [API](https://securevault-api-du8a.onrender.com) · [Health](https://securevault-api-du8a.onrender.com/health) · [GitHub](https://github.com/Syedmuneer07/SecureVault)

This portfolio deployment uses Render Free. The first API request after inactivity can take longer. Use synthetic data for evaluation.

## Why build it?

A single account compromise or storage leak can expose a collection of personal documents and passwords. SecureVault gives authentication, encryption and storage distinct responsibilities. Firebase authenticates the account, the browser handles vault cryptography, and the API controls access to encrypted objects and metadata. Anyone controlling the delivered frontend or unlocked device can still access plaintext.

## Sign in

Choose **Continue with Google** on Login or Register, or use email and password. A new account sets a master password and generates a recovery key. A returning user must unlock the existing vault. Google cannot recover vault keys.

**Already have an email/password vault?** Sign in with your password first, unlock it and open **Settings → Account → Link Google**. Confirm your account password and choose a Google account you control. This adds a provider to the signed-in Firebase UID. Never create another vault to resolve a provider conflict.

Both sign-in methods use the same vault after linking. If you unexpectedly see setup for an existing account, stop and verify your original sign-in method. See [Google configuration](DEPLOYMENT.md#google-sign-in) and [security limits](SECURITY.md#google-sign-in-and-account-linking).

## Product

- **Documents** — upload PDFs and JPEGs, browse in list or grid view, search, categorize, rename, preview, download and delete. Up to 25 MiB per file and 1 GiB of reserved plus published ciphertext per account.
- **Bulk downloads** — select up to 20 documents totaling 100 MiB. The browser verifies, decrypts and packages entries in a ZIP worker, handles duplicate names and supports cancellation. The downloaded ZIP contains plaintext.
- **Important Links** — organize addresses, descriptions, notes and tags, and mark favourites. Saved destinations are opened only on user action.
- **Password Vault** — generate passwords, store login details, reveal individual secrets for 15 seconds and copy on demand. Clipboard history is outside the vault.
- **Workspace** — responsive navigation, dashboard, favourites, settings and theme preferences. Sensitive views are gated by authentication and vault state.

## System at a glance

```mermaid
flowchart LR
  UI["React + TypeScript / Vite"] -->|Password or Google popup| Auth[Firebase Auth]
  UI -->|ID token and encrypted envelopes| API[Express API]
  API -->|Verify token and revocation| Auth
  API -->|Mongoose transactions| DB[(MongoDB Atlas)]
  UI -->|Signed ciphertext PUT and GET| R2[(Private R2)]
  API -->|Verify and publish snapshot| R2
```

**Browser stack** — React, TypeScript, Vite, Web Crypto, hash-wasm, Web Workers and zxcvbn. **Server stack** — Node.js 24, Express, Zod, Firebase Admin, Mongoose and the AWS S3 SDK for R2. Vitest covers both projects.

### How data moves

1. Sign in with Firebase. First-time setup generates a random vault key and wraps it separately with an Argon2id-derived key and a recovery key. Save the recovery key securely outside the app.
2. Unlock locally. An active non-extractable vault key wraps purpose-bound content keys. AES-256-GCM protects document bytes, metadata and record fields. Credential passwords use a separate encrypted payload.
3. Reserve storage through the API. Upload ciphertext directly to a signed staging location. The server verifies size and digest, publishes a separate snapshot, reads it back and commits metadata and accounting together.
4. For retrieval, the API checks ownership and issues a temporary GET capability. The browser verifies and decrypts before preview or download. Vault lock invalidates session leases, stops pending work and disposes tracked resources. Lock events propagate between tabs.

See the [design and failure paths](ARCHITECTURE.md) and [visibility model](SECURITY.md).

## Run locally

Use Node.js 24 and npm with the two committed lockfiles. Use isolated development resources. Starting the API enables real cleanup jobs against its configured database and bucket.

```sh
git clone https://github.com/Syedmuneer07/SecureVault.git
cd SecureVault
npm --prefix apps/api ci --include=dev
npm --prefix apps/web ci --include=dev
```

Copy `apps/api/.env.example` to `apps/api/.env` and `apps/web/.env.example` to `apps/web/.env.local` only when the destination does not exist. Fill in the [configuration guide](DEPLOYMENT.md#configuration-reference). Development requires Firebase email/password authentication, the Google provider for popup testing, an Admin file outside source control, transaction-capable MongoDB and private R2 with CORS for the local UI origin. Keep server credentials out of the frontend directory.

Run in separate terminals from the repository root.

```sh
npm --prefix apps/api run dev
npm --prefix apps/web run dev
```

Open `http://localhost:5173`. Check `http://localhost:5000/health`. Use the exact configured port and origin. Register a disposable account and use synthetic files for evaluation.

### Scripts and checks

Run each command inside the indicated project. Cloud credentials are unnecessary for the ordinary tests. For an offline-service build check use the synthetic web example as the public configuration.

| Project | Scripts |
| --- | --- |
| Both | `npm ci --include=dev`, `npm run dev`, `npm test`, `npm run build`, `npm audit` |
| Web | `npm run preview`, `npm run lint`, focused `npm run test:<name>` for crypto, password, kdf, session, cancellation, clock, resources and preview |
| API | `npm start` after compilation, `npm run test:vault`. `npm run test:r2` writes and removes a real object. Use only with permission in an isolated bucket. |

### v1.1.1 · Security & Deployment Hardening

The [release candidate](RELEASE_NOTES_v1.1.1.md) updates Vite to 8.3.7 and adds 35 deployment regression cases. The local suites passed 322 frontend and 84 backend tests (406 total). The [release checklist](RELEASE_CHECKLIST.md) separates these results from live verification of the published v1.1.0 site.

The build checks hashed assets and worker discovery. After deployment, run both hosted checks against the intended release build. They compare the public shell and assets byte for byte, verify the Argon2 worker CSP and enforce a narrow public HTML cache exception. See the [deployment procedure](DEPLOYMENT.md#step-17f-approved-document-cache-exception).

### v1.1.0 verification

| Evidence | Result |
| --- | --- |
| Local automated tests | 287 frontend and 84 backend passed (371/371) |
| Local production builds | Web and API passed |
| Owner's manual checks | 25/25 local and 37/37 hosted |
| Owner's device coverage | Desktop, Android Chrome and iPhone Safari |

The owner reported frontend deployment from `262b3a8`. See the [release notes](RELEASE_NOTES_v1.1.0.md), [checklist](RELEASE_CHECKLIST.md) and [changelog](CHANGELOG.md).

## Repository map

```text
apps/web/          React pages, Components, contexts, crypto, workers and render-csp.txt
apps/api/          Express routes, validators, models, services and server
.github/workflows/ Credential-free checks for both projects
render.yaml        Render Static Site and Free API Blueprint
```

## Deployment and maintenance

The Render Static Site calls the Render Web Service at `https://securevault-api-du8a.onrender.com/api/v1`. The [runbook](DEPLOYMENT.md) covers production origins, headers, CORS and rollback. Independent audit, restore drills and monitoring remain open. Sleeping instances delay cleanup, and browser memory reclamation depends on the renderer. See [development status](DEVELOPMENT_STATUS.md).
