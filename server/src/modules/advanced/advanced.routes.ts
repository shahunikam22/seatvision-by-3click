import crypto from "node:crypto";
import { Router } from "express";
import { z } from "zod";
import { query } from "../../config/db.js";
import { requireAuth, requireRole } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { AppError } from "../../utils/errors.js";

export const advancedRouter = Router();

export function parseVoiceBookingIntent(transcript: string, lang: "en" | "hi" | "mr" = "en") {
  const lower = transcript.toLowerCase();
  let partySize = 2;
  const digitMatch = lower.match(/\b([1-9]|10)\b/);
  if (digitMatch) partySize = Number(digitMatch[1]);
  else if (/(one|ek|एक|एकच)/.test(lower)) partySize = 1;
  else if (/(two|do|दोन|दो)/.test(lower)) partySize = 2;
  else if (/(three|teen|तीन)/.test(lower)) partySize = 3;
  else if (/(four|char|चार)/.test(lower)) partySize = 4;
  else if (/(five|panch|पाच|पांच)/.test(lower)) partySize = 5;

  let zone: "ANY" | "FRONT" | "CENTER" | "BACK" = "CENTER";
  if (/(front|aage|पुढे|आगे|समोर)/.test(lower)) zone = "FRONT";
  else if (/(back|last|peeche|मागे|पीछे|मागच्या)/.test(lower)) zone = "BACK";
  else if (/(center|middle|beech|मध्ये|बीच)/.test(lower)) zone = "CENTER";

  const requireWheelchair = /(wheelchair|accessible|ada|व्हीलचेअर|व्हीलचेयर)/.test(lower);
  const requireAisle = /(aisle|corner|side|कडेला|किनारे|आइल)/.test(lower);
  const requireLowClimb = /(low climb|no stairs|easy|कमी पायऱ्या|सीढ़ियाँ नहीं)/.test(lower);

  let city: string | null = null;
  if (/(pune|पुणे)/.test(lower)) city = "Pune";
  else if (/(mumbai|मुंबई)/.test(lower)) city = "Mumbai";
  else if (/(bengaluru|bangalore|बेंगलुरु|बंगळुरू)/.test(lower)) city = "Bengaluru";

  const intent = /(cancel|रद्द|कॅन्सल)/.test(lower)
    ? "CANCEL_TICKET"
    : /(ticket|qr|तिकीट|टिकट)/.test(lower)
      ? "VIEW_TICKET"
      : /(food|snack|popcorn|नाश्ता|पॉपकॉर्न)/.test(lower)
        ? "ORDER_FOOD"
        : "RECOMMEND_SEATS";

  const cityLabels: Record<string, { en: string; hi: string; mr: string }> = {
    Pune: { en: "Pune", hi: "पुणे", mr: "पुणे" },
    Mumbai: { en: "Mumbai", hi: "मुंबई", mr: "मुंबई" },
    Bengaluru: { en: "Bengaluru", hi: "बेंगलुरु", mr: "बंगळुरू" },
  };
  const localizedCity = city ? cityLabels[city]?.[lang] ?? city : null;

  const replyMap = {
    en: `Got it! Looking for ${partySize} ${zone.toLowerCase()} seat(s)${localizedCity ? ` in ${localizedCity}` : ""}${requireWheelchair ? " with wheelchair access" : ""}.`,
    hi: `समझ गया! ${localizedCity ? `${localizedCity} में ` : ""}${partySize} ${zone === "CENTER" ? "बीच की" : zone === "BACK" ? "पीछे की" : "आगे की"} सीट${requireWheelchair ? " (व्हीलचेयर सुविधा के साथ)" : ""} खोज रहा हूँ।`,
    mr: `समजले! ${localizedCity ? `${localizedCity} मध्ये ` : ""}${partySize} ${zone === "CENTER" ? "मधल्या" : zone === "BACK" ? "मागच्या" : "पुढच्या"} सीट्स${requireWheelchair ? " (व्हीलचेअर सुविधेसह)" : ""} शोधत आहे.`,
  };

  return { lang, intent, partySize, zone, city, requireWheelchair, requireAisle, requireLowClimb, reply: replyMap[lang] };
}

advancedRouter.post("/voice/parse", validate(z.object({ transcript: z.string().min(1).max(500), lang: z.enum(["en", "hi", "mr"]).default("en") })), (req, res) => {
  res.json(parseVoiceBookingIntent(req.body.transcript, req.body.lang));
});

advancedRouter.post("/assistant/chat", validate(z.object({ message: z.string().min(1).max(600), city: z.string().max(80).optional() })), async (req, res, next) => {
  try {
    const msg = String(req.body.message);
    const parsed = parseVoiceBookingIntent(msg, "en");
    const lower = msg.toLowerCase();
    if (/(refund|cancel|policy)/.test(lower)) {
      res.json({
        brand: "SeatVision by 3click",
        reply: "Cancellation refund tiers: 85% if cancelled 24h+ before showtime, 50% for 6–24h, 25% for 2–6h, and 0% under 2h. Cancelled seats immediately return to inventory and notify the FIFO waitlist.",
        action: { type: "NAVIGATE", route: "/my-bookings", label: "Open My Tickets" },
      });
      return;
    }
    if (/(split|friend|group)/.test(lower)) {
      res.json({
        brand: "SeatVision by 3click",
        reply: "For group bookings, lock up to 10 seats together, choose 'Group Booking (Split Pay)' at checkout, and share each friend's unique invite link. Or start a Friends' Live Booking Room!",
        action: { type: "NAVIGATE", route: "/advanced", label: "Open Live Booking Room" },
      });
      return;
    }
    const movies = await query<Record<string, unknown>>("SELECT title, slug, language, genre FROM movies WHERE status = 'NOW_SHOWING' LIMIT 4");
    const suggestions = movies.rows.map((m) => `${m.title} (${m.language}, ${m.genre})`).join(", ");
    res.json({
      brand: "SeatVision by 3click",
      reply: `${parsed.reply} Currently showing on SeatVision by 3click: ${suggestions || "Check Movies page for live listings."}`,
      parsedCriteria: parsed,
      action: { type: "NAVIGATE", route: "/movies", label: "Browse Shows & 3D Seats" },
    });
  } catch (err) {
    next(err);
  }
});

const comfortSchema = z.object({
  consentGiven: z.boolean(),
  preferredZone: z.enum(["FRONT", "CENTER", "BACK"]).default("CENTER"),
  preferAisle: z.boolean().default(false),
  preferWheelchair: z.boolean().default(false),
  preferLowClimb: z.boolean().default(false),
  preferReducedMotion: z.boolean().default(false),
  preferredLanguage: z.enum(["en", "hi", "mr"]).default("en"),
});

advancedRouter.get("/comfort-profile", requireAuth, async (req, res, next) => {
  try {
    const result = await query("SELECT * FROM user_comfort_profiles WHERE user_id = $1 LIMIT 1", [req.user!.id]);
    res.json({ profile: result.rows[0] ?? null });
  } catch (err) {
    next(err);
  }
});

advancedRouter.put("/comfort-profile", requireAuth, validate(comfortSchema), async (req, res, next) => {
  try {
    const b = req.body;
    if (!b.consentGiven) {
      await query("DELETE FROM user_comfort_profiles WHERE user_id = $1", [req.user!.id]);
      res.json({ ok: true, profile: null, message: "Consent withdrawn; saved comfort profile deleted." });
      return;
    }
    await query(
      `INSERT INTO user_comfort_profiles
        (user_id, consent_given, consent_at, preferred_zone, prefer_aisle, prefer_wheelchair,
         prefer_low_climb, prefer_reduced_motion, preferred_language)
       VALUES ($1, TRUE, NOW(), $2, $3, $4, $5, $6, $7)
       ON CONFLICT (user_id) DO UPDATE SET
         consent_given = TRUE, consent_at = NOW(), preferred_zone = EXCLUDED.preferred_zone,
         prefer_aisle = EXCLUDED.prefer_aisle, prefer_wheelchair = EXCLUDED.prefer_wheelchair,
         prefer_low_climb = EXCLUDED.prefer_low_climb, prefer_reduced_motion = EXCLUDED.prefer_reduced_motion,
         preferred_language = EXCLUDED.preferred_language`,
      [req.user!.id, b.preferredZone, b.preferAisle, b.preferWheelchair, b.preferLowClimb, b.preferReducedMotion, b.preferredLanguage],
    );
    res.json({ ok: true, message: "Comfort profile saved with your explicit consent." });
  } catch (err) {
    next(err);
  }
});

advancedRouter.post("/rooms", requireAuth, requireRole("CUSTOMER"), validate(z.object({ showId: z.number().int().positive() })), async (req, res, next) => {
  try {
    const roomCode = `RM-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
    const expiresAt = new Date(Date.now() + 2 * 3600_000).toISOString();
    const ins = await query<{ id: number }>(
      "INSERT INTO booking_rooms (room_code, host_user_id, show_id, status, expires_at) VALUES ($1, $2, $3, 'OPEN', $4) RETURNING id",
      [roomCode, req.user!.id, req.body.showId, expiresAt],
    );
    res.status(201).json({ id: Number(ins.rows[0].id), roomCode, showId: req.body.showId });
  } catch (err) {
    next(err);
  }
});

advancedRouter.get("/rooms/:roomCode", async (req, res, next) => {
  try {
    const result = await query(
      `SELECT r.room_code, r.show_id, r.status, r.expires_at, m.title AS movie_title, t.name AS theatre_name, s.start_time
       FROM booking_rooms r JOIN shows s ON s.id = r.show_id JOIN movies m ON m.id = s.movie_id JOIN theatres t ON t.id = s.theatre_id
       WHERE r.room_code = $1 LIMIT 1`,
      [req.params.roomCode],
    );
    if (result.rows.length === 0) throw new AppError(404, "ROOM_NOT_FOUND", "Booking room not found.");
    res.json({ room: result.rows[0] });
  } catch (err) {
    next(err);
  }
});

advancedRouter.get("/shows/:showId/exits", async (req, res, next) => {
  try {
    const result = await query<Record<string, unknown>>(
      `SELECT sc.name AS screen_name, sc.layout_config, t.name AS theatre_name, t.city
       FROM shows s JOIN screens sc ON sc.id = s.screen_id JOIN theatres t ON t.id = s.theatre_id
       WHERE s.id = $1 LIMIT 1`,
      [Number(req.params.showId)],
    );
    if (result.rows.length === 0) throw new AppError(404, "SHOW_NOT_FOUND", "Show not found.");
    const cfg = result.rows[0].layout_config as { exits?: unknown[] };
    res.json({
      brand: "SeatVision by 3click",
      theatreName: result.rows[0].theatre_name,
      city: result.rows[0].city,
      screenName: result.rows[0].screen_name,
      exits: cfg?.exits ?? [],
      safetyNotes: [
        "Follow illuminated red floor strips to the nearest green EXIT door.",
        "Wheelchair users: front-level exits (EX-FL / EX-FR) have zero steps.",
        "Do not use elevators during an evacuation alert.",
      ],
    });
  } catch (err) {
    next(err);
  }
});

advancedRouter.get("/ar-marker/:bookingCode", async (req, res, next) => {
  try {
    const bRes = await query<Record<string, unknown>>(
      `SELECT b.booking_code, b.show_id, m.title AS movie_title, t.name AS theatre_name, sc.name AS screen_name
       FROM bookings b JOIN shows s ON s.id = b.show_id JOIN movies m ON m.id = s.movie_id
       JOIN theatres t ON t.id = b.theatre_id JOIN screens sc ON sc.id = s.screen_id
       WHERE b.booking_code = $1 LIMIT 1`,
      [req.params.bookingCode],
    );
    if (bRes.rows.length === 0) throw new AppError(404, "BOOKING_NOT_FOUND", "Booking not found.");
    const seats = await query(
      `SELECT st.seat_code, st.row_label, st.seat_number, st.pos_x, st.pos_y, st.pos_z
       FROM booking_seats bs JOIN seats st ON st.id = bs.seat_id JOIN bookings b ON b.id = bs.booking_id
       WHERE b.booking_code = $1`,
      [req.params.bookingCode],
    );
    res.json({
      brand: "SeatVision by 3click",
      marker: bRes.rows[0],
      seats: seats.rows,
      guidance: "Point your phone camera at the auditorium row QR marker to see directional arrows to your seat.",
    });
  } catch (err) {
    next(err);
  }
});
