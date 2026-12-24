import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ApiClientError, apiRequest } from "../../api/client";
import { AppShell } from "../../components/layout/AppShell";
import { useAuth } from "../../context/AuthContext";

interface SummaryData {
  confirmedBookings: number;
  cancelledBookings: number;
  grossRevenuePaise: number;
  foodRevenuePaise: number;
  commissionPaise: number;
  ownerSharePaise: number;
  bookedSeats: number;
  totalSeats: number;
  occupancyPct: number;
}

interface ForecastRow {
  showId: number;
  movieTitle: string;
  theatreName: string;
  screenName: string;
  startTime: string;
  basePricePaise: number;
  bookedSeats: number;
  totalSeats: number;
  predictedOccupancyPct: number;
  predictedRevenuePaise: number;
  confidenceScore: number;
  demandBand: string;
}

interface PriceSuggestionRow {
  id: number;
  show_id: number;
  movie_title: string;
  theatre_name: string;
  current_base_price_paise: number;
  suggested_base_price_paise: number;
  change_pct: number;
  rationale: string;
  status: string;
}

interface HeatmapCell {
  rowLabel: string;
  seatNumber: number;
  seatCode: string;
  status: string;
  heatValue: number;
  viewScore: number;
}

export function OwnerReportsPage() {
  const { user } = useAuth();
  const [summary, setSummary] = useState<SummaryData | null>(null);
  const [forecasts, setForecasts] = useState<ForecastRow[]>([]);
  const [suggestions, setSuggestions] = useState<PriceSuggestionRow[]>([]);
  const [heatmap, setHeatmap] = useState<HeatmapCell[]>([]);
  const [heatmapShowId, setHeatmapShowId] = useState<number | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    if (!user || (user.role !== "OWNER" && user.role !== "ADMIN")) return;
    try {
      const [sRes, fRes, pRes] = await Promise.all([
        apiRequest<{ summary: SummaryData }>("/mis/reports/summary"),
        apiRequest<{ forecasts: ForecastRow[] }>("/mis/forecasts"),
        apiRequest<{ suggestions: PriceSuggestionRow[] }>("/mis/price-suggestions"),
      ]);
      setSummary(sRes.summary);
      setForecasts(fRes.forecasts);
      setSuggestions(pRes.suggestions);
      if (fRes.forecasts.length > 0 && !heatmapShowId) {
        const firstId = fRes.forecasts[0].showId;
        setHeatmapShowId(firstId);
        const hRes = await apiRequest<{ heatmap: HeatmapCell[] }>(`/mis/reports/heatmap/${firstId}`);
        setHeatmap(hRes.heatmap);
      }
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Failed to load MIS analytics.");
    }
  }, [user, heatmapShowId]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  async function selectHeatmapShow(showId: number) {
    setHeatmapShowId(showId);
    try {
      const hRes = await apiRequest<{ heatmap: HeatmapCell[] }>(`/mis/reports/heatmap/${showId}`);
      setHeatmap(hRes.heatmap);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Failed to load heatmap.");
    }
  }

  async function runForecastEngine() {
    setError(null); setMessage(null);
    try {
      const res = await apiRequest<{ showsAnalyzed: number; generatedSuggestions: number }>("/mis/forecasts/run", {
        method: "POST",
      });
      setMessage(`Analyzed ${res.showsAnalyzed} show(s) and created ${res.generatedSuggestions} price suggestion(s) awaiting approval.`);
      await loadAll();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Forecast run failed.");
    }
  }

  async function decidePrice(id: number, decision: "APPROVED" | "REJECTED") {
    setError(null); setMessage(null);
    try {
      await apiRequest(`/mis/price-suggestions/${id}/decision`, {
        method: "POST",
        body: JSON.stringify({ decision }),
      });
      setMessage(`Price suggestion #${id} ${decision.toLowerCase()}.`);
      await loadAll();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Could not update suggestion.");
    }
  }

  if (!user || (user.role !== "OWNER" && user.role !== "ADMIN")) {
    return (
      <AppShell>
        <div className="sv-card" style={{ maxWidth: "560px", margin: "2rem auto" }}>
          <h1>Owner / Admin MIS Access Required</h1>
          <Link to="/owner/login" className="sv-btn sv-btn-primary">Theatre Owner Login</Link>
        </div>
      </AppShell>
    );
  }

  const heatmapByRow = heatmap.reduce<Record<string, HeatmapCell[]>>((acc, c) => {
    acc[c.rowLabel] = [...(acc[c.rowLabel] ?? []), c];
    return acc;
  }, {});

  return (
    <AppShell>
      <div className="sv-page-head">
        <div>
          <span className="sv-badge sv-badge-accent">SeatVision by 3click · MIS Analytics</span>
          <h1 style={{ marginTop: "0.45rem" }}>Sales, Occupancy, Heatmap &amp; Pricing</h1>
        </div>
        <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
          <button type="button" className="sv-btn sv-btn-primary" onClick={() => void runForecastEngine()}>
            Run Forecast &amp; Suggestions
          </button>
          <a
            href={`${(import.meta.env.VITE_API_URL ?? "").replace(/\/$/, "")}/api/v1/mis/reports/export`}
            className="sv-btn sv-btn-ghost"
          >
            Export CSV
          </a>
        </div>
      </div>

      {error && <div role="alert" className="sv-alert sv-alert-error" style={{ marginTop: "1rem" }}>{error}</div>}
      {message && <div role="status" className="sv-alert sv-alert-success" style={{ marginTop: "1rem" }}>{message}</div>}

      {summary && (
        <div className="sv-kpi-grid">
          <div className="sv-card"><span className="sv-kpi-label">Gross Revenue</span><strong className="sv-kpi-val">₹{Math.round(summary.grossRevenuePaise / 100)}</strong></div>
          <div className="sv-card"><span className="sv-kpi-label">Owner Share</span><strong className="sv-kpi-val">₹{Math.round(summary.ownerSharePaise / 100)}</strong></div>
          <div className="sv-card"><span className="sv-kpi-label">F&amp;B Revenue</span><strong className="sv-kpi-val">₹{Math.round(summary.foodRevenuePaise / 100)}</strong></div>
          <div className="sv-card"><span className="sv-kpi-label">Occupancy</span><strong className="sv-kpi-val">{summary.occupancyPct}%</strong></div>
          <div className="sv-card"><span className="sv-kpi-label">Confirmed Bookings</span><strong className="sv-kpi-val">{summary.confirmedBookings}</strong></div>
        </div>
      )}

      <div className="sv-two-col" style={{ marginTop: "1.5rem" }}>
        <div className="sv-card">
          <h2>Show Demand Forecast</h2>
          <div className="sv-table-wrap">
            <table className="sv-table">
              <thead>
                <tr><th>Show</th><th>Booked</th><th>Predicted</th><th>Band</th><th>Conf.</th></tr>
              </thead>
              <tbody>
                {forecasts.map((f) => (
                  <tr key={f.showId} onClick={() => void selectHeatmapShow(f.showId)} style={{ cursor: "pointer" }}>
                    <td><strong>{f.movieTitle}</strong><br /><small style={{ color: "var(--sv-text-faint)" }}>{f.theatreName}</small></td>
                    <td>{f.bookedSeats}/{f.totalSeats}</td>
                    <td>{f.predictedOccupancyPct}%</td>
                    <td><span className={`sv-badge${f.demandBand === "HIGH" || f.demandBand === "SELLOUT_RISK" ? " sv-badge-accent" : ""}`}>{f.demandBand}</span></td>
                    <td>{Math.round(f.confidenceScore * 100)}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="sv-card">
          <h2>Seat Heatmap {heatmapShowId ? `(Show #${heatmapShowId})` : ""}</h2>
          <p style={{ fontSize: "0.8rem", color: "var(--sv-text-muted)", marginTop: 0 }}>
            Click a show row on the left to inspect fill intensity &amp; View Score density.
          </p>
          <div className="sv-heatmap-grid">
            {Object.entries(heatmapByRow).map(([row, cells]) => (
              <div key={row} className="sv-2d-row">
                <span className="sv-2d-row-label">{row}</span>
                <div className="sv-2d-seats">
                  {cells.map((c) => (
                    <div
                      key={c.seatCode}
                      className="sv-heat-cell"
                      title={`${c.seatCode} · ${c.status} · View ${c.viewScore}/10`}
                      style={{
                        background:
                          c.status === "BOOKED"
                            ? "#e0231c"
                            : c.status === "LOCKED"
                              ? "#d69e2e"
                              : `rgba(224, 35, 28, ${(c.viewScore / 28).toFixed(2)})`,
                      }}
                    >
                      {c.seatNumber}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="sv-card" style={{ marginTop: "1.5rem" }}>
        <h2>Dynamic Price Suggestions (Owner Approval Required)</h2>
        <p style={{ fontSize: "0.86rem", color: "var(--sv-text-muted)", marginTop: 0 }}>
          SeatVision never silently changes ticket prices. Every suggestion stays <code>PENDING</code> until approved by the theatre owner.
        </p>
        {suggestions.length === 0 ? (
          <p style={{ color: "var(--sv-text-faint)" }}>No suggestions yet. Click “Run Forecast &amp; Suggestions” above.</p>
        ) : (
          <div style={{ display: "grid", gap: "0.75rem", marginTop: "0.8rem" }}>
            {suggestions.map((ps) => (
              <div key={ps.id} className="sv-subcard" style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: "0.75rem", alignItems: "center" }}>
                <div>
                  <strong>{ps.movie_title}</strong> — {ps.theatre_name}
                  <div style={{ fontSize: "0.84rem", color: "var(--sv-text-muted)" }}>
                    ₹{Math.round(ps.current_base_price_paise / 100)} →{" "}
                    <strong style={{ color: "var(--sv-ember)" }}>₹{Math.round(ps.suggested_base_price_paise / 100)}</strong>{" "}
                    ({Number(ps.change_pct) > 0 ? `+${ps.change_pct}` : ps.change_pct}%)
                  </div>
                  <div style={{ fontSize: "0.78rem", color: "var(--sv-text-faint)" }}>{ps.rationale}</div>
                </div>
                <div style={{ display: "flex", gap: "0.45rem", alignItems: "center" }}>
                  <span className="sv-badge">{ps.status}</span>
                  {ps.status === "PENDING" && (
                    <>
                      <button type="button" className="sv-btn sv-btn-primary" onClick={() => void decidePrice(ps.id, "APPROVED")}>Approve</button>
                      <button type="button" className="sv-btn sv-btn-ghost" onClick={() => void decidePrice(ps.id, "REJECTED")}>Reject</button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
