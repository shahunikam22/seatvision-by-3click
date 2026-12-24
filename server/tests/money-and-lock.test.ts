import request from "supertest";
import { afterAll, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { closePool } from "../src/config/db.js";
import { signAccessToken } from "../src/utils/crypto.js";
import { computeBookingTotals, splitAmountExact } from "../src/utils/money.js";

const app = createApp();

afterAll(async () => {
  await closePool();
});

describe("money helpers (integer paise precision)", () => {
  it("computes booking totals so commission + ownerShare === totalPaise exactly", () => {
    const totals = computeBookingTotals({
      seatPricesPaise: [30000, 30000],
      foodItems: [{ unitPricePaise: 24000, quantity: 1 }],
      convenienceFeePaise: 2500,
      gstPct: 18,
      commissionPct: 10,
    });

    expect(totals.seatsSubtotalPaise).toBe(60000);
    expect(totals.foodSubtotalPaise).toBe(24000);
    expect(totals.commissionPaise + totals.ownerSharePaise).toBe(totals.totalPaise);
    expect(totals.taxPaise).toBe(Math.round((86500 * 18) / 100));
  });

  it("splits indivisible paise amounts with zero rounding loss", () => {
    const shares = splitAmountExact(100000, 3);
    expect(shares).toEqual([33334, 33333, 33333]);
    expect(shares.reduce((a, b) => a + b, 0)).toBe(100000);
  });
});

describe("seat lock & waitlist endpoint guards", () => {
  it("rejects unauthenticated seat lock requests", async () => {
    const res = await request(app)
      .post("/api/v1/shows/1/locks")
      .send({ seatIds: [1, 2] });
    expect(res.status).toBe(401);
  });

  it("rejects empty or oversized seat lock arrays for authenticated customers", async () => {
    const token = signAccessToken({
      sub: "5",
      role: "CUSTOMER",
      email: "c@3click.local",
      ownerId: null,
    });
    const empty = await request(app)
      .post("/api/v1/shows/1/locks")
      .set("Authorization", `Bearer ${token}`)
      .send({ seatIds: [] });
    expect(empty.status).toBe(400);

    const tooMany = await request(app)
      .post("/api/v1/shows/1/locks")
      .set("Authorization", `Bearer ${token}`)
      .send({ seatIds: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] });
    expect(tooMany.status).toBe(400);
  });

  it("protects waitlist routes behind CUSTOMER authentication", async () => {
    const unauth = await request(app).get("/api/v1/waitlist/mine");
    expect(unauth.status).toBe(401);
  });
});
