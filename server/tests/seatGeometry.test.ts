import { describe, expect, it } from "vitest";
import {
  buildStandardAuditoriumLayout,
  generateSeatsAndScores,
} from "../src/utils/seatGeometry.js";

describe("seatGeometry (original 3D auditorium generator & view scoring)", () => {
  it("generates flagship layout seats with unique codes and valid 0-10 scores", () => {
    const spec = buildStandardAuditoriumLayout("flagship");
    const seats = generateSeatsAndScores(spec);

    expect(seats.length).toBe(86);
    const uniqueCodes = new Set(seats.map((s) => s.seatCode));
    expect(uniqueCodes.size).toBe(seats.length);

    for (const seat of seats) {
      expect(seat.viewScore).toBeGreaterThanOrEqual(4.0);
      expect(seat.viewScore).toBeLessThanOrEqual(10.0);
      expect(seat.sightlineScore).toBeGreaterThanOrEqual(4.0);
      expect(seat.sightlineScore).toBeLessThanOrEqual(10.0);
      expect(seat.acousticScore).toBeGreaterThanOrEqual(4.0);
      expect(seat.acousticScore).toBeLessThanOrEqual(10.0);
      expect(seat.distanceScore).toBeGreaterThanOrEqual(3.5);
      expect(seat.distanceScore).toBeLessThanOrEqual(10.0);
      expect(Number.isFinite(seat.posX)).toBe(true);
      expect(Number.isFinite(seat.posY)).toBe(true);
      expect(Number.isFinite(seat.posZ)).toBe(true);
    }
  });

  it("scores center prime/recliner seats higher than far front-corner seats", () => {
    const spec = buildStandardAuditoriumLayout("flagship");
    const seats = generateSeatsAndScores(spec);

    const centerPrime = seats.find((s) => s.seatCode === "F6");
    const frontCorner = seats.find((s) => s.seatCode === "A1");

    expect(centerPrime).toBeDefined();
    expect(frontCorner).toBeDefined();
    expect(centerPrime!.viewScore).toBeGreaterThan(frontCorner!.viewScore);
    expect(frontCorner!.isWheelchair).toBe(true);
    expect(frontCorner!.isLowClimb).toBe(true);
  });

  it("applies upward rake elevation and curved amphitheater Z offsets", () => {
    const spec = buildStandardAuditoriumLayout("boutique");
    const seats = generateSeatsAndScores(spec);

    const rowA = seats.find((s) => s.seatCode === "A4")!;
    const rowF = seats.find((s) => s.seatCode === "F3")!;
    expect(rowF.posY).toBeGreaterThan(rowA.posY);

    const rowDCenter = seats.find((s) => s.seatCode === "D5")!;
    const rowDEdge = seats.find((s) => s.seatCode === "D1")!;
    expect(rowDEdge.posZ).toBeLessThan(rowDCenter.posZ);
  });
});
