// =========================================================
// 10-SETTINGS-BOOT.JS — Settings, Admin UI, Export & App Boot
// =========================================================

// --- SETTINGS & PREFERENCES ---
function syncSettingsViewSwitchUI(mode) {
  const isTable = mode === "table";
  document
    .getElementById("settings-view-list-btn")
    ?.classList.toggle("active", !isTable);
  document
    .getElementById("settings-view-table-btn")
    ?.classList.toggle("active", isTable);
  document
    .getElementById("settings-default-view-switch")
    ?.classList.toggle("is-table", isTable);
}

function updateSettingsStatusUI() {
  const rows = Array.isArray(cachedPostOffices) ? cachedPostOffices : [];
  const addrEl = document.getElementById("settings-stat-addresses");
  const offEl = document.getElementById("settings-stat-offices");
  const pillEl = document.getElementById("settings-network-pill");

  if (addrEl) addrEl.textContent = String(rows.length);
  if (offEl) {
    offEl.textContent = String(
      new Set(rows.map((o) => o.Office).filter(Boolean)).size
    );
  }
  if (pillEl) {
    const online = navigator.onLine;
    pillEl.textContent = online ? "Online" : "Offline";
    pillEl.classList.toggle("is-offline", !online);
  }
  if (typeof syncSettingsThemeUI === "function") {
    syncSettingsThemeUI(localStorage.getItem("app-theme") || "system");
  }
  if (typeof syncSettingsSensoryUI === "function") {
    syncSettingsSensoryUI();
  }
  if (typeof updateReferenceFilesCacheUI === "function") {
    updateReferenceFilesCacheUI();
  }
  if (typeof renderUsagePlanUI === "function") {
    renderUsagePlanUI();
  }
}

function syncSettingsSensoryUI() {
  if (typeof getSensoryPrefs !== "function") return;
  const prefs = getSensoryPrefs();

  const hIdx =
    prefs.haptics === "light" ? 1 : prefs.haptics === "strong" ? 2 : 0;
  const hTabs = document.getElementById("settings-haptics-tabs");
  if (hTabs) {
    hTabs.classList.toggle("is-tab-1", hIdx === 1);
    hTabs.classList.toggle("is-tab-2", hIdx === 2);
  }
  ["off", "light", "strong"].forEach((val) => {
    document
      .getElementById(`haptics-opt-${val}`)
      ?.classList.toggle("active", prefs.haptics === val);
  });

  const sIdx = prefs.sfx === "quiz" ? 1 : prefs.sfx === "all" ? 2 : 0;
  const sTabs = document.getElementById("settings-sfx-tabs");
  if (sTabs) {
    sTabs.classList.toggle("is-tab-1", sIdx === 1);
    sTabs.classList.toggle("is-tab-2", sIdx === 2);
  }
  ["off", "quiz", "all"].forEach((val) => {
    document
      .getElementById(`sfx-opt-${val}`)
      ?.classList.toggle("active", prefs.sfx === val);
  });

  const mIdx = prefs.music === "learn" ? 1 : prefs.music === "all" ? 2 : 0;
  const mTabs = document.getElementById("settings-music-tabs");
  if (mTabs) {
    mTabs.classList.toggle("is-tab-1", mIdx === 1);
    mTabs.classList.toggle("is-tab-2", mIdx === 2);
  }
  ["off", "learn", "all"].forEach((val) => {
    document
      .getElementById(`music-opt-${val}`)
      ?.classList.toggle("active", prefs.music === val);
  });
}

function saveSensorySetting(key, value) {
  if (typeof setSensoryPref !== "function") return;
  setSensoryPref(key, value);
  syncSettingsSensoryUI();

  if (key === "haptics") {
    if (value !== "off") dmHaptic("toggle");
  } else if (key === "sfx") {
    dmHaptic("tap");
    if (value !== "off") dmPlaySfx("toggle", { force: true });
  } else if (key === "music") {
    dmHaptic("tap");
    if (value === "learn") dmPlaySfx("jingle_start", { force: true });
  }
}

window.addEventListener("online", updateSettingsStatusUI);
window.addEventListener("offline", updateSettingsStatusUI);

function saveDefaultView(mode) {
  localStorage.setItem("dakmitra_default_view", mode);
  syncSettingsViewSwitchUI(mode);
  setViewMode(mode);
  showToast("👁️ Default view saved!");
}

function saveExportMode(mode) {
  localStorage.setItem("dakmitra_export_mode", mode);
  const toggle = document.getElementById("export-mode-toggle");
  if (toggle) toggle.checked = mode !== "hide";
  applyExportMode(mode);
  showToast("⚙️ Export button preference saved!");
}

function applyExportMode(mode) {
  const exportGroup = document.getElementById("export-toolbar-group");
  if (!exportGroup) return;

  const allowAnyToolbarExport = canCopyResults() || canExportCSV();
  if (!allowAnyToolbarExport) {
    exportGroup.style.display = "none";
    return;
  }
  exportGroup.style.display = mode === "hide" ? "none" : "flex";
}

function clearAppCache() {
  showCustomConfirm(
    "Clear Cache?",
    "This will reset your recent searches and cached copies. Your database records on the server are safe.",
    "Clear Cache",
    () => {
      localStorage.removeItem(HISTORY_KEY);
      localStorage.removeItem("dakmitra_default_view");
      localStorage.removeItem("dakmitra_offline_db");
      localStorage.removeItem(BOOT_SNAPSHOT_CACHE_KEY);
      if (typeof resetOfflineDbHydratedFlag === "function") {
        resetOfflineDbHydratedFlag();
      }
      localStorage.removeItem(DELIVERY_OFFICES_CACHE_KEY);
      localStorage.removeItem(BRANCH_OFFICE_STAFF_CACHE_KEY);
      localStorage.removeItem(DUPLICATE_RESOLUTIONS_CACHE_KEY);
      localStorage.removeItem(POST_OFFICE_REF_INDEX_CACHE_KEY);
      localStorage.removeItem(OFFICE_MNEMONICS_CACHE_KEY);
      if (typeof PO_DETAILS_CACHE_KEY !== "undefined") {
        localStorage.removeItem(PO_DETAILS_CACHE_KEY);
      }
      localStorage.removeItem("dakmitra_offline_office_staff");
      localStorage.removeItem("dakmitra_sync_meta");
      if (typeof HUB_ROUTING_CACHE_KEY !== "undefined") {
        localStorage.removeItem(HUB_ROUTING_CACHE_KEY);
      }
      if (typeof setHubRoutingBundle === "function") {
        setHubRoutingBundle(null);
      }
      if (typeof loadedDistrictPacksMap !== "undefined") {
        loadedDistrictPacksMap.clear();
      }
      if (typeof supabaseDeliveryOfficesRaw !== "undefined") {
        supabaseDeliveryOfficesRaw = [];
      }
      if (typeof supabasePostOfficesRaw !== "undefined") {
        supabasePostOfficesRaw = [];
      }
      indiaMetaCache = null;
      forwardingIndexCache = null;
      activeSearchScope = "local";
      activeExploreDistrictCode = null;
      activeExploreDistrictMeta = null;
      activeExplorePostOffices = [];
      activeExploreDeliveryOffices = [];
      if (typeof renderSearchScopeBar === "function") {
        renderSearchScopeBar();
      }
      cachedDeliveryOffices = [];
      cachedBranchOfficeStaff = [];
      cachedDuplicateResolutions = [];
      cachedOfficeMnemonics = [];
      if (typeof cachedPostOfficeDetails !== "undefined") {
        cachedPostOfficeDetails = [];
      }
      deliveryOfficeByIdMap.clear();
      deliveryOfficeByKeyMap.clear();
      branchOfficeStaffByPoIdMap.clear();
      duplicateResolutionByKeyMap.clear();
      officeMnemonicByOfficeIdMap.clear();
      if (typeof postOfficeDetailsByPoIdMap !== "undefined") {
        postOfficeDetailsByPoIdMap = new Map();
      }
      if (typeof resetPostOfficeRefIndexMemory === "function") {
        resetPostOfficeRefIndexMemory();
      } else {
        cachedRefIndex = { batches: [], links: [] };
        postOfficeRefsByPoIdMap.clear();
      }
      localStorage.removeItem("dakmitra_members_cache");
      localStorage.removeItem("dakmitra_feedback_cache");
      localStorage.removeItem("dakmitra_learning_leaderboard_cache");
      localStorage.removeItem("dakmitra_contrib_lb_cache");
      if (typeof getMyContribStorageKey === "function") {
        localStorage.removeItem(getMyContribStorageKey());
      }
      localStorage.removeItem("dakmitra_approvals_cache_pending");
      localStorage.removeItem("dakmitra_approvals_cache_resolved");
      localStorage.removeItem("dakmitra_ai_search_cache");
      if (typeof aiMemoryCache !== "undefined") aiMemoryCache = {};
      clearAllCachedRecordHistories();

      if (typeof membersDirectoryData !== "undefined") {
        membersDirectoryData = [];
        membersDirectoryLoaded = false;
      }
      if (typeof userProfileCache !== "undefined") userProfileCache.clear();
      if (typeof invalidateFeedbackCache === "function") {
        invalidateFeedbackCache();
      }
      if (typeof learnLeaderboardMemCache !== "undefined") {
        learnLeaderboardMemCache = { ts: 0, rows: null };
      }
      if (typeof invalidateContributionsCache === "function") {
        invalidateContributionsCache();
      }
      if (typeof clearBatchReferenceUrlCache === "function") {
        clearBatchReferenceUrlCache();
      }
      if (typeof pastBatchSummaryCache !== "undefined") {
        pastBatchSummaryCache.clear();
      }
      if (typeof clearReferenceFilesCache === "function") {
        clearReferenceFilesCache();
      } else if ("caches" in window) {
        caches.delete("dakmitra-batch-refs-v1").catch(() => {});
      }

      loadSearchHistory();
      invalidateApprovalsCache();
      window.markViewDirty?.([
        "search",
        "directory",
        "approvals",
        "members",
        "favorites",
        "feedback",
        "learn",
      ]);
      const clearBtn = document.getElementById("clear-cache-btn");
      if (clearBtn) {
        setButtonState(clearBtn, "success", "Cache Cleared!");
        setTimeout(() => setButtonState(clearBtn, "idle"), 1600);
      }

      const clearIdbPromise =
        typeof dmCacheClearAll === "function"
          ? dmCacheClearAll().catch(() => {})
          : Promise.resolve();

      clearIdbPromise.then(() => {
        if (navigator.onLine) {
          showToast("🧹 Cache cleared! Refreshing offline copy...");
          const bootRefresh =
            typeof fetchBootState === "function"
              ? fetchBootState().catch(() => null)
              : Promise.resolve(null);
          bootRefresh.then(() => fetchAllPostOffices(true, { full: true }));
        } else {
          showToast("🧹 Cache cleared!");
        }
      });
    }
  );
}

async function syncDatabase() {
  if (!(await ensureOnline("Connect to internet to sync database."))) return;
  const syncBtn = document.getElementById("sync-db-btn");
  if (!syncBtn) return;

  setButtonState(syncBtn, "loading", "Syncing...");
  const [success] = await Promise.all([
    fetchAllPostOffices(true, { full: true }),
    fetchAndApplyAppConfig(),
  ]);

  if (success) {
    setButtonState(syncBtn, "success", "Synced");
    showToast("🔄 Database synced successfully!");
    updateSettingsStatusUI();
    invalidateApprovalsCache();
    setTimeout(() => setButtonState(syncBtn, "idle"), 1800);
  } else {
    setButtonState(syncBtn, "idle");
    showToast("⚠️ Sync failed. Try again later.");
  }
}

// --- ADMIN & SUPERADMIN ROLE CHECK + LIVE CMS CONFIG ---
async function checkIfSuperadmin(userId) {
  try {
    const { data } = await supabaseClient
      .from("superadmins")
      .select("id")
      .eq("id", userId)
      .maybeSingle();

    return !!data;
  } catch (err) {
    return false;
  }
}

async function checkIfAdmin(userId) {
  try {
    const { data } = await supabaseClient
      .from("admins")
      .select("id")
      .eq("id", userId)
      .maybeSingle();

    return !!data;
  } catch (err) {
    return false;
  }
}

function applyAdminUI() {
  if (typeof syncUploadAdminUI === "function") syncUploadAdminUI();

  const superadminNav = document.getElementById("nav-superadmin");
  if (superadminNav) {
    superadminNav.classList.toggle("hidden", !isCurrentUserSuperadmin);
  }

  const topAlertsBtn = document.getElementById("top-alerts-btn");
  if (topAlertsBtn) {
    topAlertsBtn.classList.toggle("hidden", !isCurrentUserSuperadmin);
  }

  if (typeof updateOfficeAdminNotifBadges === "function") {
    updateOfficeAdminNotifBadges();
  }
  if (typeof syncSearchMyOfficeChipUI === "function") {
    syncSearchMyOfficeChipUI();
  }
  if (typeof syncDirectoryMyOfficeChipUI === "function") {
    syncDirectoryMyOfficeChipUI();
  }

  applyAppConfigUI();
}

function applyAppConfigUI() {
  const title = String(appConfig.app_title || "DakMitra").trim() || "DakMitra";
  const tagline =
    String(appConfig.app_tagline || "The Modern Postal Database").trim() ||
    "The Modern Postal Database";

  document.title = title;
  const appBarTitle = document.querySelector(".app-bar h1");
  const authTitle = document.querySelector("#auth-view h1");
  const splashTitle = document.querySelector(".splash-title");
  const taglineEl = document.querySelector(".auth-tagline-pill");
  if (typeof updateAppBarHeader === "function") {
    updateAppBarHeader();
  } else if (appBarTitle) {
    appBarTitle.textContent = title;
  }
  if (authTitle) authTitle.textContent = title;
  if (splashTitle) splashTitle.textContent = title;
  if (taglineEl) taglineEl.textContent = tagline;

  const voteThresholdText = String(getCommunityVoteThreshold());
  document.querySelectorAll("[data-help-vote-threshold]").forEach((el) => {
    el.textContent = voteThresholdText;
  });

  // Enforce Copy & CSV export visibility (Superadmin always allowed)
  const copyBtn = document.querySelector(
    '#export-toolbar-group button[onclick*="copyResults"]'
  );
  if (copyBtn) {
    copyBtn.style.display = canCopyResults() ? "" : "none";
  }

  const csvBtn = document.querySelector(
    '#export-toolbar-group button[onclick*="exportCSV"]'
  );
  if (csvBtn) {
    csvBtn.style.display = canExportCSV() ? "" : "none";
  }

  const exportModeRow = document.getElementById("settings-export-mode-row");
  if (exportModeRow) {
    exportModeRow.style.display =
      canCopyResults() || canExportCSV() ? "flex" : "none";
  }
  applyExportMode(localStorage.getItem("dakmitra_export_mode") || "show");

  // Enforce Full Database Excel export row visibility (Superadmin always allowed)
  const exportExcelRow = document.getElementById("settings-export-excel-row");
  if (exportExcelRow) {
    exportExcelRow.style.display = canExportExcel() ? "flex" : "none";
  }

  // Global Announcement Banner
  const bannerEl = document.getElementById("global-announcement-banner");
  const bannerTextEl = document.getElementById("global-announcement-text");
  const banner = appConfig.announcement_banner || {};
  if (bannerEl && bannerTextEl) {
    const showBanner = Boolean(
      banner.enabled && String(banner.text || "").trim()
    );
    bannerEl.classList.toggle("hidden", !showBanner);
    if (showBanner) {
      bannerEl.dataset.type = banner.type || "info";
      bannerTextEl.textContent = String(banner.text).trim();
    }
  }

  // Maintenance Mode Lock (Superadmin bypasses)
  const maintOverlay = document.getElementById("maintenance-overlay");
  const maintMsg = document.getElementById("maintenance-message");
  const maint = appConfig.maintenance_mode || {};
  const isLoggedIn = !document
    .getElementById("dashboard-view")
    ?.classList.contains("hidden");
  if (maintOverlay) {
    const showMaint =
      isLoggedIn && Boolean(maint.enabled) && !isCurrentUserSuperadmin;
    maintOverlay.classList.toggle("show", showMaint);
    if (maintMsg) {
      maintMsg.textContent =
        maint.message ||
        "DakMitra is undergoing maintenance. Please check back shortly.";
    }
  }

  renderSupportContactUI();
  window.onUsageStateUpdated?.();
}

function applyRawAppSettingsMap(settingsMap, shouldApplyUI = true) {
  if (!settingsMap || typeof settingsMap !== "object") return appConfig;
  const next = { ...DEFAULT_APP_CONFIG, ...settingsMap };
  next.announcement_banner = {
    ...DEFAULT_APP_CONFIG.announcement_banner,
    ...(next.announcement_banner || {}),
  };
  next.maintenance_mode = {
    ...DEFAULT_APP_CONFIG.maintenance_mode,
    ...(next.maintenance_mode || {}),
  };
  next.support_contact = {
    ...DEFAULT_APP_CONFIG.support_contact,
    ...(next.support_contact || {}),
  };

  appConfig = next;
  try {
    localStorage.setItem(APP_CONFIG_CACHE_KEY, JSON.stringify(appConfig));
  } catch (_) {}

  if (shouldApplyUI) {
    applyAppConfigUI();
    if (
      isCurrentUserSuperadmin &&
      document
        .getElementById("view-superadmin")
        ?.classList.contains("active") &&
      typeof syncSuperadminControlsUI === "function"
    ) {
      syncSuperadminControlsUI();
    }
  }
  return appConfig;
}

async function fetchAndApplyAppConfig() {
  if (!navigator.onLine || !supabaseClient) {
    applyAppConfigUI();
    return appConfig;
  }
  try {
    const { data, error } = await supabaseClient
      .from("app_settings")
      .select("key, value");
    if (error) {
      console.warn("app_settings read error (check RLS):", error.message);
      applyAppConfigUI();
      return appConfig;
    }
    if (!Array.isArray(data) || data.length === 0) {
      console.warn("app_settings returned 0 rows (check SELECT RLS policy).");
      applyAppConfigUI();
      return appConfig;
    }

    const map = {};
    data.forEach((row) => {
      if (row && row.key) map[row.key] = row.value;
    });
    applyRawAppSettingsMap(map, true);
  } catch (err) {
    console.warn("App config fetch failed:", err?.message || err);
  }
  return appConfig;
}

// --- CMS-MANAGED DIRECT SUPPORT CHANNELS (HELP & SIGN-IN) ---
function buildSupportPrefillMessage(context = "help") {
  const isAuth = context === "auth";
  const subject = isAuth ? "DakMitra Sign-In Help" : "DakMitra Support Request";

  const versionLine = `App: DakMitra v${APP_VERSION} (#${APP_BUILD_CODE})`;
  const details = [];

  if (isAuth) {
    const typedEmail = document.getElementById("email")?.value.trim();
    if (typedEmail) details.push(`Email: ${typedEmail}`);
    details.push(versionLine);
    return {
      subject,
      body:
        `Hi DakMitra Support,\n\nI need help signing in (login / device lock / approval):\n\n\n---\n` +
        details.join("\n"),
    };
  }

  let profile = null;
  try {
    profile = JSON.parse(localStorage.getItem("dakmitra_cached_profile"));
  } catch (_) {}

  if (profile?.name) details.push(`Name: ${profile.name}`);
  if (profile?.employee_id) details.push(`Employee ID: ${profile.employee_id}`);
  if (profile?.email) details.push(`Email: ${profile.email}`);
  details.push(versionLine);

  return {
    subject,
    body:
      `Hi DakMitra Support,\n\nI need help with:\n\n\n---\n` +
      details.join("\n"),
  };
}

function buildSupportChannelsHTML(context = "help") {
  const cfg = getSupportContactConfig();

  if (!cfg.hasAnyChannel) {
    return context === "auth"
      ? `<div class="list-empty" style="margin: 0; padding: 20px 14px; font-size: 13px;">Direct support is not configured yet. Please contact your office admin.</div>`
      : `<div class="list-empty" style="margin: 0; padding: 20px 14px; font-size: 13px;">Direct contact channels are currently turned off. Please use <strong>Report &amp; Suggest</strong> below.</div>`;
  }

  const safeCtx = escapeForOnclick(context);
  const rows = [];

  if (cfg.emailEnabled) {
    rows.push(`
      <div class="support-channel-row">
        <div class="support-channel-main">
          <span class="support-channel-icon is-email" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"></path>
              <polyline points="22,6 12,13 2,6"></polyline>
            </svg>
          </span>
          <div class="support-channel-info">
            <span>Email Support</span>
            <strong>${escapeHTML(cfg.email)}</strong>
          </div>
        </div>
        <div class="support-channel-actions">
          <button type="button" class="dm-btn dm-btn-primary-soft dm-btn-sm" onclick="openSupportEmail('${safeCtx}')">
            ✉️ Email
          </button>
          <button type="button" class="dm-btn dm-btn-secondary dm-btn-sm" onclick="copySupportValue('${escapeForOnclick(
            cfg.email
          )}', 'Support email')" title="Copy email address">
            📋 Copy
          </button>
        </div>
      </div>`);
  }

  if (cfg.whatsappEnabled) {
    rows.push(`
      <div class="support-channel-row">
        <div class="support-channel-main">
          <span class="support-channel-icon is-whatsapp" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"></path>
            </svg>
          </span>
          <div class="support-channel-info">
            <span>WhatsApp</span>
            <strong>${escapeHTML(cfg.whatsapp)}</strong>
          </div>
        </div>
        <div class="support-channel-actions">
          <button type="button" class="dm-btn dm-btn-success-soft dm-btn-sm" onclick="openSupportWhatsApp('${safeCtx}')">
            💬 Chat
          </button>
        </div>
      </div>`);
  }

  if (cfg.phoneEnabled) {
    const cleanTel = cfg.phone.replace(/[^\d+]/g, "");
    rows.push(`
      <div class="support-channel-row">
        <div class="support-channel-main">
          <span class="support-channel-icon is-phone" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"></path>
            </svg>
          </span>
          <div class="support-channel-info">
            <span>Phone Support</span>
            <strong>${escapeHTML(cfg.phone)}</strong>
          </div>
        </div>
        <div class="support-channel-actions">
          <a href="tel:${escapeHTML(
            cleanTel
          )}" class="dm-btn dm-btn-primary-soft dm-btn-sm" style="text-decoration: none;">
            📞 Call
          </a>
        </div>
      </div>`);
  }

  const noteHtml = cfg.note
    ? `<div class="support-note-box">ℹ️ ${escapeHTML(cfg.note)}</div>`
    : "";

  const diagHintHtml =
    cfg.emailEnabled || cfg.whatsappEnabled
      ? `<div class="support-diag-hint">Pre-fills your account and app version automatically so issues can be resolved faster.</div>`
      : "";

  return `${noteHtml}<div class="support-channels-list">${rows.join(
    ""
  )}</div>${diagHintHtml}`;
}

function renderSupportContactUI() {
  const cfg = getSupportContactConfig();

  const helpBody = document.getElementById("help-direct-support-body");
  if (helpBody) {
    helpBody.innerHTML = buildSupportChannelsHTML("help");
  }

  const authWrap = document.getElementById("auth-help-wrap");
  if (authWrap) {
    authWrap.classList.toggle("hidden", !cfg.hasAnyChannel);
  }

  const modalOverlay = document.getElementById("support-modal-overlay");
  if (modalOverlay && modalOverlay.classList.contains("show")) {
    const ctx = modalOverlay.dataset.supportContext || "auth";
    const modalBody = document.getElementById("support-modal-body");
    if (modalBody) modalBody.innerHTML = buildSupportChannelsHTML(ctx);
  }
}

function openSupportModal(context = "auth") {
  const overlay =
    typeof ensureModalMounted === "function"
      ? ensureModalMounted("support-modal-overlay")
      : document.getElementById("support-modal-overlay");
  const body = document.getElementById("support-modal-body");
  const sub = document.getElementById("support-modal-subtitle");
  if (!overlay || !body) return;

  overlay.dataset.supportContext = context;
  if (sub) {
    sub.textContent =
      context === "auth"
        ? "Stuck on login, device lock, or approval?"
        : "Reach out directly for account or urgent help";
  }
  body.innerHTML = buildSupportChannelsHTML(context);
  overlay.classList.add("show");
}

function closeSupportModal() {
  document.getElementById("support-modal-overlay")?.classList.remove("show");
}

function openSupportEmail(context = "help") {
  const cfg = getSupportContactConfig();
  if (!cfg.emailEnabled) return;
  const { subject, body } = buildSupportPrefillMessage(context);
  window.location.href = `mailto:${cfg.email}?subject=${encodeURIComponent(
    subject
  )}&body=${encodeURIComponent(body)}`;
}

function openSupportWhatsApp(context = "help") {
  const cfg = getSupportContactConfig();
  if (!cfg.whatsappEnabled) return;
  const digits = cfg.whatsapp.replace(/\D/g, "");
  const waNum = digits.length === 10 ? "91" + digits : digits;
  if (!waNum) return;
  const { body } = buildSupportPrefillMessage(context);
  window.open(
    `https://wa.me/${waNum}?text=${encodeURIComponent(body)}`,
    "_blank",
    "noopener,noreferrer"
  );
}

function copySupportValue(value, label = "Contact") {
  if (!value) return;
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard
      .writeText(value)
      .then(() => showToast(`📋 ${label} copied!`, "success"))
      .catch(() => showToast("⚠️ Could not copy automatically.", "warning"));
  } else {
    showToast(`ℹ️ ${value}`, "info");
  }
}

// --- FULL DATABASE EXCEL EXPORT ---
async function exportFullTableToExcel(includeDeleted = false) {
  if (navigator.onLine && supabaseClient) {
    await fetchAndApplyAppConfig();
  }
  if (!canExportExcel()) {
    return showToast("🚫 Database export is disabled by the admin.", "warning");
  }
  try {
    await ensureXLSXLoaded();
  } catch (e) {
    return showOfflineToast("Excel library needs internet the first time.");
  }
  const btn = document.getElementById("export-excel-btn");
  if (!window.XLSX) {
    return showToast("⚠️ Exporter still loading. Try again in a moment.");
  }

  const exportFromLocalCache = (isOfflineFallback = false) => {
    if (!cachedPostOffices || cachedPostOffices.length === 0) {
      return showOfflineToast("No cached data available to export.");
    }
    const formattedRows = cachedPostOffices
      .map((row) => ({
        Address: row.Address,
        Office: row.Office,
        Pin: row.Pin ?? "",
        Priority: Number(row.priority) >= 1 ? 1 : 0,
        Verification: isUnverifiedRecord(row) ? "Unverified" : "Verified",
        Status: "Active",
      }))
      .sort(
        (a, b) =>
          String(a.Office).localeCompare(String(b.Office)) ||
          String(a.Address).localeCompare(String(b.Address))
      );

    const ws = XLSX.utils.json_to_sheet(formattedRows);
    ws["!cols"] = [
      { wch: 28 },
      { wch: 22 },
      { wch: 12 },
      { wch: 10 },
      { wch: 13 },
      { wch: 12 },
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Post Offices");
    XLSX.writeFile(wb, "DakMitra_Database.xlsx");

    setButtonState(btn, "success", "Exported!");
    setTimeout(() => setButtonState(btn, "idle"), 1600);
    if (isOfflineFallback) {
      return showOfflineToast("Exported cached database instead.");
    }
    return showToast(`📥 Exported ${formattedRows.length} rows to Excel!`);
  };

  // Export directly from synced local cache (0 KB Supabase egress) unless deleted history is requested
  if (!includeDeleted && cachedPostOffices && cachedPostOffices.length > 0) {
    return exportFromLocalCache(false);
  }

  if (!navigator.onLine) {
    return exportFromLocalCache(true);
  }

  if (!supabaseClient) {
    try {
      await ensureSupabaseReady();
    } catch (_) {}
  }
  if (!supabaseClient) {
    return exportFromLocalCache(true);
  }

  let exportedOk = false;
  setButtonState(btn, "loading", "Exporting...");
  showToast("⏳ Preparing Excel export...");

  try {
    let allRows = [];
    let from = 0;
    const batchSize = 1000;

    while (true) {
      let query = supabaseClient
        .from("post_offices")
        .select(
          "Address, office_id, priority, is_deleted, batch_id, delivery_offices(office_name, pin)"
        )
        .order("office_id", { ascending: true })
        .order("Address", { ascending: true })
        .range(from, from + batchSize - 1);

      if (!includeDeleted) {
        query = query.eq("is_deleted", false);
      }

      const { data, error } = await query;
      if (error) throw error;
      if (!data || data.length === 0) break;

      allRows = allRows.concat(data);
      if (data.length < batchSize) break;
      from += batchSize;
    }

    if (allRows.length === 0) {
      showToast("No records found to export.");
      return;
    }

    if (typeof trackUsageMetric === "function") {
      trackUsageMetric(
        "server_reads",
        1,
        Math.max(1, Math.round(JSON.stringify(allRows).length / 1024))
      );
    }

    const formattedRows = allRows
      .map((row) => {
        const joinedOff = Array.isArray(row.delivery_offices)
          ? row.delivery_offices[0]
          : row.delivery_offices;
        const fallbackOff =
          typeof getDeliveryOfficeById === "function"
            ? getDeliveryOfficeById(row.office_id)
            : null;
        return {
          Address: row.Address,
          Office: joinedOff?.office_name || fallbackOff?.office_name || "",
          Pin: joinedOff?.pin ?? fallbackOff?.pin ?? "",
          Priority: Number(row.priority) >= 1 ? 1 : 0,
          Verification: isUnverifiedRecord(row) ? "Unverified" : "Verified",
          BatchID: row.batch_id || "",
          Status: row.is_deleted ? "Deleted" : "Active",
        };
      })
      .sort(
        (a, b) =>
          String(a.Office).localeCompare(String(b.Office)) ||
          String(a.Address).localeCompare(String(b.Address))
      );

    const worksheet = XLSX.utils.json_to_sheet(formattedRows);
    worksheet["!cols"] = [
      { wch: 28 },
      { wch: 22 },
      { wch: 12 },
      { wch: 10 },
      { wch: 13 },
      { wch: 20 },
      { wch: 12 },
    ];

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Post Offices");
    XLSX.writeFile(workbook, "DakMitra_Database_With_History.xlsx");

    exportedOk = true;
    setButtonState(btn, "success", "Exported!");
    showToast(`📥 Exported ${formattedRows.length} rows to Excel!`);
    setTimeout(() => setButtonState(btn, "idle"), 1800);
  } catch (err) {
    if (isNetworkError(err)) {
      exportFromLocalCache(true);
    } else {
      alert("Excel export failed: " + err.message);
    }
  } finally {
    if (!exportedOk) {
      setButtonState(btn, "idle");
    }
  }
}

// --- RESTORE SAVED DISPLAY PREFERENCES ---
(function initSavedPreferences() {
  const savedView = localStorage.getItem("dakmitra_default_view") || "list";
  syncSettingsViewSwitchUI(savedView);
  setViewMode(savedView, false);

  const savedExportMode =
    localStorage.getItem("dakmitra_export_mode") || "show";
  const exportToggle = document.getElementById("export-mode-toggle");
  if (exportToggle) exportToggle.checked = savedExportMode !== "hide";
  applyExportMode(savedExportMode);
  updateSettingsStatusUI();
})();

// --- 0ms INSTANT BOOT & SESSION SYNC ---
function getInstantLocalSession() {
  try {
    const activeRef = (() => {
      try {
        return new URL(SUPABASE_URL).hostname.split(".")[0];
      } catch (_) {
        return "";
      }
    })();
    const expectedKey = activeRef ? `sb-${activeRef}-auth-token` : null;

    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key || !key.startsWith("sb-") || !key.endsWith("-auth-token")) {
        continue;
      }
      if (expectedKey && key !== expectedKey) {
        continue;
      }
      const raw = JSON.parse(localStorage.getItem(key));
      const session = raw?.session || raw;
      if (session && session.user) return session;
    }
  } catch (e) {}
  return null;
}

let _bootedSessionUserId = null;

function paintSidebarLearnBadgeFromCache() {
  const badge = document.getElementById("sidebar-learn-badge");
  if (!badge) return;
  if (
    !currentUserId ||
    !Array.isArray(cachedPostOffices) ||
    !cachedPostOffices.length
  ) {
    badge.classList.add("hidden");
    return;
  }

  let prog = null;
  try {
    const raw = localStorage.getItem(
      `dakmitra_learning_progress_${currentUserId}`
    );
    if (raw) prog = JSON.parse(raw);
  } catch (_) {}

  const cards = prog?.cards;
  if (!cards || typeof cards !== "object") {
    badge.classList.add("hidden");
    return;
  }

  let totalAddresses = 0;
  let studiedCount = 0;
  let masteredCount = 0;
  for (let i = 0; i < cachedPostOffices.length; i++) {
    const r = cachedPostOffices[i];
    if (typeof isUnverifiedRecord === "function" && isUnverifiedRecord(r)) {
      continue;
    }
    totalAddresses++;
    const c = cards[String(r.id)];
    if (!c) continue;
    studiedCount++;
    if (Number(c.box) >= 4) masteredCount++;
  }

  if (studiedCount > 0) {
    const masteryPct =
      totalAddresses > 0
        ? Math.round((masteredCount / totalAddresses) * 100)
        : 0;
    badge.textContent = `${masteryPct}%`;
    badge.title = `${masteredCount} of ${totalAddresses} addresses mastered`;
    badge.classList.remove("hidden");
  } else {
    badge.classList.add("hidden");
  }
}

function bootAppInstantly() {
  const authView = document.getElementById("auth-view");
  const dashboardView = document.getElementById("dashboard-view");
  const splashScreen = document.getElementById("splash-screen");

  const isRecovery =
    (typeof isPasswordRecoveryMode !== "undefined" && isPasswordRecoveryMode) ||
    (typeof hasRecoveryUrlParams === "function" && hasRecoveryUrlParams());

  const localSession = isRecovery ? null : getInstantLocalSession();
  let holdSplashForOnlineVerify = false;

  if (localSession) {
    const userEmail = localSession.user.email || "user@example.com";
    let profileData = null;
    try {
      profileData = JSON.parse(localStorage.getItem("dakmitra_cached_profile"));
    } catch (e) {}

    const offlineExpiryReason =
      typeof getOfflineSessionExpiryReason === "function"
        ? getOfflineSessionExpiryReason(
            localSession.user.id,
            profileData,
            Boolean(profileData?.is_superadmin)
          )
        : null;

    if (offlineExpiryReason) {
      currentUserId = null;
      _bootedSessionUserId = null;
      if (navigator.onLine) {
        holdSplashForOnlineVerify = true;
        window._dmPendingOnlineVerify = true;
        authView.classList.remove("hidden");
        dashboardView.classList.add("hidden");
      } else {
        window._dmPendingOnlineVerify = false;
        showOfflineExpirySoftGate(offlineExpiryReason, userEmail);
      }
      loadSearchHistory();
      return;
    }

    window._dmPendingOnlineVerify = false;
    window._dmOfflineGateActive = false;
    currentUserId = localSession.user.id;
    _bootedSessionUserId = currentUserId;
    authView.classList.add("hidden");
    dashboardView.classList.remove("hidden");
    if (typeof ensureUsageStateLoaded === "function") {
      ensureUsageStateLoaded(currentUserId);
    }
    if (typeof setActiveUsageArea === "function") {
      setActiveUsageArea("search");
    }

    isCurrentUserSuperadmin = Boolean(profileData?.is_superadmin);
    isCurrentUserAdmin =
      isCurrentUserSuperadmin || Boolean(profileData?.is_admin);
    currentUserOfficeId = profileData?.office_id
      ? Number(profileData.office_id)
      : null;
    currentUserOfficeAdminId = profileData?.office_admin_office_id
      ? Number(profileData.office_admin_office_id)
      : null;
    applyAdminUI();
    if (typeof renderSearchScopeBar === "function") {
      renderSearchScopeBar();
    }

    // Defer hidden Sidebar & Profile DOM rendering until right after Search cards paint
    requestAnimationFrame(() => {
      setTimeout(() => renderUserProfileUI(profileData, userEmail), 40);
    });

    const earlySearchInput = document.getElementById("search-input");
    const earlyTypedQuery = earlySearchInput
      ? earlySearchInput.value.trim()
      : "";
    const bootSnap =
      !earlyTypedQuery && typeof readBootSnapshotFromCache === "function"
        ? readBootSnapshotFromCache()
        : null;

    const scheduleSecondaryBootWarmup = () => {
      const deferBootWork =
        window.requestIdleCallback || ((cb) => setTimeout(cb, 50));
      deferBootWork(() => {
        if (typeof loadBranchOfficeStaffFromCache === "function") {
          loadBranchOfficeStaffFromCache();
        }
        if (typeof loadDuplicateResolutionsFromCache === "function") {
          loadDuplicateResolutionsFromCache();
        }
        if (typeof loadOfficeMnemonicsFromCache === "function") {
          loadOfficeMnemonicsFromCache();
        }
        if (typeof updateSidebarLearnBadge === "function") {
          updateSidebarLearnBadge();
        } else {
          paintSidebarLearnBadgeFromCache();
        }
        if (typeof warmSearchIndexInBackground === "function") {
          warmSearchIndexInBackground();
        }
        if (typeof warmPostOfficeRefsMapInBackground === "function") {
          warmPostOfficeRefsMapInBackground();
        }
      });
    };

    if (bootSnap) {
      // ULTRA-FAST PATH: Paint top 18 cards + chip counts from ~3 KB snapshot (< 5ms)
      try {
        document.getElementById("stat-addresses").textContent = bootSnap.total;
        document.getElementById("stat-offices").textContent = bootSnap.offices;

        currentFilteredData = bootSnap.top.map((item) => ({
          item,
          matches: [],
        }));
        renderResults(false, false, true);

        if (typeof applyBootSnapshotFilterCounts === "function") {
          applyBootSnapshotFilterCounts(bootSnap.counts);
        }

        // Hydrate full DB & sentinel right after first paint without blocking Frame 1
        requestAnimationFrame(() => {
          setTimeout(() => {
            if (
              typeof ensureOfflineDbHydrated === "function" &&
              ensureOfflineDbHydrated()
            ) {
              const typedNow = (
                document.getElementById("search-input")?.value || ""
              ).trim();
              const hasActiveFilters =
                (typeof hasActiveSearchUniversalFilter === "function" &&
                  hasActiveSearchUniversalFilter()) ||
                (typeof hasActiveSearchQueryOrOptions === "function" &&
                  hasActiveSearchQueryOrOptions());

              if (typedNow || hasActiveFilters) {
                if (typeof triggerSearch === "function") {
                  triggerSearch(false, { silent: true, isTyping: true });
                }
              } else {
                currentFilteredData =
                  typeof getDefaultSortedResults === "function"
                    ? getDefaultSortedResults(true)
                    : cachedPostOffices.map((item) => ({ item, matches: [] }));
                if (
                  document
                    .getElementById("view-search")
                    ?.classList.contains("active")
                ) {
                  renderResults(false, true, true);
                }
              }

              if (typeof buildPinSuffixIndex === "function") {
                setTimeout(() => buildPinSuffixIndex(), 180);
              }
            } else if (typeof fetchAllPostOffices === "function") {
              fetchAllPostOffices(false);
            }
            setTimeout(scheduleSecondaryBootWarmup, 1800);
          }, 30);
        });
      } catch (e) {}
    } else {
      // FALLBACK PATH: First open before snapshot exists, or user typed during Frame 0
      const hasCachedDb =
        typeof ensureOfflineDbHydrated === "function"
          ? ensureOfflineDbHydrated()
          : false;

      if (hasCachedDb) {
        try {
          document.getElementById("stat-addresses").textContent =
            cachedPostOffices.length;
          const officeSet = new Set();
          for (let i = 0; i < cachedPostOffices.length; i++) {
            const k =
              cachedPostOffices[i].office_id ?? cachedPostOffices[i].Office;
            if (k) officeSet.add(k);
          }
          document.getElementById("stat-offices").textContent = officeSet.size;

          if (earlyTypedQuery) {
            document
              .getElementById("clear-search-btn")
              ?.classList.remove("hidden");
            if (typeof triggerSearch === "function") {
              triggerSearch(false, { isTyping: true });
            }
          } else {
            currentFilteredData =
              typeof getDefaultSortedResults === "function"
                ? getDefaultSortedResults(true)
                : cachedPostOffices.map((item) => ({ item, matches: [] }));
            renderResults(false, false, true);

            if (typeof updateSearchUniversalFilterUI === "function") {
              requestAnimationFrame(() => {
                setTimeout(() => {
                  if (searchUnfilteredResults.length === 0) {
                    updateSearchUniversalFilterUI(cachedPostOffices);
                  }
                }, 50);
              });
            }
          }

          if (typeof scheduleBootSnapshotSave === "function") {
            scheduleBootSnapshotSave(200);
          }
          if (typeof buildPinSuffixIndex === "function") {
            setTimeout(() => buildPinSuffixIndex(), 150);
          }
          setTimeout(scheduleSecondaryBootWarmup, 2000);
        } catch (e) {}
      }
    }
  } else {
    currentUserId = null;
    authView.classList.remove("hidden");
    dashboardView.classList.add("hidden");
  }

  loadSearchHistory();

  requestAnimationFrame(() => {
    splashScreen.classList.add("hidden-splash");
  });
}

async function checkUserSession() {
  if (
    typeof isPasswordRecoveryMode !== "undefined" &&
    (isPasswordRecoveryMode ||
      (typeof hasRecoveryUrlParams === "function" && hasRecoveryUrlParams()))
  ) {
    document.getElementById("dashboard-view")?.classList.add("hidden");
    document.getElementById("auth-view")?.classList.remove("hidden");
    document.getElementById("splash-screen")?.classList.add("hidden-splash");
    return;
  }

  if (!navigator.onLine) {
    wasOffline = true;
  }

  if (!supabaseClient) {
    initSupabaseClient();
    if (!supabaseClient && typeof ensureSupabaseReady === "function") {
      try {
        await ensureSupabaseReady();
      } catch (_) {}
    }
  }

  let session = null;
  let usedLocalFallback = false;
  let retryableSessionError = false;
  if (typeof resolveActiveSupabaseSession === "function") {
    const resolved = await resolveActiveSupabaseSession(supabaseClient);
    session = resolved.session;
    usedLocalFallback = Boolean(resolved.fromLocalFallback);
    retryableSessionError = Boolean(resolved.retryable);
    if (session && (usedLocalFallback || !supabaseClient)) {
      wasOffline = true;
    }
  } else if (supabaseClient) {
    const { data } = await supabaseClient.auth.getSession();
    session =
      data?.session || (!navigator.onLine ? getInstantLocalSession() : null);
    if (!data?.session && session) {
      usedLocalFallback = true;
      wasOffline = true;
    }
  } else {
    session = getInstantLocalSession();
    if (session) {
      usedLocalFallback = true;
      retryableSessionError = true;
      wasOffline = true;
    }
  }

  const authView = document.getElementById("auth-view");
  const dashboardView = document.getElementById("dashboard-view");
  const splashScreen = document.getElementById("splash-screen");

  if (session) {
    const userEmail = session.user.email || "user@example.com";

    let cachedProf = null;
    try {
      cachedProf = JSON.parse(localStorage.getItem("dakmitra_cached_profile"));
    } catch (e) {}

    const offlineExpiryReason =
      typeof getOfflineSessionExpiryReason === "function"
        ? getOfflineSessionExpiryReason(
            session.user.id,
            cachedProf,
            Boolean(cachedProf?.is_superadmin)
          )
        : null;

    const canVerifyOnline = Boolean(
      navigator.onLine &&
        supabaseClient &&
        !usedLocalFallback &&
        !retryableSessionError
    );

    const fetchOnlineBootResult = () =>
      typeof fetchBootState === "function"
        ? fetchBootState().then(async (bootState) => {
            if (bootState) {
              return {
                isSuper: Boolean(bootState.is_superadmin),
                isAdmin: Boolean(bootState.is_admin),
                officeAdminId: bootState.office_admin_office_id
                  ? Number(bootState.office_admin_office_id)
                  : null,
                prof: bootState.profile || null,
                appSettings: bootState.app_settings || null,
                bootState,
              };
            }
            fetchAndApplyAppConfig();
            const [isSuper, isAdmin, profRes] = await Promise.all([
              Promise.resolve(checkIfSuperadmin(session.user.id)).catch(
                () => isCurrentUserSuperadmin
              ),
              Promise.resolve(checkIfAdmin(session.user.id)).catch(
                () => isCurrentUserAdmin
              ),
              Promise.resolve(
                supabaseClient
                  .from("profiles")
                  .select(
                    "device_id, name, designation, employee_id, mobile, avatar_url, show_mobile, approval_status, status_note, office_type, office_id, branch_office_id, office_admin_verified"
                  )
                  .eq("id", session.user.id)
                  .single()
              ).catch(() => ({ data: null })),
            ]);
            const pData = profRes?.data || null;
            const eligible =
              pData &&
              !pData.branch_office_id &&
              Boolean(pData.office_id) &&
              Boolean(pData.office_admin_verified) &&
              ((pData.designation === "Post Master (PM)" &&
                pData.office_type === "HO") ||
                (pData.designation === "Sub Post Master (SPM)" &&
                  pData.office_type === "SO"));
            return {
              isSuper: Boolean(isSuper),
              isAdmin: Boolean(isAdmin),
              officeAdminId: eligible ? Number(pData.office_id) : null,
              prof: pData,
              appSettings: null,
            };
          })
        : Promise.resolve(null);

    let preVerifiedRes = null;
    if (offlineExpiryReason) {
      if (!canVerifyOnline) {
        window._dmPendingOnlineVerify = false;
        currentUserId = null;
        _bootedSessionUserId = null;
        const alertBox = document.getElementById("alert-box");
        const hasAlertText = Boolean(alertBox && alertBox.textContent.trim());
        if (
          !window._dmOfflineGateActive ||
          !dashboardView.classList.contains("hidden") ||
          !hasAlertText
        ) {
          showOfflineExpirySoftGate(offlineExpiryReason, userEmail);
        } else {
          hideSplashScreen();
        }
        return;
      }

      preVerifiedRes = await fetchOnlineBootResult();
      if (!preVerifiedRes || !preVerifiedRes.prof) {
        window._dmPendingOnlineVerify = false;
        currentUserId = null;
        _bootedSessionUserId = null;
        showOfflineExpirySoftGate(offlineExpiryReason, userEmail);
        return;
      }

      const preSuper = Boolean(preVerifiedRes.isSuper);
      const blocked =
        typeof getAccountBlockReason === "function"
          ? getAccountBlockReason(preVerifiedRes.prof, preSuper)
          : null;
      const devMismatch =
        !blocked && typeof getDeviceLockMismatchReason === "function"
          ? getDeviceLockMismatchReason(preVerifiedRes.prof, preSuper)
          : null;
      if (
        (blocked || devMismatch) &&
        typeof forceLogoutBlockedUser === "function"
      ) {
        window._dmPendingOnlineVerify = false;
        const alertMeta = blocked
          ? {
              eventType: "ACCOUNT_BLOCKED",
              email: userEmail,
              source: "session_boot",
            }
          : preVerifiedRes.prof.device_id
          ? {
              eventType: "SESSION_LOCKED",
              email: userEmail,
              source: "session_boot",
            }
          : null;
        await forceLogoutBlockedUser(blocked || devMismatch, alertMeta);
        hideSplashScreen();
        return;
      }

      if (typeof markOfflineSessionVerified === "function") {
        markOfflineSessionVerified(session.user.id);
      }
    }

    window._dmPendingOnlineVerify = false;
    window._dmOfflineGateActive = false;
    currentUserId = session.user.id;
    authView.classList.add("hidden");
    dashboardView.classList.remove("hidden");
    if (typeof hideAlert === "function") hideAlert();
    hideSplashScreen();

    const alreadyBootedSameUser =
      _bootedSessionUserId && _bootedSessionUserId === session.user.id;
    _bootedSessionUserId = null;

    if (typeof ensureUsageStateLoaded === "function") {
      ensureUsageStateLoaded(currentUserId);
    }
    if (!alreadyBootedSameUser && typeof setActiveUsageArea === "function") {
      const activeViewId =
        document
          .querySelector(".view-section.active")
          ?.id?.replace(/^view-/, "") || "search";
      setActiveUsageArea(activeViewId);
    }

    if (cachedProf) {
      isCurrentUserSuperadmin = Boolean(cachedProf.is_superadmin);
      isCurrentUserAdmin =
        isCurrentUserSuperadmin || Boolean(cachedProf.is_admin);
      currentUserOfficeId = cachedProf.office_id
        ? Number(cachedProf.office_id)
        : null;
      currentUserOfficeAdminId = cachedProf.office_admin_office_id
        ? Number(cachedProf.office_admin_office_id)
        : null;
      if (!alreadyBootedSameUser) {
        applyAdminUI();
        renderUserProfileUI(cachedProf, userEmail);
      }
    } else {
      applyAppConfigUI();
    }

    const applyVerifiedBootResult = async (res) => {
      if (!res) return;
      const { isSuper, isAdmin, officeAdminId, prof, appSettings } = res;
      isCurrentUserSuperadmin = Boolean(isSuper);
      isCurrentUserAdmin = isCurrentUserSuperadmin || Boolean(isAdmin);
      currentUserOfficeId = prof?.office_id ? Number(prof.office_id) : null;
      currentUserOfficeAdminId = officeAdminId || null;
      if (appSettings) {
        applyRawAppSettingsMap(appSettings, false);
      }

      if (prof) {
        const blocked =
          typeof getAccountBlockReason === "function"
            ? getAccountBlockReason(prof, isCurrentUserSuperadmin)
            : null;
        const devMismatch =
          !blocked && typeof getDeviceLockMismatchReason === "function"
            ? getDeviceLockMismatchReason(prof, isCurrentUserSuperadmin)
            : null;
        if (
          (blocked || devMismatch) &&
          typeof forceLogoutBlockedUser === "function"
        ) {
          const alertMeta = blocked
            ? {
                eventType: "ACCOUNT_BLOCKED",
                email: userEmail,
                source: "session_boot",
              }
            : prof.device_id
            ? {
                eventType: "SESSION_LOCKED",
                email: userEmail,
                source: "session_boot",
              }
            : null;
          await forceLogoutBlockedUser(blocked || devMismatch, alertMeta);
          return;
        }
        if (typeof markOfflineSessionVerified === "function") {
          markOfflineSessionVerified(session.user.id);
        }
      }

      applyAdminUI();
      if (res.bootState && typeof applyOfficeAdminBootCounts === "function") {
        applyOfficeAdminBootCounts(res.bootState);
      }
      if (res.bootState && typeof hydrateUsageFromServer === "function") {
        hydrateUsageFromServer(res.bootState);
        if (
          typeof hasPendingUsageDeltas === "function" &&
          hasPendingUsageDeltas() &&
          typeof flushUsageToServer === "function"
        ) {
          flushUsageToServer(false);
        }
      }

      let existing = {};
      try {
        existing =
          JSON.parse(localStorage.getItem("dakmitra_cached_profile")) || {};
      } catch (e) {}

      const resolvedNames =
        prof && typeof resolveProfileOfficeNames === "function"
          ? resolveProfileOfficeNames(prof, existing)
          : {};

      const merged = {
        ...existing,
        ...(prof || {}),
        ...resolvedNames,
        email: userEmail,
        is_admin: isCurrentUserAdmin,
        is_superadmin: isCurrentUserSuperadmin,
        office_admin_office_id: currentUserOfficeAdminId,
      };
      localStorage.setItem("dakmitra_cached_profile", JSON.stringify(merged));
      if (prof) renderUserProfileUI(merged, userEmail);

      if (isCurrentUserSuperadmin) {
        setTimeout(() => {
          ensureFeatureScript("js/13-superadmin.js").then((ok) => {
            if (!ok || !isCurrentUserSuperadmin) return;
            if (typeof refreshSuperadminPendingBadge === "function") {
              refreshSuperadminPendingBadge();
            }
            if (typeof refreshSuperadminAlertsBadge === "function") {
              refreshSuperadminAlertsBadge();
            }
            if (typeof initSuperadminAlertsRealtime === "function") {
              initSuperadminAlertsRealtime();
            }
          });
        }, 4500);
      }
    };

    if (canVerifyOnline) {
      if (preVerifiedRes) {
        applyVerifiedBootResult(preVerifiedRes);
      } else {
        fetchOnlineBootResult().then(applyVerifiedBootResult);
      }

      const deferBgServices =
        window.requestIdleCallback || ((cb) => setTimeout(cb, 450));
      deferBgServices(() => {
        initRealtimeSync();
        if (typeof ensureMembersDirectoryWarmed === "function") {
          ensureMembersDirectoryWarmed(false);
        }
        if (typeof refreshFeedbackOpenCount === "function") {
          refreshFeedbackOpenCount();
        }
        if (typeof syncLearningProgressInBackground === "function") {
          syncLearningProgressInBackground();
        }
        if (typeof loadMyProfileContributions === "function") {
          setTimeout(() => loadMyProfileContributions(false, false), 1400);
        }
      });
    } else if (
      retryableSessionError &&
      navigator.onLine &&
      typeof hydrateOnlineState === "function"
    ) {
      setTimeout(() => {
        if (navigator.onLine) hydrateOnlineState(1);
      }, 2000);
    }

    const hasLocalOfflineDb =
      cachedPostOffices.length > 0 ||
      Boolean(localStorage.getItem("dakmitra_offline_db"));

    if (!hasLocalOfflineDb) {
      fetchAllPostOffices();
    } else {
      const deferSync =
        window.requestIdleCallback || ((cb) => setTimeout(cb, 600));
      deferSync(() => {
        if (typeof ensureOfflineDbHydrated === "function") {
          ensureOfflineDbHydrated();
        }
        fetchAllPostOffices();
      });
    }
  } else {
    window._dmPendingOnlineVerify = false;
    window._dmOfflineGateActive = false;
    currentUserId = null;
    currentUserOfficeId = null;
    currentUserOfficeAdminId = null;
    currentUserAdminHubId = null;
    isCurrentUserAdmin = false;
    isCurrentUserSuperadmin = false;
    activeSearchScope = "local";
    activeExploreDistrictCode = null;
    activeExploreDistrictMeta = null;
    activeExplorePostOffices = [];
    activeExploreDeliveryOffices = [];
    if (typeof setActiveCocoon === "function") setActiveCocoon(null);
    authView.classList.remove("hidden");
    dashboardView.classList.add("hidden");
    splashScreen.classList.add("hidden-splash");
    applyAppConfigUI();
    if (navigator.onLine && supabaseClient) {
      fetchAndApplyAppConfig();
    }
  }
}

// --- BOOTSTRAP ---
bootAppInstantly();

window.addEventListener("DOMContentLoaded", () => {
  const startOnlineSession = async () => {
    if (typeof ensureSupabaseReady === "function") {
      try {
        await ensureSupabaseReady();
      } catch (_) {}
    } else {
      initSupabaseClient();
    }
    checkEmailVerificationRedirect();
    checkUserSession();
  };

  const hasAuthRedirect =
    (typeof hasRecoveryUrlParams === "function" && hasRecoveryUrlParams()) ||
    window.location.hash.includes("access_token") ||
    window.location.search.includes("code=");

  if (
    hasAuthRedirect ||
    !getInstantLocalSession() ||
    window._dmPendingOnlineVerify
  ) {
    startOnlineSession();
  } else {
    // Avoid parsing Supabase SDK (~130 KB) mid-keystroke if user starts typing immediately
    let lastTypeMs = 0;
    const bootStartedMs = Date.now();
    const onBootType = (e) => {
      if (e.target && e.target.id === "search-input") {
        lastTypeMs = Date.now();
      }
    };
    document.addEventListener("input", onBootType, { passive: true });

    const launchWhenIdle = () => {
      const typingRecently = lastTypeMs > 0 && Date.now() - lastTypeMs < 450;
      const underCap = Date.now() - bootStartedMs < 1800;
      if (typingRecently && underCap) {
        setTimeout(launchWhenIdle, 250);
        return;
      }
      document.removeEventListener("input", onBootType);
      startOnlineSession();
    };

    requestAnimationFrame(() => {
      setTimeout(launchWhenIdle, 380);
    });
  }
});
