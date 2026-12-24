import Razorpay from "razorpay";
import { env } from "./env.js";

let clientInstance: Razorpay | null = null;

export function hasRealRazorpayTestKeys(): boolean {
  return (
    env.RAZORPAY_KEY_ID.startsWith("rzp_test_") &&
    env.RAZORPAY_KEY_SECRET.length >= 10 &&
    !env.RAZORPAY_KEY_SECRET.includes("REPLACE_ME")
  );
}

export function isLiveKeyConfigured(): boolean {
  return env.RAZORPAY_KEY_ID.startsWith("rzp_live_");
}

export function getRazorpayClient(): Razorpay | null {
  if (isLiveKeyConfigured()) {
    throw new Error(
      "Live Razorpay keys are blocked in SeatVision TEST mode. Use rzp_test_ keys only.",
    );
  }
  if (!hasRealRazorpayTestKeys()) return null;

  if (!clientInstance) {
    clientInstance = new Razorpay({
      key_id: env.RAZORPAY_KEY_ID,
      key_secret: env.RAZORPAY_KEY_SECRET,
    });
  }
  return clientInstance;
}

export function getWebhookSecret(): string {
  if (env.RAZORPAY_WEBHOOK_SECRET && !env.RAZORPAY_WEBHOOK_SECRET.includes("REPLACE_ME")) {
    return env.RAZORPAY_WEBHOOK_SECRET;
  }
  return "dev-only-webhook-secret-change-in-env";
}

export function getPaymentSigningSecret(): string {
  if (hasRealRazorpayTestKeys()) {
    return env.RAZORPAY_KEY_SECRET;
  }
  return env.JWT_ACCESS_SECRET;
}
