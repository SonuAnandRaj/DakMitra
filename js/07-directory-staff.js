// =========================================================
// 07-DIRECTORY-STAFF.JS — Directory, Action Bar, Staff CRUD & Quick Modals
// =========================================================

// --- DIRECTORY RENDERING, FULL SEARCH & UNIVERSAL FILTERING ---
const DIRECTORY_FILTER_TYPES = ["office", "priority", "regular", "unverified"];
let directoryActiveFilters = new Set();
let directoryActiveCleanQuery = "";
let directoryActiveSmartOfficeFilter = null;
let directorySearchDebounceTimer = null;

let directoryViewMode = "cards";

function setDirectoryViewMode(mode) {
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
  if (navigator.vibrate) navigator.vibrate(15);
  applyDirectoryFilters({ preserveScroll: false, minPages: 1 });
}

function getDirectorySearchState() {
  const rawInput =
    document.getElementById("directory-filter-input")?.value.trim() || "";
  const filterVal =
    document.querySelector('input[name="dirSearchFilter"]:checked')?.value ||
    "all";
  const filterOffice =
    document.getElementById("dir-filter-office")?.value.trim() || "";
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
  return directoryActiveFilters.size > 0 || hasActiveDirectorySearch()
    ? 10
    : DIRECTORY_PAGE_SIZE;
}

function getDirectoryItemFlags(item) {
  const officeType =
    item && item.officeType !== undefined
      ? item.officeType
      : detectOfficeType(typeof item === "object" ? item.Address : item);
  const isOffice = Boolean(officeType);
  const prio = typeof item === "object" ? Number(item.priority) : 0;
  const isPriority = prio >= 1;
  const isUnverified = !isOffice && prio === -1;
  const isRegular = !isOffice && !isPriority && !isUnverified;
  return { officeType, isOffice, isPriority, isUnverified, isRegular };
}

function matchesDirectoryUniversalFilter(item) {
  if (directoryActiveFilters.size === 0) return true;
  const { isOffice, isPriority, isUnverified, isRegular } =
    getDirectoryItemFlags(item);
  if (directoryActiveFilters.has("office") && isOffice) return true;
  if (directoryActiveFilters.has("priority") && isPriority) return true;
  if (directoryActiveFilters.has("regular") && isRegular) return true;
  if (directoryActiveFilters.has("unverified") && isUnverified) return true;
  return false;
}

// --- DIRECTORY SEARCH OPTIONS, HISTORY & VOICE CONTROLS ---
function toggleDirectoryAdvancedFilters() {
  document
    .getElementById("dir-advanced-filters-panel")
    ?.classList.toggle("hidden");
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
  if (input) input.value = "";
  document.getElementById(btnId)?.classList.add("hidden");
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
  const activeFilters = [];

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
  }
  if (filterOffice) {
    activeFilters.push({ type: "office", label: `🏢 ${filterOffice}` });
  }
  if (filterPin) {
    activeFilters.push({ type: "pin", label: `📍 ${filterPin}` });
  }
  if (directoryActiveSmartOfficeFilter) {
    activeFilters.push({
      type: "smart-office",
      label: `🏢 ${directoryActiveSmartOfficeFilter.office} (${directoryActiveSmartOfficeFilter.suffix})`,
    });
  }

  const toggleBtn = document.getElementById("dir-advanced-filter-toggle-btn");
  const bar = document.getElementById("dir-active-filters-bar");
  const searchWrapper = document.getElementById("directory-search-wrapper");

  const count = activeFilters.length;

  if (count === 0) {
    if (toggleBtn) {
      toggleBtn.classList.remove("has-active-filters");
      toggleBtn.innerHTML = "⚙️ Search Options";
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
      <span>⚙️ Filtered</span>
      <span class="filter-count-badge">${count}</span>
    `;
  }

  if (searchWrapper) searchWrapper.classList.add("has-active-filters");

  if (bar) {
    let html = activeFilters
      .map(
        (f) => `
          <span class="active-filter-pill">
            <span>${escapeHTML(f.label)}</span>
            <button type="button" onclick="removeDirectorySingleFilter('${
              f.type
            }')" title="Remove filter">✕</button>
          </span>`
      )
      .join("");

    if (count > 1) {
      html += `<button type="button" class="clear-all-filters-pill" onclick="clearAllDirectorySearchFilters()">Clear all</button>`;
    }

    bar.innerHTML = html;
    bar.classList.remove("hidden");
  }
}

function removeDirectorySingleFilter(type) {
  if (type === "mode") {
    const defaultRadio = document.querySelector(
      'input[name="dirSearchFilter"][value="all"]'
    );
    if (defaultRadio) defaultRadio.checked = true;
  } else if (type === "office") {
    const el = document.getElementById("dir-filter-office");
    if (el) el.value = "";
    document.getElementById("clear-dir-office-btn")?.classList.add("hidden");
  } else if (type === "pin") {
    const el = document.getElementById("dir-filter-pin");
    if (el) el.value = "";
    document.getElementById("clear-dir-pin-btn")?.classList.add("hidden");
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
  if (offEl) offEl.value = "";
  if (pinEl) pinEl.value = "";

  document.getElementById("clear-dir-office-btn")?.classList.add("hidden");
  document.getElementById("clear-dir-pin-btn")?.classList.add("hidden");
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

function resetAllDirectorySearchAndFilters() {
  closeAllDirectoryActionTrays();
  clearTimeout(directorySearchDebounceTimer);
  directoryActiveFilters.clear();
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
  let allCount = 0;
  let officeCount = 0;
  let priorityCount = 0;
  let regularCount = 0;
  let unverifiedCount = 0;

  searchMatchedOffices.forEach((group) => {
    const list = Array.isArray(group.addresses) ? group.addresses : [];
    for (let i = 0; i < list.length; i++) {
      allCount++;
      const { isOffice, isPriority, isRegular, isUnverified } =
        getDirectoryItemFlags(list[i]);
      if (isOffice) officeCount++;
      if (isPriority) priorityCount++;
      if (isRegular) regularCount++;
      if (isUnverified) unverifiedCount++;
    }
  });

  const setTxt = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.textContent = val;
  };

  setTxt("dir-count-all", allCount);
  setTxt("dir-count-office", officeCount);
  setTxt("dir-count-priority", priorityCount);
  setTxt("dir-count-regular", regularCount);
  setTxt("dir-count-unverified", unverifiedCount);

  const isAll = directoryActiveFilters.size === 0;
  document.getElementById("dir-chip-all")?.classList.toggle("active", isAll);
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
        resetBtn.onclick = resetDirectoryUniversalFilters;
      } else {
        resetBtn.textContent = "Clear";
        resetBtn.onclick = resetAllDirectorySearchAndFilters;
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

function applyDirectoryFilters(options = {}) {
  const preserveScroll = Boolean(options?.preserveScroll);
  const minPages = Math.max(1, Number(options?.minPages) || 1);
  const shouldSaveHistory = Boolean(options?.saveHistory);

  const displayArea = document.getElementById("directory-display-area");
  const prevScroll = preserveScroll && displayArea ? displayArea.scrollTop : 0;

  const { rawInput, filterVal, filterOffice, filterPin } =
    getDirectorySearchState();

  const searchBox = document.getElementById("directory-filter-input");
  if (searchBox) searchBox.inputMode = filterVal === "pin" ? "numeric" : "text";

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

  const isUniversalFiltered = directoryActiveFilters.size > 0;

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

  directoryCurrentPage = 0;
  const contentDiv = document.getElementById("directory-content");
  if (contentDiv) contentDiv.innerHTML = "";

  const batchSize = getDirectoryBatchSize();
  for (let i = 0; i < minPages; i++) {
    if (
      directoryCurrentPage * batchSize < directoryFilteredData.length ||
      i === 0
    ) {
      renderDirectoryBatch();
    }
  }

  fillDirectoryViewportIfNeeded();

  if (displayArea) {
    displayArea.scrollTop = preserveScroll ? prevScroll : 0;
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

  if (type === "all") {
    directoryActiveFilters.clear();
  } else if (DIRECTORY_FILTER_TYPES.includes(type)) {
    if (directoryActiveFilters.has(type)) {
      directoryActiveFilters.delete(type);
    } else {
      directoryActiveFilters.add(type);
    }

    if (directoryActiveFilters.size === DIRECTORY_FILTER_TYPES.length) {
      directoryActiveFilters.clear();
    }
  }

  if (navigator.vibrate) navigator.vibrate(18);
  applyDirectoryFilters({ preserveScroll: false, minPages: 1 });
}

function resetDirectoryUniversalFilters() {
  closeAllDirectoryActionTrays();
  directoryActiveFilters.clear();
  if (navigator.vibrate) navigator.vibrate(18);
  applyDirectoryFilters({ preserveScroll: false, minPages: 1 });
}

function renderDirectory() {
  const displayArea = document.getElementById("directory-display-area");

  // Auto-reset universal chips, search query & search options on view open
  clearTimeout(directorySearchDebounceTimer);
  if (
    typeof stopActiveVoiceSearch === "function" &&
    document.getElementById("dir-mic-btn")?.classList.contains("listening")
  ) {
    stopActiveVoiceSearch();
  }

  directoryActiveFilters.clear();
  directoryActiveCleanQuery = "";
  directoryActiveSmartOfficeFilter = null;

  const filterInput = document.getElementById("directory-filter-input");
  const clearBtn = document.getElementById("clear-dir-filter-btn");
  if (filterInput) filterInput.value = "";
  if (clearBtn) clearBtn.classList.add("hidden");

  clearAllDirectorySearchFilters(false);
  document
    .getElementById("dir-advanced-filters-panel")
    ?.classList.add("hidden");
  document.getElementById("dir-search-history-panel")?.classList.add("hidden");
  closeAllDropdowns();

  if (!cachedPostOffices || cachedPostOffices.length === 0) {
    updateDirectoryActiveFilterIndicators();
    updateDirectoryFilterUI([], []);
    displayArea.innerHTML = `<div class="list-empty">No data available.</div>`;
    return;
  }

  if (directoryGroupedData.length === 0) {
    buildDirectoryGroupedData();
  }

  displayArea.innerHTML = `
      <div id="directory-content" style="padding: 4px;"></div>
      <div id="directory-sentinel" style="height: 40px; text-align: center; color: var(--text-light); font-size: 13px; padding: 10px;"></div>
    `;
  displayArea.scrollTop = 0;

  setupDirectoryObserver();
  applyDirectoryFilters({ preserveScroll: false, minPages: 1 });
}

function renderDirectoryBatch() {
  const contentDiv = document.getElementById("directory-content");
  const sentinel = document.getElementById("directory-sentinel");
  if (!contentDiv) return;

  const batchSize = getDirectoryBatchSize();
  const startIndex = directoryCurrentPage * batchSize;
  const endIndex = startIndex + batchSize;
  const batch = directoryFilteredData.slice(startIndex, endIndex);

  if (batch.length === 0 && directoryCurrentPage === 0) {
    const isUniversalFiltered = directoryActiveFilters.size > 0;
    const isSearchFiltered = hasActiveDirectorySearch();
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
    if (sentinel) sentinel.style.display = "none";
    return;
  }

  if (directoryViewMode === "table") {
    const activeQuery = directoryActiveCleanQuery;
    const smartSuffix = directoryActiveSmartOfficeFilter?.suffix || "";

    const rowsHtml = directoryFilteredData
      .map((data) => {
        const safeId = "dir-office-" + data.office.replace(/\W/g, "-");
        const addressList = Array.isArray(data.addresses) ? data.addresses : [];
        const shownCount = addressList.length;
        const totalCount =
          typeof data.totalAddresses === "number"
            ? data.totalAddresses
            : shownCount;
        const countLabel =
          shownCount < totalCount
            ? `${shownCount}/${totalCount}`
            : `${shownCount}`;

        const officeTitleHtml =
          activeQuery && data.officeMatches?.length
            ? highlightText(
                data.office,
                data.officeMatches,
                "Office",
                activeQuery
              )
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
                onclick="openDirectoryOfficeActions(this)"
                ondblclick="event.stopPropagation(); goToDirectoryOffice('${escapeForOnclick(
                  data.office
                )}')"
                title="Tap for actions • Double-tap to view addresses"
                data-office="${escapeHTML(data.office)}"
                data-pin="${escapeHTML(data.pin || "")}">
              <td>🏢 ${officeTitleHtml}</td>
              <td>📍 ${pinDisplayHtml}</td>
              <td><span class="dir-office-count-pill">${countLabel}</span></td>
            </tr>`;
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

    directoryCurrentPage = Math.max(
      1,
      Math.ceil(directoryFilteredData.length / batchSize)
    );
    if (sentinel) {
      sentinel.style.display = "block";
      sentinel.textContent = "End of directory";
    }
    return;
  }

  const activeQuery = directoryActiveCleanQuery;
  let html = "";
  batch.forEach((data) => {
    const safeId = "dir-office-" + data.office.replace(/\W/g, "-");
    const addressList = Array.isArray(data.addresses) ? data.addresses : [];
    const shownCount = addressList.length;
    const totalCount =
      typeof data.totalAddresses === "number"
        ? data.totalAddresses
        : shownCount;

    const countBadgeText =
      shownCount < totalCount ? `${shownCount}/${totalCount}` : `${shownCount}`;

    const officeTitleHtml =
      activeQuery && data.officeMatches?.length
        ? highlightText(data.office, data.officeMatches, "Office", activeQuery)
        : escapeHTML(data.office);

    const smartSuffix = directoryActiveSmartOfficeFilter?.suffix || "";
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
        ? directoryGroupByKeyMap.get(data.office.toLowerCase())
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

    html += `
        <div class="directory-card" id="${safeId}">
          <div class="directory-card-header">
            <div class="directory-header-top">
              <div class="directory-office-title">
                <span>🏢</span>
                <span class="directory-office-name">${officeTitleHtml}</span>
                <span class="dir-office-count-pill" title="${shownCount} ${
      shownCount === 1 ? "Address" : "Addresses"
    }">${countBadgeText}</span>
              </div>
              <span class="directory-office-pin">📍 ${pinDisplayHtml}</span>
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
                title="Delete multiple addresses from ${escapeHTML(
                  data.office
                )}"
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

    addressList.forEach((item) => {
      const addressText = typeof item === "object" ? item.Address : item;
      const recordId = typeof item === "object" ? item.id : "";
      const officeName = typeof item === "object" ? item.Office : data.office;
      const pinVal = typeof item === "object" ? item.Pin : data.pin;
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
        html += `<span class="directory-address-chip clickable-office-chip" onclick="openDirectoryChipActions(this)" data-record-id="${escapeHTML(
          recordId
        )}" data-address="${escapeHTML(addressText)}" data-office="${escapeHTML(
          officeName
        )}" data-pin="${escapeHTML(
          pinVal || ""
        )}" title="Tap for options">📮 ${addressDisplayHtml}${
          isPriority ? " ⚡" : ""
        }</span>`;
      } else if (isPriority) {
        html += `<span class="directory-address-chip priority-address-chip" onclick="openDirectoryChipActions(this)" data-record-id="${escapeHTML(
          recordId
        )}" data-address="${escapeHTML(addressText)}" data-office="${escapeHTML(
          officeName
        )}" data-pin="${escapeHTML(
          pinVal || ""
        )}" title="Priority Address (Shared) • Tap for options">⚡ ${addressDisplayHtml}</span>`;
      } else if (typeof item === "object" && Number(item.priority) === -1) {
        html += `<span class="directory-address-chip unverified-address-chip" onclick="openDirectoryChipActions(this)" data-record-id="${escapeHTML(
          recordId
        )}" data-address="${escapeHTML(addressText)}" data-office="${escapeHTML(
          officeName
        )}" data-pin="${escapeHTML(
          pinVal || ""
        )}" title="Unverified bulk entry • Tap to verify or edit">${addressDisplayHtml}</span>`;
      } else {
        html += `<span class="directory-address-chip verified-address-chip" onclick="openDirectoryChipActions(this)" data-record-id="${escapeHTML(
          recordId
        )}" data-address="${escapeHTML(addressText)}" data-office="${escapeHTML(
          officeName
        )}" data-pin="${escapeHTML(
          pinVal || ""
        )}" title="Verified Address • Tap for options">${addressDisplayHtml}</span>`;
      }
    });

    html += `
          </div>
          <div class="directory-action-tray"></div>
        </div>
      `;
  });

  contentDiv.insertAdjacentHTML("beforeend", html);
  directoryCurrentPage++;

  if (sentinel) {
    sentinel.style.display = "block";
    if (endIndex >= directoryFilteredData.length) {
      sentinel.textContent = "End of directory";
    } else {
      sentinel.textContent = "Loading more...";
    }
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
      rootMargin: "300px",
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
  switchDashboardView("directory");
  if (directoryViewMode !== "cards") {
    setDirectoryViewMode("cards");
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
    bar.classList.remove("open");
    bar.removeAttribute("data-open-office");
  }
  document
    .querySelectorAll(
      ".directory-address-chip.selected-chip, .list-item.selected-chip, .dir-table-row.selected-chip"
    )
    .forEach((c) => c.classList.remove("selected-chip"));
}

function openDirectoryChipActions(chipEl) {
  if (!chipEl) return;
  const bar = document.getElementById("directory-floating-bar");
  if (!bar) return;

  const isSameAlreadyOpen =
    bar.classList.contains("open") &&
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
  const infoBtnHtml = officeType
    ? `<button onclick="event.stopPropagation(); showOfficeDetailsModal('${escapeForOnclick(
        address
      )}', '${escapeForOnclick(
        office
      )}')" class="toolbar-btn pill-btn-staff" title="View ${officeType} Staff Details" aria-label="View ${officeType} Staff Details"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle><path d="M23 21v-2a4 4 0 0 0-3-3.87"></path><path d="M16 3.13a4 4 0 0 1 0 7.75"></path></svg> Staff</button>`
    : "";

  const liveRecord = cachedPostOffices.find(
    (r) => String(r.id) === String(recordId)
  );
  const isPriority = Number(liveRecord?.priority) >= 1;
  const isUnverified = isUnverifiedRecord(liveRecord);
  const isAutoTopOffice = officeType === "HO" || officeType === "SO";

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

  bar.innerHTML = `
        <div class="card-actions">
          ${infoBtnHtml}
          ${verifyBtnHtml}
          ${priorityBtnHtml}
        <button onclick="event.stopPropagation(); viewHistory('${escapeForOnclick(
          recordId
        )}')" class="toolbar-btn pill-btn-history"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline></svg> History</button>
        <button onclick="event.stopPropagation(); toggleFavorite('${escapeForOnclick(
          recordId
        )}', '${escapeForOnclick(address)}', '${escapeForOnclick(
    office
  )}', '${escapeForOnclick(pin)}', this)" class="toolbar-btn pill-btn-fav ${
    isFav ? "is-active" : ""
  }" title="Personal Favorite (saved only on this device)">${
    isFav ? `${ICON_STAR_FILLED} Saved` : `${ICON_STAR_OUTLINE} Save`
  }</button>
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
      </div>
    `;

  positionAndOpenFloatingBar(chipEl, bar);
}

function positionAndOpenFloatingBar(anchorEl, bar) {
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

  anchorEl.classList.add("selected-chip");
  bar.classList.add("open");
  if (navigator.vibrate) navigator.vibrate(30);
}

function openDirectoryOfficeActions(rowEl) {
  if (!rowEl) return;
  const bar = document.getElementById("directory-floating-bar");
  if (!bar) return;

  const office = rowEl.getAttribute("data-office") || "";
  const pin = rowEl.getAttribute("data-pin") || "";
  if (!office) return;

  const isSameAlreadyOpen =
    bar.classList.contains("open") &&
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

  positionAndOpenFloatingBar(rowEl, bar);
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
        ".card-priority-btn, .table-priority-btn, .card-verify-btn, .table-verify-btn"
      )
    )
      return;

    if (
      e.target.closest(".directory-address-chip, .list-item, .dir-table-row")
    ) {
      e.stopPropagation();
      e.preventDefault();
    }
  },
  true
);

document
  .getElementById("directory-display-area")
  ?.addEventListener("scroll", closeAllDirectoryActionTrays, { passive: true });
document
  .getElementById("results-display-area")
  ?.addEventListener("scroll", closeAllDirectoryActionTrays, { passive: true });

// --- OFFICE STAFF DETAILS MODAL (BO / SO / HO CRUD) ---
let activeOfficeRecord = null;
let activeOfficeType = null;
let activeOfficeMode = "child"; // "parent" (office_staff) | "child" (post_offices)
let activeOfficeKey = null;
let activeParentOfficeMeta = { office: "", pin: "" };

function getOfficeStaffCount(officeName) {
  const rec =
    typeof getOfficeStaffByName === "function"
      ? getOfficeStaffByName(officeName)
      : null;
  if (!rec) return 0;

  const officeType =
    rec.office_type || (detectOfficeType(officeName) === "HO" ? "HO" : "SO");

  let count = 0;
  if (officeType === "HO") {
    if (hasValidValue(rec.pm_name) || hasValidValue(rec.pm_contact)) count++;
  } else {
    if (hasValidValue(rec.spm_name) || hasValidValue(rec.spm_contact)) count++;
  }
  count += parsePaList(rec).length;
  count += parseMtsList(rec).length;
  return count;
}

function showParentOfficeDetailsModal(officeName, pinNumber = "") {
  closeAllDirectoryActionTrays();
  const cleanOffice = String(officeName || "").trim();
  if (!cleanOffice) return;

  const key =
    typeof normalizeOfficeKey === "function"
      ? normalizeOfficeKey(cleanOffice)
      : cleanOffice.toLowerCase();

  const existing =
    typeof getDeliveryOfficeByName === "function"
      ? getDeliveryOfficeByName(cleanOffice)
      : typeof getOfficeStaffByName === "function"
      ? getOfficeStaffByName(cleanOffice)
      : null;

  const officeType =
    existing?.office_type ||
    (detectOfficeType(cleanOffice) === "HO"
      ? "HO"
      : /\bNSH\b/i.test(cleanOffice.replace(/\./g, ""))
      ? "NSH"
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
    NSH: "National Sorting Hub (NSH)",
  };

  document.getElementById("office-modal-badge").textContent =
    badgeLabels[officeType] || officeType;
  document.getElementById("office-modal-title").textContent = cleanOffice;
  document.getElementById("office-modal-subtitle").textContent = `📍 PIN: ${
    resolvedPin || "N/A"
  } • Delivery Office Staff`;

  renderOfficeStaffViewMode();
  document.getElementById("office-details-modal-overlay").classList.add("show");
}

function hasValidValue(val) {
  return (
    val !== null &&
    val !== undefined &&
    String(val).trim() !== "" &&
    String(val).trim().toLowerCase() !== "null" &&
    String(val).trim().toLowerCase() !== "n/a"
  );
}

function normalizeStaffList(rawList, extraNameKey, extraContactKey) {
  let entries = [];

  const mapItem = (p) => ({
    name: p.name || p[extraNameKey] || "",
    contact: p.contact || p.mobile || p.phone || p[extraContactKey] || "",
  });

  if (Array.isArray(rawList)) {
    entries = rawList.map(mapItem);
  } else if (typeof rawList === "string" && rawList.trim() !== "") {
    try {
      const parsed = JSON.parse(rawList);
      if (Array.isArray(parsed)) {
        entries = parsed.map(mapItem);
      }
    } catch (e) {
      rawList.split(/[\n,;]+/).forEach((entry) => {
        const parts = entry.split(/[-:]/);
        if (parts.length >= 2) {
          entries.push({
            name: parts[0].trim(),
            contact: parts.slice(1).join("-").trim(),
          });
        } else if (parts[0].trim()) {
          entries.push({ name: parts[0].trim(), contact: "" });
        }
      });
    }
  }

  return entries.filter(
    (item) => hasValidValue(item.name) || hasValidValue(item.contact)
  );
}

function parsePaList(record) {
  const rawPaList =
    record?.pa_list || record?.PA_List || record?.postal_assistants;
  return normalizeStaffList(rawPaList, "pa_name", "pa_contact");
}

function parseMtsList(record) {
  const rawMtsList =
    record?.mts_list || record?.MTS_List || record?.multi_tasking_staff;
  return normalizeStaffList(rawMtsList, "mts_name", "mts_contact");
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
}

function renderOfficeStaffViewMode() {
  const record = activeOfficeRecord || {};
  const officeType = activeOfficeType;

  document.getElementById("office-modal-edit-btn").classList.remove("hidden");
  document
    .getElementById("office-modal-view-actions")
    .classList.remove("hidden");
  document.getElementById("office-modal-edit-actions").classList.add("hidden");

  let cardsHtml = "";

  if (officeType === "BO") {
    cardsHtml += buildStaffCardHTML(
      "Branch Post Master (BPM)",
      record.bpm_name,
      record.bpm_contact
    );
    cardsHtml += buildStaffCardHTML(
      "Assistant Branch Post Master (ABPM)",
      record.abpm_name,
      record.abpm_contact
    );
  } else if (
    officeType === "SO" ||
    officeType === "HO" ||
    officeType === "NSH"
  ) {
    if (officeType === "SO" || officeType === "NSH") {
      cardsHtml += buildStaffCardHTML(
        officeType === "NSH"
          ? "Hub Manager / In-Charge"
          : "Sub Post Master (SPM)",
        record.spm_name,
        record.spm_contact
      );
    } else {
      cardsHtml += buildStaffCardHTML(
        "Post Master (PM)",
        record.pm_name,
        record.pm_contact
      );
    }

    const paEntries = parsePaList(record);
    paEntries.forEach((pa, idx) => {
      const label =
        paEntries.length > 1
          ? `Postal Assistant (PA #${idx + 1})`
          : "Postal Assistant (PA)";
      cardsHtml += buildStaffCardHTML(label, pa.name, pa.contact);
    });

    const mtsEntries = parseMtsList(record);
    mtsEntries.forEach((mts, idx) => {
      const label =
        mtsEntries.length > 1
          ? `Multi Tasking Staff (MTS #${idx + 1})`
          : "Multi Tasking Staff (MTS)";
      cardsHtml += buildStaffCardHTML(label, mts.name, mts.contact);
    });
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
    editBtn.innerHTML = "✎ Edit";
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
    officeType === "NSH"
  ) {
    const existingPAs = parsePaList(record);
    const existingMTS = parseMtsList(record);
    const spmLabel =
      officeType === "NSH"
        ? "Hub Manager / In-Charge"
        : "Sub Post Master (SPM)";
    const spmPlaceholder =
      officeType === "NSH" ? "In-Charge Full Name" : "SPM Full Name";

    const headRoleHtml =
      officeType === "SO" || officeType === "NSH"
        ? `
        <div class="staff-edit-group">
          <div class="staff-edit-header">
            <span class="staff-role-label" style="margin:0;">${spmLabel}</span>
            <button type="button" class="staff-remove-btn" onclick="clearStaffFieldGroup('crud-spm-name', 'crud-spm-contact')">Clear</button>
          </div>
          <div class="staff-edit-inputs">
            <input type="text" id="crud-spm-name" placeholder="${spmPlaceholder}" value="${escapeHTML(
            record.spm_name || ""
          )}" />
            <input type="tel" inputmode="numeric" id="crud-spm-contact" placeholder="Contact Number" maxlength="15" value="${escapeHTML(
              record.spm_contact || ""
            )}" />
          </div>
        </div>`
        : `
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
        </div>`;

    formHtml = `
        ${headRoleHtml}
  
        <div style="display: flex; justify-content: space-between; align-items: center; margin-top: 4px;">
          <span class="staff-role-label" style="margin: 0;">Postal Assistants (PA)</span>
          <button type="button" class="staff-icon-btn" onclick="addPaInputRow()">➕ Add PA</button>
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
      addPaInputRow("", "");
    } else {
      existingPAs.forEach((pa) => addPaInputRow(pa.name, pa.contact));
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

function addPaInputRow(name = "", contact = "") {
  const container = document.getElementById("crud-pa-list-container");
  if (!container) return;

  const row = document.createElement("div");
  row.className = "staff-edit-group pa-crud-row";
  row.innerHTML = `
      <div class="staff-edit-header">
        <span class="staff-role-label" style="margin:0;">Postal Assistant (PA)</span>
        <button type="button" class="staff-remove-btn" onclick="this.closest('.pa-crud-row').remove()">✕ Remove</button>
      </div>
      <div class="staff-edit-inputs">
        <input type="text" class="crud-pa-name" placeholder="PA Full Name" value="${escapeHTML(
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
  if (!(await ensureOnline("Connect to internet to save changes."))) return;
  if (activeOfficeMode === "parent") {
    if (!activeParentOfficeMeta.office) return;
  } else {
    if (!activeOfficeRecord || !activeOfficeRecord.id) return;
  }

  const saveBtn = document.getElementById("save-office-staff-btn");
  setButtonState(saveBtn, "loading", "Saving...");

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
    activeOfficeType === "NSH"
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

    if (activeOfficeType === "SO" || activeOfficeType === "NSH") {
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
    } else {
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
    }
  }

  try {
    if (activeOfficeMode === "parent") {
      const officeName = activeParentOfficeMeta.office;
      const officeKey =
        activeOfficeKey ||
        (typeof normalizeOfficeKey === "function"
          ? normalizeOfficeKey(officeName)
          : officeName.toLowerCase());
      const targetId = activeOfficeRecord?.id ?? activeParentOfficeMeta?.id;

      let query = supabaseClient.from("delivery_offices").update(updatePayload);
      query =
        targetId !== undefined && targetId !== null
          ? query.eq("id", targetId)
          : query.eq("office_key", officeKey);

      const { data: savedRow, error } = await query
        .select(DELIVERY_OFFICES_SELECT_COLUMNS)
        .single();

      if (error) throw error;

      activeOfficeRecord = savedRow || {
        ...activeOfficeRecord,
        ...updatePayload,
      };
      if (typeof upsertLocalDeliveryOffice === "function") {
        upsertLocalDeliveryOffice(activeOfficeRecord);
      }
    } else {
      const { error } = await supabaseClient.rpc(
        "update_post_office_staff_details",
        {
          p_post_office_id: activeOfficeRecord.id,
          p_office_type: activeOfficeType,
          p_payload: updatePayload,
        }
      );

      if (error) throw error;

      Object.assign(activeOfficeRecord, updatePayload);
      const isNowEmpty =
        activeOfficeType === "BO"
          ? !updatePayload.bpm_name &&
            !updatePayload.bpm_contact &&
            !updatePayload.abpm_name &&
            !updatePayload.abpm_contact
          : activeOfficeType === "SO"
          ? !updatePayload.spm_name &&
            !updatePayload.spm_contact &&
            (!updatePayload.pa_list || updatePayload.pa_list.length === 0) &&
            (!updatePayload.mts_list || updatePayload.mts_list.length === 0)
          : !updatePayload.pm_name &&
            !updatePayload.pm_contact &&
            (!updatePayload.pa_list || updatePayload.pa_list.length === 0) &&
            (!updatePayload.mts_list || updatePayload.mts_list.length === 0);

      if (isNowEmpty) {
        if (typeof removeLocalBranchOfficeStaff === "function") {
          removeLocalBranchOfficeStaff(activeOfficeRecord.id);
        }
      } else if (typeof upsertLocalBranchOfficeStaff === "function") {
        upsertLocalBranchOfficeStaff({
          post_office_id: activeOfficeRecord.id,
          office_type: activeOfficeType,
          ...updatePayload,
        });
      }
    }

    showToast("✅ Office details updated!");
    setButtonState(saveBtn, "success", "Saved!");
    setTimeout(() => {
      setButtonState(saveBtn, "idle");
      renderOfficeStaffViewMode();
    }, 550);
  } catch (err) {
    setButtonState(saveBtn, "idle");
    alert("Failed to update office details: " + err.message);
  }
}

function closeOfficeDetailsModal() {
  document
    .getElementById("office-details-modal-overlay")
    .classList.remove("show");
}

// --- DIRECTORY QUICK-ADD MULTIPLE ADDRESSES MODAL ---
let activeQuickAddOffice = { office: "", pin: "" };
let activeQuickAddPriority = 1;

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

function getQuickAddBtnDefaultHTML(count = 0) {
  const baseLabel = isCurrentUserAdmin ? "Add" : "Submit";
  const label =
    count > 0
      ? `${baseLabel} ${count} ${count === 1 ? "Address" : "Addresses"}`
      : `${baseLabel} Addresses`;

  const iconSvg =
    activeQuickAddPriority === 1
      ? `<svg viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
           <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"></polygon>
         </svg>`
      : `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
           <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"></path>
           <polyline points="17 21 17 13 7 13 7 21"></polyline>
           <polyline points="7 3 7 8 15 8"></polyline>
         </svg>`;

  return `${iconSvg}<span>${label}</span>`;
}
function quickAddForOffice(officeName, pinNumber) {
  closeAllDirectoryActionTrays();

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
  setQuickAddPriority(1, true);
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
    onConfirm: (finalAddresses) => {
      if (!finalAddresses || finalAddresses.length === 0) return;
      executeQuickAddSubmit({
        officeRec,
        addresses: finalAddresses,
        priority: selectedPriority,
        batchDesc,
        referenceFile,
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
}) {
  if (!(await ensureOnline("Connect to internet to save changes."))) return;

  const {
    data: { session },
  } = await supabaseClient.auth.getSession();

  if (!session || !session.user) {
    closeQuickAddModal();
    checkUserSession();
    return alert("Your session has expired. Please sign in again.");
  }

  const saveBtn = document.getElementById("quick-add-save-btn");
  const saveBtnContent = document.getElementById("quick-add-save-btn-content");

  saveBtn.classList.add("is-loading");
  saveBtn.disabled = true;
  saveBtnContent.innerHTML = `
      <div class="btn-spinner"></div>
      <span>Saving...</span>
    `;

  const prioText = priority === 1 ? "Priority " : "";

  try {
    const batch = await createUploadBatchRecord({
      uploadType: "quick_add",
      description: batchDesc,
      targetOffice: officeRec.office_name,
      rowCount: addresses.length,
      userId: session.user.id,
      referenceFile,
    });

    const payloads = addresses.map((addr) => ({
      action_type: "ADD",
      proposed_data: {
        Address: addr,
        office_id: officeRec.id,
        Office: officeRec.office_name,
        Pin: officeRec.pin,
        priority,
        upload_method: "quick_add",
        batch_id: batch.id,
        ...(batch.description ? { batch_description: batch.description } : {}),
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

    if (isCurrentUserAdmin) {
      const { error } = await supabaseClient.rpc("admin_direct_submit", {
        request_payloads: payloads,
      });
      if (error) throw error;

      await fetchAllPostOffices(true);
      invalidateApprovalsCache();

      saveBtn.classList.remove("is-loading");
      saveBtn.classList.add("is-success");
      saveBtnContent.innerHTML = `
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
            <polyline class="checkmark-path" points="20 6 9 17 4 12"></polyline>
          </svg>
          <span>Added!</span>
        `;
      showToast(
        `✨ Added ${addresses.length} ${prioText}${
          addresses.length === 1 ? "address" : "addresses"
        } (${batch.id})!`
      );
    } else {
      const { error } = await supabaseClient
        .from("edit_requests")
        .insert(payloads);
      if (error) throw error;

      invalidateApprovalsCache();

      saveBtn.classList.remove("is-loading");
      saveBtn.classList.add("is-success");
      saveBtnContent.innerHTML = `
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
            <polyline class="checkmark-path" points="20 6 9 17 4 12"></polyline>
          </svg>
          <span>Submitted!</span>
        `;
      showToast(
        `✅ ${addresses.length} ${prioText}${
          addresses.length === 1 ? "address" : "addresses"
        } submitted (${batch.id})!`
      );
    }

    clearQuickAddAddresses();
    const qaDescEl = document.getElementById("quick-add-batch-description");
    if (qaDescEl) qaDescEl.value = "";
    if (typeof clearBatchRefFile === "function") clearBatchRefFile("quick-add");
    setQuickAddPriority(1, true);

    setTimeout(() => {
      closeQuickAddModal();
    }, 650);
  } catch (err) {
    saveBtn.classList.remove("is-loading", "is-success");
    saveBtn.disabled = false;
    saveBtnContent.innerHTML = getQuickAddBtnDefaultHTML(
      parseQuickAddAddresses().length
    );
    alert("Error adding addresses: " + err.message);
  }
}

// --- DIRECTORY QUICK-DELETE MULTIPLE ADDRESSES MODAL ---
let activeQuickDeleteOffice = { office: "", pin: "" };
let activeQuickDeleteItems = [];
let activeQuickDeleteSelectedIds = new Set();
let activeQuickDeleteFilters = new Set();
let isQuickDeleteTrayExpanded = false;
let quickDeleteShowAll = false;

function getQuickDeleteBtnDefaultHTML(count = 0) {
  const baseLabel = isCurrentUserAdmin ? "Delete" : "Request Delete";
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
  if (activeQuickDeleteFilters.size === 0) return true;
  const { isOffice, isPriority, isUnverified, isRegular } =
    getDirectoryItemFlags(item);
  if (activeQuickDeleteFilters.has("office") && isOffice) return true;
  if (activeQuickDeleteFilters.has("priority") && isPriority) return true;
  if (activeQuickDeleteFilters.has("regular") && isRegular) return true;
  if (activeQuickDeleteFilters.has("unverified") && isUnverified) return true;
  return false;
}

function getFilteredQuickDeleteItems(textMatchedOverride = null) {
  const textMatched = textMatchedOverride || getTextMatchedQuickDeleteItems();
  if (activeQuickDeleteFilters.size === 0) return textMatched;
  return textMatched.filter(matchesQuickDeleteCategoryFilter);
}

function handleQuickDeleteFilterInput() {
  const input = document.getElementById("quick-delete-filter-input");
  const clearBtn = document.getElementById("clear-quick-delete-filter-btn");
  if (clearBtn && input) {
    clearBtn.classList.toggle("hidden", input.value.length === 0);
  }
  renderQuickDeleteChips();
}

function clearQuickDeleteFilterInput() {
  const input = document.getElementById("quick-delete-filter-input");
  if (input) {
    input.value = "";
    input.focus();
  }
  document
    .getElementById("clear-quick-delete-filter-btn")
    ?.classList.add("hidden");
  renderQuickDeleteChips();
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
  let allCount = 0;
  let officeCount = 0;
  let priorityCount = 0;
  let regularCount = 0;
  let unverifiedCount = 0;

  for (let i = 0; i < textMatchedItems.length; i++) {
    allCount++;
    const { isOffice, isPriority, isRegular, isUnverified } =
      getDirectoryItemFlags(textMatchedItems[i]);
    if (isOffice) officeCount++;
    if (isPriority) priorityCount++;
    if (isRegular) regularCount++;
    if (isUnverified) unverifiedCount++;
  }

  const setTxt = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.textContent = val;
  };

  setTxt("qd-count-all", allCount);
  setTxt("qd-count-office", officeCount);
  setTxt("qd-count-priority", priorityCount);
  setTxt("qd-count-regular", regularCount);
  setTxt("qd-count-unverified", unverifiedCount);

  const isAll = activeQuickDeleteFilters.size === 0;
  document.getElementById("qd-chip-all")?.classList.toggle("active", isAll);

  const syncChip = (id, key, count) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.classList.toggle("active", activeQuickDeleteFilters.has(key));
    el.classList.toggle("is-empty", count === 0);
  };

  syncChip("qd-chip-office", "office", officeCount);
  syncChip("qd-chip-priority", "priority", priorityCount);
  syncChip("qd-chip-regular", "regular", regularCount);
  syncChip("qd-chip-unverified", "unverified", unverifiedCount);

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
  activeQuickDeleteItems = (cachedPostOffices || [])
    .filter(
      (r) =>
        String(r.Office || "")
          .trim()
          .toLowerCase() === targetLower
    )
    .sort((a, b) =>
      String(a.Address || "").localeCompare(String(b.Address || ""))
    );

  document.getElementById("quick-delete-subtitle").textContent = `🏢 ${
    activeQuickDeleteOffice.office
  }${cleanPin ? ` • 📍 ${cleanPin}` : ""}`;

  const filterInput = document.getElementById("quick-delete-filter-input");
  if (filterInput) filterInput.value = "";
  document
    .getElementById("clear-quick-delete-filter-btn")
    ?.classList.add("hidden");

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

  const title = isCurrentUserAdmin
    ? `Admin: Delete ${count} ${count === 1 ? "Address" : "Addresses"}?`
    : `Request Deletion of ${count} ${count === 1 ? "Address" : "Addresses"}?`;

  const message = isCurrentUserAdmin
    ? `This will immediately delete ${count} selected ${
        count === 1 ? "address" : "addresses"
      } from ${activeQuickDeleteOffice.office}.${safetyNote} Continue?`
    : `This will submit ${count} deletion ${
        count === 1 ? "request" : "requests"
      } for ${
        activeQuickDeleteOffice.office
      } to the community for approval.${safetyNote}`;

  const btnText = isCurrentUserAdmin ? "Delete Instantly" : "Submit Requests";

  showCustomConfirm(title, message, btnText, () => {
    executeQuickDeleteModal();
  });
}

async function executeQuickDeleteModal() {
  if (!(await ensureOnline("Connect to internet to save changes."))) return;

  const idsToDelete = Array.from(activeQuickDeleteSelectedIds);
  if (idsToDelete.length === 0) return;

  const {
    data: { session },
  } = await supabaseClient.auth.getSession();

  if (!session || !session.user) {
    closeQuickDeleteModal();
    checkUserSession();
    return alert("Your session has expired. Please sign in again.");
  }

  const submitBtn = document.getElementById("quick-delete-submit-btn");
  const submitBtnContent = document.getElementById(
    "quick-delete-submit-btn-content"
  );

  submitBtn.classList.add("is-loading");
  submitBtn.disabled = true;
  submitBtnContent.innerHTML = `
      <div class="btn-spinner"></div>
      <span>Deleting...</span>
    `;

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

      idsToDelete.forEach((id) => removeLocalPostOffice(id));
      invalidateApprovalsCache();

      submitBtn.classList.remove("is-loading");
      submitBtn.classList.add("is-success");
      submitBtnContent.innerHTML = `
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
            <polyline class="checkmark-path" points="20 6 9 17 4 12"></polyline>
          </svg>
          <span>Deleted!</span>
        `;
      showToast(
        `🗑️ Admin: Deleted ${idsToDelete.length} ${
          idsToDelete.length === 1 ? "address" : "addresses"
        } from ${activeQuickDeleteOffice.office}.`
      );
    } else {
      const { error } = await supabaseClient
        .from("edit_requests")
        .insert(payloads);
      if (error) throw error;

      invalidateApprovalsCache();

      submitBtn.classList.remove("is-loading");
      submitBtn.classList.add("is-success");
      submitBtnContent.innerHTML = `
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
            <polyline class="checkmark-path" points="20 6 9 17 4 12"></polyline>
          </svg>
          <span>Submitted!</span>
        `;
      showToast(
        `📝 ${idsToDelete.length} deletion ${
          idsToDelete.length === 1 ? "request" : "requests"
        } submitted for approval!`
      );
    }

    setTimeout(() => {
      closeQuickDeleteModal();
    }, 650);
  } catch (err) {
    submitBtn.classList.remove("is-loading", "is-success");
    submitBtn.disabled = false;
    submitBtnContent.innerHTML = getQuickDeleteBtnDefaultHTML(
      idsToDelete.length
    );
    alert("Error deleting addresses: " + err.message);
  }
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

  const prevPriority = Number(cachedPostOffices[idx].priority);
  if (prevPriority !== -1) {
    closeAllDirectoryActionTrays();
    return;
  }

  cachedPostOffices[idx].priority = 0;
  updateSearchIndexRow(cachedPostOffices[idx]);
  persistPostOfficeCache();

  closeAllDirectoryActionTrays();
  refreshSearchInPlace();
  refreshDirectoryInPlace();
  if (typeof onLearnDatabaseUpdated === "function") onLearnDatabaseUpdated();
  if (typeof highlightUpdatedRecord === "function") {
    highlightUpdatedRecord(recordId);
  }
  showToast("✅ Address marked as Verified", "success");

  try {
    await ensureSupabaseReady();
    const { error } = await supabaseClient.rpc("verify_post_office_addresses", {
      target_ids: [Number(recordId)],
    });
    if (error) throw error;
  } catch (err) {
    const rollbackRow = cachedPostOffices.find(
      (r) => String(r.id) === String(recordId)
    );
    if (rollbackRow) {
      rollbackRow.priority = prevPriority;
      updateSearchIndexRow(rollbackRow);
      persistPostOfficeCache();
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

  const rawPrev = Number(cachedPostOffices[idx].priority);
  const prevPriority = rawPrev >= 1 ? 1 : rawPrev === -1 ? -1 : 0;
  const nextPriority = prevPriority === 1 ? 0 : 1;

  // Optimistic local update
  cachedPostOffices[idx].priority = nextPriority;
  updateSearchIndexRow(cachedPostOffices[idx]);
  persistPostOfficeCache();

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

  showToast(
    nextPriority === 1
      ? "⚡ Marked as Priority (shared with all staff)"
      : "Removed from Priority",
    nextPriority === 1 ? "success" : "info"
  );

  try {
    await ensureSupabaseReady();
    const numericId = Number(recordId);
    const { error } = await supabaseClient.rpc("update_address_priorities", {
      promote_ids: nextPriority === 1 ? [numericId] : [],
      demote_ids: nextPriority === 0 ? [numericId] : [],
    });
    if (error) throw error;
  } catch (err) {
    // Rollback on failure
    const rollbackRow = cachedPostOffices.find(
      (r) => String(r.id) === String(recordId)
    );
    if (rollbackRow) {
      rollbackRow.priority = prevPriority;
      updateSearchIndexRow(rollbackRow);
      persistPostOfficeCache();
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

  activeQuickPriorityDraft.forEach((idStr) => {
    if (!activeQuickPriorityInitial.has(idStr)) {
      promoteIds.push(Number(idStr));
    }
  });

  activeQuickPriorityInitial.forEach((idStr) => {
    if (!activeQuickPriorityDraft.has(idStr)) {
      demoteIds.push(Number(idStr));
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
  if (activeQuickPriorityFilters.size === 0) return true;
  const { isOffice, isPriority, isUnverified, isRegular } =
    getDirectoryItemFlags(item);
  if (activeQuickPriorityFilters.has("office") && isOffice) return true;
  if (activeQuickPriorityFilters.has("priority") && isPriority) return true;
  if (activeQuickPriorityFilters.has("regular") && isRegular) return true;
  if (activeQuickPriorityFilters.has("unverified") && isUnverified) return true;
  return false;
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
  let allCount = 0;
  let officeCount = 0;
  let priorityCount = 0;
  let regularCount = 0;
  let unverifiedCount = 0;

  for (let i = 0; i < textMatchedItems.length; i++) {
    allCount++;
    const { isOffice, isPriority, isRegular, isUnverified } =
      getDirectoryItemFlags(textMatchedItems[i]);
    if (isOffice) officeCount++;
    if (isPriority) priorityCount++;
    if (isRegular) regularCount++;
    if (isUnverified) unverifiedCount++;
  }

  const setTxt = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.textContent = val;
  };

  setTxt("qp-count-all", allCount);
  setTxt("qp-count-office", officeCount);
  setTxt("qp-count-priority", priorityCount);
  setTxt("qp-count-regular", regularCount);
  setTxt("qp-count-unverified", unverifiedCount);

  const isAll = activeQuickPriorityFilters.size === 0;
  document.getElementById("qp-chip-all")?.classList.toggle("active", isAll);

  const syncChip = (id, key, count) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.classList.toggle("active", activeQuickPriorityFilters.has(key));
    el.classList.toggle("is-empty", count === 0);
  };

  syncChip("qp-chip-office", "office", officeCount);
  syncChip("qp-chip-priority", "priority", priorityCount);
  syncChip("qp-chip-regular", "regular", regularCount);
  syncChip("qp-chip-unverified", "unverified", unverifiedCount);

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

  const buildChipsBlock = (label, items, prefix, extraCls = "") => {
    if (items.length === 0) return "";
    const MAX = 30;
    const chips = items
      .slice(0, MAX)
      .map(
        (it) =>
          `<span class="confirm-chip ${extraCls}">${prefix}${escapeHTML(
            it.Address
          )}</span>`
      )
      .join("");
    const extra =
      items.length > MAX
        ? `<span class="confirm-chip">+${items.length - MAX} more</span>`
        : "";
    return `
      <div class="confirm-chips-section">
        <span class="confirm-chips-label">${escapeHTML(label)}</span>
        <div class="confirm-chips-wrap">${chips}${extra}</div>
      </div>`;
  };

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

    ${buildChipsBlock(
      `Marking as ⚡ Priority (+${promotedItems.length})`,
      promotedItems,
      "⚡ ",
      "is-dup"
    )}
    ${buildChipsBlock(
      `Removing from Priority (-${demotedItems.length})`,
      demotedItems,
      "• "
    )}

    <div class="confirm-callout is-info">
      🌐 <strong>Shared Update:</strong> Priority ranking updates immediately for all DakMitra staff.
    </div>
  `;

  showCustomConfirm(
    "Confirm Priority Changes",
    "Review the priority updates before saving.",
    `Save ${totalChanges} ${totalChanges === 1 ? "Change" : "Changes"}`,
    () => {
      executeQuickPrioritySave({ promoteIds, demoteIds });
    },
    { tone: "priority", bodyHtml }
  );
}

async function executeQuickPrioritySave({ promoteIds, demoteIds }) {
  const totalChanges = promoteIds.length + demoteIds.length;
  if (totalChanges === 0) return;

  const saveBtn = document.getElementById("quick-priority-save-btn");
  const saveBtnContent = document.getElementById(
    "quick-priority-save-btn-content"
  );

  // Lock immediately to prevent taps during ensureOnline()
  saveBtn.classList.add("is-loading");
  saveBtn.disabled = true;
  saveBtnContent.innerHTML = `<div class="btn-spinner"></div><span>Saving...</span>`;

  if (!(await ensureOnline("Connect to internet to save priority changes."))) {
    saveBtn.classList.remove("is-loading");
    saveBtn.disabled = false;
    saveBtnContent.innerHTML = getQuickPrioritySaveBtnHTML(totalChanges);
    return;
  }

  try {
    const { data: updatedCount, error } = await supabaseClient.rpc(
      "update_address_priorities",
      {
        promote_ids: promoteIds,
        demote_ids: demoteIds,
      }
    );
    if (error) throw error;

    // Update local cache
    const promoteSet = new Set(promoteIds.map(String));
    const demoteSet = new Set(demoteIds.map(String));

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
    refreshSearchInPlace();
    refreshDirectoryInPlace();
    if (typeof onLearnDatabaseUpdated === "function") onLearnDatabaseUpdated();

    if (typeof updatedCount === "number" && updatedCount !== totalChanges) {
      showToast(
        `⚠️ Server updated ${updatedCount} of ${totalChanges}. Syncing latest state...`,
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

    saveBtn.classList.remove("is-loading");
    saveBtn.classList.add("is-success");
    saveBtnContent.innerHTML = `
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
        <polyline class="checkmark-path" points="20 6 9 17 4 12"></polyline>
      </svg>
      <span>Saved!</span>
    `;

    setTimeout(() => {
      closeQuickPriorityModal();
    }, 600);
  } catch (err) {
    saveBtn.classList.remove("is-loading", "is-success");
    saveBtn.disabled = false;
    saveBtnContent.innerHTML = getQuickPrioritySaveBtnHTML(totalChanges);
    alert("Error updating priorities: " + err.message);
  }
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

  activeQuickVerifyDraft.forEach((idStr) => {
    if (!activeQuickVerifyInitial.has(idStr)) {
      verifyIds.push(Number(idStr));
    }
  });

  activeQuickVerifyInitial.forEach((idStr) => {
    if (!activeQuickVerifyDraft.has(idStr)) {
      unverifyIds.push(Number(idStr));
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
  if (activeQuickVerifyFilters.size === 0) return true;
  const { isOffice, isPriority, isUnverified, isRegular } =
    getDirectoryItemFlags(item);
  if (activeQuickVerifyFilters.has("office") && isOffice) return true;
  if (activeQuickVerifyFilters.has("priority") && isPriority) return true;
  if (activeQuickVerifyFilters.has("regular") && isRegular) return true;
  if (activeQuickVerifyFilters.has("unverified") && isUnverified) return true;
  return false;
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
  let allCount = 0;
  let officeCount = 0;
  let priorityCount = 0;
  let regularCount = 0;
  let unverifiedCount = 0;

  for (let i = 0; i < textMatchedItems.length; i++) {
    allCount++;
    const { isOffice, isPriority, isRegular, isUnverified } =
      getDirectoryItemFlags(textMatchedItems[i]);
    if (isOffice) officeCount++;
    if (isPriority) priorityCount++;
    if (isRegular) regularCount++;
    if (isUnverified) unverifiedCount++;
  }

  const setTxt = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.textContent = val;
  };

  setTxt("qv-count-all", allCount);
  setTxt("qv-count-office", officeCount);
  setTxt("qv-count-priority", priorityCount);
  setTxt("qv-count-regular", regularCount);
  setTxt("qv-count-unverified", unverifiedCount);

  const isAll = activeQuickVerifyFilters.size === 0;
  document.getElementById("qv-chip-all")?.classList.toggle("active", isAll);

  const syncChip = (id, key, count) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.classList.toggle("active", activeQuickVerifyFilters.has(key));
    el.classList.toggle("is-empty", count === 0);
  };

  syncChip("qv-chip-office", "office", officeCount);
  syncChip("qv-chip-priority", "priority", priorityCount);
  syncChip("qv-chip-regular", "regular", regularCount);
  syncChip("qv-chip-unverified", "unverified", unverifiedCount);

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

  const buildChipsBlock = (label, items, prefix, extraCls = "") => {
    if (items.length === 0) return "";
    const MAX = 30;
    const chips = items
      .slice(0, MAX)
      .map(
        (it) =>
          `<span class="confirm-chip ${extraCls}">${prefix}${escapeHTML(
            it.Address
          )}</span>`
      )
      .join("");
    const extra =
      items.length > MAX
        ? `<span class="confirm-chip">+${items.length - MAX} more</span>`
        : "";
    return `
      <div class="confirm-chips-section">
        <span class="confirm-chips-label">${escapeHTML(label)}</span>
        <div class="confirm-chips-wrap">${chips}${extra}</div>
      </div>`;
  };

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
        <strong style="color:var(--success-text);">+${verifyIds.length}</strong>
      </div>
      <div class="confirm-stat-tile">
        <span>Unverifying</span>
        <strong style="color:${
          unverifyIds.length > 0 ? "#dc2626" : "var(--text)"
        };">-${unverifyIds.length}</strong>
      </div>
    </div>

    ${buildChipsBlock(
      `Marking as ✓ Verified (+${verifyItems.length})`,
      verifyItems,
      "✓ "
    )}
    ${buildChipsBlock(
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

  showCustomConfirm(
    title,
    message,
    `Save ${totalChanges} ${totalChanges === 1 ? "Change" : "Changes"}`,
    () => {
      executeQuickVerifySave({ verifyIds, unverifyIds });
    },
    { tone: isUnverifyOnly ? "danger" : "verify", bodyHtml }
  );
}

async function executeQuickVerifySave({ verifyIds, unverifyIds }) {
  const totalChanges = verifyIds.length + unverifyIds.length;
  if (totalChanges === 0) return;

  const saveBtn = document.getElementById("quick-verify-save-btn");
  const saveBtnContent = document.getElementById(
    "quick-verify-save-btn-content"
  );

  saveBtn.classList.add("is-loading");
  saveBtn.disabled = true;
  saveBtnContent.innerHTML = `<div class="btn-spinner"></div><span>Saving...</span>`;

  if (
    !(await ensureOnline("Connect to internet to save verification changes."))
  ) {
    saveBtn.classList.remove("is-loading");
    saveBtn.disabled = false;
    saveBtnContent.innerHTML = getQuickVerifySaveBtnHTML(totalChanges);
    return;
  }

  try {
    const { data: updatedCount, error } = await supabaseClient.rpc(
      "update_address_verifications",
      {
        verify_ids: verifyIds,
        unverify_ids: unverifyIds,
      }
    );
    if (error) throw error;

    const verifySet = new Set(verifyIds.map(String));
    const unverifySet = new Set(unverifyIds.map(String));

    cachedPostOffices.forEach((row) => {
      const idStr = String(row.id);
      if (verifySet.has(idStr) && Number(row.priority) === -1) {
        row.priority = 0;
        updateSearchIndexRow(row);
      } else if (
        unverifySet.has(idStr) &&
        Number(row.priority) === 0 &&
        !detectOfficeType(row.Address)
      ) {
        row.priority = -1;
        updateSearchIndexRow(row);
      }
    });

    persistPostOfficeCache();
    refreshSearchInPlace();
    refreshDirectoryInPlace();
    if (typeof onLearnDatabaseUpdated === "function") onLearnDatabaseUpdated();

    if (typeof updatedCount === "number" && updatedCount !== totalChanges) {
      showToast(
        `⚠️ Server updated ${updatedCount} of ${totalChanges}. Syncing latest state...`,
        "warning"
      );
      await fetchAllPostOffices(true);
    } else if (verifyIds.length > 0 && unverifyIds.length > 0) {
      showToast(
        `✅ Verified ${verifyIds.length} & unverified ${unverifyIds.length} in ${activeQuickVerifyOffice.office}!`,
        "success"
      );
    } else if (verifyIds.length > 0) {
      showToast(
        `✅ Verified ${verifyIds.length} ${
          verifyIds.length === 1 ? "address" : "addresses"
        } in ${activeQuickVerifyOffice.office}!`,
        "success"
      );
    } else {
      showToast(
        `↩️ Unverified ${unverifyIds.length} ${
          unverifyIds.length === 1 ? "address" : "addresses"
        } in ${activeQuickVerifyOffice.office}!`,
        "info"
      );
    }

    saveBtn.classList.remove("is-loading");
    saveBtn.classList.add("is-success");
    saveBtnContent.innerHTML = `
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
        <polyline class="checkmark-path" points="20 6 9 17 4 12"></polyline>
      </svg>
      <span>Saved!</span>
    `;

    setTimeout(() => {
      closeQuickVerifyModal();
    }, 600);
  } catch (err) {
    saveBtn.classList.remove("is-loading", "is-success");
    saveBtn.disabled = false;
    saveBtnContent.innerHTML = getQuickVerifySaveBtnHTML(totalChanges);
    alert("Error updating verifications: " + err.message);
  }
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
};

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
  updateDirectoryDuplicatesBadge();
}

function updateDirectoryDuplicatesBadge() {
  const pill = document.getElementById("dir-duplicates-count-pill");
  const btn = document.getElementById("dir-duplicates-btn");
  if (!pill || !btn) return;

  const groups = buildCrossOfficeDuplicateGroups();
  const unresolvedCount = groups.filter((g) => !g.isReviewed).length;
  pill.textContent = String(unresolvedCount);
  btn.classList.toggle("has-duplicates", unresolvedCount > 0);
  refreshDuplicatesModalIfOpen();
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

  const q = (document.getElementById("dup-office-filter")?.value || "")
    .trim()
    .toLowerCase();
  const officeCounts = getDuplicatesOfficeCountsMap();
  const activeLower = dupModalState.officeFilter.toLowerCase();

  const matched = Array.from(officeCounts.entries())
    .filter(([off]) => !q || off.toLowerCase().includes(q))
    .sort((a, b) => a[0].localeCompare(b[0]));

  if (matched.length === 0) {
    listEl.innerHTML = `<div style="text-align: center; padding: 12px 8px; font-size: 12.5px; color: var(--text-light);">No matching offices found.</div>`;
    return;
  }

  const allBtnHtml = !q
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
    .map(([off, cnt]) => {
      const isSel = off.toLowerCase() === activeLower;
      return `
        <button
          type="button"
          class="dup-office-option ${isSel ? "is-selected" : ""}"
          onclick="selectDuplicatesOffice('${escapeForOnclick(off)}')"
        >
          <span class="dup-office-option-name">🏢 ${escapeHTML(off)}</span>
          <span class="dup-office-option-count">${cnt}</span>
        </button>`;
    })
    .join("");

  listEl.innerHTML = allBtnHtml + itemsHtml;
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
  if (filterInput) filterInput.value = "";

  if (navigator.vibrate) navigator.vibrate(15);
  renderCrossOfficeDuplicatesModal(true, true);
}

function clearDuplicatesOfficeFilter() {
  dupModalState.officeFilter = "";
  dupModalState.visibleLimit = DUP_MODAL_PAGE_SIZE;
  const filterInput = document.getElementById("dup-office-filter");
  if (filterInput) filterInput.value = "";

  if (navigator.vibrate) navigator.vibrate(15);
  renderCrossOfficeDuplicatesModal(true, true);
}

function openCrossOfficeDuplicatesModal(preselectOffice = "") {
  closeAllDirectoryActionTrays();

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

  buildCrossOfficeDuplicateGroups();
  renderCrossOfficeDuplicatesModal(true, true);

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
  if (searchEl) searchEl.value = "";
  if (officeEl) officeEl.value = "";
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
    const { data, error } = await supabaseClient.rpc(
      "resolve_cross_office_duplicate",
      {
        p_match_key: group.matchKey,
        p_match_type: group.matchType,
        p_status: status,
        p_office_ids: group.officeIds,
        p_note: note || null,
      }
    );
    if (error) throw error;

    if (
      data?.resolution &&
      typeof upsertLocalDuplicateResolution === "function"
    ) {
      upsertLocalDuplicateResolution(data.resolution);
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
    showToast("↩️ Review undone — moved back to Unresolved.", "info");
  } catch (err) {
    alert("Failed to undo review: " + err.message);
  }
}
