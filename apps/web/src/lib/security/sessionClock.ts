export interface ClockSnapshot {
  readonly wallTime: number;

  readonly monotonicTime: number;
}

export interface ClockPolicy {
  readonly maxCheckGapMs: number;

  readonly maxDriftMs: number;
}

export type ClockAnomalyReason =
  | "invalid-clock"
  | "clock-rollback"
  | "clock-drift"
  | "execution-gap";

export type ClockInspection =
  | {
      readonly valid: true;

      readonly elapsedMs: number;
    }
  | {
      readonly valid: false;

      readonly reason: ClockAnomalyReason;
    };

// Capture both clocks at approximately
// the same point in time.
export const captureClock = (): ClockSnapshot => {
  return Object.freeze({
    wallTime: Date.now(),

    monotonicTime: performance.now(),
  });
};

// Validate a clock snapshot.
export const isValidClockSnapshot = (
  snapshot: ClockSnapshot
): boolean => {
  return (
    Number.isFinite(snapshot.wallTime) &&
    Number.isFinite(snapshot.monotonicTime) &&
    snapshot.wallTime >= 0 &&
    snapshot.monotonicTime >= 0
  );
};

// Calculate elapsed time conservatively.
export const getElapsedTime = (
  previous: ClockSnapshot,
  current: ClockSnapshot
): number => {
  if (
    !isValidClockSnapshot(previous) ||
    !isValidClockSnapshot(current)
  ) {
    throw new Error("Invalid clock snapshot.");
  }

  const wallElapsed =
    current.wallTime - previous.wallTime;

  const monotonicElapsed =
    current.monotonicTime -
    previous.monotonicTime;

  if (
    wallElapsed < 0 ||
    monotonicElapsed < 0
  ) {
    throw new Error("Clock moved backwards.");
  }

  return Math.max(
    wallElapsed,
    monotonicElapsed
  );
};

// Inspect two consecutive clock snapshots.
export const inspectClock = (
  previous: ClockSnapshot,
  current: ClockSnapshot,
  policy: ClockPolicy
): ClockInspection => {
  if (
    !isValidClockSnapshot(previous) ||
    !isValidClockSnapshot(current) ||
    !Number.isFinite(policy.maxCheckGapMs) ||
    !Number.isFinite(policy.maxDriftMs) ||
    policy.maxCheckGapMs <= 0 ||
    policy.maxDriftMs < 0
  ) {
    return {
      valid: false,

      reason: "invalid-clock",
    };
  }

  const wallElapsed =
    current.wallTime - previous.wallTime;

  const monotonicElapsed =
    current.monotonicTime -
    previous.monotonicTime;

  // Detect backwards clock movement.
  if (
    wallElapsed < 0 ||
    monotonicElapsed < 0
  ) {
    return {
      valid: false,

      reason: "clock-rollback",
    };
  }

  // Detect significant clock divergence.
  const clockDrift = Math.abs(
    wallElapsed - monotonicElapsed
  );

  if (clockDrift > policy.maxDriftMs) {
    return {
      valid: false,

      reason: "clock-drift",
    };
  }

  const elapsedMs = Math.max(
    wallElapsed,
    monotonicElapsed
  );

  // Detect suspended browser execution,
  // device sleep or unusually long stalls.
  if (elapsedMs >= policy.maxCheckGapMs) {
    return {
      valid: false,

      reason: "execution-gap",
    };
  }

  return {
    valid: true,

    elapsedMs,
  };
};