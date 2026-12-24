import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { ApiClientError, apiRequest } from "../../api/client";
import { AppShell } from "../../components/layout/AppShell";
import { useAuth } from "../../context/AuthContext";

interface OwnerProfile {
  id: number;
  businessName: string;
  approvalStatus: "PENDING" | "APPROVED" | "REJECTED";
  payoutMode: "ROUTE" | "SIMULATED";
  razorpayAccountId: string | null;
  accountHolderLabel: string | null;
  bankLast4: string | null;
}

interface OwnerTheatre {
  id: number;
  name: string;
  city: string;
  state: string;
  address: string;
  approvalStatus: string;
  screens: Array<{ id: number; name: string; format: string; totalSeats: number; layoutVersion: number }>;
  foodItems: Array<{ id: number; name: string; category: string; pricePaise: number }>;
}

interface OwnerMovie {
  id: number;
  title: string;
  language: string;
  durationMin: number;
  status: string;
}

interface OwnerShow {
  id: number;
  movieTitle: string;
  theatreName: string;
  screenName: string;
  startTime: string;
  basePricePaise: number;
  bookedSeats: number;
  totalSeats: number;
}

type TabKey = "theatres" | "shows" | "payout";

export function OwnerDashboardPage() {
  const { user } = useAuth();
  const [tab, setTab] = useState<TabKey>("theatres");
  const [profile, setProfile] = useState<OwnerProfile | null>(null);
  const [theatres, setTheatres] = useState<OwnerTheatre[]>([]);
  const [movies, setMovies] = useState<OwnerMovie[]>([]);
  const [shows, setShows] = useState<OwnerShow[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Forms state
  const [tName, setTName] = useState("");
  const [tCity, setTCity] = useState("");
  const [tState, setTState] = useState("");
  const [tAddress, setTAddress] = useState("");

  const [sTheatreId, setSTheatreId] = useState("");
  const [sName, setSName] = useState("");
  const [sFormat, setSFormat] = useState("LARGE_FORMAT");
  const [sVariant, setSVariant] = useState("flagship");

  const [showTheatreId, setShowTheatreId] = useState("");
  const [showScreenId, setShowScreenId] = useState("");
  const [showMovieId, setShowMovieId] = useState("");
  const [showStart, setShowStart] = useState("");
  const [showPriceRupees, setShowPriceRupees] = useState("280");

  const [mTitle, setMTitle] = useState("");
  const [mSynopsis, setMSynopsis] = useState("");
  const [mLanguage, setMLanguage] = useState("Hindi");
  const [mGenre, setMGenre] = useState("Drama");
  const [mDuration, setMDuration] = useState("125");

  const [payoutMode, setPayoutMode] = useState<"SIMULATED" | "ROUTE">("SIMULATED");
  const [rzpAccountId, setRzpAccountId] = useState("");
  const [holderLabel, setHolderLabel] = useState("");
  const [bankLast4, setBankLast4] = useState("");

  const loadAll = useCallback(async () => {
    if (!user || user.role !== "OWNER") return;
    try {
      const [pRes, tRes, mRes, shRes] = await Promise.all([
        apiRequest<{ profile: OwnerProfile }>("/owner/profile"),
        apiRequest<{ theatres: OwnerTheatre[] }>("/owner/theatres"),
        apiRequest<{ movies: OwnerMovie[] }>("/owner/movies"),
        apiRequest<{ shows: OwnerShow[] }>("/owner/shows"),
      ]);
      setProfile(pRes.profile);
      setTheatres(tRes.theatres);
      setMovies(mRes.movies);
      setShows(shRes.shows);
      setPayoutMode(pRes.profile.payoutMode);
      setRzpAccountId(pRes.profile.razorpayAccountId ?? "");
      setHolderLabel(pRes.profile.accountHolderLabel ?? pRes.profile.businessName);
      setBankLast4(pRes.profile.bankLast4 ?? "");
      if (tRes.theatres.length > 0 && !sTheatreId) {
        setSTheatreId(String(tRes.theatres[0].id));
        setShowTheatreId(String(tRes.theatres[0].id));
      }
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Failed to load owner console.");
    }
  }, [user, sTheatreId]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  if (!user || user.role !== "OWNER") {
    return (
      <AppShell>
        <div className="sv-card" style={{ maxWidth: "560px", margin: "2rem auto" }}>
          <h1>Theatre Owner Access Required</h1>
          <p style={{ color: "var(--sv-text-muted)" }}>
            Sign in with your dedicated theatre owner account to manage only your own theatres, 3D seat layouts, and reports.
          </p>
          <Link to="/owner/login" className="sv-btn sv-btn-primary">Theatre Owner Login</Link>
        </div>
      </AppShell>
    );
  }

  async function submitTheatre(e: FormEvent) {
    e.preventDefault();
    setError(null); setMessage(null);
    try {
      await apiRequest("/owner/theatres", {
        method: "POST",
        body: JSON.stringify({
          name: tName,
          city: tCity,
          state: tState,
          address: tAddress,
          amenities: ["Wheelchair Ramp", "Food Pre-Order"],
        }),
      });
      setTName(""); setTCity(""); setTState(""); setTAddress("");
      setMessage("Theatre submitted for platform admin approval.");
      await loadAll();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Could not add theatre.");
    }
  }

  async function submitScreen(e: FormEvent) {
    e.preventDefault();
    setError(null); setMessage(null);
    try {
      await apiRequest(`/owner/theatres/${sTheatreId}/screens`, {
        method: "POST",
        body: JSON.stringify({ name: sName, screenFormat: sFormat, variant: sVariant }),
      });
      setSName("");
      setMessage("Screen added with generated 3D seat coordinates & View Scores out of 10.");
      await loadAll();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Could not add screen.");
    }
  }

  async function submitMovie(e: FormEvent) {
    e.preventDefault();
    setError(null); setMessage(null);
    try {
      await apiRequest("/owner/movies", {
        method: "POST",
        body: JSON.stringify({
          title: mTitle,
          synopsis: mSynopsis,
          language: mLanguage,
          genre: mGenre,
          durationMin: Number(mDuration),
          releaseDate: new Date().toISOString().slice(0, 10),
          accentColor: "#e0231c",
          status: "NOW_SHOWING",
        }),
      });
      setMTitle(""); setMSynopsis("");
      setMessage("Original movie added to catalog.");
      await loadAll();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Could not add movie.");
    }
  }

  async function submitShow(e: FormEvent) {
    e.preventDefault();
    setError(null); setMessage(null);
    try {
      await apiRequest("/owner/shows", {
        method: "POST",
        body: JSON.stringify({
          theatreId: Number(showTheatreId),
          screenId: Number(showScreenId),
          movieId: Number(showMovieId),
          startTime: new Date(showStart).toISOString(),
          basePricePaise: Math.round(Number(showPriceRupees) * 100),
        }),
      });
      setMessage("Show scheduled and 3D seat inventory initialized.");
      await loadAll();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Could not schedule show.");
    }
  }

  async function submitPayoutAccount(e: FormEvent) {
    e.preventDefault();
    setError(null); setMessage(null);
    try {
      const res = await apiRequest<{ message: string }>("/owner/payment-account", {
        method: "PUT",
        body: JSON.stringify({
          payoutMode,
          razorpayAccountId: payoutMode === "ROUTE" ? rzpAccountId : "",
          accountHolderLabel: holderLabel,
          bankLast4,
        }),
      });
      setMessage(res.message);
      await loadAll();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Could not save payout account.");
    }
  }

  const selectedShowTheatre = theatres.find((t) => String(t.id) === showTheatreId);

  return (
    <AppShell>
      <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: "1rem", alignItems: "flex-start" }}>
        <div>
          <span className="sv-badge sv-badge-accent">Owner Console · Isolated Tenant Data</span>
          <h1 style={{ marginTop: "0.55rem" }}>{profile?.businessName ?? "Theatre Owner Console"}</h1>
          <p style={{ color: "var(--sv-text-muted)", margin: 0 }}>
            Approval: <strong>{profile?.approvalStatus ?? "..."}</strong> · Payout mode:{" "}
            <strong>{profile?.payoutMode === "ROUTE" ? "Razorpay Route (TEST)" : "Simulated Split Ledger"}</strong>
          </p>
        </div>
        <Link to="/owner/reports" className="sv-btn sv-btn-primary">
          Open MIS Reports &amp; Forecasts →
        </Link>
      </div>

      {error && <div role="alert" className="sv-alert sv-alert-error" style={{ marginTop: "1rem" }}>{error}</div>}
      {message && <div role="status" className="sv-alert sv-alert-success" style={{ marginTop: "1rem" }}>{message}</div>}

      <div className="sv-tab-row" role="tablist" aria-label="Owner console sections">
        <button type="button" role="tab" aria-selected={tab === "theatres"} className={`sv-tab${tab === "theatres" ? " active" : ""}`} onClick={() => setTab("theatres")}>
          Theatres & 3D Screens
        </button>
        <button type="button" role="tab" aria-selected={tab === "shows"} className={`sv-tab${tab === "shows" ? " active" : ""}`} onClick={() => setTab("shows")}>
          Movies & Shows
        </button>
        <button type="button" role="tab" aria-selected={tab === "payout"} className={`sv-tab${tab === "payout" ? " active" : ""}`} onClick={() => setTab("payout")}>
          Payment Account
        </button>
      </div>

      {tab === "theatres" && (
        <div className="sv-two-col">
          <div className="sv-card">
            <h2>Your Theatres ({theatres.length})</h2>
            <div style={{ display: "grid", gap: "0.85rem", marginTop: "1rem" }}>
              {theatres.map((t) => (
                <div key={t.id} className="sv-subcard">
                  <div style={{ display: "flex", justifyContent: "space-between", gap: "0.5rem" }}>
                    <strong>{t.name}</strong>
                    <span className={`sv-badge${t.approvalStatus === "APPROVED" ? " sv-badge-accent" : ""}`}>
                      {t.approvalStatus}
                    </span>
                  </div>
                  <p style={{ fontSize: "0.82rem", color: "var(--sv-text-muted)", margin: "0.2rem 0 0.5rem" }}>
                    {t.city}, {t.state} — {t.address}
                  </p>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: "0.35rem" }}>
                    {t.screens.map((sc) => (
                      <span key={sc.id} className="sv-badge">
                        {sc.name} · {sc.totalSeats} seats (v{sc.layoutVersion})
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div style={{ display: "grid", gap: "1rem" }}>
            <div className="sv-card">
              <h3>Add New Theatre (Requires Admin Approval)</h3>
              <form className="sv-form" onSubmit={submitTheatre}>
                <div className="sv-field"><label htmlFor="ot-name">Theatre Name</label><input id="ot-name" className="sv-input" required value={tName} onChange={(e) => setTName(e.target.value)} /></div>
                <div className="sv-form-row">
                  <div className="sv-field"><label htmlFor="ot-city">City</label><input id="ot-city" className="sv-input" required value={tCity} onChange={(e) => setTCity(e.target.value)} /></div>
                  <div className="sv-field"><label htmlFor="ot-state">State</label><input id="ot-state" className="sv-input" required value={tState} onChange={(e) => setTState(e.target.value)} /></div>
                </div>
                <div className="sv-field"><label htmlFor="ot-addr">Address</label><input id="ot-addr" className="sv-input" required value={tAddress} onChange={(e) => setTAddress(e.target.value)} /></div>
                <button type="submit" className="sv-btn sv-btn-primary">Submit Theatre</button>
              </form>
            </div>

            {theatres.length > 0 && (
              <div className="sv-card">
                <h3>Add Screen & 3D Seat Layout</h3>
                <form className="sv-form" onSubmit={submitScreen}>
                  <div className="sv-field">
                    <label htmlFor="sc-t">Theatre</label>
                    <select id="sc-t" className="sv-input" value={sTheatreId} onChange={(e) => setSTheatreId(e.target.value)}>
                      {theatres.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                    </select>
                  </div>
                  <div className="sv-field"><label htmlFor="sc-name">Screen Name</label><input id="sc-name" className="sv-input" required placeholder="e.g. Audi 3 — Horizon" value={sName} onChange={(e) => setSName(e.target.value)} /></div>
                  <div className="sv-form-row">
                    <div className="sv-field">
                      <label htmlFor="sc-fmt">Format</label>
                      <select id="sc-fmt" className="sv-input" value={sFormat} onChange={(e) => setSFormat(e.target.value)}>
                        <option value="2D">2D</option>
                        <option value="3D">3D</option>
                        <option value="LARGE_FORMAT">Large Format</option>
                        <option value="SPATIAL_AUDIO">Spatial Audio</option>
                      </select>
                    </div>
                    <div className="sv-field">
                      <label htmlFor="sc-var">3D Auditorium Preset</label>
                      <select id="sc-var" className="sv-input" value={sVariant} onChange={(e) => setSVariant(e.target.value)}>
                        <option value="flagship">Flagship (86 seats, curved)</option>
                        <option value="boutique">Boutique (50 seats, intimate)</option>
                      </select>
                    </div>
                  </div>
                  <button type="submit" className="sv-btn sv-btn-primary">Generate Screen & 3D Seats</button>
                </form>
              </div>
            )}
          </div>
        </div>
      )}

      {tab === "shows" && (
        <div className="sv-two-col">
          <div className="sv-card">
            <h2>Scheduled Shows ({shows.length})</h2>
            <div style={{ display: "grid", gap: "0.7rem", marginTop: "1rem" }}>
              {shows.map((s) => (
                <div key={s.id} className="sv-subcard">
                  <strong>{s.movieTitle}</strong>
                  <div style={{ fontSize: "0.84rem", color: "var(--sv-text-muted)" }}>
                    {s.theatreName} · {s.screenName}
                  </div>
                  <div style={{ fontSize: "0.8rem", color: "var(--sv-text-faint)", marginTop: "0.2rem" }}>
                    {new Date(s.startTime).toLocaleString("en-IN")} · Base ₹{Math.round(s.basePricePaise / 100)} · {s.bookedSeats}/{s.totalSeats} booked
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div style={{ display: "grid", gap: "1rem" }}>
            <div className="sv-card">
              <h3>Schedule a Show</h3>
              <form className="sv-form" onSubmit={submitShow}>
                <div className="sv-field">
                  <label htmlFor="sh-t">Theatre</label>
                  <select id="sh-t" className="sv-input" value={showTheatreId} onChange={(e) => { setShowTheatreId(e.target.value); setShowScreenId(""); }}>
                    {theatres.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                  </select>
                </div>
                <div className="sv-field">
                  <label htmlFor="sh-sc">Screen</label>
                  <select id="sh-sc" className="sv-input" required value={showScreenId} onChange={(e) => setShowScreenId(e.target.value)}>
                    <option value="">Select screen...</option>
                    {selectedShowTheatre?.screens.map((sc) => <option key={sc.id} value={sc.id}>{sc.name}</option>)}
                  </select>
                </div>
                <div className="sv-field">
                  <label htmlFor="sh-m">Movie</label>
                  <select id="sh-m" className="sv-input" required value={showMovieId} onChange={(e) => setShowMovieId(e.target.value)}>
                    <option value="">Select movie...</option>
                    {movies.map((m) => <option key={m.id} value={m.id}>{m.title} ({m.language})</option>)}
                  </select>
                </div>
                <div className="sv-form-row">
                  <div className="sv-field"><label htmlFor="sh-dt">Start Time</label><input id="sh-dt" type="datetime-local" className="sv-input" required value={showStart} onChange={(e) => setShowStart(e.target.value)} /></div>
                  <div className="sv-field"><label htmlFor="sh-p">Base Price (₹)</label><input id="sh-p" type="number" min="50" className="sv-input" required value={showPriceRupees} onChange={(e) => setShowPriceRupees(e.target.value)} /></div>
                </div>
                <button type="submit" className="sv-btn sv-btn-primary">Create Show</button>
              </form>
            </div>

            <div className="sv-card">
              <h3>Add Original Fictional Movie</h3>
              <form className="sv-form" onSubmit={submitMovie}>
                <div className="sv-field"><label htmlFor="mv-t">Title</label><input id="mv-t" className="sv-input" required value={mTitle} onChange={(e) => setMTitle(e.target.value)} /></div>
                <div className="sv-field"><label htmlFor="mv-s">Synopsis</label><textarea id="mv-s" className="sv-input" rows={2} required value={mSynopsis} onChange={(e) => setMSynopsis(e.target.value)} /></div>
                <div className="sv-form-row">
                  <div className="sv-field"><label htmlFor="mv-l">Language</label><input id="mv-l" className="sv-input" required value={mLanguage} onChange={(e) => setMLanguage(e.target.value)} /></div>
                  <div className="sv-field"><label htmlFor="mv-g">Genre</label><input id="mv-g" className="sv-input" required value={mGenre} onChange={(e) => setMGenre(e.target.value)} /></div>
                  <div className="sv-field"><label htmlFor="mv-d">Min</label><input id="mv-d" type="number" className="sv-input" required value={mDuration} onChange={(e) => setMDuration(e.target.value)} /></div>
                </div>
                <button type="submit" className="sv-btn sv-btn-ghost">Add Movie</button>
              </form>
            </div>
          </div>
        </div>
      )}

      {tab === "payout" && (
        <div className="sv-card" style={{ maxWidth: "620px" }}>
          <h2>Connected Payment Account</h2>
          <p style={{ color: "var(--sv-text-muted)", fontSize: "0.9rem" }}>
            Connect a Razorpay Route TEST linked account ID (<code>acc_...</code>) or use Simulated Split mode.
            Never enter full bank account numbers, card numbers, CVV, or UPI PINs — only the last 4 digits label is stored.
          </p>
          <form className="sv-form" onSubmit={submitPayoutAccount}>
            <div className="sv-field">
              <label htmlFor="pa-mode">Settlement Mode</label>
              <select id="pa-mode" className="sv-input" value={payoutMode} onChange={(e) => setPayoutMode(e.target.value as "SIMULATED" | "ROUTE")}>
                <option value="SIMULATED">Simulated Split Ledger (Local TEST mode)</option>
                <option value="ROUTE">Razorpay Route Linked Account (TEST mode)</option>
              </select>
            </div>
            {payoutMode === "ROUTE" && (
              <div className="sv-field">
                <label htmlFor="pa-acc">Razorpay Linked Account ID</label>
                <input id="pa-acc" className="sv-input" placeholder="acc_xxxxxxxxxxxxxx" value={rzpAccountId} onChange={(e) => setRzpAccountId(e.target.value)} />
              </div>
            )}
            <div className="sv-form-row">
              <div className="sv-field"><label htmlFor="pa-holder">Account Holder Label</label><input id="pa-holder" className="sv-input" required value={holderLabel} onChange={(e) => setHolderLabel(e.target.value)} /></div>
              <div className="sv-field"><label htmlFor="pa-last4">Bank Last 4 Digits</label><input id="pa-last4" className="sv-input" maxLength={4} pattern="\d{4}" required value={bankLast4} onChange={(e) => setBankLast4(e.target.value)} /></div>
            </div>
            <button type="submit" className="sv-btn sv-btn-primary">Save Settlement Settings</button>
          </form>
        </div>
      )}
    </AppShell>
  );
}
