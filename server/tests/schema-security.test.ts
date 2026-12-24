import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const migrationsDir = path.resolve(__dirname, "../src/db/migrations");

describe("Supabase PostgreSQL schema security & integrity checks", () => {
  it("never defines forbidden sensitive card/CVV/UPI PIN columns", async () => {
    const files = (await fs.readdir(migrationsDir)).filter((f) => f.endsWith(".sql"));
    expect(files.length).toBeGreaterThanOrEqual(2);

    const combinedSql = (
      await Promise.all(files.map((f) => fs.readFile(path.join(migrationsDir, f), "utf8")))
    ).join("\n");

    const forbiddenColumns = [
      /\bcard_number\b/i,
      /\bpan_number\b/i,
      /\bcvv\b/i,
      /\bcvc\b/i,
      /\bcard_expiry\b/i,
      /\bupi_pin\b/i,
      /\bplain_password\b/i,
    ];

    for (const pattern of forbiddenColumns) {
      expect(combinedSql).not.toMatch(pattern);
    }
  });

  it("contains required core MIS, payment idempotency, and RBAC tables", async () => {
    const files = (await fs.readdir(migrationsDir)).filter((f) => f.endsWith(".sql"));
    const combinedSql = (
      await Promise.all(files.map((f) => fs.readFile(path.join(migrationsDir, f), "utf8")))
    ).join("\n");

    const requiredTables = [
      "users",
      "refresh_tokens",
      "owner_profiles",
      "theatres",
      "screens",
      "seats",
      "movies",
      "shows",
      "show_seat_inventory",
      "food_items",
      "bookings",
      "booking_seats",
      "booking_food_items",
      "group_split_shares",
      "payments",
      "payment_webhook_events",
      "payout_transfers",
      "refunds",
      "tickets",
      "waitlist_entries",
      "demand_forecasts",
      "price_suggestions",
      "user_comfort_profiles",
      "booking_rooms",
      "audit_logs",
    ];

    for (const table of requiredTables) {
      expect(combinedSql).toContain(`CREATE TABLE IF NOT EXISTS ${table}`);
    }
  });
});
