# Deployment

Deployment configs are ready (`render.yaml` + `client/vercel.json`). No secrets are committed.

## Prerequisites & Keys
| Service | Variables | Where |
|---|---|---|
| MongoDB Atlas | `MONGODB_URI`, `MONGO_DB_NAME` | Connect > Drivers |
| Upstash Redis | `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | Database > REST API |
| LiveKit | `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET` | Project settings > Keys |
| Gemini | `GEMINI_API_KEY`, `GEMINI_MODEL`, `GEMINI_FALLBACK_MODEL` | Google AI Studio |
| Groq | `GROQ_API_KEY` | Groq console |
| Bhashini (optional) | `BHASHINI_USER_ID`, `BHASHINI_API_KEY` | Bhashini dashboard |
| Resend | `RESEND_API_KEY`, `MAIL_FROM` | Resend dashboard |
| Cloudinary (optional) | `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Dashboard (faculty logos only) |
| App Security | `JWT_SECRET`, `FACULTY_INVITE_CODE`, `CLIENT_URL` | Generated / Vercel URL |

## 1. MongoDB Atlas
1. Create a database user with read/write access on `MONGO_DB_NAME`.
2. Add Render's outbound IPs (or temporary `0.0.0.0/0` during hackathon testing) under Network Access.
3. Optional seed (idempotent):
   ```bash
   MONGODB_URI="..." npm run seed -w server
   ```

## 2. Render (Single-Instance Backend)
`render.yaml` defines the single-instance web service (`numInstances: 1`, Node `>=20.18.0`):
- **Build command:** `npm install && npm run build -w shared && npm run build -w server`
- **Start command:** `node server/dist/server.js`
- **Health check path:** `/api/health`
- Set all env vars listed in `render.yaml` (`sync: false`), with `CLIENT_URL` set to your exact Vercel URL (e.g. `https://thunivu.vercel.app`).
- **Reminder:** Free-tier Render instances sleep after idle time. Open `https://<render-url>/api/health` 1–2 minutes before a live demo to wake the server.

## 3. Vercel (Frontend PWA)
1. Set **Root Directory** to `client`.
2. **Build command:** `npm run build -w shared && npm run build -w client` (or default `vite build` after workspace install).
3. Update `client/vercel.json`: replace `https://YOUR-RENDER-SERVICE.onrender.com` with your live Render URL so `/api/:path*` rewrites stay first-party.
4. Set `VITE_SOCKET_URL` to your live Render URL (so Socket.IO connects directly with the 60-second signed token).

## 4. Post-Deploy Smoke Test
Run the automated live-URL smoke test against your deployed URLs:
```bash
npm run smoke:live -- --client=https://your-app.vercel.app --server=https://your-app.onrender.com
```
Then confirm manually:
1. `/api/health` is green (`200`) with zero secret leakage.
2. Student & faculty register/log in cleanly with `Secure`, `httpOnly` cookies + CSRF.
3. `/demo` completes end-to-end with zero login.
4. Three browsers match, finish a Speaking Circle with synced timers, and complete the anonymous Badge Round (zero giver IDs).
5. Bilingual Thought Scaffolder returns English cues from Tamil input.
6. AI Viva Simulator (Dr. Arivu) runs Gentle & Exam modes and allows permanent deletion.
7. Faculty Dashboard (`/faculty`) displays strictly anonymized aggregates only.
