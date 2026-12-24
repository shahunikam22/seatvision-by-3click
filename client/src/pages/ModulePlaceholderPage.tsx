import { Link } from "react-router-dom";
import { AppShell } from "../components/layout/AppShell";
import { useAuth } from "../context/AuthContext";

interface PlaceholderProps {
  title: string;
  moduleTag: string;
  description: string;
  showStepper?: boolean;
}

export function ModulePlaceholderPage({
  title,
  moduleTag,
  description,
  showStepper = false,
}: PlaceholderProps) {
  const { user } = useAuth();

  return (
    <AppShell>
      <div className="sv-card" style={{ maxWidth: "760px", margin: "1rem auto" }}>
        <span className="sv-badge sv-badge-accent">{moduleTag}</span>
        <h1 style={{ marginTop: "0.75rem" }}>{title}</h1>
        <p style={{ color: "var(--sv-text-muted)" }}>{description}</p>

        {showStepper && (
          <div className="sv-stepper" aria-label="Booking steps">
            <span className="sv-step active">1. Movie</span>
            <span className="sv-step">2. Show</span>
            <span className="sv-step">3. Seats (3D / 2D)</span>
            <span className="sv-step">4. Payment</span>
            <span className="sv-step">5. Ticket</span>
          </div>
        )}

        {user && (
          <p style={{ fontSize: "0.88rem", color: "var(--sv-text-muted)" }}>
            Signed in as <strong>{user.fullName}</strong> ({user.role})
            {user.ownerProfile ? ` — Owner status: ${user.ownerProfile.approvalStatus}` : ""}
          </p>
        )}

        <div style={{ display: "flex", gap: "0.6rem", flexWrap: "wrap", marginTop: "1.25rem" }}>
          <Link to="/" className="sv-btn sv-btn-ghost">Back to Home</Link>
          <Link to="/movies" className="sv-btn sv-btn-primary">Movies</Link>
        </div>
      </div>
    </AppShell>
  );
}
