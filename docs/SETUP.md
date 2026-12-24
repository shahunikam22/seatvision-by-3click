# SeatVision by 3click — Windows Setup Guide (Module 1)

## 1. Prerequisites
- **MySQL 8.0 Server** — Detected on this machine (`MySQL80` service is running; binary at `C:\Program Files\MySQL\MySQL Server 8.0\bin\mysql.exe`).
- **Node.js LTS (20 or 22)** — Install using `winget` in PowerShell (Admin not always required):
  ```powershell
  winget install OpenJS.NodeJS.LTS
  ```
  Then **close and reopen** PowerShell (or restart Antigravity's terminal) and verify:
  ```powershell
  node -v
  npm -v
  ```

## 2. Configure Environment Variables
From `C:\Users\91774\.gemini\antigravity\scratch\seatvision`:
```powershell
Copy-Item server\.env.example server\.env
```
Edit `server\.env` and set:
- `DB_USER` / `DB_PASSWORD` to match your local MySQL 8.0 credentials.
- Three distinct random secrets for `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, and `QR_SIGNING_SECRET`:
  ```powershell
  node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
  ```
- Leave `RAZORPAY_*` as placeholders until Module 7 (TEST mode keys only).

## 3. Install, Migrate, Seed & Test
```powershell
cd C:\Users\91774\.gemini\antigravity\scratch\seatvision
npm install
npm run typecheck:server
npm run db:migrate
npm run db:seed
npm run test:server
```

## 4. Run the API Server
```powershell
npm run dev:server
```
Open or test `http://localhost:5000/api/v1/health`. Expected JSON:
- `brand`: `"SeatVision by 3click"`
- `status`: `"ok"`
- `database.ok`: `true`

## 5. Seeded Demo Accounts (Development Only)
Password comes from `SEED_DEMO_PASSWORD` in `server/.env` (default in `.env.example`: `SeatVisionDemo!2026`).
| Role | Email | Notes |
| --- | --- | --- |
| Platform Admin | `admin@3click.local` | Approves owners & theatres |
| Theatre Owner (Approved) | `owner.sahyadri@3click.local` | Pune & Mumbai theatres |
| Theatre Owner (Approved) | `owner.deccan@3click.local` | Bengaluru theatre |
| Theatre Owner (Pending) | `owner.pending@3click.local` | Nagpur theatre (tests Admin approval) |
| Customer | `aarav@3click.local` | Demo customer 1 |
| Customer | `meera@3click.local` | Demo customer 2 |
