import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ApiClientError, apiRequest } from "../../api/client";
import { AppShell } from "../../components/layout/AppShell";
import { useAuth } from "../../context/AuthContext";

interface AdminKpis {
  pendingOwners: number;
  approvedOwners: number;
  pendingTheatres: number;
  approvedTheatres: number;
  customers: number;
  grossRevenuePaise: number;
  commissionPaise: number;
}

interface OwnerRow {
  id: number;
  businessName: string;
  fullName: string;
  email: string;
  approvalStatus: string;
  payoutMode: string;
}

interface TheatreRow {
  id: number;
  name: string;
  city: string;
  state: string;
  ownerBusinessName: string;
  screenCount: number;
  approvalStatus: string;
}

interface AuditRow {
  id: number;
  actorRole: string;
  action: string;
  entityType: string;
  entityId: number | null;
  createdAt: string;
}

export function AdminDashboardPage() {
  const { user } = useAuth();
  const [kpis, setKpis] = useState<AdminKpis | null>(null);
  const [owners, setOwners] = useState<OwnerRow[]>([]);
  const [theatres, setTheatres] = useState<TheatreRow[]>([]);
  const [logs, setLogs] = useState<AuditRow[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    if (!user || user.role !== "ADMIN") return;
    try {
      const [dRes, oRes, tRes, lRes] = await Promise.all([
        apiRequest<{ kpis: AdminKpis }>("/admin/dashboard"),
        apiRequest<{ owners: OwnerRow[] }>("/admin/owners"),
        apiRequest<{ theatres: TheatreRow[] }>("/admin/theatres"),
        apiRequest<{ logs: AuditRow[] }>("/admin/audit-logs"),
      ]);
      setKpis(dRes.kpis);
      setOwners(oRes.owners);
      setTheatres(tRes.theatres);
      setLogs(lRes.logs);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Failed to load admin console.");
    }
  }, [user]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  async function decideOwner(id: number, decision: "APPROVED" | "REJECTED") {
    setError(null); setMessage(null);
    try {
      await apiRequest(`/admin/owners/${id}/decision`, {
        method: "POST",
        body: JSON.stringify({ decision }),
      });
      setMessage(`Owner #${id} marked ${decision}.`);
      await loadAll();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Decision failed.");
    }
  }

  async function decideTheatre(id: number, decision: "APPROVED" | "REJECTED") {
    setError(null); setMessage(null);
    try {
      await apiRequest(`/admin/theatres/${id}/decision`, {
        method: "POST",
        body: JSON.stringify({ decision }),
      });
      setMessage(`Theatre #${id} marked ${decision}.`);
      await loadAll();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Decision failed.");
    }
  }

  if (!user || user.role !== "ADMIN") {
    return (
      <AppShell>
        <div className="sv-card" style={{ maxWidth: "560px", margin: "2rem auto" }}>
          <h1>Platform Admin Access Required</h1>
          <p style={{ color: "var(--sv-text-muted)" }}>
            Sign in through the separate 3click Admin portal to approve owners and theatres.
          </p>
          <Link to="/admin/login" className="sv-btn sv-btn-primary">Admin Login</Link>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <span className="sv-badge sv-badge-accent">3click Platform Administration</span>
      <h1 style={{ marginTop: "0.55rem" }}>Admin Approval Console</h1>

      {error && <div role="alert" className="sv-alert sv-alert-error" style={{ marginTop: "1rem" }}>{error}</div>}
      {message && <div role="status" className="sv-alert sv-alert-success" style={{ marginTop: "1rem" }}>{message}</div>}

      {kpis && (
        <div className="sv-kpi-grid">
          <div className="sv-card"><span className="sv-kpi-label">Pending Owners</span><strong className="sv-kpi-val">{kpis.pendingOwners}</strong></div>
          <div className="sv-card"><span className="sv-kpi-label">Pending Theatres</span><strong className="sv-kpi-val">{kpis.pendingTheatres}</strong></div>
          <div className="sv-card"><span className="sv-kpi-label">Approved Venues</span><strong className="sv-kpi-val">{kpis.approvedTheatres}</strong></div>
          <div className="sv-card"><span className="sv-kpi-label">Platform Commission</span><strong className="sv-kpi-val">₹{Math.round(kpis.commissionPaise / 100)}</strong></div>
        </div>
      )}

      <div className="sv-two-col" style={{ marginTop: "1.5rem" }}>
        <div className="sv-card">
          <h2>Theatre Owners</h2>
          <div style={{ display: "grid", gap: "0.75rem", marginTop: "0.85rem" }}>
            {owners.map((o) => (
              <div key={o.id} className="sv-subcard">
                <div style={{ display: "flex", justifyContent: "space-between", gap: "0.5rem" }}>
                  <strong>{o.businessName}</strong>
                  <span className="sv-badge">{o.approvalStatus}</span>
                </div>
                <p style={{ fontSize: "0.82rem", color: "var(--sv-text-muted)", margin: "0.2rem 0 0.6rem" }}>
                  {o.fullName} · {o.email} · Payout: {o.payoutMode}
                </p>
                <div style={{ display: "flex", gap: "0.45rem" }}>
                  <button type="button" className="sv-btn sv-btn-primary" onClick={() => void decideOwner(o.id, "APPROVED")}>Approve</button>
                  <button type="button" className="sv-btn sv-btn-ghost" onClick={() => void decideOwner(o.id, "REJECTED")}>Reject</button>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="sv-card">
          <h2>Theatre Venues</h2>
          <div style={{ display: "grid", gap: "0.75rem", marginTop: "0.85rem" }}>
            {theatres.map((t) => (
              <div key={t.id} className="sv-subcard">
                <div style={{ display: "flex", justifyContent: "space-between", gap: "0.5rem" }}>
                  <strong>{t.name}</strong>
                  <span className="sv-badge">{t.approvalStatus}</span>
                </div>
                <p style={{ fontSize: "0.82rem", color: "var(--sv-text-muted)", margin: "0.2rem 0 0.6rem" }}>
                  {t.city}, {t.state} · Owner: {t.ownerBusinessName} · {t.screenCount} screens
                </p>
                <div style={{ display: "flex", gap: "0.45rem" }}>
                  <button type="button" className="sv-btn sv-btn-primary" onClick={() => void decideTheatre(t.id, "APPROVED")}>Approve</button>
                  <button type="button" className="sv-btn sv-btn-ghost" onClick={() => void decideTheatre(t.id, "REJECTED")}>Reject</button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="sv-card" style={{ marginTop: "1.5rem" }}>
        <h2>Recent Security & Approval Audit Log</h2>
        <div className="sv-table-wrap">
          <table className="sv-table">
            <thead>
              <tr>
                <th>Time</th>
                <th>Role</th>
                <th>Action</th>
                <th>Entity</th>
              </tr>
            </thead>
            <tbody>
              {logs.slice(0, 15).map((l) => (
                <tr key={l.id}>
                  <td>{new Date(l.createdAt).toLocaleString("en-IN")}</td>
                  <td>{l.actorRole}</td>
                  <td><code>{l.action}</code></td>
                  <td>{l.entityType}#{l.entityId ?? "-"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </AppShell>
  );
}
