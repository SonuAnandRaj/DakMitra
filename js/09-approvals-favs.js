// =========================================================
// 09-APPROVALS-FAVS.JS — Favorites & Community Approvals
// =========================================================

// --- SAVED FAVORITES ---
function toggleFavorite(id, address, office, pin, btnElement) {
  let favorites = getSafeStorage(FAV_KEY);
  const existingIndex = favorites.findIndex((f) => String(f.id) === String(id));
  const isFavNow = existingIndex === -1;

  if (typeof dmFeedback === "function") {
    dmFeedback(isFavNow ? "pop" : "tap");
  }
  if (existingIndex > -1) {
    favorites.splice(existingIndex, 1);
    showToast("Removed from favorites");
  } else {
    favorites.push({ id, address, office, pin });
    showToast("⭐ Added to favorites");
  }

  localStorage.setItem(FAV_KEY, JSON.stringify(favorites));
  if (document.getElementById("view-favorites")?.classList.contains("active")) {
    renderFavorites();
  } else {
    window.markViewDirty?.("favorites");
  }

  if (btnElement) {
    btnElement.innerHTML = isFavNow
      ? `${ICON_STAR_FILLED} Saved`
      : `${ICON_STAR_OUTLINE} Save`;

    if (btnElement.classList.contains("pill-btn-fav")) {
      btnElement.classList.toggle("is-active", isFavNow);
    } else {
      btnElement.classList.toggle("fav-saved-btn", isFavNow);
    }
  }

  if (typeof closeAllDirectoryActionTrays === "function") {
    closeAllDirectoryActionTrays();
  }

  if (typeof searchFavOnly !== "undefined" && searchFavOnly) {
    if (typeof refreshSearchInPlace === "function") {
      refreshSearchInPlace(true);
    }
  } else {
    if (typeof updateSearchUniversalFilterUI === "function") {
      updateSearchUniversalFilterUI();
    }
    if (
      !btnElement &&
      document.getElementById("view-search")?.classList.contains("active") &&
      typeof renderResults === "function"
    ) {
      renderResults(false, true);
    }
  }
}

let lastFavoritesRenderSig = "";

function renderFavorites() {
  const favorites = getSafeStorage(FAV_KEY);
  const displayArea = document.getElementById("favorites-display-area");
  if (!displayArea) return;

  const liveById = new Map(
    (cachedPostOffices || []).map((r) => [String(r.id), r])
  );
  const sig = favorites
    .map((f) => {
      const live = liveById.get(String(f.id));
      const prio = live ? Number(live.priority ?? 0) : "none";
      const hasCustomMap =
        typeof hasCustomPoMapLink === "function" && hasCustomPoMapLink(f.id)
          ? 1
          : 0;
      return `${f.id}|${f.address}|${f.office}|${f.pin}|${prio}|${hasCustomMap}`;
    })
    .join(";");

  if (
    sig === lastFavoritesRenderSig &&
    displayArea.querySelector(".list-container")
  ) {
    return;
  }
  const prevScroll = displayArea.scrollTop;
  lastFavoritesRenderSig = sig;

  if (favorites.length === 0) {
    displayArea.innerHTML = `
        <ul class="list-container">
          <li class="list-empty">
            <svg class="empty-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
              <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"></path>
            </svg>
            <span>No favorites saved yet.</span>
          </li>
        </ul>`;
    return;
  }

  let html = `<ul class="list-container" style="margin:0; list-style:none;">`;
  favorites.forEach((row) => {
    const liveRec = liveById.get(String(row.id));
    const statusBadgeHtml = liveRec
      ? isUnverifiedRecord(liveRec)
        ? `<span class="unverified-pill" title="Bulk uploaded — not yet verified">Unverified</span>`
        : getVerifiedBadgeHTML(false, liveRec)
      : "";
    const hasCustomMap =
      typeof hasCustomPoMapLink === "function" && hasCustomPoMapLink(row.id);

    html += `
        <li class="list-item"
            onclick="openDirectoryChipActions(this)"
            data-record-id="${escapeHTML(row.id)}"
            data-address="${escapeHTML(row.address)}"
            data-office="${escapeHTML(row.office)}"
            data-pin="${escapeHTML(row.pin || "")}"
            style="display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 12px;">
          <div style="flex: 1 1 200px;">
            <div class="office-title">${escapeHTML(
              row.address
            )}${statusBadgeHtml}</div>
            <div class="sub-office">
              <span class="badge badge-primary" style="cursor: pointer; transition: 0.2s;" ondblclick="event.stopPropagation(); goToDirectoryOffice('${escapeForOnclick(
                row.office
              )}')" title="Double-tap to open in Directory">${
      DM_ICONS.office
    }${escapeHTML(row.office)}</span>
    <span class="badge pin-map-badge${
      hasCustomMap ? " has-custom-map" : ""
    }" style="cursor: pointer; transition: 0.2s;" ondblclick="event.stopPropagation(); openRecordGoogleMaps('${escapeForOnclick(
      row.id
    )}', '${escapeForOnclick(row.pin || "")}')" title="${
      hasCustomMap
        ? "Custom map pin saved — double-tap to open in Google Maps"
        : "Double-tap to open PIN in Google Maps"
    }">${DM_ICONS.pin}${escapeHTML(row.pin) || "N/A"}</span>
            </div>
          </div>
          <div style="display: flex; justify-content: flex-end;">
            <button type="button" onclick="event.stopPropagation(); if (typeof closeAllDirectoryActionTrays === 'function') closeAllDirectoryActionTrays(); toggleFavorite('${escapeForOnclick(
              row.id
            )}', '${escapeForOnclick(row.address)}', '${escapeForOnclick(
      row.office
    )}', '${escapeForOnclick(
      row.pin
    )}', null)" class="toolbar-btn fav-saved-btn">
              ${ICON_STAR_FILLED} Saved
            </button>
          </div>
        </li>`;
  });
  html += `</ul>`;
  displayArea.innerHTML = html;
  displayArea.scrollTop = prevScroll;
}

// --- APPROVALS WORKFLOW (FULL SEARCH, PHONETIC & FILTER SUITE) ---
const APPROVALS_ACTION_TYPES = ["ADD", "EDIT", "DELETE"];

const approvalsFilters = {
  search: "",
  actionTypes: new Set(), // empty = ALL; subset of ADD / EDIT / DELETE
  userId: null,
  userName: "",
  userEmpId: "",
  userRole: "requested", // 'requested' | 'reviewed' | 'voted' | 'any'
  datePreset: "any", // 'any' | 'today' | 'yesterday' | '7d' | 'month' | 'specific' | 'range'
  dateSingle: "",
  dateFrom: "",
  dateTo: "",
  office: "",
  pin: "",
  pendingScope: "all", // 'all' | 'needs_my_vote' | 'my_requests' | 'i_voted'
  voteProgress: "all", // 'all' | 'zero' | 'near_approval'
  resolvedStatus: "all", // 'all' | 'APPROVED' | 'REJECTED'
  approvalSource: "all", // 'all' | 'admin_approved' | 'admin_direct' | 'community'
  resolvedOnlyMine: false,
  sort: "newest", // 'newest' | 'oldest' | 'most_votes'
};

let approvalsPage = 0;
let approvalsHasMore = true;
let approvalsTotalCount = 0;
let approvalsRequestSeq = 0;
let approvalsSearchDebounce = null;
let approvalsPinDebounce = null;
let approvalsRealtimeTimer = null;
let approvalsRealtimePending = false;
let approvalsUsersLoadingPromise = null;
let approvalsSkipNextViewSwitchLoad = false;
let approvalsDateUiMode = null; // null | "specific" | "range"

function hasActiveApprovalFilters(tab = currentApprovalTab) {
  if (approvalsFilters.search.trim().length > 0) return true;
  if (approvalsFilters.actionTypes.size > 0) return true;
  if (approvalsFilters.userId) return true;
  if (approvalsFilters.datePreset !== "any") return true;
  if (approvalsFilters.office.trim().length > 0) return true;
  if (approvalsFilters.pin.trim().length > 0) return true;
  if (approvalsFilters.sort !== "newest") return true;

  if (tab === "pending") {
    if (approvalsFilters.pendingScope !== "all") return true;
    if (approvalsFilters.voteProgress !== "all") return true;
  } else {
    if (approvalsFilters.resolvedStatus !== "all") return true;
    if (approvalsFilters.approvalSource !== "all") return true;
    if (approvalsFilters.resolvedOnlyMine) return true;
  }
  return false;
}

function getAdvancedApprovalFilterCount(tab = currentApprovalTab) {
  let count = 0;
  if (approvalsFilters.userId) count++;
  if (approvalsFilters.datePreset !== "any") count++;
  if (approvalsFilters.office.trim().length > 0) count++;
  if (approvalsFilters.pin.trim().length > 0) count++;
  if (approvalsFilters.sort !== "newest") count++;
  if (tab === "pending" && approvalsFilters.voteProgress !== "all") count++;
  if (tab === "resolved" && approvalsFilters.approvalSource !== "all") count++;
  return count;
}

function parseLocalDateISO(dateStr, addDays = 0) {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null;
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(y, m - 1, d + addDays, 0, 0, 0, 0).toISOString();
}

function computeApprovalsDateBounds() {
  const preset = approvalsFilters.datePreset;
  if (preset === "any") return { from: null, to: null };

  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth();
  const d = now.getDate();

  if (preset === "today") {
    return {
      from: new Date(y, m, d, 0, 0, 0, 0).toISOString(),
      to: new Date(y, m, d + 1, 0, 0, 0, 0).toISOString(),
    };
  }
  if (preset === "yesterday") {
    return {
      from: new Date(y, m, d - 1, 0, 0, 0, 0).toISOString(),
      to: new Date(y, m, d, 0, 0, 0, 0).toISOString(),
    };
  }
  if (preset === "7d") {
    return {
      from: new Date(y, m, d - 6, 0, 0, 0, 0).toISOString(),
      to: new Date(y, m, d + 1, 0, 0, 0, 0).toISOString(),
    };
  }
  if (preset === "month") {
    return {
      from: new Date(y, m, 1, 0, 0, 0, 0).toISOString(),
      to: new Date(y, m, d + 1, 0, 0, 0, 0).toISOString(),
    };
  }
  if (preset === "specific") {
    if (!approvalsFilters.dateSingle) return { from: null, to: null };
    return {
      from: parseLocalDateISO(approvalsFilters.dateSingle, 0),
      to: parseLocalDateISO(approvalsFilters.dateSingle, 1),
    };
  }
  if (preset === "range") {
    let fromStr = approvalsFilters.dateFrom;
    let toStr = approvalsFilters.dateTo;
    if (fromStr && toStr && fromStr > toStr) {
      [fromStr, toStr] = [toStr, fromStr];
    }
    return {
      from: parseLocalDateISO(fromStr, 0),
      to: parseLocalDateISO(toStr, 1),
    };
  }
  return { from: null, to: null };
}

function highlightApprovalText(text, query) {
  const str = text === null || text === undefined ? "" : String(text);
  const q = String(query || "").trim();
  if (!str || q.length < 2) return escapeHTML(str);

  const lowerStr = str.toLowerCase();
  const lowerQ = q.toLowerCase();
  let out = "";
  let pos = 0;
  let idx = lowerStr.indexOf(lowerQ, pos);

  if (idx === -1) return escapeHTML(str);

  while (idx !== -1) {
    out += escapeHTML(str.slice(pos, idx));
    out += `<span class="highlight-text">${escapeHTML(
      str.slice(idx, idx + q.length)
    )}</span>`;
    pos = idx + q.length;
    idx = lowerStr.indexOf(lowerQ, pos);
  }
  out += escapeHTML(str.slice(pos));
  return out;
}

// --- FILTER CONTROLS & UI SYNC ---
function syncApprovalsFilterUI() {
  const isPending = currentApprovalTab === "pending";

  const pendingTabBtn = document.getElementById("tab-appr-pending");
  const resolvedTabBtn = document.getElementById("tab-appr-resolved");
  pendingTabBtn?.classList.toggle("active", isPending);
  pendingTabBtn?.setAttribute("aria-selected", isPending ? "true" : "false");
  resolvedTabBtn?.classList.toggle("active", !isPending);
  resolvedTabBtn?.setAttribute("aria-selected", !isPending ? "true" : "false");
  document
    .getElementById("appr-segmented-tabs")
    ?.classList.toggle("is-signup", !isPending);

  // Keep sort valid on Resolved tab
  if (!isPending && approvalsFilters.sort === "most_votes") {
    approvalsFilters.sort = "newest";
  }

  // Keep user role valid on Pending tab
  if (isPending && approvalsFilters.userRole === "reviewed") {
    approvalsFilters.userRole = "requested";
  }

  // Toggle tab-specific sections inside Filters drawer
  document
    .getElementById("appr-vote-progress-section")
    ?.classList.toggle("hidden", !isPending);
  document
    .getElementById("appr-approval-source-section")
    ?.classList.toggle("hidden", isPending);
  document
    .getElementById("appr-sort-votes-btn")
    ?.classList.toggle("hidden", !isPending);
  document
    .getElementById("appr-role-reviewed-btn")
    ?.classList.toggle("hidden", isPending);

  // Toggle tab-specific pinned quick chips
  document
    .getElementById("appr-chip-needs-vote")
    ?.classList.toggle("hidden", !isPending);
  document
    .getElementById("appr-chip-my-pending")
    ?.classList.toggle("hidden", !isPending);
  document
    .getElementById("appr-chip-i-voted")
    ?.classList.toggle("hidden", !isPending);

  document
    .getElementById("appr-chip-approved")
    ?.classList.toggle("hidden", isPending);
  document
    .getElementById("appr-chip-rejected")
    ?.classList.toggle("hidden", isPending);
  document
    .getElementById("appr-chip-reverted")
    ?.classList.toggle("hidden", isPending);
  document
    .getElementById("appr-chip-my-resolved")
    ?.classList.toggle("hidden", isPending);

  // Sync Change Type chips
  const isAllActions = approvalsFilters.actionTypes.size === 0;
  document
    .getElementById("appr-chip-all")
    ?.classList.toggle("active", isAllActions);
  APPROVALS_ACTION_TYPES.forEach((act) => {
    document
      .getElementById(`appr-chip-${act}`)
      ?.classList.toggle("active", approvalsFilters.actionTypes.has(act));
  });

  // Sync Pending contextual chips
  document
    .getElementById("appr-chip-needs-vote")
    ?.classList.toggle(
      "active",
      approvalsFilters.pendingScope === "needs_my_vote"
    );
  document
    .getElementById("appr-chip-my-pending")
    ?.classList.toggle(
      "active",
      approvalsFilters.pendingScope === "my_requests"
    );
  document
    .getElementById("appr-chip-i-voted")
    ?.classList.toggle("active", approvalsFilters.pendingScope === "i_voted");

  // Sync Resolved contextual chips
  document
    .getElementById("appr-chip-approved")
    ?.classList.toggle(
      "active",
      approvalsFilters.resolvedStatus === "APPROVED"
    );
  document
    .getElementById("appr-chip-rejected")
    ?.classList.toggle(
      "active",
      approvalsFilters.resolvedStatus === "REJECTED"
    );
  document
    .getElementById("appr-chip-reverted")
    ?.classList.toggle(
      "active",
      approvalsFilters.resolvedStatus === "REVERTED"
    );
  document
    .getElementById("appr-chip-my-resolved")
    ?.classList.toggle("active", approvalsFilters.resolvedOnlyMine);

  const myOfficeChip = document.getElementById("appr-chip-my-office");
  if (myOfficeChip) {
    const myOffName = getMyApprovalsOfficeName();
    myOfficeChip.classList.toggle("hidden", !myOffName);
    if (myOffName) {
      myOfficeChip.classList.toggle(
        "active",
        approvalsFilters.office.trim().toLowerCase() === myOffName.toLowerCase()
      );
      myOfficeChip.title = `Filter approvals for ${myOffName}`;
    }
  }

  // Sync User role row
  const roleRow = document.getElementById("appr-user-role-row");
  if (roleRow) {
    roleRow.classList.toggle("hidden", !approvalsFilters.userId);
    roleRow.querySelectorAll("[data-user-role]").forEach((btn) => {
      btn.classList.toggle(
        "active",
        btn.getAttribute("data-user-role") === approvalsFilters.userRole
      );
    });
  }

  // Sync Date presets & pickers
  const activeDatePresetUI = approvalsDateUiMode || approvalsFilters.datePreset;
  document.querySelectorAll("[data-date-preset]").forEach((btn) => {
    btn.classList.toggle(
      "active",
      btn.getAttribute("data-date-preset") === activeDatePresetUI
    );
  });
  document
    .getElementById("appr-specific-date-wrap")
    ?.classList.toggle("hidden", activeDatePresetUI !== "specific");
  document
    .getElementById("appr-range-date-wrap")
    ?.classList.toggle("hidden", activeDatePresetUI !== "range");

  // Sync Vote Progress, Approval Source & Sort pills
  document.querySelectorAll("[data-vote-progress]").forEach((btn) => {
    btn.classList.toggle(
      "active",
      btn.getAttribute("data-vote-progress") === approvalsFilters.voteProgress
    );
  });
  document.querySelectorAll("[data-approval-source]").forEach((btn) => {
    btn.classList.toggle(
      "active",
      btn.getAttribute("data-approval-source") ===
        approvalsFilters.approvalSource
    );
  });
  document.querySelectorAll("[data-appr-sort]").forEach((btn) => {
    btn.classList.toggle(
      "active",
      btn.getAttribute("data-appr-sort") === approvalsFilters.sort
    );
  });

  // Sync Filters toggle button badge & Search wrapper highlight
  const advCount = getAdvancedApprovalFilterCount();
  const toggleBtn = document.getElementById("approvals-filter-toggle-btn");
  const searchWrap = document.getElementById("approvals-search-wrapper");

  if (toggleBtn) {
    if (advCount > 0) {
      toggleBtn.classList.add("has-active-filters");
      toggleBtn.innerHTML = `<span class="filter-pulse-dot"></span>${DM_ICONS.sliders}<span>Filters</span><span class="filter-count-badge">${advCount}</span>`;
    } else {
      toggleBtn.classList.remove("has-active-filters");
      toggleBtn.innerHTML = `${DM_ICONS.sliders}<span>Filters</span>`;
    }
  }
  if (searchWrap) {
    searchWrap.classList.toggle("has-active-filters", advCount > 0);
  }

  renderApprovalsActiveFilterPills();
}

function renderApprovalsActiveFilterPills() {
  const bar = document.getElementById("approvals-active-filters-bar");
  if (!bar) return;

  const pills = [];

  if (approvalsFilters.userId) {
    const roleLabels = {
      requested: "By",
      reviewed: "Reviewed by",
      voted: "Voted by",
      any: "User",
    };
    const prefix = roleLabels[approvalsFilters.userRole] || "User";
    pills.push({
      key: "user",
      label: `👤 ${prefix}: ${approvalsFilters.userName}`,
    });
  }

  if (approvalsFilters.datePreset !== "any") {
    const dateLabels = {
      today: "Today",
      yesterday: "Yesterday",
      "7d": "Last 7 Days",
      month: "This Month",
      specific: approvalsFilters.dateSingle || "Specific Date",
      range:
        approvalsFilters.dateFrom || approvalsFilters.dateTo
          ? `${approvalsFilters.dateFrom || "..."} → ${
              approvalsFilters.dateTo || "..."
            }`
          : "Date Range",
    };
    pills.push({
      key: "date",
      label: `📅 ${dateLabels[approvalsFilters.datePreset]}`,
    });
  }

  if (approvalsFilters.office.trim()) {
    pills.push({
      key: "office",
      label: `🏢 ${approvalsFilters.office.trim()}`,
    });
  }

  if (approvalsFilters.pin.trim()) {
    pills.push({
      key: "pin",
      label: `📍 ${approvalsFilters.pin.trim()}`,
    });
  }

  if (
    currentApprovalTab === "pending" &&
    approvalsFilters.voteProgress !== "all"
  ) {
    pills.push({
      key: "voteProgress",
      label:
        approvalsFilters.voteProgress === "near_approval"
          ? "🔥 Near Approval (3–4)"
          : "🗳️ 0 Votes",
    });
  }

  if (
    currentApprovalTab === "resolved" &&
    approvalsFilters.approvalSource !== "all"
  ) {
    const srcLabels = {
      admin_approved: "🛡️ Admin Approved",
      admin_direct: "⚡ Admin Direct",
      community: "👥 Community",
    };
    pills.push({
      key: "approvalSource",
      label: srcLabels[approvalsFilters.approvalSource],
    });
  }

  if (approvalsFilters.sort !== "newest") {
    pills.push({
      key: "sort",
      label:
        approvalsFilters.sort === "oldest"
          ? "↕️ Oldest First"
          : "↕️ Most Votes",
    });
  }

  if (pills.length === 0) {
    bar.classList.add("hidden");
    bar.innerHTML = "";
    return;
  }

  let html = pills
    .map(
      (p) => `
      <span class="active-filter-pill">
        <span>${escapeHTML(p.label)}</span>
        <button type="button" onclick="removeSingleApprovalFilter('${
          p.key
        }')" title="Remove filter">✕</button>
      </span>`
    )
    .join("");

  if (pills.length > 1) {
    html += `<button type="button" class="clear-all-filters-pill" onclick="resetApprovalsFilters()">Clear all</button>`;
  }

  bar.innerHTML = html;
  bar.classList.remove("hidden");
}

function updateApprovalsSummaryStrip(totalCount) {
  const summaryEl = document.getElementById("approvals-filter-summary");
  const textEl = document.getElementById("approvals-filter-summary-text");
  if (!summaryEl || !textEl) return;

  if (!hasActiveApprovalFilters()) {
    summaryEl.classList.add("hidden");
    textEl.textContent = "";
    return;
  }

  const label = totalCount === 1 ? "request" : "requests";
  textEl.textContent = `Showing ${totalCount} matching ${label}`;
  summaryEl.classList.remove("hidden");
}

function toggleApprovalsFiltersPanel() {
  const panel = document.getElementById("approvals-filters-panel");
  if (!panel) return;
  const willOpen = panel.classList.contains("hidden");
  panel.classList.toggle("hidden");
  if (willOpen) {
    ensureApprovalsUsersLoaded();
    if (typeof ensureMembersContribStatsLoaded === "function") {
      ensureMembersContribStatsLoaded(false);
    }
    if (typeof ensureFeatureScript === "function") {
      ensureFeatureScript("js/08-records-upload.js");
    }
  } else {
    closeAllDropdowns();
  }
}

function handleApprovalsSearchInput(inputEl) {
  const val = inputEl ? inputEl.value : "";
  approvalsFilters.search = val;

  clearTimeout(approvalsSearchDebounce);
  if (val === "") {
    applyApprovalsFilters(true);
    return;
  }
  approvalsSearchDebounce = setTimeout(() => {
    applyApprovalsFilters(true);
  }, 280);
}

function getMyApprovalsOfficeName() {
  if (typeof getTrackedOfficeName === "function") {
    return getTrackedOfficeName();
  }
  const targetId = currentUserOfficeAdminId || currentUserOfficeId;
  if (!targetId || typeof getDeliveryOfficeById !== "function") return "";
  const rec = getDeliveryOfficeById(targetId);
  if (!rec || rec.is_home_hub) return "";
  return rec.office_name || "";
}

function toggleApprovalsMyOfficeChip() {
  const myOffName = getMyApprovalsOfficeName();
  if (!myOffName) return;
  if (navigator.vibrate) navigator.vibrate(18);
  if (
    approvalsFilters.office.trim().toLowerCase() === myOffName.toLowerCase()
  ) {
    clearApprovalsOfficeFilter();
  } else {
    selectApprovalsOffice(myOffName);
  }
}

function toggleApprovalsActionChip(action) {
  if (action === "ALL") {
    approvalsFilters.actionTypes.clear();
  } else if (APPROVALS_ACTION_TYPES.includes(action)) {
    if (approvalsFilters.actionTypes.has(action)) {
      approvalsFilters.actionTypes.delete(action);
    } else {
      approvalsFilters.actionTypes.add(action);
    }
    if (approvalsFilters.actionTypes.size === APPROVALS_ACTION_TYPES.length) {
      approvalsFilters.actionTypes.clear();
    }
  }
  if (navigator.vibrate) navigator.vibrate(18);
  applyApprovalsFilters(true);
}

function setApprovalsPendingScope(scope) {
  approvalsFilters.pendingScope =
    approvalsFilters.pendingScope === scope ? "all" : scope;

  // Avoid conflicting user filter when toggling "My Requests"
  if (
    approvalsFilters.pendingScope === "my_requests" &&
    approvalsFilters.userId &&
    String(approvalsFilters.userId) !== String(currentUserId)
  ) {
    clearApprovalsUserFilter(false);
  }
  if (navigator.vibrate) navigator.vibrate(18);
  applyApprovalsFilters(true);
}

function setApprovalsResolvedStatus(status) {
  approvalsFilters.resolvedStatus =
    approvalsFilters.resolvedStatus === status ? "all" : status;

  // Approval source only applies to APPROVED requests
  if (approvalsFilters.resolvedStatus === "REJECTED") {
    approvalsFilters.approvalSource = "all";
  }
  if (navigator.vibrate) navigator.vibrate(18);
  applyApprovalsFilters(true);
}

function toggleApprovalsResolvedMine() {
  approvalsFilters.resolvedOnlyMine = !approvalsFilters.resolvedOnlyMine;
  if (
    approvalsFilters.resolvedOnlyMine &&
    approvalsFilters.userId &&
    String(approvalsFilters.userId) !== String(currentUserId)
  ) {
    clearApprovalsUserFilter(false);
  }
  if (navigator.vibrate) navigator.vibrate(18);
  applyApprovalsFilters(true);
}

// --- SPECIFIC USER AUTOCOMPLETE (REUSES MEMBERS DIRECTORY RPC) ---
async function ensureApprovalsUsersLoaded() {
  if (
    typeof membersDirectoryData !== "undefined" &&
    Array.isArray(membersDirectoryData) &&
    membersDirectoryData.length > 0
  ) {
    return membersDirectoryData;
  }

  try {
    const cached = JSON.parse(localStorage.getItem(MEMBERS_CACHE_KEY));
    if (Array.isArray(cached) && cached.length > 0) {
      membersDirectoryData = cached;
      return membersDirectoryData;
    }
  } catch (_) {}

  if (!navigator.onLine) return [];

  if (!approvalsUsersLoadingPromise) {
    approvalsUsersLoadingPromise = (async () => {
      try {
        await ensureSupabaseReady();
        const { data, error } = await supabaseClient.rpc(
          "get_members_directory"
        );
        if (!error && Array.isArray(data)) {
          membersDirectoryData = data;
          try {
            localStorage.setItem(MEMBERS_CACHE_KEY, JSON.stringify(data));
          } catch (_) {}
        }
      } catch (_) {
      } finally {
        approvalsUsersLoadingPromise = null;
      }
      return membersDirectoryData || [];
    })();
  }
  return approvalsUsersLoadingPromise;
}

async function handleApprovalsUserInput(inputEl) {
  cancelCloseDropdowns();
  const val = (inputEl?.value || "").trim();
  const dropdown = document.getElementById("appr-filter-user-dropdown");
  const clearBtn = document.getElementById("clear-appr-user-btn");

  clearBtn?.classList.toggle(
    "hidden",
    val.length === 0 && !approvalsFilters.userId
  );

  // If user edits text away from selected user, clear selected ID until they pick
  if (
    approvalsFilters.userId &&
    val.toLowerCase() !== approvalsFilters.userName.toLowerCase()
  ) {
    approvalsFilters.userId = null;
    approvalsFilters.userName = "";
    approvalsFilters.userEmpId = "";
    syncApprovalsFilterUI();
  }

  const members = await ensureApprovalsUsersLoaded();
  if (!dropdown) return;

  const q = val.toLowerCase();
  const matches = members
    .filter((m) => {
      if (!q) return true;
      const hay = `${m.name || ""} ${m.employee_id || ""} ${
        m.designation || ""
      }`.toLowerCase();
      return hay.includes(q);
    })
    .slice(0, 10);

  if (matches.length === 0) {
    dropdown.classList.remove("show");
    return;
  }

  if (typeof hydrateMemberContribStatsFromLocalCache === "function") {
    hydrateMemberContribStatsFromLocalCache();
  }

  dropdown.scrollTop = 0;
  dropdown.innerHTML = matches
    .map((m, idx) => {
      const mName = m.name || "DakMitra User";
      const empId = m.employee_id || "No ID";
      const initial = mName.trim().charAt(0).toUpperCase() || "U";
      const avatar =
        typeof getUserAvatarInfo === "function"
          ? getUserAvatarInfo({
              userId: m.id,
              name: mName,
              avatarUrl: m.avatar_url,
              lazy: true,
              idSuffix: "list",
            })
          : { isCrest: false, html: escapeHTML(initial) };
      return `
        <div
          class="autocomplete-item${q && idx === 0 ? " is-selected" : ""}"
          onpointerdown="event.preventDefault()"
          onclick="selectApprovalsUser('${escapeForOnclick(
            m.id
          )}', '${escapeForOnclick(mName)}', '${escapeForOnclick(empId)}')"
        >
          <div class="ac-item-main">
            <span class="ac-item-icon${
              avatar.isCrest ? " is-crest-avatar" : ""
            }" style="font-weight: 800; font-size: 12px;">${avatar.html}</span>
            <span class="ac-item-name">${escapeHTML(mName)}${
        m.is_admin ? " 🛡️" : ""
      }</span>
          </div>
          <span class="ac-item-pin">${escapeHTML(empId)}</span>
        </div>`;
    })
    .join("");
  dropdown.classList.add("show");
}

function selectApprovalsUser(userId, userName, userEmpId = "") {
  approvalsFilters.userId = String(userId);
  approvalsFilters.userName = userName || "User";
  approvalsFilters.userEmpId = userEmpId || "";

  // Clear conflicting "My Requests" toggle if another colleague was chosen
  if (String(userId) !== String(currentUserId)) {
    if (approvalsFilters.pendingScope === "my_requests") {
      approvalsFilters.pendingScope = "all";
    }
    approvalsFilters.resolvedOnlyMine = false;
  }

  const input = document.getElementById("appr-filter-user");
  if (input) input.value = approvalsFilters.userName;
  document.getElementById("clear-appr-user-btn")?.classList.remove("hidden");
  closeAllDropdowns();
  applyApprovalsFilters(true);
}

function clearApprovalsUserFilter(shouldRefresh = true) {
  approvalsFilters.userId = null;
  approvalsFilters.userName = "";
  approvalsFilters.userEmpId = "";
  approvalsFilters.userRole = "requested";

  const input = document.getElementById("appr-filter-user");
  if (input) input.value = "";
  document.getElementById("clear-appr-user-btn")?.classList.add("hidden");
  closeAllDropdowns();
  if (shouldRefresh) applyApprovalsFilters(true);
}

function setApprovalsUserRole(role) {
  approvalsFilters.userRole = role || "requested";
  if (navigator.vibrate) navigator.vibrate(15);
  applyApprovalsFilters(true);
}

// --- DATE, OFFICE, PIN, VOTE, SOURCE & SORT HANDLERS ---
function setApprovalsDatePreset(preset) {
  const nextPreset = preset || "any";
  if (navigator.vibrate) navigator.vibrate(15);

  if (nextPreset === "specific") {
    approvalsDateUiMode = "specific";
    syncApprovalsFilterUI();
    const singleEl = document.getElementById("appr-date-single");
    if (singleEl) {
      singleEl.value = "";
      window.openNativeDatePicker?.(singleEl);
    }
    return;
  }

  if (nextPreset === "range") {
    approvalsDateUiMode = "range";
    syncApprovalsFilterUI();
    const fromEl = document.getElementById("appr-date-from");
    const toEl = document.getElementById("appr-date-to");
    if (toEl) toEl.value = "";
    if (fromEl) {
      fromEl.value = "";
      window.openNativeDatePicker?.(fromEl);
    }
    return;
  }

  approvalsDateUiMode = null;
  approvalsFilters.datePreset = nextPreset;

  if (nextPreset === "any") {
    approvalsFilters.dateSingle = "";
    approvalsFilters.dateFrom = "";
    approvalsFilters.dateTo = "";
    const s = document.getElementById("appr-date-single");
    const f = document.getElementById("appr-date-from");
    const t = document.getElementById("appr-date-to");
    if (s) s.value = "";
    if (f) f.value = "";
    if (t) t.value = "";
  }

  applyApprovalsFilters(true);
}

function handleApprovalsDateInputChange() {
  const activeMode = approvalsDateUiMode || approvalsFilters.datePreset;

  if (activeMode === "specific") {
    const singleVal = document.getElementById("appr-date-single")?.value || "";
    if (!singleVal) {
      if (approvalsFilters.datePreset === "specific") {
        approvalsDateUiMode = null;
        approvalsFilters.datePreset = "any";
        approvalsFilters.dateSingle = "";
        applyApprovalsFilters(true);
      }
      return;
    }
    approvalsDateUiMode = null;
    approvalsFilters.datePreset = "specific";
    approvalsFilters.dateSingle = singleVal;
    applyApprovalsFilters(true);
    return;
  }

  const fromEl = document.getElementById("appr-date-from");
  const toEl = document.getElementById("appr-date-to");
  let fromVal = fromEl?.value || "";
  let toVal = toEl?.value || "";

  if (approvalsDateUiMode === "range" && fromVal && !toVal) {
    window.openNativeDatePicker?.(toEl);
    return;
  }

  if (!fromVal && !toVal) {
    if (approvalsFilters.datePreset === "range") {
      approvalsDateUiMode = null;
      approvalsFilters.datePreset = "any";
      approvalsFilters.dateFrom = "";
      approvalsFilters.dateTo = "";
      applyApprovalsFilters(true);
    }
    return;
  }

  if (fromVal && toVal && fromVal > toVal) {
    [fromVal, toVal] = [toVal, fromVal];
    if (fromEl) fromEl.value = fromVal;
    if (toEl) toEl.value = toVal;
  }

  approvalsDateUiMode = null;
  approvalsFilters.datePreset = "range";
  approvalsFilters.dateFrom = fromVal;
  approvalsFilters.dateTo = toVal;
  applyApprovalsFilters(true);
}

function handleApprovalsOfficeInput(inputEl) {
  const renderList = () => {
    if (typeof renderOfficeAutocomplete === "function") {
      renderOfficeAutocomplete({
        inputEl,
        dropdownEl: document.getElementById("appr-filter-office-dropdown"),
        clearBtnEl: document.getElementById("clear-appr-office-btn"),
        mode: "appr-filter",
      });
    }
  };

  if (typeof renderOfficeAutocomplete === "function") {
    renderList();
  } else if (typeof ensureFeatureScript === "function") {
    ensureFeatureScript("js/08-records-upload.js").then((ok) => {
      if (ok && document.activeElement === inputEl) renderList();
    });
  }
}

function selectApprovalsOffice(officeName) {
  const cleanName = String(officeName || "").trim();
  approvalsFilters.office = cleanName;
  const input = document.getElementById("appr-filter-office");
  setOfficeInputLocked(
    input,
    Boolean(cleanName),
    cleanName,
    document.getElementById("clear-appr-office-btn")
  );
  input?.blur();
  closeAllDropdowns();
  applyApprovalsFilters(true);
}

function clearApprovalsOfficeFilter(shouldFocus = false) {
  const wasActive = Boolean(approvalsFilters.office);
  approvalsFilters.office = "";
  const input = document.getElementById("appr-filter-office");
  setOfficeInputLocked(
    input,
    false,
    "",
    document.getElementById("clear-appr-office-btn")
  );
  closeAllDropdowns();

  if (wasActive) {
    applyApprovalsFilters(true);
  }
  if (shouldFocus && input) {
    input.focus();
    handleApprovalsOfficeInput(input);
  }
}

function handleApprovalsPinInput(inputEl) {
  const val = inputEl?.value || "";
  approvalsFilters.pin = val;

  clearTimeout(approvalsPinDebounce);
  if (val === "") {
    applyApprovalsFilters(true);
    return;
  }
  approvalsPinDebounce = setTimeout(() => {
    applyApprovalsFilters(true);
  }, 280);
}

function clearApprovalsPinFilter() {
  clearTimeout(approvalsPinDebounce);
  approvalsFilters.pin = "";
  const input = document.getElementById("appr-filter-pin");
  if (input) {
    input.value = "";
    window.syncInputClearButton?.(input);
  }
  applyApprovalsFilters(true);
}

function setApprovalsVoteProgress(val) {
  approvalsFilters.voteProgress = val || "all";
  if (navigator.vibrate) navigator.vibrate(15);
  applyApprovalsFilters(true);
}

function setApprovalsApprovalSource(val) {
  approvalsFilters.approvalSource = val || "all";
  if (
    approvalsFilters.approvalSource !== "all" &&
    approvalsFilters.resolvedStatus === "REJECTED"
  ) {
    approvalsFilters.resolvedStatus = "APPROVED";
  }
  if (navigator.vibrate) navigator.vibrate(15);
  applyApprovalsFilters(true);
}

function setApprovalsSort(val) {
  approvalsFilters.sort = val || "newest";
  if (navigator.vibrate) navigator.vibrate(15);
  applyApprovalsFilters(true);
}

function removeSingleApprovalFilter(key) {
  if (key === "user") {
    clearApprovalsUserFilter(false);
  } else if (key === "date") {
    setApprovalsDatePreset("any");
    return;
  } else if (key === "office") {
    clearApprovalsOfficeFilter();
    return;
  } else if (key === "pin") {
    clearApprovalsPinFilter();
    return;
  } else if (key === "voteProgress") {
    approvalsFilters.voteProgress = "all";
  } else if (key === "approvalSource") {
    approvalsFilters.approvalSource = "all";
  } else if (key === "sort") {
    approvalsFilters.sort = "newest";
  }
  applyApprovalsFilters(true);
}

function resetApprovalsFiltersStateOnly() {
  approvalsDateUiMode = null;
  approvalsFilters.search = "";
  approvalsFilters.actionTypes.clear();
  approvalsFilters.userId = null;
  approvalsFilters.userName = "";
  approvalsFilters.userEmpId = "";
  approvalsFilters.userRole = "requested";
  approvalsFilters.datePreset = "any";
  approvalsFilters.dateSingle = "";
  approvalsFilters.dateFrom = "";
  approvalsFilters.dateTo = "";
  approvalsFilters.office = "";
  approvalsFilters.pin = "";
  approvalsFilters.pendingScope = "all";
  approvalsFilters.voteProgress = "all";
  approvalsFilters.resolvedStatus = "all";
  approvalsFilters.approvalSource = "all";
  approvalsFilters.resolvedOnlyMine = false;
  approvalsFilters.sort = "newest";

  const clearIds = [
    "approvals-search-input",
    "appr-filter-user",
    "appr-date-single",
    "appr-date-from",
    "appr-date-to",
    "appr-filter-office",
    "appr-filter-pin",
  ];
  clearIds.forEach((id) => {
    const el = document.getElementById(id);
    if (el) {
      el.value = "";
      window.syncInputClearButton?.(el);
    }
  });

  setOfficeInputLocked(
    document.getElementById("appr-filter-office"),
    false,
    "",
    document.getElementById("clear-appr-office-btn")
  );

  document.getElementById("clear-appr-user-btn")?.classList.add("hidden");

  closeAllDropdowns();
}

function resetApprovalsFilters() {
  resetApprovalsFiltersStateOnly();
  document.getElementById("approvals-filters-panel")?.classList.add("hidden");
  applyApprovalsFilters(true);
  showToast("🧹 Approval filters cleared");
}

function applyApprovalsFilters(resetScroll = true) {
  syncApprovalsFilterUI();
  approvalsPage = 0;
  approvalsHasMore = true;
  approvalsTotalCount = 0;

  const displayArea = document.getElementById("approvals-display-area");
  if (resetScroll && displayArea) displayArea.scrollTop = 0;

  const isFiltered = hasActiveApprovalFilters(currentApprovalTab);
  const cache = approvalsCache[currentApprovalTab];

  // Use instant in-memory cache when unfiltered and already loaded
  if (!isFiltered && cache.loaded && cache.html) {
    approvalsRequestSeq++;
    isApprovalsLoading = false;
    const contentDiv = document.getElementById("approvals-content");
    const sentinel = document.getElementById("approvals-sentinel");
    approvalsPage = cache.page || 1;
    approvalsHasMore = cache.initialHasMore;
    approvalsTotalCount = cache.totalCount || 0;
    approvalsCardSigs.clear();
    if (contentDiv) contentDiv.innerHTML = cache.html;
    if (sentinel) {
      sentinel.style.display = cache.html.includes("list-empty")
        ? "none"
        : "flex";
      sentinel.innerHTML = !approvalsHasMore
        ? `<span style="color: var(--text-light); font-size: 13px;">End of requests</span>`
        : "";
    }
    updateApprovalsSummaryStrip(approvalsTotalCount);
    setupApprovalsObserver();
    return;
  }

  const contentDiv = document.getElementById("approvals-content");
  const sentinel = document.getElementById("approvals-sentinel");
  if (contentDiv) contentDiv.innerHTML = getApprovalsSkeletonHTML(3);
  if (sentinel) {
    sentinel.style.display = "flex";
    sentinel.innerHTML = "";
  }

  setupApprovalsObserver();
  loadApprovalsBatch(true);
}

// --- DIRECT JUMP SHORTCUT FROM USER PROFILE MODAL ---
function openApprovalsForUser(
  userId,
  userName = "",
  userEmpId = "",
  targetTab = "resolved",
  userRole = "requested"
) {
  if (!userId) return;
  if (typeof ensureViewMounted === "function") ensureViewMounted("approvals");

  if (typeof closeUserProfileModal === "function") closeUserProfileModal();
  if (typeof closeHistoryModal === "function") closeHistoryModal();

  resetApprovalsFiltersStateOnly();
  approvalsFilters.userId = String(userId);
  approvalsFilters.userName = userName || "User";
  approvalsFilters.userEmpId = userEmpId || "";
  approvalsFilters.userRole = userRole || "requested";

  const userInput = document.getElementById("appr-filter-user");
  if (userInput) userInput.value = approvalsFilters.userName;
  document.getElementById("clear-appr-user-btn")?.classList.remove("hidden");
  document.getElementById("approvals-filters-panel")?.classList.add("hidden");

  approvalsSkipNextViewSwitchLoad = true;
  if (typeof switchDashboardView === "function") {
    switchDashboardView("approvals");
  }
  approvalsSkipNextViewSwitchLoad = false;

  switchApprovalTab(targetTab === "pending" ? "pending" : "resolved", true);

  const roleText =
    userRole === "voted"
      ? "voted on by"
      : userRole === "reviewed"
      ? "reviewed by"
      : "by";
  showToast(`📋 Showing approvals ${roleText} ${approvalsFilters.userName}`);
}

// --- DEBOUNCED REALTIME REFRESH (COALESCES BURSTS & PRESERVES FILTERS/SCROLL) ---
function scheduleApprovalsRealtimeRefresh(immediate = false) {
  invalidateApprovalsCache();
  if (
    !document.getElementById("view-approvals")?.classList.contains("active")
  ) {
    clearTimeout(approvalsRealtimeTimer);
    approvalsRealtimeTimer = null;
    approvalsRealtimePending = false;
    window.markViewDirty?.("approvals");
    return;
  }

  if (isApprovalsLoading) {
    approvalsRealtimePending = true;
    return;
  }

  clearTimeout(approvalsRealtimeTimer);
  approvalsRealtimeTimer = setTimeout(
    () => {
      approvalsRealtimeTimer = null;
      if (
        !document.getElementById("view-approvals")?.classList.contains("active")
      ) {
        window.markViewDirty?.("approvals");
        return;
      }
      if (isApprovalsLoading) {
        approvalsRealtimePending = true;
        return;
      }
      refreshApprovalsInPlace();
    },
    immediate ? 80 : 600
  );
}

function drainApprovalsRealtimePending() {
  if (!approvalsRealtimePending) return;
  approvalsRealtimePending = false;
  if (document.getElementById("view-approvals")?.classList.contains("active")) {
    scheduleApprovalsRealtimeRefresh(false);
  } else {
    window.markViewDirty?.("approvals");
  }
}

// --- SKELETON & TAB SWITCHING ---
function getApprovalsSkeletonHTML(count = 3) {
  let html = "";
  for (let i = 0; i < count; i++) {
    html += `
        <div class="approval-skeleton-card">
          <div class="skeleton-line skeleton-pill"></div>
          <div class="skeleton-line medium" style="height: 15px; margin-bottom: 8px;"></div>
          <div class="skeleton-line short" style="height: 14px; margin-bottom: 8px;"></div>
          <div class="skeleton-line" style="width: 28%; height: 14px; margin-bottom: 0;"></div>
          <div class="skeleton-meta-box">
            <div class="skeleton-line medium" style="height: 12px; margin-bottom: 8px;"></div>
            <div class="skeleton-line short" style="height: 12px; margin-bottom: 0;"></div>
          </div>
          ${
            currentApprovalTab === "pending"
              ? `<div class="skeleton-action-row">
                   <div class="skeleton-line skeleton-btn"></div>
                 </div>`
              : `<div style="display: flex; justify-content: flex-end; margin-top: 12px;">
                   <div class="skeleton-line" style="width: 170px; height: 14px; margin-bottom: 0;"></div>
                 </div>`
          }
        </div>
      `;
  }
  return html;
}

const approvalsCardSigs = new Map();

function getApprovalCardSignature(req, searchQuery, batchesMap = {}) {
  const bId =
    req.action_type === "ADD"
      ? String(req.proposed_data?.batch_id || "").trim()
      : "";
  const liveBatch = bId && batchesMap ? batchesMap[bId] : null;
  const batchSig = liveBatch
    ? `${liveBatch.description || ""}|${liveBatch.reference_path || ""}|${
        liveBatch.reference_name || ""
      }`
    : "";
  return [
    req.id,
    req.status,
    req.action_type,
    req.vote_count,
    req.has_user_voted ? 1 : 0,
    req.po_address || "",
    req.po_office || "",
    req.po_pin ?? "",
    req.po_is_deleted ? 1 : 0,
    req.finalizer_id || "",
    req.approved_by_admin ? 1 : 0,
    req.is_admin_direct ? 1 : 0,
    req.reverted_at || "",
    req.revert_reason || "",
    req.can_office_admin ? 1 : 0,
    isCurrentUserAdmin ? 1 : 0,
    JSON.stringify(req.proposed_data || {}),
    batchSig,
    searchQuery,
  ].join("|");
}

function captureApprovalsScrollAnchor(displayArea) {
  if (!displayArea || displayArea.scrollTop <= 0) return null;
  const areaTop = displayArea.getBoundingClientRect().top;
  const cards = displayArea.querySelectorAll(".approval-card[id]");
  for (let i = 0; i < cards.length; i++) {
    const rect = cards[i].getBoundingClientRect();
    if (rect.bottom > areaTop + 2) {
      return {
        cardId: cards[i].id,
        offsetTop: rect.top - areaTop,
        scrollTop: displayArea.scrollTop,
      };
    }
  }
  return { cardId: null, offsetTop: 0, scrollTop: displayArea.scrollTop };
}

function restoreApprovalsScrollAnchor(displayArea, anchor) {
  if (!displayArea || !anchor) return;
  if (anchor.cardId) {
    const el = document.getElementById(anchor.cardId);
    if (el && displayArea.contains(el)) {
      const areaTop = displayArea.getBoundingClientRect().top;
      const delta = el.getBoundingClientRect().top - areaTop - anchor.offsetTop;
      if (Math.abs(delta) > 0.5) {
        displayArea.scrollTop = Math.max(0, displayArea.scrollTop + delta);
      }
      approvalsHeroController?.syncScrollPosition?.();
      return;
    }
  }
  displayArea.scrollTop = anchor.scrollTop;
  approvalsHeroController?.syncScrollPosition?.();
}

function reconcileApprovalsCards(contentDiv, rows, searchQ, batchesMap) {
  const existingById = new Map();
  Array.from(contentDiv.children).forEach((el) => {
    if (el.classList.contains("approval-card") && el.id) {
      existingById.set(el.id, el);
    } else {
      el.remove();
    }
  });

  const nextSigMap = new Map();
  let cursor = contentDiv.firstElementChild;

  for (let i = 0; i < rows.length; i++) {
    const req = rows[i];
    const domId = `approval-card-${req.id}`;
    const sig = getApprovalCardSignature(req, searchQ, batchesMap);
    nextSigMap.set(domId, sig);

    let node = existingById.get(domId);
    if (node) {
      existingById.delete(domId);
      if (approvalsCardSigs.get(domId) !== sig) {
        const wasOpen = node.classList.contains("is-actions-open");
        const tpl = document.createElement("template");
        tpl.innerHTML = buildApprovalCardHTML(req, searchQ, batchesMap).trim();
        const replacement = tpl.content.firstElementChild;
        if (replacement) {
          if (
            wasOpen &&
            replacement.classList.contains("dm-has-admin-actions")
          ) {
            replacement.classList.add("is-actions-open");
          }
          node.replaceWith(replacement);
          if (cursor === node) cursor = replacement;
          node = replacement;
        }
      }
    } else {
      const tpl = document.createElement("template");
      tpl.innerHTML = buildApprovalCardHTML(req, searchQ, batchesMap).trim();
      node = tpl.content.firstElementChild;
    }

    if (!node) continue;
    if (node !== cursor) {
      contentDiv.insertBefore(node, cursor);
    } else {
      cursor = cursor.nextElementSibling;
    }
  }

  existingById.forEach((stale) => stale.remove());
  approvalsCardSigs.clear();
  nextSigMap.forEach((v, k) => approvalsCardSigs.set(k, v));
}

function refreshApprovalsInPlace() {
  clearTimeout(approvalsRealtimeTimer);
  approvalsRealtimeTimer = null;
  approvalsRealtimePending = false;

  const contentDiv = document.getElementById("approvals-content");
  if (!contentDiv || !contentDiv.querySelector(".approval-card, .list-empty")) {
    switchApprovalTab(currentApprovalTab, true);
    return;
  }
  syncApprovalsFilterUI();
  setupApprovalsObserver();
  loadApprovalsBatch(true, true);
}

function switchApprovalTab(tab, forceLoad = false, silent = false) {
  if (approvalsSkipNextViewSwitchLoad && !forceLoad) return;

  const isSameTab = currentApprovalTab === tab;
  const isFiltered = hasActiveApprovalFilters(tab);
  const cache = approvalsCache[tab];
  const contentDiv = document.getElementById("approvals-content");
  const isViewDirtyNow = Boolean(window.isViewDirty?.("approvals"));
  const hasRenderedCards = Boolean(contentDiv?.querySelector(".approval-card"));

  if (
    isSameTab &&
    hasRenderedCards &&
    (silent || (!forceLoad && isViewDirtyNow))
  ) {
    refreshApprovalsInPlace();
    return;
  }

  if (
    isSameTab &&
    !forceLoad &&
    !isViewDirtyNow &&
    contentDiv &&
    contentDiv.innerHTML.trim() !== "" &&
    ((!isFiltered && cache.loaded) || isFiltered)
  ) {
    syncApprovalsFilterUI();
    return;
  }

  currentApprovalTab = tab;
  isApprovalsLoading = false;

  const isResolvedTab = tab !== "pending";
  const pendingTabEl = document.getElementById("tab-appr-pending");
  const resolvedTabEl = document.getElementById("tab-appr-resolved");
  pendingTabEl?.classList.toggle("active", !isResolvedTab);
  pendingTabEl?.setAttribute(
    "aria-selected",
    !isResolvedTab ? "true" : "false"
  );
  resolvedTabEl?.classList.toggle("active", isResolvedTab);
  resolvedTabEl?.setAttribute(
    "aria-selected",
    isResolvedTab ? "true" : "false"
  );
  document
    .getElementById("appr-segmented-tabs")
    ?.classList.toggle("is-signup", isResolvedTab);

  syncApprovalsFilterUI();

  const displayArea = document.getElementById("approvals-display-area");
  if (displayArea) displayArea.scrollTop = 0;

  if (!contentDiv && displayArea) {
    displayArea.innerHTML = `
      <div id="approvals-content" style="padding: 4px;"></div>
      <div id="approvals-sentinel" style="min-height: 54px; display: flex; align-items: center; justify-content: center; padding: 10px;"></div>
    `;
  }

  const activeContent = document.getElementById("approvals-content");
  const sentinel = document.getElementById("approvals-sentinel");

  if (!isFiltered && cache.loaded && !forceLoad) {
    approvalsRequestSeq++;
    isApprovalsLoading = false;
    approvalsPage = cache.page || 1;
    approvalsHasMore = cache.initialHasMore;
    approvalsTotalCount = cache.totalCount || 0;
    approvalsCardSigs.clear();
    if (activeContent) activeContent.innerHTML = cache.html;
    if (sentinel) {
      sentinel.style.display = cache.html.includes("list-empty")
        ? "none"
        : "flex";
      sentinel.innerHTML = !approvalsHasMore
        ? `<span style="color: var(--text-light); font-size: 13px;">End of requests</span>`
        : "";
    }
    updateApprovalsSummaryStrip(approvalsTotalCount);
    setupApprovalsObserver();
    return;
  }

  approvalsPage = 0;
  approvalsHasMore = true;
  approvalsTotalCount = 0;
  approvalsCardSigs.clear();

  if (activeContent) activeContent.innerHTML = getApprovalsSkeletonHTML(3);
  if (sentinel) {
    sentinel.style.display = "flex";
    sentinel.innerHTML = "";
  }

  setupApprovalsObserver();
  loadApprovalsBatch(true, false);
}

// --- CARD RENDERER ---
const approvalsItemsById = new Map();

function buildApprovalCardHTML(req, searchQuery, batchesMap = {}) {
  if (req && req.id !== undefined && req.id !== null) {
    const reqKey = String(req.id);
    if (approvalsItemsById.has(reqKey)) {
      approvalsItemsById.delete(reqKey);
    } else if (approvalsItemsById.size >= 150) {
      const oldestKey = approvalsItemsById.keys().next().value;
      approvalsItemsById.delete(oldestKey);
    }
    approvalsItemsById.set(reqKey, req);
  }
  const formatApprovalField = (
    oldVal,
    newVal,
    prefix = "",
    fallback = "N/A",
    linkTargets = null
  ) => {
    const rawOld =
      oldVal === undefined || oldVal === null ? "" : String(oldVal).trim();
    const rawNew =
      newVal === undefined || newVal === null ? "" : String(newVal).trim();
    const sOld = rawOld === "" ? fallback : rawOld;
    const sNew = rawNew === "" ? fallback : rawNew;

    const oldHighlighted = highlightApprovalText(sOld, searchQuery);
    const newHighlighted = highlightApprovalText(sNew, searchQuery);

    const oldHtml = linkTargets
      ? renderDirectoryLink(
          sOld,
          linkTargets.oldOffice,
          linkTargets.oldPin,
          "is-muted",
          oldHighlighted
        )
      : oldHighlighted;

    const newHtml = linkTargets
      ? renderDirectoryLink(
          sNew,
          linkTargets.newOffice,
          linkTargets.newPin,
          "",
          newHighlighted
        )
      : newHighlighted;

    if (sOld !== sNew) {
      return `<div style="margin-bottom: 4px;">${prefix} <span style="text-decoration:line-through; color:var(--text-light);">${oldHtml}</span> ➡️ <b>${newHtml}</b></div>`;
    }
    return `<div style="margin-bottom: 4px;">${prefix} ${newHtml}</div>`;
  };

  let changesHtml = "";

  if (req.action_type === "ADD") {
    const prop = req.proposed_data || {};
    const badge = `<span class="badge" style="background:#dcfce7;color:#166534; padding: 4px 8px; font-size: 12px; margin-bottom: 8px;">➕ ADD</span>`;
    const prioBadge =
      Number(prop.priority) >= 1
        ? `<span class="badge fb-pill-feature" style="padding: 4px 8px; font-size: 12px; margin-bottom: 8px;">⚡ Priority</span>`
        : "";
    const isSeparatePhonetic =
      prop.allow_phonetic_dup === true ||
      String(prop.allow_phonetic_dup || "").toLowerCase() === "true";
    const separateBadge = isSeparatePhonetic
      ? `<span class="badge badge-primary" style="padding: 4px 8px; font-size: 12px; margin-bottom: 8px;" title="Submitted as a separate village despite a similar-sounding entry in the same office">✨ Separate Village</span>`
      : "";
    const addOff = prop.Office || prop.office || "";
    const addPin = prop.Pin ?? prop.pin ?? "";
    const addOffLabel = String(addOff).trim() || "Unknown";
    const addPinLabel = String(addPin).trim() || "N/A";

    const batchIdVal = String(prop.batch_id || "").trim();
    const liveBatch =
      batchIdVal && batchesMap ? batchesMap[batchIdVal] || null : null;
    const effectiveBatchDesc = liveBatch
      ? liveBatch.description || ""
      : prop.batch_description || "";
    const effectiveBatchRef = liveBatch
      ? liveBatch.reference_path
        ? liveBatch
        : null
      : prop.reference_path
      ? prop
      : null;

    const batchIdBadge = batchIdVal
      ? `<span class="dm-batch-id-pill" style="margin-bottom: 8px;">${highlightApprovalText(
          batchIdVal,
          searchQuery
        )}</span>`
      : "";
    const addAddrForRef = String(prop.Address || prop.address || "").trim();
    const batchRefBtnHtml =
      effectiveBatchRef && typeof buildBatchReferenceButtonHTML === "function"
        ? buildBatchReferenceButtonHTML(effectiveBatchRef, {
            batchId: batchIdVal,
            batchDescription: effectiveBatchDesc,
            highlightPoId: req.post_office_id || null,
            highlightAddress: addAddrForRef,
            uploadedAddress: addAddrForRef,
          })
        : "";
    const batchDescHtml =
      effectiveBatchDesc || batchRefBtnHtml
        ? `<div class="dm-batch-note" style="margin-top: 6px;">
             ${
               effectiveBatchDesc
                 ? `<div>📝 ${highlightApprovalText(
                     effectiveBatchDesc,
                     searchQuery
                   )}</div>`
                 : ""
             }
             ${batchRefBtnHtml}
           </div>`
        : "";

    changesHtml = `
        <div>${badge}${prioBadge}${separateBadge}${batchIdBadge}</div>
      <div style="margin-bottom: 4px;"><b>${highlightApprovalText(
        prop.Address || prop.address || "Unknown",
        searchQuery
      )}</b></div>
      <div style="margin-bottom: 4px;">🏢 ${renderDirectoryLink(
        addOffLabel,
        addOff,
        addPin,
        "",
        highlightApprovalText(addOffLabel, searchQuery)
      )}</div>
      <div>📍 ${renderDirectoryLink(
        addPinLabel,
        addOff,
        addPin,
        "",
        highlightApprovalText(addPinLabel, searchQuery)
      )}</div>
      ${batchDescHtml}
    `;
  } else if (req.action_type === "EDIT") {
    const badge = `<span class="badge" style="background:#fef9c3;color:#854d0e; padding: 4px 8px; font-size: 12px; margin-bottom: 8px;">✏️ EDIT</span>`;
    const oldD = req.original_data || {
      Address: req.po_address,
      Office: req.po_office,
      Pin: req.po_pin,
    };
    const newD = req.proposed_data || {};
    const oldOff = oldD.Office || oldD.office || "";
    const newOff = newD.Office || newD.office || "";
    const oldPin = oldD.Pin ?? oldD.pin ?? "";
    const newPin = newD.Pin ?? newD.pin ?? "";

    const linkTargets = {
      oldOffice: oldOff,
      newOffice: newOff,
      oldPin: oldPin,
      newPin: newPin,
    };

    changesHtml =
      badge +
      formatApprovalField(
        oldD.Address || oldD.address,
        newD.Address || newD.address,
        "📮",
        "Unknown Address"
      ) +
      formatApprovalField(oldOff, newOff, "🏢", "Unknown Office", linkTargets) +
      formatApprovalField(oldPin, newPin, "📍", "N/A", linkTargets);
  } else if (req.action_type === "DELETE") {
    const badge = `<span class="badge" style="background:#fee2e2;color:#991b1b; padding: 4px 8px; font-size: 12px; margin-bottom: 8px;">🗑️ DELETE</span>`;
    const fallbackOld = req.original_data || {};
    const delAddr = req.po_address || fallbackOld.Address || "Unknown";
    const delOff = req.po_office || fallbackOld.Office || "";
    const delPin = req.po_pin ?? fallbackOld.Pin ?? "";
    const delOffLabel = String(delOff).trim() || "Unknown";
    const delPinLabel = String(delPin).trim() || "N/A";

    changesHtml = `
      ${badge}
      <div style="text-decoration: line-through; color: var(--text-light); margin-bottom: 4px;"><b>${highlightApprovalText(
        delAddr,
        searchQuery
      )}</b></div>
      <div style="text-decoration: line-through; color: var(--text-light); margin-bottom: 4px;">🏢 ${renderDirectoryLink(
        delOffLabel,
        delOff,
        delPin,
        "is-muted",
        highlightApprovalText(delOffLabel, searchQuery)
      )}</div>
      <div style="text-decoration: line-through; color: var(--text-light);">📍 ${renderDirectoryLink(
        delPinLabel,
        delOff,
        delPin,
        "is-muted",
        highlightApprovalText(delPinLabel, searchQuery)
      )}</div>
    `;
  }

  const voteCount = Number(req.vote_count || 0);
  const dateStr = new Date(req.created_at).toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  });

  const requesterName = req.requester_name || "Unknown User";
  const requesterId = req.requester_emp_id || "No ID";

  let approverDetailsHtml = "";
  if (
    (req.status === "APPROVED" || req.status === "REVERTED") &&
    req.finalizer_id &&
    req.finalizer_name
  ) {
    const approverLink = renderUserProfileLink(
      req.finalizer_id,
      req.finalizer_name
    );
    const finEmp = escapeHTML(req.finalizer_emp_id || "No ID");
    if (req.is_admin_direct) {
      approverDetailsHtml = `<div style="font-size: 12px; color: var(--success-text); margin-top: 8px; padding-top: 8px; border-top: 1px dashed var(--border);">⚡ <b>Admin Direct</b> (Applied by: ${approverLink} - ${finEmp})</div>`;
    } else if (req.approved_by_admin) {
      approverDetailsHtml = `<div style="font-size: 12px; color: var(--success-text); margin-top: 8px; padding-top: 8px; border-top: 1px dashed var(--border);">✅ <b>Admin Approved</b> (Approved by: ${approverLink} - ${finEmp})</div>`;
    } else {
      approverDetailsHtml = `<div style="font-size: 12px; color: var(--primary); margin-top: 8px; padding-top: 8px; border-top: 1px dashed var(--border);">👥 <b>Community Approved</b> (Final vote by: ${approverLink} - ${finEmp})</div>`;
    }
  }

  let revertDetailsHtml = "";
  if (req.status === "REVERTED") {
    const revDateStr = req.reverted_at
      ? new Date(req.reverted_at).toLocaleString("en-IN", {
          dateStyle: "medium",
          timeStyle: "short",
        })
      : "";
    const revLink = req.reverted_by
      ? renderUserProfileLink(req.reverted_by, req.reverter_name || "Admin")
      : `<b>${escapeHTML(req.reverter_name || "Admin")}</b>`;
    const revEmp = req.reverter_emp_id
      ? ` - ${escapeHTML(req.reverter_emp_id)}`
      : "";
    revertDetailsHtml = `
      <div class="dm-revert-box">
        <div>↩️ <b>Undone by Admin:</b> ${revLink}${revEmp}${
      revDateStr ? ` • ${escapeHTML(revDateStr)}` : ""
    }</div>
        ${
          req.revert_reason
            ? `<div style="margin-top: 3px;">📝 Reason: ${highlightApprovalText(
                req.revert_reason,
                searchQuery
              )}</div>`
            : ""
        }
      </div>`;
  }

  const canAdminUndo = Boolean(isCurrentUserAdmin || isCurrentUserSuperadmin);
  const safeReqIdJs = escapeForOnclick(req.id);
  const batchIdVal = String(req.proposed_data?.batch_id || "").trim();

  let actionBarHtml = "";
  const adminDrawerBtns = [];

  if (req.status === "PENDING") {
    const isOwnRequest =
      currentUserId && String(req.requested_by) === String(currentUserId);
    const hasAlreadyVoted = Boolean(req.has_user_voted);

    actionBarHtml = `
      <div style="display: flex; justify-content: flex-end; align-items: center; gap: 8px; margin-top: 14px; flex-wrap: wrap;">
        ${
          isOwnRequest
            ? `<span style="font-size: 12px; color: var(--text-light); font-weight: 600; margin-right: auto;">⏳ Your request (awaiting votes)</span>
               <button onclick="deleteOwnRequest('${safeReqIdJs}')" class="dm-btn dm-btn-danger-soft dm-btn-sm">🗑️ Delete Request</button>`
            : ""
        }
        ${
          (isCurrentUserAdmin || req.can_office_admin) && !isOwnRequest
            ? `<button onclick="rejectRequest('${safeReqIdJs}')" class="dm-btn dm-btn-danger-soft dm-btn-sm">${DM_ICONS.thumbDown}<span>Reject</span></button>`
            : ""
        }
        ${
          !isOwnRequest && !hasAlreadyVoted
            ? `<button onclick="approveRequest('${safeReqIdJs}')" class="dm-btn dm-btn-primary dm-btn-sm">${DM_ICONS.thumbUp}<span>Approve</span></button>`
            : ""
        }
        ${
          !isOwnRequest && hasAlreadyVoted
            ? `<span style="font-size: 13px; color: var(--success-text); font-weight: 700; padding: 6px 12px; background: var(--success-bg); border: 1px solid var(--success-border); border-radius: 10px;">✓ You Voted</span>`
            : ""
        }
      </div>`;
  } else if (req.status === "APPROVED") {
    if (canAdminUndo && req.post_office_id) {
      const canUndoAddOrEdit =
        (req.action_type === "ADD" || req.action_type === "EDIT") &&
        req.po_is_deleted !== true;
      const canUndoDelete =
        req.action_type === "DELETE" && req.po_is_deleted === true;

      if (canUndoAddOrEdit) {
        adminDrawerBtns.push(
          `<button type="button" onclick="undoApprovedRequest('${safeReqIdJs}')" class="dm-btn dm-btn-danger-soft dm-btn-sm">↩️ Undo</button>`
        );
      } else if (canUndoDelete) {
        adminDrawerBtns.push(
          `<button type="button" onclick="undoApprovedRequest('${safeReqIdJs}')" class="dm-btn dm-btn-success-soft dm-btn-sm">↩️ Restore</button>`
        );
      }

      if (
        req.action_type === "ADD" &&
        batchIdVal &&
        req.po_is_deleted !== true
      ) {
        adminDrawerBtns.push(
          `<button type="button" onclick="undoUploadBatch('${escapeForOnclick(
            batchIdVal
          )}')" class="dm-btn dm-btn-secondary dm-btn-sm" title="Undo entire upload batch ${escapeHTML(
            batchIdVal
          )}">📦 Undo Batch</button>`
        );
      }
    }

    actionBarHtml = `
      <div class="appr-resolved-footer">
        <span class="appr-resolved-status" style="color: var(--success-text);">✅ Request Approved & Merged</span>
      </div>`;
  } else if (req.status === "REJECTED") {
    let rejecterText = "";
    if (req.finalizer_id && req.finalizer_name) {
      const rejLink = renderUserProfileLink(
        req.finalizer_id,
        req.finalizer_name
      );
      rejecterText = ` (Rejected by: ${rejLink} - ${escapeHTML(
        req.finalizer_emp_id || "No ID"
      )})`;
    }
    const canReopen =
      canAdminUndo &&
      (req.action_type === "ADD" ||
        (req.post_office_id && req.po_is_deleted !== true));

    if (canReopen) {
      adminDrawerBtns.push(
        `<button type="button" onclick="reopenRejectedRequest('${safeReqIdJs}')" class="dm-btn dm-btn-secondary dm-btn-sm">🔄 Re-open</button>`
      );
    }

    actionBarHtml = `
      <div class="appr-resolved-footer">
        <span class="appr-resolved-status" style="color: #b91c1c;">❌ Request Rejected${rejecterText}</span>
      </div>`;
  } else if (req.status === "REVERTED") {
    actionBarHtml = `
      <div class="appr-resolved-footer">
        <span class="appr-resolved-status" style="color: #d97706;">↩️ Change Undone by Admin</span>
      </div>`;
  }

  const hasAdminDrawer = adminDrawerBtns.length > 0;
  const adminDrawerHtml = hasAdminDrawer
    ? `<div class="dm-card-admin-drawer">${adminDrawerBtns.join("")}</div>`
    : "";

  const cardExtraCls = [
    req.status === "REVERTED"
      ? "is-reverted"
      : req.action_type === "DELETE"
      ? "is-delete"
      : "",
    hasAdminDrawer ? "dm-has-admin-actions" : "",
  ]
    .filter(Boolean)
    .join(" ");

  return `
    <div id="approval-card-${escapeHTML(
      req.id
    )}" class="approval-card ${cardExtraCls}"${
    hasAdminDrawer ? ` onclick="toggleCardAdminActions(this, event)"` : ""
  }>
      <div style="font-size: 14px; margin-bottom: 12px; color: var(--text); line-height: 1.4;">${changesHtml}</div>
      <div class="approval-meta-box">
        <div>👤 Requested by: ${renderUserProfileLink(
          req.requested_by,
          requesterName
        )} (${escapeHTML(requesterId)})</div>
        <div>📅 ${dateStr}</div>
        ${
          req.status === "PENDING"
            ? `<div style="margin-top: 4px;">🗳️ Community Votes: <b style="color: var(--primary);">${voteCount} / ${getCommunityVoteThreshold()}</b></div>`
            : ""
        }
        ${approverDetailsHtml}
        ${revertDetailsHtml}
      </div>
      ${actionBarHtml}
      ${adminDrawerHtml}
    </div>`;
}

// --- SERVER-SIDE RPC BATCH LOADER ---
async function loadApprovalsBatch(forceStart = false, silentRefresh = false) {
  const activeTab = currentApprovalTab;
  const cache = approvalsCache[activeTab];
  const isFiltered = hasActiveApprovalFilters(activeTab);

  if (!forceStart && (isApprovalsLoading || !approvalsHasMore)) return;

  const thisSeq = ++approvalsRequestSeq;
  isApprovalsLoading = true;

  const renderCachedApprovalsFallback = () => {
    const contentEl = document.getElementById("approvals-content");
    const sentinelEl = document.getElementById("approvals-sentinel");

    if (isFiltered) {
      showOfflineToast(
        "Connect to internet to search & filter approvals.",
        true
      );
      if (contentEl) {
        contentEl.innerHTML = `
          <div class="list-empty" style="gap: 10px;">
            <span>📡 You are offline. Connect to the internet to search & filter approvals.</span>
            <button type="button" class="dm-btn dm-btn-secondary dm-btn-sm" onclick="resetApprovalsFilters()">Show Cached View</button>
          </div>`;
      }
      if (sentinelEl) sentinelEl.style.display = "none";
    } else {
      showOfflineToast("Showing cached approvals.", false);
      let savedHtml = "";
      try {
        const raw = localStorage.getItem(
          "dakmitra_approvals_cache_" + activeTab
        );
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && typeof parsed === "object" && parsed.html) {
            savedHtml = parsed.html;
            if (Array.isArray(parsed.items)) {
              parsed.items.forEach((req) => {
                if (req && req.id !== undefined && req.id !== null) {
                  approvalsItemsById.set(String(req.id), req);
                }
              });
            }
          } else {
            savedHtml = raw;
          }
        }
      } catch (_) {}
      if (contentEl) {
        contentEl.innerHTML =
          savedHtml ||
          `<div class="list-empty">📴 No internet connection and no cached ${activeTab} approvals saved yet.</div>`;
      }
      if (sentinelEl) {
        sentinelEl.style.display = "flex";
        sentinelEl.innerHTML = `<span style="color: var(--text-light); font-size: 13px;">📴 Offline cached view</span>`;
      }
    }
    approvalsHasMore = false;
    approvalsRealtimePending = false;
    isApprovalsLoading = false;
  };

  if (!navigator.onLine) {
    renderCachedApprovalsFallback();
    return;
  }

  const displayArea = document.getElementById("approvals-display-area");
  let contentDiv = document.getElementById("approvals-content");
  let sentinel = document.getElementById("approvals-sentinel");

  if (!contentDiv && displayArea) {
    displayArea.innerHTML = `
      <div id="approvals-content" style="padding: 4px;">
        ${getApprovalsSkeletonHTML(3)}
      </div>
      <div id="approvals-sentinel" style="min-height: 54px; display: flex; align-items: center; justify-content: center; padding: 10px;"></div>
    `;
    contentDiv = document.getElementById("approvals-content");
    sentinel = document.getElementById("approvals-sentinel");
    setupApprovalsObserver();
  }

  const pageToFetch = silentRefresh ? 0 : approvalsPage;
  const limitToFetch = silentRefresh
    ? Math.min(
        50,
        Math.max(
          APPROVALS_PAGE_SIZE,
          Math.max(1, approvalsPage) * APPROVALS_PAGE_SIZE
        )
      )
    : APPROVALS_PAGE_SIZE;
  const offsetToFetch = silentRefresh ? 0 : pageToFetch * APPROVALS_PAGE_SIZE;

  if (!silentRefresh) {
    if (pageToFetch === 0) {
      if (contentDiv && !contentDiv.querySelector(".approval-skeleton-card")) {
        contentDiv.innerHTML = getApprovalsSkeletonHTML(3);
      }
      if (sentinel) {
        sentinel.style.display = "flex";
        sentinel.innerHTML = "";
      }
    } else if (sentinel) {
      sentinel.style.display = "flex";
      sentinel.innerHTML = `
        <div class="approvals-loader-pill">
          <div class="approvals-spinner"></div>
          <span>Fetching more requests...</span>
        </div>`;
    }
  }

  try {
    await ensureSupabaseReady();

    if (!currentUserId) {
      const {
        data: { session },
      } = await supabaseClient.auth.getSession();
      currentUserId = session?.user?.id || null;
    }

    const { from: dateFromIso, to: dateToIso } = computeApprovalsDateBounds();
    const actionTypesParam =
      approvalsFilters.actionTypes.size > 0
        ? Array.from(approvalsFilters.actionTypes)
        : null;

    const rpcParams = {
      p_tab: activeTab,
      p_search: approvalsFilters.search.trim() || null,
      p_action_types: actionTypesParam,
      p_user_id: approvalsFilters.userId || null,
      p_user_role: approvalsFilters.userRole || "requested",
      p_date_from: dateFromIso,
      p_date_to: dateToIso,
      p_office: approvalsFilters.office.trim() || null,
      p_pin: approvalsFilters.pin.trim() || null,
      p_pending_scope:
        activeTab === "pending" ? approvalsFilters.pendingScope : "all",
      p_vote_progress:
        activeTab === "pending" ? approvalsFilters.voteProgress : "all",
      p_resolved_status:
        activeTab === "resolved" ? approvalsFilters.resolvedStatus : "all",
      p_approval_source:
        activeTab === "resolved" ? approvalsFilters.approvalSource : "all",
      p_only_mine:
        activeTab === "resolved" ? approvalsFilters.resolvedOnlyMine : false,
      p_sort: approvalsFilters.sort || "newest",
      p_limit: limitToFetch,
      p_offset: offsetToFetch,
    };

    const { data, error } = await supabaseClient.rpc(
      "search_edit_requests",
      rpcParams
    );
    if (error) throw error;

    // Discard stale responses from superseded searches/filters
    if (thisSeq !== approvalsRequestSeq || currentApprovalTab !== activeTab) {
      return;
    }

    const rows = Array.isArray(data) ? data : [];
    const totalCount = rows.length > 0 ? Number(rows[0].total_count || 0) : 0;
    approvalsTotalCount = totalCount;
    updateApprovalsSummaryStrip(totalCount);

    if (rows.length === 0) {
      approvalsHasMore = false;
      if (pageToFetch === 0) {
        approvalsCardSigs.clear();
        const emptyHtml = isFiltered
          ? `<div class="list-empty" style="gap: 10px;">
               <span>No ${activeTab} requests match your active filters.</span>
               <button type="button" class="dm-btn dm-btn-secondary dm-btn-sm" onclick="resetApprovalsFilters()">Reset Filters</button>
             </div>`
          : `<div class="list-empty">${
              activeTab === "pending"
                ? "No pending approvals! 🎉"
                : "No resolved requests yet."
            }</div>`;

        if (contentDiv && contentDiv.innerHTML !== emptyHtml) {
          contentDiv.innerHTML = emptyHtml;
        }

        if (!isFiltered) {
          cache.html = emptyHtml;
          cache.page = 1;
          cache.initialHasMore = false;
          cache.totalCount = 0;
          cache.loaded = true;
          try {
            localStorage.setItem(
              "dakmitra_approvals_cache_" + activeTab,
              JSON.stringify({ html: emptyHtml, items: [] })
            );
          } catch (_) {}
        }
      }
      if (sentinel) sentinel.style.display = "none";
      isApprovalsLoading = false;
      drainApprovalsRealtimePending();
      return;
    }

    const batchIdsOnPage = Array.from(
      new Set(
        rows
          .map((r) =>
            r.action_type === "ADD"
              ? String(r.proposed_data?.batch_id || "").trim()
              : ""
          )
          .filter(Boolean)
      )
    );
    const batchesMap = {};
    if (batchIdsOnPage.length > 0) {
      try {
        const { data: batchData } = await supabaseClient
          .from("upload_batches")
          .select(
            "id, description, reference_path, reference_name, reference_mime, reference_size"
          )
          .in("id", batchIdsOnPage);
        if (
          thisSeq !== approvalsRequestSeq ||
          currentApprovalTab !== activeTab
        ) {
          return;
        }
        if (Array.isArray(batchData)) {
          batchData.forEach((b) => {
            batchesMap[b.id] = b;
          });
        }
      } catch (_) {}
    }

    const fetchedSoFar = offsetToFetch + rows.length;
    if (rows.length < limitToFetch || fetchedSoFar >= totalCount) {
      approvalsHasMore = false;
      if (sentinel) {
        sentinel.style.display = "flex";
        sentinel.innerHTML = `<span style="color: var(--text-light); font-size: 13px;">End of requests</span>`;
      }
    } else {
      approvalsHasMore = true;
      if (sentinel) {
        sentinel.style.display = "flex";
        sentinel.innerHTML = "";
      }
    }

    const searchQ = approvalsFilters.search.trim();

    if (silentRefresh && contentDiv) {
      const anchor = captureApprovalsScrollAnchor(displayArea);
      reconcileApprovalsCards(contentDiv, rows, searchQ, batchesMap);
      restoreApprovalsScrollAnchor(displayArea, anchor);
      approvalsPage = Math.max(
        1,
        Math.ceil(limitToFetch / APPROVALS_PAGE_SIZE)
      );

      if (!isFiltered) {
        const cacheHtml = rows
          .map((req) => buildApprovalCardHTML(req, searchQ, batchesMap))
          .join("");
        cache.html = cacheHtml;
        cache.loaded = true;
        cache.initialHasMore = approvalsHasMore;
        cache.totalCount = totalCount;
        cache.page = approvalsPage;
        try {
          localStorage.setItem(
            "dakmitra_approvals_cache_" + activeTab,
            JSON.stringify({
              html: cacheHtml,
              items: rows.map((r) => ({
                id: r.id,
                post_office_id: r.post_office_id,
                action_type: r.action_type,
                proposed_data: r.proposed_data,
                original_data: r.original_data,
                status: r.status,
                po_address: r.po_address,
                po_office: r.po_office,
                po_pin: r.po_pin,
                po_is_deleted: r.po_is_deleted,
                requester_name: r.requester_name,
                vote_count: r.vote_count,
                can_office_admin: Boolean(r.can_office_admin),
              })),
            })
          );
        } catch (_) {}
      }
      isApprovalsLoading = false;
      drainApprovalsRealtimePending();
      return;
    }

    const html = rows
      .map((req) => {
        const cardHtml = buildApprovalCardHTML(req, searchQ, batchesMap);
        approvalsCardSigs.set(
          `approval-card-${req.id}`,
          getApprovalCardSignature(req, searchQ, batchesMap)
        );
        return cardHtml;
      })
      .join("");

    if (pageToFetch === 0) {
      if (contentDiv) {
        contentDiv.classList.remove("approvals-smooth-in");
        contentDiv.innerHTML = html;
        void contentDiv.offsetWidth;
        contentDiv.classList.add("approvals-smooth-in");
      }
      approvalsPage = 1;

      // Only cache unfiltered default view so offline snapshot stays clean
      if (!isFiltered) {
        cache.html = html;
        cache.loaded = true;
        cache.initialHasMore = approvalsHasMore;
        cache.totalCount = totalCount;
        cache.page = 1;
        try {
          localStorage.setItem(
            "dakmitra_approvals_cache_" + activeTab,
            JSON.stringify({
              html,
              items: rows.map((r) => ({
                id: r.id,
                post_office_id: r.post_office_id,
                action_type: r.action_type,
                proposed_data: r.proposed_data,
                original_data: r.original_data,
                status: r.status,
                po_address: r.po_address,
                po_office: r.po_office,
                po_pin: r.po_pin,
                po_is_deleted: r.po_is_deleted,
                requester_name: r.requester_name,
                vote_count: r.vote_count,
                can_office_admin: Boolean(r.can_office_admin),
              })),
            })
          );
        } catch (_) {}
      }
    } else {
      if (contentDiv) contentDiv.insertAdjacentHTML("beforeend", html);
      approvalsPage++;
    }

    isApprovalsLoading = false;
    drainApprovalsRealtimePending();
  } catch (err) {
    if (thisSeq !== approvalsRequestSeq) return;
    if (isNetworkError(err)) {
      renderCachedApprovalsFallback();
      return;
    }
    approvalsRealtimePending = false;
    isApprovalsLoading = false;
    if (contentDiv) {
      contentDiv.innerHTML = `<div class="list-empty" style="color: red;">Error loading requests: ${escapeHTML(
        err.message
      )}</div>`;
    }
  }
}

function setupApprovalsObserver() {
  const sentinel = document.getElementById("approvals-sentinel");
  const displayArea = document.getElementById("approvals-display-area");

  if (approvalsObserver) approvalsObserver.disconnect();

  approvalsObserver = new IntersectionObserver(
    (entries) => {
      if (
        entries[0].isIntersecting &&
        approvalsHasMore &&
        !isApprovalsLoading
      ) {
        loadApprovalsBatch(false);
      }
    },
    { root: displayArea, rootMargin: "200px", threshold: 0.1 }
  );

  if (sentinel) approvalsObserver.observe(sentinel);
}

function approveRequest(reqId) {
  if (!navigator.onLine) {
    showOfflineToast("Connect to internet to save changes.", true);
    return;
  }

  const req = approvalsItemsById.get(String(reqId)) || null;
  const actionType = req?.action_type || "";
  const isDelete = actionType === "DELETE";
  const threshold = getCommunityVoteThreshold();
  const currentVotes = Number(req?.vote_count || 0);
  const nextVotes = currentVotes + 1;
  const isEffApprAdmin = Boolean(isCurrentUserAdmin || req?.can_office_admin);
  const isFinalCommunityVote = !isEffApprAdmin && nextVotes >= threshold;

  let detailsHtml = "";
  if (req) {
    const prop = req.proposed_data || {};
    const orig = req.original_data || {};

    if (actionType === "ADD") {
      const isPrio = Number(prop.priority) >= 1;
      const isSeparatePhonetic =
        prop.allow_phonetic_dup === true ||
        String(prop.allow_phonetic_dup || "").toLowerCase() === "true";
      detailsHtml = `
        <div class="confirm-hero-box">
          <div class="confirm-hero-office">➕ ${escapeHTML(
            prop.Address || prop.address || "Unknown"
          )}</div>
          <div class="confirm-hero-meta">
            <span>🏢 ${escapeHTML(
              prop.Office || prop.office || "Unknown"
            )}</span>
            <span>•</span>
            <span>📍 ${escapeHTML(prop.Pin ?? prop.pin ?? "N/A")}</span>
            ${
              isPrio
                ? `<span class="confirm-pill is-priority">⚡ Priority</span>`
                : ""
            }
            ${
              isSeparatePhonetic
                ? `<span class="confirm-pill is-regular">✨ Separate Village</span>`
                : ""
            }
          </div>
        </div>`;
    } else if (actionType === "EDIT") {
      const oldD = req.original_data || {
        Address: req.po_address,
        Office: req.po_office,
        Pin: req.po_pin,
      };
      detailsHtml = `
        <div class="confirm-hero-box">
          ${renderConfirmDiffLine(
            "📮",
            oldD.Address || oldD.address,
            prop.Address || prop.address
          )}
          ${renderConfirmDiffLine(
            "🏢",
            oldD.Office || oldD.office,
            prop.Office || prop.office
          )}
          ${renderConfirmDiffLine(
            "📍",
            oldD.Pin ?? oldD.pin,
            prop.Pin ?? prop.pin
          )}
        </div>`;
    } else if (isDelete) {
      detailsHtml = `
        <div class="confirm-hero-box">
          <div class="confirm-hero-office" style="text-decoration:line-through; color:#dc2626;">🗑️ ${escapeHTML(
            req.po_address || orig.Address || "Unknown"
          )}</div>
          <div class="confirm-hero-meta">
            <span>🏢 ${escapeHTML(
              req.po_office || orig.Office || "Unknown"
            )}</span>
            <span>•</span>
            <span>📍 ${escapeHTML(req.po_pin ?? orig.Pin ?? "N/A")}</span>
          </div>
        </div>`;
    }

    detailsHtml += `
      <div class="confirm-stat-grid">
        <div class="confirm-stat-tile">
          <span>Requested By</span>
          <strong>${escapeHTML(req.requester_name || "Unknown User")}</strong>
        </div>
        <div class="confirm-stat-tile">
          <span>Community Votes</span>
          <strong>${currentVotes} / ${threshold}</strong>
        </div>
      </div>`;
  }

  const effectHtml = isEffApprAdmin
    ? `<div class="confirm-callout ${isDelete ? "is-warning" : "is-success"}">
         🛡️ <strong>Admin Approval:</strong> This ${
           isDelete ? "deletion" : "change"
         } will be applied immediately to the live database.
       </div>`
    : isFinalCommunityVote
    ? `<div class="confirm-callout ${isDelete ? "is-warning" : "is-success"}">
         ⚡ <strong>Final Vote (${nextVotes}/${threshold}):</strong> Your approval reaches the threshold and merges this ${
        isDelete ? "deletion" : "change"
      } immediately.
       </div>`
    : `<div class="confirm-callout is-info">
         🗳️ <strong>Community Vote:</strong> Your vote brings this request to <b>${nextVotes} / ${threshold}</b>.
       </div>`;

  const title = isEffApprAdmin
    ? isDelete
      ? "Admin: Approve Deletion?"
      : "Admin: Approve & Apply?"
    : isDelete
    ? "Vote to Approve Deletion?"
    : "Confirm Approval Vote?";

  const btnText = isEffApprAdmin
    ? isDelete
      ? "Approve Delete"
      : "Approve & Apply"
    : isFinalCommunityVote
    ? "Cast Final Vote"
    : "Cast Vote";

  showCustomConfirm(
    title,
    "Review the request details before confirming.",
    btnText,
    () => executeApproveRequest(reqId),
    {
      tone: isDelete ? "danger" : "verify",
      bodyHtml: detailsHtml + effectHtml,
    }
  );
}

async function executeApproveRequest(reqId) {
  if (!(await ensureOnline("Connect to internet to save changes."))) return;
  const card = document.getElementById("approval-card-" + reqId);
  if (card) card.style.display = "none";

  try {
    const { data, error } = await supabaseClient.rpc("submit_approval", {
      req_id: reqId,
    });
    if (error) throw error;

    if (data === "APPROVED") {
      showToast("✅ Request approved and executed! (+2 pts)");
      await fetchAllPostOffices(true);
    } else {
      showToast("👍 Vote recorded! (+2 pts)");
      const trackedId =
        typeof getTrackedOfficeId === "function" ? getTrackedOfficeId() : null;
      const req = approvalsItemsById.get(String(reqId)) || null;
      if (
        trackedId &&
        req &&
        typeof officeAdminNotifState !== "undefined" &&
        !officeAdminNotifState.votedRequestIds.has(String(reqId))
      ) {
        const propOffId = Number(req.proposed_data?.office_id);
        const poRow =
          req.post_office_id !== undefined && req.post_office_id !== null
            ? (cachedPostOffices || []).find(
                (r) => String(r.id) === String(req.post_office_id)
              )
            : null;
        const touchesTracked =
          (Number.isFinite(propOffId) && propOffId === trackedId) ||
          (poRow && Number(poRow.office_id) === trackedId);
        if (touchesTracked) {
          officeAdminNotifState.votedRequestIds.add(String(reqId));
          officeAdminNotifState.pendingCount = Math.max(
            0,
            officeAdminNotifState.pendingCount - 1
          );
          if (typeof updateOfficeAdminNotifBadges === "function") {
            updateOfficeAdminNotifBadges();
          }
        }
      }
      if (typeof officeActivityModalState !== "undefined") {
        officeActivityModalState.loaded = false;
      }
    }
    if (typeof invalidateContributionsCache === "function") {
      invalidateContributionsCache();
    }
    window.scheduleContribMilestoneCheck?.(350);
    invalidateApprovalsCache();
    refreshApprovalsInPlace();
  } catch (err) {
    if (card) card.style.display = "block";
    alert(err.message);
  }
}

async function rejectRequest(reqId) {
  showCustomConfirm(
    "Reject Request?",
    "Are you sure you want to reject and close this community request?",
    "Reject",
    async () => {
      if (!(await ensureOnline("Connect to internet to save changes."))) return;
      const card = document.getElementById("approval-card-" + reqId);
      if (card) card.style.display = "none";

      try {
        const { error } = await supabaseClient.rpc("reject_request", {
          req_id: reqId,
        });
        if (error) throw error;
        showToast("❌ Request rejected and closed.");
        invalidateApprovalsCache();
        refreshApprovalsInPlace();
      } catch (err) {
        if (card) card.style.display = "block";
        alert(err.message);
      }
    }
  );
}

async function deleteOwnRequest(reqId) {
  showCustomConfirm(
    "Delete Your Request?",
    "Are you sure you want to withdraw and delete this pending request?",
    "Delete Request",
    async () => {
      if (!(await ensureOnline("Connect to internet to save changes."))) return;
      const card = document.getElementById("approval-card-" + reqId);
      if (card) card.style.display = "none";

      try {
        const { data: deletedRows, error } = await supabaseClient
          .from("edit_requests")
          .delete()
          .eq("id", reqId)
          .eq("status", "PENDING")
          .select("id");

        if (error) throw error;

        if (!deletedRows || deletedRows.length === 0) {
          showToast(
            "ℹ️ This request was already resolved and could not be deleted.",
            "info"
          );
        } else {
          showToast("🗑️ Your request has been deleted.");
        }
        invalidateApprovalsCache();
        refreshApprovalsInPlace();
      } catch (err) {
        if (card) card.style.display = "block";
        alert("Error deleting request: " + err.message);
      }
    }
  );
}

// --- ADMIN UNDO APPROVED CHANGE (ADD / EDIT / DELETE) ---
function undoApprovedRequest(reqId) {
  if (!isCurrentUserAdmin && !isCurrentUserSuperadmin) {
    return showToast("🚫 Admin privileges required.", "warning");
  }
  if (!navigator.onLine) {
    showOfflineToast("Connect to internet to undo this change.", true);
    return;
  }

  const req = approvalsItemsById.get(String(reqId));
  if (!req || req.status !== "APPROVED") return;

  const prop = req.proposed_data || {};
  const orig = req.original_data || {};
  const actionType = req.action_type;
  const liveRow = (cachedPostOffices || []).find(
    (r) => String(r.id) === String(req.post_office_id)
  );

  const curAddr = liveRow?.Address || req.po_address || "";
  const curOff = liveRow?.Office || req.po_office || "";
  const curPin = liveRow?.Pin ?? req.po_pin ?? "";

  let title = "Undo Approved Change?";
  let message = "Review what will be reverted before confirming.";
  let confirmBtnText = "Undo Change";
  let tone = "danger";
  let previewHtml = "";
  let driftWarningHtml = "";

  if (actionType === "ADD") {
    title = "Undo Added Address?";
    confirmBtnText = "Undo Add";
    tone = "danger";
    const propAddr = prop.Address || prop.address || curAddr;
    const propOff = prop.Office || prop.office || curOff;

    previewHtml = `
      <div class="confirm-hero-box">
        <div class="confirm-hero-office" style="text-decoration:line-through; color:#dc2626;">🗑️ ${escapeHTML(
          curAddr || propAddr || "Unknown"
        )}</div>
        <div class="confirm-hero-meta">
          <span>🏢 ${escapeHTML(curOff || propOff || "Unknown")}</span>
          <span>•</span>
          <span>📍 ${escapeHTML(curPin || prop.Pin || "N/A")}</span>
        </div>
      </div>`;

    if (
      curAddr &&
      propAddr &&
      (curAddr.toLowerCase() !== String(propAddr).toLowerCase() ||
        (curOff &&
          propOff &&
          curOff.toLowerCase() !== String(propOff).toLowerCase()))
    ) {
      driftWarningHtml = `
        <div class="confirm-callout is-warning">
          ⚠️ <strong>Modified Since Added:</strong> This record was later edited to <b>${escapeHTML(
            curAddr
          )}</b> (${escapeHTML(
        curOff
      )}). Undoing will remove the current record.
        </div>`;
    }
  } else if (actionType === "DELETE") {
    title = "Restore Deleted Address?";
    confirmBtnText = "Restore Address";
    tone = "verify";
    const restoreAddr = req.po_address || orig.Address || "Unknown";
    const restoreOff = req.po_office || orig.Office || "Unknown";
    const restorePin = req.po_pin ?? orig.Pin ?? "N/A";

    previewHtml = `
      <div class="confirm-hero-box">
        <div class="confirm-hero-office">♻️ ${escapeHTML(restoreAddr)}</div>
        <div class="confirm-hero-meta">
          <span>🏢 ${escapeHTML(restoreOff)}</span>
          <span>•</span>
          <span>📍 ${escapeHTML(restorePin)}</span>
        </div>
      </div>`;
  } else if (actionType === "EDIT") {
    title = "Undo Record Edit?";
    confirmBtnText = "Revert Edit";
    tone = "priority";

    const targetAddr = orig.Address || orig.address || "";
    const targetOff = orig.Office || orig.office || "";
    const targetPin = orig.Pin ?? orig.pin ?? "";

    previewHtml = targetAddr
      ? `<div class="confirm-hero-box">
           ${renderConfirmDiffLine("📮", curAddr, targetAddr)}
           ${renderConfirmDiffLine("🏢", curOff, targetOff)}
           ${renderConfirmDiffLine("📍", curPin, targetPin)}
         </div>`
      : `<div class="confirm-hero-box">
           <div class="confirm-hero-office">↩️ Revert ${escapeHTML(
             curAddr || "this record"
           )}</div>
           <div class="confirm-hero-meta">Restores exact values saved in Record History before this edit.</div>
         </div>`;

    const propAddr = prop.Address || prop.address || "";
    const propOff = prop.Office || prop.office || "";
    if (
      curAddr &&
      propAddr &&
      (curAddr.toLowerCase() !== String(propAddr).toLowerCase() ||
        (curOff &&
          propOff &&
          curOff.toLowerCase() !== String(propOff).toLowerCase()))
    ) {
      driftWarningHtml = `
        <div class="confirm-callout is-warning">
          ⚠️ <strong>Newer Edit Detected:</strong> This record was edited again after this request (currently <b>${escapeHTML(
            curAddr
          )}</b> in <b>${escapeHTML(
        curOff
      )}</b>). Reverting will overwrite those later changes.
        </div>`;
    }
  }

  const bodyHtml = `
    ${previewHtml}
    ${driftWarningHtml}
    <div class="input-group" style="margin-bottom: 0;">
      <label for="undo-reason-input" style="font-size: 11.5px; margin-bottom: 5px;">Reason for Undo (Optional)</label>
      <input
        type="text"
        id="undo-reason-input"
        maxlength="200"
        placeholder="e.g. Wrong office mapping / accidental delete"
        autocomplete="off"
        style="padding: 10px 12px; font-size: 13px;"
      />
    </div>
    <div class="confirm-callout is-info">
      🕒 <strong>Full Audit Preserved:</strong> No history is deleted. This undo is recorded as a new entry in Record History.
    </div>
  `;

  let reasonDraft = "";
  showCustomConfirm(
    title,
    message,
    confirmBtnText,
    () => executeUndoApprovedRequest(reqId, reasonDraft),
    {
      tone,
      bodyHtml,
      onReady: ({ bodyEl }) => {
        const input = bodyEl?.querySelector("#undo-reason-input");
        if (input) {
          input.addEventListener("input", () => {
            reasonDraft = input.value.trim();
          });
        }
      },
    }
  );
}

async function executeUndoApprovedRequest(reqId, reason = "") {
  if (!isCurrentUserAdmin && !isCurrentUserSuperadmin) return;
  if (!(await ensureOnline("Connect to internet to undo this change."))) return;

  showToast("⏳ Undoing change...", "info");
  try {
    const { data, error } = await supabaseClient.rpc(
      "admin_undo_edit_request",
      {
        p_req_id: reqId,
        p_reason: reason || null,
      }
    );
    if (error) throw error;

    if (data?.post_office_id) {
      localStorage.removeItem("dakmitra_history_" + data.post_office_id);
      if (data.is_deleted === true) {
        removeLocalPostOffice(data.post_office_id);
      } else if (data.row) {
        upsertLocalPostOffice(data.row);
      }
    }

    invalidateApprovalsCache();
    if (typeof onLearnDatabaseUpdated === "function") onLearnDatabaseUpdated();
    refreshApprovalsInPlace();

    const toastMsg =
      data?.revert_action === "UNDO_DELETE"
        ? "♻️ Deleted address restored & logged in history!"
        : data?.revert_action === "UNDO_ADD"
        ? "↩️ Added address removed & logged in history!"
        : "↩️ Edit reverted & logged in history!";
    showToast(toastMsg, "success");
  } catch (err) {
    alert("Could not undo change: " + err.message);
  }
}

// --- ADMIN RE-OPEN REJECTED REQUEST ---
function reopenRejectedRequest(reqId) {
  if (!isCurrentUserAdmin && !isCurrentUserSuperadmin) {
    return showToast("🚫 Admin privileges required.", "warning");
  }
  if (!navigator.onLine) {
    showOfflineToast("Connect to internet to re-open this request.", true);
    return;
  }

  const req = approvalsItemsById.get(String(reqId));
  const prop = req?.proposed_data || {};
  const labelAddr =
    prop.Address ||
    prop.address ||
    req?.po_address ||
    req?.original_data?.Address ||
    "this request";

  showCustomConfirm(
    "Re-open Rejected Request?",
    `Move "${labelAddr}" back to the Pending queue so colleagues or an Admin can approve it?`,
    "Re-open Request",
    async () => {
      if (!(await ensureOnline("Connect to internet to re-open request."))) {
        return;
      }
      try {
        const { error } = await supabaseClient.rpc(
          "admin_reopen_rejected_request",
          { p_req_id: reqId }
        );
        if (error) throw error;

        invalidateApprovalsCache();
        refreshApprovalsInPlace();
        showToast("🔄 Request moved back to Pending!", "success");
      } catch (err) {
        alert("Could not re-open request: " + err.message);
      }
    },
    { tone: "primary" }
  );
}

// --- ADMIN BATCH UNDO (SHARED BY APPROVALS & RECORD HISTORY) ---
async function undoUploadBatch(batchId, options = {}) {
  if (!isCurrentUserAdmin && !isCurrentUserSuperadmin) {
    return showToast("🚫 Admin privileges required.", "warning");
  }
  const cleanBatchId = String(batchId || "").trim();
  if (!cleanBatchId) return;

  if (!(await ensureOnline("Connect to internet to inspect upload batch."))) {
    return;
  }

  showToast(`⏳ Loading batch ${cleanBatchId}...`, "info");
  try {
    const { data: preview, error } = await supabaseClient.rpc(
      "admin_get_batch_undo_preview",
      { p_batch_id: cleanBatchId }
    );
    if (error) throw error;

    if (preview?.reverted_at) {
      return showToast(
        `ℹ️ Batch ${cleanBatchId} has already been undone.`,
        "info"
      );
    }

    const activeCount = Number(preview?.active_count || 0);
    if (activeCount <= 0) {
      return showToast(
        `ℹ️ No active addresses remain in batch ${cleanBatchId}.`,
        "info"
      );
    }

    const samples = Array.isArray(preview.samples) ? preview.samples : [];
    const sampleChipsHtml = samples
      .map(
        (s) => `<span class="confirm-chip is-dup">🗑️ ${escapeHTML(s)}</span>`
      )
      .join("");
    const extraCount = Math.max(0, activeCount - samples.length);
    const extraChipHtml =
      extraCount > 0
        ? `<span class="confirm-chip">+${extraCount} more</span>`
        : "";

    const dtStr = preview.created_at
      ? new Date(preview.created_at).toLocaleString("en-IN", {
          dateStyle: "medium",
          timeStyle: "short",
        })
      : "";

    const editedWarnHtml =
      Number(preview.edited_since_upload_count || 0) > 0
        ? `<div class="confirm-callout is-warning">
             ⚠️ <strong>${preview.edited_since_upload_count} ${
            preview.edited_since_upload_count === 1
              ? "address was"
              : "addresses were"
          } edited after upload</strong> and will also be soft-deleted.
           </div>`
        : "";

    const bodyHtml = `
      <div class="confirm-hero-box">
        <div class="confirm-hero-office">📦 Batch ${escapeHTML(
          preview.id
        )}</div>
        <div class="confirm-hero-meta">
          <span>👤 ${escapeHTML(preview.created_by_name || "Admin")}</span>
          ${dtStr ? `<span>•</span><span>📅 ${escapeHTML(dtStr)}</span>` : ""}
        </div>
        ${
          preview.file_name || preview.target_office
            ? `<div class="confirm-hero-meta" style="margin-top:2px;">
                 ${
                   preview.file_name
                     ? `<span>📄 ${escapeHTML(preview.file_name)}</span>`
                     : ""
                 }
                 ${
                   preview.target_office
                     ? `<span>🏢 ${escapeHTML(preview.target_office)}</span>`
                     : ""
                 }
               </div>`
            : ""
        }
      </div>

      <div class="confirm-stat-grid">
        <div class="confirm-stat-tile">
          <span>Active to Remove</span>
          <strong style="color:#dc2626;">${activeCount}</strong>
        </div>
        <div class="confirm-stat-tile">
          <span>Already Deleted</span>
          <strong>${Number(preview.already_deleted_count || 0)}</strong>
        </div>
        ${
          preview.description
            ? `<div class="confirm-stat-tile is-full">
                 <span>Batch Description</span>
                 <strong style="font-size:12.5px;">📝 ${escapeHTML(
                   preview.description
                 )}</strong>
               </div>`
            : ""
        }
      </div>

      ${editedWarnHtml}

      ${
        sampleChipsHtml
          ? `<div class="confirm-chips-section">
               <span class="confirm-chips-label">Addresses in This Batch</span>
               <div class="confirm-chips-wrap">${sampleChipsHtml}${extraChipHtml}</div>
             </div>`
          : ""
      }

      <div class="input-group" style="margin-bottom: 0;">
        <label for="undo-batch-reason-input" style="font-size: 11.5px; margin-bottom: 5px;">Reason for Batch Undo (Optional)</label>
        <input
          type="text"
          id="undo-batch-reason-input"
          maxlength="200"
          placeholder="e.g. Uploaded to wrong office / bad Excel sheet"
          autocomplete="off"
          style="padding: 10px 12px; font-size: 13px;"
        />
      </div>

      <div class="confirm-callout is-info">
        🕒 Soft-deletes all ${activeCount} active ${
      activeCount === 1 ? "address" : "addresses"
    } and records an Undo Batch entry in Record History.
      </div>
    `;

    let reasonDraft = "";
    showCustomConfirm(
      `Undo Entire Batch (${activeCount})?`,
      "All active addresses uploaded in this batch will be soft-deleted.",
      `Undo ${activeCount} ${activeCount === 1 ? "Address" : "Addresses"}`,
      () => executeUndoUploadBatch(cleanBatchId, reasonDraft, options),
      {
        tone: "danger",
        bodyHtml,
        onReady: ({ bodyEl }) => {
          const input = bodyEl?.querySelector("#undo-batch-reason-input");
          if (input) {
            input.addEventListener("input", () => {
              reasonDraft = input.value.trim();
            });
          }
        },
      }
    );
  } catch (err) {
    alert("Could not load batch preview: " + err.message);
  }
}

async function executeUndoUploadBatch(batchId, reason = "", options = {}) {
  if (!isCurrentUserAdmin && !isCurrentUserSuperadmin) return;
  if (!(await ensureOnline("Connect to internet to undo this batch."))) return;

  showToast(`⏳ Undoing batch ${batchId}...`, "info");
  try {
    const { data, error } = await supabaseClient.rpc(
      "admin_undo_upload_batch",
      {
        p_batch_id: batchId,
        p_reason: reason || null,
      }
    );
    if (error) throw error;

    const revertedIds = Array.isArray(data?.reverted_ids)
      ? data.reverted_ids
      : [];
    revertedIds.forEach((id) => {
      localStorage.removeItem("dakmitra_history_" + id);
      removeLocalPostOffice(id);
    });

    if (typeof pastBatchSummaryCache !== "undefined") {
      pastBatchSummaryCache.delete(batchId);
    }
    if (typeof refViewerBatchAddrCache !== "undefined") {
      refViewerBatchAddrCache.delete(batchId);
    }
    if (typeof fetchPostOfficeRefIndexBackground === "function") {
      fetchPostOfficeRefIndexBackground(true);
    }

    invalidateApprovalsCache();
    if (typeof onLearnDatabaseUpdated === "function") onLearnDatabaseUpdated();

    if (
      document.getElementById("view-approvals")?.classList.contains("active")
    ) {
      refreshApprovalsInPlace();
    }

    if (typeof options.onComplete === "function") {
      options.onComplete(data);
    }

    const cnt = Number(data?.reverted_count || revertedIds.length);
    showToast(
      `↩️ Batch ${batchId} undone (${cnt} ${
        cnt === 1 ? "address" : "addresses"
      } removed)!`,
      "success"
    );
  } catch (err) {
    alert("Could not undo batch: " + err.message);
  }
}
