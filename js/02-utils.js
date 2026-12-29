// =========================================================
// 02-UTILS.JS — Helpers, Storage, Network, Toasts & Dialogs
// =========================================================

// --- LAZY XLSX LOADER ---
let xlsxLoadPromise = null;
function ensureXLSXLoaded() {
  if (window.XLSX) return Promise.resolve(window.XLSX);
  if (!xlsxLoadPromise) {
    xlsxLoadPromise = new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = "https://cdn.jsdelivr.net/npm/xlsx/dist/xlsx.full.min.js";
      s.onload = () => resolve(window.XLSX);
      s.onerror = () => {
        xlsxLoadPromise = null;
        reject(new Error("Failed to load Excel library."));
      };
      document.head.appendChild(s);
    });
  }
  return xlsxLoadPromise;
}

// --- SAFE STORAGE & ESCAPING ---
function getSafeStorage(key) {
  try {
    return JSON.parse(localStorage.getItem(key)) || [];
  } catch (e) {
    console.warn(`Resetting corrupted storage for ${key}`);
    return [];
  }
}

function clearAllCachedRecordHistories() {
  try {
    const keys = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith("dakmitra_history_")) keys.push(k);
    }
    keys.forEach((k) => localStorage.removeItem(k));
  } catch (_) {}
}

function escapeHTML(str) {
  if (str === null || str === undefined) return "";
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function escapeForOnclick(str) {
  if (str === null || str === undefined) return "";
  return String(str)
    .replace(/\\/g, "\\\\")
    .replace(/'/g, "\\'")
    .replace(/"/g, "&quot;")
    .replace(/\r/g, "\\r")
    .replace(/\n/g, "\\n")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

// --- SHARED MONOCHROME CHROME SVGS ---
const DM_ICONS = {
  search: `<svg class="dm-inline-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line></svg>`,
  sliders: `<svg class="dm-inline-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="4" y1="21" x2="4" y2="14"></line><line x1="4" y1="10" x2="4" y2="3"></line><line x1="12" y1="21" x2="12" y2="12"></line><line x1="12" y1="8" x2="12" y2="3"></line><line x1="20" y1="21" x2="20" y2="16"></line><line x1="20" y1="12" x2="20" y2="3"></line><line x1="1" y1="14" x2="7" y2="14"></line><line x1="9" y1="8" x2="15" y2="8"></line><line x1="17" y1="16" x2="23" y2="16"></line></svg>`,
  clock: `<svg class="dm-inline-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline></svg>`,
  office: `<svg class="dm-inline-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="2" width="16" height="20" rx="2" ry="2"></rect><path d="M9 22v-4h6v4"></path><path d="M8 6h.01"></path><path d="M16 6h.01"></path><path d="M12 6h.01"></path><path d="M12 10h.01"></path></svg>`,
  pin: `<svg class="dm-inline-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path><circle cx="12" cy="10" r="3"></circle></svg>`,
  copy: `<svg class="dm-inline-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>`,
  download: `<svg class="dm-inline-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line></svg>`,
  duplicates: `<svg class="dm-inline-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="8" y="8" width="13" height="13" rx="2"></rect><path d="M5 16H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v1"></path></svg>`,
  thumbUp: `<svg class="dm-inline-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 9V5a3 3 0 0 0-3-3l-4 9v11h11.28a2 2 0 0 0 2-1.7l1.38-9a2 2 0 0 0-2-2.3zM7 22H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h3"></path></svg>`,
  thumbDown: `<svg class="dm-inline-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 15v4a3 3 0 0 0 3 3l4-9V2H5.72a2 2 0 0 0-2 1.7l-1.38 9a2 2 0 0 0 2 2.3zm7-13h2.67A2.31 2.31 0 0 1 22 4v7a2.31 2.31 0 0 1-2.33 2H17"></path></svg>`,
  save: `<svg class="dm-inline-ico dm-ico-save" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9.5" fill="currentColor" fill-opacity="0.14" stroke="none"></circle><path d="M21.5 11.2V12a9.5 9.5 0 1 1-5.63-8.68"></path><polyline points="21.5 4.5 12 14 9 11"></polyline></svg>`,
  excel: `<svg class="dm-inline-ico dm-ico-excel" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4v2H3V7z" fill="currentColor" fill-opacity="0.18" stroke="none"></path><rect x="3" y="3" width="18" height="18" rx="4"></rect><path d="M3 9h18"></path><path d="M9 21V9"></path><path d="M3 15h18"></path></svg>`,
  stats: `<svg class="dm-inline-ico dm-ico-stats" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 17 9 11.5l4 3.5 7.5-8.5V19.5H3.5Z" fill="currentColor" fill-opacity="0.14" stroke="none"></path><polyline points="3.5 17 9 11.5 13 15 20.5 6.5"></polyline><polyline points="16.5 6.5 20.5 6.5 20.5 10.5"></polyline><line x1="3.5" y1="20" x2="20.5" y2="20" stroke-opacity="0.4"></line></svg>`,
  empId: `<svg class="dm-inline-ico" style="width: 13px; height: 13px; opacity: 0.76; vertical-align: -2px;" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"></rect><line x1="7" y1="10" x2="17" y2="10"></line><line x1="7" y1="14" x2="13" y2="14"></line></svg>`,
  fav: `<svg class="dm-inline-ico dm-ico-fav" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 17.27L18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z"></path></svg>`,
};

// --- BACKGROUND "LIE-FI" DETECTOR (Use ONLY for silent reconnect / wake-up) ---
async function checkActualInternet(timeoutMs = 2500) {
  if (!navigator.onLine) return false;

  const probe = async (url) => {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
    try {
      await fetch(url, {
        method: "HEAD",
        mode: "no-cors",
        cache: "no-store",
        signal: controller.signal,
      });
      return true;
    } catch (_) {
      return false;
    } finally {
      clearTimeout(timeoutId);
    }
  };

  if (await probe("https://clients3.google.com/generate_204")) return true;
  if (typeof SUPABASE_URL === "string" && SUPABASE_URL) {
    return await probe(SUPABASE_URL);
  }
  return false;
}

function isNetworkError(err) {
  if (!navigator.onLine) return true;
  const msg = String(err?.message || err || "").toLowerCase();
  return (
    msg.includes("failed to fetch") ||
    msg.includes("networkerror") ||
    msg.includes("network request failed") ||
    msg.includes("load failed") ||
    msg.includes("err_internet") ||
    msg.includes("err_name_not_resolved") ||
    msg.includes("aborted")
  );
}

// --- UNIFIED OFFLINE TOAST & CHECK HELPER ---
let lastOfflineToastTime = 0;
let hasShownPassiveOfflineToast = false;

window.addEventListener("online", () => {
  hasShownPassiveOfflineToast = false;
});

function showOfflineToast(
  extraMsg = "Using cached version.",
  isActiveAction = false
) {
  if (!isActiveAction && hasShownPassiveOfflineToast) return;

  const now = Date.now();
  if (now - lastOfflineToastTime < 2000) return;
  lastOfflineToastTime = now;

  if (!isActiveAction) hasShownPassiveOfflineToast = true;
  showToast(`📴 No internet connection. ${extraMsg}`);
}

// For DB writes/actions: block if offline, and ensure Supabase SDK is ready after an offline boot
async function ensureOnline(
  offlineMsg = "Using cached version.",
  isActiveAction = true
) {
  if (!navigator.onLine) {
    showOfflineToast(offlineMsg, isActiveAction);
    return false;
  }
  hasShownPassiveOfflineToast = false;
  try {
    const client = await ensureSupabaseReady();
    if (!client) {
      showOfflineToast(offlineMsg, isActiveAction);
      return false;
    }
  } catch (_) {
    showOfflineToast(offlineMsg, isActiveAction);
    return false;
  }
  return true;
}

// --- SEMANTIC FROSTED-GLASS TOASTS ---

let toastTimer = null;
let toastRafId = null;
let toastClickBound = false;

function hideToast() {
  clearTimeout(toastTimer);
  toastTimer = null;
  if (toastRafId !== null) {
    cancelAnimationFrame(toastRafId);
    toastRafId = null;
  }
  const toastEl = document.getElementById("toast");
  if (toastEl) toastEl.classList.remove("show");
}

function detectToastType(message) {
  const msg = String(message || "");
  if (
    /[✅🎉✨📥📋✉️]|\b(success|saved|updated|copied|exported|added|created|up to date)\b/i.test(
      msg
    )
  ) {
    return "success";
  }
  if (
    /[❌🗑️]|\b(error|failed|deleted|removed|denied|expired|invalid)\b/i.test(
      msg
    )
  ) {
    return "error";
  }
  if (
    /[⚠️📴⭐⏹️]|\b(offline|no internet|warning|stopped|please|not found)\b/i.test(
      msg
    )
  ) {
    return "warning";
  }
  return "info";
}

function showToast(message, type = null) {
  const toastEl = document.getElementById("toast");
  if (!toastEl) return;

  if (!toastClickBound) {
    toastClickBound = true;
    toastEl.addEventListener("click", hideToast);
  }

  clearTimeout(toastTimer);
  toastTimer = null;
  if (toastRafId !== null) {
    cancelAnimationFrame(toastRafId);
    toastRafId = null;
  }

  const resolvedType = type || detectToastType(message);
  toastEl.className = `toast toast-${resolvedType}`;
  toastEl.textContent = message;

  toastRafId = requestAnimationFrame(() => {
    toastRafId = null;
    toastEl.classList.add("show");
    toastTimer = setTimeout(hideToast, 3000);
    window.scheduleSyncPageResetButton?.();
  });

  if (Date.now() - (_dmSensory.lastFeedbackAt || 0) > 250) {
    const fbType =
      resolvedType === "error"
        ? "error"
        : resolvedType === "warning"
        ? "warning"
        : resolvedType === "success"
        ? "success"
        : "tap";
    dmFeedback(fbType);
  }
}

// --- UNIFIED BUTTON LOADING / SUCCESS STATE HELPER ---
function setButtonState(btn, state, label = "") {
  if (!btn) return;
  if (!btn.dataset.originalHtml) {
    btn.dataset.originalHtml = btn.innerHTML;
  }

  btn.classList.remove("is-loading", "is-success");

  if (state === "loading") {
    btn.disabled = true;
    btn.classList.add("is-loading");
    btn.innerHTML = `<div class="btn-spinner"></div><span>${escapeHTML(
      label || "Working..."
    )}</span>`;
  } else if (state === "success") {
    btn.disabled = true;
    btn.classList.add("is-success");
    btn.innerHTML = `
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
        <polyline class="checkmark-path" points="20 6 9 17 4 12"></polyline>
      </svg>
      <span>${escapeHTML(label || "Done!")}</span>
    `;
  } else {
    btn.disabled = false;
    btn.innerHTML = label || btn.dataset.originalHtml;
  }
}

// --- CUSTOM CONFIRM & ALERT MODALS ---
const CONFIRM_TONE_PRESETS = {
  danger: {
    cardCls: "delete-modal-card",
    iconCls: "danger",
    btnCls: "dm-btn-danger",
    iconSvg: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"></path><line x1="12" y1="9" x2="12" y2="13"></line><line x1="12" y1="17" x2="12.01" y2="17"></line></svg>`,
  },
  primary: {
    cardCls: "",
    iconCls: "",
    btnCls: "dm-btn-primary",
    iconSvg: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="17 8 12 3 7 8"></polyline><line x1="12" y1="3" x2="12" y2="15"></line></svg>`,
  },
  priority: {
    cardCls: "priority-modal-card",
    iconCls: "priority",
    btnCls: "dm-btn-priority",
    iconSvg: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"></polygon></svg>`,
  },
  verify: {
    cardCls: "verify-modal-card",
    iconCls: "verify",
    btnCls: "dm-btn-success",
    iconSvg: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>`,
  },
};

function showCustomConfirm(
  title,
  message,
  confirmText,
  onConfirmCallback,
  options = {}
) {
  if (
    document.activeElement &&
    typeof document.activeElement.blur === "function"
  ) {
    document.activeElement.blur();
  }

  const tone = CONFIRM_TONE_PRESETS[options.tone] ? options.tone : "danger";
  const preset = CONFIRM_TONE_PRESETS[tone];
  const hasRichBody = Boolean(options.bodyHtml);

  const overlayEl = document.getElementById("confirm-modal-overlay");
  const cardEl = document.getElementById("confirm-modal-card");
  const iconEl = document.getElementById("confirm-modal-icon");
  const titleEl = document.getElementById("confirm-modal-title");
  const msgEl = document.getElementById("confirm-modal-message");
  const bodyEl = document.getElementById("confirm-modal-body");
  const cancelBtn = document.getElementById("confirm-modal-cancel");
  const submitBtn = document.getElementById("confirm-modal-submit");

  if (cardEl) {
    cardEl.className = [
      "modal-card",
      preset.cardCls,
      hasRichBody ? "is-rich" : "",
    ]
      .filter(Boolean)
      .join(" ");
  }

  if (iconEl) {
    iconEl.className = ["dm-icon-badge", preset.iconCls]
      .filter(Boolean)
      .join(" ");
    iconEl.innerHTML = options.iconSvg || preset.iconSvg;
  }

  if (titleEl) titleEl.textContent = title || "Confirm Action";

  if (msgEl) {
    const cleanMsg = String(message || "").trim();
    msgEl.textContent = cleanMsg;
    msgEl.classList.toggle("hidden", !cleanMsg);
  }

  if (bodyEl) {
    if (hasRichBody) {
      bodyEl.innerHTML = options.bodyHtml;
      bodyEl.classList.remove("hidden");
      bodyEl.scrollTop = 0;
    } else {
      bodyEl.innerHTML = "";
      bodyEl.classList.add("hidden");
    }
  }

  if (cancelBtn) {
    cancelBtn.textContent = options.cancelText || "Cancel";
  }

  const newSubmitBtn = submitBtn.cloneNode(true);
  newSubmitBtn.className = `dm-btn ${preset.btnCls}`;
  newSubmitBtn.style.flex = "1";
  newSubmitBtn.disabled = false;
  newSubmitBtn.textContent = confirmText || "Confirm";
  submitBtn.parentNode.replaceChild(newSubmitBtn, submitBtn);

  newSubmitBtn.addEventListener("click", () => {
    if (newSubmitBtn.disabled) return;
    closeConfirmModal();
    if (typeof onConfirmCallback === "function") {
      onConfirmCallback();
    }
  });

  if (typeof options.onReady === "function") {
    options.onReady({ bodyEl, submitBtn: newSubmitBtn, overlayEl });
  }

  overlayEl?.classList.add("show");
  dmFeedback(tone === "danger" ? "warning" : "tap");
}

function closeConfirmModal() {
  document.getElementById("confirm-modal-overlay")?.classList.remove("show");
}

function showCustomAlert(title, message, icon = "⚠️") {
  document.getElementById("alert-modal-icon").textContent = icon;
  document.getElementById("alert-modal-title").textContent = title;
  document.getElementById("alert-modal-message").textContent = message;
  document.getElementById("alert-modal-overlay").classList.add("show");

  dmFeedback("warning");
}

function closeAlertModal() {
  document.getElementById("alert-modal-overlay").classList.remove("show");
}

// Override browser's default alert with the custom modal
window.alert = function (message) {
  showCustomAlert("System Alert", message, "🔔");
};

// --- SHARED AUTOCOMPLETE DROPDOWN TIMERS ---
let dropdownCloseTimer = null;

function scheduleCloseDropdowns(delay = 200) {
  clearTimeout(dropdownCloseTimer);
  dropdownCloseTimer = setTimeout(() => {
    closeAllDropdowns();
  }, delay);
}

function cancelCloseDropdowns() {
  clearTimeout(dropdownCloseTimer);
  dropdownCloseTimer = null;
}

function closeAllDropdowns() {
  document
    .querySelectorAll(".autocomplete-dropdown.show")
    .forEach((el) => el.classList.remove("show"));
}

// --- STRICT SELECT-ONLY OFFICE / BO COMBOBOX HELPERS ---
function isOfficeInputLocked(inputEl) {
  return Boolean(inputEl && inputEl.dataset.officeLocked === "1");
}

function getLockedOfficeInputValue(inputOrId) {
  const el =
    typeof inputOrId === "string"
      ? document.getElementById(inputOrId)
      : inputOrId;
  if (!el || el.dataset.officeLocked !== "1") return "";
  return String(el.value || "").trim();
}

function setOfficeInputLocked(
  inputEl,
  locked,
  value = null,
  clearBtnEl = null
) {
  if (!inputEl) return;
  if (inputEl._officeBlurTimer) {
    clearTimeout(inputEl._officeBlurTimer);
    inputEl._officeBlurTimer = null;
  }

  if (locked) {
    if (value !== null && value !== undefined) {
      inputEl.value = String(value);
    }
    inputEl.readOnly = true;
    inputEl.dataset.officeLocked = "1";
    inputEl.classList.add("dm-office-locked");
    clearBtnEl?.classList.remove("hidden");
  } else {
    inputEl.readOnly = false;
    delete inputEl.dataset.officeLocked;
    inputEl.classList.remove("dm-office-locked");
    if (value !== null && value !== undefined) {
      inputEl.value = String(value);
    }
    if (clearBtnEl) {
      clearBtnEl.classList.toggle("hidden", inputEl.value.length === 0);
    }
  }
}

function cancelOfficeBlurCleanup(elInsideWrapper) {
  const wrapper = elInsideWrapper?.closest?.(".autocomplete-wrapper");
  const input = wrapper?.querySelector?.("input");
  if (input && input._officeBlurTimer) {
    clearTimeout(input._officeBlurTimer);
    input._officeBlurTimer = null;
  }
}

function scheduleOfficeBlurCleanup(inputEl, clearBtnOrId = null, delay = 220) {
  if (!inputEl) return;
  if (inputEl._officeBlurTimer) {
    clearTimeout(inputEl._officeBlurTimer);
  }
  const wrapper = inputEl.closest(".autocomplete-wrapper");
  const dropdown = wrapper?.querySelector(".autocomplete-dropdown");
  const clearBtn =
    typeof clearBtnOrId === "string"
      ? document.getElementById(clearBtnOrId)
      : clearBtnOrId || wrapper?.querySelector(".clear-btn") || null;

  inputEl._officeBlurTimer = setTimeout(() => {
    inputEl._officeBlurTimer = null;
    if (dropdown) dropdown.classList.remove("show");
    if (!isOfficeInputLocked(inputEl) && inputEl.value !== "") {
      inputEl.value = "";
      clearBtn?.classList.add("hidden");
    }
  }, delay);
}

// Shared smart ranker for ALL office dropdowns (0 = best match, -1 = no match).
// Ensures 3-digit PIN suffixes (e.g. "312" -> Chilh SO 231312, "313" -> Jigna RS SO 231313)
// always rank #1 ahead of mid-PIN substring hits (like 2[312]05 or 2[313]02).
function rankOfficeDropdownMatch(officeName, pin, rawQuery, extraText = "") {
  const q = String(rawQuery || "")
    .trim()
    .toLowerCase();
  if (!q) return 0;

  const off = String(officeName || "")
    .trim()
    .toLowerCase();
  const pinStr = String(pin || "")
    .trim()
    .toLowerCase();
  const extra = String(extraText || "")
    .trim()
    .toLowerCase();

  if (/^\d+$/.test(q)) {
    if (pinStr === q) return 0;
    if (q.length === 3 && pinStr.endsWith(q)) return 1;
    if (pinStr.endsWith(q)) return 2;
    if (pinStr.startsWith(q)) return 3;
    if (pinStr.includes(q)) return 4;
    if (off.includes(q) || (extra && extra.includes(q))) return 5;
    return -1;
  }

  if (off === q) return 0;
  if (off.startsWith(q)) return 1;
  if (off.includes(" " + q)) return 2;
  if (off.includes(q)) return 3;
  if (pinStr && pinStr.includes(q)) return 4;
  if (extra && extra.includes(q)) return 5;

  if (q.length >= 2 && typeof postalPhoneticKey === "function") {
    const qPhon = postalPhoneticKey(q);
    const offPhon = postalPhoneticKey(off);
    if (qPhon && offPhon) {
      if (offPhon === qPhon) return 2;
      if (offPhon.startsWith(qPhon)) return 3;
      if (offPhon.includes(qPhon)) return 4;
    }
  }

  return -1;
}

// --- SHARED TAP-TO-REVEAL ADMIN ACTIONS DRAWER (Approvals, History & Duplicates) ---
function toggleCardAdminActions(cardEl, event) {
  if (!cardEl) return;

  if (event?.target) {
    if (
      event.target.closest(
        "button, a, input, select, textarea, label, .dup-row-item"
      )
    ) {
      return;
    }
  }

  const sel = window.getSelection ? window.getSelection() : null;
  if (sel && String(sel.toString() || "").trim().length > 0) return;

  const isAlreadyOpen = cardEl.classList.contains("is-actions-open");
  const scope =
    cardEl.closest(
      "#approvals-content, #history-modal-content, #dup-groups-list"
    ) || cardEl.parentElement;

  if (scope) {
    scope
      .querySelectorAll(".dm-has-admin-actions.is-actions-open")
      .forEach((el) => {
        if (el !== cardEl) {
          el.classList.remove("is-actions-open");
          el.setAttribute("aria-expanded", "false");
        }
      });
  }

  const nextOpen = !isAlreadyOpen;
  cardEl.classList.toggle("is-actions-open", nextOpen);
  cardEl.setAttribute("aria-expanded", nextOpen ? "true" : "false");
  if (navigator.vibrate) navigator.vibrate(14);
}
// --- UNIFIED POSTAL PHONETIC KEY (EXACT 1:1 PORT OF SUPABASE public.postal_phonetic_key) ---
const _phoneticKeyCache = new Map();

function postalPhoneticKey(addr) {
  if (addr === null || addr === undefined) return "";
  const input = String(addr);
  if (_phoneticKeyCache.has(input)) return _phoneticKeyCache.get(input);

  // 1. Lowercase, remove dots, and strip standalone BO/SO/HO/PO/Village tags
  let s = input.replace(/\./g, "").toLowerCase();
  s = s.replace(/\b(bo|so|ho|po|village|vill|gram)\b/gi, "");

  // 2. Normalize common suffix spellings
  s = s.replace(/\b(kalan|kalna)\b/gi, "kala");
  s = s.replace(/(gawan|ganwa|gawa|gawn|ganw|gaon)\b/gi, "gaon");
  s = s.replace(/gunj\b/gi, "ganj");

  // 3. Remove all spaces, hyphens, and non-alphanumeric characters
  s = s.replace(/[^a-z0-9]/g, "");

  // 4. Normalize Hindi consonant transliterations
  s = s
    .replace(/chh/g, "c")
    .replace(/ch/g, "c")
    .replace(/kh/g, "k")
    .replace(/gh/g, "g")
    .replace(/th/g, "t")
    .replace(/dh/g, "d")
    .replace(/sh/g, "s")
    .replace(/ph/g, "f")
    .replace(/z/g, "j")
    .replace(/ck/g, "k")
    .replace(/q/g, "k")
    .replace(/rh/g, "r")
    .replace(/w/g, "v")
    .replace(/d/g, "r");

  // 5. Normalize vowel variations
  s = s
    .replace(/ee/g, "i")
    .replace(/oo/g, "u")
    .replace(/aa/g, "a")
    .replace(/iya/g, "ia")
    .replace(/ue/g, "i")
    .replace(/ui/g, "i")
    .replace(/ai/g, "e")
    .replace(/au/g, "o")
    .replace(/ou/g, "o");

  // 6. Normalize trailing nasal 'n' or silent 'h' after 'a'
  s = s.replace(/a[nh]$/, "a");

  // 7. Remove internal schwa 'a' vowels while preserving first and last character
  if (s.length > 2) {
    s = s[0] + s.slice(1, -1).replace(/a/g, "") + s[s.length - 1];
  }

  // 8. Collapse consecutive duplicate letters (e.g. Bichchhi -> Bici)
  s = s.replace(/(.)\1+/g, "$1");

  if (_phoneticKeyCache.size > 5000) _phoneticKeyCache.clear();
  _phoneticKeyCache.set(input, s);
  return s;
}

// Vowel-stripped consonant skeleton for Tier-2 spelling fallback in Search & Upload warnings
// (Never used to hard-block DB inserts; requires >=5-char phonetic key & >=3-char result)
const _phoneticSkeletonCache = new Map();

function postalPhoneticSkeleton(addr) {
  if (addr === null || addr === undefined) return "";
  const input = String(addr);
  if (_phoneticSkeletonCache.has(input)) {
    return _phoneticSkeletonCache.get(input);
  }

  const pKey = postalPhoneticKey(input);
  let skel = pKey;
  if (pKey.length >= 5) {
    skel = (
      pKey[0] +
      pKey.slice(1, -1).replace(/[aeiou]/g, "") +
      pKey[pKey.length - 1]
    ).replace(/(.)\1+/g, "$1");
  }
  if (skel.length < 3) skel = "";

  if (_phoneticSkeletonCache.size > 5000) _phoneticSkeletonCache.clear();
  _phoneticSkeletonCache.set(input, skel);
  return skel;
}

// Search-only optional Hindi anusvara/nasal normalizer (e.g. Kataundhi ktonri -> ktori)
function stripPhoneticNasals(pKey) {
  if (!pKey || pKey.length < 4) return pKey || "";
  return (
    pKey[0] +
    pKey.slice(1).replace(/n(?=[bcdfghjklmnpqrstvwxyz])|m(?=[pbfv])/g, "")
  ).replace(/(.)\1+/g, "$1");
}

// O(n) check for Damerau-Levenshtein edit distance <= 1 (1 insert, delete, replace, or adjacent swap)
function isWithinOneEdit(a, b) {
  if (!a || !b) return false;
  const la = a.length;
  const lb = b.length;
  if (Math.abs(la - lb) > 1) return false;
  if (a === b) return true;

  let i = 0;
  while (i < la && i < lb && a.charCodeAt(i) === b.charCodeAt(i)) i++;

  if (la === lb) {
    if (
      i + 1 < la &&
      a.charCodeAt(i) === b.charCodeAt(i + 1) &&
      a.charCodeAt(i + 1) === b.charCodeAt(i)
    ) {
      return a.slice(i + 2) === b.slice(i + 2);
    }
    return a.slice(i + 1) === b.slice(i + 1);
  }

  return la > lb
    ? a.slice(i + 1) === b.slice(i)
    : a.slice(i) === b.slice(i + 1);
}

// --- SHARED OFFICE TYPE & EFFECTIVE PRIORITY HELPERS ---
function detectOfficeType(address) {
  if (!address) return null;
  const clean = String(address).replace(/\./g, "");
  if (/\b(HO|GPO)\b/i.test(clean)) return "HO";
  if (/\bSO\b/i.test(clean)) return "SO";
  if (/\b(BO|EDBO)\b/i.test(clean)) return "BO";
  return null;
}

function isSelfParentOfficeRow(address, office) {
  const ot = detectOfficeType(address);
  if (ot !== "HO" && ot !== "SO") return false;
  const norm = (v) =>
    String(v || "")
      .replace(/\./g, "")
      .trim()
      .replace(/\s+/g, " ")
      .toLowerCase();
  const a = norm(address);
  const o = norm(office);
  return Boolean(a && o && a === o);
}

function stripPostalSuffixes(text) {
  if (!text) return "";
  return String(text)
    .replace(/\./g, "")
    .toLowerCase()
    .replace(/\b(edbo|gpo|bo|so|ho|po|village|vill|gram)\b/gi, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

// Case-sensitive regex so only true uppercase acronyms are spelled out by Voice TTS
const POSTAL_TTS_ACRONYM_REGEX =
  /\b(BO|HO|SO|PO|GPO|EDBO|RMS|ICH|NSH|RS|MDG|MSO|BPO|SBI|PNB|UCO|BOB|BOI|IOB|UBI|CBI|HDFC|ICICI|IDBI|IDFC|HSBC|LIC|UTI|ATM|UPGB|IIFL|UP|MP|DM|SDM|ADM|CDO|CMO|CMS|BDO|BEO|BSA|DFO|RTO|ARTO|DIOS|DPRO|CDPO|SP|SSP|DSP|ASP|CO|SHO|DIG|IG|ADG|DGP|PAC|CISF|CRPF|BSF|ITBP|SSB|RPF|GRP|NCC|BN|PWD|CPWD|NH|SH|NHAI|UPSRTC|IRCTC|FCI|MLA|MLC|VIP|CSC|GST|NTPC|UPPCL|UPRVUNL|UPPTCL|PGCIL|BSNL|BHEL|NCL|CIL|UTCL|HIL|ATP|TPS|CHP|GRC|DLC|JP|RPL|VPP|WIE|SRT|RPTD|ABC|BK|CGM|GM|DGM|AGM|BHU|ITI|GIC|DAV|KV|SSS|PHC|CHC|TB|IIT|NIT|IIIT|IIM|CBSE|ICSE|DRDO|ONGC|IOCL|BPCL|HPCL|GT)\b/g;

function formatTextForPostalTTS(text) {
  if (!text) return "";
  return String(text).replace(POSTAL_TTS_ACRONYM_REGEX, (match) =>
    match.split("").join(" ")
  );
}

function isUnverifiedRecord(row) {
  if (!row || Number(row.priority) !== -1) return false;
  return !detectOfficeType(row.Address);
}

const VERIFIED_SEAL_SVG = `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M23 12l-2.44-2.79.34-3.69-3.61-.82-1.89-3.2L12 2.96 8.6 1.5 6.71 4.69 3.1 5.5l.34 3.7L1 12l2.44 2.79-.34 3.7 3.61.82L8.6 22.5l3.4-1.47 3.4 1.46 1.89-3.19 3.61-.82-.34-3.69L23 12z"/><polyline fill="none" stroke="#ffffff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" points="8.5 12.5 10.8 14.8 15.8 9.6"/></svg>`;

function buildVerifiedSealMarkup(variantCls, label, compact = false) {
  const cls = ["verified-seal", variantCls, compact ? "is-compact" : ""]
    .filter(Boolean)
    .join(" ");
  return `<span class="${cls}" role="img" title="${label}" aria-label="${label}">${VERIFIED_SEAL_SVG}</span>`;
}

const VERIFIED_BADGE_VARIANTS = {
  regular: {
    normal: buildVerifiedSealMarkup("", "Verified address", false),
    compact: buildVerifiedSealMarkup("", "Verified address", true),
  },
  ref: {
    normal: buildVerifiedSealMarkup(
      "is-ref",
      "Verified address with reference file",
      false
    ),
    compact: buildVerifiedSealMarkup(
      "is-ref",
      "Verified address with reference file",
      true
    ),
  },
  office: {
    normal: buildVerifiedSealMarkup("is-office", "Verified office", false),
    compact: buildVerifiedSealMarkup("is-office", "Verified office", true),
  },
  priority: {
    normal: buildVerifiedSealMarkup(
      "is-priority",
      "Verified priority address",
      false
    ),
    compact: buildVerifiedSealMarkup(
      "is-priority",
      "Verified priority address",
      true
    ),
  },
};

const VERIFIED_BADGE_HTML = VERIFIED_BADGE_VARIANTS.regular.normal;
const VERIFIED_BADGE_COMPACT_HTML = VERIFIED_BADGE_VARIANTS.regular.compact;

function resolveVerifiedBadgeVariant(rowOrVariant) {
  if (typeof rowOrVariant === "string") {
    return VERIFIED_BADGE_VARIANTS[rowOrVariant] ? rowOrVariant : "regular";
  }
  if (rowOrVariant && typeof rowOrVariant === "object") {
    const isOffice = Boolean(
      rowOrVariant._officeType ||
        rowOrVariant.officeType ||
        detectOfficeType(rowOrVariant.Address ?? rowOrVariant.address)
    );
    if (isOffice) return "office";
    if (
      Boolean(rowOrVariant._isPriority) ||
      Number(rowOrVariant.priority) >= 1
    ) {
      return "priority";
    }
    if (
      rowOrVariant.id !== undefined &&
      rowOrVariant.id !== null &&
      rowOrVariant.id !== "" &&
      (Number(rowOrVariant._rc) > 0 ||
        (typeof hasPostOfficeRef === "function" &&
          hasPostOfficeRef(rowOrVariant.id)))
    ) {
      return "ref";
    }
  }
  return "regular";
}

function getVerifiedBadgeHTML(compact = false, rowOrVariant = null) {
  const variant = resolveVerifiedBadgeVariant(rowOrVariant);
  return compact
    ? VERIFIED_BADGE_VARIANTS[variant].compact
    : VERIFIED_BADGE_VARIANTS[variant].normal;
}
const ADMIN_BADGE_HTML = `<span class="member-admin-badge"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path><polyline points="9 12 11 14 15 10"></polyline></svg><span>Admin</span></span>`;

function getAdminBadgeHTML(extraStyle = "") {
  if (!extraStyle) return ADMIN_BADGE_HTML;
  return ADMIN_BADGE_HTML.replace(
    'class="member-admin-badge"',
    `class="member-admin-badge" style="${escapeHTML(extraStyle)}"`
  );
}

/**
 * Effective Priority Tiers (higher = ranks first):
 * 5 = HO / SO (Automatic top, always verified)
 * 4 = BO + manually marked Priority (breaks ties between same-name BOs)
 * 3 = BO (Automatic above regular villages, always verified)
 * 2 = Non-BO village manually marked Priority (always verified)
 * 1 = Verified Regular village (priority = 0)
 * 0 = Unverified Regular village (priority = -1)
 */
function getEffectivePriority(row) {
  if (!row) return 0;
  const officeType = detectOfficeType(row.Address);
  const prio = Number(row.priority);
  if (officeType === "HO" || officeType === "SO") return 5;
  if (officeType === "BO") return prio >= 1 ? 4 : 3;
  if (prio >= 1) return 2;
  if (prio === -1) return 0;
  return 1;
}

function getDirectoryItemFlags(item) {
  const isObj = Boolean(item && typeof item === "object");
  const officeType =
    isObj && item.officeType !== undefined
      ? item.officeType
      : detectOfficeType(isObj ? item.Address : item);
  const isOffice = Boolean(officeType);
  const prio = isObj ? Number(item.priority) : 0;
  const isPriority = prio >= 1;
  const isUnverified = !isOffice && prio === -1;
  const isVerified = !isUnverified;
  const isRegular = !isOffice && !isPriority && !isUnverified;
  return {
    officeType,
    isOffice,
    isPriority,
    isUnverified,
    isVerified,
    isRegular,
  };
}

const UNIVERSAL_FILTER_SUBTYPES = [
  "office",
  "priority",
  "regular",
  "unverified",
];

function toggleUniversalRecordFilter(type, filterSet, refOnly = false) {
  let nextRefOnly = Boolean(refOnly);

  if (type === "all") {
    filterSet.clear();
    nextRefOnly = false;
  } else if (type === "ref") {
    nextRefOnly = !nextRefOnly;
  } else if (type === "verified") {
    if (filterSet.has("verified")) {
      filterSet.delete("verified");
    } else {
      filterSet.clear();
      filterSet.add("verified");
    }
  } else if (UNIVERSAL_FILTER_SUBTYPES.includes(type)) {
    filterSet.delete("verified");
    if (filterSet.has(type)) {
      filterSet.delete(type);
    } else {
      filterSet.add(type);
    }
    if (UNIVERSAL_FILTER_SUBTYPES.every((sub) => filterSet.has(sub))) {
      filterSet.clear();
    }
  }

  return nextRefOnly;
}

function matchesUniversalRecordFilter(item, filterSet, refOnly = false) {
  if (refOnly) {
    if (typeof hasPostOfficeRef !== "function" || !hasPostOfficeRef(item?.id)) {
      return false;
    }
  }
  if (!filterSet || filterSet.size === 0) return true;
  const { isOffice, isPriority, isUnverified, isVerified, isRegular } =
    getDirectoryItemFlags(item);
  if (filterSet.has("verified") && isVerified) return true;
  if (filterSet.has("office") && isOffice) return true;
  if (filterSet.has("priority") && isPriority) return true;
  if (filterSet.has("regular") && isRegular) return true;
  if (filterSet.has("unverified") && isUnverified) return true;
  return false;
}

function computeUniversalFilterCounts(items, refOnly = false) {
  const list = Array.isArray(items) ? items : [];
  let verifiedCount = 0;
  let officeCount = 0;
  let priorityCount = 0;
  let regularCount = 0;
  let unverifiedCount = 0;
  let refCount = 0;

  const checkRef = typeof hasPostOfficeRef === "function";

  for (let i = 0; i < list.length; i++) {
    const item = list[i];
    const hasRef = checkRef && hasPostOfficeRef(item?.id);
    if (hasRef) refCount++;
    if (refOnly && !hasRef) continue;

    const { isOffice, isPriority, isRegular, isUnverified, isVerified } =
      getDirectoryItemFlags(item);
    if (isVerified) verifiedCount++;
    if (isOffice) officeCount++;
    if (isPriority) priorityCount++;
    if (isRegular) regularCount++;
    if (isUnverified) unverifiedCount++;
  }

  return {
    all: list.length,
    verified: verifiedCount,
    ref: refCount,
    office: officeCount,
    priority: priorityCount,
    regular: regularCount,
    unverified: unverifiedCount,
  };
}

function generateUploadBatchId(uploadType = "bulk_same_office") {
  const prefix =
    uploadType === "excel_bulk"
      ? "EXL"
      : uploadType === "quick_add"
      ? "QAD"
      : "BLK";
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  let rand = "";
  if (window.crypto && window.crypto.getRandomValues) {
    const bytes = new Uint8Array(2);
    window.crypto.getRandomValues(bytes);
    rand = Array.from(bytes, (b) => b.toString(16).padStart(2, "0"))
      .join("")
      .toUpperCase();
  } else {
    rand = Math.random().toString(36).slice(2, 6).toUpperCase().padEnd(4, "X");
  }
  return `${prefix}-${y}${m}${d}-${rand}`;
}

const BATCH_REFERENCES_BUCKET = "batch-references";
const BATCH_REF_MAX_BYTES = 5 * 1024 * 1024; // 5 MB
const BATCH_REF_EXT_TO_MIME = {
  pdf: "application/pdf",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  xls: "application/vnd.ms-excel",
  csv: "text/csv",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
};
const BATCH_REF_ALLOWED_MIMES = new Set(Object.values(BATCH_REF_EXT_TO_MIME));
const batchReferenceSignedUrlCache = new Map();
const REF_FILES_CACHE_NAME = "dakmitra-batch-refs-v1";
const REF_CACHE_URL_ORIGIN = "https://dakmitra-ref-cache.local/";

function getRefCacheRequestUrl(path) {
  return REF_CACHE_URL_ORIGIN + encodeURIComponent(String(path || "").trim());
}

function clearBatchReferenceUrlCache() {
  batchReferenceSignedUrlCache.clear();
}

function formatFileSizeCompact(bytes) {
  const n = Number(bytes);
  if (!Number.isFinite(n) || n <= 0) return "";
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${Math.max(1, Math.round(n / 1024))} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

function resolveBatchReferenceMime(file) {
  const rawType = String(file?.type || "")
    .trim()
    .toLowerCase();
  const ext = String(file?.name || "")
    .split(".")
    .pop()
    .toLowerCase();
  if (BATCH_REF_ALLOWED_MIMES.has(rawType)) return rawType;
  return BATCH_REF_EXT_TO_MIME[ext] || "";
}

function getBatchReferenceTypeMeta(mime = "", name = "") {
  const m = String(mime || "").toLowerCase();
  const n = String(name || "").toLowerCase();
  if (m.startsWith("image/") || /\.(jpe?g|png|webp)$/.test(n)) {
    return { kind: "image", icon: "🖼️", badge: "IMG" };
  }
  if (m === "application/pdf" || /\.pdf$/.test(n)) {
    return { kind: "pdf", icon: "📄", badge: "PDF" };
  }
  if (
    m.includes("spreadsheet") ||
    m.includes("excel") ||
    /\.(xlsx|xls)$/.test(n)
  ) {
    return {
      kind: "excel",
      icon: DM_ICONS.excel,
      badge: /\.xls$/.test(n) ? "XLS" : "XLSX",
    };
  }
  if (m === "text/csv" || /\.csv$/.test(n)) {
    return { kind: "csv", icon: DM_ICONS.excel, badge: "CSV" };
  }
  return { kind: "file", icon: "📎", badge: "FILE" };
}

async function computeBlobSha256(blob) {
  try {
    if (!blob || !window.crypto?.subtle) return null;
    const buffer = await blob.arrayBuffer();
    const hashBuffer = await window.crypto.subtle.digest("SHA-256", buffer);
    return Array.from(new Uint8Array(hashBuffer))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  } catch (_) {
    return null;
  }
}

function isCanvasSolidWhite(ctx, w, h) {
  try {
    const sampleRows = [0.2, 0.35, 0.5, 0.65, 0.8];
    for (const ratio of sampleRows) {
      const y = Math.min(h - 1, Math.max(0, Math.floor(h * ratio)));
      const data = ctx.getImageData(0, y, w, 1).data;
      for (let i = 0; i < data.length; i += 16) {
        if (data[i] < 252 || data[i + 1] < 252 || data[i + 2] < 252) {
          return false;
        }
      }
    }
    return true;
  } catch (_) {
    return false;
  }
}

function loadDecodedImage(blob) {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(blob);
    const img = new Image();
    img.decoding = "sync";

    img.onload = async () => {
      try {
        if (typeof img.decode === "function") {
          await img.decode().catch(() => {});
        }
        resolve({
          source: img,
          width: img.naturalWidth,
          height: img.naturalHeight,
          cleanup: () => URL.revokeObjectURL(objectUrl),
        });
      } catch (err) {
        URL.revokeObjectURL(objectUrl);
        reject(err);
      }
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("Could not read selected image."));
    };

    img.src = objectUrl;
  });
}

async function compressFeedbackImage(file, maxEdge = 1280, quality = 0.82) {
  // Read Android Photo Picker stream fully into RAM first
  const buffer = await file.arrayBuffer();
  const safeBlob = new Blob([buffer], { type: file.type || "image/jpeg" });

  let decoded = null;
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(safeBlob);
      decoded = {
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        cleanup: () => bitmap.close(),
      };
    } catch (_) {
      decoded = null;
    }
  }

  if (!decoded) {
    decoded = await loadDecodedImage(safeBlob);
  }

  try {
    const origW = decoded.width;
    const origH = decoded.height;
    let w = origW;
    let h = origH;

    if (w > maxEdge || h > maxEdge) {
      const scale = maxEdge / Math.max(w, h);
      w = Math.round(w * scale);
      h = Math.round(h * scale);
    }

    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, w, h);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(decoded.source, 0, 0, w, h);

    const allowedOriginalTypes = new Set([
      "image/jpeg",
      "image/png",
      "image/webp",
    ]);
    if (
      isCanvasSolidWhite(ctx, w, h) &&
      safeBlob.size <= 2 * 1024 * 1024 &&
      allowedOriginalTypes.has(safeBlob.type)
    ) {
      return { blob: safeBlob, width: origW, height: origH };
    }

    const blob = await new Promise((resolve, reject) => {
      canvas.toBlob(
        (b) => {
          if (!b) return reject(new Error("Image compression failed."));
          resolve(b);
        },
        "image/jpeg",
        quality
      );
    });

    return { blob, width: w, height: h };
  } finally {
    decoded.cleanup();
  }
}

async function prepareBatchReferenceFile(file) {
  if (!file) return null;

  const mime = resolveBatchReferenceMime(file);
  if (!mime) {
    throw new Error(
      "Unsupported file type. Allowed: PDF, Excel (.xlsx/.xls), CSV, or Images (JPG/PNG/WebP)."
    );
  }

  let outBlob = file;
  let outMime = mime;
  let outName = String(file.name || "reference").trim() || "reference";

  if (
    mime.startsWith("image/") &&
    typeof compressFeedbackImage === "function"
  ) {
    const compressed = await compressFeedbackImage(file, 1600, 0.84);
    if (compressed?.blob) {
      outBlob = compressed.blob;
      outMime = BATCH_REF_ALLOWED_MIMES.has(compressed.blob.type)
        ? compressed.blob.type
        : "image/jpeg";
    }
  }

  if (outBlob.size > BATCH_REF_MAX_BYTES) {
    throw new Error("Reference file exceeds the 5 MB size limit.");
  }

  const sha256 = await computeBlobSha256(outBlob);
  const previewUrl = outMime.startsWith("image/")
    ? URL.createObjectURL(outBlob)
    : null;

  return {
    isExisting: false,
    blob: outBlob,
    name: outName.slice(0, 120),
    mime: outMime,
    size: outBlob.size,
    sha256,
    previewUrl,
  };
}

function buildBatchReferenceButtonHTML(ref, ctx = {}) {
  const path = String(ref?.path || ref?.reference_path || "").trim();
  if (!path) return "";
  const name =
    String(ref?.name || ref?.reference_name || "Reference File").trim() ||
    "Reference File";
  const mime = String(ref?.mime || ref?.reference_mime || "").trim();
  const sizeStr = formatFileSizeCompact(ref?.size ?? ref?.reference_size);
  const { icon } = getBatchReferenceTypeMeta(mime, name);

  const batchId = String(ctx?.batchId ?? ref?.id ?? ref?.batch_id ?? "").trim();
  const batchDesc = String(
    ctx?.batchDescription ?? ref?.description ?? ref?.batch_description ?? ""
  ).trim();
  const poId =
    ctx?.highlightPoId !== undefined && ctx?.highlightPoId !== null
      ? String(ctx.highlightPoId)
      : "";
  const hlAddr = String(ctx?.highlightAddress || "").trim();
  const upAddr = String(ctx?.uploadedAddress || "").trim();

  return `<button
    type="button"
    class="dm-batch-ref-btn"
    data-ref-path="${escapeHTML(path)}"
    data-ref-name="${escapeHTML(name)}"
    data-ref-mime="${escapeHTML(mime)}"
    data-ref-batch-id="${escapeHTML(batchId)}"
    data-ref-batch-desc="${escapeHTML(batchDesc)}"
    data-ref-po-id="${escapeHTML(poId)}"
    data-ref-addr="${escapeHTML(hlAddr)}"
    data-ref-uploaded-addr="${escapeHTML(upAddr)}"
    onclick="event.stopPropagation(); openBatchReferenceFromEl(this)"
    title="Open reference: ${escapeHTML(name)}"
  >
    <span>${icon}</span>
    <span class="dm-batch-ref-name">${escapeHTML(name)}</span>
    ${
      sizeStr
        ? `<span class="dm-batch-ref-size">${escapeHTML(sizeStr)}</span>`
        : ""
    }
  </button>`;
}

function openBatchReferenceFromEl(btnEl) {
  if (!btnEl) return;
  openBatchReferenceFile(
    btnEl.getAttribute("data-ref-path") || "",
    btnEl.getAttribute("data-ref-name") || "Reference File",
    btnEl.getAttribute("data-ref-mime") || "",
    {
      batchId: btnEl.getAttribute("data-ref-batch-id") || null,
      batchDescription: btnEl.getAttribute("data-ref-batch-desc") || "",
      highlightPoId: btnEl.getAttribute("data-ref-po-id") || null,
      highlightAddress: btnEl.getAttribute("data-ref-addr") || "",
      uploadedAddress: btnEl.getAttribute("data-ref-uploaded-addr") || "",
    }
  );
}

async function openBatchReferenceFile(
  path,
  name = "Reference File",
  mime = "",
  ctx = null
) {
  if (!path) return;

  if (
    typeof openRefViewerModal !== "function" &&
    typeof ensureFeatureScript === "function"
  ) {
    await ensureFeatureScript("js/14-ref-viewer.js");
  }

  if (typeof openRefViewerModal === "function") {
    return openRefViewerModal({
      path,
      name,
      mime,
      batchId: ctx?.batchId || null,
      batchDescription: ctx?.batchDescription || "",
      highlightPoId: ctx?.highlightPoId ?? null,
      highlightAddress: ctx?.highlightAddress || "",
      uploadedAddress: ctx?.uploadedAddress || "",
      refFiles: Array.isArray(ctx?.refFiles) ? ctx.refFiles : null,
      activeRefIndex:
        typeof ctx?.activeRefIndex === "number" ? ctx.activeRefIndex : -1,
    });
  }

  const { kind } = getBatchReferenceTypeMeta(mime, name);
  const useDownload = kind === "excel" || kind === "csv" || kind === "file";
  const cacheKey = `${path}|${useDownload ? "dl" : "view"}`;
  const cached = batchReferenceSignedUrlCache.get(cacheKey);
  let signedUrl = cached && cached.expiresAt > Date.now() ? cached.url : null;

  if (!signedUrl) {
    if (!(await ensureOnline("Connect to internet to open reference file."))) {
      return;
    }
    showToast("⏳ Opening reference file...", "info");
    try {
      await ensureSupabaseReady();
      const opts = useDownload ? { download: name || true } : undefined;
      const { data, error } = await supabaseClient.storage
        .from(BATCH_REFERENCES_BUCKET)
        .createSignedUrl(path, 3600, opts);
      if (error || !data?.signedUrl) {
        throw error || new Error("Could not generate secure link.");
      }
      signedUrl = data.signedUrl;
      batchReferenceSignedUrlCache.set(cacheKey, {
        url: signedUrl,
        expiresAt: Date.now() + 45 * 60 * 1000,
      });
    } catch (err) {
      return showToast("❌ Could not open file: " + err.message, "error");
    }
  }

  if (kind === "image" && typeof openProfilePhotoModal === "function") {
    openProfilePhotoModal({
      src: signedUrl,
      name: name || "Reference Image",
      readOnly: true,
      isScreenshot: true,
    });
    return;
  }

  if (useDownload) {
    const a = document.createElement("a");
    a.href = signedUrl;
    a.download = name || "reference";
    a.rel = "noopener noreferrer";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    showToast(`📥 Downloading ${name}...`, "success");
    return;
  }

  const win = window.open(signedUrl, "_blank", "noopener,noreferrer");
  if (!win) {
    const a = document.createElement("a");
    a.href = signedUrl;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }
}

async function resolveOrUploadBatchReference({
  referenceFile,
  userId,
  prefixTag = "REF",
}) {
  if (!referenceFile) {
    return {
      path: null,
      name: null,
      mime: null,
      size: null,
      sha256: null,
      uploadedNew: false,
      deduped: false,
    };
  }

  // 1. Explicitly reusing an already-uploaded shared reference file
  if (referenceFile.isExisting && referenceFile.path) {
    return {
      path: String(referenceFile.path),
      name: String(referenceFile.name || "Reference File").slice(0, 120),
      mime: referenceFile.mime || null,
      size:
        referenceFile.size !== undefined && referenceFile.size !== null
          ? Number(referenceFile.size)
          : null,
      sha256: referenceFile.sha256 || null,
      uploadedNew: false,
      deduped: true,
    };
  }

  if (!referenceFile.blob) {
    return {
      path: null,
      name: null,
      mime: null,
      size: null,
      sha256: null,
      uploadedNew: false,
      deduped: false,
    };
  }

  // 2. Automatic SHA-256 deduplication check (prevents duplicate Storage uploads)
  const sha =
    referenceFile.sha256 || (await computeBlobSha256(referenceFile.blob));
  if (sha) {
    try {
      const { data: existingRows } = await supabaseClient
        .from("upload_batches")
        .select(
          "reference_path, reference_name, reference_mime, reference_size, reference_sha256"
        )
        .eq("reference_sha256", sha)
        .not("reference_path", "is", null)
        .limit(1);

      const hit = Array.isArray(existingRows) ? existingRows[0] : null;
      if (hit?.reference_path) {
        return {
          path: hit.reference_path,
          name: hit.reference_name || referenceFile.name,
          mime: hit.reference_mime || referenceFile.mime,
          size: hit.reference_size ?? referenceFile.size,
          sha256: hit.reference_sha256 || sha,
          uploadedNew: false,
          deduped: true,
        };
      }
    } catch (_) {}
  }

  // 3. Upload new unique file to Storage
  const ext =
    Object.keys(BATCH_REF_EXT_TO_MIME).find(
      (k) => BATCH_REF_EXT_TO_MIME[k] === referenceFile.mime
    ) || "bin";
  const safeTag =
    String(prefixTag || "REF")
      .replace(/[^a-zA-Z0-9_-]+/g, "_")
      .slice(0, 28) || "REF";
  const baseSafe =
    String(referenceFile.name || "ref")
      .replace(/\.[^.]+$/, "")
      .replace(/[^a-zA-Z0-9_-]+/g, "_")
      .replace(/^_+|_+$/g, "")
      .slice(0, 40) || "ref";
  const uniqueStamp = Date.now().toString(36);
  const referencePath = `${userId}/${safeTag}_${uniqueStamp}_${baseSafe}.${ext}`;

  const { error: uploadErr } = await supabaseClient.storage
    .from(BATCH_REFERENCES_BUCKET)
    .upload(referencePath, referenceFile.blob, {
      contentType: referenceFile.mime,
      upsert: false,
    });
  if (uploadErr) throw uploadErr;

  return {
    path: referencePath,
    name: String(referenceFile.name || "Reference File").slice(0, 120),
    mime: referenceFile.mime,
    size: referenceFile.size,
    sha256: sha,
    uploadedNew: true,
    deduped: false,
  };
}

async function fetchSharedBatchReferencesLibrary() {
  await ensureSupabaseReady();
  const { data, error } = await supabaseClient
    .from("upload_batches")
    .select(
      "reference_path, reference_name, reference_mime, reference_size, reference_sha256, created_at"
    )
    .not("reference_path", "is", null)
    .order("created_at", { ascending: false });

  if (error) throw error;

  const byPath = new Map();
  (Array.isArray(data) ? data : []).forEach((row) => {
    const p = String(row.reference_path || "").trim();
    if (!p) return;
    const existing = byPath.get(p);
    if (existing) {
      existing.batchCount += 1;
    } else {
      byPath.set(p, {
        isExisting: true,
        path: p,
        name: row.reference_name || "Reference File",
        mime: row.reference_mime || "",
        size: row.reference_size ?? null,
        sha256: row.reference_sha256 || null,
        batchCount: 1,
        latestAt: row.created_at || null,
      });
    }
  });

  return Array.from(byPath.values());
}

async function cleanupOrphanedBatchReferencePaths(paths = []) {
  const uniquePaths = Array.from(
    new Set(
      (Array.isArray(paths) ? paths : [])
        .map((p) => String(p || "").trim())
        .filter(Boolean)
    )
  );
  if (uniquePaths.length === 0) return [];

  try {
    const { data: stillUsedRows, error } = await supabaseClient
      .from("upload_batches")
      .select("reference_path")
      .in("reference_path", uniquePaths);
    if (error) return [];

    const stillUsedSet = new Set(
      (Array.isArray(stillUsedRows) ? stillUsedRows : [])
        .map((r) => r.reference_path)
        .filter(Boolean)
    );
    const orphans = uniquePaths.filter((p) => !stillUsedSet.has(p));
    if (orphans.length > 0) {
      await supabaseClient.storage
        .from(BATCH_REFERENCES_BUCKET)
        .remove(orphans)
        .catch(() => {});
      orphans.forEach((p) => {
        batchReferenceSignedUrlCache.delete(`${p}|view`);
        batchReferenceSignedUrlCache.delete(`${p}|dl`);
      });
      if (
        "caches" in window &&
        typeof REF_FILES_CACHE_NAME === "string" &&
        typeof getRefCacheRequestUrl === "function"
      ) {
        caches
          .open(REF_FILES_CACHE_NAME)
          .then((cache) =>
            Promise.all(
              orphans.map((p) => cache.delete(getRefCacheRequestUrl(p)))
            )
          )
          .then(() => {
            if (typeof updateReferenceFilesCacheUI === "function") {
              updateReferenceFilesCacheUI();
            }
          })
          .catch(() => {});
      }
    }
    return orphans;
  } catch (_) {
    return [];
  }
}

async function updateUploadBatchesMetadata({
  batchIds = [],
  description = null,
  updateDescription = false,
  referenceFile = null,
  updateReference = false,
  clearReference = false,
  userId,
}) {
  const cleanIds = Array.from(
    new Set(
      (Array.isArray(batchIds) ? batchIds : [])
        .map((id) => String(id || "").trim())
        .filter(Boolean)
    )
  );
  if (cleanIds.length === 0) throw new Error("No upload batches selected.");

  let previousPaths = [];
  if (updateReference) {
    const { data: prevRows } = await supabaseClient
      .from("upload_batches")
      .select("reference_path")
      .in("id", cleanIds)
      .not("reference_path", "is", null);
    previousPaths = (Array.isArray(prevRows) ? prevRows : [])
      .map((r) => r.reference_path)
      .filter(Boolean);
  }

  let resolvedRef = {
    path: null,
    name: null,
    mime: null,
    size: null,
    sha256: null,
    uploadedNew: false,
    deduped: false,
  };

  if (updateReference && !clearReference && referenceFile) {
    resolvedRef = await resolveOrUploadBatchReference({
      referenceFile,
      userId,
      prefixTag: cleanIds.length === 1 ? cleanIds[0] : "SHARED",
    });
  }

  const patch = {};
  if (updateDescription) {
    patch.description =
      String(description || "")
        .trim()
        .slice(0, 160) || null;
  }
  if (updateReference) {
    patch.reference_path = clearReference ? null : resolvedRef.path;
    patch.reference_name = clearReference ? null : resolvedRef.name;
    patch.reference_mime = clearReference ? null : resolvedRef.mime;
    patch.reference_size = clearReference ? null : resolvedRef.size;
    patch.reference_sha256 = clearReference ? null : resolvedRef.sha256;
  }

  const { data: updatedRows, error } = await supabaseClient
    .from("upload_batches")
    .update(patch)
    .in("id", cleanIds)
    .select(
      "id, description, reference_path, reference_name, reference_mime, reference_size, reference_sha256"
    );

  if (error) {
    if (resolvedRef.uploadedNew && resolvedRef.path) {
      supabaseClient.storage
        .from(BATCH_REFERENCES_BUCKET)
        .remove([resolvedRef.path])
        .catch(() => {});
    }
    throw error;
  }

  if (updateReference && previousPaths.length > 0) {
    const newPath = clearReference ? null : resolvedRef.path;
    const candidateOrphans = previousPaths.filter((p) => p !== newPath);
    if (candidateOrphans.length > 0) {
      await cleanupOrphanedBatchReferencePaths(candidateOrphans);
    }
  }

  return {
    updatedRows: Array.isArray(updatedRows) ? updatedRows : [],
    deduped: resolvedRef.deduped,
    uploadedNew: resolvedRef.uploadedNew,
    reference: clearReference ? null : resolvedRef,
  };
}

async function createUploadBatchRecord({
  uploadType,
  description = "",
  fileName = null,
  targetOffice = null,
  rowCount = 0,
  userId,
  referenceFile = null,
}) {
  const cleanDesc =
    String(description || "")
      .trim()
      .slice(0, 160) || null;
  const batchId = generateUploadBatchId(uploadType);

  const resolved = await resolveOrUploadBatchReference({
    referenceFile,
    userId,
    prefixTag: batchId,
  });

  const { error } = await supabaseClient.from("upload_batches").insert({
    id: batchId,
    upload_type: uploadType,
    description: cleanDesc,
    file_name: fileName || null,
    target_office: targetOffice || null,
    row_count: Math.max(0, Number(rowCount) || 0),
    created_by: userId,
    reference_path: resolved.path,
    reference_name: resolved.name,
    reference_mime: resolved.mime,
    reference_size: resolved.size,
    reference_sha256: resolved.sha256,
  });

  if (error) {
    if (resolved.uploadedNew && resolved.path) {
      supabaseClient.storage
        .from(BATCH_REFERENCES_BUCKET)
        .remove([resolved.path])
        .catch(() => {});
    }
    throw error;
  }

  return {
    id: batchId,
    description: cleanDesc,
    reference_path: resolved.path,
    reference_name: resolved.name,
    reference_mime: resolved.mime,
    reference_size: resolved.size,
    reference_sha256: resolved.sha256,
    reference_deduped: resolved.deduped,
  };
}

// --- SHARED BULK ADDRESS PARSER & LIVE DUPLICATE PREVIEW ---
function parseDelimitedAddresses(rawText) {
  const seen = new Set();
  const list = [];

  String(rawText || "")
    .split(/[\n,]+| {2,}/)
    .map((s) => s.trim())
    .filter(Boolean)
    .forEach((addr) => {
      const key = addr.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        list.push(addr);
      }
    });

  return list;
}

function renderBulkAddressPreview({
  addresses,
  officeName,
  priority = 0,
  boxId,
  countElId,
  chipsElId,
  removeFnName,
}) {
  const box = document.getElementById(boxId);
  const countEl = document.getElementById(countElId);
  const chipsEl = document.getElementById(chipsElId);

  if (!addresses || addresses.length === 0) {
    box?.classList.add("hidden");
    return { count: 0, dupCount: 0 };
  }

  const officeLower = String(officeName || "")
    .trim()
    .toLowerCase();
  const existingExact = new Map();
  const existingPhonetic = new Map();
  const existingSkeleton = new Map();

  if (officeLower && Array.isArray(cachedPostOffices)) {
    cachedPostOffices.forEach((r) => {
      if (
        String(r.Office || "")
          .trim()
          .toLowerCase() === officeLower
      ) {
        const rawAddr = String(r.Address || "").trim();
        existingExact.set(normalizeExactAddressKey(rawAddr), rawAddr);
        const pKey = postalPhoneticKey(rawAddr);
        if (pKey && !existingPhonetic.has(pKey)) {
          existingPhonetic.set(pKey, rawAddr);
        }
        const skel = postalPhoneticSkeleton(rawAddr);
        if (skel && !existingSkeleton.has(skel)) {
          existingSkeleton.set(skel, rawAddr);
        }
      }
    });
  }

  let dupCount = 0;
  let nearDupCount = 0;
  if (chipsEl) {
    chipsEl.innerHTML = addresses
      .map((addr, idx) => {
        const exactName =
          existingExact.get(normalizeExactAddressKey(addr)) || null;
        const matchedName =
          exactName || existingPhonetic.get(postalPhoneticKey(addr)) || null;
        const nearMatchName = !matchedName
          ? existingSkeleton.get(postalPhoneticSkeleton(addr)) || null
          : null;
        const isDup = Boolean(matchedName);
        const isNear = Boolean(nearMatchName);
        if (isDup) dupCount++;
        else if (isNear) nearDupCount++;

        const prefix = isDup
          ? "⚠️ "
          : isNear
          ? "🔎 "
          : priority === 1
          ? "⚡ "
          : "";
        const conflictName = matchedName || nearMatchName || "";
        const showInlineConflict =
          Boolean(conflictName) &&
          conflictName.toLowerCase() !== addr.toLowerCase();
        const tip = isDup
          ? `${
              exactName ? "Exact match" : "Phonetic match"
            } in DB: ${escapeHTML(matchedName)}`
          : isNear
          ? `Possible spelling variant of: ${escapeHTML(nearMatchName)}`
          : "";
        return `
            <span class="bulk-chip ${
              isDup || isNear ? "is-duplicate" : ""
            }" title="${tip}">
              ${prefix}${escapeHTML(addr)}${
          showInlineConflict
            ? ` <span style="opacity:0.78; font-weight:500;">≈ ${escapeHTML(
                conflictName
              )}</span>`
            : ""
        }
              <button type="button" onclick="${removeFnName}(${idx})" title="Remove">✕</button>
            </span>`;
      })
      .join("");
  }

  if (countEl) {
    countEl.textContent = `${addresses.length} ${
      addresses.length === 1 ? "address" : "addresses"
    } ready${priority === 1 ? " (⚡ Priority)" : ""}${
      dupCount > 0 ? ` • ${dupCount} already in DB` : ""
    }${nearDupCount > 0 ? ` • ${nearDupCount} similar spelling` : ""}`;
  }

  box?.classList.remove("hidden");
  return { count: addresses.length, dupCount, nearDupCount };
}

// --- SHARED PRE-UPLOAD ANALYZER & RICH CONFIRMATION HELPERS ---
function normalizeExactAddressKey(addr) {
  return String(addr || "")
    .replace(/\./g, "")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();
}

function countRawDelimitedEntries(rawText) {
  return String(rawText || "")
    .split(/[\n,]+| {2,}/)
    .map((s) => s.trim())
    .filter(Boolean).length;
}

function analyzeUploadEntries(entries, options = {}) {
  const excludeIdStr =
    options.excludeId !== undefined && options.excludeId !== null
      ? String(options.excludeId)
      : null;

  const byOfficeExact = new Map();
  const byOfficePhonetic = new Map();
  const byOfficeSkeleton = new Map();
  const byOfficeCount = new Map();
  const globalByExact = new Map();
  const globalByPhonetic = new Map();

  const dbRows = Array.isArray(cachedPostOffices) ? cachedPostOffices : [];
  for (let i = 0; i < dbRows.length; i++) {
    const r = dbRows[i];
    if (!r) continue;
    if (excludeIdStr && String(r.id) === excludeIdStr) continue;

    const offName = String(r.Office || "").trim();
    const offLower = offName.toLowerCase();
    const addrRaw = String(r.Address || "").trim();
    const addrExactKey = normalizeExactAddressKey(addrRaw);
    if (!offLower || !addrExactKey) continue;

    byOfficeCount.set(offLower, (byOfficeCount.get(offLower) || 0) + 1);

    if (!byOfficeExact.has(offLower)) byOfficeExact.set(offLower, new Map());
    if (!byOfficeExact.get(offLower).has(addrExactKey)) {
      byOfficeExact.get(offLower).set(addrExactKey, r);
    }

    const pKey = postalPhoneticKey(addrRaw);
    if (pKey) {
      if (!byOfficePhonetic.has(offLower)) {
        byOfficePhonetic.set(offLower, new Map());
      }
      if (!byOfficePhonetic.get(offLower).has(pKey)) {
        byOfficePhonetic.get(offLower).set(pKey, r);
      }
    }

    const skel = postalPhoneticSkeleton(addrRaw);
    if (skel) {
      if (!byOfficeSkeleton.has(offLower)) {
        byOfficeSkeleton.set(offLower, new Map());
      }
      if (!byOfficeSkeleton.get(offLower).has(skel)) {
        byOfficeSkeleton.get(offLower).set(skel, r);
      }
    }

    if (!globalByExact.has(addrExactKey)) {
      globalByExact.set(addrExactKey, new Map());
    }
    if (!globalByExact.get(addrExactKey).has(offLower)) {
      globalByExact
        .get(addrExactKey)
        .set(offLower, { office: offName, pin: r.Pin || "", address: addrRaw });
    }

    if (pKey) {
      if (!globalByPhonetic.has(pKey)) globalByPhonetic.set(pKey, new Map());
      if (!globalByPhonetic.get(pKey).has(offLower)) {
        globalByPhonetic.get(pKey).set(offLower, {
          office: offName,
          pin: r.Pin || "",
          address: addrRaw,
        });
      }
    }
  }

  const items = [];
  const newItems = [];
  const sameOfficeDupItems = [];
  const exactDupItems = [];
  const phoneticDupItems = [];
  const sameOfficeNearDupItems = [];
  const verifyItems = [];
  const upgradeItems = [];
  const pureDupItems = [];
  const crossOfficeItems = [];
  const crossOfficeMap = new Map();
  let boCount = 0;

  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];
    const addr = String(entry.address || "").trim();
    const office = String(entry.office || "").trim();
    const offLower = office.toLowerCase();
    const addrExactKey = normalizeExactAddressKey(addr);
    const pKey = postalPhoneticKey(addr);
    const officeType = detectOfficeType(addr);
    if (officeType) boCount++;

    const rawPrio = Number(entry.priority ?? 0);
    const effectivePrio = rawPrio === -1 && officeType ? 0 : rawPrio;

    const exactRow = byOfficeExact.get(offLower)?.get(addrExactKey) || null;
    const phonRow =
      !exactRow && pKey
        ? byOfficePhonetic.get(offLower)?.get(pKey) || null
        : null;
    const sameRow = exactRow || phonRow || null;

    let isSameOfficeDup = false;
    let isExactSameOfficeDup = false;
    let isPhoneticSameOfficeDup = false;
    let sameOfficeMatchType = null;
    let sameOfficeMatchName = null;
    let sameOfficeMatchRow = null;
    let isSameOfficeNearDup = false;
    let sameOfficeNearMatchName = null;
    let willVerify = false;
    let willUpgrade = false;
    let willUpgradePriority = false;
    let willUpgradeName = false;
    const otherOffices = [];

    if (sameRow) {
      isSameOfficeDup = true;
      isExactSameOfficeDup = Boolean(exactRow);
      isPhoneticSameOfficeDup = Boolean(!exactRow && phonRow);
      sameOfficeMatchType = exactRow ? "exact" : "phonetic";
      sameOfficeMatchName = sameRow.Address;
      sameOfficeMatchRow = sameRow;
      const existingPrio = Number(sameRow.priority ?? 0);
      const existingIsOffice = Boolean(detectOfficeType(sameRow.Address));
      willVerify = existingPrio === -1 && effectivePrio >= 0;
      willUpgradeName = !existingIsOffice && Boolean(officeType);
      willUpgradePriority = effectivePrio > existingPrio;
      willUpgrade = willUpgradeName || willUpgradePriority;
    } else {
      const skel = postalPhoneticSkeleton(addr);
      const nearRow = skel
        ? byOfficeSkeleton.get(offLower)?.get(skel) || null
        : null;
      if (nearRow) {
        isSameOfficeNearDup = true;
        sameOfficeNearMatchName = nearRow.Address;
      }

      const seenOther = new Set();
      const collect = (mapObj) => {
        if (!mapObj) return;
        mapObj.forEach((info, oLower) => {
          if (oLower === offLower || seenOther.has(oLower)) return;
          seenOther.add(oLower);
          otherOffices.push(info);
        });
      };
      collect(globalByExact.get(addrExactKey));
      if (pKey) collect(globalByPhonetic.get(pKey));

      if (otherOffices.length > 0) {
        otherOffices.forEach((o) => {
          const k = o.office.toLowerCase();
          if (!crossOfficeMap.has(k)) {
            crossOfficeMap.set(k, {
              office: o.office,
              pin: o.pin,
              samples: [],
            });
          }
          const grp = crossOfficeMap.get(k);
          if (!grp.samples.includes(addr)) grp.samples.push(addr);
        });
      }
    }

    const analyzed = {
      ...entry,
      address: addr,
      office,
      officeType,
      effectivePrio,
      isSameOfficeDup,
      isExactSameOfficeDup,
      isPhoneticSameOfficeDup,
      sameOfficeMatchType,
      sameOfficeMatchName,
      sameOfficeMatchRow,
      isSameOfficeNearDup,
      sameOfficeNearMatchName,
      willVerify,
      willUpgrade,
      willUpgradePriority,
      willUpgradeName,
      otherOffices,
    };

    items.push(analyzed);
    if (isSameOfficeDup) {
      sameOfficeDupItems.push(analyzed);
      if (isExactSameOfficeDup) exactDupItems.push(analyzed);
      if (isPhoneticSameOfficeDup) phoneticDupItems.push(analyzed);
      if (willVerify) verifyItems.push(analyzed);
      if (willUpgrade) upgradeItems.push(analyzed);
      else pureDupItems.push(analyzed);
    } else {
      newItems.push(analyzed);
      if (isSameOfficeNearDup) sameOfficeNearDupItems.push(analyzed);
      if (otherOffices.length > 0) crossOfficeItems.push(analyzed);
    }
  }

  const crossOfficeGroups = Array.from(crossOfficeMap.values()).sort(
    (a, b) => b.samples.length - a.samples.length
  );

  return {
    items,
    totalCount: items.length,
    newItems,
    sameOfficeDupItems,
    exactDupItems,
    phoneticDupItems,
    sameOfficeNearDupItems,
    verifyItems,
    upgradeItems,
    pureDupItems,
    boCount,
    villageCount: items.length - boCount,
    crossOfficeItems,
    crossOfficeGroups,
    byOfficeCount,
  };
}

function formatConflictMatchTier(row) {
  if (!row) return "";
  const ot = detectOfficeType(row.Address);
  if (ot) return `📮 ${ot}`;
  const p = Number(row.priority ?? 0);
  if (p >= 1) return "⚡ Priority";
  if (p === -1) return "⚠️ Unverified";
  return "✓ Verified";
}

function buildSameOfficeDupWarningHTML(analysis, showOfficeName = true) {
  if (!analysis || !analysis.sameOfficeDupItems?.length) return "";

  const items = analysis.sameOfficeDupItems;
  const maxLines = 8;
  const lines = items
    .slice(0, maxLines)
    .map((it) => {
      const isPhon = it.isPhoneticSameOfficeDup;
      const sym = isPhon ? "≈" : "=";
      const kindTag = isPhon ? "Phonetic" : "Exact";
      const tierTag = formatConflictMatchTier(it.sameOfficeMatchRow);
      const metaParts = [kindTag, tierTag].filter(Boolean).join(" • ");
      const offSuffix =
        showOfficeName && it.office
          ? ` <span style="opacity:0.82;">in ${escapeHTML(it.office)}</span>`
          : "";
      return `<b>${escapeHTML(it.address)}</b> ${sym} <b>${escapeHTML(
        it.sameOfficeMatchName || it.address
      )}</b>${offSuffix} <span style="opacity:0.82; font-size:11px;">(${escapeHTML(
        metaParts
      )})</span>`;
    })
    .join("<br>");

  const extra =
    items.length > maxLines
      ? `<br><span style="opacity:0.85;">+${items.length - maxLines} more ${
          items.length - maxLines === 1 ? "conflict" : "conflicts"
        }</span>`
      : "";

  const hasPhonetic = (analysis.phoneticDupItems?.length || 0) > 0;
  const hint = hasPhonetic
    ? `<div style="margin-top:4px; font-size:11.5px; opacity:0.88;">If a phonetic match is a <b>different village</b>, turn ON <b>Add as separate</b> below so it isn't merged.</div>`
    : "";

  return `
    <div class="confirm-callout is-warning">
      <strong>⚠️ Conflicts with Existing DB ${
        items.length === 1 ? "Address" : `Addresses (${items.length})`
      }</strong>
      <div style="margin-top:4px;">${lines}${extra}</div>
      ${hint}
    </div>`;
}

function buildPhoneticOverrideToggleHTML(analysis) {
  const count = analysis?.phoneticDupItems?.length || 0;
  if (count === 0) return "";
  return `
    <div class="dm-toggle-row">
      <div style="min-width:0;">
        <strong style="display:block; font-size:12.5px; color:var(--text);">
          Add ${count} similar-sounding ${
    count === 1 ? "address" : "addresses"
  } as separate
        </strong>
        <span style="display:block; font-size:11.5px; color:var(--text-light); margin-top:2px;">
          Turn ON if ${
            count === 1
              ? "this is a different village"
              : "these are different villages"
          } (exact duplicates still stay blocked).
        </span>
      </div>
      <label class="dm-toggle-switch" title="Insert phonetic matches as separate addresses">
        <input type="checkbox" id="confirm-allow-phonetic-toggle" />
        <span class="dm-toggle-slider"></span>
      </label>
    </div>`;
}

function resolveConfirmUploadItems(analysis, skipDups, allowPhonetic) {
  if (!analysis || !Array.isArray(analysis.items)) return [];
  return analysis.items
    .filter((it) => {
      if (!skipDups) return true;
      if (!it.isSameOfficeDup) return true;
      if (allowPhonetic && it.isPhoneticSameOfficeDup) return true;
      return false;
    })
    .map((it) => ({
      ...it,
      allowPhoneticDup: Boolean(allowPhonetic && it.isPhoneticSameOfficeDup),
    }));
}

function buildSameOfficeVariantWarningHTML(analysis) {
  if (!analysis || !analysis.sameOfficeNearDupItems?.length) return "";

  const items = analysis.sameOfficeNearDupItems;
  const sampleLines = items
    .slice(0, 6)
    .map(
      (it) =>
        `<b>${escapeHTML(it.address)}</b> ≈ ${escapeHTML(
          it.sameOfficeNearMatchName
        )}${
          it.office
            ? ` <span style="opacity:0.8;">(${escapeHTML(it.office)})</span>`
            : ""
        }`
    )
    .join("<br>");

  const extra =
    items.length > 6
      ? `<br><span style="opacity:0.85;">+${items.length - 6} more spelling ${
          items.length - 6 === 1 ? "variant" : "variants"
        }</span>`
      : "";

  return `
    <div class="confirm-callout is-warning">
      <strong>🔎 Possible Spelling Variant in Same Office (${items.length} ${
    items.length === 1 ? "match" : "matches"
  })</strong>
      <div style="margin-top:4px;">${sampleLines}${extra}</div>
      <div style="margin-top:4px; font-size:11.5px; opacity:0.85;">Not auto-blocked — remove duplicate spellings before submitting, or proceed if it is a distinct village.</div>
    </div>`;
}

function buildCrossOfficeWarningHTML(analysis) {
  if (!analysis || analysis.crossOfficeItems.length === 0) return "";

  const totalMatches = analysis.crossOfficeItems.length;
  const topGroups = analysis.crossOfficeGroups
    .slice(0, 3)
    .map((g) => {
      const sampleStr = g.samples.slice(0, 3).map(escapeHTML).join(", ");
      const extra = g.samples.length > 3 ? ` +${g.samples.length - 3}` : "";
      return `<b>${escapeHTML(g.office)}</b>${
        g.pin ? ` (${escapeHTML(g.pin)})` : ""
      }: ${sampleStr}${extra}`;
    })
    .join("<br>");

  const moreOffices =
    analysis.crossOfficeGroups.length > 3
      ? `<br><span style="opacity:0.85;">+${
          analysis.crossOfficeGroups.length - 3
        } more office(s)</span>`
      : "";

  return `
    <div class="confirm-callout is-warning">
      <strong>⚠️ Possible Wrong Office (${totalMatches} ${
    totalMatches === 1 ? "match" : "matches"
  } in other offices)</strong>
      <div style="margin-top:4px;">${topGroups}${moreOffices}</div>
    </div>`;
}

function buildUploadDestinationHTML(isDirectOnly = false) {
  if (isDirectOnly || isCurrentUserAdmin) {
    return `
      <div class="confirm-callout is-success">
        🛡️ <strong>Admin Direct:</strong> Publishes immediately to the live database for all staff.
      </div>`;
  }
  const votes =
    typeof getCommunityVoteThreshold === "function"
      ? getCommunityVoteThreshold()
      : 5;
  return `
    <div class="confirm-callout is-info">
      🗳️ <strong>Community Review:</strong> Goes to <b>Approvals</b> (publishes after ${votes} colleague votes or an Admin approval).
    </div>`;
}

function renderConfirmDiffLine(icon, oldVal, newVal, fallback = "N/A") {
  const o = String(oldVal ?? "").trim() || fallback;
  const n = String(newVal ?? "").trim() || fallback;
  if (o !== n) {
    return `<div class="confirm-diff-row">${icon} <span style="text-decoration:line-through; color:var(--text-light);">${escapeHTML(
      o
    )}</span> ➡️ <b>${escapeHTML(n)}</b></div>`;
  }
  return `<div class="confirm-diff-row">${icon} ${escapeHTML(n)}</div>`;
}

function buildConfirmAddressChipsSection(
  label,
  items,
  prefix = "",
  extraCls = "",
  maxItems = 30
) {
  if (!Array.isArray(items) || items.length === 0) return "";
  const chips = items
    .slice(0, maxItems)
    .map(
      (it) =>
        `<span class="confirm-chip ${extraCls}">${prefix}${escapeHTML(
          typeof it === "string" ? it : it.Address
        )}</span>`
    )
    .join("");
  const extra =
    items.length > maxItems
      ? `<span class="confirm-chip">+${items.length - maxItems} more</span>`
      : "";
  return `
    <div class="confirm-chips-section">
      <span class="confirm-chips-label">${escapeHTML(label)}</span>
      <div class="confirm-chips-wrap">${chips}${extra}</div>
    </div>`;
}

function wireConfirmSkipDupsToggle({
  bodyEl,
  submitBtn,
  analysis = null,
  newCount,
  totalCount,
  formatLabel,
  onToggle,
}) {
  const skipToggle = bodyEl?.querySelector("#confirm-skip-dups-toggle");
  const phoneticToggle = bodyEl?.querySelector(
    "#confirm-allow-phonetic-toggle"
  );
  const countValEl = bodyEl?.querySelector("#confirm-upload-count-val");

  const syncState = () => {
    const skip = Boolean(skipToggle?.checked);
    const allowPhonetic = Boolean(phoneticToggle?.checked);
    const resolvedItems = analysis
      ? resolveConfirmUploadItems(analysis, skip, allowPhonetic)
      : null;
    const activeCount = resolvedItems
      ? resolvedItems.length
      : skip
      ? newCount
      : totalCount;

    if (typeof onToggle === "function") {
      onToggle(skip, allowPhonetic, activeCount);
    }
    if (countValEl) countValEl.textContent = `${activeCount} ready`;
    if (submitBtn) {
      submitBtn.disabled = activeCount <= 0;
      submitBtn.textContent = formatLabel(activeCount, { skip, allowPhonetic });
    }
    bodyEl?.querySelectorAll("[data-confirm-dup]").forEach((chip) => {
      const dupKind = chip.getAttribute("data-confirm-dup");
      const isSkipped =
        skip &&
        (dupKind === "1" ||
          dupKind === "exact" ||
          (dupKind === "phonetic" && !allowPhonetic));
      chip.classList.toggle("is-skipped", isSkipped);
    });
  };

  if (skipToggle) skipToggle.addEventListener("change", syncState);
  if (phoneticToggle) phoneticToggle.addEventListener("change", syncState);
  syncState();
}

function confirmBulkSameOfficeUpload({
  office,
  pin,
  priority = 0,
  addresses = [],
  rawCount = null,
  skippedSelfParentCount = 0,
  batchDesc = "",
  referenceFile = null,
  onConfirm,
}) {
  const isPriority = Number(priority) === 1;
  const analysis = analyzeUploadEntries(
    addresses.map((addr) => ({ address: addr, office, pin, priority }))
  );

  const currentOfficeCount =
    analysis.byOfficeCount.get(String(office || "").toLowerCase()) || 0;
  const inPasteDups =
    typeof rawCount === "number"
      ? Math.max(0, rawCount - addresses.length - skippedSelfParentCount)
      : 0;

  const typePillHtml = isPriority
    ? `<span class="confirm-pill is-priority">⚡ Priority</span>`
    : `<span class="confirm-pill is-regular">✓ Regular (Verified)</span>`;

  const breakdownParts = [];
  if (analysis.boCount > 0) {
    breakdownParts.push(
      `${analysis.boCount} ${
        analysis.boCount === 1 ? "Office/BO" : "Offices/BOs"
      }`
    );
  }
  if (analysis.villageCount > 0) {
    breakdownParts.push(
      `${analysis.villageCount} ${
        analysis.villageCount === 1 ? "village" : "villages"
      }`
    );
  }

  const hasRefFile = Boolean(referenceFile);
  const dupCount = analysis.sameOfficeDupItems.length;
  const newCount = analysis.newItems.length;
  const verifyCount = analysis.verifyItems.length;
  const upgradeCount = analysis.upgradeItems.length;
  const defaultSkipDups =
    dupCount > 0 && newCount > 0 && upgradeCount === 0 && !hasRefFile;

  const autoCleanNotes = [];
  if (inPasteDups > 0) {
    autoCleanNotes.push(
      `${inPasteDups} repeated ${
        inPasteDups === 1 ? "entry" : "entries"
      } in pasted list merged`
    );
  }
  if (skippedSelfParentCount > 0) {
    autoCleanNotes.push(
      `${skippedSelfParentCount} parent HO/SO ${
        skippedSelfParentCount === 1 ? "row" : "rows"
      } skipped`
    );
  }

  const dupDetails = [];
  if (verifyCount > 0) dupDetails.push(`${verifyCount} will verify`);
  const otherUpgrades = Math.max(0, upgradeCount - verifyCount);
  if (otherUpgrades > 0) dupDetails.push(`${otherUpgrades} will upgrade`);
  if (hasRefFile) dupDetails.push("linked to reference file");

  const dupStatusText =
    dupCount === 0
      ? `✅ All ${newCount} are new to this office`
      : dupDetails.length > 0
      ? `${newCount} new • ${dupCount} matched in office (${dupDetails.join(
          ", "
        )})`
      : `${newCount} new • ${dupCount} already exist in office`;

  const skipSubText = hasRefFile
    ? `Off by default so matched ${
        dupCount === 1 ? "address gets" : "addresses get"
      } linked to your reference file in Record History.`
    : upgradeCount > 0
    ? `Note: Turning this ON also skips ${
        verifyCount > 0 ? "verifying/upgrading" : "upgrading"
      } ${upgradeCount} existing ${upgradeCount === 1 ? "entry" : "entries"}.`
    : `Upload only the ${newCount} new ${
        newCount === 1 ? "address" : "addresses"
      }.`;

  const skipToggleHtml =
    dupCount > 0
      ? `
      <div class="dm-toggle-row">
        <div style="min-width:0;">
          <strong style="display:block; font-size:12.5px; color:var(--text);">
            Skip ${dupCount} already-existing ${
          dupCount === 1 ? "address" : "addresses"
        }
          </strong>
          <span style="display:block; font-size:11.5px; color:var(--text-light); margin-top:2px;">
            ${skipSubText}
          </span>
        </div>
        <label class="dm-toggle-switch" title="Skip existing duplicates">
          <input type="checkbox" id="confirm-skip-dups-toggle" ${
            defaultSkipDups ? "checked" : ""
          } />
          <span class="dm-toggle-slider"></span>
        </label>
      </div>`
      : "";

  const PREVIEW_LIMIT = 50;
  const previewChipsHtml = analysis.items
    .slice(0, PREVIEW_LIMIT)
    .map((it) => {
      const cls = [
        "confirm-chip",
        it.isSameOfficeDup ? "is-dup" : "",
        it.officeType ? "is-office" : "",
        it.isSameOfficeDup && defaultSkipDups ? "is-skipped" : "",
      ]
        .filter(Boolean)
        .join(" ");
      const icon = it.isSameOfficeDup
        ? "⚠️ "
        : it.isSameOfficeNearDup
        ? "🔎 "
        : it.officeType
        ? "📮 "
        : isPriority
        ? "⚡ "
        : "";
      const tip = it.isSameOfficeDup
        ? ` title="${
            it.isPhoneticSameOfficeDup ? "Phonetic match" : "Exact match"
          }: ${escapeHTML(it.sameOfficeMatchName || it.address)}"`
        : it.isSameOfficeNearDup
        ? ` title="Possible spelling variant of: ${escapeHTML(
            it.sameOfficeNearMatchName
          )}"`
        : "";
      const showConflict =
        it.isSameOfficeDup &&
        it.sameOfficeMatchName &&
        it.sameOfficeMatchName.toLowerCase() !== it.address.toLowerCase();
      const dupAttr = it.isExactSameOfficeDup
        ? "exact"
        : it.isPhoneticSameOfficeDup
        ? "phonetic"
        : "0";
      return `<span class="${cls}" data-confirm-dup="${dupAttr}"${tip}>${icon}${escapeHTML(
        it.address
      )}${
        showConflict ? ` ≈ ${escapeHTML(it.sameOfficeMatchName)}` : ""
      }</span>`;
    })
    .join("");
  const extraChipsHtml =
    analysis.totalCount > PREVIEW_LIMIT
      ? `<span class="confirm-chip">+${
          analysis.totalCount - PREVIEW_LIMIT
        } more</span>`
      : "";

  const batchNoteHtml = batchDesc
    ? `<strong>📝 ${escapeHTML(batchDesc)}</strong>`
    : `<strong style="color:var(--text-light); font-weight:600;">No batch note added</strong>`;

  const refMeta = referenceFile
    ? getBatchReferenceTypeMeta(referenceFile.mime, referenceFile.name)
    : null;
  const refTileHtml = referenceFile
    ? `<div class="confirm-stat-tile is-full">
           <span>Reference File</span>
           <strong>${refMeta.icon} ${escapeHTML(referenceFile.name)}${
        referenceFile.size
          ? ` (${escapeHTML(formatFileSizeCompact(referenceFile.size))})`
          : ""
      }${referenceFile.isExisting ? " • Shared File" : ""}</strong>
         </div>`
    : "";

  const bodyHtml = `
      <div class="confirm-hero-box">
        <div class="confirm-hero-office">🏢 ${escapeHTML(office)}</div>
        <div class="confirm-hero-meta">
          <span>📍 PIN: ${escapeHTML(pin || "N/A")}</span>
          <span>•</span>
          <span>Currently ${currentOfficeCount} ${
    currentOfficeCount === 1 ? "address" : "addresses"
  }</span>
        </div>
      </div>
  
      <div class="confirm-stat-grid">
        <div class="confirm-stat-tile">
          <span>Addresses</span>
          <strong id="confirm-upload-count-val">${
            defaultSkipDups ? newCount : analysis.totalCount
          } ready</strong>
          ${
            breakdownParts.length
              ? `<div style="font-size:11px; color:var(--text-light); margin-top:2px;">${breakdownParts.join(
                  " • "
                )}</div>`
              : ""
          }
        </div>
        <div class="confirm-stat-tile">
          <span>Upload Type</span>
          <div style="margin-top:2px;">${typePillHtml}</div>
        </div>
        <div class="confirm-stat-tile is-full">
          <span>Duplicate Check (Same Office)</span>
          <strong style="font-size:12.5px;">${dupStatusText}</strong>
        </div>
        <div class="confirm-stat-tile is-full">
          <span>Batch Description</span>
          ${batchNoteHtml}
        </div>
        ${refTileHtml}
      </div>

    ${
      autoCleanNotes.length > 0
        ? `<div class="confirm-callout is-info">ℹ️ ${escapeHTML(
            autoCleanNotes.join(" • ")
          )}</div>`
        : ""
    }
    ${buildSameOfficeDupWarningHTML(analysis, false)}
    ${buildSameOfficeVariantWarningHTML(analysis)}
    ${buildCrossOfficeWarningHTML(analysis)}
    ${buildPhoneticOverrideToggleHTML(analysis)}
    ${skipToggleHtml}

    <div class="confirm-chips-section">
      <span class="confirm-chips-label">Addresses Preview</span>
      <div class="confirm-chips-wrap">${previewChipsHtml}${extraChipsHtml}</div>
    </div>

    ${buildUploadDestinationHTML(
      Boolean(
        isCurrentUserAdmin ||
          (typeof getDeliveryOfficeByName === "function" &&
            typeof canAdminOffice === "function" &&
            canAdminOffice(getDeliveryOfficeByName(office)?.id))
      )
    )}
  `;

  let skipDuplicates = defaultSkipDups;
  let allowPhoneticDup = false;
  const isEffBulkAdmin = Boolean(
    isCurrentUserAdmin ||
      (typeof getDeliveryOfficeByName === "function" &&
        typeof canAdminOffice === "function" &&
        canAdminOffice(getDeliveryOfficeByName(office)?.id))
  );
  const actionVerb = isEffBulkAdmin ? "Add" : "Submit";
  const formatSubmitLabel = (count) =>
    count <= 0
      ? "0 New Addresses"
      : `${actionVerb} ${count} ${count === 1 ? "Address" : "Addresses"}${
          isPriority ? " ⚡" : ""
        }`;

  const initialCount = skipDuplicates ? newCount : analysis.totalCount;

  showCustomConfirm(
    `Confirm ${isPriority ? "Priority " : ""}Upload`,
    "Review the target office, type, and address stats before proceeding.",
    formatSubmitLabel(initialCount),
    () => {
      const finalItems = resolveConfirmUploadItems(
        analysis,
        skipDuplicates,
        allowPhoneticDup
      );
      const finalAddresses = finalItems.map((it) => it.address);
      if (typeof onConfirm === "function") {
        onConfirm(finalAddresses, {
          skipDuplicates,
          allowPhoneticDup,
          finalItems,
          analysis,
        });
      }
    },
    {
      tone: isPriority ? "priority" : "primary",
      bodyHtml,
      onReady: ({ bodyEl, submitBtn }) => {
        wireConfirmSkipDupsToggle({
          bodyEl,
          submitBtn,
          analysis,
          newCount,
          totalCount: analysis.totalCount,
          formatLabel: formatSubmitLabel,
          onToggle: (skip, allowPhon) => {
            skipDuplicates = skip;
            allowPhoneticDup = allowPhon;
          },
        });
      },
    }
  );
}

/* --- PERSISTENT BACKGROUND JOB MANAGER --- */
let backgroundJobs = [];
let bgJobSeq = 0;

function renderBackgroundJobPill() {
  const pill = document.getElementById("bg-job-pill");
  if (!pill) return;

  if (!backgroundJobs.length) {
    pill.classList.add("hidden");
    pill.classList.remove("is-error");
    pill.innerHTML = "";
    return;
  }

  // Prioritize showing failed jobs so errors are never missed
  const activeJob =
    backgroundJobs.find((j) => j.status === "error") || backgroundJobs[0];
  const extraCount = backgroundJobs.length - 1;
  const countBadge =
    extraCount > 0
      ? `<span class="bg-job-pill-count">+${extraCount} more</span>`
      : "";

  pill.classList.remove("hidden");
  pill.classList.toggle("is-error", activeJob.status === "error");

  if (activeJob.status === "running") {
    pill.innerHTML = `
      <div class="bg-job-pill-top">
        <span aria-hidden="true">⏳</span>
        <span class="bg-job-pill-text">${escapeHTML(activeJob.label)}</span>
        ${countBadge}
      </div>
    `;
    return;
  }

  const safeId = escapeForOnclick(activeJob.id);
  const restoreBtn =
    typeof activeJob.restore === "function"
      ? `<button type="button" class="bg-job-btn is-restore" onclick="restoreBackgroundJob('${safeId}')">↩️ Restore</button>`
      : "";

  pill.innerHTML = `
    <div class="bg-job-pill-top">
      <span aria-hidden="true">⚠️</span>
      <span class="bg-job-pill-text">Failed: ${escapeHTML(
        activeJob.label
      )}</span>
      ${countBadge}
    </div>
    <div class="bg-job-pill-actions">
      <button type="button" class="bg-job-btn is-primary" onclick="retryBackgroundJob('${safeId}')">🔄 Retry</button>
      <button type="button" class="bg-job-btn" onclick="viewBackgroundJobError('${safeId}')">Details</button>
      ${restoreBtn}
      <button type="button" class="bg-job-btn is-dismiss" onclick="dismissBackgroundJob('${safeId}')" aria-label="Dismiss">✕</button>
    </div>
  `;
}

async function executeBackgroundJob(job) {
  if (!job) return;
  job.status = "running";
  job.error = "";
  renderBackgroundJobPill();

  const updateLabel = (nextLabel) => {
    if (!nextLabel) return;
    job.label = String(nextLabel);
    renderBackgroundJobPill();
  };

  try {
    await job.run(updateLabel);
    backgroundJobs = backgroundJobs.filter((j) => j.id !== job.id);
    renderBackgroundJobPill();
  } catch (err) {
    console.error("Background job failed:", job.label, err);
    job.status = "error";
    job.error = isNetworkError(err)
      ? "Network connection lost. Tap Retry when you are back online, or Restore to edit."
      : err?.message || String(err || "Unexpected error");
    renderBackgroundJobPill();
    showToast(`Failed: ${job.label}`, "error");
  }
}

function runBackgroundJob({ label, run, restore = null }) {
  const job = {
    id: `bgjob_${Date.now()}_${++bgJobSeq}`,
    label: String(label || "Saving changes..."),
    status: "running",
    error: "",
    run,
    restore,
  };
  backgroundJobs.push(job);
  renderBackgroundJobPill();
  executeBackgroundJob(job);
  return job.id;
}

function retryBackgroundJob(jobId) {
  const job = backgroundJobs.find((j) => j.id === jobId);
  if (!job || job.status === "running") return;
  executeBackgroundJob(job);
}

function viewBackgroundJobError(jobId) {
  const job = backgroundJobs.find((j) => j.id === jobId);
  if (!job) return;
  showCustomAlert(
    "Background Save Failed",
    `${job.label}\n\n${job.error || "Unknown error"}`
  );
}

function restoreBackgroundJob(jobId) {
  const job = backgroundJobs.find((j) => j.id === jobId);
  if (!job) return;
  backgroundJobs = backgroundJobs.filter((j) => j.id !== jobId);
  renderBackgroundJobPill();
  if (typeof job.restore === "function") {
    try {
      job.restore();
    } catch (err) {
      console.error("Failed to restore background job draft:", err);
      showToast("Could not restore draft.", "error");
    }
  }
}

function dismissBackgroundJob(jobId) {
  backgroundJobs = backgroundJobs.filter((j) => j.id !== jobId);
  renderBackgroundJobPill();
}

function clearBackgroundJobs() {
  backgroundJobs = [];
  renderBackgroundJobPill();
}

// --- SHARED ADDRESS DETAILS & GOOGLE MAPS HELPERS (BOOT-AVAILABLE) ---
const PO_INFO_MAPS_URL_RE =
  /^https?:\/\/((www\.|m\.)?google\.[a-z]{2,3}(\.[a-z]{2})?\/maps([/?#].*)?|maps\.google\.[a-z]{2,3}(\.[a-z]{2})?([/?#].*)?|(www\.)?goo\.gl\/maps\/.+|maps\.app\.goo\.gl\/.+)$/i;
const PO_INFO_COORDS_RE =
  /^([-+]?\d{1,2}(?:\.\d+)?)\s*,\s*([-+]?\d{1,3}(?:\.\d+)?)$/;
const PO_INFO_GEO_RE =
  /^geo:([-+]?\d{1,2}(?:\.\d+)?)\s*,\s*([-+]?\d{1,3}(?:\.\d+)?)([?;].*)?$/i;

function getPostOfficeDetail(postOfficeId) {
  if (
    postOfficeId === undefined ||
    postOfficeId === null ||
    postOfficeId === ""
  ) {
    return null;
  }
  if (typeof hydratePostOfficeDetailsFromCache === "function") {
    hydratePostOfficeDetailsFromCache();
  }
  const idNum = Number(postOfficeId);
  if (
    Number.isFinite(idNum) &&
    typeof postOfficeDetailsByPoIdMap !== "undefined"
  ) {
    return postOfficeDetailsByPoIdMap.get(idNum) || null;
  }
  return null;
}

function normalizePoMapInput(rawValue) {
  const trimmed = String(rawValue || "").trim();
  if (!trimmed) return { ok: true, value: "" };

  // Extract URL from Android Google Maps "Share -> Copy" text (e.g. "Place Name https://maps.app.goo.gl/...")
  const urlMatch = trimmed.match(/https?:\/\/[^\s"'<>]+/i);
  const candidate = urlMatch ? urlMatch[0] : trimmed;

  const coordMatch = candidate.match(PO_INFO_COORDS_RE);
  if (coordMatch) {
    const lat = Number(coordMatch[1]);
    const lng = Number(coordMatch[2]);
    if (lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      return {
        ok: false,
        error: "Coordinates out of valid range (lat -90..90, lng -180..180).",
      };
    }
    return {
      ok: true,
      value: `https://www.google.com/maps/search/?api=1&query=${coordMatch[1]},${coordMatch[2]}`,
    };
  }

  const geoMatch = candidate.match(PO_INFO_GEO_RE);
  if (geoMatch) {
    const lat = Number(geoMatch[1]);
    const lng = Number(geoMatch[2]);
    if (lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      return {
        ok: false,
        error: "Coordinates out of valid range (lat -90..90, lng -180..180).",
      };
    }
    return {
      ok: true,
      value: `https://www.google.com/maps/search/?api=1&query=${geoMatch[1]},${geoMatch[2]}`,
    };
  }

  if (!/\s/.test(candidate) && PO_INFO_MAPS_URL_RE.test(candidate)) {
    const httpsUrl = candidate.replace(/^http:\/\//i, "https://");
    if (httpsUrl.length > 500) {
      return {
        ok: false,
        error:
          "Google Maps link is too long (max 500 chars). Use the Share short link.",
      };
    }
    return { ok: true, value: httpsUrl };
  }

  return {
    ok: false,
    error: "Please enter a valid Google Maps link or coordinates (lat, lng).",
  };
}

function extractSixDigitPincode(recordOrPin) {
  const rawVal =
    recordOrPin && typeof recordOrPin === "object"
      ? recordOrPin.Pin ?? recordOrPin.pin ?? ""
      : recordOrPin ?? "";
  const rawPin = String(rawVal).trim();
  if (/^\d{6}$/.test(rawPin)) return rawPin;
  const match = rawPin.match(/\b(\d{6})\b/);
  return match ? match[1] : "";
}

function buildFallbackGoogleMapsUrl(recordOrPin) {
  const pin6 = extractSixDigitPincode(recordOrPin);
  if (!pin6) {
    return "https://www.google.com/maps";
  }
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    pin6
  )}`;
}

function resolvePoMapLaunchInfo(record, detailRow) {
  const rawSaved = detailRow?.maps_url ? String(detailRow.maps_url).trim() : "";
  if (rawSaved) {
    const parsed = normalizePoMapInput(rawSaved);
    if (parsed.ok && parsed.value) {
      return {
        url: parsed.value,
        hasCustomLink: true,
        label: `Saved Map Link:\n${parsed.value}`,
      };
    }
  }
  const pin6 = extractSixDigitPincode(record);
  return {
    url: buildFallbackGoogleMapsUrl(record),
    hasCustomLink: false,
    label: pin6
      ? `No custom link — opens Google Maps for PIN ${pin6}`
      : "No custom link or 6-digit PIN — opens Google Maps",
  };
}

function hasCustomPoMapLink(postOfficeId) {
  const det = getPostOfficeDetail(postOfficeId);
  const rawSaved = det?.maps_url ? String(det.maps_url).trim() : "";
  if (!rawSaved) return false;
  const parsed = normalizePoMapInput(rawSaved);
  return Boolean(parsed.ok && parsed.value);
}

function openRecordGoogleMaps(recordId, fallbackPin = "") {
  if (typeof closeAllDirectoryActionTrays === "function") {
    closeAllDirectoryActionTrays();
  }
  const hasId =
    recordId !== undefined && recordId !== null && String(recordId) !== "";
  const rec = hasId
    ? (cachedPostOffices || []).find(
        (r) => String(r.id) === String(recordId)
      ) || { id: recordId, Pin: fallbackPin }
    : { Pin: fallbackPin };
  const det = getPostOfficeDetail(rec?.id);
  const { url, hasCustomLink } = resolvePoMapLaunchInfo(rec, det);
  const pin6 = extractSixDigitPincode(rec);

  if (!hasCustomLink && !pin6) {
    showToast("⚠️ No map link or 6-digit PIN available.", "warning");
    return;
  }
  if (navigator.vibrate) navigator.vibrate(16);
  window.open(url, "_blank", "noopener,noreferrer");
}

function openPinGoogleMaps(pinValue) {
  if (typeof closeAllDirectoryActionTrays === "function") {
    closeAllDirectoryActionTrays();
  }
  const pin6 = extractSixDigitPincode(pinValue);
  if (!pin6) {
    showToast("⚠️ Valid 6-digit PIN not available.", "warning");
    return;
  }
  if (navigator.vibrate) navigator.vibrate(16);
  window.open(
    `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
      pin6
    )}`,
    "_blank",
    "noopener,noreferrer"
  );
}

// =========================================================
// USAGE TRACKING & DAILY IST QUOTA ENGINE (SHADOW-READY)
// =========================================================
const USAGE_STORAGE_PREFIX = "dakmitra_usage_state_";
const USAGE_IDB_NAME = "dakmitra_quota_vault";
const USAGE_IDB_STORE = "kv";
const IST_OFFSET_MS = 330 * 60 * 1000;
const USAGE_SHIFT_OFFSET_MS = 17 * 60 * 60 * 1000; // Operational Set: 5:00 PM -> 4:59:59 PM IST

let _usageIdbPromise = null;
let _usageFlushInFlight = false;
let _usageAreaTimer = { area: "search", startedAt: 0 };

function createEmptyUsageCounters() {
  return {
    search_lookups: 0,
    directory_lookups: 0,
    learn_actions: 0,
    ai_calls: 0,
    ref_downloads: 0,
    server_reads: 0,
    db_writes: 0,
    active_seconds: 0,
    area_seconds: {},
    est_egress_kb: 0,
  };
}

function getClientIstDateKey(tsMs = Date.now()) {
  const netOffsetMs = IST_OFFSET_MS - USAGE_SHIFT_OFFSET_MS;
  const d = new Date(Number(tsMs || Date.now()) + netOffsetMs);
  return d.toISOString().slice(0, 10);
}

function getNextIstMidnightMs(nowMs = Date.now()) {
  const netOffsetMs = IST_OFFSET_MS - USAGE_SHIFT_OFFSET_MS;
  const shifted = new Date(Number(nowMs || Date.now()) + netOffsetMs);
  const nextShiftUtc = Date.UTC(
    shifted.getUTCFullYear(),
    shifted.getUTCMonth(),
    shifted.getUTCDate() + 1
  );
  return nextShiftUtc - netOffsetMs;
}

function formatTimeUntilIstRefill(nowMs = Date.now()) {
  const diffMs = Math.max(0, getNextIstMidnightMs(nowMs) - nowMs);
  const totalMin = Math.ceil(diffMs / 60000);
  const hrs = Math.floor(totalMin / 60);
  const mins = totalMin % 60;
  if (hrs <= 0) return `${Math.max(1, mins)}m`;
  return mins > 0 ? `${hrs}h ${mins}m` : `${hrs}h`;
}

function getUsageStorageKey(uid = null) {
  return `${USAGE_STORAGE_PREFIX}${uid || currentUserId || "guest"}`;
}

function createFreshUsageState(uid = null) {
  const now = Date.now();
  return {
    userId: uid || currentUserId || null,
    date: getClientIstDateKey(now),
    server: createEmptyUsageCounters(),
    pending: createEmptyUsageCounters(),
    bonusLookups: 0,
    plan: {
      plan_code: "free",
      effective_plan: "free",
      is_exempt: false,
      is_expired: false,
      expires_at: null,
      custom_limits: null,
    },
    lastOnlineMs: 0,
    serverNowOffsetMs: 0,
    maxSeenMs: now,
    offlineRefillDays: 0,
    clockTampered: false,
    warnedBuckets: {},
  };
}

let dmUsageState = createFreshUsageState(null);

function openUsageVaultDb() {
  if (!("indexedDB" in window)) return Promise.resolve(null);
  if (!_usageIdbPromise) {
    _usageIdbPromise = new Promise((resolve) => {
      try {
        const req = indexedDB.open(USAGE_IDB_NAME, 1);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(USAGE_IDB_STORE)) {
            db.createObjectStore(USAGE_IDB_STORE);
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
      } catch (_) {
        resolve(null);
      }
    });
  }
  return _usageIdbPromise;
}

function writeUsageVaultMirror(key, val) {
  openUsageVaultDb().then((db) => {
    if (!db) return;
    try {
      const tx = db.transaction(USAGE_IDB_STORE, "readwrite");
      tx.objectStore(USAGE_IDB_STORE).put(val, key);
    } catch (_) {}
  });
}

function readUsageVaultMirror(key) {
  return openUsageVaultDb().then((db) => {
    if (!db) return null;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(USAGE_IDB_STORE, "readonly");
        const req = tx.objectStore(USAGE_IDB_STORE).get(key);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => resolve(null);
      } catch (_) {
        resolve(null);
      }
    });
  });
}

function persistUsageStateLocal() {
  if (!dmUsageState.userId) return;
  const key = getUsageStorageKey(dmUsageState.userId);
  try {
    localStorage.setItem(key, JSON.stringify(dmUsageState));
  } catch (_) {}
  writeUsageVaultMirror(key, dmUsageState);
}

function mergeUsageCountersMax(target, source) {
  if (!source || typeof source !== "object") return;
  [
    "search_lookups",
    "directory_lookups",
    "learn_actions",
    "ai_calls",
    "ref_downloads",
    "server_reads",
    "db_writes",
    "active_seconds",
    "est_egress_kb",
  ].forEach((k) => {
    target[k] = Math.max(Number(target[k] || 0), Number(source[k] || 0));
  });
  if (source.area_seconds && typeof source.area_seconds === "object") {
    target.area_seconds = target.area_seconds || {};
    Object.keys(source.area_seconds).forEach((ak) => {
      target.area_seconds[ak] = Math.max(
        Number(target.area_seconds[ak] || 0),
        Number(source.area_seconds[ak] || 0)
      );
    });
  }
}

function ensureUsageStateLoaded(uid = null) {
  const targetUid = uid || currentUserId;
  if (!targetUid) return dmUsageState;
  if (dmUsageState.userId === targetUid) return dmUsageState;

  const key = getUsageStorageKey(targetUid);
  let saved = null;
  try {
    const raw = localStorage.getItem(key);
    if (raw) saved = JSON.parse(raw);
  } catch (_) {}

  const fresh = createFreshUsageState(targetUid);
  if (saved && typeof saved === "object") {
    dmUsageState = {
      ...fresh,
      ...saved,
      userId: targetUid,
      server: { ...createEmptyUsageCounters(), ...(saved.server || {}) },
      pending: { ...createEmptyUsageCounters(), ...(saved.pending || {}) },
      plan: { ...fresh.plan, ...(saved.plan || {}) },
      warnedBuckets:
        saved.warnedBuckets && typeof saved.warnedBuckets === "object"
          ? saved.warnedBuckets
          : {},
    };
  } else {
    dmUsageState = fresh;
  }

  // Reconcile asynchronously with IndexedDB vault after initial paint (keeps boot off IDB IPC)
  const scheduleVaultSync = () => {
    const run = window.requestIdleCallback || ((cb) => setTimeout(cb, 0));
    run(() => {
      if (dmUsageState.userId !== targetUid) return;
      readUsageVaultMirror(key).then((mirror) => {
        if (!mirror || dmUsageState.userId !== targetUid) return;
        if (mirror.date === dmUsageState.date) {
          mergeUsageCountersMax(dmUsageState.server, mirror.server);
          mergeUsageCountersMax(dmUsageState.pending, mirror.pending);
        }
        dmUsageState.maxSeenMs = Math.max(
          Number(dmUsageState.maxSeenMs || 0),
          Number(mirror.maxSeenMs || 0)
        );
        dmUsageState.lastOnlineMs = Math.max(
          Number(dmUsageState.lastOnlineMs || 0),
          Number(mirror.lastOnlineMs || 0)
        );
        dmUsageState.offlineRefillDays = Math.max(
          Number(dmUsageState.offlineRefillDays || 0),
          Number(mirror.offlineRefillDays || 0)
        );
        if (!saved && mirror.plan) {
          dmUsageState.plan = { ...dmUsageState.plan, ...mirror.plan };
        }
        persistUsageStateLocal();
        window.onUsageStateUpdated?.();
      });
    });
  };
  setTimeout(scheduleVaultSync, 900);

  return dmUsageState;
}

function getEffectiveNowMs() {
  return Date.now() + Number(dmUsageState.serverNowOffsetMs || 0);
}

function isUsageRoleExempt() {
  const cfg = getUsagePlansConfig();
  if (
    typeof isCurrentUserSuperadmin !== "undefined" &&
    isCurrentUserSuperadmin
  ) {
    return true;
  }
  if (
    cfg.exempt_admins &&
    typeof isCurrentUserAdmin !== "undefined" &&
    isCurrentUserAdmin
  ) {
    return true;
  }
  if (
    cfg.exempt_office_admins &&
    typeof currentUserOfficeAdminId !== "undefined" &&
    currentUserOfficeAdminId
  ) {
    return true;
  }
  return false;
}

function ensureUsageDateCurrent() {
  ensureUsageStateLoaded();
  const cfg = getUsagePlansConfig();
  const nowMs = getEffectiveNowMs();

  // Detect backward clock tampering offline (> 5 min backwards)
  if (!navigator.onLine && dmUsageState.maxSeenMs > 0) {
    if (nowMs + 5 * 60 * 1000 < dmUsageState.maxSeenMs) {
      if (!dmUsageState.clockTampered) {
        dmUsageState.clockTampered = true;
        persistUsageStateLocal();
      }
      return;
    }
  }
  if (nowMs > dmUsageState.maxSeenMs) {
    dmUsageState.maxSeenMs = nowMs;
  }

  const todayIst = getClientIstDateKey(nowMs);
  if (dmUsageState.date === todayIst) return;

  // Date rolled over to a new IST day
  if (!navigator.onLine) {
    const effPlan = getEffectiveClientPlanCode();
    const isProOrFreeExempt = isUsageRoleExempt() || effPlan !== "free";
    if (!isProOrFreeExempt) {
      if (
        Number(dmUsageState.offlineRefillDays || 0) > cfg.max_offline_refills
      ) {
        return;
      }
      dmUsageState.offlineRefillDays =
        Number(dmUsageState.offlineRefillDays || 0) + 1;
      if (dmUsageState.offlineRefillDays > cfg.max_offline_refills) {
        persistUsageStateLocal();
        return;
      }
    }
  } else {
    dmUsageState.offlineRefillDays = 0;
  }

  dmUsageState.date = todayIst;
  dmUsageState.server = createEmptyUsageCounters();
  dmUsageState.pending = createEmptyUsageCounters();
  dmUsageState.bonusLookups = 0;
  dmUsageState.warnedBuckets = {};
  persistUsageStateLocal();
}

function getEffectiveClientPlanCode() {
  if (isUsageRoleExempt()) return "unlimited";
  const p = dmUsageState.plan || {};
  const code = String(p.plan_code || "free").toLowerCase();
  if (code === "pro" || code === "unlimited") {
    if (p.expires_at) {
      const expMs = Date.parse(p.expires_at);
      if (Number.isFinite(expMs) && expMs <= getEffectiveNowMs()) {
        return "free";
      }
    }
    return code;
  }
  return "free";
}

function getBucketLimitForUser(bucketKey) {
  const cfg = getUsagePlansConfig();
  const effPlan = getEffectiveClientPlanCode();
  if (isUsageRoleExempt() || effPlan === "unlimited") return -1;

  const custom = dmUsageState.plan?.custom_limits;
  let baseLimit;
  if (custom && typeof custom === "object" && bucketKey in custom) {
    baseLimit = Number(custom[bucketKey]);
  } else {
    const table = effPlan === "pro" ? cfg.pro_limits : cfg.free_limits;
    baseLimit = Number(table?.[bucketKey] ?? -1);
  }

  if (!Number.isFinite(baseLimit) || baseLimit < 0) return -1;
  if (bucketKey === "lookups" && cfg.contribution_bonus?.enabled) {
    return baseLimit + Math.max(0, Number(dmUsageState.bonusLookups || 0));
  }
  return baseLimit;
}

function getQuotaSnapshot() {
  ensureUsageDateCurrent();
  const cfg = getUsagePlansConfig();
  const effPlan = getEffectiveClientPlanCode();
  const isExempt = isUsageRoleExempt();
  const s = dmUsageState.server;
  const p = dmUsageState.pending;

  const usedMap = {
    lookups:
      Number(s.search_lookups || 0) +
      Number(p.search_lookups || 0) +
      Number(s.directory_lookups || 0) +
      Number(p.directory_lookups || 0),
    learn: Number(s.learn_actions || 0) + Number(p.learn_actions || 0),
    ai_calls: Number(s.ai_calls || 0),
    ref_downloads: Number(s.ref_downloads || 0),
  };

  const buckets = {};
  ["lookups", "learn", "ai_calls", "ref_downloads"].forEach((key) => {
    const used = usedMap[key];
    const limit = getBucketLimitForUser(key);
    const unlimited = limit < 0;
    const remaining = unlimited ? Infinity : Math.max(0, limit - used);
    const pct = unlimited
      ? 0
      : limit === 0
      ? 100
      : Math.min(100, Math.round((used / limit) * 100));
    buckets[key] = {
      used,
      limit,
      remaining,
      pct,
      unlimited,
      exhausted: !unlimited && used >= limit,
    };
  });

  // Check offline grace window for non-exempt Free users
  let offlineLocked = false;
  let offlineReason = "";
  if (!navigator.onLine && !isExempt && effPlan === "free") {
    if (dmUsageState.clockTampered) {
      offlineLocked = true;
      offlineReason =
        "Device clock changed while offline. Connect briefly to refresh your quota.";
    } else if (dmUsageState.offlineRefillDays > cfg.max_offline_refills) {
      offlineLocked = true;
      offlineReason =
        "Connect to the internet briefly to claim today's fresh free quota.";
    } else if (dmUsageState.lastOnlineMs > 0) {
      const graceMs = cfg.offline_grace_hours * 3600 * 1000;
      if (getEffectiveNowMs() - dmUsageState.lastOnlineMs > graceMs) {
        offlineLocked = true;
        offlineReason = `Free accounts need a quick online check every ${cfg.offline_grace_hours} hours.`;
      }
    }
  }

  return {
    mode: cfg.mode,
    date: dmUsageState.date,
    effectivePlan: effPlan,
    planExpiresAt: dmUsageState.plan?.expires_at || null,
    isExempt,
    bonusLookups: Number(dmUsageState.bonusLookups || 0),
    activeSeconds:
      Number(s.active_seconds || 0) + Number(p.active_seconds || 0),
    searchLookups:
      Number(s.search_lookups || 0) + Number(p.search_lookups || 0),
    directoryLookups:
      Number(s.directory_lookups || 0) + Number(p.directory_lookups || 0),
    buckets,
    offlineLocked,
    offlineReason,
    refillText: formatTimeUntilIstRefill(getEffectiveNowMs()),
  };
}

function trackAndCheckQuota(actionType, amount = 1) {
  const cfg = getUsagePlansConfig();
  if (cfg.mode === "off" || !currentUserId) return { allowed: true };

  const snap = getQuotaSnapshot();
  const bucketMap = {
    search: {
      bucket: "lookups",
      field: "search_lookups",
      label: "Daily Lookups",
    },
    directory: {
      bucket: "lookups",
      field: "directory_lookups",
      label: "Daily Lookups",
    },
    learn: { bucket: "learn", field: "learn_actions", label: "Learn & Quiz" },
  };
  const meta = bucketMap[actionType];
  if (!meta) return { allowed: true };

  const b = snap.buckets[meta.bucket];

  if (cfg.mode === "hard_limit" && !snap.isExempt) {
    if (snap.offlineLocked) {
      if (typeof window.onQuotaBlocked === "function") {
        window.onQuotaBlocked({
          reason: "OFFLINE_VERIFY_REQUIRED",
          bucket: meta.bucket,
          message: snap.offlineReason,
          snapshot: snap,
        });
      } else {
        showToast(`📴 ${snap.offlineReason}`, "warning");
      }
      return { allowed: false, reason: "OFFLINE_VERIFY_REQUIRED" };
    }

    if (b.exhausted) {
      if (typeof window.onQuotaBlocked === "function") {
        window.onQuotaBlocked({
          reason: "QUOTA_EXCEEDED",
          bucket: meta.bucket,
          label: meta.label,
          used: b.used,
          limit: b.limit,
          refillText: snap.refillText,
          snapshot: snap,
        });
      } else {
        showToast(
          `⏳ ${meta.label} quota reached (${b.used}/${b.limit}). Refills in ${snap.refillText}.`,
          "warning"
        );
      }
      return { allowed: false, reason: "QUOTA_EXCEEDED", bucket: meta.bucket };
    }
  }

  // Record positive delta locally
  const inc = Math.max(1, Number(amount) || 1);
  dmUsageState.pending[meta.field] =
    Number(dmUsageState.pending[meta.field] || 0) + inc;
  persistUsageStateLocal();
  window.onUsageStateUpdated?.();

  // Single non-spammy 80% warning toast (only in soft_warn or hard_limit)
  if (
    (cfg.mode === "soft_warn" || cfg.mode === "hard_limit") &&
    !snap.isExempt &&
    !b.unlimited &&
    b.limit > 0
  ) {
    const nextUsed = b.used + inc;
    const nextPct = Math.round((nextUsed / b.limit) * 100);
    const rem = Math.max(0, b.limit - nextUsed);
    if (
      nextPct >= cfg.warn_threshold_pct &&
      rem > 0 &&
      dmUsageState.warnedBuckets[meta.bucket] !== snap.date
    ) {
      dmUsageState.warnedBuckets[meta.bucket] = snap.date;
      persistUsageStateLocal();
      showToast(
        `⚠️ ${rem} free ${meta.label.toLowerCase()} left today. Refills in ${
          snap.refillText
        }.`,
        "warning"
      );
    }
  }

  return { allowed: true, bucket: meta.bucket };
}

function trackUsageMetric(field, amount = 1, egressKb = 0) {
  const cfg = getUsagePlansConfig();
  if (cfg.mode === "off" || !currentUserId) return;
  ensureUsageDateCurrent();
  if (field === "server_reads" || field === "db_writes") {
    dmUsageState.pending[field] =
      Number(dmUsageState.pending[field] || 0) +
      Math.max(0, Number(amount) || 0);
  }
  if (egressKb > 0) {
    dmUsageState.pending.est_egress_kb =
      Number(dmUsageState.pending.est_egress_kb || 0) + Math.round(egressKb);
  }
  persistUsageStateLocal();
}

function flushActiveAreaTimer() {
  if (!currentUserId || !_usageAreaTimer.startedAt) return;
  const cfg = getUsagePlansConfig();
  if (cfg.mode === "off") {
    _usageAreaTimer.startedAt = 0;
    return;
  }
  const elapsedSec = Math.min(
    300,
    Math.max(0, Math.round((Date.now() - _usageAreaTimer.startedAt) / 1000))
  );
  _usageAreaTimer.startedAt =
    document.visibilityState === "visible" ? Date.now() : 0;

  if (elapsedSec >= 2) {
    ensureUsageDateCurrent();
    const area = _usageAreaTimer.area || "search";
    dmUsageState.pending.active_seconds =
      Number(dmUsageState.pending.active_seconds || 0) + elapsedSec;
    dmUsageState.pending.area_seconds[area] =
      Number(dmUsageState.pending.area_seconds[area] || 0) + elapsedSec;
    persistUsageStateLocal();
  }
}

function setActiveUsageArea(viewId) {
  flushActiveAreaTimer();
  _usageAreaTimer.area = String(viewId || "search");
  _usageAreaTimer.startedAt =
    document.visibilityState === "visible" ? Date.now() : 0;
}

function hydrateUsageFromServer(payload) {
  if (!payload || !currentUserId) return;
  ensureUsageStateLoaded(currentUserId);

  const serverDate =
    typeof payload.server_ist_date === "string" && payload.server_ist_date
      ? payload.server_ist_date
      : getClientIstDateKey();

  if (
    Number.isFinite(Number(payload.server_now_ms)) &&
    payload.server_now_ms > 0
  ) {
    dmUsageState.serverNowOffsetMs = Number(payload.server_now_ms) - Date.now();
    dmUsageState.maxSeenMs = Math.max(
      Number(dmUsageState.maxSeenMs || 0),
      Number(payload.server_now_ms)
    );
  }

  if (dmUsageState.date !== serverDate) {
    dmUsageState.date = serverDate;
    dmUsageState.pending = createEmptyUsageCounters();
    dmUsageState.warnedBuckets = {};
  }

  const u = payload.usage_today;
  dmUsageState.server =
    u && typeof u === "object"
      ? {
          search_lookups: Number(u.search_lookups || 0),
          directory_lookups: Number(u.directory_lookups || 0),
          learn_actions: Number(u.learn_actions || 0),
          ai_calls: Number(u.ai_calls || 0),
          ref_downloads: Number(u.ref_downloads || 0),
          server_reads: Number(u.server_reads || 0),
          db_writes: Number(u.db_writes || 0),
          active_seconds: Number(u.active_seconds || 0),
          area_seconds:
            u.area_seconds && typeof u.area_seconds === "object"
              ? { ...u.area_seconds }
              : {},
          est_egress_kb: Number(u.est_egress_kb || 0),
        }
      : createEmptyUsageCounters();

  if (payload.user_plan && typeof payload.user_plan === "object") {
    dmUsageState.plan = { ...dmUsageState.plan, ...payload.user_plan };
  }
  if (payload.bonus_lookups !== undefined) {
    dmUsageState.bonusLookups = Math.max(0, Number(payload.bonus_lookups || 0));
  }

  dmUsageState.lastOnlineMs = getEffectiveNowMs();
  dmUsageState.offlineRefillDays = 0;
  dmUsageState.clockTampered = false;
  persistUsageStateLocal();
  window.onUsageStateUpdated?.();
}

function hasPendingUsageDeltas() {
  const p = dmUsageState.pending;
  return Boolean(
    p.search_lookups > 0 ||
      p.directory_lookups > 0 ||
      p.learn_actions > 0 ||
      p.server_reads > 0 ||
      p.db_writes > 0 ||
      p.active_seconds > 0 ||
      p.est_egress_kb > 0
  );
}

async function flushUsageToServer(force = false) {
  if (_usageFlushInFlight || !navigator.onLine || !currentUserId) return false;
  if (typeof supabaseClient === "undefined" || !supabaseClient) return false;

  const cfg = getUsagePlansConfig();
  if (cfg.mode === "off") return false;

  flushActiveAreaTimer();
  ensureUsageDateCurrent();

  if (!force && !hasPendingUsageDeltas()) return false;

  const snapPending = {
    search_lookups: Number(dmUsageState.pending.search_lookups || 0),
    directory_lookups: Number(dmUsageState.pending.directory_lookups || 0),
    learn_actions: Number(dmUsageState.pending.learn_actions || 0),
    server_reads: Number(dmUsageState.pending.server_reads || 0),
    db_writes: Number(dmUsageState.pending.db_writes || 0),
    active_seconds: Number(dmUsageState.pending.active_seconds || 0),
    area_seconds: { ...(dmUsageState.pending.area_seconds || {}) },
    est_egress_kb: Number(dmUsageState.pending.est_egress_kb || 0),
  };

  _usageFlushInFlight = true;
  try {
    const { data, error } = await supabaseClient.rpc("sync_user_usage", {
      p_deltas: snapPending,
    });
    if (error) throw error;

    // Subtract only the flushed snapshot so in-flight actions aren't lost
    [
      "search_lookups",
      "directory_lookups",
      "learn_actions",
      "server_reads",
      "db_writes",
      "active_seconds",
      "est_egress_kb",
    ].forEach((k) => {
      dmUsageState.pending[k] = Math.max(
        0,
        Number(dmUsageState.pending[k] || 0) - Number(snapPending[k] || 0)
      );
    });
    Object.keys(snapPending.area_seconds).forEach((ak) => {
      const rem = Math.max(
        0,
        Number(dmUsageState.pending.area_seconds[ak] || 0) -
          Number(snapPending.area_seconds[ak] || 0)
      );
      if (rem > 0) dmUsageState.pending.area_seconds[ak] = rem;
      else delete dmUsageState.pending.area_seconds[ak];
    });

    if (data && typeof data === "object") {
      hydrateUsageFromServer(data);
    } else {
      persistUsageStateLocal();
    }
    return true;
  } catch (err) {
    console.warn("Usage flush skipped:", err?.message || err);
    return false;
  } finally {
    _usageFlushInFlight = false;
  }
}

async function requestServerQuota(bucket, amount = 1, egressKb = 0) {
  const cfg = getUsagePlansConfig();
  if (cfg.mode === "off" || !currentUserId) return { allowed: true };

  try {
    await ensureSupabaseReady();
    if (!supabaseClient) return { allowed: true };
    const { data, error } = await supabaseClient.rpc("consume_server_quota", {
      p_bucket: bucket,
      p_amount: amount,
      p_egress_kb: egressKb,
    });
    if (error) throw error;

    if (data && typeof data === "object") {
      ensureUsageDateCurrent();
      if (bucket === "ai_calls" || bucket === "ref_downloads") {
        dmUsageState.server[bucket] = Math.max(
          Number(dmUsageState.server[bucket] || 0),
          Number(data.used || 0)
        );
        persistUsageStateLocal();
        window.onUsageStateUpdated?.();
      }
      if (data.allowed === false) {
        const snap = getQuotaSnapshot();
        const label =
          bucket === "ai_calls" ? "AI Search" : "Reference File Downloads";
        if (typeof window.onQuotaBlocked === "function") {
          window.onQuotaBlocked({
            reason: "QUOTA_EXCEEDED",
            bucket,
            label,
            used: data.used,
            limit: data.limit,
            refillText: snap.refillText,
            snapshot: snap,
          });
        } else {
          showToast(
            `⏳ Daily ${label} quota reached (${data.used}/${data.limit}). Refills in ${snap.refillText}.`,
            "warning"
          );
        }
        return { allowed: false, quota: data };
      }
      return { allowed: true, quota: data };
    }
  } catch (err) {
    console.warn("Server quota check skipped:", err?.message || err);
  }
  return { allowed: true };
}

function applyServerAiQuotaResult(quotaObj) {
  if (!quotaObj || typeof quotaObj !== "object") return;
  ensureUsageDateCurrent();
  if (typeof quotaObj.used === "number") {
    dmUsageState.server.ai_calls = Math.max(
      Number(dmUsageState.server.ai_calls || 0),
      quotaObj.used
    );
    persistUsageStateLocal();
    window.onUsageStateUpdated?.();
  }
}

function resetUsageMemoryState() {
  _usageAreaTimer = { area: "search", startedAt: 0 };
  dmUsageState = createFreshUsageState(null);
}

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") {
    flushActiveAreaTimer();
    const p = dmUsageState.pending;
    const meaningful =
      p.search_lookups + p.directory_lookups + p.learn_actions >= 3 ||
      p.active_seconds >= 30 ||
      p.db_writes >= 1 ||
      p.server_reads >= 3 ||
      p.est_egress_kb >= 50;
    if (meaningful) flushUsageToServer(false);
  } else if (currentUserId) {
    _usageAreaTimer.startedAt = Date.now();
  }
});

// =========================================================
// UNIFIED HAPTICS, WEB AUDIO SFX & SHORT MUSIC ENGINE
// =========================================================
const DM_SENSORY_STORAGE_KEY = "dakmitra_sensory_prefs";
const DM_SENSORY_DEFAULTS = {
  haptics: "strong", // "off" | "light" | "strong"
  sfx: "all", // "off" | "quiz" | "all"
  music: "off", // "off" | "learn" | "all"
};

const _dmSensory = {
  prefs: null,
  ctx: null,
  sessionMuted: false,
  musicTimer: null,
  musicStep: 0,
  musicCyclesPlayed: 0,
  musicActive: false,
  lastInteractionMs: 0,
  iosSwitchLabel: null,
};

function getSensoryPrefs() {
  if (_dmSensory.prefs) return _dmSensory.prefs;
  let saved = null;
  try {
    saved = JSON.parse(localStorage.getItem(DM_SENSORY_STORAGE_KEY));
  } catch (_) {}

  const h = ["off", "light", "strong"].includes(saved?.haptics)
    ? saved.haptics
    : DM_SENSORY_DEFAULTS.haptics;
  const s = ["off", "quiz", "all"].includes(saved?.sfx)
    ? saved.sfx
    : DM_SENSORY_DEFAULTS.sfx;
  const m = ["off", "learn", "all"].includes(saved?.music)
    ? saved.music
    : DM_SENSORY_DEFAULTS.music;

  _dmSensory.prefs = { haptics: h, sfx: s, music: m };
  return _dmSensory.prefs;
}

function setSensoryPref(key, value) {
  const prefs = getSensoryPrefs();
  if (key === "haptics" && ["off", "light", "strong"].includes(value)) {
    prefs.haptics = value;
  } else if (key === "sfx" && ["off", "quiz", "all"].includes(value)) {
    prefs.sfx = value;
  } else if (key === "music" && ["off", "learn", "all"].includes(value)) {
    prefs.music = value;
  } else {
    return prefs;
  }

  try {
    localStorage.setItem(DM_SENSORY_STORAGE_KEY, JSON.stringify(prefs));
  } catch (_) {}

  if (key === "music") {
    _dmSensory.musicCyclesPlayed = 0;
    dmSyncMusicForView();
  }
  return prefs;
}

function dmIsSessionMuted() {
  return Boolean(_dmSensory.sessionMuted);
}

function dmToggleSessionMute() {
  _dmSensory.sessionMuted = !_dmSensory.sessionMuted;
  if (_dmSensory.sessionMuted) {
    dmStopShortMusic();
  } else {
    _dmSensory.musicCyclesPlayed = 0;
    dmSyncMusicForView();
  }
  dmHaptic("toggle");
  return _dmSensory.sessionMuted;
}

function _dmIsVoiceOrTtsBusy() {
  return Boolean(
    window.activeRecognition ||
      window.speechSynthesis?.speaking ||
      window.speechSynthesis?.pending
  );
}

function _dmEnsureAudioContext() {
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return null;
  if (!_dmSensory.ctx) {
    try {
      const ctx = new AudioCtx();
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.knee.value = 18;
      comp.ratio.value = 4;
      comp.attack.value = 0.003;
      comp.release.value = 0.14;

      const master = ctx.createGain();
      master.gain.value = 0.95;

      comp.connect(master);
      master.connect(ctx.destination);

      _dmSensory.ctx = ctx;
      _dmSensory.masterOut = comp;
    } catch (_) {
      return null;
    }
  }
  if (_dmSensory.ctx.state === "suspended") {
    _dmSensory.ctx.resume().catch(() => {});
  }
  return _dmSensory.ctx;
}

function _dmTriggerIosTapticFallback() {
  if (!window.matchMedia?.("(pointer: coarse)").matches) return;
  try {
    if (!_dmSensory.iosSwitchLabel) {
      const lbl = document.createElement("label");
      lbl.setAttribute("aria-hidden", "true");
      lbl.style.cssText =
        "position:fixed;top:-9999px;left:-9999px;opacity:0;pointer-events:none;";
      const inp = document.createElement("input");
      inp.type = "checkbox";
      inp.setAttribute("switch", "");
      inp.tabIndex = -1;
      lbl.appendChild(inp);
      document.body.appendChild(lbl);
      _dmSensory.iosSwitchLabel = lbl;
    }
    _dmSensory.iosSwitchLabel.click();
  } catch (_) {}
}

// --- HAPTICS ---
const DM_HAPTIC_PATTERNS = {
  light: {
    tap: 20,
    toggle: 26,
    flip: 24,
    pop: 28,
    tick: 16,
    success: [20, 34, 30],
    quiz_correct: [22, 32, 30],
    warning: [28, 40, 28],
    error: [42, 42, 42],
    quiz_wrong: [42, 42, 42],
    celebrate: [22, 32, 22, 32, 52],
  },
  strong: {
    tap: 32,
    toggle: 42,
    flip: 36,
    pop: 45,
    tick: 24,
    success: [28, 38, 44],
    quiz_correct: [30, 36, 46],
    warning: [42, 48, 42],
    error: [60, 52, 60],
    quiz_wrong: [60, 52, 60],
    celebrate: [32, 38, 32, 38, 72],
  },
};

const _dmNativeVibrate =
  typeof navigator !== "undefined" && typeof navigator.vibrate === "function"
    ? navigator.vibrate.bind(navigator)
    : null;

function dmHaptic(type = "tap") {
  const mode = getSensoryPrefs().haptics;
  if (mode === "off") return;

  const bank = DM_HAPTIC_PATTERNS[mode] || DM_HAPTIC_PATTERNS.strong;
  const pattern = bank[type] ?? bank.tap;

  if (_dmNativeVibrate) {
    try {
      _dmNativeVibrate(pattern);
    } catch (_) {}
  } else {
    _dmTriggerIosTapticFallback();
  }
}

// --- WEB AUDIO SYNTHESIZED SFX (PHONE-SPEAKER TUNED) ---
function _dmPlayTone(
  ctx,
  {
    freq = 440,
    endFreq = null,
    type = "sine",
    gain = 0.24,
    duration = 0.12,
    delay = 0,
    attack = 0.006,
    filterFreq = 6400,
  }
) {
  const now = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  const flt = ctx.createBiquadFilter();

  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (endFreq && endFreq !== freq) {
    osc.frequency.exponentialRampToValueAtTime(
      Math.max(40, endFreq),
      now + duration
    );
  }

  flt.type = "lowpass";
  flt.frequency.setValueAtTime(filterFreq, now);

  const atk = Math.min(attack, duration * 0.28);
  amp.gain.setValueAtTime(0.0001, now);
  amp.gain.linearRampToValueAtTime(gain, now + atk);
  amp.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  osc.connect(flt);
  flt.connect(amp);
  amp.connect(_dmSensory.masterOut || ctx.destination);

  osc.start(now);
  osc.stop(now + duration + 0.03);
}

// Layered bright bell/marimba chime (rich harmonics so it sparkles on phone speakers)
function _dmPlayBellChime(ctx, freq, delay = 0, duration = 0.28, gain = 0.3) {
  _dmPlayTone(ctx, {
    freq,
    type: "sine",
    gain,
    duration,
    delay,
    attack: 0.005,
    filterFreq: 7200,
  });
  _dmPlayTone(ctx, {
    freq: freq * 2,
    type: "triangle",
    gain: gain * 0.34,
    duration: duration * 0.65,
    delay,
    attack: 0.004,
    filterFreq: 8000,
  });
  _dmPlayTone(ctx, {
    freq: freq * 3,
    type: "sine",
    gain: gain * 0.12,
    duration: Math.min(0.11, duration * 0.4),
    delay,
    attack: 0.003,
    filterFreq: 9000,
  });
}

// Subtle sparkling glints synced with green cracker fireworks
function _dmPlayCrackerSparkles(ctx, rootFreq = 523.25, baseDelay = 0.15) {
  const glints = [rootFreq * 2, rootFreq * 2.5, rootFreq * 3];
  glints.forEach((f, idx) => {
    _dmPlayTone(ctx, {
      freq: Math.min(3400, f),
      type: "sine",
      gain: 0.16,
      duration: 0.14,
      delay: baseDelay + idx * 0.055,
      attack: 0.004,
      filterFreq: 9500,
    });
  });
}

const DM_QUIZ_SFX_TYPES = new Set([
  "flip",
  "tick",
  "quiz_correct",
  "quiz_wrong",
  "celebrate",
  "cracker_sparkle",
  "jingle_start",
]);

function _dmRunSfx(ctx, type, opts = {}) {
  try {
    if (type === "tap") {
      _dmPlayTone(ctx, {
        freq: 620,
        endFreq: 360,
        gain: 0.16,
        duration: 0.036,
      });
    } else if (type === "toggle") {
      _dmPlayTone(ctx, { freq: 500, endFreq: 740, gain: 0.2, duration: 0.058 });
    } else if (type === "flip") {
      _dmPlayTone(ctx, {
        freq: 360,
        endFreq: 760,
        type: "triangle",
        gain: 0.22,
        duration: 0.085,
        filterFreq: 3200,
      });
    } else if (type === "pop") {
      _dmPlayTone(ctx, {
        freq: 520,
        endFreq: 920,
        gain: 0.24,
        duration: 0.075,
      });
    } else if (type === "tick") {
      _dmPlayTone(ctx, {
        freq: 1150,
        endFreq: 860,
        type: "triangle",
        gain: 0.24,
        duration: 0.038,
      });
    } else if (type === "success") {
      _dmPlayBellChime(ctx, 523.25, 0, 0.2, 0.26);
      _dmPlayBellChime(ctx, 783.99, 0.075, 0.3, 0.28);
    } else if (type === "quiz_correct") {
      const step = Math.min(7, Math.max(0, Number(opts.streak || 1) - 1));
      const root = 523.25 * Math.pow(2, step / 12);
      _dmPlayBellChime(ctx, root, 0, 0.22, 0.28);
      _dmPlayBellChime(ctx, root * 1.25, 0.065, 0.24, 0.28);
      _dmPlayBellChime(ctx, root * 1.5, 0.13, 0.38, 0.32);
      if (opts.intense) {
        _dmPlayCrackerSparkles(ctx, root, 0.18);
      }
    } else if (type === "cracker_sparkle") {
      _dmPlayCrackerSparkles(ctx, 587.33, 0);
    } else if (type === "warning") {
      _dmPlayTone(ctx, {
        freq: 420,
        endFreq: 340,
        type: "triangle",
        gain: 0.22,
        duration: 0.14,
        filterFreq: 2000,
      });
    } else if (type === "quiz_wrong" || type === "error") {
      const isQuiz = type === "quiz_wrong";
      // Clear two-step descending negative tone ("buh-buh")
      _dmPlayTone(ctx, {
        freq: 330,
        endFreq: 300,
        type: "sawtooth",
        gain: 0.18,
        duration: 0.11,
        delay: 0,
        filterFreq: 1350,
      });
      _dmPlayTone(ctx, {
        freq: 330,
        endFreq: 300,
        type: "triangle",
        gain: 0.2,
        duration: 0.11,
        delay: 0,
        filterFreq: 1500,
      });
      _dmPlayTone(ctx, {
        freq: 247,
        endFreq: 196,
        type: "sawtooth",
        gain: isQuiz ? 0.22 : 0.18,
        duration: isQuiz ? 0.24 : 0.18,
        delay: 0.115,
        filterFreq: 1150,
      });
      _dmPlayTone(ctx, {
        freq: 247,
        endFreq: 196,
        type: "triangle",
        gain: isQuiz ? 0.24 : 0.2,
        duration: isQuiz ? 0.24 : 0.18,
        delay: 0.115,
        filterFreq: 1350,
      });
    } else if (type === "celebrate") {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((f, idx) => {
        _dmPlayBellChime(
          ctx,
          f,
          idx * 0.08,
          idx === 3 ? 0.52 : 0.24,
          idx === 3 ? 0.34 : 0.28
        );
      });
      _dmPlayCrackerSparkles(ctx, 523.25, 0.28);
    } else if (type === "jingle_start") {
      [392.0, 523.25, 659.25].forEach((f, idx) => {
        _dmPlayBellChime(ctx, f, idx * 0.075, 0.24, 0.24);
      });
    }
  } catch (_) {}
}

function dmPlaySfx(type = "tap", opts = {}) {
  if (_dmSensory.sessionMuted || _dmIsVoiceOrTtsBusy()) return;
  const mode = getSensoryPrefs().sfx;
  if (mode === "off") return;
  if (mode === "quiz" && !opts.force && !DM_QUIZ_SFX_TYPES.has(type)) return;

  const ctx = _dmEnsureAudioContext();
  if (!ctx) return;

  if (ctx.state === "suspended") {
    ctx
      .resume()
      .then(() => {
        if (!_dmSensory.sessionMuted && !_dmIsVoiceOrTtsBusy()) {
          _dmRunSfx(ctx, type, opts);
        }
      })
      .catch(() => {});
    return;
  }

  _dmRunSfx(ctx, type, opts);
}

// Unified entry point for all modules
function dmFeedback(type = "tap", opts = {}) {
  _dmSensory.lastInteractionMs = Date.now();
  _dmSensory.lastFeedbackAt = _dmSensory.lastInteractionMs;
  if (!opts.soundOnly) dmHaptic(type);
  if (!opts.hapticOnly) dmPlaySfx(type, opts);
}

// --- SHORT FOCUS MUSIC ENGINE (Warm plucked 4-chord kalimba phrase, ~10s auto-stop) ---
const DM_SHORT_MUSIC_NOTES = [
  // Bar 1: Cmaj7
  { f: 523.25, bass: 130.81, h: 329.63 },
  { f: 659.25 },
  { f: 783.99 },
  { f: 659.25 },
  // Bar 2: Am7
  { f: 440.0, bass: 110.0, h: 329.63 },
  { f: 523.25 },
  { f: 659.25 },
  { f: 523.25 },
  // Bar 3: Fmaj7
  { f: 440.0, bass: 174.61, h: 261.63 },
  { f: 523.25 },
  { f: 659.25 },
  { f: 587.33 },
  // Bar 4: G6 -> resolve
  { f: 392.0, bass: 196.0, h: 293.66 },
  { f: 493.88 },
  { f: 587.33 },
  { f: 523.25, h: 392.0 },
];
const DM_SHORT_MUSIC_STEP_MS = 320; // 16 steps ≈ 5.1s per phrase
const DM_SHORT_MUSIC_MAX_CYCLES = 2; // Plays ~10.2s per active burst, then resolves & rests
const DM_SHORT_MUSIC_IDLE_MS = 45 * 1000;

function dmStopShortMusic() {
  clearTimeout(_dmSensory.musicTimer);
  _dmSensory.musicTimer = null;
  _dmSensory.musicActive = false;
}

function _dmShouldMusicPlayForView(viewId = null) {
  if (_dmSensory.sessionMuted || document.visibilityState === "hidden") {
    return false;
  }
  const mode = getSensoryPrefs().music;
  if (mode === "off") return false;
  const activeId =
    viewId ||
    document.querySelector(".view-section.active")?.id?.replace(/^view-/, "") ||
    "search";
  if (mode === "learn") return activeId === "learn";
  return true; // "all"
}

function _dmScheduleNextMusicNote() {
  if (!_dmSensory.musicActive) return;
  if (!_dmShouldMusicPlayForView()) {
    dmStopShortMusic();
    return;
  }
  if (
    _dmSensory.lastInteractionMs > 0 &&
    Date.now() - _dmSensory.lastInteractionMs > DM_SHORT_MUSIC_IDLE_MS
  ) {
    dmStopShortMusic();
    return;
  }

  const ctx = _dmEnsureAudioContext();
  const isFinalStep =
    _dmSensory.musicCyclesPlayed === DM_SHORT_MUSIC_MAX_CYCLES - 1 &&
    _dmSensory.musicStep === DM_SHORT_MUSIC_NOTES.length - 1;

  if (ctx && ctx.state === "running" && !_dmIsVoiceOrTtsBusy()) {
    const step = DM_SHORT_MUSIC_NOTES[_dmSensory.musicStep];
    try {
      // Plucked kalimba melody note
      _dmPlayTone(ctx, {
        freq: step.f,
        type: "sine",
        gain: 0.13,
        duration: isFinalStep ? 0.95 : 0.42,
        attack: 0.008,
        filterFreq: 2600,
      });
      _dmPlayTone(ctx, {
        freq: step.f * 2,
        type: "triangle",
        gain: 0.032,
        duration: 0.16,
        attack: 0.005,
        filterFreq: 3200,
      });
      // Soft chord harmony
      if (step.h) {
        _dmPlayTone(ctx, {
          freq: step.h,
          type: "sine",
          gain: 0.075,
          duration: isFinalStep ? 1.0 : 0.65,
          attack: 0.015,
          filterFreq: 1800,
        });
      }
      // Warm bass anchor on each bar
      if (step.bass) {
        _dmPlayTone(ctx, {
          freq: step.bass,
          type: "triangle",
          gain: 0.11,
          duration: 1.15,
          attack: 0.02,
          filterFreq: 700,
        });
      }
    } catch (_) {}
  }

  _dmSensory.musicStep++;
  if (_dmSensory.musicStep >= DM_SHORT_MUSIC_NOTES.length) {
    _dmSensory.musicStep = 0;
    _dmSensory.musicCyclesPlayed++;
    if (_dmSensory.musicCyclesPlayed >= DM_SHORT_MUSIC_MAX_CYCLES) {
      dmStopShortMusic();
      return;
    }
  }

  _dmSensory.musicTimer = setTimeout(
    _dmScheduleNextMusicNote,
    DM_SHORT_MUSIC_STEP_MS
  );
}

function dmSyncMusicForView(viewId = null, resetBurst = false) {
  if (resetBurst) _dmSensory.musicCyclesPlayed = 0;
  if (!_dmShouldMusicPlayForView(viewId)) {
    dmStopShortMusic();
    return;
  }
  if (_dmSensory.musicActive) return;
  if (_dmSensory.musicCyclesPlayed >= DM_SHORT_MUSIC_MAX_CYCLES) return;

  const ctx = _dmEnsureAudioContext();
  if (!ctx || ctx.state !== "running") return;

  _dmSensory.musicActive = true;
  _dmSensory.musicStep = 0;
  _dmSensory.lastInteractionMs = Date.now();
  _dmScheduleNextMusicNote();
}

function dmTestSensoryFeedback() {
  _dmEnsureAudioContext();
  _dmSensory.sessionMuted = false;
  dmHaptic("celebrate");
  dmPlaySfx("celebrate", { force: true });
  if (getSensoryPrefs().music !== "off") {
    _dmSensory.musicCyclesPlayed = 0;
    dmSyncMusicForView();
  }
}

// Unlock Web Audio cleanly on first user gesture & gently wake short music when user returns
(function initDmSensoryLifecycle() {
  // Route all existing navigator.vibrate() calls through the user's Off / Light / Strong setting
  if (_dmNativeVibrate) {
    try {
      navigator.vibrate = function (pattern) {
        const mode = getSensoryPrefs().haptics;
        if (mode === "off") return false;
        if (typeof pattern === "number") {
          const minMs = mode === "strong" ? 32 : 20;
          return _dmNativeVibrate(Math.max(pattern, minMs));
        }
        return _dmNativeVibrate(pattern);
      };
    } catch (_) {}
  }

  const onUserGesture = () => {
    const now = Date.now();
    const wasIdle =
      _dmSensory.lastInteractionMs > 0 &&
      now - _dmSensory.lastInteractionMs > DM_SHORT_MUSIC_IDLE_MS;
    _dmSensory.lastInteractionMs = now;

    const ctx = _dmEnsureAudioContext();
    if (ctx && ctx.state === "running") {
      if (wasIdle) _dmSensory.musicCyclesPlayed = 0;
      if (!_dmSensory.musicActive && _dmShouldMusicPlayForView()) {
        dmSyncMusicForView();
      }
    }
  };

  document.addEventListener("pointerdown", onUserGesture, {
    capture: true,
    passive: true,
  });
  document.addEventListener("keydown", onUserGesture, {
    capture: true,
    passive: true,
  });

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") {
      dmStopShortMusic();
      if (_dmSensory.ctx && _dmSensory.ctx.state === "running") {
        _dmSensory.ctx.suspend().catch(() => {});
      }
    }
  });
})();

// =========================================================
// INDEXEDDB BULK DATA & DISTRICT PACK CACHE (Lifts 5 MB localStorage Cap)
// =========================================================
const DM_DATA_IDB_NAME = "dakmitra_data_cache_v1";
const DM_DATA_IDB_STORE = "kv";
let _dmDataIdbPromise = null;

function openDataCacheDb() {
  if (!("indexedDB" in window)) return Promise.resolve(null);
  if (!_dmDataIdbPromise) {
    _dmDataIdbPromise = new Promise((resolve) => {
      try {
        const req = indexedDB.open(DM_DATA_IDB_NAME, 1);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(DM_DATA_IDB_STORE)) {
            db.createObjectStore(DM_DATA_IDB_STORE);
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => {
          _dmDataIdbPromise = null;
          resolve(null);
        };
      } catch (_) {
        _dmDataIdbPromise = null;
        resolve(null);
      }
    });
  }
  return _dmDataIdbPromise;
}

function dmCacheGet(key) {
  return openDataCacheDb().then((db) => {
    if (!db) return null;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(DM_DATA_IDB_STORE, "readonly");
        const req = tx.objectStore(DM_DATA_IDB_STORE).get(String(key));
        req.onsuccess = () =>
          resolve(req.result !== undefined ? req.result : null);
        req.onerror = () => resolve(null);
      } catch (_) {
        resolve(null);
      }
    });
  });
}

function dmCacheSet(key, value) {
  return openDataCacheDb().then((db) => {
    if (!db) return false;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(DM_DATA_IDB_STORE, "readwrite");
        tx.objectStore(DM_DATA_IDB_STORE).put(value, String(key));
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
        tx.onabort = () => resolve(false);
      } catch (_) {
        resolve(false);
      }
    });
  });
}

function dmCacheDelete(key) {
  return openDataCacheDb().then((db) => {
    if (!db) return false;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(DM_DATA_IDB_STORE, "readwrite");
        tx.objectStore(DM_DATA_IDB_STORE).delete(String(key));
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      } catch (_) {
        resolve(false);
      }
    });
  });
}

function dmCacheClearAll() {
  return openDataCacheDb().then((db) => {
    if (!db) return false;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(DM_DATA_IDB_STORE, "readwrite");
        tx.objectStore(DM_DATA_IDB_STORE).clear();
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      } catch (_) {
        resolve(false);
      }
    });
  });
}

function dmCachePruneExplorePacks(
  maxExplorePacks = 10,
  protectedDistrictCodes = []
) {
  const protectedSet = new Set(
    (Array.isArray(protectedDistrictCodes) ? protectedDistrictCodes : []).map(
      (dc) => `pack_${Number(dc)}`
    )
  );
  return openDataCacheDb().then((db) => {
    if (!db) return 0;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(DM_DATA_IDB_STORE, "readwrite");
        const store = tx.objectStore(DM_DATA_IDB_STORE);
        const exploreEntries = [];
        const req = store.openCursor();
        req.onsuccess = (ev) => {
          const cursor = ev.target.result;
          if (cursor) {
            const k = String(cursor.key || "");
            if (k.startsWith("pack_") && !protectedSet.has(k)) {
              const val = cursor.value || {};
              exploreEntries.push({
                key: k,
                ts: Number(val.lastUsedAt || val.cachedAt || 0),
              });
            }
            cursor.continue();
            return;
          }
          if (exploreEntries.length <= maxExplorePacks) {
            resolve(0);
            return;
          }
          exploreEntries.sort((a, b) => a.ts - b.ts);
          const toRemove = exploreEntries.slice(
            0,
            exploreEntries.length - maxExplorePacks
          );
          toRemove.forEach((entry) => store.delete(entry.key));
          tx.oncomplete = () => resolve(toRemove.length);
          tx.onerror = () => resolve(0);
        };
        req.onerror = () => resolve(0);
      } catch (_) {
        resolve(0);
      }
    });
  });
}
