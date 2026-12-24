import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ApiClientError, apiRequest } from "../api/client";
import { AppShell } from "../components/layout/AppShell";

interface SplitShareDetail {
  id: number;
  bookingId: number;
  bookingCode: string;
  memberName: string;
  memberEmail: string;
  shareAmountPaise: number;
  bookingTotalPaise: number;
  status: string;
  bookingStatus: string;
  movieTitle: string;
  theatreName: string;
  city: string;
  startTime: string;
  seatCodes: string[];
}

export function SplitPayPage() {
  const { inviteToken } = useParams();
  const [share, setShare] = useState<SplitShareDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function loadShare() {
    if (!inviteToken) return;
    try {
      const res = await apiRequest<{ share: SplitShareDetail }>(`/bookings/split-shares/${inviteToken}`);
      setShare(res.share);
      setError(null);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Could not load split share.");
    }
  }

  useEffect(() => {
    void loadShare();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inviteToken]);

  async function payShare() {
    if (!inviteToken) return;
    setBusy(true);
    setError(null);
    setSuccess(null);
    try {
      const oRes = await apiRequest<{ order: { orderId: string } }>("/payments/orders", {
        method: "POST",
        body: JSON.stringify({
          splitInviteToken: inviteToken,
          idempotencyKey: `idem_split_${inviteToken.slice(0, 16)}_${Date.now()}`,
        }),
      });
      const cap = await apiRequest<{ outcome: string }>("/payments/simulate-test-capture", {
        method: "POST",
        body: JSON.stringify({ orderId: oRes.order.orderId, methodLabel: "upi_id" }),
      });
      setSuccess(
        cap.outcome === "CONFIRMED"
          ? "All friends have paid! Tickets are now confirmed."
          : "Your share is paid! Waiting for the remaining friends to complete theirs.",
      );
      await loadShare();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Share payment failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AppShell>
      <div className="sv-auth-wrap" style={{ maxWidth: "560px" }}>
        <div className="sv-card">
          <span className="sv-badge sv-badge-accent">SeatVision by 3click · Group Split Pay</span>
          <h1 style={{ marginTop: "0.6rem" }}>Pay Your Share</h1>
          {error && <div role="alert" className="sv-alert sv-alert-error" style={{ marginTop: "0.75rem" }}>{error}</div>}
          {success && <div role="status" className="sv-alert sv-alert-success" style={{ marginTop: "0.75rem" }}>{success}</div>}

          {share && (
            <div style={{ display: "grid", gap: "0.65rem", marginTop: "1rem" }}>
              <div className="sv-subcard">
                <strong>{share.movieTitle}</strong>
                <div style={{ fontSize: "0.84rem", color: "var(--sv-text-muted)" }}>
                  {share.theatreName} ({share.city}) · Seats: {share.seatCodes.join(", ")}
                </div>
                <div style={{ fontSize: "0.82rem", color: "var(--sv-text-faint)" }}>
                  Booking {share.bookingCode} · {new Date(share.startTime).toLocaleString("en-IN")}
                </div>
              </div>
              <div>
                Friend: <strong>{share.memberName}</strong> ({share.memberEmail})
                <br />
                Your exact share: <strong style={{ fontSize: "1.4rem", color: "var(--sv-ember)" }}>
                  ₹{(share.shareAmountPaise / 100).toFixed(2)}
                </strong>
                <span style={{ fontSize: "0.8rem", color: "var(--sv-text-faint)" }}>
                  {" "}of ₹{(share.bookingTotalPaise / 100).toFixed(2)}
                </span>
              </div>

              {share.status === "PAID" ? (
                <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
                  <span className="sv-badge sv-badge-accent">Share Paid</span>
                  {share.bookingStatus === "CONFIRMED" && (
                    <Link to={`/ticket/${share.bookingCode}`} className="sv-btn sv-btn-primary">
                      View QR E-Ticket
                    </Link>
                  )}
                </div>
              ) : (
                <button
                  type="button"
                  className="sv-btn sv-btn-primary"
                  disabled={busy}
                  onClick={() => void payShare()}
                >
                  {busy ? "Processing..." : "Pay My Share (Razorpay TEST)"}
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}
