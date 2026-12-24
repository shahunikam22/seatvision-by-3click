import { describe, expect, it } from "vitest";
import {
  forecastShowDemand,
  suggestDynamicPrice,
} from "../src/modules/mis/forecast.service.js";

describe("Module 9: MIS demand forecast & owner-approval price suggestions", () => {
  it("forecasts higher demand for weekend prime-time large-format shows", () => {
    const now = new Date("2026-12-24T10:00:00Z");
    const satEvening = new Date("2026-12-26T19:30:00Z");
    const tueMorning = new Date("2026-12-29T10:00:00Z");

    const high = forecastShowDemand({
      totalSeats: 100,
      bookedSeats: 62,
      basePricePaise: 30000,
      showStartTime: satEvening,
      now,
      genre: "Sci-Fi Thriller",
      screenFormat: "LARGE_FORMAT",
    });
    const low = forecastShowDemand({
      totalSeats: 100,
      bookedSeats: 8,
      basePricePaise: 24000,
      showStartTime: tueMorning,
      now,
      genre: "Drama",
      screenFormat: "2D",
    });

    expect(high.predictedOccupancyPct).toBeGreaterThan(low.predictedOccupancyPct);
    expect(high.confidenceScore).toBeGreaterThan(0.5);
  });

  it("generates owner-approval suggestions for high-demand and low-demand shows", () => {
    const now = new Date("2026-12-24T10:00:00Z");
    const hot = forecastShowDemand({
      totalSeats: 100,
      bookedSeats: 88,
      basePricePaise: 30000,
      showStartTime: new Date(now.getTime() + 24 * 3600_000),
      now,
      genre: "Sci-Fi",
      screenFormat: "LARGE_FORMAT",
    });
    const up = suggestDynamicPrice(30000, hot);
    expect(up.shouldSuggest).toBe(true);
    expect(up.suggestedBasePricePaise).toBeGreaterThan(30000);
    expect(up.rationale).toMatch(/approval/i);

    const soft = forecastShowDemand({
      totalSeats: 100,
      bookedSeats: 2,
      basePricePaise: 25000,
      showStartTime: new Date(now.getTime() + 36 * 3600_000),
      now,
      genre: "Drama",
      screenFormat: "2D",
    });
    const down = suggestDynamicPrice(25000, soft);
    expect(down.shouldSuggest).toBe(true);
    expect(down.suggestedBasePricePaise).toBeLessThan(25000);
  });
});
