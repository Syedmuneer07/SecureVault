# SecureVault v1.1.1 — Security & Deployment Hardening

This maintenance release adds checks that catch deployment errors before they interrupt vault setup or unlocking. Existing vaults require no migration. Authentication, Firebase UID ownership, encryption, recovery keys and API v1 remain unchanged.

## What changed

- A production header mismatch previously blocked WebAssembly in the Argon2 worker. The owner corrected the Render rule. Automated checks now discover the hashed worker and verify its response policy separately from the document CSP.
- Vite 8.3.7 addresses [CVE-2026-140097](https://github.com/advisories/GHSA-p4f5-76q4-ffq7) in the development server.
- Hosted checks verify security headers, immutable hashed assets and release bytes against a local SHA-256 fingerprint. Public SVGs use consistent LF line endings across checkouts.
- The preferred HTML policy remains `no-cache`. An approved exception permits five minutes of shared caching on 12 verified public SPA routes with zero browser freshness. Private data is excluded.

## Verification

The candidate passed 406 automated tests (322 frontend and 84 backend), including 35 additional deployment cases. Both production builds passed. Frontend full, frontend runtime and backend dependency audits reported zero known vulnerabilities at check time.

## Deployment and limitations

Operators must run both [hosted verification commands](https://github.com/Syedmuneer07/SecureVault/blob/v1.1.1/DEPLOYMENT.md#step-17f-approved-document-cache-exception) against the intended build after deployment. A CDN edge can temporarily serve older HTML. The fingerprint depends on a trusted build and does not certify application security. Independent review, restore drills and monitoring remain open.

[Open SecureVault](https://securevault-web-g6nt.onrender.com) · [Compare changes](https://github.com/Syedmuneer07/SecureVault/compare/v1.1.0...v1.1.1)
