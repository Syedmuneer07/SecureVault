# SecureVault v1.1.0 — Google Sign-In

You can now choose **Continue with Google** on Login and Register. Email and password remain available. New users create a separate master password and recovery key. Returning users still unlock their vault with their master password or recovery key.

## Connect an existing vault

1. Sign in with your existing email and password and unlock the vault.
2. Open **Settings → Account → Link Google**.
3. Confirm your account password and select a Google account you control.
4. Sign out, return with Google and confirm your existing records are available.

Linking uses your original Firebase UID. SecureVault never merges vaults by email. If an existing account unexpectedly shows setup, stop and verify your original sign-in method before continuing.

## Security and compatibility

- Google credentials never serve as vault keys. SecureVault does not store Google OAuth access tokens or request Gmail or Drive permissions.
- Shared loading states prevent duplicate submissions. The interface handles blocked or cancelled popups, account conflicts and connection failures.
- Existing vault encryption, recovery formats and API v1 remain unchanged. No vault migration is required.
- Self-hosters should review the [Firebase and Render instructions](https://github.com/Syedmuneer07/SecureVault/blob/v1.1.0/DEPLOYMENT.md#google-sign-in) before upgrading.

## Verification

Local release checks passed all 371 automated tests (287 frontend and 84 backend) and both production builds. Both npm audits reported zero known vulnerabilities at check time.

The project owner reported 25/25 local and 37/37 hosted manual checks passed, including UID preservation, existing vault contents, provider collisions, account isolation, recovery and authentication on desktop, Android Chrome and iPhone Safari.

## Known limitations

Browser privacy settings and popup blocking can interrupt sign-in. Render Free cold starts can delay the first request and background cleanup. Independent security review, restore drills and monitoring remain open.

[Open SecureVault](https://securevault-web-g6nt.onrender.com) · [Compare changes](https://github.com/Syedmuneer07/SecureVault/compare/v1.0.0...v1.1.0)
