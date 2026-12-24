import cookieParser from "cookie-parser";
import cors from "cors";
import express, { type NextFunction, type Request, type Response } from "express";
import helmet from "helmet";
import morgan from "morgan";
import { checkDatabaseHealth } from "./config/db.js";
import { env } from "./config/env.js";
import { apiRateLimiter } from "./middleware/rateLimit.js";
import { adminRouter } from "./modules/admin/admin.routes.js";
import { advancedRouter } from "./modules/advanced/advanced.routes.js";
import { authRouter } from "./modules/auth/auth.routes.js";
import { bookingsRouter } from "./modules/bookings/bookings.routes.js";
import { discoveryRouter } from "./modules/discovery/discovery.routes.js";
import { extrasRouter } from "./modules/discovery/extras.routes.js";
import { misRouter } from "./modules/mis/mis.routes.js";
import { ownerRouter } from "./modules/owners/owner.routes.js";
import { paymentsRouter, razorpayWebhookHandler } from "./modules/payments/payments.routes.js";
import { seatsRouter } from "./modules/seats/seats.routes.js";
import { ticketsRouter } from "./modules/tickets/tickets.routes.js";
import { waitlistRouter } from "./modules/waitlist/waitlist.routes.js";
import { isAppError } from "./utils/errors.js";

export function createApp() {
  const app = express();

  app.disable("x-powered-by");
  app.use(helmet());
  app.use(
    cors({
      origin: env.CLIENT_ORIGIN,
      credentials: true,
    }),
  );
  app.use(cookieParser());
  app.use(morgan(env.NODE_ENV === "test" ? "tiny" : "dev"));

  // Mount Razorpay webhook BEFORE express.json so HMAC verifies exact raw bytes
  app.post(
    "/api/v1/payments/webhooks/razorpay",
    express.raw({ type: "application/json", limit: "1mb" }),
    razorpayWebhookHandler,
  );

  app.use(express.json({ limit: "1mb" }));
  app.use(express.urlencoded({ extended: true, limit: "1mb" }));

  app.use("/api/v1", apiRateLimiter);

  app.get("/api/v1/health", async (_req: Request, res: Response) => {
    const db = await checkDatabaseHealth();
    const status = db.ok ? 200 : 503;
    res.status(status).json({
      brand: "SeatVision by 3click",
      status: db.ok ? "ok" : "degraded",
      environment: env.NODE_ENV,
      database: db,
      timestamp: new Date().toISOString(),
    });
  });

  app.use("/api/v1/auth", authRouter);
  app.use("/api/v1", discoveryRouter);
  app.use("/api/v1", extrasRouter);
  app.use("/api/v1", seatsRouter);
  app.use("/api/v1/owner", ownerRouter);
  app.use("/api/v1/admin", adminRouter);
  app.use("/api/v1/waitlist", waitlistRouter);
  app.use("/api/v1/bookings", bookingsRouter);
  app.use("/api/v1/payments", paymentsRouter);
  app.use("/api/v1/tickets", ticketsRouter);
  app.use("/api/v1/mis", misRouter);
  app.use("/api/v1/advanced", advancedRouter);

  app.use((_req: Request, res: Response) => {
    res.status(404).json({
      error: "NOT_FOUND",
      message: "Endpoint not found on SeatVision by 3click API.",
    });
  });

  // Central error handler — never leaks stack traces or secrets in production
  app.use(
    (err: Error & { status?: number }, _req: Request, res: Response, _next: NextFunction) => {
      if (isAppError(err)) {
        res.status(err.status).json({
          error: err.code,
          message: err.message,
          ...(err.details ? { details: err.details } : {}),
        });
        return;
      }

      const status = err.status && err.status >= 400 && err.status < 600 ? err.status : 500;
      if (env.NODE_ENV !== "test") {
        console.error("[SeatVision API Error]", err.message);
      }
      res.status(status).json({
        error: status >= 500 ? "INTERNAL_ERROR" : "REQUEST_ERROR",
        message:
          status >= 500 && env.NODE_ENV === "production"
            ? "An unexpected error occurred."
            : err.message,
      });
    },
  );

  return app;
}
