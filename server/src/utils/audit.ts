import { query, type DbClient } from "../config/db.js";

export interface AuditEntry {
  actorUserId: number | null;
  actorRole: string;
  action: string;
  entityType: string;
  entityId?: number | null;
  metadata?: Record<string, unknown>;
}

/**
 * Records security, approval, and operational events without ever persisting
 * passwords, JWTs, card numbers, CVVs, or UPI PINs.
 */
export async function logAudit(entry: AuditEntry, db?: DbClient): Promise<void> {
  const exec = db ? db.query.bind(db) : query;
  try {
    await exec(
      `INSERT INTO audit_logs (actor_user_id, actor_role, action, entity_type, entity_id, metadata)
       VALUES ($1, $2, $3, $4, $5, $6::jsonb)`,
      [
        entry.actorUserId,
        entry.actorRole,
        entry.action,
        entry.entityType,
        entry.entityId ?? null,
        entry.metadata ? JSON.stringify(entry.metadata) : null,
      ],
    );
  } catch (err) {
    console.warn("[SeatVision Audit] Failed to write audit log:", (err as Error).message);
  }
}
