import request from "supertest";
import { afterAll, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { closePool } from "../src/config/db.js";
import { paymentAccountSchema } from "../src/modules/owners/owner.schemas.js";
import { signAccessToken } from "../src/utils/crypto.js";
import { toSlug } from "../src/utils/slug.js";

const app = createApp();

afterAll(async () => {
  await closePool();
});

describe("Module 4: discovery, owner CRUD, and admin RBAC", () => {
  it("normalizes theatre and movie slugs cleanly", () => {
    expect(toSlug("Sahyadri Vista — Kothrud, Pune!")).toBe("sahyadri-vista-kothrud-pune");
  });

  it("rejects full bank account/card numbers in owner paymentAccountSchema", () => {
    const bad = paymentAccountSchema.safeParse({
      payoutMode: "SIMULATED",
      accountHolderLabel: "Sahyadri Cinemas",
      bankLast4: "123456789012",
    });
    expect(bad.success).toBe(false);

    const good = paymentAccountSchema.safeParse({
      payoutMode: "SIMULATED",
      accountHolderLabel: "Sahyadri Cinemas",
      bankLast4: "4821",
    });
    expect(good.success).toBe(true);
  });

  it("blocks unauthenticated and customer requests from /owner/* routes", async () => {
    const unauth = await request(app).get("/api/v1/owner/theatres");
    expect(unauth.status).toBe(401);

    const customerToken = signAccessToken({
      sub: "50",
      role: "CUSTOMER",
      email: "c@3click.local",
      ownerId: null,
    });
    const cust = await request(app)
      .get("/api/v1/owner/theatres")
      .set("Authorization", `Bearer ${customerToken}`);
    expect(cust.status).toBe(403);
    expect(cust.body.error).toBe("FORBIDDEN");
  });

  it("blocks owners and customers from /admin/* approval routes", async () => {
    const ownerToken = signAccessToken({
      sub: "20",
      role: "OWNER",
      email: "o@3click.local",
      ownerId: 2,
    });
    const res = await request(app)
      .post("/api/v1/admin/owners/1/decision")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ decision: "APPROVED" });
    expect(res.status).toBe(403);
    expect(res.body.error).toBe("FORBIDDEN");
  });
});
