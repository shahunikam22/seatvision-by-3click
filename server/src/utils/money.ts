export interface PriceBreakdown {
  seatsSubtotalPaise: number;
  foodSubtotalPaise: number;
  convenienceFeePaise: number;
  taxPaise: number;
  discountPaise: number;
  totalPaise: number;
  commissionPaise: number;
  ownerSharePaise: number;
}

/**
 * Computes all booking totals in integer paise so split shares, GST, and
 * owner vs 3click platform commission always reconcile exactly.
 */
export function computeBookingTotals(input: {
  seatPricesPaise: number[];
  foodItems: Array<{ unitPricePaise: number; quantity: number }>;
  convenienceFeePaise: number;
  gstPct: number;
  commissionPct: number;
  discountPaise?: number;
}): PriceBreakdown {
  const seatsSubtotalPaise = input.seatPricesPaise.reduce((s, p) => s + Math.round(p), 0);
  const foodSubtotalPaise = input.foodItems.reduce(
    (s, f) => s + Math.round(f.unitPricePaise) * Math.max(0, Math.floor(f.quantity)),
    0,
  );
  const convenienceFeePaise = Math.max(0, Math.round(input.convenienceFeePaise));
  const discountPaise = Math.max(0, Math.min(Math.round(input.discountPaise ?? 0), seatsSubtotalPaise));

  const taxableBase = Math.max(0, seatsSubtotalPaise + foodSubtotalPaise + convenienceFeePaise - discountPaise);
  const taxPaise = Math.round((taxableBase * input.gstPct) / 100);
  const totalPaise = taxableBase + taxPaise;

  // Platform commission applies to seat ticket + convenience fee (owner keeps food revenue minus zero fee)
  const netTicketValue = Math.max(0, seatsSubtotalPaise - discountPaise);
  const ticketCommission = Math.round((netTicketValue * input.commissionPct) / 100);
  const commissionPaise = Math.min(totalPaise, ticketCommission + convenienceFeePaise);
  const ownerSharePaise = totalPaise - commissionPaise;

  return {
    seatsSubtotalPaise,
    foodSubtotalPaise,
    convenienceFeePaise,
    taxPaise,
    discountPaise,
    totalPaise,
    commissionPaise,
    ownerSharePaise,
  };
}

/**
 * Splits totalPaise across N shares evenly with remainder distributed 1 paisa
 * at a time to the first shares so sum(shares) === totalPaise strictly.
 */
export function splitAmountExact(totalPaise: number, parts: number): number[] {
  if (parts <= 0 || !Number.isInteger(parts)) return [];
  const total = Math.max(0, Math.round(totalPaise));
  const base = Math.floor(total / parts);
  const remainder = total - base * parts;
  return Array.from({ length: parts }, (_, idx) => (idx < remainder ? base + 1 : base));
}

export function formatRupees(paise: number): string {
  return `₹${(paise / 100).toFixed(paise % 100 === 0 ? 0 : 2)}`;
}
