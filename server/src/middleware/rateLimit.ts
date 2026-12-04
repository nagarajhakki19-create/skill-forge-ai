import rateLimit from 'express-rate-limit';
import { env } from '../config/env.js';

export const loginRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: env.isTest ? 100 : 15,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      code: 'RATE_LIMIT_EXCEEDED',
      message: 'Too many login attempts. Please try again later.',
    },
  },
});

export const registerRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: env.isTest ? 100 : 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      code: 'RATE_LIMIT_EXCEEDED',
      message: 'Too many registration attempts. Please try again later.',
    },
  },
});

export const messagingRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: env.isTest ? 200 : 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      code: 'RATE_LIMIT_EXCEEDED',
      message: 'Too many messaging requests. Please slow down.',
    },
  },
});

export const integrityEventRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: env.isTest ? 300 : 45,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      code: 'RATE_LIMIT_EXCEEDED',
      message: 'Too many integrity events submitted. Please slow down.',
    },
  },
});
