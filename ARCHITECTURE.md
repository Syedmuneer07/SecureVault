# SecureVault architecture

[Overview](README.md) · [HTTP contract](API.md) · [Threat model](SECURITY.md)

## Components and boundaries

```mermaid
flowchart TB
  subgraph Browser
    Routes["App, route guards and lazy pages"] --> Auth["AuthContext and authSession"]
    Routes --> Vault["VaultContext and session leases"]
    Vault --> Manager["SensitiveResourceManager"]
    Vault --> KDF["Argon2id worker"]
    Routes --> Services["Document and record services"]
    Services --> Crypto["Web Crypto"]
    Services --> ZIP["ZIP worker"]
  end
  Auth -->|Password or Google sign-in| Firebase["Firebase Auth"]
  Firebase <-->|Popup| Google["Google identity provider"]
  Services --> API["Express API"]
  Auth -->|Firebase ID token| API
  API --> Admin["Firebase Admin"]
  Admin --> Firebase
  API --> Mongo[("Atlas")]
  API --> R2[("Private R2")]
  Services -->|Signed transfers| R2
```

The Render Static Site serves a static Vite build from apps/web. A separate Render Free Web Service runs the Node API and in-process cleanup loop from apps/api. Static delivery continues while the API sleeps. The browser uses the API's full HTTPS origin for cross-origin requests. GitHub hosts source and runs checks without a deployment job. The browser is trusted with plaintext. The API is trusted for authorization, key-envelope availability, quotas and record selection. Firebase authenticates identities. Atlas and R2 hold encrypted payloads and observable metadata.

## Static release verification

The release build fingerprints the public HTML, hashed assets and two public SVGs. The receipt lives outside the published directory. Verification compares responses from fixed public routes with that trusted local build and checks the document and worker policies separately. A matching digest covers those files only. It does not establish source provenance, verify the API or authenticate the build system.

## Authentication and vault ownership

Both providers feed one Firebase ID-token observer. The API synchronizes the authenticated UID before the app checks vault status. An uninitialized vault enters setup and generates recovery material. An initialized vault enters the unlock guard. A synchronization or status error blocks access and cannot initialize a replacement vault.

Settings reauthenticates the signed-in password user and links Google to that Firebase user through a popup. The app checks session generation and UID continuity. Linking does not write vault configuration or rewrap keys. See [security limits](SECURITY.md#google-sign-in-and-account-linking).

## Browser lifecycle

- `App.tsx` routes login and registration, then applies ProtectedRoute, setup and unlock guards. AppShell hosts the dashboard, Documents, Records, favourites and settings. The theme provider stores a preference independently of sensitive views.
- AuthContext observes Firebase ID-token changes and syncs a public profile. The request helper captures the user and authentication generation and checks again after token retrieval, fetch and JSON parsing. Replacement of the user object invalidates the old generation, including same-UID re-login. Logout blocks restoration first. A failed sign-out leaves a retry state.
- VaultContext fetches the encrypted configuration for the current user. It checks operation generation, auth identity, cancellation, clock and tab visibility before installing the key. A lease resolves the active key only while its session is current. Pages bind ongoing work to that lease.
- Hidden tabs, five minutes of inactivity, a 30-minute maximum session, clock anomalies or manual lock invalidate local resources. Lock-only messages use BroadcastChannel plus transient storage events with UID, time and duplicate checks. Delivery between tabs is best effort.

## Key hierarchy

1. Setup generates a random 256-bit vault key. A dedicated worker derives a wrapping key from the master password using Argon2id with a fresh 16-byte salt, 65,536 KiB memory, three iterations, one lane and 32-byte output. The client and API pin the version and parameters.
2. Password and random 32-byte recovery keys wrap the same temporary vault key independently. The authenticated contexts distinguish owner and purpose. Only the salt, parameters and wrapped envelopes go to MongoDB. Atomic initialization requires a synchronized active profile with no previous configuration.
3. Either unlock method produces a non-extractable AES-GCM vault key for wrapping and unwrapping. Recovery restores access with the existing key. It does not reset a password. Temporary buffers are cleared where possible.
4. Content encryption uses AES-256-GCM with fresh 12-byte IVs and 16-byte tags. File data and metadata have separate wrapped keys. Renaming replaces encrypted metadata without rewriting file bytes. Records bind the owner, kind, server ID, target revision and purpose. Credentials have separate data and secret payloads with distinct IVs. Link and credential fields never form server search indexes.

## Document publication

```mermaid
sequenceDiagram
  participant B as Browser
  participant A as API
  participant M as Atlas
  participant S as R2
  B->>A: Reserve plaintext size
  A->>M: Reserve bytes and insert pending upload
  A-->>B: ID and signed staging PUT
  B->>B: Encrypt and hash ciphertext
  B->>S: PUT staging ciphertext
  B->>A: Complete with envelope and digest
  A->>M: Claim attempt and register candidate
  A->>S: Read staged bytes
  A->>A: Check size, type and digest
  A->>S: Write snapshot to distinct final key and read back
  A->>M: Consume lease and candidate, publish and transfer quota
  A->>S: Best-effort staging deletion
  A-->>B: Published ID
  B->>A: Request owned document and download capability
  B->>S: GET ciphertext
  B->>B: Verify digest and authenticate decryption
```

The server hashes a snapshot and writes those bytes. A later staging PUT cannot retarget publication. The digest protects transfer consistency with the submitted envelope. The client verifies the authenticated ciphertext. Size includes the GCM tag. Client-provided MIME or signature checks cannot certify a PDF as safe.

## Persistence

```mermaid
erDiagram
  USER ||--o{ UPLOAD : reserves
  USER ||--o{ DOCUMENT : owns
  USER ||--o{ CANDIDATE : tracks
  USER ||--o{ RECORD : owns
  USER {
    string firebaseUid UK
    boolean vaultInitialized
    object vaultConfig
    number documentBytes
    number reservedBytes
  }
  UPLOAD {
    string id UK
    string owner
    string objectKey UK
    date expiresAt
    date leaseUntil
    string attempt
  }
  DOCUMENT {
    string id UK
    string owner
    string objectKey UK
    string status
    object envelope
  }
  CANDIDATE {
    string owner
    string objectKey UK
    date cleanupAt
    boolean cleaning
  }
  RECORD {
    string id UK
    string owner
    string kind
    number slot
    number revision
    date expiresAt
    object envelope
  }
```

Relationships are logical UID references. The profile embeds vault configuration. Upload and document IDs carry across successful publication. Candidate keys identify provisional final writes. Records have a compound unique owner/kind/slot index. Draft revision zero reserves a slot for ten minutes. A successful conditional update increments revision and removes expiry. TTL handles abandoned drafts. A full account also reclaims its expired drafts before retrying. Each kind has 1,000 slots.

## Concurrency and recovery

- A conditional account write serializes reservations and checks used plus pending bytes against 1 GiB. At most 50 outstanding sessions per owner and four concurrent finalizations per process are allowed. Uploads expire in 15 minutes. Finalization claims a four-minute lease.
- Publication consumes the exact unexpired attempt and a candidate unclaimed by cleanup inside a majority transaction. Matching repeats compare digest, IV and wrapped file key. A conflicting attempt can get 409. On uncertain commit the service leaves object reconciliation to cleanup.
- Cancellation releases the reservation once. Deletion marks the document deleting before removing its object. A retry can finish database removal and release accounting. The cleaner claims eligible candidates before checking references. Published objects are skipped. See [operations](DEPLOYMENT.md#operations-and-rollback) for scheduling and suspension.
- Single downloads recheck metadata around transfer. Preview creation snapshots bytes into a Blob and clears buffers. Closing disposes the URL. Download URLs have a delayed release and session invalidation disposes tracked resources earlier.
- Bulk ZIP validates the selection, checks each current document, downloads and authenticates one file at a time and transfers plaintext buffers to a dedicated worker. Stored entries use collision-safe names. Final size and session checks precede download. Invalidation terminates the worker and prevents a pending download. Completed downloads remain outside app control.
