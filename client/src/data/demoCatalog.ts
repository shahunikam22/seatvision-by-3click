import type { AuditoriumLayoutConfig, ShowSeat } from "../components/three/types";

/**
 * Local Preview fallback catalog used ONLY when the PostgreSQL/Supabase backend
 * is not connected yet (5xx / network error), so every BookMyShow-style page and
 * the interactive 3D auditorium can be explored right away.
 */
export const DEMO_MOVIES = [
  {
    id: 1,
    title: "Monsoon Cipher",
    slug: "monsoon-cipher",
    synopsis: "During a record coastal blackout, an acoustic engineer decodes a repeating radio tone hidden inside the monsoon rain.",
    tagline: "When the city goes dark, the rain starts speaking.",
    language: "Hindi",
    genre: "Sci-Fi Thriller",
    certification: "UA",
    durationMin: 138,
    releaseDate: "2026-12-11",
    accentColor: "#e0231c",
    status: "NOW_SHOWING",
    ratingAvg: 9.1,
    ratingVotes: 4280,
    formats: ["2D", "LARGE_FORMAT", "SPATIAL_AUDIO"],
    isFeatured: true,
    upcomingShowCount: 6,
    cast: [
      { name: "Kabir Deshpande", role: "Acoustic Engineer" },
      { name: "Nandini Rao", role: "Radio Analyst" },
      { name: "Siddharth Iyer", role: "Station Director" },
    ],
  },
  {
    id: 2,
    title: "Red Orbit 09",
    slug: "red-orbit-09",
    synopsis: "When solar interference cuts contact with a lunar relay station, a rookie flight controller has ninety minutes to plot a manual return.",
    tagline: "Ninety minutes to bring a silent station home.",
    language: "Hindi",
    genre: "Space Adventure",
    certification: "UA",
    durationMin: 146,
    releaseDate: "2026-12-15",
    accentColor: "#d94126",
    status: "NOW_SHOWING",
    ratingAvg: 9.0,
    ratingVotes: 5120,
    formats: ["3D", "LARGE_FORMAT"],
    isFeatured: true,
    upcomingShowCount: 5,
    cast: [
      { name: "Rhea Kapoor", role: "Flight Controller" },
      { name: "Tanmay Gokhale", role: "Payload Lead" },
      { name: "Ishaan Verma", role: "Mission Comms" },
    ],
  },
  {
    id: 3,
    title: "Palkhi at Midnight",
    slug: "palkhi-at-midnight",
    synopsis: "Two estranged percussionists travel along an overnight pilgrimage route to finish the final composition their mentor left behind.",
    tagline: "Every rhythm carries a promise left unfinished.",
    language: "Marathi",
    genre: "Musical Drama",
    certification: "U",
    durationMin: 131,
    releaseDate: "2026-12-18",
    accentColor: "#d9822b",
    status: "NOW_SHOWING",
    ratingAvg: 8.9,
    ratingVotes: 3140,
    formats: ["2D", "SPATIAL_AUDIO"],
    isFeatured: true,
    upcomingShowCount: 4,
    cast: [
      { name: "Omkar Kulkarni", role: "Tabla Virtuoso" },
      { name: "Saanvi Joshi", role: "Percussionist" },
      { name: "Prakash Bhosale", role: "Mentor" },
    ],
  },
  {
    id: 4,
    title: "Glass Harbour",
    slug: "glass-harbour",
    synopsis: "A retired ship surveyor returns to a foggy dockyard to investigate an empty vessel that logged three arrivals in one night.",
    tagline: "Three arrivals. Zero passengers. One foggy night.",
    language: "English",
    genre: "Mystery Drama",
    certification: "UA",
    durationMin: 124,
    releaseDate: "2026-12-04",
    accentColor: "#c85d3c",
    status: "NOW_SHOWING",
    ratingAvg: 8.6,
    ratingVotes: 2910,
    formats: ["2D", "SPATIAL_AUDIO"],
    isFeatured: true,
    upcomingShowCount: 4,
    cast: [
      { name: "Devika Menon", role: "Ship Surveyor" },
      { name: "Arjun Shetty", role: "Dock Master" },
      { name: "Farhan Shaikh", role: "Archivist" },
    ],
  },
  {
    id: 5,
    title: "Velvet Static",
    slug: "velvet-static",
    synopsis: "A late-night vinyl archivist uncovers a banned studio session that quietly rewrites a city's music history.",
    tagline: "Some vinyl records were never meant to fade.",
    language: "Kannada",
    genre: "Neo-Noir",
    certification: "A",
    durationMin: 118,
    releaseDate: "2026-11-27",
    accentColor: "#a63a50",
    status: "NOW_SHOWING",
    ratingAvg: 8.3,
    ratingVotes: 1840,
    formats: ["2D"],
    isFeatured: false,
    upcomingShowCount: 3,
    cast: [
      { name: "Karthik Gowda", role: "Vinyl Archivist" },
      { name: "Meghna Alva", role: "Vocalist" },
    ],
  },
  {
    id: 6,
    title: "Paper Tigers of Pune",
    slug: "paper-tigers-of-pune",
    synopsis: "Three college debate captains accidentally rent out the same auditorium to rival clubs during festival week.",
    tagline: "One auditorium. Three rival clubs. Zero chill.",
    language: "Marathi",
    genre: "Comedy Drama",
    certification: "U",
    durationMin: 115,
    releaseDate: "2027-01-16",
    accentColor: "#4e9a7b",
    status: "UPCOMING",
    ratingAvg: 8.5,
    ratingVotes: 960,
    formats: ["2D"],
    isFeatured: false,
    upcomingShowCount: 0,
    cast: [
      { name: "Atharva Patwardhan", role: "Debate Captain" },
      { name: "Aditi More", role: "Treasurer" },
    ],
  },
];

export const DEMO_THEATRES = [
  {
    id: 1,
    name: "Sahyadri Vista — Kothrud",
    slug: "sahyadri-vista-kothrud-pune",
    city: "Pune",
    state: "Maharashtra",
    address: "Plot 14, Paud Road, Kothrud, Pune 411038",
    amenities: ["Wheelchair Ramp", "Companion Bays", "Laser Projection", "Food Pre-Order"],
    screenCount: 2,
    totalSeats: 136,
    formats: ["LARGE_FORMAT", "SPATIAL_AUDIO"],
  },
  {
    id: 2,
    name: "Sahyadri Studio — Bandra West",
    slug: "sahyadri-studio-bandra-mumbai",
    city: "Mumbai",
    state: "Maharashtra",
    address: "22 Hillcrest Lane, Bandra West, Mumbai 400050",
    amenities: ["Spatial Audio", "Recliner Rows", "Wheelchair Ramp", "Valet"],
    screenCount: 1,
    totalSeats: 86,
    formats: ["SPATIAL_AUDIO"],
  },
  {
    id: 3,
    name: "Deccan Lights — Indiranagar",
    slug: "deccan-lights-indiranagar-bengaluru",
    city: "Bengaluru",
    state: "Karnataka",
    address: "100 Feet Road, HAL 2nd Stage, Indiranagar, Bengaluru 560038",
    amenities: ["Large Format", "Wheelchair Ramp", "Low-Climb Access", "Craft Coffee"],
    screenCount: 2,
    totalSeats: 136,
    formats: ["3D", "2D"],
  },
];

export const DEMO_PROMOS = [
  {
    id: 1,
    code: "3CLICK100",
    title: "Flat ₹100 Off",
    description: "Save ₹100 on 2+ tickets or orders above ₹450 via SeatVision by 3click.",
    discountType: "FLAT" as const,
    discountValue: 10000,
    minOrderPaise: 45000,
    maxDiscountPaise: 10000,
    validUntil: new Date(Date.now() + 180 * 86400_000).toISOString(),
  },
  {
    id: 2,
    code: "FIRST3D",
    title: "20% Off First 3D Show",
    description: "Up to ₹150 off your first 3D / Large Format experience.",
    discountType: "PERCENT" as const,
    discountValue: 20,
    minOrderPaise: 30000,
    maxDiscountPaise: 15000,
    validUntil: new Date(Date.now() + 180 * 86400_000).toISOString(),
  },
  {
    id: 3,
    code: "STUDENT20",
    title: "Student MIS Pass",
    description: "15% off weekday morning & afternoon shows (max ₹120).",
    discountType: "PERCENT" as const,
    discountValue: 15,
    minOrderPaise: 25000,
    maxDiscountPaise: 12000,
    validUntil: new Date(Date.now() + 180 * 86400_000).toISOString(),
  },
];

export function buildDemoShowsForMovie(movieSlug: string) {
  const movie = DEMO_MOVIES.find((m) => m.slug === movieSlug) ?? DEMO_MOVIES[0];
  const slots = [
    { day: 0, h: 10, m: 30, price: 22000, theatre: DEMO_THEATRES[0], avail: 74, total: 86, format: "LARGE_FORMAT" },
    { day: 0, h: 14, m: 15, price: 26000, theatre: DEMO_THEATRES[0], avail: 38, total: 86, format: "LARGE_FORMAT" },
    { day: 0, h: 19, m: 0, price: 32000, theatre: DEMO_THEATRES[1], avail: 12, total: 86, format: "SPATIAL_AUDIO" },
    { day: 1, h: 18, m: 30, price: 30000, theatre: DEMO_THEATRES[2], avail: 61, total: 86, format: "3D" },
    { day: 2, h: 21, m: 15, price: 34000, theatre: DEMO_THEATRES[0], avail: 55, total: 86, format: "LARGE_FORMAT" },
  ];
  return {
    movie,
    shows: slots.map((s, idx) => {
      const d = new Date();
      d.setDate(d.getDate() + s.day);
      d.setHours(s.h, s.m, 0, 0);
      return {
        id: movie.id * 100 + idx + 1,
        startTime: d.toISOString(),
        basePricePaise: s.price,
        availableSeats: s.avail,
        theatre: {
          id: s.theatre.id,
          name: s.theatre.name,
          city: s.theatre.city,
          address: s.theatre.address,
          amenities: s.theatre.amenities,
        },
        screen: {
          id: idx + 1,
          name: idx % 2 === 0 ? "Audi 1 — Crimson Hall" : "Audi 2 — Studio Room",
          format: s.format,
          totalSeats: s.total,
        },
      };
    }),
  };
}

export const DEMO_REVIEWS = [
  {
    id: 1,
    authorName: "Sneha K.",
    rating: 9,
    headline: "Incredible sound design in 3D POV!",
    comment: "Picked row F center using SeatVision View Score 9.4/10 — the surround sound hit right in the sweet spot.",
    createdAt: new Date().toISOString(),
  },
  {
    id: 2,
    authorName: "Raghav M.",
    rating: 10,
    headline: "Gripping from start to finish",
    comment: "Zero filler, sharp writing, and the pre-ordered masala nachos arrived right on time.",
    createdAt: new Date().toISOString(),
  },
];

export const DEMO_LAYOUT_CONFIG: AuditoriumLayoutConfig = {
  screenWidthM: 15.0,
  screenHeightM: 6.4,
  screenDistanceM: 5.5,
  rakeAngleDeg: 13,
  curveRadiusM: 32,
  exits: [
    { id: "EX-FL", label: "Front Left Exit", x: -8.6, y: 0.1, z: 3.1 },
    { id: "EX-FR", label: "Front Right Exit", x: 8.6, y: 0.1, z: 3.1 },
    { id: "EX-BL", label: "Rear Left Exit", x: -8.6, y: 1.85, z: 14.3 },
    { id: "EX-BR", label: "Rear Right Exit", x: 8.6, y: 1.85, z: 14.3 },
  ],
};

export function buildDemoAuditoriumSeats(): ShowSeat[] {
  const rows: Array<{ label: string; count: number; cat: ShowSeat["category"]; mult: number; lowClimb?: boolean; ada?: number[]; comp?: number[]; aisles: number[] }> = [
    { label: "A", count: 10, cat: "STANDARD", mult: 0.85, lowClimb: true, ada: [1, 10], comp: [2, 9], aisles: [5] },
    { label: "B", count: 10, cat: "STANDARD", mult: 0.95, lowClimb: true, aisles: [5] },
    { label: "C", count: 12, cat: "STANDARD", mult: 1.0, aisles: [3, 9] },
    { label: "D", count: 12, cat: "PRIME", mult: 1.2, aisles: [3, 9] },
    { label: "E", count: 12, cat: "PRIME", mult: 1.25, aisles: [3, 9] },
    { label: "F", count: 12, cat: "PRIME", mult: 1.3, aisles: [3, 9] },
    { label: "G", count: 10, cat: "RECLINER", mult: 1.65, aisles: [5] },
    { label: "H", count: 8, cat: "VIP", mult: 2.05, aisles: [4] },
  ];
  const booked = new Set(["E5", "E6", "F6", "F7", "D4", "G5"]);
  const locked = new Set(["D5"]);

  const out: ShowSeat[] = [];
  let id = 1;
  rows.forEach((r, ri) => {
    const aisles = new Set(r.aisles);
    const totalW = (r.count - 1) * 0.68 + aisles.size * 1.1;
    let x = -totalW / 2;
    const baseZ = 5.5 + ri * 1.15;
    const y = ri * 1.15 * Math.tan((13 * Math.PI) / 180);
    for (let s = 1; s <= r.count; s++) {
      const z = baseZ - (x * x) / 64;
      const code = `${r.label}${s}`;
      const distPenalty = Math.abs(Math.abs(x) - 0) * 0.35 + Math.abs(ri - 4.8) * 0.42;
      const score = Math.max(5.4, Math.min(9.8, Math.round((9.7 - distPenalty) * 10) / 10));
      out.push({
        id: id++,
        rowLabel: r.label,
        seatNumber: s,
        seatCode: code,
        category: r.cat,
        status: booked.has(code) ? "BOOKED" : locked.has(code) ? "LOCKED" : "AVAILABLE",
        effectivePricePaise: Math.round(28000 * r.mult),
        posX: Math.round(x * 100) / 100,
        posY: Math.round(y * 100) / 100,
        posZ: Math.round(z * 100) / 100,
        rotY: Math.atan2(-x, z),
        isWheelchair: Boolean(r.ada?.includes(s)),
        isCompanion: Boolean(r.comp?.includes(s)),
        isAisle: s === 1 || s === r.count || aisles.has(s) || aisles.has(s - 1),
        isLowClimb: Boolean(r.lowClimb),
        viewScore: score,
        sightlineScore: Math.min(9.9, Math.round((score + 0.1) * 10) / 10),
        acousticScore: Math.max(5.5, Math.min(9.9, Math.round((score - 0.1) * 10) / 10)),
        distanceScore: score,
      });
      x += 0.68 + (aisles.has(s) ? 1.1 : 0);
    }
  });
  return out;
}
