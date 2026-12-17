# SecureVault changelog

## v1.1.1 — Security & Deployment Hardening · Pending publication

- Documented the production fix for a document CSP that blocked WebAssembly in the Argon2 worker. Automated checks now detect overlapping policies, missing workers and incorrect MIME types.
- Updated Vite from 8.3.6 to 8.3.7 for CVE-2026-140097 and added a development-only YAML parser for the Render Blueprint.
- Added 35 regression cases for deployment rules, security headers, immutable assets and release freshness. Hosted checks accept the stronger Render HSTS and a five-minute shared cache only on verified public HTML.
- Added SHA-256 release fingerprints and byte comparisons. Enforced LF for public SVGs so Windows and Linux checkouts use consistent source bytes.
- Kept API v1, vault encryption, KDF parameters, recovery formats, authentication, ownership and database schemas unchanged. See the [release notes](RELEASE_NOTES_v1.1.1.md).

## v1.1.0 — Google Sign-In · 16 December 2026

- Added a Google popup option to Login and Register alongside email and password.
- Added explicit Google linking in Settings after password confirmation, with session and UID checks.
- Added popup error guidance, shared request locking, regression tests and narrowly scoped Firebase popup CSP permissions.
- Kept the existing vault setup, master password, recovery and encrypted ownership formats.
- Updated the [Firebase and Render configuration](DEPLOYMENT.md#google-sign-in) and aligned both application package versions to 1.1.0. API routes remain under /api/v1.
- Verified 371 automated tests and both builds locally. The owner confirmed 25 local and 37 hosted manual checks passed.

## v1.0.0 — 16 December 2026

First portfolio release. The owner reports that the [Render deployment](DEPLOYMENT.md) is live. The owner confirmed the v1.0.0 tag.

### Vault and recovery

- Authenticate with Firebase and unlock the vault separately with a master password or recovery key.
- Encrypt documents, passwords and important links in the browser. Organize favourites, preview documents and download selected files as a ZIP.
- Lock across tabs and cancel sensitive work on lock or logout.

### API and hosting

- Enforce account ownership, quota reservations and upload finalization through the Express API and MongoDB Atlas.
- Transfer encrypted files directly to private R2 with time-limited signed URLs.
- Serve the React app and Node API separately on Render Free with production origin validation and a health endpoint.

### Verification

Local runs passed 268 web and 84 API tests and both production builds. The owner reported 54/54 hosted checks and confirmed replacement and revocation of exposed infrastructure credentials. See the [release checklist](RELEASE_CHECKLIST.md) for evidence boundaries and operational limits.
