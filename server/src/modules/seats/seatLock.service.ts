import crypto from "node:crypto";
import { withTransaction } from "../../config/db.js";
import { env } from "../../config/env.js";
import { emitSeatUpdate } from "../../realtime/socket.js";
import { AppError } from "../../utils/errors.js";
import { promoteWaitlistForShow } from "../waitlist/waitlist.service.js";

export interface LockResult {
  showId: number;
  lockToken: string;
  seatIds: number[];
  seatCodes: string[];
  lockExpiresAt: string;
  totalSeatsPaise: number;
}

export async function lockShowSeats(
  showId: number,
  userId: number,
  seatIds: number[],
): Promise<LockResult> {
  const uniqueIds = Array.from(new Set(seatIds)).sort((a, b) => a - b);
  if (uniqueIds.length === 0 || uniqueIds.length > 10) {
    throw new AppError(400, "INVALID_SEAT_COUNT", "Select between 1 and 10 seats to lock.");
  }

  const lockToken = crypto.randomUUID();
  const expiresAt = new Date(Date.now() + env.SEAT_LOCK_MINUTES * 60_000);

  const result = await withTransaction(async (db) => {
    const showRes = await db.query<Record<string, unknown>>(
      `SELECT s.id, s.status, s.sales_cutoff_at
       FROM shows s
       JOIN theatres t ON t.id = s.theatre_id
       WHERE s.id = $1 AND t.approval_status = 'APPROVED' AND t.is_active = TRUE
       LIMIT 1`,
      [showId],
    );
    if (showRes.rows.length === 0 || showRes.rows[0].status !== "SCHEDULED") {
      throw new AppError(404, "SHOW_UNAVAILABLE", "Show is not open for booking.");
    }
    if (showRes.rows[0].sales_cutoff_at && new Date(String(showRes.rows[0].sales_cutoff_at)).getTime() < Date.now()) {
      throw new AppError(409, "SALES_CLOSED", "Online booking has closed for this showtime.");
    }

    const res = await db.query<Record<string, unknown>>(
      `SELECT i.id, i.seat_id, i.status, i.locked_by_user_id, i.lock_expires_at,
              i.effective_price_paise, st.seat_code
       FROM show_seat_inventory i
       JOIN seats st ON st.id = i.seat_id
       WHERE i.show_id = $1 AND i.seat_id = ANY($2::bigint[])
       FOR UPDATE OF i`,
      [showId, uniqueIds],
    );

    if (res.rows.length !== uniqueIds.length) {
      throw new AppError(404, "SEAT_NOT_FOUND", "One or more selected seats do not exist for this show.");
    }

    const now = Date.now();
    const unavailableCodes: string[] = [];

    for (const r of res.rows) {
      const status = String(r.status);
      const isExpired =
        status === "LOCKED" &&
        r.lock_expires_at !== null &&
        new Date(String(r.lock_expires_at)).getTime() < now;
      const ownedBySameUser = status === "LOCKED" && Number(r.locked_by_user_id) === userId;

      if (status === "BOOKED" || status === "BLOCKED") {
        unavailableCodes.push(String(r.seat_code));
      } else if (status === "LOCKED" && !isExpired && !ownedBySameUser) {
        unavailableCodes.push(String(r.seat_code));
      }
    }

    if (unavailableCodes.length > 0) {
      throw new AppError(
        409,
        "SEATS_UNAVAILABLE",
        `Seats no longer available: ${unavailableCodes.join(", ")}.`,
        { seatCodes: unavailableCodes },
      );
    }

    await db.query(
      `UPDATE show_seat_inventory
       SET status = 'LOCKED', lock_token = $1, locked_by_user_id = $2, lock_expires_at = $3
       WHERE show_id = $4 AND seat_id = ANY($5::bigint[])`,
      [lockToken, userId, expiresAt.toISOString(), showId, uniqueIds],
    );

    return {
      seatCodes: res.rows.map((r) => String(r.seat_code)),
      totalSeatsPaise: res.rows.reduce((sum, r) => sum + Number(r.effective_price_paise), 0),
    };
  });

  emitSeatUpdate({ showId, seatIds: uniqueIds, status: "LOCKED", lockExpiresAt: expiresAt.toISOString() });

  return {
    showId,
    lockToken,
    seatIds: uniqueIds,
    seatCodes: result.seatCodes,
    lockExpiresAt: expiresAt.toISOString(),
    totalSeatsPaise: result.totalSeatsPaise,
  };
}

export async function releaseShowSeatLock(
  showId: number,
  lockToken: string,
  userId: number,
): Promise<number[]> {
  const releasedIds = await withTransaction(async (db) => {
    const res = await db.query<{ seat_id: number }>(
      `SELECT seat_id FROM show_seat_inventory
       WHERE show_id = $1 AND lock_token = $2 AND locked_by_user_id = $3 AND status = 'LOCKED'
       FOR UPDATE`,
      [showId, lockToken, userId],
    );
    if (res.rows.length === 0) return [];

    const ids = res.rows.map((r) => Number(r.seat_id));
    await db.query(
      `UPDATE show_seat_inventory
       SET status = 'AVAILABLE', lock_token = NULL, locked_by_user_id = NULL, lock_expires_at = NULL
       WHERE show_id = $1 AND seat_id = ANY($2::bigint[]) AND status = 'LOCKED'`,
      [showId, ids],
    );
    return ids;
  });

  if (releasedIds.length > 0) {
    emitSeatUpdate({ showId, seatIds: releasedIds, status: "AVAILABLE", lockExpiresAt: null });
    await promoteWaitlistForShow(showId);
  }
  return releasedIds;
}

export async function sweepExpiredLocks(): Promise<number> {
  const grouped = new Map<number, number[]>();

  await withTransaction(async (db) => {
    const res = await db.query<{ id: number; show_id: number; seat_id: number }>(
      `SELECT id, show_id, seat_id
       FROM show_seat_inventory
       WHERE status = 'LOCKED' AND lock_expires_at < NOW()
       LIMIT 200 FOR UPDATE SKIP LOCKED`,
    );
    if (res.rows.length === 0) return;

    const invIds = res.rows.map((r) => Number(r.id));
    await db.query(
      `UPDATE show_seat_inventory
       SET status = 'AVAILABLE', lock_token = NULL, locked_by_user_id = NULL, lock_expires_at = NULL
       WHERE id = ANY($1::bigint[])`,
      [invIds],
    );

    for (const r of res.rows) {
      const showId = Number(r.show_id);
      const arr = grouped.get(showId) ?? [];
      arr.push(Number(r.seat_id));
      grouped.set(showId, arr);
    }
  });

  let total = 0;
  for (const [showId, seatIds] of grouped.entries()) {
    total += seatIds.length;
    emitSeatUpdate({ showId, seatIds, status: "AVAILABLE", lockExpiresAt: null });
    await promoteWaitlistForShow(showId);
  }
  return total;
}

let sweeperTimer: NodeJS.Timeout | null = null;
export function startLockExpirySweeper(intervalMs = 15_000): void {
  if (sweeperTimer) return;
  sweeperTimer = setInterval(() => {
    sweepExpiredLocks().catch((err) => {
      console.warn("[SeatVision Lock Sweeper] Tick failed:", (err as Error).message);
    });
  }, intervalMs);
}
export function stopLockExpirySweeper(): void {
  if (sweeperTimer) {
    clearInterval(sweeperTimer);
    sweeperTimer = null;
  }
}
