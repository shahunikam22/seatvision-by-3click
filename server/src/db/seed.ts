import bcrypt from "bcryptjs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildBulkInsertValues, closePool, withTransaction, type DbClient } from "../config/db.js";
import { env } from "../config/env.js";
import {
  buildStandardAuditoriumLayout,
  generateSeatsAndScores,
} from "../utils/seatGeometry.js";

async function upsertUser(
  db: DbClient,
  fullName: string,
  email: string,
  phone: string,
  passwordHash: string,
  role: "CUSTOMER" | "OWNER" | "ADMIN",
): Promise<number> {
  const existing = await db.query<{ id: number }>("SELECT id FROM users WHERE email = $1", [email]);
  if (existing.rows.length > 0) return Number(existing.rows[0].id);

  const res = await db.query<{ id: number }>(
    "INSERT INTO users (full_name, email, phone, password_hash, role) VALUES ($1, $2, $3, $4, $5) RETURNING id",
    [fullName, email, phone, passwordHash, role],
  );
  return Number(res.rows[0].id);
}

async function upsertOwnerProfile(
  db: DbClient,
  userId: number,
  businessName: string,
  gstNumber: string,
  approvalStatus: "APPROVED" | "PENDING",
  approvedBy: number | null,
  bankLast4: string,
): Promise<number> {
  const existing = await db.query<{ id: number }>(
    "SELECT id FROM owner_profiles WHERE user_id = $1",
    [userId],
  );
  if (existing.rows.length > 0) return Number(existing.rows[0].id);

  const res = await db.query<{ id: number }>(
    `INSERT INTO owner_profiles
      (user_id, business_name, gst_number, approval_status, approved_by, approved_at, payout_mode, account_holder_label, bank_last4, kyc_verified)
     VALUES ($1, $2, $3, $4, $5, $6, 'SIMULATED', $7, $8, $9)
     RETURNING id`,
    [
      userId,
      businessName,
      gstNumber,
      approvalStatus,
      approvedBy,
      approvalStatus === "APPROVED" ? new Date().toISOString() : null,
      businessName,
      bankLast4,
      approvalStatus === "APPROVED",
    ],
  );
  return Number(res.rows[0].id);
}

async function upsertTheatre(
  db: DbClient,
  ownerId: number,
  data: {
    name: string;
    slug: string;
    city: string;
    state: string;
    address: string;
    lat: number;
    lng: number;
    amenities: string[];
    approvalStatus: "APPROVED" | "PENDING";
    approvedBy: number | null;
  },
): Promise<number> {
  const existing = await db.query<{ id: number }>("SELECT id FROM theatres WHERE slug = $1", [
    data.slug,
  ]);
  if (existing.rows.length > 0) return Number(existing.rows[0].id);

  const res = await db.query<{ id: number }>(
    `INSERT INTO theatres
      (owner_id, name, slug, city, state, address, latitude, longitude, amenities_json, approval_status, approved_by, approved_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10, $11, $12)
     RETURNING id`,
    [
      ownerId,
      data.name,
      data.slug,
      data.city,
      data.state,
      data.address,
      data.lat,
      data.lng,
      JSON.stringify(data.amenities),
      data.approvalStatus,
      data.approvedBy,
      data.approvalStatus === "APPROVED" ? new Date().toISOString() : null,
    ],
  );
  return Number(res.rows[0].id);
}

async function upsertScreenWithSeats(
  db: DbClient,
  theatreId: number,
  name: string,
  screenFormat: "2D" | "3D" | "LARGE_FORMAT" | "SPATIAL_AUDIO",
  variant: "flagship" | "boutique",
): Promise<number> {
  const existing = await db.query<{ id: number }>(
    "SELECT id FROM screens WHERE theatre_id = $1 AND name = $2",
    [theatreId, name],
  );
  if (existing.rows.length > 0) return Number(existing.rows[0].id);

  const spec = buildStandardAuditoriumLayout(variant);
  const generatedSeats = generateSeatsAndScores(spec);

  const res = await db.query<{ id: number }>(
    `INSERT INTO screens
      (theatre_id, name, screen_format, screen_width_m, screen_height_m, screen_distance_m, rake_angle_deg, curve_radius_m, layout_config, total_seats)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10)
     RETURNING id`,
    [
      theatreId,
      name,
      screenFormat,
      spec.screenWidthM,
      spec.screenHeightM,
      spec.screenDistanceM,
      spec.rakeAngleDeg,
      spec.curveRadiusM,
      JSON.stringify(spec),
      generatedSeats.length,
    ],
  );

  const screenId = Number(res.rows[0].id);
  const seatRows = generatedSeats.map((s) => [
    screenId,
    s.rowLabel,
    s.seatNumber,
    s.seatCode,
    s.category,
    s.priceMultiplier,
    s.posX,
    s.posY,
    s.posZ,
    s.rotY,
    s.isWheelchair,
    s.isCompanion,
    s.isAisle,
    s.isLowClimb,
    s.viewScore,
    s.sightlineScore,
    s.acousticScore,
    s.distanceScore,
  ]);
  const { placeholders, flatValues } = buildBulkInsertValues(seatRows);

  await db.query(
    `INSERT INTO seats
      (screen_id, row_label, seat_number, seat_code, category, price_multiplier, pos_x, pos_y, pos_z, rot_y,
       is_wheelchair, is_companion, is_aisle, is_low_climb, view_score, sightline_score, acoustic_score, distance_score)
     VALUES ${placeholders}`,
    flatValues,
  );

  return screenId;
}

async function seedFoodMenu(db: DbClient, theatreId: number): Promise<void> {
  const existing = await db.query<{ cnt: string }>(
    "SELECT COUNT(*) AS cnt FROM food_items WHERE theatre_id = $1",
    [theatreId],
  );
  if (Number(existing.rows[0].cnt) > 0) return;

  const items = [
    [theatreId, "Classic Salted Popcorn (L)", "Freshly popped theater corn with sea salt.", "Popcorn", 24000, true],
    [theatreId, "Caramel Spice Popcorn (M)", "House caramel glaze with a subtle cinnamon kick.", "Popcorn", 28000, true],
    [theatreId, "Masala Nachos & Salsa", "Crisp corn chips with roasted tomato dip and cheese.", "Snacks", 26000, true],
    [theatreId, "Kala Khatta Cooler", "Chilled kokum and black-salt refresher.", "Beverages", 16000, true],
    [theatreId, "Filter Coffee Cold Brew", "Slow-steeped South Indian chicory blend.", "Beverages", 19000, true],
    [theatreId, "Paneer Tikka Roll", "Smoky grilled wrap served warm to your seat interval.", "Meals", 31000, true],
  ];
  const { placeholders, flatValues } = buildBulkInsertValues(items);

  await db.query(
    `INSERT INTO food_items (theatre_id, name, description, category, price_paise, is_veg) VALUES ${placeholders}`,
    flatValues,
  );
}

export async function runSeed(): Promise<void> {
  const passwordHash = await bcrypt.hash(env.SEED_DEMO_PASSWORD, 12);

  await withTransaction(async (db) => {
    const adminId = await upsertUser(db, "SeatVision Admin", "admin@3click.local", "+919000000001", passwordHash, "ADMIN");
    const owner1UserId = await upsertUser(db, "Rohan Kulkarni", "owner.sahyadri@3click.local", "+919000000002", passwordHash, "OWNER");
    const owner2UserId = await upsertUser(db, "Ananya Nair", "owner.deccan@3click.local", "+919000000003", passwordHash, "OWNER");
    const owner3UserId = await upsertUser(db, "Vikram Deshmukh", "owner.pending@3click.local", "+919000000004", passwordHash, "OWNER");
    await upsertUser(db, "Aarav Joshi", "aarav@3click.local", "+919000000011", passwordHash, "CUSTOMER");
    await upsertUser(db, "Meera Patil", "meera@3click.local", "+919000000012", passwordHash, "CUSTOMER");

    const owner1Id = await upsertOwnerProfile(db, owner1UserId, "Sahyadri Cinemas Pvt Ltd", "27AABCS1429B1Z1", "APPROVED", adminId, "4821");
    const owner2Id = await upsertOwnerProfile(db, owner2UserId, "Deccan Lights Multiplex", "29AABCD2910E1Z5", "APPROVED", adminId, "7310");
    const owner3Id = await upsertOwnerProfile(db, owner3UserId, "Horizon Screens Nagpur", "27AABCH8812K1Z9", "PENDING", null, "1104");

    const puneTheatreId = await upsertTheatre(db, owner1Id, {
      name: "Sahyadri Vista — Kothrud",
      slug: "sahyadri-vista-kothrud-pune",
      city: "Pune",
      state: "Maharashtra",
      address: "Plot 14, Paud Road, Kothrud, Pune 411038",
      lat: 18.5074,
      lng: 73.8077,
      amenities: ["Wheelchair Ramp", "Companion Bays", "Laser Projection", "Food Pre-Order"],
      approvalStatus: "APPROVED",
      approvedBy: adminId,
    });

    const mumbaiTheatreId = await upsertTheatre(db, owner1Id, {
      name: "Sahyadri Studio — Bandra West",
      slug: "sahyadri-studio-bandra-mumbai",
      city: "Mumbai",
      state: "Maharashtra",
      address: "22 Hillcrest Lane, Bandra West, Mumbai 400050",
      lat: 19.0596,
      lng: 72.8295,
      amenities: ["Spatial Audio", "Recliner Rows", "Wheelchair Ramp", "Valet"],
      approvalStatus: "APPROVED",
      approvedBy: adminId,
    });

    const blrTheatreId = await upsertTheatre(db, owner2Id, {
      name: "Deccan Lights — Indiranagar",
      slug: "deccan-lights-indiranagar-bengaluru",
      city: "Bengaluru",
      state: "Karnataka",
      address: "100 Feet Road, HAL 2nd Stage, Indiranagar, Bengaluru 560038",
      lat: 12.9719,
      lng: 77.6412,
      amenities: ["Large Format", "Wheelchair Ramp", "Low-Climb Access", "Craft Coffee"],
      approvalStatus: "APPROVED",
      approvedBy: adminId,
    });

    await upsertTheatre(db, owner3Id, {
      name: "Horizon Screens — Dharampeth",
      slug: "horizon-screens-dharampeth-nagpur",
      city: "Nagpur",
      state: "Maharashtra",
      address: "8 West High Court Road, Dharampeth, Nagpur 440010",
      lat: 21.1458,
      lng: 79.0645,
      amenities: ["Laser Projection", "Food Pre-Order"],
      approvalStatus: "PENDING",
      approvedBy: null,
    });

    const puneS1 = await upsertScreenWithSeats(db, puneTheatreId, "Audi 1 — Crimson Hall", "LARGE_FORMAT", "flagship");
    const puneS2 = await upsertScreenWithSeats(db, puneTheatreId, "Audi 2 — Studio Room", "SPATIAL_AUDIO", "boutique");
    const mumS1 = await upsertScreenWithSeats(db, mumbaiTheatreId, "Screen 1 — Harbour", "SPATIAL_AUDIO", "flagship");
    const blrS1 = await upsertScreenWithSeats(db, blrTheatreId, "Dome 1 — Meridian", "3D", "flagship");
    const blrS2 = await upsertScreenWithSeats(db, blrTheatreId, "Dome 2 — Terrace", "2D", "boutique");

    await seedFoodMenu(db, puneTheatreId);
    await seedFoodMenu(db, mumbaiTheatreId);
    await seedFoodMenu(db, blrTheatreId);

    const movieSeeds = [
      { title: "Monsoon Cipher", slug: "monsoon-cipher", synopsis: "During a record coastal blackout, an acoustic engineer decodes a repeating radio tone hidden inside the monsoon rain.", language: "Hindi", genre: "Sci-Fi Thriller", certification: "UA", durationMin: 138, releaseDate: "2026-12-11", accent: "#e0231c", status: "NOW_SHOWING" },
      { title: "Glass Harbour", slug: "glass-harbour", synopsis: "A retired ship surveyor returns to a foggy dockyard to investigate an empty vessel that logged three arrivals in one night.", language: "English", genre: "Mystery Drama", certification: "UA", durationMin: 124, releaseDate: "2026-12-04", accent: "#c85d3c", status: "NOW_SHOWING" },
      { title: "Palkhi at Midnight", slug: "palkhi-at-midnight", synopsis: "Two estranged percussionists travel along an overnight pilgrimage route to finish the final composition their mentor left behind.", language: "Marathi", genre: "Musical Drama", certification: "U", durationMin: 131, releaseDate: "2026-12-18", accent: "#d9822b", status: "NOW_SHOWING" },
      { title: "Red Orbit 09", slug: "red-orbit-09", synopsis: "When solar interference cuts contact with a lunar relay station, a rookie flight controller has ninety minutes to plot a manual return.", language: "Hindi", genre: "Space Adventure", certification: "UA", durationMin: 146, releaseDate: "2026-12-15", accent: "#e0231c", status: "NOW_SHOWING" },
      { title: "Velvet Static", slug: "velvet-static", synopsis: "A late-night vinyl archivist uncovers a banned studio session that quietly rewrites a city's music history.", language: "Kannada", genre: "Neo-Noir", certification: "A", durationMin: 118, releaseDate: "2026-11-27", accent: "#a63a50", status: "NOW_SHOWING" },
      { title: "Paper Tigers of Pune", slug: "paper-tigers-of-pune", synopsis: "Three college debate captains accidentally rent out the same auditorium to rival clubs during festival week.", language: "Marathi", genre: "Comedy Drama", certification: "U", durationMin: 115, releaseDate: "2027-01-16", accent: "#4e9a7b", status: "UPCOMING" },
    ];

    const movieIds: Record<string, number> = {};
    for (const m of movieSeeds) {
      const existing = await db.query<{ id: number }>("SELECT id FROM movies WHERE slug = $1", [m.slug]);
      if (existing.rows.length > 0) {
        movieIds[m.slug] = Number(existing.rows[0].id);
        continue;
      }
      const res = await db.query<{ id: number }>(
        `INSERT INTO movies
          (title, slug, synopsis, language, genre, certification, duration_min, release_date, accent_color, status)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
         RETURNING id`,
        [m.title, m.slug, m.synopsis, m.language, m.genre, m.certification, m.durationMin, m.releaseDate, m.accent, m.status],
      );
      movieIds[m.slug] = Number(res.rows[0].id);
    }

    const showCount = await db.query<{ cnt: string }>("SELECT COUNT(*) AS cnt FROM shows");
    if (Number(showCount.rows[0].cnt) === 0) {
      const schedule = [
        { theatreId: puneTheatreId, screenId: puneS1, slug: "monsoon-cipher", dayOffset: 1, hour: 10, min: 30, basePaise: 24000, durationMin: 138 },
        { theatreId: puneTheatreId, screenId: puneS1, slug: "red-orbit-09", dayOffset: 1, hour: 18, min: 45, basePaise: 32000, durationMin: 146 },
        { theatreId: puneTheatreId, screenId: puneS2, slug: "palkhi-at-midnight", dayOffset: 1, hour: 19, min: 15, basePaise: 26000, durationMin: 131 },
        { theatreId: puneTheatreId, screenId: puneS1, slug: "monsoon-cipher", dayOffset: 2, hour: 21, min: 0, basePaise: 30000, durationMin: 138 },
        { theatreId: mumbaiTheatreId, screenId: mumS1, slug: "glass-harbour", dayOffset: 1, hour: 17, min: 30, basePaise: 38000, durationMin: 124 },
        { theatreId: mumbaiTheatreId, screenId: mumS1, slug: "monsoon-cipher", dayOffset: 2, hour: 20, min: 30, basePaise: 42000, durationMin: 138 },
        { theatreId: blrTheatreId, screenId: blrS1, slug: "red-orbit-09", dayOffset: 1, hour: 18, min: 0, basePaise: 34000, durationMin: 146 },
        { theatreId: blrTheatreId, screenId: blrS2, slug: "velvet-static", dayOffset: 1, hour: 20, min: 45, basePaise: 29000, durationMin: 118 },
        { theatreId: blrTheatreId, screenId: blrS1, slug: "glass-harbour", dayOffset: 2, hour: 14, min: 0, basePaise: 28000, durationMin: 124 },
      ];

      for (const s of schedule) {
        const start = new Date();
        start.setUTCHours(s.hour, s.min, 0, 0);
        start.setUTCDate(start.getUTCDate() + s.dayOffset);
        const end = new Date(start.getTime() + (s.durationMin + 20) * 60_000);
        const cutoff = new Date(start.getTime() - 15 * 60_000);
        const categoryPrices = {
          STANDARD: Math.round(s.basePaise * 1.0),
          PRIME: Math.round(s.basePaise * 1.25),
          RECLINER: Math.round(s.basePaise * 1.65),
          VIP: Math.round(s.basePaise * 2.0),
        };

        const showRes = await db.query<{ id: number }>(
          `INSERT INTO shows
            (theatre_id, screen_id, movie_id, start_time, end_time, base_price_paise, category_prices_paise, status, sales_cutoff_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, 'SCHEDULED', $8)
           RETURNING id`,
          [s.theatreId, s.screenId, movieIds[s.slug], start.toISOString(), end.toISOString(), s.basePaise, JSON.stringify(categoryPrices), cutoff.toISOString()],
        );
        const showId = Number(showRes.rows[0].id);

        const seatsRes = await db.query<{ id: number; price_multiplier: number }>(
          "SELECT id, price_multiplier FROM seats WHERE screen_id = $1 AND is_active = TRUE",
          [s.screenId],
        );
        if (seatsRes.rows.length > 0) {
          const invRows = seatsRes.rows.map((seat) => [
            showId,
            Number(seat.id),
            "AVAILABLE",
            Math.round((s.basePaise * Number(seat.price_multiplier)) / 100) * 100,
          ]);
          const { placeholders, flatValues } = buildBulkInsertValues(invRows);
          await db.query(
            `INSERT INTO show_seat_inventory (show_id, seat_id, status, effective_price_paise) VALUES ${placeholders}`,
            flatValues,
          );
        }
      }
    }

    // Seed BookMyShow-style promo codes (idempotent)
    const promos = [
      ["3CLICK100", "Flat ₹100 Off", "Save ₹100 on 2+ tickets or orders above ₹450 via SeatVision by 3click.", "FLAT", 10000, 45000, 10000],
      ["FIRST3D", "20% Off First 3D Show", "Up to ₹150 off your first 3D / Large Format experience.", "PERCENT", 20, 30000, 15000],
      ["STUDENT20", "Student MIS Pass", "15% off weekday morning & afternoon shows (max ₹120).", "PERCENT", 15, 25000, 12000],
    ];
    for (const p of promos) {
      await db.query(
        `INSERT INTO promo_codes (code, title, description, discount_type, discount_value, min_order_paise, max_discount_paise, valid_until)
         VALUES ($1, $2, $3, $4, $5, $6, $7, NOW() + INTERVAL '180 days')
         ON CONFLICT (code) DO NOTHING`,
        p,
      );
    }

    // Enrich existing movies with original fictional cast, ratings, taglines & featured flags
    const metaUpdates: Array<[string, number, number, string, boolean, string[], Array<{ name: string; role: string }>]> = [
      ["monsoon-cipher", 9.1, 4280, "When the city goes dark, the rain starts speaking.", true, ["2D", "LARGE_FORMAT", "SPATIAL_AUDIO"], [{ name: "Kabir Deshpande", role: "Acoustic Engineer" }, { name: "Nandini Rao", role: "Radio Analyst" }, { name: "Siddharth Iyer", role: "Station Director" }]],
      ["glass-harbour", 8.6, 2910, "Three arrivals. Zero passengers. One foggy night.", true, ["2D", "SPATIAL_AUDIO"], [{ name: "Devika Menon", role: "Ship Surveyor" }, { name: "Arjun Shetty", role: "Dock Master" }, { name: "Farhan Shaikh", role: "Archivist" }]],
      ["palkhi-at-midnight", 8.9, 3140, "Every rhythm carries a promise left unfinished.", true, ["2D", "SPATIAL_AUDIO"], [{ name: "Omkar Kulkarni", role: "Tabla Virtuoso" }, { name: "Saanvi Joshi", role: "Percussionist" }, { name: "Prakash Bhosale", role: "Mentor" }]],
      ["red-orbit-09", 9.0, 5120, "Ninety minutes to bring a silent station home.", true, ["3D", "LARGE_FORMAT"], [{ name: "Rhea Kapoor", role: "Flight Controller" }, { name: "Tanmay Gokhale", role: "Payload Lead" }, { name: "Ishaan Verma", role: "Mission Comms" }]],
      ["velvet-static", 8.3, 1840, "Some vinyl records were never meant to fade.", false, ["2D"], [{ name: "Karthik Gowda", role: "Vinyl Archivist" }, { name: "Meghna Alva", role: "Vocalist" }]],
      ["paper-tigers-of-pune", 8.5, 960, "One auditorium. Three rival clubs. Zero chill.", false, ["2D"], [{ name: "Atharva Patwardhan", role: "Debate Captain" }, { name: "Aditi More", role: "Treasurer" }]],
    ];
    for (const [slug, avg, votes, tagline, featured, formats, cast] of metaUpdates) {
      await db.query(
        `UPDATE movies SET rating_avg = $1, rating_votes = $2, tagline = $3, is_featured = $4,
           formats_json = $5::jsonb, cast_json = $6::jsonb
         WHERE slug = $7`,
        [avg, votes, tagline, featured, JSON.stringify(formats), JSON.stringify(cast), slug],
      );
    }

    // Seed sample audience reviews (idempotent)
    const revCnt = await db.query<{ cnt: string }>("SELECT COUNT(*) AS cnt FROM movie_reviews");
    if (Number(revCnt.rows[0].cnt) === 0 && movieIds["monsoon-cipher"]) {
      await db.query(
        `INSERT INTO movie_reviews (movie_id, author_name, rating, headline, comment)
         VALUES
           ($1, 'Sneha K.', 9, 'Incredible sound design in 3D POV!', 'Picked row F center using SeatVision View Score 9.4/10 — the monsoon soundscape hit right in the sweet spot.'),
           ($1, 'Raghav M.', 10, 'Gripping from the first blackout', 'Zero filler, sharp writing, and the pre-ordered masala nachos arrived right on time.'),
           ($2, 'Priya T.', 9, 'Visual stunner on Large Format', 'Red Orbit 09 looks extraordinary in 3D. Loved checking sightlines before paying!')`,
        [movieIds["monsoon-cipher"], movieIds["red-orbit-09"] ?? movieIds["monsoon-cipher"]],
      );
    }
  });
}

const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectRun) {
  runSeed()
    .then(async () => {
      console.log("[SeatVision Seed] Fictional dataset seeded to PostgreSQL (idempotent).");
      await closePool();
      process.exit(0);
    })
    .catch(async (err) => {
      console.error("[SeatVision Seed] Seed failed:", err);
      await closePool();
      process.exit(1);
    });
}
