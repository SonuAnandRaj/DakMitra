// =========================================================
// 07-DIRECTORY-STAFF.JS — Directory, Action Bar, Staff CRUD & Quick Modals
// =========================================================

// --- DIRECTORY RENDERING, FULL SEARCH & UNIVERSAL FILTERING ---
const DIRECTORY_FILTER_TYPES = ["office", "priority", "regular", "unverified"];
const DIRECTORY_CHIP_COLLAPSE_LIMIT = 24;
const DIRECTORY_CHIP_COLLAPSE_MIN_TOTAL = 29; // Avoid hiding just 1-4 chips
let directoryActiveFilters = new Set();
let directoryRefOnly = false;
let directoryActiveCleanQuery = "";
const directoryExpandedOffices = new Set();

function canCollapseDirectoryOfficeChips(addressCount) {
  return (
    addressCount >= DIRECTORY_CHIP_COLLAPSE_MIN_TOTAL &&
    !hasActiveDirectorySearch() &&
    !hasActiveDirectoryUniversalFilter()
  );
}

function isDirectoryOfficeChipsExpanded(officeKey, addressCount) {
  if (!canCollapseDirectoryOfficeChips(addressCount)) return true;
  return directoryExpandedOffices.has(String(officeKey || "").toLowerCase());
}

function buildDirectoryChipHTML(
  item,
  fallbackOffice,
  fallbackPin,
  activeQuery
) {
  const addressText = typeof item === "object" ? item.Address : item;
  const recordId = typeof item === "object" ? item.id : "";
  const officeName = typeof item === "object" ? item.Office : fallbackOffice;
  const pinVal = typeof item === "object" ? item.Pin : fallbackPin;
  const isPriority = typeof item === "object" && Number(item.priority) >= 1;
  const officeType =
    typeof item === "object" && item.officeType !== undefined
      ? item.officeType
      : detectOfficeType(addressText);

  const addressDisplayHtml =
    activeQuery && item?.matches?.length
      ? highlightText(addressText, item.matches, "Address", activeQuery)
      : escapeHTML(addressText);

  if (officeType) {
    return `<span class="directory-address-chip clickable-office-chip" onclick="openDirectoryChipActions(this)" data-record-id="${escapeHTML(
      recordId
    )}" data-address="${escapeHTML(addressText)}" data-office="${escapeHTML(
      officeName
    )}" data-pin="${escapeHTML(
      pinVal || ""
    )}" title="Tap for options">📮 ${addressDisplayHtml}${
      isPriority ? " ⚡" : ""
    }</span>`;
  }
  if (isPriority) {
    return `<span class="directory-address-chip priority-address-chip" onclick="openDirectoryChipActions(this)" data-record-id="${escapeHTML(
      recordId
    )}" data-address="${escapeHTML(addressText)}" data-office="${escapeHTML(
      officeName
    )}" data-pin="${escapeHTML(
      pinVal || ""
    )}" title="Priority Address (Shared) • Tap for options">⚡ ${addressDisplayHtml}</span>`;
  }
  if (typeof item === "object" && Number(item.priority) === -1) {
    return `<span class="directory-address-chip unverified-address-chip" onclick="openDirectoryChipActions(this)" data-record-id="${escapeHTML(
      recordId
    )}" data-address="${escapeHTML(addressText)}" data-office="${escapeHTML(
      officeName
    )}" data-pin="${escapeHTML(
      pinVal || ""
    )}" title="Unverified bulk entry • Tap to verify or edit">${addressDisplayHtml}</span>`;
  }
  return `<span class="directory-address-chip verified-address-chip" onclick="openDirectoryChipActions(this)" data-record-id="${escapeHTML(
    recordId
  )}" data-address="${escapeHTML(addressText)}" data-office="${escapeHTML(
    officeName
  )}" data-pin="${escapeHTML(
    pinVal || ""
  )}" title="Verified Address • Tap for options">${addressDisplayHtml}</span>`;
}

function toggleDirectoryCardExpand(officeKey, btnEl = null) {
  const key = String(officeKey || "").toLowerCase();
  if (!key) return;
  closeAllDirectoryActionTrays();
  if (btnEl && typeof btnEl.blur === "function") btnEl.blur();

  const willExpand = !directoryExpandedOffices.has(key);
  if (willExpand) {
    directoryExpandedOffices.add(key);
  } else {
    directoryExpandedOffices.delete(key);
  }

  if (navigator.vibrate) navigator.vibrate(14);

  const displayArea = document.getElementById("directory-display-area");
  const cardEl =
    btnEl?.closest(".directory-card") ||
    displayArea?.querySelector(
      `.directory-card[data-office-key="${CSS.escape(key)}"]`
    );
  const listEl = cardEl?.querySelector(".directory-address-list");
  const expandBtn = btnEl || listEl?.querySelector(".dir-chip-expand-btn");
  const data = directoryFilteredData.find(
    (g) => String(g.office || "").toLowerCase() === key
  );

  if (
    displayArea &&
    cardEl &&
    listEl &&
    expandBtn &&
    data &&
    directoryViewMode === "cards"
  ) {
    const addressList = Array.isArray(data.addresses) ? data.addresses : [];
    const activeQuery = directoryActiveCleanQuery;
    const smartSuffix = directoryActiveSmartOfficeFilter?.suffix || "";
    const prevScrollTop = displayArea.scrollTop;
    const areaTop = displayArea.getBoundingClientRect().top;
    const cardTopBefore = cardEl.getBoundingClientRect().top;

    const existingChips = listEl.querySelectorAll(".directory-address-chip");
    if (willExpand) {
      if (existingChips.length < addressList.length) {
        const extraHtml = addressList
          .slice(existingChips.length)
          .map((item) =>
            buildDirectoryChipHTML(item, data.office, data.pin, activeQuery)
          )
          .join("");
        expandBtn.insertAdjacentHTML("beforebegin", extraHtml);
      }
      expandBtn.classList.add("is-expanded");
      expandBtn.textContent = "Show less ▴";
    } else {
      for (
        let i = existingChips.length - 1;
        i >= DIRECTORY_CHIP_COLLAPSE_LIMIT;
        i--
      ) {
        existingChips[i].remove();
      }
      const hiddenCount = Math.max(
        0,
        addressList.length - DIRECTORY_CHIP_COLLAPSE_LIMIT
      );
      expandBtn.classList.remove("is-expanded");
      expandBtn.textContent = `Show ${hiddenCount} more ▾`;
    }

    directoryDomPatchState.cardSigs.set(
      key,
      getDirectoryCardSignature(data, activeQuery, smartSuffix, "cards")
    );

    const lockScroll = () => {
      if (willExpand || cardTopBefore >= areaTop) {
        displayArea.scrollTop = prevScrollTop;
      } else {
        const delta = cardEl.getBoundingClientRect().top - areaTop - 4;
        displayArea.scrollTop = Math.max(0, displayArea.scrollTop + delta);
      }
      if (typeof directoryHeroController !== "undefined") {
        directoryHeroController.syncScrollPosition?.();
      }
    };

    lockScroll();
    requestAnimationFrame(lockScroll);
    return;
  }

  applyDirectoryFilters({
    preserveScroll: true,
    minPages: Math.max(1, directoryCurrentPage),
  });
}

function hasActiveDirectoryUniversalFilter() {
  return directoryActiveFilters.size > 0 || directoryRefOnly;
}
let directoryActiveSmartOfficeFilter = null;
let directorySearchDebounceTimer = null;
let directoryQuotaTimer = null;
let lastTrackedDirectoryLookupKey = "";
let lastDirectoryQuotaPromptMs = 0;

function buildCurrentDirectoryLookupKey() {
  const { rawInput, filterVal, filterOffice, filterPin } =
    getDirectorySearchState();
  if (rawInput.length < 2 && !filterOffice && !filterPin) return "";
  return `${rawInput.toLowerCase()}|${filterVal}|${filterOffice.toLowerCase()}|${filterPin.toLowerCase()}`;
}

function getDirectoryQuotaLockState() {
  if (
    typeof getUsagePlansConfig !== "function" ||
    typeof getQuotaSnapshot !== "function" ||
    !currentUserId
  ) {
    return null;
  }
  const cfg = getUsagePlansConfig();
  if (cfg.mode !== "hard_limit") return null;
  const snap = getQuotaSnapshot();
  if (snap.isExempt) return null;
  if (snap.offlineLocked || snap.buckets?.lookups?.exhausted) {
    return snap;
  }
  return null;
}

function openDirectoryQuotaSheet() {
  if (typeof openSearchQuotaSheet === "function") {
    return openSearchQuotaSheet("lookups", "Daily Lookups");
  }
  if (typeof getQuotaSnapshot !== "function") return;
  const snap = getQuotaSnapshot();
  const b = snap.buckets?.lookups || { used: 0, limit: 0 };
  const payload = snap.offlineLocked
    ? {
        reason: "OFFLINE_VERIFY_REQUIRED",
        bucket: "lookups",
        message: snap.offlineReason,
        snapshot: snap,
      }
    : {
        reason: "QUOTA_EXCEEDED",
        bucket: "lookups",
        label: "Daily Lookups",
        used: b.used,
        limit: b.limit,
        refillText: snap.refillText,
        snapshot: snap,
      };
  if (typeof window.onQuotaBlocked === "function") {
    window.onQuotaBlocked(payload);
  } else {
    showToast(
      snap.offlineLocked
        ? `📴 ${snap.offlineReason}`
        : `⏳ Daily Lookups quota reached (${b.used}/${b.limit}). Refills in ${snap.refillText}.`,
      "warning"
    );
  }
}

function renderDirectoryQuotaBlockedCard(snap) {
  const contentDiv = ensureDirectoryShellMounted();
  const sentinel = document.getElementById("directory-sentinel");
  if (!contentDiv) return;

  directoryDomPatchState.mode = "empty";
  directoryDomPatchState.emptySig = "";
  directoryDomPatchState.cardOrder = [];
  directoryDomPatchState.cardSigs.clear();
  directoryCurrentPage = 0;
  if (sentinel) sentinel.style.display = "none";

  const b = snap?.buckets?.lookups || { used: 0, limit: 0 };
  const msg = snap?.offlineLocked
    ? `📴 ${escapeHTML(
        snap.offlineReason ||
          "Connect briefly to the internet to refresh your quota."
      )}`
    : `⏳ Daily lookup limit reached (${escapeHTML(
        String(b.used)
      )}/${escapeHTML(String(b.limit))}). Refills in ${escapeHTML(
        snap?.refillText || "midnight IST"
      )}.`;

  contentDiv.innerHTML = `
    <div class="list-empty" style="gap: 10px;">
      <span>${msg}</span>
      <div style="display:flex; gap:8px; flex-wrap:wrap; justify-content:center;">
        <button type="button" class="dm-btn dm-btn-primary dm-btn-sm" onclick="openDirectoryQuotaSheet()">⭐ View Plan &amp; Quota</button>
        <button type="button" class="dm-btn dm-btn-secondary dm-btn-sm" onclick="resetAllDirectorySearchAndFilters(false)">Clear Search</button>
      </div>
    </div>`;

  const displayArea = document.getElementById("directory-display-area");
  if (displayArea) displayArea.scrollTop = 0;
}

function commitDirectoryQuotaLookup(keyOverride = null) {
  clearTimeout(directoryQuotaTimer);
  directoryQuotaTimer = null;
  if (typeof trackAndCheckQuota !== "function") return;
  const key =
    keyOverride !== null ? keyOverride : buildCurrentDirectoryLookupKey();
  if (!key || key === lastTrackedDirectoryLookupKey) return;
  const res = trackAndCheckQuota("directory", 1);
  if (res && res.allowed !== false) {
    lastTrackedDirectoryLookupKey = key;
  }
}

function scheduleDirectoryQuotaCommit(lookupKey, delayMs = 900) {
  clearTimeout(directoryQuotaTimer);
  directoryQuotaTimer = null;
  if (!lookupKey || lookupKey === lastTrackedDirectoryLookupKey) return;
  directoryQuotaTimer = setTimeout(
    () => commitDirectoryQuotaLookup(lookupKey),
    delayMs
  );
}

function bindDirectoryQuotaListeners() {
  const dirArea = document.getElementById("directory-display-area");
  if (!dirArea || dirArea.dataset.quotaBound === "1") return;
  dirArea.dataset.quotaBound = "1";
  dirArea.addEventListener(
    "scroll",
    () => {
      if (!directoryQuotaTimer) return;
      if (dirArea.scrollTop > 10) commitDirectoryQuotaLookup();
    },
    { passive: true }
  );
  dirArea.addEventListener(
    "pointerdown",
    (e) => {
      if (
        e.target.closest(
          ".directory-address-chip, .directory-card, .dir-table-row"
        )
      ) {
        commitDirectoryQuotaLookup();
      }
    },
    { passive: true }
  );
}
window.bindDirectoryQuotaListeners = bindDirectoryQuotaListeners;
bindDirectoryQuotaListeners();

let directoryViewMode = "cards";

function setDirectoryViewMode(mode, shouldRender = true) {
  directoryViewMode = mode === "table" ? "table" : "cards";
  document
    .getElementById("dir-view-cards-btn")
    ?.classList.toggle("active", directoryViewMode === "cards");
  document
    .getElementById("dir-view-table-btn")
    ?.classList.toggle("active", directoryViewMode === "table");
  document
    .getElementById("dir-view-mode-switch")
    ?.classList.toggle("is-table", directoryViewMode === "table");

  closeAllDirectoryActionTrays();
  if (shouldRender) {
    if (navigator.vibrate) navigator.vibrate(15);
    applyDirectoryFilters({ preserveScroll: false, minPages: 1 });
  }
}

function getDirectorySearchState() {
  const rawInput =
    document.getElementById("directory-filter-input")?.value.trim() || "";
  const filterVal =
    document.querySelector('input[name="dirSearchFilter"]:checked')?.value ||
    "all";
  const filterOffice = getLockedOfficeInputValue("dir-filter-office");
  const filterPin =
    document.getElementById("dir-filter-pin")?.value.trim() || "";

  return { rawInput, filterVal, filterOffice, filterPin };
}

function hasActiveDirectorySearch() {
  const { rawInput, filterVal, filterOffice, filterPin } =
    getDirectorySearchState();
  return Boolean(
    rawInput ||
      filterVal !== "all" ||
      filterOffice ||
      filterPin ||
      directoryActiveSmartOfficeFilter
  );
}

function getDirectoryBatchSize() {
  return hasActiveDirectoryUniversalFilter() || hasActiveDirectorySearch()
    ? 10
    : DIRECTORY_PAGE_SIZE;
}

// getDirectoryItemFlags() is shared in 02-utils.js
function matchesCategoryFilterSet(item, filterSet) {
  if (!filterSet || filterSet.size === 0) return true;
  const { isOffice, isPriority, isUnverified, isRegular } =
    getDirectoryItemFlags(item);
  if (filterSet.has("office") && isOffice) return true;
  if (filterSet.has("priority") && isPriority) return true;
  if (filterSet.has("regular") && isRegular) return true;
  if (filterSet.has("unverified") && isUnverified) return true;
  return false;
}

function syncModalCategoryChipsUI(items, filterSet, prefix) {
  let officeCount = 0;
  let priorityCount = 0;
  let regularCount = 0;
  let unverifiedCount = 0;

  for (let i = 0; i < items.length; i++) {
    const { isOffice, isPriority, isRegular, isUnverified } =
      getDirectoryItemFlags(items[i]);
    if (isOffice) officeCount++;
    if (isPriority) priorityCount++;
    if (isRegular) regularCount++;
    if (isUnverified) unverifiedCount++;
  }

  const counts = {
    all: items.length,
    office: officeCount,
    priority: priorityCount,
    regular: regularCount,
    unverified: unverifiedCount,
  };

  Object.entries(counts).forEach(([key, val]) => {
    const countEl = document.getElementById(`${prefix}-count-${key}`);
    if (countEl) countEl.textContent = val;
    const chipEl = document.getElementById(`${prefix}-chip-${key}`);
    if (!chipEl) return;
    if (key === "all") {
      chipEl.classList.toggle("active", filterSet.size === 0);
    } else {
      chipEl.classList.toggle("active", filterSet.has(key));
      chipEl.classList.toggle("is-empty", val === 0);
    }
  });
}

function matchesDirectoryUniversalFilter(item) {
  return matchesUniversalRecordFilter(
    item,
    directoryActiveFilters,
    directoryRefOnly
  );
}

// --- DIRECTORY SEARCH OPTIONS, HISTORY & VOICE CONTROLS ---
function toggleDirectoryAdvancedFilters() {
  const panel = document.getElementById("dir-advanced-filters-panel");
  if (!panel) return;
  const willOpen = panel.classList.contains("hidden");
  panel.classList.toggle("hidden");
  if (willOpen && typeof ensureFeatureScript === "function") {
    ensureFeatureScript("js/08-records-upload.js");
  }
}

function toggleDirectorySearchHistory() {
  document
    .getElementById("dir-search-history-panel")
    ?.classList.toggle("hidden");
}

function applyDirectoryHistorySearch(term) {
  const input = document.getElementById("directory-filter-input");
  if (input) input.value = term;
  toggleDirClearBtn();
  document.getElementById("dir-search-history-panel")?.classList.add("hidden");
  filterDirectory(true);
}

function handleDirectorySearchFocus() {
  document
    .getElementById("dir-advanced-filters-panel")
    ?.classList.add("hidden");
  document.getElementById("dir-search-history-panel")?.classList.add("hidden");
  closeAllDropdowns();
}

function handleDirectorySearchInput(inputEl) {
  toggleDirClearBtn();
  if (inputEl && inputEl.value.length > 0) {
    document
      .getElementById("dir-advanced-filters-panel")
      ?.classList.add("hidden");
    document
      .getElementById("dir-search-history-panel")
      ?.classList.add("hidden");
    closeAllDropdowns();
  }

  clearTimeout(directorySearchDebounceTimer);
  directorySearchDebounceTimer = setTimeout(() => {
    filterDirectory(false, { saveHistory: true });
  }, 200);
}

function clearDirectoryFilterInput(inputId, btnId) {
  const input = document.getElementById(inputId);
  const btn = document.getElementById(btnId);
  if (inputId === "dir-filter-office") {
    setOfficeInputLocked(input, false, "", btn);
  } else {
    if (input) input.value = "";
    btn?.classList.add("hidden");
  }
  filterDirectory();

  if (inputId === "dir-filter-office" && input) {
    input.focus();
    if (typeof handleDirectoryOfficeFilterInput === "function") {
      handleDirectoryOfficeFilterInput(input);
    }
  }
}

function startDirectoryVoiceSearch() {
  if (typeof toggleVoiceInput !== "function") return;
  toggleVoiceInput({
    micBtnId: "dir-mic-btn",
    inputId: "directory-filter-input",
    clearBtnId: "clear-dir-filter-btn",
    defaultPlaceholder: "Search address, office, or Pin...",
    onTranscript: () => {
      filterDirectory(true, { saveHistory: true });
    },
  });
}

function updateDirectoryActiveFilterIndicators() {
  const { filterVal, filterOffice, filterPin } = getDirectorySearchState();
  const cleanAddrQuery = (directoryActiveCleanQuery || "").trim();
  const showAddressPill = Boolean(
    cleanAddrQuery && filterVal !== "pin" && filterVal !== "office"
  );

  const activeFilters = [];
  let filterCount = 0;

  if (filterVal !== "all") {
    const labels = {
      address: "Address Only",
      office: "Office Only",
      pin: "PIN Only",
    };
    activeFilters.push({
      type: "mode",
      label: `🔍 ${labels[filterVal] || filterVal}`,
    });
    filterCount++;
  }
  if (filterOffice) {
    activeFilters.push({ type: "office", label: `🏢 ${filterOffice}` });
    filterCount++;
    if (showAddressPill) {
      activeFilters.push({
        type: "address",
        label: `📮 ${cleanAddrQuery}`,
        isAddress: true,
      });
    }
  }
  if (filterPin) {
    activeFilters.push({ type: "pin", label: `📍 ${filterPin}` });
    filterCount++;
  }
  if (directoryActiveSmartOfficeFilter) {
    activeFilters.push({
      type: "smart-office",
      label: `🏢 ${directoryActiveSmartOfficeFilter.office} (${directoryActiveSmartOfficeFilter.suffix})`,
    });
    filterCount++;
    if (showAddressPill) {
      activeFilters.push({
        type: "address",
        label: `📮 ${cleanAddrQuery}`,
        isAddress: true,
      });
    }
  }

  const toggleBtn = document.getElementById("dir-advanced-filter-toggle-btn");
  const bar = document.getElementById("dir-active-filters-bar");
  const searchWrapper = document.getElementById("directory-search-wrapper");

  if (filterCount === 0) {
    if (toggleBtn) {
      toggleBtn.classList.remove("has-active-filters");
      toggleBtn.innerHTML = `${DM_ICONS.sliders}<span>Search Options</span>`;
    }
    if (bar) {
      bar.classList.add("hidden");
      bar.innerHTML = "";
    }
    if (searchWrapper) searchWrapper.classList.remove("has-active-filters");
    return;
  }

  if (toggleBtn) {
    toggleBtn.classList.add("has-active-filters");
    toggleBtn.innerHTML = `
      <span class="filter-pulse-dot"></span>
      ${DM_ICONS.sliders}
      <span>Filtered</span>
      <span class="filter-count-badge">${filterCount}</span>
    `;
  }

  if (searchWrapper) searchWrapper.classList.add("has-active-filters");

  if (bar) {
    let html = activeFilters
      .map(
        (f) => `
          <span
            class="active-filter-pill is-tappable${
              f.isAddress ? " is-address" : ""
            }"
            onclick="removeDirectorySingleFilter('${f.type}')"
            title="${
              f.isAddress
                ? "Tap to clear address & keep office filter"
                : "Tap to remove filter"
            }"
          >
            <span>${escapeHTML(f.label)}</span>
            <button type="button" aria-label="${
              f.isAddress ? "Clear address" : "Remove filter"
            }">✕</button>
          </span>`
      )
      .join("");

    if (filterCount > 1) {
      html += `<button type="button" class="clear-all-filters-pill" onclick="clearAllDirectorySearchFilters()">Clear all</button>`;
    }

    bar.innerHTML = html;
    bar.classList.remove("hidden");
  }
}

function removeDirectorySingleFilter(type) {
  if (type === "address") {
    clearTimeout(directorySearchDebounceTimer);
    if (
      typeof stopActiveVoiceSearch === "function" &&
      document.getElementById("dir-mic-btn")?.classList.contains("listening")
    ) {
      stopActiveVoiceSearch();
    }

    const searchEl = document.getElementById("directory-filter-input");
    if (searchEl) {
      searchEl.value = directoryActiveSmartOfficeFilter?.suffix
        ? `${directoryActiveSmartOfficeFilter.suffix} `
        : "";
      toggleDirClearBtn();
    }
    directoryActiveCleanQuery = "";
    if (navigator.vibrate) navigator.vibrate(15);
    filterDirectory(false, { saveHistory: false });

    if (searchEl) {
      try {
        searchEl.focus({ preventScroll: true });
      } catch (_) {
        searchEl.focus();
      }
      const endPos = searchEl.value.length;
      if (typeof searchEl.setSelectionRange === "function") {
        try {
          searchEl.setSelectionRange(endPos, endPos);
        } catch (_) {}
      }
    }
    return;
  }

  if (type === "mode") {
    const defaultRadio = document.querySelector(
      'input[name="dirSearchFilter"][value="all"]'
    );
    if (defaultRadio) defaultRadio.checked = true;
  } else if (type === "office") {
    setOfficeInputLocked(
      document.getElementById("dir-filter-office"),
      false,
      "",
      document.getElementById("clear-dir-office-btn")
    );
  } else if (type === "pin") {
    const el = document.getElementById("dir-filter-pin");
    if (el) {
      el.value = "";
      window.syncInputClearButton?.(el);
    }
  } else if (type === "smart-office") {
    const searchEl = document.getElementById("directory-filter-input");
    if (searchEl) {
      searchEl.value = directoryActiveCleanQuery || "";
      toggleDirClearBtn();
    }
    directoryActiveSmartOfficeFilter = null;
  }

  filterDirectory();
}

function clearAllDirectorySearchFilters(shouldRefresh = true) {
  const defaultRadio = document.querySelector(
    'input[name="dirSearchFilter"][value="all"]'
  );
  if (defaultRadio) defaultRadio.checked = true;

  const offEl = document.getElementById("dir-filter-office");
  const pinEl = document.getElementById("dir-filter-pin");
  setOfficeInputLocked(
    offEl,
    false,
    "",
    document.getElementById("clear-dir-office-btn")
  );
  if (pinEl) {
    pinEl.value = "";
    window.syncInputClearButton?.(pinEl);
  }
  if (directoryActiveSmartOfficeFilter) {
    const searchEl = document.getElementById("directory-filter-input");
    if (searchEl) {
      searchEl.value = directoryActiveCleanQuery || "";
      toggleDirClearBtn();
    }
  }
  directoryActiveSmartOfficeFilter = null;

  if (shouldRefresh) {
    filterDirectory();
    showToast("🧹 Directory search filters cleared");
  }
}

function resetAllDirectorySearchAndFilters(focusSearch = false) {
  closeAllDirectoryActionTrays();
  clearTimeout(directorySearchDebounceTimer);
  clearTimeout(directoryQuotaTimer);
  directoryQuotaTimer = null;
  lastTrackedDirectoryLookupKey = "";
  if (
    typeof stopActiveVoiceSearch === "function" &&
    document.getElementById("dir-mic-btn")?.classList.contains("listening")
  ) {
    stopActiveVoiceSearch();
  }
  directoryActiveFilters.clear();
  directoryExpandedOffices.clear();
  directoryRefOnly = false;
  directoryActiveCleanQuery = "";
  directoryActiveSmartOfficeFilter = null;

  const input = document.getElementById("directory-filter-input");
  if (input) input.value = "";
  toggleDirClearBtn();

  clearAllDirectorySearchFilters(false);
  document
    .getElementById("dir-advanced-filters-panel")
    ?.classList.add("hidden");
  document.getElementById("dir-search-history-panel")?.classList.add("hidden");
  closeAllDropdowns();

  if (navigator.vibrate) navigator.vibrate(18);
  applyDirectoryFilters({ preserveScroll: false, minPages: 1 });

  if (focusSearch) {
    if (typeof directoryHeroController !== "undefined") {
      directoryHeroController.setCollapsed(false, true);
    }
    if (input) {
      try {
        input.focus({ preventScroll: true });
      } catch (_) {
        input.focus();
      }
    }
  }
}

// Groups ranked results from runPostalSearchEngine() into Directory office cards
function groupSearchResultsForDirectory(outcome) {
  const { results, cleanQuery, isNumericSearch } = outcome;
  if (!results || results.length === 0) return [];

  const groupMap = new Map();
  const orderedGroups = [];

  for (let i = 0; i < results.length; i++) {
    const res = results[i];
    const row = res.item;
    const rawOffice = String(row.Office || "Unknown Office")
      .trim()
      .replace(/\s+/g, " ");
    const officeKey = rawOffice.toLowerCase();

    let group = groupMap.get(officeKey);
    if (!group) {
      const canonical =
        typeof directoryGroupByKeyMap !== "undefined"
          ? directoryGroupByKeyMap.get(officeKey)
          : null;

      group = {
        office: canonical ? canonical.office : rawOffice,
        pin: canonical ? canonical.pin : row.Pin || "N/A",
        addresses: [],
        totalAddresses: canonical ? canonical.addresses.length : 0,
        officeMatches: [],
        pinMatches: [],
      };
      groupMap.set(officeKey, group);
      orderedGroups.push(group);
    }

    const rowMatches = Array.isArray(res.matches) ? res.matches : [];
    if (group.officeMatches.length === 0) {
      const offMatch = rowMatches.find((m) => m.key === "Office");
      if (offMatch) group.officeMatches.push(offMatch);
    }
    if (group.pinMatches.length === 0) {
      const pinMatch = rowMatches.find((m) => m.key === "Pin");
      if (pinMatch) group.pinMatches.push(pinMatch);
    }

    const rowOfficeType = detectOfficeType(row.Address);
    const rawRowPrio = Number(row.priority);
    const normRowPrio = rowOfficeType
      ? rawRowPrio >= 1
        ? 1
        : 0
      : rawRowPrio >= 1
      ? 1
      : rawRowPrio === -1
      ? -1
      : 0;

    group.addresses.push({
      id: row.id,
      Address: row.Address || "",
      Office: group.office,
      Pin: row.Pin || "",
      officeType: rowOfficeType,
      priority: normRowPrio,
      effectivePriority: getEffectivePriority(row),
      matches: rowMatches,
    });
  }

  // Fallback totalAddresses if directoryGroupByKeyMap wasn't populated yet
  for (let i = 0; i < orderedGroups.length; i++) {
    if (orderedGroups[i].totalAddresses < orderedGroups[i].addresses.length) {
      orderedGroups[i].totalAddresses = orderedGroups[i].addresses.length;
    }
  }

  // Keep relevance order for text queries; sort exact PIN first then A-Z for PIN/filter-only queries
  if (!cleanQuery || isNumericSearch) {
    orderedGroups.sort((a, b) => {
      if (cleanQuery && isNumericSearch) {
        const aExact = String(a.pin).trim() === cleanQuery ? 0 : 1;
        const bExact = String(b.pin).trim() === cleanQuery ? 0 : 1;
        if (aExact !== bExact) return aExact - bExact;
      }
      return a.office.localeCompare(b.office);
    });
  }

  return orderedGroups;
}

function updateDirectoryFilterUI(searchMatchedOffices, filteredOffices) {
  const flatItems = [];
  searchMatchedOffices.forEach((group) => {
    const list = Array.isArray(group.addresses) ? group.addresses : [];
    for (let i = 0; i < list.length; i++) {
      flatItems.push(list[i]);
    }
  });

  const counts = computeUniversalFilterCounts(flatItems, directoryRefOnly);

  const setTxt = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.textContent = val;
  };

  setTxt("dir-count-all", counts.all);
  setTxt("dir-count-verified", counts.verified);
  setTxt("dir-count-ref", counts.ref);
  setTxt("dir-count-office", counts.office);
  setTxt("dir-count-priority", counts.priority);
  setTxt("dir-count-regular", counts.regular);
  setTxt("dir-count-unverified", counts.unverified);

  const isAll = !hasActiveDirectoryUniversalFilter();
  document.getElementById("dir-chip-all")?.classList.toggle("active", isAll);
  document
    .getElementById("dir-chip-verified")
    ?.classList.toggle("active", directoryActiveFilters.has("verified"));
  document
    .getElementById("dir-chip-ref")
    ?.classList.toggle("active", directoryRefOnly);
  document
    .getElementById("dir-chip-office")
    ?.classList.toggle("active", directoryActiveFilters.has("office"));
  document
    .getElementById("dir-chip-priority")
    ?.classList.toggle("active", directoryActiveFilters.has("priority"));
  document
    .getElementById("dir-chip-regular")
    ?.classList.toggle("active", directoryActiveFilters.has("regular"));
  document
    .getElementById("dir-chip-unverified")
    ?.classList.toggle("active", directoryActiveFilters.has("unverified"));

  syncDirectoryMyOfficeChipUI();

  const totalsEl = document.getElementById("dir-table-totals");
  if (totalsEl) {
    const offCount = filteredOffices.length;
    const addrCount = filteredOffices.reduce(
      (sum, g) => sum + (g.addresses ? g.addresses.length : 0),
      0
    );
    totalsEl.textContent = `${offCount} ${
      offCount === 1 ? "office" : "offices"
    } • ${addrCount} ${addrCount === 1 ? "addr" : "addrs"}`;
  }

  const resetBtn = document.getElementById("dir-filter-reset-btn");
  const hasSearch = hasActiveDirectorySearch();

  if (resetBtn) {
    if (isAll && !hasSearch) {
      resetBtn.classList.add("hidden");
    } else {
      if (!isAll) {
        resetBtn.textContent = "Reset";
        resetBtn.title = "Reset Directory filter chips";
        resetBtn.onclick = resetDirectoryUniversalFilters;
      } else {
        resetBtn.textContent = "Clear";
        resetBtn.title = "Clear search and filters";
        resetBtn.onclick = () => resetAllDirectorySearchAndFilters(true);
      }
      resetBtn.classList.remove("hidden");
    }
  }

  if (typeof updateDirectoryDuplicatesBadge === "function") {
    updateDirectoryDuplicatesBadge();
  }
}

function fillDirectoryViewportIfNeeded() {
  const displayArea = document.getElementById("directory-display-area");
  if (!displayArea) return;

  const batchSize = getDirectoryBatchSize();
  let guard = 0;
  while (
    guard < 6 &&
    directoryCurrentPage * batchSize < directoryFilteredData.length &&
    displayArea.scrollHeight <= displayArea.clientHeight + 180
  ) {
    renderDirectoryBatch();
    guard++;
  }
}

const directoryDomPatchState = {
  mode: null, // "cards" | "table" | "empty"
  emptySig: "",
  cardOrder: [],
  cardSigs: new Map(),
};

function ensureDirectoryShellMounted() {
  const displayArea = document.getElementById("directory-display-area");
  if (!displayArea) return null;

  let contentDiv = document.getElementById("directory-content");
  if (!contentDiv) {
    displayArea.innerHTML = `
      <div id="directory-content" style="padding: 4px;"></div>
      <div id="directory-sentinel" style="height: 40px; text-align: center; color: var(--text-light); font-size: 13px; padding: 10px;"></div>
    `;
    directoryDomPatchState.mode = null;
    directoryDomPatchState.emptySig = "";
    directoryDomPatchState.cardOrder = [];
    directoryDomPatchState.cardSigs.clear();
    setupDirectoryObserver();
    contentDiv = document.getElementById("directory-content");
  }
  return contentDiv;
}

function parseDirectoryNode(html, isTableRow) {
  const tpl = document.createElement("template");
  tpl.innerHTML = isTableRow ? `<table><tbody>${html}</tbody></table>` : html;
  return isTableRow
    ? tpl.content.querySelector("tr")
    : tpl.content.firstElementChild;
}

function captureDirectoryScrollAnchor(displayArea) {
  if (!displayArea || displayArea.scrollTop <= 0) return null;
  const areaTop = displayArea.getBoundingClientRect().top;
  const items = displayArea.querySelectorAll(
    ".directory-card[data-office-key], tr.dir-table-row[data-office-key]"
  );
  for (let i = 0; i < items.length; i++) {
    const rect = items[i].getBoundingClientRect();
    if (rect.bottom > areaTop + 2) {
      return {
        officeKey: items[i].getAttribute("data-office-key"),
        offsetTop: rect.top - areaTop,
        scrollTop: displayArea.scrollTop,
      };
    }
  }
  return { officeKey: null, offsetTop: 0, scrollTop: displayArea.scrollTop };
}

function restoreDirectoryScrollAnchor(displayArea, anchor) {
  if (!displayArea || !anchor) return;
  if (anchor.officeKey) {
    const el = displayArea.querySelector(
      `[data-office-key="${CSS.escape(anchor.officeKey)}"]`
    );
    if (el) {
      const areaTop = displayArea.getBoundingClientRect().top;
      const delta = el.getBoundingClientRect().top - areaTop - anchor.offsetTop;
      if (Math.abs(delta) > 0.5) {
        displayArea.scrollTop = Math.max(0, displayArea.scrollTop + delta);
      }
      if (typeof directoryHeroController !== "undefined") {
        directoryHeroController.syncScrollPosition?.();
      }
      return;
    }
  }
  displayArea.scrollTop = anchor.scrollTop;
  if (typeof directoryHeroController !== "undefined") {
    directoryHeroController.syncScrollPosition?.();
  }
}

function getDirectoryCardSignature(data, activeQuery, smartSuffix, mode) {
  const addressList = Array.isArray(data.addresses) ? data.addresses : [];
  const totalCount =
    typeof data.totalAddresses === "number"
      ? data.totalAddresses
      : addressList.length;
  const offMatch = data.officeMatches?.length ? 1 : 0;
  const pinMatch = data.pinMatches?.length ? 1 : 0;

  if (mode === "table") {
    return `T|${data.office}|${data.pin || ""}|${
      addressList.length
    }/${totalCount}|${offMatch}|${pinMatch}|${activeQuery}|${smartSuffix}`;
  }

  const parentStaffCount = getOfficeStaffCount(data.office);
  const canonicalGroup =
    typeof directoryGroupByKeyMap !== "undefined"
      ? directoryGroupByKeyMap.get(data.office.toLowerCase())
      : null;
  const allOfficeItems = canonicalGroup?.addresses || addressList;
  let unverifiedCount = 0;
  for (let i = 0; i < allOfficeItems.length; i++) {
    if (getDirectoryItemFlags(allOfficeItems[i]).isUnverified) {
      unverifiedCount++;
    }
  }

  let addrSig = "";
  for (let i = 0; i < addressList.length; i++) {
    const it = addressList[i];
    if (typeof it === "object") {
      addrSig += `${it.id}:${it.Address}:${Number(it.priority ?? 0)}:${
        it.officeType || ""
      }:${it.matches?.length ? 1 : 0};`;
    } else {
      addrSig += `${it};`;
    }
  }

  const canCollapse = canCollapseDirectoryOfficeChips(addressList.length)
    ? 1
    : 0;
  const isExpanded = isDirectoryOfficeChipsExpanded(
    data.office.toLowerCase(),
    addressList.length
  )
    ? 1
    : 0;

  return `C|${data.office}|${
    data.pin || ""
  }|${totalCount}|${parentStaffCount}|${unverifiedCount}|${offMatch}|${pinMatch}|${canCollapse}|${isExpanded}|${activeQuery}|${smartSuffix}|${addrSig}`;
}

function buildDirectoryTableRowHTML(data, activeQuery, smartSuffix) {
  const safeId = "dir-office-" + data.office.replace(/\W/g, "-");
  const officeKey = data.office.toLowerCase();
  const addressList = Array.isArray(data.addresses) ? data.addresses : [];
  const shownCount = addressList.length;
  const totalCount =
    typeof data.totalAddresses === "number" ? data.totalAddresses : shownCount;
  const countLabel =
    shownCount < totalCount ? `${shownCount}/${totalCount}` : `${shownCount}`;

  const officeTitleHtml =
    activeQuery && data.officeMatches?.length
      ? highlightText(data.office, data.officeMatches, "Office", activeQuery)
      : escapeHTML(data.office);

  const pinDisplayHtml =
    activeQuery && data.pinMatches?.length
      ? highlightText(data.pin, data.pinMatches, "Pin", activeQuery)
      : smartSuffix && String(data.pin || "").endsWith(smartSuffix)
      ? `${escapeHTML(
          String(data.pin).slice(0, -smartSuffix.length)
        )}<span class="highlight-text">${escapeHTML(smartSuffix)}</span>`
      : escapeHTML(data.pin);

  return `
    <tr id="${safeId}"
        class="dir-table-row"
        data-office-key="${escapeHTML(officeKey)}"
        onclick="openDirectoryOfficeActions(this)"
        ondblclick="event.stopPropagation(); goToDirectoryOffice('${escapeForOnclick(
          data.office
        )}')"
        title="Tap for actions • Double-tap to view addresses"
        data-office="${escapeHTML(data.office)}"
        data-pin="${escapeHTML(data.pin || "")}">
        <td>${DM_ICONS.office}${officeTitleHtml}</td>
        <td class="pin-map-cell" ondblclick="event.stopPropagation(); openPinGoogleMaps('${escapeForOnclick(
          data.pin || ""
        )}')" title="Double-tap to open PIN in Google Maps">${
    DM_ICONS.pin
  }${pinDisplayHtml}</td>
      <td><span class="dir-office-count-pill">${countLabel}</span></td>
    </tr>`;
}

function buildDirectoryCardHTML(data, activeQuery, smartSuffix) {
  const safeId = "dir-office-" + data.office.replace(/\W/g, "-");
  const officeKey = data.office.toLowerCase();
  const addressList = Array.isArray(data.addresses) ? data.addresses : [];
  const shownCount = addressList.length;
  const totalCount =
    typeof data.totalAddresses === "number" ? data.totalAddresses : shownCount;

  const countBadgeText =
    shownCount < totalCount ? `${shownCount}/${totalCount}` : `${shownCount}`;

  const officeTitleHtml =
    activeQuery && data.officeMatches?.length
      ? highlightText(data.office, data.officeMatches, "Office", activeQuery)
      : escapeHTML(data.office);

  const pinDisplayHtml =
    activeQuery && data.pinMatches?.length
      ? highlightText(data.pin, data.pinMatches, "Pin", activeQuery)
      : smartSuffix && String(data.pin || "").endsWith(smartSuffix)
      ? `${escapeHTML(
          String(data.pin).slice(0, -smartSuffix.length)
        )}<span class="highlight-text">${escapeHTML(smartSuffix)}</span>`
      : escapeHTML(data.pin);

  const parentStaffCount = getOfficeStaffCount(data.office);
  const staffBtnTitle =
    parentStaffCount > 0
      ? `Office Staff Details (${parentStaffCount} saved)`
      : `Add Staff Details for ${escapeHTML(data.office)}`;

  const canonicalGroup =
    typeof directoryGroupByKeyMap !== "undefined"
      ? directoryGroupByKeyMap.get(officeKey)
      : null;
  const allOfficeItems = canonicalGroup?.addresses || addressList;
  const unverifiedCount = allOfficeItems.filter(
    (item) => getDirectoryItemFlags(item).isUnverified
  ).length;
  const verifyBtnTitle =
    unverifiedCount > 0
      ? `Verify ${unverifiedCount} unverified ${
          unverifiedCount === 1 ? "address" : "addresses"
        } in ${escapeHTML(data.office)}`
      : `All verified in ${escapeHTML(
          data.office
        )} — tap to manage or undo verification`;

  let html = `
      <div class="directory-card" id="${safeId}" data-office-key="${escapeHTML(
    officeKey
  )}">
        <div class="directory-card-header">
          <div class="directory-header-top">
          <div class="directory-office-title">
          <span style="color: var(--primary);">${DM_ICONS.office}</span>
          <span class="directory-office-name">${officeTitleHtml}</span>
          <span class="dir-office-count-pill" title="${shownCount} ${
    shownCount === 1 ? "Address" : "Addresses"
  }">${countBadgeText}</span>
        </div>
        <span class="directory-office-pin is-map-pin" ondblclick="event.stopPropagation(); openPinGoogleMaps('${escapeForOnclick(
          data.pin || ""
        )}')" title="Double-tap to open PIN in Google Maps">${
    DM_ICONS.pin
  }${pinDisplayHtml}</span>
          </div>

          <div class="directory-header-actions">
            <button
              type="button"
              class="dir-quick-staff-btn ${
                parentStaffCount > 0 ? "has-staff" : ""
              }"
              onclick="showParentOfficeDetailsModal('${escapeForOnclick(
                data.office
              )}', '${escapeForOnclick(data.pin)}')"
              title="${staffBtnTitle}"
              aria-label="${staffBtnTitle}"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">
                <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path>
                <circle cx="9" cy="7" r="4"></circle>
                <path d="M23 21v-2a4 4 0 0 0-3-3.87"></path>
                <path d="M16 3.13a4 4 0 0 1 0 7.75"></path>
              </svg>
            </button>

            <button
              type="button"
              class="dir-quick-practice-btn"
              onclick="practiceOfficeFromDirectory('${escapeForOnclick(
                data.office
              )}')"
              title="Practice ${escapeHTML(data.office)} in Learn &amp; Quiz"
              aria-label="Practice this office"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M22 10v6M2 10l10-5 10 5-10 5z"></path>
                <path d="M6 12v5c0 1.7 2.7 3 6 3s6-1.3 6-3v-5"></path>
              </svg>
            </button>

            <button
              type="button"
              class="dir-quick-priority-btn"
              onclick="quickPriorityForOffice('${escapeForOnclick(
                data.office
              )}', '${escapeForOnclick(data.pin)}')"
              title="Mark priority addresses in ${escapeHTML(data.office)}"
              aria-label="Manage priority addresses"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round">
                <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"></polygon>
              </svg>
            </button>

            <button
              type="button"
              class="dir-quick-verify-btn ${
                unverifiedCount === 0 ? "is-all-verified" : ""
              }"
              onclick="quickVerifyForOffice('${escapeForOnclick(
                data.office
              )}', '${escapeForOnclick(data.pin)}')"
              title="${verifyBtnTitle}"
              aria-label="${verifyBtnTitle}"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                <polyline points="20 6 9 17 4 12"></polyline>
              </svg>
            </button>

            <button
              type="button"
              class="dir-quick-add-btn"
              onclick="quickAddForOffice('${escapeForOnclick(
                data.office
              )}', '${escapeForOnclick(data.pin)}')"
              title="Add multiple addresses to ${escapeHTML(data.office)}"
              aria-label="Add addresses"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
                <line x1="12" y1="5" x2="12" y2="19"></line>
                <line x1="5" y1="12" x2="19" y2="12"></line>
              </svg>
            </button>

            <button
              type="button"
              class="dir-quick-delete-btn"
              onclick="quickDeleteForOffice('${escapeForOnclick(
                data.office
              )}', '${escapeForOnclick(data.pin)}')"
              title="Delete multiple addresses from ${escapeHTML(data.office)}"
              aria-label="Delete addresses"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                <polyline points="3 6 5 6 21 6"></polyline>
                <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"></path>
                <path d="M10 11v6"></path>
                <path d="M14 11v6"></path>
                <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"></path>
              </svg>
            </button>
          </div>
        </div>
        <div class="directory-address-list">
    `;

  const canCollapseChips = canCollapseDirectoryOfficeChips(addressList.length);
  const isChipsExpanded = isDirectoryOfficeChipsExpanded(
    officeKey,
    addressList.length
  );
  const visibleAddresses = isChipsExpanded
    ? addressList
    : addressList.slice(0, DIRECTORY_CHIP_COLLAPSE_LIMIT);
  const hiddenChipCount = addressList.length - visibleAddresses.length;

  visibleAddresses.forEach((item) => {
    html += buildDirectoryChipHTML(item, data.office, data.pin, activeQuery);
  });

  if (canCollapseChips) {
    const safeKeyJs = escapeForOnclick(officeKey);
    if (!isChipsExpanded && hiddenChipCount > 0) {
      html += `<button type="button" class="dir-chip-expand-btn" onclick="event.stopPropagation(); toggleDirectoryCardExpand('${safeKeyJs}', this)">Show ${hiddenChipCount} more ▾</button>`;
    } else if (isChipsExpanded) {
      html += `<button type="button" class="dir-chip-expand-btn is-expanded" onclick="event.stopPropagation(); toggleDirectoryCardExpand('${safeKeyJs}', this)">Show less ▴</button>`;
    }
  }

  html += `
        </div>
      </div>
    `;
  return html;
}

function reconcileDirectoryContainer(
  containerEl,
  items,
  isTable,
  activeQuery,
  smartSuffix
) {
  const mode = isTable ? "table" : "cards";
  const nextOrder = new Array(items.length);
  const nextSigs = new Array(items.length);
  const nextSigMap = new Map();

  for (let i = 0; i < items.length; i++) {
    const key = items[i].office.toLowerCase();
    const sig = getDirectoryCardSignature(
      items[i],
      activeQuery,
      smartSuffix,
      mode
    );
    nextOrder[i] = key;
    nextSigs[i] = sig;
    nextSigMap.set(key, sig);
  }

  const prevOrder = directoryDomPatchState.cardOrder;
  const prevSigs = directoryDomPatchState.cardSigs;
  const buildHtml = isTable
    ? buildDirectoryTableRowHTML
    : buildDirectoryCardHTML;

  let isSameOrder = nextOrder.length === prevOrder.length;
  if (isSameOrder) {
    for (let i = 0; i < nextOrder.length; i++) {
      if (nextOrder[i] !== prevOrder[i]) {
        isSameOrder = false;
        break;
      }
    }
  }

  if (isSameOrder && containerEl.children.length === nextOrder.length) {
    for (let i = 0; i < nextOrder.length; i++) {
      const key = nextOrder[i];
      if (prevSigs.get(key) === nextSigs[i]) continue;
      const oldEl = containerEl.children[i];
      const newEl = parseDirectoryNode(
        buildHtml(items[i], activeQuery, smartSuffix),
        isTable
      );
      if (oldEl && newEl) {
        if (isTable && oldEl.classList.contains("selected-chip")) {
          newEl.classList.add("selected-chip");
        }
        oldEl.replaceWith(newEl);
      }
    }
  } else {
    const existingNodes = new Map();
    const children = containerEl.children;
    for (let i = 0; i < children.length; i++) {
      const k = children[i].getAttribute("data-office-key");
      if (k && !existingNodes.has(k)) existingNodes.set(k, children[i]);
    }

    let cursor = containerEl.firstElementChild;
    for (let i = 0; i < items.length; i++) {
      const key = nextOrder[i];
      const sig = nextSigs[i];
      let node = existingNodes.get(key);

      if (node) {
        existingNodes.delete(key);
        if (prevSigs.get(key) !== sig) {
          const replacement = parseDirectoryNode(
            buildHtml(items[i], activeQuery, smartSuffix),
            isTable
          );
          if (replacement) {
            if (isTable && node.classList.contains("selected-chip")) {
              replacement.classList.add("selected-chip");
            }
            node.replaceWith(replacement);
            if (cursor === node) cursor = replacement;
            node = replacement;
          }
        }
      } else {
        node = parseDirectoryNode(
          buildHtml(items[i], activeQuery, smartSuffix),
          isTable
        );
      }

      if (!node) continue;
      if (node !== cursor) {
        containerEl.insertBefore(node, cursor);
      } else {
        cursor = cursor.nextElementSibling;
      }
    }

    existingNodes.forEach((stale) => stale.remove());
  }

  directoryDomPatchState.mode = mode;
  directoryDomPatchState.emptySig = "";
  directoryDomPatchState.cardOrder = nextOrder;
  directoryDomPatchState.cardSigs = nextSigMap;
}

function applyDirectoryFilters(options = {}) {
  const preserveScroll = Boolean(options?.preserveScroll);
  const minPages = Math.max(1, Number(options?.minPages) || 1);
  const shouldSaveHistory = Boolean(options?.saveHistory);

  const displayArea = document.getElementById("directory-display-area");
  const scrollAnchor = preserveScroll
    ? captureDirectoryScrollAnchor(displayArea)
    : null;

  const { rawInput, filterVal, filterOffice, filterPin } =
    getDirectorySearchState();

  const searchBox = document.getElementById("directory-filter-input");
  if (searchBox) searchBox.inputMode = filterVal === "pin" ? "numeric" : "text";

  const hasLookupInput = Boolean(rawInput || filterOffice || filterPin);
  const lockSnap = hasLookupInput ? getDirectoryQuotaLockState() : null;
  if (lockSnap) {
    clearTimeout(directoryQuotaTimer);
    directoryQuotaTimer = null;
    directoryActiveCleanQuery = "";
    directoryActiveSmartOfficeFilter = null;
    directoryFilteredData = [];
    updateDirectoryActiveFilterIndicators();
    updateDirectoryFilterUI([], []);
    renderDirectoryQuotaBlockedCard(lockSnap);
    if (!preserveScroll) {
      const modalOpen = document
        .getElementById("quota-plan-modal-overlay")
        ?.classList.contains("show");
      if (!modalOpen && Date.now() - lastDirectoryQuotaPromptMs > 1500) {
        lastDirectoryQuotaPromptMs = Date.now();
        trackAndCheckQuota("directory", 1);
      }
    }
    return;
  }

  let searchMatchedOffices = [];

  if (!rawInput && !filterOffice && !filterPin) {
    directoryActiveCleanQuery = "";
    directoryActiveSmartOfficeFilter = null;
    searchMatchedOffices = directoryGroupedData.map((group) => ({
      ...group,
      totalAddresses: group.addresses.length,
      officeMatches: [],
      pinMatches: [],
    }));
  } else {
    if (
      shouldSaveHistory &&
      rawInput.length > 2 &&
      typeof saveSearchTerm === "function"
    ) {
      saveSearchTerm(rawInput);
    }

    const outcome = runPostalSearchEngine({
      rawInput,
      filterVal,
      filterOffice,
      filterPin,
    });

    directoryActiveCleanQuery = outcome.cleanQuery;
    directoryActiveSmartOfficeFilter = outcome.targetOffice
      ? { suffix: outcome.detectedSuffix, office: outcome.targetOffice }
      : null;

    searchMatchedOffices = groupSearchResultsForDirectory(outcome);
  }

  updateDirectoryActiveFilterIndicators();

  const currentLookupKey = buildCurrentDirectoryLookupKey();
  if (!currentLookupKey) {
    clearTimeout(directoryQuotaTimer);
    directoryQuotaTimer = null;
    lastTrackedDirectoryLookupKey = "";
  } else if (!preserveScroll) {
    if (options?.immediate) {
      commitDirectoryQuotaLookup(currentLookupKey);
    } else {
      scheduleDirectoryQuotaCommit(currentLookupKey, 900);
    }
  }

  const isUniversalFiltered = hasActiveDirectoryUniversalFilter();

  if (!isUniversalFiltered) {
    directoryFilteredData = searchMatchedOffices;
  } else {
    directoryFilteredData = [];
    searchMatchedOffices.forEach((group) => {
      const matchedAddresses = group.addresses.filter((addr) =>
        matchesDirectoryUniversalFilter(addr)
      );
      if (matchedAddresses.length > 0) {
        directoryFilteredData.push({
          ...group,
          addresses: matchedAddresses,
        });
      }
    });
  }

  updateDirectoryFilterUI(searchMatchedOffices, directoryFilteredData);

  const contentDiv = ensureDirectoryShellMounted();
  const sentinel = document.getElementById("directory-sentinel");
  if (!contentDiv) return;

  const batchSize = getDirectoryBatchSize();
  const activeQuery = directoryActiveCleanQuery;
  const smartSuffix = directoryActiveSmartOfficeFilter?.suffix || "";

  // Empty state
  if (directoryFilteredData.length === 0) {
    const isSearchFiltered = hasActiveDirectorySearch();
    const emptySig = `${isUniversalFiltered}|${isSearchFiltered}`;
    if (
      !(
        preserveScroll &&
        directoryDomPatchState.mode === "empty" &&
        directoryDomPatchState.emptySig === emptySig
      )
    ) {
      const emptyMsg = isUniversalFiltered
        ? "No addresses match your active filters."
        : "No matching offices or addresses found.";
      const resetAction = isUniversalFiltered
        ? "resetDirectoryUniversalFilters()"
        : "resetAllDirectorySearchAndFilters()";
      const resetLabel = isUniversalFiltered ? "Reset Filters" : "Clear Search";

      contentDiv.innerHTML = `
        <div class="list-empty" style="gap: 10px;">
          <span>${emptyMsg}</span>
          ${
            isUniversalFiltered || isSearchFiltered
              ? `<button type="button" class="dm-btn dm-btn-secondary dm-btn-sm" onclick="${resetAction}">${resetLabel}</button>`
              : ""
          }
        </div>`;
      directoryDomPatchState.mode = "empty";
      directoryDomPatchState.emptySig = emptySig;
      directoryDomPatchState.cardOrder = [];
      directoryDomPatchState.cardSigs.clear();
    }
    directoryCurrentPage = 0;
    if (sentinel) sentinel.style.display = "none";
    if (!preserveScroll && displayArea) displayArea.scrollTop = 0;
    return;
  }

  // Table Mode (surgical tbody reconciliation)
  if (directoryViewMode === "table") {
    const existingTbody = contentDiv.querySelector("table.dir-table tbody");
    if (directoryDomPatchState.mode === "table" && existingTbody) {
      reconcileDirectoryContainer(
        existingTbody,
        directoryFilteredData,
        true,
        activeQuery,
        smartSuffix
      );
    } else {
      const nextOrder = [];
      const nextSigMap = new Map();
      const rowsHtml = directoryFilteredData
        .map((data) => {
          const key = data.office.toLowerCase();
          nextOrder.push(key);
          nextSigMap.set(
            key,
            getDirectoryCardSignature(data, activeQuery, smartSuffix, "table")
          );
          return buildDirectoryTableRowHTML(data, activeQuery, smartSuffix);
        })
        .join("");

      contentDiv.innerHTML = `
        <table class="data-table dir-table">
          <thead>
            <tr>
              <th>Office</th>
              <th>PIN</th>
              <th>Addresses</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>`;

      directoryDomPatchState.mode = "table";
      directoryDomPatchState.emptySig = "";
      directoryDomPatchState.cardOrder = nextOrder;
      directoryDomPatchState.cardSigs = nextSigMap;
    }

    directoryCurrentPage = Math.max(
      1,
      Math.ceil(directoryFilteredData.length / batchSize)
    );
    if (sentinel) {
      sentinel.style.display = "block";
      sentinel.textContent = "End of directory";
    }
  } else {
    // Cards Mode (surgical single-card patching)
    const targetCount = Math.min(
      directoryFilteredData.length,
      minPages * batchSize
    );
    const visibleSlice = directoryFilteredData.slice(0, targetCount);

    if (
      preserveScroll &&
      directoryDomPatchState.mode === "cards" &&
      contentDiv.children.length > 0
    ) {
      reconcileDirectoryContainer(
        contentDiv,
        visibleSlice,
        false,
        activeQuery,
        smartSuffix
      );
    } else {
      const nextOrder = [];
      const nextSigMap = new Map();
      const cardsHtml = visibleSlice
        .map((data) => {
          const key = data.office.toLowerCase();
          nextOrder.push(key);
          nextSigMap.set(
            key,
            getDirectoryCardSignature(data, activeQuery, smartSuffix, "cards")
          );
          return buildDirectoryCardHTML(data, activeQuery, smartSuffix);
        })
        .join("");

      contentDiv.innerHTML = cardsHtml;
      directoryDomPatchState.mode = "cards";
      directoryDomPatchState.emptySig = "";
      directoryDomPatchState.cardOrder = nextOrder;
      directoryDomPatchState.cardSigs = nextSigMap;
    }

    directoryCurrentPage = Math.ceil(visibleSlice.length / batchSize);

    if (sentinel) {
      sentinel.style.display = "block";
      sentinel.textContent =
        visibleSlice.length >= directoryFilteredData.length
          ? "End of directory"
          : "Loading more...";
    }

    fillDirectoryViewportIfNeeded();
  }

  if (displayArea) {
    if (preserveScroll) {
      restoreDirectoryScrollAnchor(displayArea, scrollAnchor);
    } else {
      displayArea.scrollTop = 0;
      if (typeof directoryHeroController !== "undefined") {
        directoryHeroController.syncScrollPosition?.();
      }
    }
  }

  if (
    !preserveScroll &&
    typeof directoryHeroController !== "undefined" &&
    directoryFilteredData.length <= 3
  ) {
    directoryHeroController.setCollapsed(false);
  }
}

function toggleDirectoryFilterChip(type) {
  closeAllDirectoryActionTrays();

  directoryRefOnly = toggleUniversalRecordFilter(
    type,
    directoryActiveFilters,
    directoryRefOnly
  );

  if (navigator.vibrate) navigator.vibrate(18);
  applyDirectoryFilters({ preserveScroll: false, minPages: 1 });
}

function syncDirectoryMyOfficeChipUI() {
  const chip = document.getElementById("dir-chip-my-office");
  if (!chip) return;
  const myOffName =
    typeof getTrackedOfficeName === "function" ? getTrackedOfficeName() : "";
  chip.classList.toggle("hidden", !myOffName);
  if (!myOffName) {
    chip.classList.remove("active");
    return;
  }

  const curOff = getLockedOfficeInputValue("dir-filter-office");
  const smartOff = directoryActiveSmartOfficeFilter?.office || "";
  const isMyOff =
    curOff.toLowerCase() === myOffName.toLowerCase() ||
    (!curOff && smartOff.toLowerCase() === myOffName.toLowerCase());

  chip.classList.toggle("active", isMyOff);
  chip.title = isMyOff
    ? `Showing ${myOffName} — tap to clear`
    : `Filter directory to ${myOffName}`;
}

function toggleDirectoryMyOfficeChip() {
  const myOffName =
    typeof getTrackedOfficeName === "function" ? getTrackedOfficeName() : "";
  if (!myOffName) return;

  closeAllDirectoryActionTrays();
  closeAllDropdowns();

  const offInput = document.getElementById("dir-filter-office");
  const clearBtn = document.getElementById("clear-dir-office-btn");
  const curOff = getLockedOfficeInputValue(offInput);
  const smartOff = directoryActiveSmartOfficeFilter?.office || "";

  if (curOff.toLowerCase() === myOffName.toLowerCase()) {
    setOfficeInputLocked(offInput, false, "", clearBtn);
  } else if (!curOff && smartOff.toLowerCase() === myOffName.toLowerCase()) {
    if (navigator.vibrate) navigator.vibrate(18);
    removeDirectorySingleFilter("smart-office");
    return;
  } else {
    if (directoryActiveSmartOfficeFilter) {
      const searchEl = document.getElementById("directory-filter-input");
      if (searchEl) {
        searchEl.value = directoryActiveCleanQuery || "";
        toggleDirClearBtn();
      }
      directoryActiveSmartOfficeFilter = null;
    }
    setOfficeInputLocked(offInput, true, myOffName, clearBtn);
  }

  if (navigator.vibrate) navigator.vibrate(18);
  filterDirectory(true);
}

function resetDirectoryUniversalFilters() {
  closeAllDirectoryActionTrays();
  directoryActiveFilters.clear();
  directoryRefOnly = false;
  if (navigator.vibrate) navigator.vibrate(18);
  applyDirectoryFilters({ preserveScroll: false, minPages: 1 });
}

function renderDirectory() {
  const displayArea = document.getElementById("directory-display-area");
  if (!displayArea) return;

  if (!cachedPostOffices || cachedPostOffices.length === 0) {
    directoryDomPatchState.mode = null;
    directoryDomPatchState.cardOrder = [];
    directoryDomPatchState.cardSigs.clear();
    updateDirectoryActiveFilterIndicators();
    updateDirectoryFilterUI([], []);
    displayArea.innerHTML = `<div class="list-empty">No data available.</div>`;
    return;
  }

  if (directoryGroupedData.length === 0) {
    buildDirectoryGroupedData();
  }

  ensureDirectoryShellMounted();
  applyDirectoryFilters({ preserveScroll: false, minPages: 1 });
}

function renderDirectoryBatch() {
  const contentDiv = document.getElementById("directory-content");
  const sentinel = document.getElementById("directory-sentinel");
  if (!contentDiv || directoryViewMode === "table") return;

  const batchSize = getDirectoryBatchSize();
  const startIndex = directoryCurrentPage * batchSize;
  const endIndex = startIndex + batchSize;
  const batch = directoryFilteredData.slice(startIndex, endIndex);
  if (batch.length === 0) return;

  const activeQuery = directoryActiveCleanQuery;
  const smartSuffix = directoryActiveSmartOfficeFilter?.suffix || "";

  let html = "";
  batch.forEach((data) => {
    const key = data.office.toLowerCase();
    directoryDomPatchState.cardOrder.push(key);
    directoryDomPatchState.cardSigs.set(
      key,
      getDirectoryCardSignature(data, activeQuery, smartSuffix, "cards")
    );
    html += buildDirectoryCardHTML(data, activeQuery, smartSuffix);
  });

  directoryDomPatchState.mode = "cards";
  contentDiv.insertAdjacentHTML("beforeend", html);
  directoryCurrentPage++;

  if (sentinel) {
    sentinel.style.display = "block";
    sentinel.textContent =
      endIndex >= directoryFilteredData.length
        ? "End of directory"
        : "Loading more...";
  }
}

function setupDirectoryObserver() {
  const sentinel = document.getElementById("directory-sentinel");
  const displayArea = document.getElementById("directory-display-area");

  if (directoryObserver) directoryObserver.disconnect();

  directoryObserver = new IntersectionObserver(
    (entries) => {
      if (entries[0].isIntersecting) {
        const batchSize = getDirectoryBatchSize();
        if (directoryCurrentPage * batchSize < directoryFilteredData.length) {
          renderDirectoryBatch();
        }
      }
    },
    {
      root: displayArea,
      rootMargin: "600px",
      threshold: 0.1,
    }
  );

  if (sentinel) directoryObserver.observe(sentinel);
}

function goToDirectoryOffice(officeName) {
  const target = String(officeName || "").trim();
  if (
    !target ||
    target === "N/A" ||
    target === "Unknown" ||
    target === "Unknown Office"
  ) {
    return;
  }

  if (typeof closeHistoryModal === "function") closeHistoryModal();
  if (typeof closeCrossOfficeDuplicatesModal === "function") {
    closeCrossOfficeDuplicatesModal();
  }
  if (directoryViewMode !== "cards") {
    directoryViewMode = "cards";
    document.getElementById("dir-view-cards-btn")?.classList.add("active");
    document.getElementById("dir-view-table-btn")?.classList.remove("active");
    document
      .getElementById("dir-view-mode-switch")
      ?.classList.remove("is-table");
  }
  switchDashboardView("directory");

  directoryActiveFilters.clear();
  directoryRefOnly = false;
  directoryActiveSmartOfficeFilter = null;
  clearAllDirectorySearchFilters(false);
  if (typeof directoryHeroController !== "undefined") {
    directoryHeroController.setCollapsed(false, true);
  }

  const filterInput = document.getElementById("directory-filter-input");
  if (filterInput) {
    filterInput.value = target;
    toggleDirClearBtn();
    filterDirectory(true, { saveHistory: false });
  }

  const cardId = "dir-office-" + target.replace(/\W/g, "-");

  setTimeout(() => {
    const card = document.getElementById(cardId);
    if (card) {
      card.scrollIntoView({ behavior: "smooth", block: "start" });

      card.style.transition = "background-color 0.5s ease, transform 0.3s ease";
      card.style.backgroundColor = "rgba(79, 70, 229, 0.15)";
      card.style.transform = "scale(1.02)";

      setTimeout(() => {
        card.style.backgroundColor = "";
        card.style.transform = "";
      }, 1200);
    }
  }, 50);
}

// Shared inline clickable Office / PIN link (used by Record History & Approvals)
function renderDirectoryLink(
  displayText,
  targetOffice,
  fallbackPin = "",
  extraClass = "",
  displayHtml = null
) {
  const label = String(displayText ?? "").trim();
  if (!label) return "";

  const isPlaceholder = (val) =>
    !val || val === "N/A" || val === "Unknown" || val === "Unknown Office";

  const cleanOffice = String(targetOffice ?? "").trim();
  const cleanPin = String(fallbackPin ?? "").trim();
  const target = !isPlaceholder(cleanOffice)
    ? cleanOffice
    : !isPlaceholder(cleanPin)
    ? cleanPin
    : "";

  const innerHtml = displayHtml !== null ? displayHtml : escapeHTML(label);

  if (!target || isPlaceholder(label)) {
    return innerHtml;
  }

  return `<button type="button" class="history-dir-link ${extraClass}" onclick="event.stopPropagation(); goToDirectoryOffice('${escapeForOnclick(
    target
  )}')" title="Open ${escapeHTML(target)} in Directory">${innerHtml}</button>`;
}

function filterDirectory(hidePanels = false, options = {}) {
  clearTimeout(directorySearchDebounceTimer);
  if (hidePanels) {
    document
      .getElementById("dir-advanced-filters-panel")
      ?.classList.add("hidden");
    document
      .getElementById("dir-search-history-panel")
      ?.classList.add("hidden");
    closeAllDropdowns();
  }
  applyDirectoryFilters({
    preserveScroll: false,
    minPages: 1,
    saveHistory: Boolean(options?.saveHistory),
    immediate: Boolean(hidePanels),
  });
}

function toggleDirClearBtn() {
  const input = document.getElementById("directory-filter-input");
  const clearBtn = document.getElementById("clear-dir-filter-btn");
  if (!input || !clearBtn) return;
  if (input.value.length > 0) {
    clearBtn.classList.remove("hidden");
  } else {
    clearBtn.classList.add("hidden");
  }
}

function clearDirectoryFilter() {
  clearTimeout(directorySearchDebounceTimer);
  clearTimeout(directoryQuotaTimer);
  directoryQuotaTimer = null;
  lastTrackedDirectoryLookupKey = "";
  if (
    typeof stopActiveVoiceSearch === "function" &&
    document.getElementById("dir-mic-btn")?.classList.contains("listening")
  ) {
    stopActiveVoiceSearch();
  }

  const input = document.getElementById("directory-filter-input");
  if (input) input.value = "";
  toggleDirClearBtn();
  filterDirectory();
  input?.focus();
}

// --- FLOATING ACTION BAR (DIRECTORY CHIPS & SEARCH ITEMS) ---
function closeAllDirectoryActionTrays() {
  const bar = document.getElementById("directory-floating-bar");
  if (bar) {
    bar.classList.remove(
      "open",
      "has-scroll-left",
      "has-scroll-right",
      "is-more-open",
      "is-more-shift"
    );
    bar.removeAttribute("data-open-office");
  }
  document
    .querySelectorAll(
      ".directory-address-chip.selected-chip, .list-item.selected-chip, .dir-table-row.selected-chip, .mastery-weak-row.selected-chip"
    )
    .forEach((c) => c.classList.remove("selected-chip"));
}

function toggleFloatingBarMore(btnEl) {
  const bar = document.getElementById("directory-floating-bar");
  const drawer = bar?.querySelector(".floating-bar-more-drawer");
  if (!bar || !drawer) return;

  const isOpening = !bar.classList.contains("is-more-open");
  bar.classList.add("is-more-shift");
  bar.classList.toggle("is-more-open", isOpening);
  drawer.setAttribute("aria-hidden", isOpening ? "false" : "true");

  if (btnEl) {
    btnEl.classList.toggle("is-active", isOpening);
    btnEl.setAttribute("aria-expanded", isOpening ? "true" : "false");
  }

  const minTop =
    (document.querySelector(".app-bar")?.getBoundingClientRect().bottom || 64) +
    8;
  const maxBottom = window.innerHeight - 90;

  if (isOpening) {
    const curTop = parseFloat(bar.style.top) || bar.getBoundingClientRect().top;
    const primaryH = bar.querySelector(".card-actions")?.offsetHeight || 52;
    const moreRowH =
      bar.querySelector(".floating-bar-more-row")?.offsetHeight || 58;
    const projectedHeight = primaryH + moreRowH + 30;

    if (curTop + projectedHeight > maxBottom) {
      const clampedTop = Math.max(minTop, maxBottom - projectedHeight);
      bar.style.top = `${clampedTop}px`;
    }
  } else if (bar.dataset.baseTop) {
    bar.style.top = `${bar.dataset.baseTop}px`;
  }

  if (navigator.vibrate) navigator.vibrate(14);
}

function openDirectoryChipActions(chipEl) {
  if (!chipEl) return;
  const bar = document.getElementById("directory-floating-bar");
  if (!bar) return;

  const wasOpen = bar.classList.contains("open");
  const isSameAlreadyOpen =
    wasOpen &&
    (chipEl.classList.contains("selected-chip") ||
      (chipEl.getAttribute("data-record-id") &&
        chipEl.getAttribute("data-record-id") ===
          bar.getAttribute("data-open-record-id")));

  closeAllDirectoryActionTrays();
  if (isSameAlreadyOpen) return;

  bar.setAttribute(
    "data-open-record-id",
    chipEl.getAttribute("data-record-id") || ""
  );
  bar.setAttribute(
    "data-open-address",
    chipEl.getAttribute("data-address") || ""
  );

  let recordId = chipEl.getAttribute("data-record-id") || "";
  const address = chipEl.getAttribute("data-address") || "";
  const office = chipEl.getAttribute("data-office") || "";
  const pin = chipEl.getAttribute("data-pin") || "";

  if (!recordId && cachedPostOffices.length > 0) {
    const match = cachedPostOffices.find(
      (r) =>
        String(r.Address || "")
          .trim()
          .toLowerCase() === address.trim().toLowerCase() &&
        String(r.Office || "")
          .trim()
          .toLowerCase() === office.trim().toLowerCase()
    );
    if (match) recordId = String(match.id);
  }

  const favorites = getSafeStorage(FAV_KEY);
  const isFav = favorites.some((f) => String(f.id) === String(recordId));

  const officeType = detectOfficeType(address);
  const infoBtnHtml = recordId
    ? `<button onclick="event.stopPropagation(); openPoInfoModal('${escapeForOnclick(
        recordId
      )}')" class="toolbar-btn pill-btn-staff" title="Address Info, Description &amp; Google Maps" aria-label="Address Info, Description &amp; Google Maps"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="16" x2="12" y2="12"></line><line x1="12" y1="8" x2="12.01" y2="8"></line></svg> Info</button>`
    : "";

  const liveRecord = cachedPostOffices.find(
    (r) => String(r.id) === String(recordId)
  );
  if (
    liveRecord &&
    typeof isRecordReadOnly === "function" &&
    isRecordReadOnly(liveRecord)
  ) {
    return;
  }
  const isPriority = Number(liveRecord?.priority) >= 1;
  const isUnverified = isUnverifiedRecord(liveRecord);
  const isAutoTopOffice = officeType === "HO" || officeType === "SO";

  const isEligibleForMnemonic = Boolean(
    recordId &&
      liveRecord &&
      !isUnverified &&
      (Boolean(officeType) || isPriority) &&
      !isSelfParentOfficeRow(liveRecord.Address, liveRecord.Office)
  );
  const mnFound =
    isEligibleForMnemonic && typeof getOfficeMnemonicForRecord === "function"
      ? getOfficeMnemonicForRecord(liveRecord)
      : null;
  const hasSavedMnemonic = Boolean(
    mnFound &&
      (mnFound.hook?.hi ||
        mnFound.hook?.rom ||
        mnFound.pack?.mascot_hi ||
        mnFound.pack?.mascot_rom)
  );

  const trickBtnHtml =
    isEligibleForMnemonic && (hasSavedMnemonic || isCurrentUserSuperadmin)
      ? `<button onclick="event.stopPropagation(); openMnemonicRecallModal('${escapeForOnclick(
          recordId
        )}')" class="toolbar-btn pill-btn-trick" title="View memory trick to recall this address"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18h6"></path><path d="M10 22h4"></path><path d="M12 2a7 7 0 0 0-4 12.7V17h8v-2.3A7 7 0 0 0 12 2z"></path></svg> Trick</button>`
      : "";

  const verifyBtnHtml =
    recordId && isUnverified
      ? `<button onclick="event.stopPropagation(); verifySingleRecord('${escapeForOnclick(
          recordId
        )}')" class="toolbar-btn pill-btn-verify" title="Mark this address as Verified for all staff"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg> Verify</button>`
      : "";

  const priorityBtnHtml =
    recordId && !isAutoTopOffice
      ? `<button onclick="event.stopPropagation(); toggleRecordPriority('${escapeForOnclick(
          recordId
        )}', this)" class="toolbar-btn pill-btn-priority ${
          isPriority ? "is-active" : ""
        }" title="${
          isPriority
            ? "Priority ON (Shared with all staff) — Tap to remove"
            : "Mark as Priority (Shared with all staff)"
        }" aria-label="Toggle Shared Priority"><svg width="16" height="16" viewBox="0 0 24 24" fill="${
          isPriority ? "currentColor" : "none"
        }" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"></polygon></svg> Priority</button>`
      : "";

  const staffBtnHtml = officeType
    ? `<button onclick="event.stopPropagation(); showOfficeDetailsModal('${escapeForOnclick(
        address
      )}', '${escapeForOnclick(
        office
      )}')" class="toolbar-btn pill-btn-staff" title="View or edit ${escapeHTML(
        officeType
      )} Staff Details" aria-label="View or edit ${escapeHTML(
        officeType
      )} Staff Details"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle><path d="M23 21v-2a4 4 0 0 0-3-3.87"></path><path d="M16 3.13a4 4 0 0 1 0 7.75"></path></svg> Staff</button>`
    : "";

  const saveBtnHtml = `<button onclick="event.stopPropagation(); toggleFavorite('${escapeForOnclick(
    recordId
  )}', '${escapeForOnclick(address)}', '${escapeForOnclick(
    office
  )}', '${escapeForOnclick(pin)}', this)" class="toolbar-btn pill-btn-fav ${
    isFav ? "is-active" : ""
  }" title="Personal Favorite (saved only on this device)">${
    isFav ? `${ICON_STAR_FILLED} Saved` : `${ICON_STAR_OUTLINE} Save`
  }</button>`;

  const moreDotHtml = isUnverified
    ? `<span class="pill-more-dot is-verify" aria-hidden="true"></span>`
    : isPriority
    ? `<span class="pill-more-dot" aria-hidden="true"></span>`
    : isFav
    ? `<span class="pill-more-dot is-fav" aria-hidden="true"></span>`
    : "";

  bar.innerHTML = `
        <div class="card-actions">
          ${infoBtnHtml}
          <button onclick="event.stopPropagation(); viewHistory('${escapeForOnclick(
            recordId
          )}')" class="toolbar-btn pill-btn-history"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline></svg> History</button>
          <button onclick="event.stopPropagation(); updateRecord('${escapeForOnclick(
            recordId
          )}', '${escapeForOnclick(address)}', '${escapeForOnclick(
    office
  )}', '${escapeForOnclick(
    pin
  )}')" class="toolbar-btn pill-btn-edit"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"></path><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"></path></svg> Edit</button>
          <button onclick="event.stopPropagation(); deleteRecord('${escapeForOnclick(
            recordId
          )}')" class="toolbar-btn pill-btn-delete"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"></path><path d="M10 11v6"></path><path d="M14 11v6"></path><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"></path></svg> Delete</button>
          <button type="button" onclick="event.stopPropagation(); toggleFloatingBarMore(this)" class="toolbar-btn pill-btn-more" aria-expanded="false" aria-label="More options" title="More options (Staff, Verify, Priority, Trick, Save)">${moreDotHtml}<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="12" cy="5" r="2"></circle><circle cx="12" cy="12" r="2"></circle><circle cx="12" cy="19" r="2"></circle></svg> More</button>
        </div>
        <div class="floating-bar-more-drawer" aria-hidden="true">
          <div class="floating-bar-more-inner">
            <div class="floating-bar-more-row">
              ${staffBtnHtml}
              ${verifyBtnHtml}
              ${priorityBtnHtml}
              ${trickBtnHtml}
              ${saveBtnHtml}
            </div>
          </div>
        </div>
      `;

  positionAndOpenFloatingBar(chipEl, bar, !wasOpen);
}

function positionAndOpenFloatingBar(anchorEl, bar, shouldPushHistory = true) {
  const rect = anchorEl.getBoundingClientRect();
  const barWidth = bar.offsetWidth;
  const barHeight = bar.offsetHeight;
  const margin = 12;

  let left = rect.left + rect.width / 2 - barWidth / 2;
  left = Math.max(
    margin,
    Math.min(left, window.innerWidth - barWidth - margin)
  );

  const minTop =
    (document.querySelector(".app-bar")?.getBoundingClientRect().bottom || 64) +
    8;
  let top = rect.bottom + 8;
  if (top + barHeight > window.innerHeight - 90) {
    top = rect.top - barHeight - 8;
  }
  top = Math.max(minTop, Math.min(top, window.innerHeight - barHeight - 16));

  bar.style.left = `${left}px`;
  bar.style.top = `${top}px`;
  bar.dataset.baseTop = String(top);

  anchorEl.classList.add("selected-chip");
  bar.classList.add("open");

  const actionsEl = bar.querySelector(".card-actions");
  if (actionsEl) {
    const syncFade = () => {
      const canScrollRight =
        actionsEl.scrollLeft + actionsEl.clientWidth <
        actionsEl.scrollWidth - 4;
      const canScrollLeft = actionsEl.scrollLeft > 4;
      bar.classList.toggle("has-scroll-right", canScrollRight);
      bar.classList.toggle("has-scroll-left", canScrollLeft);
    };
    actionsEl.scrollLeft = 0;
    actionsEl.addEventListener("scroll", syncFade, { passive: true });
    syncFade();
    requestAnimationFrame(syncFade);
  }

  if (shouldPushHistory && typeof window.pushPwaNavStep === "function") {
    window.pushPwaNavStep("popover");
  }
  if (typeof dmFeedback === "function") dmFeedback("tap");
}

function openDirectoryOfficeActions(rowEl) {
  if (!rowEl) return;
  const bar = document.getElementById("directory-floating-bar");
  if (!bar) return;

  const office = rowEl.getAttribute("data-office") || "";
  const pin = rowEl.getAttribute("data-pin") || "";
  if (!office) return;

  const wasOpen = bar.classList.contains("open");
  const isSameAlreadyOpen =
    wasOpen &&
    (rowEl.classList.contains("selected-chip") ||
      bar.getAttribute("data-open-office") === office);

  closeAllDirectoryActionTrays();
  if (isSameAlreadyOpen) return;

  bar.removeAttribute("data-open-record-id");
  bar.removeAttribute("data-open-address");
  bar.setAttribute("data-open-office", office);

  const safeOfficeJs = escapeForOnclick(office);
  const safePinJs = escapeForOnclick(pin);
  const safeOfficeHtml = escapeHTML(office);
  const staffCount =
    typeof getOfficeStaffCount === "function" ? getOfficeStaffCount(office) : 0;
  const staffTitle =
    staffCount > 0
      ? `Office Staff Details (${staffCount} saved)`
      : `Add Staff Details for ${safeOfficeHtml}`;

  bar.innerHTML = `
      <div class="card-actions">
        <button onclick="event.stopPropagation(); showParentOfficeDetailsModal('${safeOfficeJs}', '${safePinJs}')" class="toolbar-btn pill-btn-staff" title="${staffTitle}"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle><path d="M23 21v-2a4 4 0 0 0-3-3.87"></path><path d="M16 3.13a4 4 0 0 1 0 7.75"></path></svg> Staff</button>
          <button onclick="event.stopPropagation(); practiceOfficeFromDirectory('${safeOfficeJs}')" class="toolbar-btn pill-btn-history" title="Practice ${safeOfficeHtml} in Learn &amp; Quiz"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 10v6M2 10l10-5 10 5-10 5z"></path><path d="M6 12v5c0 1.7 2.7 3 6 3s6-1.3 6-3v-5"></path></svg> Learn</button>
          <button onclick="event.stopPropagation(); quickPriorityForOffice('${safeOfficeJs}', '${safePinJs}')" class="toolbar-btn pill-btn-priority" title="Manage priority addresses in ${safeOfficeHtml}"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"></polygon></svg> Priority</button>
          <button onclick="event.stopPropagation(); quickVerifyForOffice('${safeOfficeJs}', '${safePinJs}')" class="toolbar-btn pill-btn-verify" title="Bulk verify unverified addresses in ${safeOfficeHtml}"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg> Verify</button>
          <button onclick="event.stopPropagation(); quickAddForOffice('${safeOfficeJs}', '${safePinJs}')" class="toolbar-btn pill-btn-edit" title="Add multiple addresses to ${safeOfficeHtml}"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg> Add</button>
          <button onclick="event.stopPropagation(); quickDeleteForOffice('${safeOfficeJs}', '${safePinJs}')" class="toolbar-btn pill-btn-delete" title="Delete multiple addresses from ${safeOfficeHtml}"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"></path><path d="M10 11v6"></path><path d="M14 11v6"></path><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"></path></svg> Delete</button>
        </div>
      `;

  positionAndOpenFloatingBar(rowEl, bar, !wasOpen);
}

// First tap outside closes the open options; second tap opens a new address
document.addEventListener(
  "click",
  (e) => {
    const bar = document.getElementById("directory-floating-bar");
    if (!bar || !bar.classList.contains("open")) return;
    if (e.target.closest("#directory-floating-bar")) return;

    closeAllDirectoryActionTrays();

    if (
      e.target.closest(
        ".card-priority-btn, .table-priority-btn, .card-verify-btn, .table-verify-btn, .card-ref-btn, .table-ref-btn"
      )
    )
      return;

    if (
      e.target.closest(
        ".directory-address-chip, .list-item, .dir-table-row, .mastery-weak-row"
      )
    ) {
      e.stopPropagation();
      e.preventDefault();
    }
  },
  true
);

document.addEventListener(
  "scroll",
  (e) => {
    const bar = document.getElementById("directory-floating-bar");
    if (!bar || !bar.classList.contains("open")) return;
    if (e.target instanceof Element && bar.contains(e.target)) return;
    closeAllDirectoryActionTrays();
  },
  { capture: true, passive: true }
);

// --- OFFICE STAFF DETAILS MODAL (BO / SO / HO CRUD) ---
let activeOfficeRecord = null;
let activeOfficeType = null;
let activeOfficeMode = "child"; // "parent" (office_staff) | "child" (post_offices)
let activeOfficeKey = null;
let activeParentOfficeMeta = { office: "", pin: "" };

// getOfficeStaffCount(), hasValidValue(), normalizeStaffList(), parsePaList(), and parseMtsList() are shared in 04-data-sync.js
function showParentOfficeDetailsModal(officeName, pinNumber = "") {
  closeAllDirectoryActionTrays();
  const cleanOffice = String(officeName || "").trim();
  if (!cleanOffice) return;
  window.ensureModalMounted?.("office-details-modal-overlay");
  window.observeDynamicClearContainer?.("office-modal-body");

  const key =
    typeof normalizeOfficeKey === "function"
      ? normalizeOfficeKey(cleanOffice)
      : cleanOffice.toLowerCase();

  const existing =
    typeof getDeliveryOfficeByName === "function"
      ? getDeliveryOfficeByName(cleanOffice)
      : null;

  const officeType =
    existing?.office_type ||
    (detectOfficeType(cleanOffice) === "HO"
      ? "HO"
      : /\bRMS\b/i.test(cleanOffice.replace(/\./g, ""))
      ? "RMS"
      : /\bNSH\b/i.test(cleanOffice.replace(/\./g, ""))
      ? "NSH"
      : /\bICH\b/i.test(cleanOffice.replace(/\./g, ""))
      ? "ICH"
      : /\bPH\b/i.test(cleanOffice.replace(/\./g, ""))
      ? "L1_PH"
      : "SO");

  let resolvedPin = existing?.pin
    ? String(existing.pin).trim()
    : pinNumber && pinNumber !== "N/A"
    ? String(pinNumber).trim()
    : "";
  if (!resolvedPin && typeof cachedPostOffices !== "undefined") {
    const match = cachedPostOffices.find(
      (r) =>
        typeof normalizeOfficeKey === "function" &&
        normalizeOfficeKey(r.Office) === key &&
        r.Pin
    );
    if (match) resolvedPin = String(match.Pin).trim();
  }

  activeOfficeMode = "parent";
  activeOfficeKey = key;
  activeOfficeType = officeType;
  activeParentOfficeMeta = {
    id: existing?.id ?? null,
    office: existing?.office_name || cleanOffice,
    pin: resolvedPin,
  };
  activeOfficeRecord = existing || {
    id: null,
    office_name: cleanOffice,
    office_key: key,
    office_type: officeType,
    pin: resolvedPin ? Number(resolvedPin) : null,
    pm_name: null,
    pm_contact: null,
    spm_name: null,
    spm_contact: null,
    pa_list: [],
    mts_list: [],
  };

  const badgeLabels = {
    SO: "Sub Office (SO)",
    HO: "Head Office (HO)",
    RMS: "RMS Office",
    NSH: "National Sorting Hub (NSH)",
    ICH: "Intra Circle Hub (ICH)",
    L1_PH: "Parcel Hub (PH)",
    L2_PH: "Parcel Hub (PH)",
  };

  document.getElementById("office-modal-badge").textContent =
    badgeLabels[officeType] || officeType;
  document.getElementById("office-modal-title").textContent = cleanOffice;
  document.getElementById("office-modal-subtitle").textContent = `📍 PIN: ${
    resolvedPin || "N/A"
  } • ${existing?.is_home_hub ? "Sorting Hub Staff" : "Delivery Office Staff"}`;

  renderOfficeStaffViewMode();
  document.getElementById("office-details-modal-overlay").classList.add("show");
  refreshStaffModalRegisteredMembers();
}

function refreshStaffModalRegisteredMembers() {
  if (typeof ensureMembersDirectoryWarmed !== "function") return;
  const openKey = activeOfficeKey;
  const openRecId = activeOfficeRecord?.id;
  ensureMembersDirectoryWarmed(false).then(() => {
    const isOpen = document
      .getElementById("office-details-modal-overlay")
      ?.classList.contains("show");
    const isViewMode = !document
      .getElementById("office-modal-view-actions")
      ?.classList.contains("hidden");
    if (
      isOpen &&
      isViewMode &&
      activeOfficeKey === openKey &&
      activeOfficeRecord?.id === openRecId
    ) {
      renderOfficeStaffViewMode();
    }
  });
}

function buildRegisteredStaffCardHTML(member) {
  const name = member.name || "DakMitra User";
  const desig = member.designation || "Employee";
  const hasPhone = hasValidValue(member.mobile);
  const cleanPhone = hasPhone
    ? String(member.mobile).replace(/[^\d+]/g, "")
    : "";
  const badgeHtml = member.is_admin
    ? getAdminBadgeHTML("margin-left: 6px;")
    : member.is_office_admin && typeof getOfficeAdminBadgeHTML === "function"
    ? getOfficeAdminBadgeHTML("margin-left: 6px;")
    : "";

  const contactLine = hasPhone
    ? `<div style="font-size: 13px; color: var(--text-light); margin-top: 2px;">📞 ${escapeHTML(
        member.mobile
      )}</div>`
    : member.show_mobile === false
    ? `<div style="font-size: 11.5px; color: var(--text-light); margin-top: 2px;">🔒 Mobile hidden</div>`
    : "";

  return `
      <div
        class="staff-detail-card"
        style="cursor: pointer;"
        onclick="openUserProfileModal('${escapeForOnclick(
          member.id
        )}', '${escapeForOnclick(name)}')"
        title="Tap to view ${escapeHTML(name)}'s profile"
      >
        <div style="min-width: 0; flex: 1;">
          <span class="staff-role-label">${escapeHTML(desig)}${badgeHtml}</span>
          <div class="staff-person-name">${escapeHTML(name)}</div>
          ${contactLine}
        </div>
        ${
          cleanPhone
            ? `<a href="tel:${escapeHTML(
                cleanPhone
              )}" class="staff-call-btn" onclick="event.stopPropagation()">📞 Call</a>`
            : ""
        }
      </div>
    `;
}

function buildStaffCardHTML(roleLabel, personName, contactNumber) {
  const hasName = hasValidValue(personName);
  const hasContact = hasValidValue(contactNumber);

  if (!hasName && !hasContact) return "";

  const cleanPhone = hasContact
    ? String(contactNumber).replace(/[^\d+]/g, "")
    : "";

  return `
      <div class="staff-detail-card">
        <div style="min-width: 0; flex: 1;">
          <span class="staff-role-label">${escapeHTML(roleLabel)}</span>
          ${
            hasName
              ? `<div class="staff-person-name">${escapeHTML(personName)}</div>`
              : ""
          }
          ${
            hasContact
              ? `<div style="font-size: 13px; color: var(--text-light); margin-top: 2px;">📞 ${escapeHTML(
                  contactNumber
                )}</div>`
              : ""
          }
        </div>
        ${
          cleanPhone
            ? `<a href="tel:${escapeHTML(
                cleanPhone
              )}" class="staff-call-btn">📞 Call</a>`
            : ""
        }
      </div>
    `;
}

function showOfficeDetailsModal(addressName, parentOfficeName) {
  closeAllDirectoryActionTrays();
  const officeType = detectOfficeType(addressName);
  if (!officeType) return;

  const record =
    cachedPostOffices.find(
      (r) =>
        String(r.Address || "")
          .trim()
          .toLowerCase() === String(addressName).trim().toLowerCase() &&
        String(r.Office || "")
          .trim()
          .toLowerCase() === String(parentOfficeName).trim().toLowerCase()
    ) ||
    cachedPostOffices.find(
      (r) =>
        String(r.Address || "")
          .trim()
          .toLowerCase() === String(addressName).trim().toLowerCase()
    );

  if (!record) {
    return showToast("⚠️ Office record not found in local database.");
  }
  window.ensureModalMounted?.("office-details-modal-overlay");
  window.observeDynamicClearContainer?.("office-modal-body");

  const staffRec =
    typeof getBranchOfficeStaffByPoId === "function"
      ? getBranchOfficeStaffByPoId(record.id)
      : null;

  activeOfficeMode = "child";
  activeOfficeKey = null;
  activeOfficeRecord = {
    ...record,
    bpm_name: staffRec?.bpm_name ?? null,
    bpm_contact: staffRec?.bpm_contact ?? null,
    abpm_name: staffRec?.abpm_name ?? null,
    abpm_contact: staffRec?.abpm_contact ?? null,
    spm_name: staffRec?.spm_name ?? null,
    spm_contact: staffRec?.spm_contact ?? null,
    pm_name: staffRec?.pm_name ?? null,
    pm_contact: staffRec?.pm_contact ?? null,
    pa_list: staffRec?.pa_list ?? [],
    mts_list: staffRec?.mts_list ?? [],
  };
  activeOfficeType = officeType;

  const badgeLabels = {
    BO: "Branch Office (BO)",
    SO: "Sub Office (SO)",
    HO: "Head Office (HO)",
  };

  document.getElementById("office-modal-badge").textContent =
    badgeLabels[officeType] || officeType;
  document.getElementById("office-modal-title").textContent =
    record.Address || addressName;
  document.getElementById("office-modal-subtitle").textContent = `🏢 ${
    record.Office || parentOfficeName || "N/A"
  } • 📍 PIN: ${record.Pin || "N/A"}`;

  renderOfficeStaffViewMode();
  document.getElementById("office-details-modal-overlay").classList.add("show");
  refreshStaffModalRegisteredMembers();
}

function renderOfficeStaffViewMode() {
  const record = activeOfficeRecord || {};
  const officeType = activeOfficeType;

  document.getElementById("office-modal-edit-btn").classList.remove("hidden");
  document
    .getElementById("office-modal-view-actions")
    .classList.remove("hidden");
  document.getElementById("office-modal-edit-actions").classList.add("hidden");

  const regOfficeId =
    activeOfficeMode === "parent"
      ? record.id ?? activeParentOfficeMeta?.id
      : record.office_id;
  const regBranchId = activeOfficeMode === "child" ? record.id : null;
  const registeredStaff =
    typeof getRegisteredStaffForOffice === "function"
      ? getRegisteredStaffForOffice(regOfficeId, regBranchId)
      : [];

  const isDupOfRegistered = (n, c) =>
    typeof isManualStaffDuplicateOfRegistered === "function"
      ? isManualStaffDuplicateOfRegistered(n, c, registeredStaff)
      : false;

  const registeredHtml = registeredStaff
    .map((m) => buildRegisteredStaffCardHTML(m))
    .join("");

  let manualHtml = "";

  if (officeType === "BO") {
    if (!isDupOfRegistered(record.bpm_name, record.bpm_contact)) {
      manualHtml += buildStaffCardHTML(
        "Branch Post Master (BPM)",
        record.bpm_name,
        record.bpm_contact
      );
    }
    if (!isDupOfRegistered(record.abpm_name, record.abpm_contact)) {
      manualHtml += buildStaffCardHTML(
        "Assistant Branch Post Master (ABPM)",
        record.abpm_name,
        record.abpm_contact
      );
    }
  } else if (
    officeType === "SO" ||
    officeType === "HO" ||
    isSortingHubType(officeType)
  ) {
    const isSortingHub = isSortingHubType(officeType);

    if (officeType === "SO") {
      if (!isDupOfRegistered(record.spm_name, record.spm_contact)) {
        manualHtml += buildStaffCardHTML(
          "Sub Post Master (SPM)",
          record.spm_name,
          record.spm_contact
        );
      }
    } else if (officeType === "HO") {
      if (!isDupOfRegistered(record.pm_name, record.pm_contact)) {
        manualHtml += buildStaffCardHTML(
          "Post Master (PM)",
          record.pm_name,
          record.pm_contact
        );
      }
    }

    const paEntries = parsePaList(record).filter(
      (pa) => !isDupOfRegistered(pa.name, pa.contact)
    );
    paEntries.forEach((pa, idx) => {
      const baseRole = isSortingHub
        ? "Sorting Assistant (SA"
        : "Postal Assistant (PA";
      const label =
        paEntries.length > 1 ? `${baseRole} #${idx + 1})` : `${baseRole})`;
      manualHtml += buildStaffCardHTML(label, pa.name, pa.contact);
    });

    const mtsEntries = parseMtsList(record).filter(
      (mts) => !isDupOfRegistered(mts.name, mts.contact)
    );
    mtsEntries.forEach((mts, idx) => {
      const label =
        mtsEntries.length > 1
          ? `Multi Tasking Staff (MTS #${idx + 1})`
          : "Multi Tasking Staff (MTS)";
      manualHtml += buildStaffCardHTML(label, mts.name, mts.contact);
    });
  }

  let cardsHtml = "";
  if (registeredHtml && manualHtml) {
    cardsHtml = `
      <span class="appr-filter-label">DakMitra Staff (${registeredStaff.length})</span>
      ${registeredHtml}
      <span class="appr-filter-label" style="margin-top: 6px;">Other / Manual Staff</span>
      ${manualHtml}`;
  } else {
    cardsHtml = registeredHtml || manualHtml;
  }

  const editBtn = document.getElementById("office-modal-edit-btn");
  const bodyEl = document.getElementById("office-modal-body");

  if (!cardsHtml.trim()) {
    editBtn.innerHTML = "➕ Add";
    bodyEl.innerHTML = `
        <div class="list-empty" style="padding: 24px 16px; margin: 0; gap: 10px;">
          <span>No staff details stored for this ${officeType} yet.</span>
          <button type="button" class="btn" style="width: auto; padding: 8px 16px; font-size: 13px;" onclick="openOfficeStaffEditor()">
            ➕ Add ${officeType} Details
          </button>
        </div>
      `;
  } else {
    editBtn.innerHTML = manualHtml.trim() ? "✎ Edit" : "➕ Add";
    bodyEl.innerHTML = cardsHtml;
  }
}

function openOfficeStaffEditor() {
  const record = activeOfficeRecord || {};
  const officeType = activeOfficeType;

  document.getElementById("office-modal-edit-btn").classList.add("hidden");
  document.getElementById("office-modal-view-actions").classList.add("hidden");
  document
    .getElementById("office-modal-edit-actions")
    .classList.remove("hidden");

  const bodyEl = document.getElementById("office-modal-body");
  let formHtml = "";

  if (officeType === "BO") {
    formHtml = `
        <div class="staff-edit-group">
          <div class="staff-edit-header">
            <span class="staff-role-label" style="margin:0;">Branch Post Master (BPM)</span>
            <button type="button" class="staff-remove-btn" onclick="clearStaffFieldGroup('crud-bpm-name', 'crud-bpm-contact')">Clear</button>
          </div>
          <div class="staff-edit-inputs">
            <input type="text" id="crud-bpm-name" placeholder="BPM Full Name" value="${escapeHTML(
              record.bpm_name || ""
            )}" />
            <input type="tel" inputmode="numeric" id="crud-bpm-contact" placeholder="Contact Number" maxlength="15" value="${escapeHTML(
              record.bpm_contact || ""
            )}" />
          </div>
        </div>
  
        <div class="staff-edit-group">
          <div class="staff-edit-header">
            <span class="staff-role-label" style="margin:0;">Assistant Branch Post Master (ABPM)</span>
            <button type="button" class="staff-remove-btn" onclick="clearStaffFieldGroup('crud-abpm-name', 'crud-abpm-contact')">Clear</button>
          </div>
          <div class="staff-edit-inputs">
            <input type="text" id="crud-abpm-name" placeholder="ABPM Full Name" value="${escapeHTML(
              record.abpm_name || ""
            )}" />
            <input type="tel" inputmode="numeric" id="crud-abpm-contact" placeholder="Contact Number" maxlength="15" value="${escapeHTML(
              record.abpm_contact || ""
            )}" />
          </div>
        </div>
      `;
    bodyEl.innerHTML = formHtml;
  } else if (
    officeType === "SO" ||
    officeType === "HO" ||
    officeType === "NSH" ||
    officeType === "ICH"
  ) {
    const isSortingHub = officeType === "NSH" || officeType === "ICH";
    const assistantShort = isSortingHub ? "SA" : "PA";
    const assistantHeading = isSortingHub
      ? "Sorting Assistants (SA)"
      : "Postal Assistants (PA)";
    const existingPAs = parsePaList(record);
    const existingMTS = parseMtsList(record);

    const headRoleHtml =
      officeType === "SO"
        ? `
        <div class="staff-edit-group">
          <div class="staff-edit-header">
            <span class="staff-role-label" style="margin:0;">Sub Post Master (SPM)</span>
            <button type="button" class="staff-remove-btn" onclick="clearStaffFieldGroup('crud-spm-name', 'crud-spm-contact')">Clear</button>
          </div>
          <div class="staff-edit-inputs">
            <input type="text" id="crud-spm-name" placeholder="SPM Full Name" value="${escapeHTML(
              record.spm_name || ""
            )}" />
            <input type="tel" inputmode="numeric" id="crud-spm-contact" placeholder="Contact Number" maxlength="15" value="${escapeHTML(
              record.spm_contact || ""
            )}" />
          </div>
        </div>`
        : officeType === "HO"
        ? `
        <div class="staff-edit-group">
          <div class="staff-edit-header">
            <span class="staff-role-label" style="margin:0;">Post Master (PM)</span>
            <button type="button" class="staff-remove-btn" onclick="clearStaffFieldGroup('crud-pm-name', 'crud-pm-contact')">Clear</button>
          </div>
          <div class="staff-edit-inputs">
            <input type="text" id="crud-pm-name" placeholder="Post Master Name" value="${escapeHTML(
              record.pm_name || ""
            )}" />
            <input type="tel" inputmode="numeric" id="crud-pm-contact" placeholder="Contact Number" maxlength="15" value="${escapeHTML(
              record.pm_contact || ""
            )}" />
          </div>
        </div>`
        : "";

    formHtml = `
        ${headRoleHtml}
  
        <div style="display: flex; justify-content: space-between; align-items: center; margin-top: 4px;">
          <span class="staff-role-label" style="margin: 0;">${assistantHeading}</span>
          <button type="button" class="staff-icon-btn" onclick="addPaInputRow('', '', '${assistantShort}')">➕ Add ${assistantShort}</button>
        </div>
        <div id="crud-pa-list-container" style="display: flex; flex-direction: column; gap: 10px;"></div>
  
        <div style="display: flex; justify-content: space-between; align-items: center; margin-top: 8px;">
          <span class="staff-role-label" style="margin: 0;">Multi Tasking Staff (MTS)</span>
          <button type="button" class="staff-icon-btn" onclick="addMtsInputRow()">➕ Add MTS</button>
        </div>
        <div id="crud-mts-list-container" style="display: flex; flex-direction: column; gap: 10px;"></div>
      `;

    bodyEl.innerHTML = formHtml;

    if (existingPAs.length === 0) {
      addPaInputRow("", "", assistantShort);
    } else {
      existingPAs.forEach((pa) =>
        addPaInputRow(pa.name, pa.contact, assistantShort)
      );
    }

    if (existingMTS.length === 0) {
      addMtsInputRow("", "");
    } else {
      existingMTS.forEach((mts) => addMtsInputRow(mts.name, mts.contact));
    }
  }
}

function clearStaffFieldGroup(nameInputId, contactInputId) {
  const n = document.getElementById(nameInputId);
  const c = document.getElementById(contactInputId);
  if (n) n.value = "";
  if (c) c.value = "";
}

function addPaInputRow(name = "", contact = "", roleShort = "PA") {
  const container = document.getElementById("crud-pa-list-container");
  if (!container) return;

  const isSA = roleShort === "SA";
  const label = isSA ? "Sorting Assistant (SA)" : "Postal Assistant (PA)";
  const ph = isSA ? "SA Full Name" : "PA Full Name";

  const row = document.createElement("div");
  row.className = "staff-edit-group pa-crud-row";
  row.innerHTML = `
      <div class="staff-edit-header">
        <span class="staff-role-label" style="margin:0;">${label}</span>
        <button type="button" class="staff-remove-btn" onclick="this.closest('.pa-crud-row').remove()">✕ Remove</button>
      </div>
      <div class="staff-edit-inputs">
        <input type="text" class="crud-pa-name" placeholder="${ph}" value="${escapeHTML(
    name
  )}" />
        <input type="tel" inputmode="numeric" class="crud-pa-contact" placeholder="Contact Number" maxlength="15" value="${escapeHTML(
          contact
        )}" />
      </div>
    `;
  container.appendChild(row);
}

function addMtsInputRow(name = "", contact = "") {
  const container = document.getElementById("crud-mts-list-container");
  if (!container) return;

  const row = document.createElement("div");
  row.className = "staff-edit-group mts-crud-row";
  row.innerHTML = `
      <div class="staff-edit-header">
        <span class="staff-role-label" style="margin:0;">Multi Tasking Staff (MTS)</span>
        <button type="button" class="staff-remove-btn" onclick="this.closest('.mts-crud-row').remove()">✕ Remove</button>
      </div>
      <div class="staff-edit-inputs">
        <input type="text" class="crud-mts-name" placeholder="MTS Full Name" value="${escapeHTML(
          name
        )}" />
        <input type="tel" inputmode="numeric" class="crud-mts-contact" placeholder="Contact Number" maxlength="15" value="${escapeHTML(
          contact
        )}" />
      </div>
    `;
  container.appendChild(row);
}

async function saveOfficeStaffDetails() {
  if (activeOfficeMode === "parent") {
    if (!activeParentOfficeMeta.office) return;
  } else {
    if (!activeOfficeRecord || !activeOfficeRecord.id) return;
  }

  let updatePayload = {};

  if (activeOfficeType === "BO") {
    const bpmName = document.getElementById("crud-bpm-name")?.value.trim();
    const bpmContact = document
      .getElementById("crud-bpm-contact")
      ?.value.trim();
    const abpmName = document.getElementById("crud-abpm-name")?.value.trim();
    const abpmContact = document
      .getElementById("crud-abpm-contact")
      ?.value.trim();

    updatePayload = {
      bpm_name: bpmName || null,
      bpm_contact: bpmContact || null,
      abpm_name: abpmName || null,
      abpm_contact: abpmContact || null,
    };
  } else if (
    activeOfficeType === "SO" ||
    activeOfficeType === "HO" ||
    isSortingHubType(activeOfficeType)
  ) {
    const paRows = document.querySelectorAll(".pa-crud-row");
    const paList = [];
    paRows.forEach((row) => {
      const n = row.querySelector(".crud-pa-name")?.value.trim() || "";
      const c = row.querySelector(".crud-pa-contact")?.value.trim() || "";
      if (n || c) paList.push({ name: n, contact: c });
    });

    const mtsRows = document.querySelectorAll(".mts-crud-row");
    const mtsList = [];
    mtsRows.forEach((row) => {
      const n = row.querySelector(".crud-mts-name")?.value.trim() || "";
      const c = row.querySelector(".crud-mts-contact")?.value.trim() || "";
      if (n || c) mtsList.push({ name: n, contact: c });
    });

    if (activeOfficeType === "SO") {
      const spmName = document.getElementById("crud-spm-name")?.value.trim();
      const spmContact = document
        .getElementById("crud-spm-contact")
        ?.value.trim();

      updatePayload = {
        spm_name: spmName || null,
        spm_contact: spmContact || null,
        pa_list: paList,
        mts_list: mtsList,
      };
    } else if (activeOfficeType === "HO") {
      const pmName = document.getElementById("crud-pm-name")?.value.trim();
      const pmContact = document
        .getElementById("crud-pm-contact")
        ?.value.trim();

      updatePayload = {
        pm_name: pmName || null,
        pm_contact: pmContact || null,
        pa_list: paList,
        mts_list: mtsList,
      };
    } else {
      updatePayload = {
        pa_list: paList,
        mts_list: mtsList,
      };
    }
  }

  const modeSnap = activeOfficeMode;
  const typeSnap = activeOfficeType;
  const keySnap = activeOfficeKey;
  const parentMetaSnap = { ...activeParentOfficeMeta };
  const recordSnap = {
    ...(activeOfficeRecord || {}),
    pa_list: Array.isArray(activeOfficeRecord?.pa_list)
      ? activeOfficeRecord.pa_list.map((x) => ({ ...x }))
      : [],
    mts_list: Array.isArray(activeOfficeRecord?.mts_list)
      ? activeOfficeRecord.mts_list.map((x) => ({ ...x }))
      : [],
  };
  const payloadSnap = {
    ...updatePayload,
    pa_list: Array.isArray(updatePayload.pa_list)
      ? updatePayload.pa_list.map((x) => ({ ...x }))
      : undefined,
    mts_list: Array.isArray(updatePayload.mts_list)
      ? updatePayload.mts_list.map((x) => ({ ...x }))
      : undefined,
  };
  const titleLabel =
    modeSnap === "parent"
      ? parentMetaSnap.office
      : recordSnap.Address || "office";

  // Close Staff modal immediately so user can continue working
  closeOfficeDetailsModal();

  runBackgroundJob({
    label: `Saving staff for ${titleLabel}...`,
    run: async () => {
      if (!(await ensureOnline("Connect to internet to save changes."))) {
        throw new Error("No internet connection.");
      }

      if (modeSnap === "parent") {
        const officeName = parentMetaSnap.office;
        const officeKey =
          keySnap ||
          (typeof normalizeOfficeKey === "function"
            ? normalizeOfficeKey(officeName)
            : officeName.toLowerCase());
        let targetId = recordSnap?.id ?? parentMetaSnap?.id;

        if (
          typeof isBasePackDeliveryOffice === "function" &&
          isBasePackDeliveryOffice(recordSnap) &&
          typeof ensureDeliveryOfficeProvisioned === "function"
        ) {
          const liveOff = await ensureDeliveryOfficeProvisioned(recordSnap);
          targetId = liveOff.id;
        }

        let query = supabaseClient.from("delivery_offices").update(payloadSnap);
        query =
          targetId !== undefined && targetId !== null && Number(targetId) > 0
            ? query.eq("id", targetId)
            : query.eq("office_key", officeKey);

        const { data: savedRow, error } = await query
          .select(DELIVERY_OFFICES_SELECT_COLUMNS)
          .single();
        if (error) throw error;

        const merged = savedRow || { ...recordSnap, ...payloadSnap };
        if (activeOfficeMode === "parent" && activeOfficeKey === keySnap) {
          activeOfficeRecord = merged;
        }
        if (typeof upsertLocalDeliveryOffice === "function") {
          upsertLocalDeliveryOffice(merged);
        }
      } else {
        let targetPoId = recordSnap.id;
        if (
          typeof isBasePackRecord === "function" &&
          isBasePackRecord(recordSnap) &&
          typeof promoteBasePackPostOffice === "function"
        ) {
          const livePo = await promoteBasePackPostOffice(recordSnap, 0);
          targetPoId = livePo.id;
        }

        const { error } = await supabaseClient.rpc(
          "update_post_office_staff_details",
          {
            p_post_office_id: Number(targetPoId),
            p_office_type: typeSnap,
            p_payload: payloadSnap,
          }
        );
        if (error) throw error;

        if (
          activeOfficeMode === "child" &&
          (String(activeOfficeRecord?.id) === String(recordSnap.id) ||
            String(activeOfficeRecord?.id) === String(targetPoId))
        ) {
          activeOfficeRecord.id = targetPoId;
          Object.assign(activeOfficeRecord, payloadSnap);
        }

        const isNowEmpty =
          typeSnap === "BO"
            ? !payloadSnap.bpm_name &&
              !payloadSnap.bpm_contact &&
              !payloadSnap.abpm_name &&
              !payloadSnap.abpm_contact
            : typeSnap === "SO"
            ? !payloadSnap.spm_name &&
              !payloadSnap.spm_contact &&
              (!payloadSnap.pa_list || payloadSnap.pa_list.length === 0) &&
              (!payloadSnap.mts_list || payloadSnap.mts_list.length === 0)
            : !payloadSnap.pm_name &&
              !payloadSnap.pm_contact &&
              (!payloadSnap.pa_list || payloadSnap.pa_list.length === 0) &&
              (!payloadSnap.mts_list || payloadSnap.mts_list.length === 0);

        if (isNowEmpty) {
          if (typeof removeLocalBranchOfficeStaff === "function") {
            removeLocalBranchOfficeStaff(targetPoId);
          }
        } else if (typeof upsertLocalBranchOfficeStaff === "function") {
          upsertLocalBranchOfficeStaff({
            post_office_id: targetPoId,
            office_type: typeSnap,
            ...payloadSnap,
          });
        }
      }

      showToast("✅ Office details updated!");
    },
    restore: () => {
      if (modeSnap === "parent") {
        showParentOfficeDetailsModal(parentMetaSnap.office, parentMetaSnap.pin);
      } else {
        showOfficeDetailsModal(recordSnap.Address, recordSnap.Office);
      }
      activeOfficeRecord = { ...recordSnap, ...payloadSnap };
      openOfficeStaffEditor();

      const setVal = (id, v) => {
        const el = document.getElementById(id);
        if (el) el.value = v || "";
      };
      if (typeSnap === "BO") {
        setVal("crud-bpm-name", payloadSnap.bpm_name);
        setVal("crud-bpm-contact", payloadSnap.bpm_contact);
        setVal("crud-abpm-name", payloadSnap.abpm_name);
        setVal("crud-abpm-contact", payloadSnap.abpm_contact);
      } else {
        if (typeSnap === "SO") {
          setVal("crud-spm-name", payloadSnap.spm_name);
          setVal("crud-spm-contact", payloadSnap.spm_contact);
        } else if (typeSnap === "HO") {
          setVal("crud-pm-name", payloadSnap.pm_name);
          setVal("crud-pm-contact", payloadSnap.pm_contact);
        }
        const assistantShort = isSortingHubType(typeSnap) ? "SA" : "PA";
        const paWrap = document.getElementById("crud-pa-list-container");
        if (
          paWrap &&
          Array.isArray(payloadSnap.pa_list) &&
          payloadSnap.pa_list.length > 0
        ) {
          paWrap.innerHTML = "";
          payloadSnap.pa_list.forEach((pa) =>
            addPaInputRow(pa.name, pa.contact, assistantShort)
          );
        }
        const mtsWrap = document.getElementById("crud-mts-list-container");
        if (
          mtsWrap &&
          Array.isArray(payloadSnap.mts_list) &&
          payloadSnap.mts_list.length > 0
        ) {
          mtsWrap.innerHTML = "";
          payloadSnap.mts_list.forEach((mts) =>
            addMtsInputRow(mts.name, mts.contact)
          );
        }
      }
      showToast("↩️ Restored staff edit draft.", "info");
    },
  });
}

function closeOfficeDetailsModal() {
  document
    .getElementById("office-details-modal-overlay")
    .classList.remove("show");
}

// --- ADDRESS INFO MODAL (DESCRIPTION, MAP & OFFICE STAFF) ---
// Shared map/detail helpers live in 02-utils.js (boot-available for Search, Favorites & Learn)
let activePoInfoRecordId = null;
let poInfoBusy = false;

function getPoInfoStaffCount(record, officeType) {
  if (!record || !officeType) return 0;

  const regStaff =
    typeof getRegisteredStaffForOffice === "function"
      ? getRegisteredStaffForOffice(record.office_id, record.id)
      : [];
  const isDup = (name, contact) =>
    typeof isManualStaffDuplicateOfRegistered === "function"
      ? isManualStaffDuplicateOfRegistered(name, contact, regStaff)
      : false;

  const sRec =
    typeof getBranchOfficeStaffByPoId === "function"
      ? getBranchOfficeStaffByPoId(record.id)
      : null;

  let manualCount = 0;
  if (sRec) {
    if (officeType === "BO") {
      if (
        (hasValidValue(sRec.bpm_name) || hasValidValue(sRec.bpm_contact)) &&
        !isDup(sRec.bpm_name, sRec.bpm_contact)
      ) {
        manualCount++;
      }
      if (
        (hasValidValue(sRec.abpm_name) || hasValidValue(sRec.abpm_contact)) &&
        !isDup(sRec.abpm_name, sRec.abpm_contact)
      ) {
        manualCount++;
      }
    } else if (officeType === "SO" || officeType === "HO") {
      if (
        officeType === "SO" &&
        (hasValidValue(sRec.spm_name) || hasValidValue(sRec.spm_contact)) &&
        !isDup(sRec.spm_name, sRec.spm_contact)
      ) {
        manualCount++;
      } else if (
        officeType === "HO" &&
        (hasValidValue(sRec.pm_name) || hasValidValue(sRec.pm_contact)) &&
        !isDup(sRec.pm_name, sRec.pm_contact)
      ) {
        manualCount++;
      }
      parsePaList(sRec).forEach((pa) => {
        if (!isDup(pa.name, pa.contact)) manualCount++;
      });
      parseMtsList(sRec).forEach((mts) => {
        if (!isDup(mts.name, mts.contact)) manualCount++;
      });
    }
  }

  return regStaff.length + manualCount;
}

function renderPoInfoModalBody(record, preserveTyping = false) {
  if (!record) return;
  const det = getPostOfficeDetail(record.id);
  const officeType = detectOfficeType(record.Address);
  const mapInfo = resolvePoMapLaunchInfo(record, det);

  document.getElementById("po-info-title").textContent =
    record.Address || "Address";
  document.getElementById("po-info-subtitle").textContent = `🏢 ${
    record.Office || "N/A"
  } • 📍 ${record.Pin || "N/A"}`;

  const descInp = document.getElementById("po-info-desc-input");
  const mapInp = document.getElementById("po-info-map-input");
  const isEditing =
    preserveTyping &&
    (document.activeElement === descInp || document.activeElement === mapInp);

  if (!isEditing) {
    if (descInp) descInp.value = det?.description || "";
    if (mapInp) {
      mapInp.value = det?.maps_url || "";
      window.syncInputClearButton?.(mapInp);
    }
  }

  const mapHintEl = document.getElementById("po-info-map-hint");
  if (mapHintEl) {
    const pin6 = extractSixDigitPincode(record);
    mapHintEl.textContent = mapInfo.hasCustomLink
      ? "✅ Custom map link saved — clear & save to remove"
      : pin6
      ? `No custom link — Open Maps searches PIN ${pin6}`
      : "Paste a Google Maps share link or lat, lng coordinates";
  }

  const staffTile = document.getElementById("po-info-staff-tile");
  if (staffTile) {
    staffTile.classList.toggle("hidden", !officeType);
    const staffSubEl = document.getElementById("po-info-staff-preview");
    if (staffSubEl && officeType) {
      const staffCount = getPoInfoStaffCount(record, officeType);
      staffSubEl.textContent =
        staffCount > 0
          ? `${staffCount} ${officeType} staff ${
              staffCount === 1 ? "contact" : "contacts"
            } saved`
          : `View or add ${officeType} staff`;
    }
  }
}

function openPoInfoStaffAction() {
  const rec = (cachedPostOffices || []).find(
    (r) => String(r.id) === String(activePoInfoRecordId)
  );
  if (!rec || !detectOfficeType(rec.Address)) return;
  closePoInfoModal();
  showOfficeDetailsModal(rec.Address, rec.Office);
}

function launchPoGoogleMaps() {
  const rec = (cachedPostOffices || []).find(
    (r) => String(r.id) === String(activePoInfoRecordId)
  );
  const typedRaw = (
    document.getElementById("po-info-map-input")?.value || ""
  ).trim();
  if (typedRaw) {
    const parsed = normalizePoMapInput(typedRaw);
    if (parsed.ok && parsed.value) {
      window.open(parsed.value, "_blank", "noopener,noreferrer");
      return;
    }
  }
  const det = getPostOfficeDetail(activePoInfoRecordId);
  const { url } = resolvePoMapLaunchInfo(rec, det);
  window.open(url, "_blank", "noopener,noreferrer");
}

function openPoInfoModal(recordId) {
  closeAllDirectoryActionTrays();
  const rec = (cachedPostOffices || []).find(
    (r) => String(r.id) === String(recordId)
  );
  if (!rec) {
    return showToast("⚠️ Address record not found.", "warning");
  }

  window.ensureModalMounted?.("po-info-modal-overlay");
  activePoInfoRecordId = rec.id;
  renderPoInfoModalBody(rec, false);

  const saveBtn = document.getElementById("po-info-save-btn");
  if (saveBtn) {
    delete saveBtn.dataset.originalHtml;
    setButtonState(saveBtn, "idle", `${DM_ICONS.save}<span>Save</span>`);
  }

  document.getElementById("po-info-modal-overlay")?.classList.add("show");
  if (navigator.vibrate) navigator.vibrate(16);

  if (
    detectOfficeType(rec.Address) &&
    typeof ensureMembersDirectoryWarmed === "function"
  ) {
    const openedId = rec.id;
    ensureMembersDirectoryWarmed(false).then(() => {
      if (String(activePoInfoRecordId) === String(openedId)) {
        refreshPoInfoModalIfOpen();
      }
    });
  }
}

function closePoInfoModal() {
  activePoInfoRecordId = null;
  document.getElementById("po-info-modal-overlay")?.classList.remove("show");
}

function refreshPoInfoModalIfOpen() {
  const overlay = document.getElementById("po-info-modal-overlay");
  if (!overlay?.classList.contains("show") || !activePoInfoRecordId) return;
  const rec = (cachedPostOffices || []).find(
    (r) => String(r.id) === String(activePoInfoRecordId)
  );
  if (rec) renderPoInfoModalBody(rec, true);
}

function updateSparseDetailsCache(postOfficeId, savedRowOrNull) {
  if (!savedRowOrNull) {
    if (typeof removeLocalPostOfficeDetail === "function") {
      removeLocalPostOfficeDetail(postOfficeId);
    }
  } else if (typeof upsertLocalPostOfficeDetail === "function") {
    upsertLocalPostOfficeDetail({
      ...savedRowOrNull,
      post_office_id: Number(postOfficeId),
    });
  }
}

async function savePoInfoDetails() {
  if (!activePoInfoRecordId || poInfoBusy) return;
  if (!(await ensureOnline("Connect to internet to save changes."))) return;

  const postOfficeId = activePoInfoRecordId;
  const currentDet = getPostOfficeDetail(postOfficeId);
  const origDesc = currentDet?.description || "";
  const origUrl = currentDet?.maps_url || "";

  const nextDesc =
    document
      .getElementById("po-info-desc-input")
      ?.value.trim()
      .replace(/\s+/g, " ") || "";

  const rawMapVal = document.getElementById("po-info-map-input")?.value || "";
  const parsedMap = normalizePoMapInput(rawMapVal);
  if (!parsedMap.ok) {
    document.getElementById("po-info-map-input")?.focus();
    return showToast(`⚠️ ${parsedMap.error}`, "warning");
  }
  const nextUrl = parsedMap.value;

  if (nextDesc === origDesc && nextUrl === origUrl) {
    closePoInfoModal();
    return showToast("No changes made.", "info");
  }

  const saveBtn = document.getElementById("po-info-save-btn");
  const siblingBtns = Array.from(
    document.querySelectorAll("#po-info-form button")
  ).filter((b) => b !== saveBtn);

  poInfoBusy = true;
  siblingBtns.forEach((b) => {
    b.disabled = true;
  });
  setButtonState(saveBtn, "loading", "Saving...");

  try {
    await ensureSupabaseReady();
    let targetPoId = postOfficeId;
    if (
      typeof isBasePackRecord === "function" &&
      isBasePackRecord(targetPoId) &&
      typeof promoteBasePackPostOffice === "function"
    ) {
      const liveRow = await promoteBasePackPostOffice(targetPoId);
      targetPoId = liveRow.id;
      if (String(activePoInfoRecordId) === String(postOfficeId)) {
        activePoInfoRecordId = targetPoId;
      }
    }

    const { data, error } = await supabaseClient.rpc(
      "upsert_post_office_details",
      {
        p_post_office_id: Number(targetPoId),
        p_description: nextDesc || null,
        p_maps_url: nextUrl || null,
      }
    );
    if (error) throw error;

    const isDeleted = Boolean(data?.deleted);
    updateSparseDetailsCache(targetPoId, isDeleted ? null : data?.row || null);
    if (typeof scheduleSyncMetaCatchup === "function") {
      scheduleSyncMetaCatchup("post_office_details");
    }

    showToast(isDeleted ? "🗑️ Details cleared!" : "✅ Saved!", "success");
    closePoInfoModal();
  } catch (err) {
    if (isNetworkError(err)) {
      showOfflineToast("Connect to internet to save changes.", true);
    } else {
      showToast(`⚠️ ${err?.message || "Could not save."}`, "warning");
    }
  } finally {
    poInfoBusy = false;
    setButtonState(saveBtn, "idle", `${DM_ICONS.save}<span>Save</span>`);
    siblingBtns.forEach((b) => {
      b.disabled = false;
    });
  }
}
// --- DIRECTORY QUICK-ADD MULTIPLE ADDRESSES MODAL ---
let activeQuickAddOffice = { office: "", pin: "" };
let activeQuickAddPriority = 0;

function setQuickAddPriority(val, silent = false) {
  activeQuickAddPriority = Number(val) === 1 ? 1 : 0;
  document
    .getElementById("qa-prio-priority")
    ?.classList.toggle("active", activeQuickAddPriority === 1);
  document
    .getElementById("qa-prio-regular")
    ?.classList.toggle("active", activeQuickAddPriority === 0);

  if (!silent && navigator.vibrate) navigator.vibrate(15);
  updateQuickAddPreview();
}

function canDirectAdminOfficeName(officeName) {
  if (isCurrentUserAdmin || isCurrentUserSuperadmin) return true;
  const rec =
    typeof getDeliveryOfficeByName === "function"
      ? getDeliveryOfficeByName(officeName)
      : null;
  return Boolean(
    rec && typeof canAdminOffice === "function" && canAdminOffice(rec.id)
  );
}

function getQuickAddBtnDefaultHTML(count = 0) {
  const isEffAdmin = canDirectAdminOfficeName(activeQuickAddOffice.office);
  const baseLabel = isEffAdmin ? "Add" : "Submit";
  const prioLabel = activeQuickAddPriority === 1 ? "Priority" : "Regular";
  const label =
    count > 0
      ? `${baseLabel} ${count} as ${prioLabel}`
      : `${baseLabel} All as ${prioLabel}`;

  const iconSvg =
    activeQuickAddPriority === 1
      ? `<svg viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
             <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"></polygon>
           </svg>`
      : DM_ICONS.save;

  return `${iconSvg}<span>${label}</span>`;
}
function quickAddForOffice(officeName, pinNumber) {
  closeAllDirectoryActionTrays();
  window.ensureModalMounted?.("quick-add-modal-overlay");

  const cleanPin =
    pinNumber && pinNumber !== "N/A" ? String(pinNumber).trim() : "";
  activeQuickAddOffice = {
    office: officeName || "",
    pin: cleanPin,
  };

  document.getElementById("quick-add-subtitle").textContent = `🏢 ${
    activeQuickAddOffice.office
  }${cleanPin ? ` • 📍 ${cleanPin}` : ""}`;

  const textarea = document.getElementById("quick-add-addresses-input");
  const saveBtn = document.getElementById("quick-add-save-btn");
  const saveBtnContent = document.getElementById("quick-add-save-btn-content");

  if (textarea) textarea.value = "";
  const descInput = document.getElementById("quick-add-batch-description");
  if (descInput) descInput.value = "";
  if (typeof clearBatchRefFile === "function") clearBatchRefFile("quick-add");
  saveBtn.classList.remove("is-loading", "is-success");
  saveBtn.disabled = false;
  setQuickAddPriority(0, true);
  saveBtnContent.innerHTML = getQuickAddBtnDefaultHTML(0);

  document.getElementById("quick-add-modal-overlay").classList.add("show");
  setTimeout(() => textarea?.focus(), 140);
}

function closeQuickAddModal() {
  if (typeof clearBatchRefFile === "function") clearBatchRefFile("quick-add");
  activeQuickAddOffice = { office: "", pin: "" };
  document.getElementById("quick-add-modal-overlay")?.classList.remove("show");
}

function parseQuickAddAddresses() {
  return parseDelimitedAddresses(
    document.getElementById("quick-add-addresses-input")?.value || ""
  );
}

function updateQuickAddPreview() {
  const addresses = parseQuickAddAddresses();
  const saveBtn = document.getElementById("quick-add-save-btn");
  const saveBtnContent = document.getElementById("quick-add-save-btn-content");

  if (
    saveBtn &&
    saveBtnContent &&
    !saveBtn.classList.contains("is-loading") &&
    !saveBtn.classList.contains("is-success")
  ) {
    saveBtnContent.innerHTML = getQuickAddBtnDefaultHTML(addresses.length);
  }

  renderBulkAddressPreview({
    addresses,
    officeName: activeQuickAddOffice.office,
    priority: activeQuickAddPriority,
    boxId: "quick-add-preview-box",
    countElId: "quick-add-preview-count",
    chipsElId: "quick-add-preview-chips",
    removeFnName: "removeQuickAddAddressAt",
  });
}

function removeQuickAddAddressAt(indexToRemove) {
  const addresses = parseQuickAddAddresses();
  addresses.splice(indexToRemove, 1);
  const textarea = document.getElementById("quick-add-addresses-input");
  if (textarea) textarea.value = addresses.join("\n");
  updateQuickAddPreview();
}

function clearQuickAddAddresses() {
  const textarea = document.getElementById("quick-add-addresses-input");
  if (textarea) textarea.value = "";
  updateQuickAddPreview();
}

async function submitQuickAddModal() {
  const saveBtn = document.getElementById("quick-add-save-btn");
  if (saveBtn?.classList.contains("is-loading")) return;

  if (!navigator.onLine) {
    showOfflineToast("Connect to internet to save changes.", true);
    return;
  }

  const rawText =
    document.getElementById("quick-add-addresses-input")?.value || "";
  const rawAddresses = parseQuickAddAddresses();
  if (rawAddresses.length === 0) {
    return showToast("⚠️ Please enter at least one address.");
  }

  const officeRec =
    typeof getDeliveryOfficeByName === "function"
      ? getDeliveryOfficeByName(activeQuickAddOffice.office)
      : null;
  if (!officeRec) {
    return showToast(
      `⚠️ Unknown Delivery Office "${activeQuickAddOffice.office}". Please sync and try again.`,
      "warning"
    );
  }

  const addresses = rawAddresses.filter(
    (addr) => !isSelfParentOfficeRow(addr, officeRec.office_name)
  );
  if (addresses.length === 0) {
    return showToast(
      "ℹ️ Parent office staff is managed directly from the office header (👥 Staff)."
    );
  }

  const batchDesc =
    document.getElementById("quick-add-batch-description")?.value.trim() || "";
  const selectedPriority = activeQuickAddPriority;
  const referenceFile =
    typeof getBatchRefFile === "function" ? getBatchRefFile("quick-add") : null;

  confirmBulkSameOfficeUpload({
    office: officeRec.office_name,
    pin: String(officeRec.pin ?? activeQuickAddOffice.pin ?? ""),
    priority: selectedPriority,
    addresses,
    rawCount: countRawDelimitedEntries(rawText),
    skippedSelfParentCount: rawAddresses.length - addresses.length,
    batchDesc,
    referenceFile,
    onConfirm: (finalAddresses, meta = {}) => {
      if (!finalAddresses || finalAddresses.length === 0) return;
      const phoneticOverrideAddrs = (meta.finalItems || [])
        .filter((it) => it.allowPhoneticDup)
        .map((it) => it.address);
      executeQuickAddSubmit({
        officeRec,
        addresses: finalAddresses,
        priority: selectedPriority,
        batchDesc,
        referenceFile,
        phoneticOverrideAddrs,
      });
    },
  });
}

async function executeQuickAddSubmit({
  officeRec,
  addresses,
  priority,
  batchDesc,
  referenceFile = null,
  phoneticOverrideAddrs = [],
}) {
  const offDraft = { ...officeRec };
  const addrSnapshot = [...addresses];
  const overrideSet = new Set(
    (phoneticOverrideAddrs || []).map((a) => String(a || "").toLowerCase())
  );
  const prioText = priority === 1 ? "Priority " : "";
  const addrWord = addrSnapshot.length === 1 ? "address" : "addresses";
  const pinStr = String(offDraft.pin ?? "");

  // Reset & close Quick-Add modal immediately
  clearQuickAddAddresses();
  const qaDescEl = document.getElementById("quick-add-batch-description");
  if (qaDescEl) qaDescEl.value = "";
  if (typeof clearBatchRefFile === "function") {
    clearBatchRefFile("quick-add", Boolean(referenceFile));
  }
  setQuickAddPriority(0, true);
  closeQuickAddModal();

  let createdBatch = null;

  runBackgroundJob({
    label: `Saving ${addrSnapshot.length} ${addrWord} (${offDraft.office_name})...`,
    run: async () => {
      if (!(await ensureOnline("Connect to internet to save changes."))) {
        throw new Error("No internet connection.");
      }
      const {
        data: { session },
      } = await supabaseClient.auth.getSession();
      if (!session || !session.user) {
        checkUserSession();
        throw new Error("Your session has expired. Please sign in again.");
      }

      let resolvedOff = offDraft;
      if (
        typeof isBasePackDeliveryOffice === "function" &&
        isBasePackDeliveryOffice(resolvedOff) &&
        typeof ensureDeliveryOfficeProvisioned === "function"
      ) {
        resolvedOff = await ensureDeliveryOfficeProvisioned(resolvedOff);
      }

      if (!createdBatch) {
        createdBatch = await createUploadBatchRecord({
          uploadType: "quick_add",
          description: batchDesc,
          targetOffice: resolvedOff.office_name,
          rowCount: addrSnapshot.length,
          userId: session.user.id,
          referenceFile,
        });
      }
      const batch = createdBatch;

      const payloads = addrSnapshot.map((addr) => ({
        action_type: "ADD",
        proposed_data: {
          Address: addr,
          office_id: resolvedOff.id,
          Office: resolvedOff.office_name,
          Pin: resolvedOff.pin,
          priority,
          upload_method: "quick_add",
          batch_id: batch.id,
          ...(overrideSet.has(String(addr || "").toLowerCase())
            ? { allow_phonetic_dup: true }
            : {}),
          ...(batch.description
            ? { batch_description: batch.description }
            : {}),
          ...(batch.reference_path
            ? {
                reference_path: batch.reference_path,
                reference_name: batch.reference_name,
                reference_mime: batch.reference_mime,
                reference_size: batch.reference_size,
              }
            : {}),
        },
        requested_by: session.user.id,
      }));

      if (canAdminOffice(resolvedOff.id)) {
        const { error } = await supabaseClient.rpc("admin_direct_submit", {
          request_payloads: payloads,
        });
        if (error) throw error;
        await fetchAllPostOffices(true);
        if (typeof invalidateContributionsCache === "function") {
          invalidateContributionsCache();
        }
        window.scheduleContribMilestoneCheck?.(400);
        showToast(
          `✨ Added ${addrSnapshot.length} ${prioText}${addrWord} (${batch.id})!`
        );
      } else {
        const { error } = await supabaseClient
          .from("edit_requests")
          .insert(payloads);
        if (error) throw error;
        showToast(
          `✅ ${addrSnapshot.length} ${prioText}${addrWord} submitted (${batch.id})!`
        );
      }
      if (referenceFile?.previewUrl) {
        URL.revokeObjectURL(referenceFile.previewUrl);
        referenceFile.previewUrl = null;
      }
      invalidateApprovalsCache();
    },
    restore: () => {
      quickAddForOffice(offDraft.office_name, pinStr);
      setQuickAddPriority(priority, true);
      const textarea = document.getElementById("quick-add-addresses-input");
      if (textarea) textarea.value = addrSnapshot.join("\n");
      const dEl = document.getElementById("quick-add-batch-description");
      if (dEl) dEl.value = batchDesc || "";
      if (referenceFile && typeof applyBatchRefFileToScope === "function") {
        applyBatchRefFileToScope("quick-add", referenceFile);
      }
      updateQuickAddPreview();
      showToast("↩️ Restored Quick-Add draft.", "info");
    },
  });
}

// --- DIRECTORY QUICK-DELETE MULTIPLE ADDRESSES MODAL ---
let activeQuickDeleteOffice = { office: "", pin: "" };
let activeQuickDeleteItems = [];
let activeQuickDeleteSelectedIds = new Set();
let activeQuickDeleteFilters = new Set();
let isQuickDeleteTrayExpanded = false;
let quickDeleteShowAll = false;

function getQuickDeleteBtnDefaultHTML(count = 0) {
  const isEffAdmin = canDirectAdminOfficeName(activeQuickDeleteOffice.office);
  const baseLabel = isEffAdmin ? "Delete" : "Request Delete";
  const label = count > 0 ? `${baseLabel} (${count})` : `${baseLabel}`;
  return `
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
        <polyline points="3 6 5 6 21 6"></polyline>
        <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"></path>
      </svg>
      <span>${label}</span>
    `;
}

function getBaseQuickDeleteItems() {
  if (quickDeleteShowAll) return activeQuickDeleteItems;
  return activeQuickDeleteItems.filter(
    (item) => getDirectoryItemFlags(item).isUnverified
  );
}

function toggleQuickDeleteShowAll() {
  quickDeleteShowAll = !quickDeleteShowAll;
  activeQuickDeleteFilters.clear();

  // Safety lock: deselect any verified addresses when hiding them again
  if (!quickDeleteShowAll && activeQuickDeleteSelectedIds.size > 0) {
    const unverifiedIds = new Set(
      getBaseQuickDeleteItems().map((item) => String(item.id))
    );
    let removedVerified = 0;
    Array.from(activeQuickDeleteSelectedIds).forEach((idStr) => {
      if (!unverifiedIds.has(idStr)) {
        activeQuickDeleteSelectedIds.delete(idStr);
        removedVerified++;
      }
    });
    if (removedVerified > 0) {
      showToast(
        `🛡️ Deselected ${removedVerified} verified ${
          removedVerified === 1 ? "address" : "addresses"
        }`,
        "info"
      );
    }
  }

  if (navigator.vibrate) navigator.vibrate(18);
  const chipsContainer = document.getElementById(
    "quick-delete-chips-container"
  );
  if (chipsContainer) chipsContainer.scrollTop = 0;
  renderQuickDeleteChips();
}

function getTextMatchedQuickDeleteItems() {
  const baseItems = getBaseQuickDeleteItems();
  const q = (document.getElementById("quick-delete-filter-input")?.value || "")
    .trim()
    .toLowerCase();
  if (!q) return baseItems;
  return baseItems.filter((item) =>
    String(item.Address || "")
      .toLowerCase()
      .includes(q)
  );
}

function matchesQuickDeleteCategoryFilter(item) {
  return matchesCategoryFilterSet(item, activeQuickDeleteFilters);
}

function getFilteredQuickDeleteItems(textMatchedOverride = null) {
  const textMatched = textMatchedOverride || getTextMatchedQuickDeleteItems();
  if (activeQuickDeleteFilters.size === 0) return textMatched;
  return textMatched.filter(matchesQuickDeleteCategoryFilter);
}

function toggleQuickDeleteFilterChip(type) {
  if (type === "all") {
    activeQuickDeleteFilters.clear();
  } else if (DIRECTORY_FILTER_TYPES.includes(type)) {
    if (activeQuickDeleteFilters.has(type)) {
      activeQuickDeleteFilters.delete(type);
    } else {
      activeQuickDeleteFilters.add(type);
    }
    if (activeQuickDeleteFilters.size === DIRECTORY_FILTER_TYPES.length) {
      activeQuickDeleteFilters.clear();
    }
  }

  if (navigator.vibrate) navigator.vibrate(18);
  const chipsContainer = document.getElementById(
    "quick-delete-chips-container"
  );
  if (chipsContainer) chipsContainer.scrollTop = 0;
  renderQuickDeleteChips();
}

function updateQuickDeleteFilterUI(textMatchedItems) {
  syncModalCategoryChipsUI(textMatchedItems, activeQuickDeleteFilters, "qd");

  document
    .getElementById("quick-delete-category-bar")
    ?.classList.toggle("hidden", !quickDeleteShowAll);

  const showAllBtn = document.getElementById("quick-delete-show-all-btn");
  if (showAllBtn) {
    const hasVerified = activeQuickDeleteItems.some(
      (item) => !getDirectoryItemFlags(item).isUnverified
    );
    showAllBtn.classList.toggle("hidden", !hasVerified && !quickDeleteShowAll);
    showAllBtn.textContent = quickDeleteShowAll ? "Hide Verified" : "Show All";
    showAllBtn.style.color = quickDeleteShowAll ? "#d97706" : "var(--primary)";
  }
}

function quickDeleteForOffice(officeName, pinNumber) {
  closeAllDirectoryActionTrays();
  window.ensureModalMounted?.("quick-delete-modal-overlay");

  const cleanPin =
    pinNumber && pinNumber !== "N/A" ? String(pinNumber).trim() : "";
  activeQuickDeleteOffice = {
    office: officeName || "",
    pin: cleanPin,
  };
  activeQuickDeleteSelectedIds = new Set();
  activeQuickDeleteFilters.clear();
  isQuickDeleteTrayExpanded = false;
  quickDeleteShowAll = false;

  const targetLower = activeQuickDeleteOffice.office.trim().toLowerCase();
  const allOfficeRows = (cachedPostOffices || []).filter(
    (r) =>
      String(r.Office || "")
        .trim()
        .toLowerCase() === targetLower
  );
  activeQuickDeleteItems = allOfficeRows
    .filter(
      (r) => !(typeof isBasePackRecord === "function" && isBasePackRecord(r))
    )
    .sort((a, b) =>
      String(a.Address || "").localeCompare(String(b.Address || ""))
    );

  if (activeQuickDeleteItems.length === 0 && allOfficeRows.length > 0) {
    showToast(
      "ℹ️ Base-pack addresses cannot be bulk-deleted — only saved DB records can be deleted.",
      "info"
    );
    return;
  }

  document.getElementById("quick-delete-subtitle").textContent = `🏢 ${
    activeQuickDeleteOffice.office
  }${cleanPin ? ` • 📍 ${cleanPin}` : ""}`;

  const filterInput = document.getElementById("quick-delete-filter-input");
  if (filterInput) {
    filterInput.value = "";
    window.syncInputClearButton?.(filterInput);
  }

  const catChips = document.getElementById("quick-delete-category-chips");
  if (catChips) catChips.scrollLeft = 0;

  const submitBtn = document.getElementById("quick-delete-submit-btn");
  submitBtn.classList.remove("is-loading", "is-success");

  renderQuickDeleteChips();

  const overlay = document.getElementById("quick-delete-modal-overlay");
  const chipsContainer = document.getElementById(
    "quick-delete-chips-container"
  );
  overlay.classList.add("show");
  if (chipsContainer) chipsContainer.scrollTop = 0;
  overlay.scrollTop = 0;
}

function closeQuickDeleteModal() {
  const overlay = document.getElementById("quick-delete-modal-overlay");
  const chipsContainer = document.getElementById(
    "quick-delete-chips-container"
  );
  const catChips = document.getElementById("quick-delete-category-chips");
  activeQuickDeleteFilters.clear();
  isQuickDeleteTrayExpanded = false;
  quickDeleteShowAll = false;
  overlay?.classList.remove("show");
  if (chipsContainer) chipsContainer.scrollTop = 0;
  if (catChips) catChips.scrollLeft = 0;
  if (overlay) overlay.scrollTop = 0;
}

function renderQuickDeleteChips() {
  const container = document.getElementById("quick-delete-chips-container");
  if (!container) return;

  const textMatched = getTextMatchedQuickDeleteItems();
  updateQuickDeleteFilterUI(textMatched);
  const visibleItems = getFilteredQuickDeleteItems(textMatched);

  if (visibleItems.length === 0) {
    const hasText =
      (document.getElementById("quick-delete-filter-input")?.value || "").trim()
        .length > 0;
    let emptyMsg = "No matching addresses found.";
    let actionBtnHtml = "";

    if (!quickDeleteShowAll) {
      emptyMsg = hasText
        ? "No matching unverified addresses."
        : "✅ All addresses in this office are verified.";
      if (activeQuickDeleteItems.length > 0) {
        actionBtnHtml = `<button type="button" class="dir-filter-reset-btn" onpointerdown="event.preventDefault()" onclick="toggleQuickDeleteShowAll()">${
          hasText ? "Search All Addresses" : "Show All Addresses"
        }</button>`;
      }
    } else if (activeQuickDeleteFilters.size > 0) {
      actionBtnHtml = `<button type="button" class="dir-filter-reset-btn" onpointerdown="event.preventDefault()" onclick="toggleQuickDeleteFilterChip('all')">Show All</button>`;
    }

    container.innerHTML = `
      <div style="width: 100%; text-align: center; padding: 18px 8px; font-size: 13px; color: var(--text-light); display: flex; flex-direction: column; align-items: center; gap: 8px;">
        <span>${emptyMsg}</span>
        ${actionBtnHtml}
      </div>`;
  } else {
    container.innerHTML = visibleItems
      .map((item) => {
        const idStr = String(item.id);
        const isSelected = activeQuickDeleteSelectedIds.has(idStr);
        const { isOffice, isPriority, isUnverified } =
          getDirectoryItemFlags(item);
        const typeCls = isOffice
          ? "is-office-item"
          : isPriority
          ? "is-priority-item"
          : isUnverified
          ? "is-unverified-item"
          : "";
        const label = isOffice
          ? `📮 ${escapeHTML(item.Address)}${isPriority ? " ⚡" : ""}`
          : isPriority
          ? `⚡ ${escapeHTML(item.Address)}`
          : escapeHTML(item.Address);

        return `
            <button
              type="button"
              class="delete-select-chip ${typeCls} ${
          isSelected ? "selected" : ""
        }"
              data-delete-id="${escapeHTML(idStr)}"
              onclick="toggleQuickDeleteItem('${escapeForOnclick(
                idStr
              )}', this)"
            >
              <span class="delete-chip-check">${isSelected ? "✓" : ""}</span>
              <span>${label}</span>
            </button>`;
      })
      .join("");
  }

  updateQuickDeleteUI(visibleItems);
}

function toggleQuickDeleteItem(idStr, chipEl) {
  if (activeQuickDeleteSelectedIds.has(idStr)) {
    activeQuickDeleteSelectedIds.delete(idStr);
    chipEl?.classList.remove("selected");
    const chk = chipEl?.querySelector(".delete-chip-check");
    if (chk) chk.textContent = "";
  } else {
    activeQuickDeleteSelectedIds.add(idStr);
    chipEl?.classList.add("selected");
    const chk = chipEl?.querySelector(".delete-chip-check");
    if (chk) chk.textContent = "✓";
  }

  if (navigator.vibrate) navigator.vibrate(20);
  updateQuickDeleteUI();
}

function renderQuickDeleteSelectedTray() {
  const box = document.getElementById("quick-delete-selected-box");
  const labelEl = document.getElementById("quick-delete-selected-label");
  const chipsEl = document.getElementById("quick-delete-selected-chips");
  const expandBtn = document.getElementById("quick-delete-expand-btn");
  if (!box || !chipsEl) return;

  const count = activeQuickDeleteSelectedIds.size;
  if (count === 0) {
    isQuickDeleteTrayExpanded = false;
    box.classList.add("hidden");
    chipsEl.innerHTML = "";
    chipsEl.classList.remove("is-expanded");
    return;
  }

  const byId = new Map(
    activeQuickDeleteItems.map((item) => [String(item.id), item.Address])
  );

  // Newest selections appear first so each tap is immediately visible
  const selectedIdsNewestFirst = Array.from(
    activeQuickDeleteSelectedIds
  ).reverse();

  chipsEl.innerHTML = selectedIdsNewestFirst
    .map((idStr) => {
      const addr = byId.get(idStr);
      if (!addr) return "";
      return `
        <span class="delete-selected-pill">
          <span>${escapeHTML(addr)}</span>
          <button
            type="button"
            onclick="removeQuickDeleteSelectedChip('${escapeForOnclick(
              idStr
            )}')"
            title="Remove from deletion list"
            aria-label="Remove ${escapeHTML(addr)}"
          >✕</button>
        </span>`;
    })
    .join("");

  if (labelEl) {
    labelEl.textContent = `${count} ${
      count === 1 ? "address" : "addresses"
    } marked for deletion`;
  }

  if (count <= 3) {
    isQuickDeleteTrayExpanded = false;
    expandBtn?.classList.add("hidden");
  } else if (expandBtn) {
    expandBtn.classList.remove("hidden");
    expandBtn.textContent = isQuickDeleteTrayExpanded ? "Compact" : "Expand";
  }

  chipsEl.classList.toggle("is-expanded", isQuickDeleteTrayExpanded);
  box.classList.remove("hidden");
}

function removeQuickDeleteSelectedChip(idStr) {
  activeQuickDeleteSelectedIds.delete(idStr);

  // Sync the matching main picker chip in-place without losing scroll position
  const container = document.getElementById("quick-delete-chips-container");
  if (container) {
    const btn = container.querySelector(
      `.delete-select-chip[data-delete-id="${CSS.escape(String(idStr))}"]`
    );
    if (btn) {
      btn.classList.remove("selected");
      const chk = btn.querySelector(".delete-chip-check");
      if (chk) chk.textContent = "";
    }
  }

  if (navigator.vibrate) navigator.vibrate(15);
  updateQuickDeleteUI();
}

function clearAllQuickDeleteSelected() {
  activeQuickDeleteSelectedIds.clear();
  isQuickDeleteTrayExpanded = false;
  if (navigator.vibrate) navigator.vibrate(20);
  renderQuickDeleteChips();
}

function toggleQuickDeleteTrayExpand() {
  isQuickDeleteTrayExpanded = !isQuickDeleteTrayExpanded;
  renderQuickDeleteSelectedTray();
}

function toggleSelectAllQuickDelete() {
  const visibleItems = getFilteredQuickDeleteItems();
  if (visibleItems.length === 0) return;

  const allVisibleSelected = visibleItems.every((item) =>
    activeQuickDeleteSelectedIds.has(String(item.id))
  );

  visibleItems.forEach((item) => {
    const idStr = String(item.id);
    if (allVisibleSelected) activeQuickDeleteSelectedIds.delete(idStr);
    else activeQuickDeleteSelectedIds.add(idStr);
  });

  renderQuickDeleteChips();
}

function updateQuickDeleteUI(visibleItemsOverride = null) {
  const count = activeQuickDeleteSelectedIds.size;
  const visibleItems = visibleItemsOverride || getFilteredQuickDeleteItems();
  const hasTextFilter =
    (document.getElementById("quick-delete-filter-input")?.value || "").trim()
      .length > 0;
  const isFiltered = activeQuickDeleteFilters.size > 0 || hasTextFilter;

  const countEl = document.getElementById("quick-delete-count");
  const selectAllBtn = document.getElementById("quick-delete-select-all-btn");
  const submitBtn = document.getElementById("quick-delete-submit-btn");
  const submitBtnContent = document.getElementById(
    "quick-delete-submit-btn-content"
  );

  const totalBase = getBaseQuickDeleteItems().length;
  if (countEl) {
    countEl.textContent = isFiltered
      ? `${count} selected • ${visibleItems.length} shown`
      : quickDeleteShowAll
      ? `${count} of ${totalBase} selected`
      : `${count} of ${totalBase} unverified`;
    countEl.style.color = count > 0 ? "#ef4444" : "var(--text-light)";
  }

  const allVisibleSelected =
    visibleItems.length > 0 &&
    visibleItems.every((item) =>
      activeQuickDeleteSelectedIds.has(String(item.id))
    );
  if (selectAllBtn) {
    selectAllBtn.disabled = visibleItems.length === 0;
    if (isFiltered) {
      selectAllBtn.textContent = allVisibleSelected
        ? "Deselect Shown"
        : `Select Shown (${visibleItems.length})`;
    } else {
      selectAllBtn.textContent = allVisibleSelected
        ? "Deselect All"
        : "Select All";
    }
  }

  if (
    submitBtn &&
    !submitBtn.classList.contains("is-loading") &&
    !submitBtn.classList.contains("is-success")
  ) {
    submitBtn.disabled = count === 0;
    submitBtnContent.innerHTML = getQuickDeleteBtnDefaultHTML(count);
  }

  renderQuickDeleteSelectedTray();
}

function confirmQuickDeleteModal() {
  const count = activeQuickDeleteSelectedIds.size;
  if (count === 0) return;

  let officeCount = 0;
  let priorityCount = 0;
  let verifiedRegularCount = 0;
  activeQuickDeleteItems.forEach((item) => {
    if (!activeQuickDeleteSelectedIds.has(String(item.id))) return;
    const { isOffice, isPriority, isRegular } = getDirectoryItemFlags(item);
    if (isOffice) officeCount++;
    else if (isPriority) priorityCount++;
    else if (isRegular) verifiedRegularCount++;
  });

  const warnParts = [];
  if (officeCount > 0) {
    warnParts.push(
      `${officeCount} ${officeCount === 1 ? "Office" : "Offices"}`
    );
  }
  if (priorityCount > 0) {
    warnParts.push(
      `${priorityCount} Priority ${
        priorityCount === 1 ? "address" : "addresses"
      }`
    );
  }
  if (verifiedRegularCount > 0) {
    warnParts.push(
      `${verifiedRegularCount} Verified ${
        verifiedRegularCount === 1 ? "address" : "addresses"
      }`
    );
  }
  const safetyNote =
    warnParts.length > 0 ? ` ⚠️ Includes ${warnParts.join(" and ")}.` : "";

  const isEffAdmin = canDirectAdminOfficeName(activeQuickDeleteOffice.office);

  const title = isEffAdmin
    ? `Admin: Delete ${count} ${count === 1 ? "Address" : "Addresses"}?`
    : `Request Deletion of ${count} ${count === 1 ? "Address" : "Addresses"}?`;

  const message = isEffAdmin
    ? `This will immediately delete ${count} selected ${
        count === 1 ? "address" : "addresses"
      } from ${activeQuickDeleteOffice.office}.${safetyNote} Continue?`
    : `This will submit ${count} deletion ${
        count === 1 ? "request" : "requests"
      } for ${
        activeQuickDeleteOffice.office
      } to the community for approval.${safetyNote}`;

  const btnText = isEffAdmin ? "Delete Instantly" : "Submit Requests";

  showCustomConfirm(title, message, btnText, () => {
    executeQuickDeleteModal();
  });
}

async function executeQuickDeleteModal() {
  const idsToDelete = Array.from(activeQuickDeleteSelectedIds);
  if (idsToDelete.length === 0) return;

  const officeName = activeQuickDeleteOffice.office || "Selected Office";
  const isDirectAdmin = canDirectAdminOfficeName(officeName);
  const count = idsToDelete.length;
  const addrWord = count === 1 ? "address" : "addresses";

  // Close Quick-Delete modal immediately
  closeQuickDeleteModal();

  runBackgroundJob({
    label: isDirectAdmin
      ? `Deleting ${count} ${addrWord} (${officeName})...`
      : `Submitting ${count} delete ${count === 1 ? "request" : "requests"}...`,
    run: async () => {
      if (!(await ensureOnline("Connect to internet to save changes."))) {
        throw new Error("No internet connection.");
      }
      const {
        data: { session },
      } = await supabaseClient.auth.getSession();
      if (!session || !session.user) {
        checkUserSession();
        throw new Error("Your session has expired. Please sign in again.");
      }

      const payloads = idsToDelete.map((id) => ({
        post_office_id: id,
        action_type: "DELETE",
        proposed_data: {},
        requested_by: session.user.id,
      }));

      if (isDirectAdmin) {
        const { error } = await supabaseClient.rpc("admin_direct_submit", {
          request_payloads: payloads,
        });
        if (error) throw error;
        idsToDelete.forEach((id) => removeLocalPostOffice(id));
        showToast(`🗑️ Admin: Deleted ${count} ${addrWord} from ${officeName}.`);
      } else {
        const { error } = await supabaseClient
          .from("edit_requests")
          .insert(payloads);
        if (error) throw error;
        showToast(
          `📝 ${count} deletion ${
            count === 1 ? "request" : "requests"
          } submitted for approval!`
        );
      }
      invalidateApprovalsCache();
    },
  });
}

function refreshContributionBonusQuotaIfNeeded() {
  if (
    typeof getUsagePlansConfig !== "function" ||
    typeof getQuotaSnapshot !== "function" ||
    typeof flushUsageToServer !== "function"
  ) {
    return;
  }
  const uCfg = getUsagePlansConfig();
  if (
    (uCfg.mode !== "soft_warn" && uCfg.mode !== "hard_limit") ||
    uCfg.contribution_bonus?.enabled === false
  ) {
    return;
  }
  const uSnap = getQuotaSnapshot();
  if (uSnap.isExempt || uSnap.buckets?.lookups?.unlimited) return;
  flushUsageToServer(true);
}

// --- 1-TAP SILENT VERIFY (OPTIMISTIC UI + ROLLBACK) ---
async function verifySingleRecord(recordId) {
  if (!navigator.onLine) {
    showOfflineToast("Connect to internet to verify this address.", true);
    return;
  }

  const idx = cachedPostOffices.findIndex(
    (r) => String(r.id) === String(recordId)
  );
  if (idx === -1) return;

  const targetSnapshot = { ...cachedPostOffices[idx] };
  if (
    typeof isRecordReadOnly === "function" &&
    isRecordReadOnly(targetSnapshot)
  ) {
    return;
  }

  const prevPriority = Number(targetSnapshot.priority);
  if (prevPriority !== -1) {
    closeAllDirectoryActionTrays();
    return;
  }

  const wasBasePack =
    typeof isBasePackRecord === "function" && isBasePackRecord(targetSnapshot);

  cachedPostOffices[idx].priority = 0;
  updateSearchIndexRow(cachedPostOffices[idx]);
  if (!wasBasePack) persistPostOfficeCache();

  closeAllDirectoryActionTrays();
  refreshSearchInPlace();
  refreshDirectoryInPlace();
  if (typeof onLearnDatabaseUpdated === "function") onLearnDatabaseUpdated();
  if (typeof highlightUpdatedRecord === "function") {
    highlightUpdatedRecord(recordId);
  }
  if (typeof dmFeedback === "function") dmFeedback("success");
  showToast("✅ Address verified! (+3 pts)", "success");

  try {
    await ensureSupabaseReady();
    let finalId = recordId;
    if (wasBasePack && typeof promoteBasePackPostOffice === "function") {
      const liveRow = await promoteBasePackPostOffice(targetSnapshot, 0);
      finalId = liveRow.id;
    } else {
      const { error } = await supabaseClient.rpc(
        "verify_post_office_addresses",
        {
          target_ids: [Number(recordId)],
        }
      );
      if (error) throw error;
    }
    localStorage.removeItem("dakmitra_history_" + finalId);
    if (typeof invalidateContributionsCache === "function") {
      invalidateContributionsCache();
    }
    window.scheduleContribMilestoneCheck?.(300);
    refreshContributionBonusQuotaIfNeeded();
  } catch (err) {
    const rollbackRow = cachedPostOffices.find(
      (r) => String(r.id) === String(recordId)
    );
    if (rollbackRow) {
      rollbackRow.priority = prevPriority;
      updateSearchIndexRow(rollbackRow);
      if (!wasBasePack) persistPostOfficeCache();
    }
    refreshSearchInPlace();
    refreshDirectoryInPlace();
    if (typeof onLearnDatabaseUpdated === "function") onLearnDatabaseUpdated();
    alert("Failed to verify address: " + err.message);
  }
}

// --- 1-TAP SHARED PRIORITY TOGGLE (OPTIMISTIC UI + ROLLBACK) ---
async function toggleRecordPriority(recordId, btnEl) {
  if (!navigator.onLine) {
    showOfflineToast("Connect to internet to update priority.", true);
    return;
  }

  const idx = cachedPostOffices.findIndex(
    (r) => String(r.id) === String(recordId)
  );
  if (idx === -1) return;

  const targetSnapshot = { ...cachedPostOffices[idx] };
  if (
    typeof isRecordReadOnly === "function" &&
    isRecordReadOnly(targetSnapshot)
  ) {
    return;
  }

  const wasBasePack =
    typeof isBasePackRecord === "function" && isBasePackRecord(targetSnapshot);
  const rawPrev = Number(targetSnapshot.priority);
  const prevPriority = rawPrev >= 1 ? 1 : rawPrev === -1 ? -1 : 0;
  const nextPriority = prevPriority === 1 ? 0 : 1;

  // Optimistic local update
  cachedPostOffices[idx].priority = nextPriority;
  updateSearchIndexRow(cachedPostOffices[idx]);
  if (!wasBasePack) persistPostOfficeCache();

  if (btnEl) {
    btnEl.classList.toggle("is-active", nextPriority === 1);
    btnEl.setAttribute("aria-pressed", nextPriority === 1 ? "true" : "false");
    const svg = btnEl.querySelector("svg");
    if (svg) {
      svg.setAttribute("fill", nextPriority === 1 ? "currentColor" : "none");
    }
  }

  closeAllDirectoryActionTrays();
  refreshSearchInPlace();
  refreshDirectoryInPlace();
  if (typeof onLearnDatabaseUpdated === "function") onLearnDatabaseUpdated();
  if (typeof highlightUpdatedRecord === "function") {
    highlightUpdatedRecord(recordId);
  }
  if (typeof dmFeedback === "function") {
    dmFeedback(nextPriority === 1 ? "pop" : "tap");
  }

  showToast(
    nextPriority === 1
      ? "⚡ Marked as Priority (shared with all staff)"
      : "Removed from Priority",
    nextPriority === 1 ? "success" : "info"
  );

  try {
    await ensureSupabaseReady();
    if (wasBasePack && typeof promoteBasePackPostOffice === "function") {
      await promoteBasePackPostOffice(targetSnapshot, nextPriority);
    } else {
      const numericId = Number(recordId);
      const { error } = await supabaseClient.rpc("update_address_priorities", {
        promote_ids: nextPriority === 1 ? [numericId] : [],
        demote_ids: nextPriority === 0 ? [numericId] : [],
      });
      if (error) throw error;
    }
  } catch (err) {
    // Rollback on failure
    const rollbackRow = cachedPostOffices.find(
      (r) => String(r.id) === String(recordId)
    );
    if (rollbackRow) {
      rollbackRow.priority = prevPriority;
      updateSearchIndexRow(rollbackRow);
      if (!wasBasePack) persistPostOfficeCache();
    }
    refreshSearchInPlace();
    refreshDirectoryInPlace();
    if (typeof onLearnDatabaseUpdated === "function") onLearnDatabaseUpdated();
    alert("Failed to update priority: " + err.message);
  }
}

// --- DIRECTORY BULK PRIORITY (PRIORITY ADDRESSES) MODAL ---
let activeQuickPriorityOffice = { office: "", pin: "" };
let activeQuickPriorityItems = [];
let activeQuickPriorityInitial = new Set();
let activeQuickPriorityDraft = new Set();
let activeQuickPriorityFilters = new Set();
let quickPriorityShowAll = false;

function getQuickPriorityDelta() {
  const promoteIds = [];
  const demoteIds = [];
  const toDeltaId = (idStr) =>
    typeof isBasePackRecord === "function" && isBasePackRecord(idStr)
      ? String(idStr)
      : Number(idStr);

  activeQuickPriorityDraft.forEach((idStr) => {
    if (!activeQuickPriorityInitial.has(idStr)) {
      promoteIds.push(toDeltaId(idStr));
    }
  });

  activeQuickPriorityInitial.forEach((idStr) => {
    if (!activeQuickPriorityDraft.has(idStr)) {
      demoteIds.push(toDeltaId(idStr));
    }
  });

  return {
    promoteIds,
    demoteIds,
    totalChanges: promoteIds.length + demoteIds.length,
  };
}

function getQuickPrioritySaveBtnHTML(changeCount = 0) {
  const label =
    changeCount > 0
      ? `Save (${changeCount} ${changeCount === 1 ? "change" : "changes"})`
      : "Save Changes";
  return `
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
        <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"></polygon>
      </svg>
      <span>${label}</span>
    `;
}

function getBaseQuickPriorityItems() {
  if (quickPriorityShowAll) return activeQuickPriorityItems;
  return activeQuickPriorityItems.filter(
    (item) => getDirectoryItemFlags(item).isRegular
  );
}

function getTextMatchedQuickPriorityItems() {
  const baseItems = getBaseQuickPriorityItems();
  const q = (
    document.getElementById("quick-priority-filter-input")?.value || ""
  )
    .trim()
    .toLowerCase();
  if (!q) return baseItems;
  return baseItems.filter((item) =>
    String(item.Address || "")
      .toLowerCase()
      .includes(q)
  );
}

function matchesQuickPriorityCategoryFilter(item) {
  return matchesCategoryFilterSet(item, activeQuickPriorityFilters);
}

function toggleQuickPriorityShowAll() {
  quickPriorityShowAll = !quickPriorityShowAll;
  activeQuickPriorityFilters.clear();

  if (navigator.vibrate) navigator.vibrate(18);
  const chipsContainer = document.getElementById(
    "quick-priority-chips-container"
  );
  if (chipsContainer) chipsContainer.scrollTop = 0;
  renderQuickPriorityChips();
}

function toggleQuickPriorityFilterChip(type) {
  if (type === "all") {
    activeQuickPriorityFilters.clear();
  } else if (DIRECTORY_FILTER_TYPES.includes(type)) {
    if (activeQuickPriorityFilters.has(type)) {
      activeQuickPriorityFilters.delete(type);
    } else {
      activeQuickPriorityFilters.add(type);
    }
    if (activeQuickPriorityFilters.size === DIRECTORY_FILTER_TYPES.length) {
      activeQuickPriorityFilters.clear();
    }
  }

  if (navigator.vibrate) navigator.vibrate(18);
  const chipsContainer = document.getElementById(
    "quick-priority-chips-container"
  );
  if (chipsContainer) chipsContainer.scrollTop = 0;
  renderQuickPriorityChips();
}

function updateQuickPriorityFilterUI(textMatchedItems) {
  syncModalCategoryChipsUI(textMatchedItems, activeQuickPriorityFilters, "qp");

  document
    .getElementById("quick-priority-category-bar")
    ?.classList.toggle("hidden", !quickPriorityShowAll);

  const showAllBtn = document.getElementById("quick-priority-show-all-btn");
  if (showAllBtn) {
    const hasNonRegular = activeQuickPriorityItems.some(
      (item) => !getDirectoryItemFlags(item).isRegular
    );
    showAllBtn.classList.toggle(
      "hidden",
      !hasNonRegular && !quickPriorityShowAll
    );
    showAllBtn.textContent = quickPriorityShowAll ? "Regular Only" : "Show All";
    showAllBtn.style.color = quickPriorityShowAll
      ? "#d97706"
      : "var(--primary)";
  }
}

function quickPriorityForOffice(officeName, pinNumber) {
  closeAllDirectoryActionTrays();
  window.ensureModalMounted?.("quick-priority-modal-overlay");

  const cleanPin =
    pinNumber && pinNumber !== "N/A" ? String(pinNumber).trim() : "";
  activeQuickPriorityOffice = {
    office: officeName || "",
    pin: cleanPin,
  };
  activeQuickPriorityFilters.clear();
  quickPriorityShowAll = false;

  const targetLower = activeQuickPriorityOffice.office.trim().toLowerCase();
  activeQuickPriorityItems = (cachedPostOffices || [])
    .filter(
      (r) =>
        String(r.Office || "")
          .trim()
          .toLowerCase() === targetLower
    )
    .sort((a, b) => compareByPriorityOnly(a, b));

  activeQuickPriorityInitial = new Set();
  activeQuickPriorityItems.forEach((item) => {
    if (Number(item.priority) >= 1) {
      activeQuickPriorityInitial.add(String(item.id));
    }
  });
  activeQuickPriorityDraft = new Set(activeQuickPriorityInitial);

  document.getElementById("quick-priority-subtitle").textContent = `🏢 ${
    activeQuickPriorityOffice.office
  }${cleanPin ? ` • 📍 ${cleanPin}` : ""}`;

  const filterInput = document.getElementById("quick-priority-filter-input");
  if (filterInput) filterInput.value = "";

  const catChips = document.getElementById("quick-priority-category-chips");
  if (catChips) catChips.scrollLeft = 0;

  const saveBtn = document.getElementById("quick-priority-save-btn");
  saveBtn.classList.remove("is-loading", "is-success");

  renderQuickPriorityChips();

  const overlay = document.getElementById("quick-priority-modal-overlay");
  const chipsContainer = document.getElementById(
    "quick-priority-chips-container"
  );
  overlay.classList.add("show");
  if (chipsContainer) chipsContainer.scrollTop = 0;
  overlay.scrollTop = 0;
}

function closeQuickPriorityModal() {
  const overlay = document.getElementById("quick-priority-modal-overlay");
  const chipsContainer = document.getElementById(
    "quick-priority-chips-container"
  );
  const catChips = document.getElementById("quick-priority-category-chips");
  activeQuickPriorityFilters.clear();
  quickPriorityShowAll = false;
  overlay?.classList.remove("show");
  if (chipsContainer) chipsContainer.scrollTop = 0;
  if (catChips) catChips.scrollLeft = 0;
  if (overlay) overlay.scrollTop = 0;
}

function renderQuickPriorityChips() {
  const container = document.getElementById("quick-priority-chips-container");
  if (!container) return;

  const textMatched = getTextMatchedQuickPriorityItems();
  updateQuickPriorityFilterUI(textMatched);
  const visibleItems =
    activeQuickPriorityFilters.size === 0
      ? textMatched
      : textMatched.filter(matchesQuickPriorityCategoryFilter);

  if (visibleItems.length === 0) {
    const hasText =
      (
        document.getElementById("quick-priority-filter-input")?.value || ""
      ).trim().length > 0;
    let emptyMsg = "No matching addresses found.";
    let actionBtnHtml = "";

    if (!quickPriorityShowAll) {
      emptyMsg = hasText
        ? "No matching regular addresses."
        : "No regular addresses left in this office.";
      if (activeQuickPriorityItems.length > 0) {
        actionBtnHtml = `<button type="button" class="dir-filter-reset-btn" onpointerdown="event.preventDefault()" onclick="toggleQuickPriorityShowAll()">${
          hasText ? "Search All Addresses" : "Show All Addresses"
        }</button>`;
      }
    } else if (activeQuickPriorityFilters.size > 0) {
      actionBtnHtml = `<button type="button" class="dir-filter-reset-btn" onpointerdown="event.preventDefault()" onclick="toggleQuickPriorityFilterChip('all')">Show All</button>`;
    }

    container.innerHTML = `
      <div style="width: 100%; text-align: center; padding: 18px 8px; font-size: 13px; color: var(--text-light); display: flex; flex-direction: column; align-items: center; gap: 8px;">
        <span>${emptyMsg}</span>
        ${actionBtnHtml}
      </div>`;
  } else {
    container.innerHTML = visibleItems
      .map((item) => {
        const idStr = String(item.id);
        const ot = detectOfficeType(item.Address);
        const isAutoTop = ot === "HO" || ot === "SO";
        const isSelected = activeQuickPriorityDraft.has(idStr);
        const isUnverified = isUnverifiedRecord(item);

        if (isAutoTop) {
          return `
            <button type="button" class="priority-select-chip is-auto-top" disabled title="Offices always rank on top automatically">
              <span>📮 ${escapeHTML(item.Address)}</span>
              <span class="priority-chip-tag">Auto-Top</span>
            </button>`;
        }

        return `
          <button
            type="button"
            class="priority-select-chip ${
              isUnverified ? "is-unverified-item" : ""
            } ${isSelected ? "selected" : ""}"
            onpointerdown="event.preventDefault()"
            onclick="toggleQuickPriorityItem('${escapeForOnclick(
              idStr
            )}', this)"
          >
            <span>${isSelected ? "⚡" : ot === "BO" ? "📮" : "•"}</span>
            <span>${escapeHTML(item.Address)}</span>
            ${
              ot === "BO" ? `<span class="priority-chip-tag">Office</span>` : ""
            }
          </button>`;
      })
      .join("");
  }

  updateQuickPriorityUI();
}

function toggleQuickPriorityItem(idStr, chipEl) {
  const item = activeQuickPriorityItems.find((i) => String(i.id) === idStr);
  const ot = item ? detectOfficeType(item.Address) : null;

  if (activeQuickPriorityDraft.has(idStr)) {
    activeQuickPriorityDraft.delete(idStr);
    chipEl?.classList.remove("selected");
    const iconSpan = chipEl?.querySelector("span");
    if (iconSpan) iconSpan.textContent = ot === "BO" ? "📮" : "•";
  } else {
    activeQuickPriorityDraft.add(idStr);
    chipEl?.classList.add("selected");
    const iconSpan = chipEl?.querySelector("span");
    if (iconSpan) iconSpan.textContent = "⚡";
  }

  if (navigator.vibrate) navigator.vibrate(20);
  updateQuickPriorityUI();
}

function updateQuickPriorityUI() {
  const countEl = document.getElementById("quick-priority-count");
  const saveBtn = document.getElementById("quick-priority-save-btn");
  const saveBtnContent = document.getElementById(
    "quick-priority-save-btn-content"
  );

  const { totalChanges } = getQuickPriorityDelta();

  if (countEl) {
    countEl.textContent = `${activeQuickPriorityDraft.size} marked Priority`;
    countEl.style.color =
      activeQuickPriorityDraft.size > 0 ? "#d97706" : "var(--text-light)";
  }

  if (
    saveBtn &&
    !saveBtn.classList.contains("is-loading") &&
    !saveBtn.classList.contains("is-success")
  ) {
    saveBtn.disabled = totalChanges === 0;
    saveBtnContent.innerHTML = getQuickPrioritySaveBtnHTML(totalChanges);
  }
}

function saveQuickPriorityModal() {
  const saveBtn = document.getElementById("quick-priority-save-btn");
  if (saveBtn?.classList.contains("is-loading")) return;

  const { promoteIds, demoteIds, totalChanges } = getQuickPriorityDelta();
  if (totalChanges === 0) return;

  if (!navigator.onLine) {
    showOfflineToast("Connect to internet to save priority changes.", true);
    return;
  }

  const byId = new Map(
    activeQuickPriorityItems.map((item) => [String(item.id), item])
  );
  const promotedItems = promoteIds
    .map((id) => byId.get(String(id)))
    .filter(Boolean);
  const demotedItems = demoteIds
    .map((id) => byId.get(String(id)))
    .filter(Boolean);

  const officeName = activeQuickPriorityOffice.office || "Selected Office";
  const officePin = activeQuickPriorityOffice.pin || "N/A";

  const bodyHtml = `
      <div class="confirm-hero-box">
        <div class="confirm-hero-office">🏢 ${escapeHTML(officeName)}</div>
        <div class="confirm-hero-meta">
          <span>📍 PIN: ${escapeHTML(officePin)}</span>
          <span>•</span>
          <span>${totalChanges} ${
    totalChanges === 1 ? "change" : "changes"
  }</span>
        </div>
      </div>
  
      <div class="confirm-stat-grid">
        <div class="confirm-stat-tile">
          <span>Added to Priority</span>
          <strong style="color:#d97706;">+${promoteIds.length}</strong>
        </div>
        <div class="confirm-stat-tile">
          <span>Removed from Priority</span>
          <strong>-${demoteIds.length}</strong>
        </div>
      </div>
  
      ${buildConfirmAddressChipsSection(
        `Marking as ⚡ Priority (+${promotedItems.length})`,
        promotedItems,
        "⚡ ",
        "is-dup"
      )}
      ${buildConfirmAddressChipsSection(
        `Removing from Priority (-${demotedItems.length})`,
        demotedItems,
        "• "
      )}

    <div class="confirm-callout is-info">
      🌐 <strong>Shared Update:</strong> Priority ranking updates immediately for all DakMitra staff.
    </div>
  `;

  const itemsSnapshot = activeQuickPriorityItems.map((it) => ({ ...it }));
  showCustomConfirm(
    "Confirm Priority Changes",
    "Review the priority updates before saving.",
    `Save ${totalChanges} ${totalChanges === 1 ? "Change" : "Changes"}`,
    () => {
      executeQuickPrioritySave({
        promoteIds,
        demoteIds,
        officeName,
        itemsSnapshot,
      });
    },
    { tone: "priority", bodyHtml }
  );
}

async function executeQuickPrioritySave({
  promoteIds,
  demoteIds,
  officeName = "",
  itemsSnapshot = [],
}) {
  const totalChanges = promoteIds.length + demoteIds.length;
  if (totalChanges === 0) return;

  const promoteSnap = [...promoteIds];
  const demoteSnap = [...demoteIds];
  const officeLabel =
    officeName || activeQuickPriorityOffice.office || "office";
  const snapById = new Map(
    (itemsSnapshot.length ? itemsSnapshot : activeQuickPriorityItems).map(
      (it) => [String(it.id), { ...it }]
    )
  );

  // Close modal immediately so user can keep working
  closeQuickPriorityModal();

  runBackgroundJob({
    label: `Saving ${totalChanges} priority ${
      totalChanges === 1 ? "change" : "changes"
    } (${officeLabel})...`,
    run: async () => {
      if (
        !(await ensureOnline("Connect to internet to save priority changes."))
      ) {
        throw new Error("No internet connection.");
      }

      const isBp = (id) =>
        typeof isBasePackRecord === "function" && isBasePackRecord(id);
      const bpPromoteItems = [];
      const livePromoteIds = [];
      promoteSnap.forEach((id) => {
        if (isBp(id)) {
          const row =
            snapById.get(String(id)) ||
            cachedPostOffices.find((r) => String(r.id) === String(id));
          if (row) bpPromoteItems.push({ row, priority: 1 });
        } else {
          livePromoteIds.push(Number(id));
        }
      });
      const liveDemoteIds = demoteSnap
        .filter((id) => !isBp(id))
        .map((id) => Number(id));

      let bpPromotedCount = 0;
      if (
        bpPromoteItems.length > 0 &&
        typeof promoteBasePackPostOfficesBatch === "function"
      ) {
        const res = await promoteBasePackPostOfficesBatch(
          officeLabel,
          bpPromoteItems
        );
        bpPromotedCount = res?.promotedRows?.length || 0;
      }

      let liveUpdatedCount = 0;
      if (livePromoteIds.length > 0 || liveDemoteIds.length > 0) {
        const { data: updatedCount, error } = await supabaseClient.rpc(
          "update_address_priorities",
          {
            promote_ids: livePromoteIds,
            demote_ids: liveDemoteIds,
          }
        );
        if (error) throw error;
        liveUpdatedCount =
          typeof updatedCount === "number"
            ? updatedCount
            : livePromoteIds.length + liveDemoteIds.length;

        const promoteSet = new Set(livePromoteIds.map(String));
        const demoteSet = new Set(liveDemoteIds.map(String));
        cachedPostOffices.forEach((row) => {
          const idStr = String(row.id);
          if (promoteSet.has(idStr)) {
            row.priority = 1;
            updateSearchIndexRow(row);
          } else if (demoteSet.has(idStr)) {
            row.priority = 0;
            updateSearchIndexRow(row);
          }
        });
        persistPostOfficeCache();
      }

      refreshSearchInPlace();
      refreshDirectoryInPlace();
      if (typeof onLearnDatabaseUpdated === "function") {
        onLearnDatabaseUpdated();
      }

      const totalUpdated = bpPromotedCount + liveUpdatedCount;
      if (totalUpdated !== totalChanges) {
        showToast(
          `⚠️ Server updated ${totalUpdated} of ${totalChanges}. Syncing latest state...`,
          "warning"
        );
        await fetchAllPostOffices(true);
      } else {
        showToast(
          `⚡ Updated ${totalChanges} ${
            totalChanges === 1 ? "address" : "addresses"
          } for all staff!`
        );
      }
    },
  });
}

// --- DIRECTORY BULK VERIFY & UNDO VERIFICATION MODAL ---
let activeQuickVerifyOffice = { office: "", pin: "" };
let activeQuickVerifyItems = [];
let activeQuickVerifyInitial = new Set(); // Initially Verified Regular (0) IDs
let activeQuickVerifyDraft = new Set(); // Current draft Verified Regular IDs
let activeQuickVerifyFilters = new Set();
let quickVerifyShowAll = false;

function getQuickVerifyDelta() {
  const verifyIds = [];
  const unverifyIds = [];
  const toDeltaId = (idStr) =>
    typeof isBasePackRecord === "function" && isBasePackRecord(idStr)
      ? String(idStr)
      : Number(idStr);

  activeQuickVerifyDraft.forEach((idStr) => {
    if (!activeQuickVerifyInitial.has(idStr)) {
      verifyIds.push(toDeltaId(idStr));
    }
  });

  activeQuickVerifyInitial.forEach((idStr) => {
    if (!activeQuickVerifyDraft.has(idStr)) {
      unverifyIds.push(toDeltaId(idStr));
    }
  });

  return {
    verifyIds,
    unverifyIds,
    totalChanges: verifyIds.length + unverifyIds.length,
  };
}

function getQuickVerifySaveBtnHTML(changeCount = 0) {
  const label =
    changeCount > 0
      ? `Save (${changeCount} ${changeCount === 1 ? "change" : "changes"})`
      : "Save Changes";
  return `
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
        <polyline points="20 6 9 17 4 12"></polyline>
      </svg>
      <span>${label}</span>
    `;
}

function getQuickVerifySortTier(item) {
  const { isUnverified, isRegular, isPriority, isOffice } =
    getDirectoryItemFlags(item);
  if (isUnverified) return 0;
  if (isRegular) return 1;
  if (isPriority && !isOffice) return 2;
  return 3;
}

function getBaseQuickVerifyItems() {
  if (quickVerifyShowAll) return activeQuickVerifyItems;
  return activeQuickVerifyItems.filter((item) => {
    const idStr = String(item.id);
    const isPendingUnverify =
      activeQuickVerifyInitial.has(idStr) && !activeQuickVerifyDraft.has(idStr);
    return isUnverifiedRecord(item) || isPendingUnverify;
  });
}

function getTextMatchedQuickVerifyItems() {
  const baseItems = getBaseQuickVerifyItems();
  const q = (document.getElementById("quick-verify-filter-input")?.value || "")
    .trim()
    .toLowerCase();
  if (!q) return baseItems;
  return baseItems.filter((item) =>
    String(item.Address || "")
      .toLowerCase()
      .includes(q)
  );
}

function matchesQuickVerifyCategoryFilter(item) {
  return matchesCategoryFilterSet(item, activeQuickVerifyFilters);
}

function getFilteredQuickVerifyItems(textMatchedOverride = null) {
  const textMatched = textMatchedOverride || getTextMatchedQuickVerifyItems();
  if (!quickVerifyShowAll || activeQuickVerifyFilters.size === 0) {
    return textMatched;
  }
  return textMatched.filter(matchesQuickVerifyCategoryFilter);
}

function toggleQuickVerifyShowAll() {
  quickVerifyShowAll = !quickVerifyShowAll;
  activeQuickVerifyFilters.clear();

  const filterInput = document.getElementById("quick-verify-filter-input");
  if (filterInput) {
    filterInput.placeholder = quickVerifyShowAll
      ? "Filter all addresses..."
      : "Filter unverified addresses...";
  }

  if (navigator.vibrate) navigator.vibrate(18);
  const chipsContainer = document.getElementById(
    "quick-verify-chips-container"
  );
  if (chipsContainer) chipsContainer.scrollTop = 0;
  renderQuickVerifyChips();
}

function toggleQuickVerifyFilterChip(type) {
  if (type === "all") {
    activeQuickVerifyFilters.clear();
  } else if (DIRECTORY_FILTER_TYPES.includes(type)) {
    if (activeQuickVerifyFilters.has(type)) {
      activeQuickVerifyFilters.delete(type);
    } else {
      activeQuickVerifyFilters.add(type);
    }
    if (activeQuickVerifyFilters.size === DIRECTORY_FILTER_TYPES.length) {
      activeQuickVerifyFilters.clear();
    }
  }

  if (navigator.vibrate) navigator.vibrate(18);
  const chipsContainer = document.getElementById(
    "quick-verify-chips-container"
  );
  if (chipsContainer) chipsContainer.scrollTop = 0;
  renderQuickVerifyChips();
}

function updateQuickVerifyFilterUI(textMatchedItems) {
  syncModalCategoryChipsUI(textMatchedItems, activeQuickVerifyFilters, "qv");

  document
    .getElementById("quick-verify-category-bar")
    ?.classList.toggle("hidden", !quickVerifyShowAll);

  const showAllBtn = document.getElementById("quick-verify-show-all-btn");
  if (showAllBtn) {
    const hasUnverifiedTotal = activeQuickVerifyItems.some((item) =>
      isUnverifiedRecord(item)
    );
    const hasVerifiedTotal = activeQuickVerifyItems.some(
      (item) => !isUnverifiedRecord(item)
    );
    // If office has 0 unverified, stay in Show All so user can undo verifications
    const hideToggle =
      (!hasVerifiedTotal && !quickVerifyShowAll) || !hasUnverifiedTotal;
    showAllBtn.classList.toggle("hidden", hideToggle);
    showAllBtn.textContent = quickVerifyShowAll
      ? "Unverified Only"
      : "Show All";
    showAllBtn.style.color = quickVerifyShowAll ? "#059669" : "var(--primary)";
  }
}

function quickVerifyForOffice(officeName, pinNumber) {
  closeAllDirectoryActionTrays();
  window.ensureModalMounted?.("quick-verify-modal-overlay");

  const cleanPin =
    pinNumber && pinNumber !== "N/A" ? String(pinNumber).trim() : "";
  activeQuickVerifyOffice = {
    office: officeName || "",
    pin: cleanPin,
  };
  activeQuickVerifyFilters.clear();

  const targetLower = activeQuickVerifyOffice.office.trim().toLowerCase();
  activeQuickVerifyItems = (cachedPostOffices || [])
    .filter(
      (r) =>
        String(r.Office || "")
          .trim()
          .toLowerCase() === targetLower
    )
    .sort(
      (a, b) =>
        getQuickVerifySortTier(a) - getQuickVerifySortTier(b) ||
        String(a.Address || "").localeCompare(String(b.Address || ""))
    );

  if (activeQuickVerifyItems.length === 0) {
    showToast(
      `No addresses found in ${activeQuickVerifyOffice.office}.`,
      "info"
    );
    return;
  }

  activeQuickVerifyInitial = new Set();
  let hasAnyUnverified = false;

  activeQuickVerifyItems.forEach((item) => {
    const { isUnverified, isRegular } = getDirectoryItemFlags(item);
    if (isUnverified) hasAnyUnverified = true;
    else if (isRegular) activeQuickVerifyInitial.add(String(item.id));
  });
  activeQuickVerifyDraft = new Set(activeQuickVerifyInitial);

  // Default to Unverified Only when unverified exist; auto-open Show All if 0 unverified
  quickVerifyShowAll = !hasAnyUnverified;

  document.getElementById("quick-verify-subtitle").textContent = `🏢 ${
    activeQuickVerifyOffice.office
  }${cleanPin ? ` • 📍 ${cleanPin}` : ""}`;

  const filterInput = document.getElementById("quick-verify-filter-input");
  if (filterInput) {
    filterInput.value = "";
    filterInput.placeholder = quickVerifyShowAll
      ? "Filter all addresses..."
      : "Filter unverified addresses...";
  }

  const catChips = document.getElementById("quick-verify-category-chips");
  if (catChips) catChips.scrollLeft = 0;

  const saveBtn = document.getElementById("quick-verify-save-btn");
  saveBtn.classList.remove("is-loading", "is-success");

  renderQuickVerifyChips();

  const overlay = document.getElementById("quick-verify-modal-overlay");
  const chipsContainer = document.getElementById(
    "quick-verify-chips-container"
  );
  overlay.classList.add("show");
  if (chipsContainer) chipsContainer.scrollTop = 0;
  overlay.scrollTop = 0;
}

function closeQuickVerifyModal() {
  const overlay = document.getElementById("quick-verify-modal-overlay");
  const chipsContainer = document.getElementById(
    "quick-verify-chips-container"
  );
  const catChips = document.getElementById("quick-verify-category-chips");
  activeQuickVerifyFilters.clear();
  quickVerifyShowAll = false;
  overlay?.classList.remove("show");
  if (chipsContainer) chipsContainer.scrollTop = 0;
  if (catChips) catChips.scrollLeft = 0;
  if (overlay) overlay.scrollTop = 0;
}

function renderQuickVerifyChips() {
  const container = document.getElementById("quick-verify-chips-container");
  if (!container) return;

  const textMatched = getTextMatchedQuickVerifyItems();
  updateQuickVerifyFilterUI(textMatched);
  const visibleItems = getFilteredQuickVerifyItems(textMatched);

  if (visibleItems.length === 0) {
    const hasText =
      (document.getElementById("quick-verify-filter-input")?.value || "").trim()
        .length > 0;
    let emptyMsg = "No matching addresses found.";
    let actionBtnHtml = "";

    if (!quickVerifyShowAll) {
      emptyMsg = hasText
        ? "No matching unverified addresses."
        : "✅ All addresses in this office are verified.";
      actionBtnHtml = `<button type="button" class="dir-filter-reset-btn" onpointerdown="event.preventDefault()" onclick="toggleQuickVerifyShowAll()">${
        hasText ? "Search All Addresses" : "Show All Addresses"
      }</button>`;
    } else if (activeQuickVerifyFilters.size > 0) {
      actionBtnHtml = `<button type="button" class="dir-filter-reset-btn" onpointerdown="event.preventDefault()" onclick="toggleQuickVerifyFilterChip('all')">Show All</button>`;
    }

    container.innerHTML = `
      <div style="width: 100%; text-align: center; padding: 18px 8px; font-size: 13px; color: var(--text-light); display: flex; flex-direction: column; align-items: center; gap: 8px;">
        <span>${emptyMsg}</span>
        ${actionBtnHtml}
      </div>`;
  } else {
    container.innerHTML = visibleItems
      .map((item) => {
        const idStr = String(item.id);
        const { officeType, isOffice, isPriority } =
          getDirectoryItemFlags(item);

        if (isOffice) {
          return `
            <button type="button" class="verify-select-chip is-locked-office" disabled title="${escapeHTML(
              officeType
            )} offices are always verified">
              <span>📮 ${escapeHTML(item.Address)}</span>
              <span class="verify-chip-tag">Always Verified</span>
            </button>`;
        }

        if (isPriority) {
          return `
            <button type="button" class="verify-select-chip is-locked-priority" disabled title="Priority address — remove Priority first to unverify">
              <span>⚡ ${escapeHTML(item.Address)}</span>
              <span class="verify-chip-tag is-prio">Priority</span>
            </button>`;
        }

        const wasInitiallyVerified = activeQuickVerifyInitial.has(idStr);
        const isNowVerified = activeQuickVerifyDraft.has(idStr);
        const isPendingUnverify = wasInitiallyVerified && !isNowVerified;

        const cls = isNowVerified
          ? "selected"
          : isPendingUnverify
          ? "is-pending-unverify"
          : "";
        const checkMark = isNowVerified ? "✓" : isPendingUnverify ? "↩" : "";
        const titleTxt = isPendingUnverify
          ? "Marked to Unverify — tap again to keep Verified"
          : isNowVerified
          ? "Verified — tap to Undo verification"
          : "Unverified — tap to mark Verified";

        return `
          <button
            type="button"
            class="verify-select-chip ${cls}"
            title="${titleTxt}"
            onpointerdown="event.preventDefault()"
            onclick="toggleQuickVerifyItem('${escapeForOnclick(idStr)}', this)"
          >
            <span class="verify-chip-check">${checkMark}</span>
            <span>${escapeHTML(item.Address)}</span>
          </button>`;
      })
      .join("");
  }

  updateQuickVerifyUI(visibleItems);
}

function toggleQuickVerifyItem(idStr, chipEl) {
  const wasInitiallyVerified = activeQuickVerifyInitial.has(idStr);

  if (activeQuickVerifyDraft.has(idStr)) {
    activeQuickVerifyDraft.delete(idStr);
    chipEl?.classList.remove("selected");
    chipEl?.classList.toggle("is-pending-unverify", wasInitiallyVerified);
    const chk = chipEl?.querySelector(".verify-chip-check");
    if (chk) chk.textContent = wasInitiallyVerified ? "↩" : "";
  } else {
    activeQuickVerifyDraft.add(idStr);
    chipEl?.classList.remove("is-pending-unverify");
    chipEl?.classList.add("selected");
    const chk = chipEl?.querySelector(".verify-chip-check");
    if (chk) chk.textContent = "✓";
  }

  if (navigator.vibrate) navigator.vibrate(20);
  updateQuickVerifyUI();
}

// Safety: Bulk button ONLY toggles originally-unverified chips (never bulk-unverifies verified records)
function toggleSelectAllQuickVerify() {
  const visibleItems = getFilteredQuickVerifyItems();
  const visibleUnverified = visibleItems.filter((item) =>
    isUnverifiedRecord(item)
  );
  if (visibleUnverified.length === 0) return;

  const allMarked = visibleUnverified.every((item) =>
    activeQuickVerifyDraft.has(String(item.id))
  );

  visibleUnverified.forEach((item) => {
    const idStr = String(item.id);
    if (allMarked) activeQuickVerifyDraft.delete(idStr);
    else activeQuickVerifyDraft.add(idStr);
  });

  if (navigator.vibrate) navigator.vibrate(18);
  renderQuickVerifyChips();
}

function updateQuickVerifyUI(visibleItemsOverride = null) {
  const visibleItems = visibleItemsOverride || getFilteredQuickVerifyItems();
  const visibleUnverified = visibleItems.filter((item) =>
    isUnverifiedRecord(item)
  );
  const { verifyIds, unverifyIds, totalChanges } = getQuickVerifyDelta();

  const hasFilter =
    (document.getElementById("quick-verify-filter-input")?.value || "").trim()
      .length > 0 || activeQuickVerifyFilters.size > 0;

  const countEl = document.getElementById("quick-verify-count");
  const selectAllBtn = document.getElementById("quick-verify-select-all-btn");
  const saveBtn = document.getElementById("quick-verify-save-btn");
  const saveBtnContent = document.getElementById(
    "quick-verify-save-btn-content"
  );

  if (countEl) {
    if (verifyIds.length > 0 && unverifyIds.length > 0) {
      countEl.textContent = `+${verifyIds.length} verify • -${unverifyIds.length} unverify`;
      countEl.style.color = "#d97706";
    } else if (verifyIds.length > 0) {
      countEl.textContent = `+${verifyIds.length} to verify`;
      countEl.style.color = "#059669";
    } else if (unverifyIds.length > 0) {
      countEl.textContent = `-${unverifyIds.length} to unverify`;
      countEl.style.color = "#dc2626";
    } else {
      const unvTotal = activeQuickVerifyItems.filter((item) =>
        isUnverifiedRecord(item)
      ).length;
      const verTotal = activeQuickVerifyItems.length - unvTotal;
      countEl.textContent = quickVerifyShowAll
        ? `${verTotal} verified • ${unvTotal} unverified`
        : `${unvTotal} unverified in office`;
      countEl.style.color = "var(--text-light)";
    }
  }

  if (selectAllBtn) {
    if (visibleUnverified.length === 0) {
      selectAllBtn.classList.add("hidden");
    } else {
      selectAllBtn.classList.remove("hidden");
      const allMarked = visibleUnverified.every((item) =>
        activeQuickVerifyDraft.has(String(item.id))
      );
      if (hasFilter) {
        selectAllBtn.textContent = allMarked
          ? "Deselect Shown"
          : `Verify Shown (${visibleUnverified.length})`;
      } else {
        selectAllBtn.textContent = allMarked ? "Deselect New" : "Verify All";
      }
    }
  }

  if (
    saveBtn &&
    !saveBtn.classList.contains("is-loading") &&
    !saveBtn.classList.contains("is-success")
  ) {
    saveBtn.disabled = totalChanges === 0;
    saveBtnContent.innerHTML = getQuickVerifySaveBtnHTML(totalChanges);
  }
}

function saveQuickVerifyModal() {
  const saveBtn = document.getElementById("quick-verify-save-btn");
  if (saveBtn?.classList.contains("is-loading")) return;

  const { verifyIds, unverifyIds, totalChanges } = getQuickVerifyDelta();
  if (totalChanges === 0) return;

  if (!navigator.onLine) {
    showOfflineToast("Connect to internet to save verification changes.", true);
    return;
  }

  const byId = new Map(
    activeQuickVerifyItems.map((item) => [String(item.id), item])
  );
  const verifyItems = verifyIds
    .map((id) => byId.get(String(id)))
    .filter(Boolean);
  const unverifyItems = unverifyIds
    .map((id) => byId.get(String(id)))
    .filter(Boolean);

  const officeName = activeQuickVerifyOffice.office || "Selected Office";
  const officePin = activeQuickVerifyOffice.pin || "N/A";
  const isUnverifyOnly = verifyIds.length === 0 && unverifyIds.length > 0;

  const calloutHtml =
    unverifyIds.length > 0
      ? `<div class="confirm-callout is-warning">⚠️ <strong>Note:</strong> Unverifying removes those addresses from <b>Learn &amp; Quiz</b> and marks them <b>Unverified</b> for all staff until confirmed again.</div>`
      : `<div class="confirm-callout is-success">✅ Publishes immediately for all staff and unlocks these addresses in Learn &amp; Quiz.</div>`;

  const bodyHtml = `
      <div class="confirm-hero-box">
        <div class="confirm-hero-office">🏢 ${escapeHTML(officeName)}</div>
        <div class="confirm-hero-meta">
          <span>📍 PIN: ${escapeHTML(officePin)}</span>
          <span>•</span>
          <span>${totalChanges} ${
    totalChanges === 1 ? "change" : "changes"
  }</span>
        </div>
      </div>
  
      <div class="confirm-stat-grid">
        <div class="confirm-stat-tile">
          <span>Marking Verified</span>
          <strong style="color:var(--success-text);">+${
            verifyIds.length
          }</strong>
        </div>
        <div class="confirm-stat-tile">
          <span>Unverifying</span>
          <strong style="color:${
            unverifyIds.length > 0 ? "#dc2626" : "var(--text)"
          };">-${unverifyIds.length}</strong>
        </div>
      </div>
  
      ${buildConfirmAddressChipsSection(
        `Marking as ✓ Verified (+${verifyItems.length})`,
        verifyItems,
        "✓ "
      )}
      ${buildConfirmAddressChipsSection(
        `Undoing Verification (-${unverifyItems.length})`,
        unverifyItems,
        "↩ ",
        "is-dup"
      )}

    ${calloutHtml}
  `;

  const title = isUnverifyOnly
    ? "Confirm Undo Verification"
    : "Confirm Verification Changes";
  const message = isUnverifyOnly
    ? "Review the addresses you are reverting to Unverified."
    : "Review the verification updates before saving.";

  const itemsSnapshot = activeQuickVerifyItems.map((it) => ({ ...it }));
  showCustomConfirm(
    title,
    message,
    `Save ${totalChanges} ${totalChanges === 1 ? "Change" : "Changes"}`,
    () => {
      executeQuickVerifySave({
        verifyIds,
        unverifyIds,
        officeName,
        itemsSnapshot,
      });
    },
    { tone: isUnverifyOnly ? "danger" : "verify", bodyHtml }
  );
}

async function executeQuickVerifySave({
  verifyIds,
  unverifyIds,
  officeName = "",
  itemsSnapshot = [],
}) {
  const totalChanges = verifyIds.length + unverifyIds.length;
  if (totalChanges === 0) return;

  const verifySnap = [...verifyIds];
  const unverifySnap = [...unverifyIds];
  const officeLabel = officeName || activeQuickVerifyOffice.office || "office";
  const snapById = new Map(
    (itemsSnapshot.length ? itemsSnapshot : activeQuickVerifyItems).map(
      (it) => [String(it.id), { ...it }]
    )
  );

  // Close modal immediately so user can keep working
  closeQuickVerifyModal();

  runBackgroundJob({
    label: `Saving ${totalChanges} verification ${
      totalChanges === 1 ? "change" : "changes"
    } (${officeLabel})...`,
    run: async () => {
      if (
        !(await ensureOnline(
          "Connect to internet to save verification changes."
        ))
      ) {
        throw new Error("No internet connection.");
      }

      const isBp = (id) =>
        typeof isBasePackRecord === "function" && isBasePackRecord(id);
      const bpVerifyItems = [];
      const liveVerifyIds = [];
      verifySnap.forEach((id) => {
        if (isBp(id)) {
          const row =
            snapById.get(String(id)) ||
            cachedPostOffices.find((r) => String(r.id) === String(id));
          if (row) bpVerifyItems.push({ row, priority: 0 });
        } else {
          liveVerifyIds.push(Number(id));
        }
      });
      const liveUnverifyIds = unverifySnap
        .filter((id) => !isBp(id))
        .map((id) => Number(id));

      let bpPromotedCount = 0;
      if (
        bpVerifyItems.length > 0 &&
        typeof promoteBasePackPostOfficesBatch === "function"
      ) {
        const res = await promoteBasePackPostOfficesBatch(
          officeLabel,
          bpVerifyItems
        );
        bpPromotedCount = res?.promotedRows?.length || 0;
      }

      let liveUpdatedCount = 0;
      if (liveVerifyIds.length > 0 || liveUnverifyIds.length > 0) {
        const { data: updatedCount, error } = await supabaseClient.rpc(
          "update_address_verifications",
          {
            verify_ids: liveVerifyIds,
            unverify_ids: liveUnverifyIds,
          }
        );
        if (error) throw error;
        liveUpdatedCount =
          typeof updatedCount === "number"
            ? updatedCount
            : liveVerifyIds.length + liveUnverifyIds.length;

        const verifySet = new Set(liveVerifyIds.map(String));
        const unverifySet = new Set(liveUnverifyIds.map(String));

        cachedPostOffices.forEach((row) => {
          const idStr = String(row.id);
          if (verifySet.has(idStr) && Number(row.priority) === -1) {
            row.priority = 0;
            updateSearchIndexRow(row);
            localStorage.removeItem("dakmitra_history_" + idStr);
          } else if (
            unverifySet.has(idStr) &&
            Number(row.priority) === 0 &&
            !detectOfficeType(row.Address)
          ) {
            row.priority = -1;
            updateSearchIndexRow(row);
            localStorage.removeItem("dakmitra_history_" + idStr);
          }
        });

        persistPostOfficeCache();
      }

      refreshSearchInPlace();
      refreshDirectoryInPlace();
      if (typeof onLearnDatabaseUpdated === "function") {
        onLearnDatabaseUpdated();
      }
      if (typeof invalidateContributionsCache === "function") {
        invalidateContributionsCache();
      }
      if (verifySnap.length > 0) {
        window.scheduleContribMilestoneCheck?.(350);
        refreshContributionBonusQuotaIfNeeded();
      }

      const totalUpdated = bpPromotedCount + liveUpdatedCount;
      if (totalUpdated !== totalChanges) {
        showToast(
          `⚠️ Server updated ${totalUpdated} of ${totalChanges}. Syncing latest state...`,
          "warning"
        );
        await fetchAllPostOffices(true);
      } else if (verifySnap.length > 0 && unverifySnap.length > 0) {
        showToast(
          `✅ Verified ${verifySnap.length} & unverified ${unverifySnap.length} in ${officeLabel}!`,
          "success"
        );
      } else if (verifySnap.length > 0) {
        showToast(
          `✅ Verified ${verifySnap.length} ${
            verifySnap.length === 1 ? "address" : "addresses"
          } in ${officeLabel}! (+${verifySnap.length * 3} pts)`,
          "success"
        );
      } else {
        showToast(
          `↩️ Unverified ${unverifySnap.length} ${
            unverifySnap.length === 1 ? "address" : "addresses"
          } in ${officeLabel}!`,
          "info"
        );
      }
    },
  });
}

// =========================================================
// CROSS-OFFICE DUPLICATES AUDIT ENGINE & MODAL
// =========================================================

const DUP_MODAL_PAGE_SIZE = 20;

const dupModalState = {
  allGroups: [],
  groupByKeyMap: new Map(),
  reviewTab: "unresolved", // "unresolved" | "reviewed"
  typeFilter: "all", // "all" | "exact" | "phonetic" | "unverified" | "office"
  officeFilter: "",
  searchQuery: "",
  visibleLimit: DUP_MODAL_PAGE_SIZE,
  selectedByKey: new Map(), // matchKey -> Set<idStr>
  searchTimer: null,
  lastDataSig: "",
  unresolvedCount: 0,
  hasBuiltOnce: false,
};

function computeCrossOfficeDuplicateSignature() {
  const rows = Array.isArray(cachedPostOffices) ? cachedPostOffices : [];
  const resolutions =
    typeof cachedDuplicateResolutions !== "undefined" &&
    Array.isArray(cachedDuplicateResolutions)
      ? cachedDuplicateResolutions
      : [];
  const hasCoords =
    typeof findOfficeCoord === "function" &&
    typeof learnHaversineKm === "function"
      ? 1
      : 0;

  let h = 2166136261;
  const mixInt = (n) => {
    h = Math.imul(h ^ (n | 0), 16777619);
  };
  const mixStr = (s) => {
    if (!s) {
      mixInt(0);
      return;
    }
    const str = String(s);
    mixInt(str.length);
    for (let j = 0; j < str.length; j++) {
      h = Math.imul(h ^ str.charCodeAt(j), 16777619);
    }
  };

  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    if (!r) continue;
    mixInt(Number(r.id) || 0);
    mixInt(Number(r.office_id) || 0);
    mixInt(Number(r.priority) || 0);
    mixStr(r.Address);
    if (!r.office_id) mixStr(r.Office);
  }

  for (let i = 0; i < resolutions.length; i++) {
    const res = resolutions[i];
    if (!res) continue;
    mixStr(res.match_key);
    mixStr(res.status);
    mixStr(res.reviewed_at);
    mixStr(res.note);
    if (Array.isArray(res.resolved_office_ids)) {
      mixInt(res.resolved_office_ids.length);
      for (let j = 0; j < res.resolved_office_ids.length; j++) {
        mixInt(Number(res.resolved_office_ids[j]) || 0);
      }
    }
  }

  return `${rows.length}:${resolutions.length}:${hasCoords}:${h >>> 0}`;
}

function computeGroupDistanceMetrics(rows) {
  if (
    typeof findOfficeCoord !== "function" ||
    typeof learnHaversineKm !== "function"
  ) {
    return { minKm: null, maxKm: null };
  }

  const coords = [];
  const seenOffices = new Set();
  for (let i = 0; i < rows.length; i++) {
    const offName = String(rows[i].Office || "").trim();
    const offKey = offName.toLowerCase();
    if (!offKey || seenOffices.has(offKey)) continue;
    seenOffices.add(offKey);
    const c = findOfficeCoord(offName, rows[i].Pin);
    if (c && typeof c.lat === "number" && typeof c.lon === "number") {
      coords.push(c);
    }
  }

  if (coords.length < 2) return { minKm: null, maxKm: null };

  let minKm = Infinity;
  let maxKm = 0;
  for (let i = 0; i < coords.length; i++) {
    for (let j = i + 1; j < coords.length; j++) {
      const d = learnHaversineKm(
        coords[i].lat,
        coords[i].lon,
        coords[j].lat,
        coords[j].lon
      );
      if (d < minKm) minKm = d;
      if (d > maxKm) maxKm = d;
    }
  }

  return {
    minKm: Number.isFinite(minKm) ? minKm : null,
    maxKm: maxKm > 0 ? maxKm : null,
  };
}

function buildCrossOfficeDuplicateGroups() {
  const buckets = new Map();
  const rows = Array.isArray(cachedPostOffices) ? cachedPostOffices : [];

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    if (!row || !row.Address || !row.Office) continue;
    const matchKey = postalPhoneticKey(row.Address);
    if (!matchKey || matchKey.length < 2) continue;

    let bucket = buckets.get(matchKey);
    if (!bucket) {
      bucket = [];
      buckets.set(matchKey, bucket);
    }
    bucket.push(row);
  }

  const groups = [];
  const byKey = new Map();

  buckets.forEach((groupRows, matchKey) => {
    const distinctOfficeKeys = new Set();
    const officeIdSet = new Set();
    const coreToOffices = new Map();

    for (let i = 0; i < groupRows.length; i++) {
      const r = groupRows[i];
      const offName = String(r.Office || "").trim();
      const offKey = offName.toLowerCase();
      distinctOfficeKeys.add(offKey);

      const resolvedOffId =
        Number(r.office_id) ||
        (typeof getDeliveryOfficeByName === "function"
          ? Number(getDeliveryOfficeByName(offName)?.id || 0)
          : 0);
      if (resolvedOffId > 0) officeIdSet.add(resolvedOffId);

      const core = stripPostalSuffixes(r.Address) || r.Address.toLowerCase();
      if (!coreToOffices.has(core)) coreToOffices.set(core, new Set());
      coreToOffices.get(core).add(offKey);
    }

    if (distinctOfficeKeys.size < 2) return;

    let isExact = false;
    coreToOffices.forEach((offSet) => {
      if (offSet.size >= 2) isExact = true;
    });
    const matchType = isExact ? "exact" : "phonetic";

    const currentOfficeIds = Array.from(officeIdSet).sort((a, b) => a - b);
    const resolution =
      typeof getDuplicateResolutionByKey === "function"
        ? getDuplicateResolutionByKey(matchKey)
        : null;

    let isReviewed = false;
    let isReopened = false;
    const newOfficeIdSet = new Set();

    if (resolution && Array.isArray(resolution.resolved_office_ids)) {
      const resolvedSet = new Set(
        resolution.resolved_office_ids.map((id) => Number(id))
      );
      currentOfficeIds.forEach((id) => {
        if (!resolvedSet.has(id)) newOfficeIdSet.add(id);
      });
      if (newOfficeIdSet.size === 0) {
        isReviewed = true;
      } else {
        isReopened = true;
      }
    }

    let hasUnverified = false;
    let hasVerified = false;
    let hasBO = false;
    let unverifiedCount = 0;

    const enrichedRows = groupRows.map((r) => {
      const officeType = detectOfficeType(r.Address);
      const isUnverified = isUnverifiedRecord(r);
      const isPriority = Number(r.priority) >= 1;
      const offId =
        Number(r.office_id) ||
        (typeof getDeliveryOfficeByName === "function"
          ? Number(getDeliveryOfficeByName(r.Office)?.id || 0)
          : 0);
      const isNewSinceReview = isReopened && newOfficeIdSet.has(offId);

      if (officeType) hasBO = true;
      if (isUnverified) {
        hasUnverified = true;
        unverifiedCount++;
      } else {
        hasVerified = true;
      }

      return {
        ...r,
        _officeId: offId,
        _officeType: officeType,
        _isUnverified: isUnverified,
        _isPriority: isPriority,
        _effectivePriority: getEffectivePriority(r),
        _isNewSinceReview: isNewSinceReview,
      };
    });

    enrichedRows.sort(
      (a, b) =>
        Number(b._isNewSinceReview) - Number(a._isNewSinceReview) ||
        b._effectivePriority - a._effectivePriority ||
        String(a.Office || "").localeCompare(String(b.Office || ""))
    );

    const uniqueNames = [];
    const seenNameLower = new Set();
    enrichedRows.forEach((r) => {
      const a = String(r.Address || "").trim();
      const l = a.toLowerCase();
      if (a && !seenNameLower.has(l)) {
        seenNameLower.add(l);
        uniqueNames.push(a);
      }
    });

    const displayTitle =
      uniqueNames.length <= 2
        ? uniqueNames.join(" / ")
        : `${uniqueNames[0]} / ${uniqueNames[1]} (+${uniqueNames.length - 2})`;

    const { minKm, maxKm } = computeGroupDistanceMetrics(enrichedRows);
    const isMixedRisk = hasVerified && hasUnverified;

    const groupObj = {
      matchKey,
      matchType,
      displayTitle,
      rows: enrichedRows,
      officeCount: distinctOfficeKeys.size,
      officeIds: currentOfficeIds,
      officeNamesLower: Array.from(distinctOfficeKeys),
      hasUnverified,
      hasVerified,
      hasBO,
      unverifiedCount,
      isMixedRisk,
      minKm,
      maxKm,
      resolution,
      isReviewed,
      isReopened,
      newOfficeCount: newOfficeIdSet.size,
    };

    groups.push(groupObj);
    byKey.set(matchKey, groupObj);
  });

  dupModalState.allGroups = groups;
  dupModalState.groupByKeyMap = byKey;
  dupModalState.unresolvedCount = groups.filter((g) => !g.isReviewed).length;
  dupModalState.lastDataSig = computeCrossOfficeDuplicateSignature();
  dupModalState.hasBuiltOnce = true;

  // Prune stale row selections after deletions/edits
  dupModalState.selectedByKey.forEach((idSet, k) => {
    const grp = byKey.get(k);
    if (!grp) {
      dupModalState.selectedByKey.delete(k);
      return;
    }
    const validIds = new Set(grp.rows.map((r) => String(r.id)));
    idSet.forEach((idStr) => {
      if (!validIds.has(idStr)) idSet.delete(idStr);
    });
    if (idSet.size === 0) dupModalState.selectedByKey.delete(k);
  });

  return groups;
}

function refreshDuplicatesModalIfOpen() {
  const overlay = document.getElementById("duplicates-modal-overlay");
  if (!overlay || !overlay.classList.contains("show")) return;
  renderCrossOfficeDuplicatesModal(false, true);
}

function onDuplicateResolutionsUpdated() {
  updateDirectoryDuplicatesBadge(true);
}

function updateDirectoryDuplicatesBadge(force = false) {
  const pill = document.getElementById("dir-duplicates-count-pill");
  const btn = document.getElementById("dir-duplicates-btn");
  if (!pill || !btn) return;

  const sig = computeCrossOfficeDuplicateSignature();
  const needsRebuild =
    force || !dupModalState.hasBuiltOnce || sig !== dupModalState.lastDataSig;

  if (needsRebuild) {
    buildCrossOfficeDuplicateGroups();
  }

  const unresolvedCount = dupModalState.unresolvedCount;
  pill.textContent = String(unresolvedCount);
  btn.classList.toggle("has-duplicates", unresolvedCount > 0);
  if (needsRebuild) {
    refreshDuplicatesModalIfOpen();
  }
}

let dupOfficePanelOpen = false;

function getDuplicatesOfficeCountsMap() {
  const officeCounts = new Map();
  dupModalState.allGroups.forEach((g) => {
    const seen = new Set();
    g.rows.forEach((r) => {
      const off = String(r.Office || "").trim();
      if (!off || seen.has(off.toLowerCase())) return;
      seen.add(off.toLowerCase());
      officeCounts.set(off, (officeCounts.get(off) || 0) + 1);
    });
  });
  return officeCounts;
}

function renderDuplicatesOfficeList() {
  const listEl = document.getElementById("dup-office-list");
  if (!listEl) return;

  const rawQ = (
    document.getElementById("dup-office-filter")?.value || ""
  ).trim();
  const officeCounts = getDuplicatesOfficeCountsMap();
  const activeLower = dupModalState.officeFilter.toLowerCase();

  let matched = Array.from(officeCounts.entries()).map(([off, cnt]) => {
    const pin =
      typeof getDeliveryOfficeByName === "function"
        ? String(getDeliveryOfficeByName(off)?.pin || "")
        : "";
    return {
      off,
      cnt,
      pin,
      rank: rawQ ? rankOfficeDropdownMatch(off, pin, rawQ) : 0,
    };
  });

  if (rawQ) {
    matched = matched
      .filter((x) => x.rank >= 0)
      .sort((a, b) => a.rank - b.rank || a.off.localeCompare(b.off));
  } else {
    matched.sort((a, b) => a.off.localeCompare(b.off));
  }

  if (matched.length === 0) {
    listEl.innerHTML = `<div style="text-align: center; padding: 12px 8px; font-size: 12.5px; color: var(--text-light);">No matching offices found.</div>`;
    return;
  }

  const allBtnHtml = !rawQ
    ? `<button
         type="button"
         class="dup-office-option ${!activeLower ? "is-selected" : ""}"
         onclick="selectDuplicatesOffice('')"
       >
         <span class="dup-office-option-name">🌐 All Offices</span>
         <span class="dup-office-option-count">${officeCounts.size}</span>
       </button>`
    : "";

  const itemsHtml = matched
    .map(({ off, cnt, pin }, idx) => {
      const isSel = Boolean(
        off.toLowerCase() === activeLower || (rawQ && idx === 0)
      );
      return `
        <button
          type="button"
          class="dup-office-option ${isSel ? "is-selected" : ""}"
          onclick="selectDuplicatesOffice('${escapeForOnclick(off)}')"
        >
          <span class="dup-office-option-name">🏢 ${escapeHTML(off)}${
        pin ? ` • ${escapeHTML(pin)}` : ""
      }</span>
          <span class="dup-office-option-count">${cnt}</span>
        </button>`;
    })
    .join("");

  listEl.innerHTML = allBtnHtml + itemsHtml;
  if (rawQ) listEl.scrollTop = 0;
}

function syncDuplicatesOfficeFilterUI() {
  const officeCounts = getDuplicatesOfficeCountsMap();
  const hasFilter = Boolean(dupModalState.officeFilter);

  if (
    hasFilter &&
    !Array.from(officeCounts.keys()).some(
      (off) => off.toLowerCase() === dupModalState.officeFilter.toLowerCase()
    )
  ) {
    dupModalState.officeFilter = "";
  }

  const activeFilter = dupModalState.officeFilter;
  const labelEl = document.getElementById("dup-office-picker-label");
  const pickerBtn = document.getElementById("dup-office-picker-btn");
  const triggerBtn = pickerBtn?.querySelector(".dup-office-picker-main");
  const clearBtn = document.getElementById("clear-dup-office-btn");
  const panelEl = document.getElementById("dup-office-panel");

  if (labelEl) {
    labelEl.textContent = activeFilter
      ? `Filtered: ${activeFilter}`
      : officeCounts.size > 0
      ? `All Offices (${officeCounts.size})`
      : "All Offices";
  }

  pickerBtn?.classList.toggle("has-filter", Boolean(activeFilter));
  pickerBtn?.classList.toggle("is-open", dupOfficePanelOpen);
  triggerBtn?.setAttribute(
    "aria-expanded",
    dupOfficePanelOpen ? "true" : "false"
  );
  clearBtn?.classList.toggle("hidden", !activeFilter);
  panelEl?.classList.toggle("hidden", !dupOfficePanelOpen);

  if (dupOfficePanelOpen) {
    renderDuplicatesOfficeList();
  }
}

function toggleDuplicatesOfficePanel(forceOpen = null) {
  const nextOpen =
    typeof forceOpen === "boolean" ? forceOpen : !dupOfficePanelOpen;
  dupOfficePanelOpen = nextOpen;

  const filterInput = document.getElementById("dup-office-filter");
  if (nextOpen && filterInput) {
    filterInput.value = "";
  }

  if (navigator.vibrate) navigator.vibrate(14);
  syncDuplicatesOfficeFilterUI();

  if (nextOpen && filterInput) {
    setTimeout(() => filterInput.focus(), 60);
  }
}

function handleDuplicatesOfficeInput() {
  renderDuplicatesOfficeList();
}

function selectDuplicatesOffice(officeName) {
  dupModalState.officeFilter = String(officeName || "").trim();
  dupModalState.visibleLimit = DUP_MODAL_PAGE_SIZE;
  dupOfficePanelOpen = false;

  const filterInput = document.getElementById("dup-office-filter");
  if (filterInput) {
    filterInput.value = "";
    window.syncInputClearButton?.(filterInput);
  }

  if (navigator.vibrate) navigator.vibrate(15);
  renderCrossOfficeDuplicatesModal(true, true);
}

function clearDuplicatesOfficeFilter() {
  dupModalState.officeFilter = "";
  dupModalState.visibleLimit = DUP_MODAL_PAGE_SIZE;
  const filterInput = document.getElementById("dup-office-filter");
  if (filterInput) {
    filterInput.value = "";
    window.syncInputClearButton?.(filterInput);
  }

  if (navigator.vibrate) navigator.vibrate(15);
  renderCrossOfficeDuplicatesModal(true, true);
}

function openCrossOfficeDuplicatesModal(preselectOffice = "") {
  closeAllDirectoryActionTrays();
  window.ensureModalMounted?.("duplicates-modal-overlay");

  dupModalState.reviewTab = "unresolved";
  dupModalState.typeFilter = "all";
  dupModalState.officeFilter = String(preselectOffice || "").trim();
  dupModalState.searchQuery = "";
  dupModalState.visibleLimit = DUP_MODAL_PAGE_SIZE;
  dupModalState.selectedByKey.clear();
  dupOfficePanelOpen = false;

  const searchInput = document.getElementById("dup-search-input");
  if (searchInput) searchInput.value = "";
  const officeInput = document.getElementById("dup-office-filter");
  if (officeInput) officeInput.value = "";
  document.getElementById("dup-guide-box")?.classList.add("hidden");
  document.getElementById("dup-guide-toggle-btn")?.classList.remove("active");

  if (
    !dupModalState.hasBuiltOnce ||
    computeCrossOfficeDuplicateSignature() !== dupModalState.lastDataSig
  ) {
    buildCrossOfficeDuplicateGroups();
  }
  renderCrossOfficeDuplicatesModal(true, true);

  if (
    typeof findOfficeCoord !== "function" &&
    typeof ensureFeatureScript === "function"
  ) {
    ensureFeatureScript("js/12-learn-quiz.js").then((ok) => {
      if (ok) {
        buildCrossOfficeDuplicateGroups();
        refreshDuplicatesModalIfOpen();
      }
    });
  }

  const overlay = document.getElementById("duplicates-modal-overlay");
  overlay?.classList.add("show");
  if (navigator.vibrate) navigator.vibrate(18);
}

function closeCrossOfficeDuplicatesModal() {
  dupOfficePanelOpen = false;
  document.getElementById("dup-office-panel")?.classList.add("hidden");
  document.getElementById("duplicates-modal-overlay")?.classList.remove("show");
  dupModalState.selectedByKey.clear();
}

function toggleDuplicatesGuide() {
  const box = document.getElementById("dup-guide-box");
  const btn = document.getElementById("dup-guide-toggle-btn");
  if (!box) return;
  const isNowOpen = !box.classList.toggle("hidden");
  btn?.classList.toggle("active", isNowOpen);
  if (navigator.vibrate) navigator.vibrate(15);
}

function setDuplicatesReviewTab(tab) {
  dupModalState.reviewTab = tab === "reviewed" ? "reviewed" : "unresolved";
  dupModalState.visibleLimit = DUP_MODAL_PAGE_SIZE;
  if (navigator.vibrate) navigator.vibrate(15);
  renderCrossOfficeDuplicatesModal(true);
}

function setDuplicatesTypeFilter(filter) {
  const allowed = ["all", "exact", "phonetic", "unverified", "office"];
  dupModalState.typeFilter = allowed.includes(filter) ? filter : "all";
  dupModalState.visibleLimit = DUP_MODAL_PAGE_SIZE;
  if (navigator.vibrate) navigator.vibrate(15);
  renderCrossOfficeDuplicatesModal(true);
}

function handleDuplicatesSearchInput() {
  clearTimeout(dupModalState.searchTimer);
  dupModalState.searchTimer = setTimeout(() => {
    dupModalState.searchQuery = (
      document.getElementById("dup-search-input")?.value || ""
    )
      .trim()
      .toLowerCase();
    dupModalState.visibleLimit = DUP_MODAL_PAGE_SIZE;
    renderCrossOfficeDuplicatesModal(true);
  }, 160);
}

function resetDuplicatesModalFilters() {
  dupModalState.typeFilter = "all";
  dupModalState.officeFilter = "";
  dupModalState.searchQuery = "";
  dupModalState.visibleLimit = DUP_MODAL_PAGE_SIZE;
  dupOfficePanelOpen = false;
  const searchEl = document.getElementById("dup-search-input");
  const officeEl = document.getElementById("dup-office-filter");
  if (searchEl) {
    searchEl.value = "";
    window.syncInputClearButton?.(searchEl);
  }
  if (officeEl) {
    officeEl.value = "";
    window.syncInputClearButton?.(officeEl);
  }
  renderCrossOfficeDuplicatesModal(true, true);
}

function loadMoreDuplicateGroups() {
  dupModalState.visibleLimit += DUP_MODAL_PAGE_SIZE;
  renderCrossOfficeDuplicatesModal(false);
}

function toggleDuplicateRowSelection(matchKey, idStr) {
  const key = String(matchKey || "");
  const id = String(idStr || "");
  if (!key || !id) return;

  if (typeof isBasePackRecord === "function" && isBasePackRecord(id)) {
    showToast(
      "ℹ️ Base-pack rows can't be deleted directly — verify or edit them instead.",
      "info"
    );
    return;
  }

  let set = dupModalState.selectedByKey.get(key);
  if (!set) {
    set = new Set();
    dupModalState.selectedByKey.set(key, set);
  }

  if (set.has(id)) set.delete(id);
  else set.add(id);

  if (set.size === 0) dupModalState.selectedByKey.delete(key);
  if (navigator.vibrate) navigator.vibrate(15);
  renderCrossOfficeDuplicatesModal(false);
}

function buildDuplicateGroupCardHTML(group) {
  const canAdminResolve = Boolean(
    isCurrentUserAdmin || isCurrentUserSuperadmin
  );
  const safeKeyJs = escapeForOnclick(group.matchKey);
  const selectedSet = dupModalState.selectedByKey.get(group.matchKey);
  const selectedCount = selectedSet ? selectedSet.size : 0;

  // Distance badge
  let distBadgeHtml = "";
  if (typeof group.minKm === "number") {
    const minRounded = Math.max(1, Math.round(group.minKm));
    const maxRounded =
      typeof group.maxKm === "number" ? Math.round(group.maxKm) : minRounded;
    const rangeTxt =
      group.officeCount > 2 && maxRounded - minRounded >= 10
        ? `~${minRounded}–${maxRounded} km`
        : `~${minRounded} km`;

    if (group.minKm <= 18) {
      distBadgeHtml = `<span class="dup-pill is-near" title="Adjacent offices — high chance of beat mis-mapping">📍 ${rangeTxt} (Nearby)</span>`;
    } else if (group.minKm >= 35) {
      distBadgeHtml = `<span class="dup-pill is-far" title="Far apart — likely distinct same-name villages">🗺️ ${rangeTxt} (Far)</span>`;
    } else {
      distBadgeHtml = `<span class="dup-pill is-neutral">📍 ${rangeTxt} apart</span>`;
    }
  }

  const matchBadgeHtml =
    group.matchType === "exact"
      ? `<span class="dup-pill is-exact">🎯 Exact</span>`
      : `<span class="dup-pill is-phonetic">🔤 Similar</span>`;

  const officeCountBadge = `<span class="dup-pill is-neutral">🏢 ${group.officeCount} Offices</span>`;

  const extraStateBadge = group.isReopened
    ? `<span class="dup-pill is-reopened">🔄 Re-opened (+${group.newOfficeCount} new)</span>`
    : group.isReviewed
    ? `<span class="dup-pill is-reviewed">${
        group.resolution?.status === "NOT_DUPLICATE"
          ? "🙈 Not Duplicate"
          : "✅ All Valid"
      }</span>`
    : group.isMixedRisk
    ? `<span class="dup-pill is-phonetic">⚠️ Mixed Verified/Unverified</span>`
    : "";

  const rowsHtml = group.rows
    .map((r) => {
      const idStr = String(r.id);
      const safeIdJs = escapeForOnclick(idStr);
      const isSelected = Boolean(selectedSet && selectedSet.has(idStr));
      const isAutoTop = r._officeType === "HO" || r._officeType === "SO";

      const rowTags = [];
      if (r._isNewSinceReview) {
        rowTags.push(`<span class="dup-row-tag is-new">NEW</span>`);
      }
      if (r._officeType) {
        rowTags.push(
          `<span class="dup-row-tag is-bo">📮 ${escapeHTML(
            r._officeType
          )}</span>`
        );
      }
      if (r._isPriority) {
        rowTags.push(`<span class="dup-row-tag is-prio">⚡ Priority</span>`);
      }
      if (r._isUnverified) {
        rowTags.push(
          `<span class="dup-row-tag is-unverified">⚠️ Unverified</span>`
        );
      }

      const verifiedSeal = !r._isUnverified
        ? getVerifiedBadgeHTML(true, r)
        : "";

      const verifyBtn = r._isUnverified
        ? `<button type="button" class="dup-mini-btn is-verify" onclick="event.stopPropagation(); verifyDuplicateRow('${safeIdJs}')" title="Verify this address">✓</button>`
        : "";

      const prioBtn = !isAutoTop
        ? `<button type="button" class="dup-mini-btn ${
            r._isPriority ? "is-prio-active" : ""
          }" onclick="event.stopPropagation(); toggleDuplicateRowPriority('${safeIdJs}', this)" title="${
            r._isPriority ? "Remove Priority" : "Mark as Priority tie-breaker"
          }">⚡</button>`
        : "";

      return `
        <div class="dup-row-item ${r._isUnverified ? "is-unverified" : ""} ${
        isSelected ? "is-selected" : ""
      }">
          <button
            type="button"
            class="dup-row-select-btn"
            onclick="toggleDuplicateRowSelection('${safeKeyJs}', '${safeIdJs}')"
            title="Select for deletion"
            aria-label="Select ${escapeHTML(r.Address)} in ${escapeHTML(
        r.Office
      )} for deletion"
            aria-pressed="${isSelected ? "true" : "false"}"
          >✓</button>

          <div
            class="dup-row-main"
            onclick="toggleDuplicateRowSelection('${safeKeyJs}', '${safeIdJs}')"
          >
            <div class="dup-row-addr">${escapeHTML(
              r.Address
            )}${verifiedSeal}</div>
            <div class="dup-row-meta">
              <span>🏢 ${escapeHTML(r.Office)}</span>
              <span>•</span>
              <span>📍 ${escapeHTML(r.Pin || "N/A")}</span>
              ${rowTags.join("")}
            </div>
          </div>

          <div class="dup-row-actions">
            ${verifyBtn}
            ${prioBtn}
            <button
              type="button"
              class="dup-mini-btn"
              onclick="event.stopPropagation(); openDuplicateRowEdit('${safeIdJs}')"
              title="Edit, move office, or disambiguate name"
            >✏️</button>
            <button
              type="button"
              class="dup-mini-btn"
              onclick="event.stopPropagation(); viewHistory('${safeIdJs}')"
              title="View record history & upload batch"
            >🕒</button>
          </div>
        </div>`;
    })
    .join("");

  let reviewedMetaHtml = "";
  if (group.isReviewed && group.resolution) {
    const dt = group.resolution.reviewed_at
      ? new Date(group.resolution.reviewed_at).toLocaleDateString("en-IN", {
          day: "numeric",
          month: "short",
          year: "numeric",
        })
      : "";
    const statusDesc =
      group.resolution.status === "NOT_DUPLICATE"
        ? "Marked Not a Duplicate"
        : "Confirmed All Valid Homonyms";
    reviewedMetaHtml = `
      <div class="dup-reviewed-meta">
        ✅ <b>${statusDesc}</b>${dt ? ` • ${escapeHTML(dt)}` : ""}${
      group.resolution.note
        ? `<br/>📝 ${escapeHTML(group.resolution.note)}`
        : ""
    }
      </div>`;
  }

  const footerBtns = [];
  if (selectedCount > 0) {
    const delVerb = isCurrentUserAdmin ? "Delete" : "Request Delete";
    footerBtns.push(
      `<button type="button" class="dm-btn dm-btn-danger dm-btn-sm" onclick="confirmDeleteDuplicateRows('${safeKeyJs}')">🗑️ ${delVerb} (${selectedCount})</button>`
    );
  }

  let hasUndoDrawer = false;
  let undoDrawerHtml = "";

  if (canAdminResolve) {
    if (!group.isReviewed) {
      const validLabel =
        group.unverifiedCount > 0
          ? `✅ All Valid (+Verify ${group.unverifiedCount})`
          : "✅ All Valid";
      footerBtns.push(
        `<button type="button" class="dm-btn dm-btn-success-soft dm-btn-sm" onclick="confirmResolveDuplicateGroup('${safeKeyJs}', 'VALID_HOMONYM')">${validLabel}</button>`
      );
      if (group.matchType === "phonetic") {
        footerBtns.push(
          `<button type="button" class="dm-btn dm-btn-secondary dm-btn-sm" onclick="confirmResolveDuplicateGroup('${safeKeyJs}', 'NOT_DUPLICATE')">🙈 Not Duplicate</button>`
        );
      }
    } else {
      hasUndoDrawer = true;
      undoDrawerHtml = `
        <div class="dm-card-admin-drawer">
          <button type="button" class="dm-btn dm-btn-secondary dm-btn-sm" onclick="confirmUnresolveDuplicateGroup('${safeKeyJs}')">↩️ Undo Review</button>
        </div>`;
    }
  } else if (selectedCount === 0 && !group.isReviewed) {
    footerBtns.push(
      `<span style="font-size: 11.5px; color: var(--text-light);">Tap rows to request deletion, or ask an Admin to mark All Valid.</span>`
    );
  }

  const cardToneCls = [
    group.isReopened
      ? "is-reopened"
      : group.isReviewed
      ? "is-reviewed"
      : group.isMixedRisk
      ? "is-high-risk"
      : "",
    hasUndoDrawer ? "dm-has-admin-actions" : "",
  ]
    .filter(Boolean)
    .join(" ");

  return `
    <div class="dup-group-card ${cardToneCls}" data-dup-key="${escapeHTML(
    group.matchKey
  )}"${hasUndoDrawer ? ` onclick="toggleCardAdminActions(this, event)"` : ""}>
      <div class="dup-group-head">
        <div class="dup-group-title-row">
          <div class="dup-group-title">${escapeHTML(group.displayTitle)}</div>
        </div>
        <div class="dup-group-badges">
          ${matchBadgeHtml}
          ${officeCountBadge}
          ${distBadgeHtml}
          ${extraStateBadge}
        </div>
      </div>

      <div class="dup-rows-list">${rowsHtml}</div>
      ${reviewedMetaHtml}
      ${
        footerBtns.length > 0
          ? `<div class="dup-group-footer">${footerBtns.join("")}</div>`
          : ""
      }
      ${undoDrawerHtml}
    </div>`;
}

function renderCrossOfficeDuplicatesModal(
  resetScroll = false,
  syncOfficeInput = true
) {
  const listEl = document.getElementById("dup-groups-list");
  if (!listEl) return;
  if (syncOfficeInput) syncDuplicatesOfficeFilterUI();

  const allGroups = dupModalState.allGroups;
  const unresolvedAll = allGroups.filter((g) => !g.isReviewed);
  const reviewedAll = allGroups.filter((g) => g.isReviewed);

  // Sync top subtitle & segmented tabs
  const subEl = document.getElementById("dup-modal-subtitle");
  if (subEl) {
    const exactCnt = unresolvedAll.filter(
      (g) => g.matchType === "exact"
    ).length;
    const simCnt = unresolvedAll.length - exactCnt;
    subEl.textContent =
      unresolvedAll.length === 0
        ? `🎉 All ${allGroups.length} cross-office groups reviewed`
        : `${unresolvedAll.length} unresolved (${exactCnt} exact, ${simCnt} similar)`;
  }

  const setTxt = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.textContent = String(val);
  };
  setTxt("dup-tab-unresolved-count", unresolvedAll.length);
  setTxt("dup-tab-reviewed-count", reviewedAll.length);

  const isRevTab = dupModalState.reviewTab === "reviewed";
  document
    .getElementById("dup-status-tabs")
    ?.classList.toggle("is-reviewed", isRevTab);
  document
    .getElementById("dup-tab-unresolved")
    ?.classList.toggle("active", !isRevTab);
  document
    .getElementById("dup-tab-reviewed")
    ?.classList.toggle("active", isRevTab);

  // Filter by review tab, office dropdown, and search input
  const tabPool = isRevTab ? reviewedAll : unresolvedAll;
  const offFilterLower = dupModalState.officeFilter.toLowerCase();
  const q = dupModalState.searchQuery;
  const qPhon = q.length >= 2 ? postalPhoneticKey(q) : "";

  const baseMatched = tabPool.filter((g) => {
    if (offFilterLower && !g.officeNamesLower.includes(offFilterLower)) {
      return false;
    }
    if (!q) return true;
    if (g.displayTitle.toLowerCase().includes(q)) return true;
    if (qPhon && g.matchKey.includes(qPhon)) return true;
    return g.rows.some(
      (r) =>
        String(r.Address || "")
          .toLowerCase()
          .includes(q) ||
        String(r.Office || "")
          .toLowerCase()
          .includes(q) ||
        String(r.Pin || "").includes(q)
    );
  });

  // Update chip counts for current tab + search/office scope
  let exactCount = 0;
  let phoneticCount = 0;
  let unverifiedCount = 0;
  let boCount = 0;
  for (let i = 0; i < baseMatched.length; i++) {
    const g = baseMatched[i];
    if (g.matchType === "exact") exactCount++;
    else phoneticCount++;
    if (g.hasUnverified) unverifiedCount++;
    if (g.hasBO) boCount++;
  }

  setTxt("dup-count-all", baseMatched.length);
  setTxt("dup-count-exact", exactCount);
  setTxt("dup-count-phonetic", phoneticCount);
  setTxt("dup-count-unverified", unverifiedCount);
  setTxt("dup-count-office", boCount);

  const fType = dupModalState.typeFilter;
  ["all", "exact", "phonetic", "unverified", "office"].forEach((k) => {
    document
      .getElementById(`dup-chip-${k}`)
      ?.classList.toggle("active", fType === k);
  });

  // Apply type filter chip
  const filtered = baseMatched.filter((g) => {
    if (fType === "exact") return g.matchType === "exact";
    if (fType === "phonetic") return g.matchType === "phonetic";
    if (fType === "unverified") return g.hasUnverified;
    if (fType === "office") return g.hasBO;
    return true;
  });

  // Sort: Unresolved prioritizes Re-opened -> Mixed Risk -> Unverified -> Exact -> Nearby
  if (isRevTab) {
    filtered.sort((a, b) => {
      const ta = a.resolution?.reviewed_at
        ? Date.parse(a.resolution.reviewed_at)
        : 0;
      const tb = b.resolution?.reviewed_at
        ? Date.parse(b.resolution.reviewed_at)
        : 0;
      return tb - ta || a.displayTitle.localeCompare(b.displayTitle);
    });
  } else {
    filtered.sort(
      (a, b) =>
        Number(b.isReopened) - Number(a.isReopened) ||
        Number(b.isMixedRisk) - Number(a.isMixedRisk) ||
        Number(b.hasUnverified) - Number(a.hasUnverified) ||
        Number(b.matchType === "exact") - Number(a.matchType === "exact") ||
        (a.minKm ?? 9999) - (b.minKm ?? 9999) ||
        b.rows.length - a.rows.length ||
        a.displayTitle.localeCompare(b.displayTitle)
    );
  }

  const prevScroll = listEl.scrollTop;

  if (filtered.length === 0) {
    const hasFilter = Boolean(fType !== "all" || offFilterLower || q);
    const emptyMsg = hasFilter
      ? "No duplicate groups match your current filters."
      : isRevTab
      ? "No reviewed duplicate groups yet."
      : "🎉 No unresolved cross-office duplicates found!";
    listEl.innerHTML = `
      <div class="list-empty" style="margin: 0; padding: 28px 14px; gap: 10px;">
        <span>${emptyMsg}</span>
        ${
          hasFilter
            ? `<button type="button" class="dm-btn dm-btn-secondary dm-btn-sm" onclick="resetDuplicatesModalFilters()">Reset Filters</button>`
            : ""
        }
      </div>`;
    return;
  }

  const slice = filtered.slice(0, dupModalState.visibleLimit);
  const remaining = filtered.length - slice.length;

  let html = slice.map(buildDuplicateGroupCardHTML).join("");
  if (remaining > 0) {
    html += `
      <div class="dup-load-more-wrap">
        <button type="button" class="dm-btn dm-btn-secondary dm-btn-sm" onclick="loadMoreDuplicateGroups()">
          Load More (${remaining} remaining)
        </button>
      </div>`;
  }

  listEl.innerHTML = html;
  listEl.scrollTop = resetScroll ? 0 : prevScroll;
}

// --- DUPLICATES MODAL ROW ACTIONS (EDIT, VERIFY, PRIORITY, DELETE) ---
function verifyDuplicateRow(idStr) {
  verifySingleRecord(idStr);
}

function toggleDuplicateRowPriority(idStr) {
  toggleRecordPriority(idStr, null);
}

function openDuplicateRowEdit(idStr) {
  const rec = (cachedPostOffices || []).find(
    (r) => String(r.id) === String(idStr)
  );
  if (!rec) {
    return showToast("⚠️ Record not found in local cache.", "warning");
  }
  updateRecord(rec.id, rec.Address, rec.Office, rec.Pin || "");
}

function confirmDeleteDuplicateRows(matchKey) {
  const group = dupModalState.groupByKeyMap.get(String(matchKey));
  const selectedSet = dupModalState.selectedByKey.get(String(matchKey));
  if (!group || !selectedSet || selectedSet.size === 0) return;

  if (!navigator.onLine) {
    showOfflineToast("Connect to internet to save changes.", true);
    return;
  }

  const selectedRows = group.rows.filter((r) => selectedSet.has(String(r.id)));
  if (selectedRows.length === 0) return;

  let boCount = 0;
  let prioCount = 0;
  let verifiedCount = 0;
  selectedRows.forEach((r) => {
    if (r._officeType) boCount++;
    else if (r._isPriority) prioCount++;
    else if (!r._isUnverified) verifiedCount++;
  });

  const warnParts = [];
  if (boCount > 0) warnParts.push(`${boCount} Office/BO`);
  if (prioCount > 0) warnParts.push(`${prioCount} Priority`);
  if (verifiedCount > 0) warnParts.push(`${verifiedCount} Verified`);

  const remainingRows = group.rows.length - selectedRows.length;
  const chipsHtml = selectedRows
    .map(
      (r) =>
        `<span class="confirm-chip is-dup">🗑️ ${escapeHTML(
          r.Address
        )} (${escapeHTML(r.Office)})</span>`
    )
    .join("");

  const safetyCallout =
    warnParts.length > 0
      ? `<div class="confirm-callout is-warning">⚠️ Selection includes <b>${escapeHTML(
          warnParts.join(", ")
        )}</b>. Double-check before removing.</div>`
      : "";

  const outcomeCallout =
    remainingRows === 0
      ? `<div class="confirm-callout is-warning">⚠️ This deletes <b>all ${
          selectedRows.length
        } entries</b> of "${escapeHTML(
          group.displayTitle
        )}" across every office.</div>`
      : `<div class="confirm-callout is-info">ℹ️ ${remainingRows} ${
          remainingRows === 1 ? "office entry" : "office entries"
        } will remain after this action.</div>`;

  const bodyHtml = `
    <div class="confirm-hero-box">
      <div class="confirm-hero-office">👯 ${escapeHTML(
        group.displayTitle
      )}</div>
      <div class="confirm-hero-meta">
        <span>Removing ${selectedRows.length} of ${
    group.rows.length
  } entries</span>
      </div>
    </div>
    ${safetyCallout}
    ${outcomeCallout}
    <div class="confirm-chips-section">
      <span class="confirm-chips-label">Selected for Deletion</span>
      <div class="confirm-chips-wrap">${chipsHtml}</div>
    </div>
    ${buildUploadDestinationHTML(false)}
  `;

  const count = selectedRows.length;
  const title = isCurrentUserAdmin
    ? `Delete ${count} Duplicate ${count === 1 ? "Entry" : "Entries"}?`
    : `Request Deletion of ${count} ${count === 1 ? "Entry" : "Entries"}?`;
  const btnText = isCurrentUserAdmin ? "Delete Instantly" : "Submit Requests";

  showCustomConfirm(
    title,
    "Confirm the wrong office mappings you want to remove.",
    btnText,
    () => {
      executeDeleteDuplicateRows(
        group.matchKey,
        selectedRows.map((r) => r.id)
      );
    },
    { tone: "danger", bodyHtml }
  );
}

async function executeDeleteDuplicateRows(matchKey, idsToDelete) {
  if (!idsToDelete || idsToDelete.length === 0) return;
  if (!(await ensureOnline("Connect to internet to save changes."))) return;

  const {
    data: { session },
  } = await supabaseClient.auth.getSession();

  if (!session || !session.user) {
    closeCrossOfficeDuplicatesModal();
    checkUserSession();
    return alert("Your session has expired. Please sign in again.");
  }

  const payloads = idsToDelete.map((id) => ({
    post_office_id: id,
    action_type: "DELETE",
    proposed_data: {},
    requested_by: session.user.id,
  }));

  try {
    if (isCurrentUserAdmin) {
      const { error } = await supabaseClient.rpc("admin_direct_submit", {
        request_payloads: payloads,
      });
      if (error) throw error;

      dupModalState.selectedByKey.delete(String(matchKey));
      idsToDelete.forEach((id) => removeLocalPostOffice(id));
      invalidateApprovalsCache();
      updateDirectoryDuplicatesBadge();

      showToast(
        `🗑️ Deleted ${idsToDelete.length} wrong ${
          idsToDelete.length === 1 ? "mapping" : "mappings"
        }!`,
        "success"
      );
    } else {
      const { error } = await supabaseClient
        .from("edit_requests")
        .insert(payloads);
      if (error) throw error;

      dupModalState.selectedByKey.delete(String(matchKey));
      invalidateApprovalsCache();
      renderCrossOfficeDuplicatesModal(false);

      showToast(
        `📝 ${idsToDelete.length} deletion ${
          idsToDelete.length === 1 ? "request" : "requests"
        } submitted for approval!`,
        "success"
      );
    }
  } catch (err) {
    alert("Error deleting duplicate entries: " + err.message);
  }
}

// --- ADMIN DUPLICATE GROUP RESOLVE & UNDO ---
function confirmResolveDuplicateGroup(matchKey, status) {
  if (!isCurrentUserAdmin && !isCurrentUserSuperadmin) {
    return showToast("🚫 Only Admins can mark groups as reviewed.", "warning");
  }

  const group = dupModalState.groupByKeyMap.get(String(matchKey));
  if (!group) return;

  if (!navigator.onLine) {
    showOfflineToast("Connect to internet to save review.", true);
    return;
  }

  const isHomonym = status === "VALID_HOMONYM";
  const chipsHtml = group.rows
    .map(
      (r) =>
        `<span class="confirm-chip ${
          r._officeType ? "is-office" : ""
        }">🏢 ${escapeHTML(r.Office)} — ${escapeHTML(r.Address)}</span>`
    )
    .join("");

  const autoVerifyCallout =
    isHomonym && group.unverifiedCount > 0
      ? `<div class="confirm-callout is-success">✅ <strong>Auto-Verify:</strong> ${
          group.unverifiedCount
        } unverified ${
          group.unverifiedCount === 1 ? "address" : "addresses"
        } in this group will also be marked <b>Verified</b> immediately.</div>`
      : "";

  const selfHealCallout = `<div class="confirm-callout is-info">🛡️ If this name is later added to any <b>new</b> office, this group will automatically re-open for review.</div>`;

  const bodyHtml = `
    <div class="confirm-hero-box">
      <div class="confirm-hero-office">${isHomonym ? "✅" : "🙈"} ${escapeHTML(
    group.displayTitle
  )}</div>
      <div class="confirm-hero-meta">
        <span>${group.officeCount} Offices</span>
        ${
          typeof group.minKm === "number"
            ? `<span>•</span><span>~${Math.max(
                1,
                Math.round(group.minKm)
              )} km min spread</span>`
            : ""
        }
      </div>
    </div>
    ${autoVerifyCallout}
    ${selfHealCallout}
    <div class="confirm-chips-section">
      <span class="confirm-chips-label">Offices in This Group</span>
      <div class="confirm-chips-wrap">${chipsHtml}</div>
    </div>
    <div class="input-group" style="margin-bottom: 0;">
      <label for="dup-resolve-note-input" style="font-size: 11.5px; margin-bottom: 5px;">Admin Note (Optional)</label>
      <input
        type="text"
        id="dup-resolve-note-input"
        maxlength="200"
        placeholder="${
          isHomonym
            ? "e.g. Verified separate Gram Panchayats"
            : "e.g. Distinct village names"
        }"
        autocomplete="off"
        style="padding: 10px 12px; font-size: 13px;"
      />
    </div>
  `;

  let noteDraft = "";
  const title = isHomonym
    ? "Mark All Valid Homonyms?"
    : "Mark as Not a Duplicate?";
  const message = isHomonym
    ? "Confirm that all listed offices legitimately serve a village/locality by this name."
    : "Confirm these similar-sounding names are completely different places.";
  const btnText = isHomonym
    ? group.unverifiedCount > 0
      ? `Mark Valid & Verify (${group.unverifiedCount})`
      : "Confirm All Valid"
    : "Mark Not Duplicate";

  showCustomConfirm(
    title,
    message,
    btnText,
    () => {
      executeResolveDuplicateGroup(group.matchKey, status, noteDraft);
    },
    {
      tone: isHomonym ? "verify" : "primary",
      bodyHtml,
      onReady: ({ bodyEl }) => {
        const noteInput = bodyEl?.querySelector("#dup-resolve-note-input");
        if (noteInput) {
          noteInput.addEventListener("input", () => {
            noteDraft = noteInput.value.trim();
          });
        }
      },
    }
  );
}

async function executeResolveDuplicateGroup(matchKey, status, note = "") {
  if (!isCurrentUserAdmin && !isCurrentUserSuperadmin) return;
  if (!(await ensureOnline("Connect to internet to save review."))) return;

  const group = dupModalState.groupByKeyMap.get(String(matchKey));
  if (!group) return;

  try {
    // Ensure any base-pack Delivery Offices in this group are provisioned before resolving
    const resolvedOfficeIdSet = new Set(
      (group.officeIds || []).map((id) => Number(id)).filter((id) => id > 0)
    );
    const seenOffNames = new Set();
    for (let i = 0; i < group.rows.length; i++) {
      const r = group.rows[i];
      const offKey = String(r.Office || "")
        .trim()
        .toLowerCase();
      if (!offKey || seenOffNames.has(offKey)) continue;
      seenOffNames.add(offKey);
      const offRec =
        getDeliveryOfficeById(r.office_id) || getDeliveryOfficeByName(r.Office);
      if (
        offRec &&
        typeof isBasePackDeliveryOffice === "function" &&
        isBasePackDeliveryOffice(offRec) &&
        typeof ensureDeliveryOfficeProvisioned === "function"
      ) {
        const liveOff = await ensureDeliveryOfficeProvisioned(offRec);
        if (liveOff?.id > 0) resolvedOfficeIdSet.add(Number(liveOff.id));
      } else if (offRec?.id > 0) {
        resolvedOfficeIdSet.add(Number(offRec.id));
      }
    }

    // If marking All Valid, promote any unverified base-pack rows in this group as Verified
    if (
      status === "VALID_HOMONYM" &&
      typeof isBasePackRecord === "function" &&
      typeof promoteBasePackPostOffice === "function"
    ) {
      for (let i = 0; i < group.rows.length; i++) {
        const r = group.rows[i];
        if (r._isUnverified && isBasePackRecord(r)) {
          await promoteBasePackPostOffice(r, 0);
        }
      }
    }

    const finalOfficeIds = Array.from(resolvedOfficeIdSet).sort(
      (a, b) => a - b
    );
    const { data, error } = await supabaseClient.rpc(
      "resolve_cross_office_duplicate",
      {
        p_match_key: group.matchKey,
        p_match_type: group.matchType,
        p_status: status,
        p_office_ids: finalOfficeIds,
        p_note: note || null,
      }
    );
    if (error) throw error;

    if (
      data?.resolution &&
      typeof upsertLocalDuplicateResolution === "function"
    ) {
      upsertLocalDuplicateResolution(data.resolution, false);
    }

    const verifiedIds = Array.isArray(data?.verified_ids)
      ? data.verified_ids.map(String)
      : [];
    if (verifiedIds.length > 0) {
      const verifiedSet = new Set(verifiedIds);
      cachedPostOffices.forEach((row) => {
        if (verifiedSet.has(String(row.id)) && Number(row.priority) === -1) {
          row.priority = 0;
          updateSearchIndexRow(row);
          localStorage.removeItem("dakmitra_history_" + row.id);
        }
      });
      persistPostOfficeCache();
      refreshSearchInPlace();
      refreshDirectoryInPlace();
      if (typeof onLearnDatabaseUpdated === "function") {
        onLearnDatabaseUpdated();
      }
    }

    dupModalState.selectedByKey.delete(group.matchKey);
    updateDirectoryDuplicatesBadge();
    if (typeof invalidateContributionsCache === "function") {
      invalidateContributionsCache();
    }
    window.scheduleContribMilestoneCheck?.(350);

    if (status === "VALID_HOMONYM") {
      const vCnt = Number(data?.verified_count || 0);
      showToast(
        vCnt > 0
          ? `✅ Marked All Valid & verified ${vCnt} ${
              vCnt === 1 ? "address" : "addresses"
            }!`
          : "✅ Group confirmed as All Valid!",
        "success"
      );
    } else {
      showToast("🙈 Marked as Not a Duplicate.", "info");
    }
  } catch (err) {
    alert("Failed to save review: " + err.message);
  }
}

function confirmUnresolveDuplicateGroup(matchKey) {
  if (!isCurrentUserAdmin && !isCurrentUserSuperadmin) {
    return showToast("🚫 Only Admins can undo reviews.", "warning");
  }

  const group = dupModalState.groupByKeyMap.get(String(matchKey));
  if (!group) return;

  showCustomConfirm(
    "Undo Duplicate Review?",
    `Move "${group.displayTitle}" back to the Unresolved list? (Already-verified addresses will remain verified.)`,
    "Undo Review",
    () => executeUnresolveDuplicateGroup(group.matchKey),
    { tone: "primary" }
  );
}

async function executeUnresolveDuplicateGroup(matchKey) {
  if (!isCurrentUserAdmin && !isCurrentUserSuperadmin) return;
  if (!(await ensureOnline("Connect to internet to undo review."))) return;

  try {
    const { error } = await supabaseClient.rpc(
      "unresolve_cross_office_duplicate",
      { p_match_key: String(matchKey) }
    );
    if (error) throw error;

    if (typeof removeLocalDuplicateResolution === "function") {
      removeLocalDuplicateResolution(matchKey);
    }
    updateDirectoryDuplicatesBadge();
    if (typeof invalidateContributionsCache === "function") {
      invalidateContributionsCache();
    }
    showToast("↩️ Review undone — moved back to Unresolved.", "info");
  } catch (err) {
    alert("Failed to undo review: " + err.message);
  }
}

// =========================================================
// OFFICE ADMIN ACTIVITY MODAL (MY OFFICE BELL)
// =========================================================
const officeActivityModalState = {
  activeTab: "pending",
  officeId: null,
  officeName: "",
  seenAtBeforeOpen: "",
  pending: [],
  changes: [],
  loaded: false,
};

function closeOfficeActivityModal() {
  document
    .getElementById("office-activity-modal-overlay")
    ?.classList.remove("show");
}

function switchOfficeActivityTab(tab) {
  const next = tab === "changes" ? "changes" : "pending";
  officeActivityModalState.activeTab = next;

  const isChanges = next === "changes";
  document
    .getElementById("oa-segmented-tabs")
    ?.classList.toggle("is-signup", isChanges);

  const pBtn = document.getElementById("oa-tab-pending");
  const cBtn = document.getElementById("oa-tab-changes");
  pBtn?.classList.toggle("active", !isChanges);
  pBtn?.setAttribute("aria-selected", !isChanges ? "true" : "false");
  cBtn?.classList.toggle("active", isChanges);
  cBtn?.setAttribute("aria-selected", isChanges ? "true" : "false");

  renderOfficeActivityBody();
  const bodyEl = document.getElementById("oa-modal-body");
  if (bodyEl) bodyEl.scrollTop = 0;
}

function openMyOfficeApprovalsFromModal() {
  closeOfficeActivityModal();
  const runOpen = () => {
    const myOffName =
      typeof getMyApprovalsOfficeName === "function"
        ? getMyApprovalsOfficeName()
        : officeActivityModalState.officeName;
    if (typeof resetApprovalsFiltersStateOnly === "function") {
      resetApprovalsFiltersStateOnly();
    }
    if (myOffName && typeof selectApprovalsOffice === "function") {
      selectApprovalsOffice(myOffName);
    } else if (typeof switchApprovalTab === "function") {
      switchApprovalTab("pending", true);
    }
  };

  if (typeof switchApprovalTab === "function") {
    switchDashboardView("approvals");
    runOpen();
  } else if (typeof ensureFeatureScript === "function") {
    ensureFeatureScript("js/09-approvals-favs.js").then((ok) => {
      if (ok) {
        switchDashboardView("approvals");
        runOpen();
      }
    });
  }
}

function openOfficeChangeHistory(postOfficeId) {
  if (!postOfficeId) return;
  closeOfficeActivityModal();
  if (typeof viewHistory === "function") {
    viewHistory(postOfficeId);
  }
}

function formatOfficeActivityTime(isoStr) {
  if (!isoStr) return "";
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function describeOfficeHistoryChange(item, myOffId) {
  const newD = item.new_data || {};
  const oldD = item.old_data || {};
  const addr = String(newD.Address || oldD.Address || "Address").trim();
  const newOffId =
    newD.office_id !== undefined && newD.office_id !== null
      ? Number(newD.office_id)
      : null;
  const oldOffId =
    oldD.office_id !== undefined && oldD.office_id !== null
      ? Number(oldD.office_id)
      : null;
  const oldDel = Boolean(oldD.is_deleted);
  const newDel = Boolean(newD.is_deleted);

  if (newD.is_revert) {
    const revMap = {
      UNDO_ADD: {
        badge: "↩️ Undone Add",
        cls: "dm-revert-pill",
        detail: "Added address removed",
      },
      UNDO_EDIT: {
        badge: "↩️ Undone Edit",
        cls: "dm-revert-pill",
        detail: "Reverted to earlier details",
      },
      UNDO_DELETE: {
        badge: "♻️ Restored",
        cls: "fb-status-RESOLVED",
        detail: "Deleted address restored",
      },
      UNDO_BATCH: {
        badge: "📦 Batch Undone",
        cls: "dm-revert-pill",
        detail: "Upload batch reverted",
      },
      UNDO_VERIFY: {
        badge: "↩️ Unverified",
        cls: "dm-revert-pill",
        detail: "Verification reverted",
      },
      UNDO_UNVERIFY: {
        badge: "✓ Re-Verified",
        cls: "fb-status-RESOLVED",
        detail: "Restored to verified",
      },
    };
    const m = revMap[newD.revert_action] || {
      badge: "↩️ Reverted",
      cls: "dm-revert-pill",
      detail: "Change reverted",
    };
    return { addr, ...m };
  }

  if (item.action === "INSERT") {
    const isPrio = Number(newD.priority) >= 1;
    return {
      addr,
      badge: isPrio ? "⚡ Added (Priority)" : "➕ Added",
      cls: "fb-status-RESOLVED",
      detail: newD.Office ? `in ${newD.Office}` : "New address added",
    };
  }

  if (item.action === "DELETE" || (!oldDel && newDel)) {
    return {
      addr,
      badge: "🗑️ Deleted",
      cls: "fb-pill-bug",
      detail: "Removed from active directory",
    };
  }

  if (oldDel && !newDel) {
    return {
      addr,
      badge: "♻️ Restored",
      cls: "fb-status-RESOLVED",
      detail: "Restored to active directory",
    };
  }

  if (newD.is_verification_event) {
    const vType = String(newD.verification_event_type || "");
    if (vType === "MANUAL_UNVERIFY") {
      return {
        addr,
        badge: "↩️ Unverified",
        cls: "dm-revert-pill",
        detail: "Marked unverified",
      };
    }
    const isPrio = Number(newD.priority) >= 1;
    return {
      addr,
      badge: isPrio ? "⚡ Verified & Priority" : "✓ Verified",
      cls: "fb-status-RESOLVED",
      detail:
        newD.uploaded_address &&
        String(newD.uploaded_address).toLowerCase() !== addr.toLowerCase()
          ? `Matched "${newD.uploaded_address}"`
          : "Address verified",
    };
  }

  if (
    myOffId &&
    oldOffId !== null &&
    newOffId !== null &&
    oldOffId !== newOffId
  ) {
    if (newOffId === myOffId) {
      return {
        addr,
        badge: "📥 Moved In",
        cls: "fb-status-REVIEWING",
        detail: `From ${oldD.Office || "another office"}`,
      };
    }
    if (oldOffId === myOffId) {
      return {
        addr,
        badge: "📤 Moved Out",
        cls: "fb-pill-feature",
        detail: `To ${newD.Office || "another office"}`,
      };
    }
  }

  const parts = [];
  if (oldD.Address && newD.Address && oldD.Address !== newD.Address) {
    parts.push(`${oldD.Address} → ${newD.Address}`);
  }
  if (oldD.Office && newD.Office && oldD.Office !== newD.Office) {
    parts.push(`${oldD.Office} → ${newD.Office}`);
  }
  if (oldD.Pin && newD.Pin && String(oldD.Pin) !== String(newD.Pin)) {
    parts.push(`PIN ${oldD.Pin} → ${newD.Pin}`);
  }

  return {
    addr,
    badge: "✏️ Updated",
    cls: "fb-pill-feature",
    detail: parts.join(" • ") || "Address details updated",
  };
}

function renderOfficeActivityBody() {
  const bodyEl = document.getElementById("oa-modal-body");
  if (!bodyEl) return;

  const pCntEl = document.getElementById("oa-pending-tab-count");
  const cCntEl = document.getElementById("oa-changes-tab-count");
  if (pCntEl)
    pCntEl.textContent = String(officeActivityModalState.pending.length);
  if (cCntEl)
    cCntEl.textContent = String(officeActivityModalState.changes.length);

  if (officeActivityModalState.activeTab === "pending") {
    const list = officeActivityModalState.pending;
    if (list.length === 0) {
      bodyEl.innerHTML = `<div class="list-empty" style="margin: 0; padding: 26px 14px;">🎉 No pending staff requests for ${escapeHTML(
        officeActivityModalState.officeName || "your office"
      )}.</div>`;
      return;
    }

    const actionLabels = {
      ADD: "➕ Add",
      EDIT: "✏️ Edit",
      DELETE: "🗑️ Delete",
    };

    bodyEl.innerHTML = list
      .map((req) => {
        const actLabel = actionLabels[req.action_type] || req.action_type;
        const actCls =
          req.action_type === "DELETE"
            ? "fb-pill-bug"
            : req.action_type === "EDIT"
            ? "fb-pill-feature"
            : "fb-status-RESOLVED";
        const subLine =
          req.action_type === "EDIT" &&
          req.old_address &&
          req.old_address !== req.address
            ? `${req.old_address} → ${req.address}`
            : req.office_name || "";

        const hasVoted = Boolean(req.has_user_voted);
        const canDirectReview = Boolean(
          isCurrentUserAdmin || req.can_office_admin
        );
        const ctaText = hasVoted
          ? "View →"
          : canDirectReview
          ? "Review →"
          : "Vote →";

        return `
              <div class="oa-item-card" onclick="openMyOfficeApprovalsFromModal()" title="Tap to open in Approvals">
                <div class="oa-item-top">
                  <div class="oa-item-badges">
                    <span class="fb-pill ${actCls}">${escapeHTML(
          actLabel
        )}</span>
                    <span class="fb-pill fb-pill-cat">🗳️ ${Number(
                      req.vote_count || 0
                    )} votes</span>
                    ${
                      hasVoted
                        ? `<span class="fb-pill fb-status-RESOLVED">✓ Voted</span>`
                        : ""
                    }
                  </div>
                  <span class="oa-item-time">${escapeHTML(
                    formatOfficeActivityTime(req.created_at)
                  )}</span>
                </div>
                <div class="oa-item-title">${escapeHTML(req.address)}</div>
                ${
                  subLine
                    ? `<div class="oa-item-sub">${escapeHTML(subLine)}</div>`
                    : ""
                }
                <div class="oa-item-meta">
                  <span>👤 ${escapeHTML(req.requester_name)}${
          req.requester_emp_id && req.requester_emp_id !== "No ID"
            ? ` (${escapeHTML(req.requester_emp_id)})`
            : ""
        }</span>
                  <span style="color: var(--primary); font-weight: 700;">${ctaText}</span>
                </div>
              </div>`;
      })
      .join("");
    return;
  }

  const changes = officeActivityModalState.changes;
  if (changes.length === 0) {
    bodyEl.innerHTML = `<div class="list-empty" style="margin: 0; padding: 26px 14px;">No recent address changes recorded for ${escapeHTML(
      officeActivityModalState.officeName || "your office"
    )}.</div>`;
    return;
  }

  const seenBeforeMs = officeActivityModalState.seenAtBeforeOpen
    ? Date.parse(officeActivityModalState.seenAtBeforeOpen)
    : 0;
  const myOffId = Number(
    officeActivityModalState.officeId ||
      (typeof getTrackedOfficeId === "function" ? getTrackedOfficeId() : 0) ||
      0
  );

  bodyEl.innerHTML = changes
    .map((ch) => {
      const desc = describeOfficeHistoryChange(ch, myOffId);
      const chMs = ch.changed_at ? Date.parse(ch.changed_at) : 0;
      const isUnread = Boolean(
        !ch.is_self && seenBeforeMs > 0 && chMs > seenBeforeMs
      );
      const sourceTag = ch.is_self
        ? "You"
        : ch.approver_is_admin
        ? "🛡️ Admin"
        : ch.approver_is_office_admin
        ? "🏢 Office Admin"
        : ch.actor_name || "Staff";

      return `
        <div class="oa-item-card ${
          isUnread ? "is-unread" : ""
        }" onclick="openOfficeChangeHistory('${escapeForOnclick(
        ch.post_office_id
      )}')" title="Tap to open Record History">
          <div class="oa-item-top">
            <div class="oa-item-badges">
              ${
                isUnread
                  ? `<span class="oa-unread-dot" title="New since last check"></span>`
                  : ""
              }
              <span class="fb-pill ${escapeHTML(desc.cls)}">${escapeHTML(
        desc.badge
      )}</span>
            </div>
            <span class="oa-item-time">${escapeHTML(
              formatOfficeActivityTime(ch.changed_at)
            )}</span>
          </div>
          <div class="oa-item-title">${escapeHTML(desc.addr)}</div>
          <div class="oa-item-sub">${escapeHTML(desc.detail)}</div>
          <div class="oa-item-meta">
            <span>👤 ${escapeHTML(sourceTag)}</span>
            <span style="color: var(--primary); font-weight: 700;">History →</span>
          </div>
        </div>`;
    })
    .join("");
}

async function loadOfficeActivityModal(force = false) {
  const bodyEl = document.getElementById("oa-modal-body");
  const refreshBtn = document.getElementById("oa-refresh-btn");
  if (!bodyEl) return;

  if (!force && officeActivityModalState.loaded) {
    renderOfficeActivityBody();
    return;
  }

  if (!(await ensureOnline("Connect to internet to load office activity."))) {
    if (!officeActivityModalState.loaded) {
      bodyEl.innerHTML = `<div class="list-empty" style="margin: 0; padding: 24px 14px;">📴 Connect to internet to view office activity.</div>`;
    }
    return;
  }

  if (!officeActivityModalState.loaded) {
    bodyEl.innerHTML = `<div class="skeleton-card"><div class="skeleton-line medium"></div><div class="skeleton-line short"></div></div>`;
  }
  if (refreshBtn) {
    refreshBtn.classList.add("is-spinning");
    refreshBtn.disabled = true;
  }

  try {
    await ensureSupabaseReady();
    const { data, error } = await supabaseClient.rpc(
      "get_office_admin_activity",
      { p_limit: 40 }
    );
    if (error) throw error;

    const payload = data && typeof data === "object" ? data : {};
    const trackedId =
      typeof getTrackedOfficeId === "function" ? getTrackedOfficeId() : null;
    officeActivityModalState.officeId = payload.office_id || trackedId;
    officeActivityModalState.officeName =
      payload.office_name ||
      (typeof getTrackedOfficeName === "function"
        ? getTrackedOfficeName()
        : "") ||
      "My Office";
    officeActivityModalState.pending = Array.isArray(payload.pending)
      ? payload.pending
      : [];
    officeActivityModalState.changes = Array.isArray(payload.changes)
      ? payload.changes
      : [];
    officeActivityModalState.loaded = true;

    const unvotedPending = officeActivityModalState.pending.filter(
      (r) => !r.has_user_voted
    );

    const titleEl = document.getElementById("oa-modal-title");
    const subEl = document.getElementById("oa-modal-subtitle");
    if (titleEl)
      titleEl.textContent = `${officeActivityModalState.officeName} Activity`;
    if (subEl) {
      subEl.textContent = `${officeActivityModalState.pending.length} pending • ${officeActivityModalState.changes.length} recent changes`;
    }

    if (typeof setOfficeActivitySeenAt === "function") {
      setOfficeActivitySeenAt(payload.server_now || new Date().toISOString());
    }
    if (typeof officeAdminNotifState !== "undefined") {
      officeAdminNotifState.votedRequestIds.clear();
      officeActivityModalState.pending.forEach((r) => {
        if (r.has_user_voted && r.id) {
          officeAdminNotifState.votedRequestIds.add(String(r.id));
        }
      });
      officeAdminNotifState.pendingCount = unvotedPending.length;
      officeAdminNotifState.unreadChangesCount = 0;
      if (typeof updateOfficeAdminNotifBadges === "function") {
        updateOfficeAdminNotifBadges();
      }
    }

    renderOfficeActivityBody();
  } catch (err) {
    bodyEl.innerHTML = `<div class="list-empty" style="margin: 0; padding: 24px 14px; color: #ef4444;">${escapeHTML(
      err?.message || "Could not load office activity."
    )}</div>`;
  } finally {
    if (refreshBtn) {
      refreshBtn.classList.remove("is-spinning");
      refreshBtn.disabled = false;
    }
  }
}

async function openOfficeActivityModal() {
  if (typeof closeSidebar === "function") closeSidebar();
  if (typeof closeAllDirectoryActionTrays === "function") {
    closeAllDirectoryActionTrays();
  }

  if (isCurrentUserSuperadmin) {
    if (typeof openSuperadminAlerts === "function") openSuperadminAlerts();
    return;
  }

  const trackedId =
    typeof getTrackedOfficeId === "function" ? getTrackedOfficeId() : null;
  if (!trackedId) {
    return showToast(
      "ℹ️ Assign a Delivery SO / HO in Profile to view your office activity.",
      "info"
    );
  }
  if (Number(officeActivityModalState.officeId) !== Number(trackedId)) {
    officeActivityModalState.loaded = false;
  }

  window.ensureModalMounted?.("office-activity-modal-overlay");
  officeActivityModalState.seenAtBeforeOpen =
    typeof getOfficeActivitySeenAt === "function"
      ? getOfficeActivitySeenAt() || ""
      : "";
  officeActivityModalState.activeTab =
    typeof officeAdminNotifState !== "undefined" &&
    officeAdminNotifState.pendingCount === 0 &&
    officeAdminNotifState.unreadChangesCount > 0
      ? "changes"
      : "pending";
  switchOfficeActivityTab(officeActivityModalState.activeTab);

  document
    .getElementById("office-activity-modal-overlay")
    ?.classList.add("show");
  if (navigator.vibrate) navigator.vibrate(15);

  await loadOfficeActivityModal(true);
}
