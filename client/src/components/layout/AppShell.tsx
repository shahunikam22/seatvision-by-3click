import { ChevronDown, MapPin, Menu, Search, Sparkles, Tag, Ticket, X } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import { apiRequest } from "../../api/client";
import { useAuth } from "../../context/AuthContext";
import { useCity } from "../../context/CityContext";
import { useReducedMotion } from "../../context/ReducedMotionContext";
import { CityPickerModal } from "./CityPickerModal";

export function BrandMark() {
  return (
    <svg className="sv-brand-mark" viewBox="0 0 44 44" fill="none" aria-hidden="true">
      <circle cx="22" cy="24" r="9.5" fill="#e0231c" fillOpacity="0.92" />
      <path d="M6 12.5h32M10 18h24M22 8v28" stroke="#dfe7e0" strokeWidth="1.5" />
      <path d="M13 35.5h18" stroke="#dfe7e0" strokeWidth="1.2" strokeOpacity="0.6" />
    </svg>
  );
}

interface SearchHit {
  movies: Array<{ id: number; title: string; slug: string; language: string; genre: string; ratingAvg: number }>;
  theatres: Array<{ id: number; name: string; slug: string; city: string }>;
}

export function AppShell({ children }: { children: ReactNode }) {
  const { user, logout } = useAuth();
  const { selectedCity, openPicker } = useCity();
  const { reducedMotion, toggleReducedMotion } = useReducedMotion();
  const [menuOpen, setMenuOpen] = useState(false);
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<SearchHit | null>(null);
  const [showDropdown, setShowDropdown] = useState(false);
  const searchWrapRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();

  useEffect(() => {
    const trimmed = q.trim();
    if (!trimmed) {
      setHits(null);
      return;
    }
    const timer = window.setTimeout(() => {
      apiRequest<SearchHit>(`/search?q=${encodeURIComponent(trimmed)}`)
        .then((d) => {
          setHits(d);
          setShowDropdown(true);
        })
        .catch(() => setHits(null));
    }, 200);
    return () => window.clearTimeout(timer);
  }, [q]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (!searchWrapRef.current?.contains(e.target as Node)) setShowDropdown(false);
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  async function handleLogout() {
    await logout();
    setMenuOpen(false);
    navigate("/");
  }

  return (
    <>
      <header className="sv-header">
        <div className="sv-header-inner">
          <Link to="/" className="sv-brand" aria-label="SeatVision by 3click home">
            <BrandMark />
            <span className="sv-brand-text">
              <strong>SeatVision</strong>
              <span>by 3click</span>
            </span>
          </Link>

          {/* BookMyShow-style Instant Search Bar */}
          <div className="sv-header-search" ref={searchWrapRef}>
            <div className="sv-search-box">
              <Search size={16} aria-hidden="true" />
              <input
                type="search"
                aria-label="Search for movies, languages, genres, or theatres"
                placeholder="Search for Movies, Genres, Languages & Theatres..."
                value={q}
                onFocus={() => hits && setShowDropdown(true)}
                onChange={(e) => setQ(e.target.value)}
              />
            </div>

            {showDropdown && hits && (hits.movies.length > 0 || hits.theatres.length > 0) && (
              <div className="sv-search-dropdown" role="listbox">
                {hits.movies.length > 0 && (
                  <div>
                    <div className="sv-sd-label">Movies</div>
                    {hits.movies.map((m) => (
                      <Link
                        key={m.id}
                        to={`/movies/${m.slug}`}
                        className="sv-sd-item"
                        onClick={() => { setShowDropdown(false); setQ(""); }}
                      >
                        <strong>{m.title}</strong>
                        <span>{m.language} · {m.genre} · ★ {m.ratingAvg.toFixed(1)}</span>
                      </Link>
                    ))}
                  </div>
                )}
                {hits.theatres.length > 0 && (
                  <div>
                    <div className="sv-sd-label">Theatres</div>
                    {hits.theatres.map((t) => (
                      <Link
                        key={t.id}
                        to="/theatres"
                        className="sv-sd-item"
                        onClick={() => { setShowDropdown(false); setQ(""); }}
                      >
                        <strong>{t.name}</strong>
                        <span>{t.city}</span>
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="sv-header-actions">
            <button type="button" className="sv-city-btn" onClick={openPicker} aria-label="Change city">
              <MapPin size={15} />
              <span>{selectedCity || "All Cities"}</span>
              <ChevronDown size={14} />
            </button>

            {user ? (
              <button type="button" className="sv-btn sv-btn-ghost" onClick={handleLogout}>
                Sign out
              </button>
            ) : (
              <Link to="/login" className="sv-btn sv-btn-primary" style={{ padding: "0.48rem 0.9rem" }}>
                Sign in
              </Link>
            )}
          </div>

          <button
            type="button"
            className="sv-mobile-toggle"
            aria-label={menuOpen ? "Close menu" : "Open menu"}
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((v) => !v)}
          >
            {menuOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>

        {/* BookMyShow-style Secondary Category Bar */}
        <div className="sv-subnav-bar">
          <div className="sv-subnav-inner">
            <nav className="sv-subnav-links" aria-label="Primary navigation">
              <NavLink to="/movies" className="sv-subnav-link">Movies</NavLink>
              <NavLink to="/theatres" className="sv-subnav-link">Theatres</NavLink>
              <NavLink to="/offers" className="sv-subnav-link"><Tag size={13} /> Offers</NavLink>
              <NavLink to="/advanced" className="sv-subnav-link"><Sparkles size={13} /> 3D / AI Lab</NavLink>
              {user?.role === "CUSTOMER" && (
                <NavLink to="/my-bookings" className="sv-subnav-link"><Ticket size={13} /> My Tickets</NavLink>
              )}
            </nav>
            <nav className="sv-subnav-links sv-subnav-right" aria-label="Partner links">
              <NavLink to="/owner" className="sv-subnav-link">ListYourTheatre</NavLink>
              <NavLink to="/owner/reports" className="sv-subnav-link">MIS Reports</NavLink>
              <NavLink to="/admin" className="sv-subnav-link">Admin</NavLink>
              <button
                type="button"
                className="sv-subnav-link sv-subnav-btn"
                onClick={toggleReducedMotion}
                aria-pressed={reducedMotion}
              >
                {reducedMotion ? "Motion: Off" : "Motion: On"}
              </button>
            </nav>
          </div>
        </div>

        <nav className={`sv-mobile-drawer${menuOpen ? " open" : ""}`} aria-label="Mobile navigation">
          <button type="button" className="sv-btn sv-btn-ghost" onClick={() => { openPicker(); setMenuOpen(false); }}>
            <MapPin size={15} /> {selectedCity || "Select City"}
          </button>
          <Link to="/movies" className="sv-nav-link" onClick={() => setMenuOpen(false)}>Movies</Link>
          <Link to="/theatres" className="sv-nav-link" onClick={() => setMenuOpen(false)}>Theatres</Link>
          <Link to="/offers" className="sv-nav-link" onClick={() => setMenuOpen(false)}>Offers &amp; Coupons</Link>
          <Link to="/advanced" className="sv-nav-link" onClick={() => setMenuOpen(false)}>3D / AI Smart Lab</Link>
          {user?.role === "CUSTOMER" && (
            <Link to="/my-bookings" className="sv-nav-link" onClick={() => setMenuOpen(false)}>My Tickets</Link>
          )}
          <Link to="/owner" className="sv-nav-link" onClick={() => setMenuOpen(false)}>Owner Portal</Link>
          <Link to="/admin" className="sv-nav-link" onClick={() => setMenuOpen(false)}>Admin</Link>
          {user ? (
            <button type="button" className="sv-btn sv-btn-ghost" onClick={handleLogout}>Sign out</button>
          ) : (
            <Link to="/login" className="sv-btn sv-btn-primary" onClick={() => setMenuOpen(false)}>Sign in / Register</Link>
          )}
        </nav>
      </header>

      <main id="main-content" className="sv-main">
        {children}
      </main>

      <footer className="sv-footer">
        <div className="sv-footer-inner">
          <div>
            <div className="sv-brand">
              <BrandMark />
              <span className="sv-brand-text">
                <strong>SeatVision by 3click</strong>
                <span>3D Multi-Theatre Booking</span>
              </span>
            </div>
            <p style={{ marginTop: "0.75rem", maxWidth: "42ch" }}>
              See your exact sightline in 3D before you book. Built by 3click with
              multi-city theatres, promo offers, group split pay, QR e-tickets, and live MIS dashboards.
            </p>
          </div>
          <div>
            <h4>Discover</h4>
            <ul>
              <li><Link to="/movies">Now Showing</Link></li>
              <li><Link to="/theatres">Theatres</Link></li>
              <li><Link to="/offers">Offers &amp; Coupons</Link></li>
              <li><Link to="/advanced">AI &amp; Voice Booking</Link></li>
              <li><Link to="/my-bookings">My Tickets &amp; Waitlist</Link></li>
            </ul>
          </div>
          <div>
            <h4>Partner Portals</h4>
            <ul>
              <li><Link to="/owner/login">Theatre Owner Login</Link></li>
              <li><Link to="/owner/register">List Your Theatre</Link></li>
              <li><Link to="/owner/reports">MIS Forecasts &amp; Heatmaps</Link></li>
              <li><Link to="/admin/login">Platform Admin</Link></li>
            </ul>
          </div>
        </div>
        <div className="sv-footer-bottom">
          <span>© {new Date().getFullYear()} SeatVision by 3click. All movie artwork &amp; stories are original.</span>
          <span>
            Home page adapted from{" "}
            <a href="https://threeui.com" target="_blank" rel="noreferrer">
              ThreeUI Community (MIT License)
            </a>
            {" · "}Onest font (SIL OFL 1.1)
          </span>
        </div>
      </footer>

      <CityPickerModal />
    </>
  );
}
