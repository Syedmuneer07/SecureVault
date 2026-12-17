# SecureVault v1.1.1 release checklist

## Step 17G · 17 December 2026

- [x] Confirmed v1.0.0 and v1.1.0 tags remain intact. Aligned both packages and lockfiles to 1.1.1.
- [x] Reviewed the SVG-only LF rule, build checker, policy helpers, hosted verifier and both deployment test files. Include all five apps/web/scripts files and .gitattributes in the reviewed commit.
- [x] Clean installs, 322 web and 84 API tests, both production builds, configuration validation, local worker checks and three npm audits passed. See [run details](DEVELOPMENT_STATUS.md) for a transient test failure and rerun.
- [x] Matched the workspace and clean Windows build fingerprints. Verified ignore rules, scanned release files and history, checked links and whitespace.
- [x] Rechecked the published v1.1.0 reference. Candidate hosted checks correctly failed before deployment.

### Approval and publication gates

- [ ] Obtain approval. Review all intended files, including untracked files. Confirm v1.1.1 is unused upstream. Keep existing tags.
- [ ] After approval, verify the exact committed revision in a clean Linux environment with Node 24, including both suites, release builds and fingerprint comparison. Investigate any mismatch before deploying.
- [ ] Preserve the known-good deployment, settings and trusted v1.1.0 reference. Deploy the compatible API first, verify health and CORS, then deploy the static site at the same approved revision.
- [ ] Run both [hosted checks](DEPLOYMENT.md#step-17f-approved-document-cache-exception) from independent locations using the trusted candidate build. Require all 12 documents, every hashed asset, both SVGs and correct worker headers.
- [ ] Use disposable accounts to test email/password and Google sign-in, linking and UID continuity, setup, incorrect and correct unlock, recovery, cross-tab lock, logout and account isolation. Check document upload, preview, download, ZIP extraction, records, mobile layouts and deep links. Remove only test fixtures.
- [ ] Record results. On failure, follow the [rollback procedure](DEPLOYMENT.md#operations-and-rollback). With publication approval, tag only the verified commit and publish the [release notes](RELEASE_NOTES_v1.1.1.md).

## Historical v1.1.0 results

## Step 16H · 16 December 2026

### Independently executed local checks

- [x] Confirmed main at `262b3a8` includes the complete feature branch. The v1.0.0 tag remains at `200d0a9`.
- [x] Aligned both manifests and root lockfile metadata to 1.1.0. API v1 and encryption versions remain unchanged.
- [x] Passed 287/287 web tests and 84/84 API tests, 371/371 total.
- [x] Passed web release build, API build and API production configuration validation.
- [x] Both npm audits reported zero known vulnerabilities at check time.
- [x] Verified 11 matching document CSP rules, the built HTML fallback, relative documentation links and Git whitespace.
- [x] Scanned tracked and non-ignored working files, locally reachable history and both build outputs. No configured secret or pattern matches were found. Ignored private files and external disclosures are outside this result.

### Owner-confirmed manual checks

- [x] 25/25 local and 37/37 hosted checks passed. The owner reported frontend deployment from `262b3a8`, Firebase Google enabled and all 11 Render document CSP rules updated.
- [x] Google login and registration, master password setup, recovery key generation, returning unlock, wrong password rejection and recovery unlock.
- [x] Password login, explicit provider linking, original UID and documents, links and credentials preserved, both methods working and verified/unverified email collisions handled.
- [x] Popup cancellation and blocking, network retry, logout, account switching, cross-tab locking and two-account isolation.
- [x] Desktop, Android Chrome and iPhone Safari authentication, document upload, preview and bulk ZIP download. No unexpected CSP or CORS violations. Disposable resources removed.

The hosted results cover the reported deployment. The local release metadata update changes the displayed package version on the next build. No independent provider audit was performed.

## Historical v1.0.0 results

Step 15C.3 closed on 16 December 2026. The following evidence covers the portfolio deployment and local checkout.

### Local closure checks

- [x] Frontend passed 268/268 tests across 21 files.
- [x] API passed 84/84 tests across 7 files. The total is 352/352, up from the earlier 268 + 68 baseline.
- [x] Frontend production build passed with SECUREVAULT_RELEASE=1 and the [production API URL](DEPLOYMENT.md#release-gate). Vite warned about the lazy password strength bundle (1,707.35 kB minified).
- [x] API TypeScript build and production environment validation passed. No live database or storage operations were required for this check.
- [x] Checked Git ignore rules for private environment and service-account files. A local pattern and configured-secret scan found no matches in the visible working files, reachable Git history or production bundles. This cannot exclude unknown secrets or external disclosures.
- [x] Checked relative Markdown links and release documentation for consistency.

### Hosted checks reported by the project owner

- [x] 54/54 manual checks passed on Render. These are separate from the local automated tests.
- [x] Verified authentication, encryption, recovery unlock, sessions, two-account isolation and desktop and mobile layouts.
- [x] Verified documents, bulk ZIP downloads, Password Vault and Important Links.
- [x] Confirmed HTTP 200 from [API health](https://securevault-api-du8a.onrender.com/health), 29 header rules, Firebase authorized domain and production R2 CORS.
- [x] Rotated exposed Atlas, R2 and Firebase Admin credentials and revoked previous credentials.
- [x] Removed test accounts and dummy records.

## Ongoing maintenance

- [ ] Commission an independent security audit covering browser cryptography, authorization, recovery and infrastructure. Retest findings.
- [ ] Restore coordinated Atlas and R2 backups in isolation. Confirm encrypted records, key envelopes and object versions match. Test recovery with synthetic data and record recovery time and data loss.
- [ ] Establish uptime, error, quota and cleanup backlog monitoring with alerts. Exclude tokens, signed URLs, credentials and plaintext from telemetry.
- [ ] Track Render Free cold starts and delayed cleanup while the API sleeps. Verify catch-up after wake. Use always-on hosting if cleanup deadlines become necessary.
- [ ] Profile repeated previews on representative devices. Revoking object URLs and releasing application buffers cannot force immediate native browser or PDF renderer memory reclamation.
- [ ] Review dependency advisories, access logs and credential lifetimes regularly. Repeat [deployment checks](DEPLOYMENT.md) after configuration changes.
