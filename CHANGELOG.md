# SecureVault changelog

## v1.1.0 — Unreleased

- Added a Google popup option to Login and Register alongside email and password.
- Added explicit Google linking in Settings after password confirmation, with session and UID checks.
- Added popup error guidance, shared request locking, regression tests and narrowly scoped Firebase popup CSP permissions.
- Kept the existing vault setup, master password, recovery and encrypted ownership formats. [Provider and hosting setup](DEPLOYMENT.md#google-sign-in) is required before rollout.

## v1.0.0 — Release preparation, 16 December 2026

First portfolio release candidate. The owner reports that the [Render deployment](DEPLOYMENT.md) is live. The owner confirmed the v1.0.0 tag.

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
