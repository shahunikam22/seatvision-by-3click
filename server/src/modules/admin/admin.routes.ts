import { Router } from "express";
import { z } from "zod";
import { query } from "../../config/db.js";
import { requireAuth, requireRole } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { logAudit } from "../../utils/audit.js";
import { AppError } from "../../utils/errors.js";

export const adminRouter = Router();
adminRouter.use(requireAuth, requireRole("ADMIN"));

const decisionSchema = z.object({
  decision: z.enum(["APPROVED", "REJECTED"]),
  reason: z.string().trim().max(500).optional(),
});

adminRouter.get("/dashboard", async (_req, res, next) => {
  try {
    const result = await query<Record<string, unknown>>(`
      SELECT
        (SELECT COUNT(*) FROM owner_profiles WHERE approval_status = 'PENDING') AS pending_owners,
        (SELECT COUNT(*) FROM owner_profiles WHERE approval_status = 'APPROVED') AS approved_owners,
        (SELECT COUNT(*) FROM theatres WHERE approval_status = 'PENDING') AS pending_theatres,
        (SELECT COUNT(*) FROM theatres WHERE approval_status = 'APPROVED') AS approved_theatres,
        (SELECT COUNT(*) FROM users WHERE role = 'CUSTOMER') AS customers,
        (SELECT COALESCE(SUM(total_paise), 0) FROM bookings WHERE status = 'CONFIRMED') AS gross_revenue_paise,
        (SELECT COALESCE(SUM(commission_paise), 0) FROM bookings WHERE status = 'CONFIRMED') AS commission_paise
    `);
    const counts = result.rows[0];
    res.json({
      kpis: {
        pendingOwners: Number(counts.pending_owners),
        approvedOwners: Number(counts.approved_owners),
        pendingTheatres: Number(counts.pending_theatres),
        approvedTheatres: Number(counts.approved_theatres),
        customers: Number(counts.customers),
        grossRevenuePaise: Number(counts.gross_revenue_paise),
        commissionPaise: Number(counts.commission_paise),
      },
    });
  } catch (err) {
    next(err);
  }
});

adminRouter.get("/owners", async (_req, res, next) => {
  try {
    const result = await query<Record<string, unknown>>(
      `SELECT o.id, o.business_name, o.gst_number, o.approval_status, o.payout_mode, o.bank_last4, o.created_at,
              u.full_name, u.email, u.phone
       FROM owner_profiles o
       JOIN users u ON u.id = o.user_id
       ORDER BY CASE o.approval_status WHEN 'PENDING' THEN 1 WHEN 'APPROVED' THEN 2 ELSE 3 END, o.created_at DESC`,
    );
    res.json({
      owners: result.rows.map((r) => ({
        id: Number(r.id),
        businessName: String(r.business_name),
        gstNumber: r.gst_number ? String(r.gst_number) : null,
        approvalStatus: String(r.approval_status),
        payoutMode: String(r.payout_mode),
        bankLast4: r.bank_last4 ? String(r.bank_last4) : null,
        fullName: String(r.full_name),
        email: String(r.email),
        phone: r.phone ? String(r.phone) : null,
        createdAt: r.created_at,
      })),
    });
  } catch (err) {
    next(err);
  }
});

adminRouter.post("/owners/:id/decision", validate(decisionSchema), async (req, res, next) => {
  try {
    const ownerId = Number(req.params.id);
    const { decision, reason } = req.body;
    const existing = await query("SELECT id FROM owner_profiles WHERE id = $1 LIMIT 1", [ownerId]);
    if (existing.rows.length === 0) throw new AppError(404, "OWNER_NOT_FOUND", "Owner not found.");

    await query(
      `UPDATE owner_profiles
       SET approval_status = $1, approved_by = $2, approved_at = NOW(), rejection_reason = $3
       WHERE id = $4`,
      [decision, req.user!.id, decision === "REJECTED" ? (reason ?? "Not approved") : null, ownerId],
    );
    await logAudit({
      actorUserId: req.user!.id,
      actorRole: "ADMIN",
      action: `OWNER_${decision}`,
      entityType: "owner_profiles",
      entityId: ownerId,
      metadata: reason ? { reason } : undefined,
    });
    res.json({ ok: true, id: ownerId, approvalStatus: decision });
  } catch (err) {
    next(err);
  }
});

adminRouter.get("/theatres", async (_req, res, next) => {
  try {
    const result = await query<Record<string, unknown>>(
      `SELECT t.id, t.name, t.city, t.state, t.address, t.approval_status, t.created_at,
              o.business_name AS owner_business_name,
              (SELECT COUNT(*) FROM screens sc WHERE sc.theatre_id = t.id) AS screen_count
       FROM theatres t
       JOIN owner_profiles o ON o.id = t.owner_id
       ORDER BY CASE t.approval_status WHEN 'PENDING' THEN 1 WHEN 'APPROVED' THEN 2 ELSE 3 END, t.created_at DESC`,
    );
    res.json({
      theatres: result.rows.map((r) => ({
        id: Number(r.id),
        name: String(r.name),
        city: String(r.city),
        state: String(r.state),
        address: String(r.address),
        approvalStatus: String(r.approval_status),
        ownerBusinessName: String(r.owner_business_name),
        screenCount: Number(r.screen_count),
        createdAt: r.created_at,
      })),
    });
  } catch (err) {
    next(err);
  }
});

adminRouter.post("/theatres/:id/decision", validate(decisionSchema), async (req, res, next) => {
  try {
    const theatreId = Number(req.params.id);
    const { decision, reason } = req.body;
    const existing = await query("SELECT id FROM theatres WHERE id = $1 LIMIT 1", [theatreId]);
    if (existing.rows.length === 0) throw new AppError(404, "THEATRE_NOT_FOUND", "Theatre not found.");

    await query(
      `UPDATE theatres
       SET approval_status = $1, approved_by = $2, approved_at = NOW(), rejection_reason = $3
       WHERE id = $4`,
      [decision, req.user!.id, decision === "REJECTED" ? (reason ?? "Not approved") : null, theatreId],
    );
    await logAudit({
      actorUserId: req.user!.id,
      actorRole: "ADMIN",
      action: `THEATRE_${decision}`,
      entityType: "theatres",
      entityId: theatreId,
      metadata: reason ? { reason } : undefined,
    });
    res.json({ ok: true, id: theatreId, approvalStatus: decision });
  } catch (err) {
    next(err);
  }
});

adminRouter.get("/audit-logs", async (_req, res, next) => {
  try {
    const result = await query<Record<string, unknown>>(
      `SELECT id, actor_user_id, actor_role, action, entity_type, entity_id, metadata, created_at
       FROM audit_logs ORDER BY created_at DESC LIMIT 100`,
    );
    res.json({
      logs: result.rows.map((r) => ({
        id: Number(r.id),
        actorUserId: r.actor_user_id ? Number(r.actor_user_id) : null,
        actorRole: String(r.actor_role),
        action: String(r.action),
        entityType: String(r.entity_type),
        entityId: r.entity_id ? Number(r.entity_id) : null,
        metadata: r.metadata ?? null,
        createdAt: r.created_at,
      })),
    });
  } catch (err) {
    next(err);
  }
});
