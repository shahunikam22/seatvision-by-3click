# GitHub & Deployment Guide — SeatVision by 3click (Supabase PostgreSQL)

## Security Checklist
- **NEVER commit `.env`, `DATABASE_URL`, `sb_secret_`, JWT secrets, or Razorpay secret keys to GitHub.**
- All `.env` files are already ignored by `.gitignore`.
- Put all real keys in your hosting provider's **Environment Variables** dashboard when publishing.

## 1. Push to GitHub
```powershell
cd C:\Users\91774\.gemini\antigravity\scratch\seatvision
git init
git add .
git status   # Confirm NO .env files appear!
git commit -m "SeatVision by 3click (Supabase PostgreSQL)"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/seatvision-by-3click.git
git push -u origin main
```

## 2. Backend Hosting Environment Variables (Render / Railway / Fly.io)
Set these in your host dashboard (copy from `server/.env.example`):
- `NODE_ENV=production`
- `CLIENT_ORIGIN=https://your-frontend-domain.com`
- `DATABASE_URL=postgresql://postgres.YOUR_REF:PASSWORD@aws-0-REGION.pooler.supabase.com:6543/postgres`
- `DB_SSL=true`
- `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `QR_SIGNING_SECRET`
- `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` (TEST mode keys)

After deploying once, run migrations & optional demo seed:
```bash
npm run db:migrate
npm run db:seed
```

## 3. Frontend Hosting Environment Variables (Vercel / Netlify)
- `VITE_API_URL=https://your-backend-domain.com`
- Optional: `VITE_SUPABASE_URL` & `VITE_SUPABASE_PUBLISHABLE_KEY` (only safe publishable key; RLS is enabled on all tables).
