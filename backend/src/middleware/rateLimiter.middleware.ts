import rateLimit from 'express-rate-limit';

/**
 * Rate limiter for login attempts
 */
export const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 5, // 5 requests per window
  message: {
    success: false,
    error: 'Too many login attempts, please try again after 15 minutes',
  },
  standardHeaders: true,
  legacyHeaders: false,
});

/**
 * General API rate limiter
 */
export const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100, // 100 requests per window
  message: {
    success: false,
    error: 'Too many requests, please try again later',
  },
  standardHeaders: true,
  legacyHeaders: false,
});

/**
 * Password retrieval rate limiter
 */
export const retrievalLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 10, // 10 requests per minute
  message: {
    success: false,
    error: 'Too many password retrieval attempts, please try again later',
  },
  standardHeaders: true,
  legacyHeaders: false,
});

/**
 * Google Workspace password reset limiter.
 *
 * Far tighter than apiLimiter because each successful call can take over a
 * domain account. Keyed on the acting admin's user ID rather than IP, so a
 * stolen token cannot be spread across addresses to multiply the allowance -
 * the route mounts this after `authenticate`, so `req.user` is always set.
 */
export const googlePasswordResetLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 5, // 5 resets per admin per hour
  keyGenerator: (req) => (req as any).user?.userId || 'unauthenticated',
  message: {
    success: false,
    error: 'Too many Google password resets, please try again later',
  },
  standardHeaders: true,
  legacyHeaders: false,
});
