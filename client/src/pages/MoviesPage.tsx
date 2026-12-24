import { ChevronLeft, ChevronRight, Play, Sparkles, Star, Tag } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { apiRequest } from "../api/client";
import { AppShell } from "../components/layout/AppShell";
import { OriginalPoster } from "../components/movies/OriginalPoster";
import { TrailerModal } from "../components/movies/TrailerModal";
import { useCity } from "../context/CityContext";
import { DEMO_MOVIES } from "../data/demoCatalog";

interface MovieSummary {
  id: number;
  title: string;
  slug: string;
  synopsis: string;
  tagline: string;
  language: string;
  genre: string;
  certification: string;
  durationMin: number;
  accentColor: string;
  status: string;
  ratingAvg: number;
  ratingVotes: number;
  formats: string[];
  isFeatured: boolean;
  upcomingShowCount: number;
}

const LANGUAGES = ["All", "Hindi", "English", "Marathi", "Kannada"];
const FORMAT_CARDS = [
  { title: "3D & Large Format", desc: "Curved screens with THX-style sweet spots", filter: "LARGE_FORMAT" },
  { title: "Spatial Audio", desc: "Acoustic score preview for every seat", filter: "SPATIAL_AUDIO" },
  { title: "Wheelchair & ADA", desc: "Low-climb rows & companion bays", filter: "ADA" },
  { title: "Group Split Pay", desc: "Lock together, split bills instantly", filter: "GROUP" },
];

export function MoviesPage() {
  const { selectedCity, openPicker } = useCity();
  const [movies, setMovies] = useState<MovieSummary[]>([]);
  const [language, setLanguage] = useState("All");
  const [sortBy, setSortBy] = useState<"rating" | "shows">("rating");
  const [heroIdx, setHeroIdx] = useState(0);
  const [trailerOpen, setTrailerOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [previewMode, setPreviewMode] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    const params = new URLSearchParams();
    if (selectedCity) params.set("city", selectedCity);
    if (language !== "All") params.set("language", language);

    apiRequest<{ movies: MovieSummary[] }>(`/movies?${params.toString()}`)
      .then((d) => {
        if (active) {
          setMovies(d.movies);
          setHeroIdx(0);
          setError(null);
          setPreviewMode(false);
        }
      })
      .catch(() => {
        if (active) {
          const filtered = DEMO_MOVIES.filter(
            (m) => language === "All" || m.language === language,
          );
          setMovies(filtered);
          setHeroIdx(0);
          setPreviewMode(true);
          setError(null);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [selectedCity, language]);

  const featured = useMemo(() => {
    const f = movies.filter((m) => m.isFeatured && m.status === "NOW_SHOWING");
    return f.length > 0 ? f : movies.slice(0, 3);
  }, [movies]);

  const activeHero = featured[heroIdx % Math.max(featured.length, 1)];

  const nowShowing = useMemo(() => {
    const list = movies.filter((m) => m.status === "NOW_SHOWING");
    return [...list].sort((a, b) =>
      sortBy === "rating" ? b.ratingAvg - a.ratingAvg : b.upcomingShowCount - a.upcomingShowCount,
    );
  }, [movies, sortBy]);

  const comingSoon = useMemo(() => movies.filter((m) => m.status === "UPCOMING"), [movies]);

  return (
    <AppShell>
      {/* Full-bleed BookMyShow-style Featured Spotlight Carousel */}
      {activeHero && (
        <section
          className="sv-hero-banner"
          aria-label="Featured movie spotlight"
          style={{
            background: `linear-gradient(100deg, #09090d 25%, ${activeHero.accentColor}38 100%)`,
          }}
        >
          <div className="sv-hero-content">
            <div style={{ display: "flex", gap: "0.45rem", flexWrap: "wrap", alignItems: "center" }}>
              <span className="sv-badge sv-badge-accent"><Star size={12} fill="currentColor" /> {activeHero.ratingAvg.toFixed(1)} / 10</span>
              <span className="sv-badge">{activeHero.language}</span>
              <span className="sv-badge">{activeHero.certification}</span>
              <span className="sv-badge">{activeHero.durationMin} min</span>
            </div>
            <h1 className="sv-hero-title">{activeHero.title}</h1>
            <p className="sv-hero-tagline">{activeHero.tagline || activeHero.synopsis}</p>
            <div style={{ display: "flex", gap: "0.65rem", flexWrap: "wrap", marginTop: "1rem" }}>
              <Link to={`/movies/${activeHero.slug}`} className="sv-btn sv-btn-primary">
                Book Tickets Now
              </Link>
              <button type="button" className="sv-btn sv-btn-ghost" onClick={() => setTrailerOpen(true)}>
                <Play size={15} fill="currentColor" /> Preview Teaser
              </button>
            </div>
          </div>

          <div className="sv-hero-poster-wrap">
            <OriginalPoster
              title={activeHero.title}
              language={activeHero.language}
              genre={activeHero.genre}
              certification={activeHero.certification}
              accentColor={activeHero.accentColor}
              ratingAvg={activeHero.ratingAvg}
              ratingVotes={activeHero.ratingVotes}
              formats={activeHero.formats}
            />
          </div>

          {featured.length > 1 && (
            <div className="sv-hero-arrows">
              <button
                type="button"
                className="sv-icon-btn"
                aria-label="Previous featured movie"
                onClick={() => setHeroIdx((i) => (i - 1 + featured.length) % featured.length)}
              >
                <ChevronLeft size={18} />
              </button>
              <span style={{ fontSize: "0.78rem", color: "var(--sv-text-muted)" }}>
                {(heroIdx % featured.length) + 1} / {featured.length}
              </span>
              <button
                type="button"
                className="sv-icon-btn"
                aria-label="Next featured movie"
                onClick={() => setHeroIdx((i) => (i + 1) % featured.length)}
              >
                <ChevronRight size={18} />
              </button>
            </div>
          )}
        </section>
      )}

      {/* Interactive Language Pills & Sort Toolbar */}
      <div className="sv-pill-toolbar" role="region" aria-label="Movie filters">
        <div className="sv-pill-group">
          {LANGUAGES.map((lang) => (
            <button
              key={lang}
              type="button"
              className={`sv-filter-pill${language === lang ? " active" : ""}`}
              onClick={() => setLanguage(lang)}
            >
              {lang}
            </button>
          ))}
        </div>
        <div style={{ display: "flex", gap: "0.5rem", alignItems: "center", flexWrap: "wrap" }}>
          <button type="button" className="sv-btn sv-btn-ghost" style={{ padding: "0.38rem 0.7rem", fontSize: "0.82rem" }} onClick={openPicker}>
            {selectedCity ? `City: ${selectedCity}` : "Change City"}
          </button>
          <select
            aria-label="Sort movies"
            className="sv-input"
            style={{ width: "auto", padding: "0.38rem 0.65rem", fontSize: "0.82rem" }}
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as "rating" | "shows")}
          >
            <option value="rating">Top Rated</option>
            <option value="shows">Most Shows</option>
          </select>
        </div>
      </div>

      {previewMode && (
        <div role="status" className="sv-alert" style={{ marginTop: "0.75rem", background: "rgba(214,158,46,0.12)", borderColor: "rgba(214,158,46,0.45)", color: "#fcd34d" }}>
          Showing interactive preview catalog (no database connected yet). Add your Supabase <code>DATABASE_URL</code> in <code>server/.env</code> to enable live bookings &amp; persistence.
        </div>
      )}

      {error && (
        <div role="alert" className="sv-alert sv-alert-error" style={{ marginTop: "1rem" }}>
          Could not load movies: {error}. Ensure the backend API &amp; database are connected.
        </div>
      )}

      {/* Recommended / Now Showing Rail */}
      <section className="sv-rail-section">
        <div className="sv-rail-head">
          <h2>Recommended Movies {selectedCity ? `in ${selectedCity}` : ""}</h2>
          <span style={{ fontSize: "0.84rem", color: "var(--sv-text-muted)" }}>
            {nowShowing.length} movie(s) · Original fictional listings
          </span>
        </div>

        {loading ? (
          <div className="sv-movie-grid">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="sv-skeleton-card" aria-hidden="true" />
            ))}
          </div>
        ) : nowShowing.length === 0 ? (
          <div className="sv-card">
            <h3>No movies match your current filter</h3>
            <p style={{ color: "var(--sv-text-muted)", margin: 0 }}>Try switching to &ldquo;All&rdquo; cities or languages.</p>
          </div>
        ) : (
          <div className="sv-movie-grid">
            {nowShowing.map((m) => (
              <article key={m.id} className="sv-movie-card sv-hover-lift">
                <Link to={`/movies/${m.slug}`} aria-label={`Book tickets for ${m.title}`}>
                  <OriginalPoster
                    title={m.title}
                    language={m.language}
                    genre={m.genre}
                    certification={m.certification}
                    accentColor={m.accentColor}
                    ratingAvg={m.ratingAvg}
                    ratingVotes={m.ratingVotes}
                    formats={m.formats}
                  />
                </Link>
                <div className="sv-movie-card-body">
                  <div style={{ display: "flex", justifyContent: "space-between", gap: "0.4rem" }}>
                    <span className="sv-badge">{m.language}</span>
                    <span style={{ fontSize: "0.78rem", color: "var(--sv-text-faint)" }}>
                      {m.durationMin}m · {m.upcomingShowCount} shows
                    </span>
                  </div>
                  <h3 style={{ fontSize: "1.08rem", margin: "0.48rem 0 0.25rem" }}>{m.title}</h3>
                  <p style={{ fontSize: "0.82rem", color: "var(--sv-text-muted)", margin: "0 0 0.85rem" }}>
                    {m.genre}
                  </p>
                  <Link to={`/movies/${m.slug}`} className="sv-btn sv-btn-primary" style={{ width: "100%", marginTop: "auto" }}>
                    Book Tickets
                  </Link>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Offers Promo Strip */}
      <section className="sv-promo-strip">
        <div>
          <span className="sv-badge sv-badge-accent"><Tag size={12} /> Hot Offers</span>
          <h2 style={{ margin: "0.45rem 0 0.2rem" }}>Save up to ₹150 with SeatVision by 3click Passes</h2>
          <p style={{ color: "var(--sv-text-muted)", margin: 0, fontSize: "0.9rem" }}>
            Use <code>3CLICK100</code>, <code>FIRST3D</code>, or <code>STUDENT20</code> at Checkout.
          </p>
        </div>
        <Link to="/offers" className="sv-btn sv-btn-primary">View All Offers →</Link>
      </section>

      {/* Cinema Experiences Strip */}
      <section className="sv-rail-section">
        <div className="sv-rail-head">
          <h2>Explore SeatVision Experiences</h2>
          <Link to="/advanced" className="sv-link-accent"><Sparkles size={14} /> Open 3D / AI Lab →</Link>
        </div>
        <div className="sv-exp-grid">
          {FORMAT_CARDS.map((card) => (
            <Link key={card.title} to={card.filter === "GROUP" ? "/advanced" : "/theatres"} className="sv-exp-card">
              <strong>{card.title}</strong>
              <span>{card.desc}</span>
            </Link>
          ))}
        </div>
      </section>

      {/* Coming Soon Rail */}
      {comingSoon.length > 0 && (
        <section className="sv-rail-section">
          <div className="sv-rail-head">
            <h2>Coming Soon</h2>
            <span style={{ fontSize: "0.84rem", color: "var(--sv-text-muted)" }}>Early release previews</span>
          </div>
          <div className="sv-movie-grid">
            {comingSoon.map((m) => (
              <article key={m.id} className="sv-movie-card sv-hover-lift">
                <Link to={`/movies/${m.slug}`}>
                  <OriginalPoster
                    title={m.title}
                    language={m.language}
                    genre={m.genre}
                    certification={m.certification}
                    accentColor={m.accentColor}
                    ratingAvg={m.ratingAvg}
                    ratingVotes={m.ratingVotes}
                    formats={["COMING SOON"]}
                  />
                </Link>
                <div className="sv-movie-card-body">
                  <h3 style={{ fontSize: "1.05rem", margin: 0 }}>{m.title}</h3>
                  <p style={{ fontSize: "0.82rem", color: "var(--sv-text-muted)", margin: "0.25rem 0 0" }}>
                    {m.language} · {m.genre}
                  </p>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}

      {activeHero && (
        <TrailerModal
          open={trailerOpen}
          title={activeHero.title}
          tagline={activeHero.tagline}
          accentColor={activeHero.accentColor}
          language={activeHero.language}
          genre={activeHero.genre}
          onClose={() => setTrailerOpen(false)}
        />
      )}
    </AppShell>
  );
}
