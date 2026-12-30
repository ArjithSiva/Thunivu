# Thunivu

Syllabus-based English speaking practice for Tamil-medium engineering students: small peer circles, a Tamil thought scaffolder, anonymous positive-only badges, a private AI viva (**Dr. Arivu**), My Word Bank, a 60-second daily warm-up, and an aggregate-only Faculty Dashboard.

**Status:** **Phases 0–8 + Sprint 9A + Sprint 9B + Minutes Box Phases 1–4 complete** — finalized **Concept B (Circle + 3 Voice Bars)** brand mark & icons, Anna University `R2021` + `R2025` regulation filter wired across `Topics`, `Match`, `Viva`, and `Onboarding`, bilingual `EN / த` UI toggle, Dr. Arivu Lab/Project Abstract Viva mode, pure-SVG zero-tracking QR join codes, mutual-only Practice Partners, private Clarity/Structure/Confidence SVG trend card, opt-in IndexedDB offline Word Bank (wiped on logout), local-only audio replay in `Viva` & `Feedback` `"Say it again"`, DPDP export & delete (including Minutes Box summaries), and **Minutes Box** verified end-to-end (unanimous consent, immediate Stop by anyone, isolated rotating `MediaRecorder` cycles, mixed Tamil+English Groq Whisper with reliability/hallucination filtering, zero audio retention, `90`-day MongoDB TTL, Option A summary card on `FeedbackPage` & `HistoryPage`, Word Bank integration, and aggregate-only Faculty TalkRoom group summaries with anonymity floor `>= 3`).

## Quick start
1. Install dependencies: `npm install` (Node `>=20.18.0`)
2. (Optional) Copy `.env.example` to `server/.env` and fill in your keys. Without keys, optional services run in mock mode with a **Demo response** label.
3. (Optional, when `MONGODB_URI` is set) Seed syllabus data: `npm run seed -w server`
4. Run both apps in dev mode: `npm run dev`
   - Client: `http://localhost:5173` (`/demo`, `/warmup`, `/word-bank`, `/viva`, `/match`, `/room/:roomId`, `/feedback/:sessionId`, `/history`, `/faculty`)
   - Server health check: `http://localhost:5000/api/health`

## PWA & Low-Data Mode
- Installable standalone web app (`manifest.webmanifest` + Study Circle SVG icons + safe Service Worker `client/public/sw.js`).
- **Hard privacy rule:** The Service Worker caches static app-shell assets only and bypasses cache for `/api/*` and `/socket.io/*`.
- **Low-Data Mode** (toggle in header, auto-detects `navigator.connection.saveData`): defaults rooms to text-only, pauses automatic Dr. Arivu voice reading, and switches `<MotionConfig>` to `reducedMotion="always"`.

## Scripts
| Command | Purpose |
|---|---|
| `npm run dev` | Build `shared/` and start `server/` + `client/` |
| `npm run build` | Build `shared/`, `server/`, and `client/` |
| `npm run typecheck` | Run strict TypeScript checks across all workspaces |
| `npm run lint` | Run ESLint with `--max-warnings 0` |
| `npm test` | Run Vitest suite (unit, API, privacy, and E2E smoke flow) |
| `npm run seed -w server` | Idempotently seed subjects and prompts into MongoDB |
| `npm run smoke:live -- --client=... --server=...` | Run post-deploy smoke checks against live URLs |

See [deployment.md](deployment.md) for Render, Vercel, MongoDB Atlas, and wake-before-demo instructions.
