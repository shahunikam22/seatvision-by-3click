import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ApiClientError, apiRequest } from "../../api/client";
import { AuthFormCard } from "../../components/auth/AuthFormCard";
import { useAuth, type AuthUser } from "../../context/AuthContext";

export function OwnerRegisterPage() {
  const { setUser } = useAuth();
  const navigate = useNavigate();
  const [fullName, setFullName] = useState("");
  const [businessName, setBusinessName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [gstNumber, setGstNumber] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    if (!fullName.trim() || !businessName.trim() || !email.trim() || !phone.trim() || password.length < 8) {
      setError("Complete all required business fields and choose a strong password.");
      return;
    }

    setSubmitting(true);
    try {
      const data = await apiRequest<{ user: AuthUser; message?: string }>("/auth/owner/register", {
        method: "POST",
        body: JSON.stringify({
          fullName: fullName.trim(),
          businessName: businessName.trim(),
          email: email.trim(),
          phone: phone.trim(),
          gstNumber: gstNumber.trim() || undefined,
          password,
        }),
      });
      setUser(data.user);
      setSuccess(data.message ?? "Registered! Awaiting platform admin approval.");
      setTimeout(() => navigate("/owner"), 600);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Could not register owner.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthFormCard
      portalLabel="Owner Onboarding"
      title="List Your Theatre on SeatVision"
      subtitle="Accounts start in Pending status until reviewed by a 3click Platform Admin."
      error={error}
      success={success}
      onSubmit={handleSubmit}
      submitLabel="Submit Owner Application"
      submitting={submitting}
      footer={
        <span>
          Already a partner?{" "}
          <Link to="/owner/login" style={{ color: "var(--sv-ember)" }}>
            Sign in here
          </Link>
        </span>
      }
    >
      <div className="sv-field">
        <label htmlFor="oreg-name">Owner Full Name</label>
        <input id="oreg-name" className="sv-input" required value={fullName} onChange={(e) => setFullName(e.target.value)} />
      </div>
      <div className="sv-field">
        <label htmlFor="oreg-biz">Theatre Group / Business Name</label>
        <input id="oreg-biz" className="sv-input" required value={businessName} onChange={(e) => setBusinessName(e.target.value)} />
      </div>
      <div className="sv-field">
        <label htmlFor="oreg-email">Business Email</label>
        <input id="oreg-email" className="sv-input" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
      </div>
      <div className="sv-field">
        <label htmlFor="oreg-phone">Business Phone</label>
        <input id="oreg-phone" className="sv-input" type="tel" required value={phone} onChange={(e) => setPhone(e.target.value)} />
      </div>
      <div className="sv-field">
        <label htmlFor="oreg-gst">GST Number (optional, 15 chars)</label>
        <input id="oreg-gst" className="sv-input" maxLength={15} value={gstNumber} onChange={(e) => setGstNumber(e.target.value.toUpperCase())} />
      </div>
      <div className="sv-field">
        <label htmlFor="oreg-password">Password</label>
        <input id="oreg-password" className="sv-input" type="password" required value={password} onChange={(e) => setPassword(e.target.value)} />
      </div>
    </AuthFormCard>
  );
}
