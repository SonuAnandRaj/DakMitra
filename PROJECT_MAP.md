# DakMitra — Project Map (v1.0.7)

Offline-first, mobile-first Postal Directory PWA (Vanilla HTML/CSS/JS + Supabase + Fuse.js + SheetJS).

## Root Files

- `index.html` — App shell, all views, modals (including Changelog & Direct Support), deferred SDKs, and modular CSS/JS imports.
- `manifest.json` — PWA metadata, icons, and standalone display config.
- `sw.js` — Service Worker (`CACHE_NAME` auto-stamped on deploy by `.github/workflows/static.yml`; cache-first production shell, network-first localhost, and cached public Storage avatars).
- `architecture.md` — Full architecture, module contracts, backend tables/RPCs, and `localStorage` inventory.
- `dakmitra_design.md` — Design tokens, component specs, z-index map, and animation rules.

## Stylesheets (`css/` — Loaded in Exact Order)

- `css/01-base-layout.css` — Theme variables (Light & OLED Dark), reset, app bar, sidebar, bottom nav, scroll lock, keyboard-open & reduced-motion rules.
- `css/02-components.css` — Reusable primitives (`.dm-surface`, `.dm-btn`, forms, auto-clear inputs, autocomplete dropdowns, badges, toasts, modals, skeletons, splash screen).
- `css/03-views.css` — View layouts (Search, AI cards, Delivery Office cards, Verified/Unverified tiers, Directory Cards/Table, Staff modal, Priority/Verify modals, Employees Directory, Approvals, Upload/Bulk/Excel, Help & Direct Support, Changelog, Feedback Hub, Profile, Auth, Cropper, Lightbox).
- `css/04-learn.css` — Learn & Quiz styles (3D flip flashcards, swipe physics, 3 quiz modes, mastery analytics, division leaderboard).
- `css/05-superadmin.css` — Superadmin Console, CMS controls, announcement banner, user cards & bulk select bar, auth alerts, and visual database explorer.

## Scripts (`js/` — Loaded in Exact Order)

- `js/01-config.js` — `APP_VERSION` (`1.0.7`), `APP_BUILD_CODE`, `APP_CHANGELOG`, Supabase/Fuse deduplicated loaders, live `appConfig` (including `support_contact`), storage keys, and shared global state.
- `js/02-utils.js` — Lazy SheetJS (`XLSX`) loader, HTML/onclick escaping, connectivity probe, frosted toasts, `setButtonState()`, dialogs, `postalPhoneticKey()`, priority/verified helpers, `createUploadBatchRecord()`, and shared bulk address parser/preview.
- `js/03-ui-shell.js` — Splash screen, theme sync, SW update check, offline What's New Changelog modal, Help & Guide search/chips, sidebar/view switching, z-index-aware Android back-button stack, keyboard manager, scroll lock, collapsible heroes, swipe/Enter nav, and global auto-clear input buttons.
- `js/04-data-sync.js` — `sync_meta`-gated background sync for normalized `post_offices`, `delivery_offices`, and sparse `branch_office_staff`, cached `Fuse` instances, 3-digit PIN suffix index, Supabase Realtime sync (with background pause/cooldowns + Superadmin `auth_alerts` channel), and offline-to-online hydration.
- `js/05-auth-profile.js` — Sign in/up (Password & Passkey), offline-safe sign-out, strict `device_id` enforcement, `reportAuthAlert()`, `pingUserLastSeen()`, Supabase Storage `avatars` upload/cleanup, pinch-to-zoom cropper (`512×512`), photo lightbox, Employees Directory, and public user profile modal.
- `js/06-search-ai.js` — 2-stage phonetic/prefix/substring + lazy `Fuse.js` search engine, pinned Delivery Office cards, active filter pills, history, voice search (`onerror` safe) & Indian-accent TTS, manual online AI estimation, copy/CSV export.
- `js/07-directory-staff.js` — Office-grouped directory with Cards/Table toggle, full search & category filters (`Offices`, `Priority`, `Regular`, `Unverified`), floating action popover, BO/SO/HO (`branch_office_staff`) + parent `delivery_offices` staff CRUD modal, 1-tap & Bulk Priority/Verify, Quick-Add & Quick-Delete modals.
- `js/08-records-upload.js` — In-place edit modal, single delete, audit history modal (with `upload_batches` details & quota-safe cache), manual rows & bulk same-office upload (readonly auto-filled PINs), unified office autocomplete, case-insensitive chunked admin Excel upload.
- `js/09-approvals-favs.js` — Saved favorites (with verified/unverified badges) and server-side searchable/filterable community approvals (`search_edit_requests` RPC, Pending/Resolved tabs, voting, admin approve/reject).
- `js/11-feedback.js` — Report & Suggest Feedback Hub (bugs, feature ideas, double-tap-safe upvotes, compressed screenshot attachments, admin triage & official responses).
- `js/12-learn-quiz.js` — Offline-first Leitner spaced-repetition flashcards with Smart Mix neighbor traps, 3-mode Quiz engine (Standard Sort, PIN Sniper, Spot Intruder), Mastery analytics, background cloud sync, and opt-in Division Leaderboard (excludes Unverified `-1` records).
- `js/13-superadmin.js` — Superadmin Console (access/export toggles, live CMS & support channels, user approvals/roles/device reset/bulk actions/directory visibility, Auth & Lockout Alerts, paginated visual DB explorer with diffed edits & full exports, audit logs).
- `js/10-settings-boot.js` — Loaded last: Settings/preferences, live `app_settings` CMS & Direct Support UI, cache clear, manual sync, admin/superadmin checks, full Excel export (with offline fallback), 0ms instant boot & session sync.

## Supabase Backend, Storage & Edge Functions

- **Tables (17):** `post_offices`, `post_offices_history`, `delivery_offices`, `branch_office_staff`, `sync_meta`, `upload_batches`, `edit_requests`, `request_approvals`, `profiles`, `admins`, `superadmins`, `app_settings`, `auth_alerts`, `feedback_items`, `feedback_votes`, `user_learning_progress`, `superadmin_audit_logs`
- **Storage Buckets:** `avatars` (public, user-scoped `<uid>/`), `feedback-attachments` (private, signed URLs)
- **Edge Functions:**
  - `Edge Functions/ai-postal-search.ts` — Authenticated Gemini AI-estimated SO/HO routing for Mirzapur & Sonbhadra (server-side prompt assembly).
  - `Edge Functions/superadmin-auth-ops.ts` — Superadmin auth operations (approve & verify email, password reset, safe user deletion detaching all user FKs and cleaning Storage).
