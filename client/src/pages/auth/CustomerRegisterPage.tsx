import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ApiClientError, apiRequest } from "../../api/client";
import { AuthFormCard } from "../../components/auth/AuthFormCard";
import { useAuth, type AuthUser } from "../../context/AuthContext";

export function CustomerRegisterPage() {
  const { setUser } = useAuth();
  const navigate = useNavigate();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    if (!fullName.trim() || !email.trim() || password.length < 8) {
      setError("Enter your name, email, and a password of at least 8 characters with a number.");
      return;
    }

    setSubmitting(true);
    try {
      const data = await apiRequest<{ user: AuthUser }>("/auth/customer/register", {
        method: "POST",
        body: JSON.stringify({
          fullName: fullName.trim(),
          email: email.trim(),
          phone: phone.trim() || undefined,
          password,
        }),
      });
      setUser(data.user);
      navigate("/movies");
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Could not create account.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthFormCard
      portalLabel="Customer Registration"
      title="Create your account"
      subtitle="Join SeatVision by 3click to save accessibility preferences, group bookings, and QR tickets."
      error={error}
      onSubmit={handleSubmit}
      submitLabel="Create Customer Account"
      submitting={submitting}
      footer={
        <span>
          Already registered?{" "}
          <Link to="/login" style={{ color: "var(--sv-ember)" }}>
            Sign in
          </Link>
        </span>
      }
    >
      <div className="sv-field">
        <label htmlFor="reg-name">Full Name</label>
        <input
          id="reg-name"
          className="sv-input"
          type="text"
          autoComplete="name"
          required
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
        />
      </div>
      <div className="sv-field">
        <label htmlFor="reg-email">Email</label>
        <input
          id="reg-email"
          className="sv-input"
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
      </div>
      <div className="sv-field">
        <label htmlFor="reg-phone">Phone (optional)</label>
        <input
          id="reg-phone"
          className="sv-input"
          type="tel"
          autoComplete="tel"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
        />
      </div>
      <div className="sv-field">
        <label htmlFor="reg-password">Password</label>
        <input
          id="reg-password"
          className="sv-input"
          type="password"
          autoComplete="new-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <span className="sv-field-hint">At least 8 characters with letters and numbers.</span>
      </div>
    </AuthFormCard>
  );
}
