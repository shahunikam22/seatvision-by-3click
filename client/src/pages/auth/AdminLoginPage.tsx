import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { ApiClientError, apiRequest } from "../../api/client";
import { AuthFormCard } from "../../components/auth/AuthFormCard";
import { useAuth, type AuthUser } from "../../context/AuthContext";

export function AdminLoginPage() {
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
      setError("Enter your platform administrator credentials.");
      return;
    }

    setSubmitting(true);
    try {
      const data = await apiRequest<{ user: AuthUser }>("/auth/admin/login", {
        method: "POST",
        body: JSON.stringify({ email: email.trim(), password }),
      });
      setUser(data.user);
      navigate("/admin");
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Could not sign in.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthFormCard
      portalLabel="Platform Administration"
      title="Admin Sign In"
      subtitle="Restricted to 3click platform administrators for approving theatre owners, venues, and auditing settlements."
      error={error}
      onSubmit={handleSubmit}
      submitLabel="Sign in as Admin"
      submitting={submitting}
    >
      <div className="sv-field">
        <label htmlFor="admin-email">Admin Email</label>
        <input
          id="admin-email"
          className="sv-input"
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
      </div>
      <div className="sv-field">
        <label htmlFor="admin-password">Password</label>
        <input
          id="admin-password"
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
