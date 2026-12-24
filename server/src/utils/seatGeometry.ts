export type SeatCategory = "STANDARD" | "PRIME" | "RECLINER" | "VIP";

export interface ScreenLayoutSpec {
  screenWidthM: number;
  screenHeightM: number;
  screenDistanceM: number;
  rakeAngleDeg: number;
  curveRadiusM: number;
  rows: Array<{
    label: string;
    seatCount: number;
    category: SeatCategory;
    priceMultiplier: number;
    aislesAfter?: number[];
    wheelchairSeats?: number[];
    companionSeats?: number[];
    lowClimb?: boolean;
  }>;
  exits: Array<{
    id: string;
    label: string;
    x: number;
    y: number;
    z: number;
  }>;
}

export interface GeneratedSeat {
  rowLabel: string;
  seatNumber: number;
  seatCode: string;
  category: SeatCategory;
  priceMultiplier: number;
  posX: number;
  posY: number;
  posZ: number;
  rotY: number;
  isWheelchair: boolean;
  isCompanion: boolean;
  isAisle: boolean;
  isLowClimb: boolean;
  viewScore: number;
  sightlineScore: number;
  acousticScore: number;
  distanceScore: number;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function round1(v: number): number {
  return Math.round(v * 10) / 10;
}

function round3(v: number): number {
  return Math.round(v * 1000) / 1000;
}

function round4(v: number): number {
  return Math.round(v * 10000) / 10000;
}

/**
 * Generates original 3D auditorium seat coordinates and mathematically derived
 * View, Sightline, Acoustic, and Distance scores out of 10.
 *
 * Screen sits at z = 0, centered at x = 0, bottom edge at y = 1.6m.
 * Seating rows extend toward +z, climbing along y according to rakeAngleDeg.
 */
export function generateSeatsAndScores(spec: ScreenLayoutSpec): GeneratedSeat[] {
  const seats: GeneratedSeat[] = [];
  const rowPitchM = 1.15;
  const seatPitchM = 0.68;
  const aisleGapM = 1.1;
  const screenCenterY = 1.6 + spec.screenHeightM * 0.5;
  const rakeRad = (spec.rakeAngleDeg * Math.PI) / 180;
  const totalRows = spec.rows.length;

  // Ideal viewing distance sits ~1.35x screen width (SMPTE / THX sweet spot)
  const idealDistanceM = spec.screenWidthM * 1.15;
  const idealAcousticZ = spec.screenDistanceM + totalRows * rowPitchM * 0.62;

  spec.rows.forEach((row, rowIdx) => {
    const aisles = new Set(row.aislesAfter ?? []);
    const wheelchairs = new Set(row.wheelchairSeats ?? []);
    const companions = new Set(row.companionSeats ?? []);

    // Compute total width including aisle gaps so the row is horizontally centered
    const gapCount = [...aisles].filter((n) => n >= 1 && n < row.seatCount).length;
    const totalRowWidth = (row.seatCount - 1) * seatPitchM + gapCount * aisleGapM;

    const baseZ = spec.screenDistanceM + rowIdx * rowPitchM;
    const baseY = rowIdx * rowPitchM * Math.tan(rakeRad);

    let cursorX = -totalRowWidth / 2;

    for (let s = 1; s <= row.seatCount; s++) {
      const x = cursorX;
      // Gentle amphitheater arc curving seats near the edges slightly forward toward the screen
      const curveOffsetZ =
        spec.curveRadiusM > 0 ? -(x * x) / (2 * Math.max(spec.curveRadiusM, 14)) : 0;
      const z = baseZ + curveOffsetZ;
      const y = baseY;

      // Face slightly inward toward screen center (0, screenCenterY, 0)
      const rotY = Math.atan2(-x, z);

      // Horizontal viewing angle penalty (ideal <= 18 deg off center)
      const horizAngleDeg = Math.abs((Math.atan2(x, z) * 180) / Math.PI);
      const horizFactor = clamp(10 - Math.max(0, horizAngleDeg - 10) * 0.14, 4.0, 10);

      // Distance ratio penalty (screen-width relative)
      const radialDist = Math.hypot(x, z);
      const distDelta = Math.abs(radialDist - idealDistanceM) / Math.max(idealDistanceM, 1);
      const distanceScore = round1(clamp(10 - distDelta * 7.2, 3.8, 10));

      // Vertical sightline / neck tilt comfort
      const eyeY = y + 1.15;
      const vertAngleDeg = Math.abs((Math.atan2(screenCenterY - eyeY, z) * 180) / Math.PI);
      const sightlineBonus = row.category === "RECLINER" || row.category === "VIP" ? 0.5 : 0;
      const sightlineScore = round1(
        clamp(10 - Math.max(0, vertAngleDeg - 8) * 0.24 + sightlineBonus, 4.0, 10),
      );

      // Acoustic sweet spot (2/3 back, centered between side surround arrays)
      const acousticDist = Math.hypot(x * 1.15, z - idealAcousticZ);
      const acousticScore = round1(clamp(10 - acousticDist * 0.34, 4.8, 10));

      // Weighted overall score out of 10
      const viewScore = round1(
        clamp(
          horizFactor * 0.32 + distanceScore * 0.28 + sightlineScore * 0.26 + acousticScore * 0.14,
          4.0,
          9.9,
        ),
      );

      const isAisle = s === 1 || s === row.seatCount || aisles.has(s) || aisles.has(s - 1);

      seats.push({
        rowLabel: row.label,
        seatNumber: s,
        seatCode: `${row.label}${s}`,
        category: row.category,
        priceMultiplier: row.priceMultiplier,
        posX: round3(x),
        posY: round3(y),
        posZ: round3(z),
        rotY: round4(rotY),
        isWheelchair: wheelchairs.has(s),
        isCompanion: companions.has(s),
        isAisle,
        isLowClimb: Boolean(row.lowClimb ?? rowIdx <= 1),
        viewScore,
        sightlineScore,
        acousticScore,
        distanceScore,
      });

      cursorX += seatPitchM + (aisles.has(s) ? aisleGapM : 0);
    }
  });

  return seats;
}

export function buildStandardAuditoriumLayout(
  variant: "flagship" | "boutique",
): ScreenLayoutSpec {
  if (variant === "boutique") {
    return {
      screenWidthM: 11.5,
      screenHeightM: 5.0,
      screenDistanceM: 4.8,
      rakeAngleDeg: 11,
      curveRadiusM: 26,
      rows: [
        { label: "A", seatCount: 8, category: "STANDARD", priceMultiplier: 0.9, aislesAfter: [4], lowClimb: true, wheelchairSeats: [1, 8], companionSeats: [2, 7] },
        { label: "B", seatCount: 8, category: "STANDARD", priceMultiplier: 1.0, aislesAfter: [4], lowClimb: true },
        { label: "C", seatCount: 10, category: "PRIME", priceMultiplier: 1.25, aislesAfter: [5] },
        { label: "D", seatCount: 10, category: "PRIME", priceMultiplier: 1.3, aislesAfter: [5] },
        { label: "E", seatCount: 8, category: "RECLINER", priceMultiplier: 1.65, aislesAfter: [4] },
        { label: "F", seatCount: 6, category: "VIP", priceMultiplier: 2.0, aislesAfter: [3] },
      ],
      exits: [
        { id: "EX-FL", label: "Front Left Exit", x: -6.8, y: 0.1, z: 2.8 },
        { id: "EX-FR", label: "Front Right Exit", x: 6.8, y: 0.1, z: 2.8 },
        { id: "EX-BR", label: "Rear Right Exit", x: 6.8, y: 1.15, z: 11.4 },
      ],
    };
  }

  return {
    screenWidthM: 15.0,
    screenHeightM: 6.4,
    screenDistanceM: 5.5,
    rakeAngleDeg: 13,
    curveRadiusM: 32,
    rows: [
      { label: "A", seatCount: 10, category: "STANDARD", priceMultiplier: 0.85, aislesAfter: [5], lowClimb: true, wheelchairSeats: [1, 10], companionSeats: [2, 9] },
      { label: "B", seatCount: 10, category: "STANDARD", priceMultiplier: 0.95, aislesAfter: [5], lowClimb: true },
      { label: "C", seatCount: 12, category: "STANDARD", priceMultiplier: 1.0, aislesAfter: [3, 9] },
      { label: "D", seatCount: 12, category: "PRIME", priceMultiplier: 1.2, aislesAfter: [3, 9] },
      { label: "E", seatCount: 12, category: "PRIME", priceMultiplier: 1.25, aislesAfter: [3, 9] },
      { label: "F", seatCount: 12, category: "PRIME", priceMultiplier: 1.3, aislesAfter: [3, 9] },
      { label: "G", seatCount: 10, category: "RECLINER", priceMultiplier: 1.65, aislesAfter: [5] },
      { label: "H", seatCount: 8, category: "VIP", priceMultiplier: 2.05, aislesAfter: [4] },
    ],
    exits: [
      { id: "EX-FL", label: "Front Left Exit", x: -8.6, y: 0.1, z: 3.1 },
      { id: "EX-FR", label: "Front Right Exit", x: 8.6, y: 0.1, z: 3.1 },
      { id: "EX-BL", label: "Rear Left Exit", x: -8.6, y: 1.85, z: 14.3 },
      { id: "EX-BR", label: "Rear Right Exit", x: 8.6, y: 1.85, z: 14.3 },
    ],
  };
}
