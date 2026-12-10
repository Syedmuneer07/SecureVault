export const VAULT_SECURITY_CONFIG = {
    // Five minutes without user activity.
    INACTIVITY_TIMEOUT_MS: 5 * 60 * 1000,
  
    // Maximum unlocked session duration.
    MAX_SESSION_DURATION_MS: 30 * 60 * 1000,
  
    // Check session expiry every second.
    SESSION_CHECK_INTERVAL_MS: 1000,
  
    // Delay after an unsuccessful unlock.
    FAILED_UNLOCK_DELAY_MS: 2000,
  
    // Lock when the tab becomes hidden.
    LOCK_ON_TAB_HIDDEN: false,
  
    // Broadcast lock events between tabs.
    BROADCAST_CHANNEL_NAME: "securevault-session-v1",
  } as const;