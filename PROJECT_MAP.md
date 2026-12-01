# DakMitra — Project Map (v1.1.0)

Offline-first, mobile-first Postal Directory PWA (Vanilla HTML/CSS/JS + Supabase + Fuse.js + SheetJS + PDF.js).

## Root Files

- `index.html` — App shell, all views, modals (including Duplicates Audit, Past Batches, Shared Reference Library, Reference Viewer, Forgot/Change Password, Changelog & Direct Support), deferred SDKs, and modular CSS/JS imports.
- `manifest.json` — PWA metadata (`v1.1.0`), icons, and standalone display config.
- `sw.js` — Service Worker (`CACHE_NAME` auto-stamped on deploy by `.github/workflows/static.yml`; cache-first production shell, network-first localhost, persistent `dakmitra-batch-refs-v1` & `dakmitra-vendor-cdn-v1` caches, and cached public Storage avatars).
- `architecture.md` — Full architecture, module contracts, backend tables/RPCs, and conventions.
- `dakmitra_design.md` — Design tokens, component specs, z-index map, and animation rules.

## Stylesheets (`css/` — Loaded in Exact Order)

- `css/01-base-layout.css` — Theme variables (Light & OLED Dark), reset, app bar, sidebar, bottom nav, scroll lock, keyboard-open & reduced-motion rules.
- `css/02-components.css` — Reusable primitives (`.dm-surface`, `.dm-btn`, forms, auto-clear inputs, autocomplete dropdowns, badges, toasts, modals, rich confirm summaries, skeletons, splash screen).
- `css/03-views.css` — View layouts (Search, AI cards, Delivery Office cards, Verified/Unverified tiers, Directory Cards/Table, Duplicates Audit, Reference Viewer, Past Batches, Staff modal, Priority/Verify modals, Employees Directory, Approvals, Upload/Bulk/Excel, Help & Direct Support, Changelog, Feedback Hub, Profile, Auth, Cropper, Lightbox).
- `css/04-learn.css` — Learn & Quiz styles (3D flip flashcards, swipe physics, 3 quiz modes, mastery analytics, division leaderboard).
- `css/05-superadmin.css` — Superadmin Console, CMS controls, announcement banner, user cards & bulk select bar, auth alerts, and visual database explorer.

## Scripts (`js/` — Loaded in Exact Order)

- `js/01-config.js` — `APP_VERSION` (`1.1.0`), `APP_BUILD_CODE` (`104`), `APP_CHANGELOG`, Supabase/Fuse deduplicated loaders, live `appConfig` (including `support_contact`), storage keys, and shared global state.
- `js/02-utils.js` — Lazy SheetJS (`XLSX`) loader, escaping, connectivity probe, frosted toasts, `setButtonState()`, rich confirm dialogs & shared diff/chip/skip-dups helpers, `postalPhoneticKey()`, priority/verified helpers, `batch-references` SHA-256 upload/dedup helpers, and pre-upload analyzer.
- `js/03-ui-shell.js` — Splash screen, theme sync, SW update check, offline Changelog modal, Help & Guide search/chips, sidebar/view switching, unified `Escape`/Android Back modal closer (`MODAL_CLOSE_HANDLERS`), keyboard manager, scroll lock, collapsible heroes, swipe/Enter nav, and global auto-clear input buttons.
- `js/04-data-sync.js` — `sync_meta`-gated background sync (with expired-session cache guards) for normalized `post_offices`, `delivery_offices`, `branch_office_staff`, and `duplicate_resolutions`, cached `Fuse` instances, 3-digit PIN suffix index, Realtime sync, and offline-to-online hydration.
- `js/05-auth-profile.js` — Sign in/up (Password & Passkey), 6-digit OTP Forgot Password, Change Password, offline-safe sign-out & memory cleanup, strict `device_id` enforcement, `reportAuthAlert()`, `pingUserLastSeen()`, Storage `avatars` upload/cleanup, pinch-to-zoom cropper (`512×512`), photo lightbox, Employees Directory, and public user profile modal.
- `js/06-search-ai.js` — 2-stage 5-pool phonetic/prefix/substring + lazy `Fuse.js` search engine, pinned Delivery Office cards (`👥 Staff (N)` + `📂 Directory`), active filter pills, history, voice search & Indian-accent TTS, manual online AI estimation, copy/CSV export.
- `js/07-directory-staff.js` — Office-grouped directory with Cards/Table toggle, full search & category filters (`Offices`, `Priority`, `Regular`, `Unverified`), floating action popover, BO/SO/HO (`branch_office_staff`) + parent `delivery_offices` staff CRUD modal, 1-tap & Bulk Priority/Verify (with undo-verification), Quick-Add/Quick-Delete modals, and Cross-Office Duplicates Audit modal.
- `js/08-records-upload.js` — In-place edit modal, single delete, audit history modal (with `upload_batches` details, reference pills & Admin Undo), Manual Rows, Bulk Same-Office & PIN-priority Admin Excel upload (with rich confirmation previews), Past Batches Manager, Shared Reference Library, and unified office autocomplete.
- `js/09-approvals-favs.js` — Saved favorites and server-side searchable/filterable community approvals (`search_edit_requests` RPC, Pending/Resolved tabs, voting, Admin Approve/Reject/Undo/Restore/Batch Undo/Re-open).
- `js/11-feedback.js` — Report & Suggest Feedback Hub (bugs, feature ideas, double-tap-safe upvotes, compressed screenshot attachments, admin triage & official responses).
- `js/12-learn-quiz.js` — Offline-first Leitner spaced-repetition flashcards with Smart Mix neighbor traps, 3-mode Quiz engine (Standard Sort, PIN Sniper, Spot Intruder), Mastery analytics, background cloud sync, and opt-in Division Leaderboard (excludes Unverified `-1` records).
- `js/13-superadmin.js` — Superadmin Console (access/export toggles, live CMS & support channels, user approvals/roles/device reset/bulk actions/directory visibility, Auth & Lockout Alerts, paginated visual DB explorer with Postgres array support & full exports, audit logs).
- `js/14-ref-viewer.js` — Offline-cached Reference File Viewer (`dakmitra-batch-refs-v1`) supporting PDF.js, SheetJS Excel/CSV, and Images with collapsible Batch Addresses strip (`get_batch_addresses`) and exact + phonetic Find & Highlight.
- `js/10-settings-boot.js` — Loaded last: Settings/preferences, cached reference files counter/clear, live `app_settings` CMS & Direct Support UI, cache clear, manual sync, admin/superadmin checks, full Excel export, recovery-safe 0ms instant boot & session sync.

## Supabase Backend, Storage & Edge Functions

- **Tables (18):** `post_offices`, `post_offices_history`, `delivery_offices`, `branch_office_staff`, `duplicate_resolutions`, `sync_meta`, `upload_batches`, `edit_requests`, `request_approvals`, `profiles`, `admins`, `superadmins`, `app_settings`, `auth_alerts`, `feedback_items`, `feedback_votes`, `user_learning_progress`, `superadmin_audit_logs`
- **Storage Buckets (3):** `avatars` (public, 2 MB), `batch-references` (private, 5 MB), `feedback-attachments` (private, 2 MB)
- **Edge Functions:**
  - `Edge Functions/ai-postal-search.txt` — Authenticated Gemini AI-estimated SO/HO routing for Mirzapur & Sonbhadra.
  - `Edge Functions/superadmin-auth-ops.txt` — Superadmin auth operations (approve & verify email, password reset, safe user deletion detaching all user FKs and cleaning Storage).