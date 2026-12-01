# 📬 DakMitra — Offline-First Postal Directory PWA (v1.1.0)

**DakMitra** is a fast, mobile-first, offline-capable Progressive Web Application (PWA) built for India Post staff (Mirzapur & Sonbhadra divisions, PIN `231xxx`) to search, crowd-verify, audit, manage, and practice postal routing records and post office staff contacts.

Built with **pure Vanilla HTML5, CSS3, and JavaScript** (zero build step) and backed by **Supabase**, DakMitra boots in `0ms` from local cache and syncs seamlessly in the background.

---

## ✨ Key Features

### 🔍 Search, Voice & AI Lookup
- **5-Pool Phonetic & Fuzzy Search:** Handles Hindi/English spelling variations (e.g., *Kala / Kalan*, *Gaon / Gawn*), typos via lazy `Fuse.js` fallback, and 3-digit PIN suffix shortcuts (e.g., `501` or `Nauha 501`).
- **Pinned Delivery Office Cards:** Searching a Sub Office or Head Office pins its summary card at the top with quick **👥 Staff** and **📂 Directory** shortcuts.
- **Voice Search & Indian-Accent TTS:** Hands-free `en-IN` voice search with spoken routing results.
- **Manual Online AI Estimation:** Optional Gemini AI fallback (`ai-postal-search` Edge Function) for localities not yet in the local database.
- **Flexible Views & Export:** Switch between **List** and **Table** views, save personal **⭐ Favorites**, and copy or export results to CSV.

### 📂 Directory, Office Staff & Duplicate Audit
- **Cards & Summary Table:** Browse all addresses grouped by Delivery Office with universal category filters (`📮 Offices`, `⚡ Priority`, `Regular`, `⚠️ Unverified`).
- **BO / SO / HO Staff Contacts:** View, add, and update BPM, ABPM, SPM, PM, PA, and MTS contacts with 1-tap calling.
- **Priority & Verification:** 1-tap and bulk **⚡ Priority** ranking boosts and **✓ Verification** (including undo-verification) shared across all staff.
- **Cross-Office Duplicates Audit:** Automatically detects exact and phonetic duplicates across offices with Haversine distance cues, inline edits/deletions, and Admin `All Valid` / `Not Duplicate` reviews.

### 📝 Uploads, Community Approvals & Reference Viewer
- **Rows, Bulk Paste & Admin Excel Upload:** Add records manually, paste lists for a single office, or import `.xlsx`/`.xls` files with PIN-priority routing, rich confirmation previews, and a live 3-sheet sample template.
- **Community Approvals & Admin Undo:** Staff submissions go to a searchable, filterable Approvals queue. Admins can approve, reject, **Undo / Restore** approved Add/Edit/Delete changes, **Undo entire Upload Batches**, or **Re-open Rejected** requests while preserving full audit history.
- **In-App Offline Reference File Viewer:** Attach PDF, Excel, CSV, or image proof files to upload batches (with SHA-256 deduplication and shared reuse) and inspect them offline with **PDF.js** / **SheetJS**, batch address chips, and exact + phonetic Find & Highlight.

### 🎓 Learn & Quiz Mode
- **3D Spaced-Repetition Flashcards:** 5-box Leitner deck with office/category scoping and **Smart Mix** (~25% neighboring-office traps).
- **3 Postal Quiz Modes:** *Standard Sort* (geographic-neighbor MCQs), *PIN Sniper* (last 3 digits), and *Spot Intruder*, with optional Rapid-Fire timer and Hard Mode.
- **Mastery & Leaderboard:** Office-wise progress bars, Weak Spots drill, background cloud sync, and an opt-in Division Leaderboard.

### 🛡️ Security, Feedback & Superadmin Console
- **Auth & Device Security:** Email/password auth, 6-digit OTP **Forgot Password**, **Change Password**, Hardware **Passkeys**, and single-device lock enforcement.
- **Employees & Profile:** Colleagues directory with public contribution stats, mobile privacy toggle, and a pinch-to-zoom `512×512` avatar cropper.
- **Report & Suggest Hub:** Submit bug reports (with auto-compressed screenshots & diagnostics) or feature ideas and upvote colleagues' submissions.
- **Superadmin Console:** Live CMS & Direct Support channels, access/export toggles, user approvals & bulk actions, Auth & Lockout Alerts, paginated Visual Database Explorer, and Audit Logs.

---

## 🛠️ Tech Stack

- **Frontend:** Vanilla HTML5, CSS3 (5 modular layers, Light & OLED Dark themes), Vanilla ES6+ JavaScript (14 ordered `defer` modules)
- **Backend:** Supabase (Auth, PostgreSQL + RLS + RPCs, Realtime, Storage, Deno Edge Functions)
- **Client Libraries:** `@supabase/supabase-js@2`, `Fuse.js`, `SheetJS (xlsx)`, `PDF.js (pdfjs-dist)`
- **Offline & Hosting:** Custom Service Worker (`sw.js` with persistent reference-file & vendor CDN caches), deployed to GitHub Pages via `.github/workflows/static.yml`

---

## 📁 Project Structure

```text
dakmitra/
├── index.html                  # App shell, views & modals
├── manifest.json               # PWA manifest
├── sw.js                       # Service Worker (shell + batch refs + vendor CDN caches)
├── css/                        # 01-base-layout → 05-superadmin
├── js/                         # 01-config → 14-ref-viewer → 10-settings-boot (loaded last)
├── Edge Functions/             # ai-postal-search & superadmin-auth-ops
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