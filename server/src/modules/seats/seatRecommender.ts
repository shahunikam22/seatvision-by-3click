export interface RecommendableSeat {
  id: number;
  rowLabel: string;
  seatNumber: number;
  seatCode: string;
  category: "STANDARD" | "PRIME" | "RECLINER" | "VIP";
  status: "AVAILABLE" | "LOCKED" | "BOOKED" | "BLOCKED";
  effectivePricePaise: number;
  posX: number;
  posY: number;
  posZ: number;
  isWheelchair: boolean;
  isCompanion: boolean;
  isAisle: boolean;
  isLowClimb: boolean;
  viewScore: number;
  sightlineScore: number;
  acousticScore: number;
  distanceScore: number;
}

export interface RecommenderCriteria {
  partySize: number;
  maxPricePaisePerSeat?: number;
  zone?: "ANY" | "FRONT" | "CENTER" | "BACK";
  requireWheelchair?: boolean;
  requireCompanion?: boolean;
  requireAisle?: boolean;
  requireLowClimb?: boolean;
}

export interface SeatRecommendation {
  seatIds: number[];
  seatCodes: string[];
  rowLabel: string;
  category: string;
  avgViewScore: number;
  totalPricePaise: number;
  matchScore: number;
  reasons: string[];
}

export function recommendBestSeats(
  seats: RecommendableSeat[],
  criteria: RecommenderCriteria,
): SeatRecommendation[] {
  const {
    partySize,
    maxPricePaisePerSeat,
    zone = "ANY",
    requireWheelchair = false,
    requireCompanion = false,
    requireAisle = false,
    requireLowClimb = false,
  } = criteria;

  if (partySize < 1 || partySize > 10) return [];

  // Group seats by row sorted by seat number
  const byRow = new Map<string, RecommendableSeat[]>();
  for (const seat of seats) {
    const arr = byRow.get(seat.rowLabel) ?? [];
    arr.push(seat);
    byRow.set(seat.rowLabel, arr);
  }

  const rowLabels = Array.from(byRow.keys()).sort((a, b) => a.localeCompare(b));
  const totalRows = Math.max(rowLabels.length, 1);

  const candidates: SeatRecommendation[] = [];

  rowLabels.forEach((rowLabel, rowIdx) => {
    const rowSeats = (byRow.get(rowLabel) ?? []).sort((a, b) => a.seatNumber - b.seatNumber);
    const relDepth = totalRows === 1 ? 0.5 : rowIdx / (totalRows - 1);

    for (let i = 0; i <= rowSeats.length - partySize; i++) {
      const block = rowSeats.slice(i, i + partySize);

      // Must all be available and strictly contiguous by seatNumber
      let contiguousAndFree = true;
      for (let k = 0; k < block.length; k++) {
        if (block[k].status !== "AVAILABLE") {
          contiguousAndFree = false;
          break;
        }
        if (k > 0 && block[k].seatNumber !== block[k - 1].seatNumber + 1) {
          contiguousAndFree = false;
          break;
        }
        if (maxPricePaisePerSeat && block[k].effectivePricePaise > maxPricePaisePerSeat) {
          contiguousAndFree = false;
          break;
        }
      }
      if (!contiguousAndFree) continue;

      if (requireWheelchair && !block.some((s) => s.isWheelchair)) continue;
      if (requireCompanion && !block.some((s) => s.isCompanion)) continue;
      if (requireAisle && !block.some((s) => s.isAisle)) continue;
      if (requireLowClimb && !block.every((s) => s.isLowClimb)) continue;

      const avgView = block.reduce((sum, s) => sum + s.viewScore, 0) / block.length;
      const avgOffsetX = block.reduce((sum, s) => sum + Math.abs(s.posX), 0) / block.length;
      const totalPricePaise = block.reduce((sum, s) => sum + s.effectivePricePaise, 0);
      const centerBonus = Math.max(0, 0.3 - avgOffsetX * 0.12);

      let zoneBonus = 0;
      const reasons: string[] = [];

      if (zone === "FRONT") {
        zoneBonus = relDepth <= 0.38 ? 1.0 : -0.9;
        if (relDepth <= 0.38) reasons.push("Front zone");
      } else if (zone === "CENTER") {
        zoneBonus = relDepth >= 0.3 && relDepth <= 0.72 ? 1.1 : -0.7;
        if (relDepth >= 0.3 && relDepth <= 0.72) reasons.push("Center sweet-spot row");
      } else if (zone === "BACK") {
        zoneBonus = relDepth >= 0.65 ? 1.0 : -0.8;
        if (relDepth >= 0.65) reasons.push("Back elevated view");
      } else if (relDepth >= 0.35 && relDepth <= 0.75) {
        zoneBonus = 0.45;
        reasons.push("Balanced elevation");
      }

      if (avgOffsetX <= 2.2) reasons.push("Near screen center");
      if (block.some((s) => s.isWheelchair)) reasons.push("Includes wheelchair bay");
      if (block.some((s) => s.isCompanion)) reasons.push("Companion seat adjacent");
      if (block.some((s) => s.isAisle)) reasons.push("Aisle access");
      if (block.every((s) => s.isLowClimb)) reasons.push("Low-climb access");
      reasons.push(`Avg View Score ${avgView.toFixed(1)}/10`);

      // Avoid leaving awkward single-seat gap check (small penalty)
      const leftSeat = i > 0 ? rowSeats[i - 1] : null;
      const rightSeat = i + partySize < rowSeats.length ? rowSeats[i + partySize] : null;
      const leftOrphan =
        leftSeat &&
        leftSeat.status === "AVAILABLE" &&
        !leftSeat.isAisle &&
        (i - 2 < 0 || rowSeats[i - 2].status !== "AVAILABLE");
      const rightOrphan =
        rightSeat &&
        rightSeat.status === "AVAILABLE" &&
        !rightSeat.isAisle &&
        (i + partySize + 1 >= rowSeats.length || rowSeats[i + partySize + 1].status !== "AVAILABLE");
      const orphanPenalty = leftOrphan || rightOrphan ? 0.25 : 0;

      const matchScore = Math.round((avgView + zoneBonus + centerBonus - orphanPenalty) * 100) / 100;

      candidates.push({
        seatIds: block.map((s) => s.id),
        seatCodes: block.map((s) => s.seatCode),
        rowLabel,
        category: block[0].category,
        avgViewScore: Math.round(avgView * 10) / 10,
        totalPricePaise,
        matchScore,
        reasons,
      });
    }
  });

  return candidates.sort((a, b) => b.matchScore - a.matchScore || a.totalPricePaise - b.totalPricePaise).slice(0, 5);
}
