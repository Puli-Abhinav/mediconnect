const DEFAULT_WINDOW_MS = 15 * 60 * 1000;
const MAX_TRACKED_KEYS = 5000;

/**
 * Create a lightweight in-memory fixed-window rate limiter middleware.
 * Avoids background timers so test runners exit cleanly without open handles.
 *
 * @param {{
 *   windowMs?: number,
 *   max: number,
 *   code?: string,
 *   message?: string,
 * }} options
 */
function createRateLimiter({
  windowMs = DEFAULT_WINDOW_MS,
  max,
  code = 'RATE_LIMIT_EXCEEDED',
  message = 'Too many requests, please try again later',
}) {
  const hits = new Map();

  function pruneExpired(now) {
    for (const [key, entry] of hits.entries()) {
      if (now >= entry.resetAt) {
        hits.delete(key);
      }
    }
  }

  function middleware(req, res, next) {
    const now = Date.now();
    const key = req.ip || req.socket?.remoteAddress || 'unknown';

    let entry = hits.get(key);
    if (!entry || now >= entry.resetAt) {
      if (!entry && hits.size >= MAX_TRACKED_KEYS) {
        pruneExpired(now);
        if (hits.size >= MAX_TRACKED_KEYS) {
          const oldestKey = hits.keys().next().value;
          if (oldestKey !== undefined) {
            hits.delete(oldestKey);
          }
        }
      }
      entry = { count: 0, resetAt: now + windowMs };
      hits.set(key, entry);
    }

    entry.count += 1;

    const remaining = Math.max(0, max - entry.count);
    const resetSeconds = Math.ceil((entry.resetAt - now) / 1000);

    res.setHeader('X-RateLimit-Limit', String(max));
    res.setHeader('X-RateLimit-Remaining', String(remaining));
    res.setHeader('X-RateLimit-Reset', String(Math.ceil(entry.resetAt / 1000)));

    if (entry.count > max) {
      res.setHeader('Retry-After', String(Math.max(1, resetSeconds)));
      return res.status(429).json({
        error: {
          code,
          message,
        },
      });
    }

    return next();
  }

  middleware.reset = () => {
    hits.clear();
  };

  return middleware;
}

const loginLimiter = createRateLimiter({
  windowMs: DEFAULT_WINDOW_MS,
  max: 20,
  message: 'Too many login attempts, please try again later',
});

const registerLimiter = createRateLimiter({
  windowMs: DEFAULT_WINDOW_MS,
  max: 20,
  message: 'Too many registration attempts, please try again later',
});

function resetAuthRateLimiters() {
  loginLimiter.reset();
  registerLimiter.reset();
}

module.exports = {
  createRateLimiter,
  loginLimiter,
  registerLimiter,
  resetAuthRateLimiters,
};
