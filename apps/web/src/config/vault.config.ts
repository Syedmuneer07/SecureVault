export const VAULT_SECURITY_CONFIG = {
  PASSWORD_REVEAL_MS: 15000,

  // Lock after 5 minutes without user activity.
  INACTIVITY_TIMEOUT_MS: 5 * 60 * 1000,

  // Maximum continuous unlocked session.
  MAX_SESSION_DURATION_MS: 30 * 60 * 1000,

  // Check the session every second.
  SESSION_CHECK_INTERVAL_MS: 1000,

  // Delay after an unsuccessful unlock attempt.
  FAILED_UNLOCK_DELAY_MS: 2000,

  // Lock whenever the browser tab becomes hidden.
  LOCK_ON_TAB_HIDDEN: true,

  // Maximum permitted gap between clock checks.
  MAX_CLOCK_CHECK_GAP_MS: 15 * 1000,

  // Maximum permitted difference between
  // wall-clock and monotonic elapsed time.
  MAX_CLOCK_DRIFT_MS: 5 * 1000,

  // Cross-tab session communication.
  BROADCAST_CHANNEL_NAME: "securevault-session-v1",
} as const;