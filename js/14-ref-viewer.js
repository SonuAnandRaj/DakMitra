// =========================================================
// 14-REF-VIEWER.JS — Offline-Cached Reference File Viewer
// (PDF.js + SheetJS + Images + Find & Highlight + Batch Chips)
// =========================================================

// REF_FILES_CACHE_NAME, REF_CACHE_URL_ORIGIN, and getRefCacheRequestUrl() are shared in 02-utils.js
const REF_CACHE_MAX_FILES = 25;
const PDFJS_CDN_URL =
  "https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.min.js";
const PDFJS_WORKER_URL =
  "https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js";

let pdfjsLoadPromise = null;
const refViewerBatchAddrCache = new Map();

const refViewerState = {
  openSeq: 0,
  path: "",
  name: "",
  mime: "",
  kind: "file", // 'pdf' | 'excel' | 'csv' | 'image' | 'file'
  batchId: null,
  batchDescription: "",
  focusPoId: null,
  focusAddress: "",
  focusUploadedAddress: "",
  blob: null,
  activeObjectUrl: null,
  fromCache: false,
  // Multi-file switcher state (for addresses linked to 2+ reference files)
  refFiles: [],
  activeRefIndex: 0,
  // Batch addresses strip
  batchItems: [],
  activeChipKey: "",
  // Find state
  findQuery: "",
  findDebounce: null,
  matches: [],
  matchIndex: -1,
  usedPhoneticFallback: false,
  // PDF state
  pdfDoc: null,
  pdfPagesMeta: [], // [{ pageNum, width, height, items }]
  pdfSlots: [], // [{ pageNum, cardEl, wrapEl, canvasEl, hlEl, renderedScale }]
  pdfObserver: null,
  pdfZoom: 1,
  pdfFitScale: 1,
  pdfCurrentPage: 1,
  pdfIsScanned: false,
  isZooming: false,
  // Excel/CSV state
  excelSheets: [], // [{ name, rows }]
  excelActiveSheet: 0,
  excelRenderLimit: 400,
  excelZoom: 1,
  // Image state
  imgZoom: 1,
};

// --- 1. CACHE STORAGE API ENGINE (OFFLINE REFERENCE FILES) ---
async function getCachedRefFile(path) {
  if (!path || !("caches" in window)) return null;
  try {
    const cache = await caches.open(REF_FILES_CACHE_NAME);
    const res = await cache.match(getRefCacheRequestUrl(path));
    if (!res) return null;
    const blob = await res.blob();
    const rawName = res.headers.get("X-Ref-Name");
    return {
      blob,
      name: rawName ? decodeURIComponent(rawName) : "",
      mime: res.headers.get("Content-Type") || blob.type || "",
      size: Number(res.headers.get("X-Ref-Size")) || blob.size,
      cachedAt: Number(res.headers.get("X-Ref-Cached-At")) || 0,
    };
  } catch (_) {
    return null;
  }
}

async function putCachedRefFile(path, blob, meta = {}) {
  if (!path || !blob || !("caches" in window)) return;
  try {
    const cache = await caches.open(REF_FILES_CACHE_NAME);
    const headers = new Headers({
      "Content-Type": meta.mime || blob.type || "application/octet-stream",
      "X-Ref-Name": encodeURIComponent(meta.name || "reference"),
      "X-Ref-Size": String(blob.size || 0),
      "X-Ref-Cached-At": String(Date.now()),
    });
    await cache.put(
      getRefCacheRequestUrl(path),
      new Response(blob, { headers })
    );

    // Prune oldest cached files if above cap
    const keys = await cache.keys();
    if (keys.length > REF_CACHE_MAX_FILES) {
      const entries = await Promise.all(
        keys.map(async (req) => {
          const r = await cache.match(req);
          return {
            req,
            ts: Number(r?.headers?.get("X-Ref-Cached-At")) || 0,
          };
        })
      );
      entries.sort((a, b) => a.ts - b.ts);
      const excess = entries.slice(0, entries.length - REF_CACHE_MAX_FILES);
      await Promise.all(excess.map((e) => cache.delete(e.req)));
    }
    updateReferenceFilesCacheUI();
  } catch (err) {
    console.warn("Could not cache reference file:", err?.message || err);
  }
}

async function getReferenceFilesCacheStats() {
  if (!("caches" in window)) return { count: 0, totalBytes: 0 };
  try {
    const hasCache = await caches.has(REF_FILES_CACHE_NAME);
    if (!hasCache) return { count: 0, totalBytes: 0 };
    const cache = await caches.open(REF_FILES_CACHE_NAME);
    const keys = await cache.keys();
    let totalBytes = 0;
    for (let i = 0; i < keys.length; i++) {
      const res = await cache.match(keys[i]);
      if (!res) continue;
      const hdrSize = Number(res.headers.get("X-Ref-Size"));
      if (Number.isFinite(hdrSize) && hdrSize > 0) {
        totalBytes += hdrSize;
      } else {
        const b = await res.blob();
        totalBytes += b.size;
      }
    }
    return { count: keys.length, totalBytes };
  } catch (_) {
    return { count: 0, totalBytes: 0 };
  }
}

async function clearReferenceFilesCache() {
  refViewerBatchAddrCache.clear();
  if (typeof clearBatchReferenceUrlCache === "function") {
    clearBatchReferenceUrlCache();
  }
  if ("caches" in window) {
    try {
      await caches.delete(REF_FILES_CACHE_NAME);
    } catch (_) {}
  }
  await updateReferenceFilesCacheUI();
}

async function updateReferenceFilesCacheUI() {
  const metaEl = document.getElementById("settings-ref-cache-meta");
  const btn = document.getElementById("clear-ref-cache-btn");
  if (!metaEl && !btn) return;

  const { count, totalBytes } = await getReferenceFilesCacheStats();
  if (metaEl) {
    if (count === 0) {
      metaEl.textContent = "0 files cached offline";
    } else {
      const sizeStr = formatFileSizeCompact(totalBytes) || "0 KB";
      metaEl.textContent = `${count} ${
        count === 1 ? "file" : "files"
      } cached offline (${sizeStr})`;
    }
  }
  if (btn) {
    btn.disabled = count === 0;
  }
}

async function clearReferenceFilesCacheUI() {
  const { count, totalBytes } = await getReferenceFilesCacheStats();
  if (count === 0) {
    return showToast("ℹ️ No cached reference files to clear.", "info");
  }
  const sizeStr = formatFileSizeCompact(totalBytes);
  showCustomConfirm(
    "Clear Cached Reference Files?",
    `Removes ${count} offline-cached ${
      count === 1 ? "file" : "files"
    } (${sizeStr}) from this device. Files stay safe on the server and will re-download when opened.`,
    "Clear Files",
    async () => {
      await clearReferenceFilesCache();
      showToast("🧹 Cached reference files cleared!", "success");
    },
    { tone: "danger" }
  );
}

// --- 2. LAZY PDF.JS LOADER ---
function ensurePdfJsLoaded() {
  if (window.pdfjsLib) {
    if (!window.pdfjsLib.GlobalWorkerOptions.workerSrc) {
      window.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS_WORKER_URL;
    }
    return Promise.resolve(window.pdfjsLib);
  }
  if (!pdfjsLoadPromise) {
    pdfjsLoadPromise = new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = PDFJS_CDN_URL;
      s.onload = () => {
        if (!window.pdfjsLib) {
          pdfjsLoadPromise = null;
          return reject(new Error("PDF viewer library failed to initialize."));
        }
        window.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS_WORKER_URL;
        resolve(window.pdfjsLib);
      };
      s.onerror = () => {
        pdfjsLoadPromise = null;
        reject(new Error("Failed to load PDF viewer library."));
      };
      document.head.appendChild(s);
    });
  }
  return pdfjsLoadPromise;
}

// --- 3. MODAL LIFECYCLE & CLEANUP ---
function cleanupRefViewerResources() {
  clearTimeout(refViewerState.findDebounce);
  refViewerState.findDebounce = null;

  if (refViewerState.pdfObserver) {
    refViewerState.pdfObserver.disconnect();
    refViewerState.pdfObserver = null;
  }
  if (refViewerState.pdfDoc) {
    try {
      refViewerState.pdfDoc.destroy();
    } catch (_) {}
    refViewerState.pdfDoc = null;
  }
  if (refViewerState.activeObjectUrl) {
    URL.revokeObjectURL(refViewerState.activeObjectUrl);
    refViewerState.activeObjectUrl = null;
  }

  refViewerState.blob = null;
  refViewerState.pdfPagesMeta = [];
  refViewerState.pdfSlots = [];
  refViewerState.excelSheets = [];
  refViewerState.matches = [];
  refViewerState.matchIndex = -1;
  refViewerState.pdfIsScanned = false;
  refViewerState.isZooming = false;
  refViewerState.usedPhoneticFallback = false;
}

function closeRefViewerModal() {
  refViewerState.openSeq++;
  document.getElementById("ref-viewer-modal-overlay")?.classList.remove("show");
  cleanupRefViewerResources();
  if (typeof setActiveUsageArea === "function") {
    const activeViewId =
      document
        .querySelector(".view-section.active")
        ?.id?.replace(/^view-/, "") || "search";
    setActiveUsageArea(activeViewId);
  }
  refViewerState.refFiles = [];
  refViewerState.activeRefIndex = 0;
  const vp = document.getElementById("refv-viewport");
  if (vp) vp.innerHTML = "";
}

function setRefViewerNotice(text = "", isWarning = false) {
  const el = document.getElementById("refv-notice");
  if (!el) return;
  if (!text) {
    el.classList.add("hidden");
    el.classList.remove("is-warning");
    el.textContent = "";
    return;
  }
  el.textContent = text;
  el.classList.toggle("is-warning", Boolean(isWarning));
  el.classList.remove("hidden");
}

function setRefViewerFindCountUI() {
  const countEl = document.getElementById("refv-find-count");
  const prevBtn = document.getElementById("refv-find-prev");
  const nextBtn = document.getElementById("refv-find-next");
  const total = refViewerState.matches.length;
  const q = refViewerState.findQuery.trim();

  if (countEl) {
    if (!q) {
      countEl.textContent = "";
    } else if (total === 0) {
      countEl.textContent = "0 / 0";
      countEl.style.color = "#ef4444";
    } else {
      countEl.textContent = `${refViewerState.matchIndex + 1} / ${total}`;
      countEl.style.color = "var(--primary)";
    }
  }
  if (prevBtn) prevBtn.disabled = total === 0;
  if (nextBtn) nextBtn.disabled = total === 0;
  window.syncInputClearButton?.(document.getElementById("refv-find-input"));
}

function syncRefViewerControlsVisibility() {
  const kind = refViewerState.kind;
  const isPdf = kind === "pdf";
  const isSheet = kind === "excel" || kind === "csv";
  const isImg = kind === "image";

  const showFind = (isPdf && !refViewerState.pdfIsScanned) || isSheet;
  const showSheets = isSheet && refViewerState.excelSheets.length > 1;
  const showPager = isPdf && refViewerState.pdfPagesMeta.length > 0;
  const showZoom =
    isPdf || isImg || (isSheet && refViewerState.excelSheets.length > 0);

  document
    .getElementById("refv-find-group")
    ?.classList.toggle("hidden", !showFind);
  document
    .getElementById("refv-sheet-tabs")
    ?.classList.toggle("hidden", !showSheets);
  document
    .getElementById("refv-pdf-pager")
    ?.classList.toggle("hidden", !showPager);
  document
    .getElementById("refv-zoom-controls")
    ?.classList.toggle("hidden", !showZoom);

  const anyCtrl = showSheets || showPager || showZoom;
  document
    .getElementById("refv-controls-row")
    ?.classList.toggle("hidden", !anyCtrl);
  document
    .getElementById("refv-toolbar")
    ?.classList.toggle("hidden", !showFind && !anyCtrl);
}

function renderRefViewerFilesSwitcher() {
  const wrap = document.getElementById("refv-files-switcher");
  const labelEl = document.getElementById("refv-files-label");
  const pillsEl = document.getElementById("refv-files-pills");
  if (!wrap || !pillsEl) return;

  const files = Array.isArray(refViewerState.refFiles)
    ? refViewerState.refFiles
    : [];
  if (files.length <= 1) {
    wrap.classList.add("hidden");
    pillsEl.innerHTML = "";
    return;
  }

  if (labelEl) {
    labelEl.textContent = `📎 ${files.length} Files`;
  }

  pillsEl.innerHTML = files
    .map((f, idx) => {
      const isActive = idx === refViewerState.activeRefIndex;
      const meta = getBatchReferenceTypeMeta(f.mime || "", f.name || "");
      const dtStr = f.createdAt
        ? new Date(f.createdAt).toLocaleDateString("en-IN", {
            day: "numeric",
            month: "short",
          })
        : "";
      const tip = [f.name, meta.badge, dtStr, f.batchId]
        .filter(Boolean)
        .join(" • ");

      return `<button
        type="button"
        role="tab"
        aria-selected="${isActive ? "true" : "false"}"
        class="refv-file-pill ${isActive ? "active" : ""}"
        title="${escapeHTML(tip)}"
        onclick="switchRefViewerFile(${idx})"
      >
        <span>${meta.icon}</span>
        <span class="refv-file-pill-name">${escapeHTML(f.name)}</span>
        <span class="refv-file-pill-tag">${escapeHTML(meta.badge)}</span>
      </button>`;
    })
    .join("");

  wrap.classList.remove("hidden");

  requestAnimationFrame(() => {
    const activePill = pillsEl.querySelector(".refv-file-pill.active");
    activePill?.scrollIntoView({ inline: "nearest", block: "nearest" });
  });
}

function switchRefViewerFile(idx) {
  const files = refViewerState.refFiles;
  if (!Array.isArray(files) || idx < 0 || idx >= files.length) return;
  if (idx === refViewerState.activeRefIndex) return;

  const target = files[idx];
  if (!target?.path) return;
  if (navigator.vibrate) navigator.vibrate(14);

  openRefViewerModal({
    path: target.path,
    name: target.name || "Reference File",
    mime: target.mime || "",
    batchId: target.batchId || null,
    batchDescription: target.description || "",
    highlightPoId: refViewerState.focusPoId,
    highlightAddress: refViewerState.focusAddress,
    uploadedAddress: target.uploadedAddress || refViewerState.focusAddress,
    refFiles: files,
    activeRefIndex: idx,
  });
}

// --- 4. MAIN ENTRY POINT ---
async function openRefViewerModal({
  path,
  name = "Reference File",
  mime = "",
  batchId = null,
  batchDescription = "",
  highlightPoId = null,
  highlightAddress = "",
  uploadedAddress = "",
  refFiles = null,
  activeRefIndex = -1,
} = {}) {
  const cleanPath = String(path || "").trim();
  if (!cleanPath) return;

  cleanupRefViewerResources();
  const seq = ++refViewerState.openSeq;

  const { kind, badge } = getBatchReferenceTypeMeta(mime, name);
  refViewerState.path = cleanPath;
  refViewerState.name = String(name || "Reference File").trim();
  refViewerState.mime = String(mime || "").trim();
  refViewerState.kind = kind;
  refViewerState.batchId = batchId ? String(batchId).trim() : null;
  refViewerState.batchDescription = String(batchDescription || "").trim();
  refViewerState.focusPoId =
    highlightPoId !== null &&
    highlightPoId !== undefined &&
    String(highlightPoId) !== ""
      ? String(highlightPoId)
      : null;
  refViewerState.focusAddress = String(highlightAddress || "").trim();
  refViewerState.focusUploadedAddress = String(uploadedAddress || "").trim();

  // Resolve full list of reference files for this address (so multi-file switcher always shows)
  let resolvedFiles = Array.isArray(refFiles) ? [...refFiles] : [];
  if (
    resolvedFiles.length === 0 &&
    refViewerState.focusPoId &&
    typeof getPostOfficeRefs === "function"
  ) {
    resolvedFiles = [...getPostOfficeRefs(refViewerState.focusPoId)];
  }

  let resolvedIdx =
    typeof activeRefIndex === "number" &&
    activeRefIndex >= 0 &&
    activeRefIndex < resolvedFiles.length
      ? activeRefIndex
      : resolvedFiles.findIndex((f) => f && f.path === cleanPath);

  if (resolvedFiles.length > 0 && resolvedIdx === -1) {
    resolvedFiles.unshift({
      batchId: refViewerState.batchId || "",
      path: cleanPath,
      name: refViewerState.name,
      mime: refViewerState.mime,
      description: refViewerState.batchDescription,
      uploadedAddress: refViewerState.focusUploadedAddress,
    });
    resolvedIdx = 0;
  }

  refViewerState.refFiles = resolvedFiles.length > 1 ? resolvedFiles : [];
  refViewerState.activeRefIndex =
    refViewerState.refFiles.length > 1 ? Math.max(0, resolvedIdx) : 0;

  refViewerState.findQuery = "";
  refViewerState.batchItems = [];
  refViewerState.activeChipKey = "";
  refViewerState.pdfZoom = 1;
  refViewerState.excelZoom = 1;
  refViewerState.imgZoom = 1;
  refViewerState.pdfCurrentPage = 1;
  refViewerState.excelActiveSheet = 0;
  refViewerState.excelRenderLimit = 400;

  // Reset UI immediately
  window.ensureModalMounted?.("ref-viewer-modal-overlay");
  const badgeEl = document.getElementById("refv-type-badge");
  const titleEl = document.getElementById("refv-title");
  const subEl = document.getElementById("refv-subtitle");
  const cachePill = document.getElementById("refv-cache-pill");
  const findInput = document.getElementById("refv-find-input");
  const batchFilter = document.getElementById("refv-batch-filter");
  const vp = document.getElementById("refv-viewport");
  ensureRefViewerPinchGestures(vp);

  if (badgeEl) badgeEl.textContent = badge;
  if (titleEl) titleEl.textContent = refViewerState.name;
  if (subEl) subEl.textContent = "Checking offline cache...";
  cachePill?.classList.add("hidden");
  if (findInput) findInput.value = "";
  if (batchFilter) batchFilter.value = "";
  setRefViewerNotice("");
  setRefViewerFindCountUI();
  syncRefViewerControlsVisibility();
  renderRefViewerFilesSwitcher();

  // Setup batch strip UI (start collapsed when multi-file switcher is shown to maximize viewport)
  const batchSection = document.getElementById("refv-batch-section");
  const focusBtn = document.getElementById("refv-focus-chip-btn");
  const hasMultiFiles = refViewerState.refFiles.length > 1;
  if (refViewerState.batchId) {
    batchSection?.classList.remove("hidden");
    batchSection?.classList.toggle("is-collapsed", hasMultiFiles);
    document
      .getElementById("refv-batch-toggle-btn")
      ?.setAttribute("aria-expanded", hasMultiFiles ? "false" : "true");
    document.getElementById(
      "refv-batch-title"
    ).textContent = `📦 Batch ${refViewerState.batchId}`;
    const noteEl = document.getElementById("refv-batch-note");
    if (noteEl) {
      if (refViewerState.batchDescription) {
        noteEl.textContent = `📝 ${refViewerState.batchDescription}`;
        noteEl.classList.remove("hidden");
      } else {
        noteEl.classList.add("hidden");
      }
    }
    const chipsEl = document.getElementById("refv-batch-chips");
    if (chipsEl) {
      chipsEl.innerHTML = `<span class="refv-addr-chip">Loading uploaded addresses...</span>`;
    }
    const focusLabel =
      refViewerState.focusAddress || refViewerState.focusUploadedAddress;
    if (focusBtn) {
      if (focusLabel) {
        focusBtn.textContent = `🎯 ${focusLabel}`;
        focusBtn.classList.remove("hidden");
      } else {
        focusBtn.classList.add("hidden");
      }
    }
  } else {
    batchSection?.classList.add("hidden");
    focusBtn?.classList.add("hidden");
  }

  if (vp) {
    vp.innerHTML = `
      <div class="refv-state-box">
        <div class="approvals-spinner"></div>
        <span>Loading reference file...</span>
      </div>`;
  }

  const overlayEl = document.getElementById("ref-viewer-modal-overlay");
  if (overlayEl && !overlayEl.classList.contains("show")) {
    overlayEl.classList.add("show");
  }
  if (typeof setActiveUsageArea === "function") {
    setActiveUsageArea("ref_viewer");
  }
  if (navigator.vibrate) navigator.vibrate(14);

  // Load batch addresses in parallel with file fetch
  if (refViewerState.batchId) {
    loadRefViewerBatchAddresses(refViewerState.batchId, seq);
  }

  try {
    const fileData = await loadRefFileBlobCacheFirst(
      cleanPath,
      refViewerState.name,
      refViewerState.mime
    );
    if (seq !== refViewerState.openSeq) return;

    refViewerState.blob = fileData.blob;
    refViewerState.fromCache = fileData.fromCache;
    if (!refViewerState.mime && fileData.mime) {
      refViewerState.mime = fileData.mime;
    }
    refViewerState.activeObjectUrl = URL.createObjectURL(fileData.blob);

    const sizeStr = formatFileSizeCompact(fileData.blob.size);
    if (subEl) {
      subEl.textContent = [sizeStr, refViewerState.batchId]
        .filter(Boolean)
        .join(" • ");
    }
    cachePill?.classList.toggle("hidden", !fileData.fromCache);

    if (kind === "pdf") {
      await renderRefViewerPdf(fileData.blob, seq);
    } else if (kind === "excel" || kind === "csv") {
      await renderRefViewerSpreadsheet(fileData.blob, seq);
    } else if (kind === "image") {
      renderRefViewerImage(refViewerState.activeObjectUrl);
    } else {
      renderRefViewerFallback();
    }

    if (seq !== refViewerState.openSeq) return;

    // Auto-find the focused address when opened from Record History or Approvals
    if (
      (kind === "pdf" && !refViewerState.pdfIsScanned) ||
      kind === "excel" ||
      kind === "csv"
    ) {
      runInitialFocusedFind();
    }
  } catch (err) {
    if (seq !== refViewerState.openSeq) return;
    if (err?.code === "QUOTA_EXCEEDED") {
      closeRefViewerModal();
      return;
    }
    if (subEl) subEl.textContent = "Could not load file";
    if (vp) {
      vp.innerHTML = `
        <div class="refv-state-box" style="color: #ef4444;">
          <span>❌ ${escapeHTML(
            err?.message || "Failed to load reference file."
          )}</span>
          <button type="button" class="dm-btn dm-btn-secondary dm-btn-sm" onclick="closeRefViewerModal()">Close</button>
        </div>`;
    }
  }
}

async function loadRefFileBlobCacheFirst(path, name, mime) {
  const cached = await getCachedRefFile(path);
  if (cached && cached.blob && cached.blob.size > 0) {
    return {
      blob: cached.blob,
      mime: cached.mime || mime,
      fromCache: true,
    };
  }

  if (
    !(await ensureOnline(
      "Connect to internet once to load this reference file (it will be cached offline afterward)."
    ))
  ) {
    throw new Error("Offline and this file is not cached yet.");
  }

  if (typeof requestServerQuota === "function") {
    const qRes = await requestServerQuota("ref_downloads", 1, 0);
    if (!qRes.allowed) {
      const qErr = new Error("Daily reference file download limit reached.");
      qErr.code = "QUOTA_EXCEEDED";
      throw qErr;
    }
  }

  const cacheKey = `${path}|view`;
  const cachedSigned = batchReferenceSignedUrlCache.get(cacheKey);
  let signedUrl =
    cachedSigned && cachedSigned.expiresAt > Date.now()
      ? cachedSigned.url
      : null;

  if (!signedUrl) {
    await ensureSupabaseReady();
    const { data, error } = await supabaseClient.storage
      .from(BATCH_REFERENCES_BUCKET)
      .createSignedUrl(path, 3600);
    if (error || !data?.signedUrl) {
      throw error || new Error("Could not generate secure download link.");
    }
    signedUrl = data.signedUrl;
    batchReferenceSignedUrlCache.set(cacheKey, {
      url: signedUrl,
      expiresAt: Date.now() + 45 * 60 * 1000,
    });
  }

  const res = await fetch(signedUrl);
  if (!res.ok) {
    throw new Error(`Download failed (HTTP ${res.status}).`);
  }
  const blob = await res.blob();
  const resolvedMime = mime || blob.type || "";
  if (typeof trackUsageMetric === "function") {
    trackUsageMetric(
      "server_reads",
      1,
      Math.max(1, Math.round((blob.size || 0) / 1024))
    );
  }
  await putCachedRefFile(path, blob, { name, mime: resolvedMime });

  return { blob, mime: resolvedMime, fromCache: false };
}

function downloadActiveRefFile() {
  if (!refViewerState.activeObjectUrl) {
    return showToast("⏳ File is still loading...", "info");
  }
  const a = document.createElement("a");
  a.href = refViewerState.activeObjectUrl;
  a.download = refViewerState.name || "reference";
  a.rel = "noopener noreferrer";
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  showToast(`⬇️ Saved ${refViewerState.name}`, "success");
}

function openActiveRefFileExternal() {
  if (!refViewerState.activeObjectUrl) {
    return showToast("⏳ File is still loading...", "info");
  }
  const win = window.open(
    refViewerState.activeObjectUrl,
    "_blank",
    "noopener,noreferrer"
  );
  if (!win) {
    downloadActiveRefFile();
  }
}

// --- 5. BATCH ADDRESSES STRIP ---
async function loadRefViewerBatchAddresses(batchId, seq) {
  let items = refViewerBatchAddrCache.get(batchId) || null;

  if (!items) {
    if (navigator.onLine) {
      try {
        await ensureSupabaseReady();
        const { data, error } = await supabaseClient.rpc(
          "get_batch_addresses",
          { p_batch_id: batchId }
        );
        if (!error && Array.isArray(data)) {
          items = data;
          refViewerBatchAddrCache.set(batchId, items);
        }
      } catch (err) {
        console.warn("Could not load batch addresses:", err?.message || err);
      }
    }
  }

  if (seq !== refViewerState.openSeq) return;
  refViewerState.batchItems = Array.isArray(items) ? items : [];
  renderRefViewerBatchChips();
}

function isFocusedBatchItem(item) {
  if (!item) return false;
  if (
    refViewerState.focusPoId &&
    item.post_office_id !== null &&
    item.post_office_id !== undefined &&
    String(item.post_office_id) === refViewerState.focusPoId
  ) {
    return true;
  }
  const addrLower = String(item.address || "")
    .trim()
    .toLowerCase();
  const upLower = String(item.uploaded_address || "")
    .trim()
    .toLowerCase();
  const focusA = refViewerState.focusAddress.toLowerCase();
  const focusU = refViewerState.focusUploadedAddress.toLowerCase();
  if (focusA && (addrLower === focusA || upLower === focusA)) return true;
  if (focusU && (addrLower === focusU || upLower === focusU)) return true;
  return false;
}

function toggleRefViewerBatchStrip() {
  const section = document.getElementById("refv-batch-section");
  const btn = document.getElementById("refv-batch-toggle-btn");
  if (!section) return;
  const collapsed = section.classList.toggle("is-collapsed");
  btn?.setAttribute("aria-expanded", collapsed ? "false" : "true");
}

function filterRefViewerBatchChips() {
  renderRefViewerBatchChips();
}

function renderRefViewerBatchChips() {
  const chipsEl = document.getElementById("refv-batch-chips");
  const titleEl = document.getElementById("refv-batch-title");
  if (!chipsEl) return;

  const all = refViewerState.batchItems;
  if (titleEl) {
    titleEl.textContent = `📦 ${refViewerState.batchId} (${all.length} ${
      all.length === 1 ? "address" : "addresses"
    })`;
  }

  if (all.length === 0) {
    chipsEl.innerHTML = `<span style="font-size: 11.5px; color: var(--text-light); padding: 2px 4px;">${
      navigator.onLine
        ? "No active addresses linked to this batch."
        : "Connect online once to list all addresses in this batch."
    }</span>`;
    return;
  }

  const q = (document.getElementById("refv-batch-filter")?.value || "")
    .trim()
    .toLowerCase();

  // Put focused address first so it is immediately visible
  const sorted = [...all].sort((a, b) => {
    const af = isFocusedBatchItem(a) ? 0 : 1;
    const bf = isFocusedBatchItem(b) ? 0 : 1;
    if (af !== bf) return af - bf;
    return String(a.address || "").localeCompare(String(b.address || ""));
  });

  const filtered = q
    ? sorted.filter((it) => {
        const hay = `${it.address || ""} ${it.uploaded_address || ""} ${
          it.office_name || ""
        }`.toLowerCase();
        return hay.includes(q);
      })
    : sorted;

  if (filtered.length === 0) {
    chipsEl.innerHTML = `<span style="font-size: 11.5px; color: var(--text-light); padding: 2px 4px;">No matching addresses in batch.</span>`;
    return;
  }

  const prevScrollLeft = chipsEl.scrollLeft;
  chipsEl.innerHTML = filtered
    .map((it) => {
      const chipKey = String(
        it.post_office_id ?? `${it.address}|${it.office_name}`
      );
      const isFocused = isFocusedBatchItem(it);
      const isActive = refViewerState.activeChipKey === chipKey;
      const isPending = it.link_type === "PENDING_ADD";
      const addr = String(it.address || "").trim();
      const upAddr = String(it.uploaded_address || "").trim();
      const showAlt = upAddr && upAddr.toLowerCase() !== addr.toLowerCase();
      const searchPrimary = upAddr || addr;

      const cls = [
        "refv-addr-chip",
        isFocused ? "is-focused" : "",
        isActive ? "is-active" : "",
        isPending ? "is-pending" : "",
      ]
        .filter(Boolean)
        .join(" ");

      const prefix = isFocused ? "🎯 " : isPending ? "⏳ " : "";
      const tip = `${addr} • ${it.office_name || ""}${
        showAlt ? ` (uploaded as: ${upAddr})` : ""
      }`;

      return `<button
        type="button"
        class="${cls}"
        title="${escapeHTML(tip)}"
        onclick="selectRefViewerBatchChip('${escapeForOnclick(
          chipKey
        )}', '${escapeForOnclick(searchPrimary)}', '${escapeForOnclick(addr)}')"
      >
        <span>${prefix}${escapeHTML(addr)}</span>
        ${
          showAlt
            ? `<span class="refv-addr-chip-alt">(${escapeHTML(upAddr)})</span>`
            : ""
        }
        </button>`;
    })
    .join("");
  chipsEl.scrollLeft = prevScrollLeft;
}

function selectRefViewerBatchChip(chipKey, primaryTerm, fallbackTerm = "") {
  refViewerState.activeChipKey = chipKey;
  renderRefViewerBatchChips();

  if (refViewerState.kind === "image" || refViewerState.pdfIsScanned) {
    showToast(`📍 ${fallbackTerm || primaryTerm}`, "info");
    return;
  }

  const input = document.getElementById("refv-find-input");
  if (input) input.value = primaryTerm;
  runRefViewerFind(primaryTerm, {
    fallbackTerm:
      fallbackTerm && fallbackTerm.toLowerCase() !== primaryTerm.toLowerCase()
        ? fallbackTerm
        : "",
  });
}

function refViewerFindFocusedAddress() {
  const primary =
    refViewerState.focusUploadedAddress || refViewerState.focusAddress;
  const fallback =
    refViewerState.focusAddress &&
    refViewerState.focusAddress.toLowerCase() !== primary.toLowerCase()
      ? refViewerState.focusAddress
      : "";
  if (!primary) return;
  const input = document.getElementById("refv-find-input");
  if (input) input.value = primary;
  runRefViewerFind(primary, { fallbackTerm: fallback });
}

function runInitialFocusedFind() {
  const primary =
    refViewerState.focusUploadedAddress || refViewerState.focusAddress;
  if (!primary) return;
  const fallback =
    refViewerState.focusAddress &&
    refViewerState.focusAddress.toLowerCase() !== primary.toLowerCase()
      ? refViewerState.focusAddress
      : "";
  const input = document.getElementById("refv-find-input");
  if (input) input.value = primary;
  runRefViewerFind(primary, { fallbackTerm: fallback, silentIfZero: true });
}

// --- 6. PDF RENDERER & HIGHLIGHT OVERLAY ---
async function renderRefViewerPdf(blob, seq) {
  const vp = document.getElementById("refv-viewport");
  if (vp) {
    vp.innerHTML = `
      <div class="refv-state-box">
        <div class="approvals-spinner"></div>
        <span>Preparing PDF viewer...</span>
      </div>`;
  }

  const pdfjsLib = await ensurePdfJsLoaded();
  if (seq !== refViewerState.openSeq) return;

  const buf = await blob.arrayBuffer();
  if (seq !== refViewerState.openSeq) return;

  const pdfDoc = await pdfjsLib.getDocument({ data: new Uint8Array(buf) })
    .promise;
  if (seq !== refViewerState.openSeq) {
    pdfDoc.destroy();
    return;
  }

  refViewerState.pdfDoc = pdfDoc;
  const numPages = pdfDoc.numPages;
  const pagesMeta = [];
  const fontHeights = [];
  let totalTextChars = 0;

  for (let p = 1; p <= numPages; p++) {
    const page = await pdfDoc.getPage(p);
    if (seq !== refViewerState.openSeq) return;
    const baseVp = page.getViewport({ scale: 1 });
    const textContent = await page.getTextContent();
    if (seq !== refViewerState.openSeq) return;

    const items = [];
    for (let i = 0; i < textContent.items.length; i++) {
      const it = textContent.items[i];
      const str = String(it.str || "");
      const trimmed = str.trim();
      if (!trimmed) continue;
      totalTextChars += trimmed.length;

      const tx = pdfjsLib.Util.transform(baseVp.transform, it.transform);
      const fontHeight = Math.hypot(tx[2], tx[3]) || Math.abs(tx[0]) || 12;
      if (trimmed.length >= 2 && fontHeight >= 3.5 && fontHeight <= 48) {
        fontHeights.push(fontHeight);
      }
      const x = tx[4];
      const y = tx[5] - fontHeight;
      const w = Math.max(10, Number(it.width) || fontHeight * str.length * 0.5);
      const h = Math.max(10, fontHeight * 1.18);

      items.push({
        str,
        strLower: str.toLowerCase(),
        leftPct: Math.max(0, (x / baseVp.width) * 100),
        topPct: Math.max(0, (y / baseVp.height) * 100),
        widthPct: Math.min(100, (w / baseVp.width) * 100),
        heightPct: Math.min(100, (h / baseVp.height) * 100),
      });
    }

    pagesMeta.push({
      pageNum: p,
      width: baseVp.width,
      height: baseVp.height,
      items,
    });
  }

  refViewerState.pdfPagesMeta = pagesMeta;
  refViewerState.pdfIsScanned = totalTextChars < 15;
  refViewerState.pdfCurrentPage = 1;

  if (refViewerState.pdfIsScanned) {
    setRefViewerNotice(
      "📷 Scanned PDF detected (image-only). Use zoom & page controls to inspect; batch addresses are listed above.",
      true
    );
  }

  const availWidth = Math.max(240, (vp?.clientWidth || 340) - 24);
  const firstW = pagesMeta[0]?.width || 600;
  refViewerState.pdfFitScale = Math.min(2, Math.max(0.4, availWidth / firstW));

  // Auto-zoom PDF so small table text renders at a clearly readable ~13.5px on open
  let autoZoom = 1;
  if (!refViewerState.pdfIsScanned && fontHeights.length > 0) {
    fontHeights.sort((a, b) => a - b);
    const medianFontPt = fontHeights[Math.floor(fontHeights.length * 0.5)];
    const renderedPxAtFit = medianFontPt * refViewerState.pdfFitScale;
    const targetReadablePx = window.innerWidth <= 600 ? 13.5 : 14.5;
    if (renderedPxAtFit > 0 && renderedPxAtFit < targetReadablePx) {
      autoZoom = Math.min(
        3.2,
        Math.max(1, Math.round((targetReadablePx / renderedPxAtFit) * 10) / 10)
      );
    }
  } else if (refViewerState.pdfIsScanned && window.innerWidth <= 600) {
    autoZoom = 1.4;
  }
  refViewerState.pdfZoom = autoZoom;

  buildPdfPageSlots();
  syncRefViewerControlsVisibility();
  updatePdfControlsUI();
}

function getEffectivePdfScale() {
  return Math.max(
    0.35,
    Math.min(4.5, refViewerState.pdfFitScale * refViewerState.pdfZoom)
  );
}

function buildPdfPageSlots() {
  const vp = document.getElementById("refv-viewport");
  if (!vp) return;
  if (refViewerState.pdfObserver) {
    refViewerState.pdfObserver.disconnect();
    refViewerState.pdfObserver = null;
  }

  const scale = getEffectivePdfScale();
  const pagesWrap = document.createElement("div");
  pagesWrap.className = "refv-pdf-pages";

  refViewerState.pdfSlots = refViewerState.pdfPagesMeta.map((meta) => {
    const card = document.createElement("div");
    card.className = "refv-pdf-page-card";
    card.dataset.pageNum = String(meta.pageNum);

    const wrap = document.createElement("div");
    wrap.className = "refv-pdf-canvas-wrap";
    wrap.style.width = `${Math.round(meta.width * scale)}px`;
    wrap.style.height = `${Math.round(meta.height * scale)}px`;

    const canvas = document.createElement("canvas");
    canvas.className = "refv-pdf-canvas";

    const hlLayer = document.createElement("div");
    hlLayer.className = "refv-pdf-hl-layer";

    const label = document.createElement("div");
    label.className = "refv-pdf-page-label";
    label.textContent = `Page ${meta.pageNum} of ${refViewerState.pdfPagesMeta.length}`;

    wrap.appendChild(canvas);
    wrap.appendChild(hlLayer);
    card.appendChild(wrap);
    card.appendChild(label);
    pagesWrap.appendChild(card);

    return {
      pageNum: meta.pageNum,
      cardEl: card,
      wrapEl: wrap,
      canvasEl: canvas,
      hlEl: hlLayer,
      renderedScale: 0,
      rendering: false,
    };
  });

  vp.innerHTML = "";
  vp.appendChild(pagesWrap);
  vp.scrollTop = 0;

  // Lazy-render visible PDF pages + track active page indicator
  refViewerState.pdfObserver = new IntersectionObserver(
    (entries) => {
      let bestVisiblePage = null;
      let bestRatio = 0;
      entries.forEach((entry) => {
        const pNum = Number(entry.target.dataset.pageNum);
        if (entry.isIntersecting) {
          renderPdfSlotCanvas(pNum);
          if (entry.intersectionRatio > bestRatio) {
            bestRatio = entry.intersectionRatio;
            bestVisiblePage = pNum;
          }
        }
      });
      if (bestVisiblePage !== null && !refViewerState.isZooming) {
        refViewerState.pdfCurrentPage = bestVisiblePage;
        updatePdfControlsUI();
      }
    },
    { root: vp, rootMargin: "350px 0px", threshold: [0.05, 0.35, 0.6] }
  );

  refViewerState.pdfSlots.forEach((slot) => {
    refViewerState.pdfObserver.observe(slot.cardEl);
  });

  renderPdfSlotCanvas(1);
  if (refViewerState.pdfSlots.length > 1) renderPdfSlotCanvas(2);
}

async function renderPdfSlotCanvas(pageNum) {
  const slot = refViewerState.pdfSlots[pageNum - 1];
  const pdfDoc = refViewerState.pdfDoc;
  if (!slot || !pdfDoc) return;
  if (slot.rendering) {
    slot.needsRerender = true;
    return;
  }

  const scale = getEffectivePdfScale();
  if (Math.abs(slot.renderedScale - scale) < 0.01) return;

  const seq = refViewerState.openSeq;
  slot.rendering = true;
  slot.needsRerender = false;

  try {
    const page = await pdfDoc.getPage(pageNum);
    if (seq !== refViewerState.openSeq) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const viewport = page.getViewport({ scale });
    const renderVp = page.getViewport({ scale: scale * dpr });

    slot.wrapEl.style.width = `${Math.round(viewport.width)}px`;
    slot.wrapEl.style.height = `${Math.round(viewport.height)}px`;

    slot.canvasEl.width = Math.round(renderVp.width);
    slot.canvasEl.height = Math.round(renderVp.height);
    slot.canvasEl.style.width = `${Math.round(viewport.width)}px`;
    slot.canvasEl.style.height = `${Math.round(viewport.height)}px`;

    const ctx = slot.canvasEl.getContext("2d");
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    await page.render({ canvasContext: ctx, viewport: renderVp }).promise;

    if (seq === refViewerState.openSeq) {
      slot.renderedScale = scale;
    }
  } catch (err) {
    console.warn(`PDF page ${pageNum} render error:`, err?.message || err);
  } finally {
    slot.rendering = false;
    if (slot.needsRerender && seq === refViewerState.openSeq) {
      slot.needsRerender = false;
      renderPdfSlotCanvas(pageNum);
    }
  }
}

function updatePdfControlsUI() {
  const total = refViewerState.pdfPagesMeta.length || 1;
  const cur = Math.min(total, Math.max(1, refViewerState.pdfCurrentPage));
  const ind = document.getElementById("refv-page-indicator");
  const prevBtn = document.getElementById("refv-page-prev");
  const nextBtn = document.getElementById("refv-page-next");
  const zoomLbl = document.getElementById("refv-zoom-label");

  if (ind) ind.textContent = `${cur} / ${total}`;
  if (prevBtn) prevBtn.disabled = cur <= 1;
  if (nextBtn) nextBtn.disabled = cur >= total;
  if (zoomLbl)
    zoomLbl.textContent = `${Math.round(refViewerState.pdfZoom * 100)}%`;
}

function refViewerStepPage(delta) {
  if (refViewerState.kind !== "pdf") return;
  const total = refViewerState.pdfPagesMeta.length;
  if (total === 0) return;
  const target = Math.min(
    total,
    Math.max(1, refViewerState.pdfCurrentPage + delta)
  );
  refViewerGoToPdfPage(target);
}

function refViewerGoToPdfPage(pageNum) {
  const slot = refViewerState.pdfSlots[pageNum - 1];
  if (!slot) return;
  refViewerState.pdfCurrentPage = pageNum;
  updatePdfControlsUI();
  renderPdfSlotCanvas(pageNum);
  slot.cardEl.scrollIntoView({ behavior: "smooth", block: "start" });
}

function refViewerAdjustZoom(delta) {
  if (refViewerState.kind === "pdf") {
    refViewerState.pdfZoom = Math.max(
      0.6,
      Math.min(3.6, Math.round((refViewerState.pdfZoom + delta) * 10) / 10)
    );
    applyPdfZoomToSlots();
  } else if (refViewerState.kind === "excel" || refViewerState.kind === "csv") {
    refViewerState.excelZoom = Math.max(
      0.6,
      Math.min(2.4, Math.round((refViewerState.excelZoom + delta) * 10) / 10)
    );
    applyExcelZoomUI(true);
  } else if (refViewerState.kind === "image") {
    refViewerState.imgZoom = Math.max(
      0.5,
      Math.min(3, Math.round((refViewerState.imgZoom + delta) * 10) / 10)
    );
    applyImageZoomUI();
  }
}

function refViewerResetZoom() {
  if (refViewerState.kind === "pdf") {
    refViewerState.pdfZoom = 1;
    applyPdfZoomToSlots();
  } else if (refViewerState.kind === "excel" || refViewerState.kind === "csv") {
    refViewerState.excelZoom = 1;
    applyExcelZoomUI(true);
  } else if (refViewerState.kind === "image") {
    refViewerState.imgZoom = 1;
    applyImageZoomUI();
  }
}

function captureRefViewportCenterRatio() {
  const vp = document.getElementById("refv-viewport");
  if (!vp) return null;
  const maxW = Math.max(1, vp.scrollWidth);
  const maxH = Math.max(1, vp.scrollHeight);
  return {
    x: (vp.scrollLeft + vp.clientWidth / 2) / maxW,
    y: (vp.scrollTop + vp.clientHeight / 2) / maxH,
  };
}

function restoreRefViewportCenterRatio(ratio) {
  const vp = document.getElementById("refv-viewport");
  if (!vp || !ratio) return;
  vp.scrollLeft = Math.max(0, ratio.x * vp.scrollWidth - vp.clientWidth / 2);
  vp.scrollTop = Math.max(0, ratio.y * vp.scrollHeight - vp.clientHeight / 2);
}

function centerElementInRefViewport(el, smooth = false) {
  const vp = document.getElementById("refv-viewport");
  if (!vp || !el) return;

  const vpRect = vp.getBoundingClientRect();
  const elRect = el.getBoundingClientRect();

  const stickyHead =
    refViewerState.kind === "excel" || refViewerState.kind === "csv"
      ? vp.querySelector(".refv-excel-table thead")
      : null;
  const stickyH = stickyHead ? stickyHead.getBoundingClientRect().height : 0;

  const elTopInVp = elRect.top - vpRect.top + vp.scrollTop;
  const elLeftInVp = elRect.left - vpRect.left + vp.scrollLeft;

  const usableHeight = Math.max(1, vp.clientHeight - stickyH);
  const topOffset =
    elRect.height < usableHeight ? (usableHeight - elRect.height) / 2 : 12;
  const leftOffset =
    elRect.width < vp.clientWidth ? (vp.clientWidth - elRect.width) / 2 : 12;

  const targetTop = Math.max(0, elTopInVp - stickyH - topOffset);
  const targetLeft = Math.max(0, elLeftInVp - leftOffset);

  if (smooth && typeof vp.scrollTo === "function") {
    vp.scrollTo({ top: targetTop, left: targetLeft, behavior: "smooth" });
  } else {
    vp.scrollTop = targetTop;
    vp.scrollLeft = targetLeft;
  }
}

function applyPdfZoomToSlots() {
  const activeMatch =
    refViewerState.matchIndex >= 0
      ? refViewerState.matches[refViewerState.matchIndex]
      : null;
  const prevRatio = activeMatch ? null : captureRefViewportCenterRatio();

  refViewerState.isZooming = true;
  const scale = getEffectivePdfScale();

  refViewerState.pdfSlots.forEach((slot, idx) => {
    const meta = refViewerState.pdfPagesMeta[idx];
    if (!meta) return;
    const wPx = `${Math.round(meta.width * scale)}px`;
    const hPx = `${Math.round(meta.height * scale)}px`;
    slot.wrapEl.style.width = wPx;
    slot.wrapEl.style.height = hPx;
    slot.canvasEl.style.width = wPx;
    slot.canvasEl.style.height = hPx;
    slot.renderedScale = 0;
  });

  if (activeMatch) {
    refViewerState.pdfCurrentPage = activeMatch.pageNum;
    const activeHl = document.getElementById("refv-active-pdf-hl");
    if (activeHl) {
      centerElementInRefViewport(activeHl, false);
    }
  } else if (prevRatio) {
    restoreRefViewportCenterRatio(prevRatio);
  }

  updatePdfControlsUI();
  const cur = refViewerState.pdfCurrentPage;
  renderPdfSlotCanvas(cur);
  if (cur > 1) renderPdfSlotCanvas(cur - 1);
  if (cur < refViewerState.pdfSlots.length) renderPdfSlotCanvas(cur + 1);

  requestAnimationFrame(() => {
    if (activeMatch) {
      const activeHl = document.getElementById("refv-active-pdf-hl");
      if (activeHl) centerElementInRefViewport(activeHl, false);
    }
    requestAnimationFrame(() => {
      refViewerState.isZooming = false;
    });
  });
}

function drawPdfHighlights() {
  refViewerState.pdfSlots.forEach((slot) => {
    slot.hlEl.innerHTML = "";
  });

  refViewerState.matches.forEach((m, idx) => {
    const slot = refViewerState.pdfSlots[m.pageNum - 1];
    if (!slot) return;
    const isActive = idx === refViewerState.matchIndex;
    m.boxes.forEach((box, bIdx) => {
      const div = document.createElement("div");
      div.className = `refv-pdf-hl-box${isActive ? " is-active" : ""}`;
      if (isActive && bIdx === 0) div.id = "refv-active-pdf-hl";
      div.style.left = `${box.leftPct}%`;
      div.style.top = `${box.topPct}%`;
      div.style.width = `${box.widthPct}%`;
      div.style.height = `${box.heightPct}%`;
      slot.hlEl.appendChild(div);
    });
  });
}

// --- 7. EXCEL / CSV VIEWER ---
async function renderRefViewerSpreadsheet(blob, seq) {
  const vp = document.getElementById("refv-viewport");
  if (vp) {
    vp.innerHTML = `
      <div class="refv-state-box">
        <div class="approvals-spinner"></div>
        <span>Parsing spreadsheet...</span>
      </div>`;
  }

  await ensureXLSXLoaded();
  if (seq !== refViewerState.openSeq) return;

  const buf = await blob.arrayBuffer();
  if (seq !== refViewerState.openSeq) return;

  const wb = XLSX.read(new Uint8Array(buf), { type: "array" });
  const sheets = wb.SheetNames.map((sheetName) => {
    const ws = wb.Sheets[sheetName];
    const rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: "" });
    return { name: sheetName, rows };
  });

  refViewerState.excelSheets = sheets;
  refViewerState.excelActiveSheet = 0;
  refViewerState.excelRenderLimit = 400;
  refViewerState.excelZoom = 1;

  renderExcelSheetTabs();
  syncRefViewerControlsVisibility();
  renderActiveExcelSheet();
  applyExcelZoomUI(false);
}

function getActiveExcelScrollTarget() {
  return (
    document.getElementById("refv-active-excel-mark") ||
    document.getElementById("refv-active-excel-cell")
  );
}

function applyExcelZoomUI(preserveFocus = true) {
  const vp = document.getElementById("refv-viewport");
  const table = vp?.querySelector(".refv-excel-table");
  const activeCell = preserveFocus ? getActiveExcelScrollTarget() : null;
  const prevRatio =
    preserveFocus && !activeCell ? captureRefViewportCenterRatio() : null;

  if (table) {
    table.style.setProperty(
      "--refv-excel-scale",
      String(refViewerState.excelZoom)
    );
  }

  const zoomLbl = document.getElementById("refv-zoom-label");
  if (zoomLbl) {
    zoomLbl.textContent = `${Math.round(refViewerState.excelZoom * 100)}%`;
  }

  if (activeCell) {
    centerElementInRefViewport(activeCell, false);
  } else if (prevRatio) {
    restoreRefViewportCenterRatio(prevRatio);
  }
}

function renderExcelSheetTabs() {
  const tabsEl = document.getElementById("refv-sheet-tabs");
  if (!tabsEl) return;
  tabsEl.innerHTML = refViewerState.excelSheets
    .map(
      (s, idx) => `
      <button
        type="button"
        class="refv-sheet-tab ${
          idx === refViewerState.excelActiveSheet ? "active" : ""
        }"
        onclick="switchRefViewerExcelSheet(${idx})"
      >${escapeHTML(s.name)} (${s.rows.length})</button>`
    )
    .join("");
}

function switchRefViewerExcelSheet(sheetIdx) {
  if (sheetIdx < 0 || sheetIdx >= refViewerState.excelSheets.length) return;
  refViewerState.excelActiveSheet = sheetIdx;
  refViewerState.excelRenderLimit = 400;
  renderExcelSheetTabs();
  renderActiveExcelSheet();
}

function expandRefViewerExcelRows() {
  refViewerState.excelRenderLimit += 500;
  renderActiveExcelSheet();
}

function findPhoneticCellSegments(rawText, qPhon) {
  const str = String(rawText ?? "");
  if (!str || !qPhon) return [];
  const hits = [];
  const re = /[^,;\r\n]+/g;
  let m;
  while ((m = re.exec(str)) !== null) {
    const rawSeg = m[0];
    const leadWs = rawSeg.match(/^\s*/)[0].length;
    const trimmed = rawSeg.trim();
    if (!trimmed) continue;
    const segPhon = postalPhoneticKey(trimmed);
    if (segPhon && (segPhon === qPhon || segPhon.includes(qPhon))) {
      hits.push({
        start: m.index + leadWs,
        end: m.index + leadWs + trimmed.length,
      });
    }
  }
  return hits;
}

function highlightCellTextHTML(rawText, query, activeOccIdx, phoneticMode) {
  const str = String(rawText ?? "");
  if (!query) return escapeHTML(str);

  if (!phoneticMode) {
    const lower = str.toLowerCase();
    const qLower = query.toLowerCase();
    let idx = lower.indexOf(qLower);
    if (idx === -1) return escapeHTML(str);

    let out = "";
    let pos = 0;
    let occ = 0;
    while (idx !== -1) {
      const isActive = occ === activeOccIdx;
      out += escapeHTML(str.slice(pos, idx));
      out += `<mark${
        isActive ? ' id="refv-active-excel-mark"' : ""
      } class="refv-mark${isActive ? " is-active" : ""}">${escapeHTML(
        str.slice(idx, idx + query.length)
      )}</mark>`;
      pos = idx + query.length;
      occ++;
      idx = lower.indexOf(qLower, pos);
    }
    out += escapeHTML(str.slice(pos));
    return out;
  }

  const qPhon = postalPhoneticKey(query);
  const segHits = qPhon ? findPhoneticCellSegments(str, qPhon) : [];
  if (segHits.length > 0) {
    let out = "";
    let pos = 0;
    for (let i = 0; i < segHits.length; i++) {
      const seg = segHits[i];
      const isActive = i === activeOccIdx;
      out += escapeHTML(str.slice(pos, seg.start));
      out += `<mark${
        isActive ? ' id="refv-active-excel-mark"' : ""
      } class="refv-mark${isActive ? " is-active" : ""}">${escapeHTML(
        str.slice(seg.start, seg.end)
      )}</mark>`;
      pos = seg.end;
    }
    out += escapeHTML(str.slice(pos));
    return out;
  }

  const isActive = activeOccIdx >= 0;
  return `<mark${
    isActive ? ' id="refv-active-excel-mark"' : ""
  } class="refv-mark${isActive ? " is-active" : ""}">${escapeHTML(str)}</mark>`;
}

function renderActiveExcelSheet() {
  const vp = document.getElementById("refv-viewport");
  const sheet = refViewerState.excelSheets[refViewerState.excelActiveSheet];
  if (!vp || !sheet) return;

  const rows = sheet.rows || [];
  if (rows.length === 0) {
    vp.innerHTML = `<div class="refv-state-box">This sheet is empty.</div>`;
    return;
  }

  // Ensure active match row is within rendered slice
  const activeMatch =
    refViewerState.matchIndex >= 0
      ? refViewerState.matches[refViewerState.matchIndex]
      : null;
  if (
    activeMatch &&
    activeMatch.sheetIdx === refViewerState.excelActiveSheet &&
    activeMatch.rowIdx + 10 > refViewerState.excelRenderLimit
  ) {
    refViewerState.excelRenderLimit = activeMatch.rowIdx + 60;
  }

  // Index hits on this sheet for O(1) lookup
  const hitCellSet = new Set();
  const hitRowSet = new Set();
  refViewerState.matches.forEach((m) => {
    if (m.sheetIdx === refViewerState.excelActiveSheet) {
      hitRowSet.add(m.rowIdx);
      hitCellSet.add(`${m.rowIdx}:${m.colIdx}`);
    }
  });

  const getExcelColLabel = (index) => {
    let n = index;
    let label = "";
    while (n >= 0) {
      label = String.fromCharCode((n % 26) + 65) + label;
      n = Math.floor(n / 26) - 1;
    }
    return label;
  };

  const isLikelyExcelHeaderRow = (row) => {
    if (!Array.isArray(row) || row.length === 0) return false;
    let nonEmpty = 0;
    let totalChars = 0;
    for (let i = 0; i < row.length; i++) {
      const text = String(row[i] ?? "").trim();
      if (!text) continue;
      nonEmpty++;
      totalChars += text.length;
      if (text.length > 40 || /[\r\n]/.test(text)) return false;
      if ((text.match(/,/g) || []).length >= 2) return false;
    }
    return nonEmpty > 0 && totalChars <= 140;
  };

  const maxCols = rows.reduce((m, r) => Math.max(m, r.length), 0);
  const headerRow = rows[0] || [];
  const useRow0AsHeader = isLikelyExcelHeaderRow(headerRow);
  const startRowIdx = useRow0AsHeader ? 1 : 0;
  const bodyRows = useRow0AsHeader ? rows.slice(1) : rows;
  const visibleCount = Math.min(
    bodyRows.length,
    refViewerState.excelRenderLimit
  );
  const q = refViewerState.findQuery.trim();
  const phon = refViewerState.usedPhoneticFallback;

  let headHtml = `<tr><th class="refv-rownum-col">#</th>`;
  for (let c = 0; c < maxCols; c++) {
    if (useRow0AsHeader) {
      const colLabel = String(headerRow[c] ?? "").trim() || getExcelColLabel(c);
      const isHit = hitCellSet.has(`0:${c}`);
      const isAct =
        activeMatch &&
        activeMatch.sheetIdx === refViewerState.excelActiveSheet &&
        activeMatch.rowIdx === 0 &&
        activeMatch.colIdx === c;
      const activeOcc = isAct ? activeMatch.occIdx ?? 0 : -1;
      headHtml += `<th${isAct ? ' id="refv-active-excel-cell"' : ""} class="${
        isAct ? "refv-cell-hit-active" : isHit ? "refv-cell-hit" : ""
      }">${
        isHit
          ? highlightCellTextHTML(colLabel, q, activeOcc, phon)
          : escapeHTML(colLabel)
      }</th>`;
    } else {
      headHtml += `<th>${getExcelColLabel(c)}</th>`;
    }
  }
  headHtml += `</tr>`;

  let bodyHtml = "";
  for (let i = 0; i < visibleCount; i++) {
    const rIdx = i + startRowIdx;
    const displayRowNum = useRow0AsHeader ? rIdx : rIdx + 1;
    const row = bodyRows[i] || [];
    const rowHit = hitRowSet.has(rIdx);
    bodyHtml += `<tr class="${rowHit ? "refv-row-hit" : ""}">`;
    bodyHtml += `<td class="refv-rownum-col">${displayRowNum}</td>`;
    for (let c = 0; c < maxCols; c++) {
      const val = row[c] ?? "";
      const cellKey = `${rIdx}:${c}`;
      const isHit = hitCellSet.has(cellKey);
      const isAct =
        activeMatch &&
        activeMatch.sheetIdx === refViewerState.excelActiveSheet &&
        activeMatch.rowIdx === rIdx &&
        activeMatch.colIdx === c;
      const activeOcc = isAct ? activeMatch.occIdx ?? 0 : -1;
      const cls = isAct ? "refv-cell-hit-active" : isHit ? "refv-cell-hit" : "";
      bodyHtml += `<td${
        isAct ? ' id="refv-active-excel-cell"' : ""
      } class="${cls}">${
        isHit ? highlightCellTextHTML(val, q, activeOcc, phon) : escapeHTML(val)
      }</td>`;
    }
    bodyHtml += `</tr>`;
  }

  const remaining = bodyRows.length - visibleCount;
  const moreHtml =
    remaining > 0
      ? `<div style="padding: 12px; text-align: center;">
             <button type="button" class="dm-btn dm-btn-secondary dm-btn-sm" onclick="expandRefViewerExcelRows()">
               Show More Rows (${remaining} remaining)
             </button>
           </div>`
      : "";

  const sameSheet =
    vp.dataset.sheetIdx === String(refViewerState.excelActiveSheet);
  const prevTop = sameSheet ? vp.scrollTop : 0;
  const prevLeft = sameSheet ? vp.scrollLeft : 0;

  vp.dataset.sheetIdx = String(refViewerState.excelActiveSheet);
  vp.innerHTML = `<table class="refv-excel-table" style="--refv-excel-scale: ${refViewerState.excelZoom};"><thead>${headHtml}</thead><tbody>${bodyHtml}</tbody></table>${moreHtml}`;
  if (sameSheet) {
    vp.scrollTop = prevTop;
    vp.scrollLeft = prevLeft;
  }
}

// --- 8. IMAGE & FALLBACK VIEWERS ---
function renderRefViewerImage(objectUrl) {
  const vp = document.getElementById("refv-viewport");
  if (!vp) return;
  refViewerState.imgZoom = 1;
  vp.innerHTML = `
    <div class="refv-img-stage">
      <img id="refv-img-el" class="refv-img-el" src="${escapeHTML(
        objectUrl
      )}" alt="${escapeHTML(refViewerState.name)}" />
    </div>`;
  syncRefViewerControlsVisibility();
  applyImageZoomUI();
}

function applyImageZoomUI(ratioOverride = null) {
  const img = document.getElementById("refv-img-el");
  const zoomLbl = document.getElementById("refv-zoom-label");
  const prevRatio =
    ratioOverride ||
    (img && img.complete && img.naturalWidth > 0
      ? captureRefViewportCenterRatio()
      : null);

  if (img) {
    if (refViewerState.imgZoom === 1) {
      img.style.width = "";
      img.style.maxWidth = "100%";
      img.style.maxHeight = "100%";
    } else {
      img.style.maxWidth = "none";
      img.style.maxHeight = "none";
      img.style.width = `${Math.round(refViewerState.imgZoom * 100)}%`;
    }
  }
  if (zoomLbl) {
    zoomLbl.textContent = `${Math.round(refViewerState.imgZoom * 100)}%`;
  }
  if (prevRatio) {
    restoreRefViewportCenterRatio(prevRatio);
  }
}

function renderRefViewerFallback() {
  const vp = document.getElementById("refv-viewport");
  if (!vp) return;
  syncRefViewerControlsVisibility();
  vp.innerHTML = `
    <div class="refv-state-box">
      <span>📎 Preview is not available for this file type.</span>
      <button type="button" class="dm-btn dm-btn-primary dm-btn-sm" onclick="downloadActiveRefFile()">
        ⬇️ Save File to Device
      </button>
    </div>`;
}

// --- 9. UNIFIED FIND & HIGHLIGHT ENGINE (WITH PHONETIC FALLBACK) ---
function handleRefViewerFindInput() {
  clearTimeout(refViewerState.findDebounce);
  refViewerState.findDebounce = setTimeout(() => {
    const val = document.getElementById("refv-find-input")?.value || "";
    runRefViewerFind(val);
  }, 180);
}

function searchPdfMatches(query, usePhonetic = false) {
  const qLower = query.toLowerCase();
  const qPhon = usePhonetic ? postalPhoneticKey(query) : "";
  if (usePhonetic && qPhon.length < 3) return [];

  const matches = [];
  for (let pIdx = 0; pIdx < refViewerState.pdfPagesMeta.length; pIdx++) {
    const pageMeta = refViewerState.pdfPagesMeta[pIdx];
    const items = pageMeta.items;
    const matchedItemIndices = new Set();

    // 1. Single-item matches
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      if (!usePhonetic) {
        if (it.strLower.includes(qLower)) {
          matchedItemIndices.add(i);
          matches.push({ pageNum: pageMeta.pageNum, boxes: [it] });
        }
      } else {
        const itemPhon = postalPhoneticKey(it.str);
        if (itemPhon && (itemPhon === qPhon || itemPhon.includes(qPhon))) {
          matchedItemIndices.add(i);
          matches.push({ pageNum: pageMeta.pageNum, boxes: [it] });
        }
      }
    }

    // 2. Adjacent-item pair match (handles PDF words split across two text runs)
    if (!usePhonetic && items.length > 1) {
      for (let i = 0; i < items.length - 1; i++) {
        if (matchedItemIndices.has(i) || matchedItemIndices.has(i + 1))
          continue;
        const a = items[i];
        const b = items[i + 1];
        if (Math.abs(a.topPct - b.topPct) > 2.2) continue;
        const joined = `${a.strLower} ${b.strLower}`.replace(/\s+/g, " ");
        const tight = `${a.strLower}${b.strLower}`;
        if (joined.includes(qLower) || tight.includes(qLower)) {
          matchedItemIndices.add(i);
          matchedItemIndices.add(i + 1);
          matches.push({ pageNum: pageMeta.pageNum, boxes: [a, b] });
        }
      }
    }
  }
  return matches;
}

function searchExcelMatches(query, usePhonetic = false) {
  const qLower = query.toLowerCase();
  const qPhon = usePhonetic ? postalPhoneticKey(query) : "";
  if (usePhonetic && qPhon.length < 3) return [];

  const MAX_MATCHES = 500;
  const matches = [];
  for (let sIdx = 0; sIdx < refViewerState.excelSheets.length; sIdx++) {
    const rows = refViewerState.excelSheets[sIdx].rows || [];
    for (let rIdx = 0; rIdx < rows.length; rIdx++) {
      const row = rows[rIdx] || [];
      for (let cIdx = 0; cIdx < row.length; cIdx++) {
        const rawVal = String(row[cIdx] ?? "");
        if (!rawVal.trim()) continue;
        if (!usePhonetic) {
          const valLower = rawVal.toLowerCase();
          let pos = valLower.indexOf(qLower);
          let occ = 0;
          while (pos !== -1) {
            matches.push({
              sheetIdx: sIdx,
              rowIdx: rIdx,
              colIdx: cIdx,
              occIdx: occ++,
            });
            if (matches.length >= MAX_MATCHES) return matches;
            pos = valLower.indexOf(qLower, pos + qLower.length);
          }
        } else {
          const valPhon = postalPhoneticKey(rawVal);
          if (valPhon && (valPhon === qPhon || valPhon.includes(qPhon))) {
            const segs = findPhoneticCellSegments(rawVal, qPhon);
            const segCount = Math.max(1, segs.length);
            for (let occ = 0; occ < segCount; occ++) {
              matches.push({
                sheetIdx: sIdx,
                rowIdx: rIdx,
                colIdx: cIdx,
                occIdx: occ,
              });
              if (matches.length >= MAX_MATCHES) return matches;
            }
          }
        }
      }
    }
  }
  return matches;
}

function runRefViewerFind(rawQuery, options = {}) {
  const query = String(rawQuery || "").trim();
  refViewerState.findQuery = query;
  refViewerState.usedPhoneticFallback = false;

  if (!refViewerState.pdfIsScanned) setRefViewerNotice("");

  if (!query) {
    refViewerState.matches = [];
    refViewerState.matchIndex = -1;
    setRefViewerFindCountUI();
    if (refViewerState.kind === "pdf") drawPdfHighlights();
    else if (refViewerState.kind === "excel" || refViewerState.kind === "csv") {
      renderActiveExcelSheet();
    }
    return;
  }

  let found =
    refViewerState.kind === "pdf"
      ? searchPdfMatches(query, false)
      : searchExcelMatches(query, false);

  // If uploaded spelling missed, try fallback DB spelling before phonetic
  if (found.length === 0 && options.fallbackTerm) {
    const fb = String(options.fallbackTerm).trim();
    if (fb) {
      const fbHits =
        refViewerState.kind === "pdf"
          ? searchPdfMatches(fb, false)
          : searchExcelMatches(fb, false);
      if (fbHits.length > 0) {
        refViewerState.findQuery = fb;
        const input = document.getElementById("refv-find-input");
        if (input) input.value = fb;
        found = fbHits;
      }
    }
  }

  // Phonetic fallback for Hindi/English transliteration differences
  if (found.length === 0 && query.length >= 3) {
    const phonHits =
      refViewerState.kind === "pdf"
        ? searchPdfMatches(query, true)
        : searchExcelMatches(query, true);
    if (phonHits.length > 0) {
      found = phonHits;
      refViewerState.usedPhoneticFallback = true;
      setRefViewerNotice(
        `🔤 Exact spelling "${query}" not found — showing ${
          found.length
        } phonetic ${found.length === 1 ? "match" : "matches"}.`
      );
    }
  }

  refViewerState.matches = found;
  refViewerState.matchIndex = found.length > 0 ? 0 : -1;
  setRefViewerFindCountUI();

  if (found.length === 0) {
    if (refViewerState.kind === "pdf") drawPdfHighlights();
    else if (refViewerState.kind === "excel" || refViewerState.kind === "csv") {
      renderActiveExcelSheet();
    }
    if (!options.silentIfZero) {
      showToast(`No matches found for "${query}"`, "info");
    }
    return;
  }

  scrollToActiveRefViewerMatch();
}

function refViewerJumpMatch(delta) {
  const total = refViewerState.matches.length;
  if (total === 0) return;
  refViewerState.matchIndex =
    (refViewerState.matchIndex + delta + total) % total;
  setRefViewerFindCountUI();
  scrollToActiveRefViewerMatch();
}

function scrollToActiveRefViewerMatch() {
  const match = refViewerState.matches[refViewerState.matchIndex];
  if (!match) return;

  if (refViewerState.kind === "pdf") {
    drawPdfHighlights();
    refViewerState.pdfCurrentPage = match.pageNum;
    updatePdfControlsUI();
    renderPdfSlotCanvas(match.pageNum);
    requestAnimationFrame(() => {
      const el = document.getElementById("refv-active-pdf-hl");
      if (el) {
        centerElementInRefViewport(el, true);
      } else {
        refViewerGoToPdfPage(match.pageNum);
      }
    });
  } else if (refViewerState.kind === "excel" || refViewerState.kind === "csv") {
    if (refViewerState.excelActiveSheet !== match.sheetIdx) {
      refViewerState.excelActiveSheet = match.sheetIdx;
      refViewerState.excelRenderLimit = Math.max(400, match.rowIdx + 60);
      renderExcelSheetTabs();
    }
    renderActiveExcelSheet();
    requestAnimationFrame(() => {
      const target = getActiveExcelScrollTarget();
      if (target) {
        centerElementInRefViewport(target, true);
      }
    });
  }
}

// --- 10. TWO-FINGER PINCH & CTRL+WHEEL ZOOM (HIGHLIGHT-LOCKED) ---
function previewPdfZoomDuringPinch(fallbackRatio) {
  const scale = getEffectivePdfScale();
  refViewerState.pdfSlots.forEach((slot, idx) => {
    const meta = refViewerState.pdfPagesMeta[idx];
    if (!meta) return;
    const wPx = `${Math.round(meta.width * scale)}px`;
    const hPx = `${Math.round(meta.height * scale)}px`;
    slot.wrapEl.style.width = wPx;
    slot.wrapEl.style.height = hPx;
    slot.canvasEl.style.width = wPx;
    slot.canvasEl.style.height = hPx;
  });

  const zoomLbl = document.getElementById("refv-zoom-label");
  if (zoomLbl) {
    zoomLbl.textContent = `${Math.round(refViewerState.pdfZoom * 100)}%`;
  }

  const activeHl = document.getElementById("refv-active-pdf-hl");
  if (activeHl) {
    centerElementInRefViewport(activeHl, false);
  } else if (fallbackRatio) {
    restoreRefViewportCenterRatio(fallbackRatio);
  }
}

function ensureRefViewerPinchGestures(vp) {
  if (!vp || vp.dataset.pinchBound === "1") return;
  vp.dataset.pinchBound = "1";

  let pinchActive = false;
  let startDist = 0;
  let startZoom = 1;
  let startRatio = null;
  let pinchRafId = null;
  let pendingZoom = null;
  let lastWheelZoomTs = 0;

  const getTouchDist = (t0, t1) =>
    Math.hypot(t0.clientX - t1.clientX, t0.clientY - t1.clientY);

  const canZoomKind = () => {
    const k = refViewerState.kind;
    if (k === "pdf") return refViewerState.pdfPagesMeta.length > 0;
    if (k === "excel" || k === "csv")
      return refViewerState.excelSheets.length > 0;
    if (k === "image") return Boolean(document.getElementById("refv-img-el"));
    return false;
  };

  vp.addEventListener(
    "touchstart",
    (e) => {
      if (e.touches.length !== 2 || !canZoomKind()) return;
      const d = getTouchDist(e.touches[0], e.touches[1]);
      if (d < 10) return;

      pinchActive = true;
      refViewerState.isZooming = true;
      startDist = d;

      const k = refViewerState.kind;
      if (k === "pdf") {
        startZoom = refViewerState.pdfZoom;
        startRatio = document.getElementById("refv-active-pdf-hl")
          ? null
          : captureRefViewportCenterRatio();
      } else if (k === "excel" || k === "csv") {
        startZoom = refViewerState.excelZoom;
        startRatio = getActiveExcelScrollTarget()
          ? null
          : captureRefViewportCenterRatio();
      } else if (k === "image") {
        startZoom = refViewerState.imgZoom;
        startRatio = captureRefViewportCenterRatio();
        document.getElementById("refv-img-el")?.classList.add("is-pinching");
      }
    },
    { passive: true }
  );

  vp.addEventListener(
    "touchmove",
    (e) => {
      if (!pinchActive || e.touches.length !== 2) return;
      e.preventDefault();
      e.stopPropagation();

      const d = getTouchDist(e.touches[0], e.touches[1]);
      if (d < 10 || startDist < 10) return;

      const k = refViewerState.kind;
      const minZ = k === "image" ? 0.5 : 0.6;
      const maxZ = k === "image" ? 3 : k === "pdf" ? 3.6 : 2.4;
      const rawZoom = startZoom * (d / startDist);
      pendingZoom = Math.max(
        minZ,
        Math.min(maxZ, Math.round(rawZoom * 100) / 100)
      );

      if (pinchRafId !== null) return;
      pinchRafId = requestAnimationFrame(() => {
        pinchRafId = null;
        if (!pinchActive || pendingZoom === null) return;

        const z = pendingZoom;
        if (k === "pdf") {
          refViewerState.pdfZoom = z;
          previewPdfZoomDuringPinch(startRatio);
        } else if (k === "excel" || k === "csv") {
          refViewerState.excelZoom = z;
          const table = vp.querySelector(".refv-excel-table");
          if (table) table.style.setProperty("--refv-excel-scale", String(z));
          const zoomLbl = document.getElementById("refv-zoom-label");
          if (zoomLbl) zoomLbl.textContent = `${Math.round(z * 100)}%`;
          const activeTarget = getActiveExcelScrollTarget();
          if (activeTarget) centerElementInRefViewport(activeTarget, false);
          else if (startRatio) restoreRefViewportCenterRatio(startRatio);
        } else if (k === "image") {
          refViewerState.imgZoom = z;
          applyImageZoomUI(startRatio);
        }
      });
    },
    { passive: false }
  );

  const finishPinch = (e) => {
    if (!pinchActive) return;
    if (e.touches && e.touches.length >= 2) return;

    pinchActive = false;
    if (pinchRafId !== null) {
      cancelAnimationFrame(pinchRafId);
      pinchRafId = null;
    }
    pendingZoom = null;

    const k = refViewerState.kind;
    if (k === "pdf") {
      applyPdfZoomToSlots();
    } else if (k === "excel" || k === "csv") {
      const activeTarget = getActiveExcelScrollTarget();
      if (activeTarget) centerElementInRefViewport(activeTarget, false);
      refViewerState.isZooming = false;
    } else if (k === "image") {
      document.getElementById("refv-img-el")?.classList.remove("is-pinching");
      refViewerState.isZooming = false;
    } else {
      refViewerState.isZooming = false;
    }
    startRatio = null;
  };

  vp.addEventListener("touchend", finishPinch, { passive: true });
  vp.addEventListener("touchcancel", finishPinch, { passive: true });

  // Desktop Ctrl + Wheel / Trackpad pinch-to-zoom
  vp.addEventListener(
    "wheel",
    (e) => {
      if (!e.ctrlKey || !canZoomKind()) return;
      e.preventDefault();
      e.stopPropagation();

      const now = performance.now();
      if (now - lastWheelZoomTs < 85) return;
      lastWheelZoomTs = now;

      refViewerAdjustZoom(e.deltaY < 0 ? 0.2 : -0.2);
    },
    { passive: false }
  );
}
