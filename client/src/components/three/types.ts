export interface ShowSeat {
  id: number;
  rowLabel: string;
  seatNumber: number;
  seatCode: string;
  category: "STANDARD" | "PRIME" | "RECLINER" | "VIP";
  status: "AVAILABLE" | "LOCKED" | "BOOKED" | "BLOCKED";
  lockExpiresAt?: string | null;
  effectivePricePaise: number;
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

export interface ExitMarker {
  id: string;
  label: string;
  x: number;
  y: number;
  z: number;
}

export interface AuditoriumLayoutConfig {
  screenWidthM: number;
  screenHeightM: number;
  screenDistanceM: number;
  rakeAngleDeg: number;
  curveRadiusM: number;
  exits: ExitMarker[];
}

export interface AccessibilityFilter {
  wheelchair: boolean;
  companion: boolean;
  aisle: boolean;
  lowClimb: boolean;
}

export function seatMatchesFilter(seat: ShowSeat, filter: AccessibilityFilter): boolean {
  if (filter.wheelchair && !seat.isWheelchair) return false;
  if (filter.companion && !seat.isCompanion) return false;
  if (filter.aisle && !seat.isAisle) return false;
  if (filter.lowClimb && !seat.isLowClimb) return false;
  return true;
}

export function hasActiveAccessibilityFilter(filter: AccessibilityFilter): boolean {
  return filter.wheelchair || filter.companion || filter.aisle || filter.lowClimb;
}
