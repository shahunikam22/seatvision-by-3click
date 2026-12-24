import { Check, Copy, Tag } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { apiRequest } from "../api/client";
import { AppShell } from "../components/layout/AppShell";
import { DEMO_PROMOS } from "../data/demoCatalog";

interface PromoOffer {
  id: number;
  code: string;
  title: string;
  description: string;
  discountType: "FLAT" | "PERCENT";
  discountValue: number;
  minOrderPaise: number;
  maxDiscountPaise: number;
  validUntil: string;
}

export function OffersPage() {
  const [promos, setPromos] = useState<PromoOffer[]>([]);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  useEffect(() => {
    apiRequest<{ promos: PromoOffer[] }>("/promos")
      .then((d) => setPromos(d.promos))
      .catch(() => setPromos(DEMO_PROMOS));
  }, []);

  function copyCode(code: string) {
    navigator.clipboard?.writeText(code).catch(() => {});
    setCopiedCode(code);
    window.setTimeout(() => setCopiedCode(null), 1800);
  }

  return (
    <AppShell>
      <span className="sv-badge sv-badge-accent"><Tag size={12} /> SeatVision by 3click Deals</span>
      <h1 style={{ marginTop: "0.55rem" }}>Offers, Promo Codes &amp; Student Passes</h1>
      <p style={{ color: "var(--sv-text-muted)", maxWidth: "60ch" }}>
        Copy any promo code below and apply it at Checkout — discounts are validated securely on the server.
      </p>

      <div className="sv-card-grid">
        {promos.map((p) => (
          <article key={p.id} className="sv-offer-card">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "0.5rem" }}>
              <span className="sv-badge sv-badge-accent">
                {p.discountType === "FLAT"
                  ? `₹${Math.round(p.discountValue / 100)} OFF`
                  : `${p.discountValue}% OFF`}
              </span>
              <span style={{ fontSize: "0.75rem", color: "var(--sv-text-faint)" }}>
                Valid till {new Date(p.validUntil).toLocaleDateString("en-IN")}
              </span>
            </div>
            <h2 style={{ marginTop: "0.7rem", fontSize: "1.25rem" }}>{p.title}</h2>
            <p style={{ color: "var(--sv-text-muted)", fontSize: "0.88rem", flex: 1 }}>
              {p.description}
              <br />
              <small style={{ color: "var(--sv-text-faint)" }}>
                Min order ₹{Math.round(p.minOrderPaise / 100)} · Max discount ₹{Math.round(p.maxDiscountPaise / 100)}
              </small>
            </p>
            <div className="sv-coupon-bar">
              <code>{p.code}</code>
              <button type="button" className="sv-btn sv-btn-primary" style={{ padding: "0.4rem 0.75rem" }} onClick={() => copyCode(p.code)}>
                {copiedCode === p.code ? <><Check size={14} /> Copied</> : <><Copy size={14} /> Copy</>}
              </button>
            </div>
          </article>
        ))}
      </div>

      <div style={{ marginTop: "1.75rem" }}>
        <Link to="/movies" className="sv-btn sv-btn-primary">Browse Movies &amp; Redeem →</Link>
      </div>
    </AppShell>
  );
}
