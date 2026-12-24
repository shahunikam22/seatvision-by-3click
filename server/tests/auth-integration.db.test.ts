import request from "supertest";
import { afterAll, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { closePool, query } from "../src/config/db.js";

const runDbTests = process.env.RUN_DB_TESTS === "true";
const app = createApp();

describe.skipIf(!runDbTests)("auth live Supabase PostgreSQL integration", () => {
  const email = `vitest.${Date.now()}@3click.local`;
  const password = "TestPassword!2026";

  afterAll(async () => {
    await query("DELETE FROM users WHERE email = $1", [email]);
    await closePool();
  });

  it("registers customer, isolates login portals, rotates refresh token, and detects replay", async () => {
    const reg = await request(app).post("/api/v1/auth/customer/register").send({
      fullName: "Vitest Customer",
      email,
      password,
    });
    expect(reg.status).toBe(201);
    expect(reg.body.user.role).toBe("CUSTOMER");

    const cookies = reg.headers["set-cookie"] as string[] | undefined;
    expect(cookies?.some((c) => c.startsWith("sv_access_token="))).toBe(true);
    const oldRefreshCookie = cookies!.find((c) => c.startsWith("sv_refresh_token="))!;

    const wrongPortal = await request(app).post("/api/v1/auth/owner/login").send({ email, password });
    expect(wrongPortal.status).toBe(403);
    expect(wrongPortal.body.error).toBe("WRONG_PORTAL");

    const refreshed = await request(app).post("/api/v1/auth/refresh").set("Cookie", [oldRefreshCookie]);
    expect(refreshed.status).toBe(200);

    const replay = await request(app).post("/api/v1/auth/refresh").set("Cookie", [oldRefreshCookie]);
    expect(replay.status).toBe(401);
    expect(replay.body.error).toBe("REFRESH_REUSE_DETECTED");
  });
});
