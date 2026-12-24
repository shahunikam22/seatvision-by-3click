import { z } from "zod";

export const paymentAccountSchema = z.object({
  payoutMode: z.enum(["ROUTE", "SIMULATED"]).default("SIMULATED"),
  razorpayAccountId: z
    .string()
    .trim()
    .regex(/^acc_[A-Za-z0-9]{6,40}$/, "Razorpay linked account ID must start with acc_.")
    .optional()
    .or(z.literal("")),
  accountHolderLabel: z.string().trim().min(2).max(120),
  bankLast4: z
    .string()
    .trim()
    .regex(/^\d{4}$/, "Provide only the last 4 digits for display — never full account or card numbers."),
});

export const createTheatreSchema = z.object({
  name: z.string().trim().min(2).max(160),
  city: z.string().trim().min(2).max(80),
  state: z.string().trim().min(2).max(80),
  address: z.string().trim().min(5).max(300),
  amenities: z.array(z.string().trim().min(1).max(60)).max(15).default([]),
});

export const layoutRowSchema = z.object({
  label: z.string().trim().min(1).max(4).toUpperCase(),
  seatCount: z.number().int().min(2).max(24),
  category: z.enum(["STANDARD", "PRIME", "RECLINER", "VIP"]),
  priceMultiplier: z.number().min(0.5).max(4.0),
  aislesAfter: z.array(z.number().int().min(1).max(23)).default([]),
  wheelchairSeats: z.array(z.number().int().min(1).max(24)).default([]),
  companionSeats: z.array(z.number().int().min(1).max(24)).default([]),
  lowClimb: z.boolean().default(false),
});

export const screenLayoutSchema = z.object({
  screenWidthM: z.number().min(6).max(30).default(14),
  screenHeightM: z.number().min(3).max(16).default(6),
  screenDistanceM: z.number().min(3).max(12).default(5.5),
  rakeAngleDeg: z.number().min(0).max(25).default(12),
  curveRadiusM: z.number().min(0).max(80).default(32),
  rows: z.array(layoutRowSchema).min(2).max(16),
  exits: z
    .array(
      z.object({
        id: z.string().trim().min(1).max(20),
        label: z.string().trim().min(1).max(60),
        x: z.number().min(-25).max(25),
        y: z.number().min(0).max(12),
        z: z.number().min(0).max(40),
      }),
    )
    .min(1)
    .max(8)
    .default([
      { id: "EX-FL", label: "Front Left Exit", x: -7.5, y: 0.1, z: 3.0 },
      { id: "EX-FR", label: "Front Right Exit", x: 7.5, y: 0.1, z: 3.0 },
    ]),
});

export const createScreenSchema = z.object({
  name: z.string().trim().min(2).max(100),
  screenFormat: z.enum(["2D", "3D", "LARGE_FORMAT", "SPATIAL_AUDIO"]).default("2D"),
  variant: z.enum(["flagship", "boutique"]).optional(),
  layoutConfig: screenLayoutSchema.optional(),
});

export const createMovieSchema = z.object({
  title: z.string().trim().min(2).max(180),
  synopsis: z.string().trim().min(10).max(2000),
  language: z.string().trim().min(2).max(50),
  genre: z.string().trim().min(2).max(80),
  certification: z.enum(["U", "UA", "A", "S"]).default("UA"),
  durationMin: z.number().int().min(45).max(300),
  releaseDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD format."),
  accentColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#e0231c"),
  status: z.enum(["NOW_SHOWING", "UPCOMING"]).default("NOW_SHOWING"),
});

export const createShowSchema = z.object({
  theatreId: z.number().int().positive(),
  screenId: z.number().int().positive(),
  movieId: z.number().int().positive(),
  startTime: z.string().datetime({ offset: true }).or(z.string().min(16)),
  basePricePaise: z.number().int().min(5000).max(500000),
});

export const createFoodItemSchema = z.object({
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(240).optional(),
  category: z.string().trim().min(2).max(50),
  pricePaise: z.number().int().min(1000).max(200000),
  isVeg: z.boolean().default(true),
});
