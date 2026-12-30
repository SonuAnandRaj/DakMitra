// =========================================================
// 13-SUPERADMIN.JS — Superadmin Controls, Users, DB Explorer & Audit
// =========================================================
const saState = {
  activeTab: "controls",
  users: [],
  userFilter: "all",
  expandedUserId: null,
  bulkMode: false,
  selectedUserIds: new Set(),
  lastFilteredUserIds: [],
  alerts: [],
  alertsDirty: false,
  alertFilter: "open",
  openAlertsCount: 0,
  alertRefreshTimer: null,
  alertNotifiedAttempts: new Map(),
  schema: [],
  dbTable: "",
  dbRows: [],
  dbTotal: 0,
  dbPage: 0,
  dbPageSize: 25,
  dbSortCol: null,
  dbSortDir: "desc",
  dbSearchTimer: null,
  dbModalOp: "UPDATE",
  dbModalRow: null,
  usageRange: "set", // "set" | "last" | "7d" | "30d" | "month" | "90d" | "custom_day" | "custom_range"
  usageDatePanelOpen: false,
  usageDateUiMode: null, // null | "specific" | "range"
  usageCustomDay: "",
  usageCustomFrom: "",
  usageCustomTo: "",
  usageReqSeq: 0,
  usageData: null,
  usageSettingsOpen: false,
  usageInactiveOpen: false,
  hubStreamFilter: "ALL",
  expandedHubId: null,
  expandedRmsKey: null,
  hubsLoaded: false,
};

function resetSuperadminState() {
  clearTimeout(saState.dbSearchTimer);
  clearTimeout(saState.alertRefreshTimer);
  saState.activeTab = "controls";
  saState.users = [];
  saState.userFilter = "all";
  saState.expandedUserId = null;
  saState.bulkMode = false;
  saState.selectedUserIds.clear();
  saState.lastFilteredUserIds = [];
  saState.alerts = [];
  saState.alertsDirty = false;
  syncSuperadminBulkUI();
  saState.alertFilter = "open";
  saState.openAlertsCount = 0;
  saState.alertNotifiedAttempts.clear();
  saState.schema = [];
  saState.dbTable = "";
  saState.dbRows = [];
  saState.dbTotal = 0;
  saState.dbPage = 0;
  saState.dbSortCol = null;
  saState.dbSortDir = "desc";
  saState.dbModalRow = null;
  saState.usageRange = "set";
  saState.usageDatePanelOpen = false;
  saState.usageDateUiMode = null;
  saState.usageCustomDay = "";
  saState.usageCustomFrom = "";
  saState.usageCustomTo = "";
  saState.usageReqSeq = 0;
  saState.usageData = null;
  saState.usageSettingsOpen = false;
  saState.usageInactiveOpen = false;
  saState.hubStreamFilter = "ALL";
  saState.expandedHubId = null;
  saState.expandedRmsKey = null;
  saState.hubsLoaded = false;
  document.getElementById("sidebar-superadmin-badge")?.classList.add("hidden");
  document.getElementById("nav-superadmin")?.classList.add("hidden");
  document.getElementById("top-alerts-btn")?.classList.add("hidden");
  document.getElementById("top-alerts-btn")?.classList.remove("has-unread");
  document.getElementById("top-alerts-badge")?.classList.add("hidden");
}

function getCombinedSuperadminBadgeCount(
  openAlertsVal = saState.openAlertsCount
) {
  const openAlerts = Math.max(0, Number(openAlertsVal || 0));
  const pendingUsers = saState.users.filter(
    (u) => u.approval_status === "PENDING"
  ).length;
  return openAlerts + pendingUsers;
}

// --- ENTRY & TAB SWITCHING ---
function syncSuperadminActiveTabIfNeeded() {
  if (!isCurrentUserSuperadmin) return;
  const targetPanel = document.getElementById(`sa-panel-${saState.activeTab}`);
  if (targetPanel && targetPanel.classList.contains("hidden")) {
    switchSuperadminTab(saState.activeTab, { preserveScroll: false });
  }
}

function renderSuperadminView() {
  if (!isCurrentUserSuperadmin) {
    showToast("🚫 Superadmin access required.", "error");
    switchDashboardView("search");
    return;
  }
  syncSuperadminControlsUI();
  updateSuperadminPendingBadges();
  updateSuperadminAlertsBadge(saState.openAlertsCount);
  switchSuperadminTab(saState.activeTab, { preserveScroll: true });
}

function switchSuperadminTab(tab, options = {}) {
  const tabChanged = saState.activeTab !== tab;
  const preserveScroll = Boolean(options?.preserveScroll) && !tabChanged;
  saState.activeTab = tab;
  if (tab !== "users" && saState.bulkMode) toggleSuperadminBulkMode(false);
  ["controls", "users", "hubs", "alerts", "usage", "database", "audit"].forEach(
    (t) => {
      document
        .getElementById(`sa-tab-${t}`)
        ?.classList.toggle("active", t === tab);
      document
        .getElementById(`sa-panel-${t}`)
        ?.classList.toggle("hidden", t !== tab);
    }
  );

  if (!preserveScroll) {
    if (typeof superadminHeroController !== "undefined") {
      superadminHeroController.setCollapsed(false, true);
    }
    const scrollArea = document.getElementById("superadmin-display-area");
    if (scrollArea) scrollArea.scrollTop = 0;
  }

  if (tab === "controls") {
    fetchAndApplyAppConfig().then(syncSuperadminControlsUI);
  } else if (tab === "users") {
    loadSuperadminUsers();
  } else if (tab === "hubs") {
    loadSuperadminHubs(false);
  } else if (tab === "alerts") {
    loadSuperadminAlerts(false);
  } else if (tab === "usage") {
    syncSuperadminUsageRangeUI();
    syncSuperadminUsageSettingsUI();
    loadSuperadminUsageAnalytics(false);
  } else if (tab === "database") {
    initSuperadminDbExplorer();
  } else if (tab === "audit") {
    loadSuperadminAuditLogs();
  }
}

// --- TAB 1: CONTROLS & SIMPLE CMS ---
function syncSuperadminControlsUI() {
  const setChk = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.checked = Boolean(val);
  };
  const setVal = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.value = val ?? "";
  };

  setChk("sa-toggle-user-approval", appConfig.require_user_approval);
  setChk("sa-toggle-csv-export", appConfig.export_csv_enabled !== false);
  setChk("sa-toggle-excel-export", appConfig.export_excel_enabled !== false);
  setVal("sa-input-vote-threshold", getCommunityVoteThreshold());

  setVal("sa-cms-title", appConfig.app_title || "DakMitra");
  setVal(
    "sa-cms-tagline",
    appConfig.app_tagline || "The Modern Postal Database"
  );

  const banner = appConfig.announcement_banner || {};
  setChk("sa-cms-banner-enabled", banner.enabled);
  setVal("sa-cms-banner-type", banner.type || "info");
  setVal("sa-cms-banner-text", banner.text || "");

  const maint = appConfig.maintenance_mode || {};
  setChk("sa-cms-maint-enabled", maint.enabled);
  setVal(
    "sa-cms-maint-msg",
    maint.message ||
      "DakMitra is undergoing maintenance. Please check back shortly."
  );

  const support = getSupportContactConfig();
  setChk("sa-cms-support-email-enabled", support.rawEmailEnabled);
  setVal("sa-cms-support-email", support.email);
  setChk("sa-cms-support-phone-enabled", support.rawPhoneEnabled);
  setVal("sa-cms-support-phone", support.phone);
  setChk("sa-cms-support-wa-enabled", support.rawWhatsappEnabled);
  setVal("sa-cms-support-wa", support.whatsapp);
  setVal("sa-cms-support-note", support.note);
}

async function saveSuperadminSetting(key, value, silent = false) {
  if (!(await ensureOnline("Connect to internet to save settings."))) {
    syncSuperadminControlsUI();
    return false;
  }
  try {
    await ensureSupabaseReady();
    const { error } = await supabaseClient.rpc("superadmin_update_setting", {
      p_key: key,
      p_value: value,
    });
    if (error) throw error;

    appConfig[key] = value;
    localStorage.setItem(APP_CONFIG_CACHE_KEY, JSON.stringify(appConfig));
    applyAppConfigUI();
    if (!silent) showToast("✅ Setting updated live!", "success");
    return true;
  } catch (err) {
    syncSuperadminControlsUI();
    showToast("❌ " + err.message, "error");
    return false;
  }
}

async function saveSuperadminVoteThreshold() {
  const raw = parseInt(
    document.getElementById("sa-input-vote-threshold")?.value,
    10
  );
  if (isNaN(raw) || raw < 1 || raw > 20) {
    return showToast("⚠️ Enter a number between 1 and 20.", "warning");
  }
  await saveSuperadminSetting("community_vote_threshold", raw);
}

async function saveSuperadminCmsChanges() {
  if (!(await ensureOnline("Connect to internet to save CMS changes."))) return;

  const title =
    document.getElementById("sa-cms-title")?.value.trim() || "DakMitra";
  const tagline =
    document.getElementById("sa-cms-tagline")?.value.trim() ||
    "The Modern Postal Database";
  const banner = {
    enabled: Boolean(document.getElementById("sa-cms-banner-enabled")?.checked),
    type: document.getElementById("sa-cms-banner-type")?.value || "info",
    text: document.getElementById("sa-cms-banner-text")?.value.trim() || "",
  };
  const maint = {
    enabled: Boolean(document.getElementById("sa-cms-maint-enabled")?.checked),
    message:
      document.getElementById("sa-cms-maint-msg")?.value.trim() ||
      "DakMitra is undergoing maintenance. Please check back shortly.",
  };

  const supportContact = {
    email_enabled: Boolean(
      document.getElementById("sa-cms-support-email-enabled")?.checked
    ),
    email: document.getElementById("sa-cms-support-email")?.value.trim() || "",
    phone_enabled: Boolean(
      document.getElementById("sa-cms-support-phone-enabled")?.checked
    ),
    phone: document.getElementById("sa-cms-support-phone")?.value.trim() || "",
    whatsapp_enabled: Boolean(
      document.getElementById("sa-cms-support-wa-enabled")?.checked
    ),
    whatsapp: document.getElementById("sa-cms-support-wa")?.value.trim() || "",
    note: document.getElementById("sa-cms-support-note")?.value.trim() || "",
  };

  if (
    supportContact.email &&
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(supportContact.email)
  ) {
    return showToast(
      "⚠️ Please enter a valid support email address.",
      "warning"
    );
  }

  const updates = [];
  if (title !== (appConfig.app_title || "DakMitra")) {
    updates.push(["app_title", title]);
  }
  if (tagline !== (appConfig.app_tagline || "The Modern Postal Database")) {
    updates.push(["app_tagline", tagline]);
  }
  if (
    JSON.stringify(banner) !==
    JSON.stringify(
      appConfig.announcement_banner || DEFAULT_APP_CONFIG.announcement_banner
    )
  ) {
    updates.push(["announcement_banner", banner]);
  }
  if (
    JSON.stringify(maint) !==
    JSON.stringify(
      appConfig.maintenance_mode || DEFAULT_APP_CONFIG.maintenance_mode
    )
  ) {
    updates.push(["maintenance_mode", maint]);
  }

  const curSup = getSupportContactConfig();
  const currentSupport = {
    email_enabled: curSup.rawEmailEnabled,
    email: curSup.email,
    phone_enabled: curSup.rawPhoneEnabled,
    phone: curSup.phone,
    whatsapp_enabled: curSup.rawWhatsappEnabled,
    whatsapp: curSup.whatsapp,
    note: curSup.note,
  };
  if (JSON.stringify(supportContact) !== JSON.stringify(currentSupport)) {
    updates.push(["support_contact", supportContact]);
  }

  if (updates.length === 0) {
    return showToast("ℹ️ No CMS changes to save.", "info");
  }

  const wasMaintEnabled = Boolean(appConfig.maintenance_mode?.enabled);
  if (maint.enabled && !wasMaintEnabled) {
    const bodyHtml = `
      <div class="confirm-hero-box">
        <div class="confirm-hero-office">🛠️ Maintenance Mode Turning ON</div>
        <div class="confirm-hero-meta">
          <span>${updates.length} live CMS ${
      updates.length === 1 ? "change" : "changes"
    } queued</span>
        </div>
      </div>
      <div class="confirm-stat-grid">
        <div class="confirm-stat-tile is-full">
          <span>Message Shown to Users</span>
          <strong style="font-size:12.5px;">${escapeHTML(
            maint.message
          )}</strong>
        </div>
      </div>
      <div class="confirm-callout is-warning">
        ⚠️ <strong>Immediate Lockout:</strong> All Staff &amp; Admins will be locked out until you turn Maintenance Mode back OFF. Your Superadmin access stays unlocked.
      </div>
    `;

    showCustomConfirm(
      "Enable Maintenance Mode?",
      "Confirm before locking non-superadmin users out of DakMitra.",
      "Enable & Save Live",
      () => executeSuperadminCmsSave(updates),
      { tone: "danger", bodyHtml }
    );
    return;
  }

  await executeSuperadminCmsSave(updates);
}

async function executeSuperadminCmsSave(updates) {
  const btn = document.getElementById("sa-cms-save-btn");
  if (btn?.classList.contains("is-loading")) return;
  setButtonState(btn, "loading", "Saving...");

  const results = await Promise.all(
    updates.map(([key, value]) => saveSuperadminSetting(key, value, true))
  );

  if (results.every(Boolean)) {
    setButtonState(btn, "success", "Saved Live!");
    showToast("✨ CMS changes applied to all users!", "success");
    setTimeout(() => setButtonState(btn, "idle"), 1500);
  } else {
    setButtonState(btn, "idle");
  }
}

// --- TAB 2: USERS, APPROVALS & ADMIN ROLES ---
async function refreshSuperadminPendingBadge() {
  if (!isCurrentUserSuperadmin || !navigator.onLine || !supabaseClient) return;
  try {
    const { data, error } = await supabaseClient.rpc("superadmin_get_users");
    if (error || !Array.isArray(data)) return;
    saState.users = data;
    updateSuperadminPendingBadges();
    if (
      document
        .getElementById("view-superadmin")
        ?.classList.contains("active") &&
      saState.activeTab === "users"
    ) {
      renderSuperadminUsersList();
    }
  } catch (_) {}
}

function updateSuperadminPendingBadges() {
  const pendingCount = saState.users.filter(
    (u) => u.approval_status === "PENDING"
  ).length;
  const sideBadge = document.getElementById("sidebar-superadmin-badge");
  const tabPill = document.getElementById("sa-pending-count-pill");
  const combinedTotal = getCombinedSuperadminBadgeCount(
    saState.openAlertsCount
  );
  if (sideBadge) {
    sideBadge.textContent = String(combinedTotal);
    sideBadge.classList.toggle("hidden", combinedTotal === 0);
  }
  if (tabPill) tabPill.textContent = String(pendingCount);
}

async function loadSuperadminUsers(force = false) {
  const listEl = document.getElementById("sa-users-list");
  if (!listEl) return;

  if (typeof ensureMembersContribStatsLoaded === "function") {
    const prevContribTs =
      typeof memberContribStatsLoadedAt !== "undefined"
        ? memberContribStatsLoadedAt
        : 0;
    ensureMembersContribStatsLoaded(false).then(() => {
      const nextContribTs =
        typeof memberContribStatsLoadedAt !== "undefined"
          ? memberContribStatsLoadedAt
          : 0;
      if (
        nextContribTs !== prevContribTs &&
        document
          .getElementById("view-superadmin")
          ?.classList.contains("active") &&
        saState.activeTab === "users" &&
        saState.users.length > 0
      ) {
        renderSuperadminUsersList();
      }
    });
  }

  if (!force && saState.users.length > 0) {
    renderSuperadminUsersList();
    return;
  }
  if (!(await ensureOnline("Connect to internet to manage users."))) return;

  listEl.innerHTML = `<div class="skeleton-card"><div class="skeleton-line medium"></div><div class="skeleton-line short"></div></div>`;
  try {
    await ensureSupabaseReady();
    const { data, error } = await supabaseClient.rpc("superadmin_get_users");
    if (error) throw error;
    saState.users = Array.isArray(data) ? data : [];
    updateSuperadminPendingBadges();
    renderSuperadminUsersList();
  } catch (err) {
    listEl.innerHTML = `<div class="list-empty" style="color:#ef4444;">${escapeHTML(
      err.message
    )}</div>`;
  }
}

function setSuperadminUserFilter(filter) {
  saState.userFilter = filter;
  document.querySelectorAll("[data-sa-ufilter]").forEach((btn) => {
    btn.classList.toggle(
      "active",
      btn.getAttribute("data-sa-ufilter") === filter
    );
  });
  renderSuperadminUsersList();
}

const SA_SUPERADMIN_BADGE_HTML = `<span class="sa-role-superadmin"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 18h20L20 7l-4.5 4.5L12 5 8.5 11.5 4 7l-2 11z"></path></svg><span>Superadmin</span></span>`;
const SA_ICON_ID = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"></rect><line x1="7" y1="10" x2="17" y2="10"></line><line x1="7" y1="14" x2="13" y2="14"></line></svg>`;
const SA_ICON_PHONE = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"></path></svg>`;
const SA_ICON_CHECK = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"></polyline></svg>`;
const SA_ICON_MAIL = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"></path><polyline points="22,6 12,13 2,6"></polyline></svg>`;
const SA_ICON_LOCK = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect><path d="M7 11V7a5 5 0 0 1 10 0v4"></path></svg>`;
const SA_ICON_UNLOCK = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect><path d="M7 11V7a5 5 0 0 1 9.9-1"></path></svg>`;
const SA_ICON_EYE_OFF = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"></path><line x1="1" y1="1" x2="23" y2="23"></line></svg>`;
const SA_ICON_CLOCK = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline></svg>`;

function formatSaRelativeTime(isoStr) {
  if (!isoStr) return "Never";
  const ts = new Date(isoStr).getTime();
  if (!Number.isFinite(ts)) return "Never";

  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return "Just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay === 1) return "Yesterday";
  if (diffDay < 7) return `${diffDay}d ago`;

  return new Date(ts).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: diffDay > 300 ? "numeric" : undefined,
  });
}

const SA_STATUS_LABELS = {
  APPROVED: "Approved",
  PENDING: "Pending",
  REJECTED: "Rejected",
  SUSPENDED: "Suspended",
};

function toggleSuperadminUserCard(userId) {
  const targetId = String(userId || "");
  if (!targetId) return;

  const nextId = saState.expandedUserId === targetId ? null : targetId;
  saState.expandedUserId = nextId;

  document
    .querySelectorAll("#sa-users-list .sa-user-item[data-sa-uid]")
    .forEach((card) => {
      const isOpen = card.getAttribute("data-sa-uid") === nextId;
      card.classList.toggle("is-expanded", isOpen);
      const head = card.querySelector(".sa-user-head");
      if (head) head.setAttribute("aria-expanded", isOpen ? "true" : "false");
    });

  if (navigator.vibrate) navigator.vibrate(14);
}

async function saToggleDirectoryVisibility(userId, hide, userName) {
  if (!(await ensureOnline("Connect to internet to update visibility.")))
    return;

  try {
    const { error } = await supabaseClient.rpc(
      "superadmin_set_directory_visibility",
      {
        p_target_user_id: userId,
        p_hide: Boolean(hide),
      }
    );
    if (error) throw error;

    localStorage.removeItem("dakmitra_members_cache");
    if (typeof membersDirectoryLoaded !== "undefined") {
      membersDirectoryLoaded = false;
    }
    showToast(
      hide
        ? `🙈 ${userName} hidden from Employees tab.`
        : `👁️ ${userName} is now visible in Employees tab.`,
      "success"
    );
    await loadSuperadminUsers(true);
  } catch (err) {
    console.error("Directory visibility toggle error:", err);
    showToast(`❌ ${err?.message || "Failed to update visibility."}`, "error");
  }
}

function syncSuperadminBulkUI() {
  const modeBtn = document.getElementById("sa-bulk-mode-btn");
  const selectBar = document.getElementById("sa-bulk-select-bar");
  const countLabel = document.getElementById("sa-bulk-count-label");
  const actionBar = document.getElementById("sa-bulk-action-bar");
  const barCount = document.getElementById("sa-bulk-bar-count");
  const listEl = document.getElementById("sa-users-list");

  const isOn = Boolean(saState.bulkMode);
  const count = saState.selectedUserIds.size;

  if (modeBtn) {
    modeBtn.classList.toggle("is-active", isOn);
    modeBtn.textContent = isOn ? "✕ Cancel" : "☑️ Select";
  }
  selectBar?.classList.toggle("hidden", !isOn);
  if (countLabel) countLabel.textContent = `${count} selected`;

  const showFloatingBar = isOn && count > 0;
  actionBar?.classList.toggle("hidden", !showFloatingBar);
  if (barCount) barCount.textContent = `${count} selected`;
  listEl?.classList.toggle("is-bulk-active", showFloatingBar);
}

function toggleSuperadminBulkMode(forceState = null) {
  const next = typeof forceState === "boolean" ? forceState : !saState.bulkMode;
  saState.bulkMode = next;
  if (next) {
    saState.expandedUserId = null;
  } else {
    saState.selectedUserIds.clear();
  }
  renderSuperadminUsersList();
  if (navigator.vibrate) navigator.vibrate(14);
}

function toggleSuperadminUserSelection(userId) {
  const uid = String(userId || "");
  if (!uid || !saState.bulkMode) return;

  if (saState.selectedUserIds.has(uid)) {
    saState.selectedUserIds.delete(uid);
  } else {
    saState.selectedUserIds.add(uid);
  }

  const card = document.querySelector(
    `#sa-users-list .sa-user-item[data-sa-uid="${CSS.escape(uid)}"]`
  );
  if (card) {
    card.classList.toggle("is-selected", saState.selectedUserIds.has(uid));
  }
  syncSuperadminBulkUI();
  if (navigator.vibrate) navigator.vibrate(12);
}

function selectAllFilteredSuperadminUsers() {
  if (!saState.bulkMode) return;
  saState.lastFilteredUserIds.forEach((id) => saState.selectedUserIds.add(id));
  document
    .querySelectorAll("#sa-users-list .sa-user-item[data-sa-uid]")
    .forEach((card) => {
      const uid = card.getAttribute("data-sa-uid");
      if (uid && saState.selectedUserIds.has(uid)) {
        card.classList.add("is-selected");
      }
    });
  syncSuperadminBulkUI();
}

function clearSuperadminBulkSelection() {
  saState.selectedUserIds.clear();
  document
    .querySelectorAll("#sa-users-list .sa-user-item.is-selected")
    .forEach((card) => card.classList.remove("is-selected"));
  syncSuperadminBulkUI();
}

async function saRunBulkAction(action) {
  if (!(await ensureOnline("Connect to internet to run bulk actions."))) return;
  const ids = Array.from(saState.selectedUserIds);
  if (ids.length === 0) return;

  const actionMeta = {
    RESET_DEVICE: {
      title: "Reset Device Lock?",
      msg: `Reset device lock for ${ids.length} selected user(s)? Test accounts with NO_LOCK will remain unlocked.`,
      btn: "Reset Devices",
      done: "device lock(s) reset",
      tone: "priority",
    },
    APPROVE: {
      title: "Approve Selected Users?",
      msg: `Approve & verify email for ${ids.length} selected user(s)? Already approved users will be skipped.`,
      btn: "Approve All",
      done: "user(s) approved & verified",
      tone: "verify",
    },
    HIDE_DIRECTORY: {
      title: "Hide in Employees Tab?",
      msg: `Hide ${ids.length} selected user(s) from the Employees directory?`,
      btn: "Hide Selected",
      done: "user(s) hidden from Employees",
      tone: "primary",
    },
    SHOW_DIRECTORY: {
      title: "Show in Employees Tab?",
      msg: `Make ${ids.length} selected user(s) visible in the Employees directory?`,
      btn: "Show Selected",
      done: "user(s) shown in Employees",
      tone: "primary",
    },
    SUSPEND: {
      title: "Suspend Selected Users?",
      msg: `Suspend ${ids.length} selected user(s)? They will be blocked from using DakMitra.`,
      btn: "Suspend All",
      done: "user(s) suspended",
      tone: "danger",
    },
  };

  const meta = actionMeta[action];
  if (!meta) return;

  const executeBulk = async (note = null) => {
    if (!(await ensureOnline("Connect to internet to run bulk actions."))) {
      return false;
    }
    try {
      let count = 0;
      let failedCount = 0;

      if (action === "APPROVE") {
        showToast("⏳ Approving & verifying selected users...", "info");
        const res = await invokeSuperadminAuthOp({
          action: "bulk_approve_and_verify",
          targetUserIds: ids,
        });
        if (!res) return false;
        count = Number(res.affectedCount || 0);
        failedCount = Number(res.failedCount || 0);
      } else {
        const { data: affectedCount, error } = await supabaseClient.rpc(
          "superadmin_bulk_user_action",
          {
            p_user_ids: ids,
            p_action: action,
            p_note: note,
          }
        );
        if (error) throw error;
        count = Number(affectedCount || 0);
      }

      if (failedCount > 0) {
        showToast(
          `⚠️ Approved ${count}, failed ${failedCount} user(s).`,
          "warning"
        );
      } else {
        showToast(
          count > 0
            ? `✅ ${count} ${meta.done}.`
            : "ℹ️ No selected users needed changes.",
          count > 0 ? "success" : "info"
        );
      }
      if (action === "HIDE_DIRECTORY" || action === "SHOW_DIRECTORY") {
        localStorage.removeItem("dakmitra_members_cache");
        if (typeof membersDirectoryLoaded !== "undefined") {
          membersDirectoryLoaded = false;
        }
      }
      toggleSuperadminBulkMode(false);
      await loadSuperadminUsers(true);
      if (action === "APPROVE" || action === "RESET_DEVICE") {
        refreshSuperadminAlertsBadge();
      }
      return true;
    } catch (err) {
      console.error("Bulk user action error:", err);
      showToast(`❌ ${err?.message || "Bulk action failed."}`, "error");
      return false;
    }
  };

  if (action === "SUSPEND") {
    openSuperadminUserModal({
      title: meta.title,
      desc: meta.msg,
      label: "Reason (Optional)",
      placeholder: "e.g. Duplicate account or not verified staff",
      confirmText: meta.btn,
      onConfirm: async (note, btn) => {
        setButtonState(btn, "loading", "Suspending...");
        try {
          const ok = await executeBulk(note || null);
          if (ok) closeSuperadminUserModal();
        } finally {
          setButtonState(btn, "idle");
        }
      },
    });
    return;
  }

  showCustomConfirm(
    meta.title,
    meta.msg,
    meta.btn,
    () => {
      executeBulk(null);
    },
    { tone: meta.tone }
  );
}

function renderSuperadminUsersList() {
  const listEl = document.getElementById("sa-users-list");
  if (!listEl) return;

  if (typeof hydrateMemberContribStatsFromLocalCache === "function") {
    hydrateMemberContribStatsFromLocalCache();
  }

  const q = (document.getElementById("sa-users-search")?.value || "")
    .trim()
    .toLowerCase();

  const textMatched = saState.users.filter((u) => {
    if (!q) return true;
    const hay = `${u.name || ""} ${u.email || ""} ${u.employee_id || ""} ${
      u.designation || ""
    } ${u.office_name || ""} ${u.branch_office_name || ""}`.toLowerCase();
    return hay.includes(q);
  });

  // Update live filter chip counters
  let loggedInCount = 0;
  let loggedOutCount = 0;
  let pendingCount = 0;
  let adminCount = 0;
  let blockedCount = 0;
  for (let i = 0; i < textMatched.length; i++) {
    const u = textMatched[i];
    if (u.is_logged_in) loggedInCount++;
    else loggedOutCount++;
    if (u.approval_status === "PENDING") pendingCount++;
    if (u.is_admin || u.is_superadmin) adminCount++;
    if (u.approval_status === "REJECTED" || u.approval_status === "SUSPENDED") {
      blockedCount++;
    }
  }

  const setTxt = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.textContent = String(val);
  };
  setTxt("sa-ucount-all", textMatched.length);
  setTxt("sa-ucount-loggedin", loggedInCount);
  setTxt("sa-ucount-loggedout", loggedOutCount);
  setTxt("sa-ucount-pending", pendingCount);
  setTxt("sa-ucount-admins", adminCount);
  setTxt("sa-ucount-blocked", blockedCount);

  const filtered = textMatched.filter((u) => {
    if (saState.userFilter === "logged_in" && !u.is_logged_in) {
      return false;
    }
    if (saState.userFilter === "logged_out" && u.is_logged_in) {
      return false;
    }
    if (saState.userFilter === "pending" && u.approval_status !== "PENDING") {
      return false;
    }
    if (saState.userFilter === "admins" && !u.is_admin && !u.is_superadmin) {
      return false;
    }
    if (
      saState.userFilter === "blocked" &&
      !["REJECTED", "SUSPENDED"].includes(u.approval_status)
    ) {
      return false;
    }
    return true;
  });

  saState.lastFilteredUserIds = filtered
    .filter((u) => !u.is_superadmin)
    .map((u) => String(u.id));

  if (filtered.length === 0) {
    listEl.innerHTML = `<div class="list-empty">No matching users found.</div>`;
    syncSuperadminBulkUI();
    return;
  }

  listEl.innerHTML = filtered
    .map((u) => {
      const uidRaw = String(u.id);
      const uid = escapeForOnclick(uidRaw);
      const displayName = u.name || "Unnamed";
      const uname = escapeForOnclick(u.name || u.email || "User");
      const initial =
        (u.name || u.email || "U").trim().charAt(0).toUpperCase() || "U";
      const status = String(u.approval_status || "APPROVED").toUpperCase();
      const isApproved = status === "APPROVED";
      const isPending = status === "PENDING";
      const isBlocked = status === "REJECTED" || status === "SUSPENDED";
      const hasActions = !u.is_superadmin;
      const isExpanded = saState.expandedUserId === uidRaw;

      const cardToneCls = isPending
        ? "is-pending"
        : isBlocked
        ? "is-blocked"
        : "";
      const statusPillCls = isPending
        ? "is-pending"
        : isBlocked
        ? "is-blocked"
        : "is-approved";

      const statusLabel = SA_STATUS_LABELS[status] || status;

      const officeDisp =
        typeof formatProfileOfficeDisplay === "function"
          ? formatProfileOfficeDisplay(u)
          : {
              primary: u.branch_office_name || u.office_name || "",
              secondary: "",
            };

      const roleBadge = u.is_superadmin
        ? SA_SUPERADMIN_BADGE_HTML
        : u.is_admin
        ? getAdminBadgeHTML()
        : u.is_eligible_office_admin &&
          u.office_admin_verified &&
          typeof getOfficeAdminBadgeHTML === "function"
        ? getOfficeAdminBadgeHTML()
        : "";

      // Collapsed activity line (prefer last_seen_at, fallback to last_sign_in_at)
      let activityText = "Never signed in";
      if (u.last_seen_at) {
        activityText = `Active ${formatSaRelativeTime(u.last_seen_at)}`;
      } else if (u.last_sign_in_at) {
        activityText = `Signed in ${formatSaRelativeTime(u.last_sign_in_at)}`;
      }

      const infoItems = [
        `<span class="sa-user-info-item">${SA_ICON_ID}<span>${escapeHTML(
          u.employee_id || "No ID"
        )}</span></span>`,
      ];
      if (u.mobile) {
        infoItems.push(
          `<span class="sa-user-info-item">${SA_ICON_PHONE}<span>${escapeHTML(
            u.mobile
          )}</span></span>`
        );
      }
      if (officeDisp.primary) {
        infoItems.push(
          `<span class="sa-user-info-item"><span>🏢 ${escapeHTML(
            officeDisp.primary
          )}</span></span>`
        );
      }
      if (u.hub_code) {
        infoItems.push(
          `<span class="sa-user-info-item"><span>🗺️ ${escapeHTML(
            u.hub_code
          )}</span></span>`
        );
      }

      const isNoLock = u.device_id === "NO_LOCK";
      const isDeviceLocked = Boolean(u.device_id && !isNoLock);
      const isUnlockedRegular =
        !u.is_superadmin && !isNoLock && !isDeviceLocked;

      // Collapsed card: session status + exceptions only
      const statePills = [
        u.is_logged_in
          ? `<span class="sa-meta-tag is-logged-in"><span>Logged In</span></span>`
          : `<span class="sa-meta-tag is-logged-out"><span>Logged Out</span></span>`,
      ];
      if (
        !u.is_superadmin &&
        !u.is_admin &&
        u.is_eligible_office_admin &&
        !u.office_admin_verified
      ) {
        statePills.push(
          `<span class="sa-meta-tag is-unverified"><span>⏳ Office Admin Paused</span></span>`
        );
      }
      if (!u.email_confirmed_at) {
        statePills.push(
          `<span class="sa-meta-tag is-unverified">${SA_ICON_MAIL}<span>Unverified</span></span>`
        );
      }
      if (isUnlockedRegular) {
        statePills.push(
          `<span class="sa-meta-tag is-unverified">${SA_ICON_UNLOCK}<span>Unlocked</span></span>`
        );
      } else if (isNoLock) {
        statePills.push(
          `<span class="sa-meta-tag is-hidden">${SA_ICON_UNLOCK}<span>No Lock</span></span>`
        );
      }
      if (u.hide_in_directory) {
        statePills.push(
          `<span class="sa-meta-tag is-hidden">${SA_ICON_EYE_OFF}<span>Hidden</span></span>`
        );
      }

      // Expanded drawer: full Security pills side-by-side
      const drawerEmailPill = u.email_confirmed_at
        ? `<span class="sa-meta-tag is-verified">${SA_ICON_CHECK}<span>Email</span></span>`
        : `<span class="sa-meta-tag is-unverified">${SA_ICON_MAIL}<span>Unverified</span></span>`;

      const drawerDevicePill = isNoLock
        ? `<span class="sa-meta-tag is-hidden">${SA_ICON_UNLOCK}<span>Bypassed (NO_LOCK)</span></span>`
        : u.is_superadmin
        ? `<span class="sa-meta-tag is-hidden">${SA_ICON_UNLOCK}<span>Bypassed</span></span>`
        : isDeviceLocked
        ? `<span class="sa-meta-tag is-locked">${SA_ICON_LOCK}<span>Locked</span></span>`
        : `<span class="sa-meta-tag is-unverified">${SA_ICON_UNLOCK}<span>Unlocked</span></span>`;

      let pendingBarHtml = "";
      let actionGroupsHtml = "";

      if (hasActions) {
        if (isPending) {
          pendingBarHtml = `
            <div class="sa-pending-quick-bar">
              <button type="button" class="dm-btn dm-btn-primary dm-btn-sm" onclick="saApproveAndVerify('${uid}', false)">✅ Approve</button>
              <button type="button" class="dm-btn dm-btn-danger-soft dm-btn-sm" onclick="saPromptUserStatus('${uid}', 'REJECTED', '${uname}')">❌ Reject</button>
            </div>`;
        }

        const manageBtns = [];
        if (isBlocked) {
          manageBtns.push(
            `<button type="button" class="dm-btn dm-btn-primary dm-btn-sm" onclick="saApproveAndVerify('${uid}', false)">✅ Re-Approve</button>`
          );
        }
        if (!u.is_admin && u.is_eligible_office_admin) {
          manageBtns.push(
            u.office_admin_verified
              ? `<button type="button" class="dm-btn dm-btn-secondary dm-btn-sm" onclick="saSetOfficeAdminVerified('${uid}', false, '${uname}')">⏸️ Pause Office Admin</button>`
              : `<button type="button" class="dm-btn dm-btn-primary dm-btn-sm" onclick="saSetOfficeAdminVerified('${uid}', true, '${uname}')">🛡️ Verify Office Admin</button>`
          );
        }
        manageBtns.push(
          u.is_admin
            ? `<button type="button" class="dm-btn dm-btn-secondary dm-btn-sm" onclick="saToggleAdmin('${uid}', false, '${uname}')">⬇️ Remove Admin</button>`
            : `<button type="button" class="dm-btn dm-btn-secondary dm-btn-sm" onclick="saToggleAdmin('${uid}', true, '${uname}')">🛡️ Make Admin</button>`
        );
        manageBtns.push(
          `<button type="button" class="dm-btn dm-btn-secondary dm-btn-sm" onclick="saPromptPasswordReset('${uid}', '${uname}')">🔑 Reset PW</button>`
        );
        manageBtns.push(
          `<button type="button" class="dm-btn dm-btn-secondary dm-btn-sm" onclick="openSuperadminUsageDetailModal('${uid}', '${uname}')">${DM_ICONS.stats}<span>Usage</span></button>`
        );
        manageBtns.push(
          `<button type="button" class="dm-btn dm-btn-secondary dm-btn-sm" onclick="saOpenUserCocoonModal('${uid}', '${uname}')">🗺️ Hub / Cocoon</button>`
        );
        manageBtns.push(
          `<button type="button" class="dm-btn dm-btn-secondary dm-btn-sm" onclick="saOpenGrantPlanModal('${uid}', '${uname}')">⭐ Plan</button>`
        );
        manageBtns.push(
          `<button type="button" class="dm-btn dm-btn-secondary dm-btn-sm" onclick="saResetUserUsageToday('${uid}', '${uname}')">↺ Reset Quota</button>`
        );
        manageBtns.push(
          u.hide_in_directory
            ? `<button type="button" class="dm-btn dm-btn-secondary dm-btn-sm" onclick="saToggleDirectoryVisibility('${uid}', false, '${uname}')">👁️ Show in Employees</button>`
            : `<button type="button" class="dm-btn dm-btn-secondary dm-btn-sm" onclick="saToggleDirectoryVisibility('${uid}', true, '${uname}')">🙈 Hide in Employees</button>`
        );
        if (isDeviceLocked) {
          manageBtns.push(
            `<button type="button" class="dm-btn dm-btn-secondary dm-btn-sm" onclick="saResetDevice('${uid}', '${uname}')">📱 Reset Device</button>`
          );
        }

        const dangerBtns = [];
        if (isApproved) {
          dangerBtns.push(
            `<button type="button" class="dm-btn dm-btn-danger-soft dm-btn-sm" onclick="saPromptUserStatus('${uid}', 'SUSPENDED', '${uname}')">🚫 Suspend</button>`
          );
        }
        dangerBtns.push(
          `<button type="button" class="dm-btn dm-btn-danger-soft dm-btn-sm" onclick="saDeleteUserAccount('${uid}', '${uname}')">🗑️ Delete</button>`
        );

        actionGroupsHtml = `
            <div class="sa-action-group">
              <span class="sa-action-group-label">Role &amp; Security</span>
              <div class="sa-action-grid">${manageBtns.join("")}</div>
            </div>
            <div class="sa-action-group is-danger">
              <span class="sa-action-group-label">Danger Zone</span>
              <div class="sa-action-grid">${dangerBtns.join("")}</div>
            </div>`;
      }

      const drawerHtml = `
          <div class="sa-user-drawer">
            <div class="sa-drawer-details">
              <div class="sa-drawer-detail-row">
                <span class="sa-drawer-detail-label">Account Status</span>
                <span class="sa-status-pill ${statusPillCls}">${escapeHTML(
        statusLabel
      )}</span>
              </div>
              <div class="sa-drawer-detail-row">
                <span class="sa-drawer-detail-label">Security</span>
                <div class="sa-user-state-pills" style="justify-content: flex-end;">
                  ${drawerEmailPill}
                  ${drawerDevicePill}
                </div>
              </div>
              <div class="sa-drawer-detail-row">
                <span class="sa-drawer-detail-label">Designation</span>
                <span class="sa-drawer-detail-val">${escapeHTML(
                  u.designation || "Employee"
                )}</span>
              </div>
              <div class="sa-drawer-detail-row">
                <span class="sa-drawer-detail-label">Office</span>
                <span class="sa-drawer-detail-val">${escapeHTML(
                  officeDisp.primary
                    ? officeDisp.secondary
                      ? `${officeDisp.primary} (${officeDisp.secondary})`
                      : officeDisp.primary
                    : "Not Assigned"
                )}</span>
              </div>
              <div class="sa-drawer-detail-row">
                <span class="sa-drawer-detail-label">Hub / Cocoon</span>
                <span class="sa-drawer-detail-val">${escapeHTML(
                  u.hub_name
                    ? `${u.hub_name} [${u.hub_code}]${
                        u.home_district_name ? ` • ${u.home_district_name}` : ""
                      }`
                    : u.home_district_name || "Unassigned"
                )}</span>
              </div>
              <div class="sa-drawer-detail-row">
                <span class="sa-drawer-detail-label">Email</span>
                <span class="sa-drawer-detail-val">${escapeHTML(
                  u.email || "Not Set"
                )}</span>
              </div>
              <div class="sa-drawer-detail-row">
                <span class="sa-drawer-detail-label">Last Sign-In</span>
                <span class="sa-drawer-detail-val">${escapeHTML(
                  formatSaRelativeTime(u.last_sign_in_at)
                )}</span>
              </div>
            </div>
            ${actionGroupsHtml}
          </div>`;

      const inBulk = Boolean(saState.bulkMode);
      const canSelect = inBulk && !u.is_superadmin;
      const isSelected = canSelect && saState.selectedUserIds.has(uidRaw);

      const cardClasses = [
        "sa-user-card",
        "sa-user-item",
        cardToneCls,
        !inBulk && isExpanded ? "is-expanded" : "",
        isSelected ? "is-selected" : "",
        inBulk && u.is_superadmin ? "is-bulk-disabled" : "",
      ]
        .filter(Boolean)
        .join(" ");

      const headAttrs = inBulk
        ? canSelect
          ? `class="sa-user-head is-clickable" role="checkbox" tabindex="0" aria-checked="${
              isSelected ? "true" : "false"
            }" onclick="toggleSuperadminUserSelection('${uid}')" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();toggleSuperadminUserSelection('${uid}');}"`
          : `class="sa-user-head"`
        : `class="sa-user-head is-clickable" role="button" tabindex="0" aria-expanded="${
            isExpanded ? "true" : "false"
          }" onclick="toggleSuperadminUserCard('${uid}')" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();toggleSuperadminUserCard('${uid}');}"`;

      const rightControlHtml = inBulk
        ? canSelect
          ? `<span class="sa-bulk-check" aria-hidden="true">${SA_ICON_CHECK}</span>`
          : ""
        : `<span class="sa-user-chevron" aria-hidden="true">▾</span>`;

      const avatar =
        typeof getUserAvatarInfo === "function"
          ? getUserAvatarInfo({
              userId: u.id,
              name: u.name || u.email || "U",
              avatarUrl: u.avatar_url,
              lazy: true,
              idSuffix: "sa",
            })
          : { isCrest: false, html: escapeHTML(initial) };
      const avatarCls = `sa-user-avatar${
        avatar.isCrest ? " is-crest-avatar" : ""
      }`;
      const avatarHtml = inBulk
        ? `<div class="${avatarCls}" aria-hidden="true">${avatar.html}</div>`
        : `<div
                    class="${avatarCls}"
                    role="button"
                    tabindex="0"
                    style="cursor: pointer;"
                    onclick="event.stopPropagation(); if (typeof openUserProfileModal === 'function') openUserProfileModal('${uid}', '${uname}');"
                    onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();event.stopPropagation();if(typeof openUserProfileModal==='function')openUserProfileModal('${uid}','${uname}');}"
                    title="View ${escapeHTML(displayName)}'s profile"
                    aria-label="View ${escapeHTML(displayName)}'s profile"
                  >${avatar.html}</div>`;

      return `
              <div class="${cardClasses}" data-sa-uid="${escapeHTML(uidRaw)}">
                <div ${headAttrs}>
                  ${avatarHtml}
                  <div class="sa-user-main">
                  <div class="sa-user-top-row">
                    <div class="sa-user-identity">
                      <span class="sa-user-name">${escapeHTML(
                        displayName
                      )}</span>
                      ${roleBadge}
                    </div>
                    <div class="sa-user-head-right">
                      ${
                        !isApproved
                          ? `<span class="sa-status-pill ${statusPillCls}">${escapeHTML(
                              statusLabel
                            )}</span>`
                          : ""
                      }
                      ${rightControlHtml}
                    </div>
                  </div>
                  <div class="sa-user-activity">${SA_ICON_CLOCK}<span>${escapeHTML(
        activityText
      )}</span></div>
                  <div class="sa-user-meta-row">
                    <div class="sa-user-info-items">${infoItems.join("")}</div>
                    <div class="sa-user-state-pills">${statePills.join(
                      ""
                    )}</div>
                  </div>
                  ${
                    u.status_note
                      ? `<div class="sa-user-note">Note: ${escapeHTML(
                          u.status_note
                        )}</div>`
                      : ""
                  }
                </div>
              </div>
              ${inBulk ? "" : pendingBarHtml}
              ${inBulk ? "" : drawerHtml}
            </div>`;
    })
    .join("");

  syncSuperadminBulkUI();
}

async function invokeSuperadminAuthOp(payload) {
  if (!(await ensureOnline("Connect to internet to perform this action.")))
    return null;
  await ensureSupabaseReady();
  const { data, error } = await supabaseClient.functions.invoke(
    "superadmin-auth-ops",
    { body: payload }
  );
  if (error) {
    let msg = error.message || "Auth operation failed";
    try {
      const body = await error.context?.json();
      if (body?.error) msg = body.error;
    } catch (_) {}
    throw new Error(msg);
  }
  if (data?.error) throw new Error(data.error);
  return data;
}

async function saApproveAndVerify(userId, makeAdmin = false) {
  try {
    if (navigator.onLine) showToast("⏳ Approving user...", "info");
    const res = await invokeSuperadminAuthOp({
      action: "approve_and_verify",
      targetUserId: userId,
      makeAdmin,
    });
    if (!res) return;
    showToast("✅ User approved & email verified!", "success");
    await loadSuperadminUsers(true);
  } catch (err) {
    showToast("❌ " + err.message, "error");
  }
}

async function saSetOfficeAdminVerified(userId, verified, name) {
  const title = verified ? "Verify Office Admin?" : "Pause Office Admin?";
  const msg = verified
    ? `Activate Office Admin privileges for ${name} for their assigned delivery office?`
    : `Pause Office Admin privileges for ${name}? They will remain listed in their office's staff details.`;

  showCustomConfirm(
    title,
    msg,
    verified ? "Verify Office Admin" : "Pause Office Admin",
    async () => {
      if (
        !(await ensureOnline(
          "Connect to internet to update Office Admin status."
        ))
      ) {
        return;
      }
      try {
        await ensureSupabaseReady();
        const { error } = await supabaseClient.rpc(
          "superadmin_set_office_admin_verified",
          {
            p_target_user_id: userId,
            p_verified: Boolean(verified),
          }
        );
        if (error) throw error;

        localStorage.removeItem("dakmitra_members_cache");
        if (typeof membersDirectoryLoaded !== "undefined") {
          membersDirectoryLoaded = false;
        }
        showToast(
          verified
            ? `🛡️ Office Admin verified for ${name}!`
            : `⏸️ Office Admin paused for ${name}.`,
          "success"
        );
        await loadSuperadminUsers(true);
        refreshSuperadminAlertsBadge();
      } catch (err) {
        showToast("❌ " + err.message, "error");
      }
    },
    { tone: verified ? "verify" : "priority" }
  );
}

async function saToggleAdmin(userId, makeAdmin, name) {
  const title = makeAdmin ? "Promote to Admin?" : "Remove Admin Status?";
  const msg = makeAdmin
    ? `Grant Admin rights to ${name}?`
    : `Remove Admin rights from ${name}?`;
  showCustomConfirm(
    title,
    msg,
    makeAdmin ? "Make Admin" : "Remove Admin",
    async () => {
      if (!(await ensureOnline("Connect to internet to update role."))) return;
      try {
        await ensureSupabaseReady();
        const { error } = await supabaseClient.rpc(
          "superadmin_set_admin_status",
          {
            p_target_user_id: userId,
            p_make_admin: makeAdmin,
          }
        );
        if (error) throw error;
        showToast(
          makeAdmin
            ? `🛡️ ${name} is now an Admin!`
            : `⬇️ Admin removed from ${name}.`,
          "success"
        );
        await loadSuperadminUsers(true);
      } catch (err) {
        showToast("❌ " + err.message, "error");
      }
    },
    { tone: makeAdmin ? "primary" : "danger" }
  );
}

async function saResetDevice(userId, name) {
  showCustomConfirm(
    "Reset Device Lock?",
    `Allow ${name} to sign in on a new phone/browser?`,
    "Reset Device",
    async () => {
      if (!(await ensureOnline("Connect to internet to reset device."))) return;
      try {
        await ensureSupabaseReady();
        const { error } = await supabaseClient.rpc(
          "superadmin_reset_device_lock",
          {
            p_target_user_id: userId,
          }
        );
        if (error) throw error;
        showToast("📱 Device lock cleared!", "success");
        await loadSuperadminUsers(true);
      } catch (err) {
        showToast("❌ " + err.message, "error");
      }
    }
  );
}

function closeSuperadminUserModal() {
  document.getElementById("sa-user-modal-overlay")?.classList.remove("show");
  const input = document.getElementById("sa-user-modal-input");
  if (input) {
    input.value = "";
    input.type = "text";
  }
}

function openSuperadminUserModal({
  title,
  desc,
  label,
  placeholder,
  type = "text",
  confirmText = "Confirm",
  onConfirm,
}) {
  window.ensureModalMounted?.("sa-user-modal-overlay");
  document.getElementById("sa-user-modal-title").textContent = title;
  document.getElementById("sa-user-modal-desc").textContent = desc;
  document.getElementById("sa-user-modal-label").textContent = label;
  const input = document.getElementById("sa-user-modal-input");
  input.type = type;
  input.value = "";
  input.placeholder = placeholder || "";

  const btn = document.getElementById("sa-user-modal-confirm");
  const freshBtn = btn.cloneNode(true);
  freshBtn.disabled = false;
  freshBtn.classList.remove("is-loading", "is-success");
  delete freshBtn.dataset.originalHtml;
  freshBtn.textContent = confirmText;

  btn.parentNode.replaceChild(freshBtn, btn);
  freshBtn.addEventListener("click", () =>
    onConfirm(input.value.trim(), freshBtn)
  );

  document.getElementById("sa-user-modal-overlay").classList.add("show");
  setTimeout(() => input.focus(), 100);
}

function saPromptUserStatus(userId, status, name) {
  openSuperadminUserModal({
    title: status === "REJECTED" ? `Reject ${name}?` : `Suspend ${name}?`,
    desc: "This user will be blocked from signing in and accessing data.",
    label: "Reason (Optional)",
    placeholder: "e.g. Duplicate account or not verified staff",
    confirmText: status === "REJECTED" ? "Reject User" : "Suspend User",
    onConfirm: async (note, btn) => {
      if (!(await ensureOnline("Connect to internet to update status.")))
        return;
      setButtonState(btn, "loading", "Saving...");
      try {
        await ensureSupabaseReady();
        const { error } = await supabaseClient.rpc(
          "superadmin_set_user_approval",
          {
            p_target_user_id: userId,
            p_status: status,
            p_note: note || null,
          }
        );
        if (error) throw error;
        closeSuperadminUserModal();
        showToast(`✅ User marked as ${status}.`, "success");
        await loadSuperadminUsers(true);
      } catch (err) {
        showToast("❌ " + err.message, "error");
      } finally {
        setButtonState(btn, "idle");
      }
    },
  });
}

function saPromptPasswordReset(userId, name) {
  openSuperadminUserModal({
    title: `Reset Password`,
    desc: `Set a new password for ${name} (minimum 6 characters).`,
    label: "New Password",
    placeholder: "At least 6 characters",
    type: "password",
    confirmText: "Update Password",
    onConfirm: async (pw, btn) => {
      if (pw.length < 6)
        return showToast("⚠️ Minimum 6 characters.", "warning");
      setButtonState(btn, "loading", "Updating...");
      try {
        const res = await invokeSuperadminAuthOp({
          action: "reset_password",
          targetUserId: userId,
          newPassword: pw,
        });
        if (!res) return;
        closeSuperadminUserModal();
        showToast("🔑 Password updated successfully!", "success");
      } catch (err) {
        showToast("❌ " + err.message, "error");
      } finally {
        setButtonState(btn, "idle");
      }
    },
  });
}

function saDeleteUserAccount(userId, name) {
  showCustomConfirm(
    `Delete ${name}?`,
    "Permanently removes this user's login & profile. Postal records they added will be safely preserved.",
    "Delete Permanently",
    async () => {
      try {
        if (navigator.onLine) showToast("⏳ Deleting account...", "info");
        const res = await invokeSuperadminAuthOp({
          action: "delete_user",
          targetUserId: userId,
        });
        if (!res) return;
        showToast("🗑️ Account deleted.", "success");
        await loadSuperadminUsers(true);
      } catch (err) {
        showToast("❌ " + err.message, "error");
      }
    }
  );
}

// --- TAB 3: VISUAL DATABASE EXPLORER ---
async function initSuperadminDbExplorer() {
  if (saState.schema.length > 0) {
    if (saState.dbTable) loadSuperadminTableRows(false);
    return;
  }
  if (!(await ensureOnline("Connect to internet to browse database."))) return;

  const wrap = document.getElementById("sa-db-table-wrap");
  if (wrap)
    wrap.innerHTML = `<div style="padding:20px; text-align:center;">Loading schema...</div>`;

  try {
    await ensureSupabaseReady();
    const { data, error } = await supabaseClient.rpc(
      "superadmin_get_schema_overview"
    );
    if (error) throw error;
    saState.schema = Array.isArray(data) ? data : [];

    const select = document.getElementById("sa-db-table-select");
    if (select) {
      select.innerHTML = saState.schema
        .map(
          (t) =>
            `<option value="${escapeHTML(t.table_name)}">${escapeHTML(
              t.table_name
            )} (${t.row_count})</option>`
        )
        .join("");
    }

    if (saState.schema.length > 0) {
      saState.dbTable = saState.schema[0].table_name;
      onSuperadminTableChange(saState.dbTable);
    }
  } catch (err) {
    if (wrap)
      wrap.innerHTML = `<div style="padding:20px; color:#ef4444;">${escapeHTML(
        err.message
      )}</div>`;
  }
}

function getActiveDbTableMeta() {
  return saState.schema.find((t) => t.table_name === saState.dbTable) || null;
}

function onSuperadminTableChange(tableName) {
  saState.dbTable = tableName;
  saState.dbPage = 0;
  saState.dbSortCol = null;
  saState.dbSortDir = "desc";
  const meta = getActiveDbTableMeta();
  document
    .getElementById("sa-db-add-btn")
    ?.classList.toggle("hidden", Boolean(meta?.readonly));
  loadSuperadminTableRows(true);
}

function handleSuperadminDbSearch() {
  clearTimeout(saState.dbSearchTimer);
  saState.dbSearchTimer = setTimeout(() => {
    saState.dbPage = 0;
    loadSuperadminTableRows(true);
  }, 300);
}

function sortSuperadminDbBy(col) {
  if (saState.dbSortCol === col) {
    saState.dbSortDir = saState.dbSortDir === "asc" ? "desc" : "asc";
  } else {
    saState.dbSortCol = col;
    saState.dbSortDir = "asc";
  }
  saState.dbPage = 0;
  loadSuperadminTableRows(true);
}

function changeSuperadminDbPage(delta) {
  const maxPage = Math.max(
    0,
    Math.ceil(saState.dbTotal / saState.dbPageSize) - 1
  );
  saState.dbPage = Math.min(maxPage, Math.max(0, saState.dbPage + delta));
  loadSuperadminTableRows(false);
}

async function loadSuperadminTableRows(reset = false) {
  if (!saState.dbTable) return;
  if (!(await ensureOnline("Connect to internet to query database."))) return;
  if (reset) saState.dbPage = 0;

  const wrap = document.getElementById("sa-db-table-wrap");
  const metaEl = document.getElementById("sa-db-meta");
  const pager = document.getElementById("sa-db-pager");
  if (wrap)
    wrap.innerHTML = `<div style="padding:20px; text-align:center;">Loading rows...</div>`;

  try {
    await ensureSupabaseReady();
    const search =
      document.getElementById("sa-db-search")?.value.trim() || null;
    const { data, error } = await supabaseClient.rpc("superadmin_query_table", {
      p_table: saState.dbTable,
      p_search: search,
      p_sort_col: saState.dbSortCol,
      p_sort_dir: saState.dbSortDir,
      p_limit: saState.dbPageSize,
      p_offset: saState.dbPage * saState.dbPageSize,
    });
    if (error) throw error;

    saState.dbRows = Array.isArray(data?.rows) ? data.rows : [];
    saState.dbTotal = Number(data?.total_count || 0);

    const tMeta = getActiveDbTableMeta();
    const cols = (tMeta?.columns || []).map((c) => c.name);
    if (metaEl) {
      metaEl.textContent = `${saState.dbTable} • ${saState.dbTotal} rows${
        tMeta?.readonly ? " (Read-Only)" : " • Tap any row to edit"
      }`;
    }

    if (saState.dbRows.length === 0) {
      wrap.innerHTML = `<div style="padding:24px; text-align:center; color:var(--text-light);">No rows found.</div>`;
      pager?.classList.add("hidden");
      return;
    }

    const headHtml = cols
      .map((c) => {
        const arrow =
          saState.dbSortCol === c
            ? saState.dbSortDir === "asc"
              ? " ▲"
              : " ▼"
            : "";
        return `<th onclick="sortSuperadminDbBy('${escapeForOnclick(
          c
        )}')">${escapeHTML(c)}${arrow}</th>`;
      })
      .join("");

    const bodyHtml = saState.dbRows
      .map((row, idx) => {
        const cells = cols
          .map((c) => {
            const v = row[c];
            const txt =
              v === null || v === undefined
                ? "NULL"
                : typeof v === "object"
                ? JSON.stringify(v)
                : String(v);
            return `<td title="${escapeHTML(txt)}">${escapeHTML(
              txt.slice(0, 80)
            )}</td>`;
          })
          .join("");
        return `<tr onclick="openSuperadminDbRowModal('UPDATE', ${idx})">${cells}</tr>`;
      })
      .join("");

    wrap.innerHTML = `<table class="sa-db-table"><thead><tr>${headHtml}</tr></thead><tbody>${bodyHtml}</tbody></table>`;

    const totalPages = Math.max(
      1,
      Math.ceil(saState.dbTotal / saState.dbPageSize)
    );
    if (pager) {
      pager.classList.toggle("hidden", totalPages <= 1);
      document.getElementById("sa-db-page-info").textContent = `Page ${
        saState.dbPage + 1
      } / ${totalPages}`;
      document.getElementById("sa-db-prev-btn").disabled = saState.dbPage <= 0;
      document.getElementById("sa-db-next-btn").disabled =
        saState.dbPage + 1 >= totalPages;
    }
  } catch (err) {
    if (wrap)
      wrap.innerHTML = `<div style="padding:20px; color:#ef4444;">${escapeHTML(
        err.message
      )}</div>`;
  }
}

function formatPgArrayInputValue(val) {
  if (val === null || val === undefined) return "";
  if (!Array.isArray(val)) return String(val);
  const items = val.map((el) => {
    if (el === null || el === undefined) return "NULL";
    const s = String(el);
    if (s === "" || /^null$/i.test(s) || /[{},"\s\\]/.test(s)) {
      return `"${s.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
    }
    return s;
  });
  return `{${items.join(",")}}`;
}

function normalizePgArrayLiteral(rawInput) {
  const trimmed = String(rawInput ?? "").trim();
  if (trimmed === "") return null;
  if (trimmed.startsWith("{") && trimmed.endsWith("}")) return trimmed;
  if (trimmed.startsWith("[") && trimmed.endsWith("]")) {
    const parsed = JSON.parse(trimmed);
    if (!Array.isArray(parsed)) {
      throw new Error("Expected a JSON array or Postgres {a,b} literal.");
    }
    return formatPgArrayInputValue(parsed);
  }
  const parts = trimmed
    .split(",")
    .map((p) => p.trim())
    .filter((p) => p.length > 0);
  return formatPgArrayInputValue(parts);
}

function openSuperadminDbRowModal(op, rowIdx = null) {
  const tMeta = getActiveDbTableMeta();
  if (!tMeta) return;
  window.ensureModalMounted?.("sa-db-modal-overlay");
  window.observeDynamicClearContainer?.("sa-db-modal-fields");
  saState.dbModalOp = op;
  saState.dbModalRow = op === "UPDATE" ? saState.dbRows[rowIdx] : null;

  document.getElementById("sa-db-modal-title").textContent =
    op === "INSERT"
      ? `Insert into ${tMeta.table_name}`
      : `Edit ${tMeta.table_name}`;
  document.getElementById("sa-db-modal-sub").textContent =
    op === "UPDATE" && tMeta.pk_column
      ? `${tMeta.pk_column}: ${saState.dbModalRow?.[tMeta.pk_column]}`
      : "Leave auto-generated fields blank";

  document
    .getElementById("sa-db-delete-btn")
    ?.classList.toggle("hidden", op !== "UPDATE" || tMeta.readonly);
  document
    .getElementById("sa-db-save-btn")
    ?.classList.toggle("hidden", Boolean(tMeta.readonly));

  const fieldsEl = document.getElementById("sa-db-modal-fields");
  fieldsEl.innerHTML = (tMeta.columns || [])
    .map((col) => {
      const isPkLocked = op === "UPDATE" && col.is_pk;
      const disabled = isPkLocked || tMeta.readonly ? "disabled" : "";
      const rawVal = saState.dbModalRow ? saState.dbModalRow[col.name] : null;
      const isJson = col.type === "jsonb" || col.type === "json";
      const isBool = col.type === "boolean";
      const isPgArray = String(col.type || "").endsWith("[]");

      let controlHtml = "";
      if (isBool) {
        const strVal =
          rawVal === true ? "true" : rawVal === false ? "false" : "";
        controlHtml = `<select class="sa-db-field" data-col="${escapeHTML(
          col.name
        )}" data-type="boolean" ${disabled}>
            ${
              col.nullable
                ? `<option value="" ${
                    strVal === "" ? "selected" : ""
                  }>NULL</option>`
                : ""
            }
            <option value="true" ${
              strVal === "true" ? "selected" : ""
            }>true</option>
            <option value="false" ${
              strVal === "false" ? "selected" : ""
            }>false</option>
          </select>`;
      } else if (isJson) {
        const jStr =
          rawVal === null || rawVal === undefined
            ? ""
            : JSON.stringify(rawVal, null, 2);
        controlHtml = `<textarea class="bulk-textarea sa-db-field" style="min-height:80px; font-family:monospace; font-size:12px;" data-col="${escapeHTML(
          col.name
        )}" data-type="jsonb" ${disabled} placeholder="Valid JSON or empty for NULL">${escapeHTML(
          jStr
        )}</textarea>`;
      } else {
        const strVal =
          rawVal === null || rawVal === undefined
            ? ""
            : isPgArray
            ? formatPgArrayInputValue(rawVal)
            : String(rawVal);
        const ph = isPgArray
          ? col.nullable
            ? "{val1,val2} or empty for NULL"
            : "{val1,val2}"
          : col.nullable
          ? "NULL"
          : col.type;
        controlHtml = `<input type="text" class="sa-db-field" data-col="${escapeHTML(
          col.name
        )}" data-type="${escapeHTML(col.type)}" value="${escapeHTML(
          strVal
        )}" ${disabled} placeholder="${escapeHTML(ph)}" />`;
      }

      return `<div class="input-group" style="margin-bottom:10px;">
          <label>${escapeHTML(
            col.name
          )} <span style="opacity:0.65; font-weight:500;">(${escapeHTML(
        col.type
      )}${col.is_pk ? ", PK" : ""})</span></label>
          ${controlHtml}
        </div>`;
    })
    .join("");

  document.getElementById("sa-db-modal-overlay").classList.add("show");
}

function closeSuperadminDbModal() {
  document.getElementById("sa-db-modal-overlay")?.classList.remove("show");
}

async function saveSuperadminDbRow() {
  const tMeta = getActiveDbTableMeta();
  if (!tMeta || tMeta.readonly) return;
  if (!(await ensureOnline("Connect to internet to save row."))) return;

  const payload = {};
  const isUpdate =
    saState.dbModalOp === "UPDATE" && Boolean(saState.dbModalRow);
  const fields = document.querySelectorAll("#sa-db-modal-fields .sa-db-field");

  for (const el of fields) {
    if (el.disabled) continue;
    const col = el.getAttribute("data-col");
    const type = el.getAttribute("data-type");
    const val = el.value;

    if (!isUpdate && val.trim() === "") continue;

    const isPgArray = String(type || "").endsWith("[]");
    let parsedVal;
    if (type === "boolean") {
      parsedVal = val === "" ? null : val === "true";
    } else if (type === "jsonb") {
      if (val.trim() === "") {
        parsedVal = null;
      } else {
        try {
          parsedVal = JSON.parse(val);
        } catch (e) {
          return showToast(`⚠️ Invalid JSON in "${col}"`, "warning");
        }
      }
    } else if (isPgArray) {
      try {
        parsedVal = normalizePgArrayLiteral(val);
      } catch (e) {
        return showToast(`⚠️ Invalid array in "${col}"`, "warning");
      }
    } else {
      parsedVal = val === "" ? null : val;
    }

    if (isUpdate) {
      const origVal = saState.dbModalRow[col];
      if (type === "boolean") {
        const origBool =
          origVal === true ? true : origVal === false ? false : null;
        if (parsedVal === origBool) continue;
      } else if (type === "jsonb") {
        if (
          JSON.stringify(parsedVal ?? null) === JSON.stringify(origVal ?? null)
        ) {
          continue;
        }
      } else if (isPgArray) {
        const origArrLiteral =
          origVal === null || origVal === undefined
            ? null
            : formatPgArrayInputValue(origVal);
        if (parsedVal === origArrLiteral) continue;
      } else {
        const origStr =
          origVal === null || origVal === undefined ? "" : String(origVal);
        if (val === origStr) continue;
      }
    }

    payload[col] = parsedVal;
  }

  if (isUpdate && Object.keys(payload).length === 0) {
    closeSuperadminDbModal();
    return showToast("No changes made.", "info");
  }

  const btn = document.getElementById("sa-db-save-btn");
  setButtonState(btn, "loading", "Saving...");
  try {
    await ensureSupabaseReady();
    const pkVal =
      isUpdate && tMeta.pk_column
        ? String(saState.dbModalRow[tMeta.pk_column])
        : null;

    const { error } = await supabaseClient.rpc("superadmin_mutate_row", {
      p_table: tMeta.table_name,
      p_op: saState.dbModalOp,
      p_pk_col: tMeta.pk_column,
      p_pk_val: pkVal,
      p_data: payload,
    });
    if (error) throw error;

    closeSuperadminDbModal();
    showToast("✅ Database row saved!", "success");
    await loadSuperadminTableRows(false);
    if (tMeta.table_name === "post_offices") fetchAllPostOffices(true);
    if (
      tMeta.table_name === "delivery_offices" &&
      typeof fetchDeliveryOfficesBackground === "function"
    ) {
      fetchDeliveryOfficesBackground(true);
    }
    if (
      tMeta.table_name === "branch_office_staff" &&
      typeof fetchBranchOfficeStaffBackground === "function"
    ) {
      fetchBranchOfficeStaffBackground();
    }
    if (
      tMeta.table_name === "duplicate_resolutions" &&
      typeof fetchDuplicateResolutionsBackground === "function"
    ) {
      fetchDuplicateResolutionsBackground();
    }
    if (
      tMeta.table_name === "office_mnemonics" &&
      typeof fetchOfficeMnemonicsBackground === "function"
    ) {
      fetchOfficeMnemonicsBackground(true);
    }
    if (
      tMeta.table_name === "post_office_details" &&
      typeof fetchPostOfficeDetailsBackground === "function"
    ) {
      fetchPostOfficeDetailsBackground();
    }
    if (tMeta.table_name === "app_settings") fetchAndApplyAppConfig();
  } catch (err) {
    showToast("❌ " + err.message, "error");
  } finally {
    setButtonState(btn, "idle");
  }
}

function deleteSuperadminDbRow() {
  const tMeta = getActiveDbTableMeta();
  if (!tMeta || tMeta.readonly || !saState.dbModalRow) return;
  const pkVal = String(saState.dbModalRow[tMeta.pk_column]);

  showCustomConfirm(
    `Delete row from ${tMeta.table_name}?`,
    `Permanently delete ${tMeta.pk_column} = ${pkVal}? This cannot be undone.`,
    "Delete Row",
    async () => {
      if (!(await ensureOnline("Connect to internet to delete row."))) return;
      try {
        await ensureSupabaseReady();
        const { error } = await supabaseClient.rpc("superadmin_mutate_row", {
          p_table: tMeta.table_name,
          p_op: "DELETE",
          p_pk_col: tMeta.pk_column,
          p_pk_val: pkVal,
          p_data: {},
        });
        if (error) throw error;
        closeSuperadminDbModal();
        showToast("🗑️ Row deleted.", "success");
        await loadSuperadminTableRows(false);
        if (tMeta.table_name === "post_offices") fetchAllPostOffices(true);
        if (
          tMeta.table_name === "delivery_offices" &&
          typeof fetchDeliveryOfficesBackground === "function"
        ) {
          fetchDeliveryOfficesBackground(true);
        }
        if (
          tMeta.table_name === "branch_office_staff" &&
          typeof fetchBranchOfficeStaffBackground === "function"
        ) {
          fetchBranchOfficeStaffBackground();
        }
        if (
          tMeta.table_name === "duplicate_resolutions" &&
          typeof fetchDuplicateResolutionsBackground === "function"
        ) {
          fetchDuplicateResolutionsBackground();
        }
        if (
          tMeta.table_name === "office_mnemonics" &&
          typeof fetchOfficeMnemonicsBackground === "function"
        ) {
          fetchOfficeMnemonicsBackground(true);
        }
        if (
          tMeta.table_name === "post_office_details" &&
          typeof fetchPostOfficeDetailsBackground === "function"
        ) {
          fetchPostOfficeDetailsBackground();
        }
      } catch (err) {
        showToast("❌ " + err.message, "error");
      }
    }
  );
}

async function exportSuperadminTable(format) {
  if (!saState.dbTable) return;
  if (!(await ensureOnline("Connect to internet to export table."))) return;
  showToast(`⏳ Exporting all rows from ${saState.dbTable}...`, "info");

  try {
    await ensureSupabaseReady();
    const BATCH_SIZE = 500;
    const search =
      document.getElementById("sa-db-search")?.value.trim() || null;
    const rows = [];
    let offset = 0;
    let totalCount = Infinity;

    while (rows.length < totalCount) {
      const { data, error } = await supabaseClient.rpc(
        "superadmin_query_table",
        {
          p_table: saState.dbTable,
          p_search: search,
          p_sort_col: saState.dbSortCol,
          p_sort_dir: saState.dbSortDir,
          p_limit: BATCH_SIZE,
          p_offset: offset,
        }
      );
      if (error) throw error;

      const batch = Array.isArray(data?.rows) ? data.rows : [];
      const parsedTotal = Number(data?.total_count);
      if (!Number.isNaN(parsedTotal)) totalCount = parsedTotal;
      if (batch.length === 0) break;

      rows.push(...batch);
      offset += batch.length;
    }

    if (rows.length === 0) return showToast("No rows to export.", "warning");

    let content = "";
    let mime = "application/json";
    let ext = "json";

    if (format === "csv") {
      const cols = Object.keys(rows[0]);
      const esc = (v) =>
        `"${String(
          v === null || v === undefined
            ? ""
            : typeof v === "object"
            ? JSON.stringify(v)
            : v
        ).replace(/"/g, '""')}"`;
      content =
        cols.join(",") +
        "\n" +
        rows.map((r) => cols.map((c) => esc(r[c])).join(",")).join("\n");
      mime = "text/csv";
      ext = "csv";
    } else {
      content = JSON.stringify(rows, null, 2);
    }

    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `DakMitra_${saState.dbTable}.${ext}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);

    showToast(
      `📥 Exported ${rows.length} rows (${ext.toUpperCase()})!`,
      "success"
    );
  } catch (err) {
    showToast("❌ " + err.message, "error");
  }
}

// --- TAB 4: AUDIT LOG ---
async function loadSuperadminAuditLogs() {
  const listEl = document.getElementById("sa-audit-list");
  if (!listEl) return;
  if (!(await ensureOnline("Connect to internet to view audit logs."))) return;

  listEl.innerHTML = `<div class="skeleton-card"><div class="skeleton-line medium"></div></div>`;
  try {
    await ensureSupabaseReady();
    const { data, error } = await supabaseClient.rpc(
      "superadmin_get_audit_logs",
      {
        p_limit: 40,
        p_offset: 0,
      }
    );
    if (error) throw error;
    const logs = Array.isArray(data) ? data : [];
    if (logs.length === 0) {
      listEl.innerHTML = `<div class="list-empty">No Superadmin actions logged yet.</div>`;
      return;
    }

    listEl.innerHTML = logs
      .map((l) => {
        const dt = new Date(l.created_at).toLocaleString("en-IN", {
          dateStyle: "medium",
          timeStyle: "short",
        });
        return `
            <div class="sa-user-card">
              <div style="display:flex; justify-content:space-between; gap:8px; margin-bottom:4px;">
                <strong style="font-size:13px; color:var(--primary);">${escapeHTML(
                  l.action
                )}</strong>
                <span style="font-size:11px; color:var(--text-light);">${dt}</span>
              </div>
              <div style="font-size:12px; color:var(--text-light);">
                Table: <b>${escapeHTML(
                  l.target_table || "-"
                )}</b> • ID: ${escapeHTML(l.target_id || "-")}
              </div>
            </div>`;
      })
      .join("");
  } catch (err) {
    listEl.innerHTML = `<div class="list-empty" style="color:#ef4444;">${escapeHTML(
      err.message
    )}</div>`;
  }
}

// --- TAB 5: AUTH & LOCKOUT ALERTS ---
const SA_ALERT_EVENT_META = {
  DEVICE_LOCKED: { label: "🔒 Device Lockout", critical: true },
  SESSION_LOCKED: { label: "⚠️ Session Locked Out", critical: true },
  ACCOUNT_BLOCKED: { label: "🚫 Blocked Account", critical: true },
  PROFILE_ERROR: { label: "⚠️ Profile Error", critical: true },
  OFFICE_ADMIN_REVIEW: { label: "🛡️ Office Admin Review", critical: false },
  LOGIN_FAILED: { label: "❌ Login Failed", critical: false },
  PASSKEY_FAILED: { label: "🔑 Passkey Failed", critical: false },
  SIGNUP_FAILED: { label: "📝 Sign-Up Error", critical: false },
};

function openSuperadminAlerts() {
  if (!isCurrentUserSuperadmin) return;
  saState.activeTab = "alerts";
  saState.alertsDirty = true;
  const saView = document.getElementById("view-superadmin");
  if (saView?.classList.contains("active")) {
    switchSuperadminTab("alerts", { preserveScroll: false });
  } else {
    window.markViewDirty?.("superadmin");
    switchDashboardView("superadmin");
  }
}

function updateSuperadminAlertsBadge(count) {
  const safeCount = Math.max(0, Number(count || 0));
  saState.openAlertsCount = safeCount;

  const bellBtn = document.getElementById("top-alerts-btn");
  const bellBadge = document.getElementById("top-alerts-badge");
  const tabPill = document.getElementById("sa-alerts-count-pill");
  const sideBadge = document.getElementById("sidebar-superadmin-badge");
  const resolveAllBtn = document.getElementById("sa-alerts-resolve-all-btn");

  if (bellBtn) bellBtn.classList.toggle("has-unread", safeCount > 0);
  if (bellBadge) {
    bellBadge.textContent = safeCount > 99 ? "99+" : String(safeCount);
    bellBadge.classList.toggle("hidden", safeCount === 0);
  }
  if (tabPill) tabPill.textContent = String(safeCount);
  if (resolveAllBtn) {
    resolveAllBtn.classList.toggle(
      "hidden",
      safeCount === 0 || saState.alertFilter === "resolved"
    );
  }

  const combinedTotal = getCombinedSuperadminBadgeCount(safeCount);
  if (sideBadge) {
    sideBadge.textContent = String(combinedTotal);
    sideBadge.classList.toggle("hidden", combinedTotal === 0);
  }
}

async function refreshSuperadminAlertsBadge() {
  if (!isCurrentUserSuperadmin || !navigator.onLine || !supabaseClient) return;
  try {
    const { data, error } = await supabaseClient.rpc(
      "superadmin_get_auth_alerts_count"
    );
    if (!error) updateSuperadminAlertsBadge(Number(data || 0));
  } catch (_) {}
}

function handleSuperadminAlertRealtimeEvent(payload) {
  if (!isCurrentUserSuperadmin) return;

  const eventType = payload?.eventType;
  const row = payload?.new;

  refreshSuperadminAlertsBadge();

  if (row && row.is_resolved === false) {
    const meta = SA_ALERT_EVENT_META[row.event_type] || {
      label: "🔔 Auth Alert",
      critical: false,
    };
    const who = row.user_name || row.email || "Unknown user";
    const attempts = Number(row.attempt_count || 1);
    const shortErr = String(row.error_message || "").slice(0, 70);

    if (eventType === "INSERT") {
      saState.alertNotifiedAttempts.set(row.id, attempts);
      showToast(
        `${meta.label}: ${who}${shortErr ? ` — ${shortErr}` : ""}`,
        meta.critical ? "error" : "warning"
      );
    } else if (
      eventType === "UPDATE" &&
      attempts >= 5 &&
      attempts % 5 === 0 &&
      saState.alertNotifiedAttempts.get(row.id) !== attempts
    ) {
      saState.alertNotifiedAttempts.set(row.id, attempts);
      showToast(
        `🚨 ${attempts} repeated failures: ${who} (${meta.label})`,
        "error"
      );
    }
  }

  if (
    document.getElementById("view-superadmin")?.classList.contains("active") &&
    saState.activeTab === "alerts"
  ) {
    clearTimeout(saState.alertRefreshTimer);
    saState.alertRefreshTimer = setTimeout(() => {
      loadSuperadminAlerts(true);
    }, 250);
  } else {
    saState.alertsDirty = true;
    window.markViewDirty?.("superadmin");
  }
}

function setSuperadminAlertFilter(filter) {
  saState.alertFilter = filter;
  document.querySelectorAll("[data-sa-afilter]").forEach((btn) => {
    btn.classList.toggle(
      "active",
      btn.getAttribute("data-sa-afilter") === filter
    );
  });
  updateSuperadminAlertsBadge(saState.openAlertsCount);
  loadSuperadminAlerts(true);
}

async function loadSuperadminAlerts(force = false) {
  const listEl = document.getElementById("sa-alerts-list");
  if (!listEl) return;
  const shouldForce = Boolean(force || saState.alertsDirty);
  if (!shouldForce && saState.alerts.length > 0) {
    renderSuperadminAlertsList();
    return;
  }
  if (!(await ensureOnline("Connect to internet to view alerts."))) return;

  const hasExisting = listEl.children.length > 0 && saState.alerts.length > 0;
  if (!hasExisting) {
    listEl.innerHTML = `<div class="skeleton-card"><div class="skeleton-line medium"></div><div class="skeleton-line short"></div></div>`;
  }
  const scrollArea = document.getElementById("superadmin-display-area");
  const prevScroll = scrollArea ? scrollArea.scrollTop : 0;
  try {
    await ensureSupabaseReady();
    const { data, error } = await supabaseClient.rpc(
      "superadmin_get_auth_alerts",
      {
        p_filter: saState.alertFilter,
        p_limit: 50,
        p_offset: 0,
      }
    );
    if (error) throw error;
    saState.alerts = Array.isArray(data) ? data : [];
    saState.alertsDirty = false;
    renderSuperadminAlertsList();
    if (hasExisting && scrollArea) scrollArea.scrollTop = prevScroll;
    refreshSuperadminAlertsBadge();
  } catch (err) {
    listEl.innerHTML = `<div class="list-empty" style="color:#ef4444;">${escapeHTML(
      err.message
    )}</div>`;
  }
}

function renderSuperadminAlertsList() {
  const listEl = document.getElementById("sa-alerts-list");
  if (!listEl) return;

  if (saState.alerts.length === 0) {
    const emptyMsg =
      saState.alertFilter === "open"
        ? "🎉 No open auth or lockout alerts."
        : "No alerts found in this view.";
    listEl.innerHTML = `<div class="list-empty">${emptyMsg}</div>`;
    return;
  }

  listEl.innerHTML = saState.alerts
    .map((a) => {
      const meta = SA_ALERT_EVENT_META[a.event_type] || {
        label: a.event_type,
        critical: false,
      };
      const isEscalated = Number(a.attempt_count || 1) >= 5;
      const cardTone = a.is_resolved
        ? ""
        : meta.critical || isEscalated
        ? "is-critical"
        : "is-warning";

      const dt = new Date(a.last_seen_at || a.created_at).toLocaleString(
        "en-IN",
        { dateStyle: "medium", timeStyle: "short" }
      );
      const who = a.user_name || a.email || "Unknown Email";
      const subParts = [];
      if (a.user_name && a.email) subParts.push(escapeHTML(a.email));
      if (a.employee_id) {
        subParts.push(
          `<span class="sa-user-info-item">${SA_ICON_ID}<span>${escapeHTML(
            a.employee_id
          )}</span></span>`
        );
      }
      if (a.designation) subParts.push(escapeHTML(a.designation));
      if (a.source) subParts.push(`via ${escapeHTML(a.source)}`);

      const m =
        a.device_meta && typeof a.device_meta === "object"
          ? a.device_meta
          : null;
      const devLine = m
        ? [
            m.app_version,
            m.viewport,
            m.standalone ? "Installed PWA" : "Browser",
          ]
            .filter(Boolean)
            .join(" • ")
        : "";

      const attemptsBadge =
        Number(a.attempt_count || 1) > 1
          ? `<span class="badge" style="margin:0; font-size:11px; ${
              isEscalated
                ? "background:#fee2e2;color:#b91c1c;"
                : "background:rgba(245,158,11,0.16);color:#b45309;"
            }">${isEscalated ? "🚨" : "🔁"} ${a.attempt_count} attempts</span>`
          : "";

      const aid = escapeForOnclick(a.id);
      const uid = a.user_id ? escapeForOnclick(a.user_id) : "";
      const uname = escapeForOnclick(who);

      let actionsHtml = "";
      if (a.user_id && !a.is_target_superadmin) {
        if (a.event_type === "OFFICE_ADMIN_REVIEW" && !a.is_resolved) {
          actionsHtml += `<button class="dm-btn dm-btn-primary dm-btn-sm" onclick="saAlertVerifyOfficeAdmin('${aid}', '${uid}', '${uname}')">🛡️ Verify Office Admin</button>`;
        }
        if (a.has_device_lock) {
          actionsHtml += `<button class="dm-btn dm-btn-primary dm-btn-sm" onclick="saAlertResetDevice('${aid}', '${uid}', '${uname}')">📱 Reset Device</button>`;
        }
        if (
          a.current_approval_status &&
          a.current_approval_status !== "APPROVED"
        ) {
          actionsHtml += `<button class="dm-btn dm-btn-primary dm-btn-sm" onclick="saAlertApproveUser('${aid}', '${uid}')">✅ Approve</button>`;
        }
        actionsHtml += `<button class="dm-btn dm-btn-secondary dm-btn-sm" onclick="saPromptPasswordReset('${uid}', '${uname}')">🔑 Reset PW</button>`;
      }
      if (!a.is_resolved) {
        actionsHtml += `<button class="dm-btn dm-btn-secondary dm-btn-sm" onclick="saResolveAuthAlert('${aid}')">✓ Resolve</button>`;
      }

      return `
        <div class="sa-user-card sa-alert-card ${cardTone}">
          <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px; flex-wrap:wrap;">
            <div style="display:flex; gap:6px; align-items:center; flex-wrap:wrap;">
              <span class="badge" style="margin:0; font-size:11px; ${
                meta.critical
                  ? "background:#fee2e2;color:#b91c1c;"
                  : "background:rgba(245,158,11,0.16);color:#b45309;"
              }">${escapeHTML(meta.label)}</span>
              ${attemptsBadge}
              ${
                a.is_resolved
                  ? `<span class="badge" style="margin:0; font-size:11px; background:var(--success-bg); color:var(--success-text);">✅ Resolved</span>`
                  : ""
              }
            </div>
            <span style="font-size:11px; color:var(--text-light);">${dt}</span>
          </div>

          <div style="font-size:14.5px; font-weight:800; color:var(--text); margin-top:8px;">
            ${escapeHTML(who)}
          </div>
          ${
            subParts.length
              ? `<div style="font-size:12px; color:var(--text-light); margin-top:2px; display:flex; flex-wrap:wrap; align-items:center; gap:4px 6px;">${subParts.join(
                  " • "
                )}</div>`
              : ""
          }
          ${
            devLine
              ? `<div style="font-size:11.5px; color:var(--text-light); margin-top:2px;">📱 ${escapeHTML(
                  devLine
                )}</div>`
              : ""
          }

          <div class="sa-alert-err">${escapeHTML(a.error_message)}</div>

          ${
            actionsHtml
              ? `<div class="sa-user-actions">${actionsHtml}</div>`
              : ""
          }
        </div>`;
    })
    .join("");
}

async function saResolveAuthAlert(alertId, silent = false) {
  if (!(await ensureOnline("Connect to internet to resolve alert."))) return;
  try {
    await ensureSupabaseReady();
    const { error } = await supabaseClient.rpc(
      "superadmin_resolve_auth_alert",
      {
        p_alert_id: alertId,
      }
    );
    if (error) throw error;
    if (!silent) showToast("✅ Alert resolved.", "success");
    await loadSuperadminAlerts(true);
  } catch (err) {
    showToast("❌ " + err.message, "error");
  }
}

function saResolveAllAuthAlerts() {
  showCustomConfirm(
    "Resolve All Open Alerts?",
    "Mark all open auth and lockout alerts as resolved?",
    "Resolve All",
    async () => {
      if (!(await ensureOnline("Connect to internet to resolve alerts.")))
        return;
      try {
        await ensureSupabaseReady();
        const { error } = await supabaseClient.rpc(
          "superadmin_resolve_auth_alert",
          { p_resolve_all: true }
        );
        if (error) throw error;
        showToast("✅ All alerts resolved.", "success");
        await loadSuperadminAlerts(true);
      } catch (err) {
        showToast("❌ " + err.message, "error");
      }
    },
    { tone: "verify" }
  );
}

function saAlertResetDevice(alertId, userId, name) {
  const alertObj = saState.alerts.find((a) => String(a.id) === String(alertId));
  const shouldResolveAlert = Boolean(
    alertId &&
      !["OFFICE_ADMIN_REVIEW", "ACCOUNT_BLOCKED"].includes(alertObj?.event_type)
  );
  const confirmMsg = shouldResolveAlert
    ? `Allow ${name} to sign in on a new phone/browser and resolve this alert?`
    : `Allow ${name} to sign in on a new phone/browser? (This alert will remain open until resolved.)`;

  showCustomConfirm(
    "Reset Device Lock?",
    confirmMsg,
    "Reset Device",
    async () => {
      if (!(await ensureOnline("Connect to internet to reset device."))) return;
      try {
        await ensureSupabaseReady();
        const { error } = await supabaseClient.rpc(
          "superadmin_reset_device_lock",
          { p_target_user_id: userId }
        );
        if (error) throw error;
        if (shouldResolveAlert) {
          const { error: resolveErr } = await supabaseClient.rpc(
            "superadmin_resolve_auth_alert",
            { p_alert_id: alertId }
          );
          if (resolveErr) throw resolveErr;
        }
        showToast(
          shouldResolveAlert
            ? "📱 Device lock cleared & alert resolved!"
            : "📱 Device lock cleared! (Alert kept open.)",
          "success"
        );
        await loadSuperadminAlerts(true);
      } catch (err) {
        showToast("❌ " + err.message, "error");
      }
    }
  );
}

async function saAlertApproveUser(alertId, userId) {
  const alertObj = saState.alerts.find((a) => String(a.id) === String(alertId));
  const shouldResolveAlert = Boolean(
    alertId &&
      !["DEVICE_LOCKED", "SESSION_LOCKED"].includes(alertObj?.event_type)
  );

  try {
    if (navigator.onLine) showToast("⏳ Approving user...", "info");
    const res = await invokeSuperadminAuthOp({
      action: "approve_and_verify",
      targetUserId: userId,
      makeAdmin: false,
    });
    if (!res) return;
    if (shouldResolveAlert) {
      const { error: resolveErr } = await supabaseClient.rpc(
        "superadmin_resolve_auth_alert",
        { p_alert_id: alertId }
      );
      if (resolveErr) throw resolveErr;
    }
    showToast(
      shouldResolveAlert
        ? "✅ User approved & alert resolved!"
        : "✅ User approved! (Device lockout alert kept open.)",
      "success"
    );
    await loadSuperadminAlerts(true);
    refreshSuperadminPendingBadge();
  } catch (err) {
    showToast("❌ " + err.message, "error");
  }
}

function saAlertVerifyOfficeAdmin(alertId, userId, name) {
  showCustomConfirm(
    "Verify Office Admin?",
    `Activate Office Admin privileges for ${name} for their assigned delivery office and resolve this alert?`,
    "Verify & Resolve",
    async () => {
      if (
        !(await ensureOnline("Connect to internet to verify Office Admin."))
      ) {
        return;
      }
      try {
        await ensureSupabaseReady();
        const { error } = await supabaseClient.rpc(
          "superadmin_set_office_admin_verified",
          {
            p_target_user_id: userId,
            p_verified: true,
          }
        );
        if (error) throw error;

        localStorage.removeItem("dakmitra_members_cache");
        if (typeof membersDirectoryLoaded !== "undefined") {
          membersDirectoryLoaded = false;
        }
        showToast(`🛡️ Office Admin verified for ${name}!`, "success");
        await loadSuperadminAlerts(true);
        refreshSuperadminPendingBadge();
      } catch (err) {
        showToast("❌ " + err.message, "error");
      }
    },
    { tone: "verify" }
  );
}

// --- TAB 6: USAGE ANALYTICS, QUOTA RULES & PLAN MANAGEMENT ---
function formatSaEgressKb(kbVal) {
  const kb = Math.max(0, Number(kbVal || 0));
  if (kb < 1024) return `${Math.round(kb)} KB`;
  if (kb < 1024 * 1024) return `${(kb / 1024).toFixed(1)} MB`;
  return `${(kb / (1024 * 1024)).toFixed(2)} GB`;
}

function formatSaDuration(secVal) {
  const sec = Math.max(0, Number(secVal || 0));
  if (sec < 60) return `${sec}s`;
  const mins = Math.floor(sec / 60);
  if (mins < 60) return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  const rem = mins % 60;
  return rem > 0 ? `${hrs}h ${rem}m` : `${hrs}h`;
}

function toggleSuperadminUsageSettings() {
  const card = document.getElementById("sa-usage-settings-card");
  const btn = document.getElementById("sa-usage-settings-toggle-btn");
  if (!card) return;
  saState.usageSettingsOpen = card.classList.contains("hidden");
  card.classList.toggle("hidden", !saState.usageSettingsOpen);
  if (btn) {
    btn.classList.toggle("dm-btn-primary", saState.usageSettingsOpen);
    btn.classList.toggle("dm-btn-secondary", !saState.usageSettingsOpen);
  }
  if (saState.usageSettingsOpen) {
    if (saState.usageDatePanelOpen) {
      saState.usageDatePanelOpen = false;
      syncSuperadminUsageScopeUI("tab");
    }
    syncSuperadminUsageSettingsUI();
  }
}

function syncSuperadminUsageSettingsUI() {
  if (typeof getUsagePlansConfig !== "function") return;
  const cfg = getUsagePlansConfig();
  const setVal = (id, val) => {
    const el = document.getElementById(id);
    if (el && val !== undefined && val !== null) el.value = String(val);
  };
  const setChk = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.checked = Boolean(val);
  };

  setVal("sa-usage-mode", cfg.mode);
  setChk("sa-usage-exempt-admins", cfg.exempt_admins);
  setChk("sa-usage-exempt-office-admins", cfg.exempt_office_admins);
  setChk("sa-usage-bonus-enabled", cfg.contribution_bonus?.enabled !== false);

  setVal("sa-usage-free-lookups", cfg.free_limits?.lookups ?? 40);
  setVal("sa-usage-free-learn", cfg.free_limits?.learn ?? 30);
  setVal("sa-usage-free-ai", cfg.free_limits?.ai_calls ?? 3);
  setVal("sa-usage-free-refs", cfg.free_limits?.ref_downloads ?? 5);

  setVal("sa-usage-pro-ai", cfg.pro_limits?.ai_calls ?? 25);
  setVal("sa-usage-pro-refs", cfg.pro_limits?.ref_downloads ?? 50);
  setVal("sa-usage-offline-grace", cfg.offline_grace_hours ?? 48);
  setVal("sa-usage-offline-refills", cfg.max_offline_refills ?? 1);

  setVal("sa-usage-upi-id", cfg.pricing?.upi_id || "");
  setVal("sa-usage-upi-name", cfg.pricing?.upi_name || "DakMitra");

  const plans = cfg.pricing?.plans || [];
  const p30 = plans.find((p) => Number(p.days) === 30) || plans[0];
  const p90 = plans.find((p) => Number(p.days) === 90) || plans[1];
  const p365 = plans.find((p) => Number(p.days) === 365) || plans[2];
  setVal("sa-usage-price-30", p30?.price_inr ?? 49);
  setVal("sa-usage-price-90", p90?.price_inr ?? 129);
  setVal("sa-usage-price-365", p365?.price_inr ?? 399);
}

async function saveSuperadminUsageConfig() {
  if (!(await ensureOnline("Connect to internet to save usage rules."))) return;
  const btn = document.getElementById("sa-usage-cfg-save-btn");
  if (btn?.classList.contains("is-loading")) return;

  const cur = getUsagePlansConfig();
  const readInt = (id, fallback, minVal) => {
    const n = parseInt(document.getElementById(id)?.value, 10);
    return Number.isFinite(n) ? Math.max(minVal, n) : fallback;
  };

  const nextMode =
    document.getElementById("sa-usage-mode")?.value || "track_only";
  const nextCfg = {
    ...cur,
    mode: nextMode,
    exempt_admins: Boolean(
      document.getElementById("sa-usage-exempt-admins")?.checked
    ),
    exempt_office_admins: Boolean(
      document.getElementById("sa-usage-exempt-office-admins")?.checked
    ),
    offline_grace_hours: readInt("sa-usage-offline-grace", 48, 1),
    max_offline_refills: readInt("sa-usage-offline-refills", 1, 0),
    contribution_bonus: {
      ...cur.contribution_bonus,
      enabled: Boolean(
        document.getElementById("sa-usage-bonus-enabled")?.checked
      ),
    },
    free_limits: {
      lookups: readInt("sa-usage-free-lookups", 40, -1),
      learn: readInt("sa-usage-free-learn", 30, -1),
      ai_calls: readInt("sa-usage-free-ai", 3, -1),
      ref_downloads: readInt("sa-usage-free-refs", 5, -1),
    },
    pro_limits: {
      ...cur.pro_limits,
      lookups: cur.pro_limits?.lookups ?? -1,
      learn: cur.pro_limits?.learn ?? -1,
      ai_calls: readInt("sa-usage-pro-ai", 25, -1),
      ref_downloads: readInt("sa-usage-pro-refs", 50, -1),
    },
    pricing: {
      upi_id: (document.getElementById("sa-usage-upi-id")?.value || "").trim(),
      upi_name:
        (document.getElementById("sa-usage-upi-name")?.value || "").trim() ||
        "DakMitra",
      plans: [
        {
          id: "pro_30d",
          label: "Monthly Pro",
          days: 30,
          price_inr: readInt("sa-usage-price-30", 49, 1),
        },
        {
          id: "pro_90d",
          label: "Quarterly Pro",
          days: 90,
          price_inr: readInt("sa-usage-price-90", 129, 1),
          badge: "Popular",
        },
        {
          id: "pro_365d",
          label: "Yearly Pro",
          days: 365,
          price_inr: readInt("sa-usage-price-365", 399, 1),
          badge: "Best Value",
        },
      ],
    },
  };

  setButtonState(btn, "loading", "Saving...");
  const ok = await saveSuperadminSetting("usage_plans_config", nextCfg, true);
  if (ok) {
    setButtonState(btn, "success", "Saved Live!");
    const modeNames = {
      off: "Off",
      track_only: "Track Only (Shadow Mode)",
      soft_warn: "Soft Warnings",
      hard_limit: "Hard Limits",
    };
    showToast(
      `✅ Usage mode set to ${modeNames[nextMode] || nextMode}!`,
      "success"
    );
    setTimeout(() => setButtonState(btn, "idle"), 1500);
  } else {
    setButtonState(btn, "idle");
  }
}

const SA_USAGE_RANGE_CONFIG = {
  set: { days: 1, offset: 0, label: "Set" },
  last: { days: 1, offset: 1, label: "Last" },
  "7d": { days: 7, offset: 0, label: "Last 7d" },
  "30d": { days: 30, offset: 0, label: "Last 30d" },
  "90d": { days: 90, offset: 0, label: "Last 90d" },
};

function getSaIstTodayIso() {
  const fromTab = saState.usageData?.summary?.today_ist;
  if (fromTab && /^\d{4}-\d{2}-\d{2}$/.test(fromTab)) return fromTab;
  const fromModal = saUsageDetailState?.data?.today_ist;
  if (fromModal && /^\d{4}-\d{2}-\d{2}$/.test(fromModal)) return fromModal;
  if (typeof getClientIstDateKey === "function") return getClientIstDateKey();
  return new Date(Date.now() + (330 - 17 * 60) * 60 * 1000)
    .toISOString()
    .slice(0, 10);
}

function addSaIsoDays(isoStr, deltaDays) {
  if (!isoStr || !/^\d{4}-\d{2}-\d{2}$/.test(isoStr)) return getSaIstTodayIso();
  const [y, m, d] = isoStr.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + deltaDays)).toISOString().slice(0, 10);
}

function diffSaIsoDays(startIso, endIso) {
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(String(startIso || "")) ||
    !/^\d{4}-\d{2}-\d{2}$/.test(String(endIso || ""))
  ) {
    return 0;
  }
  const [y1, m1, d1] = startIso.split("-").map(Number);
  const [y2, m2, d2] = endIso.split("-").map(Number);
  return Math.round(
    (Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86400000
  );
}

function clampSaIsoDate(isoStr, minIso, maxIso) {
  if (!isoStr || !/^\d{4}-\d{2}-\d{2}$/.test(isoStr)) return maxIso;
  if (isoStr < minIso) return minIso;
  if (isoStr > maxIso) return maxIso;
  return isoStr;
}

function getSaUsageScopeModel(scope) {
  if (scope === "modal") {
    return {
      prefix: "sa-ud",
      presetAttr: "data-sa-dpreset-modal",
      chipAttr: "data-sa-udrange",
      getRange: () => saUsageDetailState.range,
      setRange: (v) => (saUsageDetailState.range = v),
      getOpen: () => saUsageDetailState.datePanelOpen,
      setOpen: (v) => (saUsageDetailState.datePanelOpen = Boolean(v)),
      getUiMode: () => saUsageDetailState.dateUiMode,
      setUiMode: (v) => (saUsageDetailState.dateUiMode = v),
      getDay: () => saUsageDetailState.customDay,
      setDay: (v) => (saUsageDetailState.customDay = v),
      getFrom: () => saUsageDetailState.customFrom,
      setFrom: (v) => (saUsageDetailState.customFrom = v),
      getTo: () => saUsageDetailState.customTo,
      setTo: (v) => (saUsageDetailState.customTo = v),
      getServerBounds: () => ({
        start: saUsageDetailState.data?.range_start || "",
        end: saUsageDetailState.data?.range_end || "",
      }),
      syncAndReload: () => {
        syncSuperadminUsageDetailRangeUI();
        loadSuperadminUsageDetail();
      },
    };
  }
  return {
    prefix: "sa-usage",
    presetAttr: "data-sa-dpreset-tab",
    chipAttr: "data-sa-urange",
    getRange: () => saState.usageRange,
    setRange: (v) => (saState.usageRange = v),
    getOpen: () => saState.usageDatePanelOpen,
    setOpen: (v) => (saState.usageDatePanelOpen = Boolean(v)),
    getUiMode: () => saState.usageDateUiMode,
    setUiMode: (v) => (saState.usageDateUiMode = v),
    getDay: () => saState.usageCustomDay,
    setDay: (v) => (saState.usageCustomDay = v),
    getFrom: () => saState.usageCustomFrom,
    setFrom: (v) => (saState.usageCustomFrom = v),
    getTo: () => saState.usageCustomTo,
    setTo: (v) => (saState.usageCustomTo = v),
    getServerBounds: () => ({
      start: saState.usageData?.summary?.range_start || "",
      end: saState.usageData?.summary?.range_end || "",
    }),
    syncAndReload: () => {
      saState.usageInactiveOpen = false;
      syncSuperadminUsageRangeUI();
      loadSuperadminUsageAnalytics(true);
    },
  };
}

function getSuperadminUsageQueryParams(scope = "tab") {
  const m = getSaUsageScopeModel(scope);
  const r = m.getRange() || "set";
  const todayIso = getSaIstTodayIso();
  const minIso = addSaIsoDays(todayIso, -89);

  if (r === "month") {
    const monthStart = clampSaIsoDate(
      `${todayIso.slice(0, 7)}-01`,
      minIso,
      todayIso
    );
    return {
      p_days: Math.max(
        1,
        Math.min(90, diffSaIsoDays(monthStart, todayIso) + 1)
      ),
      p_offset_days: 0,
    };
  }
  if (r === "custom_day") {
    const day = clampSaIsoDate(m.getDay() || todayIso, minIso, todayIso);
    return {
      p_days: 1,
      p_offset_days: Math.max(0, Math.min(89, diffSaIsoDays(day, todayIso))),
    };
  }
  if (r === "custom_range") {
    let from = clampSaIsoDate(m.getFrom() || todayIso, minIso, todayIso);
    let to = clampSaIsoDate(m.getTo() || todayIso, minIso, todayIso);
    if (from > to) [from, to] = [to, from];
    return {
      p_days: Math.max(1, Math.min(90, diffSaIsoDays(from, to) + 1)),
      p_offset_days: Math.max(0, Math.min(89, diffSaIsoDays(to, todayIso))),
    };
  }

  const cfg = SA_USAGE_RANGE_CONFIG[r] || SA_USAGE_RANGE_CONFIG.set;
  return { p_days: cfg.days, p_offset_days: cfg.offset };
}

function formatSaIstDateShort(isoDateStr) {
  if (!isoDateStr || !/^\d{4}-\d{2}-\d{2}$/.test(isoDateStr)) return "";
  const [y, m, d] = isoDateStr.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
}

function formatSaShiftSpan(shiftIso, includeTime = true) {
  if (!shiftIso || !/^\d{4}-\d{2}-\d{2}$/.test(shiftIso)) return "";
  const nextIso = addSaIsoDays(shiftIso, 1);
  const [, m1, d1] = shiftIso.split("-").map(Number);
  const [, m2] = nextIso.split("-").map(Number);
  const sTxt = formatSaIstDateShort(shiftIso);
  const eTxt = formatSaIstDateShort(nextIso);
  const span = m1 === m2 ? `${d1}–${eTxt}` : `${sTxt}–${eTxt}`;
  return includeTime ? `${span} (5 PM)` : span;
}

function getSuperadminUsagePeriodLabel(scope = "tab") {
  const m = getSaUsageScopeModel(scope);
  const r = m.getRange() || "set";
  const { start, end } = m.getServerBounds();
  const sTxt = formatSaIstDateShort(start || m.getFrom() || m.getDay());
  const eTxt = formatSaIstDateShort(end || m.getTo() || m.getDay());

  if (r === "month") return "This Month";
  if (r === "custom_day") {
    return (
      formatSaShiftSpan(m.getDay() || start, false) || sTxt || "Custom Shift"
    );
  }
  if (r === "custom_range") {
    const fIso = m.getFrom() || start;
    const tIso = m.getTo() || end;
    if (fIso && tIso && fIso === tIso) {
      return formatSaShiftSpan(fIso, false) || "Custom Shift";
    }
    const fTxt = formatSaIstDateShort(fIso);
    const tTxt = formatSaIstDateShort(tIso);
    return fTxt && tTxt ? `${fTxt} – ${tTxt}` : fTxt || tTxt || "Custom Range";
  }
  return (SA_USAGE_RANGE_CONFIG[r] || SA_USAGE_RANGE_CONFIG.set).label;
}

function syncSuperadminUsageScopeUI(scope) {
  const m = getSaUsageScopeModel(scope);
  const r = m.getRange() || "set";
  const todayIso = getSaIstTodayIso();
  const minIso = addSaIsoDays(todayIso, -89);

  // 1. Top quick chips (1-tap single select)
  document.querySelectorAll(`[${m.chipAttr}]`).forEach((btn) => {
    btn.classList.toggle("active", btn.getAttribute(m.chipAttr) === r);
  });

  // 2. Active shift/period pill
  const pillEl = document.getElementById(`${m.prefix}-date-pill`);
  if (pillEl) {
    const { start, end } = m.getServerBounds();
    const startTxt = formatSaIstDateShort(start);
    const endTxt = formatSaIstDateShort(end);
    const cfg = SA_USAGE_RANGE_CONFIG[r] || SA_USAGE_RANGE_CONFIG.set;

    let text = cfg.label;
    let tooltip = "5:00 PM – 4:59:59 PM IST shift";

    if (r === "set") {
      const shiftIso = end || todayIso;
      const shiftStartTxt = formatSaIstDateShort(shiftIso);
      const shiftEndTxt = formatSaIstDateShort(addSaIsoDays(shiftIso, 1));
      text = `${shiftStartTxt} 5 PM → Now`;
      tooltip = `Set: ${shiftStartTxt}, 5:00 PM – ${shiftEndTxt}, 4:59:59 PM IST`;
    } else if (r === "last") {
      const shiftIso = start || addSaIsoDays(todayIso, -1);
      const shiftStartTxt = formatSaIstDateShort(shiftIso);
      const shiftEndTxt = formatSaIstDateShort(addSaIsoDays(shiftIso, 1));
      text = formatSaShiftSpan(shiftIso, true);
      tooltip = `Last: ${shiftStartTxt}, 5:00 PM – ${shiftEndTxt}, 4:59:59 PM IST`;
    } else if (r === "7d" || r === "30d" || r === "90d") {
      text =
        startTxt && endTxt
          ? `${cfg.label} • ${startTxt} – ${endTxt}`
          : cfg.label;
      tooltip = `${cfg.label} (5:00 PM IST shifts)`;
    } else if (r === "month") {
      const sT = startTxt || formatSaIstDateShort(`${todayIso.slice(0, 7)}-01`);
      const eT = endTxt || formatSaIstDateShort(todayIso);
      text = `This Month • ${sT} – ${eT}`;
      tooltip = `This Month shifts (${sT} – ${eT}, 5:00 PM IST)`;
    } else if (r === "custom_day") {
      const shiftIso = m.getDay() || start || todayIso;
      const shiftStartTxt = formatSaIstDateShort(shiftIso);
      const shiftEndTxt = formatSaIstDateShort(addSaIsoDays(shiftIso, 1));
      text = formatSaShiftSpan(shiftIso, true);
      tooltip = `Shift: ${shiftStartTxt}, 5:00 PM – ${shiftEndTxt}, 4:59:59 PM IST`;
    } else if (r === "custom_range") {
      const fIso = m.getFrom() || start;
      const tIso = m.getTo() || end;
      if (fIso && tIso && fIso === tIso) {
        const shiftStartTxt = formatSaIstDateShort(fIso);
        const shiftEndTxt = formatSaIstDateShort(addSaIsoDays(fIso, 1));
        text = formatSaShiftSpan(fIso, true);
        tooltip = `Shift: ${shiftStartTxt}, 5:00 PM – ${shiftEndTxt}, 4:59:59 PM IST`;
      } else {
        const fT = formatSaIstDateShort(fIso);
        const tT = formatSaIstDateShort(tIso);
        text = `${fT} – ${tT} (5 PM)`;
        tooltip = `Shifts from ${fT} 5:00 PM to ${formatSaIstDateShort(
          addSaIsoDays(tIso, 1)
        )} 4:59:59 PM IST`;
      }
    }

    pillEl.title = tooltip;
    pillEl.innerHTML = `${SA_ICON_CLOCK}<span>${escapeHTML(text)}</span>`;
  }

  // 3. Date toggle button & Approvals-style collapsible panel
  const isOpen = m.getOpen();
  const isCustomRange =
    r === "month" || r === "90d" || r === "custom_day" || r === "custom_range";
  const toggleBtn = document.getElementById(`${m.prefix}-date-toggle-btn`);
  if (toggleBtn) {
    const highlight = isOpen || isCustomRange;
    toggleBtn.classList.toggle("dm-btn-primary", highlight);
    toggleBtn.classList.toggle("dm-btn-secondary", !highlight);
    toggleBtn.setAttribute("aria-expanded", isOpen ? "true" : "false");
  }

  const panelEl = document.getElementById(`${m.prefix}-date-panel`);
  if (panelEl) panelEl.classList.toggle("hidden", !isOpen);

  const uiMode = m.getUiMode();
  const activePreset =
    uiMode ||
    (r === "custom_day"
      ? "specific"
      : r === "custom_range"
      ? "range"
      : r === "month" || r === "90d"
      ? r
      : "");

  document.querySelectorAll(`[${m.presetAttr}]`).forEach((btn) => {
    btn.classList.toggle(
      "active",
      btn.getAttribute(m.presetAttr) === activePreset
    );
  });

  document
    .getElementById(`${m.prefix}-specific-date-wrap`)
    ?.classList.toggle("hidden", activePreset !== "specific");
  document
    .getElementById(`${m.prefix}-range-date-wrap`)
    ?.classList.toggle("hidden", activePreset !== "range");

  const singleEl = document.getElementById(`${m.prefix}-date-single`);
  const fromEl = document.getElementById(`${m.prefix}-date-from`);
  const toEl = document.getElementById(`${m.prefix}-date-to`);
  [singleEl, fromEl, toEl].forEach((el) => {
    if (!el) return;
    el.min = minIso;
    el.max = todayIso;
  });
  if (singleEl && m.getDay() && singleEl.value !== m.getDay()) {
    singleEl.value = m.getDay();
  }
  if (fromEl && m.getFrom() && fromEl.value !== m.getFrom()) {
    fromEl.value = m.getFrom();
  }
  if (toEl && m.getTo() && toEl.value !== m.getTo()) {
    toEl.value = m.getTo();
  }
}

function toggleSuperadminUsageDatePanel(scope = "tab") {
  const m = getSaUsageScopeModel(scope);
  const willOpen = !m.getOpen();
  if (scope === "tab" && willOpen && saState.usageSettingsOpen) {
    toggleSuperadminUsageSettings();
  }
  m.setOpen(willOpen);
  if (navigator.vibrate) navigator.vibrate(14);
  syncSuperadminUsageScopeUI(scope);
}

function setSuperadminUsageDatePreset(scope, preset) {
  const m = getSaUsageScopeModel(scope);
  if (navigator.vibrate) navigator.vibrate(14);

  if (preset === "month" || preset === "90d") {
    m.setUiMode(null);
    m.setRange(preset);
    m.setOpen(false);
    m.syncAndReload();
    return;
  }

  if (preset === "specific") {
    m.setUiMode("specific");
    syncSuperadminUsageScopeUI(scope);
    const singleEl = document.getElementById(`${m.prefix}-date-single`);
    if (singleEl) {
      singleEl.value = "";
      window.openNativeDatePicker?.(singleEl);
    }
    return;
  }

  if (preset === "range") {
    m.setUiMode("range");
    syncSuperadminUsageScopeUI(scope);
    const fromEl = document.getElementById(`${m.prefix}-date-from`);
    const toEl = document.getElementById(`${m.prefix}-date-to`);
    if (toEl) toEl.value = "";
    if (fromEl) {
      fromEl.value = "";
      window.openNativeDatePicker?.(fromEl);
    }
  }
}

function handleSuperadminUsageDateInput(scope) {
  const m = getSaUsageScopeModel(scope);
  const todayIso = getSaIstTodayIso();
  const minIso = addSaIsoDays(todayIso, -89);
  const yestIso = addSaIsoDays(todayIso, -1);
  const mode =
    m.getUiMode() || (m.getRange() === "custom_range" ? "range" : "specific");

  if (mode === "specific") {
    const singleEl = document.getElementById(`${m.prefix}-date-single`);
    if (!singleEl?.value) return;
    const picked = clampSaIsoDate(singleEl.value, minIso, todayIso);
    singleEl.value = picked;
    m.setDay(picked);
    m.setUiMode(null);
    if (picked === todayIso) m.setRange("set");
    else if (picked === yestIso) m.setRange("last");
    else m.setRange("custom_day");
    m.setOpen(false);
    if (navigator.vibrate) navigator.vibrate(14);
    m.syncAndReload();
    return;
  }

  const fromEl = document.getElementById(`${m.prefix}-date-from`);
  const toEl = document.getElementById(`${m.prefix}-date-to`);
  if (fromEl?.value && !toEl?.value) {
    fromEl.value = clampSaIsoDate(fromEl.value, minIso, todayIso);
    window.openNativeDatePicker?.(toEl);
    return;
  }
  if (!fromEl?.value || !toEl?.value) return;

  let from = clampSaIsoDate(fromEl.value, minIso, todayIso);
  let to = clampSaIsoDate(toEl.value, minIso, todayIso);
  if (from > to) [from, to] = [to, from];
  fromEl.value = from;
  toEl.value = to;

  m.setFrom(from);
  m.setTo(to);
  m.setUiMode(null);
  m.setRange("custom_range");
  m.setOpen(false);
  if (navigator.vibrate) navigator.vibrate(14);
  m.syncAndReload();
}

function syncSuperadminUsageRangeUI() {
  syncSuperadminUsageScopeUI("tab");
}

function toggleSuperadminUsageRange(chip) {
  if (!["set", "last", "7d", "30d"].includes(chip)) return;
  const cur = saState.usageRange || "set";
  saState.usageDatePanelOpen = false;
  saState.usageDateUiMode = null;
  if (chip === cur) {
    syncSuperadminUsageRangeUI();
    return;
  }
  saState.usageRange = chip;
  saState.usageInactiveOpen = false;
  syncSuperadminUsageRangeUI();
  if (navigator.vibrate) navigator.vibrate(14);
  loadSuperadminUsageAnalytics(true);
}

function toggleSuperadminUsageInactive() {
  saState.usageInactiveOpen = !saState.usageInactiveOpen;
  if (navigator.vibrate) navigator.vibrate(14);
  renderSuperadminUsageUsersList();
}

async function loadSuperadminUsageAnalytics(force = false) {
  const sumEl = document.getElementById("sa-usage-summary-grid");
  const listEl = document.getElementById("sa-usage-users-list");
  if (!sumEl || !listEl) return;

  const { p_days, p_offset_days } = getSuperadminUsageQueryParams("tab");
  syncSuperadminUsageRangeUI();

  if (
    !force &&
    saState.usageData &&
    Number(saState.usageData?.summary?.days) === p_days &&
    Number(saState.usageData?.summary?.offset_days ?? 0) === p_offset_days
  ) {
    renderSuperadminUsageSummary();
    renderSuperadminUsageUsersList();
    return;
  }

  if (!(await ensureOnline("Connect to internet to load usage analytics."))) {
    return;
  }

  const seq = ++saState.usageReqSeq;
  listEl.innerHTML = `<div class="skeleton-card"><div class="skeleton-line medium"></div><div class="skeleton-line short"></div></div>`;

  try {
    await ensureSupabaseReady();
    const { data, error } = await supabaseClient.rpc(
      "superadmin_get_usage_analytics",
      { p_days, p_offset_days }
    );
    if (error) throw error;
    if (seq !== saState.usageReqSeq) return;
    saState.usageData = data || { summary: {}, prev_summary: null, users: [] };
    syncSuperadminUsageRangeUI();
    renderSuperadminUsageSummary();
    renderSuperadminUsageUsersList();
  } catch (err) {
    if (seq !== saState.usageReqSeq) return;
    listEl.innerHTML = `<div class="list-empty" style="color:#ef4444;">${escapeHTML(
      err.message
    )}</div>`;
  }
}

function buildSaUsageDeltaHTML(curVal, prevVal, isEgress = false) {
  if (prevVal === null || prevVal === undefined) return "";
  const cur = Number(curVal || 0);
  const prev = Number(prevVal || 0);
  const diff = cur - prev;
  if (diff === 0) {
    return `<span class="sa-usage-delta">= same as last</span>`;
  }
  const cls = diff > 0 ? "is-up" : "is-down";
  const arrow = diff > 0 ? "▲ +" : "▼ -";
  const mag = isEgress
    ? formatSaEgressKb(Math.abs(diff))
    : Math.abs(diff).toLocaleString("en-IN");
  return `<span class="sa-usage-delta ${cls}">${arrow}${escapeHTML(
    mag
  )} vs last</span>`;
}

function renderSuperadminUsageSummary() {
  const sumEl = document.getElementById("sa-usage-summary-grid");
  if (!sumEl) return;

  const s = saState.usageData?.summary || {};
  const prev =
    saState.usageRange === "set" ? saState.usageData?.prev_summary : null;
  const cfg = getUsagePlansConfig();
  const periodLabel = getSuperadminUsagePeriodLabel("tab");
  const totalLookups =
    Number(s.search_lookups || 0) + Number(s.directory_lookups || 0);
  const egressKb = Number(s.est_egress_kb || 0);
  const egressPct = Math.min(100, (egressKb / 5242880) * 100).toFixed(1);

  const modeLabels = {
    off: "⏸️ Off",
    track_only: "👁️ Shadow Mode",
    soft_warn: "⚠️ Soft Warn",
    hard_limit: "🔒 Hard Limit",
  };

  let activeMain = `${Number(s.active_users_today || 0)} in set`;
  let activeSub = `${Number(s.active_users_period || 0)} in ${periodLabel}`;
  if (saState.usageRange === "set") {
    activeMain = `${Number(s.active_users_period || 0)} in set`;
    activeSub = prev
      ? `${Number(prev.active_users || 0)} in last`
      : "Active Set (5 PM)";
  } else if (saState.usageRange === "last") {
    activeMain = `${Number(s.active_users_period || 0)} in last`;
    activeSub = formatSaShiftSpan(s.range_start, true) || "Last Set (5 PM)";
  } else if (
    saState.usageRange === "month" ||
    saState.usageRange === "90d" ||
    saState.usageRange === "custom_day" ||
    saState.usageRange === "custom_range"
  ) {
    activeMain = `${Number(s.active_users_period || 0)} active`;
    const st = formatSaIstDateShort(s.range_start);
    const en = formatSaIstDateShort(s.range_end);
    activeSub =
      s.range_start && s.range_end && s.range_start !== s.range_end
        ? `${st} – ${en} (5 PM)`
        : formatSaShiftSpan(s.range_start || s.range_end, true) || "5 PM IST";
  }

  sumEl.innerHTML = `
    <div class="sa-usage-kpi-tile is-egress">
      <span>☁️ Est. Egress (${escapeHTML(periodLabel)})</span>
      <strong>${escapeHTML(formatSaEgressKb(egressKb))}</strong>
      <small>${egressPct}% of 5 GB cap • ${escapeHTML(
    modeLabels[cfg.mode] || cfg.mode
  )}</small>
      ${prev ? buildSaUsageDeltaHTML(egressKb, prev.est_egress_kb, true) : ""}
    </div>
    <div class="sa-usage-kpi-tile">
      <span>👥 Active Users</span>
      <strong>${escapeHTML(activeMain)}</strong>
      <small>${escapeHTML(activeSub)}</small>
      ${
        prev
          ? buildSaUsageDeltaHTML(s.active_users_period, prev.active_users)
          : ""
      }
    </div>
    <div class="sa-usage-kpi-tile">
      <span>🔍 Lookups</span>
      <strong>${totalLookups.toLocaleString("en-IN")}</strong>
      <small>${Number(s.search_lookups || 0)} Search • ${Number(
    s.directory_lookups || 0
  )} Dir</small>
      ${prev ? buildSaUsageDeltaHTML(totalLookups, prev.lookups) : ""}
    </div>
    <div class="sa-usage-kpi-tile">
      <span>🎓 Learn &amp; Quiz</span>
      <strong>${Number(s.learn_actions || 0).toLocaleString("en-IN")}</strong>
      <small>⏱ ${escapeHTML(
        formatSaDuration(s.active_seconds || 0)
      )} active</small>
      ${prev ? buildSaUsageDeltaHTML(s.learn_actions, prev.learn_actions) : ""}
    </div>
    <div class="sa-usage-kpi-tile">
      <span>✨ AI Calls</span>
      <strong>${Number(s.ai_calls || 0).toLocaleString("en-IN")}</strong>
      <small>Gemini Edge Function</small>
      ${prev ? buildSaUsageDeltaHTML(s.ai_calls, prev.ai_calls) : ""}
    </div>
    <div class="sa-usage-kpi-tile">
      <span>📎 Uncached Files</span>
      <strong>${Number(s.ref_downloads || 0).toLocaleString("en-IN")}</strong>
      <small>${Number(s.server_reads || 0)} reads • ${Number(
    s.db_writes || 0
  )} writes</small>
      ${prev ? buildSaUsageDeltaHTML(s.ref_downloads, prev.ref_downloads) : ""}
    </div>`;
}

function buildSuperadminUsageUserCardHTML(u) {
  const uid = escapeForOnclick(u.user_id);
  const uname = escapeForOnclick(u.name || "User");
  const plan = u.plan || {};
  const effPlan = plan.is_exempt
    ? "unlimited"
    : String(plan.effective_plan || "free");
  const planCls =
    effPlan === "unlimited"
      ? "is-unlimited"
      : effPlan === "pro"
      ? "is-pro"
      : "";
  let planText =
    effPlan === "unlimited"
      ? plan.is_exempt
        ? "🛡️ Exempt"
        : "✓ Unlimited"
      : effPlan === "pro"
      ? "⭐ Pro"
      : "Free";
  if (effPlan === "pro" && plan.expires_at) {
    const expStr = new Date(plan.expires_at).toLocaleDateString("en-IN", {
      day: "numeric",
      month: "short",
    });
    planText += ` (till ${expStr})`;
  }

  const lookups = Number(u.period_lookups || 0);
  const learn = Number(u.period_learn || 0);
  const ai = Number(u.period_ai || 0);
  const refs = Number(u.period_refs || 0);
  const secs = Number(u.period_seconds || 0);
  const egress = Number(u.period_egress_kb || 0);

  return `
    <div
      class="sa-user-card"
      style="cursor: pointer;"
      onclick="openSuperadminUsageDetailModal('${uid}', '${uname}')"
      title="Tap to view ${escapeHTML(u.name || "User")}'s detailed usage"
    >
      <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px;">
        <div style="min-width:0; flex:1;">
          <strong style="font-size:14.5px; color:var(--text);">${escapeHTML(
            u.name || "Unnamed"
          )}</strong>
          <div style="font-size:11.5px; color:var(--text-light); margin-top:3px; display:flex; flex-wrap:wrap; align-items:center; gap:4px 6px;">
            <span class="sa-user-info-item">${SA_ICON_ID}<span>${escapeHTML(
    u.employee_id || "No ID"
  )}</span></span>
            <span>•</span>
            <span>${escapeHTML(u.designation || "Employee")}</span>
          </div>
        </div>
        <span class="sa-plan-pill ${planCls}">${escapeHTML(planText)}</span>
      </div>

      <div class="sa-usage-user-metrics">
        <span class="sa-meta-tag">🔍 ${lookups} lookups</span>
        <span class="sa-meta-tag">🎓 ${learn} learn</span>
        <span class="sa-meta-tag">✨ ${ai} AI</span>
        <span class="sa-meta-tag">📎 ${refs} files</span>
        <span class="sa-meta-tag">☁️ ${escapeHTML(
          formatSaEgressKb(egress)
        )}</span>
        <span class="sa-meta-tag">⏱ ${escapeHTML(formatSaDuration(secs))}</span>
      </div>

      <div class="sa-user-actions" onclick="event.stopPropagation()">
        <button
          type="button"
          class="dm-btn dm-btn-primary dm-btn-sm"
          style="flex:1;"
          onclick="saOpenGrantPlanModal('${uid}', '${uname}')"
        >⭐ Manage Plan</button>
        <button
          type="button"
          class="dm-btn dm-btn-secondary dm-btn-sm"
          onclick="saResetUserUsageToday('${uid}', '${uname}')"
        >↺ Reset Set</button>
      </div>
    </div>`;
}

function renderSuperadminUsageUsersList() {
  const listEl = document.getElementById("sa-usage-users-list");
  if (!listEl) return;

  const users = Array.isArray(saState.usageData?.users)
    ? saState.usageData.users
    : [];
  const q = (document.getElementById("sa-usage-users-search")?.value || "")
    .trim()
    .toLowerCase();

  const filtered = users.filter((u) => {
    if (!q) return true;
    const planCode = u.plan?.effective_plan || u.plan?.plan_code || "free";
    const hay = `${u.name || ""} ${u.employee_id || ""} ${
      u.designation || ""
    } ${planCode}`.toLowerCase();
    return hay.includes(q);
  });

  if (filtered.length === 0) {
    listEl.innerHTML = `<div class="list-empty">No matching user usage records.</div>`;
    return;
  }

  const activeUsers = [];
  const inactiveUsers = [];
  for (let i = 0; i < filtered.length; i++) {
    const u = filtered[i];
    const hasActivity =
      Number(u.period_lookups || 0) +
        Number(u.period_learn || 0) +
        Number(u.period_ai || 0) +
        Number(u.period_refs || 0) +
        Number(u.period_seconds || 0) +
        Number(u.period_egress_kb || 0) >
      0;
    if (hasActivity) activeUsers.push(u);
    else inactiveUsers.push(u);
  }

  let html = "";
  if (activeUsers.length > 0) {
    html += activeUsers.map(buildSuperadminUsageUserCardHTML).join("");
  } else {
    html += `<div class="list-empty" style="margin: 0 0 10px; padding: 20px 14px; font-size: 13px;">No active users in this period.</div>`;
  }

  if (inactiveUsers.length > 0) {
    const showInactive = Boolean(saState.usageInactiveOpen || q.length > 0);
    html += `
      <div class="sa-usage-inactive-wrap">
        <button
          type="button"
          class="sa-usage-inactive-toggle ${showInactive ? "is-open" : ""}"
          aria-expanded="${showInactive ? "true" : "false"}"
          onclick="toggleSuperadminUsageInactive()"
        >
          <span>Inactive (${inactiveUsers.length})</span>
          <span class="sa-usage-inactive-chev" aria-hidden="true">▾</span>
        </button>
        ${
          showInactive
            ? `<div class="sa-usage-inactive-list">${inactiveUsers
                .map(buildSuperadminUsageUserCardHTML)
                .join("")}</div>`
            : ""
        }
      </div>`;
  }

  listEl.innerHTML = html;
}

function formatSaPlanMetaHTML(planObj) {
  const code = String(planObj?.plan_code || "free").toUpperCase();
  const expStr = planObj?.expires_at
    ? new Date(planObj.expires_at).toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : "";
  const expVerb = planObj?.is_expired ? "expired" : "expires";
  const exemptTag = planObj?.is_exempt ? " • Exempt" : "";
  return `Current: <b>${escapeHTML(code)}</b>${
    expStr ? ` (${expVerb} ${escapeHTML(expStr)})` : ""
  }${exemptTag}`;
}

function saOpenGrantPlanModal(userId, userName) {
  const uEntry = (saState.usageData?.users || []).find(
    (u) => String(u.user_id) === String(userId)
  );
  const hasCachedPlan = Boolean(uEntry);
  const curPlan = uEntry?.plan || null;
  const curCode = curPlan?.plan_code || "free";

  let planDraft = curCode === "unlimited" ? "unlimited" : "pro";
  let daysDraft = 30;
  let refDraft = curPlan?.payment_ref || "";

  const currentMetaHtml = hasCachedPlan
    ? formatSaPlanMetaHTML(curPlan)
    : `Current: <b>Loading...</b>`;

  const bodyHtml = `
    <div class="confirm-hero-box">
      <div class="confirm-hero-office">👤 ${escapeHTML(
        userName || "User"
      )}</div>
      <div class="confirm-hero-meta">
        <span id="sa-plan-current-meta">${currentMetaHtml}</span>
      </div>
    </div>

    <div class="input-group" style="margin-bottom: 8px;">
      <label for="sa-plan-select">Plan Tier</label>
      <select id="sa-plan-select">
        <option value="pro" ${
          planDraft === "pro" ? "selected" : ""
        }>⭐ Pro Plan (Higher Limits)</option>
        <option value="unlimited" ${
          planDraft === "unlimited" ? "selected" : ""
        }>✓ Unlimited Plan</option>
        <option value="free">🆓 Free Plan (Revoke Paid)</option>
      </select>
    </div>

    <div id="sa-plan-dur-wrap" class="input-group" style="margin-bottom: 8px;">
      <label for="sa-plan-days-input">Duration (Days — leave blank for no expiry)</label>
      <input
        type="number"
        inputmode="numeric"
        id="sa-plan-days-input"
        min="1"
        max="3650"
        value="30"
        placeholder="e.g. 30 (extends active Pro)"
      />
      <div class="sa-plan-duration-pills">
        <button type="button" class="appr-mini-pill active" data-sa-pdays="30">+30d</button>
        <button type="button" class="appr-mini-pill" data-sa-pdays="90">+90d</button>
        <button type="button" class="appr-mini-pill" data-sa-pdays="365">+365d</button>
        <button type="button" class="appr-mini-pill" data-sa-pdays="">Lifetime</button>
      </div>
    </div>

    <div class="input-group" style="margin-bottom: 0;">
      <label for="sa-plan-ref-input">UPI / Payment Ref (Optional)</label>
      <input
        type="text"
        id="sa-plan-ref-input"
        maxlength="160"
        value="${escapeHTML(refDraft)}"
        placeholder="e.g. UPI UTR / WhatsApp ref"
        autocomplete="off"
      />
    </div>`;

  showCustomConfirm(
    `Manage Plan`,
    "Grant, extend, or revoke a user's DakMitra plan.",
    "Save Plan",
    async () => {
      if (!(await ensureOnline("Connect to internet to update user plan."))) {
        return;
      }
      try {
        await ensureSupabaseReady();
        const { error } = await supabaseClient.rpc("superadmin_set_user_plan", {
          p_target_user_id: userId,
          p_plan_code: planDraft,
          p_duration_days:
            planDraft === "free" ? null : daysDraft > 0 ? daysDraft : null,
          p_payment_ref: refDraft || null,
        });
        if (error) throw error;
        showToast(
          planDraft === "free"
            ? `🆓 ${userName} moved to Free plan.`
            : `⭐ ${planDraft.toUpperCase()} plan activated for ${userName}!`,
          "success"
        );
        if (saState.usageData) loadSuperadminUsageAnalytics(true);
        refreshOpenSuperadminUsageDetail(userId);
      } catch (err) {
        showToast("❌ " + err.message, "error");
      }
    },
    {
      tone: "priority",
      bodyHtml,
      onReady: ({ bodyEl }) => {
        const sel = bodyEl?.querySelector("#sa-plan-select");
        const durWrap = bodyEl?.querySelector("#sa-plan-dur-wrap");
        const daysInp = bodyEl?.querySelector("#sa-plan-days-input");
        const refInp = bodyEl?.querySelector("#sa-plan-ref-input");
        const metaEl = bodyEl?.querySelector("#sa-plan-current-meta");
        const pills = bodyEl?.querySelectorAll("[data-sa-pdays]") || [];

        let userTouchedPlan = false;
        let userTouchedRef = false;

        const syncDurVis = () => {
          planDraft = sel?.value || "pro";
          durWrap?.classList.toggle("hidden", planDraft === "free");
        };
        sel?.addEventListener("change", () => {
          userTouchedPlan = true;
          syncDurVis();
        });
        daysInp?.addEventListener("input", () => {
          const n = parseInt(daysInp.value, 10);
          daysDraft = Number.isFinite(n) && n > 0 ? n : 0;
          pills.forEach((p) => {
            p.classList.toggle(
              "active",
              String(daysDraft || "") === p.getAttribute("data-sa-pdays")
            );
          });
        });
        pills.forEach((btn) => {
          btn.addEventListener("click", () => {
            const v = btn.getAttribute("data-sa-pdays");
            daysDraft = v ? parseInt(v, 10) : 0;
            if (daysInp) daysInp.value = v || "";
            pills.forEach((p) => p.classList.toggle("active", p === btn));
          });
        });
        refInp?.addEventListener("input", () => {
          userTouchedRef = true;
          refDraft = refInp.value.trim();
        });
        syncDurVis();

        if (!hasCachedPlan && metaEl) {
          (async () => {
            if (!navigator.onLine) {
              metaEl.innerHTML = `Current: <b>Unknown (offline)</b>`;
              return;
            }
            try {
              await ensureSupabaseReady();
              const { data, error } = await supabaseClient.rpc(
                "superadmin_get_usage_analytics",
                getSuperadminUsageQueryParams()
              );
              if (error) throw error;
              saState.usageData = data || {
                summary: {},
                prev_summary: null,
                users: [],
              };
              if (!bodyEl?.isConnected) return;
              const freshEntry = (saState.usageData.users || []).find(
                (u) => String(u.user_id) === String(userId)
              );
              const freshPlan = freshEntry?.plan || null;
              metaEl.innerHTML = formatSaPlanMetaHTML(freshPlan);
              if (
                !userTouchedPlan &&
                sel &&
                freshPlan?.plan_code === "unlimited"
              ) {
                sel.value = "unlimited";
                syncDurVis();
              }
              if (!userTouchedRef && refInp && freshPlan?.payment_ref) {
                refInp.value = freshPlan.payment_ref;
                refDraft = freshPlan.payment_ref;
              }
            } catch (_) {
              if (bodyEl?.isConnected) {
                metaEl.innerHTML = `Current: <b>FREE</b>`;
              }
            }
          })();
        }
      },
    }
  );
}

function saResetUserUsageToday(userId, userName) {
  showCustomConfirm(
    `Reset Current Set Quota?`,
    `Clear current Set's usage counters for ${userName} so they get a fresh quota immediately?`,
    "Reset Set",
    async () => {
      if (!(await ensureOnline("Connect to internet to reset quota."))) return;
      try {
        await ensureSupabaseReady();
        const { error } = await supabaseClient.rpc(
          "superadmin_reset_user_usage",
          { p_target_user_id: userId }
        );
        if (error) throw error;
        showToast(`↺ Current Set quota reset for ${userName}!`, "success");
        if (saState.usageData) loadSuperadminUsageAnalytics(true);
        refreshOpenSuperadminUsageDetail(userId);
      } catch (err) {
        showToast("❌ " + err.message, "error");
      }
    },
    { tone: "primary" }
  );
}

// --- USER USAGE DETAILS MODAL ---
const SA_USAGE_AREA_LABELS = {
  search: "🔍 Search",
  directory: "📂 Directory",
  learn: "🎓 Learn & Quiz",
  approvals: "📝 Approvals",
  upload: "📤 Upload Data",
  members: "👥 Employees",
  favorites: "⭐ Favorites",
  feedback: "💬 Report & Suggest",
  ref_viewer: "📎 Ref Viewer",
  profile: "👤 Profile",
  settings: "⚙️ Settings",
  help: "❓ Help & Guide",
  superadmin: "👑 Superadmin",
};

const saUsageDetailState = {
  userId: null,
  userName: "",
  range: "set",
  datePanelOpen: false,
  dateUiMode: null,
  customDay: "",
  customFrom: "",
  customTo: "",
  data: null,
  reqSeq: 0,
};

function syncSuperadminUsageDetailRangeUI() {
  syncSuperadminUsageScopeUI("modal");
}

function openSuperadminUsageDetailModal(userId, userName = "User") {
  if (!isCurrentUserSuperadmin || !userId) return;
  window.ensureModalMounted?.("sa-usage-detail-modal-overlay");

  saUsageDetailState.userId = String(userId);
  saUsageDetailState.userName = String(userName || "User").trim() || "User";
  saUsageDetailState.range = saState.usageRange || "set";
  saUsageDetailState.datePanelOpen = false;
  saUsageDetailState.dateUiMode =
    saUsageDetailState.range === "custom_day"
      ? "specific"
      : saUsageDetailState.range === "custom_range"
      ? "range"
      : null;
  saUsageDetailState.customDay = saState.usageCustomDay || "";
  saUsageDetailState.customFrom = saState.usageCustomFrom || "";
  saUsageDetailState.customTo = saState.usageCustomTo || "";
  saUsageDetailState.data = null;

  const titleEl = document.getElementById("sa-ud-title");
  const subEl = document.getElementById("sa-ud-subtitle");
  if (titleEl) titleEl.textContent = saUsageDetailState.userName;
  if (subEl) subEl.textContent = "Loading usage details...";

  const udSingle = document.getElementById("sa-ud-date-single");
  const udFrom = document.getElementById("sa-ud-date-from");
  const udTo = document.getElementById("sa-ud-date-to");
  if (udSingle) udSingle.value = saUsageDetailState.customDay || "";
  if (udFrom) udFrom.value = saUsageDetailState.customFrom || "";
  if (udTo) udTo.value = saUsageDetailState.customTo || "";

  syncSuperadminUsageDetailRangeUI();
  document
    .getElementById("sa-usage-detail-modal-overlay")
    ?.classList.add("show");
  if (navigator.vibrate) navigator.vibrate(14);
  loadSuperadminUsageDetail();
}

function closeSuperadminUsageDetailModal() {
  saUsageDetailState.reqSeq++;
  saUsageDetailState.userId = null;
  saUsageDetailState.datePanelOpen = false;
  saUsageDetailState.dateUiMode = null;
  saUsageDetailState.data = null;
  document
    .getElementById("sa-usage-detail-modal-overlay")
    ?.classList.remove("show");
}

function refreshOpenSuperadminUsageDetail(targetUserId) {
  const isOpen = document
    .getElementById("sa-usage-detail-modal-overlay")
    ?.classList.contains("show");
  if (
    isOpen &&
    saUsageDetailState.userId &&
    String(saUsageDetailState.userId) === String(targetUserId)
  ) {
    loadSuperadminUsageDetail();
  }
}

function openProfileFromUsageDetail() {
  if (saUsageDetailState.userId && typeof openUserProfileModal === "function") {
    openUserProfileModal(
      saUsageDetailState.userId,
      saUsageDetailState.userName
    );
  }
}

function saOpenPlanFromUsageDetail() {
  if (!saUsageDetailState.userId) return;
  saOpenGrantPlanModal(saUsageDetailState.userId, saUsageDetailState.userName);
}

function saResetQuotaFromUsageDetail() {
  if (!saUsageDetailState.userId) return;
  saResetUserUsageToday(saUsageDetailState.userId, saUsageDetailState.userName);
}

function toggleSuperadminUsageDetailRange(chip) {
  if (!["set", "last", "7d", "30d"].includes(chip)) return;
  const cur = saUsageDetailState.range || "set";
  saUsageDetailState.datePanelOpen = false;
  saUsageDetailState.dateUiMode = null;
  if (chip === cur) {
    syncSuperadminUsageDetailRangeUI();
    return;
  }
  saUsageDetailState.range = chip;
  syncSuperadminUsageDetailRangeUI();
  if (navigator.vibrate) navigator.vibrate(14);
  loadSuperadminUsageDetail();
}

async function loadSuperadminUsageDetail() {
  const bodyEl = document.getElementById("sa-ud-body");
  if (!bodyEl || !saUsageDetailState.userId) return;

  if (
    !(await ensureOnline("Connect to internet to load user usage details."))
  ) {
    bodyEl.innerHTML = `<div class="list-empty" style="margin:0; padding:22px 14px;">📴 Connect to internet to view usage details.</div>`;
    return;
  }

  const seq = ++saUsageDetailState.reqSeq;
  bodyEl.innerHTML = `
    <div class="skeleton-card" style="margin:0;"><div class="skeleton-line medium"></div><div class="skeleton-line short"></div></div>
    <div class="skeleton-card" style="margin:0;"><div class="skeleton-line medium"></div><div class="skeleton-line short" style="margin-bottom:0;"></div></div>`;

  try {
    await ensureSupabaseReady();
    const { p_days, p_offset_days } = getSuperadminUsageQueryParams("modal");
    const { data, error } = await supabaseClient.rpc(
      "superadmin_get_user_usage_detail",
      {
        p_target_user_id: saUsageDetailState.userId,
        p_days,
        p_offset_days,
      }
    );
    if (error) throw error;
    if (seq !== saUsageDetailState.reqSeq) return;

    saUsageDetailState.data = data || null;
    syncSuperadminUsageDetailRangeUI();
    renderSuperadminUsageDetailBody();
  } catch (err) {
    if (seq !== saUsageDetailState.reqSeq) return;
    bodyEl.innerHTML = `<div class="list-empty" style="margin:0; padding:22px 14px; color:#ef4444;">${escapeHTML(
      err?.message || "Could not load user usage details."
    )}</div>`;
  }
}

function getTargetUserBucketLimit(bucketKey, plan, bonusLookups, cfg) {
  const effPlan = plan?.is_exempt
    ? "unlimited"
    : String(plan?.effective_plan || "free").toLowerCase();
  if (plan?.is_exempt || effPlan === "unlimited") return -1;

  const custom = plan?.custom_limits;
  let limit;
  if (custom && typeof custom === "object" && bucketKey in custom) {
    limit = Number(custom[bucketKey]);
  } else {
    const tbl = effPlan === "pro" ? cfg.pro_limits : cfg.free_limits;
    limit = Number(tbl?.[bucketKey] ?? -1);
  }
  if (!Number.isFinite(limit) || limit < 0) return -1;
  if (bucketKey === "lookups" && cfg.contribution_bonus?.enabled) {
    return limit + Math.max(0, Number(bonusLookups || 0));
  }
  return limit;
}

function renderSuperadminUsageDetailBody() {
  const bodyEl = document.getElementById("sa-ud-body");
  const titleEl = document.getElementById("sa-ud-title");
  const subEl = document.getElementById("sa-ud-subtitle");
  const d = saUsageDetailState.data;
  if (!bodyEl || !d) return;

  const user = d.user || {};
  const plan = d.plan || {};
  const bonusLookups = Math.max(0, Number(d.bonus_lookups || 0));
  const todayRow = d.today || {};
  const daily = Array.isArray(d.daily) ? d.daily : [];
  const cfg = getUsagePlansConfig();

  if (titleEl) {
    saUsageDetailState.userName = user.name || saUsageDetailState.userName;
    titleEl.textContent = saUsageDetailState.userName;
  }
  if (subEl) {
    const officeTxt = user.branch_office_name || user.office_name || "";
    subEl.innerHTML = `<span class="sa-user-info-item">${SA_ICON_ID}<span>${escapeHTML(
      user.employee_id || "No ID"
    )}</span></span><span>•</span><span>${escapeHTML(
      user.designation || "Employee"
    )}</span>${officeTxt ? `<span>• ${escapeHTML(officeTxt)}</span>` : ""}`;
  }

  // 1. Plan & Range Strip
  const effPlan = plan.is_exempt
    ? "unlimited"
    : String(plan.effective_plan || "free");
  const planCls =
    effPlan === "unlimited"
      ? "is-unlimited"
      : effPlan === "pro"
      ? "is-pro"
      : "";
  let planLabel =
    effPlan === "unlimited"
      ? plan.is_exempt
        ? "🛡️ Exempt"
        : "✓ Unlimited"
      : effPlan === "pro"
      ? "⭐ Pro"
      : "Free";
  if (effPlan === "pro" && plan.expires_at) {
    planLabel += ` (till ${new Date(plan.expires_at).toLocaleDateString(
      "en-IN",
      { day: "numeric", month: "short" }
    )})`;
  }

  const startTxt = formatSaIstDateShort(d.range_start);
  const endTxt = formatSaIstDateShort(d.range_end);
  const rangeLabel =
    d.range_start && d.range_end && d.range_start !== d.range_end
      ? `${startTxt} – ${endTxt} (5 PM shifts)`
      : formatSaShiftSpan(d.range_start || d.range_end, true) || "5 PM IST";

  const metaStripHtml = `
    <div class="sa-ud-meta-strip">
      <span class="sa-plan-pill ${planCls}">${escapeHTML(planLabel)}</span>
      <span>${escapeHTML(rangeLabel)}${
    bonusLookups > 0 ? ` • 🎁 +${bonusLookups} bonus` : ""
  }</span>
    </div>
    ${
      plan.payment_ref
        ? `<div style="font-size:11.5px; color:var(--text-light); padding:0 2px;">💳 Ref: <b>${escapeHTML(
            plan.payment_ref
          )}</b></div>`
        : ""
    }`;

  // 2. Today's Quota Status Bars
  const todayUsedMap = {
    lookups:
      Number(todayRow.search_lookups || 0) +
      Number(todayRow.directory_lookups || 0),
    learn: Number(todayRow.learn_actions || 0),
    ai_calls: Number(todayRow.ai_calls || 0),
    ref_downloads: Number(todayRow.ref_downloads || 0),
  };

  const quotaBuckets = [
    { key: "lookups", icon: "🔍", label: "Lookups" },
    { key: "learn", icon: "🎓", label: "Learn & Quiz" },
    { key: "ai_calls", icon: "✨", label: "AI Lookups" },
    { key: "ref_downloads", icon: "📎", label: "Ref Files" },
  ];

  const quotaBarsHtml = `<div class="usage-bucket-list">${quotaBuckets
    .map((b) => {
      const used = todayUsedMap[b.key];
      const limit = getTargetUserBucketLimit(b.key, plan, bonusLookups, cfg);
      const unlimited = limit < 0;
      const pct = unlimited
        ? 100
        : limit === 0
        ? 100
        : Math.min(100, Math.round((used / limit) * 100));
      const exhausted = !unlimited && used >= limit;
      const fillCls = unlimited
        ? "is-unlimited"
        : exhausted
        ? "is-exhausted"
        : pct >= 80
        ? "is-warn"
        : "";
      const valTxt = unlimited
        ? `${used} used • Unlimited`
        : `${used} / ${limit}`;

      return `
        <div class="usage-bucket-row">
          <div class="usage-bucket-head">
            <span>${b.icon} ${b.label}</span>
            <span class="usage-bucket-val ${
              exhausted ? "is-exhausted" : ""
            }">${escapeHTML(valTxt)}</span>
          </div>
          <div class="usage-bar-track">
            <div class="usage-bar-fill ${fillCls}" style="width:${pct}%"></div>
          </div>
        </div>`;
    })
    .join("")}</div>`;

  // 3. Period Aggregates & Area Seconds
  let searchL = 0;
  let dirL = 0;
  let learnCnt = 0;
  let aiCnt = 0;
  let refCnt = 0;
  let readsCnt = 0;
  let writesCnt = 0;
  let secsTotal = 0;
  let egressKb = 0;
  let activeDays = 0;
  const areaTotals = {};

  for (let i = 0; i < daily.length; i++) {
    const r = daily[i];
    const sL = Number(r.search_lookups || 0);
    const dL = Number(r.directory_lookups || 0);
    const lr = Number(r.learn_actions || 0);
    const ai = Number(r.ai_calls || 0);
    const rf = Number(r.ref_downloads || 0);
    const rd = Number(r.server_reads || 0);
    const wr = Number(r.db_writes || 0);
    const sc = Number(r.active_seconds || 0);
    const eg = Number(r.est_egress_kb || 0);

    searchL += sL;
    dirL += dL;
    learnCnt += lr;
    aiCnt += ai;
    refCnt += rf;
    readsCnt += rd;
    writesCnt += wr;
    secsTotal += sc;
    egressKb += eg;

    if (sL + dL + lr + ai + rf + sc + eg > 0) activeDays++;

    if (r.area_seconds && typeof r.area_seconds === "object") {
      Object.keys(r.area_seconds).forEach((k) => {
        const v = Number(r.area_seconds[k] || 0);
        if (v > 0) areaTotals[k] = (areaTotals[k] || 0) + v;
      });
    }
  }

  const totalLookups = searchL + dirL;
  const periodKpiHtml = `
    <div class="sa-usage-kpi-grid">
      <div class="sa-usage-kpi-tile">
        <span>🔍 Lookups</span>
        <strong>${totalLookups.toLocaleString("en-IN")}</strong>
        <small>${searchL} Search • ${dirL} Dir</small>
      </div>
      <div class="sa-usage-kpi-tile">
        <span>⏱ Active Time</span>
        <strong>${escapeHTML(formatSaDuration(secsTotal))}</strong>
        <small>${activeDays} active ${
    activeDays === 1 ? "shift" : "shifts"
  }</small>
      </div>
      <div class="sa-usage-kpi-tile is-egress">
        <span>☁️ Est. Egress</span>
        <strong>${escapeHTML(formatSaEgressKb(egressKb))}</strong>
        <small>${readsCnt} reads • ${writesCnt} writes</small>
      </div>
      <div class="sa-usage-kpi-tile">
        <span>🎓 Learn / AI / Files</span>
        <strong>${learnCnt.toLocaleString("en-IN")} learn</strong>
        <small>${aiCnt} AI • ${refCnt} files</small>
      </div>
    </div>`;

  // 4. Time by Screen Bars
  const areaEntries = Object.entries(areaTotals)
    .filter(([, sec]) => sec > 0)
    .sort((a, b) => b[1] - a[1]);
  const areaSum = areaEntries.reduce((acc, [, sec]) => acc + sec, 0);

  let areaHtml = "";
  if (areaEntries.length > 0 && areaSum > 0) {
    areaHtml = `
      <div class="cguide-section-label">⏱ Time by Screen</div>
      <div class="sa-ud-area-list">
        ${areaEntries
          .map(([key, sec]) => {
            const pct = Math.max(2, Math.round((sec / areaSum) * 100));
            const label = SA_USAGE_AREA_LABELS[key] || key;
            return `
              <div class="sa-ud-area-row">
                <div class="sa-ud-area-head">
                  <span>${escapeHTML(label)}</span>
                  <span>${escapeHTML(formatSaDuration(sec))} (${pct}%)</span>
                </div>
                <div class="usage-bar-track">
                  <div class="usage-bar-fill" style="width:${pct}%"></div>
                </div>
              </div>`;
          })
          .join("")}
      </div>`;
  }

  // 5. Day-by-Day Activity Log
  const todayIso = String(d.today_ist || "");
  let yestIso = "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(todayIso)) {
    const [yy, mm, dd] = todayIso.split("-").map(Number);
    yestIso = new Date(Date.UTC(yy, mm - 1, dd - 1)).toISOString().slice(0, 10);
  }

  const activeDailyRows = daily.filter(
    (r) =>
      Number(r.search_lookups || 0) +
        Number(r.directory_lookups || 0) +
        Number(r.learn_actions || 0) +
        Number(r.ai_calls || 0) +
        Number(r.ref_downloads || 0) +
        Number(r.active_seconds || 0) +
        Number(r.est_egress_kb || 0) >
      0
  );

  const dailyLogHtml =
    activeDailyRows.length === 0
      ? `<div class="list-empty" style="margin:0; padding:18px 12px; font-size:12.5px;">No activity recorded in this period.</div>`
      : `<div class="sa-ud-day-list">${activeDailyRows
          .map((r) => {
            const dateStr =
              formatSaShiftSpan(r.usage_date, false) || r.usage_date;
            const dayTag =
              r.usage_date === todayIso
                ? " (Set)"
                : r.usage_date === yestIso
                ? " (Last)"
                : "";
            const sL = Number(r.search_lookups || 0);
            const dL = Number(r.directory_lookups || 0);
            const lk = sL + dL;
            const pills = [];
            if (lk > 0) {
              const split = sL > 0 && dL > 0 ? ` (${sL}S/${dL}D)` : "";
              pills.push(`<span class="sa-meta-tag">🔍 ${lk}${split}</span>`);
            }
            if (Number(r.learn_actions || 0) > 0) {
              pills.push(
                `<span class="sa-meta-tag">🎓 ${Number(r.learn_actions)}</span>`
              );
            }
            if (Number(r.ai_calls || 0) > 0) {
              pills.push(
                `<span class="sa-meta-tag">✨ ${Number(r.ai_calls)} AI</span>`
              );
            }
            if (Number(r.ref_downloads || 0) > 0) {
              pills.push(
                `<span class="sa-meta-tag">📎 ${Number(r.ref_downloads)}</span>`
              );
            }
            if (Number(r.est_egress_kb || 0) > 0) {
              pills.push(
                `<span class="sa-meta-tag">☁️ ${escapeHTML(
                  formatSaEgressKb(r.est_egress_kb)
                )}</span>`
              );
            }
            const rwTotal =
              Number(r.server_reads || 0) + Number(r.db_writes || 0);
            if (rwTotal > 0) {
              pills.push(
                `<span class="sa-meta-tag">${Number(
                  r.server_reads || 0
                )}R/${Number(r.db_writes || 0)}W</span>`
              );
            }

            return `
              <div class="sa-ud-day-row">
                <div class="sa-ud-day-head">
                  <span>📅 ${escapeHTML(dateStr + dayTag)}</span>
                  <span>⏱ ${escapeHTML(
                    formatSaDuration(r.active_seconds || 0)
                  )}</span>
                </div>
                ${
                  pills.length > 0
                    ? `<div class="sa-ud-day-pills">${pills.join("")}</div>`
                    : ""
                }
              </div>`;
          })
          .join("")}</div>`;

  bodyEl.innerHTML = `
          ${metaStripHtml}
          <div class="cguide-section-label">📊 Current Set Quota Status</div>
          ${quotaBarsHtml}
          <div class="cguide-section-label">📈 Selected Period Summary</div>
          ${periodKpiHtml}
          ${areaHtml}
          <div class="cguide-section-label">📅 Shift-by-Shift Activity (5 PM – 5 PM)</div>
          ${dailyLogHtml}
        `;
  bodyEl.scrollTop = 0;
}

// =========================================================
// TAB 7: SORTING HUBS, AREAS, DISTRICTS & USER COCOON MANAGER
// =========================================================
function getSaDistrictMeta(dc) {
  const num = Number(dc);
  if (!num || !indiaMetaCache?.districts) return null;
  return indiaMetaCache.districts.find((d) => Number(d.dc) === num) || null;
}

function getSaDistrictLabel(dc) {
  const m = getSaDistrictMeta(dc);
  return m ? m.dn : `District #${dc}`;
}

function applyFreshHubRoutingBundle(bundle) {
  if (!bundle || typeof bundle !== "object") return;
  if (typeof setHubRoutingBundle === "function") {
    setHubRoutingBundle(bundle);
  }
  if (typeof signupOfficesCache !== "undefined") {
    signupOfficesCache = [];
  }
  if (typeof renderSearchScopeBar === "function") {
    renderSearchScopeBar();
  }
  if (navigator.onLine && typeof fetchBootState === "function") {
    fetchBootState().then(() => {
      if (typeof renderDutyOrientationUI === "function") {
        renderDutyOrientationUI();
      }
    });
  }
  updateSuperadminHubsHeaderUI();
  renderSuperadminHubsList();
}

function updateSuperadminHubsHeaderUI() {
  const hubs = Array.isArray(hubRoutingBundle?.hubs)
    ? hubRoutingBundle.hubs
    : [];
  const countEl = document.getElementById("sa-hubs-count-pill");
  if (countEl) countEl.textContent = String(hubs.length);
  const verEl = document.getElementById("sa-hubs-version-pill");
  if (verEl) {
    const v = hubRoutingBundle?.version ?? "—";
    verEl.textContent = `Routing v${v}`;
  }
}

async function loadSuperadminHubs(force = false) {
  const listEl = document.getElementById("sa-hubs-list");
  if (!listEl) return;

  if (!force && saState.hubsLoaded && hubRoutingBundle?.hubs?.length) {
    updateSuperadminHubsHeaderUI();
    renderSuperadminHubsList();
    return;
  }

  if (!(await ensureOnline("Connect to internet to manage hubs."))) {
    if (hubRoutingBundle?.hubs?.length) {
      updateSuperadminHubsHeaderUI();
      renderSuperadminHubsList();
    }
    return;
  }

  if (!hubRoutingBundle?.hubs?.length) {
    listEl.innerHTML = `<div class="skeleton-card"><div class="skeleton-line medium"></div><div class="skeleton-line short"></div></div>`;
  }

  try {
    await ensureSupabaseReady();
    const [bundleRes] = await Promise.all([
      supabaseClient.rpc("get_hub_routing_bundle"),
      typeof ensureIndiaMetaLoaded === "function"
        ? ensureIndiaMetaLoaded(false)
        : Promise.resolve(null),
    ]);
    if (bundleRes.error) throw bundleRes.error;
    if (bundleRes.data && typeof setHubRoutingBundle === "function") {
      setHubRoutingBundle(bundleRes.data);
    }
    saState.hubsLoaded = true;
    updateSuperadminHubsHeaderUI();
    renderSuperadminHubsList();
  } catch (err) {
    listEl.innerHTML = `<div class="list-empty" style="color:#ef4444;">${escapeHTML(
      err.message
    )}</div>`;
  }
}

function setSuperadminHubStream(stream) {
  saState.hubStreamFilter = stream || "ALL";
  document.querySelectorAll("[data-sa-hstream]").forEach((btn) => {
    btn.classList.toggle(
      "active",
      btn.getAttribute("data-sa-hstream") === saState.hubStreamFilter
    );
  });
  renderSuperadminHubsList();
}

function toggleSuperadminHubCard(hubId) {
  const target = Number(hubId);
  saState.expandedHubId = saState.expandedHubId === target ? null : target;
  document
    .querySelectorAll("#sa-hubs-list .sa-user-item[data-sa-hid]")
    .forEach((card) => {
      const isOpen =
        Number(card.getAttribute("data-sa-hid")) === saState.expandedHubId;
      card.classList.toggle("is-expanded", isOpen);
      const head = card.querySelector(".sa-user-head");
      if (head) head.setAttribute("aria-expanded", isOpen ? "true" : "false");
    });
  if (navigator.vibrate) navigator.vibrate(14);
}

function toggleSuperadminRmsCard(rmsKey) {
  const target = String(rmsKey || "");
  saState.expandedRmsKey = saState.expandedRmsKey === target ? null : target;
  document
    .querySelectorAll("#sa-hubs-list .sa-user-item[data-sa-rms]")
    .forEach((card) => {
      const isOpen =
        card.getAttribute("data-sa-rms") === saState.expandedRmsKey;
      card.classList.toggle("is-expanded", isOpen);
      const head = card.querySelector(".sa-user-head");
      if (head) head.setAttribute("aria-expanded", isOpen ? "true" : "false");
    });
  if (navigator.vibrate) navigator.vibrate(14);
}

function saJumpToHubCard(hubId) {
  saState.expandedHubId = Number(hubId);
  setSuperadminHubStream("ALL");
}

function renderSuperadminRmsList(listEl, hubs, areas, areaDistricts, q) {
  const groupsMap = new Map();
  hubs.forEach((h) => {
    const rmsName = String(h.rms || "").trim() || "Unassigned RMS";
    const rmsKey = rmsName.toLowerCase();
    let grp = groupsMap.get(rmsKey);
    if (!grp) {
      grp = {
        key: rmsKey,
        name: rmsName,
        isUnassigned: !String(h.rms || "").trim(),
        hubs: [],
        districtSet: new Set(),
        pin: h.pin || null,
        circleCode: h.circle_code || "",
      };
      groupsMap.set(rmsKey, grp);
    }
    grp.hubs.push(h);
    if (!grp.pin && h.pin) grp.pin = h.pin;
    areaDistricts.forEach((d) => {
      if (Number(d.hub_id) === Number(h.id)) grp.districtSet.add(Number(d.dc));
    });
  });

  const groups = Array.from(groupsMap.values())
    .sort((a, b) => {
      if (a.isUnassigned !== b.isUnassigned) return a.isUnassigned ? 1 : -1;
      return a.name.localeCompare(b.name);
    })
    .filter((grp) => {
      if (!q) return true;
      const distText = Array.from(grp.districtSet)
        .map((dc) => getSaDistrictLabel(dc))
        .join(" ");
      const hubText = grp.hubs
        .map((h) => `${h.code || ""} ${h.name || ""} ${h.type || ""}`)
        .join(" ");
      return `${grp.name} ${grp.pin || ""} ${
        grp.circleCode
      } ${hubText} ${distText}`
        .toLowerCase()
        .includes(q);
    });

  if (groups.length === 0) {
    listEl.innerHTML = `<div class="list-empty">No matching RMS offices found.</div>`;
    return;
  }

  listEl.innerHTML = groups
    .map((grp) => {
      const isExpanded = saState.expandedRmsKey === grp.key;
      const safeKey = escapeForOnclick(grp.key);
      const safeRmsName = escapeForOnclick(grp.isUnassigned ? "" : grp.name);
      const sortedHubs = [...grp.hubs].sort(
        (a, b) =>
          (a.stream === "MAIL" ? 0 : 1) - (b.stream === "MAIL" ? 0 : 1) ||
          String(a.name || "").localeCompare(String(b.name || ""))
      );
      const badgeCode = sortedHubs[0]?.code || "RMS";
      const branchPills = sortedHubs
        .map((h) => {
          const ico = h.stream === "PARCEL" ? "📦" : "✉️";
          const shortType =
            h.type === "L1_PH" || h.type === "L2_PH" ? "PH" : h.type;
          return `<span class="sa-meta-tag">${ico} ${escapeHTML(
            shortType
          )}</span>`;
        })
        .join("");

      const hubsRowsHtml = sortedHubs
        .map((h) => {
          const hid = Number(h.id);
          const dCount = areaDistricts.filter(
            (d) => Number(d.hub_id) === hid
          ).length;
          const aCount = areas.filter((a) => Number(a.hub_id) === hid).length;
          const ico = h.stream === "PARCEL" ? "📦" : "✉️";
          return `
            <div class="sa-area-box">
              <div class="sa-area-head">
                <div class="sa-area-title">
                  <strong>${ico} ${escapeHTML(h.name)} [${escapeHTML(
            h.code
          )}]</strong>
                  <span>${escapeHTML(h.type)} • ${escapeHTML(
            h.tier
          )} • ${aCount} ${
            aCount === 1 ? "Area" : "Areas"
          } • ${dCount} Dist</span>
                </div>
                <div class="sa-area-head-actions">
                  <button
                    type="button"
                    class="sa-area-mini-btn is-primary"
                    onclick="saJumpToHubCard(${hid})"
                    title="Manage Areas &amp; Districts"
                  >🗺️ Areas</button>
                  <button
                    type="button"
                    class="sa-area-mini-btn"
                    onclick="saOpenHubFormModal(${hid})"
                    title="Edit Hub"
                  >✏️</button>
                </div>
              </div>
            </div>`;
        })
        .join("");

      return `
        <div class="sa-user-card sa-user-item ${
          isExpanded ? "is-expanded" : ""
        }" data-sa-rms="${escapeHTML(grp.key)}">
          <div
            class="sa-user-head is-clickable"
            role="button"
            tabindex="0"
            aria-expanded="${isExpanded ? "true" : "false"}"
            onclick="toggleSuperadminRmsCard('${safeKey}')"
            onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();toggleSuperadminRmsCard('${safeKey}');}"
          >
            <div class="sa-hub-code-avatar">${escapeHTML(badgeCode)}</div>
            <div class="sa-user-main">
              <div class="sa-user-top-row">
                <div class="sa-user-identity">
                  <span class="sa-user-name">🏢 ${escapeHTML(grp.name)}</span>
                </div>
                <span class="sa-user-chevron" aria-hidden="true">▾</span>
              </div>
              <div class="sa-user-meta-row">
                <div class="sa-user-info-items">
                  ${
                    grp.pin
                      ? `<span class="sa-user-info-item">📍 ${escapeHTML(
                          String(grp.pin)
                        )}</span>`
                      : ""
                  }
                  <span class="sa-user-info-item">${sortedHubs.length} ${
        sortedHubs.length === 1 ? "Hub" : "Hubs"
      } • ${grp.districtSet.size} Dist</span>
                </div>
                <div class="sa-user-state-pills">${branchPills}</div>
              </div>
            </div>
          </div>

          <div class="sa-user-drawer">
            <div class="sa-hub-areas-wrap">${hubsRowsHtml}</div>
            <div class="sa-action-grid">
              <button
                type="button"
                class="dm-btn dm-btn-primary-soft dm-btn-sm"
                onclick="saOpenHubFormModal(null, '${safeRmsName}')"
              >➕ Add Hub to ${escapeHTML(
                grp.isUnassigned ? "RMS" : grp.name
              )}</button>
            </div>
          </div>
        </div>`;
    })
    .join("");
}

function renderSuperadminHubsList() {
  const listEl = document.getElementById("sa-hubs-list");
  if (!listEl) return;

  const bundle = hubRoutingBundle || {};
  const hubs = Array.isArray(bundle.hubs) ? bundle.hubs : [];
  const areas = Array.isArray(bundle.areas) ? bundle.areas : [];
  const areaDistricts = Array.isArray(bundle.area_districts)
    ? bundle.area_districts
    : [];
  const distModes = bundle.district_modes || {};
  const hubById = new Map(hubs.map((h) => [Number(h.id), h]));

  const q = (document.getElementById("sa-hubs-search")?.value || "")
    .trim()
    .toLowerCase();

  if (saState.hubStreamFilter === "RMS") {
    renderSuperadminRmsList(listEl, hubs, areas, areaDistricts, q);
    return;
  }

  const filtered = hubs.filter((h) => {
    if (
      saState.hubStreamFilter !== "ALL" &&
      h.stream !== saState.hubStreamFilter
    ) {
      return false;
    }
    if (!q) return true;
    const mappedNames = areaDistricts
      .filter((d) => Number(d.hub_id) === Number(h.id))
      .map((d) => getSaDistrictLabel(d.dc))
      .join(" ");
    const hay = `${h.code || ""} ${h.name || ""} ${h.rms || ""} ${
      h.circle_name || ""
    } ${h.circle_code || ""} ${h.type || ""} ${
      h.pin || ""
    } ${mappedNames}`.toLowerCase();
    return hay.includes(q);
  });

  if (filtered.length === 0) {
    listEl.innerHTML = `<div class="list-empty">No matching sorting hubs found.</div>`;
    return;
  }

  listEl.innerHTML = filtered
    .map((h) => {
      const hid = Number(h.id);
      const isExpanded = saState.expandedHubId === hid;
      const isParcel = h.stream === "PARCEL";
      const hubAreas = areas
        .filter((a) => Number(a.hub_id) === hid)
        .sort((a, b) => Number(a.no) - Number(b.no));
      const hubDistricts = areaDistricts.filter(
        (d) => Number(d.hub_id) === hid
      );
      const parentHub = h.parent_t1_id
        ? hubById.get(Number(h.parent_t1_id))
        : null;

      const areasHtml =
        hubAreas.length === 0
          ? `<div style="font-size:12px; color:var(--text-light); padding:6px 2px;">No sorting areas yet. Tap <b>➕ Area</b> below.</div>`
          : hubAreas
              .map((a) => {
                const aid = Number(a.id);
                const dList = hubDistricts.filter(
                  (d) => Number(d.area_id) === aid
                );
                const chipsHtml =
                  dList.length === 0
                    ? `<span style="font-size:11.5px; color:var(--text-light);">No districts mapped</span>`
                    : dList
                        .map((d) => {
                          const dc = Number(d.dc);
                          const dm = distModes[String(dc)];
                          const isSupa = dm?.mode === "SUPABASE_ONLY";
                          const modeTag = isSupa
                            ? "SUPA"
                            : dm?.v > 1
                            ? `v${dm.v}`
                            : "MERGE";
                          return `<button
                            type="button"
                            class="sa-district-chip ${
                              isSupa ? "is-supa-only" : ""
                            }"
                            onclick="saOpenDistrictActionModal(${dc}, '${escapeForOnclick(
                            h.stream
                          )}', ${aid})"
                            title="Tap to remap area, switch MERGE/SUPABASE_ONLY, or remove"
                          >
                            <span>${escapeHTML(getSaDistrictLabel(dc))}</span>
                            <span class="sa-district-mode-tag">${escapeHTML(
                              modeTag
                            )}</span>
                          </button>`;
                        })
                        .join("");

                return `
                  <div class="sa-area-box">
                    <div class="sa-area-head">
                      <div class="sa-area-title">
                        <strong>A${a.no} • ${escapeHTML(a.name)}</strong>
                        <span>${escapeHTML(a.label)} • ${escapeHTML(
                  a.type
                )} • ${dList.length} ${
                  dList.length === 1 ? "district" : "districts"
                }</span>
                      </div>
                      <div class="sa-area-head-actions">
                        <button
                          type="button"
                          class="sa-area-mini-btn is-primary"
                          onclick="saOpenAssignDistrictModal(${aid})"
                        >➕ Dist</button>
                        <button
                          type="button"
                          class="sa-area-mini-btn"
                          onclick="saOpenAreaFormModal(${hid}, ${aid})"
                          title="Edit Area"
                        >✏️</button>
                      </div>
                    </div>
                    <div class="sa-area-districts-wrap">${chipsHtml}</div>
                  </div>`;
              })
              .join("");

      return `
        <div class="sa-user-card sa-user-item ${
          isExpanded ? "is-expanded" : ""
        }" data-sa-hid="${hid}">
          <div
            class="sa-user-head is-clickable"
            role="button"
            tabindex="0"
            aria-expanded="${isExpanded ? "true" : "false"}"
            onclick="toggleSuperadminHubCard(${hid})"
            onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();toggleSuperadminHubCard(${hid});}"
          >
            <div class="sa-hub-code-avatar ${
              isParcel ? "is-parcel" : ""
            }">${escapeHTML(h.code)}</div>
            <div class="sa-user-main">
              <div class="sa-user-top-row">
                <div class="sa-user-identity">
                  <span class="sa-user-name">${escapeHTML(h.name)}</span>
                  <span class="sa-meta-tag">${escapeHTML(h.type)}</span>
                  <span class="sa-meta-tag is-locked">${escapeHTML(
                    h.tier
                  )}</span>
                </div>
                <span class="sa-user-chevron" aria-hidden="true">▾</span>
              </div>
              <div class="sa-user-meta-row">
              <div class="sa-user-info-items">
              <span class="sa-user-info-item">${
                isParcel ? "📦 Parcel" : "✉️ Mail"
              }</span>
              ${
                h.rms
                  ? `<span class="sa-user-info-item">🏢 ${escapeHTML(
                      h.rms
                    )}</span>`
                  : ""
              }
              <span class="sa-user-info-item">🌐 ${escapeHTML(
                h.circle_name
              )} (${escapeHTML(h.circle_code)})</span>
              ${
                h.pin
                  ? `<span class="sa-user-info-item">📍 ${escapeHTML(
                      String(h.pin)
                    )}</span>`
                  : ""
              }
            </div>
                <div class="sa-user-state-pills">
                  <span class="sa-meta-tag">${hubAreas.length} ${
        hubAreas.length === 1 ? "Area" : "Areas"
      }</span>
                  <span class="sa-meta-tag is-verified">${
                    hubDistricts.length
                  } Dist</span>
                </div>
              </div>
            </div>
          </div>

          <div class="sa-user-drawer">
            ${
              parentHub
                ? `<div class="sa-drawer-details">
                     <div class="sa-drawer-detail-row">
                       <span class="sa-drawer-detail-label">Non-TD Parent (T1)</span>
                       <span class="sa-drawer-detail-val">${escapeHTML(
                         parentHub.name
                       )} [${escapeHTML(parentHub.code)}]</span>
                     </div>
                   </div>`
                : ""
            }
            <div class="sa-hub-areas-wrap">${areasHtml}</div>
            <div class="sa-action-grid">
              <button
                type="button"
                class="dm-btn dm-btn-primary-soft dm-btn-sm"
                onclick="saOpenAreaFormModal(${hid}, null)"
              >➕ Add Area</button>
              <button
                type="button"
                class="dm-btn dm-btn-secondary dm-btn-sm"
                onclick="saOpenHubFormModal(${hid})"
              >✏️ Edit Hub</button>
            </div>
          </div>
        </div>`;
    })
    .join("");
}

function saOpenHubFormModal(hubId = null, prefillRmsName = null) {
  const hubs = Array.isArray(hubRoutingBundle?.hubs)
    ? hubRoutingBundle.hubs
    : [];
  const existing = hubId
    ? hubs.find((h) => Number(h.id) === Number(hubId))
    : null;
  const isEdit = Boolean(existing);
  const prefillRms =
    !isEdit && prefillRmsName ? String(prefillRmsName).trim() : "";
  const rmsSeedHub = prefillRms
    ? hubs.find(
        (h) =>
          String(h.rms || "")
            .trim()
            .toLowerCase() === prefillRms.toLowerCase()
      )
    : null;

  const existingRmsNames = Array.from(
    new Set(hubs.map((h) => String(h.rms || "").trim()).filter(Boolean))
  ).sort((a, b) => a.localeCompare(b));
  const rmsDatalistOpts = existingRmsNames
    .map((r) => `<option value="${escapeHTML(r)}"></option>`)
    .join("");

  const t1Hubs = hubs.filter(
    (h) =>
      h.tier === "T1" && (!existing || Number(h.id) !== Number(existing.id))
  );
  const parentOpts =
    `<option value="">None (Direct / T1)</option>` +
    t1Hubs
      .map(
        (h) =>
          `<option value="${h.id}" ${
            Number(existing?.parent_t1_id) === Number(h.id) ? "selected" : ""
          }>${escapeHTML(h.name)} [${escapeHTML(h.code)}] (${escapeHTML(
            h.stream
          )})</option>`
      )
      .join("");

  const bodyHtml = `
    <div class="sa-hub-form-grid">
      <div class="input-group">
        <label for="sa-hf-code">3-Letter Code *</label>
        <input type="text" id="sa-hf-code" maxlength="6" value="${escapeHTML(
          existing?.code || ""
        )}" placeholder="e.g. VNS" style="text-transform:uppercase;" autocomplete="off" />
      </div>
      <div class="input-group">
        <label for="sa-hf-pin">Hub PIN</label>
        <input type="tel" inputmode="numeric" id="sa-hf-pin" maxlength="6" value="${escapeHTML(
          existing?.pin
            ? String(existing.pin)
            : rmsSeedHub?.pin
            ? String(rmsSeedHub.pin)
            : ""
        )}" placeholder="e.g. 221001" autocomplete="off" />
      </div>
    </div>
    <div class="input-group" style="margin-bottom:8px;">
      <label for="sa-hf-name">Hub Name *</label>
      <input type="text" id="sa-hf-name" value="${escapeHTML(
        existing?.name || ""
      )}" placeholder="e.g. Varanasi NSH or Varanasi PH" autocomplete="off" />
    </div>
    <div class="input-group" style="margin-bottom:8px;">
      <label for="sa-hf-rms">RMS Office (Groups NSH / ICH / PH)</label>
      <input type="text" id="sa-hf-rms" list="sa-hf-rms-list" value="${escapeHTML(
        existing?.rms || prefillRms || ""
      )}" placeholder="e.g. Varanasi RMS" autocomplete="off" />
      <datalist id="sa-hf-rms-list">${rmsDatalistOpts}</datalist>
    </div>
    <div class="sa-hub-form-grid">
      <div class="input-group">
        <label for="sa-hf-stream">Stream</label>
        <select id="sa-hf-stream">
          <option value="MAIL" ${
            (existing?.stream || "MAIL") === "MAIL" ? "selected" : ""
          }>✉️ Mail</option>
          <option value="PARCEL" ${
            existing?.stream === "PARCEL" ? "selected" : ""
          }>📦 Parcel</option>
        </select>
      </div>
      <div class="input-group">
        <label for="sa-hf-tier">Tier</label>
        <select id="sa-hf-tier">
          <option value="T1" ${
            existing?.tier === "T1" ? "selected" : ""
          }>T1 (National / Direct)</option>
          <option value="T2" ${
            (existing?.tier || "T2") === "T2" ? "selected" : ""
          }>T2 (Intra-Circle)</option>
        </select>
      </div>
    </div>
    <div class="sa-hub-form-grid">
      <div class="input-group">
        <label for="sa-hf-type">Hub Type</label>
        <select id="sa-hf-type">
          ${[
            ["NSH", "NSH (Mail T1)"],
            ["ICH", "ICH (Mail T2)"],
            ["L1_PH", "L1_PH (Parcel T1)"],
            ["L2_PH", "L2_PH (Parcel T2)"],
          ]
            .map(
              ([val, lbl]) =>
                `<option value="${val}" ${
                  (existing?.type || "ICH") === val ? "selected" : ""
                }>${lbl}</option>`
            )
            .join("")}
        </select>
      </div>
      <div class="input-group">
        <label for="sa-hf-ccode">Circle Code *</label>
        <input type="text" id="sa-hf-ccode" maxlength="6" value="${escapeHTML(
          existing?.circle_code || "UP"
        )}" placeholder="UP, BR, MH..." style="text-transform:uppercase;" />
      </div>
    </div>
    <div class="input-group" style="margin-bottom:8px;">
      <label for="sa-hf-cname">Circle Name *</label>
      <input type="text" id="sa-hf-cname" value="${escapeHTML(
        existing?.circle_name || "Uttar Pradesh"
      )}" placeholder="e.g. Uttar Pradesh" />
    </div>
    <div class="input-group" style="margin-bottom:0;">
      <label for="sa-hf-parent">Non-TD Parent Hub (For T2 hubs)</label>
      <select id="sa-hf-parent">${parentOpts}</select>
    </div>`;

  let formEl = null;
  showCustomConfirm(
    isEdit ? `Edit ${existing.name}` : "Add Sorting Hub",
    isEdit
      ? "Update hub details, RMS group, tier, or Non-TD parent."
      : "Creates hub, Area 1, and RMS Sign-Up office automatically.",
    isEdit ? "Save Hub" : "Create Hub",
    async () => {
      if (!formEl) return;
      if (!(await ensureOnline("Connect to internet to save hub."))) return;

      const code = (formEl.querySelector("#sa-hf-code")?.value || "")
        .trim()
        .toUpperCase();
      const name = (formEl.querySelector("#sa-hf-name")?.value || "").trim();
      const rms = (formEl.querySelector("#sa-hf-rms")?.value || "").trim();
      const stream = formEl.querySelector("#sa-hf-stream")?.value || "MAIL";
      const tier = formEl.querySelector("#sa-hf-tier")?.value || "T2";
      const type = formEl.querySelector("#sa-hf-type")?.value || "ICH";
      const ccode = (formEl.querySelector("#sa-hf-ccode")?.value || "")
        .trim()
        .toUpperCase();
      const cname = (formEl.querySelector("#sa-hf-cname")?.value || "").trim();
      const parentRaw = formEl.querySelector("#sa-hf-parent")?.value || "";
      const pinRaw = (formEl.querySelector("#sa-hf-pin")?.value || "").trim();

      if (!code || !name || !ccode || !cname) {
        return showToast("⚠️ Fill Code, Name, and Circle fields.", "warning");
      }

      try {
        await ensureSupabaseReady();
        const { data, error } = await supabaseClient.rpc(
          "superadmin_upsert_sorting_hub",
          {
            p_id: existing ? Number(existing.id) : null,
            p_hub_code: code,
            p_hub_name: name,
            p_hub_stream: stream,
            p_hub_tier: tier,
            p_hub_type: type,
            p_circle_name: cname,
            p_circle_code: ccode,
            p_state_name: existing?.state_name || cname,
            p_parent_t1_hub_id:
              tier === "T2" && parentRaw ? Number(parentRaw) : null,
            p_pincode: /^\d{6}$/.test(pinRaw) ? Number(pinRaw) : null,
            p_aliases: existing?.aliases || [],
            p_is_active: true,
            p_rms_name: rms || null,
          }
        );
        if (error) throw error;
        if (data?.hub_id) saState.expandedHubId = Number(data.hub_id);
        applyFreshHubRoutingBundle(data?.bundle);
        showToast(
          isEdit ? `✅ Updated ${name}!` : `✅ Created ${name} [${code}]!`,
          "success"
        );
      } catch (err) {
        showToast("❌ " + err.message, "error");
      }
    },
    {
      tone: "primary",
      bodyHtml,
      onReady: ({ bodyEl }) => {
        formEl = bodyEl;
        const streamSel = bodyEl?.querySelector("#sa-hf-stream");
        const tierSel = bodyEl?.querySelector("#sa-hf-tier");
        const typeSel = bodyEl?.querySelector("#sa-hf-type");
        const parentSel = bodyEl?.querySelector("#sa-hf-parent");

        const syncTypeFromStreamTier = () => {
          const st = streamSel?.value || "MAIL";
          const ti = tierSel?.value || "T2";
          const expected =
            st === "PARCEL"
              ? ti === "T1"
                ? "L1_PH"
                : "L2_PH"
              : ti === "T1"
              ? "NSH"
              : "ICH";
          if (typeSel) typeSel.value = expected;
          if (parentSel) parentSel.disabled = ti === "T1";
        };

        const syncStreamTierFromType = () => {
          const tp = typeSel?.value || "ICH";
          if (streamSel) {
            streamSel.value =
              tp === "L1_PH" || tp === "L2_PH" ? "PARCEL" : "MAIL";
          }
          if (tierSel) {
            tierSel.value = tp === "NSH" || tp === "L1_PH" ? "T1" : "T2";
          }
          if (parentSel) {
            parentSel.disabled = (tierSel?.value || "T2") === "T1";
          }
        };

        streamSel?.addEventListener("change", syncTypeFromStreamTier);
        tierSel?.addEventListener("change", syncTypeFromStreamTier);
        typeSel?.addEventListener("change", syncStreamTierFromType);
        syncTypeFromStreamTier();
      },
    }
  );
}

function saOpenAreaFormModal(hubId, areaId = null) {
  const areas = Array.isArray(hubRoutingBundle?.areas)
    ? hubRoutingBundle.areas
    : [];
  const existing = areaId
    ? areas.find((a) => Number(a.id) === Number(areaId))
    : null;
  const isEdit = Boolean(existing);

  const bodyHtml = `
    <div class="input-group" style="margin-bottom:8px;">
      <label for="sa-af-name">Area Name *</label>
      <input type="text" id="sa-af-name" value="${escapeHTML(
        existing?.name || ""
      )}" placeholder="e.g. Area 1 (Ghazipur)" autocomplete="off" />
    </div>
    <div class="sa-hub-form-grid">
      <div class="input-group">
        <label for="sa-af-label">Short Pill Label</label>
        <input type="text" id="sa-af-label" maxlength="24" value="${escapeHTML(
          existing?.label || ""
        )}" placeholder="e.g. A1 · Ghazipur" autocomplete="off" />
      </div>
      <div class="input-group">
        <label for="sa-af-type">Area Type</label>
        <select id="sa-af-type">
          <option value="LOCAL" ${
            (existing?.type || "LOCAL") === "LOCAL" ? "selected" : ""
          }>LOCAL (Sorting)</option>
          <option value="FORWARDING" ${
            existing?.type === "FORWARDING" ? "selected" : ""
          }>FORWARDING</option>
        </select>
      </div>
    </div>`;

  let formEl = null;
  showCustomConfirm(
    isEdit ? `Edit ${existing.label}` : "Add Sorting Area",
    "Configure the area pill shown in Search for this hub.",
    isEdit ? "Save Area" : "Create Area",
    async () => {
      if (!formEl) return;
      if (!(await ensureOnline("Connect to internet to save area."))) return;
      const name = (formEl.querySelector("#sa-af-name")?.value || "").trim();
      const label = (formEl.querySelector("#sa-af-label")?.value || "").trim();
      const type = formEl.querySelector("#sa-af-type")?.value || "LOCAL";
      if (!name) return showToast("⚠️ Area name is required.", "warning");

      try {
        await ensureSupabaseReady();
        const { data, error } = await supabaseClient.rpc(
          "superadmin_upsert_sorting_area",
          {
            p_id: existing ? Number(existing.id) : null,
            p_hub_id: Number(hubId),
            p_area_no: existing ? Number(existing.no) : null,
            p_area_name: name,
            p_short_label: label || name,
            p_area_type: type,
            p_is_active: true,
          }
        );
        if (error) throw error;
        applyFreshHubRoutingBundle(data?.bundle);
        showToast(
          isEdit ? "✅ Sorting Area updated!" : "✅ Sorting Area added!",
          "success"
        );
      } catch (err) {
        showToast("❌ " + err.message, "error");
      }
    },
    {
      tone: "primary",
      bodyHtml,
      onReady: ({ bodyEl }) => {
        formEl = bodyEl;
      },
    }
  );
}

async function saOpenAssignDistrictModal(areaId) {
  if (typeof ensureIndiaMetaLoaded === "function") {
    await ensureIndiaMetaLoaded(false);
  }
  const districts = Array.isArray(indiaMetaCache?.districts)
    ? indiaMetaCache.districts
    : [];
  if (districts.length === 0) {
    return showToast("⚠️ India district metadata not loaded yet.", "warning");
  }

  const area = (hubRoutingBundle?.areas || []).find(
    (a) => Number(a.id) === Number(areaId)
  );
  const states = Array.from(
    new Set(districts.map((d) => d.sn).filter(Boolean))
  ).sort((a, b) => a.localeCompare(b));

  const bodyHtml = `
    <div class="input-group" style="margin-bottom:8px;">
      <label for="sa-ad-state">State / UT</label>
      <select id="sa-ad-state">
        <option value="">Select State / UT</option>
        ${states
          .map(
            (s) => `<option value="${escapeHTML(s)}">${escapeHTML(s)}</option>`
          )
          .join("")}
      </select>
    </div>
    <div class="input-group" style="margin-bottom:0;">
      <label for="sa-ad-dist">District</label>
      <select id="sa-ad-dist" disabled>
        <option value="">Select State first</option>
      </select>
    </div>`;

  let pickedDc = null;
  showCustomConfirm(
    `Assign District → ${area?.label || "Area"}`,
    "Moves the district into this Sorting Area (updates all staff on next sync).",
    "Assign District",
    async () => {
      if (!pickedDc) {
        return showToast("⚠️ Please select a district.", "warning");
      }
      if (!(await ensureOnline("Connect to internet to assign district."))) {
        return;
      }
      try {
        await ensureSupabaseReady();
        const { data, error } = await supabaseClient.rpc(
          "superadmin_assign_district_to_area",
          {
            p_district_code: Number(pickedDc),
            p_sorting_area_id: Number(areaId),
          }
        );
        if (error) throw error;
        applyFreshHubRoutingBundle(data);
        showToast(`✅ Assigned ${getSaDistrictLabel(pickedDc)}!`, "success");
      } catch (err) {
        showToast("❌ " + err.message, "error");
      }
    },
    {
      tone: "primary",
      bodyHtml,
      onReady: ({ bodyEl }) => {
        const stSel = bodyEl?.querySelector("#sa-ad-state");
        const dSel = bodyEl?.querySelector("#sa-ad-dist");
        stSel?.addEventListener("change", () => {
          pickedDc = null;
          const st = stSel.value;
          if (!st || !dSel) {
            if (dSel) {
              dSel.innerHTML = `<option value="">Select State first</option>`;
              dSel.disabled = true;
            }
            return;
          }
          const list = districts
            .filter((d) => d.sn === st)
            .sort((a, b) => a.dn.localeCompare(b.dn));
          dSel.innerHTML =
            `<option value="">Select District (${list.length})</option>` +
            list
              .map(
                (d) =>
                  `<option value="${d.dc}">${escapeHTML(d.dn)} (${
                    d.do
                  } SO/HO)</option>`
              )
              .join("");
          dSel.disabled = false;
        });
        dSel?.addEventListener("change", () => {
          pickedDc = Number(dSel.value) || null;
        });
      },
    }
  );
}

function saOpenDistrictActionModal(dc, hubStream, currentAreaId) {
  const distName = getSaDistrictLabel(dc);
  const dm = hubRoutingBundle?.district_modes?.[String(dc)] || {
    mode: "MERGE",
    v: 1,
  };
  const isSupaOnly = dm.mode === "SUPABASE_ONLY";
  const nextMode = isSupaOnly ? "MERGE" : "SUPABASE_ONLY";

  const streamHubIds = new Set(
    (hubRoutingBundle?.hubs || [])
      .filter((h) => h.stream === hubStream)
      .map((h) => Number(h.id))
  );
  const hubById = new Map(
    (hubRoutingBundle?.hubs || []).map((h) => [Number(h.id), h])
  );
  const areaOpts = (hubRoutingBundle?.areas || [])
    .filter((a) => streamHubIds.has(Number(a.hub_id)))
    .map((a) => {
      const h = hubById.get(Number(a.hub_id));
      return `<option value="${a.id}" ${
        Number(a.id) === Number(currentAreaId) ? "selected" : ""
      }>${escapeHTML(h?.code || "")} • ${escapeHTML(a.label)} (${escapeHTML(
        a.name
      )})</option>`;
    })
    .join("");

  const bodyHtml = `
    <div class="confirm-hero-box">
      <div class="confirm-hero-office">📍 ${escapeHTML(distName)} (#${dc})</div>
      <div class="confirm-hero-meta">
        <span>Mode: <b>${escapeHTML(dm.mode)}</b> • Pack v${Number(
    dm.v || 1
  )}</span>
      </div>
    </div>
    <div class="input-group" style="margin-bottom:10px;">
      <label for="sa-da-area">Remap to Sorting Area (${escapeHTML(
        hubStream
      )})</label>
      <select id="sa-da-area">${areaOpts}</select>
    </div>
    <div class="sa-action-grid">
      <button type="button" id="sa-da-mode-btn" class="dm-btn dm-btn-secondary dm-btn-sm">
        🔄 Switch to ${nextMode}
      </button>
      <button type="button" id="sa-da-unassign-btn" class="dm-btn dm-btn-danger-soft dm-btn-sm">
        🗑️ Remove from Hub
      </button>
    </div>`;

  let nextAreaId = Number(currentAreaId);
  showCustomConfirm(
    `Manage ${distName}`,
    "Remap to another Sorting Area, switch pack mode, or unassign.",
    "Save Remap",
    async () => {
      if (Number(nextAreaId) === Number(currentAreaId)) {
        return showToast("No area change made.", "info");
      }
      if (!(await ensureOnline("Connect to internet to remap district.")))
        return;
      try {
        await ensureSupabaseReady();
        const { data, error } = await supabaseClient.rpc(
          "superadmin_assign_district_to_area",
          {
            p_district_code: Number(dc),
            p_sorting_area_id: Number(nextAreaId),
          }
        );
        if (error) throw error;
        applyFreshHubRoutingBundle(data);
        showToast(`✅ Remapped ${distName}!`, "success");
      } catch (err) {
        showToast("❌ " + err.message, "error");
      }
    },
    {
      tone: "primary",
      bodyHtml,
      onReady: ({ bodyEl }) => {
        const sel = bodyEl?.querySelector("#sa-da-area");
        sel?.addEventListener("change", () => {
          nextAreaId = Number(sel.value) || Number(currentAreaId);
        });
        bodyEl
          ?.querySelector("#sa-da-mode-btn")
          ?.addEventListener("click", async () => {
            if (!(await ensureOnline("Connect to internet to update mode.")))
              return;
            try {
              await ensureSupabaseReady();
              const { data, error } = await supabaseClient.rpc(
                "superadmin_set_district_pack_mode",
                {
                  p_district_code: Number(dc),
                  p_base_pack_mode: nextMode,
                  p_bump_pack_version: false,
                }
              );
              if (error) throw error;
              document
                .getElementById("custom-confirm-overlay")
                ?.classList.remove("show");
              applyFreshHubRoutingBundle(data?.bundle);
              showToast(`✅ ${distName} set to ${nextMode}!`, "success");
            } catch (err) {
              showToast("❌ " + err.message, "error");
            }
          });
        bodyEl
          ?.querySelector("#sa-da-unassign-btn")
          ?.addEventListener("click", async () => {
            if (
              !(await ensureOnline("Connect to internet to remove district."))
            )
              return;
            try {
              await ensureSupabaseReady();
              const { data, error } = await supabaseClient.rpc(
                "superadmin_unassign_district",
                {
                  p_district_code: Number(dc),
                  p_hub_stream: hubStream,
                }
              );
              if (error) throw error;
              document
                .getElementById("custom-confirm-overlay")
                ?.classList.remove("show");
              applyFreshHubRoutingBundle(data);
              showToast(`🗑️ Removed ${distName} from ${hubStream}.`, "success");
            } catch (err) {
              showToast("❌ " + err.message, "error");
            }
          });
      },
    }
  );
}

async function saOpenUserCocoonModal(userId, userName) {
  if (
    !hubRoutingBundle?.hubs?.length &&
    typeof fetchHubRoutingBundleBackground === "function"
  ) {
    await fetchHubRoutingBundleBackground();
  }
  const userObj = saState.users.find((u) => String(u.id) === String(userId));
  const hubs = [...(hubRoutingBundle?.hubs || [])].sort(
    (a, b) =>
      String(a.rms || a.name || "").localeCompare(
        String(b.rms || b.name || "")
      ) ||
      (a.stream === "MAIL" ? 0 : 1) - (b.stream === "MAIL" ? 0 : 1) ||
      String(a.name || "").localeCompare(String(b.name || ""))
  );

  const hubOpts =
    `<option value="">— No Hub Assigned —</option>` +
    hubs
      .map((h) => {
        const icon = h.stream === "PARCEL" ? "📦" : "✉️";
        const rmsTag = h.rms ? ` • ${h.rms}` : "";
        return `<option value="${h.id}" ${
          Number(userObj?.sorting_hub_id) === Number(h.id) ? "selected" : ""
        }>${icon} ${escapeHTML(h.name)} [${escapeHTML(h.code)}]${escapeHTML(
          rmsTag
        )}</option>`;
      })
      .join("");

  const bodyHtml = `
    <div class="confirm-hero-box">
      <div class="confirm-hero-office">👤 ${escapeHTML(
        userName || "User"
      )}</div>
      <div class="confirm-hero-meta">
        <span>Current: <b>${escapeHTML(
          userObj?.hub_name
            ? `${userObj.hub_name} [${userObj.hub_code}]`
            : "Unassigned"
        )}</b></span>
      </div>
    </div>
    <div class="input-group" style="margin-bottom:10px;">
      <label for="sa-uc-hub">Assigned Sorting Hub (Cocoon)</label>
      <select id="sa-uc-hub">${hubOpts}</select>
    </div>
    ${
      userObj?.is_admin
        ? `<div class="dm-toggle-row" style="margin-bottom:0;">
             <div>
               <strong class="sa-row-title">Sync Hub Admin Scope</strong>
               <span class="sa-row-sub">Also move this Admin's write authority to the new hub</span>
             </div>
             <label class="dm-toggle-switch">
               <input type="checkbox" id="sa-uc-sync-admin" checked />
               <span class="dm-toggle-slider"></span>
             </label>
           </div>`
        : ""
    }`;

  let formEl = null;
  showCustomConfirm(
    "Assign User Hub / Cocoon",
    "Moves this user's local database cocoon to the selected Sorting Hub.",
    "Save Hub",
    async () => {
      if (!formEl) return;
      if (!(await ensureOnline("Connect to internet to update user hub."))) {
        return;
      }
      const hubRaw = formEl.querySelector("#sa-uc-hub")?.value || "";
      const syncAdmin =
        formEl.querySelector("#sa-uc-sync-admin")?.checked !== false;

      try {
        await ensureSupabaseReady();
        const { error } = await supabaseClient.rpc(
          "superadmin_set_user_cocoon",
          {
            p_target_user_id: userId,
            p_sorting_hub_id: hubRaw ? Number(hubRaw) : null,
            p_home_district_code: null,
            p_sync_admin_hub: syncAdmin,
          }
        );
        if (error) throw error;
        showToast(`✅ Updated Hub / Cocoon for ${userName}!`, "success");
        await loadSuperadminUsers(true);
      } catch (err) {
        showToast("❌ " + err.message, "error");
      }
    },
    {
      tone: "primary",
      bodyHtml,
      onReady: ({ bodyEl }) => {
        formEl = bodyEl;
      },
    }
  );
}
