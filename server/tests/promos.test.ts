import { describe, expect, it } from "vitest";
import { calculatePromoDiscount } from "../src/modules/discovery/extras.routes.js";

describe("BookMyShow-style promo code discount calculation", () => {
  it("applies flat promo codes when order meets minimum", () => {
    const ok = calculatePromoDiscount(50000, {
      discountType: "FLAT",
      discountValue: 10000,
      minOrderPaise: 45000,
      maxDiscountPaise: 10000,
    });
    expect(ok).toEqual({ eligible: true, discountPaise: 10000 });

    const low = calculatePromoDiscount(20000, {
      discountType: "FLAT",
      discountValue: 10000,
      minOrderPaise: 45000,
      maxDiscountPaise: 10000,
    });
    expect(low.eligible).toBe(false);
    expect(low.discountPaise).toBe(0);
  });

  it("caps percentage promo discounts at maxDiscountPaise", () => {
    const res = calculatePromoDiscount(100000, {
      discountType: "PERCENT",
      discountValue: 20,
      minOrderPaise: 30000,
      maxDiscountPaise: 15000,
    });
    expect(res).toEqual({ eligible: true, discountPaise: 15000 });
  });
});
