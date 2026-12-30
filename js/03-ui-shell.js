// =========================================================
// 03-UI-SHELL.JS — Shell, Navigation, Theme, PWA & Gestures
// =========================================================

// --- SMOOTH SPLASH CONTROLLER ---
function showSplashScreen() {
  const splash = document.getElementById("splash-screen");
  const content = document.getElementById("splash-content");
  if (!splash) return;
  if (content) {
    const h = window.visualViewport
      ? window.visualViewport.height
      : window.innerHeight;
    if (h > 0) content.style.top = Math.round(h / 2) + "px";
  }
  SPLASH_START_TIME = performance.now();
  splash.classList.remove("hidden-splash");
}

function hideSplashScreen() {
  const splash = document.getElementById("splash-screen");
  if (!splash || splash.classList.contains("hidden-splash")) return;

  const elapsed = performance.now() - SPLASH_START_TIME;
  const remaining = Math.max(0, SPLASH_MIN_DURATION_MS - elapsed);

  setTimeout(() => {
    requestAnimationFrame(() => {
      splash.classList.add("hidden-splash");
    });
  }, remaining);
}

// Failsafe: never allow splash screen to hang if network/CDN stalls
setTimeout(hideSplashScreen, 4500);

// --- APP VERSION & UPDATE CHECK ---
function initAppVersion() {
  document.querySelectorAll("[data-app-version]").forEach((el) => {
    el.textContent = `v${APP_VERSION}`;
  });
  const buildEl = document.getElementById("app-build-code");
  if (buildEl) buildEl.textContent = `#${APP_BUILD_CODE}`;

  const previousVersion = localStorage.getItem("dakmitra_app_version");
  if (previousVersion && previousVersion !== APP_VERSION) {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.getRegistrations().then((regs) => {
        regs.forEach((reg) => reg.update());
      });
    }
    setTimeout(() => {
      showToast(`🎉 Updated to DakMitra v${APP_VERSION}`);
    }, 1200);
  }
  localStorage.setItem("dakmitra_app_version", APP_VERSION);
  syncChangelogUnreadDot();
}

function activatePendingServiceWorker(
  worker,
  btn,
  loadingLabel = "Applying update..."
) {
  if (!worker) return;
  if (worker.state === "activated") {
    window.location.reload();
    return;
  }
  window._dmUserRequestedSwReload = true;
  setButtonState(btn, "loading", loadingLabel);
  showToast("⬇️ Update ready — refreshing...", "info");
  worker.postMessage({ type: "SKIP_WAITING" });
  setTimeout(() => {
    window._dmUserRequestedSwReload = false;
    setButtonState(btn, "idle");
  }, 6000);
}

async function checkForAppUpdate() {
  if (!(await ensureOnline("Connect to internet to check for updates.")))
    return;

  const btn = document.getElementById("check-updates-btn");
  setButtonState(btn, "loading", "Checking...");

  if (!("serviceWorker" in navigator)) {
    setButtonState(btn, "success", "Up to Date");
    showToast(`✅ DakMitra v${APP_VERSION} is up to date!`);
    setTimeout(() => setButtonState(btn, "idle"), 1800);
    return;
  }

  try {
    const regs = await navigator.serviceWorker.getRegistrations();
    let waitingWorker = null;
    let installingWorker = null;

    for (const reg of regs) {
      await reg.update();
      if (reg.waiting && !waitingWorker) waitingWorker = reg.waiting;
      if (reg.installing && !installingWorker) {
        installingWorker = reg.installing;
      }
    }

    if (waitingWorker) {
      activatePendingServiceWorker(waitingWorker, btn);
    } else if (installingWorker) {
      setButtonState(btn, "loading", "Downloading...");
      showToast("⬇️ Downloading new update...", "info");
      const onStateChange = () => {
        if (installingWorker.state === "installed") {
          installingWorker.removeEventListener("statechange", onStateChange);
          activatePendingServiceWorker(installingWorker, btn);
        } else if (installingWorker.state === "redundant") {
          installingWorker.removeEventListener("statechange", onStateChange);
          setButtonState(btn, "idle");
          showToast("⚠️ Update download failed. Try again.", "warning");
        }
      };
      installingWorker.addEventListener("statechange", onStateChange);
      if (installingWorker.state === "installed") onStateChange();
    } else {
      setButtonState(btn, "success", "Up to Date");
      showToast(`✅ DakMitra v${APP_VERSION} is up to date!`);
      setTimeout(() => setButtonState(btn, "idle"), 1800);
    }
  } catch (err) {
    setButtonState(btn, "idle");
    showToast("⚠️ Could not check for updates right now.", "warning");
  }
}

// --- WHAT'S NEW & UPDATES (OFFLINE CHANGELOG MODAL) ---
let activeChangelogFilter = "all";

const CHANGELOG_TAG_META = {
  new: { label: "New", cls: "is-new" },
  improved: { label: "Improved", cls: "is-improved" },
  fixed: { label: "Fixed", cls: "is-fixed" },
};

function syncChangelogUnreadDot() {
  const hasReleases = Array.isArray(APP_CHANGELOG) && APP_CHANGELOG.length > 0;
  const lastSeen = localStorage.getItem(CHANGELOG_SEEN_KEY);
  const showDot = hasReleases && lastSeen !== APP_VERSION;

  document.querySelectorAll("[data-changelog-dot]").forEach((dot) => {
    dot.classList.toggle("hidden", !showDot);
  });
}

function setChangelogFilter(filter) {
  activeChangelogFilter = ["all", "new", "improved", "fixed"].includes(filter)
    ? filter
    : "all";

  document
    .querySelectorAll("#changelog-filter-chips [data-cl-filter]")
    .forEach((btn) => {
      btn.classList.toggle(
        "active",
        btn.getAttribute("data-cl-filter") === activeChangelogFilter
      );
    });

  if (navigator.vibrate) navigator.vibrate(15);
  renderChangelogTimeline();

  const body = document.getElementById("changelog-modal-content");
  if (body) body.scrollTop = 0;
}

function toggleChangelogEntry(headEl) {
  const entry = headEl?.closest(".changelog-entry");
  if (!entry) return;
  const nowCollapsed = entry.classList.toggle("is-collapsed");
  headEl.setAttribute("aria-expanded", nowCollapsed ? "false" : "true");
  if (navigator.vibrate) navigator.vibrate(12);
}

function renderChangelogTimeline() {
  const container = document.getElementById("changelog-modal-content");
  if (!container) return;

  const releases = Array.isArray(APP_CHANGELOG) ? APP_CHANGELOG : [];
  if (releases.length === 0) {
    container.innerHTML = `<div class="list-empty" style="margin: 0; padding: 28px 16px;">No release notes available yet.</div>`;
    return;
  }

  const isFiltered = activeChangelogFilter !== "all";
  const matchedReleases = [];

  releases.forEach((rel, origIdx) => {
    const rawItems = Array.isArray(rel.items) ? rel.items : [];
    const items = isFiltered
      ? rawItems.filter((it) => it.type === activeChangelogFilter)
      : rawItems;
    if (items.length > 0) {
      matchedReleases.push({ rel, items, origIdx });
    }
  });

  if (matchedReleases.length === 0) {
    container.innerHTML = `
      <div class="list-empty" style="margin: 0; padding: 28px 16px; gap: 10px;">
        <span>No matching updates in this category yet.</span>
        <button type="button" class="dm-btn dm-btn-secondary dm-btn-sm" onclick="setChangelogFilter('all')">
          Show All Updates
        </button>
      </div>`;
    return;
  }

  const html = matchedReleases
    .map(({ rel, items, origIdx }) => {
      const isCurrent = String(rel.version) === String(APP_VERSION);
      const isCollapsible = origIdx >= 1;
      const startCollapsed = !isFiltered && origIdx >= 2;

      const itemsHtml = items
        .map((it) => {
          const meta = CHANGELOG_TAG_META[it.type] || {
            label: "Update",
            cls: "is-new",
          };
          return `
            <li class="changelog-item">
              <span class="changelog-tag ${meta.cls}">${escapeHTML(
            meta.label
          )}</span>
              <span>${escapeHTML(it.text)}</span>
            </li>`;
        })
        .join("");

      const headAttrs = isCollapsible
        ? `class="changelog-card-head is-collapsible" role="button" tabindex="0" aria-expanded="${
            startCollapsed ? "false" : "true"
          }" onclick="toggleChangelogEntry(this)" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();toggleChangelogEntry(this);}"`
        : `class="changelog-card-head"`;

      return `
        <div class="changelog-entry ${isCurrent ? "is-current" : ""} ${
        startCollapsed ? "is-collapsed" : ""
      }">
          <span class="changelog-node" aria-hidden="true"></span>
          <div class="changelog-card">
            <div ${headAttrs}>
              <div class="changelog-meta-left">
                <span class="changelog-ver-pill">v${escapeHTML(
                  rel.version
                )}</span>
                ${
                  isCurrent
                    ? `<span class="changelog-current-pill">Current</span>`
                    : ""
                }
                ${
                  rel.date
                    ? `<span class="changelog-date">${escapeHTML(
                        rel.date
                      )}</span>`
                    : ""
                }
              </div>
              ${
                isCollapsible
                  ? `<span class="changelog-chevron" aria-hidden="true">▾</span>`
                  : ""
              }
            </div>
            ${
              rel.title
                ? `<div class="changelog-title">${escapeHTML(rel.title)}</div>`
                : ""
            }
            <ul class="changelog-items">${itemsHtml}</ul>
          </div>
        </div>`;
    })
    .join("");

  container.innerHTML = `<div class="changelog-timeline">${html}</div>`;
}

function openChangelogModal() {
  if (typeof closeSidebar === "function") closeSidebar();
  ensureModalMounted("changelog-modal-overlay");

  try {
    localStorage.setItem(CHANGELOG_SEEN_KEY, APP_VERSION);
  } catch (_) {}
  syncChangelogUnreadDot();

  activeChangelogFilter = "all";
  document
    .querySelectorAll("#changelog-filter-chips [data-cl-filter]")
    .forEach((btn) => {
      btn.classList.toggle(
        "active",
        btn.getAttribute("data-cl-filter") === "all"
      );
    });

  renderChangelogTimeline();

  const body = document.getElementById("changelog-modal-content");
  if (body) body.scrollTop = 0;

  document.getElementById("changelog-modal-overlay")?.classList.add("show");
  if (navigator.vibrate) navigator.vibrate(18);
}

function closeChangelogModal() {
  document.getElementById("changelog-modal-overlay")?.classList.remove("show");
}

initAppVersion();

// --- THEME LOGIC (Exact System Bar & Notch Color Match) ---
function syncSettingsThemeUI(themePref) {
  const mode =
    themePref === "light" || themePref === "dark" ? themePref : "system";
  const tabsEl = document.getElementById("settings-theme-tabs");
  if (tabsEl) {
    tabsEl.classList.toggle("is-tab-1", mode === "dark");
    tabsEl.classList.toggle("is-tab-2", mode === "system");
  }
  document
    .getElementById("theme-opt-light")
    ?.classList.toggle("active", mode === "light");
  document
    .getElementById("theme-opt-dark")
    ?.classList.toggle("active", mode === "dark");
  document
    .getElementById("theme-opt-system")
    ?.classList.toggle("active", mode === "system");
}

function applyTheme(theme) {
  let isDark = false;
  if (theme === "system") {
    isDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    document.documentElement.setAttribute(
      "data-theme",
      isDark ? "dark" : "light"
    );
  } else {
    isDark = theme === "dark";
    document.documentElement.setAttribute("data-theme", theme);
  }
  localStorage.setItem("app-theme", theme);

  const bgColor = isDark ? "#090e17" : "#f8fafc";
  document.documentElement.style.colorScheme = isDark ? "dark" : "light";
  document.documentElement.style.backgroundColor = bgColor;
  const metaTheme = document.getElementById("meta-theme-color");
  if (metaTheme) {
    metaTheme.setAttribute("content", bgColor);
  }
  syncSettingsThemeUI(theme);
}

function toggleTheme() {
  const current = document.documentElement.getAttribute("data-theme");
  const newTheme = current === "dark" ? "light" : "dark";
  applyTheme(newTheme);
}

const savedTheme = localStorage.getItem("app-theme") || "system";
applyTheme(savedTheme);

window
  .matchMedia("(prefers-color-scheme: dark)")
  .addEventListener("change", () => {
    if ((localStorage.getItem("app-theme") || "system") === "system") {
      applyTheme("system");
    }
  });

// --- PWA INSTALLATION & 1-TAP UPDATE PROMPT ---
window._dmUserRequestedSwReload = false;
let _dmPendingSwWorker = null;
let _dmDismissedSwWorker = null;

function ensureAppUpdateBannerEl() {
  let banner = document.getElementById("pwa-update-banner");
  if (banner) return banner;

  banner = document.createElement("div");
  banner.id = "pwa-update-banner";
  banner.className = "pwa-update-banner hidden";
  banner.setAttribute("role", "status");
  banner.setAttribute("aria-live", "polite");
  banner.innerHTML = `
    <div class="pwa-update-banner-text">
      <span class="pwa-update-dot" aria-hidden="true"></span>
      <span>New version ready</span>
    </div>
    <div class="pwa-update-banner-actions">
      <button
        type="button"
        id="pwa-update-apply-btn"
        class="dm-btn dm-btn-primary dm-btn-sm pwa-update-apply-btn"
        onclick="applyPendingAppUpdate()"
      >
        Update
      </button>
      <button
        type="button"
        class="pwa-update-dismiss-btn"
        onclick="dismissAppUpdatePrompt()"
        title="Later"
        aria-label="Dismiss update notification"
      >
        ✕
      </button>
    </div>
  `;
  document.body.appendChild(banner);
  return banner;
}

function showAppUpdatePrompt(worker) {
  if (!worker || !navigator.serviceWorker?.controller) return;
  if (worker.state === "redundant") return;
  if (_dmDismissedSwWorker === worker) return;

  _dmPendingSwWorker = worker;
  const banner = ensureAppUpdateBannerEl();
  const applyBtn = document.getElementById("pwa-update-apply-btn");
  if (applyBtn) {
    delete applyBtn.dataset.originalHtml;
    setButtonState(applyBtn, "idle", "Update");
  }
  banner.classList.remove("hidden");
  requestAnimationFrame(() => banner.classList.add("show"));
}

function hideAppUpdatePrompt() {
  const banner = document.getElementById("pwa-update-banner");
  if (!banner) return;
  banner.classList.remove("show");
  setTimeout(() => {
    if (!banner.classList.contains("show")) {
      banner.classList.add("hidden");
    }
  }, 220);
}

function dismissAppUpdatePrompt() {
  _dmDismissedSwWorker = _dmPendingSwWorker;
  hideAppUpdatePrompt();
}

function applyPendingAppUpdate() {
  const applyBtn = document.getElementById("pwa-update-apply-btn");
  if (_dmPendingSwWorker) {
    activatePendingServiceWorker(_dmPendingSwWorker, applyBtn, "Updating...");
    return;
  }
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.getRegistration().then((reg) => {
      if (reg?.waiting) {
        activatePendingServiceWorker(reg.waiting, applyBtn, "Updating...");
      } else {
        hideAppUpdatePrompt();
      }
    });
  }
}

if ("serviceWorker" in navigator) {
  let refreshing = false;
  let lastSwUpdateCheckAt = 0;
  const SW_UPDATE_CHECK_COOLDOWN_MS = 45 * 1000;
  const trackedWorkers = new WeakSet();

  const watchInstallingWorker = (worker) => {
    if (!worker || trackedWorkers.has(worker)) return;
    trackedWorkers.add(worker);

    const onStateChange = () => {
      if (worker.state === "installed" && navigator.serviceWorker.controller) {
        showAppUpdatePrompt(worker);
      } else if (worker.state === "redundant") {
        if (_dmPendingSwWorker === worker) {
          _dmPendingSwWorker = null;
          hideAppUpdatePrompt();
        }
      }
    };

    worker.addEventListener("statechange", onStateChange);
    if (worker.state === "installed") onStateChange();
  };

  navigator.serviceWorker.addEventListener("controllerchange", () => {
    _dmPendingSwWorker = null;
    hideAppUpdatePrompt();
    if (!window._dmUserRequestedSwReload || refreshing) return;
    refreshing = true;
    window.location.reload();
  });

  window.addEventListener("load", () => {
    navigator.serviceWorker
      .register("./sw.js", { updateViaCache: "none" })
      .then((reg) => {
        lastSwUpdateCheckAt = Date.now();

        if (reg.waiting && navigator.serviceWorker.controller) {
          showAppUpdatePrompt(reg.waiting);
        }
        if (reg.installing) {
          watchInstallingWorker(reg.installing);
        }

        reg.addEventListener("updatefound", () => {
          watchInstallingWorker(reg.installing);
        });

        const triggerSwCheck = (force = false) => {
          if (!navigator.onLine) return;
          const now = Date.now();
          if (
            !force &&
            now - lastSwUpdateCheckAt < SW_UPDATE_CHECK_COOLDOWN_MS
          ) {
            return;
          }
          lastSwUpdateCheckAt = now;
          reg
            .update()
            .then(() => {
              if (reg.waiting && navigator.serviceWorker.controller) {
                showAppUpdatePrompt(reg.waiting);
              } else if (reg.installing) {
                watchInstallingWorker(reg.installing);
              }
            })
            .catch(() => {});
        };

        document.addEventListener("visibilitychange", () => {
          if (document.visibilityState === "visible") {
            triggerSwCheck(false);
          }
        });
        window.addEventListener("online", () => triggerSwCheck(true));
      })
      .catch((err) => console.log("SW failed: ", err));
  });
}

let deferredPrompt;
const installBtn = document.getElementById("install-app-btn");
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  deferredPrompt = e;
  installBtn?.classList.remove("hidden");
});
installBtn?.addEventListener("click", async () => {
  if (deferredPrompt) {
    deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === "accepted") installBtn.classList.add("hidden");
    deferredPrompt = null;
  }
});

window.addEventListener("appinstalled", () => {
  installBtn?.classList.add("hidden");
  deferredPrompt = null;
});

// --- SIDEBAR & VIEW SWITCHING ---
let _feedbackBadgeWarmed = false;

function toggleSidebar() {
  const sidebar = document.getElementById("sidebar");
  const willOpen = !sidebar.classList.contains("open");
  sidebar.classList.toggle("open");
  document.getElementById("sidebar-overlay").classList.toggle("show");
  if (typeof dmFeedback === "function") dmFeedback("tap");
  if (willOpen && typeof loadMyProfileContributions === "function") {
    loadMyProfileContributions(false, false);
  }
  if (willOpen && !_feedbackBadgeWarmed && navigator.onLine) {
    _feedbackBadgeWarmed = true;
    ensureFeatureScript("js/11-feedback.js").then((ok) => {
      if (ok && typeof refreshFeedbackOpenCount === "function") {
        refreshFeedbackOpenCount();
      }
    });
  }
}

function closeSidebar() {
  document.getElementById("sidebar").classList.remove("open");
  document.getElementById("sidebar-overlay").classList.remove("show");
}

const VIEW_SCROLL_CONTAINERS = {
  search: ["#results-display-area"],
  directory: ["#directory-display-area"],
  approvals: ["#approvals-display-area"],
  members: ["#members-display-area"],
  favorites: ["#favorites-display-area"],
  feedback: ["#feedback-display-area", "#feedback-submit-panel"],
  settings: ["#settings-display-area"],
  upload: ["#upload-display-area"],
  help: ["#help-display-area"],
  superadmin: ["#superadmin-display-area"],
  profile: ["#profile-display-area"],
  learn: ["#learn-display-area"],
};

const viewRenderState = {
  search: { initialized: true, dirty: false },
};
const viewScrollMemory = Object.create(null);

function getViewStateEntry(viewId) {
  if (!viewRenderState[viewId]) {
    viewRenderState[viewId] = { initialized: false, dirty: false };
  }
  return viewRenderState[viewId];
}

function isViewInitialized(viewId) {
  return Boolean(viewRenderState[viewId]?.initialized);
}

function isViewDirty(viewId) {
  return Boolean(viewRenderState[viewId]?.dirty);
}

function markViewInitialized(viewId) {
  const entry = getViewStateEntry(viewId);
  entry.initialized = true;
  entry.dirty = false;
}

function markViewDirty(viewIds) {
  const list = Array.isArray(viewIds) ? viewIds : [viewIds];
  list.forEach((id) => {
    if (!id) return;
    getViewStateEntry(id).dirty = true;
  });
}

function resetAllViewRenderState() {
  Object.keys(viewRenderState).forEach((k) => delete viewRenderState[k]);
  Object.keys(viewScrollMemory).forEach((k) => delete viewScrollMemory[k]);
  viewRenderState.search = { initialized: false, dirty: true };
}

window.isViewInitialized = isViewInitialized;
window.isViewDirty = isViewDirty;
window.markViewInitialized = markViewInitialized;
window.markViewDirty = markViewDirty;
window.resetAllViewRenderState = resetAllViewRenderState;

function saveViewScrollPosition(viewId) {
  const selectors = VIEW_SCROLL_CONTAINERS[viewId];
  if (!selectors) return;
  const saved = {};
  selectors.forEach((sel) => {
    const el = document.querySelector(sel);
    if (el) {
      saved[sel] = { top: el.scrollTop, left: el.scrollLeft };
    }
  });
  viewScrollMemory[viewId] = saved;
}

function restoreViewScrollPosition(viewId) {
  const saved = viewScrollMemory[viewId];
  if (!saved) return;

  const apply = () => {
    Object.keys(saved).forEach((sel) => {
      const el = document.querySelector(sel);
      if (!el) return;
      el.scrollTop = saved[sel].top;
      el.scrollLeft = saved[sel].left;
    });
    const activeHero = getActiveHeroController();
    activeHero?.syncScrollPosition?.();
  };

  apply();
  requestAnimationFrame(apply);
}

function resetOuterPageScroll() {
  const applyReset = () => {
    window.scrollTo(0, 0);
    if (document.scrollingElement) document.scrollingElement.scrollTop = 0;
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;

    const mainContainer = document.querySelector(
      "#dashboard-view main.container"
    );
    if (mainContainer) mainContainer.scrollTop = 0;
  };

  applyReset();
  requestAnimationFrame(applyReset);
}

function ensureViewMounted(viewId) {
  const section = document.getElementById("view-" + viewId);
  const tpl = document.getElementById("tpl-view-" + viewId);
  if (!section || !tpl) return false;

  section.appendChild(tpl.content.cloneNode(true));
  tpl.remove();

  if (viewId === "approvals") {
    approvalsHeroController = createCollapsibleHero(
      "approvals-display-area",
      "approvals-hero-collapse-wrap",
      () => {
        document.getElementById("approvals-search-input")?.blur();
        document
          .getElementById("approvals-filters-panel")
          ?.classList.add("hidden");
        closeAllDropdowns();
      }
    );
  } else if (viewId === "feedback") {
    feedbackHeroController = createCollapsibleHero(
      ["feedback-display-area", "feedback-submit-panel"],
      "feedback-hero-collapse-wrap",
      () => {
        document.getElementById("feedback-search-input")?.blur();
      },
      { collapseAccum: 140, minScrollTop: 100 }
    );
  } else if (viewId === "superadmin") {
    superadminHeroController = createCollapsibleHero(
      "superadmin-display-area",
      "superadmin-hero-collapse-wrap",
      () => {
        document.getElementById("sa-users-search")?.blur();
        document.getElementById("sa-db-search")?.blur();
      }
    );
  } else if (viewId === "upload") {
    uploadHeroController = createCollapsibleHero(
      "upload-display-area",
      "upload-hero-collapse-wrap",
      () => {
        const activeWrap = document.activeElement?.closest?.(
          ".autocomplete-wrapper"
        );
        if (!activeWrap) {
          closeAllDropdowns();
        }
      },
      { collapseAccum: 110, minScrollTop: 70 }
    );
    window.observeDynamicClearContainer?.("manual-entries-container");
  } else if (viewId === "help") {
    helpHeroController = createCollapsibleHero(
      "help-display-area",
      "help-hero-collapse-wrap",
      () => {
        document.getElementById("help-search-input")?.blur();
      },
      { collapseAccum: 110, minScrollTop: 70 }
    );
    if (typeof applyAppConfigUI === "function") applyAppConfigUI();
  } else if (viewId === "directory") {
    directoryHeroController = createCollapsibleHero(
      "directory-display-area",
      "directory-hero-collapse-wrap",
      () => {
        document.getElementById("directory-filter-input")?.blur();
        document
          .getElementById("dir-advanced-filters-panel")
          ?.classList.add("hidden");
        document
          .getElementById("dir-search-history-panel")
          ?.classList.add("hidden");
        closeAllDropdowns();
      }
    );
    if (typeof loadSearchHistory === "function") loadSearchHistory();
    window.bindDirectoryQuotaListeners?.();
  } else if (viewId === "members") {
    membersHeroController = createCollapsibleHero(
      "members-display-area",
      "members-hero-collapse-wrap",
      () => {
        document.getElementById("members-filter-input")?.blur();
      }
    );
  } else if (viewId === "profile") {
    profileHeroController = createCollapsibleHero(
      "profile-display-area",
      "profile-hero-collapse-wrap",
      () => {
        const activeWrap = document.activeElement?.closest?.(
          ".autocomplete-wrapper"
        );
        if (!activeWrap) {
          closeAllDropdowns();
        }
      },
      { collapseAccum: 110, minScrollTop: 70 }
    );
    try {
      const cachedProf = JSON.parse(
        localStorage.getItem("dakmitra_cached_profile")
      );
      if (cachedProf && typeof renderUserProfileUI === "function") {
        renderUserProfileUI(cachedProf, cachedProf.email || "");
      }
    } catch (_) {}
    if (typeof renderUsagePlanUI === "function") renderUsagePlanUI();
  } else if (viewId === "learn") {
    learnHeroController = createCollapsibleHero(
      "learn-display-area",
      "learn-hero-collapse-wrap",
      null,
      { collapseAccum: 110, minScrollTop: 70 }
    );
  } else if (viewId === "settings") {
    settingsHeroController = createCollapsibleHero(
      "settings-display-area",
      "settings-hero-collapse-wrap",
      null,
      { collapseAccum: 110, minScrollTop: 70 }
    );
    section.querySelectorAll("[data-app-version]").forEach((el) => {
      el.textContent = `v${APP_VERSION}`;
    });
    const buildEl = document.getElementById("app-build-code");
    if (buildEl) buildEl.textContent = `#${APP_BUILD_CODE}`;
    syncChangelogUnreadDot();
    if (typeof syncSettingsViewSwitchUI === "function") {
      syncSettingsViewSwitchUI(
        localStorage.getItem("dakmitra_default_view") || "list"
      );
    }
    const exportToggle = document.getElementById("export-mode-toggle");
    if (exportToggle) {
      exportToggle.checked =
        (localStorage.getItem("dakmitra_export_mode") || "show") !== "hide";
    }
    if (typeof applyAppConfigUI === "function") applyAppConfigUI();
    if (typeof updateSettingsStatusUI === "function") updateSettingsStatusUI();
  }

  return true;
}
window.ensureViewMounted = ensureViewMounted;

function applyViewScrollSnapshot(viewId) {
  const saved = viewScrollMemory[viewId];
  if (!saved) return;
  Object.keys(saved).forEach((sel) => {
    const el = document.querySelector(sel);
    if (!el) return;
    el.scrollTop = saved[sel].top;
    el.scrollLeft = saved[sel].left;
  });
}

function prepareViewForSwipePreview(viewId) {
  if (!viewId) return;
  ensureViewMounted(viewId);

  const viewEl = document.getElementById("view-" + viewId);
  if (!viewEl) return;

  const alreadyInit = isViewInitialized(viewId);
  const dirty = isViewDirty(viewId);

  if (viewId === "search") {
    if (!alreadyInit || dirty) {
      if (typeof refreshSearchInPlace === "function") {
        refreshSearchInPlace(true);
        markViewInitialized("search");
      }
    }
    if (window.searchObserver) {
      window.searchObserver.disconnect();
    }
    viewEl
      .querySelectorAll("ul.list-container")
      .forEach((ul) => ul.classList.add("no-card-anim"));
  } else if (viewId === "directory") {
    const syncDirPreview = () => {
      if (!isViewInitialized("directory")) {
        if (typeof renderDirectory === "function") {
          renderDirectory();
          markViewInitialized("directory");
        }
      } else if (
        isViewDirty("directory") ||
        (typeof directoryGroupedData !== "undefined" &&
          directoryGroupedData.length === 0)
      ) {
        if (typeof refreshDirectoryInPlace === "function") {
          refreshDirectoryInPlace();
          markViewInitialized("directory");
        }
      }
      applyViewScrollSnapshot("directory");
    };

    if (typeof renderDirectory === "function") {
      syncDirPreview();
    } else if (typeof ensureFeatureScript === "function") {
      ensureFeatureScript("js/07-directory-staff.js").then((ok) => {
        if (ok && viewEl.classList.contains("dm-swipe-neighbor")) {
          syncDirPreview();
        }
      });
    }
  } else if (viewId === "upload") {
    const syncUploadPreview = () => {
      if (!isViewInitialized("upload")) {
        if (typeof ensureManualEntriesInitialized === "function") {
          ensureManualEntriesInitialized();
        }
        if (typeof syncUploadAdminUI === "function") syncUploadAdminUI();
        if (typeof updateManualSubmitCount === "function") {
          updateManualSubmitCount();
        }
        markViewInitialized("upload");
      } else if (isViewDirty("upload")) {
        if (typeof syncUploadAdminUI === "function") syncUploadAdminUI();
        if (typeof updateManualSubmitCount === "function") {
          updateManualSubmitCount();
        }
        markViewInitialized("upload");
      }
      applyViewScrollSnapshot("upload");
    };

    if (typeof ensureManualEntriesInitialized === "function") {
      syncUploadPreview();
    } else if (typeof ensureFeatureScript === "function") {
      ensureFeatureScript("js/08-records-upload.js").then((ok) => {
        if (ok && viewEl.classList.contains("dm-swipe-neighbor")) {
          syncUploadPreview();
        }
      });
    }
  } else if (viewId === "approvals") {
    if (!alreadyInit) {
      const area = document.getElementById("approvals-display-area");
      if (area && area.children.length === 0) {
        area.innerHTML =
          '<div class="list-empty" style="margin: 12px;">Release to load Approvals…</div>';
      }
      if (typeof ensureFeatureScript === "function") {
        ensureFeatureScript("js/09-approvals-favs.js");
      }
    }
  } else if (viewId === "learn") {
    if (!alreadyInit) {
      const area = document.getElementById("learn-display-area");
      if (area && area.children.length === 0) {
        area.innerHTML =
          '<div class="list-empty" style="margin: 12px;">Release to open Learn &amp; Quiz…</div>';
      }
      if (typeof ensureFeatureScript === "function") {
        ensureFeatureScript("js/12-learn-quiz.js");
      }
    }
  }

  applyViewScrollSnapshot(viewId);
}
window.prepareViewForSwipePreview = prepareViewForSwipePreview;

function ensureModalMounted(overlayId) {
  const overlay = document.getElementById(overlayId);
  if (!overlay) return null;
  const tpl = overlay.querySelector(":scope > template");
  if (tpl) {
    overlay.appendChild(tpl.content.cloneNode(true));
    tpl.remove();
  }
  return overlay;
}
window.ensureModalMounted = ensureModalMounted;

const APP_BAR_VIEW_TITLES = {
  directory: "Directory",
  learn: "Learn & Quiz",
  approvals: "Approvals",
  upload: "Upload Data",
  settings: "Settings",
  profile: "Profile",
  members: "Employees",
  favorites: "Favorites",
  help: "Help & Guide",
  feedback: "Report & Suggest",
  superadmin: "Superadmin",
};

let _appBarFitRafId = null;

function fitAppBarTitle() {
  const header = document.querySelector(".app-bar");
  const titleEl =
    document.getElementById("app-bar-title") || header?.querySelector("h1");
  if (!header || !titleEl) return;

  const barRect = header.getBoundingClientRect();
  if (barRect.width <= 0) return;

  const leftGroup = header.firstElementChild;
  const rightGroup = header.lastElementChild;
  const leftRect =
    leftGroup && leftGroup !== titleEl
      ? leftGroup.getBoundingClientRect()
      : null;
  const rightRect =
    rightGroup && rightGroup !== titleEl
      ? rightGroup.getBoundingClientRect()
      : null;

  const GAP = 10;
  const leftBound = leftRect
    ? Math.max(0, leftRect.right - barRect.left) + GAP
    : 16;
  const rightBound = rightRect
    ? Math.min(barRect.width, rightRect.left - barRect.left) - GAP
    : barRect.width - 16;
  const totalAvail = Math.max(60, Math.floor(rightBound - leftBound));

  const centerX = barRect.width / 2;
  const centerAvail = Math.max(
    0,
    Math.floor(Math.min(centerX - leftBound, rightBound - centerX) * 2)
  );

  // Reset inline overrides to measure natural width at CSS --app-bar-title-size
  titleEl.style.fontSize = "";
  titleEl.style.left = "";
  titleEl.style.maxWidth = "none";

  const cs = getComputedStyle(titleEl);
  const baseSize = parseFloat(cs.fontSize) || 24;
  const minSize =
    parseFloat(cs.getPropertyValue("--app-bar-title-min-size")) || 15;
  const naturalWidth = Math.ceil(titleEl.getBoundingClientRect().width);

  if (naturalWidth <= centerAvail) {
    // Fits dead-center at full base font size
    titleEl.style.maxWidth = `${centerAvail}px`;
    return;
  }

  if (naturalWidth <= totalAvail) {
    // Shift gently toward the freer side while keeping full base font size
    const halfW = naturalWidth / 2;
    const clampedCenter = Math.max(
      leftBound + halfW,
      Math.min(centerX, rightBound - halfW)
    );
    titleEl.style.left = `${clampedCenter}px`;
    titleEl.style.maxWidth = `${totalAvail}px`;
    return;
  }

  // Still wider than total gap: center in the free gap & scale down only as much as needed
  let fittedSize = Math.max(
    minSize,
    Math.floor(((baseSize * totalAvail) / naturalWidth) * 2) / 2
  );
  titleEl.style.fontSize = `${fittedSize}px`;

  let fittedWidth = Math.ceil(titleEl.getBoundingClientRect().width);
  while (fittedWidth > totalAvail && fittedSize > minSize) {
    fittedSize = Math.max(minSize, fittedSize - 0.5);
    titleEl.style.fontSize = `${fittedSize}px`;
    fittedWidth = Math.ceil(titleEl.getBoundingClientRect().width);
  }

  titleEl.style.left = `${(leftBound + rightBound) / 2}px`;
  titleEl.style.maxWidth = `${totalAvail}px`;
}

function scheduleFitAppBarTitle() {
  if (_appBarFitRafId !== null) return;
  _appBarFitRafId = requestAnimationFrame(() => {
    _appBarFitRafId = null;
    fitAppBarTitle();
  });
}

window.fitAppBarTitle = fitAppBarTitle;
window.addEventListener("resize", scheduleFitAppBarTitle);
if (document.fonts && document.fonts.ready) {
  document.fonts.ready.then(scheduleFitAppBarTitle);
}

function updateAppBarHeader(viewId = null) {
  const activeId =
    viewId ||
    document.querySelector(".view-section.active")?.id?.replace(/^view-/, "") ||
    "search";

  const titleEl =
    document.getElementById("app-bar-title") ||
    document.querySelector(".app-bar h1");
  if (titleEl) {
    const brandTitle =
      String(appConfig?.app_title || "DakMitra").trim() || "DakMitra";
    const viewEl = document.getElementById("view-" + activeId);
    const isHeroCollapsed = Boolean(
      viewEl?.querySelector(".search-hero-collapse-wrap.collapsed")
    );
    const isLearnFocus =
      activeId === "learn" &&
      Boolean(
        viewEl?.classList.contains("is-quiz-active") ||
          viewEl?.classList.contains("is-fc-active")
      );
    const shouldShowViewTitle =
      activeId !== "search" &&
      Boolean(APP_BAR_VIEW_TITLES[activeId]) &&
      (isHeroCollapsed || isLearnFocus);

    const nextTitle = shouldShowViewTitle
      ? APP_BAR_VIEW_TITLES[activeId]
      : brandTitle;

    if (titleEl.textContent !== nextTitle) {
      titleEl.textContent = nextTitle;
      titleEl.classList.remove("is-title-swapping");
      void titleEl.offsetWidth;
      titleEl.classList.add("is-title-swapping");
    }
  }

  const isSidebarOnlyView = !viewOrder.includes(activeId);
  document
    .getElementById("top-back-btn")
    ?.classList.toggle("hidden", !isSidebarOnlyView);
  document
    .getElementById("top-profile-btn")
    ?.classList.toggle("hidden", isSidebarOnlyView);
  document
    .getElementById("top-settings-btn")
    ?.classList.toggle("active", activeId === "settings");

  fitAppBarTitle();
}
window.updateAppBarHeader = updateAppBarHeader;

function handleTopBarBack() {
  if (typeof closeSidebar === "function") closeSidebar();
  const stateNav = history.state?.dakmitraNav;
  if (stateNav && stateNav !== "root") {
    history.back();
    return;
  }
  const activeId =
    document.querySelector(".view-section.active")?.id?.replace(/^view-/, "") ||
    "search";
  const fallback =
    window.lastDashboardView && window.lastDashboardView !== activeId
      ? window.lastDashboardView
      : "search";
  switchDashboardView(fallback);
}

function switchDashboardView(viewId) {
  ensureViewMounted(viewId);
  if (
    viewId !== "search" &&
    (!cachedPostOffices || cachedPostOffices.length === 0) &&
    typeof ensureOfflineDbHydrated === "function"
  ) {
    ensureOfflineDbHydrated();
  }

  const prevActiveSection = document.querySelector(".view-section.active");
  const prevViewId = prevActiveSection?.id?.replace(/^view-/, "");

  // Already on this view and clean — keep exact state & scroll untouched
  if (
    prevViewId === viewId &&
    isViewInitialized(viewId) &&
    !isViewDirty(viewId)
  ) {
    if (
      viewId === "superadmin" &&
      typeof syncSuperadminActiveTabIfNeeded === "function"
    ) {
      syncSuperadminActiveTabIfNeeded();
    }
    scheduleSyncPageResetButton();
    closeSidebar();
    return;
  }

  if (prevViewId && prevViewId !== viewId) {
    saveViewScrollPosition(prevViewId);
  }

  if (typeof closeAllDirectoryActionTrays === "function") {
    closeAllDirectoryActionTrays();
  }
  if (
    viewId !== "directory" &&
    typeof closeCrossOfficeDuplicatesModal === "function"
  ) {
    closeCrossOfficeDuplicatesModal();
  }

  if (prevViewId === "learn" && viewId !== "learn") {
    if (typeof pauseOrLeaveLearnView === "function") pauseOrLeaveLearnView();
  }

  if (prevViewId && prevViewId !== viewId && prevViewId !== "feedback") {
    window.lastDashboardView = prevViewId;
  }

  if (_resetSpinTimer !== null) {
    clearTimeout(_resetSpinTimer);
    _resetSpinTimer = null;
  }

  document
    .querySelectorAll(".view-section, .sidebar-menu-item, .bottom-nav-item")
    .forEach((el) => {
      el.classList.remove("active");
      if (
        el.classList.contains("bottom-nav-item") &&
        !el.classList.contains("is-search-center")
      ) {
        clearBottomNavResetMode(el);
      }
    });

  const activeViewEl = document.getElementById("view-" + viewId);
  activeViewEl?.classList.add("active");
  document.getElementById("nav-" + viewId)?.classList.add("active");
  document.getElementById("bottom-nav-" + viewId)?.classList.add("active");
  updateAppBarHeader(viewId);
  if (prevViewId && prevViewId !== viewId && typeof dmFeedback === "function") {
    dmFeedback("tap");
  }
  if (typeof dmSyncMusicForView === "function") {
    dmSyncMusicForView(viewId, viewId === "learn");
  }
  if (typeof setActiveUsageArea === "function") {
    setActiveUsageArea(viewId);
  }

  if (
    document.activeElement &&
    typeof document.activeElement.blur === "function" &&
    (!activeViewEl || !activeViewEl.contains(document.activeElement))
  ) {
    document.activeElement.blur();
  }
  resetOuterPageScroll();

  if (viewId !== "search" && window.searchObserver) {
    window.searchObserver.disconnect();
  }

  const alreadyInit = isViewInitialized(viewId);
  const dirty = isViewDirty(viewId);

  if (viewId === "search") {
    if (!alreadyInit || dirty) {
      if (typeof refreshSearchInPlace === "function") {
        refreshSearchInPlace(true);
      }
      markViewInitialized("search");
    } else if (typeof setupSearchObserver === "function") {
      setupSearchObserver();
    }
    restoreViewScrollPosition("search");
  } else if (viewId === "favorites") {
    const runFavs = () => {
      if (typeof renderFavorites === "function") {
        renderFavorites();
        markViewInitialized("favorites");
      }
      restoreViewScrollPosition("favorites");
    };
    if (!alreadyInit || dirty) {
      if (typeof renderFavorites === "function") {
        runFavs();
      } else {
        ensureFeatureScript("js/09-approvals-favs.js").then((ok) => {
          if (
            ok &&
            document
              .getElementById("view-favorites")
              ?.classList.contains("active")
          ) {
            runFavs();
          }
        });
      }
    } else {
      restoreViewScrollPosition("favorites");
    }
  } else if (viewId === "approvals") {
    const syncApprovals = () => {
      if (
        !alreadyInit ||
        dirty ||
        !approvalsCache[currentApprovalTab]?.loaded
      ) {
        if (typeof switchApprovalTab === "function") {
          switchApprovalTab(currentApprovalTab);
        }
        markViewInitialized("approvals");
      } else if (typeof setupApprovalsObserver === "function") {
        setupApprovalsObserver();
      }
      restoreViewScrollPosition("approvals");
    };
    if (typeof switchApprovalTab === "function") {
      syncApprovals();
    } else {
      ensureFeatureScript("js/09-approvals-favs.js").then((ok) => {
        if (
          ok &&
          document
            .getElementById("view-approvals")
            ?.classList.contains("active")
        ) {
          syncApprovals();
        }
      });
    }
  } else if (viewId === "directory") {
    const syncDirectory = () => {
      if (!alreadyInit) {
        if (typeof renderDirectory === "function") renderDirectory();
        markViewInitialized("directory");
      } else if (dirty || directoryGroupedData.length === 0) {
        if (typeof refreshDirectoryInPlace === "function") {
          refreshDirectoryInPlace();
        }
        markViewInitialized("directory");
      } else if (typeof setupDirectoryObserver === "function") {
        setupDirectoryObserver();
      }
      restoreViewScrollPosition("directory");
    };
    if (typeof renderDirectory === "function") {
      syncDirectory();
    } else {
      ensureFeatureScript("js/07-directory-staff.js").then((ok) => {
        if (
          ok &&
          document
            .getElementById("view-directory")
            ?.classList.contains("active")
        ) {
          syncDirectory();
        }
      });
    }
  } else if (viewId === "members") {
    if (!alreadyInit || dirty || !membersDirectoryLoaded) {
      if (typeof renderMembersDirectory === "function") {
        renderMembersDirectory();
      }
      markViewInitialized("members");
    }
    if (
      typeof membersActiveTab !== "undefined" &&
      membersActiveTab === "contributors" &&
      typeof loadContributorsLeaderboard === "function"
    ) {
      loadContributorsLeaderboard(false);
    }
    restoreViewScrollPosition("members");
  } else if (viewId === "feedback") {
    const syncFeedback = () => {
      if (!alreadyInit || dirty) {
        if (typeof renderFeedbackView === "function") renderFeedbackView();
        markViewInitialized("feedback");
      } else if (typeof setupFeedbackObserver === "function") {
        setupFeedbackObserver();
      }
      restoreViewScrollPosition("feedback");
    };
    if (typeof renderFeedbackView === "function") {
      syncFeedback();
    } else {
      ensureFeatureScript("js/11-feedback.js").then((ok) => {
        if (
          ok &&
          document.getElementById("view-feedback")?.classList.contains("active")
        ) {
          syncFeedback();
        }
      });
    }
  } else if (viewId === "learn") {
    const syncLearn = () => {
      if (!alreadyInit || dirty) {
        if (typeof renderLearnView === "function") renderLearnView();
        markViewInitialized("learn");
      } else if (typeof resumeLearnView === "function") {
        resumeLearnView();
      }
      restoreViewScrollPosition("learn");
    };
    if (typeof renderLearnView === "function") {
      syncLearn();
    } else {
      ensureFeatureScript("js/12-learn-quiz.js").then((ok) => {
        if (
          ok &&
          document.getElementById("view-learn")?.classList.contains("active")
        ) {
          syncLearn();
        }
      });
    }
  } else if (viewId === "superadmin") {
    const syncSuperadmin = () => {
      if (!alreadyInit || dirty) {
        if (typeof renderSuperadminView === "function") renderSuperadminView();
        markViewInitialized("superadmin");
      } else if (typeof syncSuperadminActiveTabIfNeeded === "function") {
        syncSuperadminActiveTabIfNeeded();
      } else if (
        typeof saState !== "undefined" &&
        document
          .getElementById(`sa-panel-${saState.activeTab}`)
          ?.classList.contains("hidden") &&
        typeof switchSuperadminTab === "function"
      ) {
        switchSuperadminTab(saState.activeTab);
      }
      restoreViewScrollPosition("superadmin");
    };
    if (typeof renderSuperadminView === "function") {
      syncSuperadmin();
    } else {
      ensureFeatureScript("js/13-superadmin.js").then((ok) => {
        if (
          ok &&
          document
            .getElementById("view-superadmin")
            ?.classList.contains("active")
        ) {
          syncSuperadmin();
        }
      });
    }
  } else if (viewId === "settings") {
    if (typeof updateSettingsStatusUI === "function") updateSettingsStatusUI();
    if (!alreadyInit) {
      markViewInitialized("settings");
      ensureFeatureScript("js/14-ref-viewer.js").then((ok) => {
        if (ok && typeof updateReferenceFilesCacheUI === "function") {
          updateReferenceFilesCacheUI();
        }
      });
    }
    restoreViewScrollPosition("settings");
  } else if (viewId === "upload") {
    const runUploadInit = () => {
      if (!alreadyInit) {
        if (typeof ensureManualEntriesInitialized === "function") {
          ensureManualEntriesInitialized();
        }
        if (typeof syncUploadAdminUI === "function") syncUploadAdminUI();
        if (typeof updateManualSubmitCount === "function") {
          updateManualSubmitCount();
        }
        markViewInitialized("upload");
      } else if (dirty) {
        if (typeof syncUploadAdminUI === "function") syncUploadAdminUI();
        if (typeof updateManualSubmitCount === "function") {
          updateManualSubmitCount();
        }
        markViewInitialized("upload");
      }
      restoreViewScrollPosition("upload");
    };
    if (typeof ensureManualEntriesInitialized === "function") {
      runUploadInit();
    } else {
      ensureFeatureScript("js/08-records-upload.js").then((ok) => {
        if (
          ok &&
          document.getElementById("view-upload")?.classList.contains("active")
        ) {
          runUploadInit();
        }
      });
    }
  } else if (viewId === "help") {
    if (!alreadyInit) markViewInitialized("help");
    restoreViewScrollPosition("help");
  } else if (viewId === "profile") {
    if (!alreadyInit) markViewInitialized("profile");
    if (typeof loadMyProfileContributions === "function") {
      loadMyProfileContributions(false);
    }
    if (typeof renderUsagePlanUI === "function") {
      renderUsagePlanUI();
    }
    restoreViewScrollPosition("profile");
  }

  scheduleSyncPageResetButton();
  setTimeout(scheduleSyncPageResetButton, 220);
  closeSidebar();
}

function handleBottomNavSearchTap() {
  const searchView = document.getElementById("view-search");
  const isAlreadyOnSearch = Boolean(searchView?.classList.contains("active"));

  // 1st tap from any other tab -> navigate to Search without opening keyboard
  if (!isAlreadyOnSearch) {
    switchDashboardView("search");
    return;
  }

  // Already on Search (or 2nd tap of a double-tap) -> reveal search bar, open keyboard & select existing text
  closeSidebar();
  if (typeof closeAllDirectoryActionTrays === "function") {
    closeAllDirectoryActionTrays();
  }
  setSearchHeroCollapsed(false, true);

  const searchInput = document.getElementById("search-input");
  if (!searchInput) return;

  try {
    searchInput.focus({ preventScroll: true });
  } catch (_) {
    searchInput.focus();
  }

  if (searchInput.value.length > 0) {
    try {
      searchInput.select();
    } catch (_) {}
    if (typeof searchInput.setSelectionRange === "function") {
      try {
        searchInput.setSelectionRange(0, searchInput.value.length);
      } catch (_) {}
    }
  }

  if (navigator.vibrate) navigator.vibrate(15);
}

function handleBottomNavTabTap(viewId) {
  const btn = document.getElementById("bottom-nav-" + viewId);
  if (btn?.classList.contains("is-reset-spinning")) return;

  const isCurrentTab = getActiveResetViewId() === viewId;
  if (
    isCurrentTab &&
    RESET_TAB_VIEWS.has(viewId) &&
    btn?.classList.contains("is-reset-mode")
  ) {
    resetCurrentView();
    return;
  }

  switchDashboardView(viewId);
}
window.handleBottomNavTabTap = handleBottomNavTabTap;

function registerLazyAction(fnName, scriptPath, viewToMount = null) {
  if (typeof window[fnName] === "function") return;
  const stub = function (...args) {
    if (viewToMount) ensureViewMounted(viewToMount);
    return ensureFeatureScript(scriptPath).then((ok) => {
      if (
        ok &&
        typeof window[fnName] === "function" &&
        window[fnName] !== stub
      ) {
        return window[fnName].apply(this, args);
      }
    });
  };
  window[fnName] = stub;
}

// Register cross-module click/input entry points for lazy-loaded modules
[
  ["openDirectoryChipActions", "js/07-directory-staff.js"],
  ["openPoInfoModal", "js/07-directory-staff.js"],
  ["openOfficeActivityModal", "js/07-directory-staff.js"],
  ["goToDirectoryOffice", "js/07-directory-staff.js"],
  ["toggleRecordPriority", "js/07-directory-staff.js"],
  ["verifySingleRecord", "js/07-directory-staff.js"],
  ["showParentOfficeDetailsModal", "js/07-directory-staff.js"],
  ["showOfficeDetailsModal", "js/07-directory-staff.js"],
  ["viewHistory", "js/08-records-upload.js"],
  ["updateRecord", "js/08-records-upload.js"],
  ["deleteRecord", "js/08-records-upload.js"],
  ["handleSearchOfficeFilterInput", "js/08-records-upload.js"],
  ["handleDirectoryOfficeFilterInput", "js/08-records-upload.js"],
  ["handleBatchRefFileSelect", "js/08-records-upload.js"],
  ["openSharedRefLibraryModal", "js/08-records-upload.js"],
  ["toggleFavorite", "js/09-approvals-favs.js"],
  ["openApprovalsForUser", "js/09-approvals-favs.js", "approvals"],
  ["undoUploadBatch", "js/09-approvals-favs.js"],
  ["practiceOfficeFromDirectory", "js/12-learn-quiz.js", "learn"],
  ["openMnemonicRecallModal", "js/12-learn-quiz.js"],
  ["openSuperadminAlerts", "js/13-superadmin.js", "superadmin"],
].forEach(([fn, path, view]) => registerLazyAction(fn, path, view));

// Synchronous link helper shared by History (08) & Approvals (09) before 07 loads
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
  if (!target || isPlaceholder(label)) return innerHtml;

  return `<button type="button" class="history-dir-link ${extraClass}" onclick="event.stopPropagation(); goToDirectoryOffice('${escapeForOnclick(
    target
  )}')" title="Open ${escapeHTML(target)} in Directory">${innerHtml}</button>`;
}

// --- PWA ANDROID / BROWSER BACK BUTTON HANDLER ---
(function initPwaBackNavigation() {
  let isHandlingPopstate = false;
  let isRestoringFromPopstate = false;
  let rootGuardPushed = false;

  const DISMISSIBLE_MODAL_SELECTOR =
    ".modal-overlay.show:not(#maintenance-overlay)";

  function getActiveDashboardViewId() {
    return (
      document
        .querySelector(".view-section.active")
        ?.id?.replace(/^view-/, "") || "search"
    );
  }

  function isMaintenanceLocked() {
    return !!document
      .getElementById("maintenance-overlay")
      ?.classList.contains("show");
  }

  function isRootCleanState() {
    const hasOpenModal = !!document.querySelector(DISMISSIBLE_MODAL_SELECTOR);
    const hasOpenSidebar = !!document
      .getElementById("sidebar")
      ?.classList.contains("open");
    const hasOpenPopover = !!document
      .getElementById("directory-floating-bar")
      ?.classList.contains("open");
    const searchActive = !!document
      .getElementById("view-search")
      ?.classList.contains("active");

    return !hasOpenModal && !hasOpenSidebar && !hasOpenPopover && searchActive;
  }

  function pushNavStep(tag, viewId = null) {
    if (isHandlingPopstate || isRestoringFromPopstate) return;
    try {
      const resolvedView = viewId || getActiveDashboardViewId();
      if (
        tag.startsWith("view:") &&
        history.state?.dakmitraNav === tag &&
        history.state?.viewId === resolvedView
      ) {
        return;
      }
      history.pushState(
        { dakmitraNav: tag, viewId: resolvedView, ts: Date.now() },
        ""
      );
      rootGuardPushed = true;
    } catch (_) {}
  }

  window.pushPwaNavStep = pushNavStep;

  function ensureBaseHistoryState() {
    try {
      if (!history.state || !history.state.dakmitraBase) {
        history.replaceState({ dakmitraBase: true }, "");
      }
      if (!rootGuardPushed) {
        history.pushState({ dakmitraNav: "root", viewId: "search" }, "");
        rootGuardPushed = true;
      }
    } catch (_) {}
  }

  window.addEventListener("load", ensureBaseHistoryState);
  setTimeout(ensureBaseHistoryState, 0);

  const origToggleSidebar = window.toggleSidebar;
  if (typeof origToggleSidebar === "function") {
    window.toggleSidebar = function () {
      const wasOpen = document
        .getElementById("sidebar")
        ?.classList.contains("open");
      origToggleSidebar.apply(this, arguments);
      const isNowOpen = document
        .getElementById("sidebar")
        ?.classList.contains("open");
      if (!wasOpen && isNowOpen) {
        pushNavStep("sidebar");
      }
    };
  }

  const origSwitchView = window.switchDashboardView;
  if (typeof origSwitchView === "function") {
    window.switchDashboardView = function (viewId) {
      origSwitchView.apply(this, arguments);
      if (viewId) {
        pushNavStep("view:" + viewId, viewId);
      }
    };
  }

  const MODAL_CLOSE_HANDLERS = {
    "edit-record-modal-overlay": "closeEditRecordModal",
    "quick-add-modal-overlay": "closeQuickAddModal",
    "quick-delete-modal-overlay": "closeQuickDeleteModal",
    "quick-priority-modal-overlay": "closeQuickPriorityModal",
    "quick-verify-modal-overlay": "closeQuickVerifyModal",
    "duplicates-modal-overlay": "closeCrossOfficeDuplicatesModal",
    "past-batches-modal-overlay": "closePastBatchesModal",
    "batch-summary-modal-overlay": "closePastBatchSummary",
    "ref-viewer-modal-overlay": "closeRefViewerModal",
    "forgot-password-modal-overlay": "closeForgotPasswordModal",
    "change-password-modal-overlay": "closeChangePasswordModal",
    "batch-ref-modal-overlay": "closeBatchRefModal",
    "feedback-admin-modal-overlay": "closeFeedbackAdminModal",
    "po-info-modal-overlay": "closePoInfoModal",
    "office-details-modal-overlay": "closeOfficeDetailsModal",
    "history-modal-overlay": "closeHistoryModal",
    "user-profile-modal-overlay": "closeUserProfileModal",
    "contrib-guide-modal-overlay": "closeContribGuideModal",
    "level-crest-modal-overlay": "closeLevelCrestModal",
    "contrib-reward-modal-overlay": "closeContribRewardModal",
    "quota-plan-modal-overlay": "closeQuotaPlanModal",
    "office-activity-modal-overlay": "closeOfficeActivityModal",
    "mnemonic-recall-modal-overlay": "closeMnemonicRecallModal",
    "mnemonic-editor-modal-overlay": "closeMnemonicEditorModal",
    "sa-db-modal-overlay": "closeSuperadminDbModal",
    "sa-user-modal-overlay": "closeSuperadminUserModal",
    "sa-usage-detail-modal-overlay": "closeSuperadminUsageDetailModal",
    "crop-modal-overlay": "closeCropModal",
    "avatar-lightbox-overlay": "closeProfilePhotoModal",
    "confirm-modal-overlay": "closeConfirmModal",
    "changelog-modal-overlay": "closeChangelogModal",
    "support-modal-overlay": "closeSupportModal",
    "alert-modal-overlay": "closeAlertModal",
  };

  function getTopDismissibleModal() {
    const openModals = Array.from(
      document.querySelectorAll(DISMISSIBLE_MODAL_SELECTOR)
    ).sort(
      (a, b) =>
        (parseInt(getComputedStyle(a).zIndex, 10) || 0) -
        (parseInt(getComputedStyle(b).zIndex, 10) || 0)
    );
    return openModals.length > 0 ? openModals[openModals.length - 1] : null;
  }

  function isElLoading(id) {
    return Boolean(
      document.getElementById(id)?.classList.contains("is-loading")
    );
  }

  function isOfficeStaffEditorDirty() {
    const editActions = document.getElementById("office-modal-edit-actions");
    if (!editActions || editActions.classList.contains("hidden")) return false;
    const rec =
      typeof activeOfficeRecord !== "undefined" && activeOfficeRecord
        ? activeOfficeRecord
        : {};
    const oType =
      typeof activeOfficeType !== "undefined" ? activeOfficeType : "";
    const norm = (v) => String(v || "").trim();
    const valOf = (id) => norm(document.getElementById(id)?.value);

    if (oType === "BO") {
      return (
        valOf("crud-bpm-name") !== norm(rec.bpm_name) ||
        valOf("crud-bpm-contact") !== norm(rec.bpm_contact) ||
        valOf("crud-abpm-name") !== norm(rec.abpm_name) ||
        valOf("crud-abpm-contact") !== norm(rec.abpm_contact)
      );
    }

    if (
      oType === "SO" &&
      (valOf("crud-spm-name") !== norm(rec.spm_name) ||
        valOf("crud-spm-contact") !== norm(rec.spm_contact))
    ) {
      return true;
    }
    if (
      oType === "HO" &&
      (valOf("crud-pm-name") !== norm(rec.pm_name) ||
        valOf("crud-pm-contact") !== norm(rec.pm_contact))
    ) {
      return true;
    }

    const readRows = (rowSel, nameSel, contactSel) =>
      Array.from(document.querySelectorAll(rowSel))
        .map((r) => ({
          name: norm(r.querySelector(nameSel)?.value),
          contact: norm(r.querySelector(contactSel)?.value),
        }))
        .filter((x) => x.name || x.contact);

    const origPa =
      typeof parsePaList === "function"
        ? parsePaList(rec).map((p) => ({
            name: norm(p.name),
            contact: norm(p.contact),
          }))
        : [];
    const origMts =
      typeof parseMtsList === "function"
        ? parseMtsList(rec).map((m) => ({
            name: norm(m.name),
            contact: norm(m.contact),
          }))
        : [];

    const curPa = readRows(".pa-crud-row", ".crud-pa-name", ".crud-pa-contact");
    const curMts = readRows(
      ".mts-crud-row",
      ".crud-mts-name",
      ".crud-mts-contact"
    );

    return (
      JSON.stringify(curPa) !== JSON.stringify(origPa) ||
      JSON.stringify(curMts) !== JSON.stringify(origMts)
    );
  }

  function isSuperadminDbModalDirty() {
    if (
      typeof saState === "undefined" ||
      typeof getActiveDbTableMeta !== "function"
    ) {
      return false;
    }
    const tMeta = getActiveDbTableMeta();
    if (!tMeta || tMeta.readonly) return false;

    const isUpdate =
      saState.dbModalOp === "UPDATE" && Boolean(saState.dbModalRow);
    const fields = document.querySelectorAll(
      "#sa-db-modal-fields .sa-db-field"
    );

    for (const el of fields) {
      if (el.disabled) continue;
      const col = el.getAttribute("data-col");
      const type = el.getAttribute("data-type");
      const val = el.value;

      if (!isUpdate) {
        if (val.trim() !== "") return true;
        continue;
      }

      const origVal = saState.dbModalRow[col];
      if (type === "boolean") {
        const curBool = val === "" ? null : val === "true";
        const origBool =
          origVal === true ? true : origVal === false ? false : null;
        if (curBool !== origBool) return true;
      } else if (type === "jsonb") {
        const origStr =
          origVal === null || origVal === undefined
            ? ""
            : JSON.stringify(origVal, null, 2);
        if (val.trim() !== origStr.trim()) return true;
      } else if (String(type || "").endsWith("[]")) {
        const origArr =
          origVal === null || origVal === undefined
            ? ""
            : typeof formatPgArrayInputValue === "function"
            ? formatPgArrayInputValue(origVal)
            : String(origVal);
        if (val.trim() !== origArr.trim()) return true;
      } else {
        const origStr =
          origVal === null || origVal === undefined ? "" : String(origVal);
        if (val !== origStr) return true;
      }
    }
    return false;
  }

  // Returns null (safe to close), { busy: true }, or { title, message, confirmText }
  // Note: mnemonic-editor-modal-overlay handles its own busy/unsaved guard internally.
  const MODAL_DIRTY_CHECKS = {
    "edit-record-modal-overlay": () => {
      if (isElLoading("inline-edit-save-btn")) return { busy: true };
      if (typeof getInlineEditDirtyState === "function") {
        const { coreChanged, infoChanged } = getInlineEditDirtyState();
        if (coreChanged || infoChanged) {
          return {
            title: "Discard Record Edits?",
            message:
              "You have unsaved changes to this address. Close without saving?",
          };
        }
      }
      return null;
    },

    "po-info-modal-overlay": () => {
      if (
        (typeof poInfoBusy !== "undefined" && poInfoBusy) ||
        isElLoading("po-info-save-btn")
      ) {
        return { busy: true };
      }
      if (
        typeof activePoInfoRecordId === "undefined" ||
        !activePoInfoRecordId
      ) {
        return null;
      }
      const det =
        typeof getPostOfficeDetail === "function"
          ? getPostOfficeDetail(activePoInfoRecordId)
          : null;
      const origDesc = det?.description || "";
      const origUrl = det?.maps_url || "";
      const nextDesc = (
        document.getElementById("po-info-desc-input")?.value || ""
      )
        .trim()
        .replace(/\s+/g, " ");
      const rawMap = (
        document.getElementById("po-info-map-input")?.value || ""
      ).trim();
      const parsedMap =
        typeof normalizePoMapInput === "function"
          ? normalizePoMapInput(rawMap)
          : { ok: true, value: rawMap };
      const nextUrl = parsedMap.ok ? parsedMap.value : rawMap;

      if (nextDesc !== origDesc || nextUrl !== origUrl) {
        return {
          title: "Discard Address Info?",
          message: "Your unsaved description or Google Maps link will be lost.",
        };
      }
      return null;
    },

    "quick-add-modal-overlay": () => {
      if (isElLoading("quick-add-save-btn")) return { busy: true };
      const hasAddr = Boolean(
        document.getElementById("quick-add-addresses-input")?.value.trim()
      );
      const hasDesc = Boolean(
        document.getElementById("quick-add-batch-description")?.value.trim()
      );
      const hasRef =
        typeof getBatchRefFile === "function" &&
        Boolean(getBatchRefFile("quick-add"));
      if (hasAddr || hasDesc || hasRef) {
        return {
          title: "Discard Quick-Add Draft?",
          message:
            "Your entered addresses, note, or attached file will be cleared.",
        };
      }
      return null;
    },

    "quick-delete-modal-overlay": () => {
      if (isElLoading("quick-delete-submit-btn")) return { busy: true };
      if (
        typeof activeQuickDeleteSelectedIds !== "undefined" &&
        activeQuickDeleteSelectedIds.size > 0
      ) {
        const cnt = activeQuickDeleteSelectedIds.size;
        return {
          title: "Clear Delete Selection?",
          message: `You have ${cnt} ${
            cnt === 1 ? "address" : "addresses"
          } selected for deletion. Close and clear selection?`,
          confirmText: "Close & Clear",
        };
      }
      return null;
    },

    "quick-priority-modal-overlay": () => {
      if (isElLoading("quick-priority-save-btn")) return { busy: true };
      if (
        typeof getQuickPriorityDelta === "function" &&
        getQuickPriorityDelta().totalChanges > 0
      ) {
        const cnt = getQuickPriorityDelta().totalChanges;
        return {
          title: "Discard Priority Changes?",
          message: `You have ${cnt} unsaved priority ${
            cnt === 1 ? "change" : "changes"
          }. Close without saving?`,
        };
      }
      return null;
    },

    "quick-verify-modal-overlay": () => {
      if (isElLoading("quick-verify-save-btn")) return { busy: true };
      if (
        typeof getQuickVerifyDelta === "function" &&
        getQuickVerifyDelta().totalChanges > 0
      ) {
        const cnt = getQuickVerifyDelta().totalChanges;
        return {
          title: "Discard Verification Changes?",
          message: `You have ${cnt} unsaved verification ${
            cnt === 1 ? "change" : "changes"
          }. Close without saving?`,
        };
      }
      return null;
    },

    "office-details-modal-overlay": () => {
      if (isOfficeStaffEditorDirty()) {
        return {
          title: "Discard Staff Edits?",
          message:
            "You have unsaved office staff changes. Close without saving?",
        };
      }
      return null;
    },

    "batch-ref-modal-overlay": () => {
      if (isElLoading("bref-save-btn")) return { busy: true };
      if (
        typeof batchRefModalState === "undefined" ||
        batchRefModalState.mode !== "edit"
      ) {
        return null;
      }
      const curDesc = (
        document.getElementById("bref-desc-input")?.value || ""
      ).trim();
      const isMulti = (batchRefModalState.batchIds?.length || 0) > 1;
      const descDirty = isMulti
        ? curDesc.length > 0
        : curDesc !== (batchRefModalState.origDesc || "");
      if (batchRefModalState.refDirty || descDirty) {
        return {
          title: "Discard Batch Changes?",
          message:
            "Your unsaved batch note or reference file changes will be lost.",
        };
      }
      return null;
    },

    "feedback-admin-modal-overlay": () => {
      if (isElLoading("fb-admin-save-btn")) return { busy: true };
      if (
        typeof activeAdminFeedbackId === "undefined" ||
        !activeAdminFeedbackId ||
        typeof feedbackItemsById === "undefined"
      ) {
        return null;
      }
      const item = feedbackItemsById.get(String(activeAdminFeedbackId));
      if (!item) return null;
      const status =
        document.getElementById("fb-admin-status")?.value || "OPEN";
      const ver = (
        document.getElementById("fb-admin-version")?.value || ""
      ).trim();
      const resp = (
        document.getElementById("fb-admin-response")?.value || ""
      ).trim();
      if (
        status !== (item.status || "OPEN") ||
        ver !== String(item.resolved_in_version || "").trim() ||
        resp !== String(item.admin_response || "").trim()
      ) {
        return {
          title: "Discard Admin Update?",
          message:
            "Your unsaved status or official response will be discarded.",
        };
      }
      return null;
    },

    "forgot-password-modal-overlay": () => {
      if (isElLoading("fp-send-btn") || isElLoading("fp-save-btn")) {
        return { busy: true };
      }
      const onResetStep = !document
        .getElementById("fp-reset-step")
        ?.classList.contains("hidden");
      if (!onResetStep) return null;

      const hasInput = Boolean(
        document.getElementById("fp-otp-input")?.value.trim() ||
          document.getElementById("fp-new-password")?.value ||
          document.getElementById("fp-confirm-password")?.value
      );
      const hasSession = Boolean(
        (typeof fpOtpVerifiedEmail !== "undefined" && fpOtpVerifiedEmail) ||
          (typeof isPasswordRecoveryMode !== "undefined" &&
            isPasswordRecoveryMode)
      );
      if (hasInput || hasSession) {
        return {
          title: "Cancel Password Reset?",
          message:
            "Closing now will clear your verification progress and entered password.",
          confirmText: "Cancel Reset",
        };
      }
      return null;
    },

    "change-password-modal-overlay": () => {
      if (isElLoading("cp-save-btn")) return { busy: true };
      const hasPw = Boolean(
        document.getElementById("cp-current-password")?.value ||
          document.getElementById("cp-new-password")?.value ||
          document.getElementById("cp-confirm-password")?.value
      );
      if (hasPw) {
        return {
          title: "Discard Password Change?",
          message: "Your entered password fields will be cleared.",
        };
      }
      return null;
    },

    "sa-db-modal-overlay": () => {
      if (isElLoading("sa-db-save-btn")) return { busy: true };
      if (isSuperadminDbModalDirty()) {
        return {
          title: "Discard Row Edits?",
          message:
            "You have unsaved database field changes. Close without saving?",
        };
      }
      return null;
    },

    "sa-user-modal-overlay": () => {
      if (isElLoading("sa-user-modal-confirm")) return { busy: true };
      if (
        (document.getElementById("sa-user-modal-input")?.value || "").trim()
      ) {
        return {
          title: "Discard Input?",
          message: "Close this dialog and discard what you typed?",
        };
      }
      return null;
    },

    "duplicates-modal-overlay": () => {
      if (
        typeof dupModalState !== "undefined" &&
        dupModalState.selectedByKey?.size > 0
      ) {
        return {
          title: "Clear Selected Duplicates?",
          message:
            "You have duplicate entries selected for deletion. Close and clear selection?",
          confirmText: "Close & Clear",
        };
      }
      return null;
    },

    "past-batches-modal-overlay": () => {
      if (
        typeof pastBatchesState !== "undefined" &&
        pastBatchesState.selectedIds?.size > 0
      ) {
        const cnt = pastBatchesState.selectedIds.size;
        return {
          title: "Clear Batch Selection?",
          message: `You have ${cnt} ${
            cnt === 1 ? "batch" : "batches"
          } selected. Close and clear selection?`,
          confirmText: "Close & Clear",
        };
      }
      return null;
    },
  };

  function closeModalElement(modalEl, force = false) {
    if (!modalEl) return;

    if (!force) {
      const dirtyCheck = MODAL_DIRTY_CHECKS[modalEl.id];
      if (typeof dirtyCheck === "function") {
        const result = dirtyCheck(modalEl);
        if (result?.busy) {
          showToast("⏳ Please wait for the current action to finish.", "info");
          return;
        }
        if (result) {
          showCustomConfirm(
            result.title || "Discard Unsaved Changes?",
            result.message ||
              "You have unsaved changes. Are you sure you want to close?",
            result.confirmText || "Discard",
            () => closeModalElement(modalEl, true),
            { tone: "danger" }
          );
          return;
        }
      }
    }

    const fnName = MODAL_CLOSE_HANDLERS[modalEl.id];
    if (fnName && typeof window[fnName] === "function") {
      if (force && modalEl.id === "mnemonic-editor-modal-overlay") {
        window[fnName](true);
      } else {
        window[fnName]();
      }
    } else {
      modalEl.classList.remove("show");
    }
  }

  window.closeDakMitraModal = closeModalElement;

  // Universal click-outside-to-close (drag-release safe + capture phase to prevent duplicate inline handlers)
  let backdropDownEl = null;

  document.addEventListener(
    "pointerdown",
    (e) => {
      if (e.pointerType === "mouse" && e.button !== 0) {
        backdropDownEl = null;
        return;
      }
      backdropDownEl =
        e.target instanceof Element &&
        e.target.matches(DISMISSIBLE_MODAL_SELECTOR)
          ? e.target
          : null;
    },
    true
  );

  document.addEventListener(
    "pointercancel",
    () => {
      backdropDownEl = null;
    },
    true
  );

  document.addEventListener(
    "click",
    (e) => {
      const target = e.target;
      const matchedOverlay =
        target instanceof Element &&
        target === backdropDownEl &&
        target.matches(DISMISSIBLE_MODAL_SELECTOR)
          ? target
          : null;
      backdropDownEl = null;

      if (!matchedOverlay) return;
      if (matchedOverlay !== getTopDismissibleModal()) return;

      e.stopPropagation();
      e.preventDefault();
      closeModalElement(matchedOverlay);
    },
    true
  );

  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    const topModal = getTopDismissibleModal();
    if (!topModal) return;
    e.preventDefault();
    closeModalElement(topModal);
  });

  const openTrackedModals = new WeakSet();

  const modalObserver = new MutationObserver((mutations) => {
    const processed = new Set();
    for (const m of mutations) {
      if (m.type !== "attributes" || m.attributeName !== "class") continue;
      const modalEl = m.target;
      if (
        processed.has(modalEl) ||
        modalEl.id === "maintenance-overlay" ||
        !modalEl.classList?.contains("modal-overlay")
      ) {
        continue;
      }
      processed.add(modalEl);

      const isNowOpen = modalEl.classList.contains("show");
      if (!isNowOpen) {
        openTrackedModals.delete(modalEl);
        continue;
      }

      if (openTrackedModals.has(modalEl)) continue;
      openTrackedModals.add(modalEl);

      const cardEl = modalEl.querySelector(":scope > .modal-card");
      if (cardEl) {
        if (cardEl._sheetResetTimer) {
          clearTimeout(cardEl._sheetResetTimer);
          cardEl._sheetResetTimer = null;
        }
        if (cardEl.classList.contains("is-sheet-dragging")) {
          cardEl.classList.remove("is-sheet-dragging");
        }
        if (cardEl.style.transform) {
          cardEl.style.transform = "";
        }
      }
      if (modalEl.classList.contains("is-sheet-dragging")) {
        modalEl.classList.remove("is-sheet-dragging");
      }
      if (modalEl.style.backgroundColor) {
        modalEl.style.backgroundColor = "";
      }

      if (!isHandlingPopstate) {
        pushNavStep("modal:" + (modalEl.id || "dialog"));
      }
    }
  });

  document
    .querySelectorAll(".modal-overlay:not(#maintenance-overlay)")
    .forEach((modal) => {
      modalObserver.observe(modal, {
        attributes: true,
        attributeFilter: ["class"],
      });
    });

  window.addEventListener("popstate", (event) => {
    if (isMaintenanceLocked()) {
      try {
        history.pushState(
          { dakmitraNav: "maintenance", viewId: getActiveDashboardViewId() },
          ""
        );
      } catch (_) {}
      return;
    }

    isHandlingPopstate = true;
    let shouldSkipStaleStep = false;

    try {
      const topModal = getTopDismissibleModal();
      if (topModal) {
        closeModalElement(topModal);
        if (
          topModal.id !== "confirm-modal-overlay" &&
          topModal.classList.contains("show")
        ) {
          isHandlingPopstate = false;
          pushNavStep("modal:" + (topModal.id || "dialog"));
          const confirmEl = document.getElementById("confirm-modal-overlay");
          if (confirmEl?.classList.contains("show")) {
            pushNavStep("modal:confirm-modal-overlay");
          }
          isHandlingPopstate = true;
        }
        return;
      }

      const popover = document.getElementById("directory-floating-bar");
      if (popover && popover.classList.contains("open")) {
        if (typeof closeAllDirectoryActionTrays === "function") {
          closeAllDirectoryActionTrays();
        } else {
          popover.classList.remove("open");
        }
        return;
      }

      const sidebar = document.getElementById("sidebar");
      if (sidebar && sidebar.classList.contains("open")) {
        if (typeof closeSidebar === "function") {
          closeSidebar();
        } else {
          toggleSidebar();
        }
        return;
      }

      if (
        typeof handleLearnBackNavigation === "function" &&
        handleLearnBackNavigation()
      ) {
        return;
      }

      const targetView =
        event.state && typeof event.state.viewId === "string"
          ? event.state.viewId
          : "search";

      const currentViewId = getActiveDashboardViewId();

      if (
        currentViewId !== targetView &&
        typeof origSwitchView === "function"
      ) {
        isRestoringFromPopstate = true;
        try {
          origSwitchView.call(window, targetView);
        } finally {
          setTimeout(() => {
            isRestoringFromPopstate = false;
          }, 0);
        }
        return;
      }

      // Skip stale modal/sidebar history entries closed via Cancel/X
      if (
        event.state &&
        !event.state.dakmitraBase &&
        event.state.dakmitraNav &&
        event.state.dakmitraNav !== "root"
      ) {
        shouldSkipStaleStep = true;
        return;
      }

      if (isRootCleanState()) {
        showToast("Press Back again to exit DakMitra");
      }
    } finally {
      if (shouldSkipStaleStep) {
        isHandlingPopstate = false;
        history.back();
      } else {
        setTimeout(() => {
          isHandlingPopstate = false;
        }, 60);
      }
    }
  });
})();

// --- MOBILE FLOATING SHEET DRAG-DOWN-TO-CLOSE ---
(function initMobileSheetDragToClose() {
  const EXCLUDED_SHEET_IDS = new Set([
    "crop-modal-overlay",
    "avatar-lightbox-overlay",
    "ref-viewer-modal-overlay",
    "alert-modal-overlay",
    "maintenance-overlay",
  ]);

  let dragState = null;

  function isTopmostSheetOverlay(overlayEl) {
    const openModals = Array.from(
      document.querySelectorAll(".modal-overlay.show")
    );
    if (openModals.length === 0) return false;

    let top = openModals[0];
    let topZ = parseInt(getComputedStyle(top).zIndex, 10) || 0;
    for (let i = 1; i < openModals.length; i++) {
      const z = parseInt(getComputedStyle(openModals[i]).zIndex, 10) || 0;
      if (z >= topZ) {
        top = openModals[i];
        topZ = z;
      }
    }
    return top === overlayEl;
  }

  function findScrollableAncestorInCard(target, cardEl) {
    let el = target instanceof Element ? target : target?.parentElement;
    while (el) {
      const style = getComputedStyle(el);
      if (
        (style.overflowY === "auto" || style.overflowY === "scroll") &&
        el.scrollHeight > el.clientHeight + 2
      ) {
        return el;
      }
      if (el === cardEl) break;
      el = el.parentElement;
    }
    return null;
  }

  function onSheetTouchStart(e) {
    dragState = null;
    if (window.innerWidth > 600 || e.touches.length !== 1) return;
    if (!(e.target instanceof Element)) return;

    const cardEl = e.target.closest(".modal-overlay.show > .modal-card");
    if (!cardEl) return;
    const overlayEl = cardEl.parentElement;
    if (
      !overlayEl ||
      !overlayEl.classList.contains("modal-overlay") ||
      EXCLUDED_SHEET_IDS.has(overlayEl.id) ||
      !isTopmostSheetOverlay(overlayEl)
    ) {
      return;
    }

    if (
      e.target.closest(
        'input[type="range"], textarea, select, .autocomplete-dropdown.show'
      )
    ) {
      return;
    }

    const startX = e.touches[0].clientX;
    const startY = e.touches[0].clientY;
    const cardRect = cardEl.getBoundingClientRect();

    const inGrabZone =
      startY - cardRect.top <= 48 ||
      Boolean(
        e.target.closest(".dm-header, .edit-modal-header, .user-modal-banner")
      );

    if (!inGrabZone && e.target.closest("input")) return;

    const scrollable = inGrabZone
      ? null
      : findScrollableAncestorInCard(e.target, cardEl);
    if (scrollable && scrollable.scrollTop > 1) return;

    if (cardEl._sheetResetTimer) {
      clearTimeout(cardEl._sheetResetTimer);
      cardEl._sheetResetTimer = null;
      cardEl.style.transform = "";
      overlayEl.style.backgroundColor = "";
    }

    dragState = {
      overlayEl,
      cardEl,
      startX,
      startY,
      startTs: performance.now(),
      dy: 0,
      dragging: false,
      cancelled: false,
      scrollable,
    };
  }

  function onSheetTouchMove(e) {
    if (!dragState || dragState.cancelled) return;
    if (e.touches.length !== 1) {
      finishSheetDrag(true);
      return;
    }

    const dx = e.touches[0].clientX - dragState.startX;
    const dy = e.touches[0].clientY - dragState.startY;

    if (!dragState.dragging) {
      if (Math.hypot(dx, dy) < 8) return;

      if (
        dy <= 0 ||
        Math.abs(dx) > Math.abs(dy) * 1.15 ||
        (dragState.scrollable && dragState.scrollable.scrollTop > 1)
      ) {
        dragState.cancelled = true;
        return;
      }

      dragState.dragging = true;
      dragState.overlayEl.classList.add("is-sheet-dragging");
      dragState.cardEl.classList.add("is-sheet-dragging");
    }

    e.preventDefault();
    const clampedDy = Math.max(0, dy);
    dragState.dy = clampedDy;
    dragState.cardEl.style.transform = `translateY(${clampedDy}px)`;

    const progress = Math.min(1, clampedDy / 260);
    dragState.overlayEl.style.backgroundColor = `rgba(0, 0, 0, ${(
      0.6 -
      progress * 0.45
    ).toFixed(3)})`;
  }

  function finishSheetDrag(isCancelled = false) {
    if (!dragState) return;
    const st = dragState;
    dragState = null;

    if (!st.dragging) return;

    const suppressClick = (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
    };
    st.cardEl.addEventListener("click", suppressClick, {
      once: true,
      capture: true,
    });
    setTimeout(() => {
      st.cardEl.removeEventListener("click", suppressClick, { capture: true });
    }, 280);

    const elapsed = Math.max(1, performance.now() - st.startTs);
    const velocity = st.dy / elapsed;
    const cardH = st.cardEl.offsetHeight || 320;
    const shouldDismiss =
      !isCancelled &&
      (st.dy >= Math.min(115, cardH * 0.28) ||
        (st.dy >= 44 && velocity >= 0.42));

    st.overlayEl.classList.remove("is-sheet-dragging");
    st.cardEl.classList.remove("is-sheet-dragging");

    if (shouldDismiss) {
      if (
        document.activeElement &&
        st.cardEl.contains(document.activeElement) &&
        typeof document.activeElement.blur === "function"
      ) {
        document.activeElement.blur();
      }
      if (navigator.vibrate) navigator.vibrate(14);

      if (typeof window.closeDakMitraModal === "function") {
        window.closeDakMitraModal(st.overlayEl);
      } else {
        st.overlayEl.classList.remove("show");
      }

      if (!st.overlayEl.classList.contains("show")) {
        const exitY = Math.max(st.dy + 70, Math.round(cardH * 0.6));
        st.cardEl.style.transform = `translateY(${exitY}px)`;
        st.overlayEl.style.backgroundColor = "";
        st.cardEl._sheetResetTimer = setTimeout(() => {
          st.cardEl._sheetResetTimer = null;
          if (!st.overlayEl.classList.contains("show")) {
            st.cardEl.style.transform = "";
          }
        }, 340);
      } else {
        st.cardEl.style.transform = "";
        st.overlayEl.style.backgroundColor = "";
      }
    } else {
      st.cardEl.style.transform = "";
      st.overlayEl.style.backgroundColor = "";
    }
  }

  const onSheetTouchEnd = () => finishSheetDrag(false);
  const onSheetTouchCancel = () => finishSheetDrag(true);
  let sheetListenersAttached = false;

  function hasActiveSheetModal() {
    const openModals = document.querySelectorAll(".modal-overlay.show");
    for (let i = 0; i < openModals.length; i++) {
      if (!EXCLUDED_SHEET_IDS.has(openModals[i].id)) return true;
    }
    return false;
  }

  function syncSheetDragListeners() {
    const active = hasActiveSheetModal();
    if (active && !sheetListenersAttached) {
      document.addEventListener("touchstart", onSheetTouchStart, {
        passive: true,
      });
      document.addEventListener("touchmove", onSheetTouchMove, {
        passive: false,
      });
      document.addEventListener("touchend", onSheetTouchEnd, { passive: true });
      document.addEventListener("touchcancel", onSheetTouchCancel, {
        passive: true,
      });
      sheetListenersAttached = true;
    } else if (!active && sheetListenersAttached) {
      finishSheetDrag(true);
      document.removeEventListener("touchstart", onSheetTouchStart);
      document.removeEventListener("touchmove", onSheetTouchMove);
      document.removeEventListener("touchend", onSheetTouchEnd);
      document.removeEventListener("touchcancel", onSheetTouchCancel);
      sheetListenersAttached = false;
    }
  }

  const sheetObserver = new MutationObserver(syncSheetDragListeners);
  document.querySelectorAll(".modal-overlay").forEach((el) => {
    if (!EXCLUDED_SHEET_IDS.has(el.id)) {
      sheetObserver.observe(el, {
        attributes: true,
        attributeFilter: ["class"],
      });
    }
  });
  syncSheetDragListeners();
})();

// --- APP-WIDE SMART KEYBOARD MANAGER ---
(function initGlobalKeyboardHandler() {
  const root = document.documentElement;
  const vv = window.visualViewport;
  let baselineHeight = Math.max(window.innerHeight, vv ? vv.height : 0);
  let lastWidth = vv ? vv.width : window.innerWidth;
  let blurTimer = null;
  let baselineTimer = null;
  let kbPendingTimer = null;
  let syncRafId = null;
  let dropdownRafId = null;
  let lastPointerWasTouch = false;

  document.addEventListener(
    "pointerdown",
    (e) => {
      lastPointerWasTouch = e.pointerType === "touch";
    },
    { capture: true, passive: true }
  );

  function shouldPreHideDock() {
    return (
      lastPointerWasTouch ||
      Boolean(window.matchMedia?.("(pointer: coarse)").matches)
    );
  }

  function clearKeyboardPending() {
    clearTimeout(kbPendingTimer);
    kbPendingTimer = null;
    document.body.classList.remove("keyboard-pending");
  }

  function armKeyboardPending() {
    if (!shouldPreHideDock()) return;
    if (document.body.classList.contains("keyboard-open")) return;
    document.body.classList.add("keyboard-pending");
    clearTimeout(kbPendingTimer);
    kbPendingTimer = setTimeout(clearKeyboardPending, 650);
  }

  function isEditableElement(el) {
    if (!el) return false;
    if (el.isContentEditable) return true;
    const tag = el.tagName;
    if (tag === "TEXTAREA") return !el.readOnly && !el.disabled;
    if (tag === "INPUT") {
      const nonText = [
        "checkbox",
        "radio",
        "file",
        "range",
        "button",
        "submit",
        "reset",
        "color",
        "hidden",
      ];
      return (
        !nonText.includes((el.type || "text").toLowerCase()) &&
        !el.readOnly &&
        !el.disabled
      );
    }
    return false;
  }

  function syncOpenDropdownMaxHeight() {
    const dropdown = document.querySelector(".autocomplete-dropdown.show");
    if (!dropdown) return;

    const wrapper = dropdown.closest(".autocomplete-wrapper");
    if (!wrapper) return;

    const vvTop = vv ? vv.offsetTop : 0;
    const vvHeight = vv ? vv.height : window.innerHeight;
    const isKeyboardOpen = document.body.classList.contains("keyboard-open");
    const isMobile = window.innerWidth <= 600;
    const isUpward =
      isMobile && Boolean(dropdown.closest("#edit-record-modal-overlay"));

    const wrapRect = wrapper.getBoundingClientRect();
    let available = 240;

    if (isUpward) {
      available = wrapRect.top - (vvTop + 16) - 10;
    } else {
      const bottomLimit = isKeyboardOpen
        ? vvTop + vvHeight - 10
        : isMobile
        ? vvTop + vvHeight - 92
        : vvTop + vvHeight - 24;
      available = bottomLimit - (wrapRect.bottom + 8);
    }

    const maxCap = isKeyboardOpen ? 420 : isMobile ? 300 : 280;
    const clamped = Math.max(140, Math.min(maxCap, Math.floor(available)));
    dropdown.style.setProperty("--dm-ac-max-h", `${clamped}px`);
  }

  function scheduleDropdownHeightSync() {
    if (dropdownRafId !== null) return;
    dropdownRafId = requestAnimationFrame(() => {
      dropdownRafId = null;
      syncOpenDropdownMaxHeight();
    });
  }

  window.syncOpenDropdownMaxHeight = scheduleDropdownHeightSync;

  function ensureFocusedInputVisible(el) {
    if (!isEditableElement(el)) return;
    if (el.closest(".learn-office-panel:not(.hidden)")) {
      window.positionLearnOfficePanel?.();
      return;
    }
    if (!document.body.classList.contains("keyboard-open")) return;

    const vvTop = vv ? vv.offsetTop : 0;
    const vvHeight = vv ? vv.height : window.innerHeight;
    const rect = el.getBoundingClientRect();

    const insideModal = el.closest(".modal-overlay.show");
    const scrollParent =
      el.closest(
        ".search-hero-collapse-inner, .batch-ref-modal-scroll, .feedback-submit-panel, .staff-detail-list, .results-container-scroll, #auth-view, #view-upload, #view-profile, #view-settings, #view-learn"
      ) ||
      insideModal ||
      null;

    if (scrollParent) {
      const parentRect = scrollParent.getBoundingClientRect();
      const safeTop = Math.max(
        insideModal ? vvTop + 14 : vvTop + 72,
        parentRect.top + 8
      );
      const safeBottom = Math.min(vvTop + vvHeight - 12, parentRect.bottom - 8);

      const fieldGroup = el.closest(".input-group");
      const anchorTop = fieldGroup
        ? Math.max(rect.top - 36, fieldGroup.getBoundingClientRect().top)
        : rect.top;

      const activeDropdown = el
        .closest(".autocomplete-wrapper")
        ?.querySelector(".autocomplete-dropdown.show");
      const activeOfficePanel = el.closest(".learn-office-panel:not(.hidden)");
      const dropdownReserve =
        activeDropdown || activeOfficePanel
          ? Math.min(
              activeOfficePanel ? 165 : 200,
              Math.max(0, safeBottom - safeTop - rect.height - 28)
            )
          : 0;

      if (anchorTop >= safeTop && rect.bottom + dropdownReserve <= safeBottom) {
        if (activeDropdown) scheduleDropdownHeightSync();
        return;
      }

      const targetTop =
        anchorTop - parentRect.top + scrollParent.scrollTop - 10;
      scrollParent.scrollTo({
        top: Math.max(0, targetTop),
        behavior: "smooth",
      });
      if (activeDropdown) {
        scheduleDropdownHeightSync();
        setTimeout(scheduleDropdownHeightSync, 260);
      }
    } else {
      const safeTop = vvTop + 76;
      const safeBottom = vvTop + vvHeight - 72;
      if (rect.top >= safeTop && rect.bottom <= safeBottom) return;

      const desiredTop = vvTop + Math.min(110, vvHeight * 0.25);
      window.scrollBy({
        top: rect.top - desiredTop,
        behavior: "smooth",
      });
    }
  }

  function syncKeyboardState() {
    const vvHeight = vv ? vv.height : window.innerHeight;
    const vvWidth = vv ? vv.width : window.innerWidth;
    const vvTop = vv ? vv.offsetTop : 0;

    if (Math.abs(vvWidth - lastWidth) > 50) {
      lastWidth = vvWidth;
      baselineHeight = Math.max(window.innerHeight, vvHeight);
    }

    const activeEl = document.activeElement;
    const activeIsEditable = isEditableElement(activeEl);
    const hasOpenDropdown = Boolean(
      document.querySelector(
        ".autocomplete-dropdown.show, .learn-office-panel:not(.hidden)"
      )
    );
    const hasOpenModal = Boolean(document.querySelector(".modal-overlay.show"));

    if (vvHeight >= baselineHeight) {
      clearTimeout(baselineTimer);
      baselineHeight = Math.max(window.innerHeight, vvHeight);
    } else if (!activeIsEditable && !hasOpenDropdown) {
      // Recalibrate after vertical split-screen resize once keyboard & dropdowns settle
      clearTimeout(baselineTimer);
      baselineTimer = setTimeout(() => {
        if (
          !isEditableElement(document.activeElement) &&
          !document.querySelector(
            ".autocomplete-dropdown.show, .learn-office-panel:not(.hidden)"
          )
        ) {
          const settledH = vv ? vv.height : window.innerHeight;
          baselineHeight = Math.max(window.innerHeight, settledH);
          syncKeyboardState();
        }
      }, 650);
    } else {
      clearTimeout(baselineTimer);
    }

    const kbHeight = Math.max(0, Math.round(baselineHeight - vvHeight));
    const fixedOffset = Math.max(
      0,
      Math.round(window.innerHeight - vvHeight - vvTop)
    );
    const wasKeyboardOpen = document.body.classList.contains("keyboard-open");
    const kbThreshold = wasKeyboardOpen ? 40 : 80;
    const isKeyboardOpen =
      kbHeight > kbThreshold &&
      (activeIsEditable || hasOpenDropdown || hasOpenModal);

    root.style.setProperty("--vvh", `${Math.round(vvHeight)}px`);
    root.style.setProperty("--vv-top", `${Math.round(vvTop)}px`);
    root.style.setProperty("--kb-height", `${isKeyboardOpen ? kbHeight : 0}px`);
    root.style.setProperty(
      "--kb-fixed-offset",
      `${isKeyboardOpen ? fixedOffset : 0}px`
    );

    document.body.classList.toggle("keyboard-open", isKeyboardOpen);
    if (isKeyboardOpen || (wasKeyboardOpen && !isKeyboardOpen)) {
      clearKeyboardPending();
    }

    // Prevent Chrome from shifting the locked outer viewport above the keyboard
    if (window.scrollY > 0) {
      window.scrollTo(0, 0);
    }

    if (isKeyboardOpen) {
      window.positionLearnOfficePanel?.();
      requestAnimationFrame(() => {
        ensureFocusedInputVisible(activeEl);
        syncOpenDropdownMaxHeight();
      });
    } else if (hasOpenDropdown) {
      window.positionLearnOfficePanel?.();
      scheduleDropdownHeightSync();
    }
  }

  function syncKeyboardImmediate() {
    if (syncRafId !== null) {
      cancelAnimationFrame(syncRafId);
      syncRafId = null;
    }
    syncKeyboardState();
  }

  function scheduleKeyboardSync() {
    if (syncRafId !== null) return;
    syncRafId = requestAnimationFrame(() => {
      syncRafId = null;
      syncKeyboardState();
    });
  }

  if (vv) {
    vv.addEventListener("resize", syncKeyboardImmediate);
    vv.addEventListener("scroll", scheduleKeyboardSync);
  }
  window.addEventListener("resize", scheduleKeyboardSync);
  syncKeyboardState();

  document.addEventListener("focusin", (e) => {
    clearTimeout(blurTimer);
    if (!isEditableElement(e.target)) {
      scheduleDropdownHeightSync();
      return;
    }
    armKeyboardPending();
    syncKeyboardState();
    setTimeout(() => {
      syncKeyboardState();
      ensureFocusedInputVisible(e.target);
    }, 180);
    setTimeout(() => {
      syncKeyboardState();
      ensureFocusedInputVisible(e.target);
    }, 360);
  });

  document.addEventListener("click", (e) => {
    if (
      e.target instanceof Element &&
      e.target === document.activeElement &&
      isEditableElement(e.target)
    ) {
      armKeyboardPending();
    }
  });

  document.addEventListener("focusout", () => {
    clearTimeout(blurTimer);
    blurTimer = setTimeout(() => {
      if (!isEditableElement(document.activeElement)) {
        clearKeyboardPending();
      }
      syncKeyboardState();
    }, 160);
  });

  const openDropdownsLive = document.getElementsByClassName(
    "autocomplete-dropdown show"
  );

  document.addEventListener(
    "scroll",
    (e) => {
      if (openDropdownsLive.length === 0) return;
      if (
        e.target instanceof Element &&
        e.target.classList.contains("autocomplete-dropdown")
      ) {
        return;
      }
      scheduleDropdownHeightSync();
    },
    { capture: true, passive: true }
  );

  document.addEventListener("click", (e) => {
    if (
      e.target instanceof Element &&
      e.target.closest(".autocomplete-wrapper")
    ) {
      scheduleDropdownHeightSync();
    }
  });

  document.addEventListener("transitionend", (e) => {
    if (
      e.propertyName === "grid-template-rows" &&
      document.querySelector(".autocomplete-dropdown.show")
    ) {
      scheduleDropdownHeightSync();
    }
  });
})();

// --- GLOBAL ACTIVE-WINDOW SCROLL LOCK (ALL MODALS & SIDEBAR) ---
(function initGlobalOverlayScrollLock() {
  let touchStartX = 0;
  let touchStartY = 0;

  function getTopActiveOverlay() {
    const active = Array.from(
      document.querySelectorAll(".modal-overlay.show, .sidebar.open")
    );
    if (active.length === 0) return null;

    return active.sort((a, b) => {
      const za = parseInt(getComputedStyle(a).zIndex, 10) || 0;
      const zb = parseInt(getComputedStyle(b).zIndex, 10) || 0;
      return za - zb;
    })[active.length - 1];
  }

  let lockListenersAttached = false;

  function findScrollableAncestor(target, boundaryEl) {
    let el = target instanceof Element ? target : target?.parentElement;
    while (el) {
      const style = getComputedStyle(el);
      const canScrollY =
        (style.overflowY === "auto" || style.overflowY === "scroll") &&
        el.scrollHeight > el.clientHeight + 1;

      if (canScrollY) return el;
      if (el === boundaryEl) break;
      el = el.parentElement;
    }
    return null;
  }

  function findHorizontalScrollableAncestor(target, boundaryEl) {
    let el = target instanceof Element ? target : target?.parentElement;
    while (el) {
      const style = getComputedStyle(el);
      const canScrollX =
        (style.overflowX === "auto" || style.overflowX === "scroll") &&
        el.scrollWidth > el.clientWidth + 1;

      if (canScrollX) return el;
      if (el === boundaryEl) break;
      el = el.parentElement;
    }
    return null;
  }

  function onLockTouchStart(e) {
    if (e.touches.length === 1) {
      touchStartX = e.touches[0].clientX;
      touchStartY = e.touches[0].clientY;
    }
  }

  function onLockTouchMove(e) {
    const activeOverlay = getTopActiveOverlay();
    if (!activeOverlay) return;

    if (e.target.closest("#crop-stage, #lightbox-stage")) return;
    if (e.target.tagName === "INPUT" && e.target.type === "range") return;

    if (!activeOverlay.contains(e.target)) {
      e.preventDefault();
      return;
    }

    if (!e.touches || e.touches.length === 0) return;
    const deltaX = e.touches[0].clientX - touchStartX;
    const deltaY = e.touches[0].clientY - touchStartY;

    if (
      Math.abs(deltaX) > Math.abs(deltaY) &&
      (activeOverlay.id === "sidebar" ||
        findHorizontalScrollableAncestor(e.target, activeOverlay))
    ) {
      return;
    }

    if (Math.abs(deltaY) < 8) return;

    const scrollable = findScrollableAncestor(e.target, activeOverlay);
    if (!scrollable) {
      e.preventDefault();
      return;
    }

    const atTop = scrollable.scrollTop <= 0 && deltaY > 0;
    const atBottom =
      scrollable.scrollTop + scrollable.clientHeight >=
        scrollable.scrollHeight - 1 && deltaY < 0;

    if (atTop || atBottom) {
      e.preventDefault();
    }
  }

  function onLockWheel(e) {
    const activeOverlay = getTopActiveOverlay();
    if (!activeOverlay) return;

    if (!activeOverlay.contains(e.target)) {
      e.preventDefault();
      return;
    }

    if (
      Math.abs(e.deltaX) > Math.abs(e.deltaY) &&
      findHorizontalScrollableAncestor(e.target, activeOverlay)
    ) {
      return;
    }

    const scrollable = findScrollableAncestor(e.target, activeOverlay);
    if (!scrollable) {
      e.preventDefault();
      return;
    }

    const atTop = scrollable.scrollTop <= 0 && e.deltaY < 0;
    const atBottom =
      scrollable.scrollTop + scrollable.clientHeight >=
        scrollable.scrollHeight - 1 && e.deltaY > 0;

    if (atTop || atBottom) {
      e.preventDefault();
    }
  }

  function syncScrollLock() {
    const hasActiveOverlay = !!getTopActiveOverlay();
    document.documentElement.classList.toggle(
      "dm-scroll-locked",
      hasActiveOverlay
    );
    document.body.classList.toggle("dm-scroll-locked", hasActiveOverlay);

    if (hasActiveOverlay && !lockListenersAttached) {
      document.addEventListener("touchstart", onLockTouchStart, {
        passive: true,
      });
      document.addEventListener("touchmove", onLockTouchMove, {
        passive: false,
      });
      document.addEventListener("wheel", onLockWheel, { passive: false });
      lockListenersAttached = true;
    } else if (!hasActiveOverlay && lockListenersAttached) {
      document.removeEventListener("touchstart", onLockTouchStart);
      document.removeEventListener("touchmove", onLockTouchMove);
      document.removeEventListener("wheel", onLockWheel);
      lockListenersAttached = false;
    }
  }

  const observer = new MutationObserver(syncScrollLock);
  document
    .querySelectorAll(".modal-overlay, .sidebar, .sidebar-overlay")
    .forEach((el) => {
      observer.observe(el, {
        attributes: true,
        attributeFilter: ["class"],
      });
    });
  syncScrollLock();
})();

// --- GLOBAL ZOOM LOCK (Allow Pinch-Zoom ONLY Inside Document / Photo Viewers) ---
// Touch pinch-zoom is handled on the GPU compositor via touch-action: pan-x pan-y
// and viewport maximum-scale=1.0, user-scalable=no (avoids blocking document touchmove).
(function initGlobalZoomGuard() {
  // Block WebKit/Safari native pinch gesture events across the app shell
  ["gesturestart", "gesturechange", "gestureend"].forEach((evtName) => {
    document.addEventListener(
      evtName,
      (e) => {
        e.preventDefault();
      },
      { passive: false }
    );
  });

  // Block accidental trackpad pinch / Ctrl+wheel zoom outside custom zoom stages
  document.addEventListener(
    "wheel",
    (e) => {
      if (!e.ctrlKey) return;
      if (e.target instanceof Element && e.target.closest("#crop-stage")) {
        return;
      }
      e.preventDefault();
    },
    { passive: false }
  );
})();

// --- ULTRA-SMOOTH COLLAPSIBLE HERO CONTROLLER (All Scrollable Views) ---
const collapsibleHeroRegistry = [];

function getActiveHeroController() {
  const activeView = document.querySelector(".view-section.active");
  if (!activeView) return null;
  return (
    collapsibleHeroRegistry.find(
      (ctrl) => ctrl.wrapEl && activeView.contains(ctrl.wrapEl)
    ) || null
  );
}

(function initHeroRevealShortcuts() {
  const isOverlayOpen = () =>
    Boolean(
      document.querySelector(".modal-overlay.show") ||
        document.getElementById("sidebar")?.classList.contains("open")
    );

  // 1. Tap "DakMitra" title in sticky app bar -> unhide collapsed hero (or scroll to top)
  const appBarTitle = document.querySelector(".app-bar h1");
  if (appBarTitle) {
    appBarTitle.title = "Tap to show search / header";
    appBarTitle.addEventListener("click", () => {
      if (isOverlayOpen()) return;
      const ctrl = getActiveHeroController();
      if (!ctrl) return;
      if (ctrl.isCollapsed()) {
        ctrl.setCollapsed(false);
        if (navigator.vibrate) navigator.vibrate(15);
      } else {
        ctrl.scrollActiveToTop();
      }
    });
  }

  // 2. Pull down on sticky .app-bar or pinned toolbar/filter bar -> unhide collapsed hero
  let startX = 0;
  let startY = 0;
  let trackingPull = false;

  document.addEventListener(
    "touchstart",
    (e) => {
      trackingPull = false;
      if (e.touches.length !== 1 || isOverlayOpen()) return;
      const target = e.target;
      if (!(target instanceof Element)) return;
      if (target.closest("#top-profile-btn")) return;

      const inPullZone = Boolean(
        target.closest(
          ".app-bar, .results-toolbar, .dir-filter-bar, .upload-pinned-tabs, .learn-top-controls"
        )
      );
      if (!inPullZone) return;

      const ctrl = getActiveHeroController();
      if (!ctrl || !ctrl.isCollapsed()) return;

      startX = e.touches[0].clientX;
      startY = e.touches[0].clientY;
      trackingPull = true;
    },
    { passive: true }
  );

  document.addEventListener(
    "touchmove",
    (e) => {
      if (!trackingPull || e.touches.length !== 1) return;
      const dx = e.touches[0].clientX - startX;
      const dy = e.touches[0].clientY - startY;

      if (dy >= 34 && dy > Math.abs(dx) * 1.6) {
        trackingPull = false;
        const ctrl = getActiveHeroController();
        if (ctrl && ctrl.isCollapsed()) {
          ctrl.setCollapsed(false);
          if (navigator.vibrate) navigator.vibrate(15);
        }
      } else if (Math.abs(dx) > 28 && Math.abs(dx) > Math.abs(dy)) {
        trackingPull = false;
      }
    },
    { passive: true }
  );

  const endPull = () => {
    trackingPull = false;
  };
  document.addEventListener("touchend", endPull, { passive: true });
  document.addEventListener("touchcancel", endPull, { passive: true });
})();

function createCollapsibleHero(
  scrollElIds,
  wrapElId,
  onCollapse = null,
  options = {}
) {
  const ids = Array.isArray(scrollElIds) ? scrollElIds : [scrollElIds];
  const scrollEls = ids
    .map((id) => document.getElementById(id))
    .filter(Boolean);
  const wrapEl = document.getElementById(wrapElId);

  const collapseOnScroll = options.collapseOnScroll ?? true;
  const revealOnTopPull = options.revealOnTopPull ?? true;
  const collapseAccum = options.collapseAccum ?? 240;
  const minScrollTop = options.minScrollTop ?? 180;
  const topZoneHeight = options.topZoneHeight ?? 64;

  let isCollapsed = false;
  let isManualCollapse = false;
  let isTransitioning = false;
  let transitionTimer = null;
  let scrollAccum = 0;
  let activeScrollEl = scrollEls[0] || null;
  const lastScrollMap = new WeakMap();
  scrollEls.forEach((el) => lastScrollMap.set(el, 0));

  // Auto-inject slim tap/pull-down handle directly after each collapsible hero
  let handleBtn = null;
  if (wrapEl) {
    if (wrapEl.nextElementSibling?.classList.contains("hero-expand-handle")) {
      handleBtn = wrapEl.nextElementSibling;
    } else {
      handleBtn = document.createElement("button");
      handleBtn.type = "button";
      handleBtn.className = "hero-expand-handle";
      handleBtn.title = "Tap or swipe down to show header";
      handleBtn.setAttribute("aria-label", "Show header and search");
      handleBtn.setAttribute("aria-hidden", "true");
      handleBtn.tabIndex = -1;
      handleBtn.innerHTML =
        '<span class="hero-expand-handle-bar" aria-hidden="true"></span>';
      wrapEl.insertAdjacentElement("afterend", handleBtn);
    }
  }

  function syncHandleState(visible) {
    if (!handleBtn) return;
    handleBtn.classList.toggle("is-visible", Boolean(visible));
    handleBtn.setAttribute("aria-hidden", visible ? "false" : "true");
    handleBtn.tabIndex = visible ? 0 : -1;
  }

  function resetTracking() {
    scrollAccum = 0;
  }

  function syncAllScrollTops() {
    scrollEls.forEach((el) => {
      lastScrollMap.set(el, Math.max(0, el.scrollTop));
    });
  }

  function finishTransition() {
    clearTimeout(transitionTimer);
    if (wrapEl) wrapEl.classList.remove("is-animating", "is-flick");
    isTransitioning = false;
    resetTracking();

    if (activeScrollEl && activeScrollEl.offsetParent !== null) {
      lastScrollMap.set(activeScrollEl, Math.max(0, activeScrollEl.scrollTop));
      const remainingScroll =
        activeScrollEl.scrollHeight - activeScrollEl.clientHeight;
      if (isCollapsed && !isManualCollapse && remainingScroll <= 20) {
        setCollapsed(false);
      }
    }
  }

  function setCollapsed(shouldCollapse, instant = false, opts = {}) {
    if (!wrapEl) return;

    const isManual = Boolean(opts?.manual);
    const useFastAnim = Boolean(opts?.fast || isManual);

    if (isCollapsed === shouldCollapse) {
      if (shouldCollapse && isManual) isManualCollapse = true;
      if (instant) {
        resetTracking();
        syncAllScrollTops();
      }
      return;
    }

    isCollapsed = shouldCollapse;
    isManualCollapse = shouldCollapse ? isManual : false;
    clearTimeout(transitionTimer);
    resetTracking();
    syncHandleState(shouldCollapse);

    if (instant) {
      wrapEl.classList.remove("is-animating", "is-flick");
      wrapEl.classList.toggle("collapsed", shouldCollapse);
      isTransitioning = false;
      syncAllScrollTops();
      updateAppBarHeader();
      return;
    }

    isTransitioning = true;
    wrapEl.classList.add("is-animating");
    wrapEl.classList.toggle("is-flick", useFastAnim);

    if (shouldCollapse) {
      if (typeof onCollapse === "function") onCollapse();
      wrapEl.classList.add("collapsed");
    } else {
      wrapEl.classList.remove("collapsed");
    }

    updateAppBarHeader();
    transitionTimer = setTimeout(finishTransition, useFastAnim ? 520 : 620);
  }

  if (wrapEl) {
    wrapEl.addEventListener("transitionend", (e) => {
      if (e.target === wrapEl && e.propertyName === "grid-template-rows") {
        finishTransition();
      }
    });

    // Flick / swipe up directly on the hero to hide it immediately
    let flickStartX = 0;
    let flickStartY = 0;
    let flickStartTs = 0;
    let flickTracking = false;
    let flickTriggered = false;

    const shouldIgnoreFlickTarget = (target) => {
      if (!(target instanceof Element)) return true;
      if (wrapEl.querySelector(".advanced-filters-panel:not(.hidden)")) {
        return true;
      }
      if (
        target.closest(
          ".autocomplete-dropdown.show, .advanced-filters-panel, textarea, select, input[type='range']"
        )
      ) {
        return true;
      }
      let el = target;
      while (el && el !== wrapEl) {
        const st = getComputedStyle(el);
        if (
          (st.overflowY === "auto" || st.overflowY === "scroll") &&
          el.scrollHeight > el.clientHeight + 2
        ) {
          return true;
        }
        el = el.parentElement;
      }
      return false;
    };

    const triggerHeroFlickCollapse = () => {
      if (flickTriggered || isCollapsed || isTransitioning) return;
      flickTriggered = true;
      flickTracking = false;

      if (
        document.activeElement &&
        wrapEl.contains(document.activeElement) &&
        typeof document.activeElement.blur === "function"
      ) {
        document.activeElement.blur();
      }

      const suppressClick = (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
      };
      wrapEl.addEventListener("click", suppressClick, {
        once: true,
        capture: true,
      });
      setTimeout(() => {
        wrapEl.removeEventListener("click", suppressClick, { capture: true });
      }, 320);

      setCollapsed(true, false, { manual: true });
      if (navigator.vibrate) navigator.vibrate(14);
    };

    wrapEl.addEventListener(
      "touchstart",
      (e) => {
        flickTracking = false;
        flickTriggered = false;
        if (isCollapsed || isTransitioning || e.touches.length !== 1) return;
        if (shouldIgnoreFlickTarget(e.target)) return;
        flickStartX = e.touches[0].clientX;
        flickStartY = e.touches[0].clientY;
        flickStartTs = performance.now();
        flickTracking = true;
      },
      { passive: true }
    );

    wrapEl.addEventListener(
      "touchmove",
      (e) => {
        if (!flickTracking || e.touches.length !== 1) return;
        const dx = e.touches[0].clientX - flickStartX;
        const dy = e.touches[0].clientY - flickStartY;

        if (Math.abs(dx) > 18 && Math.abs(dx) > Math.abs(dy)) {
          flickTracking = false;
          return;
        }

        const elapsed = Math.max(1, performance.now() - flickStartTs);
        const upDist = -dy;
        const upVelocity = upDist / elapsed;

        if (
          upDist > Math.abs(dx) * 1.35 &&
          (upDist >= 36 || (upDist >= 20 && upVelocity >= 0.42))
        ) {
          triggerHeroFlickCollapse();
        }
      },
      { passive: true }
    );

    wrapEl.addEventListener(
      "touchend",
      (e) => {
        if (flickTracking && !flickTriggered && e.changedTouches.length > 0) {
          const dx = e.changedTouches[0].clientX - flickStartX;
          const dy = e.changedTouches[0].clientY - flickStartY;
          const elapsed = Math.max(1, performance.now() - flickStartTs);
          const upDist = -dy;
          const upVelocity = upDist / elapsed;

          if (
            upDist >= 18 &&
            upDist > Math.abs(dx) * 1.35 &&
            upVelocity >= 0.38
          ) {
            triggerHeroFlickCollapse();
          }
        }
        flickTracking = false;
      },
      { passive: true }
    );

    wrapEl.addEventListener(
      "touchcancel",
      () => {
        flickTracking = false;
        flickTriggered = false;
      },
      { passive: true }
    );
  }

  if (handleBtn) {
    let hStartX = 0;
    let hStartY = 0;
    let hTracking = false;

    handleBtn.addEventListener("click", () => {
      if (!isCollapsed) return;
      setCollapsed(false, false, { fast: true });
      if (navigator.vibrate) navigator.vibrate(14);
    });

    handleBtn.addEventListener(
      "touchstart",
      (e) => {
        hTracking = false;
        if (!isCollapsed || e.touches.length !== 1) return;
        hStartX = e.touches[0].clientX;
        hStartY = e.touches[0].clientY;
        hTracking = true;
      },
      { passive: true }
    );

    handleBtn.addEventListener(
      "touchmove",
      (e) => {
        if (!hTracking || !isCollapsed || e.touches.length !== 1) return;
        const dx = e.touches[0].clientX - hStartX;
        const dy = e.touches[0].clientY - hStartY;
        if (dy >= 18 && dy > Math.abs(dx) * 1.2) {
          hTracking = false;
          setCollapsed(false, false, { fast: true });
          if (navigator.vibrate) navigator.vibrate(14);
        }
      },
      { passive: true }
    );

    const endHandleTouch = () => {
      hTracking = false;
    };
    handleBtn.addEventListener("touchend", endHandleTouch, { passive: true });
    handleBtn.addEventListener("touchcancel", endHandleTouch, {
      passive: true,
    });
  }

  scrollEls.forEach((scrollEl) => {
    let pullStartX = 0;
    let pullStartY = 0;
    let startedAtTop = false;
    let startedInTopZone = false;
    let reachedTopAt = 0;
    let lastWheelUpTs = 0;
    let scrollRafId = null;

    scrollEl.addEventListener(
      "touchstart",
      (e) => {
        if (scrollEl.offsetParent === null || e.touches.length !== 1) return;
        activeScrollEl = scrollEl;
        pullStartX = e.touches[0].clientX;
        pullStartY = e.touches[0].clientY;
        const rect = scrollEl.getBoundingClientRect();
        startedAtTop =
          revealOnTopPull && isCollapsed && scrollEl.scrollTop <= 5;
        startedInTopZone =
          isCollapsed && pullStartY <= rect.top + topZoneHeight;
      },
      { passive: true }
    );

    scrollEl.addEventListener(
      "touchmove",
      (e) => {
        if (scrollEl.offsetParent === null || e.touches.length !== 1) return;
        if (!isCollapsed) return;

        const dx = e.touches[0].clientX - pullStartX;
        const dy = e.touches[0].clientY - pullStartY;

        if (scrollEl.scrollTop > 5 || dy < -10) {
          startedAtTop = false;
        }

        if (
          startedAtTop &&
          scrollEl.scrollTop <= 5 &&
          dy > 25 &&
          dy > Math.abs(dx) * 1.2
        ) {
          activeScrollEl = scrollEl;
          startedAtTop = false;
          startedInTopZone = false;
          setCollapsed(false);
        } else if (startedInTopZone && dy >= 42 && dy > Math.abs(dx) * 1.5) {
          activeScrollEl = scrollEl;
          startedAtTop = false;
          startedInTopZone = false;
          setCollapsed(false);
        }
      },
      { passive: true }
    );

    const endTouch = () => {
      startedAtTop = false;
      startedInTopZone = false;
    };
    scrollEl.addEventListener("touchend", endTouch, { passive: true });
    scrollEl.addEventListener("touchcancel", endTouch, { passive: true });

    if (revealOnTopPull) {
      scrollEl.addEventListener(
        "wheel",
        (e) => {
          if (scrollEl.offsetParent === null || e.deltaY >= 0) return;
          const now = performance.now();

          if (!isCollapsed || scrollEl.scrollTop > 5) {
            lastWheelUpTs = now;
            return;
          }

          // Ignore leftover momentum from the scroll that just reached the top;
          // require a fresh upward scroll gesture once resting at the top.
          const settledAtTop =
            now - reachedTopAt >= 220 && now - lastWheelUpTs >= 160;
          lastWheelUpTs = now;

          if (settledAtTop) {
            activeScrollEl = scrollEl;
            setCollapsed(false);
          }
        },
        { passive: true }
      );
    }

    if (collapseOnScroll || revealOnTopPull) {
      scrollEl.addEventListener(
        "scroll",
        () => {
          if (scrollEl.offsetParent === null || scrollRafId) return;
          scrollRafId = requestAnimationFrame(() => {
            scrollRafId = null;
            if (scrollEl.offsetParent === null) return;

            if (activeScrollEl !== scrollEl) {
              activeScrollEl = scrollEl;
              resetTracking();
            }

            const currentScroll = Math.max(0, scrollEl.scrollTop);
            const prevScroll = lastScrollMap.get(scrollEl) || 0;

            if (isTransitioning) {
              lastScrollMap.set(scrollEl, currentScroll);
              return;
            }

            if (currentScroll <= 10) {
              if (prevScroll > 10) {
                reachedTopAt = performance.now();
              }
              lastScrollMap.set(scrollEl, currentScroll);
              resetTracking();
              return;
            }

            const delta = currentScroll - prevScroll;
            lastScrollMap.set(scrollEl, currentScroll);
            if (Math.abs(delta) < 1) return;

            if (delta > 0) {
              if (!collapseOnScroll) return;
              if (scrollAccum < 0) scrollAccum = 0;
              scrollAccum += delta;

              const scrollableRange =
                scrollEl.scrollHeight - scrollEl.clientHeight;
              const minNeededScroll = (wrapEl?.offsetHeight || 160) + 24;

              if (
                !isCollapsed &&
                scrollAccum > collapseAccum &&
                currentScroll > minScrollTop &&
                scrollableRange > minNeededScroll
              ) {
                setCollapsed(true);
              }
            } else {
              scrollAccum = 0;
            }
          });
        },
        { passive: true }
      );
    }
  });

  const controller = {
    wrapEl,
    setCollapsed,
    isCollapsed: () => isCollapsed,
    shouldYieldTopOverscroll: (startY, scrollEl) => {
      if (!isCollapsed) return false;
      if (revealOnTopPull) return true;
      if (!scrollEl) return false;
      return startY <= scrollEl.getBoundingClientRect().top + topZoneHeight;
    },
    syncScrollPosition: () => {
      resetTracking();
      syncAllScrollTops();
    },
    scrollActiveToTop: () => {
      const targetEl =
        scrollEls.find((el) => el.offsetParent !== null) || activeScrollEl;
      if (targetEl && targetEl.scrollTop > 10) {
        targetEl.scrollTo({ top: 0, behavior: "smooth" });
      }
    },
  };
  collapsibleHeroRegistry.push(controller);
  return controller;
}

const searchHeroController = createCollapsibleHero(
  "results-display-area",
  "search-hero-collapse-wrap",
  () => {
    document.getElementById("search-input")?.blur();
    document.getElementById("advanced-filters-panel")?.classList.add("hidden");
    document.getElementById("search-history-panel")?.classList.add("hidden");
    closeAllDropdowns();
  },
  { collapseOnScroll: false, revealOnTopPull: false }
);

const NOOP_HERO_CTRL = {
  wrapEl: null,
  setCollapsed() {},
  isCollapsed: () => false,
  shouldYieldTopOverscroll: () => false,
  syncScrollPosition() {},
  scrollActiveToTop() {},
};

let approvalsHeroController = NOOP_HERO_CTRL;
let directoryHeroController = NOOP_HERO_CTRL;
let membersHeroController = NOOP_HERO_CTRL;
let profileHeroController = NOOP_HERO_CTRL;

let feedbackHeroController = NOOP_HERO_CTRL;
let superadminHeroController = NOOP_HERO_CTRL;

let settingsHeroController = NOOP_HERO_CTRL;

let uploadHeroController = NOOP_HERO_CTRL;
let helpHeroController = NOOP_HERO_CTRL;
let learnHeroController = NOOP_HERO_CTRL;

function setSearchHeroCollapsed(shouldCollapse, instant = false) {
  searchHeroController.setCollapsed(shouldCollapse, instant);
}

// --- HELP & GUIDE SEARCH & TOPIC CHIPS ---
let activeHelpCategory = "all";

function setHelpCategory(cat) {
  const next =
    !cat || cat === "all" || activeHelpCategory === cat ? "all" : cat;
  activeHelpCategory = next;
  if (navigator.vibrate) navigator.vibrate(15);
  filterHelpGuide(true);
}

function resetHelpGuideFilters(silent = false) {
  activeHelpCategory = "all";
  const input = document.getElementById("help-search-input");
  if (input) {
    input.value = "";
    window.syncInputClearButton?.(input);
  }

  const chipsEl = document.getElementById("help-filter-chips");
  if (chipsEl) chipsEl.scrollLeft = 0;

  if (!silent && navigator.vibrate) navigator.vibrate(15);
  filterHelpGuide(true);
}

function filterHelpGuide(resetScroll = false) {
  const input = document.getElementById("help-search-input");
  const rawQuery = input ? input.value : "";
  const query = rawQuery.trim().toLowerCase();
  const terms = query ? query.split(/\s+/).filter(Boolean) : [];

  document
    .querySelectorAll("#help-filter-chips [data-help-cat]")
    .forEach((btn) => {
      btn.classList.toggle(
        "active",
        btn.getAttribute("data-help-cat") === activeHelpCategory
      );
    });

  const cards = document.querySelectorAll("#help-display-area .help-card");
  let visibleCount = 0;

  cards.forEach((card) => {
    const cat = card.getAttribute("data-help-cat") || "";
    const catMatch = activeHelpCategory === "all" || cat === activeHelpCategory;

    let textMatch = true;
    if (terms.length > 0) {
      const haystack = (
        (card.getAttribute("data-help-keywords") || "") +
        " " +
        (card.textContent || "")
      ).toLowerCase();
      textMatch = terms.every((t) => haystack.includes(t));
    }

    const show = catMatch && textMatch;
    card.classList.toggle("hidden", !show);
    if (show) visibleCount++;
  });

  document
    .getElementById("help-empty-state")
    ?.classList.toggle("hidden", visibleCount > 0);

  const summaryEl = document.getElementById("help-filter-summary");
  const summaryTextEl = document.getElementById("help-filter-summary-text");
  const isFiltered = activeHelpCategory !== "all" || terms.length > 0;

  if (summaryEl && summaryTextEl) {
    if (isFiltered) {
      summaryTextEl.textContent = `Showing ${visibleCount} of ${cards.length} guides`;
      summaryEl.classList.remove("hidden");
    } else {
      summaryEl.classList.add("hidden");
      summaryTextEl.textContent = "";
    }
  }

  const area = document.getElementById("help-display-area");
  if (resetScroll && area) area.scrollTop = 0;
  if (visibleCount <= 1) {
    helpHeroController.setCollapsed(false);
  }
}

// --- INTERACTIVE 2-PAGE GPU SWIPE NAVIGATION ---
(function initSwipeNavigation() {
  const swipeArea = document.getElementById("dashboard-view");
  const containerEl = swipeArea?.querySelector("main.container");
  if (!swipeArea || !containerEl) return;

  const EDGE_GUARD_PX = 28;
  const AXIS_LOCK_PX = 6;
  const AXIS_RATIO = 1.2;
  const COMMIT_RATIO = 0.26;
  const FLICK_MIN_PX = 34;
  const FLICK_MIN_VELOCITY = 0.28; // px/ms
  const RUBBER_BAND_RESISTANCE = 220;
  const RUBBER_BAND_MAX_PX = 68;
  const SNAP_MIN_MS = 280;
  const SNAP_MAX_MS = 420;

  let drag = null;
  let snapCleanup = null;

  function hasBlockingOverlay() {
    return Boolean(
      swipeArea.classList.contains("hidden") ||
        document.body.classList.contains("keyboard-open") ||
        document.body.classList.contains("keyboard-pending") ||
        document.getElementById("sidebar")?.classList.contains("open") ||
        document.querySelector(".modal-overlay.show") ||
        document
          .getElementById("directory-floating-bar")
          ?.classList.contains("open") ||
        document.querySelector(
          ".autocomplete-dropdown.show, .learn-office-panel:not(.hidden), .dup-office-panel:not(.hidden)"
        )
    );
  }

  function isActiveLearnQuiz() {
    const learnView = document.getElementById("view-learn");
    return Boolean(
      learnView?.classList.contains("is-quiz-active") ||
        learnView?.classList.contains("is-fc-active") ||
        (typeof learnState !== "undefined" &&
          (learnState?.quiz?.active || learnState?.fcActive))
    );
  }

  function isSwipeExcludedTarget(target) {
    if (!(target instanceof Element)) return false;
    return Boolean(
      target.closest(
        "#sidebar, #sidebar-overlay, .app-bar, #bottom-dock, .dir-filter-bar, .dir-filter-chips, .dm-scope-bar, .dm-duty-bar, .dm-fwd-stream-bar, .quick-delete-selected-chips, .learn-flashcard-stage, #top-profile-btn, input, textarea, select, [contenteditable='true']"
      )
    );
  }

  function hasHorizontalScrollableAncestor(target) {
    let el = target instanceof Element ? target : null;
    while (el && el !== swipeArea) {
      const style = getComputedStyle(el);
      if (
        (style.overflowX === "auto" || style.overflowX === "scroll") &&
        el.scrollWidth > el.clientWidth + 4
      ) {
        return true;
      }
      el = el.parentElement;
    }
    return false;
  }

  function clearElementSwipeStyles(el) {
    if (!el) return;
    el.classList.remove(
      "dm-swipe-active",
      "dm-swipe-neighbor",
      "dm-swipe-dragging",
      "dm-swipe-snapping"
    );
    el.style.transform = "";
    el.style.removeProperty("--dm-swipe-snap-ms");
    el.style.top = "";
    el.style.left = "";
    el.style.width = "";
    el.style.height = "";
  }

  function setDockPreviewTab(viewId, haptic = false) {
    if (!viewId) return;
    document.querySelectorAll(".bottom-nav-item").forEach((btn) => {
      const isTarget = btn.id === "bottom-nav-" + viewId;
      btn.classList.toggle("active", isTarget);
      if (!isTarget && !btn.classList.contains("is-search-center")) {
        clearBottomNavResetMode(btn);
      }
    });
    updateAppBarHeader(viewId);
    if (haptic && navigator.vibrate) navigator.vibrate(10);
  }

  function detachNeighbor(st) {
    if (!st || !st.neighborEl) return;
    clearElementSwipeStyles(st.neighborEl);
    st.neighborEl = null;
    st.neighborId = null;
    st.neighborDir = 0;
  }

  function attachNeighbor(st, dir) {
    if (st.neighborDir === dir && st.neighborEl) return;
    detachNeighbor(st);

    const targetIndex = st.activeIndex + dir;
    if (targetIndex < 0 || targetIndex >= viewOrder.length) return;

    const neighborId = viewOrder[targetIndex];
    const neighborEl = document.getElementById("view-" + neighborId);
    if (!neighborEl) return;

    if (typeof prepareViewForSwipePreview === "function") {
      prepareViewForSwipePreview(neighborId);
    }

    neighborEl.style.top = st.pageTop + "px";
    neighborEl.style.left = st.pageLeft + "px";
    neighborEl.style.width = st.pageWidth + "px";
    neighborEl.style.height = st.pageHeight + "px";
    neighborEl.classList.add("dm-swipe-neighbor", "dm-swipe-dragging");
    neighborEl.classList.remove("dm-swipe-snapping");

    st.neighborId = neighborId;
    st.neighborEl = neighborEl;
    st.neighborDir = dir;
  }

  function applyDragFrame(st) {
    const rawDx = st.pendingDx;
    let effectiveDx = rawDx;

    if (rawDx < 0) {
      if (st.activeIndex < viewOrder.length - 1) {
        attachNeighbor(st, 1);
        effectiveDx = Math.max(-st.stride, rawDx);
      } else {
        detachNeighbor(st);
        effectiveDx =
          -RUBBER_BAND_MAX_PX *
          (1 - Math.exp(-Math.abs(rawDx) / RUBBER_BAND_RESISTANCE));
      }
    } else if (rawDx > 0) {
      if (st.activeIndex > 0) {
        attachNeighbor(st, -1);
        effectiveDx = Math.min(st.stride, rawDx);
      } else {
        detachNeighbor(st);
        effectiveDx =
          RUBBER_BAND_MAX_PX *
          (1 - Math.exp(-Math.abs(rawDx) / RUBBER_BAND_RESISTANCE));
      }
    } else {
      effectiveDx = 0;
    }

    st.currentDx = effectiveDx;
    st.activeEl.style.transform = `translate3d(${effectiveDx.toFixed(
      1
    )}px, 0, 0)`;

    if (st.neighborEl) {
      const neighborX = effectiveDx + st.neighborDir * st.stride;
      st.neighborEl.style.transform = `translate3d(${neighborX.toFixed(
        1
      )}px, 0, 0)`;
    }

    const nextPreviewId =
      st.neighborId && Math.abs(effectiveDx) >= st.stride * 0.5
        ? st.neighborId
        : st.activeId;

    if (nextPreviewId !== st.previewTabId) {
      st.previewTabId = nextPreviewId;
      setDockPreviewTab(nextPreviewId, true);
    }
  }

  function releaseSwipeCapture(st) {
    if (!st || !st.captured) return;
    st.captured = false;
    try {
      swipeArea.releasePointerCapture(st.pointerId);
    } catch (_) {}
  }

  function abortActiveDragAndSnap(commitIfSnapping = false) {
    if (snapCleanup) {
      const run = snapCleanup;
      snapCleanup = null;
      run(commitIfSnapping);
    }
    if (drag) {
      if (drag.rafId !== null) cancelAnimationFrame(drag.rafId);
      releaseSwipeCapture(drag);
      const restoreId = drag.activeId;
      const hadPreviewSwap = drag.previewTabId !== drag.activeId;
      clearElementSwipeStyles(drag.activeEl);
      clearElementSwipeStyles(drag.neighborEl);
      containerEl.classList.remove("dm-swipe-gesturing");
      drag = null;
      if (hadPreviewSwap) {
        setDockPreviewTab(restoreId, false);
        scheduleSyncPageResetButton();
      }
    }
  }

  function suppressNextGhostClick() {
    const blocker = (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
    };
    containerEl.addEventListener("click", blocker, {
      once: true,
      capture: true,
    });
    setTimeout(() => {
      containerEl.removeEventListener("click", blocker, { capture: true });
    }, 260);
  }

  function finishDrag(cancelled = false) {
    if (!drag) return;
    const st = drag;
    drag = null;
    releaseSwipeCapture(st);

    if (st.rafId !== null) {
      cancelAnimationFrame(st.rafId);
      st.rafId = null;
      if (st.axis === "x") applyDragFrame(st);
    }

    if (st.axis !== "x") return;

    suppressNextGhostClick();

    const now = performance.now();
    const recentVx = now - st.lastTs > 90 ? 0 : st.vx;
    const dx = st.currentDx;
    const absDx = Math.abs(dx);
    const absVx = Math.abs(recentVx);
    const flickReverse =
      absVx >= FLICK_MIN_VELOCITY && dx !== 0 && dx * recentVx < 0;
    const flickForward =
      absDx >= FLICK_MIN_PX &&
      absVx >= FLICK_MIN_VELOCITY &&
      dx * recentVx >= 0;

    const shouldCommit =
      !cancelled &&
      Boolean(st.neighborId && st.neighborEl) &&
      !flickReverse &&
      (absDx >= st.pageWidth * COMMIT_RATIO || flickForward);

    const activeEl = st.activeEl;
    const neighborEl = st.neighborEl;
    const commitViewId = shouldCommit ? st.neighborId : null;
    const targetActiveX = shouldCommit ? -st.neighborDir * st.stride : 0;
    const targetNeighborX = shouldCommit ? 0 : st.neighborDir * st.stride;

    if (shouldCommit) {
      if (st.previewTabId !== commitViewId) {
        setDockPreviewTab(commitViewId, false);
      }
    } else if (st.previewTabId !== st.activeId) {
      setDockPreviewTab(st.activeId, false);
    }

    const finalize = (allowCommit = true) => {
      clearElementSwipeStyles(activeEl);
      clearElementSwipeStyles(neighborEl);
      containerEl.classList.remove("dm-swipe-gesturing");

      if (allowCommit && commitViewId) {
        switchDashboardView(commitViewId);
      } else {
        setDockPreviewTab(st.activeId, false);
        scheduleSyncPageResetButton();
      }
    };

    const remainingPx = Math.abs(targetActiveX - dx);
    if (remainingPx < 1) {
      finalize(true);
      return;
    }

    const distRatio = Math.min(1, remainingPx / Math.max(1, st.stride));
    const speedFactor = Math.min(1, absVx / 1.4);
    const snapMs = Math.round(
      Math.max(
        SNAP_MIN_MS,
        Math.min(SNAP_MAX_MS, 290 + distRatio * 130 - speedFactor * 75)
      )
    );

    activeEl.style.setProperty("--dm-swipe-snap-ms", `${snapMs}ms`);
    activeEl.classList.remove("dm-swipe-dragging");
    activeEl.classList.add("dm-swipe-snapping");
    if (neighborEl) {
      neighborEl.style.setProperty("--dm-swipe-snap-ms", `${snapMs}ms`);
      neighborEl.classList.remove("dm-swipe-dragging");
      neighborEl.classList.add("dm-swipe-snapping");
    }

    // Flush dragging transform before applying snapping transition target
    void activeEl.offsetWidth;

    activeEl.style.transform = `translate3d(${targetActiveX}px, 0, 0)`;
    if (neighborEl) {
      neighborEl.style.transform = `translate3d(${targetNeighborX}px, 0, 0)`;
    }

    let settled = false;
    const onTransitionEnd = (ev) => {
      if (ev.target !== activeEl || ev.propertyName !== "transform") return;
      completeSnap(true);
    };

    const completeSnap = (allowCommit = true) => {
      if (settled) return;
      settled = true;
      clearTimeout(fallbackTimer);
      activeEl.removeEventListener("transitionend", onTransitionEnd);
      if (snapCleanup === completeSnap) snapCleanup = null;
      finalize(allowCommit);
    };

    const fallbackTimer = setTimeout(() => completeSnap(true), snapMs + 70);
    activeEl.addEventListener("transitionend", onTransitionEnd);
    snapCleanup = completeSnap;
  }

  swipeArea.addEventListener("pointerdown", (e) => {
    if (e.pointerType !== "touch") return;

    if (drag && drag.pointerId !== e.pointerId) {
      finishDrag(true);
      return;
    }

    if (snapCleanup) abortActiveDragAndSnap(true);
    drag = null;

    if (hasBlockingOverlay() || isActiveLearnQuiz()) return;

    if (
      e.clientX <= EDGE_GUARD_PX ||
      e.clientX >= window.innerWidth - EDGE_GUARD_PX
    ) {
      return;
    }

    if (isSwipeExcludedTarget(e.target)) return;

    const activeId = viewOrder.find((view) =>
      document.getElementById("view-" + view)?.classList.contains("active")
    );
    const activeIndex = viewOrder.indexOf(activeId);
    if (activeIndex === -1) return;

    const activeEl = document.getElementById("view-" + activeId);
    if (!activeEl) return;

    const now = performance.now();
    drag = {
      pointerId: e.pointerId,
      target: e.target,
      captured: false,
      startX: e.clientX,
      startY: e.clientY,
      lastX: e.clientX,
      lastTs: now,
      vx: 0,
      axis: null, // null | "x" | "y"
      activeId,
      activeIndex,
      activeEl,
      neighborId: null,
      neighborEl: null,
      neighborDir: 0,
      pageWidth: 0,
      pageHeight: 0,
      pageTop: 0,
      pageLeft: 0,
      stride: 0,
      pendingDx: 0,
      currentDx: 0,
      previewTabId: activeId,
      rafId: null,
    };
  });

  swipeArea.addEventListener("pointermove", (e) => {
    if (!drag || drag.pointerId !== e.pointerId || drag.axis === "y") return;

    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;

    if (drag.axis === null) {
      const absX = Math.abs(dx);
      const absY = Math.abs(dy);
      if (absX < AXIS_LOCK_PX && absY < AXIS_LOCK_PX) return;

      if (
        absX <= absY * AXIS_RATIO ||
        hasBlockingOverlay() ||
        isActiveLearnQuiz() ||
        swipeArea.querySelector(".dm-overscroll-dragging") ||
        hasHorizontalScrollableAncestor(drag.target)
      ) {
        drag.axis = "y";
        return;
      }

      const pageWidth = activeElWidth(drag.activeEl);
      const pageHeight = drag.activeEl.offsetHeight || containerEl.clientHeight;
      const pageLeft = drag.activeEl.offsetLeft;
      const pageTop = drag.activeEl.offsetTop;
      const rightPad = Math.max(
        0,
        containerEl.clientWidth - pageWidth - pageLeft
      );
      const gap = Math.max(16, rightPad + 4);

      drag.axis = "x";
      drag.pageWidth = pageWidth;
      drag.pageHeight = pageHeight;
      drag.pageLeft = pageLeft;
      drag.pageTop = pageTop;
      drag.stride = pageWidth + gap;

      try {
        swipeArea.setPointerCapture(e.pointerId);
        drag.captured = true;
      } catch (_) {}

      containerEl.classList.add("dm-swipe-gesturing");
      drag.activeEl.classList.add("dm-swipe-active", "dm-swipe-dragging");
      drag.activeEl.classList.remove("dm-swipe-snapping");
    }

    const now = performance.now();
    const dt = now - drag.lastTs;
    if (dt >= 4) {
      const instVx = (e.clientX - drag.lastX) / dt;
      drag.vx = drag.vx * 0.45 + instVx * 0.55;
      drag.lastX = e.clientX;
      drag.lastTs = now;
    }

    drag.pendingDx = dx;
    if (drag.rafId === null) {
      const currentDrag = drag;
      currentDrag.rafId = requestAnimationFrame(() => {
        currentDrag.rafId = null;
        if (!drag || drag !== currentDrag || drag.axis !== "x") return;
        applyDragFrame(currentDrag);
      });
    }
  });

  function activeElWidth(el) {
    return el.offsetWidth || containerEl.clientWidth || window.innerWidth;
  }

  swipeArea.addEventListener("pointerup", (e) => {
    if (drag && drag.pointerId === e.pointerId) finishDrag(false);
  });
  swipeArea.addEventListener("pointercancel", (e) => {
    if (drag && drag.pointerId === e.pointerId) finishDrag(true);
  });

  // Cancel in-flight snap immediately if user taps the bottom dock directly
  const bottomDock = document.getElementById("bottom-dock");
  if (bottomDock) {
    bottomDock.addEventListener(
      "touchstart",
      () => {
        if (snapCleanup || drag) abortActiveDragAndSnap(false);
      },
      { passive: true, capture: true }
    );
  }

  window.addEventListener("blur", () => abortActiveDragAndSnap(false));
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") abortActiveDragAndSnap(false);
  });
})();

// --- PROFILE BUTTON DRAG TO OPEN SIDEBAR ---
(function initSidebarDragOpen() {
  const profileBtn = document.getElementById("top-profile-btn");
  if (!profileBtn) return;

  let startX = null;
  let startY = null;
  let dragTriggered = false;

  profileBtn.addEventListener(
    "touchstart",
    (e) => {
      startX = e.touches[0].clientX;
      startY = e.touches[0].clientY;
      dragTriggered = false;
    },
    { passive: true }
  );

  profileBtn.addEventListener(
    "touchmove",
    (e) => {
      if (startX === null) return;
      const dx = e.touches[0].clientX - startX;
      const dy = Math.abs(e.touches[0].clientY - startY);

      if (dx > 18 && dx > dy) {
        e.stopPropagation();
        const sidebar = document.getElementById("sidebar");
        if (!sidebar.classList.contains("open")) {
          toggleSidebar();
          dragTriggered = true;
        }
        startX = null;
      }
    },
    { passive: true }
  );

  profileBtn.addEventListener(
    "touchend",
    (e) => {
      if (dragTriggered) {
        e.stopPropagation();
        const preventClick = (clickEvent) => {
          clickEvent.stopPropagation();
          clickEvent.preventDefault();
        };
        profileBtn.addEventListener("click", preventClick, {
          once: true,
          capture: true,
        });
        dragTriggered = false;
      }
      startX = null;
    },
    { passive: true }
  );

  let mouseDownX = null;
  profileBtn.addEventListener("mousedown", (e) => {
    mouseDownX = e.clientX;
    dragTriggered = false;
  });
  window.addEventListener("mousemove", (e) => {
    if (mouseDownX === null) return;
    if (e.clientX - mouseDownX > 20) {
      const sidebar = document.getElementById("sidebar");
      if (!sidebar.classList.contains("open")) {
        toggleSidebar();
        dragTriggered = true;
      }
      mouseDownX = null;
    }
  });
  window.addEventListener("mouseup", () => {
    if (dragTriggered) {
      const preventClick = (clickEvent) => {
        clickEvent.stopPropagation();
        clickEvent.preventDefault();
      };
      profileBtn.addEventListener("click", preventClick, {
        once: true,
        capture: true,
      });
      dragTriggered = false;
    }
    mouseDownX = null;
  });

  // Swipe left on open sidebar or backdrop to close smoothly
  const sidebarEl = document.getElementById("sidebar");
  const overlayEl = document.getElementById("sidebar-overlay");
  if (sidebarEl && overlayEl) {
    let closeStartX = 0;
    let closeStartY = 0;
    let closeStartTs = 0;
    let lastDx = 0;
    let axis = null; // null | "x" | "y"
    let tracking = false;

    const onCloseTouchStart = (e) => {
      if (!sidebarEl.classList.contains("open") || e.touches.length !== 1) {
        tracking = false;
        return;
      }
      closeStartX = e.touches[0].clientX;
      closeStartY = e.touches[0].clientY;
      closeStartTs = performance.now();
      lastDx = 0;
      axis = null;
      tracking = true;
    };

    const onCloseTouchMove = (e) => {
      if (!tracking || e.touches.length !== 1) return;
      const dx = e.touches[0].clientX - closeStartX;
      const dy = e.touches[0].clientY - closeStartY;

      if (axis === null) {
        if (Math.hypot(dx, dy) < 8) return;
        if (dx < 0 && Math.abs(dx) > Math.abs(dy) * 1.25) {
          axis = "x";
          sidebarEl.style.transition = "none";
          overlayEl.style.transition = "none";
        } else {
          axis = "y";
          tracking = false;
          return;
        }
      }

      if (axis !== "x") return;
      if (e.cancelable) e.preventDefault();
      const width = sidebarEl.offsetWidth || 280;
      const clamped = Math.min(0, Math.max(-width, dx));
      lastDx = clamped;
      sidebarEl.style.transform = `translate3d(${clamped}px, 0, 0)`;
      overlayEl.style.opacity = String(
        Math.max(0, 1 - Math.abs(clamped) / width)
      );
    };

    const onCloseTouchEnd = (e, cancelled = false) => {
      if (!tracking) return;
      const wasHorizontal = axis === "x";
      const finalDx = lastDx;
      const elapsed = Math.max(1, performance.now() - closeStartTs);
      tracking = false;
      axis = null;

      if (!wasHorizontal) return;
      e?.stopPropagation?.();

      sidebarEl.style.transition = "";
      sidebarEl.style.transform = "";
      overlayEl.style.transition = "";
      overlayEl.style.opacity = "";

      const width = sidebarEl.offsetWidth || 280;
      const velocity = Math.abs(finalDx) / elapsed;
      if (
        !cancelled &&
        (finalDx <= -width * 0.28 || (finalDx <= -45 && velocity >= 0.35))
      ) {
        closeSidebar();
      }
    };

    [sidebarEl, overlayEl].forEach((el) => {
      el.addEventListener("touchstart", onCloseTouchStart, { passive: true });
      el.addEventListener("touchmove", onCloseTouchMove, { passive: false });
      el.addEventListener("touchend", (e) => onCloseTouchEnd(e, false), {
        passive: true,
      });
      el.addEventListener("touchcancel", (e) => onCloseTouchEnd(e, true), {
        passive: true,
      });
    });
  }
})();

// --- GLOBAL SMART ENTER-KEY & KEYBOARD NAVIGATION ---
(function initSmartEnterNavigation() {
  const TEXT_INPUT_SELECTOR =
    'input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"]):not([type="file"]):not([type="range"]):not([type="button"]):not([type="submit"])';

  const GROUP_CONTAINERS = [
    ".form-body",
    ".profile-edit-card",
    ".advanced-filters-inputs",
    "#approvals-filters-panel",
    "#manual-entries-container",
    ".edit-modal-card",
    "#office-modal-body",
  ].join(", ");

  document.addEventListener("keydown", function (e) {
    if (e.key !== "Enter" && e.keyCode !== 13) return;

    const currentInput = e.target;
    if (!currentInput || !currentInput.matches(TEXT_INPUT_SELECTOR)) return;

    e.preventDefault();

    if (currentInput.id === "search-input") {
      currentInput.blur();
      if (typeof triggerSearch === "function") triggerSearch(true);
      return;
    }

    if (currentInput.id === "fb-title") {
      const descEl = document.getElementById("fb-description");
      if (descEl) {
        descEl.focus();
        return;
      }
    }

    if (currentInput.id === "refv-find-input") {
      return;
    }

    if (currentInput.id === "learn-pin-input") {
      if (typeof submitPinSniperAnswer === "function") submitPinSniperAnswer();
      return;
    }

    if (currentInput.id === "directory-filter-input") {
      currentInput.blur();
      if (typeof filterDirectory === "function")
        filterDirectory(true, { saveHistory: true });
      return;
    }

    const openAcDropdown = currentInput
      .closest(".autocomplete-wrapper")
      ?.querySelector(".autocomplete-dropdown.show");
    if (openAcDropdown) {
      if (
        typeof isOfficeInputLocked === "function" &&
        isOfficeInputLocked(currentInput)
      ) {
        closeAllDropdowns();
      } else {
        const firstOption = openAcDropdown.querySelector(
          ".autocomplete-item[onclick]"
        );
        if (firstOption) {
          firstOption.click();
          if (document.activeElement === currentInput) currentInput.blur();
          return;
        }
      }
    }

    const openOfficePanel = currentInput.closest(
      ".dup-office-panel:not(.hidden)"
    );
    if (openOfficePanel) {
      const firstOption = openOfficePanel.querySelector(
        ".dup-office-option[onclick]"
      );
      if (firstOption) {
        firstOption.click();
        if (document.activeElement === currentInput) currentInput.blur();
        return;
      }
    }

    if (
      currentInput.id === "members-filter-input" ||
      currentInput.id === "approvals-search-input" ||
      currentInput.id === "feedback-search-input" ||
      currentInput.id === "help-search-input" ||
      currentInput.id === "dup-search-input" ||
      currentInput.id === "past-batches-search" ||
      currentInput.id === "bsum-search-input"
    ) {
      currentInput.blur();
      if (
        currentInput.id === "approvals-search-input" &&
        typeof applyApprovalsFilters === "function"
      ) {
        applyApprovalsFilters(true);
      } else if (
        currentInput.id === "feedback-search-input" &&
        typeof applyFeedbackFilters === "function"
      ) {
        applyFeedbackFilters();
      }
      return;
    }

    if (typeof closeAllDropdowns === "function") {
      closeAllDropdowns();
    }

    const container = currentInput.closest(GROUP_CONTAINERS);
    if (container) {
      const visibleInputs = Array.from(
        container.querySelectorAll(TEXT_INPUT_SELECTOR)
      ).filter(
        (el) =>
          el.offsetParent !== null &&
          !el.disabled &&
          !el.readOnly &&
          !el.closest(".dm-opt-info-collapse:not(.is-open)")
      );

      const currentIndex = visibleInputs.indexOf(currentInput);
      const nextInput = visibleInputs[currentIndex + 1];

      if (nextInput) {
        nextInput.focus();
        nextInput.scrollIntoView({ behavior: "smooth", block: "center" });
        return;
      }
    }

    const submitForm = currentInput.closest(
      "#auth-form, #fp-request-step, #fp-reset-step, #change-password-form"
    );
    currentInput.blur();

    if (submitForm) {
      const primaryBtn = submitForm.querySelector(".dm-btn-primary");
      if (
        primaryBtn &&
        (primaryBtn.disabled || primaryBtn.classList.contains("is-loading"))
      ) {
        return;
      }
      submitForm.dispatchEvent(
        new Event("submit", { bubbles: true, cancelable: true })
      );
    }
  });

  document.addEventListener("focusin", function (e) {
    const input = e.target;
    if (!input || input.tagName !== "INPUT") return;

    if (
      input.id === "search-input" ||
      input.id === "directory-filter-input" ||
      input.id === "members-filter-input" ||
      input.id === "feedback-search-input" ||
      input.id === "approvals-search-input" ||
      input.id === "help-search-input" ||
      input.id === "dup-search-input" ||
      input.id === "past-batches-search" ||
      input.id === "bsum-search-input" ||
      input.id === "refv-find-input" ||
      input.id === "refv-batch-filter"
    ) {
      input.setAttribute("enterkeyhint", "search");
      return;
    }

    if (
      input.closest(".autocomplete-wrapper") ||
      input.closest(".dup-office-panel")
    ) {
      input.setAttribute("enterkeyhint", "done");
      return;
    }

    if (input.id === "fb-title") {
      input.setAttribute("enterkeyhint", "next");
      return;
    }

    const container = input.closest(GROUP_CONTAINERS);
    if (!container) {
      input.setAttribute("enterkeyhint", "done");
      return;
    }

    const visibleInputs = Array.from(
      container.querySelectorAll(TEXT_INPUT_SELECTOR)
    ).filter(
      (el) =>
        el.offsetParent !== null &&
        !el.disabled &&
        !el.readOnly &&
        !el.closest(".dm-opt-info-collapse:not(.is-open)")
    );

    const isLast = visibleInputs.indexOf(input) === visibleInputs.length - 1;
    const isSubmittableForm = Boolean(
      input.closest(
        "#auth-form, #fp-request-step, #fp-reset-step, #change-password-form"
      )
    );
    input.setAttribute(
      "enterkeyhint",
      isLast ? (isSubmittableForm ? "go" : "done") : "next"
    );
  });
})();

// --- GLOBAL AUTO-CLEAR (✕) BUTTONS FOR ALL ELIGIBLE INPUTS ---
(function initGlobalInputClearButtons() {
  const EXCLUDED_TYPES = new Set([
    "password",
    "hidden",
    "checkbox",
    "radio",
    "file",
    "range",
    "button",
    "submit",
    "reset",
    "color",
    "date",
    "datetime-local",
    "month",
    "week",
    "time",
    "image",
  ]);

  const EXCLUDED_IDS = new Set(["learn-pin-input", "sa-input-vote-threshold"]);

  const clearMetaMap = new WeakMap();

  function isExcludedInput(input) {
    if (!input || input.tagName !== "INPUT") return true;
    if (input.hasAttribute("data-no-clear")) return true;
    if (input.id && EXCLUDED_IDS.has(input.id)) return true;
    const type = (input.type || "text").toLowerCase();
    return EXCLUDED_TYPES.has(type);
  }

  function isSearchOrFilterInput(input) {
    if (input.closest(".search-input-wrapper")) return true;
    const id = (input.id || "").toLowerCase();
    return (
      id.includes("search") || id.includes("filter") || id.includes("find")
    );
  }

  function syncInputClearButton(input) {
    if (!input || input.tagName !== "INPUT") return;
    let meta = clearMetaMap.get(input);
    if (!meta) {
      if (input.value.length === 0 || isExcludedInput(input)) return;
      enhanceInput(input);
      meta = clearMetaMap.get(input);
      if (!meta) return;
    }

    const blocked = isExcludedInput(input) || input.disabled || input.readOnly;
    const hasValue = input.value.length > 0;
    const isFocused = document.activeElement === input;
    const shouldShow =
      !blocked && hasValue && (meta.alwaysWhenFilled || isFocused);

    meta.btn.classList.toggle("hidden", !shouldShow);
    if (meta.usesOverlayPadding) {
      input.classList.toggle("dm-has-clear-visible", shouldShow);
    }
  }

  window.syncInputClearButton = syncInputClearButton;

  function enhanceInput(input) {
    if (!input || clearMetaMap.has(input)) return;
    if (isExcludedInput(input)) return;

    const parent = input.parentElement;
    if (!parent) return;

    // Skip inputs that already have a dedicated custom .clear-btn
    if (parent.querySelector(":scope > .clear-btn:not(.dm-auto-clear-btn)")) {
      return;
    }

    const inSearchWrap = parent.classList.contains("search-input-wrapper");
    const inProfileWrap = parent.classList.contains("profile-input-wrapper");

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = inSearchWrap
      ? "clear-btn dm-auto-clear-btn hidden"
      : "clear-btn dm-auto-clear-btn dm-auto-clear-abs hidden";
    btn.tabIndex = -1;
    btn.title = "Clear";
    btn.setAttribute("aria-label", "Clear input");
    btn.textContent = "✕";

    const keepFocus = (e) => e.preventDefault();
    btn.addEventListener("pointerdown", keepFocus);
    btn.addEventListener("mousedown", keepFocus);
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      if (input.disabled || input.readOnly) return;

      input.value = "";
      try {
        input.focus({ preventScroll: true });
      } catch (_) {
        input.focus();
      }
      input.dispatchEvent(new Event("input", { bubbles: true }));
      input.dispatchEvent(new Event("change", { bubbles: true }));
      syncInputClearButton(input);
    });

    if (inSearchWrap || inProfileWrap) {
      input.insertAdjacentElement("afterend", btn);
    } else {
      const wrap = document.createElement("div");
      wrap.className = "dm-clear-wrap";

      // Preserve flex sizing for inline flex inputs (e.g. #sa-cms-banner-text)
      if (input.style.flex) {
        wrap.style.flex = input.style.flex;
        wrap.style.width = "auto";
        input.style.flex = "";
      }
      if (input.style.minWidth) {
        wrap.style.minWidth = input.style.minWidth;
        input.style.minWidth = "";
      }

      parent.insertBefore(wrap, input);
      wrap.appendChild(input);
      wrap.appendChild(btn);
    }

    clearMetaMap.set(input, {
      btn,
      alwaysWhenFilled: isSearchOrFilterInput(input),
      usesOverlayPadding: !inSearchWrap,
    });

    syncInputClearButton(input);
  }

  function scanTree(root) {
    if (!root || root.nodeType !== 1) return;
    if (root.tagName === "INPUT") {
      enhanceInput(root);
      return;
    }
    root.querySelectorAll("input").forEach(enhanceInput);
  }

  function syncInputsInside(container) {
    if (!container) return;
    container.querySelectorAll("input").forEach(syncInputClearButton);
  }

  // Lazy enhancement: inputs are enhanced on first focus or non-empty value

  // Delegated listeners for typing, focus, blur & programmatic changes
  document.addEventListener("input", (e) => syncInputClearButton(e.target));
  document.addEventListener("change", (e) => syncInputClearButton(e.target));
  document.addEventListener("focusin", (e) => {
    if (e.target?.tagName === "INPUT") {
      enhanceInput(e.target);
      syncInputClearButton(e.target);
    }
  });
  document.addEventListener("focusout", (e) => {
    if (e.target?.tagName === "INPUT") {
      syncInputClearButton(e.target);
    }
  });

  // Auto-wire dynamically created inputs only inside containers that inject them
  const domObserver = new MutationObserver((mutations) => {
    for (const m of mutations) {
      if (m.type === "childList" && m.addedNodes.length > 0) {
        m.addedNodes.forEach(scanTree);
      }
    }
  });
  window.observeDynamicClearContainer = (id) => {
    const el = document.getElementById(id);
    if (el) domObserver.observe(el, { childList: true, subtree: true });
  };
  [
    "manual-entries-container",
    "office-modal-body",
    "sa-db-modal-fields",
    "confirm-modal-body",
  ].forEach(window.observeDynamicClearContainer);

  // Re-sync inputs when modals open (handles programmatic clears & password-type reuse)
  const modalSyncObserver = new MutationObserver((mutations) => {
    for (const m of mutations) {
      if (
        m.type === "attributes" &&
        m.target.classList?.contains("modal-overlay") &&
        m.target.classList.contains("show")
      ) {
        syncInputsInside(m.target);
      }
    }
  });
  document.querySelectorAll(".modal-overlay").forEach((modal) => {
    modalSyncObserver.observe(modal, {
      attributes: true,
      attributeFilter: ["class"],
    });
  });
})();

// --- GLOBAL PASSWORD VISIBILITY EYE TOGGLES ---
(function initGlobalPasswordToggles() {
  const ICON_EYE = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg>`;
  const ICON_EYE_OFF = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"></path><line x1="1" y1="1" x2="23" y2="23"></line></svg>`;

  const pwMetaMap = new WeakMap();

  function syncPwButton(input) {
    const meta = pwMetaMap.get(input);
    if (!meta) return;

    const isActive = meta.active;
    meta.btn.classList.toggle("hidden", !isActive);
    input.classList.toggle("dm-has-pw-toggle", isActive);

    if (!isActive) return;

    const isRevealed = meta.revealed && input.type === "text";
    meta.btn.classList.toggle("is-revealed", isRevealed);
    meta.btn.innerHTML = isRevealed ? ICON_EYE_OFF : ICON_EYE;
    meta.btn.setAttribute(
      "aria-label",
      isRevealed ? "Hide password" : "Show password"
    );
    meta.btn.setAttribute("aria-pressed", isRevealed ? "true" : "false");
    meta.btn.title = isRevealed ? "Hide password" : "Show password";
  }

  function resetPasswordInput(input) {
    const meta = pwMetaMap.get(input);
    if (!meta || !meta.revealed) return;
    meta.revealed = false;
    if (meta.active) {
      input.type = "password";
    }
    syncPwButton(input);
  }

  function enhancePasswordInput(input) {
    if (!input || input.tagName !== "INPUT") return;

    const existing = pwMetaMap.get(input);
    if (existing) {
      const shouldBeActive =
        input.type === "password" || (existing.active && existing.revealed);
      existing.active = shouldBeActive;
      if (shouldBeActive) {
        input.setAttribute("data-no-clear", "1");
        window.syncInputClearButton?.(input);
      } else {
        existing.revealed = false;
        input.removeAttribute("data-no-clear");
      }
      syncPwButton(input);
      return;
    }

    if (input.type !== "password") return;
    const parent = input.parentElement;
    if (!parent) return;

    input.setAttribute("data-no-clear", "1");
    window.syncInputClearButton?.(input);

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "dm-pw-toggle-btn";
    btn.tabIndex = -1;

    const keepFocus = (e) => e.preventDefault();
    btn.addEventListener("pointerdown", keepFocus);
    btn.addEventListener("mousedown", keepFocus);
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const meta = pwMetaMap.get(input);
      if (!meta || !meta.active || input.disabled || input.readOnly) return;

      const wasFocused = document.activeElement === input;
      const selStart = wasFocused ? input.selectionStart : null;
      const selEnd = wasFocused ? input.selectionEnd : null;

      meta.revealed = !meta.revealed;
      input.type = meta.revealed ? "text" : "password";
      syncPwButton(input);

      if (wasFocused && selStart !== null) {
        try {
          input.setSelectionRange(selStart, selEnd);
        } catch (_) {}
      }
      if (navigator.vibrate) navigator.vibrate(12);
    });

    if (
      parent.classList.contains("profile-input-wrapper") ||
      parent.classList.contains("dm-clear-wrap")
    ) {
      parent.appendChild(btn);
    } else {
      const wrap = document.createElement("div");
      wrap.className = "dm-clear-wrap";
      parent.insertBefore(wrap, input);
      wrap.appendChild(input);
      wrap.appendChild(btn);
    }

    pwMetaMap.set(input, { btn, active: true, revealed: false });
    syncPwButton(input);
  }

  function scanPasswords(root) {
    if (!root || root.nodeType !== 1) return;
    root.querySelectorAll("input").forEach((inp) => {
      if (inp.type === "password" || pwMetaMap.has(inp)) {
        enhancePasswordInput(inp);
      }
    });
  }

  scanPasswords(document.body);

  document.addEventListener("focusin", (e) => {
    if (e.target?.tagName === "INPUT" && e.target.type === "password") {
      enhancePasswordInput(e.target);
    }
  });

  document.addEventListener("submit", (e) => {
    if (e.target instanceof Element) {
      e.target.querySelectorAll("input").forEach(resetPasswordInput);
    }
  });

  // Sync on modal open/close (handles <template> modals & dynamic #sa-user-modal-input)
  const modalPwObserver = new MutationObserver((mutations) => {
    for (const m of mutations) {
      const el = m.target;
      if (!el?.classList) continue;
      if (el.id === "auth-view" && el.classList.contains("hidden")) {
        el.querySelectorAll("input").forEach(resetPasswordInput);
        continue;
      }
      if (!el.classList.contains("modal-overlay")) continue;
      if (el.classList.contains("show")) {
        scanPasswords(el);
      } else {
        el.querySelectorAll("input").forEach(resetPasswordInput);
      }
    }
  });

  document.querySelectorAll(".modal-overlay, #auth-view").forEach((el) => {
    modalPwObserver.observe(el, {
      attributes: true,
      attributeFilter: ["class"],
    });
  });
})();

function openNativeDatePicker(inputEl) {
  if (!inputEl) return;
  try {
    if (typeof inputEl.showPicker === "function") {
      inputEl.showPicker();
      return;
    }
  } catch (_) {}
  try {
    inputEl.focus({ preventScroll: true });
  } catch (_) {
    inputEl.focus();
  }
  try {
    inputEl.click();
  } catch (_) {}
}
window.openNativeDatePicker = openNativeDatePicker;

// --- CONTEXTUAL IN-PLACE PAGE RESET CONTROLLER ---
const RESET_TAB_VIEWS = new Set(["directory", "approvals", "learn", "upload"]);
let _pageResetSyncRaf = null;
let _resetSpinTimer = null;

function captureBottomNavDefaults(btn) {
  if (!btn || btn.dataset.resetDefaultsSaved === "1") return;
  const labelEl = btn.querySelector(".bottom-nav-label");
  btn.dataset.defaultLabel =
    btn.dataset.defaultLabel || labelEl?.textContent?.trim() || "";
  btn.dataset.defaultTitle =
    btn.getAttribute("title") || btn.dataset.defaultLabel;
  btn.dataset.defaultAriaLabel =
    btn.getAttribute("aria-label") || btn.dataset.defaultLabel;
  btn.dataset.resetDefaultsSaved = "1";
}

function clearBottomNavResetMode(btn) {
  if (!btn) return;
  captureBottomNavDefaults(btn);
  const labelEl = btn.querySelector(".bottom-nav-label");
  const defaultLabel = btn.dataset.defaultLabel || "";
  const wasReset = btn.classList.contains("is-reset-mode");
  btn.classList.remove("is-reset-mode", "is-reset-spinning");
  if (labelEl && defaultLabel && labelEl.textContent !== defaultLabel) {
    labelEl.textContent = defaultLabel;
  }
  if (wasReset) {
    btn.title = btn.dataset.defaultTitle || defaultLabel;
    btn.setAttribute(
      "aria-label",
      btn.dataset.defaultAriaLabel || defaultLabel
    );
  }
}

function getActiveResetViewId() {
  return (
    document.querySelector(".view-section.active")?.id?.replace(/^view-/, "") ||
    "search"
  );
}

function hasUnsavedUploadDraft() {
  const rows = document.querySelectorAll(
    "#manual-entries-container .manual-entry-row"
  );
  for (let i = 0; i < rows.length; i++) {
    if (
      rows[i].querySelector(".manual-address")?.value.trim() ||
      rows[i].querySelector(".manual-office")?.value.trim() ||
      rows[i].querySelector(".manual-info-desc")?.value.trim() ||
      rows[i].querySelector(".manual-info-map")?.value.trim()
    ) {
      return true;
    }
  }
  if (
    document.getElementById("bulk-office-input")?.value.trim() ||
    document.getElementById("bulk-addresses-input")?.value.trim() ||
    document.getElementById("bulk-batch-description")?.value.trim() ||
    (typeof getBatchRefFile === "function" && Boolean(getBatchRefFile("bulk")))
  ) {
    return true;
  }
  if (
    (document.getElementById("excel-file")?.files?.length || 0) > 0 ||
    document.getElementById("excel-batch-description")?.value.trim() ||
    (typeof getBatchRefFile === "function" && Boolean(getBatchRefFile("excel")))
  ) {
    return true;
  }
  return false;
}

function hasUnsavedFeedbackDraft() {
  return Boolean(
    document.getElementById("fb-title")?.value.trim() ||
      document.getElementById("fb-description")?.value.trim() ||
      (typeof feedbackFormState !== "undefined" && feedbackFormState?.fileBlob)
  );
}

function isProfileEditFormDirty() {
  let cached = {};
  try {
    cached = JSON.parse(localStorage.getItem("dakmitra_cached_profile")) || {};
  } catch (_) {}

  const origName =
    cached.name ||
    document.getElementById("profile-page-name")?.textContent?.trim() ||
    "";
  const origMobile = cached.mobile || "";
  const origShowMobile = cached.show_mobile !== false;

  const nameVal =
    document.getElementById("edit-profile-name")?.value ?? origName;
  const mobileVal =
    document.getElementById("edit-profile-mobile")?.value ?? origMobile;
  const showMobEl = document.getElementById("edit-profile-show-mobile");
  const showMobVal = showMobEl ? showMobEl.checked : origShowMobile;

  if (
    nameVal !== origName ||
    mobileVal !== origMobile ||
    showMobVal !== origShowMobile
  ) {
    return true;
  }

  const st =
    typeof profileOfficePickerState !== "undefined"
      ? profileOfficePickerState["edit-profile"]
      : null;
  if (!st) return false;

  const curDesig =
    document.getElementById("edit-profile-designation")?.value || "";
  const curType =
    document.getElementById("edit-profile-office-type")?.value || "";
  const curOffTyped =
    document.getElementById("edit-profile-office-input")?.value.trim() || "";

  return Boolean(
    curDesig !== (st.origDesignation || "") ||
      curType !== (st.origOfficeType || "") ||
      (st.officeId ?? null) !== (st.origOfficeId ?? null) ||
      (st.branchOfficeId ?? null) !== (st.origBranchOfficeId ?? null) ||
      (!st.origOfficeId && curOffTyped.length > 0)
  );
}

function hasUnsavedSuperadminCmsDraft() {
  const titleEl = document.getElementById("sa-cms-title");
  if (!titleEl) return false;

  const banner = appConfig.announcement_banner || {};
  const maint = appConfig.maintenance_mode || {};
  const sup =
    typeof getSupportContactConfig === "function"
      ? getSupportContactConfig()
      : {};

  const voteVal = parseInt(
    document.getElementById("sa-input-vote-threshold")?.value,
    10
  );
  const voteDirty = !isNaN(voteVal) && voteVal !== getCommunityVoteThreshold();

  return Boolean(
    voteDirty ||
      titleEl.value.trim() !== (appConfig.app_title || "DakMitra") ||
      (document.getElementById("sa-cms-tagline")?.value.trim() || "") !==
        (appConfig.app_tagline || "The Modern Postal Database") ||
      Boolean(document.getElementById("sa-cms-banner-enabled")?.checked) !==
        Boolean(banner.enabled) ||
      (document.getElementById("sa-cms-banner-type")?.value || "info") !==
        (banner.type || "info") ||
      (document.getElementById("sa-cms-banner-text")?.value.trim() || "") !==
        (banner.text || "") ||
      Boolean(document.getElementById("sa-cms-maint-enabled")?.checked) !==
        Boolean(maint.enabled) ||
      (document.getElementById("sa-cms-maint-msg")?.value.trim() || "") !==
        (maint.message ||
          "DakMitra is undergoing maintenance. Please check back shortly.") ||
      Boolean(
        document.getElementById("sa-cms-support-email-enabled")?.checked
      ) !== Boolean(sup.rawEmailEnabled) ||
      (document.getElementById("sa-cms-support-email")?.value.trim() || "") !==
        (sup.email || "") ||
      Boolean(
        document.getElementById("sa-cms-support-phone-enabled")?.checked
      ) !== Boolean(sup.rawPhoneEnabled) ||
      (document.getElementById("sa-cms-support-phone")?.value.trim() || "") !==
        (sup.phone || "") ||
      Boolean(document.getElementById("sa-cms-support-wa-enabled")?.checked) !==
        Boolean(sup.rawWhatsappEnabled) ||
      (document.getElementById("sa-cms-support-wa")?.value.trim() || "") !==
        (sup.whatsapp || "") ||
      (document.getElementById("sa-cms-support-note")?.value.trim() || "") !==
        (sup.note || "")
  );
}

const VIEW_RESETTERS = {
  search: {
    isDirty() {
      const defaultView =
        localStorage.getItem("dakmitra_default_view") || "list";
      const filterVal =
        document.querySelector('input[name="searchFilter"]:checked')?.value ||
        "address";
      const displayArea = document.getElementById("results-display-area");
      const hasAi = Boolean(
        document
          .getElementById("force-ai-search-btn")
          ?.classList.contains("loading") ||
          displayArea?.querySelector(".ai-result-card, .ai-fallback-banner")
      );
      return Boolean(
        document.getElementById("search-input")?.value.trim() ||
          filterVal !== "address" ||
          getLockedOfficeInputValue("filter-office") ||
          document.getElementById("filter-office")?.value.trim() ||
          document.getElementById("filter-pin")?.value.trim() ||
          window.activeSmartOfficeFilter ||
          (typeof hasActiveSearchUniversalFilter === "function" &&
            hasActiveSearchUniversalFilter()) ||
          viewMode !== defaultView ||
          hasAi ||
          !document
            .getElementById("advanced-filters-panel")
            ?.classList.contains("hidden") ||
          !document
            .getElementById("search-history-panel")
            ?.classList.contains("hidden")
      );
    },
    reset() {
      if (typeof stopActiveVoiceSearch === "function") stopActiveVoiceSearch();
      if (typeof aiSearchDebounceTimer !== "undefined") {
        clearTimeout(aiSearchDebounceTimer);
      }
      if (typeof aiLatestRequestId !== "undefined") aiLatestRequestId++;
      if (
        typeof aiActiveAbortController !== "undefined" &&
        aiActiveAbortController
      ) {
        aiActiveAbortController.abort();
        aiActiveAbortController = null;
      }
      document
        .getElementById("force-ai-search-btn")
        ?.classList.remove("loading");

      const searchInput = document.getElementById("search-input");
      if (searchInput) searchInput.value = "";
      document.getElementById("clear-search-btn")?.classList.add("hidden");

      const defaultRadio = document.querySelector(
        'input[name="searchFilter"][value="address"]'
      );
      if (defaultRadio) defaultRadio.checked = true;

      setOfficeInputLocked(
        document.getElementById("filter-office"),
        false,
        "",
        document.getElementById("clear-office-btn")
      );
      const pinEl = document.getElementById("filter-pin");
      if (pinEl) {
        pinEl.value = "";
        window.syncInputClearButton?.(pinEl);
      }

      window.activeSmartOfficeFilter = null;
      window.activeCleanSearchQuery = "";
      if (typeof resetSearchUniversalFilters === "function") {
        resetSearchUniversalFilters(false);
      }

      const defaultView =
        localStorage.getItem("dakmitra_default_view") || "list";
      if (typeof setViewMode === "function") setViewMode(defaultView, false);

      window.searchDisplayLimit = 10;
      if (typeof triggerSearch === "function") {
        triggerSearch(true, { isTyping: true });
      }
    },
  },

  directory: {
    isDirty() {
      if (typeof hasActiveDirectorySearch !== "function") return false;
      return Boolean(
        hasActiveDirectorySearch() ||
          (typeof hasActiveDirectoryUniversalFilter === "function" &&
            hasActiveDirectoryUniversalFilter()) ||
          (typeof directoryViewMode !== "undefined" &&
            directoryViewMode !== "cards") ||
          !document
            .getElementById("dir-advanced-filters-panel")
            ?.classList.contains("hidden") ||
          !document
            .getElementById("dir-search-history-panel")
            ?.classList.contains("hidden")
      );
    },
    reset() {
      if (typeof stopActiveVoiceSearch === "function") stopActiveVoiceSearch();
      if (
        typeof directoryViewMode !== "undefined" &&
        directoryViewMode !== "cards" &&
        typeof setDirectoryViewMode === "function"
      ) {
        setDirectoryViewMode("cards", false);
      }
      if (typeof resetAllDirectorySearchAndFilters === "function") {
        resetAllDirectorySearchAndFilters();
      }
    },
  },

  approvals: {
    isDirty() {
      if (typeof hasActiveApprovalFilters !== "function") return false;
      return Boolean(
        currentApprovalTab !== "pending" ||
          hasActiveApprovalFilters(currentApprovalTab) ||
          !document
            .getElementById("approvals-filters-panel")
            ?.classList.contains("hidden")
      );
    },
    reset() {
      document
        .getElementById("approvals-filters-panel")
        ?.classList.add("hidden");
      if (typeof resetApprovalsFiltersStateOnly === "function") {
        resetApprovalsFiltersStateOnly();
      }
      if (currentApprovalTab !== "pending") {
        if (typeof switchApprovalTab === "function") {
          switchApprovalTab("pending", false);
        }
      } else if (typeof applyApprovalsFilters === "function") {
        applyApprovalsFilters(true);
      }
    },
  },

  upload: {
    isDirty() {
      if (!document.getElementById("manual-entries-container")) return false;
      const rowCount = document.querySelectorAll(
        "#manual-entries-container .manual-entry-row"
      ).length;
      return Boolean(
        hasUnsavedUploadDraft() ||
          rowCount > 1 ||
          (typeof currentUploadTab !== "undefined" &&
            currentUploadTab !== "rows") ||
          (typeof manualRowsPriority !== "undefined" &&
            manualRowsPriority !== 0) ||
          (typeof bulkAddPriority !== "undefined" && bulkAddPriority !== 0) ||
          document.getElementById("excel-save-self-ref")?.checked ||
          document.getElementById("excel-mark-verified")?.checked ||
          !document
            .getElementById("excel-format-guide")
            ?.classList.contains("hidden")
      );
    },
    needsConfirm: () => hasUnsavedUploadDraft(),
    confirmTitle: "Clear Upload Form?",
    confirmMessage:
      "This will clear your unsaved addresses, notes, and attached files on the Upload page.",
    reset() {
      if (typeof setManualRowsPriority === "function") {
        setManualRowsPriority(0, true);
      }
      const container = document.getElementById("manual-entries-container");
      if (container && typeof getManualEntryRowHTML === "function") {
        container.innerHTML = getManualEntryRowHTML(1);
      }
      if (typeof setBulkPriority === "function") setBulkPriority(0, true);
      if (typeof clearBulkOffice === "function") clearBulkOffice(false);
      if (typeof clearBulkAddresses === "function") clearBulkAddresses();
      if (typeof clearBatchRefFile === "function") clearBatchRefFile("bulk");
      const bulkDesc = document.getElementById("bulk-batch-description");
      if (bulkDesc) {
        bulkDesc.value = "";
        window.syncInputClearButton?.(bulkDesc);
      }

      if (typeof clearExcelFileSelection === "function") {
        clearExcelFileSelection();
      }
      if (typeof clearBatchRefFile === "function") clearBatchRefFile("excel");
      const selfRefChk = document.getElementById("excel-save-self-ref");
      if (selfRefChk) selfRefChk.checked = false;
      if (typeof toggleExcelSelfReference === "function") {
        toggleExcelSelfReference(false);
      }
      const markVerChk = document.getElementById("excel-mark-verified");
      if (markVerChk) markVerChk.checked = false;
      const excelDesc = document.getElementById("excel-batch-description");
      if (excelDesc) {
        excelDesc.value = "";
        window.syncInputClearButton?.(excelDesc);
      }
      document.getElementById("excel-format-guide")?.classList.add("hidden");
      document
        .getElementById("excel-guide-toggle-btn")
        ?.setAttribute("aria-expanded", "false");

      if (typeof switchManualUploadTab === "function") {
        switchManualUploadTab("rows", true);
      }
      if (typeof updateManualSubmitCount === "function") {
        updateManualSubmitCount();
      }
      if (typeof updateBulkAddressPreview === "function") {
        updateBulkAddressPreview();
      }
    },
  },

  members: {
    isDirty() {
      return Boolean(
        document.getElementById("members-filter-input")?.value.trim() ||
          (typeof activeMemberRoleFilter !== "undefined" &&
            activeMemberRoleFilter !== "all") ||
          (typeof membersActiveTab !== "undefined" &&
            membersActiveTab !== "colleagues") ||
          (typeof contribPeriod !== "undefined" &&
            contribPeriod !== "all_time") ||
          (typeof contribExcludeAdmins !== "undefined" && contribExcludeAdmins)
      );
    },
    reset() {
      const input = document.getElementById("members-filter-input");
      if (input) {
        input.value = "";
        window.syncInputClearButton?.(input);
      }
      if (typeof activeMemberRoleFilter !== "undefined") {
        activeMemberRoleFilter = "all";
      }
      if (typeof contribPeriod !== "undefined") contribPeriod = "all_time";
      if (typeof contribExcludeAdmins !== "undefined") {
        contribExcludeAdmins = false;
      }
      if (typeof syncContributorsFilterUI === "function") {
        syncContributorsFilterUI();
      }
      if (
        typeof membersActiveTab !== "undefined" &&
        membersActiveTab !== "colleagues" &&
        typeof switchMembersTab === "function"
      ) {
        switchMembersTab("colleagues");
      }
      const chipsEl = document.getElementById("members-filter-chips");
      if (chipsEl) chipsEl.scrollLeft = 0;
      if (typeof renderMembersListUI === "function") renderMembersListUI();
    },
  },

  help: {
    isDirty() {
      return Boolean(
        activeHelpCategory !== "all" ||
          document.getElementById("help-search-input")?.value.trim()
      );
    },
    reset() {
      resetHelpGuideFilters(true);
    },
  },

  feedback: {
    isDirty() {
      if (typeof hasActiveFeedbackFilters !== "function") return false;
      return Boolean(
        (typeof feedbackCurrentTab !== "undefined" &&
          feedbackCurrentTab !== "board") ||
          hasActiveFeedbackFilters() ||
          hasUnsavedFeedbackDraft()
      );
    },
    needsConfirm: () => hasUnsavedFeedbackDraft(),
    confirmTitle: "Discard Feedback Draft?",
    confirmMessage:
      "This will clear your unsaved report/suggestion text and attached screenshot.",
    reset() {
      if (typeof clearFeedbackDraft === "function") clearFeedbackDraft();
      if (typeof clearFeedbackScreenshot === "function") {
        clearFeedbackScreenshot();
      }
      const titleEl = document.getElementById("fb-title");
      const descEl = document.getElementById("fb-description");
      const countEl = document.getElementById("fb-desc-count");
      const catEl = document.getElementById("fb-category");
      const diagEl = document.getElementById("fb-include-diag");
      if (titleEl) {
        titleEl.value = "";
        window.syncInputClearButton?.(titleEl);
      }
      if (descEl) descEl.value = "";
      if (countEl) countEl.textContent = "0 / 2000";
      if (catEl) catEl.value = "Search & Filters";
      if (diagEl) diagEl.checked = true;
      if (typeof setFeedbackFormType === "function") {
        setFeedbackFormType("BUG", false);
      }
      if (typeof setFeedbackSeverity === "function") {
        setFeedbackSeverity("MEDIUM", false);
      }

      const hadFilters =
        typeof hasActiveFeedbackFilters === "function" &&
        hasActiveFeedbackFilters();
      if (typeof feedbackFilters !== "undefined") {
        feedbackFilters.type = "ALL";
        feedbackFilters.status = "ALL";
        feedbackFilters.search = "";
        feedbackFilters.onlyMine = false;
        feedbackFilters.sort = "newest";
      }
      const fbSearch = document.getElementById("feedback-search-input");
      if (fbSearch) {
        fbSearch.value = "";
        window.syncInputClearButton?.(fbSearch);
      }
      if (
        typeof feedbackCurrentTab !== "undefined" &&
        feedbackCurrentTab !== "board" &&
        typeof switchFeedbackTab === "function"
      ) {
        switchFeedbackTab("board");
      }
      if (hadFilters && typeof applyFeedbackFilters === "function") {
        applyFeedbackFilters();
      } else if (typeof syncFeedbackFilterUI === "function") {
        syncFeedbackFilterUI();
      }
    },
  },

  learn: {
    isDirty() {
      if (typeof learnState === "undefined") return false;
      const defaultCategory =
        typeof LEARN_DEFAULT_CATEGORY === "string"
          ? LEARN_DEFAULT_CATEGORY
          : "priority";
      const sumOpen = Boolean(
        document.getElementById("quiz-summary-view") &&
          !document
            .getElementById("quiz-summary-view")
            .classList.contains("hidden")
      );
      return Boolean(
        learnState.activeTab !== "learn" ||
          learnState.learnSubMode === "tricks" ||
          learnState.officeScope !== "all" ||
          learnState.categoryFilter !== defaultCategory ||
          learnState.officePickerOpenScope ||
          learnState.officePickerSort !== "az" ||
          learnState.fcActive ||
          learnState.quiz.active ||
          sumOpen
      );
    },
    reset() {
      const doReset = () => {
        const defaultCategory =
          typeof LEARN_DEFAULT_CATEGORY === "string"
            ? LEARN_DEFAULT_CATEGORY
            : "priority";
        if (typeof exitFlashcardSession === "function") {
          exitFlashcardSession(true);
        }
        if (typeof showQuizSetup === "function") showQuizSetup();
        learnState.learnSubMode = "flashcards";
        learnState.tricksRecallTest = false;
        learnState.officeScope = "all";
        learnState.categoryFilter = defaultCategory;
        learnState.officePickerSort = "az";
        learnState.masterySortLowest = true;
        learnState.masteryShowAllOffices = false;
        if (typeof closeLearnOfficePanels === "function") {
          closeLearnOfficePanels();
        }
        if (typeof resetLearnFlashcardDeck === "function") {
          resetLearnFlashcardDeck();
        }
        if (typeof switchLearnSubMode === "function") {
          switchLearnSubMode("flashcards", true);
        }
        if (typeof switchLearnTab === "function") switchLearnTab("learn");
        ["learn-category-chips", "quiz-category-chips"].forEach((id) => {
          const el = document.getElementById(id);
          if (el) el.scrollLeft = 0;
        });
      };

      if (learnState.quiz.active && typeof confirmExitQuiz === "function") {
        confirmExitQuiz(() => {
          doReset();
          finalizeViewReset("learn");
        });
        return "DEFERRED";
      }
      doReset();
    },
  },

  profile: {
    isDirty: () => isProfileEditFormDirty(),
    needsConfirm: () => isProfileEditFormDirty(),
    confirmTitle: "Discard Profile Edits?",
    confirmMessage:
      "Revert unsaved changes in Edit Profile Details back to your saved profile?",
    reset() {
      let cached = {};
      try {
        cached =
          JSON.parse(localStorage.getItem("dakmitra_cached_profile")) || {};
      } catch (_) {}

      const nameEl = document.getElementById("edit-profile-name");
      const mobEl = document.getElementById("edit-profile-mobile");
      const desigEl = document.getElementById("edit-profile-designation");
      const showMobEl = document.getElementById("edit-profile-show-mobile");

      if (nameEl) {
        nameEl.value =
          cached.name ||
          document.getElementById("profile-page-name")?.textContent?.trim() ||
          "";
        window.syncInputClearButton?.(nameEl);
      }
      if (mobEl) {
        mobEl.value = cached.mobile || "";
        window.syncInputClearButton?.(mobEl);
      }
      if (desigEl) {
        const rawDesig = cached.designation || "";
        const hasOpt = Array.from(desigEl.options).some(
          (o) => o.value === rawDesig && rawDesig !== ""
        );
        desigEl.value = hasOpt ? rawDesig : "";
      }
      if (showMobEl) showMobEl.checked = cached.show_mobile !== false;
      if (typeof hydrateEditProfileOfficePicker === "function") {
        hydrateEditProfileOfficePicker(cached);
      }
    },
  },

  superadmin: {
    isDirty() {
      if (typeof saState === "undefined") return false;
      return Boolean(
        saState.activeTab !== "controls" ||
          saState.bulkMode ||
          saState.expandedUserId !== null ||
          saState.userFilter !== "all" ||
          saState.alertFilter !== "open" ||
          saState.usageRange !== "set" ||
          saState.usageDatePanelOpen ||
          saState.usageInactiveOpen ||
          saState.usageSettingsOpen ||
          saState.dbPage > 0 ||
          document.getElementById("sa-users-search")?.value.trim() ||
          document.getElementById("sa-usage-users-search")?.value.trim() ||
          document.getElementById("sa-db-search")?.value.trim() ||
          hasUnsavedSuperadminCmsDraft()
      );
    },
    needsConfirm: () => hasUnsavedSuperadminCmsDraft(),
    confirmTitle: "Discard Unsaved CMS Edits?",
    confirmMessage:
      "Revert unsaved Controls & CMS inputs back to the live saved settings?",
    reset() {
      if (saState.bulkMode && typeof toggleSuperadminBulkMode === "function") {
        toggleSuperadminBulkMode(false);
      }
      saState.expandedUserId = null;
      saState.userFilter = "all";
      saState.alertFilter = "open";
      saState.usageRange = "set";
      saState.usageDatePanelOpen = false;
      saState.usageDateUiMode = null;
      saState.usageCustomDay = "";
      saState.usageCustomFrom = "";
      saState.usageCustomTo = "";
      saState.usageInactiveOpen = false;
      saState.usageSettingsOpen = false;
      saState.dbPage = 0;

      [
        "sa-usage-date-single",
        "sa-usage-date-from",
        "sa-usage-date-to",
      ].forEach((id) => {
        const el = document.getElementById(id);
        if (el) el.value = "";
      });

      ["sa-users-search", "sa-usage-users-search", "sa-db-search"].forEach(
        (id) => {
          const el = document.getElementById(id);
          if (el) {
            el.value = "";
            window.syncInputClearButton?.(el);
          }
        }
      );

      document
        .getElementById("sa-usage-settings-card")
        ?.classList.add("hidden");
      const usageRulesBtn = document.getElementById(
        "sa-usage-settings-toggle-btn"
      );
      if (usageRulesBtn) {
        usageRulesBtn.classList.remove("dm-btn-primary");
        usageRulesBtn.classList.add("dm-btn-secondary");
      }

      document.querySelectorAll("[data-sa-ufilter]").forEach((btn) => {
        btn.classList.toggle(
          "active",
          btn.getAttribute("data-sa-ufilter") === "all"
        );
      });
      document.querySelectorAll("[data-sa-afilter]").forEach((btn) => {
        btn.classList.toggle(
          "active",
          btn.getAttribute("data-sa-afilter") === "open"
        );
      });
      if (typeof syncSuperadminUsageRangeUI === "function") {
        syncSuperadminUsageRangeUI();
      }

      if (typeof syncSuperadminControlsUI === "function") {
        syncSuperadminControlsUI();
      }
      if (typeof syncSuperadminUsageSettingsUI === "function") {
        syncSuperadminUsageSettingsUI();
      }
      if (
        saState.activeTab !== "controls" &&
        typeof switchSuperadminTab === "function"
      ) {
        switchSuperadminTab("controls");
      }
    },
  },
};

function isActiveViewScrolled(viewId) {
  const selectors = VIEW_SCROLL_CONTAINERS[viewId] || [];
  for (let i = 0; i < selectors.length; i++) {
    const el = document.querySelector(selectors[i]);
    if (el && el.offsetParent !== null && el.scrollTop > 40) {
      return true;
    }
  }
  const activeHero = getActiveHeroController();
  return Boolean(activeHero && activeHero.isCollapsed());
}

function getActiveViewDirtyFlag(viewId) {
  const handler = VIEW_RESETTERS[viewId];
  if (!handler || typeof handler.isDirty !== "function") return false;
  try {
    return Boolean(handler.isDirty());
  } catch (_) {
    return false;
  }
}

function syncPageResetButton() {
  const viewId = getActiveResetViewId();
  const canMorph = RESET_TAB_VIEWS.has(viewId);
  const activeBtn = canMorph
    ? document.getElementById("bottom-nav-" + viewId)
    : null;

  document
    .querySelectorAll(".bottom-nav-item:not(.is-search-center)")
    .forEach((btn) => {
      captureBottomNavDefaults(btn);
      if (btn !== activeBtn) {
        clearBottomNavResetMode(btn);
      }
    });

  if (!activeBtn || !activeBtn.classList.contains("active")) {
    if (activeBtn) clearBottomNavResetMode(activeBtn);
    return;
  }

  // Keep reset visuals intact until the spin animation completes
  if (activeBtn.classList.contains("is-reset-spinning")) return;

  const dirty = getActiveViewDirtyFlag(viewId);
  const scrolled = isActiveViewScrolled(viewId);
  if (!dirty && !scrolled) {
    clearBottomNavResetMode(activeBtn);
    return;
  }

  const labelEl = activeBtn.querySelector(".bottom-nav-label");
  activeBtn.classList.add("is-reset-mode");
  if (labelEl && labelEl.textContent !== "Reset") {
    labelEl.textContent = "Reset";
  }
  activeBtn.title = dirty ? "Reset Page to Default" : "Back to Top";
  activeBtn.setAttribute(
    "aria-label",
    dirty ? "Reset current page to default state" : "Scroll back to top"
  );
}

function scheduleSyncPageResetButton() {
  if (_pageResetSyncRaf !== null) return;
  _pageResetSyncRaf = requestAnimationFrame(() => {
    _pageResetSyncRaf = null;
    syncPageResetButton();
  });
}

window.syncPageResetButton = syncPageResetButton;
window.scheduleSyncPageResetButton = scheduleSyncPageResetButton;

function finalizeViewReset(viewId, scrollOnly = false) {
  delete viewScrollMemory[viewId];
  const selectors = VIEW_SCROLL_CONTAINERS[viewId] || [];
  selectors.forEach((sel) => {
    const el = document.querySelector(sel);
    if (!el) return;
    if (scrollOnly && typeof el.scrollTo === "function") {
      el.scrollTo({ top: 0, left: 0, behavior: "smooth" });
    } else {
      el.scrollTop = 0;
      el.scrollLeft = 0;
    }
  });

  const isSearchView = viewId === "search";
  const activeHero = getActiveHeroController();
  activeHero?.setCollapsed(false, isSearchView, { fast: true });
  activeHero?.syncScrollPosition?.();

  if (isSearchView) {
    const searchInput = document.getElementById("search-input");
    if (searchInput) {
      try {
        searchInput.focus({ preventScroll: true });
      } catch (_) {
        searchInput.focus();
      }
    }
  }

  const btn = RESET_TAB_VIEWS.has(viewId)
    ? document.getElementById("bottom-nav-" + viewId)
    : null;
  if (btn && btn.classList.contains("active")) {
    if (_resetSpinTimer !== null) clearTimeout(_resetSpinTimer);
    captureBottomNavDefaults(btn);
    btn.classList.add("is-reset-mode");
    btn.classList.remove("is-reset-spinning");
    void btn.offsetWidth;
    btn.classList.add("is-reset-spinning");
    _resetSpinTimer = setTimeout(
      () => {
        _resetSpinTimer = null;
        btn.classList.remove("is-reset-spinning");
        syncPageResetButton();
      },
      scrollOnly ? 380 : 360
    );
  } else {
    syncPageResetButton();
  }

  if (navigator.vibrate) navigator.vibrate(18);
  if (!scrollOnly) {
    showToast("Page reset to default", "info");
  }
}

function resetCurrentView() {
  const viewId = getActiveResetViewId();
  const handler = VIEW_RESETTERS[viewId];
  const dirty = getActiveViewDirtyFlag(viewId);
  const scrolled = isActiveViewScrolled(viewId);

  if (!dirty) {
    if (scrolled) finalizeViewReset(viewId, true);
    return;
  }

  if (!handler || typeof handler.reset !== "function") return;

  const runReset = () => {
    if (typeof closeAllDirectoryActionTrays === "function") {
      closeAllDirectoryActionTrays();
    }
    if (typeof closeAllDropdowns === "function") closeAllDropdowns();

    const activeSection = document.getElementById("view-" + viewId);
    activeSection
      ?.querySelectorAll(".dm-has-admin-actions.is-actions-open")
      .forEach((el) => el.classList.remove("is-actions-open"));

    if (
      document.activeElement &&
      activeSection?.contains(document.activeElement) &&
      typeof document.activeElement.blur === "function"
    ) {
      document.activeElement.blur();
    }

    const res = handler.reset();
    if (res === "DEFERRED") return;
    finalizeViewReset(viewId, false);
  };

  if (typeof handler.needsConfirm === "function" && handler.needsConfirm()) {
    showCustomConfirm(
      handler.confirmTitle || "Reset Page?",
      handler.confirmMessage ||
        "Discard unsaved changes and reset this page to default?",
      "Reset Page",
      runReset,
      { tone: "danger" }
    );
    return;
  }

  runReset();
}

(function initPageResetAutoSync() {
  const dashboardEl = document.getElementById("dashboard-view");
  const lastScrolledPast = new WeakMap();
  const onInteraction = () => {
    if (!dashboardEl || dashboardEl.classList.contains("hidden")) return;
    scheduleSyncPageResetButton();
  };
  document.addEventListener("input", onInteraction, true);
  document.addEventListener("change", onInteraction, true);
  document.addEventListener("click", onInteraction, false);
  document.addEventListener(
    "scroll",
    (e) => {
      if (!dashboardEl || dashboardEl.classList.contains("hidden")) return;
      const t = e.target;
      if (!(t instanceof Element) || !dashboardEl.contains(t)) return;
      const past = t.scrollTop > 40;
      if (past) {
        const activeId = getActiveResetViewId();
        if (
          !RESET_TAB_VIEWS.has(activeId) ||
          document
            .getElementById("bottom-nav-" + activeId)
            ?.classList.contains("is-reset-mode")
        ) {
          lastScrolledPast.set(t, true);
          return;
        }
      } else if (lastScrolledPast.get(t) === false) {
        return;
      }
      lastScrolledPast.set(t, past);
      scheduleSyncPageResetButton();
    },
    { capture: true, passive: true }
  );
})();

// --- NATIVE ANDROID OVERSCROLL STRETCH (MAIN APP VIEWS) ---
(function initOverscrollStretch() {
  const MAX_STRETCH = 0.08; // Responsive Android 12+ ~8% max vertical stretch
  const RESISTANCE = 250;
  const DEADZONE_PX = 8;
  const HAPTIC_THRESHOLD_PX = 18;
  const RELEASE_MS = 450;

  const CONTAINER_SELECTOR = Array.from(
    new Set(Object.values(VIEW_SCROLL_CONTAINERS).flat().concat(["#auth-view"]))
  ).join(", ");

  let state = null;
  let releaseTimer = null;
  let activeTargets = [];

  function prefersReducedMotion() {
    return Boolean(
      window.matchMedia &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches
    );
  }

  function hasBlockingOverlay() {
    return Boolean(
      document.querySelector(".modal-overlay.show") ||
        document.getElementById("sidebar")?.classList.contains("open") ||
        document
          .getElementById("directory-floating-bar")
          ?.classList.contains("open")
    );
  }

  function hasNestedVerticalScroller(target, boundaryEl) {
    let el = target instanceof Element ? target : target?.parentElement;
    while (el && el !== boundaryEl) {
      const st = getComputedStyle(el);
      if (
        (st.overflowY === "auto" || st.overflowY === "scroll") &&
        el.scrollHeight > el.clientHeight + 2
      ) {
        return true;
      }
      el = el.parentElement;
    }
    return false;
  }

  function hasMoreInfiniteScroll(container) {
    if (!container) return false;
    const id = container.id;
    if (id === "results-display-area") {
      return Boolean(document.getElementById("search-sentinel"));
    }
    if (id === "directory-display-area") {
      return Boolean(
        typeof directoryFilteredData !== "undefined" &&
          typeof getDirectoryBatchSize === "function" &&
          directoryCurrentPage * getDirectoryBatchSize() <
            directoryFilteredData.length
      );
    }
    if (id === "approvals-display-area") {
      return Boolean(
        (typeof approvalsHasMore !== "undefined" && approvalsHasMore) ||
          (typeof isApprovalsLoading !== "undefined" && isApprovalsLoading)
      );
    }
    if (id === "feedback-display-area") {
      return Boolean(
        (typeof feedbackHasMore !== "undefined" && feedbackHasMore) ||
          (typeof isFeedbackLoading !== "undefined" && isFeedbackLoading)
      );
    }
    return false;
  }

  function collectStretchTargets(container) {
    const out = [];
    const children = container.children;
    for (let i = 0; i < children.length; i++) {
      const el = children[i];
      if (
        el.classList.contains("hidden") ||
        el.getAttribute("aria-hidden") === "true"
      ) {
        continue;
      }
      const st = getComputedStyle(el);
      if (
        st.display === "none" ||
        st.position === "fixed" ||
        st.position === "sticky"
      ) {
        continue;
      }
      if (el.querySelector(".sa-bulk-action-bar:not(.hidden)")) {
        return [];
      }
      out.push({ el, baseTop: el.getBoundingClientRect().top });
    }
    return out;
  }

  function clearTargetsImmediately() {
    clearTimeout(releaseTimer);
    releaseTimer = null;
    for (let i = 0; i < activeTargets.length; i++) {
      const el = activeTargets[i].el;
      el.classList.remove(
        "dm-overscroll-target",
        "dm-overscroll-dragging",
        "dm-overscroll-releasing"
      );
      el.style.transform = "";
      el.style.transformOrigin = "";
    }
    activeTargets = [];
  }

  function applyStretchScale(targets, anchorY, scale) {
    const deltaScale = scale - 1;
    for (let i = 0; i < targets.length; i++) {
      const { el, baseTop } = targets[i];
      const shiftY = deltaScale * (baseTop - anchorY);
      el.style.transform = `translate3d(0, ${shiftY.toFixed(
        2
      )}px, 0) scaleY(${scale.toFixed(4)})`;
    }
  }

  function releaseStretch(instant = false) {
    if (!state) return;
    const st = state;
    state = null;

    if (st.rafId) {
      cancelAnimationFrame(st.rafId);
      st.rafId = null;
    }

    if (!st.active || st.targets.length === 0) {
      clearTargetsImmediately();
      return;
    }

    if (instant) {
      clearTargetsImmediately();
      return;
    }

    for (let i = 0; i < st.targets.length; i++) {
      const el = st.targets[i].el;
      el.classList.remove("dm-overscroll-dragging");
      el.classList.add("dm-overscroll-releasing");
      el.style.transform = "translate3d(0, 0, 0) scaleY(1)";
    }

    clearTimeout(releaseTimer);
    releaseTimer = setTimeout(clearTargetsImmediately, RELEASE_MS);
  }

  document.addEventListener(
    "touchstart",
    (e) => {
      if (activeTargets.length > 0) clearTargetsImmediately();
      state = null;

      if (prefersReducedMotion() || e.touches.length !== 1) return;
      if (hasBlockingOverlay()) return;
      if (!(e.target instanceof Element)) return;
      if (
        e.target.closest(
          'input[type="range"], select, .autocomplete-dropdown.show, .learn-office-panel, #fc-active-view, #crop-stage, #lightbox-stage, #refv-viewport, .sa-bulk-action-bar'
        )
      ) {
        return;
      }

      const container = e.target.closest(CONTAINER_SELECTOR);
      if (!container) return;

      const atTop = container.scrollTop <= 2;
      const atBottom =
        container.scrollTop + container.clientHeight >=
        container.scrollHeight - 2;
      if (!atTop && !atBottom) return;

      const touch = e.touches[0];
      state = {
        container,
        target: e.target,
        startedAtTop: atTop,
        startedAtBottom: atBottom,
        startX: touch.clientX,
        startY: touch.clientY,
        edgeAnchorY: touch.clientY,
        edge: null, // "top" | "bottom"
        active: false,
        cancelled: false,
        hapticFired: false,
        anchorViewportY: 0,
        targets: [],
        pendingPull: 0,
        rafId: null,
      };
    },
    { passive: true }
  );

  document.addEventListener(
    "touchmove",
    (e) => {
      if (!state || state.cancelled) return;
      if (e.touches.length !== 1) {
        releaseStretch(false);
        return;
      }

      const touch = e.touches[0];
      const dx = touch.clientX - state.startX;
      const dy = touch.clientY - state.startY;
      const c = state.container;

      if (!state.active) {
        if (Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy) * 1.15) {
          state.cancelled = true;
          return;
        }

        const pullFromAnchor = touch.clientY - state.edgeAnchorY;
        if (Math.abs(pullFromAnchor) < DEADZONE_PX) return;

        if (Math.abs(dy) <= Math.abs(dx) * 1.35) {
          state.cancelled = true;
          return;
        }

        // Scrolling away from an edge -> cancel immediately so native fling stays 100% compositor-driven
        if (
          (pullFromAnchor > 0 && !state.startedAtTop) ||
          (pullFromAnchor < 0 && !state.startedAtBottom)
        ) {
          state.cancelled = true;
          return;
        }

        const atTop = c.scrollTop <= 2;
        const atBottom = c.scrollTop + c.clientHeight >= c.scrollHeight - 2;

        let edge = null;
        if (pullFromAnchor > 0 && atTop) {
          if (hasNestedVerticalScroller(state.target, c)) {
            state.cancelled = true;
            return;
          }
          // Yield to collapsible hero reveal only when a top pull will expand it
          if (c.id !== "auth-view") {
            const hero = getActiveHeroController();
            if (
              hero &&
              (hero.shouldYieldTopOverscroll
                ? hero.shouldYieldTopOverscroll(state.startY, c)
                : hero.isCollapsed())
            ) {
              state.cancelled = true;
              return;
            }
          }
          edge = "top";
        } else if (pullFromAnchor < 0 && atBottom) {
          if (
            hasMoreInfiniteScroll(c) ||
            hasNestedVerticalScroller(state.target, c)
          ) {
            state.cancelled = true;
            return;
          }
          edge = "bottom";
        } else {
          state.cancelled = true;
          return;
        }

        const targets = collectStretchTargets(c);
        if (targets.length === 0) {
          state.cancelled = true;
          return;
        }
        if (c.style.overscrollBehaviorY !== "none") {
          c.style.overscrollBehaviorY = "none";
        }

        const rect = c.getBoundingClientRect();
        state.edge = edge;
        state.active = true;
        state.anchorViewportY = edge === "top" ? rect.top : rect.bottom;
        state.targets = targets;
        activeTargets = targets;

        for (let i = 0; i < targets.length; i++) {
          const el = targets[i].el;
          el.classList.add("dm-overscroll-target", "dm-overscroll-dragging");
          el.classList.remove("dm-overscroll-releasing");
          el.style.transformOrigin = "50% 0%";
        }
      }

      const leftEdge =
        (state.edge === "top" && c.scrollTop > 1) ||
        (state.edge === "bottom" &&
          c.scrollTop + c.clientHeight < c.scrollHeight - 2);

      if (leftEdge) {
        releaseStretch(false);
        return;
      }

      const rawPull =
        state.edge === "top"
          ? touch.clientY - state.edgeAnchorY - DEADZONE_PX
          : state.edgeAnchorY - touch.clientY - DEADZONE_PX;

      if (rawPull <= 0) {
        // User reversed direction back into normal scroll range
        applyStretchScale(state.targets, state.anchorViewportY, 1);
        clearTargetsImmediately();
        state.active = false;
        state.edge = null;
        state.targets = [];
        state.edgeAnchorY = touch.clientY;
        return;
      }

      if (!state.hapticFired && rawPull >= HAPTIC_THRESHOLD_PX) {
        state.hapticFired = true;
        if (navigator.vibrate) navigator.vibrate(10);
      }

      state.pendingPull = rawPull;
      if (state.rafId !== null) return;

      const capturedState = state;
      capturedState.rafId = requestAnimationFrame(() => {
        capturedState.rafId = null;
        if (!state || state !== capturedState || !state.active) return;
        const stretch =
          MAX_STRETCH * (1 - Math.exp(-state.pendingPull / RESISTANCE));
        applyStretchScale(state.targets, state.anchorViewportY, 1 + stretch);
      });
    },
    { passive: true }
  );

  document.addEventListener("touchend", () => releaseStretch(false), {
    passive: true,
  });
  document.addEventListener("touchcancel", () => releaseStretch(false), {
    passive: true,
  });
  window.addEventListener("blur", () => releaseStretch(true));
})();

// --- AUTOMATIC BUTTON TEXT AUTO-FIT (SMALL PHONES & LARGE ANDROID SYSTEM FONTS) ---
(function initAutoFitButtonText() {
  const FIT_BTN_SELECTOR = [
    ".dm-btn",
    ".btn-save-profile",
    ".btn:not(.search-action-btn)",
    ".auth-segmented-tabs .tab-btn",
    ".contrib-guide-pill",
    ".learn-lb-sort-pill",
    ".learn-nav-btn",
    ".batch-ref-picker-btn",
    ".directory-floating-bar .toolbar-btn",
    ".lightbox-pill-btn",
    ".search-office-btn",
    ".ask-ai-bottom-btn",
  ].join(", ");

  const measureRange = document.createRange();
  let fitTimer = null;
  let fitRafId = null;
  const pendingRoots = new Set();

  function measureButtonOverflowPx(btn, padL, padR) {
    let overflow = Math.max(0, btn.scrollWidth - btn.clientWidth);

    const bRect = btn.getBoundingClientRect();
    const tScale = btn.offsetWidth > 0 ? bRect.width / btn.offsetWidth : 1;
    const safeLeft = bRect.left + padL * tScale;
    const safeRight = bRect.right - padR * tScale;
    const safeWidth = Math.max(16, safeRight - safeLeft);

    if (btn.childNodes.length > 0) {
      try {
        measureRange.selectNodeContents(btn);
        const rRect = measureRange.getBoundingClientRect();
        if (rRect.width > 0) {
          const rangeOver =
            Math.max(
              0,
              safeLeft - rRect.left,
              rRect.right - safeRight,
              rRect.width - safeWidth
            ) / Math.max(0.1, tScale);
          if (rangeOver > overflow) overflow = rangeOver;
        }
      } catch (_) {}
    }

    const spans = btn.querySelectorAll("span");
    for (let i = 0; i < spans.length; i++) {
      const s = spans[i];
      if (s.clientWidth > 0 && s.scrollWidth > s.clientWidth + 1) {
        const spanOver = s.scrollWidth - s.clientWidth;
        if (spanOver > overflow) overflow = spanOver;
      }
    }

    return overflow;
  }

  function restoreOriginalFontSize(btn) {
    if (btn.dataset.dmOrigFs === undefined) {
      btn.dataset.dmOrigFs = btn.style.getPropertyValue("font-size") || "";
      btn.dataset.dmOrigFsPri =
        btn.style.getPropertyPriority("font-size") || "";
    }
    if (btn.dataset.dmOrigFs) {
      btn.style.setProperty(
        "font-size",
        btn.dataset.dmOrigFs,
        btn.dataset.dmOrigFsPri
      );
    } else {
      btn.style.removeProperty("font-size");
    }
    btn.classList.remove("dm-btn-ellipsize");
    delete btn.dataset.dmFitted;
  }

  function hasFastButtonOverflow(btn) {
    if (btn.scrollWidth > btn.clientWidth + 1) return true;
    const spans = btn.querySelectorAll("span");
    for (let i = 0; i < spans.length; i++) {
      const s = spans[i];
      if (s.clientWidth > 0 && s.scrollWidth > s.clientWidth + 1) return true;
    }
    return false;
  }

  function fitSingleButton(btn) {
    if (!btn || !btn.isConnected) return;
    const width = btn.offsetWidth;
    if (width <= 0 || btn.offsetHeight <= 0) return;

    const text = (btn.textContent || "").trim();
    if (!text) return;

    const sig = `${width}|${text}`;
    if (btn._dmFitSig === sig) return;

    // Fast read-only exit: avoid style writes & forced layout when button already fits
    if (btn.dataset.dmFitted !== "1" && !hasFastButtonOverflow(btn)) {
      btn._dmFitSig = sig;
      return;
    }

    if (btn.dataset.dmFitted === "1") {
      restoreOriginalFontSize(btn);
    }

    const cs = getComputedStyle(btn);
    const baseSize = parseFloat(cs.fontSize) || 14;
    const padL = parseFloat(cs.paddingLeft) || 0;
    const padR = parseFloat(cs.paddingRight) || 0;
    const availW = Math.max(20, btn.clientWidth - padL - padR);

    let overflow = measureButtonOverflowPx(btn, padL, padR);
    if (overflow <= 1) {
      btn._dmFitSig = sig;
      return;
    }

    if (btn.dataset.dmOrigFs === undefined) {
      btn.dataset.dmOrigFs = btn.style.getPropertyValue("font-size") || "";
      btn.dataset.dmOrigFsPri =
        btn.style.getPropertyPriority("font-size") || "";
    }

    const minSize = Math.max(9.5, Math.min(10.5, baseSize * 0.72));
    const neededW = availW + overflow;
    let size = Math.max(
      minSize,
      Math.floor(((baseSize * availW) / neededW) * 2) / 2
    );

    btn.dataset.dmFitted = "1";
    btn.style.setProperty("font-size", `${size}px`, "important");
    overflow = measureButtonOverflowPx(btn, padL, padR);

    let guard = 0;
    while (overflow > 1 && size > minSize && guard < 10) {
      size = Math.max(minSize, size - 0.5);
      btn.style.setProperty("font-size", `${size}px`, "important");
      overflow = measureButtonOverflowPx(btn, padL, padR);
      guard++;
    }

    if (overflow > 1) {
      btn.classList.add("dm-btn-ellipsize");
    }

    btn._dmFitSig = `${btn.offsetWidth}|${text}`;
  }

  function fitButtonsInRoot(root = document.body) {
    if (!root) return;
    if (root.nodeType === 1 && root.matches?.(FIT_BTN_SELECTOR)) {
      fitSingleButton(root);
    }
    if (typeof root.querySelectorAll === "function") {
      const list = root.querySelectorAll(FIT_BTN_SELECTOR);
      for (let i = 0; i < list.length; i++) {
        fitSingleButton(list[i]);
      }
    }
  }

  function flushPendingFits() {
    fitRafId = null;
    const roots = Array.from(pendingRoots);
    pendingRoots.clear();

    if (roots.includes(document.body)) {
      fitButtonsInRoot(document.body);
      return;
    }
    for (let i = 0; i < roots.length; i++) {
      if (roots[i]?.isConnected) fitButtonsInRoot(roots[i]);
    }
  }

  function scheduleFitButtons(root = document.body, delayMs = 40) {
    pendingRoots.add(root || document.body);
    clearTimeout(fitTimer);
    fitTimer = setTimeout(() => {
      fitTimer = null;
      if (fitRafId !== null) return;
      fitRafId = requestAnimationFrame(flushPendingFits);
    }, delayMs);
  }

  window.fitButtonText = (root = document.body) => scheduleFitButtons(root, 0);

  const observer = new MutationObserver((mutations) => {
    let touchedRoot = null;
    for (let i = 0; i < mutations.length; i++) {
      const m = mutations[i];
      if (m.type === "attributes") {
        const t = m.target;
        if (
          t?.classList?.contains("show") ||
          t?.classList?.contains("open") ||
          t?.classList?.contains("active")
        ) {
          touchedRoot = t;
          break;
        }
      } else if (m.type === "characterData") {
        const btn = m.target.parentElement?.closest?.(FIT_BTN_SELECTOR);
        if (btn) {
          btn._dmFitSig = "";
          touchedRoot = btn;
          break;
        }
      } else if (m.type === "childList" && m.addedNodes.length > 0) {
        const parentBtn = m.target?.closest?.(FIT_BTN_SELECTOR);
        if (parentBtn) {
          parentBtn._dmFitSig = "";
          touchedRoot = parentBtn;
          break;
        }
        for (let j = 0; j < m.addedNodes.length; j++) {
          const n = m.addedNodes[j];
          if (
            n.nodeType === 1 &&
            (n.matches?.(FIT_BTN_SELECTOR) ||
              n.querySelector?.(FIT_BTN_SELECTOR))
          ) {
            touchedRoot = m.target;
            break;
          }
        }
        if (touchedRoot) break;
      }
    }

    if (touchedRoot) {
      scheduleFitButtons(touchedRoot, 45);
    }
  });

  observer.observe(document.body, {
    childList: true,
    subtree: true,
    characterData: true,
    attributes: true,
    attributeFilter: ["class"],
  });

  window.addEventListener("resize", () => {
    document.querySelectorAll(FIT_BTN_SELECTOR).forEach((btn) => {
      btn._dmFitSig = "";
    });
    scheduleFitButtons(document.body, 80);
  });

  const scheduleIdleBodyFit = (delayMs = 450) => {
    setTimeout(() => {
      const run = window.requestIdleCallback || ((cb) => setTimeout(cb, 0));
      run(() => scheduleFitButtons(document.body, 0));
    }, delayMs);
  };

  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => {
      document.querySelectorAll(FIT_BTN_SELECTOR).forEach((btn) => {
        btn._dmFitSig = "";
      });
      scheduleIdleBodyFit(120);
    });
  }

  scheduleIdleBodyFit(600);
})();
