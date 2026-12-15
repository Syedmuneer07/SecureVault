import {
  describe,
  it,
  expect,
} from "vitest";

import {
  captureClock,
  isValidClockSnapshot,
  getElapsedTime,
  inspectClock,
} from "./sessionClock";

import type {
  ClockSnapshot,
} from "./sessionClock";

import {
  createVaultSession,
  createVaultSessionLease,
  invalidateVaultSession,
} from "./vaultSession";

describe("SecureVault session clock", () => {
  const POLICY = {
    maxCheckGapMs: 15000,

    maxDriftMs: 5000,
  };

  const BASE: ClockSnapshot = {
    wallTime: 1700000000000,

    monotonicTime: 1000,
  };

  const advanceClock = (
    wallElapsed: number,
    monotonicElapsed: number
  ): ClockSnapshot => ({
    wallTime:
      BASE.wallTime + wallElapsed,

    monotonicTime:
      BASE.monotonicTime +
      monotonicElapsed,
  });

  it("captures both clock measurements", () => {
    const snapshot = captureClock();

    expect(
      Number.isFinite(snapshot.wallTime)
    ).toBe(true);

    expect(
      Number.isFinite(snapshot.monotonicTime)
    ).toBe(true);
  });

  it("creates an immutable clock snapshot", () => {
    expect(
      Object.isFrozen(captureClock())
    ).toBe(true);
  });

  it("accepts valid clock snapshots", () => {
    expect(
      isValidClockSnapshot(BASE)
    ).toBe(true);
  });

  it("rejects non-finite clock values", () => {
    expect(
      isValidClockSnapshot({
        wallTime: NaN,

        monotonicTime: 1000,
      })
    ).toBe(false);
  });

  it("rejects negative clock values", () => {
    expect(
      isValidClockSnapshot({
        wallTime: 1000,

        monotonicTime: -1,
      })
    ).toBe(false);
  });

  it("allows normal clock progression", () => {
    const result = inspectClock(
      BASE,
      advanceClock(1000, 1000),
      POLICY
    );

    expect(result).toEqual({
      valid: true,

      elapsedMs: 1000,
    });
  });

  it("allows minor clock drift", () => {
    const result = inspectClock(
      BASE,
      advanceClock(1200, 1000),
      POLICY
    );

    expect(result).toEqual({
      valid: true,

      elapsedMs: 1200,
    });
  });

  it("uses the larger wall-clock duration", () => {
    expect(
      getElapsedTime(
        BASE,
        advanceClock(5000, 1000)
      )
    ).toBe(5000);
  });

  it("uses the larger monotonic duration", () => {
    expect(
      getElapsedTime(
        BASE,
        advanceClock(1000, 5000)
      )
    ).toBe(5000);
  });

  it("detects device sleep when monotonic time pauses", () => {
    const result = inspectClock(
      BASE,
      advanceClock(60000, 1000),
      POLICY
    );

    expect(result).toEqual({
      valid: false,

      reason: "clock-drift",
    });
  });

  it("detects suspension when both clocks advance", () => {
    const result = inspectClock(
      BASE,
      advanceClock(60000, 60000),
      POLICY
    );

    expect(result).toEqual({
      valid: false,

      reason: "execution-gap",
    });
  });

  it("detects the exact execution-gap threshold", () => {
    const result = inspectClock(
      BASE,
      advanceClock(15000, 15000),
      POLICY
    );

    expect(result).toEqual({
      valid: false,

      reason: "execution-gap",
    });
  });

  it("allows a gap below the threshold", () => {
    const result = inspectClock(
      BASE,
      advanceClock(14999, 14999),
      POLICY
    );

    expect(result.valid).toBe(true);
  });

  it("detects backwards wall-clock movement", () => {
    const result = inspectClock(
      BASE,
      advanceClock(-60000, 1000),
      POLICY
    );

    expect(result).toEqual({
      valid: false,

      reason: "clock-rollback",
    });
  });

  it("detects backwards monotonic movement", () => {
    const result = inspectClock(
      BASE,
      advanceClock(1000, -500),
      POLICY
    );

    expect(result).toEqual({
      valid: false,

      reason: "clock-rollback",
    });
  });

  it("detects a large forward clock adjustment", () => {
    const result = inspectClock(
      BASE,
      advanceClock(3600000, 1000),
      POLICY
    );

    expect(result).toEqual({
      valid: false,

      reason: "clock-drift",
    });
  });

  it("detects excessive monotonic clock divergence", () => {
    const result = inspectClock(
      BASE,
      advanceClock(1000, 10000),
      POLICY
    );

    expect(result).toEqual({
      valid: false,

      reason: "clock-drift",
    });
  });

  it("rejects invalid clock snapshots during inspection", () => {
    const result = inspectClock(
      BASE,
      {
        wallTime: Infinity,

        monotonicTime: 1000,
      },
      POLICY
    );

    expect(result).toEqual({
      valid: false,

      reason: "invalid-clock",
    });
  });

  it("rejects invalid clock policies", () => {
    const result = inspectClock(
      BASE,
      advanceClock(1000, 1000),
      {
        maxCheckGapMs: 0,

        maxDriftMs: -1,
      }
    );

    expect(result).toEqual({
      valid: false,

      reason: "invalid-clock",
    });
  });

  it("rejects elapsed-time calculation after rollback", () => {
    expect(() =>
      getElapsedTime(
        BASE,
        advanceClock(-1000, 1000)
      )
    ).toThrow("Clock moved backwards.");
  });

  it("accounts for inactivity across device sleep", () => {
    const elapsed = getElapsedTime(
      BASE,
      advanceClock(360000, 1000)
    );

    expect(elapsed).toBeGreaterThanOrEqual(
      5 * 60 * 1000
    );
  });

  it("accounts for maximum session duration", () => {
    const elapsed = getElapsedTime(
      BASE,
      advanceClock(1800000, 1000)
    );

    expect(elapsed).toBeGreaterThanOrEqual(
      30 * 60 * 1000
    );
  });

  it("initializes all session clock snapshots", () => {
    const session = createVaultSession(
      "test-user",
      1
    );

    expect(
      isValidClockSnapshot(session.unlockedAt)
    ).toBe(true);

    expect(
      session.lastActivityAt
    ).toEqual(session.unlockedAt);

    expect(
      session.lastCheckedAt
    ).toEqual(session.unlockedAt);
  });

  it("invalidates leases when a clock anomaly is detected", async () => {
    const session = createVaultSession(
      "test-user",
      1
    );

    const key =
      await crypto.subtle.generateKey(
        {
          name: "AES-GCM",

          length: 256,
        },
        false,
        ["wrapKey", "unwrapKey"]
      );

    const lease = createVaultSessionLease({
      session,

      validateSession: () => true,

      resolveKey: () => key,
    });

    expect(lease.isValid()).toBe(true);

    const result = inspectClock(
      BASE,
      advanceClock(60000, 1000),
      POLICY
    );

    if (!result.valid) {
      invalidateVaultSession(session);
    }

    expect(lease.signal.aborted).toBe(true);

    expect(lease.isValid()).toBe(false);

    expect(() => lease.getKey()).toThrow();
  });
});