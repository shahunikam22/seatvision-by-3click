import { describe, expect, it } from "vitest";
import { computeRefundPolicy } from "../src/modules/bookings/refundPolicy.js";
import { signTicketPayload, verifyTicketSignature } from "../src/modules/tickets/tickets.routes.js";

describe("Module 8: cancellation refund policy & QR ticket signing", () => {
  it("applies tiered refund percentages accurately based on hours until showtime", () => {
    const now = new Date("2026-12-24T12:00:00Z");
    const h30 = new Date(now.getTime() + 30 * 3600_000);
    const h12 = new Date(now.getTime() + 12 * 3600_000);
    const h3 = new Date(now.getTime() + 3 * 3600_000);
    const h1 = new Date(now.getTime() + 1 * 3600_000);

    expect(computeRefundPolicy(100000, h30, now).refundPct).toBe(85);
    expect(computeRefundPolicy(100000, h12, now).refundPct).toBe(50);
    expect(computeRefundPolicy(100000, h3, now).refundPct).toBe(25);
    expect(computeRefundPolicy(100000, h1, now).refundPct).toBe(0);
  });

  it("signs QR e-ticket payload and rejects tampered seat codes", () => {
    const signed = signTicketPayload({
      ticketCode: "TKT-ABCD1234",
      bookingCode: "SV3-9999AAAA",
      showId: 7,
      seats: ["E5", "E6"],
    });
    expect(verifyTicketSignature(signed).valid).toBe(true);
    expect(verifyTicketSignature(signed.replace("E6", "H1")).valid).toBe(false);
  });
});
