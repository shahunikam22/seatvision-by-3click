import request from "supertest";
import { afterAll, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { closePool } from "../src/config/db.js";
import {
  hashPassword,
  sha256Hex,
  signAccessToken,
  signRefreshToken,
  timingSafeEqualHex,
  verifyAccessToken,
  verifyPassword,
  verifyRefreshToken,
} from "../src/utils/crypto.js";

const app = createApp();

afterAll(async () => {
  await closePool();
});

describe("crypto helpers", () => {
  it("hashes and verifies passwords using bcrypt (never stores plaintext)", async () => {
    const plain = "StrongPass!2026";
    const hash = await hashPassword(plain);

    expect(hash).not.toBe(plain);
    expect(hash.startsWith("$2")).toBe(true);
    expect(await verifyPassword(plain, hash)).toBe(true);
    expect(await verifyPassword("WrongPass!2026", hash)).toBe(false);
  });

  it("signs and isolates access vs refresh JWT types", () => {
    const access = signAccessToken({
      sub: "42",
      role: "OWNER",
      email: "owner@example.com",
      ownerId: 7,
    });
    const decoded = verifyAccessToken(access);
    expect(decoded.sub).toBe("42");
    expect(decoded.role).toBe("OWNER");
    expect(decoded.ownerId).toBe(7);

    const refresh = signRefreshToken(42);
    expect(refresh.tokenHash).toBe(sha256Hex(refresh.token));
    expect(verifyRefreshToken(refresh.token).sub).toBe("42");
    expect(() => verifyAccessToken(refresh.token)).toThrow();
  });

  it("compares hex digests with timing-safe equality", () => {
    const a = sha256Hex("seatvision");
    const b = sha256Hex("seatvision");
    const c = sha256Hex("different");
    expect(timingSafeEqualHex(a, b)).toBe(true);
    expect(timingSafeEqualHex(a, c)).toBe(false);
    expect(timingSafeEqualHex(a, "short")).toBe(false);
  });
});

describe("auth routes validation & unauthenticated guards", () => {
  it("rejects weak customer registration passwords with 400 VALIDATION_ERROR", async () => {
    const res = await request(app).post("/api/v1/auth/customer/register").send({
      fullName: "Test User",
      email: "test@example.com",
      password: "weak",
    });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe("VALIDATION_ERROR");
  });

  it("requires phone and businessName for theatre owner registration", async () => {
    const res = await request(app).post("/api/v1/auth/owner/register").send({
      fullName: "Owner Test",
      email: "owner@example.com",
      password: "Password123",
    });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe("VALIDATION_ERROR");
  });

  it("rejects GET /api/v1/auth/me without a session cookie or Bearer token", async () => {
    const res = await request(app).get("/api/v1/auth/me");
    expect(res.status).toBe(401);
    expect(res.body.error).toBe("UNAUTHORIZED");
  });

  it("rejects POST /api/v1/auth/refresh when refresh cookie is missing", async () => {
    const res = await request(app).post("/api/v1/auth/refresh");
    expect(res.status).toBe(401);
    expect(res.body.error).toBe("NO_REFRESH_TOKEN");
  });
});
