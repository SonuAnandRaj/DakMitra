# DakMitra — Architecture & AI Context Guide (v1.5.0)

> **Purpose of this document:** Provide any AI coding assistant or developer with a complete, accurate mental model of the **DakMitra** PWA so edits can be made safely without breaking global dependencies, CSS cascade order, offline caching, multi-hub cocoons, role permissions, or user/admin/superadmin workflows.

---

## 1. Project Overview

**DakMitra** is an offline-first Progressive Web App (PWA) built for India Post staff (multi-hub Sorting & Post Office cocoons nationwide, with All-India Forwarding and Read-Only District Explore) to search, manage, crowd-verify, audit, and study postal routing records (`Address`, `office_id` → `delivery_offices`, `priority`, `district_code`) and post office / RMS staff contacts (`BO`, `SO`, `HO`, `RMS`, and sorting hubs `NSH`, `ICH`, `L1_PH`, `L2_PH`).

- **Architecture Style:** Pure Vanilla HTML5, CSS3, and JavaScript (no local bundler or ES module imports). Deploys to GitHub Pages via `.github/workflows/static.yml` (which auto-stamps build/cache versions and minifies CSS/JS/`sw.js` with `esbuild`).
- **Execution Model:** 7 core boot `<script defer src="js/...">` files (`01`–`06` + `10`) plus 7 lazy-loaded feature modules (`07`–`09`, `11`–`14` via `ensureFeatureScript()` & `registerLazyAction()`), all sharing the global `window` scope so inline HTML handlers (`onclick="..."`, `oninput="..."`) work seamlessly. Non-initial views and modals are wrapped in `<template>` elements and mounted on demand (`ensureViewMounted()` / `ensureModalMounted()`).
- **Offline-First & Hybrid Packs:** Boots synchronously in `0ms` from `dakmitra_boot_snapshot` + `localStorage` caches, hydrates Supabase + Realtime in the background via `get_boot_state` and district-scoped `sync_meta` (`d:<dc>:<table>`), caches All-India static district/forwarding JSON packs (`dakmitra-data`) in IndexedDB (hybrid `MERGE` / `SUPABASE_ONLY` cocoon merge), and uses a custom Service Worker (`sw.js`) with 3 cache buckets (app shell + crests, offline reference files, and persistent vendor CDN scripts).

### External Dependencies (CDN)

| Library                    | Loading Strategy                                                   | Role                                                                             |
| :------------------------- | :----------------------------------------------------------------- | :------------------------------------------------------------------------------- |
| `@supabase/supabase-js@2`  | Dynamic after 0ms local paint (`ensureSupabaseReady()`), SW-cached | Auth, PostgreSQL CRUD, RPCs, Realtime, Storage, Edge Functions, Passkeys         |
| `fuse.js@7.0.0`            | Lazy-loaded on search focus / Stage-2 typos (`ensureFuseReady()`)  | Typo fallback for client-side postal search                                      |
| `xlsx` (SheetJS)           | Lazy-loaded on demand (`ensureXLSXLoaded()`), persisted in SW      | Chunked Excel bulk upload, 3-sheet sample template, full DB export, Ref Viewer   |
| `pdfjs-dist@3.11.174`      | Lazy-loaded on demand (`ensurePdfJsLoaded()`), persisted in SW     | In-app PDF rendering, text search & highlight overlay in Reference Viewer        |
| `qrcode-generator@1.4.4`   | Lazy-loaded on demand (`ensureUpiQrLibLoaded()`)                   | In-app static P2P-safe UPI QR generation & PNG download in Quota/Upgrade sheet   |
| `dakmitra-data` JSON Packs | On-demand fetch cached in IndexedDB (`dmCacheGet`/`dmCacheSet`)    | `india_meta.json`, `forwarding_index.json`, and per-district `packs/d_<dc>.json` |
| Google Fonts (`Inter`)     | Non-blocking `display=swap` (direct once cached in SW)             | UI typography                                                                    |

---

## 2. Directory & File Structure

```text
dakmitra/
├── index.html                  # App shell, active views, deferred <template> views/modals & 3 inline 0ms pre-paint scripts
├── manifest.json               # PWA manifest (v1.5.0)
├── sw.js                       # Service Worker (po-directory-* app shell + crests, dakmitra-batch-refs-v1, dakmitra-vendor-cdn-v3)
├── icon-192.png                # PWA maskable icon (192x192)
├── icon-512.png                # PWA maskable icon (512x512)
├── splash-round.png            # Splash logo badge (512x512)
├── assets/badges/              # Level 1–10 WebP contributor crests (lv-1.webp → lv-10.webp)
├── architecture.md             # This file
├── dakmitra_design.md          # Unified design tokens, z-index map & animation guide
├── PROJECT_MAP.md              # Quick-reference map of files, modules & backend objects
├── Edge Functions/
│   ├── ai-postal-search.txt          # Authenticated hub-scoped Gemini AI postal routing estimation
│   ├── generate-office-mnemonics.txt # Superadmin-only Gemini generator for Hindi/Hinglish SO memory tricks
│   └── superadmin-auth-ops.txt       # Superadmin auth ops (single & bulk approve/verify, password reset, safe delete)
├── css/
│   ├── 01-base-layout.css      # Design tokens, OLED dark theme, reset, app bar, sidebar, M3 bottom nav & cutout, scroll-lock
│   ├── 02-components.css       # Unified .dm-* primitives, modals, rich confirm summaries, auto-clear inputs, password toggles, toasts, autocomplete, skeletons, splash
│   ├── 03-views.css            # First-paint Search (cards/table, Priority/Verify/Ref actions, seals), universal filter bar, Duty Orientation, Scope bar & district pills, Forwarding toggle/cards, Explore multi-district/bundles, Favorites, AI button & Auth
│   ├── 03b-views-deferred.css  # Non-blocking deferred views & modals (AI cards, Directory, Duplicates Audit, Ref Viewer, Past Batches/Summary, Staff, Address Info, Office Activity, Priority/Verify, Employees, Contributions/Crests/Quota, Approvals, Upload, Help, Support, Changelog, Feedback, Profile, Cropper & Lightbox)
│   ├── 04-learn.css            # Non-blocking Learn & Quiz (3-way tabs, mastery ring, 3D flashcards, Real Letter skins, Memory Tricks, quiz modes, analytics, leaderboard)
│   └── 05-superadmin.css       # Non-blocking Superadmin Console, scrollable tab bar, announcement banner, user cards, bulk bar, Hubs/RMS manager, Usage analytics, auth alerts & DB explorer
└── js/
    ├── 01-config.js            # Version (1.5.0 / #108), APP_CHANGELOG, Supabase/Fuse loaders, live appConfig, cocoon/routing state & offline Duty Branch switcher
    ├── 02-utils.js             # Escaping, Lie-Fi probe, ensureOnline(), toasts, sensory haptics/SFX/music, rich confirms, nasal-tolerant phonetic key, IndexedDB cache/pack helpers, batch reference helpers & IST Usage/Quota engine
    ├── 03-ui-shell.js          # Splash, theme, SW updates & 1-tap banner, Changelog, Help search, dynamic app bar, M3 active-tab Reset morph, 2-page GPU swipe, mobile sheet drag-to-close, overscroll stretch, button auto-fit, Escape/Back modal closer with dirty guards, keyboard & scroll-lock, collapsible heroes, auto-clear inputs & password toggles
    ├── 04-data-sync.js         # get_boot_state + district-scoped sync_meta sync, RMS-union post_offices delta sync, All-India static pack loader & hybrid MERGE/SUPABASE_ONLY engine, write-through base-pack promotion, boot snapshot, Realtime sync & offline-to-online hydration
    ├── 05-auth-profile.js      # Sign in/up (RMS + All-India State/District picker), 6-digit OTP Forgot Password, Change Password, 48h offline session soft gate, device_id lock, Passkeys, Storage avatars (512x512), Cropper, Lightbox, Employees, Contributions/Badges/Level Crest avatars & Usage/UPI QR UI
    ├── 06-search-ai.js         # 2-stage 5-pool nasal-tolerant phonetic + fuzzy search, Duty Orientation UI, Scope bar + multi-select district pills, All-India Forwarding (Mail/Parcel & Non-TD), Read-Only Explore (multi-district + named bundles), pinned Office cards, voice/TTS, hub-scoped AI fallback, copy/CSV
    ├── 07-directory-staff.js   # Directory Cards/Table (collapsible chips), full search & category chips, floating bar, BO/SO/HO/RMS staff CRUD, Address Info modal, Office Activity modal, 1-tap & Bulk Priority/Verify, Quick-Add/Delete, Cross-Office Duplicates Audit
    ├── 08-records-upload.js    # Inline Edit modal (with Description/Maps drawer), Delete, Record History & Admin Undo, Manual/Bulk/Excel upload, Past Batches Manager, Shared Reference Library & unified Office autocomplete
    ├── 09-approvals-favs.js    # Saved Favorites & server-side Approvals (Pending/Resolved, voting, Admin Undo/Restore/Batch Undo/Re-open, deep-linking)
    ├── 11-feedback.js          # Report & Suggest Hub (bugs, features, upvotes, compressed screenshots, diagnostics, admin triage)
    ├── 12-learn-quiz.js        # Leitner spaced-repetition flashcards with Smart Mix traps, Real Letter Mode, Memory Tricks & Mini-Stories (Recall & Editor modals), 3-mode Quiz engine, Mastery analytics, cloud sync & Division Leaderboard
    ├── 13-superadmin.js        # Superadmin Console (access/export controls, diffed CMS + support channels, user approvals/roles/Hub & Cocoon/bulk actions, Hubs & RMS manager, shift-based Usage Analytics & Quota Rules, Auth Alerts, DB explorer, audit logs)
    ├── 14-ref-viewer.js        # Offline-cached Reference File Viewer (PDF.js, SheetJS, Images, batch address chips, exact + phonetic Find & Highlight)
    └── 10-settings-boot.js     # LOADED LAST: Settings (incl. Sensory), live CMS & Direct Support UI, cache clear, admin/superadmin checks, full Excel export, 0ms snapshot boot & session sync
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

### `js/01-config.js` — Configuration, Live CMS Flags, Cocoon & Duty Orientation State

- **Version:** `APP_VERSION` (`"1.5.0"`), `APP_BUILD_CODE` (`"108"`), `APP_CHANGELOG`.
- **Supabase & SDK Loaders:** `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `supabaseClient`, `initSupabaseClient()`, deduplicated `ensureSupabaseReady()`, `ensureFuseReady()`, `ensureFeatureScript()`.
- **Live App Config (`appConfig`):** Synced with `app_settings` (`dakmitra_app_config`). Exposes `canExportCSV()`, `canCopyResults()`, `canExportExcel()`, `getCommunityVoteThreshold()`, `getSupportContactConfig()`, and `getUsagePlansConfig()`.
- **Cocoon, Hub & Duty Orientation:** `isSortingHubType()` (`RMS`, `NSH`, `ICH`, `L1_PH`, `L2_PH`), `activeCocoon`, `hubRoutingBundle`, `INDIA_DATA_CDN_BASE`, `setActiveCocoon()`, `getActiveCocoonDistricts()`, `getSyncCocoonDistricts()` (full RMS union for offline sync), `getAvailableDutyHubs()`, and `switchActiveDutyHub()` (instant offline branch switch persisted per user).
- **Shared State:** Normalized caches (`cachedPostOffices`, `cachedDeliveryOffices`, `deliveryOfficeByIdMap`, `deliveryOfficeByKeyMap`, `cachedBranchOfficeStaff`, `branchOfficeStaffByPoIdMap`, `cachedDuplicateResolutions`, `duplicateResolutionByKeyMap`, `cachedOfficeMnemonics`, `officeMnemonicByOfficeIdMap`, `cachedPostOfficeDetails`), `approvalsCache`, and role flags.

### `js/02-utils.js` — Core Utilities, Phonetic Engine, IndexedDB Store & Quota Engine

- **Security & Storage:** `escapeHTML()`, `escapeForOnclick()`, `getSafeStorage()`, `clearAllCachedRecordHistories()`, and IndexedDB pack/cache store (`dmCacheGet`, `dmCacheSet`, `dmCacheDelete`, `dmCacheClearAll`, `dmCachePruneExplorePacks`).
- **Network & Sensory Guards:** `checkActualInternet()`, `isNetworkError()`, `showOfflineToast()`, `ensureOnline()`, plus tactile Haptics / SFX / Short Focus Music preferences (`dmHaptic`, `dmPlaySfx`, `dmFeedback`).
- **Feedback & Rich Dialogs:** `showToast()`, `setButtonState()`, `showCustomConfirm()` (with `danger` / `primary` / `priority` / `verify` tones and rich summary bodies), `renderConfirmDiffLine()`, `buildConfirmAddressChipsSection()`, `wireConfirmSkipDupsToggle()`, `confirmBulkSameOfficeUpload()`.
- **Postal & Batch Helpers:** Nasal-tolerant `postalPhoneticKey()` & `stripPhoneticNasals()`, `detectOfficeType()`, `isSelfParentOfficeRow()`, `stripPostalSuffixes()`, `isUnverifiedRecord()`, `getEffectivePriority()`, `getVerifiedBadgeHTML()`, `analyzeUploadEntries()`, and `batch-references` Storage/SHA-256 deduplication helpers.
- **Usage & Quota Engine:** Daily IST quota & telemetry engine (`dmUsageState`, IndexedDB `dakmitra_quota_vault` mirror), `trackAndCheckQuota()`, `trackUsageMetric()`, `setActiveUsageArea()`, `flushUsageToServer()`, `requestServerQuota()`, `getQuotaSnapshot()`, live role exemptions, contribution bonus lookups, and offline grace/clock-tamper guards.

### `js/03-ui-shell.js` — App Shell, Material 3 Navigation & Native-Feel UX

- **Splash, Theme, Changelog & Help:** `showSplashScreen()`, `hideSplashScreen()`, `initAppVersion()`, `checkForAppUpdate()`, 1-tap PWA update banner (`showAppUpdatePrompt()`), `openChangelogModal()`, `filterHelpGuide()`, `applyTheme()`, SW registration (`./sw.js`).
- **Unified Back & Escape Controller (`initPwaBackNavigation`):** Shares `MODAL_CLOSE_HANDLERS` and `MODAL_DIRTY_CHECKS` across `Escape`, backdrop click, sheet drag-down, and `popstate` so every modal guards unsaved work and runs proper cleanup. Intercepts modals → floating popover → sidebar → Learn quiz/sub-tab → previous view → root exit guard.
- **Native UX Controllers:** Dynamic app bar (`updateAppBarHeader()` / `fitAppBarTitle()` / `handleTopBarBack()`), Material 3 bottom nav (`handleBottomNavSearchTap()` + active-tab `↺ Reset` morphing via `VIEW_RESETTERS`), interactive 2-page GPU swipe navigation (`initSwipeNavigation()`), mobile sheet drag-to-close, Android overscroll stretch, button text auto-fit, `initGlobalKeyboardHandler()`, `initGlobalOverlayScrollLock()`, `createCollapsibleHero()`, `initSidebarDragOpen()` (incl. swipe-left close), `initSmartEnterNavigation()`, `initGlobalInputClearButtons()`, `initGlobalPasswordToggles()`, and Background Job pill (`runBackgroundJob()` / `#bg-job-pill`).

### `js/04-data-sync.js` — Normalized Data Store, Static Pack Merge & Realtime Sync

- **Normalized Caches:** `delivery_offices` (parent HO/SO + unified `RMS` Home Hubs + PIN + lat/lng + staff), `branch_office_staff`, `post_office_details`, `duplicate_resolutions`, `office_mnemonics`, `hub_routing` bundle (`get_hub_routing_bundle`), compact `upload_batches` ref index (`get_post_office_ref_index`, warmed in idle slices), compact `dakmitra_boot_snapshot`, and slim `post_offices` rows hydrated in memory.
- **All-India Static Packs & Hybrid Cocoon Merge:** Loads `india_meta.json`, `forwarding_index.json`, and `packs/d_<dc>.json` into IndexedDB (`loadDistrictPack`, `expandDistrictPack`), syncs full RMS-union districts (`getSyncCocoonDistricts()`), and filters `rebuildMergedCocoonData()` to the active Duty Branch (`SUPABASE_ONLY` enriches metadata; `MERGE` overlays live Supabase rows over base-pack rows with write-through promotion via `ensureDeliveryOfficeProvisioned`, `promoteBasePackPostOffice`, and `promoteBasePackPostOfficesBatch`).
- **Sync, Indexes & Realtime:** Single-RPC `fetchBootState()` (`get_boot_state`, returning `cocoon.rms_hubs`) + district-scoped `sync_meta` (`d:<dc>:<table>`) + `row_updated_at` incremental delta sync, `buildPinSuffixIndex()`, `parseSmartSearchQuery()`, cached `Fuse` pool, `searchIndexMap`, and Realtime subscriptions across core tables (with 90s background pause & 5-min resume cooldown).

### `js/05-auth-profile.js` — Auth, RMS Office Assignment, Level Crests, Contributions & UPI QR

- **Auth & Password Flows:** `handleAuth()` (with `check_login_account_exists`), RMS-first office assignment (`Sorting Assistant` → `RMS Office`; `MTS` → `SO` / `HO` / `RMS Office`) + All-India State/District picker for Post Offices, 6-digit OTP `Forgot Password`, `Change Password`, `signInWithDevice()` (Passkey), strict `device_id` enforcement, 48h offline session expiry soft gate, `reportAuthAlert()`, `pingUserLastSeen()`, `clearSessionCachesAndState()`.
- **Profile, Avatars, Crests, Employees & Usage UI:** `renderUserProfileUI()`, `saveProfileDetails()`, Storage `avatars` (`512×512` WebP/JPEG cropper & swipe-down Lightbox), Level 1–10 Crest avatars (`getUserAvatarInfo()`, `openLevelCrestModal()`, `renderContribRewardItem()`), Employees Directory & Top Contributors leaderboard, and Usage & Plan UI (`renderUsagePlanUI()`, `#sidebar-usage-pill`, `#profile-usage-card`, `#settings-usage-card`, `#quota-plan-modal-overlay` with lazy static UPI QR card & PNG download).

### `js/06-search-ai.js` — 5-Pool Search, Duty Orientation, Forwarding & Multi-District Explore

- **Search Engine:** `runPostalSearchEngine()` + `runFastTextSearch()` (5-pool nasal-tolerant ranking + lazy `Fuse.js` typo fallback + smart highlight ranges) + universal filter bar (`⭐ Saved`, `✓ Verified`, `📎 Ref`, `Offices`, `Priority`, `Regular`, `Unverified`).
- **Duty Orientation & Scope Bar:** `renderDutyOrientationUI()` (Search + Sidebar 2-pill switcher for multi-branch RMS or dropdown for 3+ hubs/Superadmin), `renderSearchScopeBar()` (`Local` / `Areas` / multi-selectable `District` pills / `⇄ Forwarding` / `🇮🇳 Explore`).
- **All-India Forwarding Engine:** `renderForwardingSearchView()` & `resolveForwardingBag()` with `✉️ Mail (NSH/ICH) | 📦 Parcel (PH)` toggle (`setForwardingStream()`), 3-letter hub codes, PIN/District/Tehsil/SO lookup, custom overrides, and automatic Non-TD rules.
- **Read-Only Multi-District Explore:** `loadExploreDistricts()` + `⊞ Multi` selection tray + custom-named saved bundles (`dakmitra_explore_presets_v1`) with 1-tap load, inline rename, and remove.
- **UI & AI:** Pinned Delivery Office / RMS cards (`👥 Staff (N)` + `📂 Directory`), Search ref-file buttons, `List | Table` switch, active filter pills, smart history commit, voice/TTS, hub-scoped Gemini AI fallback (`ai-postal-search`), Copy/CSV export.

### `js/07-directory-staff.js` — Directory, Floating Bar, Staff/Info/Activity Modals & Duplicates Audit

- **Directory:** Cards/Table view with collapsible village chips, full search + Voice + category chips, and 5-button + expandable `More ⋮` floating action popover.
- **Staff, Address Info, Office Activity & Bulk Modals:** `showParentOfficeDetailsModal()` (supports `SO`, `HO`, `RMS`, `NSH`, `ICH`, `L1_PH`, `L2_PH` via `isSortingHubType()`), `showOfficeDetailsModal()`, `openPoInfoModal()` (beat descriptions & Google Maps links), `openOfficeActivityModal()` (My Office bell), 1-tap & Bulk Priority/Verify (with base-pack promotion & undo-verification), Quick-Add & Quick-Delete.
- **Cross-Office Duplicates Audit:** Detects exact & phonetic duplicates across offices with Haversine distance cues, inline Edit/Verify/Priority/Delete, and Admin `All Valid` / `Not Duplicate` / `Undo Review`.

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

- Access/export toggles, diffed CMS + support channels, user approvals/roles/Office Admin verification/Hub & Cocoon assignment (`superadmin_set_user_cocoon` for Mail & Parcel hubs)/device reset/bulk actions/directory visibility (`superadmin-auth-ops` & `superadmin_bulk_user_action`), **🗺️ Hubs & 🏢 RMS Manager** (`All | ✉️ Mail | 📦 Parcel | 🏢 RMS` filter, RMS grouping, `superadmin_upsert_sorting_hub` with `p_rms_name`, sorting areas, district assignment & `MERGE`/`SUPABASE_ONLY` modes), Auth & Lockout Alerts, shift-based Usage Analytics (5 PM–5 PM IST) / per-user detail modal / Quota Rules / Plan Grants, paginated Visual DB Explorer, and Audit Logs.

### `js/14-ref-viewer.js` — Offline-Cached Reference File Viewer

- Cache-first `dakmitra-batch-refs-v1` Storage viewer for PDFs (`pdf.js`), Excel/CSV (`xlsx`), and Images with multi-file switcher, pinch-to-zoom/pan gestures, collapsible Batch Addresses strip (`get_batch_addresses` RPC), and exact + phonetic Find & Highlight.

### `js/10-settings-boot.js` — Settings, Live CMS Enforcement & 0ms Boot (Loaded Last)

- Preferences, live `app_settings` CMS & Direct Support UI, cached reference files counter/clear, full DB Excel export, `bootAppInstantly()` (recovery-link safe), and `checkUserSession()`.

---

## 5. Backend Contract (Supabase)

### Database Tables (28)

| Table                        | Purpose & Key Columns                                                                                                                                                                                                                                                                                                                                                                                                     |
| :--------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `post_offices`               | Master directory (`id`, `Address`, `office_id`, `district_code`, `base_village_code`, `priority` [`-1`/`0`/`1`], `is_deleted`, `user_id`, `last_modified_by`, `last_approved_by`, `upload_method`, `batch_id`, `inserted_at`, `address_updated_at`, `row_updated_at`)                                                                                                                                                     |
| `post_office_details`        | Sparse per-address beat notes & custom Google Maps links (`post_office_id`, `description`, `maps_url`, `updated_by`, `updated_at`)                                                                                                                                                                                                                                                                                        |
| `post_offices_history`       | Audit log (`id`, `post_office_id`, `action`, `old_data`, `new_data`, `changed_by`, `approved_by`, `changed_at`, `reverted_at`, `reverted_by`, `revert_reason`)                                                                                                                                                                                                                                                            |
| `delivery_offices`           | Parent Delivery Office (`HO`/`SO`) & unified `RMS` Home Hub directory & staff (`id`, `office_name`, `office_key`, `office_type` [`SO`/`HO`/`RMS`/`NSH`/`ICH`/`L1_PH`/`L2_PH`], `pin`, `is_home_hub`, `district_code`, `sorting_hub_id`, `division_name`, `lat`, `lng`, `pm_*`, `spm_*`, `pa_list`, `mts_list`)                                                                                                            |
| `branch_office_staff`        | Sparse `BO`/`SO`/`HO` staff contacts (`post_office_id`, `office_type`, `bpm_*`, `abpm_*`, `spm_*`, `pm_*`, `pa_list`, `mts_list`)                                                                                                                                                                                                                                                                                         |
| `duplicate_resolutions`      | Hub-scoped Admin-reviewed cross-office duplicate groups (`sorting_hub_id`, `match_key`, `match_type`, `status`, `resolved_office_ids` [`smallint[]`], `note`, `reviewed_by`, `reviewed_at`)                                                                                                                                                                                                                               |
| `office_mnemonics`           | Shared Hindi & Hinglish memory tricks per Delivery Office (`office_id`, `mascot_hi`, `mascot_rom`, `border_trap_hi`, `border_trap_rom`, `stories` [`jsonb`], `item_hooks` [`jsonb`], `updated_by`, `updated_at`)                                                                                                                                                                                                          |
| `districts`                  | All-India district metadata & hybrid pack settings (`district_code`, `district_name`, `state_name`, `circle_name`, `base_pack_mode` [`MERGE`/`SUPABASE_ONLY`], `pack_version`)                                                                                                                                                                                                                                            |
| `sorting_hubs`               | Mail & Parcel sorting branches grouped by RMS (`id`, `hub_code`, `hub_name`, `rms_name`, `hub_stream` [`MAIL`/`PARCEL`], `hub_tier` [`T1`/`T2`], `hub_type` [`NSH`/`ICH`/`L1_PH`/`L2_PH`], `circle_name`, `circle_code`, `parent_t1_hub_id`, `pincode`, `aliases`, `is_active`)                                                                                                                                           |
| `sorting_areas`              | Sub-hub local & forwarding sorting cases (`id`, `hub_id`, `area_no`, `area_name`, `short_label`, `area_type` [`LOCAL`/`FORWARDING`], `is_active`)                                                                                                                                                                                                                                                                         |
| `sorting_area_districts`     | District-to-hub/area routing per stream (`district_code`, `hub_stream`, `hub_id`, `sorting_area_id`, PK `(district_code, hub_stream)`)                                                                                                                                                                                                                                                                                    |
| `sorting_area_pin_overrides` | PIN-level overrides to a specific hub/area per stream (`pincode`, `hub_stream`, `override_hub_id`, `override_area_id`)                                                                                                                                                                                                                                                                                                    |
| `hub_forwarding_overrides`   | Custom direct-bag or Non-TD forwarding exceptions per origin hub (`id`, `from_hub_id`, `target_hub_id`, `target_district_code`, `target_pin_prefix`, `dispatch_to_hub_id`, `bag_label`, `is_non_td`, `is_active`)                                                                                                                                                                                                         |
| `sync_meta`                  | Global & district-scoped (`d:<dc>:<table>`) sync version counters (`table_name`, `version`, `updated_at`)                                                                                                                                                                                                                                                                                                                 |
| `upload_batches`             | Hub/district-scoped batch metadata & shared reference files (`id`, `upload_type`, `sorting_hub_id`, `district_code`, `description`, `file_name`, `target_office`, `row_count`, `reverted_*`, `reference_path/name/mime/size/sha256`)                                                                                                                                                                                      |
| `edit_requests`              | District-scoped community queue (`id`, `post_office_id`, `district_code`, `action_type`, `original_data`, `proposed_data`, `status`, `requested_by`, `last_approved_by`, `reverted_at`, `reverted_by`, `revert_reason`)                                                                                                                                                                                                   |
| `request_approvals`          | Votes per request (`request_id`, `approved_by`, `is_admin`, `approved_at`)                                                                                                                                                                                                                                                                                                                                                |
| `profiles`                   | User profile, RMS/office assignment, cocoon, Office Admin flag, privacy, approval, directory visibility, last seen & device lock (`id`, `name`, `employee_id`, `mobile`, `designation`, `office_type`, `office_id`, `branch_office_id`, `home_district_code`, `sorting_hub_id`, `office_admin_verified`, `avatar_url`, `show_mobile`, `hide_in_directory`, `last_seen_at`, `device_id`, `approval_status`, `status_note`) |
| `admins`                     | Hub-scoped Admin allowlist (`id`, `email`, `sorting_hub_id`)                                                                                                                                                                                                                                                                                                                                                              |
| `superadmins`                | Global Superadmin allowlist (`id`, `email`)                                                                                                                                                                                                                                                                                                                                                                               |
| `app_settings`               | Key-value live CMS, support contact & access controls (`key`, `value`)                                                                                                                                                                                                                                                                                                                                                    |
| `auth_alerts`                | Auth & device-lock failure alerts (`id`, `event_type`, `user_id`, `email`, `error_message`, `source`, `device_meta`, `attempt_count`, `is_resolved`, `last_seen_at`)                                                                                                                                                                                                                                                      |
| `feedback_items`             | Bug reports & feature ideas (`id`, `user_id`, `type`, `category`, `severity`, `title`, `description`, `status`, `attachment_path`, `device_meta`, `admin_response`, `reviewed_by`, `resolved_in_version`)                                                                                                                                                                                                                 |
| `feedback_votes`             | Upvotes / "Me Too" votes (`feedback_id`, `user_id`)                                                                                                                                                                                                                                                                                                                                                                       |
| `user_learning_progress`     | Cloud-synced Leitner state & leaderboard aggregates (`user_id`, `progress_json`, `mastered_count`, `streak_days`, `accuracy_pct`, `xp`, `leaderboard_opt_in`)                                                                                                                                                                                                                                                             |
| `user_plans`                 | Per-user subscription tier & overrides (`user_id`, `plan_code` [`free`/`pro`/`unlimited`], `starts_at`, `expires_at`, `custom_limits`, `payment_ref`, `granted_by`, `updated_at`)                                                                                                                                                                                                                                         |
| `user_usage_daily`           | Per-user daily IST usage & egress telemetry (`user_id`, `usage_date`, `search_lookups`, `directory_lookups`, `learn_actions`, `ai_calls`, `ref_downloads`, `server_reads`, `db_writes`, `active_seconds`, `area_seconds`, `est_egress_kb`, `updated_at`)                                                                                                                                                                  |
| `superadmin_audit_logs`      | Immutable Superadmin action trail (`actor_id`, `action`, `target_table`, `target_id`, `old_data`, `new_data`, `created_at`)                                                                                                                                                                                                                                                                                               |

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
