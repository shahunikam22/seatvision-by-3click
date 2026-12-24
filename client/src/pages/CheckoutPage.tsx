import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ApiClientError, apiRequest } from "../api/client";
import { AppShell } from "../components/layout/AppShell";
import { useAuth } from "../context/AuthContext";

interface StoredCheckout {
  lock: {
    showId: number;
    lockToken: string;
    seatIds: number[];
    seatCodes: string[];
    lockExpiresAt: string;
    totalSeatsPaise: number;
  };
  foodQty: Record<number, number>;
}

interface BookingResponse {
  id: number;
  bookingCode: string;
  bookingType: "SINGLE" | "GROUP_SPLIT";
  seatCodes: string[];
  totals: {
    seatsSubtotalPaise: number;
    foodSubtotalPaise: number;
    convenienceFeePaise: number;
    taxPaise: number;
    totalPaise: number;
    commissionPaise: number;
    ownerSharePaise: number;
  };
  splitShares: Array<{
    id: number;
    memberName: string;
    memberEmail: string;
    shareAmountPaise: number;
    inviteToken: string;
    status: string;
  }>;
}

interface OrderResponse {
  orderId: string;
  amountPaise: number;
  currency: string;
  keyId: string;
  mode: "RAZORPAY_TEST" | "SIMULATED_TEST";
}

type PayMethod = "upi_qr" | "upi_id" | "card" | "netbanking" | "wallet";

export function CheckoutPage() {
  const { showId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [stored, setStored] = useState<StoredCheckout | null>(null);
  const [bookingType, setBookingType] = useState<"SINGLE" | "GROUP_SPLIT">("SINGLE");
  const [splitMembers, setSplitMembers] = useState([
    { name: "", email: "" },
    { name: "", email: "" },
  ]);
  const [method, setMethod] = useState<PayMethod>("upi_qr");
  const [promoCode, setPromoCode] = useState("");
  const [promoResult, setPromoResult] = useState<{ code: string; title: string; discountPaise: number } | null>(null);
  const [promoError, setPromoError] = useState<string | null>(null);
  const [booking, setBooking] = useState<BookingResponse | null>(null);
  const [order, setOrder] = useState<OrderResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!showId) return;
    try {
      const raw = window.sessionStorage.getItem(`sv_checkout_${showId}`);
      if (raw) setStored(JSON.parse(raw) as StoredCheckout);
    } catch {
      setStored(null);
    }
  }, [showId]);

  if (!user || user.role !== "CUSTOMER") {
    return (
      <AppShell>
        <div className="sv-card" style={{ maxWidth: "560px", margin: "2rem auto" }}>
          <h1>Sign In to Checkout</h1>
          <p style={{ color: "var(--sv-text-muted)" }}>Customer login is required to confirm your booking.</p>
          <Link to="/login" className="sv-btn sv-btn-primary">Customer Login</Link>
        </div>
      </AppShell>
    );
  }

  async function createBookingAndOrder() {
    if (!stored || !showId) return;
    setBusy(true);
    setError(null);
    setStatusMsg(null);
    try {
      const foodItems = Object.entries(stored.foodQty)
        .filter(([, q]) => q > 0)
        .map(([id, quantity]) => ({ foodItemId: Number(id), quantity }));

      const payload: Record<string, unknown> = {
        showId: Number(showId),
        lockToken: stored.lock.lockToken,
        bookingType,
        foodItems,
        promoCode: promoResult?.code || undefined,
      };
      if (bookingType === "GROUP_SPLIT") {
        payload.splitMembers = splitMembers.map((m) => ({
          name: m.name.trim(),
          email: m.email.trim(),
        }));
      }

      const bRes = await apiRequest<{ booking: BookingResponse }>("/bookings", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      setBooking(bRes.booking);

      if (bookingType === "SINGLE") {
        const oRes = await apiRequest<{ order: OrderResponse }>("/payments/orders", {
          method: "POST",
          body: JSON.stringify({
            bookingId: bRes.booking.id,
            idempotencyKey: `idem_b_${bRes.booking.id}_${Date.now()}`,
          }),
        });
        setOrder(oRes.order);
        setStatusMsg(
          oRes.order.mode === "RAZORPAY_TEST"
            ? "Razorpay TEST order created. Ready to complete checkout."
            : "Simulated TEST payment order created (no real card/UPI data collected).",
        );
      } else {
        setStatusMsg("Group booking created! Share the unique split payment links below with your friends.");
      }
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Could not create booking.");
    } finally {
      setBusy(false);
    }
  }

  async function handleTestCapture() {
    if (!order || !booking) return;
    setBusy(true);
    setError(null);
    try {
      const res = await apiRequest<{ outcome: string }>("/payments/simulate-test-capture", {
        method: "POST",
        body: JSON.stringify({ orderId: order.orderId, methodLabel: method }),
      });
      if (res.outcome === "LATE_REFUND_QUEUED") {
        setError("Seats expired and were booked by someone else before payment settled. Auto-refund has been queued.");
      } else {
        window.sessionStorage.removeItem(`sv_checkout_${showId}`);
        navigate(`/ticket/${booking.bookingCode}`);
      }
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Payment verification failed.");
    } finally {
      setBusy(false);
    }
  }

  async function applyPromo() {
    if (!stored || !promoCode.trim()) return;
    setPromoError(null);
    try {
      const res = await apiRequest<{ code: string; title: string; discountPaise: number }>("/promos/validate", {
        method: "POST",
        body: JSON.stringify({ code: promoCode.trim(), subtotalPaise: stored.lock.totalSeatsPaise }),
      });
      setPromoResult(res);
    } catch (err) {
      setPromoResult(null);
      setPromoError(err instanceof ApiClientError ? err.message : "Invalid promo code.");
    }
  }

  async function handleTestFailure() {
    if (!order) return;
    setBusy(true);
    try {
      await apiRequest("/payments/simulate-failure", {
        method: "POST",
        body: JSON.stringify({ orderId: order.orderId, reason: "Customer simulated decline in TEST mode" }),
      });
      setError("Payment failed (simulated TEST decline). Your seats remain held until the timer expires — retry anytime.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AppShell>
      <div className="sv-stepper" aria-label="Booking progress">
        <span className="sv-step">1. Movie</span>
        <span className="sv-step">2. Show</span>
        <span className="sv-step">3. Seats (3D / 2D)</span>
        <span className="sv-step active">4. Payment</span>
        <span className="sv-step">5. Ticket</span>
      </div>

      <span className="sv-badge sv-badge-accent">Razorpay TEST Mode · Zero Card/CVV/PIN Storage</span>
      <h1 style={{ marginTop: "0.5rem" }}>Secure Checkout</h1>

      {error && <div role="alert" className="sv-alert sv-alert-error" style={{ marginTop: "0.75rem" }}>{error}</div>}
      {statusMsg && <div role="status" className="sv-alert sv-alert-success" style={{ marginTop: "0.75rem" }}>{statusMsg}</div>}

      {!stored && !booking && (
        <div className="sv-card" style={{ marginTop: "1rem" }}>
          <h3>No active seat lock found</h3>
          <p style={{ color: "var(--sv-text-muted)" }}>Please select and lock seats first.</p>
          <Link to={showId ? `/book/${showId}` : "/movies"} className="sv-btn sv-btn-primary">
            Back to Seat Selection
          </Link>
        </div>
      )}

      {stored && !booking && (
        <div className="sv-two-col">
          <div className="sv-card">
            <h2>Checkout Mode</h2>
            <div style={{ display: "flex", gap: "0.5rem", margin: "0.75rem 0 1rem", flexWrap: "wrap" }}>
              <button
                type="button"
                className={`sv-tab${bookingType === "SINGLE" ? " active" : ""}`}
                onClick={() => setBookingType("SINGLE")}
              >
                Single Payment
              </button>
              <button
                type="button"
                className={`sv-tab${bookingType === "GROUP_SPLIT" ? " active" : ""}`}
                onClick={() => setBookingType("GROUP_SPLIT")}
              >
                Group Booking (Split Pay)
              </button>
            </div>

            {bookingType === "SINGLE" ? (
              <div>
                <h3 style={{ fontSize: "1rem" }}>Preferred Method (Razorpay TEST)</h3>
                <div className="sv-check-grid" style={{ marginTop: "0.5rem" }}>
                  {(
                    [
                      ["upi_qr", "UPI QR"],
                      ["upi_id", "UPI ID"],
                      ["card", "Cards (Test)"],
                      ["netbanking", "Net Banking"],
                      ["wallet", "Wallets"],
                    ] as Array<[PayMethod, string]>
                  ).map(([val, label]) => (
                    <label key={val}>
                      <input
                        type="radio"
                        name="paymethod"
                        checked={method === val}
                        onChange={() => setMethod(val)}
                      />
                      {label}
                    </label>
                  ))}
                </div>
                <p className="sv-field-hint" style={{ marginTop: "0.75rem" }}>
                  Card numbers, CVV, and UPI PINs are handled exclusively by Razorpay Checkout and never stored by SeatVision by 3click.
                </p>
              </div>
            ) : (
              <div style={{ display: "grid", gap: "0.75rem" }}>
                <p style={{ fontSize: "0.86rem", color: "var(--sv-text-muted)", margin: 0 }}>
                  Total is split evenly in exact paise across each friend. Each gets a private checkout link.
                </p>
                {splitMembers.map((m, idx) => (
                  <div key={idx} className="sv-form-row">
                    <div className="sv-field">
                      <label htmlFor={`sm-n-${idx}`}>Member {idx + 1} Name</label>
                      <input
                        id={`sm-n-${idx}`}
                        className="sv-input"
                        required
                        value={m.name}
                        onChange={(e) =>
                          setSplitMembers((prev) =>
                            prev.map((x, i) => (i === idx ? { ...x, name: e.target.value } : x)),
                          )
                        }
                      />
                    </div>
                    <div className="sv-field">
                      <label htmlFor={`sm-e-${idx}`}>Email</label>
                      <input
                        id={`sm-e-${idx}`}
                        type="email"
                        className="sv-input"
                        required
                        value={m.email}
                        onChange={(e) =>
                          setSplitMembers((prev) =>
                            prev.map((x, i) => (i === idx ? { ...x, email: e.target.value } : x)),
                          )
                        }
                      />
                    </div>
                  </div>
                ))}
                {splitMembers.length < 6 && (
                  <button
                    type="button"
                    className="sv-btn sv-btn-ghost"
                    onClick={() => setSplitMembers((prev) => [...prev, { name: "", email: "" }])}
                  >
                    + Add Friend
                  </button>
                )}
              </div>
            )}

            <button
              type="button"
              className="sv-btn sv-btn-primary"
              style={{ width: "100%", marginTop: "1.25rem" }}
              disabled={busy}
              onClick={() => void createBookingAndOrder()}
            >
              {busy ? "Preparing..." : bookingType === "SINGLE" ? "Create Payment Order" : "Create Split Links"}
            </button>
          </div>

          <div className="sv-card">
            <h2>Hold Summary &amp; Promo Code</h2>
            <p style={{ color: "var(--sv-text-muted)", fontSize: "0.9rem" }}>
              Locked Seats: <strong>{stored.lock.seatCodes.join(", ")}</strong>
            </p>
            <div style={{ display: "flex", gap: "0.45rem", marginTop: "0.75rem" }}>
              <input
                className="sv-input"
                placeholder="Try 3CLICK100, FIRST3D, STUDENT20"
                value={promoCode}
                onChange={(e) => setPromoCode(e.target.value.toUpperCase())}
              />
              <button type="button" className="sv-btn sv-btn-ghost" onClick={() => void applyPromo()}>
                Apply
              </button>
            </div>
            {promoError && <p style={{ fontSize: "0.8rem", color: "#ffb4b4", marginTop: "0.4rem" }}>{promoError}</p>}
            {promoResult && (
              <div className="sv-alert sv-alert-success" style={{ marginTop: "0.6rem" }}>
                <strong>{promoResult.code}</strong> applied — saving ₹{Math.round(promoResult.discountPaise / 100)}!
              </div>
            )}
            <p style={{ color: "var(--sv-text-muted)", fontSize: "0.86rem", marginTop: "0.85rem" }}>
              Seats Subtotal: ₹{Math.round(stored.lock.totalSeatsPaise / 100)}
              {promoResult && (
                <>
                  <br />
                  Promo Discount: <strong style={{ color: "#9ae6b4" }}>−₹{Math.round(promoResult.discountPaise / 100)}</strong>
                </>
              )}
              <br />
              Final GST, convenience fee, and owner split are computed securely on the server.
            </p>
          </div>
        </div>
      )}

      {booking && (
        <div className="sv-card" style={{ marginTop: "1.25rem", maxWidth: "740px" }}>
          <span className="sv-badge">Booking {booking.bookingCode}</span>
          <h2 style={{ marginTop: "0.5rem" }}>
            Total: ₹{(booking.totals.totalPaise / 100).toFixed(2)}
          </h2>
          <p style={{ fontSize: "0.84rem", color: "var(--sv-text-muted)" }}>
            Seats ₹{(booking.totals.seatsSubtotalPaise / 100).toFixed(2)} · Food ₹
            {(booking.totals.foodSubtotalPaise / 100).toFixed(2)} · Fee ₹
            {(booking.totals.convenienceFeePaise / 100).toFixed(2)} · GST ₹
            {(booking.totals.taxPaise / 100).toFixed(2)}
            <br />
            Settlement Split — Owner: ₹{(booking.totals.ownerSharePaise / 100).toFixed(2)} · 3click Commission: ₹
            {(booking.totals.commissionPaise / 100).toFixed(2)}
          </p>

          {order && (
            <div style={{ display: "grid", gap: "0.6rem", marginTop: "1rem" }}>
              <div className="sv-subcard">
                <div style={{ fontSize: "0.84rem", color: "var(--sv-text-muted)" }}>
                  Order ID: <code>{order.orderId}</code> · Mode: <strong>{order.mode}</strong> · Method:{" "}
                  <strong>{method.toUpperCase()}</strong>
                </div>
              </div>
              <div style={{ display: "flex", gap: "0.6rem", flexWrap: "wrap" }}>
                <button
                  type="button"
                  className="sv-btn sv-btn-primary"
                  disabled={busy}
                  onClick={() => void handleTestCapture()}
                >
                  {busy ? "Verifying..." : "Pay & Verify Signature (TEST)"}
                </button>
                <button
                  type="button"
                  className="sv-btn sv-btn-ghost"
                  disabled={busy}
                  onClick={() => void handleTestFailure()}
                >
                  Simulate Payment Failure
                </button>
              </div>
            </div>
          )}

          {booking.bookingType === "GROUP_SPLIT" && booking.splitShares.length > 0 && (
            <div style={{ display: "grid", gap: "0.65rem", marginTop: "1rem" }}>
              <h3>Friend Split Checkout Links</h3>
              {booking.splitShares.map((s) => (
                <div key={s.id} className="sv-subcard" style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: "0.5rem", alignItems: "center" }}>
                  <div>
                    <strong>{s.memberName}</strong> ({s.memberEmail}) — ₹{(s.shareAmountPaise / 100).toFixed(2)}
                    <div style={{ fontSize: "0.78rem", color: "var(--sv-text-faint)" }}>
                      Status: {s.status}
                    </div>
                  </div>
                  <Link to={`/split-pay/${s.inviteToken}`} className="sv-btn sv-btn-primary">
                    Open Share Link
                  </Link>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </AppShell>
  );
}
