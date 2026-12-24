import { query, withTransaction } from "../../config/db.js";
import { logAudit } from "../../utils/audit.js";
import {
  hashPassword,
  sha256Hex,
  signAccessToken,
  signRefreshToken,
  verifyPassword,
  verifyRefreshToken,
  type UserRole,
} from "../../utils/crypto.js";
import { AppError } from "../../utils/errors.js";

export interface SafeUserResponse {
  id: number;
  fullName: string;
  email: string;
  phone: string | null;
  role: UserRole;
  ownerProfile: {
    id: number;
    businessName: string;
    approvalStatus: "PENDING" | "APPROVED" | "REJECTED";
    payoutMode: "ROUTE" | "SIMULATED";
    kycVerified: boolean;
    bankLast4: string | null;
  } | null;
}

export interface AuthSessionResult {
  user: SafeUserResponse;
  accessToken: string;
  refreshToken: string;
  refreshExpiresAt: Date;
}

async function fetchSafeUserById(userId: number): Promise<SafeUserResponse> {
  const res = await query<Record<string, unknown>>(
    `SELECT u.id, u.full_name, u.email, u.phone, u.role, u.status,
            o.id AS owner_id, o.business_name, o.approval_status, o.payout_mode,
            o.kyc_verified, o.bank_last4
     FROM users u
     LEFT JOIN owner_profiles o ON o.user_id = u.id
     WHERE u.id = $1
     LIMIT 1`,
    [userId],
  );

  if (res.rows.length === 0) {
    throw new AppError(404, "USER_NOT_FOUND", "Account not found.");
  }

  const r = res.rows[0];
  return {
    id: Number(r.id),
    fullName: String(r.full_name),
    email: String(r.email),
    phone: r.phone ? String(r.phone) : null,
    role: r.role as UserRole,
    ownerProfile: r.owner_id
      ? {
          id: Number(r.owner_id),
          businessName: String(r.business_name),
          approvalStatus: r.approval_status as "PENDING" | "APPROVED" | "REJECTED",
          payoutMode: r.payout_mode as "ROUTE" | "SIMULATED",
          kycVerified: Boolean(r.kyc_verified),
          bankLast4: r.bank_last4 ? String(r.bank_last4) : null,
        }
      : null,
  };
}

async function issueSession(user: SafeUserResponse): Promise<AuthSessionResult> {
  const accessToken = signAccessToken({
    sub: String(user.id),
    role: user.role,
    email: user.email,
    ownerId: user.ownerProfile?.id ?? null,
  });

  const refresh = signRefreshToken(user.id);
  await query(
    "INSERT INTO refresh_tokens (user_id, token_hash, expires_at) VALUES ($1, $2, $3)",
    [user.id, refresh.tokenHash, refresh.expiresAt.toISOString()],
  );

  return {
    user,
    accessToken,
    refreshToken: refresh.token,
    refreshExpiresAt: refresh.expiresAt,
  };
}

export async function registerCustomer(input: {
  fullName: string;
  email: string;
  phone?: string;
  password: string;
}): Promise<AuthSessionResult> {
  const passwordHash = await hashPassword(input.password);

  const userId = await withTransaction(async (db) => {
    const existing = await db.query("SELECT id FROM users WHERE email = $1 LIMIT 1", [input.email]);
    if (existing.rows.length > 0) {
      throw new AppError(409, "EMAIL_IN_USE", "An account with this email already exists.");
    }

    const res = await db.query<{ id: number }>(
      "INSERT INTO users (full_name, email, phone, password_hash, role) VALUES ($1, $2, $3, $4, 'CUSTOMER') RETURNING id",
      [input.fullName, input.email, input.phone ?? null, passwordHash],
    );
    const id = Number(res.rows[0].id);

    await logAudit(
      { actorUserId: id, actorRole: "CUSTOMER", action: "CUSTOMER_REGISTERED", entityType: "users", entityId: id },
      db,
    );
    return id;
  });

  return issueSession(await fetchSafeUserById(userId));
}

export async function registerOwner(input: {
  fullName: string;
  email: string;
  phone: string;
  password: string;
  businessName: string;
  gstNumber?: string;
}): Promise<AuthSessionResult> {
  const passwordHash = await hashPassword(input.password);

  const userId = await withTransaction(async (db) => {
    const existing = await db.query("SELECT id FROM users WHERE email = $1 LIMIT 1", [input.email]);
    if (existing.rows.length > 0) {
      throw new AppError(409, "EMAIL_IN_USE", "An account with this email already exists.");
    }

    const userRes = await db.query<{ id: number }>(
      "INSERT INTO users (full_name, email, phone, password_hash, role) VALUES ($1, $2, $3, $4, 'OWNER') RETURNING id",
      [input.fullName, input.email, input.phone, passwordHash],
    );
    const newUserId = Number(userRes.rows[0].id);

    const ownerRes = await db.query<{ id: number }>(
      `INSERT INTO owner_profiles (user_id, business_name, gst_number, approval_status, payout_mode)
       VALUES ($1, $2, $3, 'PENDING', 'SIMULATED') RETURNING id`,
      [newUserId, input.businessName, input.gstNumber ?? null],
    );

    await logAudit(
      {
        actorUserId: newUserId,
        actorRole: "OWNER",
        action: "OWNER_REGISTERED_PENDING_APPROVAL",
        entityType: "owner_profiles",
        entityId: Number(ownerRes.rows[0].id),
        metadata: { businessName: input.businessName },
      },
      db,
    );

    return newUserId;
  });

  return issueSession(await fetchSafeUserById(userId));
}

export async function loginWithRole(
  email: string,
  password: string,
  expectedRole: UserRole,
): Promise<AuthSessionResult> {
  const res = await query<Record<string, unknown>>(
    "SELECT id, email, password_hash, role, status FROM users WHERE email = $1 LIMIT 1",
    [email],
  );

  if (res.rows.length === 0) {
    await logAudit({
      actorUserId: null,
      actorRole: expectedRole,
      action: "LOGIN_FAILED_UNKNOWN_EMAIL",
      entityType: "users",
      metadata: { email, expectedRole },
    });
    throw new AppError(401, "INVALID_CREDENTIALS", "Invalid email or password.");
  }

  const row = res.rows[0];
  const validPassword = await verifyPassword(password, String(row.password_hash));

  if (!validPassword) {
    await logAudit({
      actorUserId: Number(row.id),
      actorRole: String(row.role),
      action: "LOGIN_FAILED_BAD_PASSWORD",
      entityType: "users",
      entityId: Number(row.id),
      metadata: { expectedRole },
    });
    throw new AppError(401, "INVALID_CREDENTIALS", "Invalid email or password.");
  }

  if (row.status !== "ACTIVE") {
    throw new AppError(403, "ACCOUNT_SUSPENDED", "This account has been suspended.");
  }

  if (row.role !== expectedRole) {
    await logAudit({
      actorUserId: Number(row.id),
      actorRole: String(row.role),
      action: "LOGIN_PORTAL_MISMATCH",
      entityType: "users",
      entityId: Number(row.id),
      metadata: { expectedRole, actualRole: row.role },
    });
    throw new AppError(
      403,
      "WRONG_PORTAL",
      `Please use the ${String(row.role).toLowerCase()} login portal for this account.`,
    );
  }

  const user = await fetchSafeUserById(Number(row.id));
  await logAudit({ actorUserId: user.id, actorRole: user.role, action: "LOGIN_SUCCESS", entityType: "users", entityId: user.id });
  return issueSession(user);
}

export async function rotateRefreshToken(rawRefreshToken: string): Promise<AuthSessionResult> {
  let payload;
  try {
    payload = verifyRefreshToken(rawRefreshToken);
  } catch {
    throw new AppError(401, "INVALID_REFRESH_TOKEN", "Refresh session expired. Please log in again.");
  }

  const userId = Number(payload.sub);
  const tokenHash = sha256Hex(rawRefreshToken);

  await withTransaction(async (db) => {
    const res = await db.query<Record<string, unknown>>(
      `SELECT id, user_id, revoked_at, expires_at
       FROM refresh_tokens
       WHERE token_hash = $1
       LIMIT 1 FOR UPDATE`,
      [tokenHash],
    );

    if (res.rows.length === 0) {
      throw new AppError(401, "INVALID_REFRESH_TOKEN", "Session not recognized. Please log in again.");
    }

    const tokenRow = res.rows[0];
    if (tokenRow.revoked_at !== null) {
      await db.query(
        "UPDATE refresh_tokens SET revoked_at = NOW() WHERE user_id = $1 AND revoked_at IS NULL",
        [userId],
      );
      await logAudit(
        {
          actorUserId: userId,
          actorRole: "UNKNOWN",
          action: "REFRESH_TOKEN_REUSE_DETECTED",
          entityType: "refresh_tokens",
          entityId: Number(tokenRow.id),
        },
        db,
      );
      throw new AppError(401, "REFRESH_REUSE_DETECTED", "Security alert: session was revoked. Please sign in again.");
    }

    if (new Date(String(tokenRow.expires_at)).getTime() < Date.now()) {
      throw new AppError(401, "REFRESH_EXPIRED", "Session expired. Please sign in again.");
    }

    await db.query("UPDATE refresh_tokens SET revoked_at = NOW() WHERE id = $1", [tokenRow.id]);
  });

  return issueSession(await fetchSafeUserById(userId));
}

export async function revokeRefreshToken(rawRefreshToken: string | undefined): Promise<void> {
  if (!rawRefreshToken) return;
  const tokenHash = sha256Hex(rawRefreshToken);
  await query("UPDATE refresh_tokens SET revoked_at = NOW() WHERE token_hash = $1 AND revoked_at IS NULL", [
    tokenHash,
  ]);
}

export async function getCurrentUserProfile(userId: number): Promise<SafeUserResponse> {
  return fetchSafeUserById(userId);
}
