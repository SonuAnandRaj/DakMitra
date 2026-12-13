# DakMitra — Architecture & AI Context Guide (v1.3.0)

> **Purpose of this document:** Provide any AI coding assistant or developer with a complete, accurate mental model of the **DakMitra** PWA so edits can be made safely without breaking global dependencies, CSS cascade order, offline caching, role permissions, or user/admin/superadmin workflows.

---

## 1. Project Overview

**DakMitra** is an offline-first Progressive Web App (PWA) built for India Post staff (primarily Mirzapur & Sonbhadra divisions, PIN `231xxx`) to search, manage, crowd-verify, audit, and study postal routing records (`Address`, `office_id` → `delivery_offices`, `priority`) and post office staff contacts (`BO`, `SO`, `HO`, `NSH`, and parent delivery offices).

- **Architecture Style:** Pure Vanilla HTML5, CSS3, and JavaScript (no local bundler or ES module imports). Deploys to GitHub Pages via `.github/workflows/static.yml` (which auto-stamps build/cache versions and minifies CSS/JS/`sw.js` with `esbuild`).
- **Execution Model:** 7 core boot `<script defer src="js/...">` files (`01`–`06` + `10`) plus 7 lazy-loaded feature modules (`07`–`09`, `11`–`14` via `ensureFeatureScript()` & `registerLazyAction()`), all sharing the global `window` scope so inline HTML handlers (`onclick="..."`, `oninput="..."`) work seamlessly. Non-initial views and modals are wrapped in `<template>` elements and mounted on demand (`ensureViewMounted()` / `ensureModalMounted()`).
- **Offline-First:** Boots synchronously in `0ms` from `localStorage` caches, hydrates Supabase + Realtime in the background via `get_boot_state` and `sync_meta` version checks, and uses a custom Service Worker (`sw.js`) with 3 cache buckets (app shell, offline reference files, and persistent vendor CDN scripts).

### External Dependencies (CDN)

| Library                   | Loading Strategy                                                   | Role                                                                           |
| :------------------------ | :----------------------------------------------------------------- | :----------------------------------------------------------------------------- |
| `@supabase/supabase-js@2` | Dynamic after 0ms local paint (`ensureSupabaseReady()`), SW-cached | Auth, PostgreSQL CRUD, RPCs, Realtime, Storage, Edge Functions, Passkeys       |
| `fuse.js@7.0.0`           | Lazy-loaded on search focus / Stage-2 typos (`ensureFuseReady()`)  | Typo fallback for client-side postal search                                    |
| `xlsx` (SheetJS)          | Lazy-loaded on demand (`ensureXLSXLoaded()`), persisted in SW      | Chunked Excel bulk upload, 3-sheet sample template, full DB export, Ref Viewer |
| `pdfjs-dist@3.11.174`     | Lazy-loaded on demand (`ensurePdfJsLoaded()`), persisted in SW     | In-app PDF rendering, text search & highlight overlay in Reference Viewer      |
| Google Fonts (`Inter`)    | Non-blocking `display=swap` (direct once cached in SW)             | UI typography                                                                  |

---

## 2. Directory & File Structure

```text
dakmitra/
├── index.html                  # App shell, active views, deferred <template> views/modals & 2 inline 0ms pre-paint scripts
├── manifest.json               # PWA manifest (v1.3.0)
├── sw.js                       # Service Worker (po-directory-* app shell + dakmitra-batch-refs-v1 + dakmitra-vendor-cdn-v3)
├── icon-192.png                # PWA icon (192x192)
├── icon-512.png                # PWA icon (512x512)
├── architecture.md             # This file
├── dakmitra_design.md          # Unified design tokens, z-index map & animation guide
├── PROJECT_MAP.md              # Quick-reference map of files, modules & backend objects
├── Edge Functions/
│   ├── ai-postal-search.txt          # Authenticated Gemini AI postal routing estimation
│   ├── generate-office-mnemonics.txt # Superadmin-only Gemini generator for Hindi/Hinglish SO memory tricks
│   └── superadmin-auth-ops.txt       # Superadmin auth ops (single & bulk approve/verify, password reset, safe delete)
├── css/
│   ├── 01-base-layout.css      # Design tokens, OLED dark theme, reset, app bar, sidebar, bottom nav, scroll-lock
│   ├── 02-components.css       # Unified .dm-* primitives, modals, rich confirm summaries, auto-clear inputs, toasts, autocomplete, skeletons, splash
│   ├── 03-views.css            # First-paint Search (cards/table, Priority/Verify/Ref actions, seals), universal filter bar, Favorites, AI button & Auth
│   ├── 03b-views-deferred.css  # Non-blocking deferred views & modals (AI cards, Directory, Duplicates Audit, Ref Viewer, Past Batches/Summary, Staff, Priority/Verify, Employees, Approvals, Upload, Help, Support, Changelog, Feedback, Profile, Cropper & Lightbox)
│   ├── 04-learn.css            # Non-blocking Learn & Quiz (3-way tabs, mastery ring, 3D flashcards, quiz modes, analytics, leaderboard)
│   └── 05-superadmin.css       # Non-blocking Superadmin Console, scrollable tab bar, announcement banner, user cards, bulk bar, auth alerts & DB explorer
└── js/
    ├── 01-config.js            # Version (1.3.0 / #106), APP_CHANGELOG, Supabase/Fuse loaders, live appConfig (incl. usage_plans_config), shared state (incl. cachedOfficeMnemonics)
    ├── 02-utils.js             # Escaping, Lie-Fi probe, ensureOnline(), toasts, button states, rich confirm dialogs, phonetic key, batch reference helpers & pre-upload analyzer
    ├── 03-ui-shell.js          # Splash, theme, SW updates & 1-tap update banner, Changelog modal, Help search, dynamic app bar, unified Escape/Back modal closer, keyboard & scroll-lock, collapsible heroes, swipe/Enter nav, auto-clear inputs & password eye toggles
    ├── 04-data-sync.js         # sync_meta-gated sync for post_offices, delivery_offices, branch_office_staff, duplicate_resolutions, office_mnemonics & ref index; Realtime sync & offline-to-online hydration
    ├── 05-auth-profile.js      # Sign in/up, 6-digit OTP Forgot Password, Change Password, strict device_id enforcement, Passkeys, Storage avatars (512x512), Cropper, Lightbox, Employees & User Profile modal
    ├── 06-search-ai.js         # 2-stage 5-pool phonetic + fuzzy search engine, pinned Delivery Office cards, filter pills, history, voice/TTS, AI fallback, copy/CSV
    ├── 07-directory-staff.js   # Directory Cards/Table (collapsible village chips), full search & category chips, floating bar, BO/SO/HO & delivery_offices staff CRUD, 1-tap & Bulk Priority/Verify, Quick-Add/Delete, Cross-Office Duplicates Audit
    ├── 08-records-upload.js    # Inline Edit modal, Delete, Record History audit & Admin Undo, Manual/Bulk/Excel upload, Past Batches Manager, Shared Reference Library & unified Office autocomplete
    ├── 09-approvals-favs.js    # Saved Favorites & server-side Approvals (Pending/Resolved, voting, Admin Undo/Restore/Batch Undo/Re-open, deep-linking)
    ├── 11-feedback.js          # Report & Suggest Hub (bugs, features, upvotes, compressed screenshots, diagnostics, admin triage)
    ├── 12-learn-quiz.js        # Leitner spaced-repetition flashcards with Smart Mix traps, Real Letter Mode, Memory Tricks & Mini-Stories (Recall & Editor modals), 3-mode Quiz engine, Mastery analytics, cloud sync & Division Leaderboard
    ├── 13-superadmin.js        # Superadmin Console (access/export controls, diffed CMS + support channels, user approvals/roles/bulk actions, Auth Alerts, paginated DB explorer with array support, audit logs)
    ├── 14-ref-viewer.js        # Offline-cached Reference File Viewer (PDF.js, SheetJS, Images, batch address chips, exact + phonetic Find & Highlight)
    └── 10-settings-boot.js     # LOADED LAST: Settings, live CMS & Direct Support UI, cache clear, admin/superadmin checks, full Excel export, 0ms boot & session sync
```

---

## 3. Critical Load Order & Invariants

### A. Inline Pre-Paint Scripts in `index.html` (DO NOT EXTERNALIZE)

1. **`<head>` Theme & System Bar Sync:** Reads `localStorage["app-theme"]`, sets `data-theme`, `colorScheme`, `backgroundColor`, and `<meta name="theme-color">` _before first paint_ to eliminate white flashes and Android notch color mismatch.
2. **Frame-0 Splash Vertical Lock:** Locks `#splash-content` vertical position in pixels using `visualViewport.height` to prevent layout jumps on Android full-screen/3-button nav bars, then enables `.theme-transitions-ready` after 2 animation frames.

### B. CSS Cascade Order

Stylesheets **must** preserve exact numerical cascade order: `01-base-layout.css` → `02-components.css` → `03-views.css` (blocking first-paint) → `03b-views-deferred.css` → `04-learn.css` → `05-superadmin.css` (non-blocking via `media="print" onload="this.onload = null; this.media = 'all'"`).

### C. JavaScript Load Order

Core boot scripts load with `defer` in dependency order: `01-config.js` → `02-utils.js` → `03-ui-shell.js` → `04-data-sync.js` → `05-auth-profile.js` → `06-search-ai.js` → **`10-settings-boot.js` (last)**. `10-settings-boot.js` runs `bootAppInstantly()` synchronously once core modules are defined. Feature modules (`07-directory-staff.js`, `08-records-upload.js`, `09-approvals-favs.js`, `11-feedback.js`, `12-learn-quiz.js`, `13-superadmin.js`, `14-ref-viewer.js`) are lazy-loaded on demand via `ensureFeatureScript()` and cross-module `registerLazyAction()` stubs in `js/03-ui-shell.js`.

---

## 4. Detailed Module Map

### `js/01-config.js` — Configuration, Live CMS Flags & Global State

- **Version:** `APP_VERSION` (`"1.3.0"`), `APP_BUILD_CODE` (`"106"`), `APP_CHANGELOG`.
- **Supabase & SDK Loaders:** `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `supabaseClient`, `initSupabaseClient()`, deduplicated `ensureSupabaseReady()`.
- **Live App Config (`appConfig`):** Synced with `app_settings` (`dakmitra_app_config`). Exposes `canExportCSV()`, `canCopyResults()`, `canExportExcel()`, `getCommunityVoteThreshold()`, and `getSupportContactConfig()`.
- **Shared State:** Normalized caches (`cachedPostOffices`, `cachedDeliveryOffices`, `deliveryOfficeByIdMap`, `deliveryOfficeByKeyMap`, `cachedBranchOfficeStaff`, `branchOfficeStaffByPoIdMap`, `cachedDuplicateResolutions`, `duplicateResolutionByKeyMap`, `cachedOfficeMnemonics`, `officeMnemonicByOfficeIdMap`), `approvalsCache`, and role flags.

### `js/02-utils.js` — Core Utilities, Phonetic Engine & Shared Helpers

- **Security & Storage:** `escapeHTML()`, `escapeForOnclick()`, `getSafeStorage()`, `clearAllCachedRecordHistories()`.
- **Network & Guards:** `checkActualInternet()`, `isNetworkError()`, `showOfflineToast()`, `ensureOnline()`.
- **Feedback & Rich Dialogs:** `showToast()`, `setButtonState()`, `showCustomConfirm()` (with `danger` / `primary` / `priority` / `verify` tones and rich summary bodies), `renderConfirmDiffLine()`, `buildConfirmAddressChipsSection()`, `wireConfirmSkipDupsToggle()`, `confirmBulkSameOfficeUpload()`.
- **Postal & Batch Helpers:** `postalPhoneticKey()`, `detectOfficeType()`, `isSelfParentOfficeRow()`, `stripPostalSuffixes()`, `isUnverifiedRecord()`, `getEffectivePriority()`, `getVerifiedBadgeHTML()`, `analyzeUploadEntries()`, and `batch-references` Storage/SHA-256 deduplication helpers.
- **Usage & Quota Engine:** Daily IST quota & telemetry engine (`dmUsageState`, IndexedDB `dakmitra_quota_vault` mirror), `trackAndCheckQuota()`, `trackUsageMetric()`, `setActiveUsageArea()`, `flushUsageToServer()`, `requestServerQuota()`, `getQuotaSnapshot()`, live role exemptions, contribution bonus lookups, and offline grace/clock-tamper guards.

### `js/03-ui-shell.js` — App Shell, Navigation & Native-Feel UX

- **Splash, Theme, Changelog & Help:** `showSplashScreen()`, `hideSplashScreen()`, `initAppVersion()`, `checkForAppUpdate()`, 1-tap PWA update banner (`showAppUpdatePrompt()`), `openChangelogModal()`, `filterHelpGuide()`, `applyTheme()`, SW registration (`./sw.js`).
- **Unified Back & Escape Controller (`initPwaBackNavigation`):** Shares `MODAL_CLOSE_HANDLERS` across `Escape` and `popstate` so every modal runs its proper cleanup (revoking Object URLs, destroying `pdfDoc`, clearing recovery sessions). Intercepts modals → floating popover → sidebar → Learn quiz/sub-tab → previous view → root exit guard.
- **Native UX Controllers:** Dynamic app bar (`updateAppBarHeader()` / `handleTopBarBack()`), `initGlobalKeyboardHandler()`, `initGlobalOverlayScrollLock()`, `createCollapsibleHero()`, `initSwipeNavigation()`, `initSidebarDragOpen()` (incl. swipe-left close), `initSmartEnterNavigation()`, `initGlobalInputClearButtons()` (with `window.syncInputClearButton`), `initGlobalPasswordToggles()`, contextual top-bar Page Reset, and non-blocking Background Job pill (`runBackgroundJob()` / `#bg-job-pill` with Retry & Restore).

### `js/04-data-sync.js` — Normalized Data Store, Indexing & Realtime Sync

- **Normalized Caches:** `delivery_offices` (parent HO/SO/NSH/ICH + `is_home_hub` + PIN + staff), `branch_office_staff` (sparse BO/SO/HO contacts), `post_office_details` (sparse beat descriptions & custom Google Maps pins), `duplicate_resolutions`, `office_mnemonics` (shared Hindi/Hinglish memory tricks synced via `sync_meta`), compact `upload_batches` reference-file index (`get_post_office_ref_index`, warmed in idle slices), and slim `post_offices` rows hydrated in memory with `Office`/`Pin`.
- **Boot & Session Protection:** Single-RPC `fetchBootState()` (`get_boot_state`) + `hasActiveSupabaseSession()` guard + `resolveProfileOfficeNames()` helper.
- **Sync & Indexes:** `sync_meta`-gated `fetchFromServerBackground()` (using `row_updated_at` incremental delta sync for `post_offices`, with full-rebuild fallback when `post_offices_hard_delete` bumps), `buildPinSuffixIndex()`, `parseSmartSearchQuery()`, cached `Fuse` pool, `searchIndexMap` warmed in background chunks, and registered-staff matching for Office Staff cards.
- **Realtime & Reconnect:** Subscribes to `post_offices`, `delivery_offices`, `branch_office_staff`, `duplicate_resolutions`, `edit_requests`, `request_approvals`, `feedback_items`, `feedback_votes`, `app_settings`, `admins`, `profiles` (live-syncing Office Assignment & Office Admin status), and Superadmin `auth_alerts`.

### `js/05-auth-profile.js` — Auth, Password Recovery, Office Assignment, Avatars, Employees & Contributions

- **Auth & Password Flows:** `handleAuth()` (with `check_login_account_exists` differentiation), cascading Designation → Office Type → Office (+ BO / Non-Delivery SO) picker (`get_signup_offices` / `get_signup_branch_offices`), 6-digit OTP `Forgot Password` modal, logged-in `Change Password` modal, `signInWithDevice()` (Passkey), strict `device_id` enforcement, `reportAuthAlert()`, `pingUserLastSeen()`, `clearSessionCachesAndState()`.
- **Profile, Media Studios, Employees, Contributions & Usage UI:** `renderUserProfileUI()`, `saveProfileDetails()` (with Office Admin safe-pause warning on office/designation edits), Storage `avatars` (`512×512` WebP/JPEG), pinch-to-zoom Cropper with live dual preview, swipe-down Lightbox, `renderMembersDirectory()`, `openUserProfileModal()`, Contributions, Levels, Badges & Top Contributors leaderboard (`get_user_contributions` / `get_contributors_leaderboard`), and Usage & Plan UI (`renderUsagePlanUI()`, `#sidebar-usage-pill`, `#profile-usage-card`, `#quota-plan-modal-overlay` with UPI payment links & live unlock refresh).

### `js/06-search-ai.js` — 5-Pool Search Engine, Delivery Office Cards, Voice & AI

- **Search Engine:** `runPostalSearchEngine()` + `runFastTextSearch()` (5-pool ranking + lazy `Fuse.js` typo fallback + smart highlight ranges) + universal filter bar (`⭐ Saved`, `✓ Verified`, `📎 Ref` AND-qualifier, `Offices`, `Priority`, `Regular`, `Unverified`).
- **UI & AI:** Pinned Delivery Office / Home Hub cards (`👥 Staff (N)` + `📂 Directory`), Search card/table reference file buttons (`openSearchRecordReference`), `List | Table` switch, active filter pills, smart history commit, voice/TTS, manual Gemini AI fallback (`ai-postal-search`), Copy/CSV export.

### `js/07-directory-staff.js` — Directory, Floating Bar, Staff CRUD, Quick Modals & Duplicates Audit

- **Directory:** Cards/Table view, full search + Voice + category chips (`Offices`, `Priority`, `Regular`, `Unverified`), floating action popover (`pushPwaNavStep("popover")`).
- **Staff & Bulk Modals:** `showParentOfficeDetailsModal()` (`delivery_offices`), `showOfficeDetailsModal()` (`branch_office_staff`), 1-tap & Bulk Priority/Verify (with Show All undo-verification), Quick-Add & Quick-Delete (sharing `matchesCategoryFilterSet()` and `syncModalCategoryChipsUI()`).
- **Cross-Office Duplicates Audit:** Detects exact & phonetic duplicates across offices with Haversine distance cues, inline Edit/Verify/Priority/Delete, and Admin `All Valid` / `Not Duplicate` / `Undo Review` (`resolve_cross_office_duplicate` / `unresolve_cross_office_duplicate`).

### `js/08-records-upload.js` — CRUD, History, Admin Undo, Upload & Past Batches

- **Records & History:** `updateRecord()` / `saveInlineEditRecord()`, `deleteRecord()`, `viewHistory()` (with batch metadata, clickable reference file pills, and Admin `Undo` / `Restore` / `Undo Batch` via `admin_undo_history_entry`).
- **Uploads:** Manual Rows, Bulk Same-Office, and Admin Excel Bulk Upload (PIN-priority resolution, 3-sheet live template, optional batch description & reference file attachment, rich confirmation previews with skip-duplicates & `allow_phonetic_dup` "Separate Village" override, running via `runBackgroundJob()`).
- **Past Batches & Shared Reference Library:** `openPastBatchesModal()` and `openSharedRefLibraryModal()` for multi-batch reference linking and orphan Storage cleanup.

### `js/09-approvals-favs.js` — Favorites & Server-Side Approvals

- **Favorites:** `toggleFavorite()`, `renderFavorites()` with verified/unverified badges.
- **Approvals:** `search_edit_requests` RPC with full filters, Pending/Resolved tabs (including `Reverted` chip), voting, Admin `Approve` / `Reject` / `Undo` (`admin_undo_edit_request`) / `Undo Batch` (`admin_undo_upload_batch`) / `Re-open Rejected` (`admin_reopen_rejected_request`).

### `js/11-feedback.js` — Report & Suggest Hub

- Community board (`search_feedback_items`), double-tap-safe upvotes, draft auto-save, client-side screenshot compression (`feedback-attachments`), diagnostics, and Admin triage (`admin_update_feedback`).

### `js/12-learn-quiz.js` — Spaced-Repetition Learn, Quiz & Mastery

- 5-box Leitner flashcards with Smart Mix neighbor traps, spoiler-free memory clues, **Real Letter Mode** (4 realistic envelope skins with wrong PIN/BO traps & Balanced/Traps-Only mix), **Memory Tricks & Mini-Stories** (Hindi/Hinglish SO mascots, chunked scenes, Recall Test Mode, Quick-Recall modal, and Superadmin AI/Manual Editor via `generate-office-mnemonics`), 3-mode Quiz engine (Standard Sort, PIN Sniper with 3-digit Auto-Submit, Spot Intruder), GPU feedback FX, Mastery analytics, background cloud sync (`user_learning_progress`), and opt-in Division Leaderboard (excludes Unverified `-1` records).

### `js/13-superadmin.js` — Superadmin Console

- Access/export toggles, diffed CMS + support channels, user approvals/roles/device reset/bulk actions/directory visibility (`superadmin-auth-ops` & `superadmin_bulk_user_action`), Auth & Lockout Alerts, Usage Analytics / live `usage_plans_config` rules / per-user Plan Grant & Quota Reset (`superadmin_get_usage_analytics`, `superadmin_set_user_plan`, `superadmin_reset_user_usage`), paginated Visual DB Explorer (with Postgres array literal formatting), and Audit Logs.

### `js/14-ref-viewer.js` — Offline-Cached Reference File Viewer

- Cache-first `dakmitra-batch-refs-v1` Storage viewer for PDFs (`pdf.js`), Excel/CSV (`xlsx`), and Images with multi-file switcher, pinch-to-zoom/pan gestures, collapsible Batch Addresses strip (`get_batch_addresses` RPC), and exact + phonetic Find & Highlight.

### `js/10-settings-boot.js` — Settings, Live CMS Enforcement & 0ms Boot (Loaded Last)

- Preferences, live `app_settings` CMS & Direct Support UI, cached reference files counter/clear, full DB Excel export, `bootAppInstantly()` (recovery-link safe), and `checkUserSession()`.

---

## 5. Backend Contract (Supabase)

### Database Tables (22)

| Table                    | Purpose & Key Columns                                                                                                                                                                                                                                                                                                                                                 |
| :----------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `post_offices`           | Master directory (`id`, `Address`, `office_id`, `priority` [`-1`/`0`/`1`], `is_deleted`, `user_id`, `last_modified_by`, `last_approved_by`, `upload_method`, `batch_id`, `inserted_at`, `address_updated_at`, `row_updated_at`)                                                                                                                                       |
| `post_office_details`    | Sparse per-address beat notes & custom Google Maps links (`post_office_id`, `description`, `maps_url`, `updated_by`, `updated_at`)                                                                                                                                                                                                                                    |
| `post_offices_history`   | Audit log (`id`, `post_office_id`, `action`, `old_data`, `new_data`, `changed_by`, `approved_by`, `changed_at`, `reverted_at`, `reverted_by`, `revert_reason`)                                                                                                                                                                                                        |
| `delivery_offices`       | Parent Delivery Office & Home Hub (`HO`/`SO`/`NSH`/`ICH`) directory & staff (`id`, `office_name`, `office_key`, `office_type`, `pin`, `is_home_hub`, `pm_*`, `spm_*`, `pa_list`, `mts_list`)                                                                                                                                                                          |
| `branch_office_staff`    | Sparse `BO`/`SO`/`HO` staff contacts (`post_office_id`, `office_type`, `bpm_*`, `abpm_*`, `spm_*`, `pm_*`, `pa_list`, `mts_list`)                                                                                                                                                                                                                                     |
| `duplicate_resolutions`  | Admin-reviewed cross-office duplicate groups (`match_key`, `match_type`, `status`, `resolved_office_ids` [`smallint[]`], `note`, `reviewed_by`, `reviewed_at`)                                                                                                                                                                                                        |
| `office_mnemonics`       | Shared Hindi & Hinglish memory tricks per Delivery Office (`office_id`, `mascot_hi`, `mascot_rom`, `border_trap_hi`, `border_trap_rom`, `stories` [`jsonb`], `item_hooks` [`jsonb`], `updated_by`, `updated_at`)                                                                                                                                                      |
| `sync_meta`              | Per-table sync version counters (`table_name`, `version`, `updated_at`)                                                                                                                                                                                                                                                                                               |
| `upload_batches`         | Bulk/quick-add/Excel batch metadata & shared reference files (`id`, `upload_type`, `description`, `file_name`, `target_office`, `row_count`, `reverted_*`, `reference_path/name/mime/size/sha256`)                                                                                                                                                                    |
| `edit_requests`          | Community queue (`id`, `post_office_id`, `action_type`, `original_data`, `proposed_data`, `status`, `requested_by`, `last_approved_by`, `reverted_at`, `reverted_by`, `revert_reason`)                                                                                                                                                                                |
| `request_approvals`      | Votes per request (`request_id`, `approved_by`, `is_admin`, `approved_at`)                                                                                                                                                                                                                                                                                            |
| `profiles`               | User profile, office assignment, Office Admin flag, privacy, approval, directory visibility, last seen & device lock (`id`, `name`, `employee_id`, `mobile`, `designation`, `office_type`, `office_id`, `branch_office_id`, `office_admin_verified`, `avatar_url`, `show_mobile`, `hide_in_directory`, `last_seen_at`, `device_id`, `approval_status`, `status_note`) |
| `admins`                 | Admin allowlist (`id`, `email`)                                                                                                                                                                                                                                                                                                                                       |
| `superadmins`            | Superadmin allowlist (`id`, `email`)                                                                                                                                                                                                                                                                                                                                  |
| `app_settings`           | Key-value live CMS, support contact & access controls (`key`, `value`)                                                                                                                                                                                                                                                                                                |
| `auth_alerts`            | Auth & device-lock failure alerts (`id`, `event_type`, `user_id`, `email`, `error_message`, `source`, `device_meta`, `attempt_count`, `is_resolved`, `last_seen_at`)                                                                                                                                                                                                  |
| `feedback_items`         | Bug reports & feature ideas (`id`, `user_id`, `type`, `category`, `severity`, `title`, `description`, `status`, `attachment_path`, `device_meta`, `admin_response`, `reviewed_by`, `resolved_in_version`)                                                                                                                                                             |
| `feedback_votes`         | Upvotes / "Me Too" votes (`feedback_id`, `user_id`)                                                                                                                                                                                                                                                                                                                   |
| `user_learning_progress` | Cloud-synced Leitner state & leaderboard aggregates (`user_id`, `progress_json`, `mastered_count`, `streak_days`, `accuracy_pct`, `xp`, `leaderboard_opt_in`)                                                                                                                                                                                                         |
| `user_plans`             | Per-user subscription tier & overrides (`user_id`, `plan_code` [`free`/`pro`/`unlimited`], `starts_at`, `expires_at`, `custom_limits`, `payment_ref`, `granted_by`, `updated_at`)                                                                                                                                                                                     |
| `user_usage_daily`       | Per-user daily IST usage & egress telemetry (`user_id`, `usage_date`, `search_lookups`, `directory_lookups`, `learn_actions`, `ai_calls`, `ref_downloads`, `server_reads`, `db_writes`, `active_seconds`, `area_seconds`, `est_egress_kb`, `updated_at`)                                                                                                              |
| `superadmin_audit_logs`  | Immutable Superadmin action trail (`actor_id`, `action`, `target_table`, `target_id`, `old_data`, `new_data`, `created_at`)                                                                                                                                                                                                                                           |

### Storage Buckets (3)

- **`avatars` (Public, 2 MB):** `<user_id>/avatar_<ts>.jpg` (cached offline by `sw.js`).
- **`batch-references` (Private, 5 MB):** PDF, Excel, CSV, JPG/PNG/WebP batch proof files (cached offline in `dakmitra-batch-refs-v1` on first open).
- **`feedback-attachments` (Private, 2 MB):** Compressed feedback screenshots loaded via 1-hour signed URLs.

---

## 6. Rules & Conventions for AI Assistants Making Edits

1. **Maintain Global Scope:** Do **not** add `type="module"` or `import`/`export` syntax.
2. **Preserve Script & CSS Ordering:** Keep `css/01` → `02` → `03` → `03b` → `04` → `05` in cascade order, keep `js/10-settings-boot.js` loaded **last** among `defer` boot scripts in `index.html`, and register any new lazy cross-module entry points in `registerLazyAction()` (`js/03-ui-shell.js`).
3. **Always Sanitize Dynamic HTML:** Use `escapeHTML(val)` for HTML/attributes and `escapeForOnclick(val)` inside single-quoted inline handlers.
4. **Guard All Network Mutations:** Call `if (!(await ensureOnline("..."))) return;` before any write/sync/RPC.
5. **Keep Caches Clean on Sign-Out:** Clear any new user-specific `localStorage` or in-memory cache inside `clearSessionCachesAndState()` (`05-auth-profile.js`) and `clearAppCache()` (`10-settings-boot.js`).
6. **Register New Modals in `MODAL_CLOSE_HANDLERS`:** Any new dismissible `.modal-overlay` with custom cleanup must be added to `MODAL_CLOSE_HANDLERS` in `js/03-ui-shell.js`.
7. **Service Worker Cache Busting:** Add any new local files to `LOCAL_ASSETS` in `sw.js` and bump `CACHE_NAME` (auto-stamped on GitHub Pages deploy; `dakmitra-batch-refs-v1` and `dakmitra-vendor-cdn-v3` persist across deploys).
