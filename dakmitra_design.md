# DakMitra — Unified Design System, Theme & Animation Guide (v1.5.0)

> **Current Status:** Reflects the live, deduplicated 6-file DakMitra stylesheet architecture (`css/01-base-layout.css` through `css/05-superadmin.css`, with `03b`, `04`, and `05` loaded non-blocking via `media="print"`) and `js/02-utils.js`. Pair this file with `architecture.md` for full system context.

---

## 1. Core Design DNA (The 5 Pillars)

1. **Seamless Rounded Gradient Top Bars (`::before`)**
   - Primary cards, modals, and popovers feature a `4px` (`3px` for `.directory-floating-bar`, `.approval-card`, `.feedback-card`, and `.crop-preview-dock`) indigo-to-amber gradient bar clipped via `inset: 0; border-radius: inherit; background: ... top / 100% 4px no-repeat; pointer-events: none;`.
   - Destructive surfaces (`.delete-modal-card`, `.approval-card.is-delete`, `.feedback-card.is-bug`) shift to a red-to-amber/orange gradient; Priority surfaces (`.priority-modal-card`) shift amber-to-indigo; Verify surfaces (`.verify-modal-card`) shift emerald-to-indigo.
2. **High-Contrast Light & Deep OLED Dark Themes**
   - **Light:** Crisp slate canvas (`#f8fafc`), pure white cards (`#ffffff`), soft indigo-tinted borders (`rgba(79, 70, 229, 0.18)`), and layered ambient shadows.
   - **Dark:** Deep OLED canvas (`#090e17`), dark slate cards (`#111827`), soft neon indigo borders (`rgba(129, 140, 248, 0.24)`), and frosted glass surfaces (`rgba(17, 24, 39, 0.86)`).
   - Edge-to-edge system bar blending (`color-scheme`, `<meta name="theme-color">`, `.status-bar-cover`) syncs synchronously in `<head>` before first paint.
3. **Spring-Driven Motion Physics**
   - Modals, segmented sliders, popovers, toggle switches, and filter badges use spring overshoot (`--dm-ease-spring: cubic-bezier(0.34, 1.56, 0.64, 1)`).
   - Card cascades, view transitions, 3D flashcard swipes, and smooth collapses use soft deceleration (`--dm-ease-smooth: cubic-bezier(0.22, 1, 0.36, 1)`).
4. **Stateful Animated Gradient Buttons**
   - Primary, danger, priority, and success actions share hover lift (`-2px`), tactile press (`scale(0.95)`), and a **3-stage state machine** (`idle` → `loading` spinner → `success` animated SVG checkmark) driven by `setButtonState()` in `js/02-utils.js`.
5. **Icon-Led Headers & Auto-Clear Interactive Inputs**
   - Modals and cards use `42px` squircle icon badges (`.dm-icon-badge`) and circular `34px` close buttons (`.dm-close-btn`) that rotate `90deg` on hover.
   - Plain text/search/filter inputs automatically receive an inline or overlay `✕` clear button managed by `initGlobalInputClearButtons()` in `js/03-ui-shell.js`.

---

## 2. CSS Modular Ownership

| File                         | Responsibility                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| :--------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `css/01-base-layout.css`     | `:root` & `[data-theme="dark"]` tokens, native PWA reset, `.status-bar-cover`, `.app-bar`, `.sidebar`, Material 3 `.bottom-nav` (raised center Search button, curved cutout backdrop, active-tab `↺ Reset` morph), `.container`, `.view-section`, 2-page GPU swipe transitions, Android overscroll stretch, `.search-hero-collapse-wrap`, `.dm-scroll-locked`, base `body.keyboard-open`, `prefers-reduced-motion`                                                                                                                                                                                                              |
| `css/02-components.css`      | `.dm-surface`, `.dm-header`, `.dm-icon-badge`, `.dm-close-btn`, `.dm-btn*` (incl. `.dm-btn-ellipsize` auto-fit), `.dm-clear-wrap`, `.dm-pw-toggle-btn`, `.tabs`, `.input-group`, `.alert`, `.autocomplete-dropdown`, `.badge`, `.results-toolbar`, semantic `.toast`, `.bg-job-pill`, `.pwa-update-banner`, `.modal-overlay` / `.modal-card`, mobile bottom-sheet modals (`<= 600px`) & drag-down-to-close states, rich confirm summaries, skeletons, `.splash-screen`                                                                                                                                                          |
| `css/03-views.css`           | First-paint view styles: Search view (List/Table, Priority/Verify/Ref action buttons, verified seals, `.has-ref` hints), universal filter bar (`.dir-filter-bar` / `.dir-filter-chip`), Duty Orientation switcher (`.dm-duty-bar`, `.dm-duty-seg`, `.dm-duty-select`, `.sidebar-duty-wrap`), All-India Scope bar & multi-select district pills (`.dm-scope-bar`, `.dm-scope-pill.is-dist`), Forwarding Mail/Parcel toggle & bag cards (`.dm-fwd-stream-bar`, `.fwd-*`), Read-Only Explore multi-district & named bundles (`.dm-explore-*`), Favorites, AI sparkle button, and Auth + State/District picker                      |
| `css/03b-views-deferred.css` | Non-blocking deferred view & modal styles: AI estimation cards, Delivery Office cards, Directory (Cards/Table, collapsible village chips, 5-button + `More ⋮` floating bar, Quick-Add/Delete/Priority/Verify, Staff CRUD), Address Info & Office Activity modals, Cross-Office Duplicates Audit, Reference File Viewer (PDF/Excel/Image highlights), Past Batches & Batch Summary, Employees, Level Crest avatars (`.is-crest-avatar`, `.is-crest-framed`), Contributions/Crest Showcase/Reward & Quota/UPI QR sheets, Approvals, Upload/Bulk/Excel, Help, Direct Support, Changelog, Feedback Hub, Profile, Cropper & Lightbox |
| `css/04-learn.css`           | Non-blocking Learn & Quiz shell (`#view-learn`), 3-way segmented tabs, mastery ring, 3D flip flashcards & swipe physics, Real Letter envelope skins, GPU feedback FX, Memory Tricks & Mini-Stories (Recall & Editor modals), rating/nav bars, 3-mode Quiz HUD/cards/PIN sniper/summary, office mastery bars, weak spots, division leaderboard, Directory practice button                                                                                                                                                                                                                                                        |
| `css/05-superadmin.css`      | Superadmin shell (`#view-superadmin`), `.sa-tabs-chips` scrollable tab bar, global `.sa-announcement-banner`, `.sa-card`, `.sa-user-card`, `.sa-bulk-action-bar`, Hubs & RMS manager cards (`.sa-hub-code-avatar`, `.sa-area-box`, `.sa-district-chip`), shift-based Usage Analytics & User Usage Detail modal, `.sa-bell-btn`, `.sa-alert-card`, and `.sa-db-table` explorer                                                                                                                                                                                                                                                   |

---

## 3. Z-Index Layering Map (Sacred — Do Not Break)

| Layer                                                                           | Selector                                                           | `z-index`  |
| :------------------------------------------------------------------------------ | :----------------------------------------------------------------- | :--------: |
| Sticky table headers & pinned quick-filter bars                                 | `table.data-table th`, `.appr-quick-bar`                           |    `10`    |
| Collapsible hero wrapper                                                        | `.search-hero-collapse-wrap`                                       |    `20`    |
| Active autocomplete field                                                       | `.manual-entry-row:focus-within`, `.edit-modal-field:focus-within` |    `50`    |
| Top App Bar & Android Notch Cover                                               | `.app-bar` (`100`), `.status-bar-cover` (`101`)                    | `100-101`  |
| Superadmin Floating Bulk Bar                                                    | `.sa-bulk-action-bar`                                              |   `140`    |
| Floating Bottom Nav                                                             | `.bottom-nav`                                                      |   `900`    |
| Background Job Pill & Learn GPU Fireworks Layer                                 | `.bg-job-pill`, `.learn-fx-layer`                                  |   `940`    |
| Floating Action Popover                                                         | `.directory-floating-bar`                                          |   `950`    |
| PWA 1-Tap Update Banner                                                         | `.pwa-update-banner`                                               |   `960`    |
| Sidebar Backdrop & Drawer / Autocomplete Dropdown                               | `.sidebar-overlay` (`999`), `.sidebar`, `.autocomplete-dropdown`   | `999-1000` |
| Cross-Office Duplicates Modal                                                   | `#duplicates-modal-overlay`                                        |   `2900`   |
| Past Upload Batches Modal                                                       | `#past-batches-modal-overlay`                                      |   `2950`   |
| Batch Upload Summary Modal                                                      | `#batch-summary-modal-overlay`                                     |   `2980`   |
| Standard Modals (History, Staff, Edit, Quick-Add/Delete/Priority/Verify, Admin) | `.modal-overlay`                                                   |   `3000`   |
| Shared Reference Library & Batch Editor Modal                                   | `#batch-ref-modal-overlay`                                         |   `3150`   |
| Public User Profile Modal (stacks above Record History)                         | `#user-profile-modal-overlay`                                      |   `3200`   |
| In-App Reference File Viewer (PDF / Excel / CSV / Image)                        | `#ref-viewer-modal-overlay`                                        |   `3300`   |
| Full-Screen Photo & Screenshot Lightbox                                         | `#avatar-lightbox-overlay`                                         |   `3400`   |
| Full-Screen Photo Cropper Studio                                                | `#crop-modal-overlay`                                              |   `3500`   |
| Daily Quota & Plan Upgrade Sheet                                                | `#quota-plan-modal-overlay`                                        |   `3600`   |
| Confirm & System Alert Modals                                                   | `#confirm-modal-overlay`, `#alert-modal-overlay`                   |   `4000`   |
| Maintenance Mode Lock                                                           | `#maintenance-overlay`                                             |   `4500`   |
| Semantic Toast Notification                                                     | `.toast`                                                           |   `5000`   |
| Native-Style Splash Screen                                                      | `.splash-screen`                                                   |   `9999`   |

---

## 4. Rules for AI Assistants Editing UI/Styles

1. **Phone-First / Android-Priority Layout:** Design and verify for narrow Android viewports (`360–400px`) first—protect thumb reach, safe areas, keyboard docking (`--vvh` / `--kb-fixed-offset`), and compact pill/grid fit before scaling up for desktop.
2. **Use Existing Tokens & Primitives First:** Prefer `--dm-*` tokens, `.dm-surface`, `.dm-header`, `.dm-icon-badge`, `.dm-close-btn`, `.dm-btn*`, `.dm-toggle-row`, and `.dir-filter-bar` / `.dir-filter-chip`.
3. **Never Duplicate Base Rules Across Layers:** Keep reset/tokens/shell in `01`, shared components/modals/forms/toasts in `02`, first-paint Search/Auth/Scope/Explore styles in `03`, deferred view & modal styles in `03b`, Learn & Quiz in `04`, and Superadmin in `05`.
4. **Protect Horizontal Chip Strips from Page Swipes:** Never pair `justify-content: center` with `overflow-x: auto` (use `.sa-tabs-chips` auto-margin), and register any new horizontally scrollable bar in `isSwipeExcludedTarget()` (`js/03-ui-shell.js`) so swiping chips never triggers tab navigation.
5. **Never Break Autocomplete Stacking:** Any card or modal hosting `.autocomplete-dropdown` must keep `overflow: visible` and elevate focused field wrappers (`z-index: 50`).
6. **Let `initGlobalInputClearButtons()` Handle Plain Inputs:** Do not add static `.clear-btn` markup to plain search/filter inputs unless the clear action has custom side effects (like voice/AI search or linked-PIN office autocompletes).
7. **Test Both Themes & Keep `sw.js` Synced:** Provide `[data-theme="dark"]` overrides tuned for `#090e17` / `#111827` OLED contrast, and register any new local files in `LOCAL_ASSETS` in `sw.js` (GitHub Actions auto-stamps `CACHE_NAME` on `main` deploys).
