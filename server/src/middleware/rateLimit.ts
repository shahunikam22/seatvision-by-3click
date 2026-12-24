import rateLimit from "express-rate-limit";
import { env } from "../config/env.js";

const disabledInTest = () => env.NODE_ENV === "test";

export const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  skip: disabledInTest,
  message: {
    error: "RATE_LIMITED",
    message: "Too many login or registration attempts. Please try again in 15 minutes.",
  },
});

export const apiRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 180,
  standardHeaders: true,
  legacyHeaders: false,
  skip: disabledInTest,
  message: {
    error: "RATE_LIMITED",
    message: "Too many requests. Please slow down briefly.",
  },
});
