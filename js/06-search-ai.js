// =========================================================
// 06-SEARCH-AI.JS — Search, Filters, Voice/TTS, AI & Export
// =========================================================

// --- UNIVERSAL SEARCH FILTER CHIPS (Saved, Verified, Ref AND-Qualifiers & Subtypes) ---
let searchActiveFilters = new Set();
let searchRefOnly = false;
let searchFavOnly = false;
let searchUnfilteredResults = [];

function getSavedFavoriteIdSet() {
  const favs = getSafeStorage(FAV_KEY);
  const idSet = new Set();
  for (let i = 0; i < favs.length; i++) {
    const id = favs[i]?.id;
    if (id !== undefined && id !== null && String(id) !== "") {
      idSet.add(String(id));
    }
  }
  return idSet;
}

function hasActiveSearchUniversalFilter() {
  return searchActiveFilters.size > 0 || searchRefOnly || searchFavOnly;
}

function hasActiveSearchQueryOrOptions() {
  const rawInput = document.getElementById("search-input")?.value.trim() || "";
  const filterVal =
    document.querySelector('input[name="searchFilter"]:checked')?.value ||
    "address";
  const filterOffice = getLockedOfficeInputValue("filter-office");
  const filterPin = document.getElementById("filter-pin")?.value.trim() || "";
  return Boolean(
    rawInput ||
      filterVal !== "address" ||
      filterOffice ||
      filterPin ||
      window.activeSmartOfficeFilter
  );
}

function updateSearchUniversalFilterUI(sourceResults = null) {
  const rawSource = Array.isArray(sourceResults)
    ? sourceResults
    : searchUnfilteredResults.length > 0
    ? searchUnfilteredResults
    : cachedPostOffices || [];

  const items =
    rawSource.length > 0 && rawSource[0]?.item
      ? rawSource.map((r) => r.item)
      : rawSource;

  const favIdSet = getSavedFavoriteIdSet();
  const checkRef = typeof hasPostOfficeRef === "function";
  let favCount = 0;
  const favItems = [];

  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    if (!favIdSet.has(String(it?.id))) continue;
    favItems.push(it);
    if (!searchRefOnly || (checkRef && hasPostOfficeRef(it?.id))) {
      favCount++;
    }
  }

  const counts = computeUniversalFilterCounts(
    searchFavOnly ? favItems : items,
    searchRefOnly
  );
  const setTxt = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.textContent = String(val);
  };

  setTxt("search-count-all", items.length);
  setTxt("search-count-fav", favCount);
  setTxt("search-count-verified", counts.verified);
  setTxt("search-count-ref", counts.ref);
  setTxt("search-count-office", counts.office);
  setTxt("search-count-priority", counts.priority);
  setTxt("search-count-regular", counts.regular);
  setTxt("search-count-unverified", counts.unverified);

  const isAll = !hasActiveSearchUniversalFilter();
  document.getElementById("search-chip-all")?.classList.toggle("active", isAll);
  document
    .getElementById("search-chip-fav")
    ?.classList.toggle("active", searchFavOnly);
  document
    .getElementById("search-chip-verified")
    ?.classList.toggle("active", searchActiveFilters.has("verified"));
  document
    .getElementById("search-chip-ref")
    ?.classList.toggle("active", searchRefOnly);
  document
    .getElementById("search-chip-office")
    ?.classList.toggle("active", searchActiveFilters.has("office"));
  document
    .getElementById("search-chip-priority")
    ?.classList.toggle("active", searchActiveFilters.has("priority"));
  document
    .getElementById("search-chip-regular")
    ?.classList.toggle("active", searchActiveFilters.has("regular"));
  document
    .getElementById("search-chip-unverified")
    ?.classList.toggle("active", searchActiveFilters.has("unverified"));

  syncSearchMyOfficeChipUI();

  const resetBtn = document.getElementById("search-filter-reset-btn");
  const hasSearch = hasActiveSearchQueryOrOptions();

  if (resetBtn) {
    if (isAll && !hasSearch) {
      resetBtn.classList.add("hidden");
    } else {
      if (!isAll) {
        resetBtn.textContent = "Reset";
        resetBtn.title = "Reset Search filter chips";
        resetBtn.onclick = () => resetSearchUniversalFilters(true);
      } else {
        resetBtn.textContent = "Clear";
        resetBtn.title = "Clear search and filters";
        resetBtn.onclick = resetAllSearchAndFilters;
      }
      resetBtn.classList.remove("hidden");
    }
  }
}

function applyBootSnapshotFilterCounts(counts) {
  if (!counts || typeof counts !== "object") return;
  const setTxt = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.textContent = String(val ?? 0);
  };
  setTxt("search-count-all", counts.all);
  setTxt("search-count-fav", getSavedFavoriteIdSet().size);
  setTxt("search-count-verified", counts.verified);
  setTxt("search-count-ref", counts.ref);
  setTxt("search-count-office", counts.office);
  setTxt("search-count-priority", counts.priority);
  setTxt("search-count-regular", counts.regular);
  setTxt("search-count-unverified", counts.unverified);
  syncSearchMyOfficeChipUI();
}

function toggleSearchFilterChip(type) {
  if (typeof closeAllDirectoryActionTrays === "function") {
    closeAllDirectoryActionTrays();
  }
  if (type === "fav") {
    searchFavOnly = !searchFavOnly;
  } else {
    if (type === "all") searchFavOnly = false;
    searchRefOnly = toggleUniversalRecordFilter(
      type,
      searchActiveFilters,
      searchRefOnly
    );
  }
  if (typeof dmFeedback === "function") dmFeedback("tap");
  triggerSearch(false, { isTyping: true });
}

function syncSearchMyOfficeChipUI() {
  const chip = document.getElementById("search-chip-my-office");
  if (!chip) return;
  const myOffName =
    typeof getTrackedOfficeName === "function" ? getTrackedOfficeName() : "";
  chip.classList.toggle("hidden", !myOffName);
  if (!myOffName) {
    chip.classList.remove("active");
    return;
  }

  const curOff = getLockedOfficeInputValue("filter-office");
  const smartOff = window.activeSmartOfficeFilter?.office || "";
  const isMyOff =
    curOff.toLowerCase() === myOffName.toLowerCase() ||
    (!curOff && smartOff.toLowerCase() === myOffName.toLowerCase());

  chip.classList.toggle("active", isMyOff);
  chip.title = isMyOff
    ? `Showing ${myOffName} — tap to clear`
    : `Filter results to ${myOffName}`;
}

function toggleSearchMyOfficeChip() {
  const myOffName =
    typeof getTrackedOfficeName === "function" ? getTrackedOfficeName() : "";
  if (!myOffName) return;

  if (typeof closeAllDirectoryActionTrays === "function") {
    closeAllDirectoryActionTrays();
  }
  closeAllDropdowns();
  document.getElementById("advanced-filters-panel")?.classList.add("hidden");
  document.getElementById("search-history-panel")?.classList.add("hidden");

  const offInput = document.getElementById("filter-office");
  const clearBtn = document.getElementById("clear-office-btn");
  const curOff = getLockedOfficeInputValue(offInput);
  const smartOff = window.activeSmartOfficeFilter?.office || "";

  if (curOff.toLowerCase() === myOffName.toLowerCase()) {
    setOfficeInputLocked(offInput, false, "", clearBtn);
  } else if (!curOff && smartOff.toLowerCase() === myOffName.toLowerCase()) {
    if (navigator.vibrate) navigator.vibrate(18);
    removeSingleFilter("smart-office");
    return;
  } else {
    if (window.activeSmartOfficeFilter) {
      const searchEl = document.getElementById("search-input");
      if (searchEl) {
        searchEl.value = window.activeCleanSearchQuery || "";
        toggleClearBtn("search-input", "clear-search-btn");
      }
      window.activeSmartOfficeFilter = null;
    }
    setOfficeInputLocked(offInput, true, myOffName, clearBtn);
  }

  if (navigator.vibrate) navigator.vibrate(18);
  triggerSearch(false, { isTyping: true });
}

function resetSearchUniversalFilters(shouldRefresh = true) {
  if (typeof closeAllDirectoryActionTrays === "function") {
    closeAllDirectoryActionTrays();
  }
  searchActiveFilters.clear();
  searchRefOnly = false;
  searchFavOnly = false;
  if (shouldRefresh) {
    if (navigator.vibrate) navigator.vibrate(18);
    triggerSearch(false, { isTyping: true });
  }
}

function resetAllSearchAndFilters() {
  if (typeof closeAllDirectoryActionTrays === "function") {
    closeAllDirectoryActionTrays();
  }
  stopActiveVoiceSearch();
  clearTimeout(aiSearchDebounceTimer);
  aiLatestRequestId++;
  if (aiActiveAbortController) {
    aiActiveAbortController.abort();
    aiActiveAbortController = null;
  }
  document.getElementById("force-ai-search-btn")?.classList.remove("loading");

  clearTimeout(searchHistorySaveTimer);
  searchHistorySaveTimer = null;
  lastCommittedSearchTerm = "";

  clearTimeout(searchQuotaTimer);
  searchQuotaTimer = null;
  lastTrackedSearchLookupKey = "";

  searchActiveFilters.clear();
  searchRefOnly = false;
  searchFavOnly = false;
  if (typeof activeSearchDistricts !== "undefined") {
    activeSearchDistricts.clear();
    if (typeof renderSearchScopeBar === "function") renderSearchScopeBar();
  }
  window.activeCleanSearchQuery = "";

  clearAllSearchFilters(false);

  const searchInput = document.getElementById("search-input");
  if (searchInput) searchInput.value = "";
  document.getElementById("clear-search-btn")?.classList.add("hidden");

  document.getElementById("advanced-filters-panel")?.classList.add("hidden");
  document.getElementById("search-history-panel")?.classList.add("hidden");
  closeAllDropdowns();

  if (navigator.vibrate) navigator.vibrate(18);
  window.searchDisplayLimit = SEARCH_INITIAL_LIMIT;
  triggerSearch(true, { isTyping: true });

  if (typeof setSearchHeroCollapsed === "function") {
    setSearchHeroCollapsed(false, true);
  }
  if (searchInput) {
    try {
      searchInput.focus({ preventScroll: true });
    } catch (_) {
      searchInput.focus();
    }
  }
}

// --- VIEW MODE & FILTER CONTROLS ---
function setViewMode(mode, shouldRender = true) {
  viewMode = mode;
  document
    .getElementById("view-list-btn")
    .classList.toggle("active", mode === "list");
  document
    .getElementById("view-table-btn")
    .classList.toggle("active", mode === "table");
  document
    .getElementById("view-mode-switch")
    ?.classList.toggle("is-table", mode === "table");
  if (shouldRender) renderResults();
}

function toggleAdvancedFilters() {
  const panel = document.getElementById("advanced-filters-panel");
  const willOpen = panel.classList.contains("hidden");
  panel.classList.toggle("hidden");
  if (willOpen && typeof ensureFeatureScript === "function") {
    ensureFeatureScript("js/08-records-upload.js");
  }
}

function toggleClearBtn(inputId, btnId) {
  const input = document.getElementById(inputId);
  const clearBtn = document.getElementById(btnId);
  if (input.value.length > 0) clearBtn.classList.remove("hidden");
  else clearBtn.classList.add("hidden");
}

function clearFilterInput(inputId, btnId) {
  const input = document.getElementById(inputId);
  const btn = document.getElementById(btnId);
  if (inputId === "filter-office") {
    setOfficeInputLocked(input, false, "", btn);
  } else {
    if (input) input.value = "";
    btn?.classList.add("hidden");
  }
  triggerSearch();

  if (inputId === "filter-office" && input) {
    input.focus();
    handleSearchOfficeFilterInput(input);
  }
}

// --- ACTIVE SEARCH FILTER VISUAL INDICATORS ---
function updateActiveFilterIndicators() {
  const filterVal =
    document.querySelector('input[name="searchFilter"]:checked')?.value ||
    "address";
  const filterOffice = getLockedOfficeInputValue("filter-office");
  const filterPin = document.getElementById("filter-pin")?.value.trim() || "";
  const cleanAddrQuery = (window.activeCleanSearchQuery || "").trim();
  const showAddressPill = Boolean(
    cleanAddrQuery && filterVal !== "pin" && filterVal !== "office"
  );

  const activeFilters = [];
  let filterCount = 0;

  if (filterVal !== "address") {
    const labels = {
      all: "All Fields",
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
  if (window.activeSmartOfficeFilter) {
    activeFilters.push({
      type: "smart-office",
      label: `🏢 ${window.activeSmartOfficeFilter.office} (${window.activeSmartOfficeFilter.suffix})`,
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

  const toggleBtn = document.getElementById("advanced-filter-toggle-btn");
  const bar = document.getElementById("active-filters-bar");
  const searchWrapper = document.querySelector(
    "#view-search .search-bar-modern .search-input-wrapper"
  );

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
              onclick="removeSingleFilter('${f.type}')"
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
            </span>
          `
      )
      .join("");

    if (filterCount > 1) {
      html += `<button type="button" class="clear-all-filters-pill" onclick="clearAllSearchFilters()">Clear all</button>`;
    }

    bar.innerHTML = html;
    bar.classList.remove("hidden");
  }
}

function removeSingleFilter(type) {
  if (type === "address") {
    stopActiveVoiceSearch();
    clearTimeout(aiSearchDebounceTimer);
    if (aiActiveAbortController) {
      aiActiveAbortController.abort();
      aiActiveAbortController = null;
    }

    const searchEl = document.getElementById("search-input");
    if (searchEl) {
      searchEl.value = window.activeSmartOfficeFilter?.suffix
        ? `${window.activeSmartOfficeFilter.suffix} `
        : "";
      toggleClearBtn("search-input", "clear-search-btn");
    }
    window.activeCleanSearchQuery = "";
    if (navigator.vibrate) navigator.vibrate(15);
    triggerSearch(false, { isTyping: true });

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
      'input[name="searchFilter"][value="address"]'
    );
    if (defaultRadio) defaultRadio.checked = true;
  } else if (type === "office") {
    setOfficeInputLocked(
      document.getElementById("filter-office"),
      false,
      "",
      document.getElementById("clear-office-btn")
    );
  } else if (type === "pin") {
    const el = document.getElementById("filter-pin");
    if (el) {
      el.value = "";
      window.syncInputClearButton?.(el);
    }
  } else if (type === "smart-office") {
    const searchEl = document.getElementById("search-input");
    if (searchEl && window.activeCleanSearchQuery !== undefined) {
      searchEl.value = window.activeCleanSearchQuery;
      toggleClearBtn("search-input", "clear-search-btn");
    }
    window.activeSmartOfficeFilter = null;
  }

  triggerSearch();
}

function clearAllSearchFilters(shouldRefresh = true) {
  const defaultRadio = document.querySelector(
    'input[name="searchFilter"][value="address"]'
  );
  if (defaultRadio) defaultRadio.checked = true;

  const offEl = document.getElementById("filter-office");
  const pinEl = document.getElementById("filter-pin");
  setOfficeInputLocked(
    offEl,
    false,
    "",
    document.getElementById("clear-office-btn")
  );
  if (pinEl) {
    pinEl.value = "";
    window.syncInputClearButton?.(pinEl);
  }

  if (window.activeSmartOfficeFilter) {
    if (shouldRefresh) {
      const searchEl = document.getElementById("search-input");
      if (searchEl) {
        searchEl.value = window.activeCleanSearchQuery || "";
        toggleClearBtn("search-input", "clear-search-btn");
      }
    }
    window.activeSmartOfficeFilter = null;
  }

  if (shouldRefresh) {
    triggerSearch();
    showToast("🧹 All search filters cleared");
  }
}

// --- RECENT SEARCH HISTORY ---
function loadSearchHistory() {
  const history = getSafeStorage(HISTORY_KEY);
  const targets = [
    {
      toggleBtn: document.getElementById("history-toggle-btn"),
      chipsDiv: document.getElementById("search-history-chips"),
      handler: "applyHistorySearch",
    },
    {
      toggleBtn: document.getElementById("dir-history-toggle-btn"),
      chipsDiv: document.getElementById("dir-search-history-chips"),
      handler: "applyDirectoryHistorySearch",
    },
  ];

  targets.forEach(({ toggleBtn, chipsDiv, handler }) => {
    if (history.length === 0) {
      toggleBtn?.classList.add("hidden");
      if (chipsDiv) chipsDiv.innerHTML = "";
      return;
    }

    toggleBtn?.classList.remove("hidden");
    if (chipsDiv) {
      chipsDiv.innerHTML = history
        .map(
          (term) =>
            `<button type="button" class="badge" style="cursor: pointer;" onclick="${handler}('${escapeForOnclick(
              term
            )}')">${escapeHTML(term)}</button>`
        )
        .join("");
    }
  });
}

function toggleSearchHistory() {
  document.getElementById("search-history-panel").classList.toggle("hidden");
}

function applyHistorySearch(term) {
  document.getElementById("search-input").value = term;
  document.getElementById("clear-search-btn").classList.remove("hidden");
  document.getElementById("search-history-panel").classList.add("hidden");
  triggerSearch();
}

function saveSearchTerm(term) {
  if (!term || term.trim().length < 3) return;
  let history = getSafeStorage(HISTORY_KEY);
  const newTermLower = term.toLowerCase().trim();

  history = history.filter((t) => t.toLowerCase() !== newTermLower);
  if (history.length > 0) {
    const lastTermLower = history[0].toLowerCase();
    if (
      newTermLower.startsWith(lastTermLower) ||
      lastTermLower.startsWith(newTermLower)
    ) {
      history[0] = term.trim();
      localStorage.setItem(HISTORY_KEY, JSON.stringify(history));
      loadSearchHistory();
      return;
    }
  }

  history.unshift(term.trim());
  if (history.length > 5) history.pop();
  localStorage.setItem(HISTORY_KEY, JSON.stringify(history));
  loadSearchHistory();
}

// --- VOICE SEARCH & INDIAN-ACCENT TTS ---
let preferredIndianVoice = null;

function loadIndianVoice() {
  const voices = window.speechSynthesis.getVoices();
  if (voices.length === 0) return;
  preferredIndianVoice =
    voices.find((v) => v.lang.includes("en-IN") || v.name.includes("India")) ||
    voices.find((v) => v.lang.includes("hi-IN"));
}
loadIndianVoice();
if (window.speechSynthesis.onvoiceschanged !== undefined) {
  window.speechSynthesis.onvoiceschanged = loadIndianVoice;
}

function convertToHindiWords(numStr) {
  const num = parseInt(numStr, 10);
  if (isNaN(num)) return numStr;

  const ones = [
    "",
    "ek",
    "do",
    "teen",
    "chaar",
    "paanch",
    "chhe",
    "saat",
    "aath",
    "nau",
    "das",
    "gyarah",
    "baarah",
    "terah",
    "chaudah",
    "pandraH",
    "solah",
    "satraH",
    "atharah",
    "unnis",
  ];
  const tens = [
    "",
    "",
    "bees",
    "tees",
    "chaalis",
    "pachaas",
    "saath",
    "sattar",
    "assi",
    "nabbe",
  ];

  if (num < 20) return ones[num];
  if (num < 100) {
    return (
      tens[Math.floor(num / 10)] + (num % 10 !== 0 ? " " + ones[num % 10] : "")
    );
  }
  if (num < 1000) {
    const s = Math.floor(num / 100);
    const rem = num % 100;
    return ones[s] + " sau" + (rem !== 0 ? " " + convertToHindiWords(rem) : "");
  }
  return numStr;
}

let activeVoiceMeta = null;

function stopActiveVoiceSearch() {
  window.speechSynthesis.cancel();
  if (window.activeRecognition) {
    try {
      window.activeRecognition.abort();
    } catch (_) {}
    window.activeRecognition = null;
  }
  if (activeVoiceMeta) {
    const btn = document.getElementById(activeVoiceMeta.micBtnId);
    const input = document.getElementById(activeVoiceMeta.inputId);
    if (btn) {
      btn.classList.remove("listening");
      btn.style.color = "";
    }
    if (input && activeVoiceMeta.defaultPlaceholder) {
      input.placeholder = activeVoiceMeta.defaultPlaceholder;
    }
    activeVoiceMeta = null;
  }
}

function toggleVoiceInput({
  micBtnId,
  inputId,
  clearBtnId,
  defaultPlaceholder,
  onTranscript,
}) {
  const micBtn = document.getElementById(micBtnId);
  const inputEl = document.getElementById(inputId);
  if (!micBtn || !inputEl) return;

  const isSpeaking =
    window.speechSynthesis.speaking || window.speechSynthesis.pending;
  const isListeningSame =
    Boolean(window.activeRecognition) && activeVoiceMeta?.micBtnId === micBtnId;

  if (isSpeaking || isListeningSame) {
    stopActiveVoiceSearch();
    return;
  }

  // Stop any other mic instance before starting this one
  if (window.activeRecognition) {
    stopActiveVoiceSearch();
  }

  const SpeechRecognition =
    window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognition) return alert("Browser doesn't support voice search.");

  const recognition = new SpeechRecognition();
  recognition.lang = "en-IN";
  recognition.interimResults = false;
  recognition.maxAlternatives = 1;
  window.activeRecognition = recognition;
  activeVoiceMeta = { micBtnId, inputId, defaultPlaceholder };

  recognition.onstart = () => {
    if (typeof dmStopShortMusic === "function") dmStopShortMusic();
    if (typeof dmHaptic === "function") dmHaptic("toggle");
    micBtn.classList.add("listening");
    inputEl.placeholder = "Listening...";
    inputEl.value = "";
  };
  recognition.onresult = (event) => {
    if (event.results?.[0]?.[0]) {
      const transcript = event.results[0][0].transcript.replace(/\.$/, "");
      inputEl.value = transcript;
      document.getElementById(clearBtnId)?.classList.remove("hidden");
      if (typeof onTranscript === "function") onTranscript(transcript);
    }
  };
  recognition.onerror = (event) => {
    const code = event?.error || "";
    if (code === "aborted") return;
    if (code === "not-allowed" || code === "service-not-allowed") {
      showToast("⚠️ Microphone permission denied.", "warning");
    } else if (code === "no-speech") {
      showToast("⚠️ Didn't catch that. Tap mic and try again.", "warning");
    } else if (code === "network") {
      showOfflineToast("Voice search requires internet.", true);
    } else {
      showToast("⚠️ Voice search could not start.", "warning");
    }
  };
  recognition.onend = () => {
    micBtn.classList.remove("listening");
    micBtn.style.color = "";
    inputEl.placeholder = defaultPlaceholder;
    if (window.activeRecognition === recognition) {
      window.activeRecognition = null;
      activeVoiceMeta = null;
    }
  };
  recognition.start();
}

function startVoiceSearch() {
  toggleVoiceInput({
    micBtnId: "mic-btn",
    inputId: "search-input",
    clearBtnId: "clear-search-btn",
    defaultPlaceholder: "Type address, office, or Pin...",
    onTranscript: () => {
      window.isVoiceSearch = true;
      triggerSearch();
    },
  });
}

// --- CORE SEARCH EXECUTION & RENDERING ---

// Evaluates match strength across 5 pools (0 = strongest, 4 = weakest):
// Pool 0: Exact core or exact phonetic match (regular village beats prefix-only BO)
// Pool 1: Strong match (exact 1st word, >=60% 1st-word prefix, or powerful 2nd/later-word match)
// Pool 2: Standard 1st-word start (incl. 1-letter) or powerful 5+/6+ char mid-word match
// Pool 3: Standard 2nd/later-word start or unordered multi-word start match
// Pool 4: Standard mid-word substring or Fuse.js fuzzy typo fallback
function evaluateFieldMatch(
  rawLower,
  core,
  words,
  phonetic,
  wordPhonetics,
  qLower,
  qCore,
  qWords,
  qPhon,
  qWordPhons,
  noNasal = "",
  qNoNasal = ""
) {
  // Handle literal suffix-only queries like "bo", "so", "ho"
  if (!qCore) {
    const cleanRaw = rawLower.replace(/\./g, "");
    const re = new RegExp(
      "\\b" + qLower.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\b",
      "i"
    );
    return re.test(cleanRaw)
      ? { pool: 0, tightness: 0, coverage: 1, midPos: 0, startsSameChar: true }
      : {
          pool: 4,
          tightness: 9,
          coverage: 0,
          midPos: 1,
          startsSameChar: false,
        };
  }

  const firstWord = words[0] || "";
  const firstWordPhon = wordPhonetics[0] || "";
  const qLen = qCore.length;
  const startsSameChar = Boolean(firstWord && firstWord[0] === qCore[0]);

  // POOL 0: Exact / Perfect Match
  if (core === qCore) {
    return { pool: 0, tightness: 0, coverage: 1, midPos: 0, startsSameChar };
  }
  if (qPhon.length >= 2 && phonetic === qPhon) {
    return { pool: 0, tightness: 1, coverage: 1, midPos: 0, startsSameChar };
  }

  // POOL 1: Exact Nasal-Tolerant Phonetic / Exact 1st Word / High-Coverage Prefix / Later-Word Match
  if (qNoNasal.length >= 4 && noNasal && noNasal === qNoNasal) {
    return {
      pool: 1,
      tightness: 0,
      coverage: 1,
      midPos: 0,
      startsSameChar,
    };
  }
  if (core.startsWith(qCore + " ")) {
    return {
      pool: 1,
      tightness: 0,
      coverage: qLen / Math.max(1, core.length),
      midPos: 0,
      startsSameChar,
    };
  }

  if (qWords.length === 1) {
    // High-coverage 1st-word prefix (e.g. "nauh" -> "Nauha" 80%, "laps" -> "Lapsi" 80%)
    if (qLen >= 3 && firstWord.startsWith(qCore)) {
      const cov = qLen / Math.max(1, firstWord.length);
      if (cov >= 0.6) {
        return {
          pool: 1,
          tightness: 1,
          coverage: cov,
          midPos: 0,
          startsSameChar,
        };
      }
    }

    // Powerful exact or high-coverage match at start of 2nd/later word
    if (words.length > 1) {
      let bestLaterCov = 0;
      let hasPowerfulLaterExact = false;

      for (let i = 1; i < words.length; i++) {
        const w = words[i];
        const wp = wordPhonetics[i] || "";
        if (qLen >= 4 && (w === qCore || (qPhon.length >= 2 && wp === qPhon))) {
          hasPowerfulLaterExact = true;
          bestLaterCov = 1;
          break;
        }
        if (qLen >= 5 && w.startsWith(qCore)) {
          const cov = qLen / Math.max(1, w.length);
          if (cov >= 0.7 && cov > bestLaterCov) {
            bestLaterCov = cov;
          }
        }
      }

      if (hasPowerfulLaterExact || bestLaterCov >= 0.7) {
        return {
          pool: 1,
          tightness: hasPowerfulLaterExact ? 2 : 3,
          coverage: bestLaterCov,
          midPos: 0,
          startsSameChar,
        };
      }
    }
  } else if (qWords.length > 1) {
    let allTokensMatched = true;
    for (let i = 0; i < qWords.length; i++) {
      const qw = qWords[i];
      const qwp = qWordPhons[i] || "";
      const wordHit = words.some((w) => w === qw || w.startsWith(qw));
      const phonHit =
        qwp.length >= 2 &&
        wordPhonetics.some(
          (wp) => wp === qwp || (qwp.length >= 3 && wp.startsWith(qwp))
        );
      if (!wordHit && !phonHit) {
        allTokensMatched = false;
        break;
      }
    }

    if (allTokensMatched) {
      const q0 = qWords[0];
      const q0p = qWordPhons[0] || "";
      const startsWithWord0 =
        firstWord.startsWith(q0) ||
        (q0p.length >= 2 && firstWordPhon.startsWith(q0p));

      if (startsWithWord0) {
        return {
          pool: 1,
          tightness: core.startsWith(qCore) ? 0 : 2,
          coverage: qLen / Math.max(1, core.length),
          midPos: 0,
          startsSameChar,
        };
      }
      return {
        pool: 3,
        tightness: 0,
        coverage: qLen / Math.max(1, core.length),
        midPos: 0,
        startsSameChar,
      };
    }
  }

  // POOL 2: Standard 1st-Word Start (incl. 1-letter) & Very Powerful Mid-Word Match
  if (core.startsWith(qCore)) {
    return {
      pool: 2,
      tightness: 0,
      coverage: qLen / Math.max(1, firstWord.length || core.length),
      midPos: 0,
      startsSameChar,
    };
  }
  if (
    qPhon.length >= 3 &&
    (firstWordPhon.startsWith(qPhon) || phonetic.startsWith(qPhon))
  ) {
    return {
      pool: 2,
      tightness: 1,
      coverage:
        qPhon.length / Math.max(1, firstWordPhon.length || phonetic.length),
      midPos: 0,
      startsSameChar,
    };
  }
  if (qNoNasal.length >= 4 && noNasal && noNasal.startsWith(qNoNasal)) {
    return {
      pool: 2,
      tightness: 1,
      coverage: qNoNasal.length / Math.max(1, noNasal.length),
      midPos: 0,
      startsSameChar,
    };
  }

  if (qLen >= 5) {
    const coreIdx = core.indexOf(qCore);
    if (coreIdx > 0) {
      let bestMidCov = 0;
      for (let i = 0; i < words.length; i++) {
        if (words[i].includes(qCore)) {
          const cov = qLen / Math.max(1, words[i].length);
          if (cov > bestMidCov) bestMidCov = cov;
        }
      }
      if (bestMidCov >= 0.5 || qLen >= 6) {
        return {
          pool: 2,
          tightness: 2,
          coverage: bestMidCov || qLen / Math.max(1, core.length),
          midPos: coreIdx / Math.max(1, core.length),
          startsSameChar,
        };
      }
    }
  }

  // POOL 3: Standard 2nd / Later-Word Start (incl. 1-letter)
  if (qWords.length === 1 && words.length > 1) {
    for (let i = 1; i < words.length; i++) {
      if (words[i].startsWith(qCore)) {
        return {
          pool: 3,
          tightness: 0,
          coverage: qLen / Math.max(1, words[i].length),
          midPos: 0,
          startsSameChar,
        };
      }
    }
    if (qPhon.length >= 3) {
      for (let i = 1; i < wordPhonetics.length; i++) {
        const wp = wordPhonetics[i];
        if (wp === qPhon || wp.startsWith(qPhon)) {
          return {
            pool: 3,
            tightness: 1,
            coverage: qPhon.length / Math.max(1, wp.length),
            midPos: 0,
            startsSameChar,
          };
        }
      }
    }
  }

  // Close 1-edit spelling typo (e.g. 1 insert/delete/swap on 5+ char names; loose skeletons drop to Pool 4)
  if (qLen >= 5 && core && isWithinOneEdit(core, qCore)) {
    return {
      pool: 3,
      tightness: 2,
      coverage: 1,
      midPos: 0,
      startsSameChar,
    };
  }

  // POOL 4: Standard Middle-of-Word Substring or Fuse.js Fuzzy Typo Fallback
  const midIdx = core.indexOf(qCore);
  const rawIdx = midIdx >= 0 ? midIdx : rawLower.indexOf(qLower);
  const midPos =
    rawIdx >= 0 ? rawIdx / Math.max(1, core.length || rawLower.length) : 1;

  return {
    pool: 4,
    tightness: rawIdx >= 0 ? 0 : 1,
    coverage: rawIdx >= 0 ? qLen / Math.max(1, core.length) : 0,
    midPos,
    startsSameChar,
  };
}

// Helper: Picks matching keys for rare Fuse.js typo hits without computing full match indices
function buildFallbackMatches(meta, row, qLower, qPhon, keysToSearch) {
  if (keysToSearch.length === 1) return [{ key: keysToSearch[0] }];
  const out = [];
  for (let i = 0; i < keysToSearch.length; i++) {
    const key = keysToSearch[i];
    if (key === "Address") {
      if (
        meta.addrLower.includes(qLower) ||
        (qPhon.length >= 2 && meta.addrPhonetic.includes(qPhon))
      ) {
        out.push({ key });
      }
    } else if (key === "Office") {
      if (
        meta.officeLower.includes(qLower) ||
        (qPhon.length >= 2 && meta.officePhonetic.includes(qPhon))
      ) {
        out.push({ key });
      }
    } else if (key === "Pin") {
      if (
        String(row.Pin || "")
          .toLowerCase()
          .includes(qLower)
      ) {
        out.push({ key });
      }
    }
  }
  return out.length > 0 ? out : [{ key: keysToSearch[0] }];
}

// Fast 2-Stage Search: Precomputed exact/prefix/substring/phonetic first, lazy Fuse fallback only for typos
function runFastTextSearch(
  dataset,
  cleanQuery,
  filterVal,
  keysToSearch,
  isFilteredDataset
) {
  const textKeys = keysToSearch.filter(
    (k) => k === "Address" || k === "Office"
  );
  const checkPin = keysToSearch.includes("Pin");

  const qLower = cleanQuery.toLowerCase().trim();
  const qCore = stripPostalSuffixes(cleanQuery);
  const qWords = qCore ? qCore.split(" ") : [];
  const qPhon = postalPhoneticKey(cleanQuery);
  const qNoNasal = stripPhoneticNasals(qPhon);
  const qSkel = postalPhoneticSkeleton(cleanQuery);
  const qWordPhons = qWords.map((w) => postalPhoneticKey(w));
  const hasMultiWord = qWords.length > 1;

  const rankedMap = new Map();
  let strongStage1Count = 0;

  const scoreTextRow = (meta, fuseScore) => {
    let bestPool = 4;
    let bestFieldPenalty = 1;
    let bestTightness = 9;
    let bestCoverage = 0;
    let bestMidPos = 1;
    let bestStartsSameChar = false;

    for (let i = 0; i < textKeys.length; i++) {
      const key = textKeys[i];
      const fieldPenalty = key === "Address" ? 0 : 1;
      const res =
        key === "Address"
          ? evaluateFieldMatch(
              meta.addrLower,
              meta.addrCore,
              meta.addrWords,
              meta.addrPhonetic,
              meta.addrWordPhonetics,
              qLower,
              qCore,
              qWords,
              qPhon,
              qWordPhons,
              meta.addrNoNasal || "",
              qNoNasal
            )
          : evaluateFieldMatch(
              meta.officeLower,
              meta.officeCore,
              meta.officeWords,
              meta.officePhonetic,
              meta.officeWordPhonetics,
              qLower,
              qCore,
              qWords,
              qPhon,
              qWordPhons,
              meta.officeNoNasal || "",
              qNoNasal
            );

      const isBetter =
        res.pool < bestPool ||
        (res.pool === bestPool && fieldPenalty < bestFieldPenalty) ||
        (res.pool === bestPool &&
          fieldPenalty === bestFieldPenalty &&
          res.tightness < bestTightness) ||
        (res.pool === bestPool &&
          fieldPenalty === bestFieldPenalty &&
          res.tightness === bestTightness &&
          res.coverage > bestCoverage);

      if (isBetter) {
        bestPool = res.pool;
        bestFieldPenalty = fieldPenalty;
        bestTightness = res.tightness;
        bestCoverage = res.coverage;
        bestMidPos = res.midPos;
        bestStartsSameChar = Boolean(res.startsSameChar);
      }
    }

    let adjustedFuseScore = typeof fuseScore === "number" ? fuseScore : 0.25;
    if (
      bestPool === 4 &&
      bestTightness === 1 &&
      qCore.length >= 2 &&
      bestStartsSameChar
    ) {
      adjustedFuseScore = Math.max(0, adjustedFuseScore - 0.06);
    }

    return {
      pool: bestPool,
      fieldPenalty: bestFieldPenalty,
      tightness: bestTightness,
      coverage: bestCoverage,
      midPos: bestMidPos,
      effectivePriority: meta.effectivePriority,
      fuseScore: adjustedFuseScore,
      addrLower: meta.addrLower,
    };
  };

  // Stage 1: Single fast scan over precomputed searchIndexMap metadata (~2-4ms for 4,340 rows)
  for (let i = 0; i < dataset.length; i++) {
    const row = dataset[i];
    const meta = getSearchMeta(row);
    let matches = null;
    let isStrongHit = false;
    let bestSyntheticScore = 0.34;

    for (let k = 0; k < textKeys.length; k++) {
      const key = textKeys[k];
      const rawLower = key === "Address" ? meta.addrLower : meta.officeLower;
      const core = key === "Address" ? meta.addrCore : meta.officeCore;
      const fieldPhon =
        key === "Address" ? meta.addrPhonetic : meta.officePhonetic;
      const fieldNoNasal =
        (key === "Address" ? meta.addrNoNasal : meta.officeNoNasal) || "";
      const fieldSkel =
        (key === "Address" ? meta.addrSkeleton : meta.officeSkeleton) || "";
      const fieldWordPhons =
        key === "Address" ? meta.addrWordPhonetics : meta.officeWordPhonetics;

      let hit = false;
      let fieldStrong = false;
      let hitScore = 0.34;

      const rawIdx = rawLower.indexOf(qLower);
      if (rawIdx !== -1) {
        hit = true;
        fieldStrong = true;
        hitScore =
          rawIdx === 0
            ? 0.0
            : 0.12 + 0.16 * (rawIdx / Math.max(1, rawLower.length));
      } else if (qCore.length >= 2 && core.includes(qCore)) {
        const coreIdx = core.indexOf(qCore);
        hit = true;
        fieldStrong = true;
        hitScore =
          coreIdx === 0
            ? 0.02
            : 0.14 + 0.14 * (coreIdx / Math.max(1, core.length));
      } else if (
        (qPhon.length >= 2 && fieldPhon === qPhon) ||
        (qPhon.length >= 3 &&
          (fieldPhon.includes(qPhon) ||
            fieldWordPhons.some((wp) => wp === qPhon || wp.startsWith(qPhon))))
      ) {
        hit = true;
        fieldStrong = true;
        hitScore = fieldPhon === qPhon ? 0.05 : 0.18;
      } else if (
        qNoNasal.length >= 4 &&
        fieldNoNasal &&
        (fieldNoNasal === qNoNasal || fieldNoNasal.startsWith(qNoNasal))
      ) {
        hit = true;
        fieldStrong = true;
        hitScore = fieldNoNasal === qNoNasal ? 0.06 : 0.16;
      } else if (hasMultiWord) {
        const words = key === "Address" ? meta.addrWords : meta.officeWords;
        let allTokens = true;
        for (let t = 0; t < qWords.length; t++) {
          const qw = qWords[t];
          const qwp = qWordPhons[t] || "";
          const ok =
            words.some(
              (w) => w === qw || (qw.length >= 2 && w.startsWith(qw))
            ) ||
            (qwp.length > 0 &&
              fieldWordPhons.some(
                (wp) => wp === qwp || (qwp.length >= 3 && wp.startsWith(qwp))
              ));
          if (!ok) {
            allTokens = false;
            break;
          }
        }
        if (allTokens) {
          hit = true;
          fieldStrong = true;
          hitScore = 0.12;
        }
      } else if (
        qSkel.length >= 3 &&
        fieldSkel &&
        (fieldSkel === qSkel ||
          (qSkel.length >= 4 && fieldSkel.startsWith(qSkel)))
      ) {
        hit = true;
        hitScore =
          fieldSkel === qSkel
            ? isWithinOneEdit(fieldPhon, qPhon)
              ? 0.2
              : 0.3
            : 0.32;
      }

      if (hit) {
        if (!matches) matches = [];
        matches.push({ key });
        if (fieldStrong) isStrongHit = true;
        if (hitScore < bestSyntheticScore) bestSyntheticScore = hitScore;
      }
    }

    if (
      checkPin &&
      String(row.Pin || "")
        .toLowerCase()
        .includes(qLower)
    ) {
      if (!matches) matches = [];
      matches.push({ key: "Pin" });
      isStrongHit = true;
      if (0.08 < bestSyntheticScore) bestSyntheticScore = 0.08;
    }

    if (matches) {
      if (isStrongHit) strongStage1Count++;
      rankedMap.set(String(row.id), {
        result: { item: row, matches },
        rank: scoreTextRow(meta, bestSyntheticScore),
      });
    }
  }

  // Stage 2: Lazy Fuse.js typo fallback ONLY when Stage 1 found fewer than 12 strong matches
  if (strongStage1Count < 12 && cleanQuery.length >= 3 && !window.Fuse) {
    if (typeof ensureFuseReady === "function") {
      ensureFuseReady().then(() => {
        if (!window.Fuse) return;
        if (
          document
            .getElementById("view-directory")
            ?.classList.contains("active")
        ) {
          if (typeof applyDirectoryFilters === "function") {
            applyDirectoryFilters({ preserveScroll: true });
          }
        } else if (typeof refreshSearchInPlace === "function") {
          refreshSearchInPlace(true);
        }
      });
    }
  }
  if (strongStage1Count < 12 && cleanQuery.length >= 3 && window.Fuse) {
    const localFuse = !isFilteredDataset
      ? getCachedFuseInstance(filterVal, false)
      : new Fuse(dataset, {
          keys: keysToSearch,
          threshold: 0.3,
          ignoreLocation: false,
          location: 0,
          distance: 100,
          includeMatches: false,
          includeScore: true,
          getFn: (obj, path) => {
            const value = obj[path];
            return value === null || value === undefined ? "" : String(value);
          },
        });

    const fuseHits = localFuse
      ? localFuse.search(cleanQuery, { limit: 40 })
      : [];
    for (let i = 0; i < fuseHits.length; i++) {
      const res = fuseHits[i];
      const row = res.item;
      const idKey = String(row.id);
      if (rankedMap.has(idKey)) continue;
      const meta = getSearchMeta(row);
      rankedMap.set(idKey, {
        result: {
          item: row,
          matches: buildFallbackMatches(meta, row, qLower, qPhon, keysToSearch),
        },
        rank: scoreTextRow(meta, res.score),
      });
    }
  }

  // Sort across 5 pools:
  //   Pools 0-3: Pool ASC -> Address over Office -> Priority DESC -> Tightness ASC -> Coverage DESC -> A-Z
  //   Pool 4 (Mid-word & fuzzy): Score Bucket ASC -> Address over Office -> Priority DESC -> Mid Position ASC -> A-Z
  return Array.from(rankedMap.values())
    .sort((a, b) => {
      const ra = a.rank;
      const rb = b.rank;

      if (ra.pool !== rb.pool) return ra.pool - rb.pool;

      if (ra.pool <= 3) {
        if (ra.fieldPenalty !== rb.fieldPenalty) {
          return ra.fieldPenalty - rb.fieldPenalty;
        }
        if (rb.effectivePriority !== ra.effectivePriority) {
          return rb.effectivePriority - ra.effectivePriority;
        }
        if (ra.tightness !== rb.tightness) return ra.tightness - rb.tightness;
        if (Math.abs(rb.coverage - ra.coverage) > 0.08) {
          return rb.coverage - ra.coverage;
        }
        return ra.addrLower.localeCompare(rb.addrLower);
      }

      const bucketA = Math.round(ra.fuseScore * 15);
      const bucketB = Math.round(rb.fuseScore * 15);
      if (bucketA !== bucketB) return bucketA - bucketB;
      if (ra.fieldPenalty !== rb.fieldPenalty) {
        return ra.fieldPenalty - rb.fieldPenalty;
      }
      if (rb.effectivePriority !== ra.effectivePriority) {
        return rb.effectivePriority - ra.effectivePriority;
      }
      if (Math.abs(ra.midPos - rb.midPos) > 0.05) {
        return ra.midPos - rb.midPos;
      }
      return ra.addrLower.localeCompare(rb.addrLower);
    })
    .map((entry) => entry.result);
}

// --- CORE SEARCH EXECUTION & RENDERING ---
// Shared core search engine used by BOTH Search Page & Directory Page
function runPostalSearchEngine({
  rawInput = "",
  filterVal = "all",
  filterOffice = "",
  filterPin = "",
  sortDefaultByRecent = false,
  datasetOverride = null,
  districtCodesFilter = null,
}) {
  const trimmedInput = String(rawInput || "").trim();
  const officeFilterLower = String(filterOffice || "")
    .trim()
    .toLowerCase();
  const pinFilterLower = String(filterPin || "")
    .trim()
    .toLowerCase();

  const isCustomDataset = Array.isArray(datasetOverride);
  const areaDistrictSet =
    Array.isArray(districtCodesFilter) && districtCodesFilter.length > 0
      ? new Set(districtCodesFilter.map((d) => Number(d)))
      : null;

  const { cleanQuery, detectedSuffix, targetOffice } = isCustomDataset
    ? { cleanQuery: trimmedInput, detectedSuffix: null, targetOffice: null }
    : parseSmartSearchQuery(
        trimmedInput,
        filterVal,
        officeFilterLower,
        pinFilterLower
      );

  const hasAnyCriteria = Boolean(
    trimmedInput || officeFilterLower || pinFilterLower
  );

  if (!hasAnyCriteria) {
    let defaultResults;
    if (isCustomDataset) {
      defaultResults = datasetOverride
        .map((item) => ({ item, matches: [] }))
        .sort((a, b) => compareByPriorityOnly(a.item, b.item));
    } else if (areaDistrictSet) {
      defaultResults = getDefaultSortedResults(sortDefaultByRecent).filter(
        (entry) => areaDistrictSet.has(Number(entry.item?.district_code))
      );
    } else {
      defaultResults = getDefaultSortedResults(sortDefaultByRecent);
    }
    return {
      results: defaultResults,
      cleanQuery: "",
      detectedSuffix: null,
      targetOffice: null,
      isNumericSearch: false,
      keysToSearch: ["Address", "Office", "Pin"],
      hasAnyCriteria: false,
    };
  }

  // Narrow dataset upfront by Explore/Area scope, smart office, office filter, or PIN filter
  const hasDatasetFilter = Boolean(
    isCustomDataset ||
      areaDistrictSet ||
      targetOffice ||
      officeFilterLower ||
      pinFilterLower
  );
  let searchDataset = isCustomDataset
    ? datasetOverride
    : cachedPostOffices || [];

  if (hasDatasetFilter) {
    const targetOfficeLower = targetOffice ? targetOffice.toLowerCase() : "";
    const isUniquePinSuffix =
      !isCustomDataset &&
      pinFilterLower &&
      /^\d{3}$/.test(pinFilterLower) &&
      pinSuffixToOfficeMap.has(pinFilterLower);

    searchDataset = searchDataset.filter((row) => {
      if (areaDistrictSet && !areaDistrictSet.has(Number(row.district_code))) {
        return false;
      }
      const rowOfficeLower = String(row.Office || "")
        .trim()
        .toLowerCase();
      if (targetOfficeLower && rowOfficeLower !== targetOfficeLower) {
        return false;
      }
      if (officeFilterLower && !rowOfficeLower.includes(officeFilterLower)) {
        return false;
      }
      if (pinFilterLower) {
        const rowPin = String(row.Pin || "")
          .trim()
          .toLowerCase();
        const pinMatched = isUniquePinSuffix
          ? rowPin.endsWith(pinFilterLower)
          : rowPin.includes(pinFilterLower);
        if (!pinMatched) return false;
      }
      return true;
    });
  }

  let keysToSearch = ["Address", "Office", "Pin"];
  if (filterVal === "address") keysToSearch = ["Address"];
  if (filterVal === "office") keysToSearch = ["Office"];
  if (filterVal === "pin") keysToSearch = ["Pin"];

  let isNumericSearch = false;
  let baseData = [];

  if (!cleanQuery) {
    baseData = searchDataset
      .map((item) => ({ item, matches: [] }))
      .sort((a, b) => compareByPriorityOnly(a.item, b.item));
  } else {
    isNumericSearch = /^\d+$/.test(cleanQuery);

    if (isNumericSearch || filterVal === "pin") {
      // Direct strict substring scan (identical to Fuse threshold 0.0, 20x faster)
      const qLower = cleanQuery.toLowerCase();
      for (let i = 0; i < searchDataset.length; i++) {
        const row = searchDataset[i];
        let matches = null;
        for (let k = 0; k < keysToSearch.length; k++) {
          const key = keysToSearch[k];
          if (
            String(row[key] ?? "")
              .toLowerCase()
              .includes(qLower)
          ) {
            if (!matches) matches = [];
            matches.push({ key });
          }
        }
        if (matches) baseData.push({ item: row, matches });
      }
      baseData.sort((a, b) => compareByPriorityOnly(a.item, b.item));
    } else {
      baseData = runFastTextSearch(
        searchDataset,
        cleanQuery,
        filterVal,
        keysToSearch,
        hasDatasetFilter
      );
    }
  }

  return {
    results: baseData,
    cleanQuery,
    detectedSuffix,
    targetOffice,
    isNumericSearch,
    keysToSearch,
    hasAnyCriteria: true,
  };
}

function triggerSearch(hidePanels = false, options = {}) {
  const silent = Boolean(options?.silent);
  const preserveLimit =
    typeof options?.preserveLimit === "number" ? options.preserveLimit : null;
  if (hidePanels) {
    document.getElementById("advanced-filters-panel")?.classList.add("hidden");
    document.getElementById("search-history-panel")?.classList.add("hidden");
    closeAllDropdowns();
  }

  const searchInput = document.getElementById("search-input").value.trim();
  const filterVal = document.querySelector(
    'input[name="searchFilter"]:checked'
  ).value;
  const searchBox = document.getElementById("search-input");
  if (searchBox) {
    searchBox.inputMode =
      activeSearchScope !== "forwarding" && filterVal === "pin"
        ? "numeric"
        : "text";
  }
  const filterOffice =
    activeSearchScope === "explore" || activeSearchScope === "forwarding"
      ? ""
      : getLockedOfficeInputValue("filter-office");
  const filterPin =
    activeSearchScope === "forwarding"
      ? ""
      : document.getElementById("filter-pin").value.trim();

  const hasLookupInput = Boolean(searchInput || filterOffice || filterPin);
  const lockSnap = hasLookupInput ? getSearchQuotaLockState() : null;
  if (lockSnap) {
    window.isVoiceSearch = false;
    clearTimeout(searchQuotaTimer);
    searchQuotaTimer = null;
    searchUnfilteredResults = [];
    currentFilteredData = [];
    window.activeCleanSearchQuery = "";
    window.activeSmartOfficeFilter = null;
    updateActiveFilterIndicators();
    updateSearchUniversalFilterUI([]);
    renderSearchQuotaBlockedCard(lockSnap);
    if (!silent) {
      const modalOpen = document
        .getElementById("quota-plan-modal-overlay")
        ?.classList.contains("show");
      if (!modalOpen && Date.now() - lastSearchQuotaPromptMs > 1500) {
        lastSearchQuotaPromptMs = Date.now();
        trackAndCheckQuota("search", 1);
      }
    }
    return;
  }

  // Scope 1: Dedicated All-India Forwarding Engine (3-letter hub codes + PIN/District/Tehsil/SO + Non-TD)
  if (activeSearchScope === "forwarding") {
    window.isVoiceSearch = false;
    window.activeCleanSearchQuery = "";
    window.activeSmartOfficeFilter = null;
    updateActiveFilterIndicators();
    renderForwardingSearchView();
    return;
  }

  // Scope 2: Read-Only All-India District Explore (1 or more districts)
  if (activeSearchScope === "explore") {
    window.activeSmartOfficeFilter = null;
    const expCodes =
      typeof getActiveExploreDistrictCodes === "function"
        ? getActiveExploreDistrictCodes()
        : activeExploreDistrictCode
        ? [Number(activeExploreDistrictCode)]
        : [];
    if (expCodes.length === 0 || !activeExplorePostOffices.length) {
      searchUnfilteredResults = [];
      currentFilteredData = [];
      renderExploreEmptyPrompt();
      return;
    }
    const expOutcome = runPostalSearchEngine({
      rawInput: searchInput,
      filterVal,
      filterOffice: "",
      filterPin,
      sortDefaultByRecent: false,
      datasetOverride: activeExplorePostOffices,
    });
    window.activeCleanSearchQuery = expOutcome.cleanQuery;
    searchUnfilteredResults = expOutcome.results;
    currentFilteredData = expOutcome.results;
    if (preserveLimit !== null) {
      window.searchDisplayLimit = Math.max(
        SEARCH_INITIAL_LIMIT,
        Math.min(
          preserveLimit,
          currentFilteredData.length || SEARCH_INITIAL_LIMIT
        )
      );
    }
    renderResults(preserveLimit !== null, silent, Boolean(options?.isTyping));
    return;
  }

  // Scope 3: Local Cocoon or Selected Sorting Area
  if (!cachedPostOffices || cachedPostOffices.length === 0) {
    if (typeof ensureOfflineDbHydrated === "function") {
      ensureOfflineDbHydrated();
    }
  }

  if (!cachedPostOffices || cachedPostOffices.length === 0) {
    searchUnfilteredResults = [];
    currentFilteredData = [];
    updateSearchUniversalFilterUI([]);
    renderResults(false, silent, Boolean(options?.isTyping));
    return;
  }

  const areaDistricts =
    typeof getActiveScopeAreaDistricts === "function"
      ? getActiveScopeAreaDistricts()
      : null;

  const outcome = runPostalSearchEngine({
    rawInput: searchInput,
    filterVal,
    filterOffice,
    filterPin,
    sortDefaultByRecent: true,
    districtCodesFilter: areaDistricts,
  });

  window.activeCleanSearchQuery = outcome.cleanQuery;
  window.activeSmartOfficeFilter = outcome.targetOffice
    ? { suffix: outcome.detectedSuffix, office: outcome.targetOffice }
    : null;

  updateActiveFilterIndicators();

  if (!searchInput) {
    clearTimeout(searchHistorySaveTimer);
    lastCommittedSearchTerm = "";
  } else if (hidePanels || window.isVoiceSearch) {
    commitCurrentSearchToHistory();
  } else if (!silent) {
    scheduleSearchHistoryCommit(1200);
  }

  const currentLookupKey = buildCurrentSearchLookupKey();
  if (!currentLookupKey) {
    clearTimeout(searchQuotaTimer);
    searchQuotaTimer = null;
    lastTrackedSearchLookupKey = "";
  } else if (!silent) {
    if (hidePanels || window.isVoiceSearch) {
      commitSearchQuotaLookup(currentLookupKey);
    } else {
      scheduleSearchQuotaCommit(currentLookupKey, 900);
    }
  }

  searchUnfilteredResults = outcome.results;
  if (hasActiveSearchUniversalFilter()) {
    const favIdSet = searchFavOnly ? getSavedFavoriteIdSet() : null;
    currentFilteredData = outcome.results.filter((res) => {
      if (favIdSet && !favIdSet.has(String(res.item?.id))) return false;
      return matchesUniversalRecordFilter(
        res.item,
        searchActiveFilters,
        searchRefOnly
      );
    });
  } else {
    currentFilteredData = outcome.results;
  }

  updateSearchUniversalFilterUI(outcome.results);

  if (preserveLimit !== null) {
    window.searchDisplayLimit = Math.max(
      SEARCH_INITIAL_LIMIT,
      Math.min(
        preserveLimit,
        currentFilteredData.length || SEARCH_INITIAL_LIMIT
      )
    );
  }
  renderResults(preserveLimit !== null, silent, Boolean(options?.isTyping));

  if (window.isVoiceSearch) {
    window.isVoiceSearch = false;
    window.speechSynthesis.cancel();
    let speechText = "No matching post offices found.";
    if (currentFilteredData.length > 0) {
      const topMatch = currentFilteredData[0].item;
      let lastThreePin = topMatch.Pin ? String(topMatch.Pin).slice(-3) : "";
      let hindiPinWords = lastThreePin ? convertToHindiWords(lastThreePin) : "";
      let pinText = hindiPinWords
        ? `Pin code ${hindiPinWords}`
        : "Pin not available";

      speechText = formatTextForPostalTTS(
        `${topMatch.Address}. Office ${topMatch.Office}. ${pinText}.`
      );
    } else {
      const matchedOffices = findMatchingDeliveryOfficesForSearch();
      if (matchedOffices.length > 0) {
        const topOff = matchedOffices[0];
        const lastThreePin = topOff.pin ? String(topOff.pin).slice(-3) : "";
        const hindiPinWords = lastThreePin
          ? convertToHindiWords(lastThreePin)
          : "";
        const pinText = hindiPinWords
          ? `Pin code ${hindiPinWords}`
          : "Pin not available";
        speechText = formatTextForPostalTTS(`${topOff.office}. ${pinText}.`);
      }
    }
    const utterance = new SpeechSynthesisUtterance(speechText);
    if (preferredIndianVoice) {
      utterance.voice = preferredIndianVoice;
    } else {
      utterance.lang = "en-IN";
    }
    utterance.rate = 0.9;
    window.speechSynthesis.speak(utterance);
  }
}

function clearSearchInput() {
  stopActiveVoiceSearch();

  clearTimeout(aiSearchDebounceTimer);
  if (aiActiveAbortController) {
    aiActiveAbortController.abort();
    aiActiveAbortController = null;
  }

  const searchInput = document.getElementById("search-input");
  searchInput.value = "";
  document.getElementById("clear-search-btn").classList.add("hidden");
  clearTimeout(searchQuotaTimer);
  searchQuotaTimer = null;
  lastTrackedSearchLookupKey = "";
  triggerSearch();
  searchInput.focus();
}

function findOrderedMatchPositions(t, q) {
  const n = t.length;
  const m = q.length;
  if (!n || !m) return [];

  const dp = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      if (t[i - 1] === q[j - 1]) {
        dp[i][j] = dp[i - 1][j - 1] + 1;
      } else {
        dp[i][j] = dp[i - 1][j] >= dp[i][j - 1] ? dp[i - 1][j] : dp[i][j - 1];
      }
    }
  }

  const matched = [];
  let i = n;
  let j = m;
  while (i > 0 && j > 0) {
    if (t[i - 1] === q[j - 1] && dp[i][j] === dp[i - 1][j - 1] + 1) {
      if (dp[i - 1][j] === dp[i][j]) {
        i--;
      } else {
        matched.push(i - 1);
        i--;
        j--;
      }
    } else if (dp[i - 1][j] >= dp[i][j - 1]) {
      i--;
    } else {
      j--;
    }
  }

  matched.reverse();
  return matched;
}

function computeSmartHighlightRanges(text, query) {
  const t = text.toLowerCase();
  const q = query.toLowerCase().trim();
  if (!t || !q) return [];

  // 1. Exact substring match (e.g. "kane" in "Kanethi BO")
  const exactIndex = t.indexOf(q);
  if (exactIndex !== -1) {
    return [[exactIndex, exactIndex + q.length - 1]];
  }

  // 2. Single-word query: align inside the single best-matching word first
  //    so stray letters in later words don't light up.
  let matched = [];
  if (!q.includes(" ")) {
    let bestPos = [];
    let bestSpan = Infinity;
    const wordRegex = /\S+/g;
    let m;

    while ((m = wordRegex.exec(t)) !== null) {
      const pos = findOrderedMatchPositions(m[0], q);
      if (pos.length === 0) continue;
      const span = pos[pos.length - 1] - pos[0];
      if (
        pos.length > bestPos.length ||
        (pos.length === bestPos.length && span < bestSpan)
      ) {
        bestPos = pos.map((p) => p + m.index);
        bestSpan = span;
      }
    }

    // Fall back to full text only for tight multi-word matches (e.g. "ramnagar" -> "Ram Nagar")
    const fullPos = findOrderedMatchPositions(t, q);
    if (
      fullPos.length > bestPos.length &&
      fullPos[fullPos.length - 1] - fullPos[0] <= q.length + 3
    ) {
      matched = fullPos;
    } else {
      matched = bestPos;
    }
  } else {
    matched = findOrderedMatchPositions(t, q);
  }

  if (matched.length === 0) return [];

  // Merge adjacent matched character indices into ranges
  const ranges = [];
  let start = matched[0];
  let prev = matched[0];
  for (let k = 1; k < matched.length; k++) {
    if (matched[k] === prev + 1) {
      prev = matched[k];
    } else {
      ranges.push([start, prev]);
      start = prev = matched[k];
    }
  }
  ranges.push([start, prev]);

  // Drop isolated single-character matches separated by > 2 skipped chars
  if (ranges.length <= 1) return ranges;
  const kept = ranges.filter(([s, e], idx) => {
    if (e - s + 1 > 1) return true;
    const distPrev = idx > 0 ? s - ranges[idx - 1][1] - 1 : Infinity;
    const distNext =
      idx < ranges.length - 1 ? ranges[idx + 1][0] - e - 1 : Infinity;
    return Math.min(distPrev, distNext) <= 2;
  });

  return kept.length > 0 ? kept : ranges;
}

function highlightText(text, matches, key, queryOverride = null) {
  if (text === null || text === undefined) return "";
  text = String(text);
  const safeText = escapeHTML(text);

  if (!matches || matches.length === 0) return safeText;
  const match = matches.find((m) => m.key === key);
  if (!match) return safeText;

  const searchInput = (
    queryOverride !== null
      ? String(queryOverride)
      : window.activeCleanSearchQuery ||
        document.getElementById("search-input").value
  ).trim();

  if (searchInput.length > 0) {
    const ranges = computeSmartHighlightRanges(text, searchInput);
    if (ranges.length > 0) {
      let out = "";
      let last = 0;
      for (const [start, end] of ranges) {
        out += escapeHTML(text.substring(last, start));
        out += `<span class="highlight-text">${escapeHTML(
          text.substring(start, end + 1)
        )}</span>`;
        last = end + 1;
      }
      out += escapeHTML(text.substring(last));
      return out;
    }
  }

  return safeText;
}

const SEARCH_INITIAL_LIMIT = 18;
const SEARCH_BATCH_STEP = 24;
window.searchDisplayLimit = SEARCH_INITIAL_LIMIT;
window.searchObserver = null;

function setupSearchObserver() {
  const sentinel = document.getElementById("search-sentinel");
  const displayArea = document.getElementById("results-display-area");
  const searchSection = document.getElementById("view-search");

  if (
    !sentinel ||
    !searchSection ||
    !searchSection.classList.contains("active")
  ) {
    if (window.searchObserver) window.searchObserver.disconnect();
    return;
  }

  if (window.searchObserver && window.searchObserver._dmSentinel === sentinel) {
    return;
  }

  if (window.searchObserver) window.searchObserver.disconnect();

  const obs = new IntersectionObserver(
    (entries) => {
      if (
        entries[0].isIntersecting &&
        searchSection.classList.contains("active")
      ) {
        if (window.searchDisplayLimit < currentFilteredData.length) {
          window.searchDisplayLimit += SEARCH_BATCH_STEP;
          renderResults(true);
        }
      }
    },
    { root: displayArea, rootMargin: "650px" }
  );

  const origDisconnect = obs.disconnect.bind(obs);
  obs.disconnect = () => {
    obs._dmSentinel = null;
    origDisconnect();
  };
  obs._dmSentinel = sentinel;
  obs.observe(sentinel);
  window.searchObserver = obs;
}

// --- PINNED DELIVERY OFFICE CARD FOR SEARCH RESULTS ---
let activeExploreDistrictCodes = [];
let activeExplorePresetId = null;
let _exploreDoSummaryCache = { sig: "", list: [] };

function getActiveExploreDistrictCodes() {
  if (
    Array.isArray(activeExploreDistrictCodes) &&
    activeExploreDistrictCodes.length > 0
  ) {
    return activeExploreDistrictCodes
      .map((c) => Number(c))
      .filter((c) => Number.isFinite(c) && c > 0);
  }
  const single = Number(activeExploreDistrictCode || 0);
  return Number.isFinite(single) && single > 0 ? [single] : [];
}

function getExploreDeliveryOfficesSummary() {
  const codes = getActiveExploreDistrictCodes();
  const sig = [...codes].sort((a, b) => a - b).join(",");
  if (
    _exploreDoSummaryCache.sig === sig &&
    _exploreDoSummaryCache.list.length > 0
  ) {
    return _exploreDoSummaryCache.list;
  }
  const countsByKey = new Map();
  for (let i = 0; i < activeExplorePostOffices.length; i++) {
    const row = activeExplorePostOffices[i];
    const p = Number(row.Pin);
    const dc = Number(row.district_code || 0);
    if (!p) continue;
    const key = `${dc}|${p}`;
    countsByKey.set(key, (countsByKey.get(key) || 0) + 1);
  }
  const list = (activeExploreDeliveryOffices || []).map((d) => {
    const pinStr = d.pin ? String(d.pin).trim() : "";
    const off = String(d.office_name || "").trim();
    const dcNum = Number(d.district_code || activeExploreDistrictCode || 0);
    return {
      office: off,
      officeLower: off.toLowerCase(),
      officeCore: stripPostalSuffixes(off),
      officePhonetic: postalPhoneticKey(off),
      officeSkeleton: postalPhoneticSkeleton(off),
      pin: pinStr,
      pinLower: pinStr.toLowerCase(),
      officeType: d.office_type || "SO",
      district_code: dcNum,
      count: countsByKey.get(`${dcNum}|${Number(d.pin)}`) || 0,
      _readOnly: true,
    };
  });
  _exploreDoSummaryCache = { sig, list };
  return list;
}

async function loadExploreDistricts(codes, options = {}) {
  const uniqueCodes = Array.from(
    new Set(
      (Array.isArray(codes) ? codes : [codes])
        .map((c) => Number(c))
        .filter((c) => Number.isFinite(c) && c > 0)
    )
  );
  if (uniqueCodes.length === 0) return null;

  const metaObj =
    typeof ensureIndiaMetaLoaded === "function"
      ? await ensureIndiaMetaLoaded(false)
      : null;

  const settled = await Promise.all(
    uniqueCodes.map(async (dc) => {
      const pack =
        typeof loadDistrictPack === "function"
          ? await loadDistrictPack(dc, { isExplore: true })
          : null;
      if (!pack || typeof expandDistrictPack !== "function") return null;
      const expanded = expandDistrictPack(pack, { isExplore: true });
      const distMeta = metaObj?.districts?.find((d) => Number(d.dc) === dc) || {
        dc,
        dn: pack.dn,
        sn: pack.sn,
        ci: pack.ci,
        rg: pack.rg,
      };
      return { dc, pack, expanded, distMeta };
    })
  );

  const loaded = settled.filter(Boolean);
  if (loaded.length === 0) return null;

  const combinedDos = [];
  const combinedPos = [];
  loaded.forEach(({ dc, expanded }) => {
    (expanded.deliveryOffices || []).forEach((d) => {
      combinedDos.push({
        ...d,
        id: `bp_do_${dc}_${Math.abs(Number(d.id) || 0)}`,
        district_code: dc,
        _readOnly: true,
      });
    });
    (expanded.postOffices || []).forEach((p, idx) => {
      combinedPos.push({
        ...p,
        id: `bp_po_${dc}_${Number(p.Pin) || 0}_${idx}`,
        office_id: `bp_do_${dc}_${Math.abs(Number(p.office_id) || 0)}`,
        district_code: dc,
        _readOnly: true,
      });
    });
  });

  const loadedCodes = loaded.map((x) => x.dc);
  activeExploreDistrictCodes = loadedCodes;
  activeExploreDistrictCode = loadedCodes[0];
  activeExploreDistrictMeta = loaded[0].distMeta;
  activeExploreDeliveryOffices = combinedDos;
  activeExplorePostOffices = combinedPos;
  if (!options?.preservePresetId) {
    activeExplorePresetId = null;
  }
  _exploreDoSummaryCache = { sig: "", list: [] };

  return {
    codes: loadedCodes,
    failedCodes: uniqueCodes.filter((c) => !loadedCodes.includes(c)),
    metas: loaded.map((x) => x.distMeta),
    deliveryOffices: combinedDos,
    postOffices: combinedPos,
  };
}

function findMatchingDeliveryOfficesForSearch() {
  if (activeSearchScope === "forwarding") return [];
  const isExplore = activeSearchScope === "explore";
  const rawInput = document.getElementById("search-input")?.value.trim() || "";
  const filterVal =
    document.querySelector('input[name="searchFilter"]:checked')?.value ||
    "address";
  const filterOffice = isExplore
    ? ""
    : getLockedOfficeInputValue("filter-office").toLowerCase();
  const filterPin =
    document.getElementById("filter-pin")?.value.trim().toLowerCase() || "";
  const cleanQuery = (window.activeCleanSearchQuery ?? rawInput).trim();
  const smartOffice = isExplore
    ? ""
    : window.activeSmartOfficeFilter?.office || "";

  if (!rawInput && !filterOffice && !filterPin) return [];

  let allOffices;
  if (isExplore) {
    allOffices = getExploreDeliveryOfficesSummary();
  } else {
    if (
      cachedDeliveryOfficesSummary.length === 0 &&
      cachedPostOffices?.length > 0
    ) {
      buildPinSuffixIndex();
    }
    const areaDcs =
      typeof getActiveScopeAreaDistricts === "function"
        ? getActiveScopeAreaDistricts()
        : null;
    if (areaDcs && areaDcs.length > 0) {
      const areaSet = new Set(areaDcs);
      allOffices = cachedDeliveryOfficesSummary.filter((item) =>
        areaSet.has(Number(item.district_code))
      );
    } else {
      allOffices = cachedDeliveryOfficesSummary;
    }
  }
  const matches = [];

  const qLower = cleanQuery.toLowerCase();
  const qCore = stripPostalSuffixes(cleanQuery);
  const qPhon = postalPhoneticKey(cleanQuery);
  const qSkel = postalPhoneticSkeleton(cleanQuery);
  const isNumeric = /^\d+$/.test(cleanQuery);
  const smartOfficeLower = smartOffice.toLowerCase();
  const isUniquePinFilter =
    filterPin &&
    /^\d{3}$/.test(filterPin) &&
    pinSuffixToOfficeMap.has(filterPin);

  for (let i = 0; i < allOffices.length; i++) {
    const item = allOffices[i];
    const offLower = item.officeLower;
    const offPin = item.pinLower;

    // Respect explicit secondary Office / PIN filters
    if (filterOffice && !offLower.includes(filterOffice)) continue;
    if (smartOfficeLower && offLower !== smartOfficeLower) continue;
    if (filterPin) {
      const pinOk = isUniquePinFilter
        ? offPin.endsWith(filterPin)
        : offPin.includes(filterPin);
      if (!pinOk) continue;
    }

    // Standalone 3-digit PIN suffix or filter-only view (e.g. typed "501" or selected Office filter)
    if (!cleanQuery) {
      if (smartOfficeLower && offLower === smartOfficeLower) {
        matches.push({ ...item, rank: 0 });
      } else if (!smartOfficeLower && (filterOffice || filterPin)) {
        matches.push({ ...item, rank: 1 });
      }
      continue;
    }

    // When user types "village 501", they're hunting a village inside that office—skip card unless query also matches the office
    if (cleanQuery.length < 2) continue;

    let rank = 99;

    if (isNumeric || filterVal === "pin") {
      if (
        offPin === qLower ||
        (qLower.length === 3 && offPin.endsWith(qLower))
      ) {
        rank = 0;
      } else if (offPin.includes(qLower)) {
        rank = 2;
      }
    } else {
      const offCore = item.officeCore;
      const offPhon = item.officePhonetic;

      if (qCore && offCore === qCore) rank = 0;
      else if (offLower === qLower) rank = 0;
      else if (qPhon.length >= 2 && offPhon === qPhon) rank = 1;
      else if (qCore && offCore.startsWith(qCore)) rank = 2;
      else if (offLower.startsWith(qLower)) rank = 2;
      else if (qCore.length >= 3 && offCore.includes(qCore)) rank = 3;
      else if (qPhon.length >= 3 && offPhon.startsWith(qPhon)) rank = 4;
      else if (qSkel.length >= 3 && item.officeSkeleton === qSkel) rank = 5;
    }

    if (rank < 99) {
      matches.push({ ...item, rank });
    }
  }

  return matches
    .sort((a, b) => a.rank - b.rank || a.office.localeCompare(b.office))
    .slice(0, 3);
}

function buildSearchDeliveryOfficeCardsHTML(matchedOffices, silent = false) {
  if (!matchedOffices || matchedOffices.length === 0) return "";

  const activeQuery = (
    window.activeCleanSearchQuery ||
    document.getElementById("search-input")?.value ||
    ""
  ).trim();

  const cardsHtml = matchedOffices
    .map((item) => {
      const officeRec =
        typeof getDeliveryOfficeByName === "function"
          ? getDeliveryOfficeByName(item.office)
          : null;
      const isHomeHub = Boolean(item.isHomeHub || officeRec?.is_home_hub);
      const officeType =
        officeRec?.office_type ||
        (detectOfficeType(item.office) === "HO"
          ? "HO"
          : /\bRMS\b/i.test(String(item.office || "").replace(/\./g, ""))
          ? "RMS"
          : /\bNSH\b/i.test(String(item.office || "").replace(/\./g, ""))
          ? "NSH"
          : /\bICH\b/i.test(String(item.office || "").replace(/\./g, ""))
          ? "ICH"
          : /\bPH\b/i.test(String(item.office || "").replace(/\./g, ""))
          ? "L1_PH"
          : "SO");
      const staffCount =
        typeof getOfficeStaffCount === "function"
          ? getOfficeStaffCount(item.office)
          : 0;
      const staffLabel =
        staffCount > 0 ? `👥 Staff (${staffCount})` : "👥 Staff";

      const titleHtml =
        activeQuery && !/^\d+$/.test(activeQuery)
          ? highlightText(
              item.office,
              [{ key: "Office" }],
              "Office",
              activeQuery
            )
          : escapeHTML(item.office);

      const isReadOnlyCard =
        Boolean(item._readOnly) || activeSearchScope === "explore";
      const metaSubHtml = isHomeHub
        ? `<span>Sorting Hub</span>`
        : `<span>${item.count} ${
            item.count === 1 ? "Address" : "Addresses"
          }</span>`;

      const cardActionsHtml = isReadOnlyCard
        ? `<button
                type="button"
                class="search-office-btn"
                onclick="openPinGoogleMaps('${escapeForOnclick(
                  item.pin || ""
                )}')"
                title="Open PIN in Google Maps"
              >
                📍 Map
              </button>`
        : `<button
                type="button"
                class="search-office-btn is-staff ${
                  staffCount > 0 ? "has-staff" : ""
                }"
                onclick="showParentOfficeDetailsModal('${escapeForOnclick(
                  item.office
                )}', '${escapeForOnclick(item.pin)}')"
                title="View or edit ${escapeHTML(item.office)} staff details"
              >
                ${staffLabel}
              </button>
              ${
                isHomeHub
                  ? ""
                  : `<button
                type="button"
                class="search-office-btn"
                onclick="goToDirectoryOffice('${escapeForOnclick(
                  item.office
                )}')"
                title="Open ${escapeHTML(item.office)} in Directory"
              >
                📂 Directory
              </button>`
              }`;

      return `
          <div class="search-office-card${silent ? " no-anim" : ""}">
            <div class="search-office-card-main">
              <div class="search-office-card-title">
                <span>🏢</span>
                <span>${titleHtml}</span>
                <span class="search-office-type-tag">${escapeHTML(
                  item.officeType || officeType
                )}</span>
                ${
                  isReadOnlyCard
                    ? `<span class="search-office-type-tag is-ro">Read-Only</span>`
                    : ""
                }
              </div>
              <div class="search-office-card-meta">
                <span class="search-office-pin is-map-pin" ondblclick="event.stopPropagation(); openPinGoogleMaps('${escapeForOnclick(
                  item.pin || ""
                )}')" title="Double-tap to open PIN in Google Maps">📍 ${escapeHTML(
        item.pin || "N/A"
      )}</span>
                <span class="meta-dot">•</span>
                ${metaSubHtml}
              </div>
            </div>
            <div class="search-office-card-actions">
              ${cardActionsHtml}
            </div>
          </div>`;
    })
    .join("");

  return `<div class="search-office-cards-wrap">${cardsHtml}</div>`;
}

function openSearchRecordReference(recordId) {
  if (
    (!cachedPostOffices || cachedPostOffices.length === 0) &&
    typeof ensureOfflineDbHydrated === "function"
  ) {
    ensureOfflineDbHydrated();
  }
  const refs =
    typeof getPostOfficeRefs === "function" ? getPostOfficeRefs(recordId) : [];
  if (!refs.length) {
    return showToast("ℹ️ No reference file linked to this address.", "info");
  }

  const liveRow = (cachedPostOffices || []).find(
    (r) => String(r.id) === String(recordId)
  );
  const addr = liveRow?.Address || "";
  const primary = refs[0];

  openBatchReferenceFile(primary.path, primary.name, primary.mime, {
    batchId: primary.batchId,
    batchDescription: primary.description || "",
    highlightPoId: recordId,
    highlightAddress: addr,
    uploadedAddress: primary.uploadedAddress || addr,
    refFiles: refs,
    activeRefIndex: 0,
  });
}

const searchDomPatchState = {
  mode: null, // "list" | "table" | "empty"
  emptySig: "",
  officeSig: "",
  footerQuery: "",
  rowOrder: [],
  rowSigs: new Map(),
};

function handleBasePackRecordTap(address, office, pin) {
  if (typeof showToast === "function") {
    showToast(
      `📦 "${address}" (${office}${
        pin ? " · " + pin : ""
      }) is from the offline base pack — use Upload to propose edits.`,
      "info"
    );
  }
}

function getSearchResultSignature(result, highlightQuery) {
  const row = result.item;
  const isBasePack = Boolean(row._isBasePack);
  const isReadOnly =
    typeof isRecordReadOnly === "function" && isRecordReadOnly(row);
  const refs =
    !isBasePack && !isReadOnly && typeof getPostOfficeRefs === "function"
      ? getPostOfficeRefs(row.id)
      : [];
  const hasCustomMap =
    !isBasePack &&
    !isReadOnly &&
    typeof hasCustomPoMapLink === "function" &&
    hasCustomPoMapLink(row.id)
      ? 1
      : 0;
  const matchKeys = Array.isArray(result.matches)
    ? result.matches.map((m) => m.key).join(",")
    : "";
  return `${activeSearchScope}|${isReadOnly ? 1 : 0}|${isBasePack ? 1 : 0}|${
    row.id
  }|${row.Address ?? ""}|${row.Office ?? ""}|${row.Pin ?? ""}|${Number(
    row.priority ?? 0
  )}|${refs.length}|${
    refs[0]?.path || ""
  }|${hasCustomMap}|${matchKeys}|${highlightQuery}`;
}

function getMatchedOfficesSignature(matchedOffices, activeQuery) {
  if (!matchedOffices || matchedOffices.length === 0) return "";
  return (
    matchedOffices
      .map((m) => {
        const staffCnt =
          typeof getOfficeStaffCount === "function"
            ? getOfficeStaffCount(m.office)
            : 0;
        return `${m.office}|${m.pin}|${m.count}|${
          m.isHomeHub ? 1 : 0
        }|${staffCnt}`;
      })
      .join(";;") + `@@${activeQuery}`
  );
}

function parseSearchRowElement(html, isTableRow) {
  const tpl = document.createElement("template");
  tpl.innerHTML = isTableRow ? `<table><tbody>${html}</tbody></table>` : html;
  return isTableRow
    ? tpl.content.querySelector("tr")
    : tpl.content.firstElementChild;
}

function captureSearchScrollAnchor(displayArea) {
  if (!displayArea || displayArea.scrollTop <= 0) return null;
  const areaTop = displayArea.getBoundingClientRect().top;
  const rows = displayArea.querySelectorAll(".list-item[data-record-id]");
  for (let i = 0; i < rows.length; i++) {
    const rect = rows[i].getBoundingClientRect();
    if (rect.bottom > areaTop + 2) {
      return {
        recordId: rows[i].getAttribute("data-record-id"),
        offsetTop: rect.top - areaTop,
        scrollTop: displayArea.scrollTop,
      };
    }
  }
  return { recordId: null, offsetTop: 0, scrollTop: displayArea.scrollTop };
}

function restoreSearchScrollAnchor(displayArea, anchor) {
  if (!displayArea || !anchor) return;
  if (anchor.recordId) {
    const el = displayArea.querySelector(
      `.list-item[data-record-id="${CSS.escape(anchor.recordId)}"]`
    );
    if (el) {
      const areaTop = displayArea.getBoundingClientRect().top;
      const delta = el.getBoundingClientRect().top - areaTop - anchor.offsetTop;
      if (Math.abs(delta) > 0.5) {
        displayArea.scrollTop = Math.max(0, displayArea.scrollTop + delta);
      }
      if (typeof searchHeroController !== "undefined") {
        searchHeroController.syncScrollPosition?.();
      }
      return;
    }
  }
  displayArea.scrollTop = anchor.scrollTop;
  if (typeof searchHeroController !== "undefined") {
    searchHeroController.syncScrollPosition?.();
  }
}

function buildSearchListItemHTML(result) {
  const row = result.item;
  const addressHtml = highlightText(row.Address, result.matches, "Address");
  const officeHtml = highlightText(row.Office, result.matches, "Office");
  const PinHtml = highlightText(row.Pin, result.matches, "Pin");
  const isReadOnly =
    typeof isRecordReadOnly === "function" && isRecordReadOnly(row);
  const isBasePack = Boolean(row._isBasePack);
  const canWriteRow = !isReadOnly;
  const hasLiveDbId = !isReadOnly && !isBasePack;
  const isPriority = Number(row.priority) >= 1;
  const isUnverified = isUnverifiedRecord(row);
  const officeType = detectOfficeType(row.Address);
  const isAutoTopOffice = officeType === "HO" || officeType === "SO";
  const unverifiedBadgeHtml = isReadOnly
    ? ""
    : isUnverified
    ? `<span class="unverified-pill" title="${
        isBasePack
          ? "Offline base pack village — tap ✓ to verify"
          : "Bulk uploaded — not yet verified"
      }">${isBasePack ? "Base" : "Unverified"}</span>`
    : getVerifiedBadgeHTML(false, row);

  const priorityToggleHtml =
    canWriteRow && !isAutoTopOffice
      ? `<button
        type="button"
        class="card-priority-btn ${isPriority ? "is-active" : ""}"
        onclick="event.stopPropagation(); toggleRecordPriority('${escapeForOnclick(
          row.id
        )}', this)"
        title="${
          isPriority
            ? "Priority ON (Shared with all staff) — Tap to remove"
            : "Mark as Priority (Shared with all staff)"
        }"
        aria-label="Toggle Priority"
        aria-pressed="${isPriority ? "true" : "false"}"
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="${
          isPriority ? "currentColor" : "none"
        }" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
          <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"></polygon>
        </svg>
      </button>`
      : "";

  const recordRefs =
    hasLiveDbId && typeof getPostOfficeRefs === "function"
      ? getPostOfficeRefs(row.id)
      : [];
  const refCount = hasLiveDbId ? recordRefs.length || Number(row._rc || 0) : 0;
  const primaryRefName = recordRefs[0]?.name || row._rn || "Reference File";
  const hasRef = refCount > 0;
  const refTitle = hasRef
    ? refCount > 1
      ? `Open ${primaryRefName} (+${refCount - 1} more reference ${
          refCount - 1 === 1 ? "file" : "files"
        })`
      : `Open reference file: ${primaryRefName}`
    : "";
  const refToggleHtml = hasRef
    ? `<button
        type="button"
        class="card-ref-btn"
        onclick="event.stopPropagation(); openSearchRecordReference('${escapeForOnclick(
          row.id
        )}')"
        title="${escapeHTML(refTitle)}"
        aria-label="${escapeHTML(refTitle)}"
      >
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48"></path>
        </svg>
        ${refCount > 1 ? `<span class="ref-count-dot">${refCount}</span>` : ""}
      </button>`
    : "";

  const verifyToggleHtml =
    canWriteRow && isUnverified
      ? `<button
        type="button"
        class="card-verify-btn"
        onclick="event.stopPropagation(); verifySingleRecord('${escapeForOnclick(
          row.id
        )}')"
        title="Mark as Verified (Shared with all staff)"
        aria-label="Verify Address"
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">
          <polyline points="20 6 9 17 4 12"></polyline>
        </svg>
      </button>`
      : "";

  const hasCustomMap =
    hasLiveDbId &&
    (Boolean(row._cm) ||
      (typeof hasCustomPoMapLink === "function" && hasCustomPoMapLink(row.id)));

  const sideActionsHtml =
    priorityToggleHtml || refToggleHtml || verifyToggleHtml
      ? `<div class="search-card-side-actions">${priorityToggleHtml}${refToggleHtml}${verifyToggleHtml}</div>`
      : "";

  const showAreaBadge =
    activeSearchScope === "local" &&
    typeof getActiveCocoonLocalAreas === "function" &&
    getActiveCocoonLocalAreas().length > 1;
  const areaObj =
    showAreaBadge && typeof getSortingAreaForDistrict === "function"
      ? getSortingAreaForDistrict(row.district_code)
      : null;
  const areaBadgeHtml = areaObj
    ? `<span class="badge badge-area-tag">A${escapeHTML(
        String(areaObj.no)
      )}</span>`
    : "";

  const subdistHtml = row.subdistrict
    ? `<span class="badge badge-subdist">${escapeHTML(row.subdistrict)}</span>`
    : "";

  const rowClickAttr = isReadOnly
    ? ""
    : `onclick="openDirectoryChipActions(this)"`;

  const officeDblClickAttr = isReadOnly
    ? ""
    : `style="cursor: pointer; transition: 0.2s;" ondblclick="event.stopPropagation(); goToDirectoryOffice('${escapeForOnclick(
        row.Office
      )}')" title="Double-tap to open in Directory"`;

  const pinDblClickCall =
    isReadOnly || isBasePack
      ? `openPinGoogleMaps('${escapeForOnclick(row.Pin || "")}')`
      : `openRecordGoogleMaps('${escapeForOnclick(
          row.id
        )}', '${escapeForOnclick(row.Pin || "")}')`;

  return `
    <li class="list-item${isUnverified && !isReadOnly ? " is-unverified" : ""}${
    hasRef ? " has-ref" : ""
  }${isReadOnly ? " is-readonly" : ""}"
        ${rowClickAttr}
        data-record-id="${escapeHTML(row.id)}"
        data-address="${escapeHTML(row.Address)}"
        data-office="${escapeHTML(row.Office)}"
        data-pin="${escapeHTML(row.Pin || "")}"
        style="display: flex; flex-direction: column; align-items: flex-start; gap: 4px;">
        <div class="search-card-layout">
          <div class="search-card-main">
            <div class="office-title">${addressHtml}${unverifiedBadgeHtml}</div>
            <div class="sub-office">
              ${areaBadgeHtml}
              <span class="badge badge-primary" ${officeDblClickAttr}>${
    DM_ICONS.office
  }${officeHtml}</span>
  <span class="badge pin-map-badge${
    hasCustomMap ? " has-custom-map" : ""
  }" style="cursor: pointer; transition: 0.2s;" ondblclick="event.stopPropagation(); ${pinDblClickCall}" title="${
    hasCustomMap
      ? "Custom map pin saved — double-tap to open in Google Maps"
      : "Double-tap to open PIN in Google Maps"
  }">${DM_ICONS.pin}${PinHtml || "N/A"}</span>
              ${subdistHtml}
            </div>
          </div>
          ${sideActionsHtml}
        </div>
      </li>`;
}

function buildSearchTableRowHTML(result) {
  const row = result.item;
  const addressHtml = highlightText(row.Address, result.matches, "Address");
  const officeHtml = highlightText(row.Office, result.matches, "Office");
  const PinHtml = highlightText(row.Pin, result.matches, "Pin");
  const isReadOnly =
    typeof isRecordReadOnly === "function" && isRecordReadOnly(row);
  const isBasePack = Boolean(row._isBasePack);
  const canWriteRow = !isReadOnly;
  const hasLiveDbId = !isReadOnly && !isBasePack;
  const isPriority = Number(row.priority) >= 1;
  const isUnverified = isUnverifiedRecord(row);
  const officeType = detectOfficeType(row.Address);
  const isAutoTopOffice = officeType === "HO" || officeType === "SO";
  const tableUnverifiedHtml = isReadOnly
    ? ""
    : isUnverified
    ? `<span class="unverified-pill" title="${
        isBasePack
          ? "Offline base pack village — tap ✓ to verify"
          : "Bulk uploaded — not yet verified"
      }">${isBasePack ? "Base" : "Unverified"}</span>`
    : getVerifiedBadgeHTML(true, row);

  const tablePriorityBtn =
    canWriteRow && !isAutoTopOffice
      ? `<button
        type="button"
        class="table-priority-btn ${isPriority ? "is-active" : ""}"
        onclick="event.stopPropagation(); toggleRecordPriority('${escapeForOnclick(
          row.id
        )}', this)"
        title="${
          isPriority
            ? "Priority ON (Shared) — Tap to remove"
            : "Mark as Priority (Shared)"
        }"
        aria-label="Toggle Priority"
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill="${
          isPriority ? "currentColor" : "none"
        }" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
          <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"></polygon>
        </svg>
      </button>`
      : "";

  const recordRefs =
    hasLiveDbId && typeof getPostOfficeRefs === "function"
      ? getPostOfficeRefs(row.id)
      : [];
  const refCount = hasLiveDbId ? recordRefs.length || Number(row._rc || 0) : 0;
  const primaryRefName = recordRefs[0]?.name || row._rn || "Reference File";
  const hasRef = refCount > 0;
  const refTitle = hasRef
    ? refCount > 1
      ? `Open ${primaryRefName} (+${refCount - 1} more)`
      : `Open reference file: ${primaryRefName}`
    : "";
  const tableRefBtn = hasRef
    ? `<button
        type="button"
        class="table-ref-btn"
        onclick="event.stopPropagation(); openSearchRecordReference('${escapeForOnclick(
          row.id
        )}')"
        title="${escapeHTML(refTitle)}"
        aria-label="${escapeHTML(refTitle)}"
      >
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48"></path>
        </svg>
        ${refCount > 1 ? `<span class="ref-count-dot">${refCount}</span>` : ""}
      </button>`
    : "";

  const tableVerifyBtn =
    canWriteRow && isUnverified
      ? `<button
        type="button"
        class="table-verify-btn"
        onclick="event.stopPropagation(); verifySingleRecord('${escapeForOnclick(
          row.id
        )}')"
        title="Mark as Verified (Shared)"
        aria-label="Verify Address"
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">
          <polyline points="20 6 9 17 4 12"></polyline>
        </svg>
      </button>`
      : "";

  const hasCustomMap =
    hasLiveDbId &&
    (Boolean(row._cm) ||
      (typeof hasCustomPoMapLink === "function" && hasCustomPoMapLink(row.id)));

  const tableActionsHtml =
    tablePriorityBtn || tableRefBtn || tableVerifyBtn
      ? `<div class="table-row-actions">${tablePriorityBtn}${tableRefBtn}${tableVerifyBtn}</div>`
      : "";

  const rowClickAttr = isReadOnly
    ? ""
    : `onclick="openDirectoryChipActions(this)"`;

  const officeCellAttr = isReadOnly
    ? `style="color: var(--primary);"`
    : `style="cursor: pointer; color: var(--primary);" ondblclick="event.stopPropagation(); goToDirectoryOffice('${escapeForOnclick(
        row.Office
      )}')" title="Double-tap to open in Directory"`;

  const pinDblClickCall =
    isReadOnly || isBasePack
      ? `openPinGoogleMaps('${escapeForOnclick(row.Pin || "")}')`
      : `openRecordGoogleMaps('${escapeForOnclick(
          row.id
        )}', '${escapeForOnclick(row.Pin || "")}')`;

  return `<tr class="list-item${hasRef ? " has-ref" : ""}${
    isReadOnly ? " is-readonly" : ""
  }"
                ${rowClickAttr}
                data-record-id="${escapeHTML(row.id)}"
                data-address="${escapeHTML(row.Address)}"
                data-office="${escapeHTML(row.Office)}"
                data-pin="${escapeHTML(row.Pin || "")}">
                <td>
                  <div class="table-addr-cell">
                    <span>${addressHtml}${tableUnverifiedHtml}</span>
                    ${tableActionsHtml}
                  </div>
                </td>
                <td ${officeCellAttr}>
                   ${officeHtml}
                </td>
                <td class="pin-map-cell${
                  hasCustomMap ? " has-custom-map" : ""
                }" style="cursor: pointer; color: var(--primary);" ondblclick="event.stopPropagation(); ${pinDblClickCall}" title="${
    hasCustomMap
      ? "Custom map pin saved — double-tap to open in Google Maps"
      : "Double-tap to open PIN in Google Maps"
  }">
                   ${PinHtml || "-"}
                </td>
             </tr>`;
}

function buildSearchAskAiFooterHTML(activeQuery) {
  return `
    <div class="ask-ai-bottom-box" id="ask-ai-footer-box">
      <div class="ask-ai-bottom-text">
        🤔 Still not what you're looking for in these local matches?
      </div>
      <button
        type="button"
        class="ask-ai-bottom-btn"
        onclick="triggerInlineAiBelowResults('${escapeForOnclick(
          activeQuery
        )}')"
      >
        ✨ Ask AI for "${escapeHTML(activeQuery)}"
      </button>
    </div>
    <div id="ai-search-results-container"></div>`;
}

function renderResults(isLoadMore = false, silent = false, skipAnim = false) {
  const displayArea = document.getElementById("results-display-area");
  if (!displayArea) return;

  const noAnim = Boolean(silent || skipAnim || isLoadMore);
  const activeQuery = (
    document.getElementById("search-input")?.value || ""
  ).trim();
  const highlightQuery = (window.activeCleanSearchQuery || activeQuery).trim();

  if (!isLoadMore && !silent) {
    displayArea.scrollTop = 0;
    window.searchDisplayLimit = SEARCH_INITIAL_LIMIT;
    if (typeof searchHeroController !== "undefined") {
      searchHeroController.syncScrollPosition?.();
    }
  }

  const matchedDeliveryOffices = findMatchingDeliveryOfficesForSearch();
  const nextOfficeSig = getMatchedOfficesSignature(
    matchedDeliveryOffices,
    highlightQuery
  );

  if (currentFilteredData.length === 0) {
    const rawQuery = activeQuery;

    clearTimeout(aiSearchDebounceTimer);
    aiLatestRequestId++;
    if (aiActiveAbortController) {
      aiActiveAbortController.abort();
      aiActiveAbortController = null;
    }
    document.getElementById("force-ai-search-btn")?.classList.remove("loading");

    const chipFilteredEmpty =
      hasActiveSearchUniversalFilter() && searchUnfilteredResults.length > 0;
    const noFavsSavedAtAll =
      chipFilteredEmpty && searchFavOnly && getSavedFavoriteIdSet().size === 0;
    const emptySig = `${rawQuery}|${nextOfficeSig}|${chipFilteredEmpty}|${noFavsSavedAtAll}|${searchUnfilteredResults.length}`;

    if (
      silent &&
      searchDomPatchState.mode === "empty" &&
      searchDomPatchState.emptySig === emptySig
    ) {
      return;
    }

    searchDomPatchState.mode = "empty";
    searchDomPatchState.emptySig = emptySig;
    searchDomPatchState.officeSig = nextOfficeSig;
    searchDomPatchState.footerQuery = "";
    searchDomPatchState.rowOrder = [];
    searchDomPatchState.rowSigs.clear();

    const officeCardsHtml = buildSearchDeliveryOfficeCardsHTML(
      matchedDeliveryOffices,
      noAnim
    );

    if (matchedDeliveryOffices.length > 0) {
      let html = officeCardsHtml;
      if (activeSearchScope !== "explore" && rawQuery.length >= 3) {
        html += `
          <div class="ask-ai-bottom-box" id="ask-ai-footer-box">
            <div class="ask-ai-bottom-text">
              🤔 Looking for a village or beat instead of the main office?
            </div>
            <button
              type="button"
              class="ask-ai-bottom-btn"
              onclick="triggerInlineAiBelowResults('${escapeForOnclick(
                rawQuery
              )}')"
            >
              ✨ Ask AI for "${escapeHTML(rawQuery)}"
            </button>
          </div>
          <div id="ai-search-results-container"></div>`;
      }
      displayArea.innerHTML = html;
      return;
    }

    const emptyMessageHtml = noFavsSavedAtAll
      ? `No saved favorites yet. Tap any address → <b>${DM_ICONS.fav} Save</b> to bookmark it on this device.`
      : chipFilteredEmpty
      ? `No results match your active filter chips (${searchUnfilteredResults.length} hidden by chips).`
      : activeSearchScope === "explore" && rawQuery
      ? `No match found in ${escapeHTML(
          activeExploreDistrictMeta?.dn || "selected district"
        )} for "<b>${escapeHTML(rawQuery)}</b>".`
      : rawQuery
      ? `No match found in local database for "<b>${escapeHTML(rawQuery)}</b>".`
      : `No matching records found for the active filters.`;

    const resetChipBtnHtml =
      activeSearchScope !== "explore" && hasActiveSearchUniversalFilter()
        ? `<button type="button" class="dm-btn dm-btn-secondary dm-btn-sm" onclick="resetSearchUniversalFilters()">Reset Filter Chips</button>`
        : "";

    const askAiBottomHtml =
      activeSearchScope !== "explore" &&
      rawQuery.length >= 3 &&
      !chipFilteredEmpty
        ? `
          <div class="ask-ai-bottom-box" id="ask-ai-footer-box">
            <div class="ask-ai-bottom-text">
              Not in DakMitra's local records. Want an online AI estimate?
            </div>
            <button
              type="button"
              class="ask-ai-bottom-btn"
              onclick="triggerInlineAiBelowResults('${escapeForOnclick(
                rawQuery
              )}')"
            >
              ✨ Ask AI for "${escapeHTML(rawQuery)}"
            </button>
          </div>
          <div id="ai-search-results-container"></div>`
        : "";

    displayArea.innerHTML = `
        <ul class="list-container" style="margin: 0; list-style: none;">
          <li class="list-empty" style="margin: 4px 0; gap: 10px;">
            <span>🔍 ${emptyMessageHtml}</span>
            ${resetChipBtnHtml}
          </li>
        </ul>
        ${askAiBottomHtml}`;
    return;
  }

  clearTimeout(aiSearchDebounceTimer);
  if (aiActiveAbortController) {
    aiActiveAbortController.abort();
    aiActiveAbortController = null;
  }

  const isTable = viewMode === "table";
  const buildRowHtml = isTable
    ? buildSearchTableRowHTML
    : buildSearchListItemHTML;
  const visibleSlice = currentFilteredData.slice(0, window.searchDisplayLimit);
  const nextOrder = new Array(visibleSlice.length);
  const nextSigs = new Array(visibleSlice.length);
  const nextSigMap = new Map();

  for (let i = 0; i < visibleSlice.length; i++) {
    const idStr = String(visibleSlice[i].item.id);
    const sig = getSearchResultSignature(visibleSlice[i], highlightQuery);
    nextOrder[i] = idStr;
    nextSigs[i] = sig;
    nextSigMap.set(idStr, sig);
  }

  const needSentinel = window.searchDisplayLimit < currentFilteredData.length;
  const nextFooterQuery =
    activeSearchScope !== "explore" && activeQuery.length >= 3
      ? activeQuery
      : "";
  const sentinelHtml = `<div id="search-sentinel" style="height: 40px; text-align: center; padding: 10px; color: var(--text-light); font-size: 13px;">Loading more results...</div>`;

  const listRootEl = isTable
    ? displayArea.querySelector(":scope > table.data-table")
    : displayArea.querySelector(":scope > ul.list-container");
  const listContainer = isTable
    ? listRootEl?.querySelector("tbody") || null
    : listRootEl;

  const canPatchInPlace =
    searchDomPatchState.mode === viewMode && Boolean(listContainer);

  // --- FAST FULL RENDER (First boot, mode switch, or returning from empty/AI) ---
  if (!canPatchInPlace) {
    const officeCardsHtml = buildSearchDeliveryOfficeCardsHTML(
      matchedDeliveryOffices,
      noAnim
    );
    const rowsHtml = visibleSlice.map(buildRowHtml).join("");

    let html = isTable
      ? `${officeCardsHtml}<table class="data-table"><thead><tr><th>Address</th><th>Office</th><th>Pin</th></tr></thead><tbody>${rowsHtml}</tbody></table>`
      : `${officeCardsHtml}<ul class="list-container${
          noAnim ? " no-card-anim" : ""
        }" style="margin:0; list-style:none;">${rowsHtml}</ul>`;

    if (needSentinel) html += sentinelHtml;
    if (nextFooterQuery) html += buildSearchAskAiFooterHTML(nextFooterQuery);

    displayArea.innerHTML = html;

    searchDomPatchState.mode = viewMode;
    searchDomPatchState.emptySig = "";
    searchDomPatchState.officeSig = nextOfficeSig;
    searchDomPatchState.footerQuery = nextFooterQuery;
    searchDomPatchState.rowOrder = nextOrder;
    searchDomPatchState.rowSigs = nextSigMap;

    setupSearchObserver();
    return;
  }

  // --- SURGICAL IN-PLACE PATCH (Zero full-page rebuild) ---
  const scrollAnchor = silent ? captureSearchScrollAnchor(displayArea) : null;

  // 1. Patch pinned Delivery Office cards only if they actually changed
  if (nextOfficeSig !== searchDomPatchState.officeSig) {
    const existingOfficeWrap = displayArea.querySelector(
      ":scope > .search-office-cards-wrap"
    );
    if (existingOfficeWrap) existingOfficeWrap.remove();
    if (nextOfficeSig) {
      const officeCardsHtml = buildSearchDeliveryOfficeCardsHTML(
        matchedDeliveryOffices,
        noAnim
      );
      if (officeCardsHtml) {
        displayArea.insertAdjacentHTML("afterbegin", officeCardsHtml);
      }
    }
    searchDomPatchState.officeSig = nextOfficeSig;
  }

  if (!isTable && noAnim) {
    listContainer.classList.add("no-card-anim");
  }

  const prevOrder = searchDomPatchState.rowOrder;
  const prevSigs = searchDomPatchState.rowSigs;

  // 2. Patch rows inside <ul> / <tbody>
  let isSameOrder = nextOrder.length === prevOrder.length;
  if (isSameOrder) {
    for (let i = 0; i < nextOrder.length; i++) {
      if (nextOrder[i] !== prevOrder[i]) {
        isSameOrder = false;
        break;
      }
    }
  }

  let isPureAppend = false;
  if (!isSameOrder && nextOrder.length > prevOrder.length) {
    isPureAppend = true;
    for (let i = 0; i < prevOrder.length; i++) {
      if (
        nextOrder[i] !== prevOrder[i] ||
        prevSigs.get(prevOrder[i]) !== nextSigs[i]
      ) {
        isPureAppend = false;
        break;
      }
    }
  }

  if (isSameOrder) {
    // Fast path A: Same visible IDs & order — patch ONLY rows whose data changed
    const domRows = listContainer.children;
    if (domRows.length === nextOrder.length) {
      for (let i = 0; i < nextOrder.length; i++) {
        const idStr = nextOrder[i];
        if (prevSigs.get(idStr) === nextSigs[i]) continue;
        const oldEl = domRows[i];
        const newEl = parseSearchRowElement(
          buildRowHtml(visibleSlice[i]),
          isTable
        );
        if (oldEl && newEl) {
          if (oldEl.classList.contains("selected-chip")) {
            newEl.classList.add("selected-chip");
          }
          oldEl.replaceWith(newEl);
        }
      }
    } else {
      listContainer.innerHTML = visibleSlice.map(buildRowHtml).join("");
    }
  } else if (isPureAppend) {
    // Fast path B: Infinite scroll — append ONLY newly loaded rows
    const appendedHtml = visibleSlice
      .slice(prevOrder.length)
      .map(buildRowHtml)
      .join("");
    if (appendedHtml) {
      listContainer.insertAdjacentHTML("beforeend", appendedHtml);
    }
  } else {
    // General path: Keyed reconciliation for inserts/deletes/reorders
    let overlapCount = 0;
    for (let i = 0; i < nextOrder.length; i++) {
      if (prevSigs.has(nextOrder[i])) overlapCount++;
    }

    if (!silent && !isLoadMore && overlapCount < nextOrder.length * 0.3) {
      // Brand new search query with mostly different items: swap inner rows once
      listContainer.innerHTML = visibleSlice.map(buildRowHtml).join("");
    } else {
      const existingNodes = new Map();
      const children = listContainer.children;
      for (let i = 0; i < children.length; i++) {
        const el = children[i];
        const idAttr = el.getAttribute("data-record-id");
        if (idAttr && !existingNodes.has(idAttr)) {
          existingNodes.set(idAttr, el);
        }
      }

      let cursor = listContainer.firstElementChild;
      for (let i = 0; i < visibleSlice.length; i++) {
        const idStr = nextOrder[i];
        const sig = nextSigs[i];
        let node = existingNodes.get(idStr);

        if (node) {
          existingNodes.delete(idStr);
          if (prevSigs.get(idStr) !== sig) {
            const replacement = parseSearchRowElement(
              buildRowHtml(visibleSlice[i]),
              isTable
            );
            if (replacement) {
              if (node.classList.contains("selected-chip")) {
                replacement.classList.add("selected-chip");
              }
              node.replaceWith(replacement);
              if (cursor === node) cursor = replacement;
              node = replacement;
            }
          }
        } else {
          node = parseSearchRowElement(buildRowHtml(visibleSlice[i]), isTable);
        }

        if (!node) continue;
        if (node !== cursor) {
          listContainer.insertBefore(node, cursor);
        } else {
          cursor = cursor.nextElementSibling;
        }
      }

      existingNodes.forEach((staleNode) => staleNode.remove());
    }
  }

  // 3. Patch infinite-scroll sentinel only if needed
  const existingSentinel = document.getElementById("search-sentinel");
  if (needSentinel && !existingSentinel) {
    listRootEl.insertAdjacentHTML("afterend", sentinelHtml);
  } else if (!needSentinel && existingSentinel) {
    existingSentinel.remove();
  }

  // 4. Patch Ask-AI footer only if query changed
  if (nextFooterQuery !== searchDomPatchState.footerQuery) {
    document.getElementById("ask-ai-footer-box")?.remove();
    document.getElementById("ai-search-results-container")?.remove();
    if (nextFooterQuery) {
      displayArea.insertAdjacentHTML(
        "beforeend",
        buildSearchAskAiFooterHTML(nextFooterQuery)
      );
    }
    searchDomPatchState.footerQuery = nextFooterQuery;
  }

  searchDomPatchState.rowOrder = nextOrder;
  searchDomPatchState.rowSigs = nextSigMap;

  if (scrollAnchor) {
    restoreSearchScrollAnchor(displayArea, scrollAnchor);
  }

  setupSearchObserver();
}

// --- SEARCH QUOTA HELPERS (Settled Lookup Tracking & Hard-Limit Card) ---
let searchQuotaTimer = null;
let lastTrackedSearchLookupKey = "";
let lastSearchQuotaPromptMs = 0;

function buildCurrentSearchLookupKey() {
  const q = document.getElementById("search-input")?.value.trim() || "";
  const filterVal =
    document.querySelector('input[name="searchFilter"]:checked')?.value ||
    "address";
  const filterOffice = getLockedOfficeInputValue("filter-office");
  const filterPin = document.getElementById("filter-pin")?.value.trim() || "";
  if (q.length < 2 && !filterOffice && !filterPin) return "";
  return `${q.toLowerCase()}|${filterVal}|${filterOffice.toLowerCase()}|${filterPin.toLowerCase()}`;
}

function getSearchQuotaLockState() {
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

function openSearchQuotaSheet(bucket = "lookups", label = "Daily Lookups") {
  if (typeof getQuotaSnapshot !== "function") return;
  const snap = getQuotaSnapshot();
  const b = snap.buckets?.[bucket];
  const payload = snap.offlineLocked
    ? {
        reason: "OFFLINE_VERIFY_REQUIRED",
        bucket,
        message: snap.offlineReason,
        snapshot: snap,
      }
    : {
        reason: "QUOTA_EXCEEDED",
        bucket,
        label,
        used: b?.used ?? 0,
        limit: b?.limit ?? 0,
        refillText: snap.refillText,
        snapshot: snap,
      };
  if (typeof window.onQuotaBlocked === "function") {
    window.onQuotaBlocked(payload);
  } else {
    showToast(
      snap.offlineLocked
        ? `📴 ${snap.offlineReason}`
        : `⏳ ${label} quota reached (${payload.used}/${payload.limit}). Refills in ${snap.refillText}.`,
      "warning"
    );
  }
}

function renderSearchQuotaBlockedCard(snap) {
  const displayArea = document.getElementById("results-display-area");
  if (!displayArea) return;

  searchDomPatchState.mode = "empty";
  searchDomPatchState.emptySig = "";
  searchDomPatchState.officeSig = "";
  searchDomPatchState.footerQuery = "";
  searchDomPatchState.rowOrder = [];
  searchDomPatchState.rowSigs.clear();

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

  displayArea.innerHTML = `
    <ul class="list-container" style="margin: 0; list-style: none;">
      <li class="list-empty" style="margin: 4px 0; gap: 10px;">
        <span>${msg}</span>
        <div style="display:flex; gap:8px; flex-wrap:wrap; justify-content:center;">
          <button type="button" class="dm-btn dm-btn-primary dm-btn-sm" onclick="openSearchQuotaSheet('lookups', 'Daily Lookups')">⭐ View Plan &amp; Quota</button>
          <button type="button" class="dm-btn dm-btn-secondary dm-btn-sm" onclick="resetAllSearchAndFilters()">Clear Search</button>
        </div>
      </li>
    </ul>`;
}

function commitSearchQuotaLookup(keyOverride = null) {
  clearTimeout(searchQuotaTimer);
  searchQuotaTimer = null;
  if (typeof trackAndCheckQuota !== "function") return;
  const key =
    keyOverride !== null ? keyOverride : buildCurrentSearchLookupKey();
  if (!key || key === lastTrackedSearchLookupKey) return;
  const res = trackAndCheckQuota("search", 1);
  if (res && res.allowed !== false) {
    lastTrackedSearchLookupKey = key;
  }
}

function scheduleSearchQuotaCommit(lookupKey, delayMs = 900) {
  clearTimeout(searchQuotaTimer);
  searchQuotaTimer = null;
  if (!lookupKey || lookupKey === lastTrackedSearchLookupKey) return;
  searchQuotaTimer = setTimeout(
    () => commitSearchQuotaLookup(lookupKey),
    delayMs
  );
}

// --- SMART RECENT SEARCH HISTORY COMMIT (Enter, Scroll, Tap, Voice, or 1.2s Pause) ---
let searchHistorySaveTimer = null;
let lastCommittedSearchTerm = "";

function commitCurrentSearchToHistory() {
  clearTimeout(searchHistorySaveTimer);
  searchHistorySaveTimer = null;
  const term = document.getElementById("search-input")?.value.trim() || "";
  if (term.length < 3) return;
  const termLower = term.toLowerCase();
  if (termLower === lastCommittedSearchTerm) return;
  lastCommittedSearchTerm = termLower;
  saveSearchTerm(term);
}

function scheduleSearchHistoryCommit(delayMs = 1200) {
  clearTimeout(searchHistorySaveTimer);
  const term = document.getElementById("search-input")?.value.trim() || "";
  if (term.length < 3) return;
  searchHistorySaveTimer = setTimeout(commitCurrentSearchToHistory, delayMs);
}

// --- SEARCH INPUT LISTENERS ---
(function initSearchInputListeners() {
  const searchInput = document.getElementById("search-input");
  if (!searchInput) return;

  searchInput.addEventListener("focus", function () {
    window.speechSynthesis.cancel();
    document.getElementById("advanced-filters-panel").classList.add("hidden");
    document.getElementById("search-history-panel").classList.add("hidden");
    closeAllDropdowns();
    if (typeof ensureFuseReady === "function") ensureFuseReady();
  });

  let searchTimeout;
  searchInput.addEventListener("input", function () {
    const clearBtn = document.getElementById("clear-search-btn");
    if (this.value.length > 0) {
      clearBtn.classList.remove("hidden");
      document.getElementById("advanced-filters-panel").classList.add("hidden");
      document.getElementById("search-history-panel").classList.add("hidden");
      closeAllDropdowns();
    } else {
      clearBtn.classList.add("hidden");
    }

    clearTimeout(searchTimeout);
    searchTimeout = setTimeout(
      () => triggerSearch(false, { isTyping: true }),
      60
    );
  });

  // Save search term & settle lookup quota when user scrolls or taps a result
  const resultsArea = document.getElementById("results-display-area");
  if (resultsArea) {
    resultsArea.addEventListener(
      "scroll",
      () => {
        if (!searchHistorySaveTimer && !searchQuotaTimer) return;
        if (resultsArea.scrollTop > 10) {
          if (searchHistorySaveTimer) commitCurrentSearchToHistory();
          if (searchQuotaTimer) commitSearchQuotaLookup();
        }
      },
      { passive: true }
    );
    resultsArea.addEventListener(
      "pointerdown",
      (e) => {
        if (e.target.closest(".list-item, .search-office-card")) {
          commitCurrentSearchToHistory();
          commitSearchQuotaLookup();
        }
      },
      { passive: true }
    );
  }
})();

// --- ONLINE AI FALLBACK SEARCH ---
const AI_CACHE_STORAGE_KEY = "dakmitra_ai_search_cache";
const AI_CACHE_MAX_ENTRIES = 40;
const AI_CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

let aiSearchDebounceTimer = null;
let aiActiveAbortController = null;
let aiMemoryCache = {};
let aiLatestRequestId = 0;

function readPersistentAiCache() {
  try {
    const raw = JSON.parse(localStorage.getItem(AI_CACHE_STORAGE_KEY));
    return raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  } catch (_) {
    return {};
  }
}

function getAiCacheKey(query) {
  const q = String(query || "")
    .trim()
    .toLowerCase();
  if (!q) return "";
  const hubPrefix = String(activeCocoon?.hub_code || "MZP")
    .trim()
    .toUpperCase();
  return `${hubPrefix}:${q}`;
}

function getCachedAiEstimation(query) {
  const key = getAiCacheKey(query);
  if (!key) return null;

  if (Array.isArray(aiMemoryCache[key]) && aiMemoryCache[key].length > 0) {
    return aiMemoryCache[key];
  }

  const store = readPersistentAiCache();
  const entry = store[key];
  if (
    entry &&
    Array.isArray(entry.results) &&
    entry.results.length > 0 &&
    Date.now() - Number(entry.ts || 0) < AI_CACHE_TTL_MS
  ) {
    aiMemoryCache[key] = entry.results;
    return entry.results;
  }
  return null;
}

function setCachedAiEstimation(query, results) {
  const key = getAiCacheKey(query);
  if (!key || !Array.isArray(results) || results.length === 0) return;

  aiMemoryCache[key] = results;
  try {
    const store = readPersistentAiCache();
    const now = Date.now();
    store[key] = { ts: now, results };

    const entries = Object.entries(store)
      .filter(
        ([, val]) =>
          val &&
          Array.isArray(val.results) &&
          now - Number(val.ts || 0) < AI_CACHE_TTL_MS
      )
      .sort((a, b) => Number(b[1].ts || 0) - Number(a[1].ts || 0))
      .slice(0, AI_CACHE_MAX_ENTRIES);

    localStorage.setItem(
      AI_CACHE_STORAGE_KEY,
      JSON.stringify(Object.fromEntries(entries))
    );
  } catch (_) {}
}

function triggerInlineAiBelowResults(query) {
  const footerBox = document.getElementById("ask-ai-footer-box");
  if (footerBox) {
    footerBox.innerHTML = `
        <div class="ai-fallback-banner-icon">⚠️</div>
        <div class="ai-fallback-banner-text" style="flex: 1;">
          <strong>AI Online Estimation (Requested Manually)</strong>
          <span>
            Local results didn't match "${escapeHTML(
              query
            )}". Showing <b>AI-estimated postal routing</b> below—please verify before sorting.
          </span>
        </div>
      `;
    footerBox.className = "ai-fallback-banner";
  }

  scheduleAutoAiSearch(query, true);

  const aiContainer = document.getElementById("ai-search-results-container");
  if (aiContainer) {
    setTimeout(() => {
      aiContainer.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }, 100);
  }
}

function forceAiSearch() {
  const aiBtn = document.getElementById("force-ai-search-btn");

  if (aiBtn && aiBtn.classList.contains("loading")) {
    clearTimeout(aiSearchDebounceTimer);
    aiLatestRequestId++;
    if (aiActiveAbortController) {
      aiActiveAbortController.abort();
      aiActiveAbortController = null;
    }
    aiBtn.classList.remove("loading");

    if (currentFilteredData && currentFilteredData.length > 0) {
      renderResults(false);
    } else {
      const container = document.getElementById("ai-search-results-container");
      if (container) {
        container.innerHTML = `
            <ul class="list-container">
              <li class="list-empty" style="margin-top:0;">
                <span>⏹️ AI search stopped.</span>
              </li>
            </ul>`;
      }
    }

    showToast("⏹️ AI search stopped");
    return;
  }

  const searchInput = document.getElementById("search-input");
  const rawQuery = searchInput ? searchInput.value.trim() : "";

  if (rawQuery.length < 3) {
    if (searchInput) searchInput.focus();
    return showToast("✍️ Type at least 3 letters in the search bar to ask AI!");
  }

  saveSearchTerm(rawQuery);

  const displayArea = document.getElementById("results-display-area");
  displayArea.scrollTop = 0;

  const localCount = currentFilteredData ? currentFilteredData.length : 0;

  displayArea.innerHTML = `
      <div class="ai-fallback-banner">
        <div class="ai-fallback-banner-icon">✨</div>
        <div class="ai-fallback-banner-text" style="flex: 1;">
          <strong>Forced Online AI Postal Lookup</strong>
          <span>
            Showing <b>AI-estimated routing</b> for "${escapeHTML(rawQuery)}"${
    localCount > 0
      ? ` (bypassed ${localCount} local fuzzy ${
          localCount === 1 ? "match" : "matches"
        })`
      : " (no exact match in local database)"
  }. Please verify before sorting.
          </span>
        </div>
        ${
          localCount > 0
            ? `<button type="button" class="toolbar-btn" style="background: var(--card-bg); border: 1px solid var(--border); flex-shrink: 0;" onclick="renderResults(false)">↩️ Local (${localCount})</button>`
            : ""
        }
      </div>
      <div id="ai-search-results-container"></div>`;

  scheduleAutoAiSearch(rawQuery, true);
}

function scheduleAutoAiSearch(query, immediate = false) {
  clearTimeout(aiSearchDebounceTimer);
  if (aiActiveAbortController) {
    aiActiveAbortController.abort();
    aiActiveAbortController = null;
  }

  const container = document.getElementById("ai-search-results-container");
  if (!container) return;

  const cachedHit = getCachedAiEstimation(query);
  if (cachedHit) {
    renderAiEstimationCards(query.trim(), cachedHit);
    return;
  }

  if (!navigator.onLine) {
    showOfflineToast("AI lookup requires internet.", true);
    container.innerHTML = `
        <ul class="list-container">
          <li class="list-empty" style="margin-top:0;">
            <span>📴 You are offline. Connect to the internet for AI postal estimation.</span>
          </li>
        </ul>`;
    return;
  }

  container.innerHTML = `
      <div style="text-align: center; padding: 20px 12px;">
        <div class="approvals-loader-pill">
          <div class="approvals-spinner"></div>
          <span>✨ AI is searching online for "${escapeHTML(query)}"...</span>
        </div>
      </div>`;

  aiSearchDebounceTimer = setTimeout(
    () => {
      executeAiOfficeEstimation(query);
    },
    immediate ? 0 : 700
  );
}

function buildDeliveryOfficesListContext() {
  const officeMap = new Map();

  if (
    Array.isArray(cachedDeliveryOffices) &&
    cachedDeliveryOffices.length > 0
  ) {
    cachedDeliveryOffices.forEach((d) => {
      if (!d || d.is_home_hub) return;
      const off = String(d.office_name || "").trim();
      const pin = d.pin ? String(d.pin).trim() : "N/A";
      if (off && !officeMap.has(off.toLowerCase())) {
        officeMap.set(off.toLowerCase(), `- ${off} (${pin})`);
      }
    });
  } else if (Array.isArray(cachedPostOffices)) {
    cachedPostOffices.forEach((row) => {
      const off = String(row.Office || "").trim();
      const pin = row.Pin ? String(row.Pin).trim() : "N/A";
      if (off && !officeMap.has(off.toLowerCase())) {
        officeMap.set(off.toLowerCase(), `- ${off} (${pin})`);
      }
    });
  }

  return Array.from(officeMap.values()).sort().join("\n");
}

function buildActiveAiHubContext() {
  const areaDcs =
    typeof getActiveScopeAreaDistricts === "function"
      ? getActiveScopeAreaDistricts()
      : null;
  const targetDcs =
    Array.isArray(areaDcs) && areaDcs.length > 0
      ? areaDcs
      : Array.isArray(activeCocoon?.cocoon_districts) &&
        activeCocoon.cocoon_districts.length > 0
      ? activeCocoon.cocoon_districts
      : [170, 184];

  const metaList = Array.isArray(indiaMetaCache?.districts)
    ? indiaMetaCache.districts
    : [];
  const metaByDc = new Map(metaList.map((d) => [Number(d.dc), d]));

  const districts = [];
  let stateName = "";
  targetDcs.forEach((dc) => {
    const m = metaByDc.get(Number(dc));
    if (m?.dn) districts.push(m.dn);
    if (!stateName && m?.sn) stateName = m.sn;
  });

  const dcSet = new Set(targetDcs.map(Number));
  const pinPrefixes = Array.from(
    new Set(
      (cachedDeliveryOffices || [])
        .filter(
          (d) =>
            !d.is_home_hub &&
            d.pin &&
            (dcSet.size === 0 ||
              !d.district_code ||
              dcSet.has(Number(d.district_code)))
        )
        .map((d) => String(d.pin).trim().slice(0, 3))
        .filter((p) => /^\d{3}$/.test(p))
    )
  ).slice(0, 15);

  return {
    hubName: activeCocoon?.hub_name || "Mirzapur ICH",
    stateName: stateName || "Uttar Pradesh",
    districts: districts.length > 0 ? districts : ["Mirzapur", "Sonbhadra"],
    pinPrefixes: pinPrefixes.length > 0 ? pinPrefixes : ["231"],
  };
}

async function executeAiOfficeEstimation(query) {
  const container = document.getElementById("ai-search-results-container");
  if (!container) return;

  const aiBtn = document.getElementById("force-ai-search-btn");
  if (aiBtn) aiBtn.classList.add("loading");

  const exactUserQuery = query.trim();
  const cachedResults = getCachedAiEstimation(exactUserQuery);

  if (cachedResults) {
    if (aiBtn) aiBtn.classList.remove("loading");
    renderAiEstimationCards(exactUserQuery, cachedResults);
    return;
  }

  if (typeof getQuotaSnapshot === "function") {
    const preSnap = getQuotaSnapshot();
    if (
      preSnap.mode === "hard_limit" &&
      !preSnap.isExempt &&
      preSnap.buckets?.ai_calls?.exhausted
    ) {
      if (aiBtn) aiBtn.classList.remove("loading");
      const used = preSnap.buckets.ai_calls.used ?? 0;
      const limit = preSnap.buckets.ai_calls.limit ?? 0;
      const refillText = preSnap.refillText || "midnight IST";

      if (typeof window.onQuotaBlocked === "function") {
        window.onQuotaBlocked({
          reason: "QUOTA_EXCEEDED",
          bucket: "ai_calls",
          label: "AI Search",
          used,
          limit,
          refillText,
          snapshot: preSnap,
        });
      } else {
        showToast(
          `⏳ Daily AI Search quota reached (${used}/${limit}). Refills in ${refillText}.`,
          "warning"
        );
      }

      container.innerHTML = `
        <ul class="list-container">
          <li class="list-empty" style="margin-top:0; gap:10px;">
            <span>⏳ Daily AI Search limit reached (${escapeHTML(
              String(used)
            )}/${escapeHTML(String(limit))}). Refills in ${escapeHTML(
        refillText
      )}.</span>
            <button type="button" class="dm-btn dm-btn-primary dm-btn-sm" onclick="openSearchQuotaSheet('ai_calls', 'AI Search')">⭐ View Plan &amp; Quota</button>
          </li>
        </ul>`;
      return;
    }
  }

  const thisRequestId = ++aiLatestRequestId;
  aiActiveAbortController = new AbortController();

  try {
    const deliveryOfficesList = buildDeliveryOfficesListContext();

    await ensureSupabaseReady();
    const { data, error } = await supabaseClient.functions.invoke(
      "ai-postal-search",
      {
        body: {
          query: exactUserQuery,
          deliveryOffices: deliveryOfficesList,
          hubContext: buildActiveAiHubContext(),
        },
      }
    );

    if (thisRequestId !== aiLatestRequestId) return;

    if (error) {
      let errMsg = error.message || "AI Lookup Error";
      let errCode = "";
      let errQuota = null;
      const httpStatus = error.context?.status || 0;
      try {
        const errBody = await error.context?.json();
        if (errBody?.error) errMsg = errBody.error;
        if (errBody?.code) errCode = String(errBody.code);
        if (errBody?.quota && typeof errBody.quota === "object") {
          errQuota = errBody.quota;
        }
      } catch (_) {}

      if (errQuota && typeof applyServerAiQuotaResult === "function") {
        applyServerAiQuotaResult(errQuota);
      }

      if (httpStatus === 429 || errCode === "QUOTA_EXCEEDED") {
        if (aiBtn) aiBtn.classList.remove("loading");
        const snap =
          typeof getQuotaSnapshot === "function" ? getQuotaSnapshot() : null;
        const used =
          typeof errQuota?.used === "number"
            ? errQuota.used
            : snap?.buckets?.ai_calls?.used ?? 0;
        const limit =
          typeof errQuota?.limit === "number"
            ? errQuota.limit
            : snap?.buckets?.ai_calls?.limit ?? 0;
        const refillText = snap?.refillText || "midnight IST";

        if (typeof window.onQuotaBlocked === "function") {
          window.onQuotaBlocked({
            reason: "QUOTA_EXCEEDED",
            bucket: "ai_calls",
            label: "AI Search",
            used,
            limit,
            refillText,
            snapshot: snap,
          });
        } else {
          showToast(
            `⏳ Daily AI Search quota reached (${used}/${limit}). Refills in ${refillText}.`,
            "warning"
          );
        }

        if (container) {
          container.innerHTML = `
            <ul class="list-container">
              <li class="list-empty" style="margin-top:0; gap:10px;">
                <span>⏳ Daily AI Search limit reached (${escapeHTML(
                  String(used)
                )}/${escapeHTML(String(limit))}). Refills in ${escapeHTML(
            refillText
          )}.</span>
                <button type="button" class="dm-btn dm-btn-primary dm-btn-sm" onclick="openSearchQuotaSheet('ai_calls', 'AI Search')">⭐ View Plan &amp; Quota</button>
              </li>
            </ul>`;
        }
        return;
      }

      const apiErr = new Error(errMsg);
      apiErr.isOverloaded = httpStatus === 503 || errCode === "AI_OVERLOADED";
      throw apiErr;
    }

    if (data?.quota && typeof applyServerAiQuotaResult === "function") {
      applyServerAiQuotaResult(data.quota);
    }

    const rawText = String(data?.text || "[]")
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```$/i, "")
      .trim();

    let parsedResults = [];
    try {
      const parsed = JSON.parse(rawText);
      if (Array.isArray(parsed)) parsedResults = parsed;
      else if (parsed && typeof parsed === "object") parsedResults = [parsed];
    } catch (_) {
      const jsonMatch = rawText.match(/\[[\s\S]*\]/);
      if (jsonMatch) {
        try {
          const arr = JSON.parse(jsonMatch[0]);
          if (Array.isArray(arr)) parsedResults = arr;
        } catch (__) {}
      }
    }

    if (parsedResults.length > 0) {
      setCachedAiEstimation(exactUserQuery, parsedResults);
    }

    if (aiBtn) aiBtn.classList.remove("loading");
    renderAiEstimationCards(exactUserQuery, parsedResults);
  } catch (err) {
    if (aiBtn) aiBtn.classList.remove("loading");
    if (err.name === "AbortError" || thisRequestId !== aiLatestRequestId)
      return;
    if (container) {
      const isBusy = Boolean(err?.isOverloaded);
      const msgColor = isBusy ? "var(--accent)" : "#ef4444";
      const msgText = isBusy
        ? "⏳ AI servers are temporarily busy. Wait a few seconds and tap Retry (no daily quota used)."
        : `⚠️ AI Lookup Error: ${err.message}`;
      container.innerHTML = `
          <ul class="list-container">
            <li class="list-empty" style="margin-top:0; gap:10px;">
              <span style="color:${msgColor};">${escapeHTML(msgText)}</span>
              <button type="button" class="dm-btn dm-btn-secondary dm-btn-sm" onclick="scheduleAutoAiSearch('${escapeForOnclick(
                exactUserQuery
              )}', true)">🔄 Retry AI Search</button>
            </li>
          </ul>`;
    }
  }
}

function renderAiEstimationCards(query, estimations) {
  const container = document.getElementById("ai-search-results-container");
  if (!container) return;

  const activeHubLabel = activeCocoon?.hub_name || "your sorting hub";

  if (!Array.isArray(estimations) || estimations.length === 0) {
    container.innerHTML = `
        <ul class="list-container">
          <li class="list-empty" style="margin-top:0;">
            <span>🤖 AI could not confidently identify a serving Post Office under ${escapeHTML(
              activeHubLabel
            )} for "${escapeHTML(query)}".</span>
          </li>
        </ul>`;
    return;
  }

  let html = "";
  estimations.forEach((est) => {
    const locality = est.searched_text || query;
    const servingBeat = est.serving_bo_or_beat || "";
    const office = est.recommended_office || "Unknown Office";
    const district = est.district || "";
    const pin = est.pin || "N/A";
    const confidence = est.confidence || "Medium";
    const reason =
      est.reason || `Estimated based on ${activeHubLabel} postal geography.`;

    const existsInLocalDb = cachedPostOffices.some(
      (r) =>
        String(r.Office || "")
          .trim()
          .toLowerCase() === office.trim().toLowerCase()
    );

    html += `
        <div class="ai-result-card">
          <div class="ai-card-top-row">
            <span class="ai-badge">✨ AI Estimated Route (Not in Database)</span>
            <span class="ai-confidence-pill">🎯 Confidence: ${escapeHTML(
              confidence
            )}</span>
          </div>
  
          <div class="office-title" style="margin-bottom: 8px;">
            ${escapeHTML(locality)}
            ${
              servingBeat &&
              servingBeat.toLowerCase() !== locality.toLowerCase()
                ? `<span style="font-size: 13px; font-weight: 600; color: var(--text-light);"> (via ${escapeHTML(
                    servingBeat
                  )})</span>`
                : ""
            }
          </div>
  
          <div class="sub-office">
            <span class="badge badge-primary" style="cursor: pointer;" onclick="goToDirectoryOffice('${escapeForOnclick(
              office
            )}')">
              🏢 Sort to Office: ${escapeHTML(office)} ${
      existsInLocalDb ? "✓" : ""
    }
            </span>
            <span class="badge">📍 PIN: ${escapeHTML(pin)}</span>
            ${
              district
                ? `<span class="badge">🗺️ ${escapeHTML(district)}</span>`
                : ""
            }
          </div>
  
          <div class="ai-reason-box">
            💡 <b>Routing Reason:</b> ${escapeHTML(reason)}
          </div>
  
          <div style="display: flex; justify-content: flex-end; gap: 8px; margin-top: 12px; flex-wrap: wrap;">
            ${
              existsInLocalDb
                ? `<button type="button" class="toolbar-btn" style="background: var(--input-bg);" onclick="goToDirectoryOffice('${escapeForOnclick(
                    office
                  )}')">📂 View Office in Directory</button>`
                : ""
            }
            <button type="button" class="toolbar-btn" style="background: var(--primary); color: #ffffff;" onclick="prefillUploadFromAi('${escapeForOnclick(
              locality
            )}', '${escapeForOnclick(office)}', '${escapeForOnclick(pin)}')">
              ➕ Propose "${escapeHTML(locality)}" to DB
            </button>
          </div>
        </div>
      `;
  });

  container.innerHTML = html;
}

async function prefillUploadFromAi(address, office, pin) {
  switchDashboardView("upload");
  if (typeof ensureFeatureScript === "function") {
    const ok = await ensureFeatureScript("js/08-records-upload.js");
    if (!ok) return;
  }
  if (typeof switchManualUploadTab === "function") {
    switchManualUploadTab("rows");
  }
  const container = document.getElementById("manual-entries-container");
  const safePin = !pin || pin === "N/A" ? "" : pin;

  container.innerHTML = getManualEntryRowHTML(1);
  const firstRow = container.querySelector(".manual-entry-row");
  if (firstRow) {
    firstRow.querySelector(".manual-address").value = address;
    const offInput = firstRow.querySelector(".manual-office");
    const clearBtn = firstRow.querySelector(".clear-btn");
    const pinInput = firstRow.querySelector(".manual-Pin");
    const matchedOffice =
      office && typeof getDeliveryOfficeByName === "function"
        ? getDeliveryOfficeByName(office)
        : null;
    if (matchedOffice && !matchedOffice.is_home_hub) {
      setOfficeInputLocked(offInput, true, matchedOffice.office_name, clearBtn);
      if (pinInput) pinInput.value = String(matchedOffice.pin ?? safePin);
    } else {
      setOfficeInputLocked(offInput, false, "", clearBtn);
      if (pinInput) pinInput.value = "";
    }
  }
  if (typeof updateManualSubmitCount === "function") {
    updateManualSubmitCount();
  }
  const uploadArea = document.getElementById("upload-display-area");
  if (uploadArea) uploadArea.scrollTop = 0;
  showToast("✨ Pre-filled! Tap Submit to send for approval.");
}

// --- COPY & CSV EXPORT ---
function copyResults() {
  if (!canCopyResults()) {
    return showToast("🚫 Copying results is disabled by the admin.", "warning");
  }
  if (!currentFilteredData.length) return showToast("No data to copy!");
  const text = currentFilteredData
    .map(
      (r) =>
        `Address: ${r.item.Address} | Office: ${r.item.Office} | Pin ${r.item.Pin}`
    )
    .join("\n");
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard
      .writeText(text)
      .then(() => showToast("📋 List copied to clipboard!"))
      .catch(() => showToast("⚠️ Could not copy to clipboard.", "warning"));
  } else {
    showToast("⚠️ Clipboard access not supported here.", "warning");
  }
}

function exportCSV() {
  if (!canExportCSV()) {
    return showToast("🚫 CSV export is disabled by the admin.", "warning");
  }
  if (!currentFilteredData.length) return showToast("No data to export!");

  const escapeCSV = (str) => {
    if (str === null || str === undefined) return "";
    return String(str).replace(/"/g, '""');
  };

  let csv = "Address,Office,Pin\n";
  currentFilteredData.forEach((row) => {
    csv += `"${escapeCSV(row.item.Address)}","${escapeCSV(
      row.item.Office
    )}","${escapeCSV(row.item.Pin)}"\n`;
  });

  const blob = new Blob([csv], { type: "text/csv" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "DakMitra_Export.csv";
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showToast("📥 CSV Exported successfully!");
}

// =========================================================
// ALL-INDIA SCOPE BAR, FORWARDING ENGINE (NON-TD) & EXPLORE
// =========================================================
const CIRCLE_NAME_TO_CODE_MAP = {
  andhrapradesh: "AP",
  assam: "AS",
  bihar: "BR",
  chhattisgarh: "CG",
  delhi: "DL",
  gujarat: "GJ",
  haryana: "HR",
  himachalpradesh: "HP",
  jammukashmir: "JK",
  jammuandkashmir: "JK",
  jharkhand: "JH",
  karnataka: "KA",
  kerala: "KL",
  madhyapradesh: "MP",
  maharashtra: "MH",
  northeastern: "NE",
  odisha: "OR",
  orissa: "OR",
  punjab: "PB",
  rajasthan: "RJ",
  tamilnadu: "TN",
  telangana: "TG",
  uttarpradesh: "UP",
  uttarakhand: "UK",
  westbengal: "WB",
};

function circleNameToCode(circleName) {
  const k = String(circleName || "")
    .toLowerCase()
    .replace(/circle/g, "")
    .replace(/[^a-z]/g, "");
  return CIRCLE_NAME_TO_CODE_MAP[k] || (k ? k.slice(0, 3).toUpperCase() : "IN");
}

const activeSearchDistricts = new Set();
const CORE_DISTRICT_NAME_FALLBACK = {
  120: "Prayagraj",
  135: "Chandauli",
  146: "Ghazipur",
  158: "Kaushambi",
  170: "Mirzapur",
  174: "Pratapgarh",
  179: "Bhadohi",
  184: "Sonbhadra",
  187: "Varanasi",
};
let _searchDistMetaRequested = false;

function getSearchDistrictLabel(dc) {
  const num = Number(dc);
  if (!Number.isFinite(num) || num <= 0) return "";
  if (typeof loadedDistrictPacksMap !== "undefined") {
    const pk = loadedDistrictPacksMap.get(num);
    if (pk?.dn) return pk.dn;
  }
  const metaMatch = indiaMetaCache?.districts?.find(
    (d) => Number(d.dc) === num
  );
  if (metaMatch?.dn) return metaMatch.dn;
  const fwdMatch = forwardingIndexCache?.districts?.[String(num)];
  if (fwdMatch?.[0]) return fwdMatch[0];
  if (CORE_DISTRICT_NAME_FALLBACK[num]) return CORE_DISTRICT_NAME_FALLBACK[num];
  if (
    !_searchDistMetaRequested &&
    typeof ensureIndiaMetaLoaded === "function"
  ) {
    _searchDistMetaRequested = true;
    ensureIndiaMetaLoaded(false).then(() => {
      if (typeof renderSearchScopeBar === "function") renderSearchScopeBar();
    });
  }
  return `Dist ${num}`;
}

function pruneActiveSearchDistricts() {
  if (activeSearchDistricts.size === 0) return;
  const validSet = new Set(
    typeof getActiveCocoonDistricts === "function"
      ? getActiveCocoonDistricts()
      : []
  );
  activeSearchDistricts.forEach((dc) => {
    if (!validSet.has(Number(dc))) activeSearchDistricts.delete(dc);
  });
}

function getActiveScopeAreaDistricts() {
  if (typeof activeSearchScope !== "string") return null;
  if (activeSearchScope.startsWith("area:")) {
    const areaId = Number(activeSearchScope.slice(5));
    const area = getActiveCocoonLocalAreas().find(
      (a) => Number(a.id) === areaId
    );
    if (
      !area ||
      !Array.isArray(area.districts) ||
      area.districts.length === 0
    ) {
      return null;
    }
    return area.districts.map((d) => Number(d)).filter(Number.isFinite);
  }
  if (activeSearchScope === "local") {
    pruneActiveSearchDistricts();
    if (activeSearchDistricts.size > 0) {
      return Array.from(activeSearchDistricts);
    }
  }
  return null;
}

function toggleSearchDistrictPill(dc) {
  const num = Number(dc);
  if (!Number.isFinite(num) || num <= 0) return;

  const cocoonDcs =
    typeof getActiveCocoonDistricts === "function"
      ? getActiveCocoonDistricts()
      : [];
  const prevScope = activeSearchScope;

  if (prevScope !== "local") {
    activeSearchScope = "local";
    activeSearchDistricts.clear();
    activeSearchDistricts.add(num);
    searchDomPatchState.mode = null;
  } else if (activeSearchDistricts.has(num)) {
    activeSearchDistricts.delete(num);
  } else {
    activeSearchDistricts.add(num);
    if (
      cocoonDcs.length > 1 &&
      activeSearchDistricts.size >= cocoonDcs.length
    ) {
      activeSearchDistricts.clear();
    }
  }

  if (typeof closeAllDirectoryActionTrays === "function") {
    closeAllDirectoryActionTrays();
  }
  closeAllDropdowns();
  if (typeof dmFeedback === "function") dmFeedback("tap");

  renderSearchScopeBar();
  triggerSearch(false, { isTyping: true });
}

function renderSearchScopeBar() {
  const bar = document.getElementById("search-scope-bar");
  if (!bar) return;

  pruneActiveSearchDistricts();
  const localAreas =
    typeof getActiveCocoonLocalAreas === "function"
      ? getActiveCocoonLocalAreas()
      : [];
  const cocoonDcs =
    typeof getActiveCocoonDistricts === "function"
      ? getActiveCocoonDistricts()
      : [];
  const hasMultiArea = localAreas.length > 1;
  const hubBadge = activeCocoon?.hub_code ? ` (${activeCocoon.hub_code})` : "";

  const items = [];
  const isLocalAllActive =
    activeSearchScope === "local" && activeSearchDistricts.size === 0;
  items.push(
    `<button
      type="button"
      class="dm-scope-pill${isLocalAllActive ? " active" : ""}"
      onclick="setSearchScope('local')"
      aria-pressed="${isLocalAllActive ? "true" : "false"}"
    >${escapeHTML(hasMultiArea ? "All Local" : `Local${hubBadge}`)}</button>`
  );

  if (hasMultiArea) {
    localAreas.forEach((area) => {
      const sc = `area:${area.id}`;
      const isAct = activeSearchScope === sc;
      items.push(
        `<button
          type="button"
          class="dm-scope-pill is-area${isAct ? " active" : ""}"
          onclick="setSearchScope('${escapeForOnclick(sc)}')"
          aria-pressed="${isAct ? "true" : "false"}"
        >${escapeHTML(area.label || area.name || `Area ${area.no}`)}</button>`
      );
    });
  }

  if (cocoonDcs.length > 1) {
    const distList = cocoonDcs
      .map((dc) => ({ dc: Number(dc), name: getSearchDistrictLabel(dc) }))
      .sort((a, b) => a.name.localeCompare(b.name));
    items.push(`<span class="appr-chip-divider" aria-hidden="true"></span>`);
    distList.forEach(({ dc, name }) => {
      const isSel =
        activeSearchScope === "local" && activeSearchDistricts.has(dc);
      items.push(
        `<button
          type="button"
          class="dm-scope-pill is-dist${isSel ? " active" : ""}"
          onclick="toggleSearchDistrictPill(${dc})"
          aria-pressed="${isSel ? "true" : "false"}"
        >${isSel ? "✓ " : ""}${escapeHTML(name)}</button>`
      );
    });
    items.push(`<span class="appr-chip-divider" aria-hidden="true"></span>`);
  }

  const isFwdActive = activeSearchScope === "forwarding";
  items.push(
    `<button
      type="button"
      class="dm-scope-pill is-fwd${isFwdActive ? " active" : ""}"
      onclick="setSearchScope('forwarding')"
      aria-pressed="${isFwdActive ? "true" : "false"}"
    >⇄ Forwarding</button>`
  );

  const isExpActive = activeSearchScope === "explore";
  const exploreCodes =
    typeof getActiveExploreDistrictCodes === "function"
      ? getActiveExploreDistrictCodes()
      : activeExploreDistrictCode
      ? [Number(activeExploreDistrictCode)]
      : [];
  const exploreLabel =
    isExpActive && exploreCodes.length === 1 && activeExploreDistrictMeta?.dn
      ? `🇮🇳 ${activeExploreDistrictMeta.dn}`
      : isExpActive && exploreCodes.length > 1
      ? `🇮🇳 ${exploreCodes.length} Districts`
      : "🇮🇳 Explore";
  items.push(
    `<button
      type="button"
      class="dm-scope-pill is-explore${isExpActive ? " active" : ""}"
      onclick="setSearchScope('explore')"
      aria-pressed="${isExpActive ? "true" : "false"}"
    >${escapeHTML(exploreLabel)}</button>`
  );

  bar.innerHTML = items.join("");

  renderDutyOrientationUI();
  syncSearchScopeControlsVisibility();
}

function getActiveForwardingStream() {
  if (
    window.activeForwardingStream === "MAIL" ||
    window.activeForwardingStream === "PARCEL"
  ) {
    return window.activeForwardingStream;
  }
  return activeCocoon?.hub_stream === "PARCEL" ? "PARCEL" : "MAIL";
}

function syncForwardingStreamToggleUI() {
  const stream = getActiveForwardingStream();
  const isParcel = stream === "PARCEL";
  const tabsEl = document.getElementById("fwd-stream-tabs");
  const mailBtn = document.getElementById("fwd-stream-mail-btn");
  const parcelBtn = document.getElementById("fwd-stream-parcel-btn");

  tabsEl?.classList.toggle("is-signup", isParcel);
  tabsEl?.classList.toggle("is-parcel", isParcel);
  if (mailBtn) {
    mailBtn.classList.toggle("active", !isParcel);
    mailBtn.setAttribute("aria-selected", !isParcel ? "true" : "false");
  }
  if (parcelBtn) {
    parcelBtn.classList.toggle("active", isParcel);
    parcelBtn.setAttribute("aria-selected", isParcel ? "true" : "false");
  }
}

function setForwardingStream(stream) {
  const next =
    String(stream || "").toUpperCase() === "PARCEL" ? "PARCEL" : "MAIL";
  if (
    getActiveForwardingStream() === next &&
    activeSearchScope === "forwarding"
  ) {
    return;
  }
  window.activeForwardingStream = next;
  syncForwardingStreamToggleUI();
  if (typeof dmFeedback === "function") dmFeedback("toggle");
  if (activeSearchScope === "forwarding") {
    renderForwardingSearchView();
  }
}

function renderDutyOrientationUI() {
  const hubs =
    typeof getAvailableDutyHubs === "function" ? getAvailableDutyHubs() : [];
  const showSwitcher = hubs.length > 1;
  const activeHubId = Number(activeCocoon?.sorting_hub_id || 0);

  const searchBar = document.getElementById("search-duty-bar");
  const sidebarWrap = document.getElementById("sidebar-duty-switcher");

  if (!showSwitcher) {
    searchBar?.classList.add("hidden");
    sidebarWrap?.classList.add("hidden");
    if (searchBar) searchBar.innerHTML = "";
    if (sidebarWrap) sidebarWrap.innerHTML = "";
    return;
  }

  const buildIcon = (h) => (h.hub_stream === "PARCEL" ? "📦" : "✉️");

  if (hubs.length === 2) {
    const isSecondActive = Number(hubs[1].sorting_hub_id) === activeHubId;
    const isParcelActive =
      (isSecondActive ? hubs[1] : hubs[0])?.hub_stream === "PARCEL";
    const segHtml = `
      <div class="auth-segmented-tabs dm-duty-seg${
        isSecondActive ? " is-signup" : ""
      }${
      isParcelActive ? " is-parcel" : ""
    }" role="tablist" aria-label="Switch duty branch">
        <div class="auth-tab-slider" aria-hidden="true"></div>
        ${hubs
          .map((h) => {
            const isAct = Number(h.sorting_hub_id) === activeHubId;
            return `<button
              type="button"
              class="tab-btn${isAct ? " active" : ""}"
              role="tab"
              aria-selected="${isAct ? "true" : "false"}"
              onclick="switchActiveDutyHub(${Number(h.sorting_hub_id)})"
            >${buildIcon(h)} ${escapeHTML(h.hub_name)}</button>`;
          })
          .join("")}
      </div>`;

    if (searchBar) {
      searchBar.innerHTML = segHtml;
      searchBar.classList.remove("hidden");
    }
    if (sidebarWrap) {
      sidebarWrap.innerHTML = `
        <span class="sidebar-duty-label">Duty Branch</span>
        ${segHtml}`;
      sidebarWrap.classList.remove("hidden");
    }
    return;
  }

  // 3+ branches (e.g. Superadmin testing across multiple RMS/hubs)
  const optionsHtml = hubs
    .map((h) => {
      const id = Number(h.sorting_hub_id);
      const sel = id === activeHubId ? " selected" : "";
      const tag = h.hub_stream === "PARCEL" ? "Parcel" : "Mail";
      return `<option value="${id}"${sel}>${buildIcon(h)} ${escapeHTML(
        h.hub_name
      )} (${tag})</option>`;
    })
    .join("");

  if (searchBar) {
    searchBar.innerHTML = `
      <div class="dm-duty-select-row">
        <span class="dm-duty-select-tag">🎯 Duty</span>
        <select
          class="dm-duty-select"
          aria-label="Select active duty branch"
          onchange="switchActiveDutyHub(this.value)"
        >${optionsHtml}</select>
      </div>`;
    searchBar.classList.remove("hidden");
  }
  if (sidebarWrap) {
    sidebarWrap.innerHTML = `
      <span class="sidebar-duty-label">Duty Branch</span>
      <select
        class="dm-duty-select"
        aria-label="Select active duty branch"
        onchange="switchActiveDutyHub(this.value)"
      >${optionsHtml}</select>`;
    sidebarWrap.classList.remove("hidden");
  }
}

function syncSearchScopeControlsVisibility() {
  const isFwd = activeSearchScope === "forwarding";
  const isExplore = activeSearchScope === "explore";
  const isLocal = !isFwd && !isExplore;

  const filterBar = document.getElementById("search-universal-filters");
  const advPanel = document.getElementById("advanced-filters-panel");
  const advToggle = document.getElementById("advanced-filter-toggle-btn");
  const viewSwitch = document.getElementById("view-mode-switch");
  const aiBtn = document.getElementById("force-ai-search-btn");
  const exploreBar = document.getElementById("search-explore-bar");
  const fwdStreamBar = document.getElementById("search-fwd-stream-bar");
  const searchInput = document.getElementById("search-input");

  filterBar?.classList.toggle("hidden", !isLocal);
  if (!isLocal) advPanel?.classList.add("hidden");
  advToggle?.classList.toggle("hidden", isFwd);
  viewSwitch?.classList.toggle("hidden", isFwd);
  aiBtn?.classList.toggle("hidden", !isLocal);
  exploreBar?.classList.toggle("hidden", !isExplore);
  fwdStreamBar?.classList.toggle("hidden", !isFwd);
  if (isFwd) syncForwardingStreamToggleUI();

  if (searchInput) {
    if (isFwd) {
      searchInput.placeholder =
        "3-letter code (vns, pry), PIN, district, tehsil or SO...";
    } else if (isExplore) {
      searchInput.placeholder = activeExploreDistrictMeta?.dn
        ? `Read-only search in ${activeExploreDistrictMeta.dn}...`
        : "Pick a state & district below to explore...";
    } else {
      searchInput.placeholder = "Type address, office, or Pin...";
    }
  }
}

async function setSearchScope(scope, options = {}) {
  const nextScope = String(scope || "local");
  const prevScope = activeSearchScope;
  activeSearchScope = nextScope;
  activeSearchDistricts.clear();

  if (typeof closeAllDirectoryActionTrays === "function") {
    closeAllDirectoryActionTrays();
  }
  closeAllDropdowns();
  document.getElementById("advanced-filters-panel")?.classList.add("hidden");
  document.getElementById("search-history-panel")?.classList.add("hidden");

  if (typeof dmFeedback === "function" && !options?.silent) {
    dmFeedback("tap");
  }

  renderSearchScopeBar();

  if (nextScope === "forwarding") {
    await renderForwardingSearchView();
    return;
  }

  if (nextScope === "explore") {
    await ensureExplorePickerReady();
    if (options?.districtCode) {
      await selectExploreDistrict(options.districtCode, options?.initialQuery);
      return;
    }
    if (activeExploreDistrictCode && activeExplorePostOffices.length > 0) {
      triggerSearch(false, { isTyping: true });
    } else {
      renderExploreEmptyPrompt();
    }
    return;
  }

  // Returning to Local or Area scope
  if (prevScope === "forwarding" || prevScope === "explore") {
    searchDomPatchState.mode = null;
  }
  triggerSearch(false, { isTyping: true });
}

// --- FORWARDING ENGINE (3-Letter Hub Codes + PIN/District/Tehsil/SO + Non-TD) ---
let _fwdLookupsBuiltForVer = null;
let _fwdHubsById = new Map();
let _fwdHubsByCode = new Map();
let _fwdDistrictToHub = new Map();
let _fwdPinOverrideMap = new Map();
let _fwdCustomOverrides = [];

function ensureForwardingLookupMaps() {
  const stream = getActiveForwardingStream();
  const verKey = `${hubRoutingBundle?.version || 0}|${stream}|${
    activeCocoon?.sorting_hub_id || 0
  }`;
  if (_fwdLookupsBuiltForVer === verKey && _fwdHubsById.size > 0) return;

  _fwdHubsById.clear();
  _fwdHubsByCode.clear();
  _fwdDistrictToHub.clear();
  _fwdPinOverrideMap.clear();
  _fwdCustomOverrides = [];

  const hubs = Array.isArray(hubRoutingBundle?.hubs)
    ? hubRoutingBundle.hubs
    : [];
  for (let i = 0; i < hubs.length; i++) {
    const h = hubs[i];
    if (!h || h.stream !== stream) continue;
    _fwdHubsById.set(Number(h.id), h);
    if (h.code) _fwdHubsByCode.set(String(h.code).toUpperCase(), h);
  }

  const ads = Array.isArray(hubRoutingBundle?.area_districts)
    ? hubRoutingBundle.area_districts
    : [];
  for (let i = 0; i < ads.length; i++) {
    const row = ads[i];
    if (!row || row.stream !== stream) continue;
    _fwdDistrictToHub.set(Number(row.dc), {
      hubId: Number(row.hub_id),
      areaId: Number(row.area_id),
    });
  }

  const pos = Array.isArray(hubRoutingBundle?.pin_overrides)
    ? hubRoutingBundle.pin_overrides
    : [];
  for (let i = 0; i < pos.length; i++) {
    const row = pos[i];
    if (!row || row.stream !== stream) continue;
    _fwdPinOverrideMap.set(Number(row.pin), {
      hubId: Number(row.hub_id),
      areaId: Number(row.area_id),
    });
  }

  const myHubId = Number(activeCocoon?.sorting_hub_id || 0);
  const fovs = Array.isArray(hubRoutingBundle?.fwd_overrides)
    ? hubRoutingBundle.fwd_overrides
    : [];
  for (let i = 0; i < fovs.length; i++) {
    const o = fovs[i];
    if (o && Number(o.from_hub_id) === myHubId) {
      _fwdCustomOverrides.push(o);
    }
  }

  _fwdLookupsBuiltForVer = verKey;
}

function getActiveMyHubRecord() {
  ensureForwardingLookupMaps();
  const stream = getActiveForwardingStream();
  const id = Number(activeCocoon?.sorting_hub_id || 0);
  if (id && _fwdHubsById.has(id)) return _fwdHubsById.get(id);

  // If user switched Forwarding to the other stream, check if their own RMS has a hub on that stream
  const allBundleHubs = Array.isArray(hubRoutingBundle?.hubs)
    ? hubRoutingBundle.hubs
    : [];
  const activeBundleHub = allBundleHubs.find((h) => Number(h.id) === id);
  const curRmsKey = normalizeOfficeKey(
    activeBundleHub?.rms || activeCocoon?.rms_name || ""
  );
  if (curRmsKey) {
    const siblingHub = Array.from(_fwdHubsById.values()).find(
      (h) => normalizeOfficeKey(h.rms || "") === curRmsKey
    );
    if (siblingHub) return siblingHub;
  }

  // No hub for this stream inside this RMS (e.g. Mirzapur RMS checking Parcel -> dispatches to serving PH)
  const homeDc =
    Number(activeCocoon?.home_district_code || 0) ||
    (typeof getActiveCocoonDistricts === "function"
      ? getActiveCocoonDistricts()[0] || 0
      : 0);
  const servingEntry = homeDc ? _fwdDistrictToHub.get(homeDc) : null;
  const servingHub = servingEntry
    ? _fwdHubsById.get(Number(servingEntry.hubId)) || null
    : null;

  if (!activeCocoon?.hub_code && !servingHub) return null;
  return {
    id: -1,
    code: activeCocoon?.hub_code || "",
    name: activeCocoon?.hub_name || activeCocoon?.rms_name || "Your Office",
    stream,
    tier: "T2",
    type: stream === "PARCEL" ? "L2_PH" : "ICH",
    circle_code: activeCocoon?.circle_code || servingHub?.circle_code || "UP",
    parent_t1_id:
      servingHub?.id ??
      (stream === "MAIL" ? activeCocoon?.parent_t1_hub_id || null : null),
    _isVirtualOrigin: true,
  };
}

function resolveForwardingBag(targetDc, targetPin = null) {
  ensureForwardingLookupMaps();
  const myHub = getActiveMyHubRecord();
  const dc = Number(targetDc || 0);
  const pinNum = targetPin ? Number(targetPin) : null;
  const idx = forwardingIndexCache;
  const distEntry = idx?.districts?.[String(dc)] || null;
  const distName = distEntry ? distEntry[0] : `District ${dc}`;
  const stateName = distEntry ? idx.states[distEntry[1]] || "" : "";
  const circleName = distEntry ? idx.circles[distEntry[2]] || "" : "";
  const targetCircleCode = circleNameToCode(circleName);

  // 1. Check if target is actually inside user's own local sorting area
  const pinOv = pinNum ? _fwdPinOverrideMap.get(pinNum) : null;
  const mapped = pinOv || _fwdDistrictToHub.get(dc) || null;
  const targetHub = mapped ? _fwdHubsById.get(mapped.hubId) || null : null;

  if (myHub && mapped && Number(mapped.hubId) === Number(myHub.id)) {
    const localArea = getSortingAreaForDistrict(dc);
    return {
      kind: "LOCAL",
      bagName: localArea?.label || localArea?.name || "Local Sorting Area",
      bagCode: myHub.code,
      chipText: "LOCAL AREA",
      chipCls: "is-local",
      note: `Handled locally by ${myHub.name} — sort in local case, do not forward.`,
      distName,
      stateName,
      circleName,
      targetHub,
    };
  }

  // 2. Check explicit hub_forwarding_overrides (e.g., direct cross-circle L1 bags)
  if (myHub && _fwdCustomOverrides.length > 0) {
    const pinStr = pinNum ? String(pinNum) : "";
    const hit = _fwdCustomOverrides.find(
      (o) =>
        (o.target_pin_prefix && pinStr.startsWith(o.target_pin_prefix)) ||
        (o.target_dc && Number(o.target_dc) === dc) ||
        (o.target_hub_id &&
          targetHub &&
          Number(o.target_hub_id) === Number(targetHub.id))
    );
    if (hit) {
      const dispHub = _fwdHubsById.get(Number(hit.dispatch_hub_id));
      return {
        kind: hit.is_non_td ? "NON_TD" : "DIRECT",
        bagName: hit.bag_label || dispHub?.name || "Direct Bag",
        bagCode: dispHub?.code || "",
        chipText: hit.is_non_td ? "NON-TD" : "DIRECT BAG",
        chipCls: hit.is_non_td ? "is-nontd" : "is-direct",
        note: targetHub
          ? `Direct bag override • Target Hub: ${targetHub.name}`
          : "Direct bag override",
        distName,
        stateName,
        circleName,
        targetHub,
      };
    }
  }

  const myCircle = myHub?.circle_code || activeCocoon?.circle_code || "UP";
  const sameCircle = Boolean(targetCircleCode && targetCircleCode === myCircle);

  // 3. Same Postal Circle -> Direct bag to Target ICH/NSH (or L1/L2 PH)
  if (sameCircle) {
    if (targetHub) {
      return {
        kind: "INTRA",
        bagName: targetHub.name,
        bagCode: targetHub.code,
        chipText: `${myCircle} CIRCLE`,
        chipCls: "is-intra",
        note: `${targetHub.type} • ${distName}, ${stateName}`,
        distName,
        stateName,
        circleName,
        targetHub,
      };
    }
    return {
      kind: "INTRA_UNMAPPED",
      bagName: `${distName} (${myCircle} Hub)`,
      bagCode: "",
      chipText: `${myCircle} CIRCLE`,
      chipCls: "is-intra",
      note: `Inside ${circleName} — map district to its ICH/NSH in Superadmin.`,
      distName,
      stateName,
      circleName,
      targetHub: null,
    };
  }

  // 4. Outside Postal Circle
  const isT2Hub = !myHub || myHub.tier === "T2";
  if (isT2Hub) {
    const parentHub = myHub?.parent_t1_id
      ? _fwdHubsById.get(Number(myHub.parent_t1_id))
      : null;
    const parentName =
      parentHub?.name || activeCocoon?.parent_t1_name || "Parent NSH / L1 PH";
    const parentCode = parentHub?.code || activeCocoon?.parent_t1_code || "";
    const finalT1 = targetHub
      ? targetHub.tier === "T1"
        ? targetHub
        : _fwdHubsById.get(Number(targetHub.parent_t1_id)) || targetHub
      : null;

    return {
      kind: "NON_TD",
      bagName: parentName,
      bagCode: parentCode,
      chipText: "NON-TD",
      chipCls: "is-nontd",
      note: `Out-of-circle (${circleName || stateName})${
        finalT1 ? ` → Final: ${finalT1.name} [${finalT1.code}]` : ""
      }`,
      distName,
      stateName,
      circleName,
      targetHub: finalT1,
    };
  }

  // T1 Hub (NSH / L1 PH) -> Direct bag to Target Circle's T1 Hub (NSH / L1 PH)
  const destT1 = targetHub
    ? targetHub.tier === "T1"
      ? targetHub
      : _fwdHubsById.get(Number(targetHub.parent_t1_id)) || targetHub
    : null;

  if (destT1) {
    return {
      kind: "INTER_T1",
      bagName: destT1.name,
      bagCode: destT1.code,
      chipText: "OUT-OF-CIRCLE",
      chipCls: "is-inter",
      note: `${destT1.type} • ${distName}, ${circleName || stateName}`,
      distName,
      stateName,
      circleName,
      targetHub: destT1,
    };
  }

  return {
    kind: "INTER_UNMAPPED",
    bagName: `${circleName || stateName} ${
      myHub?.stream === "PARCEL" ? "PH" : "NSH"
    }`,
    bagCode: targetCircleCode,
    chipText: "OUT-OF-CIRCLE",
    chipCls: "is-inter",
    note: `${distName}, ${stateName} — map destination ${
      myHub?.stream === "PARCEL" ? "L1 PH" : "NSH"
    } in Superadmin.`,
    distName,
    stateName,
    circleName,
    targetHub: null,
  };
}

function getHubMappedDistrictCodes(hubId) {
  const out = [];
  _fwdDistrictToHub.forEach((v, dc) => {
    if (Number(v.hubId) === Number(hubId)) out.push(dc);
  });
  return out;
}

function applyForwardingHubShortcut(code) {
  const input = document.getElementById("search-input");
  if (!input) return;
  input.value = `${String(code || "").toUpperCase()} `;
  toggleClearBtn("search-input", "clear-search-btn");
  renderForwardingSearchView();
  input.focus();
}

function buildForwardingResultCardHTML({
  bag,
  title,
  subtitle,
  pin = null,
  dc = null,
}) {
  const codeBadge = bag.bagCode
    ? `<span class="fwd-code-badge">${escapeHTML(bag.bagCode)}</span>`
    : "";
  const mapBtn = pin
    ? `<button type="button" class="dm-btn-inline-chip" onclick="event.stopPropagation(); openPinGoogleMaps('${escapeForOnclick(
        String(pin)
      )}')" title="Open PIN in Google Maps">📍 ${escapeHTML(
        String(pin)
      )}</button>`
    : "";
  const exploreBtn = dc
    ? `<button type="button" class="dm-btn-inline-chip is-explore" onclick="event.stopPropagation(); setSearchScope('explore', { districtCode: ${Number(
        dc
      )} })" title="Browse villages & BOs in ${escapeHTML(
        bag.distName
      )} (Read-Only)">🔍 Villages</button>`
    : "";

  return `
    <li class="fwd-result-card">
      <div class="fwd-card-bag-row">
        <div class="fwd-bag-dest">
          <span class="fwd-bag-arrow">Bag →</span>
          <strong>${escapeHTML(bag.bagName)}</strong>
          ${codeBadge}
        </div>
        <span class="fwd-tier-chip ${bag.chipCls}">${escapeHTML(
    bag.chipText
  )}</span>
      </div>
      <div class="fwd-card-title">${escapeHTML(title)}</div>
      <div class="fwd-card-sub">${escapeHTML(subtitle || bag.note)}</div>
      <div class="fwd-card-actions">
        ${mapBtn}
        ${exploreBtn}
      </div>
    </li>`;
}

function buildForwardingHubCardHTML(hub, myHub, extraCount = 0) {
  const dcs = getHubMappedDistrictCodes(hub.id);
  const idx = forwardingIndexCache;
  const distNames = dcs
    .map((dc) => idx?.districts?.[String(dc)]?.[0])
    .filter(Boolean)
    .sort();
  const isMine = myHub && Number(hub.id) === Number(myHub.id);
  const isParentNonTd =
    myHub?.tier === "T2" && Number(hub.id) === Number(myHub.parent_t1_id);
  const tagText = isMine
    ? "YOUR HUB"
    : isParentNonTd
    ? "NON-TD PARENT"
    : hub.type;
  const tagCls = isMine
    ? "is-local"
    : isParentNonTd
    ? "is-nontd"
    : hub.circle_code === (myHub?.circle_code || "UP")
    ? "is-intra"
    : "is-inter";

  return `
    <li class="fwd-hub-card" onclick="applyForwardingHubShortcut('${escapeForOnclick(
      hub.code
    )}')">
      <div class="fwd-card-bag-row">
        <div class="fwd-bag-dest">
          <span class="fwd-code-badge is-lg">${escapeHTML(hub.code)}</span>
          <strong>${escapeHTML(hub.name)}</strong>
        </div>
        <span class="fwd-tier-chip ${tagCls}">${escapeHTML(tagText)}</span>
      </div>
      <div class="fwd-card-sub">${
        distNames.length > 0
          ? `Districts: ${escapeHTML(distNames.join(", "))}`
          : `${escapeHTML(hub.circle_name || hub.circle_code)}${
              hub.pin ? ` • PIN ${hub.pin}` : ""
            }`
      }${extraCount > 0 ? ` • ${extraCount} matching offices below` : ""}</div>
    </li>`;
}

async function renderForwardingSearchView() {
  const displayArea = document.getElementById("results-display-area");
  if (!displayArea) return;

  searchDomPatchState.mode = "forwarding";

  if (!hubRoutingBundle && navigator.onLine) {
    await fetchHubRoutingBundleBackground();
  }

  if (!forwardingIndexCache) {
    displayArea.innerHTML = `
      <div style="text-align:center; padding:28px 12px;">
        <div class="approvals-loader-pill">
          <div class="approvals-spinner"></div>
          <span>Loading All-India Forwarding Index (~227 KB, cached offline)...</span>
        </div>
      </div>`;
    await ensureForwardingIndexLoaded(false);
    if (activeSearchScope !== "forwarding") return;
  }

  if (!forwardingIndexCache) {
    displayArea.innerHTML = `
      <ul class="list-container"><li class="list-empty">
        <span>📴 Connect once to download the offline All-India Forwarding Index.</span>
      </li></ul>`;
    return;
  }

  ensureForwardingLookupMaps();
  const idx = forwardingIndexCache;
  const myHub = getActiveMyHubRecord();
  const rawInput = (
    document.getElementById("search-input")?.value || ""
  ).trim();
  const qLower = rawInput.toLowerCase();

  // 1. Empty query -> Show Non-TD banner (for ICH/L2) + quick-tap Hub directory
  if (!rawInput) {
    const hubs = Array.from(_fwdHubsById.values());
    const myCircle = myHub?.circle_code || activeCocoon?.circle_code || "UP";
    const sameCircleHubs = hubs.filter((h) => h.circle_code === myCircle);
    const otherT1Hubs = hubs.filter(
      (h) => h.circle_code !== myCircle && h.tier === "T1"
    );

    const isParcelStream = getActiveForwardingStream() === "PARCEL";
    const resolvedParentHub = myHub?.parent_t1_id
      ? _fwdHubsById.get(Number(myHub.parent_t1_id)) || null
      : null;
    const parentNameText =
      resolvedParentHub?.name ||
      (!isParcelStream ? activeCocoon?.parent_t1_name : "") ||
      (isParcelStream ? "Parent PH" : "Parent NSH");
    const parentCodeText =
      resolvedParentHub?.code ||
      (!isParcelStream ? activeCocoon?.parent_t1_code : "") ||
      "";

    const nonTdBanner =
      myHub?.tier === "T2" &&
      (resolvedParentHub || (!isParcelStream && activeCocoon?.parent_t1_name))
        ? `<div class="fwd-nontd-banner">
            <strong>${
              isParcelStream ? "📦 Parcel Dispatch" : "✉️ Non-TD Rule"
            } (${escapeHTML(myHub.name)}):</strong>
            <span>${
              isParcelStream && myHub._isVirtualOrigin
                ? `Local &amp; out-of-circle (${escapeHTML(
                    myCircle
                  )} outside) parcels route via <b>${escapeHTML(
                    parentNameText
                  )}${
                    parentCodeText ? ` [${escapeHTML(parentCodeText)}]` : ""
                  }</b>.`
                : `All out-of-circle (${escapeHTML(myCircle)} outside) ${
                    isParcelStream ? "parcels" : "articles"
                  } go in <b>Non-TD bag → ${escapeHTML(parentNameText)}${
                    parentCodeText ? ` [${escapeHTML(parentCodeText)}]` : ""
                  }</b>.`
            }</span>
          </div>`
        : "";

    const hubCardsHtml = [
      ...sameCircleHubs,
      ...(myHub?.tier === "T1" ? otherT1Hubs : []),
    ]
      .map((h) => buildForwardingHubCardHTML(h, myHub))
      .join("");

    displayArea.innerHTML = `
      ${nonTdBanner}
      <div class="fwd-section-hint">Type any <b>6-digit PIN</b>, <b>3-letter hub code</b> (e.g. <code>vns</code>, <code>pry</code>), <b>district</b>, <b>tehsil</b>, or <b>SO/HO</b> across India:</div>
      <ul class="list-container no-card-anim" style="margin:0; list-style:none;">
        ${
          hubCardsHtml ||
          `<li class="list-empty">Type any PIN or city in India to resolve forwarding.</li>`
        }
      </ul>`;
    return;
  }

  // 2. Check for 3-letter Hub Code prefix (e.g. "vns" or "vns chakia")
  const tokens = rawInput.split(/\s+/);
  const firstTokUpper = (tokens[0] || "").toUpperCase();
  const codeHub = _fwdHubsByCode.get(firstTokUpper) || null;
  if (codeHub) {
    const subQuery = tokens.slice(1).join(" ").trim().toLowerCase();
    const hubDcs = new Set(getHubMappedDistrictCodes(codeHub.id));
    const matchedDos = [];
    for (let i = 0; i < idx.dos.length; i++) {
      const [pin, name, type, dc] = idx.dos[i];
      if (!hubDcs.has(dc)) continue;
      if (
        !subQuery ||
        String(pin).includes(subQuery) ||
        name.toLowerCase().includes(subQuery) ||
        (idx.districts[String(dc)]?.[0] || "").toLowerCase().includes(subQuery)
      ) {
        matchedDos.push(idx.dos[i]);
        if (matchedDos.length >= 30) break;
      }
    }

    const doCards = matchedDos
      .map(([pin, name, type, dc]) => {
        const bag = resolveForwardingBag(dc, pin);
        return buildForwardingResultCardHTML({
          bag,
          title: `${name} (${type})`,
          subtitle: `${bag.distName}, ${bag.stateName} • ${bag.note}`,
          pin,
          dc,
        });
      })
      .join("");

    displayArea.innerHTML = `
      <ul class="list-container no-card-anim" style="margin:0; list-style:none;">
        ${buildForwardingHubCardHTML(codeHub, myHub, matchedDos.length)}
        ${
          doCards ||
          `<li class="list-empty">No matching Delivery SO/HO inside ${escapeHTML(
            codeHub.name
          )}${subQuery ? ` for "${escapeHTML(subQuery)}"` : ""}.</li>`
        }
      </ul>`;
    return;
  }

  // 3. Numeric PIN or 3-5 digit PIN prefix search
  if (/^\d{3,6}$/.test(rawInput)) {
    const cards = [];
    if (rawInput.length === 6) {
      const targetPin = Number(rawInput);
      // Binary search sorted idx.dos
      let lo = 0,
        hi = idx.dos.length - 1,
        hit = null;
      while (lo <= hi) {
        const mid = (lo + hi) >>> 1;
        const p = idx.dos[mid][0];
        if (p === targetPin) {
          hit = idx.dos[mid];
          break;
        }
        if (p < targetPin) lo = mid + 1;
        else hi = mid - 1;
      }
      if (hit) {
        const [pin, name, type, dc] = hit;
        const bag = resolveForwardingBag(dc, pin);
        cards.push(
          buildForwardingResultCardHTML({
            bag,
            title: `${name} (${type})`,
            subtitle: `${bag.distName}, ${bag.stateName} • ${bag.note}`,
            pin,
            dc,
          })
        );
      }
    }

    if (cards.length === 0) {
      const p3 = rawInput.slice(0, 3);
      if (rawInput.length === 3 && Array.isArray(idx.pin3?.[p3])) {
        idx.pin3[p3].slice(0, 20).forEach((dc) => {
          const bag = resolveForwardingBag(dc, null);
          cards.push(
            buildForwardingResultCardHTML({
              bag,
              title: `${bag.distName} District (PIN ${p3}xxx)`,
              subtitle: `${bag.stateName} • ${bag.note}`,
              dc,
            })
          );
        });
      } else {
        for (let i = 0; i < idx.dos.length; i++) {
          const [pin, name, type, dc] = idx.dos[i];
          if (String(pin).startsWith(rawInput)) {
            const bag = resolveForwardingBag(dc, pin);
            cards.push(
              buildForwardingResultCardHTML({
                bag,
                title: `${name} (${type})`,
                subtitle: `${bag.distName}, ${bag.stateName} • ${bag.note}`,
                pin,
                dc,
              })
            );
            if (cards.length >= 25) break;
          }
        }
      }
    }

    displayArea.innerHTML = `<ul class="list-container no-card-anim" style="margin:0; list-style:none;">${
      cards.join("") ||
      `<li class="list-empty">🔍 No Indian PIN matching "${escapeHTML(
        rawInput
      )}".</li>`
    }</ul>`;
    return;
  }

  // 4. Text search: Hubs -> Districts/Aliases -> Tehsils/Subdistricts -> Delivery SO/HOs
  const qPhon = qLower.length >= 3 ? postalPhoneticKey(rawInput) : "";
  const hubHits = [];
  const cards = [];
  const seenDcs = new Set();

  _fwdHubsById.forEach((h) => {
    const nameHit = h.name.toLowerCase().includes(qLower);
    const codeHit = h.code.toLowerCase().startsWith(qLower);
    const aliasHit =
      Array.isArray(h.aliases) &&
      h.aliases.some((a) => String(a).toLowerCase().includes(qLower));
    if (nameHit || codeHit || aliasHit) {
      hubHits.push(buildForwardingHubCardHTML(h, myHub));
    }
  });

  // 4a. Districts & Aliases (~783 entries)
  const distEntries = Object.entries(idx.districts);
  for (let i = 0; i < distEntries.length && cards.length < 25; i++) {
    const [dcStr, arr] = distEntries[i];
    const dn = arr[0] || "";
    const aliases = Array.isArray(arr[3]) ? arr[3] : [];
    const dnLow = dn.toLowerCase();
    const aliasHit = aliases.find((a) =>
      String(a).toLowerCase().includes(qLower)
    );
    const phonHit = qPhon.length >= 3 && postalPhoneticKey(dn) === qPhon;

    if (dnLow.includes(qLower) || aliasHit || phonHit) {
      const dc = Number(dcStr);
      seenDcs.add(dc);
      const bag = resolveForwardingBag(dc, null);
      cards.push(
        buildForwardingResultCardHTML({
          bag,
          title: `${dn} District${aliasHit ? ` (${aliasHit})` : ""}`,
          subtitle: `${bag.stateName} • ${bag.note}`,
          dc,
        })
      );
    }
  }

  // 4b. Subdistricts / Tehsils (~6,000 entries)
  if (cards.length < 25 && Array.isArray(idx.subs)) {
    for (let i = 0; i < idx.subs.length && cards.length < 25; i++) {
      const [subName, dc] = idx.subs[i];
      if (!subName) continue;
      if (subName.toLowerCase().includes(qLower)) {
        const bag = resolveForwardingBag(dc, null);
        cards.push(
          buildForwardingResultCardHTML({
            bag,
            title: `${subName} (Tehsil / Subdistrict)`,
            subtitle: `${bag.distName}, ${bag.stateName} • ${bag.note}`,
            dc,
          })
        );
      }
    }
  }

  // 4c. All-India Delivery SO / HO (~19,586 entries)
  if (cards.length < 25 && rawInput.length >= 3) {
    for (let i = 0; i < idx.dos.length && cards.length < 25; i++) {
      const [pin, name, type, dc] = idx.dos[i];
      if (name.toLowerCase().includes(qLower)) {
        const bag = resolveForwardingBag(dc, pin);
        cards.push(
          buildForwardingResultCardHTML({
            bag,
            title: `${name} (${type})`,
            subtitle: `${bag.distName}, ${bag.stateName} • ${bag.note}`,
            pin,
            dc,
          })
        );
      }
    }
  }

  displayArea.innerHTML = `<ul class="list-container no-card-anim" style="margin:0; list-style:none;">${
    hubHits.join("") + cards.join("") ||
    `<li class="list-empty">🔍 No District, Tehsil, Hub, or Delivery SO/HO found for "${escapeHTML(
      rawInput
    )}". Try a 6-digit PIN or tap <b>🇮🇳 Explore</b> to search villages inside a district.</li>`
  }</ul>`;
}

// --- READ-ONLY ALL-INDIA EXPLORE PICKER & NAMED MULTI-DISTRICT PRESETS ---
const EXPLORE_FAV_DISTRICTS_KEY = "dakmitra_explore_fav_districts";
const EXPLORE_PRESETS_KEY = "dakmitra_explore_presets_v1";

let exploreMultiSelectMode = false;
let exploreDraftDistricts = []; // [{ dc, dn, sn }]
let exploreRenamePresetId = null;

function readExplorePresets() {
  let presets = [];
  try {
    const raw = JSON.parse(localStorage.getItem(EXPLORE_PRESETS_KEY));
    if (Array.isArray(raw)) {
      presets = raw
        .filter(
          (p) =>
            p && p.id && Array.isArray(p.districts) && p.districts.length > 0
        )
        .map((p) => ({
          id: String(p.id),
          name: String(p.name || "").trim() || "Saved Bundle",
          districts: Array.from(
            new Set(
              p.districts
                .map((d) => Number(d))
                .filter((d) => Number.isFinite(d) && d > 0)
            )
          ),
          updatedAt: Number(p.updatedAt || 0),
        }))
        .filter((p) => p.districts.length > 0);
    }
  } catch (_) {}

  // One-time migration from legacy single-district favorites
  if (presets.length === 0) {
    try {
      const legacy = JSON.parse(
        localStorage.getItem(EXPLORE_FAV_DISTRICTS_KEY)
      );
      if (Array.isArray(legacy) && legacy.length > 0) {
        presets = legacy
          .filter((d) => d && Number(d.dc) > 0 && d.dn)
          .map((d) => ({
            id: `preset_leg_${Number(d.dc)}`,
            name: String(d.dn).trim(),
            districts: [Number(d.dc)],
            updatedAt: Date.now(),
          }));
        if (presets.length > 0) {
          writeExplorePresets(presets);
        }
      }
    } catch (_) {}
  }

  return presets;
}

function writeExplorePresets(list) {
  try {
    localStorage.setItem(EXPLORE_PRESETS_KEY, JSON.stringify(list));
  } catch (_) {}
}

function getExploreDistrictMetaName(dc) {
  const num = Number(dc);
  const meta = indiaMetaCache?.districts?.find((d) => Number(d.dc) === num);
  if (meta?.dn)
    return { dn: String(meta.dn).trim(), sn: String(meta.sn || "").trim() };
  if (typeof loadedDistrictPacksMap !== "undefined") {
    const pk = loadedDistrictPacksMap.get(num);
    if (pk?.dn)
      return { dn: String(pk.dn).trim(), sn: String(pk.sn || "").trim() };
  }
  const presets = readExplorePresets();
  for (let i = 0; i < presets.length; i++) {
    const p = presets[i];
    if (p.districts.length === 1 && p.districts[0] === num) {
      return { dn: p.name, sn: "" };
    }
  }
  return { dn: `District ${num}`, sn: "" };
}

function sameDistrictSet(a, b) {
  const sa = Array.from(new Set((a || []).map(Number))).sort((x, y) => x - y);
  const sb = Array.from(new Set((b || []).map(Number))).sort((x, y) => x - y);
  return sa.length === sb.length && sa.every((v, i) => v === sb[i]);
}

function toggleExploreMultiMode() {
  exploreMultiSelectMode = !exploreMultiSelectMode;
  cancelExplorePresetNameBar();

  if (exploreMultiSelectMode) {
    const currentCodes = getActiveExploreDistrictCodes();
    const distSel = document.getElementById("explore-district-select");
    const pickedDc = Number(distSel?.value || 0);
    const seedCodes =
      currentCodes.length > 0 ? currentCodes : pickedDc > 0 ? [pickedDc] : [];
    exploreDraftDistricts = seedCodes.map((dc) => ({
      dc: Number(dc),
      ...getExploreDistrictMetaName(dc),
    }));
  } else {
    exploreDraftDistricts = [];
  }

  if (typeof dmFeedback === "function") dmFeedback("tap");
  syncExploreFavoriteUI();
}

function removeDraftExploreDistrict(dc) {
  const num = Number(dc);
  exploreDraftDistricts = exploreDraftDistricts.filter(
    (d) => Number(d.dc) !== num
  );
  if (typeof dmFeedback === "function") dmFeedback("tap");
  syncExploreFavoriteUI();
}

function toggleExploreDistrictFavorite() {
  const presets = readExplorePresets();
  const activeCodes = getActiveExploreDistrictCodes();
  const distSel = document.getElementById("explore-district-select");
  const pickedDc = Number(distSel?.value || 0);

  if (exploreMultiSelectMode) {
    if (exploreDraftDistricts.length === 0) {
      return showToast("⚠️ Pick at least 1 district first.", "warning");
    }
    exploreRenamePresetId = null;
    const defaultName = exploreDraftDistricts
      .map((d) => d.dn)
      .join(" + ")
      .slice(0, 36);
    openExplorePresetNameBar(defaultName);
    return;
  }

  const targetCodes =
    activeCodes.length > 0 ? activeCodes : pickedDc > 0 ? [pickedDc] : [];
  if (targetCodes.length === 0) return;

  const existingIdx = presets.findIndex((p) =>
    sameDistrictSet(p.districts, targetCodes)
  );
  if (existingIdx >= 0) {
    const removedName = presets[existingIdx].name;
    presets.splice(existingIdx, 1);
    writeExplorePresets(presets);
    if (activeExplorePresetId === presets[existingIdx]?.id) {
      activeExplorePresetId = null;
    }
    if (typeof dmFeedback === "function") dmFeedback("tap");
    showToast(`Removed "${removedName}" from Explore shortcuts`, "info");
    const curSel = Number(distSel?.value || 0) || null;
    onExploreStateChange(curSel);
    syncExploreFavoriteUI();
    return;
  }

  exploreRenamePresetId = null;
  const defaultName = targetCodes
    .map((dc) => getExploreDistrictMetaName(dc).dn)
    .join(" + ")
    .slice(0, 36);
  openExplorePresetNameBar(defaultName);
}

function openExplorePresetNameBar(initialName = "") {
  const bar = document.getElementById("explore-preset-name-bar");
  const inp = document.getElementById("explore-preset-name-input");
  if (!bar || !inp) return;
  inp.value = String(initialName || "").trim();
  bar.classList.remove("hidden");
  setTimeout(() => {
    inp.focus();
    inp.select();
  }, 50);
}

function cancelExplorePresetNameBar() {
  exploreRenamePresetId = null;
  const bar = document.getElementById("explore-preset-name-bar");
  const inp = document.getElementById("explore-preset-name-input");
  bar?.classList.add("hidden");
  if (inp) inp.value = "";
}

function confirmSaveExplorePreset() {
  const inp = document.getElementById("explore-preset-name-input");
  const customName = (inp?.value || "").trim().replace(/\s+/g, " ");
  const presets = readExplorePresets();

  if (exploreRenamePresetId) {
    const target = presets.find((p) => p.id === exploreRenamePresetId);
    if (target && customName) {
      target.name = customName.slice(0, 36);
      target.updatedAt = Date.now();
      writeExplorePresets(presets);
      if (typeof dmFeedback === "function") dmFeedback("success");
      showToast(`★ Renamed to "${target.name}"`, "success");
    }
    cancelExplorePresetNameBar();
    syncExploreFavoriteUI();
    return;
  }

  const distSel = document.getElementById("explore-district-select");
  const pickedDc = Number(distSel?.value || 0);
  const codes = exploreMultiSelectMode
    ? exploreDraftDistricts.map((d) => Number(d.dc))
    : getActiveExploreDistrictCodes().length > 0
    ? getActiveExploreDistrictCodes()
    : pickedDc > 0
    ? [pickedDc]
    : [];

  if (codes.length === 0) return;

  const fallbackName = codes
    .map((dc) => getExploreDistrictMetaName(dc).dn)
    .join(" + ")
    .slice(0, 36);
  const finalName = (customName || fallbackName).slice(0, 36);

  const matchIdx = presets.findIndex((p) =>
    sameDistrictSet(p.districts, codes)
  );
  let savedId = `preset_${Date.now()}`;
  if (matchIdx >= 0) {
    presets[matchIdx].name = finalName;
    presets[matchIdx].updatedAt = Date.now();
    savedId = presets[matchIdx].id;
  } else {
    presets.unshift({
      id: savedId,
      name: finalName,
      districts: Array.from(new Set(codes)),
      updatedAt: Date.now(),
    });
  }

  writeExplorePresets(presets.slice(0, 16));
  activeExplorePresetId = savedId;
  exploreMultiSelectMode = false;
  exploreDraftDistricts = [];
  cancelExplorePresetNameBar();

  if (typeof dmFeedback === "function") dmFeedback("pop");
  showToast(`★ Saved "${finalName}"`, "success");

  if (codes.length > 1) {
    selectExplorePreset(savedId);
  } else {
    const curSel = Number(distSel?.value || 0) || null;
    onExploreStateChange(curSel);
    syncExploreFavoriteUI();
  }
}

function renameExplorePreset(presetId) {
  const presets = readExplorePresets();
  const target = presets.find((p) => p.id === String(presetId));
  if (!target) return;
  exploreRenamePresetId = target.id;
  openExplorePresetNameBar(target.name);
}

function removeExplorePreset(presetId) {
  const id = String(presetId);
  const presets = readExplorePresets();
  const target = presets.find((p) => p.id === id);
  const next = presets.filter((p) => p.id !== id);
  writeExplorePresets(next);
  if (activeExplorePresetId === id) activeExplorePresetId = null;
  if (exploreRenamePresetId === id) cancelExplorePresetNameBar();
  if (typeof dmFeedback === "function") dmFeedback("tap");
  if (target) showToast(`Removed "${target.name}"`, "info");
  const distSel = document.getElementById("explore-district-select");
  onExploreStateChange(Number(distSel?.value || 0) || null);
  syncExploreFavoriteUI();
}

async function selectExplorePreset(presetId) {
  const presets = readExplorePresets();
  const preset = presets.find((p) => p.id === String(presetId));
  if (!preset || !preset.districts.length) return;

  exploreMultiSelectMode = false;
  exploreDraftDistricts = [];
  cancelExplorePresetNameBar();
  activeExplorePresetId = preset.id;
  activeSearchScope = "explore";
  renderSearchScopeBar();

  const displayArea = document.getElementById("results-display-area");
  if (displayArea) {
    displayArea.innerHTML = `
      <div style="text-align:center; padding:28px 12px;">
        <div class="approvals-loader-pill">
          <div class="approvals-spinner"></div>
          <span>Loading ${escapeHTML(preset.name)} (${
      preset.districts.length
    } districts)...</span>
        </div>
      </div>`;
  }

  const loaded = await loadExploreDistricts(preset.districts, {
    preservePresetId: true,
  });
  if (activeSearchScope !== "explore") return;

  if (!loaded) {
    showToast("⚠️ Could not load saved bundle. Check internet.", "warning");
    renderExploreEmptyPrompt();
    return;
  }

  if (loaded.failedCodes?.length > 0) {
    showToast(
      `ℹ️ Loaded ${loaded.codes.length} of ${preset.districts.length} districts (some need internet).`,
      "info"
    );
  }

  const stateSel = document.getElementById("explore-state-select");
  const distSel = document.getElementById("explore-district-select");
  if (stateSel && loaded.metas?.[0]?.sn) {
    stateSel.value = loaded.metas[0].sn;
    onExploreStateChange(loaded.codes[0]);
  }
  if (distSel && loaded.codes.length === 1) {
    distSel.value = String(loaded.codes[0]);
  }

  renderSearchScopeBar();
  syncExploreFavoriteUI();
  searchDomPatchState.mode = null;
  triggerSearch(false, { isTyping: true });
}

function syncExploreFavoriteUI() {
  const presets = readExplorePresets();
  const stripEl = document.getElementById("explore-fav-districts-strip");
  const multiBtn = document.getElementById("explore-multi-toggle-btn");
  const toggleBtn = document.getElementById("explore-fav-toggle-btn");
  const trayEl = document.getElementById("explore-selected-tray");
  const distSel = document.getElementById("explore-district-select");

  const activeCodes = getActiveExploreDistrictCodes();
  const pickedDc = Number(distSel?.value || 0);
  const compareCodes = exploreMultiSelectMode
    ? exploreDraftDistricts.map((d) => Number(d.dc))
    : activeCodes.length > 0
    ? activeCodes
    : pickedDc > 0
    ? [pickedDc]
    : [];

  const isMatchedPreset =
    compareCodes.length > 0 &&
    presets.some((p) => sameDistrictSet(p.districts, compareCodes));

  if (multiBtn) {
    multiBtn.classList.toggle("is-active", exploreMultiSelectMode);
    multiBtn.setAttribute(
      "aria-pressed",
      exploreMultiSelectMode ? "true" : "false"
    );
    multiBtn.textContent = exploreMultiSelectMode
      ? `✓ ${exploreDraftDistricts.length}`
      : "⊞ Multi";
  }

  if (toggleBtn) {
    toggleBtn.disabled = compareCodes.length === 0;
    toggleBtn.classList.toggle("is-active", isMatchedPreset);
    toggleBtn.setAttribute("aria-pressed", isMatchedPreset ? "true" : "false");
    if (exploreMultiSelectMode) {
      toggleBtn.textContent = "★ Save Bundle";
      toggleBtn.title = "Save selected districts with a custom name";
    } else {
      toggleBtn.textContent = isMatchedPreset ? "★ Saved" : "☆ Save";
      toggleBtn.title = isMatchedPreset
        ? "Remove saved district shortcut"
        : "Save district for quick Explore access";
    }
  }

  if (trayEl) {
    if (!exploreMultiSelectMode) {
      trayEl.classList.add("hidden");
      trayEl.innerHTML = "";
    } else {
      trayEl.classList.remove("hidden");
      if (exploreDraftDistricts.length === 0) {
        trayEl.innerHTML = `<span class="dm-explore-tray-hint">Pick 2+ districts from the dropdown to build a named bundle</span>`;
      } else {
        trayEl.innerHTML =
          exploreDraftDistricts
            .map(
              (d) => `<span class="dm-explore-fav-chip is-current">
                <span class="dm-explore-fav-select">${escapeHTML(d.dn)}</span>
                <button type="button" class="dm-explore-fav-remove" onclick="removeDraftExploreDistrict(${Number(
                  d.dc
                )})" aria-label="Remove ${escapeHTML(d.dn)}">✕</button>
              </span>`
            )
            .join("") +
          `<button type="button" class="dm-explore-load-draft-btn" onclick="loadDraftExploreDistricts()">Load (${exploreDraftDistricts.length}) →</button>`;
      }
    }
  }

  if (!stripEl) return;
  if (presets.length === 0) {
    stripEl.classList.add("hidden");
    stripEl.innerHTML = "";
    return;
  }

  stripEl.classList.remove("hidden");
  stripEl.innerHTML = presets
    .map((p) => {
      const isCurrent =
        activeSearchScope === "explore" &&
        (activeExplorePresetId === p.id ||
          (!activeExplorePresetId &&
            sameDistrictSet(p.districts, activeCodes)));
      const countBadge =
        p.districts.length > 1 ? ` <small>(${p.districts.length})</small>` : "";
      return `<div class="dm-explore-fav-chip${isCurrent ? " is-current" : ""}">
        <button
          type="button"
          class="dm-explore-fav-select"
          onclick="selectExplorePreset('${escapeForOnclick(p.id)}')"
          title="${escapeHTML(p.name)} (${p.districts.length} ${
        p.districts.length === 1 ? "district" : "districts"
      })"
        >★ ${escapeHTML(p.name)}${countBadge}</button>
        <button
          type="button"
          class="dm-explore-fav-rename"
          onclick="event.stopPropagation(); renameExplorePreset('${escapeForOnclick(
            p.id
          )}')"
          title="Rename ${escapeHTML(p.name)}"
          aria-label="Rename ${escapeHTML(p.name)}"
        >✎</button>
        <button
          type="button"
          class="dm-explore-fav-remove"
          onclick="event.stopPropagation(); removeExplorePreset('${escapeForOnclick(
            p.id
          )}')"
          title="Remove ${escapeHTML(p.name)}"
          aria-label="Remove ${escapeHTML(p.name)}"
        >✕</button>
      </div>`;
    })
    .join("");
}

async function loadDraftExploreDistricts() {
  if (exploreDraftDistricts.length === 0) return;
  const codes = exploreDraftDistricts.map((d) => Number(d.dc));
  exploreMultiSelectMode = false;
  exploreDraftDistricts = [];
  cancelExplorePresetNameBar();
  activeExplorePresetId = null;
  activeSearchScope = "explore";
  renderSearchScopeBar();

  const displayArea = document.getElementById("results-display-area");
  if (displayArea) {
    displayArea.innerHTML = `
      <div style="text-align:center; padding:28px 12px;">
        <div class="approvals-loader-pill">
          <div class="approvals-spinner"></div>
          <span>Loading ${codes.length} districts (Read-Only)...</span>
        </div>
      </div>`;
  }

  const loaded = await loadExploreDistricts(codes);
  if (activeSearchScope !== "explore") return;
  if (!loaded) {
    showToast("⚠️ Could not load selected districts.", "warning");
    renderExploreEmptyPrompt();
    return;
  }

  renderSearchScopeBar();
  syncExploreFavoriteUI();
  searchDomPatchState.mode = null;
  triggerSearch(false, { isTyping: true });
}

async function ensureExplorePickerReady() {
  const stateSel = document.getElementById("explore-state-select");
  if (!stateSel) return;
  syncExploreFavoriteUI();
  const meta = await ensureIndiaMetaLoaded(false);
  if (!meta?.districts?.length) return;

  if (stateSel.options.length <= 1) {
    const states = Array.from(
      new Set(meta.districts.map((d) => d.sn).filter(Boolean))
    ).sort((a, b) => a.localeCompare(b));
    stateSel.innerHTML =
      `<option value="">Select State / UT</option>` +
      states
        .map(
          (st) => `<option value="${escapeHTML(st)}">${escapeHTML(st)}</option>`
        )
        .join("");

    if (activeExploreDistrictMeta?.sn) {
      stateSel.value = activeExploreDistrictMeta.sn;
      onExploreStateChange(activeExploreDistrictCode);
    }
  }
  syncExploreFavoriteUI();
}

function onExploreStateChange(preselectDc = null) {
  const stateSel = document.getElementById("explore-state-select");
  const distSel = document.getElementById("explore-district-select");
  if (!stateSel || !distSel) return;

  const st = stateSel.value;
  if (!st || !indiaMetaCache?.districts) {
    distSel.innerHTML = `<option value="">Select District</option>`;
    distSel.disabled = true;
    syncExploreFavoriteUI();
    return;
  }

  const favSet = new Set(
    readExplorePresets()
      .filter((p) => Array.isArray(p.districts) && p.districts.length === 1)
      .map((p) => Number(p.districts[0]))
  );
  const dists = indiaMetaCache.districts
    .filter((d) => d.sn === st)
    .sort((a, b) => a.dn.localeCompare(b.dn));

  distSel.innerHTML =
    `<option value="">Select District (${dists.length})</option>` +
    dists
      .map((d) => {
        const star = favSet.has(Number(d.dc)) ? "★ " : "";
        return `<option value="${d.dc}">${star}${escapeHTML(d.dn)} (${
          d.do
        } SO/HO • ${d.vi} vil)</option>`;
      })
      .join("");
  distSel.disabled = false;

  if (preselectDc) {
    distSel.value = String(preselectDc);
  }
  syncExploreFavoriteUI();
}

async function selectExploreDistrict(districtCode, initialQuery = null) {
  const dc = Number(districtCode);
  if (!Number.isFinite(dc) || dc <= 0) return;

  if (exploreMultiSelectMode) {
    const info = getExploreDistrictMetaName(dc);
    const exists = exploreDraftDistricts.some((d) => Number(d.dc) === dc);
    if (!exists) {
      exploreDraftDistricts.push({ dc, ...info });
      showToast(`Added ${info.dn} to bundle`, "info");
    }
    const distSel = document.getElementById("explore-district-select");
    if (distSel) distSel.value = "";
    syncExploreFavoriteUI();
    if (
      typeof loadDistrictPack === "function" &&
      typeof loadedDistrictPacksMap !== "undefined" &&
      !loadedDistrictPacksMap.has(dc) &&
      navigator.onLine
    ) {
      loadDistrictPack(dc, { isExplore: true });
    }
    return;
  }

  const displayArea = document.getElementById("results-display-area");
  if (displayArea) {
    displayArea.innerHTML = `
      <div style="text-align:center; padding:28px 12px;">
        <div class="approvals-loader-pill">
          <div class="approvals-spinner"></div>
          <span>Loading district pack (Read-Only)...</span>
        </div>
      </div>`;
  }

  activeExplorePresetId = null;
  const loaded = await loadExploreDistricts([dc]);
  if (activeSearchScope !== "explore") return;

  if (!loaded) {
    showToast("⚠️ Could not load district pack. Check internet.", "warning");
    renderExploreEmptyPrompt();
    return;
  }

  const stateSel = document.getElementById("explore-state-select");
  const distSel = document.getElementById("explore-district-select");
  if (stateSel && loaded.meta?.sn) {
    stateSel.value = loaded.meta.sn;
    onExploreStateChange(dc);
  }
  if (distSel) distSel.value = String(dc);
  syncExploreFavoriteUI();

  if (typeof initialQuery === "string") {
    const inp = document.getElementById("search-input");
    if (inp) {
      inp.value = initialQuery;
      toggleClearBtn("search-input", "clear-search-btn");
    }
  }

  renderSearchScopeBar();
  searchDomPatchState.mode = null;
  triggerSearch(false, { isTyping: true });
}

function renderExploreEmptyPrompt() {
  const displayArea = document.getElementById("results-display-area");
  if (!displayArea) return;
  searchDomPatchState.mode = "empty";
  displayArea.innerHTML = `
    <ul class="list-container" style="margin:0; list-style:none;">
      <li class="list-empty" style="margin:4px 0; gap:8px;">
        <span>🇮🇳 <b>All-India Read-Only Explore</b></span>
        <span style="font-size:12.5px; color:var(--text-light);">Pick any State and District above to search its BOs, SO/HOs &amp; villages offline (~15–30 KB per district). Edits &amp; approvals stay locked to your home hub.</span>
      </li>
    </ul>`;
}
