import request from "supertest";
import { afterAll, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { closePool } from "../src/config/db.js";

const app = createApp();

afterAll(async () => {
  await closePool();
});

describe("SeatVision by 3click API foundation", () => {
  it("returns branded health payload (200 if MySQL reachable, 503 if DB not configured)", async () => {
    const res = await request(app).get("/api/v1/health");
    expect([200, 503]).toContain(res.status);
    expect(res.body.brand).toBe("SeatVision by 3click");
    expect(res.body.database).toBeDefined();
    expect(typeof res.body.database.ok).toBe("boolean");
  });

  it("returns 404 JSON for unknown routes", async () => {
    const res = await request(app).get("/api/v1/does-not-exist");
    expect(res.status).toBe(404);
    expect(res.body.error).toBe("NOT_FOUND");
  });
});
