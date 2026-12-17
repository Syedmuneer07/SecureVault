# SecureVault security policy

The owner reports that the Render deployment is live and the exposed Atlas, R2 and Firebase Admin credentials were replaced and revoked. See the [release gate](DEPLOYMENT.md#release-gate) and [internal review](SECURITY_REVIEW.md). Independent security review remains pending.

## Report a suspected vulnerability

Use GitHub's private **Security → Report a vulnerability** option if enabled. Otherwise arrange a private channel with the maintainer through their published GitHub contact method. If neither is available, open a public issue requesting a private contact only. Do not post technical details publicly.

Include the affected version or commit, feature, observed impact, expected behavior and minimal steps using disposable synthetic data. Redact tokens, signed URLs, identifiers, credentials, personal files and decrypted content. Do not access another user's resources, disrupt shared services or test a hosted installation without permission. This repository makes no bounty or response-time commitment.

## What the design protects

The design limits disclosure of vault contents after storage exposure and separates account authentication from decryption. It also addresses stale browser operations, cross-account access, tampering, replay of staging capabilities and partial publication. An account takeover can still enable deletion or replacement of stored data. Strong authentication, monitoring and recoverable backups remain essential.

| Boundary | Protection and residual information |
| --- | --- |
| Firebase | Authenticates password and Google sign-ins. Linking requires account password reauthentication and targets the active UID. The app does not retain Google OAuth access tokens. The browser SDK may persist sign-in state. A vault lock does not sign out Firebase. |
| API and Atlas | Verify token revocation, active account, vault state, ownership, size and schema. Store profile information, UID, record kinds, IDs, revisions, slots, timestamps, usage, cryptographic parameters, ciphertext and wrapped keys. Counts and activity remain observable. |
| R2 | Stores encrypted bytes under opaque keys. Object lengths, timing and transfer metadata remain observable. Private signed URLs grant temporary access to a specific operation and key. Anyone holding one may reuse it until expiry. |
| Browser | Holds plaintext while unlocked. Web Crypto, authenticated contexts, session cancellation and resource disposal reduce exposure. A malicious build, script, extension, compromised device or active debug session can still observe secrets. |

## Encryption and recovery

Use a long unique vault master password distinct from the Firebase password. A worker derives a wrapping key with Argon2id. A separate high-entropy recovery key wraps the same vault key. Active keys are non-extractable. AES-256-GCM protects payloads and binds them to purpose and identity. Revisions protect record updates. Replaying previously valid storage snapshots is a separate risk. The digest on a file is a transfer check. Only authenticated decryption establishes content validity for the browser.

Store the recovery key separately in a trusted offline location. Losing both unlock methods can make data unrecoverable. Resetting Firebase authentication or rotating a database password does not re-encrypt the vault. Suspected vault secret compromise requires an assessed migration and re-encryption plan. No automatic master-password or recovery-key replacement is provided.

## Google sign-in and account linking

Firebase authenticates the account. The API verifies Firebase ID tokens and scopes data to the UID. SecureVault never merges records by email. A Google sign-in supplies no vault key. New users create a separate master password and recovery key. Returning users unlock locally with their master password or recovery key.

To add Google to a password account, unlock the original vault and confirm the account password in Settings. The app permits one link attempt within two minutes, checks the active user and session generation and checks the returned UID. These client checks cannot undo a provider operation already accepted by Firebase. If linking is interrupted, verify the connected methods before retrying. Only link an account you control.

Firebase can resolve trusted provider identities without returning an account conflict. An email match alone cannot establish vault ownership. If an existing account unexpectedly reaches setup, stop and check the original UID with the operator. Never copy encrypted records between UIDs as a workaround.

The app requests no Gmail or Drive scopes and does not store Google OAuth access tokens. Firebase can persist its own session. Signing out of SecureVault does not clear the browser's Google session. The popup depends on Google's script and the project auth iframe. Browser restrictions, blocked popups or network interruptions may prevent login. A compromised script or device could access an unlocked vault. These controls have not received independent security certification.

## Local handling

- Lock and logout invalidate pending operations. BroadcastChannel and transient storage events provide best-effort cross-tab locking. Theme and logout flags are operational state. The application does not intentionally persist decrypted records in browser storage.
- Clear clipboard history manually where appropriate. Autorollback of a clipboard copy cannot be guaranteed. Password masking and reveal timers cannot prevent screen capture.
- Preview URLs are revoked on disposal. Workers and managed buffers are released on invalidation. JavaScript garbage collection, immutable strings, native PDF memory, swap and OS copies prevent a guarantee of erasure. A file signature is no assurance that a document is safe.
- Downloaded PDFs, images and ZIP files contain plaintext. Closing the vault cannot recall them. External links can disclose the destination to the browser and destination host.
- The browser CSP forbids arbitrary scripts. Only the Argon2 worker receives WebAssembly compilation permission. The browser must trust the HTML, JavaScript and hosting supply chain. Keep source and provider accounts protected with MFA.

## Maintenance and release

Use the reviewed lockfile with Vite 8.3.7 or a compatible patched version. The development server must stay off untrusted networks. Validate the Argon2 worker response separately from document CSP. Only the worker may compile WebAssembly under its scoped policy.

Treat the [release fingerprint](DEPLOYMENT.md#step-17f-approved-document-cache-exception) as evidence of file equality. It is unsigned. Record it with the reviewed revision outside the deployment and protect both build and receipt. A compromised builder can replace both. Never generate the reference from downloaded production files. The five-minute CDN allowance covers only the enumerated public HTML shells and can delay a security update. It never applies to the API, authenticated metadata, decrypted data or private storage.

Keep the Render Static Site separate from the Web Service. Never share a backend environment group with the static build. Use the exact site origin in API and R2 CORS and its hostname in Firebase. Keep automatic deployments and Blueprint auto-sync off pending review. The HTML policy is mirrored inside the web build root to cover fallback URLs. Validate the served policy and worker-specific headers after deployment.

Review lockfile changes, run clean installs, tests, builds and npm audits in both project roots and assess advisory reachability. A clean audit is a snapshot. Review dependency updates before merging. Keep CI read-only and protect the production branch. Do not expose production secrets to pull requests, Vite, build logs or diagnostic artifacts.

Repeat hosted checks after changes to authentication, proxy trust, rate limits or allowed origins. Exercise backup restoration and cleanup, monitor service failures and repeat mobile and accessibility checks. Obtain independent review before trusting the service with sensitive data.
