import type { FormEvent, ReactNode } from "react";
import { Link } from "react-router-dom";
import { AppShell } from "../components/layout/AppShell";

interface AuthFormCardProps {
  portalLabel: string;
  title: string;
  subtitle: string;
  error?: string | null;
  success?: string | null;
  onSubmit: (e: FormEvent<HTMLFormElement>) => void;
  submitLabel: string;
  submitting: boolean;
  children: ReactNode;
  footer?: ReactNode;
}

export function AuthFormCard({
  portalLabel,
  title,
  subtitle,
  error,
  success,
  onSubmit,
  submitLabel,
  submitting,
  children,
  footer,
}: AuthFormCardProps) {
  return (
    <AppShell>
      <div className="sv-auth-wrap">
        <div className="sv-card">
          <div className="sv-auth-eyebrow">
            <span className="sv-auth-dot" aria-hidden="true" />
            <span>SeatVision by 3click · {portalLabel}</span>
          </div>
          <h1>{title}</h1>
          <p style={{ color: "var(--sv-text-muted)", margin: 0, fontSize: "0.94rem" }}>
            {subtitle}
          </p>

          {error && (
            <div role="alert" className="sv-alert sv-alert-error" style={{ marginTop: "1rem" }}>
              {error}
            </div>
          )}
          {success && (
            <div role="status" className="sv-alert sv-alert-success" style={{ marginTop: "1rem" }}>
              {success}
            </div>
          )}

          <form className="sv-form" onSubmit={onSubmit} noValidate>
            {children}
            <button type="submit" className="sv-btn sv-btn-primary" disabled={submitting}>
              {submitting ? "Please wait..." : submitLabel}
            </button>
          </form>

          {footer && <div style={{ marginTop: "1rem", fontSize: "0.88rem" }}>{footer}</div>}

          <div className="sv-portal-tabs" aria-label="Switch login portal">
            <Link to="/login">Customer Login</Link>
            <Link to="/owner/login">Theatre Owner Login</Link>
            <Link to="/admin/login">Admin Login</Link>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
