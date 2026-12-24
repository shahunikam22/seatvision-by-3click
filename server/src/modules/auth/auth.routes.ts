import { Router, type Response } from "express";
import { isProduction } from "../../config/env.js";
import {
  ACCESS_COOKIE_NAME,
  REFRESH_COOKIE_NAME,
  requireAuth,
} from "../../middleware/auth.js";
import { authRateLimiter } from "../../middleware/rateLimit.js";
import { validate } from "../../middleware/validate.js";
import { AppError } from "../../utils/errors.js";
import {
  customerRegisterSchema,
  loginSchema,
  ownerRegisterSchema,
} from "./auth.schemas.js";
import {
  getCurrentUserProfile,
  loginWithRole,
  registerCustomer,
  registerOwner,
  revokeRefreshToken,
  rotateRefreshToken,
  type AuthSessionResult,
} from "./auth.service.js";

export const authRouter = Router();

function setAuthCookies(res: Response, session: AuthSessionResult): void {
  const base = {
    httpOnly: true,
    sameSite: (isProduction ? "none" : "lax") as "none" | "lax",
    secure: isProduction,
    path: "/",
  };

  res.cookie(ACCESS_COOKIE_NAME, session.accessToken, {
    ...base,
    maxAge: 15 * 60 * 1000,
  });

  res.cookie(REFRESH_COOKIE_NAME, session.refreshToken, {
    ...base,
    expires: session.refreshExpiresAt,
  });
}

function clearAuthCookies(res: Response): void {
  const base = {
    httpOnly: true,
    sameSite: (isProduction ? "none" : "lax") as "none" | "lax",
    secure: isProduction,
    path: "/",
  };
  res.clearCookie(ACCESS_COOKIE_NAME, base);
  res.clearCookie(REFRESH_COOKIE_NAME, base);
}

authRouter.post(
  "/customer/register",
  authRateLimiter,
  validate(customerRegisterSchema),
  async (req, res, next) => {
    try {
      const session = await registerCustomer(req.body);
      setAuthCookies(res, session);
      res.status(201).json({
        brand: "SeatVision by 3click",
        user: session.user,
      });
    } catch (err) {
      next(err);
    }
  },
);

authRouter.post(
  "/customer/login",
  authRateLimiter,
  validate(loginSchema),
  async (req, res, next) => {
    try {
      const session = await loginWithRole(req.body.email, req.body.password, "CUSTOMER");
      setAuthCookies(res, session);
      res.json({ brand: "SeatVision by 3click", user: session.user });
    } catch (err) {
      next(err);
    }
  },
);

authRouter.post(
  "/owner/register",
  authRateLimiter,
  validate(ownerRegisterSchema),
  async (req, res, next) => {
    try {
      const session = await registerOwner(req.body);
      setAuthCookies(res, session);
      res.status(201).json({
        brand: "SeatVision by 3click",
        message: "Theatre owner account created. Awaiting platform admin approval.",
        user: session.user,
      });
    } catch (err) {
      next(err);
    }
  },
);

authRouter.post(
  "/owner/login",
  authRateLimiter,
  validate(loginSchema),
  async (req, res, next) => {
    try {
      const session = await loginWithRole(req.body.email, req.body.password, "OWNER");
      setAuthCookies(res, session);
      res.json({ brand: "SeatVision by 3click", user: session.user });
    } catch (err) {
      next(err);
    }
  },
);

authRouter.post(
  "/admin/login",
  authRateLimiter,
  validate(loginSchema),
  async (req, res, next) => {
    try {
      const session = await loginWithRole(req.body.email, req.body.password, "ADMIN");
      setAuthCookies(res, session);
      res.json({ brand: "SeatVision by 3click", user: session.user });
    } catch (err) {
      next(err);
    }
  },
);

authRouter.post("/refresh", authRateLimiter, async (req, res, next) => {
  try {
    const rawToken = req.cookies?.[REFRESH_COOKIE_NAME];
    if (typeof rawToken !== "string" || rawToken.length === 0) {
      throw new AppError(401, "NO_REFRESH_TOKEN", "Refresh token missing.");
    }
    const session = await rotateRefreshToken(rawToken);
    setAuthCookies(res, session);
    res.json({ brand: "SeatVision by 3click", user: session.user });
  } catch (err) {
    clearAuthCookies(res);
    next(err);
  }
});

authRouter.post("/logout", async (req, res, next) => {
  try {
    const rawToken = req.cookies?.[REFRESH_COOKIE_NAME];
    if (typeof rawToken === "string") {
      await revokeRefreshToken(rawToken);
    }
    clearAuthCookies(res);
    res.json({ ok: true, message: "Signed out of SeatVision by 3click." });
  } catch (err) {
    next(err);
  }
});

authRouter.get("/me", requireAuth, async (req, res, next) => {
  try {
    const user = await getCurrentUserProfile(req.user!.id);
    res.json({ brand: "SeatVision by 3click", user });
  } catch (err) {
    next(err);
  }
});
