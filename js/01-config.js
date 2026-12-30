// =========================================================
// 01-CONFIG.JS — Version, Supabase Client, Constants & State
// =========================================================

// --- CENTRAL APP VERSION CONTROL ---
const APP_VERSION = "1.5.0"; // <-- Change ONLY this when releasing a new version
const APP_BUILD_CODE = "108"; // <-- Increment for each build (e.g., 101, 102)
const CHANGELOG_SEEN_KEY = "dakmitra_last_seen_changelog";

// Add newest release at the top whenever APP_VERSION is bumped
const APP_CHANGELOG = [
  {
    version: "1.5.0",
    date: "30 Dec 2026",
    title: "RMS Duty Orientation, Parcel Forwarding & District Filters",
    items: [
      {
        type: "new",
        text: "Added RMS-based office assignment for Sorting Assistants & MTS, plus a 1-tap offline Duty Branch switcher to orient the app between Mail (NSH/ICH) and Parcel Hub (PH) duties.",
      },
      {
        type: "new",
        text: "Added All-India Forwarding lookup with a Mail (NSH/ICH) & Parcel (PH) stream toggle, Non-TD routing rules, 3-letter hub codes, and Read-Only All-India District Explore.",
      },
      {
        type: "new",
        text: "Added multi-selectable individual district filter pills in Search right alongside Local, Forwarding, and Explore.",
      },
      {
        type: "improved",
        text: "Upgraded user avatars across lists and profiles to display earned Level Crests automatically when no profile photo is set.",
      },
    ],
  },
  {
    version: "1.4.0",
    date: "26 Dec 2026",
    title: "Material 3 Bottom Bar, Crest Animations & Nasal Search",
    items: [
      {
        type: "new",
        text: "Redesigned the bottom navigation bar in Material 3 with a raised cradled Search button, always-visible labels, curved cutout backdrop, translucent M3 Squircle Reset Mini-FAB, seamless under-footer list scrolling, and desktop content-width alignment.",
      },
      {
        type: "new",
        text: "Added crest docking and corner-pulse animations across the Sidebar, User Profile modal, and reward showcase.",
      },
      {
        type: "improved",
        text: "Upgraded postal search and ranking with nasal/anusvara-tolerant phonetic matching (e.g., Hindi/English nasal spelling variants).",
      },
      {
        type: "improved",
        text: "Unified progress bars across Mastery, daily goals, and usage trackers to match the Quiz progress-bar styling.",
      },
      {
        type: "fixed",
        text: "Improved Realtime syncing and debounced refreshes for pending approvals and office activity.",
      },
    ],
  },
  {
    version: "1.3.0",
    date: "14 Dec 2026",
    title: "Incremental Delta Sync, Daily Usage & Compact Floating Bar",
    items: [
      {
        type: "new",
        text: "Added Incremental Delta Sync so background refreshes download only recently updated postal records instead of the full directory, speeding up sync and saving mobile data.",
      },
      {
        type: "new",
        text: "Added Plan & Daily Usage support with midnight IST refills, a collapsible usage breakdown in Profile, UPI upgrade options, and automatic bonus daily lookups earned by verifying addresses or getting edits approved.",
      },
      {
        type: "new",
        text: "Added an optional collapsible Description & Google Maps drawer inside Edit Record and Manual Upload rows to save beat landmarks directly to Address Info.",
      },
      {
        type: "improved",
        text: "Streamlined the address Floating Action Bar into a thumb-friendly 5-button row (Info, History, Edit, Delete, More ⋮) with an expanding second row for Staff, Verify, Priority, Trick, and Save.",
      },
      {
        type: "improved",
        text: "Added instant Search and Directory refresh right after unlocking quota, faster contribution bonus updates after verification, and local pre-checks before running online AI Search.",
      },
      {
        type: "fixed",
        text: "Fixed live quota status syncing and ensured page resets cleanly clear active filters and collapsible panels.",
      },
    ],
  },
  {
    version: "1.2.0",
    date: "10 Dec 2026",
    title: "Android Mobile UX Overhaul, Reference Viewer & Memory Tricks",
    items: [
      {
        type: "new",
        text: "Redesigned mobile layout with thumb-friendly bottom-sheet modals, flush Gboard keyboard docking, swipe-left sidebar close, and Android edge-back gesture protection.",
      },
      {
        type: "new",
        text: "Moved Learn & Quiz to the bottom navigation bar, placed Settings in the top-right bar, and added dynamic page titles with a contextual Back button on sidebar views.",
      },
      {
        type: "new",
        text: "Added In-App Offline Reference File Viewer (PDF, Excel, CSV & Images) with pinch-to-zoom, in-file Find & Highlight, multi-file switcher, and sky-blue paperclip shortcuts on Search.",
      },
      {
        type: "new",
        text: "Added Real Letter Mode (4 realistic envelope skins with wrong PIN/BO traps), Hindi/Hinglish Memory Tricks & Mini-Stories with Recall Test mode, and PIN Sniper 3-digit Auto-Submit.",
      },
      {
        type: "new",
        text: "Added Office Assignment with scoped Office Admin rights, 6-digit OTP Forgot Password, Change Password, show/hide password eye toggles, and non-blocking background uploads with Retry & Restore.",
      },
      {
        type: "new",
        text: "Added Address Info modal (beat descriptions, custom Google Maps links & double-tap PIN maps) plus Contributions, Levels, Badges & Top Contributors leaderboard.",
      },
      {
        type: "improved",
        text: "Added collapsible village chips (Show more / Show less) on large Directory offices, unified sliding tab switchers in Approvals & Feedback, monochrome SVG chrome icons, larger touch targets, floating popover scroll fade, and visible Admin actions cues.",
      },
      {
        type: "fixed",
        text: "Fixed Android 100vh system-bar clipping, sticky touch hover states, and heavy overlay blur lag on mid-range phones.",
      },
    ],
  },
  {
    version: "1.1.0",
    date: "30 Nov 2026",
    title: "Admin Undo, Duplicate Audit & Smart Previews",
    items: [
      {
        type: "new",
        text: "Added Admin Undo & Restore for approved Add, Edit, and Delete changes from Approvals (Resolved) and Record History, plus Batch Undo, Re-open Rejected, and a Reverted filter chip—while keeping full audit history intact.",
      },
      {
        type: "new",
        text: "Added Cross-Office Duplicates audit in Directory to detect exact or similar-sounding villages across offices with distance cues, inline edits/deletions, and Admin All Valid / Not Duplicate reviews.",
      },
      {
        type: "new",
        text: "Added rich confirmation previews before Manual, Bulk, Quick-Add, and Excel uploads, edits, approvals, Priority, and Verify updates—with cross-office warnings and a skip-duplicates toggle.",
      },
      {
        type: "improved",
        text: "Upgraded Search with a faster 5-tier ranking engine, recent-activity default sorting, smarter match highlighting, and cleaner search history commits.",
      },
      {
        type: "improved",
        text: "Added undo-verification support in Bulk Verify (Show All), automatic clear (✕) buttons on inputs, and clearer Sign-In prompts for unregistered emails or wrong passwords.",
      },
      {
        type: "improved",
        text: "Optimized offline sync with normalized Delivery Office and Branch Office staff caching for faster startup and lower data usage.",
      },
    ],
  },
  {
    version: "1.0.7",
    date: "29 Nov 2026",
    title: "Verified Badges, Direct Support & Help Polish",
    items: [
      {
        type: "new",
        text: "Added verified emerald badges across Search (List & Table) and Favorites for all verified addresses.",
      },
      {
        type: "new",
        text: "Added Contact Support in Help & Guide and a Need Help link on the Sign-In screen for login or device-lock assistance.",
      },
      {
        type: "new",
        text: "Added Unverified tier for bulk Excel uploads with 1-tap Verify, Bulk Verify in Directory, and Batch ID tracking in Record History.",
      },
      {
        type: "improved",
        text: "Upgraded Directory with Cards / Table toggle, full phonetic & voice search, and pinned Delivery Office cards on Search.",
      },
      {
        type: "improved",
        text: "Refreshed Settings, Upload, and Help & Guide layouts with centered stat tiles and compact mobile headers.",
      },
    ],
  },
  {
    version: "1.0.6",
    date: "Nov 2026",
    title: "Learn & Quiz Mode + Report & Suggest Hub",
    items: [
      {
        type: "new",
        text: "Launched Learn & Quiz with 3D spaced-repetition flashcards, Smart Mix neighbor traps, 3 Quiz modes, Mastery bars, and opt-in Division Leaderboard.",
      },
      {
        type: "new",
        text: "Added Report & Suggest Hub to report bugs with compressed screenshots, propose features, and upvote colleagues' ideas.",
      },
      {
        type: "improved",
        text: "Added server-side search and advanced filters (date, colleague, office, PIN, vote progress) in Approvals.",
      },
    ],
  },
  {
    version: "1.0.5",
    date: "Oct 2026",
    title: "Priority Ranking, Office Staff & Employees Directory",
    items: [
      {
        type: "new",
        text: "Added shared 1-tap and bulk Priority (⚡) boosts to rank frequently sorted villages higher for everyone.",
      },
      {
        type: "new",
        text: "Added BO / SO / HO Staff contact cards with 1-tap calling and Employees Directory with public profiles.",
      },
      {
        type: "improved",
        text: "Added 3-digit PIN suffix shortcuts (e.g. 501 or Nauha 501), phonetic Hindi/English search, and manual AI routing estimation.",
      },
    ],
  },
];

// --- SPLASH TIMING ---
let SPLASH_START_TIME = performance.now();
const SPLASH_MIN_DURATION_MS = 280; // Prevents harsh 1-frame flicker on fast cache loads

// --- SUPABASE CONFIGURATION ---
const SUPABASE_URL = "https://mbaxhhpktidwkxvnvcgx.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_BAmx46NCBnGpIVwOVSzwLw_7pMjreDF";
let supabaseClient = null;

function initSupabaseClient() {
  if (!supabaseClient && window.supabase) {
    supabaseClient = window.supabase.createClient(
      SUPABASE_URL,
      SUPABASE_ANON_KEY,
      {
        auth: {
          experimental: { passkey: true },
        },
      }
    );
    if (typeof window._bindPasswordRecoveryAuthListener === "function") {
      window._bindPasswordRecoveryAuthListener();
    }
  }
  return supabaseClient;
}

let _supabaseSdkPromise = null;
let _fuseSdkPromise = null;

function loadScriptDynamically(src) {
  return new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[src="${src}"]`);
    if (existing && existing.dataset.loaded === "1") {
      resolve();
      return;
    }
    const s = document.createElement("script");
    s.src = src;
    s.onload = () => {
      s.dataset.loaded = "1";
      resolve();
    };
    s.onerror = () => {
      s.remove();
      reject(new Error("Failed to load script: " + src));
    };
    document.head.appendChild(s);
  });
}

const _featureScriptPromises = new Map();

function ensureFeatureScript(src) {
  const existing = document.querySelector(`script[src="${src}"]`);
  if (existing && existing.dataset.loaded === "1") {
    return Promise.resolve(true);
  }
  if (_featureScriptPromises.has(src)) {
    return _featureScriptPromises.get(src);
  }
  const promise = loadScriptDynamically(src)
    .then(() => true)
    .catch((err) => {
      _featureScriptPromises.delete(src);
      console.error("Failed to lazy-load module:", src, err);
      if (typeof showToast === "function") {
        showToast(
          "⚠️ Could not load module. Check connection and retry.",
          "warning"
        );
      }
      return false;
    });
  _featureScriptPromises.set(src, promise);
  return promise;
}

const FUSE_CDN_URL =
  "https://cdn.jsdelivr.net/npm/fuse.js@7.0.0/dist/fuse.min.js";

function ensureFuseReady() {
  if (window.Fuse) return Promise.resolve(window.Fuse);
  if (!_fuseSdkPromise) {
    _fuseSdkPromise = loadScriptDynamically(FUSE_CDN_URL)
      .then(() => {
        if (typeof clearFuseCache === "function") clearFuseCache();
        return window.Fuse;
      })
      .catch(() => {
        _fuseSdkPromise = null;
        return null;
      });
  }
  return _fuseSdkPromise;
}

async function ensureSupabaseReady() {
  if (!window.supabase) {
    if (!_supabaseSdkPromise) {
      _supabaseSdkPromise = loadScriptDynamically(
        "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2"
      ).catch((err) => {
        _supabaseSdkPromise = null;
        throw err;
      });
    }
    await _supabaseSdkPromise;
  }

  return initSupabaseClient();
}

// --- STORAGE KEYS & ICONS ---
const HISTORY_KEY = "dakmitra_search_history";
const FAV_KEY = "dakmitra_favorites";
const DELIVERY_OFFICES_CACHE_KEY = "dakmitra_offline_delivery_offices";
const BRANCH_OFFICE_STAFF_CACHE_KEY = "dakmitra_offline_branch_staff";
const DUPLICATE_RESOLUTIONS_CACHE_KEY = "dakmitra_duplicate_resolutions";
const PO_DETAILS_CACHE_KEY = "dakmitra_offline_po_details";
const POST_OFFICE_REF_INDEX_CACHE_KEY = "dakmitra_offline_ref_index";
const OFFICE_MNEMONICS_CACHE_KEY = "dakmitra_offline_mnemonics";
const BOOT_SNAPSHOT_CACHE_KEY = "dakmitra_boot_snapshot";
const INDIA_DATA_CDN_BASE = "https://sonuanandraj.github.io/dakmitra-data";
const HUB_ROUTING_CACHE_KEY = "dakmitra_hub_routing";
const ACTIVE_COCOON_CACHE_KEY = "dakmitra_active_cocoon";

const ICON_STAR_FILLED = `<svg height="18px" viewBox="0 0 24 24" width="18px" fill="currentColor"><path d="M12 17.27L18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z"/></svg>`;
const ICON_STAR_OUTLINE = `<svg height="18px" viewBox="0 0 24 24" width="18px" fill="currentColor"><path d="M22 9.24l-7.19-.62L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21 12 17.27 18.18 21l-1.63-7.03L22 9.24zM12 15.4l-3.76 2.27 1-4.28-3.32-2.88 4.38-.38L12 6.1l1.71 4.04 4.38.38-3.32 2.88 1 4.28L12 15.4z"/></svg>`;

// --- SHARED APPLICATION STATE ---
const APP_CONFIG_CACHE_KEY = "dakmitra_app_config";
const DEFAULT_APP_CONFIG = {
  require_user_approval: false,
  export_csv_enabled: true,
  export_excel_enabled: true,
  app_title: "DakMitra",
  app_tagline: "The Modern Postal Database",
  announcement_banner: { enabled: false, text: "", type: "info" },
  maintenance_mode: {
    enabled: false,
    message: "DakMitra is undergoing maintenance. Please check back shortly.",
  },
  support_contact: {
    email_enabled: true,
    email: "",
    phone_enabled: false,
    phone: "",
    whatsapp_enabled: false,
    whatsapp: "",
    note: "",
  },
  usage_plans_config: {
    mode: "track_only",
    exempt_admins: true,
    exempt_office_admins: false,
    offline_grace_hours: 48,
    max_offline_refills: 1,
    warn_threshold_pct: 80,
    contribution_bonus: {
      enabled: true,
      per_verify_lookups: 3,
      per_approved_edit_lookups: 10,
      per_approved_add_lookups: 15,
      max_daily_bonus_lookups: 50,
    },
    free_limits: {
      lookups: 40,
      learn: 30,
      ai_calls: 3,
      ref_downloads: 5,
    },
    pro_limits: {
      lookups: -1,
      learn: -1,
      ai_calls: 25,
      ref_downloads: 50,
    },
    pricing: {
      upi_id: "",
      upi_name: "DakMitra",
      plans: [
        { id: "pro_30d", label: "Monthly Pro", days: 30, price_inr: 49 },
        {
          id: "pro_90d",
          label: "Quarterly Pro",
          days: 90,
          price_inr: 129,
          badge: "Popular",
        },
        {
          id: "pro_365d",
          label: "Yearly Pro",
          days: 365,
          price_inr: 399,
          badge: "Best Value",
        },
      ],
    },
  },
  community_vote_threshold: 5,
};

let appConfig = { ...DEFAULT_APP_CONFIG };
try {
  const savedCfg = JSON.parse(localStorage.getItem(APP_CONFIG_CACHE_KEY));
  if (savedCfg && typeof savedCfg === "object") {
    appConfig = {
      ...DEFAULT_APP_CONFIG,
      ...savedCfg,
      announcement_banner: {
        ...DEFAULT_APP_CONFIG.announcement_banner,
        ...(savedCfg.announcement_banner || {}),
      },
      maintenance_mode: {
        ...DEFAULT_APP_CONFIG.maintenance_mode,
        ...(savedCfg.maintenance_mode || {}),
      },
      support_contact: {
        ...DEFAULT_APP_CONFIG.support_contact,
        ...(savedCfg.support_contact || {}),
      },
    };
  }
} catch (_) {}

function isConfigFlagEnabled(val, defaultVal = true) {
  if (val === undefined || val === null) return defaultVal;
  if (typeof val === "boolean") return val;
  if (typeof val === "string") {
    const s = val.trim().toLowerCase();
    if (s === "false" || s === "0" || s === "off" || s === "no") return false;
    if (s === "true" || s === "1" || s === "on" || s === "yes") return true;
  }
  return Boolean(val);
}

function canExportCSV() {
  return (
    isCurrentUserSuperadmin ||
    isConfigFlagEnabled(appConfig.export_csv_enabled, true)
  );
}

function canCopyResults() {
  return canExportCSV();
}

function canExportExcel() {
  return (
    isCurrentUserSuperadmin ||
    isConfigFlagEnabled(appConfig.export_excel_enabled, true)
  );
}

function getCommunityVoteThreshold() {
  return Math.max(1, Number(appConfig.community_vote_threshold) || 5);
}

function getSupportContactConfig() {
  const raw = appConfig.support_contact || {};
  const email = String(raw.email || "").trim();
  const phone = String(raw.phone || "").trim();
  const whatsapp = String(raw.whatsapp || "").trim();
  const note = String(raw.note || "").trim();

  const rawEmailEnabled = isConfigFlagEnabled(raw.email_enabled, true);
  const rawPhoneEnabled = isConfigFlagEnabled(raw.phone_enabled, false);
  const rawWhatsappEnabled = isConfigFlagEnabled(raw.whatsapp_enabled, false);

  const emailEnabled = rawEmailEnabled && Boolean(email);
  const phoneEnabled = rawPhoneEnabled && Boolean(phone);
  const whatsappEnabled = rawWhatsappEnabled && Boolean(whatsapp);

  return {
    rawEmailEnabled,
    rawPhoneEnabled,
    rawWhatsappEnabled,
    email,
    phone,
    whatsapp,
    note,
    emailEnabled,
    phoneEnabled,
    whatsappEnabled,
    hasAnyChannel: emailEnabled || phoneEnabled || whatsappEnabled,
  };
}

function getUsagePlansConfig() {
  const def = DEFAULT_APP_CONFIG.usage_plans_config;
  const raw =
    appConfig &&
    appConfig.usage_plans_config &&
    typeof appConfig.usage_plans_config === "object"
      ? appConfig.usage_plans_config
      : {};
  const modeRaw = String(raw.mode || def.mode).toLowerCase();
  const mode = ["off", "track_only", "soft_warn", "hard_limit"].includes(
    modeRaw
  )
    ? modeRaw
    : "track_only";

  return {
    ...def,
    ...raw,
    mode,
    exempt_admins: isConfigFlagEnabled(raw.exempt_admins, true),
    exempt_office_admins: isConfigFlagEnabled(raw.exempt_office_admins, false),
    offline_grace_hours: Math.max(
      1,
      Number(raw.offline_grace_hours) || def.offline_grace_hours
    ),
    max_offline_refills: Math.max(
      0,
      Number(raw.max_offline_refills ?? def.max_offline_refills)
    ),
    warn_threshold_pct: Math.min(
      99,
      Math.max(50, Number(raw.warn_threshold_pct) || def.warn_threshold_pct)
    ),
    contribution_bonus: {
      ...def.contribution_bonus,
      ...(raw.contribution_bonus || {}),
    },
    free_limits: {
      ...def.free_limits,
      ...(raw.free_limits || {}),
    },
    pro_limits: {
      ...def.pro_limits,
      ...(raw.pro_limits || {}),
    },
    pricing: {
      ...def.pricing,
      ...(raw.pricing || {}),
      plans:
        Array.isArray(raw.pricing?.plans) && raw.pricing.plans.length > 0
          ? raw.pricing.plans
          : def.pricing.plans,
    },
  };
}

let currentMode = "signin";
let isCurrentUserAdmin = false;
let isCurrentUserSuperadmin = false;
let currentUserId = null;
let currentUserOfficeId = null;
let currentUserOfficeAdminId = null;
let currentUserAdminHubId = null;

// --- ALL-INDIA COCOON, ROUTING & SCOPE STATE ---
let activeCocoon = null;
let hubRoutingBundle = null;
let indiaMetaCache = null;
let forwardingIndexCache = null;
let activeSearchScope = "local"; // "local" | "area:<id>" | "forwarding" | "explore"
let activeExploreDistrictCode = null;
let activeExploreDistrictMeta = null;
let activeExplorePostOffices = [];
let activeExploreDeliveryOffices = [];

try {
  const savedCocoon = JSON.parse(localStorage.getItem(ACTIVE_COCOON_CACHE_KEY));
  if (savedCocoon && typeof savedCocoon === "object") {
    activeCocoon = savedCocoon;
    currentUserAdminHubId = savedCocoon.admin_hub_id
      ? Number(savedCocoon.admin_hub_id)
      : null;
  }
} catch (_) {}

try {
  const savedRouting = JSON.parse(localStorage.getItem(HUB_ROUTING_CACHE_KEY));
  if (savedRouting && typeof savedRouting === "object") {
    hubRoutingBundle = savedRouting;
  }
} catch (_) {}

function canAdminOffice(officeId) {
  if (isCurrentUserSuperadmin || isCurrentUserAdmin) return true;
  if (
    currentUserOfficeAdminId === null ||
    currentUserOfficeAdminId === undefined ||
    officeId === null ||
    officeId === undefined ||
    officeId === ""
  ) {
    return false;
  }
  return Number(currentUserOfficeAdminId) === Number(officeId);
}

function getTrackedOfficeId() {
  const rawId =
    currentUserOfficeAdminId !== null &&
    currentUserOfficeAdminId !== undefined &&
    currentUserOfficeAdminId !== ""
      ? Number(currentUserOfficeAdminId)
      : currentUserOfficeId !== null &&
        currentUserOfficeId !== undefined &&
        currentUserOfficeId !== ""
      ? Number(currentUserOfficeId)
      : null;

  if (!Number.isFinite(rawId) || rawId <= 0) return null;

  if (typeof getDeliveryOfficeById === "function") {
    const rec = getDeliveryOfficeById(rawId);
    if (rec) {
      return rec.is_home_hub ? null : Number(rec.id);
    }
  }

  // Fallback before delivery_offices cache loads (0ms boot): exclude RMS / sorting hubs
  try {
    const prof = JSON.parse(localStorage.getItem("dakmitra_cached_profile"));
    const oType = String(prof?.office_type || "").toUpperCase();
    if (isSortingHubType(oType)) return null;
  } catch (_) {}

  return rawId;
}

const DUTY_HUB_PREF_PREFIX = "dakmitra_duty_hub_";

function isSortingHubType(type) {
  const t = String(type || "")
    .trim()
    .toUpperCase();
  return (
    t === "RMS" || t === "NSH" || t === "ICH" || t === "L1_PH" || t === "L2_PH"
  );
}

function getTrackedOfficeName() {
  const targetId = getTrackedOfficeId();
  if (!targetId) return "";
  if (typeof getDeliveryOfficeById === "function") {
    const rec = getDeliveryOfficeById(targetId);
    if (rec && !rec.is_home_hub && rec.office_name) {
      return rec.office_name;
    }
  }
  try {
    const prof = JSON.parse(localStorage.getItem("dakmitra_cached_profile"));
    if (prof && Number(prof.office_id) === targetId && prof.office_name) {
      return String(prof.office_name).trim();
    }
  } catch (_) {}
  return "";
}

function getSavedDutyHubId(uid = null) {
  const targetUid = uid || currentUserId;
  if (!targetUid) return null;
  try {
    const raw = localStorage.getItem(`${DUTY_HUB_PREF_PREFIX}${targetUid}`);
    const num = Number(raw);
    return Number.isFinite(num) && num > 0 ? num : null;
  } catch (_) {
    return null;
  }
}

function saveDutyHubId(hubId, uid = null) {
  const targetUid = uid || currentUserId;
  if (!targetUid) return;
  try {
    if (Number.isFinite(Number(hubId)) && Number(hubId) > 0) {
      localStorage.setItem(
        `${DUTY_HUB_PREF_PREFIX}${targetUid}`,
        String(Number(hubId))
      );
    } else {
      localStorage.removeItem(`${DUTY_HUB_PREF_PREFIX}${targetUid}`);
    }
  } catch (_) {}
}

function getAvailableDutyHubs() {
  const list = Array.isArray(activeCocoon?.rms_hubs)
    ? activeCocoon.rms_hubs
    : [];
  return list.filter((h) => h && Number(h.sorting_hub_id) > 0);
}

function applyDutyBranchToCocoonObj(baseCocoon, targetHubId) {
  if (!baseCocoon || typeof baseCocoon !== "object") return null;
  const copy = { ...baseCocoon };
  const baseUnion = Array.isArray(copy.rms_all_districts)
    ? copy.rms_all_districts
    : Array.isArray(copy.cocoon_districts)
    ? copy.cocoon_districts
    : [];
  copy.rms_all_districts = Array.from(
    new Set(
      baseUnion.map((d) => Number(d)).filter((d) => Number.isFinite(d) && d > 0)
    )
  ).sort((a, b) => a - b);

  const hubs = Array.isArray(copy.rms_hubs) ? copy.rms_hubs : [];
  if (hubs.length === 0) return copy;

  const chosenId = Number(targetHubId || copy.sorting_hub_id || 0);
  const chosen =
    hubs.find((h) => Number(h.sorting_hub_id) === chosenId) ||
    hubs.find(
      (h) => Number(h.sorting_hub_id) === Number(copy.sorting_hub_id)
    ) ||
    hubs[0];
  if (!chosen) return copy;

  const branchDcs = Array.isArray(chosen.districts)
    ? chosen.districts
        .map((d) => Number(d))
        .filter((d) => Number.isFinite(d) && d > 0)
    : [];

  copy.sorting_hub_id = Number(chosen.sorting_hub_id);
  copy.hub_code = chosen.hub_code || copy.hub_code;
  copy.hub_name = chosen.hub_name || copy.hub_name;
  copy.hub_stream = chosen.hub_stream || "MAIL";
  copy.hub_tier = chosen.hub_tier || copy.hub_tier;
  copy.hub_type = chosen.hub_type || copy.hub_type;
  copy.circle_code = chosen.circle_code || copy.circle_code;
  copy.parent_t1_hub_id = chosen.parent_t1_hub_id ?? null;
  copy.parent_t1_code = chosen.parent_t1_code ?? null;
  copy.parent_t1_name = chosen.parent_t1_name ?? null;
  copy.areas = Array.isArray(chosen.areas) ? chosen.areas : [];
  if (branchDcs.length > 0) {
    copy.cocoon_districts = branchDcs;
  }
  return copy;
}

function setActiveCocoon(cocoonObj) {
  if (cocoonObj && typeof cocoonObj === "object") {
    const savedId = getSavedDutyHubId();
    activeCocoon = applyDutyBranchToCocoonObj(cocoonObj, savedId);
  } else {
    activeCocoon = null;
  }
  currentUserAdminHubId = activeCocoon?.admin_hub_id
    ? Number(activeCocoon.admin_hub_id)
    : null;
  try {
    if (activeCocoon) {
      localStorage.setItem(
        ACTIVE_COCOON_CACHE_KEY,
        JSON.stringify(activeCocoon)
      );
    } else {
      localStorage.removeItem(ACTIVE_COCOON_CACHE_KEY);
    }
  } catch (_) {}
}

function getSyncCocoonDistricts() {
  const activeDcs = getActiveCocoonDistricts();
  const unionDcs = Array.isArray(activeCocoon?.rms_all_districts)
    ? activeCocoon.rms_all_districts
        .map((d) => Number(d))
        .filter((d) => Number.isFinite(d) && d > 0)
    : [];
  const merged = Array.from(new Set([...unionDcs, ...activeDcs])).sort(
    (a, b) => a - b
  );
  return merged.length > 0 ? merged : activeDcs;
}

async function switchActiveDutyHub(hubId) {
  const targetId = Number(hubId);
  if (!Number.isFinite(targetId) || targetId <= 0 || !activeCocoon) return;
  const hubs = getAvailableDutyHubs();
  const target = hubs.find((h) => Number(h.sorting_hub_id) === targetId);
  if (!target) return;
  if (Number(activeCocoon.sorting_hub_id) === targetId) return;

  saveDutyHubId(targetId);
  setActiveCocoon(activeCocoon);
  activeSearchScope = "local";
  window.activeForwardingStream =
    activeCocoon.hub_stream === "PARCEL" ? "PARCEL" : "MAIL";

  if (typeof dmFeedback === "function") dmFeedback("toggle");
  if (typeof renderSearchScopeBar === "function") renderSearchScopeBar();
  if (typeof renderDutyOrientationUI === "function") renderDutyOrientationUI();

  if (typeof ensureActiveCocoonPacksLoaded === "function") {
    const missingPack = getActiveCocoonDistricts().some(
      (dc) =>
        typeof loadedDistrictPacksMap !== "undefined" &&
        !loadedDistrictPacksMap.has(dc)
    );
    if (missingPack) {
      await ensureActiveCocoonPacksLoaded(false);
    }
  }

  if (typeof rebuildMergedCocoonData === "function") {
    rebuildMergedCocoonData();
  }
  if (typeof initializeSearchAndRender === "function") {
    initializeSearchAndRender(true);
  }
  if (typeof onLearnDatabaseUpdated === "function") {
    onLearnDatabaseUpdated();
  }
  if (navigator.onLine && typeof fetchFromServerBackground === "function") {
    fetchFromServerBackground(false, false);
  }
  if (typeof showToast === "function") {
    const icon = activeCocoon.hub_stream === "PARCEL" ? "📦" : "✉️";
    showToast(`${icon} Oriented to ${activeCocoon.hub_name}`, "success");
  }
}

function setHubRoutingBundle(bundleObj) {
  hubRoutingBundle =
    bundleObj && typeof bundleObj === "object" ? bundleObj : null;
  try {
    if (hubRoutingBundle) {
      localStorage.setItem(
        HUB_ROUTING_CACHE_KEY,
        JSON.stringify(hubRoutingBundle)
      );
    } else {
      localStorage.removeItem(HUB_ROUTING_CACHE_KEY);
    }
  } catch (_) {}
}

function getActiveCocoonDistricts() {
  if (
    Array.isArray(activeCocoon?.cocoon_districts) &&
    activeCocoon.cocoon_districts.length > 0
  ) {
    return activeCocoon.cocoon_districts
      .map((d) => Number(d))
      .filter((d) => Number.isFinite(d) && d > 0);
  }
  const homeDc = Number(activeCocoon?.home_district_code);
  if (Number.isFinite(homeDc) && homeDc > 0) return [homeDc];
  return [];
}

function isDistrictInActiveCocoon(districtCode) {
  if (isCurrentUserSuperadmin) return true;
  const dc = Number(districtCode);
  if (!Number.isFinite(dc) || dc <= 0) return true;
  const dcs = getActiveCocoonDistricts();
  if (dcs.length === 0) return true;
  return dcs.includes(dc);
}

function getActiveCocoonLocalAreas() {
  const areas = Array.isArray(activeCocoon?.areas) ? activeCocoon.areas : [];
  return areas.filter((a) => a && a.type === "LOCAL");
}

function getSortingAreaForDistrict(districtCode) {
  const dc = Number(districtCode);
  if (!Number.isFinite(dc) || dc <= 0) return null;
  const areas = getActiveCocoonLocalAreas();
  for (let i = 0; i < areas.length; i++) {
    const a = areas[i];
    if (
      Array.isArray(a.districts) &&
      a.districts.some((d) => Number(d) === dc)
    ) {
      return a;
    }
  }
  return null;
}

function getDistrictBasePackMode(districtCode) {
  const dc = Number(districtCode);
  if (!Number.isFinite(dc) || dc <= 0) return "MERGE";
  const entry = hubRoutingBundle?.district_modes?.[String(dc)];
  if (entry && (entry.mode === "SUPABASE_ONLY" || entry.mode === "MERGE")) {
    return entry.mode;
  }
  if (dc === 170 || dc === 184) return "SUPABASE_ONLY";
  return "MERGE";
}

function getDistrictPackVersion(districtCode) {
  const dc = Number(districtCode);
  const entry = hubRoutingBundle?.district_modes?.[String(dc)];
  const v = Number(entry?.v);
  return Number.isFinite(v) && v >= 1 ? v : 1;
}

function isRecordReadOnly(row) {
  if (activeSearchScope === "explore" || activeSearchScope === "forwarding") {
    return true;
  }
  if (!row || typeof row !== "object") return false;
  if (row._readOnly) return true;
  if (isCurrentUserSuperadmin) return false;
  const dc = Number(row.district_code);
  if (Number.isFinite(dc) && dc > 0) {
    return !isDistrictInActiveCocoon(dc);
  }
  return false;
}

let cachedPostOffices = [];
let currentFilteredData = [];
let cachedDeliveryOffices = [];
let deliveryOfficeByIdMap = new Map();
let deliveryOfficeByKeyMap = new Map();
let cachedBranchOfficeStaff = [];
let branchOfficeStaffByPoIdMap = new Map();
let cachedDuplicateResolutions = [];
let duplicateResolutionByKeyMap = new Map();
let cachedRefIndex = { batches: [], links: [] };
let postOfficeRefsByPoIdMap = new Map();
let cachedOfficeMnemonics = [];
let officeMnemonicByOfficeIdMap = new Map();
let cachedPostOfficeDetails = [];
let postOfficeDetailsByPoIdMap = new Map();
let viewMode = "list";

// Navigation order for swipe gestures
const viewOrder = ["learn", "directory", "search", "approvals", "upload"];

// Directory state
let directoryGroupedData = [];
let directoryFilteredData = [];
let directoryCurrentPage = 0;
const DIRECTORY_PAGE_SIZE = 6;
let directoryObserver = null;

// Approvals state & in-memory cache
const APPROVALS_PAGE_SIZE = 5;
let currentApprovalTab = "pending";
let approvalsObserver = null;
let isApprovalsLoading = false;

function createEmptyApprovalsCacheEntry() {
  return {
    html: "",
    page: 0,
    totalCount: 0,
    initialHasMore: true,
    loaded: false,
  };
}

let approvalsCache = {
  pending: createEmptyApprovalsCacheEntry(),
  resolved: createEmptyApprovalsCacheEntry(),
};

function invalidateApprovalsCache() {
  approvalsCache.pending = createEmptyApprovalsCacheEntry();
  approvalsCache.resolved = createEmptyApprovalsCacheEntry();
  if (typeof invalidateContributionsCache === "function") {
    invalidateContributionsCache();
  }
}
