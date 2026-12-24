import type { NextFunction, Request, Response } from "express";
import { query } from "../config/db.js";
import { verifyAccessToken, type UserRole } from "../utils/crypto.js";
import { AppError } from "../utils/errors.js";

export const ACCESS_COOKIE_NAME = "sv_access_token";
export const REFRESH_COOKIE_NAME = "sv_refresh_token";

export interface AuthUser {
  id: number;
  email: string;
  role: UserRole;
  ownerId: number | null;
  ownerApprovalStatus?: "PENDING" | "APPROVED" | "REJECTED";
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

function extractAccessToken(req: Request): string | null {
  const cookieToken = req.cookies?.[ACCESS_COOKIE_NAME];
  if (typeof cookieToken === "string" && cookieToken.length > 0) {
    return cookieToken;
  }
  const authHeader = req.headers.authorization;
  if (authHeader?.startsWith("Bearer ")) {
    const bearer = authHeader.slice(7).trim();
    if (bearer.length > 0) return bearer;
  }
  return null;
}

export function requireAuth(req: Request, _res: Response, next: NextFunction) {
  const token = extractAccessToken(req);
  if (!token) {
    return next(new AppError(401, "UNAUTHORIZED", "Authentication required."));
  }

  try {
    const payload = verifyAccessToken(token);
    req.user = {
      id: Number(payload.sub),
      email: payload.email,
      role: payload.role,
      ownerId: payload.ownerId,
    };
    return next();
  } catch {
    return next(new AppError(401, "INVALID_TOKEN", "Session expired or invalid. Please log in again."));
  }
}

export function requireRole(...allowedRoles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) {
      return next(new AppError(401, "UNAUTHORIZED", "Authentication required."));
    }
    if (!allowedRoles.includes(req.user.role)) {
      return next(
        new AppError(
          403,
          "FORBIDDEN",
          "You do not have permission to access this resource.",
        ),
      );
    }
    return next();
  };
}

/**
 * Ensures the logged-in OWNER has an approved owner_profile in MySQL.
 * Also attaches live approval status so newly approved owners don't wait for re-login.
 */
export async function requireApprovedOwner(req: Request, _res: Response, next: NextFunction) {
  if (!req.user) {
    return next(new AppError(401, "UNAUTHORIZED", "Authentication required."));
  }
  if (req.user.role === "ADMIN") {
    return next();
  }
  if (req.user.role !== "OWNER" || !req.user.ownerId) {
    return next(new AppError(403, "FORBIDDEN", "Theatre owner account required."));
  }

  try {
    const res = await query<{ approval_status: "PENDING" | "APPROVED" | "REJECTED" }>(
      "SELECT approval_status FROM owner_profiles WHERE id = $1 LIMIT 1",
      [req.user.ownerId],
    );
    const status = res.rows[0]?.approval_status;
    req.user.ownerApprovalStatus = status;

    if (status !== "APPROVED") {
      return next(
        new AppError(
          403,
          "OWNER_NOT_APPROVED",
          "Your theatre owner account is awaiting platform admin approval.",
        ),
      );
    }
    return next();
  } catch (err) {
    return next(err);
  }
}

/**
 * Strict multi-tenant isolation helper. Prevents IDOR where Owner A accesses Owner B's data.
 */
export function assertOwnerScope(user: AuthUser | undefined, recordOwnerId: number): void {
  if (!user) {
    throw new AppError(401, "UNAUTHORIZED", "Authentication required.");
  }
  if (user.role === "ADMIN") return;
  if (user.role !== "OWNER" || user.ownerId === null || user.ownerId !== recordOwnerId) {
    throw new AppError(403, "FORBIDDEN_TENANT", "You can only access your own theatre data.");
  }
}
