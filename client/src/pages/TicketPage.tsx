import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ApiClientError, apiRequest } from "../api/client";
import { AppShell } from "../components/layout/AppShell";
import { BrandMark } from "../components/layout/AppShell";

interface TicketDetail {
  bookingId: number;
  bookingCode: string;
  showId: number;
  status: string;
  totalPaise: number;
  movieTitle: string;
  language: string;
  certification: string;
  durationMin: number;
  theatreName: string;
  city: string;
  address: string;
  screenName: string;
  screenFormat: string;
  startTime: string;
  customerName: string;
  ticketCode?: string;
  qrDataUrl?: string;
  seats: Array<{ seatCode: string; category: string; isWheelchair: boolean }>;
  foodItems: Array<{ name: string; quantity: number; unitPricePaise: number }>;
}

export function TicketPage() {
  const { bookingCode } = useParams();
  const [ticket, setTicket] = useState<TicketDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState(false);

  async function loadTicket() {
    if (!bookingCode) return;
    try {
      const d = await apiRequest<{ ticket: TicketDetail }>(`/tickets/${bookingCode}`);
      setTicket(d.ticket);
      setError(null);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Could not load ticket.");
    }
  }

  useEffect(() => {
    void loadTicket();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bookingCode]);

  async function handleCancel() {
    if (!ticket) return;
    if (!window.confirm("Cancel this booking? Refund policy depends on hours left before showtime.")) return;
    setCancelling(true);
    setError(null);
    try {
      const res = await apiRequest<{ policyLabel: string; refundAmountPaise: number }>(
        `/bookings/${ticket.bookingId}/cancel`,
        { method: "POST", body: JSON.stringify({ reason: "Customer requested cancellation" }) },
      );
      setStatusMsg(`Cancelled. ${res.policyLabel} — Refund ₹${(res.refundAmountPaise / 100).toFixed(2)}.`);
      await loadTicket();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Cancellation failed.");
    } finally {
      setCancelling(false);
    }
  }

  return (
    <AppShell>
      <div className="sv-stepper" aria-label="Booking progress">
        <span className="sv-step">1. Movie</span>
        <span className="sv-step">2. Show</span>
        <span className="sv-step">3. Seats (3D / 2D)</span>
        <span className="sv-step">4. Payment</span>
        <span className="sv-step active">5. Ticket</span>
      </div>

      {error && <div role="alert" className="sv-alert sv-alert-error">{error}</div>}
      {statusMsg && <div role="status" className="sv-alert sv-alert-success" style={{ marginBottom: "1rem" }}>{statusMsg}</div>}

      {ticket && (
        <div className="sv-ticket-card">
          <div className="sv-ticket-main">
            <div style={{ display: "flex", alignItems: "center", gap: "0.65rem" }}>
              <BrandMark />
              <div>
                <div style={{ fontSize: "0.72rem", letterSpacing: "0.14em", textTransform: "uppercase", color: "var(--sv-ember)" }}>
                  SeatVision by 3click · E-Ticket
                </div>
                <h1 style={{ margin: 0, fontSize: "1.6rem" }}>{ticket.movieTitle}</h1>
              </div>
            </div>

            <div className="sv-ticket-meta">
              <div><span>Theatre</span><strong>{ticket.theatreName} ({ticket.city})</strong></div>
              <div><span>Screen</span><strong>{ticket.screenName} · {ticket.screenFormat.replaceAll("_", " ")}</strong></div>
              <div><span>Showtime</span><strong>{new Date(ticket.startTime).toLocaleString("en-IN")}</strong></div>
              <div><span>Seats</span><strong>{ticket.seats.map((s) => s.seatCode).join(", ")}</strong></div>
              <div><span>Booking Code</span><code>{ticket.bookingCode}</code></div>
              <div><span>Status</span><span className="sv-badge sv-badge-accent">{ticket.status}</span></div>
            </div>

            {ticket.foodItems.length > 0 && (
              <div className="sv-subcard" style={{ marginTop: "1rem" }}>
                <strong style={{ fontSize: "0.84rem" }}>Pre-Ordered Food</strong>
                <div style={{ fontSize: "0.82rem", color: "var(--sv-text-muted)", marginTop: "0.25rem" }}>
                  {ticket.foodItems.map((f) => `${f.quantity}× ${f.name}`).join(" · ")}
                </div>
              </div>
            )}

            <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem", marginTop: "1.25rem" }} className="sv-no-print">
              <button type="button" className="sv-btn sv-btn-primary" onClick={() => window.print()}>
                Print / Save PDF
              </button>
              <Link to={`/advanced/ar-finder/${ticket.bookingCode}`} className="sv-btn sv-btn-ghost">
                AR Seat Finder
              </Link>
              <Link to={`/advanced/exits/${ticket.showId}`} className="sv-btn sv-btn-ghost">
                Emergency Exit Guide
              </Link>
              {ticket.status === "CONFIRMED" && (
                <button type="button" className="sv-btn sv-btn-ghost" disabled={cancelling} onClick={() => void handleCancel()}>
                  {cancelling ? "Cancelling..." : "Cancel & Refund"}
                </button>
              )}
            </div>
          </div>

          <div className="sv-ticket-qr">
            {ticket.qrDataUrl ? (
              <>
                <img src={ticket.qrDataUrl} alt={`Signed QR code for ticket ${ticket.ticketCode}`} width={196} height={196} />
                <div style={{ fontSize: "0.78rem", color: "var(--sv-text-muted)", marginTop: "0.5rem" }}>
                  {ticket.ticketCode}
                </div>
                <div style={{ fontSize: "0.7rem", color: "var(--sv-text-faint)" }}>
                  HMAC-signed · Tamper-proof
                </div>
              </>
            ) : (
              <p style={{ fontSize: "0.84rem", color: "var(--sv-text-muted)", textAlign: "center" }}>
                QR code unavailable ({ticket.status}).
              </p>
            )}
          </div>
        </div>
      )}
    </AppShell>
  );
}
