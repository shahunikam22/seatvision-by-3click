import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ApiClientError, apiRequest } from "../../api/client";
import { AuthFormCard } from "../../components/auth/AuthFormCard";
import { useAuth, type AuthUser } from "../../context/AuthContext";

export function OwnerLoginPage() {
  const { setUser } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    if (!email.trim() || !password) {
      setError("Please enter your owner email and password.");
      return;
    }

    setSubmitting(true);
    try {
      const data = await apiRequest<{ user: AuthUser }>("/auth/owner/login", {
        method: "POST",
        body: JSON.stringify({ email: email.trim(), password }),
      });
      setUser(data.user);
      navigate("/owner");
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Could not sign in.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthFormCard
      portalLabel="Theatre Owner Portal"
      title="Theatre Owner Sign In"
      subtitle="Manage only your theatres, 3D seat layouts, shows, payout accounts, forecasts, and price approvals."
      error={error}
      onSubmit={handleSubmit}
      submitLabel="Sign in to Owner Console"
      submitting={submitting}
      footer={
        <span>
          New theatre partner?{" "}
          <Link to="/owner/register" style={{ color: "var(--sv-ember)" }}>
            Register your theatre business
          </Link>
        </span>
      }
    >
      <div className="sv-field">
        <label htmlFor="owner-email">Business Email</label>
        <input
          id="owner-email"
          className="sv-input"
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
      </div>
      <div className="sv-field">
        <label htmlFor="owner-password">Password</label>
        <input
          id="owner-password"
          className="sv-input"
          type="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </div>
    </AuthFormCard>
  );
}
