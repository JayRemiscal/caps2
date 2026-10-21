/**
 * Login Rate Limiting Service
 * Enforces a maximum of 10 login attempts per 15-minute window.
 * Persists failed attempts in localStorage across browser reloads.
 */

const STORAGE_KEY = 'cesa_login_rate_limit';

export const RATE_LIMIT_CONFIG = {
  MAX_ATTEMPTS: 10,
  WINDOW_MS: 15 * 60 * 1000, // 15 minutes in milliseconds
};

interface RateLimitState {
  attempts: number[]; // Timestamps of failed attempts
  lockedUntil?: number; // Lockout expiration timestamp
}

function loadState(): RateLimitState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { attempts: [] };
    const parsed = JSON.parse(raw);
    return {
      attempts: Array.isArray(parsed.attempts) ? parsed.attempts : [],
      lockedUntil: typeof parsed.lockedUntil === 'number' ? parsed.lockedUntil : undefined,
    };
  } catch {
    return { attempts: [] };
  }
}

function saveState(state: RateLimitState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota or permission errors
  }
}

export interface RateLimitStatus {
  isBlocked: boolean;
  remainingAttempts: number;
  totalAttempts: number;
  maxAttempts: number;
  retryAfterSeconds: number;
  formattedWaitTime: string;
}

export const rateLimitService = {
  /**
   * Checks the current rate limit status.
   */
  check(): RateLimitStatus {
    const now = Date.now();
    const state = loadState();

    // 1. Check if locked out
    if (state.lockedUntil && state.lockedUntil > now) {
      const retryAfterSeconds = Math.ceil((state.lockedUntil - now) / 1000);
      return {
        isBlocked: true,
        remainingAttempts: 0,
        totalAttempts: RATE_LIMIT_CONFIG.MAX_ATTEMPTS,
        maxAttempts: RATE_LIMIT_CONFIG.MAX_ATTEMPTS,
        retryAfterSeconds,
        formattedWaitTime: this.formatDuration(retryAfterSeconds),
      };
    }

    // 2. Prune attempts older than 15 minutes
    const recentAttempts = state.attempts.filter(
      (ts) => now - ts < RATE_LIMIT_CONFIG.WINDOW_MS
    );

    // Save cleaned state if pruned or expired
    if (recentAttempts.length !== state.attempts.length || state.lockedUntil) {
      saveState({ attempts: recentAttempts, lockedUntil: undefined });
    }

    // 3. Check if attempt count reached limit
    if (recentAttempts.length >= RATE_LIMIT_CONFIG.MAX_ATTEMPTS) {
      const oldest = Math.min(...recentAttempts);
      const retryAfterSeconds = Math.max(1, Math.ceil((oldest + RATE_LIMIT_CONFIG.WINDOW_MS - now) / 1000));
      return {
        isBlocked: true,
        remainingAttempts: 0,
        totalAttempts: recentAttempts.length,
        maxAttempts: RATE_LIMIT_CONFIG.MAX_ATTEMPTS,
        retryAfterSeconds,
        formattedWaitTime: this.formatDuration(retryAfterSeconds),
      };
    }

    const remaining = Math.max(0, RATE_LIMIT_CONFIG.MAX_ATTEMPTS - recentAttempts.length);
    return {
      isBlocked: false,
      remainingAttempts: remaining,
      totalAttempts: recentAttempts.length,
      maxAttempts: RATE_LIMIT_CONFIG.MAX_ATTEMPTS,
      retryAfterSeconds: 0,
      formattedWaitTime: '',
    };
  },

  /**
   * Records a failed login attempt and applies a 15-minute lockout if limit is reached.
   */
  recordFailure(): RateLimitStatus {
    const now = Date.now();
    const state = loadState();

    // Prune attempts older than 15 minutes
    const recentAttempts = state.attempts.filter(
      (ts) => now - ts < RATE_LIMIT_CONFIG.WINDOW_MS
    );
    recentAttempts.push(now);

    let lockedUntil: number | undefined;
    if (recentAttempts.length >= RATE_LIMIT_CONFIG.MAX_ATTEMPTS) {
      lockedUntil = now + RATE_LIMIT_CONFIG.WINDOW_MS;
    }

    saveState({
      attempts: recentAttempts,
      lockedUntil,
    });

    return this.check();
  },

  /**
   * Resets rate limit counters after successful login.
   */
  recordSuccess(): void {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore
    }
  },

  /**
   * Formats seconds into "Xm Ys" or "Xs".
   */
  formatDuration(totalSeconds: number): string {
    if (totalSeconds <= 0) return '0s';
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    if (minutes > 0) {
      return `${minutes}m ${seconds.toString().padStart(2, '0')}s`;
    }
    return `${seconds}s`;
  },
};
