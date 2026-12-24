import crypto from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  redactSensitiveFields,
  verifyPaymentSignature,
  verifyWebhookSignature,
} from "../src/modules/payments/payment.service.js";
import { hmacSha256Hex } from "../src/utils/crypto.js";

describe("Module 7: Razorpay TEST payment & webhook security", () => {
  it("verifies valid payment HMAC signatures and rejects tampered signatures", () => {
    const secret = "test_rzp_secret_12345";
    const orderId = "order_test_ABC123";
    const paymentId = "pay_test_XYZ789";
    const goodSig = hmacSha256Hex(`${orderId}|${paymentId}`, secret);

    expect(verifyPaymentSignature(orderId, paymentId, goodSig, secret)).toBe(true);
    expect(verifyPaymentSignature(orderId, "pay_tampered", goodSig, secret)).toBe(false);
    expect(verifyPaymentSignature(orderId, paymentId, "0".repeat(goodSig.length), secret)).toBe(false);
  });

  it("verifies raw-body Razorpay webhook HMAC signatures", () => {
    const secret = "whsec_test_99999";
    const raw = Buffer.from(JSON.stringify({ event: "payment.captured", event_id: "evt_1" }), "utf8");
    const sig = crypto.createHmac("sha256", secret).update(raw).digest("hex");

    expect(verifyWebhookSignature(raw, sig, secret)).toBe(true);
    expect(verifyWebhookSignature(Buffer.from(raw.toString() + " "), sig, secret)).toBe(false);
    expect(verifyWebhookSignature(raw, undefined, secret)).toBe(false);
  });

  it("redacts card numbers, CVV, expiry, and UPI PIN from stored metadata", () => {
    const dirty = {
      method: "card",
      card_number: "4111111111111111",
      cvv: "123",
      nested: { upi_pin: "9988", ok: "keep-me" },
    };
    const clean = redactSensitiveFields(dirty) as Record<string, unknown>;
    expect(clean.card_number).toBe("[REDACTED]");
    expect(clean.cvv).toBe("[REDACTED]");
    expect((clean.nested as Record<string, unknown>).upi_pin).toBe("[REDACTED]");
    expect((clean.nested as Record<string, unknown>).ok).toBe("keep-me");
  });
});
