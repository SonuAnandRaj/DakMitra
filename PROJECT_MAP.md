# DakMitra — Project Map (v1.3.0)

Offline-first, mobile-first Postal Directory PWA (Vanilla HTML/CSS/JS + Supabase + Fuse.js + SheetJS + PDF.js).

## Root Files

- `index.html` — App shell, active views, `<template>`-deferred views & modals (including Address Info, Quota & Plan Upgrade, Duplicates Audit, Past Batches, Batch Summary, Shared Reference Library, Reference Viewer, Memory Trick Recall & Editor, Changelog & Direct Support), eagerly mounted auth/admin modals (Forgot/Change Password, Feedback Admin, Superadmin DB/User), and modular CSS/JS imports.
- `manifest.json` — PWA metadata (`v1.3.0`), icons, and standalone display config.
- `sw.js` — Service Worker (`CACHE_NAME` auto-stamped on deploy by `.github/workflows/static.yml`; cache-first production shell, network-first localhost, persistent `dakmitra-batch-refs-v1` & `dakmitra-vendor-cdn-v3` caches, and cached public Storage avatars).
- `architecture.md` — Full architecture, module contracts, backend tables/RPCs, and conventions.
- `dakmitra_design.md` — Design tokens, component specs, z-index map, and animation rules.

## Stylesheets (`css/` — Loaded in Exact Cascade Order)

- `css/01-base-layout.css` — Theme variables (Light & OLED Dark), reset, app bar, sidebar, bottom nav, scroll lock, keyboard-open & reduced-motion rules.
- `css/02-components.css` — Reusable primitives (`.dm-surface`, `.dm-btn`, forms, auto-clear inputs, autocomplete dropdowns, badges, toasts, modals, rich confirm summaries, skeletons, splash screen).
- `css/03-views.css` — First-paint view layouts (Search cards/table, Priority/Verify/Ref action buttons, verified seals, universal filter bar, Favorites, AI sparkle button, Auth).
- `css/03b-views-deferred.css` — Non-blocking deferred view & modal layouts (AI cards, Delivery Office cards, Directory Cards/Table, Duplicates Audit, Reference Viewer, Past Batches & Batch Summary, Staff modal, Priority/Verify modals, Employees Directory, Approvals, Upload/Bulk/Excel, Help & Direct Support, Changelog, Feedback Hub, Profile, Cropper, Lightbox).
- `css/04-learn.css` — Non-blocking Learn & Quiz styles (3D flip flashcards, swipe physics, 3 quiz modes, mastery analytics, division leaderboard).
- `css/05-superadmin.css` — Non-blocking Superadmin Console, CMS controls, announcement banner, user cards & bulk select bar, auth alerts, and visual database explorer.

## Scripts (`js/` — 7 Core `defer` Boot Scripts + 7 Lazy Feature Modules)

**Core Boot (`defer` in `index.html`, exact order):**

- `js/01-config.js` — `APP_VERSION` (`1.3.0`), `APP_BUILD_CODE` (`106`), `APP_CHANGELOG`, dynamic `ensureSupabaseReady()` / `ensureFuseReady()` / `ensureFeatureScript()` loaders, live `appConfig` (incl. `getUsagePlansConfig()`), `canAdminOffice()` helper, storage keys, and shared global state (incl. `cachedOfficeMnemonics`).
- `js/02-utils.js` — Lazy SheetJS (`XLSX`) loader, escaping, connectivity probe, frosted toasts, `setButtonState()`, rich confirm dialogs & shared diff/chip/skip-dups helpers, `postalPhoneticKey()`, universal filter helpers, priority/verified helpers, `batch-references` SHA-256 upload/dedup helpers, pre-upload analyzer, and the daily IST Usage/Quota engine (with IndexedDB `dakmitra_quota_vault` mirror, offline grace guard & contribution bonus lookups).
- `js/03-ui-shell.js` — Splash screen, theme sync, SW update check & 1-tap PWA update banner, offline Changelog modal, Help & Guide search/chips, `<template>` view/modal mounting (`ensureViewMounted` / `ensureModalMounted`), `registerLazyAction()` stubs, dynamic app-bar titles & Back button, swipe-left sidebar close, contextual top-bar Page Reset, non-blocking Background Job pill (`runBackgroundJob()` / `#bg-job-pill`), unified `Escape`/Android Back modal closer (`MODAL_CLOSE_HANDLERS`), keyboard manager, scroll lock, collapsible heroes, swipe/Enter nav, global auto-clear input buttons, and password visibility eye toggles.
- `js/04-data-sync.js` — `get_boot_state` + `sync_meta`-gated background sync (with expired-session cache guards) for normalized `post_offices` (incremental delta sync via `row_updated_at`, full rebuild on hard delete), `delivery_offices` (incl. `is_home_hub`), `branch_office_staff`, `duplicate_resolutions`, `office_mnemonics`, and `get_post_office_ref_index`, registered-staff lookup, cached `Fuse` instances, 3-digit PIN suffix index, Realtime sync (incl. live Office Admin updates), and offline-to-online hydration.
- `js/05-auth-profile.js` — Sign in/up (Password & Passkey) with cascading Designation → Office Type → Office (+ BO / Non-Delivery SO) assignment, 6-digit OTP Forgot Password, Change Password, offline-safe sign-out & memory cleanup, strict `device_id` enforcement, `reportAuthAlert()`, `pingUserLastSeen()`, Storage `avatars` upload/cleanup, pinch-to-zoom cropper (`512×512`), photo lightbox, Employees Directory, public user profile modal, and Usage & Plan UI (`#sidebar-usage-pill`, `#profile-usage-card`, `#quota-plan-modal-overlay`).
- `js/06-search-ai.js` — 2-stage 5-pool phonetic/prefix/substring + lazy `Fuse.js` search engine, universal filter bar (`⭐ Saved`, `✓ Verified`, `📎 Ref`, `Offices`, `Priority`, `Regular`, `Unverified`), pinned Delivery Office / Home Hub cards, Search reference-file buttons, active filter pills, history, voice search & Indian-accent TTS, manual online AI estimation, copy/CSV export.
- `js/10-settings-boot.js` — **Loaded last:** Settings/preferences, cached reference files counter/clear, live `app_settings` CMS & Direct Support UI, cache clear, manual sync, admin/superadmin checks, full Excel export, recovery-safe 0ms instant boot & session sync.

**Lazy-Loaded Feature Modules (`ensureFeatureScript()` on demand):**

- `js/07-directory-staff.js` — Office-grouped directory with Cards/Table toggle, full search & universal filters, floating action popover, BO/SO/HO (`branch_office_staff`) + parent `delivery_offices` + registered DakMitra staff modal, 1-tap & Bulk Priority/Verify (with undo-verification), Office-Admin-aware Quick-Add/Quick-Delete modals, and Cross-Office Duplicates Audit modal.
- `js/08-records-upload.js` — Office-Admin-aware in-place edit modal, single delete, audit history modal (with `upload_batches` details, reference pills & Admin Undo), Manual Rows, Bulk Same-Office & PIN-priority Admin Excel upload (with rich confirmation previews, `allow_phonetic_dup` "Separate Village" override & background jobs), Past Batches Manager, Batch Upload Summary modal, Shared Reference Library, and unified office autocomplete.
- `js/09-approvals-favs.js` — Saved favorites and server-side searchable/filterable community approvals (`search_edit_requests` RPC, Pending/Resolved tabs, `🏢 My Office` chip, voting, Global & Office Admin Approve/Reject, Admin Undo/Restore/Batch Undo/Re-open).
- `js/11-feedback.js` — Report & Suggest Feedback Hub (bugs, feature ideas, double-tap-safe upvotes, compressed screenshot attachments, admin triage & official responses).
- `js/12-learn-quiz.js` — Offline-first Leitner spaced-repetition flashcards with Smart Mix neighbor traps, spoiler-free memory clues, **Real Letter Mode** (4 envelope skins with wrong PIN/BO traps), **Memory Tricks & Mini-Stories** (Hindi/Hinglish SO mascots, Recall Test Mode, Quick-Recall modal & Superadmin AI/Manual Editor), 3-mode Quiz engine (Standard Sort, PIN Sniper with 3-digit Auto-Submit, Spot Intruder), GPU feedback FX, Mastery analytics, background cloud sync, and opt-in Division Leaderboard (excludes Unverified `-1` records).
- `js/13-superadmin.js` — Superadmin Console (access/export toggles, live CMS & support channels, user approvals/roles/Office Admin verification/device reset/bulk actions/directory visibility, Auth & Lockout Alerts, Usage Analytics / Quota Rules / Plan Grants, paginated visual DB explorer with Postgres array support & full exports, audit logs).
- `js/14-ref-viewer.js` — Offline-cached Reference File Viewer (`dakmitra-batch-refs-v1`) supporting PDF.js, SheetJS Excel/CSV, and Images with multi-file switcher, pinch-to-zoom/pan, collapsible Batch Addresses strip (`get_batch_addresses`), and exact + phonetic Find & Highlight.

## Supabase Backend, Storage & Edge Functions

- **Tables (22):** `post_offices`, `post_office_details`, `post_offices_history`, `delivery_offices`, `branch_office_staff`, `duplicate_resolutions`, `office_mnemonics`, `sync_meta`, `upload_batches`, `edit_requests`, `request_approvals`, `profiles`, `admins`, `superadmins`, `app_settings`, `auth_alerts`, `feedback_items`, `feedback_votes`, `user_learning_progress`, `user_plans`, `user_usage_daily`, `superadmin_audit_logs`
- **Storage Buckets (3):** `avatars` (public, 2 MB), `batch-references` (private, 5 MB), `feedback-attachments` (private, 2 MB)
- **Edge Functions:**
  - `Edge Functions/ai-postal-search.txt` — Authenticated Gemini AI-estimated SO/HO routing for Mirzapur & Sonbhadra (with server-side daily AI quota enforcement via `consume_server_quota`).
  - `Edge Functions/generate-office-mnemonics.txt` — Superadmin-only Gemini generator for Hindi/Hinglish SO mascots, chunked mini-stories, 1-line recall hooks, and spoiler-free flashcard clues.
  - `Edge Functions/superadmin-auth-ops.txt` — Superadmin auth operations (single & bulk approve + verify email, password reset, safe user deletion detaching all user FKs and cleaning Storage).
