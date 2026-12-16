# SecureVault v1.0.0 release checklist

Step 15C.3 closed on 16 December 2026. The following evidence covers the portfolio deployment and local checkout.

## Local closure checks

- [x] Frontend passed 268/268 tests across 21 files.
- [x] API passed 84/84 tests across 7 files. The total is 352/352, up from the earlier 268 + 68 baseline.
- [x] Frontend production build passed with SECUREVAULT_RELEASE=1 and the [production API URL](DEPLOYMENT.md#release-gate). Vite warned about the lazy password strength bundle (1,707.35 kB minified).
- [x] API TypeScript build and production environment validation passed. No live database or storage operations were required for this check.
- [x] Checked Git ignore rules for private environment and service-account files. A local pattern and configured-secret scan found no matches in the visible working files, reachable Git history or production bundles. This cannot exclude unknown secrets or external disclosures.
- [x] Checked relative Markdown links and release documentation for consistency.

## Hosted checks reported by the project owner

- [x] 54/54 manual checks passed on Render. These are separate from the local automated tests.
- [x] Verified authentication, encryption, recovery unlock, sessions, two-account isolation and desktop and mobile layouts.
- [x] Verified documents, bulk ZIP downloads, Password Vault and Important Links.
- [x] Confirmed HTTP 200 from [API health](https://securevault-api-du8a.onrender.com/health), 29 header rules, Firebase authorized domain and production R2 CORS.
- [x] Rotated exposed Atlas, R2 and Firebase Admin credentials and revoked previous credentials.
- [x] Removed test accounts and dummy records.

## Before publishing the tag

- [ ] Review the exact staged files and ensure the intended release commit corresponds to the verified frontend and API revisions. Recheck any runtime differences.
- [ ] Confirm the tag is unused locally and upstream. Create and review the annotated tag manually.

## Ongoing maintenance

- [ ] Commission an independent security audit covering browser cryptography, authorization, recovery and infrastructure. Retest findings.
- [ ] Restore coordinated Atlas and R2 backups in isolation. Confirm encrypted records, key envelopes and object versions match. Test recovery with synthetic data and record recovery time and data loss.
- [ ] Establish uptime, error, quota and cleanup backlog monitoring with alerts. Exclude tokens, signed URLs, credentials and plaintext from telemetry.
- [ ] Track Render Free cold starts and delayed cleanup while the API sleeps. Verify catch-up after wake. Use always-on hosting if cleanup deadlines become necessary.
- [ ] Profile repeated previews on representative devices. Revoking object URLs and releasing application buffers cannot force immediate native browser or PDF renderer memory reclamation.
- [ ] Review dependency advisories, access logs and credential lifetimes regularly. Repeat [deployment checks](DEPLOYMENT.md) after configuration changes.
