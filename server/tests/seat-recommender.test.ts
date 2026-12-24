import { describe, expect, it } from "vitest";
import {
  recommendBestSeats,
  type RecommendableSeat,
} from "../src/modules/seats/seatRecommender.js";

function makeSeat(
  id: number,
  rowLabel: string,
  seatNumber: number,
  overrides: Partial<RecommendableSeat> = {},
): RecommendableSeat {
  return {
    id,
    rowLabel,
    seatNumber,
    seatCode: `${rowLabel}${seatNumber}`,
    category: "PRIME",
    status: "AVAILABLE",
    effectivePricePaise: 30000,
    posX: (seatNumber - 3.5) * 0.7,
    posY: 0.4,
    posZ: 8.5,
    isWheelchair: false,
    isCompanion: false,
    isAisle: seatNumber === 1 || seatNumber === 6,
    isLowClimb: rowLabel === "A",
    viewScore: 8.2,
    sightlineScore: 8.4,
    acousticScore: 8.0,
    distanceScore: 8.1,
    ...overrides,
  };
}

describe("seatRecommender", () => {
  it("ranks high-scoring contiguous center seats ahead of corner or lower-score rows", () => {
    const seats: RecommendableSeat[] = [
      makeSeat(1, "A", 1, { viewScore: 6.1, isWheelchair: true, isLowClimb: true }),
      makeSeat(2, "A", 2, { viewScore: 6.4, isCompanion: true, isLowClimb: true }),
      makeSeat(3, "D", 2, { viewScore: 8.6 }),
      makeSeat(4, "D", 3, { viewScore: 9.4 }),
      makeSeat(5, "D", 4, { viewScore: 9.3 }),
      makeSeat(6, "D", 5, { viewScore: 8.5 }),
    ];

    const recs = recommendBestSeats(seats, { partySize: 2, zone: "CENTER" });
    expect(recs.length).toBeGreaterThan(0);
    expect(recs[0].seatCodes).toEqual(["D3", "D4"]);
  });

  it("enforces wheelchair + companion accessibility filters", () => {
    const seats: RecommendableSeat[] = [
      makeSeat(1, "A", 1, { viewScore: 6.1, isWheelchair: true, isCompanion: false }),
      makeSeat(2, "A", 2, { viewScore: 6.4, isWheelchair: false, isCompanion: true }),
      makeSeat(3, "D", 3, { viewScore: 9.5 }),
      makeSeat(4, "D", 4, { viewScore: 9.5 }),
    ];

    const recs = recommendBestSeats(seats, {
      partySize: 2,
      requireWheelchair: true,
      requireCompanion: true,
    });
    expect(recs).toHaveLength(1);
    expect(recs[0].seatCodes).toEqual(["A1", "A2"]);
  });

  it("skips booked seats and enforces max price budget", () => {
    const seats: RecommendableSeat[] = [
      makeSeat(1, "C", 1, { status: "BOOKED" }),
      makeSeat(2, "C", 2, { status: "AVAILABLE", effectivePricePaise: 50000 }),
      makeSeat(3, "C", 3, { status: "AVAILABLE", effectivePricePaise: 50000 }),
      makeSeat(4, "B", 1, { status: "AVAILABLE", effectivePricePaise: 25000 }),
      makeSeat(5, "B", 2, { status: "AVAILABLE", effectivePricePaise: 25000 }),
    ];

    const recs = recommendBestSeats(seats, {
      partySize: 2,
      maxPricePaisePerSeat: 30000,
    });
    expect(recs).toHaveLength(1);
    expect(recs[0].seatCodes).toEqual(["B1", "B2"]);
  });
});
