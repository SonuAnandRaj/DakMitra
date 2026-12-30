# 📬 DakMitra — Offline-First Postal Directory PWA (v1.5.0)

**DakMitra** is a fast, mobile-first, offline-capable Progressive Web Application (PWA) built for India Post staff (multi-hub Sorting & Post Office cocoons across India, with All-India Forwarding and Read-Only District Explore) to search, crowd-verify, audit, manage, and practice postal routing records and post office staff contacts.

Built with **pure Vanilla HTML5, CSS3, and JavaScript** (zero build step) and backed by **Supabase**, DakMitra boots in `0ms` from local cache and syncs seamlessly in the background.

---

## ✨ Key Features

### 🔍 Search, Duty Orientation, Forwarding & Explore

- **5-Pool Nasal-Tolerant Phonetic & Fuzzy Search:** Handles Hindi/English nasal & spelling variations (e.g., _Kala / Kalan_, _Gaon / Gawn_), typos via lazy `Fuse.js` fallback, and 3-digit PIN suffix shortcuts (e.g., `501` or `Nauha 501`).
- **RMS Duty Branch Orientation & Multi-District Filters:** Multi-branch RMS staff can switch between **✉️ Mail (NSH/ICH)** and **📦 Parcel (PH)** duties in 1 tap offline from Search or the Sidebar. Multi-selectable individual **District pills** sit beside `Local`, `Area`, `⇄ Forwarding`, and `🇮🇳 Explore`.
- **All-India Forwarding (`⇄ Forwarding`):** Resolve bags nationwide by 3-letter hub code (`vns`, `pry`), 6-digit PIN, district, tehsil, or SO with a **✉️ Mail (NSH/ICH) | 📦 Parcel (PH)** stream toggle and automatic Non-TD rules.
- **Read-Only All-India Explore (`🇮🇳 Explore`):** Browse any Indian district offline (~15–30 KB packs), combine 2+ districts with **⊞ Multi**, and save custom-named **★ Bundles** with 1-tap load, rename, and delete.
- **Pinned Delivery Office Cards, Voice & AI:** Searching an SO/HO/RMS pins its summary card with **👥 Staff** & **📂 Directory** shortcuts, alongside `en-IN` voice search/TTS, manual hub-scoped Gemini AI estimation (`ai-postal-search`), **List / Table** views, **⭐ Saved** filters, and Copy/CSV export.

### 📂 Directory, RMS & Office Staff, and Duplicate Audit

- **Cards & Summary Table:** Browse all addresses grouped by Delivery Office with collapsible village chips (_Show more / Show less_ on large offices) and universal category filters (`✓ Verified`, `📎 Ref`, `📮 Offices`, `⚡ Priority`, `Regular`, `⚠️ Unverified`).
- **BO / SO / HO / RMS Staff Contacts & Office Assignment:** Sorting Assistants & RMS MTS attach to a unified **RMS Office** (rotating seamlessly across NSH/ICH/PH branches), while Post Office staff attach to their BO/SO/HO; verified Delivery HO PMs and Delivery SO SPMs receive scoped **Office Admin** rights for their own office.
- **Priority & Verification:** 1-tap and bulk **⚡ Priority** ranking boosts and **✓ Verification** (including undo-verification) shared across all staff.
- **Cross-Office Duplicates Audit:** Automatically detects exact and phonetic duplicates across offices with Haversine distance cues, inline edits/deletions, and Admin `All Valid` / `Not Duplicate` reviews.

### 📝 Uploads, Community Approvals & Reference Viewer

- **Rows, Bulk Paste & Admin Excel Upload:** Add records manually, paste lists for a single office, or import `.xlsx`/`.xls` files with PIN-priority routing, rich confirmation previews (including "Separate Village" phonetic-duplicate override), non-blocking background saves with Retry/Restore, and a live 3-sheet sample template.
- **Community Approvals & Admin Undo:** Staff submissions go to a searchable, filterable Approvals queue. Admins can approve, reject, **Undo / Restore** approved Add/Edit/Delete changes, **Undo entire Upload Batches**, or **Re-open Rejected** requests while preserving full audit history.
- **In-App Offline Reference File Viewer:** Attach PDF, Excel, CSV, or image proof files to upload batches (with SHA-256 deduplication and shared reuse) and inspect them offline with **PDF.js** / **SheetJS**, pinch-to-zoom, batch address chips, and exact + phonetic Find & Highlight.

### 🎓 Learn & Quiz Mode

- **3D Spaced-Repetition Flashcards & Real Letter Mode:** 5-box Leitner deck with office/category scoping, **Smart Mix** (~25% neighboring-office traps), spoiler-free memory clues, and **Real Letter Mode** (4 realistic envelope skins with wrong PIN/BO traps).
- **Memory Tricks & Mini-Stories:** Shared Hindi / Hinglish SO mascots, chunked mini-stories, 1-line recall hooks, **Recall Test Mode**, and Superadmin AI generation (`generate-office-mnemonics`).
- **3 Postal Quiz Modes:** _Standard Sort_ (geographic-neighbor MCQs), _PIN Sniper_ (last 3 digits with optional Auto-Submit), and _Spot Intruder_, with optional Real Letter Mode, Rapid-Fire timer, and Hard Mode.
- **Mastery & Leaderboard:** Office-wise progress bars, Weak Spots drill, background cloud sync, and an opt-in Division Leaderboard.

### 🛡️ Security, Contributions, Plans & Superadmin Console

- **Auth & Device Security:** Email/password auth with show/hide eye toggles, 6-digit OTP **Forgot Password**, **Change Password**, Hardware **Passkeys**, single-device lock, and 48h offline session verification guard.
- **Employees, Contributions & Level Crests:** Colleagues directory & Top Contributors leaderboard with 7 tiered specialist badges, Level 1–10 crests (displayed automatically as user avatars when no profile photo is set), mobile privacy toggle, and a pinch-to-zoom `512×512` avatar cropper.
- **Plan & Daily Usage:** Shift-aligned usage telemetry, midnight IST refills, contribution bonus lookups, and an in-app Pro upgrade sheet with downloadable static UPI QR.
- **Material 3 Mobile Shell:** Raised center Search button with curved bottom-bar cutout, interactive 2-page GPU swipe navigation, swipe-left sidebar close, and contextual active-tab `↺ Reset` morphing.
- **Report & Suggest Hub:** Submit bug reports (with auto-compressed screenshots & diagnostics) or feature ideas and upvote colleagues' submissions.
- **Superadmin Console:** Live CMS & Direct Support channels, access/export toggles, user approvals/bulk actions & Hub/Cocoon assignment, **🗺️ Hubs & 🏢 RMS Manager** (Mail/Parcel hubs, areas, district mappings & `MERGE`/`SUPABASE_ONLY` pack modes), shift-based Usage Analytics & Quota Rules, Auth & Lockout Alerts, Visual Database Explorer, and Audit Logs.

---

## 🛠️ Tech Stack

- **Frontend:** Vanilla HTML5 (with `<template>` deferred views & modals), CSS3 (6 modular layers: `01`–`03` blocking + `03b`, `04`, `05` non-blocking, Light & OLED Dark themes), Vanilla ES6+ JavaScript (7 core `defer` boot modules + 7 lazy-loaded feature modules)
- **Backend & Static Packs:** Supabase (Auth, PostgreSQL + RLS + RPCs, Realtime, Storage, Deno Edge Functions) + static All-India district/forwarding JSON packs (`dakmitra-data` CDN cached in IndexedDB)
- **Client Libraries:** `@supabase/supabase-js@2` (dynamic boot load), `Fuse.js` (lazy typo fallback), `SheetJS (xlsx)` (lazy), `PDF.js (pdfjs-dist)` (lazy), `qrcode-generator` (lazy UPI QR)
- **Offline & Hosting:** Custom Service Worker (`sw.js` with persistent reference-file & vendor CDN caches + IndexedDB packs/quota vault), minified and deployed to GitHub Pages via `.github/workflows/static.yml`

---

## 📁 Project Structure

```text
dakmitra/
├── index.html                  # App shell, active views & deferred <template> views/modals
├── manifest.json               # PWA manifest (v1.5.0)
├── sw.js                       # Service Worker (shell + batch refs + vendor CDN caches)
├── assets/badges/              # Level 1–10 WebP crest assets (lv-1.webp → lv-10.webp)
├── css/                        # 01-base-layout → 03-views (blocking) + 03b, 04, 05 (deferred)
├── js/                         # Core boot (01–06 + 10-settings-boot) + lazy modules (07–09, 11–14)
├── Edge Functions/             # ai-postal-search, generate-office-mnemonics & superadmin-auth-ops
├── architecture.md             # Full architecture & backend contract
├── dakmitra_design.md          # Design tokens, z-index map & motion guide
└── PROJECT_MAP.md              # Quick-reference file & module map
```

---

## 🚀 Deployment

DakMitra requires no build step. Pushing to `main` triggers `.github/workflows/static.yml`, which automatically stamps `CACHE_NAME` in `sw.js` and `APP_BUILD_CODE` in `js/01-config.js`, then deploys directly to GitHub Pages.

For local formatting:

```bash
npx prettier --write .
```
