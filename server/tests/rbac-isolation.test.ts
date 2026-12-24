import type { Request, Response } from "express";
import { describe, expect, it } from "vitest";
import {
  ACCESS_COOKIE_NAME,
  assertOwnerScope,
  requireAuth,
  requireRole,
} from "../src/middleware/auth.js";
import { signAccessToken } from "../src/utils/crypto.js";
import { AppError } from "../src/utils/errors.js";

function runMiddleware(
  mw: (req: Request, res: Response, next: (err?: unknown) => void) => void,
  req: Partial<Request>,
): { err?: unknown } {
  let capturedErr: unknown;
  mw(req as Request, {} as Response, (err?: unknown) => {
    capturedErr = err;
  });
  return { err: capturedErr };
}

describe("RBAC and multi-tenant owner isolation", () => {
  it("authenticates from HttpOnly cookie and attaches req.user", () => {
    const token = signAccessToken({
      sub: "101",
      role: "OWNER",
      email: "owner1@3click.local",
      ownerId: 10,
    });
    const req: Partial<Request> = {
      cookies: { [ACCESS_COOKIE_NAME]: token },
      headers: {},
    };
    const { err } = runMiddleware(requireAuth, req);
    expect(err).toBeUndefined();
    expect(req.user).toEqual({
      id: 101,
      role: "OWNER",
      email: "owner1@3click.local",
      ownerId: 10,
    });
  });

  it("blocks customers from owner and admin routes", () => {
    const { err } = runMiddleware(requireRole("OWNER", "ADMIN"), {
      user: { id: 1, email: "c@3click.local", role: "CUSTOMER", ownerId: null },
    });
    expect(err).toBeInstanceOf(AppError);
    expect((err as AppError).status).toBe(403);
    expect((err as AppError).code).toBe("FORBIDDEN");
  });

  it("blocks Owner A from accessing Owner B records (IDOR protection)", () => {
    const ownerA = { id: 2, email: "a@3click.local", role: "OWNER" as const, ownerId: 10 };
    expect(() => assertOwnerScope(ownerA, 10)).not.toThrow();
    expect(() => assertOwnerScope(ownerA, 20)).toThrowError(AppError);

    try {
      assertOwnerScope(ownerA, 20);
    } catch (e) {
      expect((e as AppError).status).toBe(403);
      expect((e as AppError).code).toBe("FORBIDDEN_TENANT");
    }
  });

  it("allows platform ADMIN across owner scopes", () => {
    const admin = { id: 9, email: "admin@3click.local", role: "ADMIN" as const, ownerId: null };
    expect(() => assertOwnerScope(admin, 10)).not.toThrow();
    expect(() => assertOwnerScope(admin, 999)).not.toThrow();
  });
});
