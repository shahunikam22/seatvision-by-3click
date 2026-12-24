/**
 * Computes cancellation refund percentage based on hours remaining before showtime.
 * >= 24h: 85% | 6–24h: 50% | 2–6h: 25% | < 2h: 0%
 */
export function computeRefundPolicy(
  totalPaise: number,
  showStartTime: Date,
  now = new Date(),
): { refundPct: number; refundAmountPaise: number; policyLabel: string } {
  const hoursUntil = (showStartTime.getTime() - now.getTime()) / (60 * 60 * 1000);
  if (hoursUntil >= 24) {
    return { refundPct: 85, refundAmountPaise: Math.round(totalPaise * 0.85), policyLabel: "85% refund (24h+ before show)" };
  }
  if (hoursUntil >= 6) {
    return { refundPct: 50, refundAmountPaise: Math.round(totalPaise * 0.5), policyLabel: "50% refund (6–24h before show)" };
  }
  if (hoursUntil >= 2) {
    return { refundPct: 25, refundAmountPaise: Math.round(totalPaise * 0.25), policyLabel: "25% refund (2–6h before show)" };
  }
  return { refundPct: 0, refundAmountPaise: 0, policyLabel: "No refund (< 2h before show)" };
}
