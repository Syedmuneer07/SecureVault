import {
    describe,
    it,
    expect,
    beforeEach,
} from "vitest";

import {
    createVaultSession,
    invalidateVaultSession,
    createVaultSessionLease,
    VaultSessionExpiredError,
} from "./vaultSession";

import type {
    VaultSession,
} from "./vaultSession";

describe("SecureVault session leases", () => {
    const UID = "securevault-test-user";

    let session: VaultSession;

    let activeSession: VaultSession | null;

    let activeKey: CryptoKey | null;

    const acquireLease = () => {
        const expectedSession = session;

        return createVaultSessionLease({
            session: expectedSession,

            validateSession: () =>
                activeSession?.id === expectedSession.id &&
                activeSession?.uid === expectedSession.uid &&
                activeSession?.generation ===
                    expectedSession.generation,

            resolveKey: () => activeKey,
        });
    };

    beforeEach(async () => {
        session = createVaultSession(UID, 1);

        activeSession = session;

        activeKey = await crypto.subtle.generateKey(
            {
                name: "AES-GCM",
                length: 256,
            },
            false,
            ["wrapKey", "unwrapKey"]
        );
    });

    it("creates a valid session", () => {
        expect(session.uid).toBe(UID);

        expect(session.generation).toBe(1);

        expect(session.id).toBeTruthy();

        expect(
            session.controller.signal.aborted
        ).toBe(false);
    });

    it("generates unique session IDs", () => {
        const anotherSession =
            createVaultSession(UID, 1);

        expect(anotherSession.id).not.toBe(
            session.id
        );
    });

    it("rejects an empty user ID", () => {
        expect(() =>
            createVaultSession("", 1)
        ).toThrow();
    });

    it("rejects an invalid generation", () => {
        expect(() =>
            createVaultSession(UID, -1)
        ).toThrow();
    });

    it("creates a valid session lease", () => {
        const lease = acquireLease();

        expect(lease.isValid()).toBe(true);

        expect(lease.sessionId).toBe(session.id);

        expect(lease.uid).toBe(UID);
    });

    it("returns the active key", () => {
        const lease = acquireLease();

        expect(lease.getKey()).toBe(activeKey);
    });

    it("invalidates leases when the session ends", () => {
        const lease = acquireLease();

        invalidateVaultSession(session);

        expect(lease.isValid()).toBe(false);

        expect(lease.signal.aborted).toBe(true);
    });

    it("rejects key access after invalidation", () => {
        const lease = acquireLease();

        invalidateVaultSession(session);

        expect(() =>
            lease.getKey()
        ).toThrow(VaultSessionExpiredError);
    });

    it("rejects access when the active key is removed", () => {
        const lease = acquireLease();

        activeKey = null;

        expect(lease.isValid()).toBe(false);

        expect(() =>
            lease.assertValid()
        ).toThrow(VaultSessionExpiredError);
    });

    it("rejects a replaced session", () => {
        const lease = acquireLease();

        activeSession = createVaultSession(
            UID,
            2
        );

        expect(lease.isValid()).toBe(false);
    });

    it("rejects a different user session", () => {
        const lease = acquireLease();

        activeSession = createVaultSession(
            "another-user",
            2
        );

        expect(lease.isValid()).toBe(false);
    });

    it("invalidates multiple leases together", () => {
        const firstLease = acquireLease();

        const secondLease = acquireLease();

        invalidateVaultSession(session);

        expect(firstLease.isValid()).toBe(false);

        expect(secondLease.isValid()).toBe(false);
    });

    it("does not restore old leases after unlocking again", () => {
        const oldLease = acquireLease();

        invalidateVaultSession(session);

        session = createVaultSession(UID, 2);

        activeSession = session;

        const newLease = acquireLease();

        expect(oldLease.isValid()).toBe(false);

        expect(newLease.isValid()).toBe(true);
    });

    it("notifies operations when a session is invalidated", () => {
        const lease = acquireLease();

        let cancelled = false;

        lease.signal.addEventListener(
            "abort",
            () => {
                cancelled = true;
            },
            { once: true }
        );

        invalidateVaultSession(session);

        expect(cancelled).toBe(true);
    });

    it("prevents accidental lease property modification", () => {
        const lease = acquireLease();

        expect(Object.isFrozen(lease)).toBe(true);
    });

    it("allows repeated invalidation safely", () => {
        invalidateVaultSession(session);

        expect(() =>
            invalidateVaultSession(session)
        ).not.toThrow();
    });
});