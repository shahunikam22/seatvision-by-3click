import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ApiClientError, apiRequest } from "../api/client";
import { getSocket, type SeatUpdateEvent } from "../api/socket";
import { FoodPicker, type FoodItem } from "../components/booking/FoodPicker";
import { AppShell } from "../components/layout/AppShell";
import { Auditorium3D, type CameraMode } from "../components/three/Auditorium3D";
import { Fallback2DMap } from "../components/three/Fallback2DMap";
import type {
  AccessibilityFilter,
  AuditoriumLayoutConfig,
  ShowSeat,
} from "../components/three/types";
import { ViewScoreHUD } from "../components/three/ViewScoreHUD";
import { useAuth } from "../context/AuthContext";
import { useReducedMotion } from "../context/ReducedMotionContext";
import { buildDemoAuditoriumSeats, DEMO_LAYOUT_CONFIG, DEMO_MOVIES } from "../data/demoCatalog";

interface ShowMeta {
  id: number;
  startTime: string;
  basePricePaise: number;
  movieTitle: string;
  language: string;
  durationMin: number;
  theatreId: number;
  theatreName: string;
  city: string;
  screenName: string;
  screenFormat: string;
  layoutConfig: AuditoriumLayoutConfig;
}

interface Recommendation {
  seatIds: number[];
  seatCodes: string[];
  rowLabel: string;
  category: string;
  avgViewScore: number;
  totalPricePaise: number;
  reasons: string[];
}

interface ActiveLock {
  showId: number;
  lockToken: string;
  seatIds: number[];
  seatCodes: string[];
  lockExpiresAt: string;
  totalSeatsPaise: number;
}

function formatCountdown(ms: number): string {
  const sec = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function SeatBookingPage() {
  const { showId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { reducedMotion } = useReducedMotion();

  const [show, setShow] = useState<ShowMeta | null>(null);
  const [seats, setSeats] = useState<ShowSeat[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const [viewMode, setViewMode] = useState<"3D" | "2D">("3D");
  const [webglFailed, setWebglFailed] = useState(false);
  const [cameraMode, setCameraMode] = useState<CameraMode>("OVERVIEW");

  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [focusedSeat, setFocusedSeat] = useState<ShowSeat | null>(null);
  const [filter, setFilter] = useState<AccessibilityFilter>({
    wheelchair: false,
    companion: false,
    aisle: false,
    lowClimb: false,
  });

  // Recommender state
  const [partySize, setPartySize] = useState(2);
  const [zone, setZone] = useState<"ANY" | "FRONT" | "CENTER" | "BACK">("CENTER");
  const [maxPriceRupees, setMaxPriceRupees] = useState("");
  const [recommendations, setRecommendations] = useState<Recommendation[]>([]);
  const [recLoading, setRecLoading] = useState(false);
  const [recNote, setRecNote] = useState<string | null>(null);

  // Module 6: Lock, Food Pre-Order & Waitlist
  const [activeLock, setActiveLock] = useState<ActiveLock | null>(null);
  const [remainingMs, setRemainingMs] = useState(0);
  const [lockLoading, setLockLoading] = useState(false);
  const [foodCatalog, setFoodCatalog] = useState<FoodItem[]>([]);
  const [foodQty, setFoodQty] = useState<Record<number, number>>({});
  const [waitlistSeats, setWaitlistSeats] = useState(2);
  const [waitlistMsg, setWaitlistMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!showId) return;
    setLoading(true);
    apiRequest<{ show: ShowMeta; seats: ShowSeat[] }>(`/shows/${showId}/seats`)
      .then((d) => {
        setShow(d.show);
        setSeats(d.seats);
        setError(null);
      })
      .catch(() => {
        const movie = DEMO_MOVIES[0];
        setShow({
          id: Number(showId),
          startTime: new Date(Date.now() + 3 * 3600_000).toISOString(),
          basePricePaise: 28000,
          movieTitle: movie.title,
          language: movie.language,
          durationMin: movie.durationMin,
          theatreId: 1,
          theatreName: "Sahyadri Vista — Kothrud",
          city: "Pune",
          screenName: "Audi 1 — Crimson Hall",
          screenFormat: "LARGE_FORMAT",
          layoutConfig: DEMO_LAYOUT_CONFIG,
        });
        setSeats(buildDemoAuditoriumSeats());
        setError(null);
        setStatusMsg("Preview 3D auditorium loaded! Click any seat to inspect View Score / 10 & Seat POV.");
      })
      .finally(() => setLoading(false));
  }, [showId]);

  // Live Socket.IO seat delta updates
  useEffect(() => {
    const id = Number(showId);
    if (!id) return;
    const socket = getSocket();
    socket.emit("show:join", id);

    const onSeatUpdate = (ev: SeatUpdateEvent) => {
      if (ev.showId !== id) return;
      const changed = new Set(ev.seatIds);
      setSeats((prev) =>
        prev.map((s) => (changed.has(s.id) ? { ...s, status: ev.status, lockExpiresAt: ev.lockExpiresAt } : s)),
      );
      if (ev.status !== "AVAILABLE") {
        setSelectedIds((prev) => prev.filter((sid) => !changed.has(sid) || activeLock?.seatIds.includes(sid)));
      }
    };

    socket.on("seat:updated", onSeatUpdate);
    return () => {
      socket.emit("show:leave", id);
      socket.off("seat:updated", onSeatUpdate);
    };
  }, [showId, activeLock?.seatIds]);

  // Countdown timer for active temporary lock
  useEffect(() => {
    if (!activeLock) {
      setRemainingMs(0);
      return;
    }
    const tick = () => {
      const diff = new Date(activeLock.lockExpiresAt).getTime() - Date.now();
      if (diff <= 0) {
        setActiveLock(null);
        setStatusMsg("Your temporary seat lock expired. Please lock seats again.");
        setRemainingMs(0);
      } else {
        setRemainingMs(diff);
      }
    };
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [activeLock]);

  const selectedSeats = useMemo(
    () => seats.filter((s) => selectedIds.includes(s.id)),
    [seats, selectedIds],
  );
  const recommendedIds = useMemo(() => recommendations[0]?.seatIds ?? [], [recommendations]);

  const seatsSubtotalPaise = activeLock
    ? activeLock.totalSeatsPaise
    : selectedSeats.reduce((sum, s) => sum + s.effectivePricePaise, 0);

  const foodSubtotalPaise = foodCatalog.reduce(
    (sum, item) => sum + (foodQty[item.id] ?? 0) * item.pricePaise,
    0,
  );
  const estTotalPaise = seatsSubtotalPaise + foodSubtotalPaise;
  const availableCount = seats.filter((s) => s.status === "AVAILABLE").length;

  function toggleSeat(seat: ShowSeat) {
    if (activeLock) return;
    if (seat.status !== "AVAILABLE") return;
    setSelectedIds((prev) => {
      if (prev.includes(seat.id)) return prev.filter((id) => id !== seat.id);
      if (prev.length >= 10) return prev;
      return [...prev, seat.id];
    });
  }

  async function handleLockSeats() {
    if (!showId) return;
    if (!user || user.role !== "CUSTOMER") {
      setError("Please sign in with a customer account to lock seats.");
      navigate("/login");
      return;
    }
    setLockLoading(true);
    setError(null);
    setStatusMsg(null);
    try {
      const res = await apiRequest<{ lock: ActiveLock }>(`/shows/${showId}/locks`, {
        method: "POST",
        body: JSON.stringify({ seatIds: selectedIds }),
      });
      setActiveLock(res.lock);
      setStatusMsg(`Seats locked: ${res.lock.seatCodes.join(", ")}. Complete snacks & checkout before the timer ends.`);
      window.sessionStorage.setItem(
        `sv_checkout_${showId}`,
        JSON.stringify({ lock: res.lock, foodQty }),
      );
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Could not lock selected seats.");
    } finally {
      setLockLoading(false);
    }
  }

  async function handleReleaseLock() {
    if (!showId || !activeLock) return;
    setLockLoading(true);
    try {
      await apiRequest(`/shows/${showId}/locks/${activeLock.lockToken}`, { method: "DELETE" });
      setActiveLock(null);
      setStatusMsg("Seat lock released.");
      window.sessionStorage.removeItem(`sv_checkout_${showId}`);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Could not release seat lock.");
    } finally {
      setLockLoading(false);
    }
  }

  async function handleJoinWaitlist() {
    if (!showId) return;
    if (!user || user.role !== "CUSTOMER") {
      navigate("/login");
      return;
    }
    setWaitlistMsg(null);
    try {
      const res = await apiRequest<{ message: string }>("/waitlist", {
        method: "POST",
        body: JSON.stringify({
          showId: Number(showId),
          seatCount: waitlistSeats,
          preferredCategory: "ANY",
          requireWheelchair: filter.wheelchair,
        }),
      });
      setWaitlistMsg(res.message);
    } catch (err) {
      setWaitlistMsg(err instanceof ApiClientError ? err.message : "Could not join waitlist.");
    }
  }

  async function runRecommender() {
    if (!showId) return;
    setRecLoading(true);
    setRecNote(null);
    try {
      const data = await apiRequest<{ recommendations: Recommendation[] }>(
        `/shows/${showId}/recommend`,
        {
          method: "POST",
          body: JSON.stringify({
            partySize,
            zone,
            maxPricePaisePerSeat: maxPriceRupees ? Math.round(Number(maxPriceRupees) * 100) : undefined,
            requireWheelchair: filter.wheelchair,
            requireCompanion: filter.companion,
            requireAisle: filter.aisle,
            requireLowClimb: filter.lowClimb,
          }),
        },
      );
      setRecommendations(data.recommendations);
      if (data.recommendations.length === 0) {
        setRecNote("No contiguous seats match those exact filters.");
      }
    } catch (err) {
      setRecNote(err instanceof ApiClientError ? err.message : "Could not run recommender.");
    } finally {
      setRecLoading(false);
    }
  }

  function persistCheckoutAndGo() {
    if (!showId || !activeLock) return;
    window.sessionStorage.setItem(
      `sv_checkout_${showId}`,
      JSON.stringify({ lock: activeLock, foodQty }),
    );
    navigate(`/checkout/${showId}`);
  }

  return (
    <AppShell>
      <div className="sv-stepper" aria-label="Booking progress">
        <span className="sv-step">1. Movie</span>
        <span className="sv-step">2. Show</span>
        <span className="sv-step active">3. Seats (3D / 2D)</span>
        <span className="sv-step">4. Payment</span>
        <span className="sv-step">5. Ticket</span>
      </div>

      {loading && <p style={{ color: "var(--sv-text-muted)" }}>Loading 3D auditorium...</p>}
      {error && <div role="alert" className="sv-alert sv-alert-error" style={{ marginBottom: "0.75rem" }}>{error}</div>}
      {statusMsg && <div role="status" className="sv-alert sv-alert-success" style={{ marginBottom: "0.75rem" }}>{statusMsg}</div>}

      {show && (
        <>
          <div className="sv-page-head">
            <div>
              <span className="sv-badge sv-badge-accent">{show.screenFormat.replaceAll("_", " ")}</span>
              <h1 style={{ marginTop: "0.45rem" }}>{show.movieTitle}</h1>
              <p style={{ color: "var(--sv-text-muted)", margin: 0 }}>
                {show.theatreName} ({show.city}) · {show.screenName} · {availableCount} seats free
              </p>
            </div>
            <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap", alignItems: "center" }}>
              {activeLock && (
                <span className="sv-badge sv-badge-accent" aria-live="polite">
                  Hold expires in {formatCountdown(remainingMs)}
                </span>
              )}
              <button
                type="button"
                className={`sv-btn ${viewMode === "3D" ? "sv-btn-primary" : "sv-btn-ghost"}`}
                onClick={() => setViewMode("3D")}
                disabled={webglFailed}
              >
                3D View
              </button>
              <button
                type="button"
                className={`sv-btn ${viewMode === "2D" ? "sv-btn-primary" : "sv-btn-ghost"}`}
                onClick={() => setViewMode("2D")}
              >
                2D Seat Map
              </button>
            </div>
          </div>

          {webglFailed && (
            <div role="status" className="sv-alert sv-alert-error" style={{ marginTop: "0.85rem" }}>
              WebGL 3D view is unavailable. Using the keyboard-accessible 2D seat map instead.
            </div>
          )}

          <div className="sv-toolbar">
            <div className="sv-legend" aria-label="Seat legend">
              <span><i className="sv-dot sv-dot-avail" />Available</span>
              <span><i className="sv-dot sv-dot-sel" />Selected</span>
              <span><i className="sv-dot sv-dot-rec" />Recommended</span>
              <span><i className="sv-dot sv-dot-lock" />Locked</span>
              <span><i className="sv-dot sv-dot-book" />Booked</span>
              <span><i className="sv-dot sv-dot-ada" />Wheelchair</span>
            </div>

            {viewMode === "3D" && (
              <div style={{ display: "flex", gap: "0.4rem", flexWrap: "wrap" }}>
                <button type="button" className={`sv-tab${cameraMode === "OVERVIEW" ? " active" : ""}`} onClick={() => setCameraMode("OVERVIEW")}>Overview</button>
                <button type="button" className={`sv-tab${cameraMode === "BALCONY" ? " active" : ""}`} onClick={() => setCameraMode("BALCONY")}>Center View</button>
                <button
                  type="button"
                  className={`sv-tab${cameraMode === "POV" ? " active" : ""}`}
                  disabled={!focusedSeat}
                  onClick={() => setCameraMode("POV")}
                >
                  Seat POV {focusedSeat ? `(${focusedSeat.seatCode})` : ""}
                </button>
              </div>
            )}
          </div>

          <div className="sv-seat-workspace">
            <div style={{ display: "grid", gap: "1rem" }}>
              <div className="sv-viewport-card">
                {viewMode === "3D" ? (
                  <Auditorium3D
                    seats={seats}
                    layoutConfig={show.layoutConfig}
                    selectedSeatIds={activeLock ? activeLock.seatIds : selectedIds}
                    recommendedSeatIds={recommendedIds}
                    focusedSeat={focusedSeat}
                    filter={filter}
                    cameraMode={cameraMode}
                    reducedMotion={reducedMotion}
                    onToggleSeat={toggleSeat}
                    onFocusSeat={setFocusedSeat}
                    onWebGLFailed={() => { setWebglFailed(true); setViewMode("2D"); }}
                  />
                ) : (
                  <Fallback2DMap
                    seats={seats}
                    selectedSeatIds={activeLock ? activeLock.seatIds : selectedIds}
                    recommendedSeatIds={recommendedIds}
                    filter={filter}
                    onToggleSeat={toggleSeat}
                    onFocusSeat={setFocusedSeat}
                  />
                )}
              </div>

              {activeLock && (
                <div className="sv-card">
                  <h2 style={{ fontSize: "1.15rem" }}>Pre-Order Food & Beverages (Optional)</h2>
                  <p style={{ fontSize: "0.84rem", color: "var(--sv-text-muted)", marginTop: 0 }}>
                    Bundle snacks now and skip the interval queue.
                  </p>
                  <FoodPicker
                    theatreId={show.theatreId}
                    quantities={foodQty}
                    onItemsLoaded={setFoodCatalog}
                    onChangeQuantity={(id, qty) => setFoodQty((prev) => ({ ...prev, [id]: qty }))}
                  />
                </div>
              )}
            </div>

            <aside className="sv-seat-sidebar" aria-label="Seat tools and checkout summary">
              <ViewScoreHUD seat={focusedSeat} />

              <div className="sv-subcard">
                <h3 style={{ fontSize: "1rem", marginBottom: "0.55rem" }}>Accessibility Filters</h3>
                <div className="sv-check-grid">
                  <label><input type="checkbox" checked={filter.wheelchair} onChange={(e) => setFilter((f) => ({ ...f, wheelchair: e.target.checked }))} /> Wheelchair bay</label>
                  <label><input type="checkbox" checked={filter.companion} onChange={(e) => setFilter((f) => ({ ...f, companion: e.target.checked }))} /> Companion seat</label>
                  <label><input type="checkbox" checked={filter.aisle} onChange={(e) => setFilter((f) => ({ ...f, aisle: e.target.checked }))} /> Aisle access</label>
                  <label><input type="checkbox" checked={filter.lowClimb} onChange={(e) => setFilter((f) => ({ ...f, lowClimb: e.target.checked }))} /> Low-climb row</label>
                </div>
              </div>

              {!activeLock && (
                <div className="sv-subcard">
                  <h3 style={{ fontSize: "1rem", marginBottom: "0.55rem" }}>Seat Recommender</h3>
                  <div className="sv-form-row">
                    <div className="sv-field">
                      <label htmlFor="rec-size">Seats</label>
                      <input id="rec-size" type="number" min={1} max={10} className="sv-input" value={partySize} onChange={(e) => setPartySize(Number(e.target.value))} />
                    </div>
                    <div className="sv-field">
                      <label htmlFor="rec-zone">Zone</label>
                      <select id="rec-zone" className="sv-input" value={zone} onChange={(e) => setZone(e.target.value as "ANY" | "FRONT" | "CENTER" | "BACK")}>
                        <option value="ANY">Any</option>
                        <option value="CENTER">Center</option>
                        <option value="BACK">Back</option>
                        <option value="FRONT">Front</option>
                      </select>
                    </div>
                  </div>
                  <div className="sv-field" style={{ marginTop: "0.55rem" }}>
                    <label htmlFor="rec-budget">Max ₹ per seat</label>
                    <input id="rec-budget" type="number" min={50} className="sv-input" placeholder="e.g. 400" value={maxPriceRupees} onChange={(e) => setMaxPriceRupees(e.target.value)} />
                  </div>
                  <button type="button" className="sv-btn sv-btn-ghost" style={{ width: "100%", marginTop: "0.65rem" }} onClick={() => void runRecommender()} disabled={recLoading}>
                    {recLoading ? "Scoring..." : "Find Best Seats"}
                  </button>
                  {recNote && <p style={{ fontSize: "0.82rem", color: "var(--sv-text-muted)", marginTop: "0.5rem" }}>{recNote}</p>}
                  {recommendations.slice(0, 2).map((rec, idx) => (
                    <div key={rec.seatCodes.join("-")} className="sv-rec-item">
                      <div>
                        <strong>#{idx + 1} · {rec.seatCodes.join(", ")}</strong>
                        <div style={{ fontSize: "0.78rem", color: "var(--sv-text-muted)" }}>
                          {rec.avgViewScore.toFixed(1)}/10 · ₹{Math.round(rec.totalPricePaise / 100)}
                        </div>
                      </div>
                      <button
                        type="button"
                        className="sv-btn sv-btn-primary"
                        style={{ padding: "0.35rem 0.6rem", fontSize: "0.8rem" }}
                        onClick={() => setSelectedIds(rec.seatIds)}
                      >
                        Apply
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <div className="sv-subcard">
                <h3 style={{ fontSize: "1rem", marginBottom: "0.45rem" }}>
                  {activeLock ? `Locked: ${activeLock.seatCodes.join(", ")}` : `Selected Seats (${selectedSeats.length})`}
                </h3>
                <div style={{ fontSize: "0.86rem", color: "var(--sv-text-muted)" }}>
                  Seats: ₹{Math.round(seatsSubtotalPaise / 100)}
                  {foodSubtotalPaise > 0 && ` · Food: ₹${Math.round(foodSubtotalPaise / 100)}`}
                </div>
                <div style={{ fontSize: "1.2rem", marginTop: "0.2rem" }}>
                  Est. Subtotal: <strong>₹{Math.round(estTotalPaise / 100)}</strong>
                </div>

                {!activeLock ? (
                  <button
                    type="button"
                    className="sv-btn sv-btn-primary"
                    style={{ width: "100%", marginTop: "0.75rem" }}
                    disabled={selectedIds.length === 0 || lockLoading}
                    onClick={() => void handleLockSeats()}
                  >
                    {lockLoading ? "Locking..." : "Lock Seats & Add Snacks"}
                  </button>
                ) : (
                  <div style={{ display: "grid", gap: "0.5rem", marginTop: "0.75rem" }}>
                    <button
                      type="button"
                      className="sv-btn sv-btn-primary"
                      onClick={persistCheckoutAndGo}
                    >
                      Proceed to Payment →
                    </button>
                    <button
                      type="button"
                      className="sv-btn sv-btn-ghost"
                      disabled={lockLoading}
                      onClick={() => void handleReleaseLock()}
                    >
                      Release Seat Hold
                    </button>
                  </div>
                )}

                <Link to="/movies" className="sv-btn sv-btn-ghost" style={{ width: "100%", marginTop: "0.5rem" }}>
                  ← Change Show
                </Link>
              </div>

              <div className="sv-subcard">
                <h3 style={{ fontSize: "0.96rem", marginBottom: "0.35rem" }}>FIFO Waitlist</h3>
                <p style={{ fontSize: "0.8rem", color: "var(--sv-text-muted)", marginTop: 0 }}>
                  Want better seats or sold-out rows? Join the queue for instant offers.
                </p>
                <div style={{ display: "flex", gap: "0.45rem" }}>
                  <input
                    type="number"
                    min={1}
                    max={6}
                    aria-label="Waitlist seat count"
                    className="sv-input"
                    style={{ width: "70px" }}
                    value={waitlistSeats}
                    onChange={(e) => setWaitlistSeats(Number(e.target.value))}
                  />
                  <button type="button" className="sv-btn sv-btn-ghost" style={{ flex: 1 }} onClick={() => void handleJoinWaitlist()}>
                    Join Waitlist
                  </button>
                </div>
                {waitlistMsg && <p style={{ fontSize: "0.8rem", color: "var(--sv-ember)", marginTop: "0.45rem" }}>{waitlistMsg}</p>}
              </div>
            </aside>
          </div>
        </>
      )}
    </AppShell>
  );
}
