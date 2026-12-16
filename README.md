# SecureVault

**A client-encrypted vault for documents, credentials and important links.** SecureVault separates account sign-in from vault unlock. Users can organize private records and download documents together without sending the vault master password or decrypted files to the application API.

[Architecture](ARCHITECTURE.md) · [HTTP API](API.md) · [Security](SECURITY.md) · [Deployment](DEPLOYMENT.md) · [Verification history](SECURITY_REVIEW.md)

## Why build it?

A single account compromise or storage leak can expose a collection of personal documents and passwords. SecureVault gives authentication, encryption and storage distinct responsibilities. Firebase authenticates the account, the browser handles vault cryptography, and the API controls access to encrypted objects and metadata. Anyone controlling the delivered frontend or unlocked device can still access plaintext.

## Product

- **Documents** — upload PDFs and JPEGs, browse in list or grid view, search, categorize, rename, preview, download and delete. Up to 25 MiB per file and 1 GiB of reserved plus published ciphertext per account.
- **Bulk downloads** — select up to 20 documents totaling 100 MiB. The browser verifies, decrypts and packages entries in a ZIP worker, handles duplicate names and supports cancellation. The downloaded ZIP contains plaintext.
- **Important Links** — organize addresses, descriptions, notes and tags, and mark favourites. Saved destinations are opened only on user action.
- **Password Vault** — generate passwords, store login details, reveal individual secrets for 15 seconds and copy on demand. Clipboard history is outside the vault.
- **Workspace** — responsive navigation, dashboard, favourites, settings and theme preferences. Sensitive views are gated by authentication and vault state.

## System at a glance

```mermaid
flowchart LR
  UI["React + TypeScript / Vite"] -->|Email and password| Auth[Firebase Auth]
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
npm --prefix apps/api ci --include=dev
npm --prefix apps/web ci --include=dev
```

Copy `apps/api/.env.example` to `apps/api/.env` and `apps/web/.env.example` to `apps/web/.env.local` only when the destination does not exist. Fill in the [configuration guide](DEPLOYMENT.md#configuration-reference). Development requires Firebase email/password authentication, an Admin file outside source control, transaction-capable MongoDB and private R2 with CORS for the local UI origin. Keep server credentials out of the frontend directory.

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

### Verification snapshot · 16 December 2026

| Project | Local automated tests | Build | npm audit |
| --- | ---: | --- | --- |
| Web | 268 passed | Passed | 0 reported |
| API | 68 passed | Passed | 0 reported |

**336 tests passed.** Prior evidence includes 71 user-reported module and UI checks and the Step 15A.1 disposable-service run. These are historical results, separate from automated CI. Route splitting and deferred password scoring reduced initial JS. The current entry is 404.77 kB (125.66 kB gzip). The lazy strength estimator remains large at 1,707.35 kB. See [development status](DEVELOPMENT_STATUS.md).

## Repository map

```text
apps/web/          React pages, Components, contexts, crypto, workers and render-csp.txt
apps/api/          Express routes, validators, models, services and server
.github/workflows/ Credential-free checks for both projects
render.yaml        Render Static Site and Free API Blueprint
```

## Deployment and roadmap

The portfolio targets a free Render Static Site and a separate Render Free Web Service backed by existing Firebase, Atlas and private R2 resources. Both services have automatic deploys off. The API can sleep after 15 minutes of inactivity, delaying the first request and cleanup. Follow [DEPLOYMENT.md](DEPLOYMENT.md) before connecting GitHub. No public deployment is claimed. The workflow runs checks only.

**Release remains blocked** by an exposed MongoDB credential awaiting rotation and pending hosting validation. Next priorities include production-origin smoke tests, shared rate limiting before horizontal scaling, backup restore drills, mobile and accessibility validation, real PDF memory profiling and independent security review. Browser memory cannot be guaranteed erased. Loss of both unlock methods may permanently prevent recovery.
