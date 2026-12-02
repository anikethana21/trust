# Project Handoff & Context — Sri Panchajanya Charitable Trust (ರಿ)

> **Usage:** Paste the prompt below into your AI assistant on your other PC after cloning `https://github.com/anikethana21/trust`, or tell the assistant to read this file (`HANDOFF_PROMPT.md`).

---

## 1. Core Identity & Bilingual Requirement
- **Organization:** ಶ್ರೀ ಪಾಂಚಜನ್ಯ ಚಾರಿಟಬಲ್ ಟ್ರಸ್ಟ್ (ರಿ) / Sri Panchajanya Charitable Trust (R)
- **Languages:** Bilingual **Kannada (`kn`) & English (`en`)** throughout the entire site with a live switcher in the navbar.
- **Zero Emojis:** Do **not** use emojis anywhere in the UI; use clean SVG icons (`strokeWidth: 1.8`) and the trust's custom transparent assets (`public/images/logo.png`, `public/images/chakra.png`, `public/images/flute.png`).

---

## 2. Finalized UI & Visual Theme Rules
- **Color Palette:**
  - Deep emerald-teal green (`#053625` / `rgba(5, 44, 30, 0.83)` for floating navbar, `0.86` for green glass components) blended with the Krishna logo.
  - Warm beach/sandstone cream background (`#f5e6ca` → `#ecd2a4` → `#dfc088`) with an ultra-lightweight pre-rendered offscreen `<canvas>` showing a soft, hand-drawn 7-petal organic line pattern (no sharp geometric shapes, no per-frame `ctx.filter` blur).
- **Glassmorphism:**
  - All components use frosted glassmorphic styling with luminous `1.5px` borders and specular inner highlights.
- **Layout Order (Top to Bottom):**
  1. **Floating Emerald-Green Navbar** (`56px` logo, Kannada/English toggle, Donate CTA, Trustee Login).
  2. **Huge Featured Event Swipe-Card Marquee** (large photo/video on left, title + description on right, auto-rotating swipe animation; events stay here for **10 days**, then automatically archive into their category below).
  3. **Hero Card** (mission text + `360px` logo stage with rotating transparent Sudarshana Chakra behind the transparent Krishna logo).
  4. **4-Column Dark Green Impact Stat Cards** (`12,500+`, `840`, `3,200+`, `320`).
  5. **Category Activity Feed**: Each category is a **dark emerald-green glass container** with **cream/beach glassmorphic post cards** scrolling horizontally automatically (pausing only while interacted with, resuming when scrolled past) + an **Expand/Collapse** button. Separated by a **compact, horizontally elongated Bansuri Flute + Peacock Feather** (`public/images/flute.png`) with **no background pill/box**.
  6. **Trust Diary** + **Donate Banner** + **Footer** + **RAG Donor Chatbot**.

---

## 3. Trustee Auth, Inline Admin Mode & AI/RAG Microservices
- **5-Trustee Auth Only:** No public signup. Only 5 allowlisted trustee emails (`TRUSTEE_EMAILS`) can log in.
- **Same-Page Login Flow:** Clicking **Trustee Login** opens a **plain cream (`#f3dfba`) full-screen overlay** on the same page with a single **dark emerald-green card** (`Email/Username`, `Password`, `Login`), then redirects to `/trustee`.
- **Unified Admin UI (`/trustee`):** Same glassmorphic UI as the public site, unlocking:
  - **Initial Setup Checklist:** Flags all seeded items (`is_placeholder = true`) so trustees can replace artificial data with real data.
  - **One-Step AI Agent Composer (Photos + Videos):** Trustee uploads a photo or video (Cloudinary) + rough notes → AI Agent (`src/lib/aiAgent.ts`) auto-classifies or proposes a new category (e.g., *Orphanage Support*), generates Kannada + English captions, drafts a Trust Diary entry, sets the 10-day Top Marquee spotlight, writes to `audit_logs`, and indexes into **Supabase `pgvector`** for the public **Donor Chatbot**.
  - **No-Code Reordering & Audit Log:** Move categories up/down (`sort_order`) and inspect every edit/upload/donation verification in `audit_logs`.
- **Payments:** Handled manually by trustees (UPI ID + manual verification & 80G receipt logging in `donations` table) for now.

---

## 4. Remaining Steps to Execute on New PC
1. Run `npm install` and verify `npm run build` passes cleanly with zero TypeScript errors.
2. Create `.env.local` from `.env.example` (Supabase URL/Keys, 5 `TRUSTEE_EMAILS`, Cloudinary keys, `GEMINI_API_KEY`, `TRUSTEE_SESSION_SECRET`).
3. Run `supabase/schema.sql` in the Supabase SQL Editor (enables `pgvector` + creates all 9 tables + `match_rag_documents` RPC).
4. Create the 5 trustee user accounts in Supabase Auth matching `TRUSTEE_EMAILS`.
5. Expand inline editing UI on `/trustee` for replacing every placeholder item (Hero text, 4 Impact Stats, Diary entries, and manual Donation verification UI).
6. Deploy to **Vercel** from `https://github.com/anikethana21/trust` and attach the custom domain.
