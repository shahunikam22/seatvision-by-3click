import dotenv from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, "../../.env") });

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().min(1).max(65535).default(5000),
  CLIENT_ORIGIN: z.string().url().default("http://localhost:5173"),

  // Supabase PostgreSQL connection string (or local Postgres URI)
  DATABASE_URL: z
    .string()
    .default("postgresql://postgres:postgres@127.0.0.1:5432/seatvision"),
  DB_SSL: z
    .string()
    .transform((v) => v.toLowerCase() === "true")
    .default("false"),
  DB_CONNECTION_LIMIT: z.coerce.number().int().min(1).max(50).default(10),

  // Optional Supabase metadata
  SUPABASE_URL: z.string().default(""),
  SUPABASE_PUBLISHABLE_KEY: z.string().default(""),

  JWT_ACCESS_SECRET: z.string().min(16).default("dev-only-access-secret-change-in-env"),
  JWT_REFRESH_SECRET: z.string().min(16).default("dev-only-refresh-secret-change-in-env"),
  QR_SIGNING_SECRET: z.string().min(16).default("dev-only-qr-secret-change-in-env"),

  SEAT_LOCK_MINUTES: z.coerce.number().int().min(1).max(30).default(7),
  PLATFORM_COMMISSION_PCT: z.coerce.number().min(0).max(40).default(10),
  TAX_GST_PCT: z.coerce.number().min(0).max(28).default(18),
  CONVENIENCE_FEE_PAISE: z.coerce.number().int().min(0).max(50000).default(2500),

  RAZORPAY_KEY_ID: z.string().default(""),
  RAZORPAY_KEY_SECRET: z.string().default(""),
  RAZORPAY_WEBHOOK_SECRET: z.string().default(""),
  RAZORPAY_ROUTE_ENABLED: z
    .string()
    .transform((v) => v.toLowerCase() === "true")
    .default("false"),

  SEED_DEMO_PASSWORD: z.string().min(8).default("SeatVisionDemo!2026"),
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  console.error("Invalid environment configuration:", parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = parsed.data;
export const isProduction = env.NODE_ENV === "production";
