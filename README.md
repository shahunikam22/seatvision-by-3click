# SeatVision by 3click

Complete multi-theatre 3D seat booking platform & college MIS project built with **React, Three.js, Node.js (Express), Socket.IO, and Supabase PostgreSQL (`pg`)**.

- **Company:** 3click
- **Product:** SeatVision — branded as **SeatVision by 3click** in the header, footer, login pages, QR e-tickets, and emails.
- **Home Page:** Uses `KageLandingPage` from **ThreeUI Community** (`@designcodeio/threeui`, **MIT License**, Copyright (c) 2026 Meng To) with exact requested props and adapted `kage.html` (MIT header + ThreeUI credit preserved).

## Setup With Supabase PostgreSQL
1. Install **Node.js LTS (20+ or 22+)** and restart PowerShell:
   ```powershell
   winget install OpenJS.NodeJS.LTS
   ```
2. In your **Supabase Dashboard → Connect**, copy your **PostgreSQL Connection URI** (`DATABASE_URL`).
3. Copy `server/.env.example` → `server/.env` and fill in:
   - `DATABASE_URL` (your Supabase Postgres URI) and `DB_SSL=true`
   - Optional: `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY`
   - 3 random hex secrets (`JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `QR_SIGNING_SECRET`)
   - Optional: Razorpay `rzp_test_` keys (simulated TEST mode works without them)
4. Run locally:
   ```powershell
   cd C:\Users\91774\.gemini\antigravity\scratch\seatvision
   npm install
   npm run db:migrate
   npm run db:seed
   npm run typecheck:server
   npm run typecheck:client
   npm run test:server
   npm run test:client
   npm run dev:server   # http://localhost:5000/api/v1/health
   npm run dev:client   # http://localhost:5173
   ```

> **Security Note:** Never commit `.env` files or paste `DATABASE_URL` / `sb_secret_` keys into GitHub. All 25 application tables enable Row Level Security (RLS) by default so Supabase's public publishable key cannot bypass Express backend authorization.

See [docs/GITHUB_AND_DEPLOY.md](docs/GITHUB_AND_DEPLOY.md), [docs/CREDITS.md](docs/CREDITS.md), and [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
