import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ApiClientError, apiRequest } from "../../api/client";
import { AuthFormCard } from "../../components/auth/AuthFormCard";
import { useAuth, type AuthUser } from "../../context/AuthContext";

export function CustomerLoginPage() {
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
      setError("Please enter both your email and password.");
      return;
    }

    setSubmitting(true);
    try {
      const data = await apiRequest<{ user: AuthUser }>("/auth/customer/login", {
        method: "POST",
        body: JSON.stringify({ email: email.trim(), password }),
      });
      setUser(data.user);
      navigate("/movies");
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : "Could not sign in. Please try again.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthFormCard
      portalLabel="Customer Portal"
      title="Welcome back"
      subtitle="Sign in to preview seats in 3D, lock shows, manage tickets, and view waitlists."
      error={error}
      onSubmit={handleSubmit}
      submitLabel="Sign in as Customer"
      submitting={submitting}
      footer={
        <span>
          New to SeatVision by 3click?{" "}
          <Link to="/register" style={{ color: "var(--sv-ember)" }}>
            Create a customer account
          </Link>
        </span>
      }
    >
      <div className="sv-field">
        <label htmlFor="cust-email">Email</label>
        <input
          id="cust-email"
          className="sv-input"
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
      </div>
      <div className="sv-field">
        <label htmlFor="cust-password">Password</label>
        <input
          id="cust-password"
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
