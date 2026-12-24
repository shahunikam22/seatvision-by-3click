import type { ShowSeat } from "./types";

function ScoreBar({ label, value }: { label: string; value: number }) {
  const pct = Math.max(0, Math.min(100, (value / 10) * 100));
  return (
    <div className="sv-score-row">
      <span>{label}</span>
      <div className="sv-score-track" aria-hidden="true">
        <i style={{ width: `${pct}%` }} />
      </div>
      <strong>{value.toFixed(1)}</strong>
    </div>
  );
}

export function ViewScoreHUD({ seat }: { seat: ShowSeat | null }) {
  if (!seat) {
    return (
      <div className="sv-subcard">
        <span className="sv-badge">View Score / 10</span>
        <p style={{ color: "var(--sv-text-muted)", fontSize: "0.86rem", margin: "0.55rem 0 0" }}>
          Click or focus any seat to inspect its View Score, sightline comfort, surround acoustics, and accessibility details.
        </p>
      </div>
    );
  }

  return (
    <div className="sv-subcard" aria-live="polite">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.5rem" }}>
        <div>
          <span className="sv-badge sv-badge-accent">{seat.category}</span>
          <h3 style={{ margin: "0.45rem 0 0", fontSize: "1.25rem" }}>Seat {seat.seatCode}</h3>
        </div>
        <div className="sv-view-score-big" aria-label={`View score ${seat.viewScore} out of 10`}>
          <span>{seat.viewScore.toFixed(1)}</span>
          <small>/ 10</small>
        </div>
      </div>

      <div style={{ marginTop: "0.75rem", display: "grid", gap: "0.4rem" }}>
        <ScoreBar label="Sightline" value={seat.sightlineScore} />
        <ScoreBar label="Acoustics" value={seat.acousticScore} />
        <ScoreBar label="Distance" value={seat.distanceScore} />
      </div>

      <div style={{ display: "flex", flexWrap: "wrap", gap: "0.35rem", marginTop: "0.75rem" }}>
        <span className="sv-badge">₹{Math.round(seat.effectivePricePaise / 100)}</span>
        <span className="sv-badge">{seat.status}</span>
        {seat.isWheelchair && <span className="sv-badge sv-badge-blue">Wheelchair Bay</span>}
        {seat.isCompanion && <span className="sv-badge">Companion</span>}
        {seat.isAisle && <span className="sv-badge">Aisle</span>}
        {seat.isLowClimb && <span className="sv-badge">Low-Climb</span>}
      </div>
    </div>
  );
}
