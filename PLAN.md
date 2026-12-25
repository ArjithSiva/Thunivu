# Thunivu: build plan

**Thunivu** (துணிவு, courage): syllabus-based English speaking practice for Tamil-medium engineering students.
Feature behaviour is in `docs/PRODUCT_SPEC.md`. This file sets the technology, design and build order.

## 1. Stack
| Area | Choice | Notes |
|---|---|---|
| Repo | npm workspaces: `client/`, `server/`, `shared/` | `shared/` holds types, zod schemas, socket event names |
| Frontend | React, Vite, TypeScript, Tailwind | Vercel |
| Backend | Node, Express, Socket.IO, TypeScript | Render, one instance |
| Database | MongoDB Atlas (Mongoose) | Replaces PostgreSQL in the spec |
| Queues, rate limits | Upstash Redis (REST) | No pub/sub, so keep one server instance |
| Room audio | LiveKit | Audio only, never recorded |
| English STT | Groq `whisper-large-v3-turbo` | Per turn, after recording |
| Tamil STT | Groq `whisper-large-v3`, Bhashini adapter optional | Student edits text before sending |
| AI | Gemini, model set by env | Structured JSON, zod-checked, labelled mock fallback |
| Email | Resend | Verification and password reset |
| Files | Cloudinary | Only for faculty uploads and college logos |

## 2. Key design calls
- **Cookies:** Vercel rewrites `/api/*` to Render, so the login cookie is first-party. Socket.IO connects to Render directly with a 60-second token from `/api/auth/socket-token`.
- **Server owns the room:** roles, timers and turn order live on the server. Clients only render them.
- **Anonymity:** peers see pseudonym and avatar only. LiveKit identity is a random per-session ID. Badge giver IDs never leave the server.
- **Transcripts:** live captions use the browser's speech recognition where available; the Whisper result replaces them after the turn. Audio is discarded after transcription.
- **Demo mode:** one person plus two bot peers, seeded data, no registration.

## 3. Features
**Core (from the spec):** speaking circles, timed prompts, role cards, transcripts, clarity/structure feedback, Tamil thought scaffolder, avatar rooms, badges, AI viva with Dr. Arivu, faculty dashboard. Malar moderates rooms.

**Added:**
| Feature | Phase |
|---|---|
| Leave and report in peer rooms | 3 |
| Mic check before joining, text-only participation | 3 |
| Hear it (browser speech synthesis for sentence starters) | 4 |
| Say it again (private before/after comparison) | 5 |
| My word bank | 7 |
| 60-second daily warm-up | 7 |
| Installable PWA, low-data mode | 8 |

## 4. Design: Study Circle
| Token | Hex | Use |
|---|---|---|
| paper | `#FBF6EE` | Page |
| surface | `#FFFFFF` | Panels |
| ink | `#1F2A2E` | Text |
| teal | `#0F6E66` | Primary actions, speaker ring |
| teal-deep | `#0A4F4A` | Headings, hover |
| amber | `#E9A23B` | Time running low, badges (fill only, ink text) |
| brick | `#B3423A` | Errors, leave room |

- **Type:** Bricolage Grotesque for headings, Atkinson Hyperlegible Next for body, Noto Sans Tamil for Tamil.
- **Signature element:** the circle. Participants sit around a ring; the speaker's arc drains as the timer runs. Keep everything else quiet.
- **Shape:** large radius for seats and role cards, small radius for inputs. Borders over shadows.
- **Voice:** calm and encouraging, sentence case. No scores shown during a turn.
- **Access:** mobile-first from 360 px, 44 px touch targets, visible focus, reduced motion, AA contrast, timer also shown as numbers.

```
Room (mobile)
+---------------------------+
| Ohm's law      Round 1/3  |
|          (You)            |
|      (  0:74 ring  )      |
|   (Peer)         (Peer)   |
| Role card + starters      |
| Live transcript           |
| [Need help]  [Done] Leave |
+---------------------------+
```

## 5. Build order
| Phase | Deliverable | Done when |
|---|---|---|
| 0 | Plan review, scaffold, env check | `/api/health` reports each service |
| 1 | Design system, landing, auth, consent, profile | Student and faculty can sign in |
| 2 | Syllabus data, dashboard, demo mode | Demo opens with seeded data |
| 3 | Matching, rooms, roles, timers, audio | 3 browsers complete all rounds |
| 4 | Transcripts and scaffolder | Tamil input returns English cues |
| 5 | Scorecard, badges, history | Giver ID absent from every response |
| 6 | AI viva | Gentle and Exam modes work |
| 7 | Faculty tools, word bank, warm-up | Faculty see aggregates only |
| 8 | Tests, PWA, deployment | Live URLs pass the smoke test |

**Hackathon cut line:** phases 0 to 6 plus deployment.

## 6. Risks
- Many first-years are under 18. A real pilot needs a checked consent process (DPDP Act 2023). Until then, demo and adult testers only.
- Whisper and browser recognition may drop "uh" and "um", so filler counts are indicative.
- Tamil-English code-switching needs early testing with real speakers.
- Free hosting may sleep when idle. Wake the server before a demo.
