# Third-Party Notices — SeatVision by 3click

This file tracks open-source software, fonts, and assets used by **SeatVision by 3click**.
Exact installed versions are updated as new modules are added and finalized in Module 10.

## Planned / Included Open-Source Dependencies

| Package / Asset | License | Copyright / Attribution | Used In |
| --- | --- | --- | --- |
| `express` | MIT | OpenJS Foundation / Express contributors | Server API (Module 1+) |
| `pg` | MIT | Brian Carlson | PostgreSQL / Supabase driver |
| `zod` | MIT | Colin McDonnell | Env & request validation (Module 1+) |
| `dotenv` | BSD-2-Clause | Scott Motte | Environment loading (Module 1+) |
| `cors` | MIT | Expressjs contributors | CORS middleware (Module 1+) |
| `helmet` | MIT | Evan Hahn & contributors | Security headers (Module 1+) |
| `morgan` | MIT | Expressjs contributors | HTTP request logging (Module 1+) |
| `bcryptjs` | MIT | Daniel Wirtz | Password hashing (Module 1+) |
| `cookie-parser` | MIT | Douglas Christopher Wilson | Cookie parsing for HttpOnly auth cookies (Module 2+) |
| `jsonwebtoken` | MIT | Auth0 Inc. | Access & refresh JWT handling (Module 2+) |
| `express-rate-limit` | MIT | Nathan Friedly & contributors | Rate limiting on auth/API routes (Module 2+) |
| `socket.io` / `socket.io-client` | MIT | Socket.IO contributors | Live seat locks & group booking rooms (Module 6+) |
| `razorpay` | MIT | Razorpay Software Pvt Ltd | TEST-mode orders, Route & signature helpers (Module 7+) |
| `qrcode` | MIT | Ryan Day & contributors | Signed QR e-ticket generation (Module 8+) |
| `nodemailer` | MIT-0 | Andris Reinman | Branded SeatVision by 3click emails (Module 8+) |
| `typescript` | Apache-2.0 | Microsoft Corporation | Language & compiler |
| `tsx` | MIT | Hiroki Osame | Dev runner |
| `vitest` | MIT | Anthony Fu & Vitest contributors | Automated tests |
| `supertest` | MIT | TJ Holowaychuk & contributors | HTTP integration tests |
| `@designcodeio/threeui` (`1.2.0`) | MIT | Copyright (c) 2026 Meng To — https://threeui.com (`docs/licenses/THREEUI_MIT_LICENSE.txt`) | `KageLandingPage` home page & 14 scene WebPs |
| `three.min.js` (bundled in ThreeUI) | MIT | Three.js authors (upstream header retained) | `KageLandingPage` WebGL scene |
| `Onest` Font | SIL OFL 1.1 | Copyright 2021 The Onest Project Authors (`docs/licenses/THREEUI_FONT_LICENSES.md`) | Global typography |
| `react`, `react-dom`, `react-router-dom` | MIT | Meta Platforms / Remix Software | Frontend UI & routing (Module 3+) |
| `three` (`0.169.0`) | MIT | Three.js authors | 3D auditorium seat viewer (Module 3/5+) |
| `lucide-react` | ISC | Lucide contributors | Accessible UI icons (Module 3+) |
| `vite`, `@vitejs/plugin-react`, `vitest`, `jsdom`, `@testing-library/*` | MIT | Respective maintainers | Client build & tests (Module 3+) |

## Original Work
All SeatVision application code, database schema, seed data (fictional cities/theatres/movies),
procedural 3D seat geometry, and custom SVG posters are authored originally for **SeatVision by 3click**.
