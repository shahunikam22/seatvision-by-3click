import { useEffect, useState } from "react";
import { apiRequest } from "../api/client";
import { AppShell } from "../components/layout/AppShell";
import { DEMO_THEATRES } from "../data/demoCatalog";

interface TheatreItem {
  id: number;
  name: string;
  slug: string;
  city: string;
  state: string;
  address: string;
  amenities: string[];
  screenCount: number;
  totalSeats: number;
  formats: string[];
}

export function TheatresPage() {
  const [theatres, setTheatres] = useState<TheatreItem[]>([]);
  const [city, setCity] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    const q = city ? `?city=${encodeURIComponent(city)}` : "";
    apiRequest<{ theatres: TheatreItem[] }>(`/theatres${q}`)
      .then((d) => {
        setTheatres(d.theatres);
        setError(null);
      })
      .catch(() => {
        setTheatres(DEMO_THEATRES.filter((t) => !city || t.city === city));
        setError(null);
      })
      .finally(() => setLoading(false));
  }, [city]);

  const uniqueCities = Array.from(new Set(theatres.map((t) => t.city))).sort();

  return (
    <AppShell>
      <span className="sv-badge sv-badge-accent">Multi-Owner Network</span>
      <h1 style={{ marginTop: "0.55rem" }}>Approved Theatres</h1>
      <p style={{ color: "var(--sv-text-muted)" }}>
        Every venue listed on SeatVision by 3click is verified by platform administrators and equipped with 3D seat layouts.
      </p>

      <div className="sv-filter-bar" style={{ maxWidth: "340px" }}>
        <div className="sv-field sv-filter-grow">
          <label htmlFor="t-city">Filter by city</label>
          <select id="t-city" className="sv-input" value={city} onChange={(e) => setCity(e.target.value)}>
            <option value="">All cities</option>
            {uniqueCities.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </div>
      </div>

      {error && <div role="alert" className="sv-alert sv-alert-error" style={{ marginTop: "1rem" }}>{error}</div>}

      {loading ? (
        <p style={{ color: "var(--sv-text-muted)", marginTop: "1.5rem" }}>Loading theatres...</p>
      ) : (
        <div className="sv-card-grid">
          {theatres.map((t) => (
            <article key={t.id} className="sv-card">
              <div style={{ display: "flex", justifyContent: "space-between", gap: "0.5rem" }}>
                <span className="sv-badge sv-badge-accent">{t.city}</span>
                <span style={{ fontSize: "0.8rem", color: "var(--sv-text-faint)" }}>
                  {t.screenCount} screens · {t.totalSeats} seats
                </span>
              </div>
              <h2 style={{ fontSize: "1.2rem", marginTop: "0.65rem" }}>{t.name}</h2>
              <p style={{ fontSize: "0.86rem", color: "var(--sv-text-muted)", margin: "0 0 0.75rem" }}>
                {t.address}
              </p>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "0.35rem" }}>
                {t.formats.map((f) => (
                  <span key={f} className="sv-badge">{f.replaceAll("_", " ")}</span>
                ))}
                {t.amenities.slice(0, 3).map((a) => (
                  <span key={a} className="sv-badge">{a}</span>
                ))}
              </div>
            </article>
          ))}
        </div>
      )}
    </AppShell>
  );
}
