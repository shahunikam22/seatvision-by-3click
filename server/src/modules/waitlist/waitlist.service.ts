import { withTransaction } from "../../config/db.js";
import { emitWaitlistOffer } from "../../realtime/socket.js";
import { logAudit } from "../../utils/audit.js";

export async function promoteWaitlistForShow(showId: number): Promise<number | null> {
  let promoted: { userId: number; entryId: number; offeredUntil: string } | null = null;

  await withTransaction(async (db) => {
    await db.query(
      `UPDATE waitlist_entries
       SET status = 'EXPIRED'
       WHERE show_id = $1 AND status = 'OFFERED' AND offered_until < NOW()`,
      [showId],
    );

    const waiting = await db.query<Record<string, unknown>>(
      `SELECT id, user_id, seat_count, preferred_category, require_wheelchair
       FROM waitlist_entries
       WHERE show_id = $1 AND status = 'WAITING'
       ORDER BY created_at ASC
       LIMIT 10 FOR UPDATE`,
      [showId],
    );
    if (waiting.rows.length === 0) return;

    const avail = await db.query<Record<string, unknown>>(
      `SELECT st.category, st.is_wheelchair
       FROM show_seat_inventory i
       JOIN seats st ON st.id = i.seat_id
       WHERE i.show_id = $1
         AND (i.status = 'AVAILABLE' OR (i.status = 'LOCKED' AND i.lock_expires_at < NOW()))`,
      [showId],
    );

    for (const entry of waiting.rows) {
      const needed = Number(entry.seat_count);
      const cat = String(entry.preferred_category);
      const reqAda = Boolean(entry.require_wheelchair);

      const matching = avail.rows.filter(
        (s) => (cat === "ANY" || s.category === cat) && (!reqAda || Boolean(s.is_wheelchair)),
      );
      if (matching.length >= needed) {
        const offeredUntil = new Date(Date.now() + 10 * 60_000).toISOString();
        await db.query(
          "UPDATE waitlist_entries SET status = 'OFFERED', offered_until = $1 WHERE id = $2",
          [offeredUntil, entry.id],
        );
        await logAudit(
          {
            actorUserId: null,
            actorRole: "SYSTEM",
            action: "WAITLIST_OFFERED",
            entityType: "waitlist_entries",
            entityId: Number(entry.id),
            metadata: { showId, userId: Number(entry.user_id), offeredUntil },
          },
          db,
        );
        promoted = { userId: Number(entry.user_id), entryId: Number(entry.id), offeredUntil };
        break;
      }
    }
  });

  if (promoted) {
    const p = promoted as { userId: number; entryId: number; offeredUntil: string };
    emitWaitlistOffer({ showId, ...p });
    return p.entryId;
  }
  return null;
}
