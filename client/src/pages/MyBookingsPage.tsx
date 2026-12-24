import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ApiClientError, apiRequest } from "../api/client";
import { AppShell } from "../components/layout/AppShell";
import { useAuth } from "../context/AuthContext";

interface WaitlistRow {
  id: number;
  showId: number;
  seatCount: number;
  preferredCategory: string;
  requireWheelchair: boolean;
  status: string;
  movieTitle: string;
  theatreName: string;
  city: string;
  startTime: string;
}

interface BookingRow {
  id: number;
  bookingCode: string;
  showId: number;
  status: string;
  totalPaise: number;
  movieTitle: string;
  theatreName: string;
  city: string;
  screenName: string;
  startTime: string;
  seatCodes: string[];
  ticketCode: string | null;
}

export function MyBookingsPage() {
  const { user } = useAuth();
  const [bookings, setBookings] = useState<BookingRow[]>([]);
  const [waitlist, setWaitlist] = useState<WaitlistRow[]>([]);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    if (!user || user.role !== "CUSTOMER") return;
    try {
      const [bRes, wRes] = await Promise.all([
        apiRequest<{ bookings: BookingRow[] }>("/bookings/mine"),
        apiRequest<{ entries: WaitlistRow[] }>("/waitlist/mine"),
      ]);
      setBookings(bRes.bookings);
      setWaitlist(wRes.entries);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Could not load bookings.");
    }
  }, [user]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function leaveWaitlist(id: number) {
    try {
      await apiRequest(`/waitlist/${id}`, { method: "DELETE" });
      await loadData();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Could not cancel waitlist entry.");
    }
  }

  if (!user || user.role !== "CUSTOMER") {
    return (
      <AppShell>
        <div className="sv-card" style={{ maxWidth: "540px", margin: "2rem auto" }}>
          <h1>Customer Sign In Required</h1>
          <p style={{ color: "var(--sv-text-muted)" }}>Sign in to view your QR e-tickets, refunds, and waitlist offers.</p>
          <Link to="/login" className="sv-btn sv-btn-primary">Customer Login</Link>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <span className="sv-badge sv-badge-accent">SeatVision by 3click</span>
      <h1 style={{ marginTop: "0.55rem" }}>My Tickets &amp; Waitlist</h1>
      {error && <div role="alert" className="sv-alert sv-alert-error" style={{ marginTop: "1rem" }}>{error}</div>}

      <div className="sv-card" style={{ marginTop: "1.25rem" }}>
        <h2>Bookings &amp; QR E-Tickets ({bookings.length})</h2>
        {bookings.length === 0 ? (
          <p style={{ color: "var(--sv-text-muted)", margin: 0 }}>No bookings yet. Explore movies to reserve your 3D seat.</p>
        ) : (
          <div style={{ display: "grid", gap: "0.75rem", marginTop: "0.75rem" }}>
            {bookings.map((b) => (
              <div key={b.id} className="sv-subcard" style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: "0.75rem", alignItems: "center" }}>
                <div>
                  <strong>{b.movieTitle}</strong> — {b.theatreName} ({b.city})
                  <div style={{ fontSize: "0.82rem", color: "var(--sv-text-muted)" }}>
                    Seats: {b.seatCodes.join(", ")} · ₹{(b.totalPaise / 100).toFixed(2)} · {new Date(b.startTime).toLocaleString("en-IN")}
                  </div>
                </div>
                <div style={{ display: "flex", gap: "0.45rem", alignItems: "center" }}>
                  <span className="sv-badge">{b.status}</span>
                  <Link to={`/ticket/${b.bookingCode}`} className="sv-btn sv-btn-primary">Open Ticket</Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="sv-card" style={{ marginTop: "1.25rem" }}>
        <h2>Waitlist Queue ({waitlist.length})</h2>
        {waitlist.length === 0 ? (
          <p style={{ color: "var(--sv-text-muted)", margin: 0 }}>No active waitlist requests.</p>
        ) : (
          <div style={{ display: "grid", gap: "0.75rem", marginTop: "0.75rem" }}>
            {waitlist.map((w) => (
              <div key={w.id} className="sv-subcard" style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: "0.75rem", alignItems: "center" }}>
                <div>
                  <strong>{w.movieTitle}</strong> — {w.theatreName} ({w.city})
                  <div style={{ fontSize: "0.82rem", color: "var(--sv-text-muted)" }}>
                    {w.seatCount} seats · {w.preferredCategory} · {new Date(w.startTime).toLocaleString("en-IN")}
                  </div>
                </div>
                <div style={{ display: "flex", gap: "0.45rem", alignItems: "center" }}>
                  <span className={`sv-badge${w.status === "OFFERED" ? " sv-badge-accent" : ""}`}>{w.status}</span>
                  {w.status === "OFFERED" && <Link to={`/book/${w.showId}`} className="sv-btn sv-btn-primary">Book Now</Link>}
                  {(w.status === "WAITING" || w.status === "OFFERED") && (
                    <button type="button" className="sv-btn sv-btn-ghost" onClick={() => void leaveWaitlist(w.id)}>Cancel</button>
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
