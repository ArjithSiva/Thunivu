# Thunivu — Agent Engineering Guide

## Architecture
- Monorepo (npm workspaces): `shared/`, `server/`, `client/`.
- Client: React 19 + Vite + TypeScript (strict) + Tailwind CSS v4 (deployed on Vercel; `/api/*` rewritten to Render).
- Server: Node + Express 5 + Socket.IO + MongoDB Atlas (Mongoose) + zod (deployed on Render, single instance).
- Auth: bcryptjs + JWT in `httpOnly`, `Secure` (prod), `SameSite=Lax` cookie; double-submit CSRF token (`x-csrf-token`); CORS locked to `CLIENT_URL` with `credentials: true`.
- Socket.IO connects directly to Render using a 60-second signed token from `/api/auth/socket-token`.
- Scope: Full roadmap **Phases 1–8** (no fixed deadline), including Dark Mode and all added features in `PLAN.md`.

## Design System: Study Circle (Light + Dark Mode, Strictly Enforced)
- Use semantic CSS variables defined in `client/src/index.css` (`:root` for Light Mode, `.dark` for Dark Mode) mapped via Tailwind `@theme`. Zero stray hex values in components.
- **Light Mode (warm editorial notebook):**
  - `paper`: `#FBF6EE` | `surface`: `#FFFFFF` | `ink`: `#1F2A2E`
  - `teal`: `#0F6E66` | `teal-deep`: `#0A4F4A`
  - `amber`: `#E9A23B` (fill only, dark `ink` text) | `brick`: `#B3423A`
- **Dark Mode (warm late-night study desk — NO neon glows, NO purple/indigo/violet):**
  - `paper`: `#141C1F` | `surface`: `#1C272B` | `ink`: `#F3ECE0`
  - `teal`: `#3BA99C` | `teal-deep`: `#68C7BB`
  - `amber`: `#E9A23B` (fill only, `#141C1F` dark text for AA contrast) | `brick`: `#E06B63`
- Theme switching: `data-theme` / `.dark` class with inline flash-prevention script in `client/index.html`; accessible Light / Dark / System toggle persisted in `localStorage` (`thunivu-theme`).
- Fonts: `Bricolage Grotesque` (headings), `Atkinson Hyperlegible Next` (body), `Noto Sans Tamil` (Tamil).
- **Hard Bans:** ZERO purple, violet, indigo, or magenta. NO mesh/aurora gradients, glowing orbs, glassmorphism, floating 3D shapes, dark-mode SaaS hero templates, heavy drop shadows, sparkle-icon 3-column feature grids, or cliché copy.
- **No Lenis** (mobile-first PWA, native scroll feels better on Android Chrome).
- **Craft:** Crisp `1px` ink-tinted borders over shadows, large radius for seats/cards, small radius for inputs, calm sentence-case voice, 44px min touch targets, AA contrast, mobile-first from 360px.

## UI Libraries & Registries
- Motion: `motion` (`import ... from "motion/react"`), never `framer-motion`. Root wrapped in `<MotionConfig reducedMotion="user">`; routes use `<AnimatePresence mode="wait">`.
- Lists, transcripts, form errors, badge reveals: `@formkit/auto-animate`.
- Mobile drawers (Scaffolder, Role cards, Leave/Report): `@base-ui/react/drawer` (never `vaul`).
- Icons: `lucide-react` (and `@lucide-animated` where desired).
- Controls & sliding timer numbers: `@animate-ui` / `@motion-primitives`.
- Forms & pickers: `@coss`.
- Status pings / dropzone: `@kibo-ui`.
- Landing accent (max one, strictly Paper/Teal/Amber): `@react-bits`.

## Safety & Code Rules
- Validate every API request, socket payload, and AI response with `zod`.
- Secrets live only in `server/.env`. Never print, log, or commit keys.
- External services stay behind adapters in `server/src/services/` with mock fallbacks labelled `"Demo response"`.
- No leaderboards, no student-to-student comparison, no free-text badges, no badge giver IDs in any API response.
- Update `README.md` and `headsup.md` with every change.
