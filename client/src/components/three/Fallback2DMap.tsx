import { useRef, useState, type KeyboardEvent } from "react";
import {
  hasActiveAccessibilityFilter,
  seatMatchesFilter,
  type AccessibilityFilter,
  type ShowSeat,
} from "./types";

interface Fallback2DMapProps {
  seats: ShowSeat[];
  selectedSeatIds: number[];
  recommendedSeatIds: number[];
  filter: AccessibilityFilter;
  onToggleSeat: (seat: ShowSeat) => void;
  onFocusSeat: (seat: ShowSeat) => void;
}

/**
 * Fully keyboard-accessible 2D seat map fallback.
 * Supports Arrow key movement across rows/seats and Enter/Space to select.
 * Uses distinct text/icon symbols alongside color so color is never the sole cue.
 */
export function Fallback2DMap({
  seats,
  selectedSeatIds,
  recommendedSeatIds,
  filter,
  onToggleSeat,
  onFocusSeat,
}: Fallback2DMapProps) {
  const buttonRefs = useRef<Map<string, HTMLButtonElement>>(new Map());
  const [activeCode, setActiveCode] = useState<string>(seats[0]?.seatCode ?? "");

  const byRow = new Map<string, ShowSeat[]>();
  seats.forEach((s) => {
    const arr = byRow.get(s.rowLabel) ?? [];
    arr.push(s);
    byRow.set(s.rowLabel, arr);
  });

  const rowLabels = Array.from(byRow.keys()).sort((a, b) => a.localeCompare(b));
  const filterActive = hasActiveAccessibilityFilter(filter);

  function focusSeatAt(rowIdx: number, seatIdx: number) {
    const clampedRow = Math.max(0, Math.min(rowLabels.length - 1, rowIdx));
    const rowSeats = (byRow.get(rowLabels[clampedRow]) ?? []).sort((a, b) => a.seatNumber - b.seatNumber);
    if (rowSeats.length === 0) return;
    const clampedSeat = Math.max(0, Math.min(rowSeats.length - 1, seatIdx));
    const target = rowSeats[clampedSeat];
    setActiveCode(target.seatCode);
    onFocusSeat(target);
    buttonRefs.current.get(target.seatCode)?.focus();
  }

  function handleKeyDown(e: KeyboardEvent<HTMLButtonElement>, rowIdx: number, seatIdx: number, seat: ShowSeat) {
    switch (e.key) {
      case "ArrowRight":
        e.preventDefault();
        focusSeatAt(rowIdx, seatIdx + 1);
        break;
      case "ArrowLeft":
        e.preventDefault();
        focusSeatAt(rowIdx, seatIdx - 1);
        break;
      case "ArrowDown":
        e.preventDefault();
        focusSeatAt(rowIdx + 1, seatIdx);
        break;
      case "ArrowUp":
        e.preventDefault();
        focusSeatAt(rowIdx - 1, seatIdx);
        break;
      case "Enter":
      case " ":
        e.preventDefault();
        if (seat.status === "AVAILABLE") onToggleSeat(seat);
        break;
    }
  }

  return (
    <div className="sv-2d-wrap" role="region" aria-label="2D accessible seat map">
      <div className="sv-2d-screen" aria-hidden="true">SCREEN THIS WAY</div>
      <p className="sv-field-hint" style={{ textAlign: "center", marginBottom: "0.75rem" }}>
        Use Arrow keys to navigate seats, Enter or Space to select.
      </p>

      <div className="sv-2d-grid">
        {rowLabels.map((label, rIdx) => {
          const rowSeats = (byRow.get(label) ?? []).sort((a, b) => a.seatNumber - b.seatNumber);
          return (
            <div key={label} className="sv-2d-row" role="group" aria-label={`Row ${label}`}>
              <span className="sv-2d-row-label" aria-hidden="true">{label}</span>
              <div className="sv-2d-seats">
                {rowSeats.map((seat, sIdx) => {
                  const selected = selectedSeatIds.includes(seat.id);
                  const recommended = recommendedSeatIds.includes(seat.id);
                  const dimmed = filterActive && !seatMatchesFilter(seat, filter);
                  const disabled = seat.status !== "AVAILABLE";

                  const cls = [
                    "sv-seat-btn",
                    selected ? "is-selected" : "",
                    recommended && !selected ? "is-recommended" : "",
                    seat.status === "BOOKED" ? "is-booked" : "",
                    seat.status === "LOCKED" ? "is-locked" : "",
                    seat.isWheelchair ? "is-wheelchair" : "",
                    dimmed ? "is-dimmed" : "",
                  ]
                    .filter(Boolean)
                    .join(" ");

                  const badgeText = seat.status === "BOOKED"
                    ? "×"
                    : seat.status === "LOCKED"
                      ? "◷"
                      : seat.isWheelchair
                        ? "♿"
                        : seat.seatNumber;

                  const ariaLabel = [
                    `Seat ${seat.seatCode}`,
                    seat.category,
                    `Rs ${Math.round(seat.effectivePricePaise / 100)}`,
                    `View score ${seat.viewScore} of 10`,
                    seat.status,
                    selected ? "selected" : "",
                    recommended ? "recommended" : "",
                    seat.isWheelchair ? "wheelchair accessible" : "",
                    seat.isCompanion ? "companion seat" : "",
                    seat.isAisle ? "aisle" : "",
                    seat.isLowClimb ? "low climb" : "",
                  ]
                    .filter(Boolean)
                    .join(", ");

                  return (
                    <button
                      key={seat.id}
                      ref={(el) => {
                        if (el) buttonRefs.current.set(seat.seatCode, el);
                      }}
                      type="button"
                      className={cls}
                      tabIndex={activeCode === seat.seatCode ? 0 : -1}
                      aria-label={ariaLabel}
                      aria-pressed={selected}
                      aria-disabled={disabled}
                      onFocus={() => {
                        setActiveCode(seat.seatCode);
                        onFocusSeat(seat);
                      }}
                      onClick={() => {
                        onFocusSeat(seat);
                        if (!disabled) onToggleSeat(seat);
                      }}
                      onKeyDown={(e) => handleKeyDown(e, rIdx, sIdx, seat)}
                    >
                      {badgeText}
                    </button>
                  );
                })}
              </div>
              <span className="sv-2d-row-label" aria-hidden="true">{label}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
