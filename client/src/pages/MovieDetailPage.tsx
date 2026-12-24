import { Play, ShieldCheck, Star, Utensils } from "lucide-react";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Link, useParams } from "react-router-dom";
import { ApiClientError, apiRequest } from "../api/client";
import { AppShell } from "../components/layout/AppShell";
import { OriginalPoster } from "../components/movies/OriginalPoster";
import { TrailerModal } from "../components/movies/TrailerModal";
import { useAuth } from "../context/AuthContext";
import { buildDemoShowsForMovie, DEMO_REVIEWS } from "../data/demoCatalog";

interface MovieDetail {
  id: number;
  title: string;
  slug: string;
  synopsis: string;
  tagline: string;
  language: string;
  genre: string;
  certification: string;
  durationMin: number;
  releaseDate: string;
  accentColor: string;
  status: string;
  ratingAvg: number;
  ratingVotes: number;
  formats: string[];
  cast: Array<{ name: string; role: string }>;
}

interface ShowEntry {
  id: number;
  startTime: string;
  basePricePaise: number;
  availableSeats: number;
  theatre: { id: number; name: string; city: string; address: string; amenities: string[] };
  screen: { id: number; name: string; format: string; totalSeats: number };
}

interface ReviewItem {
  id: number;
  authorName: string;
  rating: number;
  headline: string;
  comment: string;
  createdAt: string;
}

type TimeSlot = "ALL" | "MORNING" | "AFTERNOON" | "EVENING" | "NIGHT";

function getTimeSlot(iso: string): TimeSlot {
  const h = new Date(iso).getHours();
  if (h < 12) return "MORNING";
  if (h < 17) return "AFTERNOON";
  if (h < 21) return "EVENING";
  return "NIGHT";
}

function getAvailabilityTone(avail: number, total: number): "green" | "amber" | "red" {
  const ratio = avail / Math.max(total, 1);
  if (ratio <= 0.2) return "red";
  if (ratio <= 0.5) return "amber";
  return "green";
}

export function MovieDetailPage() {
  const { idOrSlug } = useParams();
  const { user } = useAuth();
  const [movie, setMovie] = useState<MovieDetail | null>(null);
  const [shows, setShows] = useState<ShowEntry[]>([]);
  const [reviews, setReviews] = useState<ReviewItem[]>([]);
  const [selectedDate, setSelectedDate] = useState<string>("ALL");
  const [slotFilter, setSlotFilter] = useState<TimeSlot>("ALL");
  const [trailerOpen, setTrailerOpen] = useState(false);

  // Review form
  const [rating, setRating] = useState(9);
  const [headline, setHeadline] = useState("");
  const [comment, setComment] = useState("");
  const [revMsg, setRevMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!idOrSlug) return;
    setLoading(true);
    Promise.all([
      apiRequest<{ movie: MovieDetail; shows: ShowEntry[] }>(`/movies/${idOrSlug}`),
      apiRequest<{ reviews: ReviewItem[] }>(`/movies/${idOrSlug}/reviews`).catch(() => ({ reviews: [] })),
    ])
      .then(([mRes, rRes]) => {
        setMovie(mRes.movie);
        setShows(mRes.shows);
        setReviews(rRes.reviews);
        setError(null);
      })
      .catch(() => {
        const demo = buildDemoShowsForMovie(idOrSlug);
        setMovie(demo.movie);
        setShows(demo.shows);
        setReviews(DEMO_REVIEWS);
        setError(null);
      })
      .finally(() => setLoading(false));
  }, [idOrSlug]);

  const dateChips = useMemo(() => {
    const keys = Array.from(new Set(shows.map((s) => new Date(s.startTime).toISOString().slice(0, 10)))).sort();
    return keys.slice(0, 7);
  }, [shows]);

  const filteredShows = useMemo(() => {
    return shows.filter((s) => {
      const dateKey = new Date(s.startTime).toISOString().slice(0, 10);
      if (selectedDate !== "ALL" && dateKey !== selectedDate) return false;
      if (slotFilter !== "ALL" && getTimeSlot(s.startTime) !== slotFilter) return false;
      return true;
    });
  }, [shows, selectedDate, slotFilter]);

  const groupedByTheatre = filteredShows.reduce<Record<string, ShowEntry[]>>((acc, s) => {
    const key = `${s.theatre.city} — ${s.theatre.name}`;
    acc[key] = [...(acc[key] ?? []), s];
    return acc;
  }, {});

  async function submitReview(e: FormEvent) {
    e.preventDefault();
    if (!idOrSlug) return;
    setRevMsg(null);
    try {
      const created = await apiRequest<ReviewItem>(`/movies/${idOrSlug}/reviews`, {
        method: "POST",
        body: JSON.stringify({ rating, headline, comment }),
      });
      setReviews((prev) => [created, ...prev]);
      setHeadline("");
      setComment("");
      setRevMsg("Thanks! Your verified review has been posted.");
    } catch (err) {
      setRevMsg(err instanceof ApiClientError ? err.message : "Sign in to submit a review.");
    }
  }

  return (
    <AppShell>
      <div className="sv-stepper" aria-label="Booking progress">
        <span className="sv-step">1. Movie</span>
        <span className="sv-step active">2. Show</span>
        <span className="sv-step">3. Seats (3D / 2D)</span>
        <span className="sv-step">4. Payment</span>
        <span className="sv-step">5. Ticket</span>
      </div>

      {loading && <p style={{ color: "var(--sv-text-muted)" }}>Loading movie &amp; showtimes...</p>}
      {error && <div role="alert" className="sv-alert sv-alert-error">{error}</div>}

      {movie && (
        <>
          {/* Full-bleed BookMyShow-style Hero Banner */}
          <section
            className="sv-detail-hero-banner"
            style={{
              background: `linear-gradient(105deg, #09090d 35%, ${movie.accentColor}42 100%)`,
            }}
          >
            <div className="sv-detail-poster">
              <OriginalPoster
                title={movie.title}
                language={movie.language}
                genre={movie.genre}
                certification={movie.certification}
                accentColor={movie.accentColor}
                ratingAvg={movie.ratingAvg}
                ratingVotes={movie.ratingVotes}
                formats={movie.formats}
              />
            </div>
            <div>
              <div style={{ display: "flex", gap: "0.45rem", flexWrap: "wrap" }}>
                <span className="sv-badge sv-badge-accent"><Star size={12} fill="currentColor" /> {movie.ratingAvg.toFixed(1)}/10 ({movie.ratingVotes} votes)</span>
                <span className="sv-badge">{movie.language}</span>
                <span className="sv-badge">{movie.certification}</span>
                <span className="sv-badge">{movie.durationMin} min</span>
              </div>
              <h1 style={{ marginTop: "0.75rem", fontSize: "clamp(1.9rem, 3.4vw, 2.9rem)" }}>{movie.title}</h1>
              {movie.tagline && <p style={{ color: "var(--sv-ember)", margin: "0 0 0.6rem", fontWeight: 400 }}>{movie.tagline}</p>}
              <p style={{ color: "var(--sv-text-muted)", maxWidth: "62ch" }}>{movie.synopsis}</p>
              <div style={{ display: "flex", gap: "0.35rem", flexWrap: "wrap", margin: "0.75rem 0 1rem" }}>
                {movie.formats.map((f) => (
                  <span key={f} className="sv-badge">{f.replaceAll("_", " ")}</span>
                ))}
                <span className="sv-badge">Release: {movie.releaseDate}</span>
              </div>
              <div style={{ display: "flex", gap: "0.65rem", flexWrap: "wrap" }}>
                <a href="#showtimes" className="sv-btn sv-btn-primary">Select Showtime</a>
                <button type="button" className="sv-btn sv-btn-ghost" onClick={() => setTrailerOpen(true)}>
                  <Play size={15} fill="currentColor" /> Watch Teaser
                </button>
                <Link to="/movies" className="sv-btn sv-btn-ghost">← All Movies</Link>
              </div>
            </div>
          </section>

          {/* Showtimes with 7-Day Date Strip + Time Slot Pills */}
          <section id="showtimes" style={{ marginTop: "2rem" }}>
            <div className="sv-rail-head">
              <h2>Book Tickets &amp; 3D Showtimes</h2>
              <div className="sv-legend" style={{ fontSize: "0.75rem" }}>
                <span><i className="sv-dot" style={{ background: "#22c55e" }} />Available</span>
                <span><i className="sv-dot" style={{ background: "#d69e2e" }} />Filling Fast</span>
                <span><i className="sv-dot" style={{ background: "#e0231c" }} />Almost Full</span>
              </div>
            </div>

            <div className="sv-date-strip" role="tablist" aria-label="Choose show date">
              <button type="button" role="tab" aria-selected={selectedDate === "ALL"} className={`sv-date-chip${selectedDate === "ALL" ? " active" : ""}`} onClick={() => setSelectedDate("ALL")}>
                <strong>ALL</strong><span>Dates</span>
              </button>
              {dateChips.map((dk) => {
                const d = new Date(`${dk}T00:00:00Z`);
                return (
                  <button
                    key={dk}
                    type="button"
                    role="tab"
                    aria-selected={selectedDate === dk}
                    className={`sv-date-chip${selectedDate === dk ? " active" : ""}`}
                    onClick={() => setSelectedDate(dk)}
                  >
                    <span>{d.toLocaleDateString("en-IN", { weekday: "short" })}</span>
                    <strong>{d.toLocaleDateString("en-IN", { day: "2-digit" })}</strong>
                    <span>{d.toLocaleDateString("en-IN", { month: "short" })}</span>
                  </button>
                );
              })}
            </div>

            <div className="sv-pill-group" style={{ margin: "0.85rem 0 1.15rem" }}>
              {(["ALL", "MORNING", "AFTERNOON", "EVENING", "NIGHT"] as TimeSlot[]).map((slot) => (
                <button key={slot} type="button" className={`sv-filter-pill${slotFilter === slot ? " active" : ""}`} onClick={() => setSlotFilter(slot)}>
                  {slot === "ALL" ? "All Timings" : slot}
                </button>
              ))}
            </div>

            {Object.keys(groupedByTheatre).length === 0 ? (
              <div className="sv-card">
                <p style={{ color: "var(--sv-text-muted)", margin: 0 }}>
                  No shows match this date/timing filter. Try selecting &ldquo;ALL Dates&rdquo; or &ldquo;All Timings&rdquo;.
                </p>
              </div>
            ) : (
              <div style={{ display: "grid", gap: "1rem" }}>
                {Object.entries(groupedByTheatre).map(([label, theatreShows]) => (
                  <div key={label} className="sv-card">
                    <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: "0.75rem" }}>
                      <div>
                        <h3 style={{ margin: 0 }}>{label}</h3>
                        <p style={{ fontSize: "0.82rem", color: "var(--sv-text-faint)", margin: "0.2rem 0 0" }}>
                          {theatreShows[0].theatre.address}
                        </p>
                        <div style={{ display: "flex", gap: "0.75rem", fontSize: "0.75rem", color: "#9ae6b4", marginTop: "0.4rem" }}>
                          <span style={{ display: "inline-flex", alignItems: "center", gap: "0.25rem" }}><ShieldCheck size={13} /> Cancellation Available</span>
                          <span style={{ display: "inline-flex", alignItems: "center", gap: "0.25rem" }}><Utensils size={13} /> F&amp;B Pre-Order</span>
                        </div>
                      </div>
                      <div style={{ display: "flex", gap: "0.35rem", flexWrap: "wrap", alignItems: "flex-start" }}>
                        {theatreShows[0].theatre.amenities.slice(0, 3).map((a) => (
                          <span key={a} className="sv-badge">{a}</span>
                        ))}
                      </div>
                    </div>

                    <div className="sv-showtime-list">
                      {theatreShows.map((s) => {
                        const tone = getAvailabilityTone(s.availableSeats, s.screen.totalSeats);
                        return (
                          <Link
                            key={s.id}
                            to={`/book/${s.id}`}
                            className={`sv-showtime-pill sv-tone-${tone}`}
                            title={`From ₹${Math.round(s.basePricePaise / 100)} · ${s.availableSeats} seats free`}
                          >
                            <strong>{new Date(s.startTime).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}</strong>
                            <span>{new Date(s.startTime).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" })} · {s.screen.format.replaceAll("_", " ")}</span>
                            <span className="sv-showtime-meta">
                              ₹{Math.round(s.basePricePaise / 100)}+ · {s.availableSeats} left
                            </span>
                          </Link>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Original Fictional Cast */}
          {movie.cast && movie.cast.length > 0 && (
            <section className="sv-rail-section">
              <h2>Featured Cast (Original Fictional Ensemble)</h2>
              <div className="sv-cast-grid">
                {movie.cast.map((person) => (
                  <div key={person.name} className="sv-cast-card">
                    <div className="sv-cast-avatar" aria-hidden="true">
                      {person.name.split(" ").map((w) => w[0]).join("").slice(0, 2)}
                    </div>
                    <strong>{person.name}</strong>
                    <span>{person.role}</span>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Audience Reviews & Rating Form */}
          <section className="sv-rail-section">
            <div className="sv-two-col">
              <div>
                <h2>Top Audience Reviews ({reviews.length})</h2>
                {reviews.length === 0 ? (
                  <p style={{ color: "var(--sv-text-muted)" }}>Be the first to review {movie.title}!</p>
                ) : (
                  <div style={{ display: "grid", gap: "0.75rem", marginTop: "0.75rem" }}>
                    {reviews.map((r) => (
                      <article key={r.id} className="sv-card">
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                          <strong>{r.authorName}</strong>
                          <span className="sv-badge sv-badge-accent">★ {r.rating}/10</span>
                        </div>
                        <h3 style={{ fontSize: "1rem", margin: "0.45rem 0 0.25rem" }}>{r.headline}</h3>
                        <p style={{ color: "var(--sv-text-muted)", fontSize: "0.86rem", margin: 0 }}>{r.comment}</p>
                      </article>
                    ))}
                  </div>
                )}
              </div>

              <div className="sv-card">
                <h3>Rate &amp; Review This Movie</h3>
                {user ? (
                  <form className="sv-form" onSubmit={submitReview}>
                    <div className="sv-field">
                      <label htmlFor="rv-score">Your Rating: {rating}/10</label>
                      <input id="rv-score" type="range" min={1} max={10} value={rating} onChange={(e) => setRating(Number(e.target.value))} />
                    </div>
                    <div className="sv-field">
                      <label htmlFor="rv-head">Headline</label>
                      <input id="rv-head" className="sv-input" required placeholder="e.g. Incredible 3D sound!" value={headline} onChange={(e) => setHeadline(e.target.value)} />
                    </div>
                    <div className="sv-field">
                      <label htmlFor="rv-body">Comment</label>
                      <textarea id="rv-body" className="sv-input" rows={3} required value={comment} onChange={(e) => setComment(e.target.value)} />
                    </div>
                    <button type="submit" className="sv-btn sv-btn-primary">Post Review</button>
                    {revMsg && <p style={{ fontSize: "0.84rem", color: "var(--sv-ember)", margin: 0 }}>{revMsg}</p>}
                  </form>
                ) : (
                  <div style={{ marginTop: "0.5rem" }}>
                    <p style={{ color: "var(--sv-text-muted)", fontSize: "0.88rem" }}>Sign in to share your rating and seat experience.</p>
                    <Link to="/login" className="sv-btn sv-btn-primary">Sign In to Review</Link>
                  </div>
                )}
              </div>
            </div>
          </section>

          <TrailerModal
            open={trailerOpen}
            title={movie.title}
            tagline={movie.tagline}
            accentColor={movie.accentColor}
            language={movie.language}
            genre={movie.genre}
            onClose={() => setTrailerOpen(false)}
          />
        </>
      )}
    </AppShell>
  );
}
