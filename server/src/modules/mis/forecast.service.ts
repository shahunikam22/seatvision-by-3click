export interface ForecastInput {
  totalSeats: number;
  bookedSeats: number;
  basePricePaise: number;
  showStartTime: Date;
  createdAt?: Date;
  now?: Date;
  genre: string;
  screenFormat: string;
}

export interface ForecastOutput {
  predictedOccupancyPct: number;
  predictedRevenuePaise: number;
  confidenceScore: number;
  demandBand: "LOW" | "MEDIUM" | "HIGH" | "SELLOUT_RISK";
  factorBreakdown: {
    currentOccupancyPct: number;
    hoursUntilShow: number;
    dayOfWeekFactor: number;
    slotFactor: number;
    formatFactor: number;
    genreFactor: number;
  };
}

export interface PriceSuggestionOutput {
  shouldSuggest: boolean;
  suggestedBasePricePaise: number;
  changePct: number;
  rationale: string;
}

/**
 * Explainable statistical show-demand forecast (no black-box ML dependencies).
 * Combines current booking pace, day-of-week, time slot, format, and genre multipliers.
 */
export function forecastShowDemand(input: ForecastInput): ForecastOutput {
  const now = input.now ?? new Date();
  const totalSeats = Math.max(1, input.totalSeats);
  const currentOcc = Math.min(1, input.bookedSeats / totalSeats);
  const hoursUntil = Math.max(0, (input.showStartTime.getTime() - now.getTime()) / 3600_000);

  const day = input.showStartTime.getDay(); // 0=Sun, 5=Fri, 6=Sat
  const dayOfWeekFactor = day === 0 || day === 6 ? 1.25 : day === 5 ? 1.15 : 0.88;

  const hour = input.showStartTime.getHours();
  const slotFactor = hour >= 18 && hour <= 22 ? 1.22 : hour >= 13 && hour < 18 ? 1.0 : 0.78;

  const formatFactor =
    input.screenFormat === "LARGE_FORMAT" || input.screenFormat === "SPATIAL_AUDIO" ? 1.12 : 1.0;

  const genreLower = input.genre.toLowerCase();
  const genreFactor =
    genreLower.includes("sci-fi") || genreLower.includes("space") || genreLower.includes("thriller")
      ? 1.1
      : 1.0;

  const baselinePct = 42 * dayOfWeekFactor * slotFactor * formatFactor * genreFactor;
  // Blend live occupancy more heavily as showtime approaches
  const timeWeight = Math.max(0.25, Math.min(0.92, 1 - hoursUntil / 96));
  const projectedPct = Math.min(
    99,
    Math.max(currentOcc * 100, currentOcc * 100 * timeWeight + baselinePct * (1 - timeWeight * 0.45)),
  );
  const predictedOccupancyPct = Math.round(projectedPct * 10) / 10;
  const predictedRevenuePaise = Math.round(
    (totalSeats * (predictedOccupancyPct / 100)) * input.basePricePaise * 1.18,
  );
  const confidenceScore = Math.round(Math.min(0.95, 0.52 + timeWeight * 0.4) * 100) / 100;

  const demandBand: ForecastOutput["demandBand"] =
    predictedOccupancyPct >= 86
      ? "SELLOUT_RISK"
      : predictedOccupancyPct >= 66
        ? "HIGH"
        : predictedOccupancyPct >= 42
          ? "MEDIUM"
          : "LOW";

  return {
    predictedOccupancyPct,
    predictedRevenuePaise,
    confidenceScore,
    demandBand,
    factorBreakdown: {
      currentOccupancyPct: Math.round(currentOcc * 1000) / 10,
      hoursUntilShow: Math.round(hoursUntil * 10) / 10,
      dayOfWeekFactor,
      slotFactor,
      formatFactor,
      genreFactor,
    },
  };
}

/**
 * Generates an owner-approval dynamic pricing recommendation.
 * NEVER auto-applies changes to show prices!
 */
export function suggestDynamicPrice(
  basePricePaise: number,
  forecast: ForecastOutput,
): PriceSuggestionOutput {
  if (forecast.demandBand === "SELLOUT_RISK" && forecast.factorBreakdown.hoursUntilShow >= 4) {
    const suggested = Math.round((basePricePaise * 1.15) / 100) * 100;
    return {
      shouldSuggest: suggested !== basePricePaise,
      suggestedBasePricePaise: suggested,
      changePct: 15,
      rationale: `Predicted ${forecast.predictedOccupancyPct}% occupancy (${forecast.demandBand}) with ${forecast.factorBreakdown.hoursUntilShow}h left. Suggest +15% peak adjustment (requires owner approval).`,
    };
  }
  if (forecast.demandBand === "HIGH" && forecast.factorBreakdown.hoursUntilShow >= 12) {
    const suggested = Math.round((basePricePaise * 1.08) / 100) * 100;
    return {
      shouldSuggest: suggested !== basePricePaise,
      suggestedBasePricePaise: suggested,
      changePct: 8,
      rationale: `Strong projected occupancy (${forecast.predictedOccupancyPct}%). Suggest +8% prime demand nudge (requires owner approval).`,
    };
  }
  if (forecast.demandBand === "LOW" && forecast.factorBreakdown.hoursUntilShow >= 8) {
    const suggested = Math.max(10000, Math.round((basePricePaise * 0.9) / 100) * 100);
    return {
      shouldSuggest: suggested !== basePricePaise,
      suggestedBasePricePaise: suggested,
      changePct: -10,
      rationale: `Soft projected demand (${forecast.predictedOccupancyPct}%). Suggest -10% promotional rate to boost fill rate (requires owner approval).`,
    };
  }
  return {
    shouldSuggest: false,
    suggestedBasePricePaise: basePricePaise,
    changePct: 0,
    rationale: "Current price aligns well with forecasted demand.",
  };
}
