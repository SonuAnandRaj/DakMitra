// =========================================================
// 04-DATA-SYNC.JS — Data Fetching, Caching & Realtime Sync
// =========================================================

// --- DELIVERY OFFICES & SPARSE BRANCH STAFF CACHES (public.delivery_offices, public.branch_office_staff) ---
function normalizeOfficeKey(name) {
  return String(name || "")
    .replace(/\./g, "")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();
}

function rebuildDeliveryOfficesMaps() {
  deliveryOfficeByIdMap.clear();
  deliveryOfficeByKeyMap.clear();

  if (!Array.isArray(cachedDeliveryOffices)) return;
  for (let i = 0; i < cachedDeliveryOffices.length; i++) {
    const row = cachedDeliveryOffices[i];
    if (!row) continue;
    if (row.id !== undefined && row.id !== null) {
      deliveryOfficeByIdMap.set(Number(row.id), row);
    }
    const key = row.office_key || normalizeOfficeKey(row.office_name);
    if (key) deliveryOfficeByKeyMap.set(key, row);
  }
}

function getDeliveryOfficeById(officeId) {
  if (officeId === undefined || officeId === null || officeId === "")
    return null;
  return deliveryOfficeByIdMap.get(Number(officeId)) || null;
}

function getDeliveryOfficeByName(officeName) {
  const key = normalizeOfficeKey(officeName);
  return key ? deliveryOfficeByKeyMap.get(key) || null : null;
}

function resolveProfileOfficeNames(profileData, prevCached = null) {
  const officeId = profileData?.office_id
    ? Number(profileData.office_id)
    : null;
  const branchId = profileData?.branch_office_id
    ? Number(profileData.branch_office_id)
    : null;

  let officeName = null;
  if (officeId) {
    const direct = String(profileData?.office_name || "").trim();
    const fromMap = getDeliveryOfficeById(officeId)?.office_name || "";
    const fromPrev =
      prevCached && Number(prevCached.office_id) === officeId
        ? String(prevCached.office_name || "").trim()
        : "";
    officeName = direct || fromMap || fromPrev || null;
  }

  let branchOfficeName = null;
  if (branchId) {
    const direct = String(profileData?.branch_office_name || "").trim();
    const fromCache = Array.isArray(cachedPostOffices)
      ? cachedPostOffices.find((r) => Number(r.id) === branchId)?.Address || ""
      : "";
    const fromPrev =
      prevCached && Number(prevCached.branch_office_id) === branchId
        ? String(prevCached.branch_office_name || "").trim()
        : "";
    branchOfficeName = direct || fromCache || fromPrev || null;
  }

  return { office_name: officeName, branch_office_name: branchOfficeName };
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

const STAFF_DESIGNATION_ORDER = {
  "Post Master (PM)": 1,
  "Sub Post Master (SPM)": 2,
  "Branch Post Master (BPM)": 2,
  "Postal Assistant (PA)": 3,
  "Sorting Assistant (SA)": 3,
  "Assistant Branch Post Master (ABPM)": 3,
  "Post Man": 4,
  "Multi Tasking Staff (MTS)": 5,
};

function normalizeStaffPhoneDigits(phone) {
  const digits = String(phone || "").replace(/\D/g, "");
  return digits.length >= 10 ? digits.slice(-10) : digits;
}

function getCachedMembersListForStaff() {
  if (
    typeof membersDirectoryData !== "undefined" &&
    Array.isArray(membersDirectoryData) &&
    membersDirectoryData.length > 0
  ) {
    return membersDirectoryData;
  }
  try {
    const cached = JSON.parse(localStorage.getItem("dakmitra_members_cache"));
    if (Array.isArray(cached) && cached.length > 0) {
      if (typeof membersDirectoryData !== "undefined") {
        membersDirectoryData = cached;
      }
      return cached;
    }
  } catch (_) {}
  return [];
}

function getRegisteredStaffForOffice(officeId, branchOfficeId = null) {
  const members = getCachedMembersListForStaff();
  if (!members.length) return [];

  const hasBranch =
    branchOfficeId !== null &&
    branchOfficeId !== undefined &&
    branchOfficeId !== "";
  const targetBranchId = hasBranch ? Number(branchOfficeId) : null;
  const targetOfficeId =
    officeId !== null && officeId !== undefined && officeId !== ""
      ? Number(officeId)
      : null;

  const matched = members.filter((m) => {
    if (targetBranchId) {
      return Number(m.branch_office_id) === targetBranchId;
    }
    return (
      targetOfficeId !== null &&
      Number(m.office_id) === targetOfficeId &&
      !m.branch_office_id
    );
  });

  return matched.sort((a, b) => {
    const ra = STAFF_DESIGNATION_ORDER[a.designation] || 9;
    const rb = STAFF_DESIGNATION_ORDER[b.designation] || 9;
    if (ra !== rb) return ra - rb;
    return String(a.name || "").localeCompare(String(b.name || ""));
  });
}

function isManualStaffDuplicateOfRegistered(name, contact, registeredList) {
  if (!Array.isArray(registeredList) || registeredList.length === 0) {
    return false;
  }
  const cleanPhone = normalizeStaffPhoneDigits(contact);
  const cleanName = String(name || "")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();

  return registeredList.some((m) => {
    const mPhone = normalizeStaffPhoneDigits(m.mobile);
    if (cleanPhone && mPhone) {
      return cleanPhone === mPhone;
    }
    const mName = String(m.name || "")
      .trim()
      .replace(/\s+/g, " ")
      .toLowerCase();
    return Boolean(cleanName && mName && cleanName === mName);
  });
}

let _membersWarmPromise = null;
async function ensureMembersDirectoryWarmed(force = false) {
  const existing = getCachedMembersListForStaff();
  const hasOfficeCols =
    existing.length > 0 &&
    Object.prototype.hasOwnProperty.call(existing[0], "office_id");
  if (
    !force &&
    hasOfficeCols &&
    typeof membersDirectoryLoaded !== "undefined" &&
    membersDirectoryLoaded
  ) {
    return existing;
  }
  if (!navigator.onLine) return existing;

  if (!_membersWarmPromise || force) {
    _membersWarmPromise = (async () => {
      try {
        await ensureSupabaseReady();
        if (!supabaseClient) return existing;
        const { data, error } = await supabaseClient.rpc(
          "get_members_directory"
        );
        if (error || !Array.isArray(data)) return existing;
        if (typeof membersDirectoryData !== "undefined") {
          membersDirectoryData = data;
          membersDirectoryLoaded = true;
        }
        try {
          localStorage.setItem("dakmitra_members_cache", JSON.stringify(data));
        } catch (_) {}
        return data;
      } catch (_) {
        return existing;
      } finally {
        _membersWarmPromise = null;
      }
    })();
  }
  return _membersWarmPromise;
}

function getOfficeStaffCount(officeName) {
  const rec = getDeliveryOfficeByName(officeName);
  if (!rec) return 0;

  const registered = getRegisteredStaffForOffice(rec.id, null);
  const officeType =
    rec.office_type || (detectOfficeType(officeName) === "HO" ? "HO" : "SO");

  let count = registered.length;
  if (officeType === "HO") {
    if (
      (hasValidValue(rec.pm_name) || hasValidValue(rec.pm_contact)) &&
      !isManualStaffDuplicateOfRegistered(
        rec.pm_name,
        rec.pm_contact,
        registered
      )
    ) {
      count++;
    }
  } else if (officeType === "SO") {
    if (
      (hasValidValue(rec.spm_name) || hasValidValue(rec.spm_contact)) &&
      !isManualStaffDuplicateOfRegistered(
        rec.spm_name,
        rec.spm_contact,
        registered
      )
    ) {
      count++;
    }
  }
  parsePaList(rec).forEach((pa) => {
    if (!isManualStaffDuplicateOfRegistered(pa.name, pa.contact, registered)) {
      count++;
    }
  });
  parseMtsList(rec).forEach((mts) => {
    if (
      !isManualStaffDuplicateOfRegistered(mts.name, mts.contact, registered)
    ) {
      count++;
    }
  });
  return count;
}

function persistDeliveryOfficesCache() {
  try {
    const rawList =
      Array.isArray(supabaseDeliveryOfficesRaw) &&
      supabaseDeliveryOfficesRaw.length > 0
        ? supabaseDeliveryOfficesRaw
        : (cachedDeliveryOffices || []).filter((d) => d && !d._isBasePack);
    localStorage.setItem(DELIVERY_OFFICES_CACHE_KEY, JSON.stringify(rawList));
  } catch (e) {
    console.warn("Failed to persist delivery offices cache:", e);
  }
}

function loadDeliveryOfficesFromCache() {
  try {
    const raw = localStorage.getItem(DELIVERY_OFFICES_CACHE_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      supabaseDeliveryOfficesRaw = parsed.filter((d) => d && !d._isBasePack);
      cachedDeliveryOffices = supabaseDeliveryOfficesRaw.map((d) => ({ ...d }));
      rebuildDeliveryOfficesMaps();
      return true;
    }
  } catch (e) {
    console.warn("Delivery offices cache corrupted, will refetch.");
  }
  return false;
}

function rebuildBranchOfficeStaffMap() {
  branchOfficeStaffByPoIdMap.clear();
  if (!Array.isArray(cachedBranchOfficeStaff)) return;
  for (let i = 0; i < cachedBranchOfficeStaff.length; i++) {
    const row = cachedBranchOfficeStaff[i];
    if (
      row &&
      row.post_office_id !== undefined &&
      row.post_office_id !== null
    ) {
      branchOfficeStaffByPoIdMap.set(String(row.post_office_id), row);
    }
  }
}

function getBranchOfficeStaffByPoId(postOfficeId) {
  if (postOfficeId === undefined || postOfficeId === null) return null;
  return branchOfficeStaffByPoIdMap.get(String(postOfficeId)) || null;
}

function persistBranchOfficeStaffCache() {
  try {
    localStorage.setItem(
      BRANCH_OFFICE_STAFF_CACHE_KEY,
      JSON.stringify(cachedBranchOfficeStaff)
    );
  } catch (e) {
    console.warn("Failed to persist branch staff cache:", e);
  }
}

function loadBranchOfficeStaffFromCache() {
  try {
    const raw = localStorage.getItem(BRANCH_OFFICE_STAFF_CACHE_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      cachedBranchOfficeStaff = parsed;
      rebuildBranchOfficeStaffMap();
      return true;
    }
  } catch (e) {
    console.warn("Branch staff cache corrupted, will refetch.");
  }
  return false;
}

function rebuildDuplicateResolutionsMap() {
  duplicateResolutionByKeyMap.clear();
  if (!Array.isArray(cachedDuplicateResolutions)) return;
  for (let i = 0; i < cachedDuplicateResolutions.length; i++) {
    const row = cachedDuplicateResolutions[i];
    if (row && row.match_key) {
      duplicateResolutionByKeyMap.set(String(row.match_key).toLowerCase(), row);
    }
  }
}

function getDuplicateResolutionByKey(matchKey) {
  const key = String(matchKey || "")
    .trim()
    .toLowerCase();
  return key ? duplicateResolutionByKeyMap.get(key) || null : null;
}

function persistDuplicateResolutionsCache() {
  try {
    localStorage.setItem(
      DUPLICATE_RESOLUTIONS_CACHE_KEY,
      JSON.stringify(cachedDuplicateResolutions)
    );
  } catch (e) {
    console.warn("Failed to persist duplicate resolutions cache:", e);
  }
}

function loadDuplicateResolutionsFromCache() {
  try {
    const raw = localStorage.getItem(DUPLICATE_RESOLUTIONS_CACHE_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      cachedDuplicateResolutions = parsed;
      rebuildDuplicateResolutionsMap();
      return true;
    }
  } catch (e) {
    console.warn("Duplicate resolutions cache corrupted, will refetch.");
  }
  return false;
}

function upsertLocalDuplicateResolution(row, notify = true) {
  if (!row || !row.match_key) return;
  const key = String(row.match_key).toLowerCase();
  const idx = cachedDuplicateResolutions.findIndex(
    (r) => String(r.match_key || "").toLowerCase() === key
  );
  if (idx > -1) {
    if (isRowDataUnchanged(cachedDuplicateResolutions[idx], row)) return;
    cachedDuplicateResolutions[idx] = {
      ...cachedDuplicateResolutions[idx],
      ...row,
    };
  } else {
    cachedDuplicateResolutions.push(row);
  }
  rebuildDuplicateResolutionsMap();
  persistDuplicateResolutionsCache();
  if (notify && typeof onDuplicateResolutionsUpdated === "function") {
    onDuplicateResolutionsUpdated();
  }
}

function removeLocalDuplicateResolution(matchKey, notify = true) {
  const key = String(matchKey || "")
    .trim()
    .toLowerCase();
  if (!key) return;
  const beforeLen = cachedDuplicateResolutions.length;
  cachedDuplicateResolutions = cachedDuplicateResolutions.filter(
    (r) => String(r.match_key || "").toLowerCase() !== key
  );
  if (cachedDuplicateResolutions.length === beforeLen) return;
  rebuildDuplicateResolutionsMap();
  persistDuplicateResolutionsCache();
  if (notify && typeof onDuplicateResolutionsUpdated === "function") {
    onDuplicateResolutionsUpdated();
  }
}

const EMPTY_POST_OFFICE_REFS = Object.freeze([]);
let preparedRefEntries = [];
let postOfficeRefIdSet = null;
let postOfficeRefsMapComplete = false;
let _refIndexWarmSeq = 0;

function resetPostOfficeRefIndexMemory() {
  _refIndexWarmSeq++;
  cachedRefIndex = { batches: [], links: [] };
  preparedRefEntries = [];
  postOfficeRefIdSet = null;
  postOfficeRefsByPoIdMap.clear();
  postOfficeRefsMapComplete = false;
}

function binarySearchSortedNumArray(arr, targetNum) {
  let lo = 0;
  let hi = arr.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >>> 1;
    const val = arr[mid];
    if (val === targetNum) return true;
    if (val < targetNum) lo = mid + 1;
    else hi = mid - 1;
  }
  return false;
}

// Fast Frame-0 setup: pre-sorts only the ~20-60 batch headers (Excel first -> newest first)
function rebuildPostOfficeRefsMap() {
  _refIndexWarmSeq++;
  postOfficeRefsByPoIdMap.clear();
  preparedRefEntries = [];
  postOfficeRefIdSet = null;

  const batches = Array.isArray(cachedRefIndex?.batches)
    ? cachedRefIndex.batches
    : [];
  const links = Array.isArray(cachedRefIndex?.links)
    ? cachedRefIndex.links
    : [];
  if (batches.length === 0 || links.length === 0) {
    postOfficeRefsMapComplete = true;
    return;
  }

  const batchById = new Map();
  for (let i = 0; i < batches.length; i++) {
    const b = batches[i];
    if (!b || !b.id || !b.path) continue;
    const typeMeta =
      typeof getBatchReferenceTypeMeta === "function"
        ? getBatchReferenceTypeMeta(b.mime || "", b.name || "")
        : { kind: "file", icon: "📎", badge: "FILE" };
    batchById.set(String(b.id), {
      batchId: String(b.id),
      path: String(b.path),
      name: String(b.name || "Reference File"),
      mime: String(b.mime || ""),
      size: b.size ?? null,
      description: String(b.desc || ""),
      createdAt: b.created_at || "",
      createdTs: parseTimestampMs(b.created_at),
      kind: typeMeta.kind,
      icon: typeMeta.icon,
      badge: typeMeta.badge,
      isExcel: typeMeta.kind === "excel",
      uploadedAddress: "",
    });
  }

  for (let i = 0; i < links.length; i++) {
    const link = links[i];
    const batch = batchById.get(String(link?.b || ""));
    if (!batch || !Array.isArray(link.ids) || link.ids.length === 0) continue;
    preparedRefEntries.push({
      batch,
      ids: link.ids,
      alts: link.alts && typeof link.alts === "object" ? link.alts : null,
    });
  }

  // Sort once at batch level: Excel first -> most recent first
  preparedRefEntries.sort(
    (a, b) =>
      Number(b.batch.isExcel) - Number(a.batch.isExcel) ||
      (b.batch.createdTs || 0) - (a.batch.createdTs || 0) ||
      String(b.batch.batchId).localeCompare(String(a.batch.batchId))
  );

  postOfficeRefsMapComplete = preparedRefEntries.length === 0;
}

// Non-blocking idle warmer: builds full O(1) map in 5ms slices after boot paint
function warmPostOfficeRefsMapInBackground() {
  if (postOfficeRefsMapComplete || preparedRefEntries.length === 0) return;

  const seq = ++_refIndexWarmSeq;
  const entries = preparedRefEntries;
  const nextMap = new Map();
  let entryIdx = 0;
  let idIdx = 0;

  const schedule = window.requestIdleCallback
    ? (fn) => window.requestIdleCallback(fn)
    : (fn) => setTimeout(() => fn({ timeRemaining: () => 6 }), 40);

  function step(deadline) {
    if (seq !== _refIndexWarmSeq || entries !== preparedRefEntries) return;
    const startMs = performance.now();
    let processed = 0;

    while (entryIdx < entries.length) {
      const entry = entries[entryIdx];
      const ids = entry.ids;
      const alts = entry.alts;
      const batch = entry.batch;

      while (idIdx < ids.length) {
        const poIdStr = String(ids[idIdx++]);
        const altAddr = alts && alts[poIdStr] ? String(alts[poIdStr]) : "";
        const arr = nextMap.get(poIdStr);
        if (!arr) {
          nextMap.set(poIdStr, [
            altAddr ? { ...batch, uploadedAddress: altAddr } : batch,
          ]);
        } else {
          let dupIdx = -1;
          for (let k = 0; k < arr.length; k++) {
            if (arr[k].path === batch.path) {
              dupIdx = k;
              break;
            }
          }
          if (dupIdx === -1) {
            arr.push(altAddr ? { ...batch, uploadedAddress: altAddr } : batch);
          } else if (altAddr && !arr[dupIdx].uploadedAddress) {
            arr[dupIdx] = { ...arr[dupIdx], uploadedAddress: altAddr };
          }
        }

        processed++;
        if (
          processed >= 250 ||
          (deadline &&
            typeof deadline.timeRemaining === "function" &&
            deadline.timeRemaining() <= 6) ||
          performance.now() - startMs >= 5
        ) {
          schedule(step);
          return;
        }
      }

      entryIdx++;
      idIdx = 0;
    }

    if (seq !== _refIndexWarmSeq || entries !== preparedRefEntries) return;
    postOfficeRefsByPoIdMap = nextMap;
    postOfficeRefsMapComplete = true;
  }

  schedule(step);
}

function getPostOfficeRefs(postOfficeId) {
  if (
    postOfficeId === undefined ||
    postOfficeId === null ||
    postOfficeId === ""
  ) {
    return EMPTY_POST_OFFICE_REFS;
  }

  const poIdStr = String(postOfficeId);
  const cached = postOfficeRefsByPoIdMap.get(poIdStr);
  if (cached !== undefined) return cached;
  if (postOfficeRefsMapComplete || preparedRefEntries.length === 0) {
    return EMPTY_POST_OFFICE_REFS;
  }

  const poIdNum = Number(postOfficeId);
  if (!Number.isFinite(poIdNum)) return EMPTY_POST_OFFICE_REFS;

  let found = null;
  for (let i = 0; i < preparedRefEntries.length; i++) {
    const entry = preparedRefEntries[i];
    if (!binarySearchSortedNumArray(entry.ids, poIdNum)) continue;

    const batch = entry.batch;
    const altAddr =
      entry.alts && entry.alts[poIdStr] ? String(entry.alts[poIdStr]) : "";

    if (!found) {
      found = [altAddr ? { ...batch, uploadedAddress: altAddr } : batch];
    } else {
      let dupIdx = -1;
      for (let k = 0; k < found.length; k++) {
        if (found[k].path === batch.path) {
          dupIdx = k;
          break;
        }
      }
      if (dupIdx === -1) {
        found.push(altAddr ? { ...batch, uploadedAddress: altAddr } : batch);
      } else if (altAddr && !found[dupIdx].uploadedAddress) {
        found[dupIdx] = { ...found[dupIdx], uploadedAddress: altAddr };
      }
    }
  }

  const result = found || EMPTY_POST_OFFICE_REFS;
  postOfficeRefsByPoIdMap.set(poIdStr, result);
  return result;
}

function ensurePostOfficeRefIdSet() {
  if (postOfficeRefIdSet !== null) return postOfficeRefIdSet;
  const set = new Set();
  for (let i = 0; i < preparedRefEntries.length; i++) {
    const ids = preparedRefEntries[i].ids;
    for (let j = 0; j < ids.length; j++) {
      set.add(ids[j]);
    }
  }
  postOfficeRefIdSet = set;
  return set;
}

function hasPostOfficeRef(postOfficeId) {
  if (
    postOfficeId === undefined ||
    postOfficeId === null ||
    postOfficeId === ""
  ) {
    return false;
  }
  if (preparedRefEntries.length === 0) return false;
  const poIdNum = Number(postOfficeId);
  if (!Number.isFinite(poIdNum)) return false;
  return ensurePostOfficeRefIdSet().has(poIdNum);
}

function persistPostOfficeRefIndexCache() {
  try {
    localStorage.setItem(
      POST_OFFICE_REF_INDEX_CACHE_KEY,
      JSON.stringify(cachedRefIndex)
    );
  } catch (e) {
    console.warn("Failed to persist reference index cache:", e);
  }
}

function loadPostOfficeRefIndexFromCache() {
  try {
    const raw = localStorage.getItem(POST_OFFICE_REF_INDEX_CACHE_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw);
    if (
      parsed &&
      typeof parsed === "object" &&
      Array.isArray(parsed.batches) &&
      Array.isArray(parsed.links)
    ) {
      cachedRefIndex = parsed;
      rebuildPostOfficeRefsMap();
      return true;
    }
  } catch (e) {
    console.warn("Reference index cache corrupted, will refetch.");
  }
  return false;
}

function rebuildOfficeMnemonicsMap() {
  officeMnemonicByOfficeIdMap.clear();
  if (!Array.isArray(cachedOfficeMnemonics)) return;
  for (let i = 0; i < cachedOfficeMnemonics.length; i++) {
    const row = cachedOfficeMnemonics[i];
    if (row && row.office_id !== undefined && row.office_id !== null) {
      officeMnemonicByOfficeIdMap.set(Number(row.office_id), row);
    }
  }
}

function getOfficeMnemonicByOfficeId(officeId) {
  if (officeId === undefined || officeId === null || officeId === "") {
    return null;
  }
  return officeMnemonicByOfficeIdMap.get(Number(officeId)) || null;
}

function getOfficeMnemonicByName(officeName) {
  const off = getDeliveryOfficeByName(officeName);
  return off ? getOfficeMnemonicByOfficeId(off.id) : null;
}

function getOfficeMnemonicForRecord(row) {
  if (!row) return null;
  const offId =
    row.office_id !== undefined &&
    row.office_id !== null &&
    row.office_id !== ""
      ? Number(row.office_id)
      : getDeliveryOfficeByName(row.Office)?.id ?? null;
  if (!offId) return null;
  const pack = getOfficeMnemonicByOfficeId(offId);
  if (!pack) return null;
  const hook =
    pack.item_hooks && typeof pack.item_hooks === "object"
      ? pack.item_hooks[String(row.id)] || null
      : null;
  return { pack, hook };
}

function persistOfficeMnemonicsCache() {
  try {
    localStorage.setItem(
      OFFICE_MNEMONICS_CACHE_KEY,
      JSON.stringify(cachedOfficeMnemonics)
    );
  } catch (e) {
    console.warn("Failed to persist office mnemonics cache:", e);
  }
}

function loadOfficeMnemonicsFromCache() {
  try {
    const raw = localStorage.getItem(OFFICE_MNEMONICS_CACHE_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      cachedOfficeMnemonics = parsed;
      rebuildOfficeMnemonicsMap();
      return true;
    }
  } catch (e) {
    console.warn("Office mnemonics cache corrupted, will refetch.");
  }
  return false;
}

function upsertLocalOfficeMnemonic(row) {
  if (!row || row.office_id === undefined || row.office_id === null) return;
  const targetId = Number(row.office_id);
  const idx = cachedOfficeMnemonics.findIndex(
    (r) => Number(r.office_id) === targetId
  );
  if (idx > -1) {
    cachedOfficeMnemonics[idx] = { ...cachedOfficeMnemonics[idx], ...row };
  } else {
    cachedOfficeMnemonics.push(row);
  }
  rebuildOfficeMnemonicsMap();
  persistOfficeMnemonicsCache();
  if (typeof onOfficeMnemonicsUpdated === "function") {
    onOfficeMnemonicsUpdated();
  }
}

function removeLocalOfficeMnemonic(officeId) {
  if (officeId === undefined || officeId === null) return;
  const targetId = Number(officeId);
  const beforeLen = cachedOfficeMnemonics.length;
  cachedOfficeMnemonics = cachedOfficeMnemonics.filter(
    (r) => Number(r.office_id) !== targetId
  );
  if (cachedOfficeMnemonics.length === beforeLen) return;
  rebuildOfficeMnemonicsMap();
  persistOfficeMnemonicsCache();
  if (typeof onOfficeMnemonicsUpdated === "function") {
    onOfficeMnemonicsUpdated();
  }
}

function loadOfficeStaffFromCache() {
  const loadedOffices = loadDeliveryOfficesFromCache();
  loadBranchOfficeStaffFromCache();
  loadDuplicateResolutionsFromCache();
  loadPostOfficeRefIndexFromCache();
  loadOfficeMnemonicsFromCache();
  hydratePostOfficeDetailsFromCache();
  return loadedOffices;
}

// --- COMPACT BOOT SNAPSHOT & ON-DEMAND FULL DB HYDRATION ---
let _offlineDbHydrated = false;
let _bootSnapshotSaveTimer = null;

function resetOfflineDbHydratedFlag() {
  _offlineDbHydrated = false;
  clearTimeout(_bootSnapshotSaveTimer);
  _bootSnapshotSaveTimer = null;
}

function readBootSnapshotFromCache() {
  try {
    const raw = localStorage.getItem(BOOT_SNAPSHOT_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      parsed &&
      parsed.v === 1 &&
      Array.isArray(parsed.top) &&
      parsed.top.length > 0 &&
      Number(parsed.total) > 0
    ) {
      return parsed;
    }
  } catch (_) {}
  return null;
}

function ensureOfflineDbHydrated() {
  if (_offlineDbHydrated && cachedPostOffices.length > 0) return true;

  if (cachedDeliveryOffices.length === 0) {
    loadDeliveryOfficesFromCache();
  }
  if (preparedRefEntries.length === 0 && !postOfficeRefsMapComplete) {
    loadPostOfficeRefIndexFromCache();
  }
  hydratePostOfficeDetailsFromCache();

  if (cachedPostOffices.length === 0) {
    const cachedDataString = localStorage.getItem("dakmitra_offline_db");
    if (cachedDataString) {
      try {
        const parsed = JSON.parse(cachedDataString);
        if (Array.isArray(parsed)) {
          supabasePostOfficesRaw = parsed.filter((r) => r && !r._isBasePack);
          if (loadedDistrictPacksMap.size > 0) {
            rebuildMergedCocoonData();
          } else {
            cachedPostOffices = supabasePostOfficesRaw.map((r) =>
              hydratePostOfficeRow({ ...r })
            );
          }
        }
      } catch (e) {
        supabasePostOfficesRaw = [];
        cachedPostOffices = [];
      }
    }
  }

  _offlineDbHydrated = cachedPostOffices.length > 0;
  return _offlineDbHydrated;
}

function saveBootSnapshot() {
  if (!Array.isArray(cachedPostOffices) || cachedPostOffices.length === 0)
    return;

  try {
    const limit =
      typeof SEARCH_INITIAL_LIMIT === "number" ? SEARCH_INITIAL_LIMIT : 18;
    const sorted = getDefaultSortedResults(true);
    const topSlice = sorted.slice(0, limit);

    const topRows = topSlice.map((entry) => {
      const row = entry.item;
      const refs =
        typeof getPostOfficeRefs === "function"
          ? getPostOfficeRefs(row.id)
          : [];
      const customMap =
        typeof hasCustomPoMapLink === "function" && hasCustomPoMapLink(row.id);
      return {
        id: row.id,
        Address: row.Address,
        Office: row.Office,
        Pin: row.Pin ?? "",
        office_id: row.office_id,
        priority: row.priority,
        ...(refs.length > 0
          ? { _rc: refs.length, _rn: refs[0]?.name || "" }
          : {}),
        ...(customMap ? { _cm: 1 } : {}),
      };
    });

    const officeSet = new Set();
    for (let i = 0; i < cachedPostOffices.length; i++) {
      const k = cachedPostOffices[i].office_id ?? cachedPostOffices[i].Office;
      if (k) officeSet.add(k);
    }

    const counts =
      typeof computeUniversalFilterCounts === "function"
        ? computeUniversalFilterCounts(cachedPostOffices, false)
        : null;

    localStorage.setItem(
      BOOT_SNAPSHOT_CACHE_KEY,
      JSON.stringify({
        v: 1,
        total: cachedPostOffices.length,
        offices: officeSet.size,
        counts,
        top: topRows,
      })
    );
  } catch (_) {}
}

function scheduleBootSnapshotSave(delayMs = 350) {
  clearTimeout(_bootSnapshotSaveTimer);
  _bootSnapshotSaveTimer = setTimeout(() => {
    _bootSnapshotSaveTimer = null;
    const run = window.requestIdleCallback || ((cb) => setTimeout(cb, 0));
    run(() => saveBootSnapshot());
  }, delayMs);
}

// Slim serialization (IndexedDB/localStorage) & O(1) in-memory hydration (Office + Pin + District)
function serializePostOfficeRow(row) {
  return {
    id: row.id,
    Address: row.Address,
    office_id: row.office_id,
    priority: row.priority,
    inserted_at: row.inserted_at ?? null,
    address_updated_at: row.address_updated_at ?? null,
    ...(row.district_code !== undefined && row.district_code !== null
      ? { district_code: Number(row.district_code) }
      : {}),
    ...(row.base_village_code !== undefined && row.base_village_code !== null
      ? { base_village_code: Number(row.base_village_code) }
      : {}),
  };
}

function hydratePostOfficeRow(row) {
  if (!row || typeof row !== "object") return row;
  let officeRec = getDeliveryOfficeById(row.office_id);
  if (!officeRec && row.Office) {
    officeRec = getDeliveryOfficeByName(row.Office);
    if (officeRec) row.office_id = officeRec.id;
  }
  if (officeRec) {
    row.office_id = officeRec.id;
    row.Office = officeRec.office_name;
    row.Pin = officeRec.pin;
    if (
      (row.district_code === undefined || row.district_code === null) &&
      officeRec.district_code
    ) {
      row.district_code = Number(officeRec.district_code);
    }
    if (!row.division_name && officeRec.division_name) {
      row.division_name = officeRec.division_name;
    }
  } else {
    if (row.Office === undefined) row.Office = "";
    if (row.Pin === undefined) row.Pin = null;
  }
  return row;
}

function hydrateAllCachedPostOffices() {
  if (!Array.isArray(cachedPostOffices)) return;
  for (let i = 0; i < cachedPostOffices.length; i++) {
    hydratePostOfficeRow(cachedPostOffices[i]);
  }
}

const SYNC_META_CACHE_KEY = "dakmitra_sync_meta";
const POST_OFFICE_SELECT_COLUMNS =
  "id, Address, office_id, priority, district_code, base_village_code, inserted_at, address_updated_at, row_updated_at";
const POST_OFFICE_DELTA_SELECT_COLUMNS =
  "id, Address, office_id, priority, district_code, base_village_code, is_deleted, inserted_at, address_updated_at, row_updated_at";
const POST_OFFICE_DELTA_OVERLAP_MS = 30 * 1000;
const DELIVERY_OFFICES_SELECT_COLUMNS =
  "id, office_name, office_key, office_type, pin, is_home_hub, district_code, sorting_hub_id, division_name, lat, lng, pm_name, pm_contact, spm_name, spm_contact, pa_list, mts_list";
const BRANCH_OFFICE_STAFF_SELECT_COLUMNS =
  "post_office_id, office_type, bpm_name, bpm_contact, abpm_name, abpm_contact, spm_name, spm_contact, pm_name, pm_contact, pa_list, mts_list";
const DUPLICATE_RESOLUTIONS_SELECT_COLUMNS =
  "match_key, match_type, status, resolved_office_ids, note, reviewed_by, reviewed_at";
const OFFICE_MNEMONICS_SELECT_COLUMNS =
  "office_id, mascot_hi, mascot_rom, border_trap_hi, border_trap_rom, stories, item_hooks, updated_at";

let lastServerSyncCheckAt = 0;
let _syncInFlightPromise = null;

function getLocalSyncMeta() {
  try {
    const parsed = JSON.parse(localStorage.getItem(SYNC_META_CACHE_KEY));
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch (_) {
    return {};
  }
}

function saveLocalSyncMeta(meta) {
  try {
    localStorage.setItem(SYNC_META_CACHE_KEY, JSON.stringify(meta));
  } catch (_) {}
}

let _prefetchedSyncMeta = null;
let _prefetchedSyncMetaAt = 0;
let _bootStateInFlight = null;

function seedPrefetchedServerSyncMeta(rawMap) {
  if (!rawMap || typeof rawMap !== "object") return;
  const map = {};
  Object.keys(rawMap).forEach((k) => {
    const num = Number(rawMap[k]);
    if (Number.isFinite(num)) map[k] = num;
  });
  if (Object.keys(map).length > 0) {
    _prefetchedSyncMeta = map;
    _prefetchedSyncMetaAt = Date.now();
  }
}

// --- MY OFFICE IN-APP NOTIFICATIONS (BADGES & DEBOUNCED REALTIME TOASTS) ---
const OFFICE_ACTIVITY_SEEN_PREFIX = "dakmitra_oa_seen_at_";
const officeAdminNotifState = {
  pendingCount: 0,
  unreadChangesCount: 0,
  votedRequestIds: new Set(),
  toastTimer: null,
  queuedRequests: [],
  queuedChanges: [],
};

function getOfficeActivitySeenKey(uid = null) {
  return `${OFFICE_ACTIVITY_SEEN_PREFIX}${uid || currentUserId || "guest"}`;
}

function getOfficeActivitySeenAt() {
  if (!currentUserId) return null;
  const key = getOfficeActivitySeenKey(currentUserId);
  let val = localStorage.getItem(key);
  if (!val) {
    // Initialize to now on first run so historical records don't flood the unread badge
    val = new Date().toISOString();
    try {
      localStorage.setItem(key, val);
    } catch (_) {}
  }
  return val;
}

function setOfficeActivitySeenAt(isoStr = null) {
  if (!currentUserId) return;
  const nextIso = isoStr || new Date().toISOString();
  try {
    localStorage.setItem(getOfficeActivitySeenKey(currentUserId), nextIso);
  } catch (_) {}
  officeAdminNotifState.unreadChangesCount = 0;
  updateOfficeAdminNotifBadges();
}

function updateOfficeAdminNotifBadges() {
  const trackedOfficeId =
    typeof getTrackedOfficeId === "function" ? getTrackedOfficeId() : null;
  const isOfficeNotifActive =
    !isCurrentUserSuperadmin && Boolean(trackedOfficeId);
  const pending = isOfficeNotifActive
    ? Math.max(0, Number(officeAdminNotifState.pendingCount || 0))
    : 0;
  const unread = isOfficeNotifActive
    ? Math.max(0, Number(officeAdminNotifState.unreadChangesCount || 0))
    : 0;
  const total = pending + unread;

  const bellBtn = document.getElementById("top-office-alerts-btn");
  const bellBadge = document.getElementById("top-office-alerts-badge");
  const sideApprBadge = document.getElementById("sidebar-approvals-badge");
  const botApprBadge = document.getElementById("bottom-approvals-badge");

  if (bellBtn) {
    bellBtn.classList.toggle("hidden", !isOfficeNotifActive);
    bellBtn.classList.toggle("has-unread", total > 0);
  }
  if (bellBadge) {
    bellBadge.textContent = total > 99 ? "99+" : String(total);
    bellBadge.classList.toggle("hidden", !isOfficeNotifActive || total === 0);
  }
  if (sideApprBadge) {
    sideApprBadge.textContent = pending > 99 ? "99+" : String(pending);
    sideApprBadge.classList.toggle(
      "hidden",
      !isOfficeNotifActive || pending === 0
    );
  }
  if (botApprBadge) {
    botApprBadge.textContent = pending > 99 ? "99+" : String(pending);
    botApprBadge.classList.toggle(
      "hidden",
      !isOfficeNotifActive || pending === 0
    );
  }
  window.fitAppBarTitle?.();
}

function applyOfficeAdminBootCounts(bootState) {
  if (!bootState || typeof bootState !== "object") return;
  const trackedOfficeId =
    typeof getTrackedOfficeId === "function" ? getTrackedOfficeId() : null;
  if (!isCurrentUserSuperadmin && trackedOfficeId) {
    officeAdminNotifState.pendingCount = Math.max(
      0,
      Number(bootState.office_pending_count || 0)
    );
    officeAdminNotifState.unreadChangesCount = Math.max(
      0,
      Number(bootState.office_unread_changes_count || 0)
    );
  } else {
    officeAdminNotifState.pendingCount = 0;
    officeAdminNotifState.unreadChangesCount = 0;
  }
  updateOfficeAdminNotifBadges();
}

function resetOfficeAdminNotifState() {
  clearTimeout(officeAdminNotifState.toastTimer);
  officeAdminNotifState.toastTimer = null;
  officeAdminNotifState.pendingCount = 0;
  officeAdminNotifState.unreadChangesCount = 0;
  officeAdminNotifState.votedRequestIds.clear();
  officeAdminNotifState.queuedRequests = [];
  officeAdminNotifState.queuedChanges = [];
  updateOfficeAdminNotifBadges();
}

function refreshOfficeNotifStateAfterOfficeChange() {
  if (typeof officeActivityModalState !== "undefined") {
    officeActivityModalState.loaded = false;
    officeActivityModalState.pending = [];
    officeActivityModalState.changes = [];
  }
  officeAdminNotifState.pendingCount = 0;
  officeAdminNotifState.unreadChangesCount = 0;
  officeAdminNotifState.votedRequestIds.clear();
  updateOfficeAdminNotifBadges();

  if (typeof updateSearchUniversalFilterUI === "function") {
    updateSearchUniversalFilterUI();
  }
  if (typeof syncDirectoryMyOfficeChipUI === "function") {
    syncDirectoryMyOfficeChipUI();
  }
  if (typeof syncApprovalsFilterUI === "function") {
    syncApprovalsFilterUI();
  }

  const trackedId =
    typeof getTrackedOfficeId === "function" ? getTrackedOfficeId() : null;
  if (
    navigator.onLine &&
    supabaseClient &&
    !isCurrentUserSuperadmin &&
    trackedId
  ) {
    fetchBootState().then((bootState) => {
      if (bootState) applyOfficeAdminBootCounts(bootState);
    });
  }
}

function flushOfficeAdminToastQueue() {
  officeAdminNotifState.toastTimer = null;
  const reqs = officeAdminNotifState.queuedRequests.splice(0);
  const chgs = officeAdminNotifState.queuedChanges.splice(0);
  if (reqs.length === 0 && chgs.length === 0) return;

  const offName =
    (typeof getTrackedOfficeName === "function" && getTrackedOfficeName()) ||
    "your office";

  if (reqs.length > 0 && chgs.length === 0) {
    if (reqs.length === 1) {
      const r = reqs[0];
      showToast(
        `📝 ${r.verb} request for ${offName}: "${r.addr}" — tap Approvals`,
        "info"
      );
    } else {
      showToast(
        `📝 ${reqs.length} new approval requests for ${offName}`,
        "info"
      );
    }
    return;
  }

  if (chgs.length > 0 && reqs.length === 0) {
    if (chgs.length === 1) {
      const c = chgs[0];
      showToast(`🏢 ${offName}: "${c.addr}" ${c.verb}`, "info");
    } else {
      showToast(`🏢 ${chgs.length} address updates in ${offName}`, "info");
    }
    return;
  }

  showToast(
    `🏢 ${offName}: ${reqs.length} pending & ${chgs.length} live updates`,
    "info"
  );
}

function scheduleOfficeAdminToastFlush() {
  clearTimeout(officeAdminNotifState.toastTimer);
  officeAdminNotifState.toastTimer = setTimeout(
    flushOfficeAdminToastQueue,
    650
  );
}

function notifyOfficeAdminRealtimePostOffice(eventType, payload) {
  const myOffId =
    typeof getTrackedOfficeId === "function" ? getTrackedOfficeId() : null;
  if (isCurrentUserSuperadmin || !myOffId) return;
  const n = payload?.new || null;
  const o = payload?.old || null;

  const newOffId =
    n?.office_id !== undefined && n?.office_id !== null
      ? Number(n.office_id)
      : null;
  const oldOffId =
    o?.office_id !== undefined && o?.office_id !== null
      ? Number(o.office_id)
      : null;

  if (newOffId !== myOffId && oldOffId !== myOffId) return;

  const actorId = n?.last_modified_by || n?.user_id || o?.last_modified_by;
  if (actorId && currentUserId && String(actorId) === String(currentUserId)) {
    return;
  }

  let verb = "updated";
  if (eventType === "INSERT") {
    verb = "added";
  } else if (eventType === "DELETE" || (!o?.is_deleted && n?.is_deleted)) {
    verb = "deleted";
  } else if (o?.is_deleted && !n?.is_deleted) {
    verb = "restored";
  } else if (oldOffId === myOffId && newOffId !== myOffId) {
    verb = "moved out";
  } else if (oldOffId !== myOffId && newOffId === myOffId) {
    verb = "moved in";
  } else if (Number(o?.priority) === -1 && Number(n?.priority) >= 0) {
    verb = "verified";
  }

  const addr = String(n?.Address || o?.Address || "Address").trim();
  const modalOpen = Boolean(
    document
      .getElementById("office-activity-modal-overlay")
      ?.classList.contains("show")
  );
  if (modalOpen) {
    setOfficeActivitySeenAt();
    if (typeof loadOfficeActivityModal === "function") {
      loadOfficeActivityModal(true);
    }
  } else {
    officeAdminNotifState.unreadChangesCount += 1;
    updateOfficeAdminNotifBadges();
  }

  officeAdminNotifState.queuedChanges.push({ addr, verb });
  scheduleOfficeAdminToastFlush();
}

function notifyOfficeAdminRealtimeEditRequest(payload) {
  const myOffId =
    typeof getTrackedOfficeId === "function" ? getTrackedOfficeId() : null;
  if (isCurrentUserSuperadmin || !myOffId) return;
  const ev = payload?.eventType;
  const n = payload?.new || null;
  const o = payload?.old || null;

  const touchesMyOffice = (row) => {
    if (!row) return false;
    const propOffId = Number(row.proposed_data?.office_id);
    if (Number.isFinite(propOffId) && propOffId === myOffId) return true;
    if (row.post_office_id !== undefined && row.post_office_id !== null) {
      const po = (cachedPostOffices || []).find(
        (r) => String(r.id) === String(row.post_office_id)
      );
      if (po && Number(po.office_id) === myOffId) return true;
    }
    return false;
  };

  const targetRow = n || o;
  const isOwnReq =
    String(targetRow?.requested_by || "") === String(currentUserId || "");

  const isMyNewPending =
    ev === "INSERT" &&
    n?.status === "PENDING" &&
    !isOwnReq &&
    touchesMyOffice(n);

  if (isMyNewPending) {
    officeAdminNotifState.pendingCount += 1;
    updateOfficeAdminNotifBadges();
    const actVerb =
      n.action_type === "DELETE"
        ? "Delete"
        : n.action_type === "EDIT"
        ? "Edit"
        : "Add";
    const addr = String(
      n.proposed_data?.Address ||
        n.original_data?.Address ||
        (cachedPostOffices || []).find(
          (r) => String(r.id) === String(n.post_office_id)
        )?.Address ||
        "Address"
    ).trim();
    officeAdminNotifState.queuedRequests.push({ addr, verb: actVerb });
    scheduleOfficeAdminToastFlush();
  } else if (
    (ev === "UPDATE" && o?.status === "PENDING" && n?.status !== "PENDING") ||
    (ev === "DELETE" && o?.status === "PENDING")
  ) {
    const reqIdKey = String(targetRow?.id || "");
    if (!isOwnReq && touchesMyOffice(targetRow)) {
      if (reqIdKey && officeAdminNotifState.votedRequestIds.has(reqIdKey)) {
        officeAdminNotifState.votedRequestIds.delete(reqIdKey);
      } else {
        officeAdminNotifState.pendingCount = Math.max(
          0,
          officeAdminNotifState.pendingCount - 1
        );
        updateOfficeAdminNotifBadges();
      }
    }
  } else if (
    ev === "UPDATE" &&
    o?.status === "REJECTED" &&
    n?.status === "PENDING" &&
    !isOwnReq &&
    touchesMyOffice(n)
  ) {
    officeAdminNotifState.pendingCount += 1;
    updateOfficeAdminNotifBadges();
  }

  if (
    document
      .getElementById("office-activity-modal-overlay")
      ?.classList.contains("show") &&
    typeof loadOfficeActivityModal === "function"
  ) {
    loadOfficeActivityModal(true);
  }
}

function fetchBootState() {
  if (!navigator.onLine || !supabaseClient) return Promise.resolve(null);
  if (_bootStateInFlight) return _bootStateInFlight;

  const seenAt = currentUserId ? getOfficeActivitySeenAt() : null;
  _bootStateInFlight = supabaseClient
    .rpc("get_boot_state", seenAt ? { p_office_seen_at: seenAt } : {})
    .then(({ data, error }) => {
      if (error || !data || typeof data !== "object") {
        if (error) console.warn("get_boot_state RPC failed:", error.message);
        return null;
      }
      if (data.cocoon && typeof setActiveCocoon === "function") {
        setActiveCocoon(data.cocoon);
        if (typeof renderSearchScopeBar === "function") {
          renderSearchScopeBar();
        }
      }
      if (data.sync_meta) {
        seedPrefetchedServerSyncMeta(data.sync_meta);
      }
      return data;
    })
    .catch((err) => {
      console.warn("get_boot_state RPC error:", err?.message || err);
      return null;
    })
    .finally(() => {
      _bootStateInFlight = null;
    });

  return _bootStateInFlight;
}

async function fetchServerSyncMeta(forceNetwork = false) {
  if (!forceNetwork && _bootStateInFlight) {
    try {
      await _bootStateInFlight;
    } catch (_) {}
  }
  if (
    !forceNetwork &&
    _prefetchedSyncMeta &&
    Date.now() - _prefetchedSyncMetaAt < 10000
  ) {
    const cached = _prefetchedSyncMeta;
    _prefetchedSyncMeta = null;
    _prefetchedSyncMetaAt = 0;
    return cached;
  }
  if (!navigator.onLine || !supabaseClient) return null;
  try {
    const { data, error } = await supabaseClient
      .from("sync_meta")
      .select("table_name, version");
    if (error || !Array.isArray(data)) return null;

    const map = {};
    data.forEach((row) => {
      if (row && row.table_name) {
        map[row.table_name] = Number(row.version);
      }
    });
    return map;
  } catch (_) {
    return null;
  }
}

async function hasActiveSupabaseSession() {
  try {
    const { data } = await supabaseClient.auth.getSession();
    return Boolean(data?.session);
  } catch (_) {
    return false;
  }
}

async function fetchDeliveryOfficesBackground(triggerRefresh = true) {
  if (!navigator.onLine || !supabaseClient) return false;
  try {
    const dcs =
      typeof getSyncCocoonDistricts === "function"
        ? getSyncCocoonDistricts()
        : typeof getActiveCocoonDistricts === "function"
        ? getActiveCocoonDistricts()
        : [];
    let query = supabaseClient
      .from("delivery_offices")
      .select(DELIVERY_OFFICES_SELECT_COLUMNS);
    if (dcs.length > 0) {
      query = query.in("district_code", dcs);
    }
    const { data, error } = await query.order("office_name", {
      ascending: true,
    });

    if (error) throw error;
    const rows = Array.isArray(data) ? data : [];
    if (
      rows.length === 0 &&
      cachedDeliveryOffices.length > 0 &&
      !(await hasActiveSupabaseSession())
    ) {
      console.warn(
        "Skipping empty delivery offices overwrite: no active session."
      );
      return false;
    }

    const newJson = JSON.stringify(rows);
    const oldJson = localStorage.getItem(DELIVERY_OFFICES_CACHE_KEY);

    if (
      newJson !== oldJson ||
      supabaseDeliveryOfficesRaw.length !== rows.length
    ) {
      supabaseDeliveryOfficesRaw = rows;
      persistDeliveryOfficesCache();
      if (loadedDistrictPacksMap.size > 0) {
        rebuildMergedCocoonData();
      } else {
        cachedDeliveryOffices = rows.map((d) => ({ ...d }));
        rebuildDeliveryOfficesMaps();
        hydrateAllCachedPostOffices();
      }
      if (triggerRefresh && cachedPostOffices.length > 0) {
        initializeSearchAndRender(true);
      }
    }
    return true;
  } catch (err) {
    console.warn("Delivery offices sync failed:", err?.message || err);
    return false;
  }
}

async function fetchBranchOfficeStaffBackground() {
  if (!navigator.onLine || !supabaseClient) return false;
  try {
    const { data, error } = await supabaseClient
      .from("branch_office_staff")
      .select(BRANCH_OFFICE_STAFF_SELECT_COLUMNS)
      .order("post_office_id", { ascending: true });

    if (error) throw error;
    const rows = Array.isArray(data) ? data : [];
    if (
      rows.length === 0 &&
      cachedBranchOfficeStaff.length > 0 &&
      !(await hasActiveSupabaseSession())
    ) {
      console.warn("Skipping empty branch staff overwrite: no active session.");
      return false;
    }

    const newJson = JSON.stringify(rows);
    const oldJson = localStorage.getItem(BRANCH_OFFICE_STAFF_CACHE_KEY);

    if (newJson !== oldJson || cachedBranchOfficeStaff.length !== rows.length) {
      cachedBranchOfficeStaff = rows;
      rebuildBranchOfficeStaffMap();
      persistBranchOfficeStaffCache();
    }
    return true;
  } catch (err) {
    console.warn("Branch office staff sync failed:", err?.message || err);
    return false;
  }
}

async function fetchDuplicateResolutionsBackground() {
  if (!navigator.onLine || !supabaseClient) return false;
  try {
    const { data, error } = await supabaseClient
      .from("duplicate_resolutions")
      .select(DUPLICATE_RESOLUTIONS_SELECT_COLUMNS)
      .order("reviewed_at", { ascending: false });

    if (error) throw error;
    const rows = Array.isArray(data) ? data : [];
    if (
      rows.length === 0 &&
      cachedDuplicateResolutions.length > 0 &&
      !(await hasActiveSupabaseSession())
    ) {
      console.warn(
        "Skipping empty duplicate resolutions overwrite: no active session."
      );
      return false;
    }

    const newJson = JSON.stringify(rows);
    const oldJson = localStorage.getItem(DUPLICATE_RESOLUTIONS_CACHE_KEY);

    if (
      newJson !== oldJson ||
      cachedDuplicateResolutions.length !== rows.length
    ) {
      cachedDuplicateResolutions = rows;
      rebuildDuplicateResolutionsMap();
      persistDuplicateResolutionsCache();
      if (typeof onDuplicateResolutionsUpdated === "function") {
        onDuplicateResolutionsUpdated();
      }
    }
    return true;
  } catch (err) {
    console.warn("Duplicate resolutions sync failed:", err?.message || err);
    return false;
  }
}

async function fetchPostOfficeRefIndexBackground(triggerRefresh = true) {
  if (!navigator.onLine || !supabaseClient) return false;
  try {
    const { data, error } = await supabaseClient.rpc(
      "get_post_office_ref_index"
    );
    if (error) throw error;

    const normalized = {
      batches: Array.isArray(data?.batches) ? data.batches : [],
      links: Array.isArray(data?.links) ? data.links : [],
    };

    if (
      normalized.batches.length === 0 &&
      cachedRefIndex.batches.length > 0 &&
      !(await hasActiveSupabaseSession())
    ) {
      console.warn(
        "Skipping empty reference index overwrite: no active session."
      );
      return false;
    }

    const newJson = JSON.stringify(normalized);
    const oldJson = localStorage.getItem(POST_OFFICE_REF_INDEX_CACHE_KEY);

    if (
      newJson !== oldJson ||
      (normalized.batches.length > 0 && preparedRefEntries.length === 0)
    ) {
      cachedRefIndex = normalized;
      rebuildPostOfficeRefsMap();
      persistPostOfficeRefIndexCache();
      warmPostOfficeRefsMapInBackground();
      scheduleBootSnapshotSave();
      if (triggerRefresh && cachedPostOffices.length > 0) {
        refreshSearchInPlace(true);
        refreshDirectoryInPlace();
      }
    }
    return true;
  } catch (err) {
    console.warn("Reference index sync failed:", err?.message || err);
    return false;
  }
}

function rebuildPostOfficeDetailsMap(rows) {
  const nextMap = new Map();
  const list = Array.isArray(rows) ? rows : [];
  for (let i = 0; i < list.length; i++) {
    const r = list[i];
    const poId = Number(r && r.post_office_id);
    if (!Number.isFinite(poId) || poId <= 0) continue;
    const desc = r.description ? String(r.description) : null;
    const mapUrl = r.maps_url ? String(r.maps_url) : null;
    if (!desc && !mapUrl) continue;
    nextMap.set(poId, {
      post_office_id: poId,
      description: desc,
      maps_url: mapUrl,
      updated_at: r.updated_at || null,
    });
  }
  postOfficeDetailsByPoIdMap = nextMap;
  cachedPostOfficeDetails = Array.from(nextMap.values());
  return cachedPostOfficeDetails;
}

function hydratePostOfficeDetailsFromCache() {
  if (cachedPostOfficeDetails.length > 0) {
    if (postOfficeDetailsByPoIdMap.size === 0) {
      rebuildPostOfficeDetailsMap(cachedPostOfficeDetails);
    }
    return cachedPostOfficeDetails;
  }
  try {
    const raw = localStorage.getItem(PO_DETAILS_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return rebuildPostOfficeDetailsMap(parsed);
  } catch (_) {
    return [];
  }
}

function persistPostOfficeDetailsCache() {
  try {
    localStorage.setItem(
      PO_DETAILS_CACHE_KEY,
      JSON.stringify(cachedPostOfficeDetails || [])
    );
  } catch (e) {
    console.warn("Failed to persist post office details cache:", e);
  }
}

function notifyPostOfficeDetailsChanged() {
  scheduleBootSnapshotSave();
  if (typeof refreshPoInfoModalIfOpen === "function") {
    refreshPoInfoModalIfOpen();
  }
  if (typeof refreshSearchInPlace === "function") {
    refreshSearchInPlace(true);
  }
  if (
    document.getElementById("view-favorites")?.classList.contains("active") &&
    typeof renderFavorites === "function"
  ) {
    renderFavorites();
  } else {
    window.markViewDirty?.("favorites");
  }
}

function upsertLocalPostOfficeDetail(row) {
  const poId = Number(row && row.post_office_id);
  if (!Number.isFinite(poId) || poId <= 0) return;

  const desc = row.description ? String(row.description) : null;
  const mapsUrl = row.maps_url ? String(row.maps_url) : null;
  if (!desc && !mapsUrl) {
    removeLocalPostOfficeDetail(poId);
    return;
  }

  const cleanItem = {
    post_office_id: poId,
    description: desc,
    maps_url: mapsUrl,
    updated_at: row.updated_at || new Date().toISOString(),
  };

  const prev = postOfficeDetailsByPoIdMap.get(poId);
  if (prev && isRowDataUnchanged(prev, cleanItem)) return;

  postOfficeDetailsByPoIdMap.set(poId, cleanItem);
  cachedPostOfficeDetails = Array.from(postOfficeDetailsByPoIdMap.values());
  persistPostOfficeDetailsCache();
  notifyPostOfficeDetailsChanged();
}

function removeLocalPostOfficeDetail(rowOrPoId) {
  const poId = Number(
    typeof rowOrPoId === "object" ? rowOrPoId?.post_office_id : rowOrPoId
  );
  if (!Number.isFinite(poId) || poId <= 0) return;
  if (!postOfficeDetailsByPoIdMap.has(poId)) return;

  postOfficeDetailsByPoIdMap.delete(poId);
  cachedPostOfficeDetails = Array.from(postOfficeDetailsByPoIdMap.values());
  persistPostOfficeDetailsCache();
  notifyPostOfficeDetailsChanged();
}

async function fetchPostOfficeDetailsBackground() {
  if (!navigator.onLine || !supabaseClient) return false;
  try {
    const { data, error } = await supabaseClient
      .from("post_office_details")
      .select("post_office_id, description, maps_url, updated_at")
      .order("post_office_id", { ascending: true });
    if (error) throw error;

    const rows = Array.isArray(data) ? data : [];
    if (
      rows.length === 0 &&
      cachedPostOfficeDetails.length > 0 &&
      !(await hasActiveSupabaseSession())
    ) {
      console.warn(
        "Skipping empty post office details overwrite: no active session."
      );
      return false;
    }

    const cleanList = rebuildPostOfficeDetailsMap(rows);
    const newJson = JSON.stringify(cleanList);
    const oldJson = localStorage.getItem(PO_DETAILS_CACHE_KEY);

    if (newJson !== oldJson) {
      try {
        localStorage.setItem(PO_DETAILS_CACHE_KEY, newJson);
      } catch (_) {}

      notifyPostOfficeDetailsChanged();
    }
    return true;
  } catch (err) {
    console.warn("Post office details sync failed:", err?.message || err);
    return false;
  }
}

async function fetchOfficeMnemonicsBackground(triggerRefresh = true) {
  if (!navigator.onLine || !supabaseClient) return false;
  try {
    const { data, error } = await supabaseClient
      .from("office_mnemonics")
      .select(OFFICE_MNEMONICS_SELECT_COLUMNS)
      .order("office_id", { ascending: true });

    if (error) throw error;
    const rows = Array.isArray(data) ? data : [];
    if (
      rows.length === 0 &&
      cachedOfficeMnemonics.length > 0 &&
      !(await hasActiveSupabaseSession())
    ) {
      console.warn("Skipping empty mnemonics overwrite: no active session.");
      return false;
    }

    const newJson = JSON.stringify(rows);
    const oldJson = localStorage.getItem(OFFICE_MNEMONICS_CACHE_KEY);

    if (newJson !== oldJson || cachedOfficeMnemonics.length !== rows.length) {
      cachedOfficeMnemonics = rows;
      rebuildOfficeMnemonicsMap();
      persistOfficeMnemonicsCache();
      if (triggerRefresh && typeof onOfficeMnemonicsUpdated === "function") {
        onOfficeMnemonicsUpdated();
      }
    }
    return true;
  } catch (err) {
    console.warn("Office mnemonics sync failed:", err?.message || err);
    return false;
  }
}

function upsertLocalDeliveryOffice(row) {
  if (!row) return;
  const key = row.office_key || normalizeOfficeKey(row.office_name);
  if (!key) return;

  const idx = cachedDeliveryOffices.findIndex(
    (r) =>
      (row.id !== undefined &&
        row.id !== null &&
        Number(r.id) === Number(row.id)) ||
      (r.office_key || normalizeOfficeKey(r.office_name)) === key
  );

  if (!row._isBasePack) {
    const rawIdx = supabaseDeliveryOfficesRaw.findIndex(
      (r) =>
        (row.id !== undefined &&
          row.id !== null &&
          Number(r.id) === Number(row.id)) ||
        (r.office_key || normalizeOfficeKey(r.office_name)) === key
    );
    if (rawIdx > -1) {
      supabaseDeliveryOfficesRaw[rawIdx] = {
        ...supabaseDeliveryOfficesRaw[rawIdx],
        ...row,
      };
    } else {
      supabaseDeliveryOfficesRaw.push({ ...row });
    }
  }

  let identityChanged = false;
  if (idx > -1) {
    if (isRowDataUnchanged(cachedDeliveryOffices[idx], row)) return;
    const prev = cachedDeliveryOffices[idx];
    identityChanged =
      prev.office_name !== row.office_name ||
      Number(prev.pin) !== Number(row.pin);
    cachedDeliveryOffices[idx] = { ...prev, ...row, _isBasePack: false };
  } else {
    cachedDeliveryOffices.push({ ...row, _isBasePack: false });
    identityChanged = true;
  }

  rebuildDeliveryOfficesMaps();
  persistDeliveryOfficesCache();

  if (identityChanged) {
    hydrateAllCachedPostOffices();
    buildSearchIndex();
  }

  // Live-update open modal if user is viewing this parent office
  if (
    typeof activeOfficeMode !== "undefined" &&
    activeOfficeMode === "parent" &&
    typeof activeOfficeKey !== "undefined" &&
    activeOfficeKey === key
  ) {
    activeOfficeRecord = deliveryOfficeByKeyMap.get(key) || row;
    const isModalOpen = document
      .getElementById("office-details-modal-overlay")
      ?.classList.contains("show");
    const isViewMode = !document
      .getElementById("office-modal-view-actions")
      ?.classList.contains("hidden");
    if (
      isModalOpen &&
      isViewMode &&
      typeof renderOfficeStaffViewMode === "function"
    ) {
      renderOfficeStaffViewMode();
    }
  }

  if (identityChanged) {
    scheduleLocalUiRefresh();
  } else {
    refreshDirectoryInPlace();
    if (document.getElementById("view-search")?.classList.contains("active")) {
      refreshSearchInPlace(true);
    }
  }
}

function removeLocalDeliveryOffice(rowOrId) {
  const id = typeof rowOrId === "object" ? rowOrId?.id : rowOrId;
  const key =
    typeof rowOrId === "object"
      ? rowOrId?.office_key || normalizeOfficeKey(rowOrId?.office_name)
      : null;

  supabaseDeliveryOfficesRaw = supabaseDeliveryOfficesRaw.filter((r) => {
    if (id !== undefined && id !== null && Number(r.id) === Number(id))
      return false;
    if (key && (r.office_key || normalizeOfficeKey(r.office_name)) === key) {
      return false;
    }
    return true;
  });

  const beforeLen = cachedDeliveryOffices.length;
  cachedDeliveryOffices = cachedDeliveryOffices.filter((r) => {
    if (id !== undefined && id !== null && Number(r.id) === Number(id))
      return false;
    if (key && (r.office_key || normalizeOfficeKey(r.office_name)) === key) {
      return false;
    }
    return true;
  });

  if (cachedDeliveryOffices.length === beforeLen) return;
  rebuildDeliveryOfficesMaps();
  persistDeliveryOfficesCache();
  hydrateAllCachedPostOffices();
  buildSearchIndex();
  scheduleLocalUiRefresh();
}

function upsertLocalBranchOfficeStaff(row) {
  if (!row || row.post_office_id === undefined || row.post_office_id === null) {
    return;
  }
  const poIdStr = String(row.post_office_id);
  const idx = cachedBranchOfficeStaff.findIndex(
    (r) => String(r.post_office_id) === poIdStr
  );

  if (idx > -1) {
    if (isRowDataUnchanged(cachedBranchOfficeStaff[idx], row)) return;
    cachedBranchOfficeStaff[idx] = { ...cachedBranchOfficeStaff[idx], ...row };
  } else {
    cachedBranchOfficeStaff.push(row);
  }

  rebuildBranchOfficeStaffMap();
  persistBranchOfficeStaffCache();

  if (
    typeof activeOfficeMode !== "undefined" &&
    activeOfficeMode === "child" &&
    typeof activeOfficeRecord !== "undefined" &&
    activeOfficeRecord &&
    String(activeOfficeRecord.id) === poIdStr
  ) {
    Object.assign(activeOfficeRecord, row);
    const isModalOpen = document
      .getElementById("office-details-modal-overlay")
      ?.classList.contains("show");
    const isViewMode = !document
      .getElementById("office-modal-view-actions")
      ?.classList.contains("hidden");
    if (
      isModalOpen &&
      isViewMode &&
      typeof renderOfficeStaffViewMode === "function"
    ) {
      renderOfficeStaffViewMode();
    }
  }
}

function removeLocalBranchOfficeStaff(rowOrPoId) {
  const poId =
    typeof rowOrPoId === "object" ? rowOrPoId?.post_office_id : rowOrPoId;
  if (poId === undefined || poId === null) return;

  const poIdStr = String(poId);
  const beforeLen = cachedBranchOfficeStaff.length;
  cachedBranchOfficeStaff = cachedBranchOfficeStaff.filter(
    (r) => String(r.post_office_id) !== poIdStr
  );

  if (cachedBranchOfficeStaff.length === beforeLen) return;
  rebuildBranchOfficeStaffMap();
  persistBranchOfficeStaffCache();

  if (
    typeof activeOfficeMode !== "undefined" &&
    activeOfficeMode === "child" &&
    typeof activeOfficeRecord !== "undefined" &&
    activeOfficeRecord &&
    String(activeOfficeRecord.id) === poIdStr
  ) {
    Object.assign(activeOfficeRecord, {
      bpm_name: null,
      bpm_contact: null,
      abpm_name: null,
      abpm_contact: null,
      spm_name: null,
      spm_contact: null,
      pm_name: null,
      pm_contact: null,
      pa_list: [],
      mts_list: [],
    });
    const isModalOpen = document
      .getElementById("office-details-modal-overlay")
      ?.classList.contains("show");
    const isViewMode = !document
      .getElementById("office-modal-view-actions")
      ?.classList.contains("hidden");
    if (
      isModalOpen &&
      isViewMode &&
      typeof renderOfficeStaffViewMode === "function"
    ) {
      renderOfficeStaffViewMode();
    }
  }
}

// =========================================================
// ALL-INDIA STATIC PACK LOADER, HUB ROUTING & HYBRID MERGE
// =========================================================
let supabaseDeliveryOfficesRaw = [];
let supabasePostOfficesRaw = [];
const loadedDistrictPacksMap = new Map();
const _districtPackFetchInFlight = new Map();
let _indiaMetaPromise = null;
let _forwardingIndexPromise = null;

async function fetchHubRoutingBundleBackground() {
  if (!navigator.onLine || !supabaseClient) return false;
  try {
    const { data, error } = await supabaseClient.rpc("get_hub_routing_bundle");
    if (error || !data || typeof data !== "object") {
      if (error) console.warn("Hub routing sync failed:", error.message);
      return false;
    }
    setHubRoutingBundle(data);
    return true;
  } catch (err) {
    console.warn("Hub routing sync error:", err?.message || err);
    return false;
  }
}

async function ensureIndiaMetaLoaded(forceRefresh = false) {
  if (!forceRefresh && indiaMetaCache?.districts?.length) {
    return indiaMetaCache;
  }
  if (!forceRefresh && _indiaMetaPromise) return _indiaMetaPromise;

  _indiaMetaPromise = (async () => {
    try {
      if (!forceRefresh && typeof dmCacheGet === "function") {
        const cached = await dmCacheGet("india_meta_v1");
        if (
          cached &&
          Array.isArray(cached.districts) &&
          cached.districts.length
        ) {
          indiaMetaCache = cached;
          return cached;
        }
      }
      if (!navigator.onLine) return indiaMetaCache;
      const res = await fetch(`${INDIA_DATA_CDN_BASE}/india_meta.json`, {
        cache: forceRefresh ? "reload" : "default",
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      if (json && Array.isArray(json.districts)) {
        indiaMetaCache = json;
        if (typeof dmCacheSet === "function") {
          dmCacheSet("india_meta_v1", json);
        }
        return json;
      }
    } catch (err) {
      console.warn("india_meta load failed:", err?.message || err);
    } finally {
      _indiaMetaPromise = null;
    }
    return indiaMetaCache;
  })();

  return _indiaMetaPromise;
}

async function ensureForwardingIndexLoaded(forceRefresh = false) {
  if (!forceRefresh && forwardingIndexCache?.districts) {
    return forwardingIndexCache;
  }
  if (!forceRefresh && _forwardingIndexPromise) return _forwardingIndexPromise;

  _forwardingIndexPromise = (async () => {
    try {
      if (!forceRefresh && typeof dmCacheGet === "function") {
        const cached = await dmCacheGet("forwarding_index_v1");
        if (cached && cached.districts && Array.isArray(cached.dos)) {
          forwardingIndexCache = cached;
          return cached;
        }
      }
      if (!navigator.onLine) return forwardingIndexCache;
      const res = await fetch(`${INDIA_DATA_CDN_BASE}/forwarding_index.json`, {
        cache: forceRefresh ? "reload" : "default",
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      if (json && json.districts && Array.isArray(json.dos)) {
        forwardingIndexCache = json;
        if (typeof dmCacheSet === "function") {
          dmCacheSet("forwarding_index_v1", json);
        }
        return json;
      }
    } catch (err) {
      console.warn("forwarding_index load failed:", err?.message || err);
    } finally {
      _forwardingIndexPromise = null;
    }
    return forwardingIndexCache;
  })();

  return _forwardingIndexPromise;
}

async function loadDistrictPack(districtCode, options = {}) {
  const dc = Number(districtCode);
  if (!Number.isFinite(dc) || dc <= 0) return null;

  const isExplore = Boolean(options?.isExplore);
  const forceRefresh = Boolean(options?.forceRefresh);
  const expectedVer =
    typeof getDistrictPackVersion === "function"
      ? getDistrictPackVersion(dc)
      : 1;

  if (!forceRefresh && loadedDistrictPacksMap.has(dc)) {
    const mem = loadedDistrictPacksMap.get(dc);
    if (Number(mem._packVer || 1) >= expectedVer) return mem;
  }

  if (!forceRefresh && _districtPackFetchInFlight.has(dc)) {
    return _districtPackFetchInFlight.get(dc);
  }

  const key = `pack_${dc}`;
  const promise = (async () => {
    try {
      if (!forceRefresh && typeof dmCacheGet === "function") {
        const cached = await dmCacheGet(key);
        if (
          cached &&
          cached.pack &&
          Number(cached.pack.dc) === dc &&
          Number(cached.packVer || 1) >= expectedVer
        ) {
          const pack = cached.pack;
          pack._packVer = Number(cached.packVer || 1);
          loadedDistrictPacksMap.set(dc, pack);
          if (isExplore && typeof dmCacheSet === "function") {
            dmCacheSet(key, {
              ...cached,
              lastUsedAt: Date.now(),
            });
          }
          return pack;
        }
      }

      if (!navigator.onLine) return loadedDistrictPacksMap.get(dc) || null;

      const url = `${INDIA_DATA_CDN_BASE}/packs/d_${dc}.json?v=${expectedVer}`;
      const res = await fetch(url, {
        cache: forceRefresh ? "reload" : "default",
      });
      if (!res.ok) throw new Error(`Pack d_${dc}.json HTTP ${res.status}`);
      const pack = await res.json();
      if (!pack || Number(pack.dc) !== dc) return null;

      pack._packVer = expectedVer;
      loadedDistrictPacksMap.set(dc, pack);

      if (typeof dmCacheSet === "function") {
        const now = Date.now();
        await dmCacheSet(key, {
          packVer: expectedVer,
          cachedAt: now,
          lastUsedAt: now,
          pack,
        });
        if (isExplore && typeof dmCachePruneExplorePacks === "function") {
          dmCachePruneExplorePacks(10, getActiveCocoonDistricts());
        }
      }
      return pack;
    } catch (err) {
      console.warn(`District pack d_${dc} load failed:`, err?.message || err);
      return loadedDistrictPacksMap.get(dc) || null;
    } finally {
      _districtPackFetchInFlight.delete(dc);
    }
  })();

  _districtPackFetchInFlight.set(dc, promise);
  return promise;
}

function expandDistrictPack(pack, options = {}) {
  if (!pack || !Number(pack.dc)) {
    return { deliveryOffices: [], postOffices: [], doByPin: new Map() };
  }
  const dc = Number(pack.dc);
  const isExplore = Boolean(options?.isExplore);
  const divs = Array.isArray(pack.divs) ? pack.divs : [];
  const subs = Array.isArray(pack.subs) ? pack.subs : [];
  const dosArr = Array.isArray(pack.dos) ? pack.dos : [];
  const posArr = Array.isArray(pack.pos) ? pack.pos : [];
  const vilsArr = Array.isArray(pack.vils) ? pack.vils : [];

  const doByPin = new Map();
  const deliveryOffices = [];
  const postOffices = [];

  for (let i = 0; i < dosArr.length; i++) {
    const [pin, name, type, divIdx, lat, lng] = dosArr[i];
    const pinNum = Number(pin);
    if (!Number.isFinite(pinNum)) continue;
    const divName = divs[divIdx] || "";
    const doObj = {
      id: -pinNum,
      office_name: String(name || "").trim(),
      office_key: normalizeOfficeKey(name),
      office_type: type || "SO",
      pin: pinNum,
      is_home_hub: false,
      district_code: dc,
      division_name: divName,
      lat: lat ?? null,
      lng: lng ?? null,
      pa_list: [],
      mts_list: [],
      _isBasePack: true,
      _readOnly: isExplore,
    };
    doByPin.set(pinNum, doObj);
    deliveryOffices.push(doObj);
  }

  for (let i = 0; i < posArr.length; i++) {
    const [pin, name, _type, isDel, divIdx, lat, lng] = posArr[i];
    const pinNum = Number(pin);
    const parent = doByPin.get(pinNum);
    if (!parent || !name) continue;
    const divName = divs[divIdx] || parent.division_name || "";
    postOffices.push({
      id: `bp_po_${dc}_${pinNum}_${i}`,
      Address: String(name).trim(),
      office_id: parent.id,
      Office: parent.office_name,
      Pin: pinNum,
      priority: 0,
      inserted_at: null,
      address_updated_at: null,
      district_code: dc,
      division_name: divName,
      subdistrict: "",
      lat: lat ?? null,
      lng: lng ?? null,
      _isBasePack: true,
      _isNonDelivery: isDel === 0,
      _readOnly: isExplore,
    });
  }

  for (let i = 0; i < vilsArr.length; i++) {
    const [vc, vn, pin, subIdx] = vilsArr[i];
    const pinNum = Number(pin);
    const parent = doByPin.get(pinNum);
    if (!parent || !vn) continue;
    const rawSub = subs[subIdx] || "";
    postOffices.push({
      id: `bp_v_${dc}_${vc || i}`,
      base_village_code: vc ? Number(vc) : null,
      Address: String(vn).trim(),
      office_id: parent.id,
      Office: parent.office_name,
      Pin: pinNum,
      priority: -1,
      inserted_at: null,
      address_updated_at: null,
      district_code: dc,
      division_name: parent.division_name || "",
      subdistrict: rawSub === "Other" ? "" : rawSub,
      lat: null,
      lng: null,
      _isBasePack: true,
      _readOnly: isExplore,
    });
  }

  return { deliveryOffices, postOffices, doByPin };
}

async function ensureActiveCocoonPacksLoaded(forceRefresh = false) {
  const dcs =
    typeof getSyncCocoonDistricts === "function"
      ? getSyncCocoonDistricts()
      : typeof getActiveCocoonDistricts === "function"
      ? getActiveCocoonDistricts()
      : [];
  if (!dcs.length) return false;

  await Promise.all(
    dcs.map((dc) => loadDistrictPack(dc, { isExplore: false, forceRefresh }))
  );
  return true;
}

// Hybrid Merge:
// - SUPABASE_ONLY districts (Mirzapur 170, Sonbhadra 184): keeps exact Supabase rows, enriches lat/lng/division/tehsil from pack.
// - MERGE districts (Varanasi NSH, Prayagraj NSH & rest of India): instant CSV baseline + live Supabase overrides with zero duplicates.
function rebuildMergedCocoonData() {
  const dcs =
    typeof getActiveCocoonDistricts === "function"
      ? getActiveCocoonDistricts()
      : [];

  const supDos = Array.isArray(supabaseDeliveryOfficesRaw)
    ? supabaseDeliveryOfficesRaw
    : [];
  const supPos = Array.isArray(supabasePostOfficesRaw)
    ? supabasePostOfficesRaw
    : [];

  if (dcs.length === 0) {
    if (supDos.length > 0) {
      cachedDeliveryOffices = supDos.map((d) => ({ ...d }));
      rebuildDeliveryOfficesMaps();
    }
    if (supPos.length > 0) {
      cachedPostOffices = supPos.map((r) => hydratePostOfficeRow({ ...r }));
    }
    return;
  }

  const activeDcSet = new Set(dcs);
  const mergedDos = supDos
    .filter(
      (d) =>
        d &&
        (d.is_home_hub ||
          !d.district_code ||
          activeDcSet.has(Number(d.district_code)))
    )
    .map((d) => ({ ...d }));
  const pinToDo = new Map();
  for (let i = 0; i < mergedDos.length; i++) {
    const d = mergedDos[i];
    if (
      d &&
      !d.is_home_hub &&
      (d.office_type === "HO" || d.office_type === "SO") &&
      d.pin
    ) {
      pinToDo.set(Number(d.pin), d);
    }
  }

  // Pass 1: Merge/enrich Delivery Offices from loaded cocoon district packs
  const expandedByDc = new Map();
  for (let i = 0; i < dcs.length; i++) {
    const dc = dcs[i];
    const pack = loadedDistrictPacksMap.get(dc);
    if (!pack) continue;
    const mode = getDistrictBasePackMode(dc);
    const expanded = expandDistrictPack(pack, { isExplore: false });
    expandedByDc.set(dc, { mode, expanded });

    for (let j = 0; j < expanded.deliveryOffices.length; j++) {
      const baseDo = expanded.deliveryOffices[j];
      const existing = pinToDo.get(baseDo.pin);
      if (existing) {
        if (!existing.division_name && baseDo.division_name) {
          existing.division_name = baseDo.division_name;
        }
        if (existing.lat == null && baseDo.lat != null)
          existing.lat = baseDo.lat;
        if (existing.lng == null && baseDo.lng != null)
          existing.lng = baseDo.lng;
        if (!existing.district_code) existing.district_code = dc;
      } else if (mode === "MERGE") {
        mergedDos.push(baseDo);
        pinToDo.set(baseDo.pin, baseDo);
      }
    }
  }

  cachedDeliveryOffices = mergedDos;
  rebuildDeliveryOfficesMaps();

  // Pass 2: Hydrate Supabase post_offices & build O(1) override/enrichment indexes
  const mergedPos = [];
  const supByPinExact = new Map();
  const supByPinPhon = new Map();
  const supVillageCodes = new Set();

  for (let i = 0; i < supPos.length; i++) {
    const row = hydratePostOfficeRow({ ...supPos[i] });
    if (row.district_code && !activeDcSet.has(Number(row.district_code))) {
      continue;
    }
    mergedPos.push(row);

    const pinNum = Number(row.Pin);
    if (Number.isFinite(pinNum) && pinNum > 0) {
      const exactKey = `${pinNum}|${normalizeExactAddressKey(row.Address)}`;
      if (!supByPinExact.has(exactKey)) supByPinExact.set(exactKey, row);
      const pKey = postalPhoneticKey(row.Address);
      if (pKey) {
        const phonKey = `${pinNum}|${pKey}`;
        if (!supByPinPhon.has(phonKey)) supByPinPhon.set(phonKey, row);
      }
    }
    if (row.district_code && row.base_village_code) {
      supVillageCodes.add(`${row.district_code}|${row.base_village_code}`);
    }
  }

  // Pass 3: Enrich matched Supabase rows & append non-overridden MERGE pack rows
  for (const [dc, { mode, expanded }] of expandedByDc.entries()) {
    const baseList = expanded.postOffices;
    for (let j = 0; j < baseList.length; j++) {
      const bp = baseList[j];
      const pinNum = Number(bp.Pin);
      const exactKey = `${pinNum}|${normalizeExactAddressKey(bp.Address)}`;
      const pKey = postalPhoneticKey(bp.Address);
      const phonKey = pKey ? `${pinNum}|${pKey}` : "";

      const matched =
        supByPinExact.get(exactKey) ||
        (phonKey ? supByPinPhon.get(phonKey) : null) ||
        null;

      if (matched) {
        if (!matched.division_name && bp.division_name) {
          matched.division_name = bp.division_name;
        }
        if (!matched.subdistrict && bp.subdistrict) {
          matched.subdistrict = bp.subdistrict;
        }
        if (matched.lat == null && bp.lat != null) matched.lat = bp.lat;
        if (matched.lng == null && bp.lng != null) matched.lng = bp.lng;
        if (!matched.base_village_code && bp.base_village_code) {
          matched.base_village_code = bp.base_village_code;
        }
        continue;
      }

      if (
        bp.base_village_code &&
        supVillageCodes.has(`${dc}|${bp.base_village_code}`)
      ) {
        continue;
      }

      if (mode !== "MERGE") continue;

      const resolvedDo = pinToDo.get(pinNum);
      if (resolvedDo) {
        bp.office_id = resolvedDo.id;
        bp.Office = resolvedDo.office_name;
      }
      mergedPos.push(bp);
    }
  }

  cachedPostOffices = mergedPos;
  _offlineDbHydrated = cachedPostOffices.length > 0;
}

async function loadExploreDistrict(districtCode) {
  const dc = Number(districtCode);
  if (!Number.isFinite(dc) || dc <= 0) return null;

  const [metaObj, pack] = await Promise.all([
    ensureIndiaMetaLoaded(false),
    loadDistrictPack(dc, { isExplore: true }),
  ]);
  if (!pack) return null;

  const expanded = expandDistrictPack(pack, { isExplore: true });
  const distMeta = metaObj?.districts?.find((d) => Number(d.dc) === dc) || {
    dc,
    dn: pack.dn,
    sn: pack.sn,
    ci: pack.ci,
    rg: pack.rg,
  };

  activeExploreDistrictCode = dc;
  activeExploreDistrictMeta = distMeta;
  activeExploreDeliveryOffices = expanded.deliveryOffices;
  activeExplorePostOffices = expanded.postOffices;

  return {
    meta: distMeta,
    deliveryOffices: expanded.deliveryOffices,
    postOffices: expanded.postOffices,
  };
}

// --- MERGE DISTRICT WRITE-THROUGH HELPERS (SPARSE AUTO-PROVISIONING) ---
const _ensureDoInFlightMap = new Map();

function isBasePackDeliveryOffice(officeRec) {
  if (!officeRec || typeof officeRec !== "object") return false;
  const idNum = Number(officeRec.id);
  return Boolean(
    officeRec._isBasePack || !Number.isFinite(idNum) || idNum <= 0
  );
}

function isBasePackRecord(rowOrId) {
  if (rowOrId === null || rowOrId === undefined) return false;
  if (typeof rowOrId === "object") {
    const idNum = Number(rowOrId.id);
    return Boolean(
      rowOrId._isBasePack ||
        (typeof rowOrId.id === "string" && rowOrId.id.startsWith("bp_")) ||
        !Number.isFinite(idNum) ||
        idNum <= 0
    );
  }
  const s = String(rowOrId);
  if (s.startsWith("bp_")) return true;
  const idNum = Number(s);
  return !Number.isFinite(idNum) || idNum <= 0;
}

function applyProvisionedDeliveryOffice(savedOffice, oldSyntheticId = null) {
  if (!savedOffice || !(Number(savedOffice.id) > 0)) return savedOffice;

  const pinNum = Number(savedOffice.pin || 0);
  if (oldSyntheticId !== null && oldSyntheticId !== undefined) {
    cachedDeliveryOffices = cachedDeliveryOffices.filter(
      (d) =>
        !(
          d &&
          d._isBasePack &&
          (Number(d.id) === Number(oldSyntheticId) ||
            (pinNum > 0 && Number(d.pin) === pinNum))
        )
    );
  }

  upsertLocalDeliveryOffice({ ...savedOffice, _isBasePack: false });

  // Re-point any in-memory base-pack rows under the old negative ID to the real office_id
  if (
    oldSyntheticId !== null &&
    oldSyntheticId !== undefined &&
    Number(oldSyntheticId) !== Number(savedOffice.id) &&
    Array.isArray(cachedPostOffices)
  ) {
    for (let i = 0; i < cachedPostOffices.length; i++) {
      const r = cachedPostOffices[i];
      if (r && Number(r.office_id) === Number(oldSyntheticId)) {
        r.office_id = Number(savedOffice.id);
        r.Office = savedOffice.office_name;
        r.Pin = savedOffice.pin;
      }
    }
  }

  if (typeof scheduleSyncMetaCatchup === "function") {
    scheduleSyncMetaCatchup("delivery_offices");
  }
  return getDeliveryOfficeById(savedOffice.id) || savedOffice;
}

async function ensureDeliveryOfficeProvisioned(officeRecOrName) {
  const rec =
    typeof officeRecOrName === "object"
      ? officeRecOrName
      : getDeliveryOfficeByName(officeRecOrName);
  if (!rec) {
    throw new Error(
      `Unknown Delivery Office "${
        typeof officeRecOrName === "string" ? officeRecOrName : ""
      }".`
    );
  }
  if (!isBasePackDeliveryOffice(rec)) return rec;

  const dc = Number(rec.district_code || 0);
  const pin = Number(rec.pin || 0);
  if (!dc || !pin) {
    throw new Error(
      `Cannot provision "${rec.office_name}": missing district or PIN.`
    );
  }

  const flightKey = `${dc}|${pin}`;
  if (_ensureDoInFlightMap.has(flightKey)) {
    return _ensureDoInFlightMap.get(flightKey);
  }

  const oldSyntheticId = rec.id;
  const promise = (async () => {
    try {
      await ensureSupabaseReady();
      const { data, error } = await supabaseClient.rpc(
        "ensure_delivery_office",
        {
          p_district_code: dc,
          p_pin: pin,
          p_office_name: rec.office_name,
          p_office_type: rec.office_type || "SO",
          p_division_name: rec.division_name || null,
          p_lat: rec.lat ?? null,
          p_lng: rec.lng ?? null,
        }
      );
      if (error) throw error;
      if (!data || !(Number(data.id) > 0)) {
        throw new Error("Could not provision Delivery Office.");
      }
      return applyProvisionedDeliveryOffice(data, oldSyntheticId);
    } finally {
      _ensureDoInFlightMap.delete(flightKey);
    }
  })();

  _ensureDoInFlightMap.set(flightKey, promise);
  return promise;
}

async function promoteBasePackPostOffice(rowOrId, targetPriority = null) {
  const row =
    typeof rowOrId === "object" && rowOrId !== null
      ? rowOrId
      : (cachedPostOffices || []).find((r) => String(r.id) === String(rowOrId));
  if (!row) throw new Error("Address record not found.");
  if (!isBasePackRecord(row)) return row;
  if (typeof isRecordReadOnly === "function" && isRecordReadOnly(row)) {
    throw new Error("This record is read-only.");
  }

  const officeRec =
    getDeliveryOfficeById(row.office_id) || getDeliveryOfficeByName(row.Office);
  const dc = Number(row.district_code || officeRec?.district_code || 0);
  const pin = Number(row.Pin || officeRec?.pin || 0);
  const offName = officeRec?.office_name || row.Office || "";
  const offType =
    officeRec?.office_type ||
    (detectOfficeType(offName) === "HO" ? "HO" : "SO");
  const prio =
    targetPriority !== null && targetPriority !== undefined
      ? Number(targetPriority)
      : Number(row.priority ?? 0);
  const oldTempId = String(row.id);

  await ensureSupabaseReady();
  const { data, error } = await supabaseClient.rpc(
    "promote_base_pack_post_office",
    {
      p_district_code: dc,
      p_pin: pin,
      p_office_name: offName,
      p_office_type: offType,
      p_address: row.Address,
      p_base_village_code: row.base_village_code
        ? Number(row.base_village_code)
        : null,
      p_priority: prio,
      p_division_name: row.division_name || officeRec?.division_name || null,
      p_lat: row.lat ?? officeRec?.lat ?? null,
      p_lng: row.lng ?? officeRec?.lng ?? null,
    }
  );
  if (error) throw error;
  if (!data?.row || !(Number(data.row.id) > 0)) {
    throw new Error("Could not promote base-pack address.");
  }

  if (data.office) {
    applyProvisionedDeliveryOffice(data.office, officeRec?.id);
  }

  // Remove old synthetic placeholder if still present & upsert live Supabase row
  const staleIdx = cachedPostOffices.findIndex(
    (r) => r && String(r.id) === oldTempId
  );
  if (staleIdx > -1) {
    cachedPostOffices.splice(staleIdx, 1);
    searchIndexMap.delete(oldTempId);
  }

  upsertLocalPostOffice({
    ...data.row,
    _isBasePack: false,
    subdistrict: row.subdistrict || "",
    lat: row.lat ?? null,
    lng: row.lng ?? null,
  });

  if (typeof scheduleSyncMetaCatchup === "function") {
    scheduleSyncMetaCatchup("post_offices");
  }

  return (
    cachedPostOffices.find((r) => String(r.id) === String(data.row.id)) ||
    data.row
  );
}

async function promoteBasePackPostOfficesBatch(officeRecOrName, items = []) {
  const rec =
    typeof officeRecOrName === "object"
      ? officeRecOrName
      : getDeliveryOfficeByName(officeRecOrName);
  if (!rec) throw new Error("Delivery Office not found.");
  if (!Array.isArray(items) || items.length === 0) {
    return { office: rec, promotedByTempId: new Map(), promotedRows: [] };
  }

  const dc = Number(rec.district_code || items[0]?.row?.district_code || 0);
  const pin = Number(rec.pin || items[0]?.row?.Pin || 0);
  const payloadItems = items.map(({ row, priority }) => ({
    temp_id: String(row.id),
    address: row.Address,
    base_village_code: row.base_village_code
      ? Number(row.base_village_code)
      : null,
    priority:
      priority !== null && priority !== undefined
        ? Number(priority)
        : Number(row.priority ?? 0),
  }));

  await ensureSupabaseReady();
  const { data, error } = await supabaseClient.rpc(
    "promote_base_pack_post_offices_batch",
    {
      p_district_code: dc,
      p_pin: pin,
      p_office_name: rec.office_name,
      p_office_type: rec.office_type || "SO",
      p_items: payloadItems,
      p_division_name: rec.division_name || null,
      p_lat: rec.lat ?? null,
      p_lng: rec.lng ?? null,
    }
  );
  if (error) throw error;

  const liveOffice = data?.office
    ? applyProvisionedDeliveryOffice(data.office, rec.id)
    : rec;

  const srcByTempId = new Map();
  items.forEach(({ row }) => srcByTempId.set(String(row.id), row));

  const promotedByTempId = new Map();
  const promotedRows = [];
  const returnedList = Array.isArray(data?.rows) ? data.rows : [];

  for (let i = 0; i < returnedList.length; i++) {
    const entry = returnedList[i];
    const saved = entry?.row;
    const tempId = String(entry?.temp_id || "");
    if (!saved || !(Number(saved.id) > 0)) continue;

    const srcRow = srcByTempId.get(tempId);
    const liveRow = hydratePostOfficeRow({
      ...serializePostOfficeRow(saved),
      _isBasePack: false,
      subdistrict: srcRow?.subdistrict || "",
      lat: srcRow?.lat ?? null,
      lng: srcRow?.lng ?? null,
    });

    const staleIdx = tempId
      ? cachedPostOffices.findIndex((r) => r && String(r.id) === tempId)
      : -1;
    const existingLiveIdx = cachedPostOffices.findIndex(
      (r) => r && String(r.id) === String(liveRow.id)
    );

    if (existingLiveIdx > -1) {
      cachedPostOffices[existingLiveIdx] = liveRow;
      if (staleIdx > -1 && staleIdx !== existingLiveIdx) {
        cachedPostOffices.splice(staleIdx, 1);
      }
    } else if (staleIdx > -1) {
      cachedPostOffices[staleIdx] = liveRow;
    } else {
      cachedPostOffices.push(liveRow);
    }

    if (tempId) searchIndexMap.delete(tempId);
    updateSearchIndexRow(liveRow);

    const rawSlim = serializePostOfficeRow(liveRow);
    const rawIdx = supabasePostOfficesRaw.findIndex(
      (r) => String(r.id) === String(rawSlim.id)
    );
    if (rawIdx > -1) supabasePostOfficesRaw[rawIdx] = rawSlim;
    else supabasePostOfficesRaw.push(rawSlim);

    if (tempId) promotedByTempId.set(tempId, liveRow);
    promotedRows.push(liveRow);
  }

  persistPostOfficeCache();
  scheduleLocalUiRefresh();
  if (typeof scheduleSyncMetaCatchup === "function") {
    scheduleSyncMetaCatchup("post_offices");
  }

  return { office: liveOffice, promotedByTempId, promotedRows };
}

// --- DATA FETCHING & STATS ---
function isScopedSyncMetaDirty(localMeta, serverMeta, tableName, dcs) {
  if (!serverMeta) return true;
  if (Array.isArray(dcs) && dcs.length > 0) {
    let anyScopedOnServer = false;
    for (let i = 0; i < dcs.length; i++) {
      const k = `d:${dcs[i]}:${tableName}`;
      if (serverMeta[k] !== undefined) {
        anyScopedOnServer = true;
        if (localMeta[k] !== serverMeta[k]) return true;
      }
    }
    if (anyScopedOnServer) return false;
    return localMeta.cocoon_sig !== dcs.join(",");
  }
  return (
    serverMeta[tableName] === undefined ||
    localMeta[tableName] !== serverMeta[tableName]
  );
}

function saveScopedSyncMetaVersions(updatedMeta, serverMeta, tableName, dcs) {
  if (!serverMeta) return;
  if (serverMeta[tableName] !== undefined) {
    updatedMeta[tableName] = serverMeta[tableName];
  }
  if (Array.isArray(dcs)) {
    for (let i = 0; i < dcs.length; i++) {
      const k = `d:${dcs[i]}:${tableName}`;
      if (serverMeta[k] !== undefined) {
        updatedMeta[k] = serverMeta[k];
      }
    }
  }
}

async function fetchAllPostOffices(forceSync = false, options = {}) {
  const fullRebuild = Boolean(options?.full);

  if (!forceSync && !fullRebuild) {
    if (cachedPostOffices && cachedPostOffices.length > 0) {
      const runInBg =
        window.requestIdleCallback || ((cb) => setTimeout(cb, 300));
      runInBg(async () => {
        const dcs = getActiveCocoonDistricts();
        if (dcs.some((dc) => !loadedDistrictPacksMap.has(dc))) {
          await ensureActiveCocoonPacksLoaded(false);
          if (loadedDistrictPacksMap.size > 0) {
            rebuildMergedCocoonData();
            initializeSearchAndRender(true);
          }
        }
        fetchFromServerBackground(false, false);
        if (navigator.onLine) initRealtimeSync();
      });
      return true;
    }

    loadOfficeStaffFromCache();
    let localRawRows = null;
    const cachedDataString = localStorage.getItem("dakmitra_offline_db");
    if (cachedDataString) {
      try {
        const parsed = JSON.parse(cachedDataString);
        if (Array.isArray(parsed)) localRawRows = parsed;
      } catch (e) {
        console.error("Local cache corrupted, checking IndexedDB.");
      }
    }
    if (!localRawRows && typeof dmCacheGet === "function") {
      try {
        const idbRows = await dmCacheGet("supabase_post_offices_v1");
        if (Array.isArray(idbRows)) localRawRows = idbRows;
      } catch (_) {}
    }

    const dcs = getActiveCocoonDistricts();
    if (dcs.length > 0) {
      await ensureActiveCocoonPacksLoaded(false);
    }

    if (localRawRows || loadedDistrictPacksMap.size > 0) {
      supabasePostOfficesRaw = Array.isArray(localRawRows)
        ? localRawRows.filter((r) => r && !r._isBasePack)
        : [];
      rebuildMergedCocoonData();
      if (cachedPostOffices.length > 0) {
        initializeSearchAndRender();
        const runInBg =
          window.requestIdleCallback || ((cb) => setTimeout(cb, 300));
        runInBg(() => {
          fetchFromServerBackground(false, false);
          if (navigator.onLine) initRealtimeSync();
        });
        return true;
      }
    }
  }

  return await fetchFromServerBackground(forceSync || fullRebuild, fullRebuild);
}

async function fetchFromServerBackground(force = false, fullRebuild = false) {
  if (!navigator.onLine) {
    console.log("Offline mode: Skipping background sync.");
    if (!cachedPostOffices || cachedPostOffices.length === 0) {
      document.getElementById(
        "results-display-area"
      ).innerHTML = `<ul class="list-container"><li class="list-empty" style="color: #ef4444;">Offline mode active. No cached data available.</li></ul>`;
    }
    return false;
  }

  if (!supabaseClient) initSupabaseClient();
  if (!supabaseClient) return false;

  if (!force && _syncInFlightPromise) {
    return _syncInFlightPromise;
  }

  const runSync = async () => {
    try {
      const localMeta = getLocalSyncMeta();
      const serverMeta = await fetchServerSyncMeta(force);
      const dcs =
        typeof getSyncCocoonDistricts === "function"
          ? getSyncCocoonDistricts()
          : typeof getActiveCocoonDistricts === "function"
          ? getActiveCocoonDistricts()
          : [];
      const cocoonSig = dcs.join(",");
      const cocoonChanged = Boolean(
        cocoonSig && localMeta.cocoon_sig && localMeta.cocoon_sig !== cocoonSig
      );
      const effFullRebuild = fullRebuild || cocoonChanged;

      const updatedMeta = { ...localMeta };
      if (cocoonSig) updatedMeta.cocoon_sig = cocoonSig;

      // 0. Sync global Hub Routing Bundle (all active hubs, areas, district mappings, Non-TD parents)
      const needHubRouting =
        effFullRebuild ||
        !hubRoutingBundle ||
        !serverMeta ||
        serverMeta.hub_routing === undefined ||
        localMeta.hub_routing !== serverMeta.hub_routing;

      let routingOrPacksChanged = false;
      if (needHubRouting) {
        const prevVer = hubRoutingBundle?.version;
        const ok = await fetchHubRoutingBundleBackground();
        if (ok) {
          if (serverMeta && serverMeta.hub_routing !== undefined) {
            updatedMeta.hub_routing = serverMeta.hub_routing;
          }
          if (hubRoutingBundle?.version !== prevVer) {
            routingOrPacksChanged = true;
          }
        }
      }

      // Ensure static packs for active cocoon districts are loaded into memory/IndexedDB
      const needPacks =
        dcs.length > 0 &&
        (effFullRebuild ||
          routingOrPacksChanged ||
          dcs.some((dc) => !loadedDistrictPacksMap.has(dc)));
      if (needPacks) {
        await ensureActiveCocoonPacksLoaded(effFullRebuild);
        routingOrPacksChanged = true;
      }

      const hasAnyMergeDistrict = dcs.some(
        (dc) => getDistrictBasePackMode(dc) === "MERGE"
      );

      const hasNormalizedPoCache =
        (supabasePostOfficesRaw.length > 0 &&
          supabasePostOfficesRaw.every(
            (row) =>
              row &&
              row.office_id !== undefined &&
              row.office_id !== null &&
              Object.prototype.hasOwnProperty.call(row, "inserted_at") &&
              Object.prototype.hasOwnProperty.call(row, "address_updated_at")
          )) ||
        (hasAnyMergeDistrict &&
          cocoonSig &&
          localMeta.cocoon_sig === cocoonSig);

      const hasLocalPoCache =
        hasNormalizedPoCache &&
        (Boolean(localMeta.po_cursor) ||
          Boolean(localStorage.getItem("dakmitra_offline_db")));
      const hasLocalOfficesCache =
        localStorage.getItem(DELIVERY_OFFICES_CACHE_KEY) !== null &&
        (supabaseDeliveryOfficesRaw.length > 0 || hasAnyMergeDistrict) &&
        supabaseDeliveryOfficesRaw.every(
          (row) =>
            row && Object.prototype.hasOwnProperty.call(row, "is_home_hub")
        );
      const hasLocalBranchStaffCache =
        localStorage.getItem(BRANCH_OFFICE_STAFF_CACHE_KEY) !== null;
      const hasLocalDupResCache =
        localStorage.getItem(DUPLICATE_RESOLUTIONS_CACHE_KEY) !== null;
      const hasLocalRefIndexCache =
        localStorage.getItem(POST_OFFICE_REF_INDEX_CACHE_KEY) !== null;
      const hasLocalMnemonicsCache =
        localStorage.getItem(OFFICE_MNEMONICS_CACHE_KEY) !== null;
      const hasLocalPoDetailsCache =
        localStorage.getItem(PO_DETAILS_CACHE_KEY) !== null;

      const needDeliveryOffices =
        effFullRebuild ||
        !hasLocalOfficesCache ||
        isScopedSyncMetaDirty(localMeta, serverMeta, "delivery_offices", dcs);

      const hardDeleteChanged =
        Boolean(serverMeta) &&
        (dcs.length > 0
          ? dcs.some((dc) => {
              const k = `d:${dc}:post_offices_hard_delete`;
              return (
                serverMeta[k] !== undefined && localMeta[k] !== serverMeta[k]
              );
            })
          : serverMeta.post_offices_hard_delete !== undefined &&
            localMeta.post_offices_hard_delete !==
              serverMeta.post_offices_hard_delete);

      const needPostOffices =
        force ||
        effFullRebuild ||
        hardDeleteChanged ||
        !hasLocalPoCache ||
        !localMeta.po_cursor ||
        isScopedSyncMetaDirty(localMeta, serverMeta, "post_offices", dcs);

      const needBranchStaff =
        effFullRebuild ||
        !hasLocalBranchStaffCache ||
        !serverMeta ||
        serverMeta.branch_office_staff === undefined ||
        localMeta.branch_office_staff !== serverMeta.branch_office_staff;

      const needDupRes =
        effFullRebuild ||
        !hasLocalDupResCache ||
        !serverMeta ||
        serverMeta.duplicate_resolutions === undefined ||
        localMeta.duplicate_resolutions !== serverMeta.duplicate_resolutions;

      const needRefIndex =
        effFullRebuild ||
        needPostOffices ||
        !hasLocalRefIndexCache ||
        !serverMeta ||
        serverMeta.upload_batches === undefined ||
        localMeta.upload_batches !== serverMeta.upload_batches;

      const needMnemonics =
        effFullRebuild ||
        !hasLocalMnemonicsCache ||
        !serverMeta ||
        serverMeta.office_mnemonics === undefined ||
        localMeta.office_mnemonics !== serverMeta.office_mnemonics;

      const needPoDetails =
        effFullRebuild ||
        !hasLocalPoDetailsCache ||
        !serverMeta ||
        serverMeta.post_office_details === undefined ||
        localMeta.post_office_details !== serverMeta.post_office_details;

      let officesOrPoChanged = routingOrPacksChanged;
      let refIndexChanged = false;
      let mnemonicsChanged = false;

      // 1. Always sync delivery_offices BEFORE post_offices so office_id hydration has fresh Office/Pin
      if (needDeliveryOffices) {
        const prevOffJson = localStorage.getItem(DELIVERY_OFFICES_CACHE_KEY);
        const officesOk = await fetchDeliveryOfficesBackground(false);
        if (officesOk) {
          if (
            localStorage.getItem(DELIVERY_OFFICES_CACHE_KEY) !== prevOffJson
          ) {
            officesOrPoChanged = true;
          }
          saveScopedSyncMetaVersions(
            updatedMeta,
            serverMeta,
            "delivery_offices",
            dcs
          );
        }
      }

      // 2. Sync post_offices: Incremental Delta Sync when cached, Full Sync on first load / hard-delete / cocoon switch
      if (needPostOffices) {
        const cursorMs = localMeta.po_cursor
          ? Date.parse(localMeta.po_cursor)
          : NaN;
        const canUseDeltaSync =
          !effFullRebuild &&
          !hardDeleteChanged &&
          hasLocalPoCache &&
          Number.isFinite(cursorMs) &&
          cursorMs > 0;

        if (canUseDeltaSync) {
          const sinceIso = new Date(
            Math.max(0, cursorMs - POST_OFFICE_DELTA_OVERLAP_MS)
          ).toISOString();
          let deltaRows = [];
          let from = 0;
          const batchSize = 1000;

          while (true) {
            let q = supabaseClient
              .from("post_offices")
              .select(POST_OFFICE_DELTA_SELECT_COLUMNS)
              .gte("row_updated_at", sinceIso);
            if (dcs.length > 0) q = q.in("district_code", dcs);
            const { data, error } = await q
              .order("row_updated_at", { ascending: true })
              .order("id", { ascending: true })
              .range(from, from + batchSize - 1);

            if (error) throw error;
            if (!data || data.length === 0) break;

            deltaRows = deltaRows.concat(data);
            if (data.length < batchSize) break;
            from += batchSize;
          }

          if (deltaRows.length > 0) {
            if (typeof trackUsageMetric === "function") {
              trackUsageMetric(
                "server_reads",
                1,
                Math.max(1, Math.round(JSON.stringify(deltaRows).length / 1024))
              );
            }

            const byId = new Map();
            for (let i = 0; i < supabasePostOfficesRaw.length; i++) {
              byId.set(String(supabasePostOfficesRaw[i].id), i);
            }

            let deltaChanged = false;
            let maxCursorMs = cursorMs;
            let maxCursorIso = localMeta.po_cursor;

            for (let i = 0; i < deltaRows.length; i++) {
              const raw = deltaRows[i];
              const rowTs = Date.parse(raw.row_updated_at || "");
              if (Number.isFinite(rowTs) && rowTs >= maxCursorMs) {
                maxCursorMs = rowTs;
                maxCursorIso = raw.row_updated_at;
              }

              const idKey = String(raw.id);
              const existingIdx = byId.get(idKey);

              if (raw.is_deleted === true) {
                if (existingIdx !== undefined) {
                  supabasePostOfficesRaw[existingIdx] = null;
                  byId.delete(idKey);
                  deltaChanged = true;
                }
                continue;
              }

              const slim = serializePostOfficeRow(raw);

              if (existingIdx !== undefined) {
                const prev = supabasePostOfficesRaw[existingIdx];
                if (
                  prev.Address !== slim.Address ||
                  Number(prev.office_id) !== Number(slim.office_id) ||
                  Number(prev.priority) !== Number(slim.priority) ||
                  Number(prev.district_code || 0) !==
                    Number(slim.district_code || 0) ||
                  prev.inserted_at !== slim.inserted_at ||
                  prev.address_updated_at !== slim.address_updated_at
                ) {
                  supabasePostOfficesRaw[existingIdx] = slim;
                  deltaChanged = true;
                }
              } else {
                byId.set(idKey, supabasePostOfficesRaw.length);
                supabasePostOfficesRaw.push(slim);
                deltaChanged = true;
              }
            }

            if (deltaChanged) {
              supabasePostOfficesRaw = supabasePostOfficesRaw.filter(Boolean);
              rebuildMergedCocoonData();
              persistPostOfficeCache();
              officesOrPoChanged = true;
            }
            updatedMeta.po_cursor = maxCursorIso;
          }
        } else {
          let allRows = [];
          let from = 0;
          const batchSize = 1000;

          while (true) {
            let q = supabaseClient
              .from("post_offices")
              .select(POST_OFFICE_SELECT_COLUMNS)
              .eq("is_deleted", false);
            if (dcs.length > 0) q = q.in("district_code", dcs);
            const { data, error } = await q
              .order("id", { ascending: true })
              .range(from, from + batchSize - 1);

            if (error) throw error;
            if (!data || data.length === 0) break;

            allRows = allRows.concat(data);
            if (data.length < batchSize) break;
            from += batchSize;
          }

          if (
            allRows.length === 0 &&
            supabasePostOfficesRaw.length > 0 &&
            !cocoonChanged
          ) {
            const { data: sessionData } =
              await supabaseClient.auth.getSession();
            if (!sessionData?.session) {
              console.warn("Skipping empty DB overwrite: no active session.");
              return false;
            }
          }

          let maxCursorMs = 0;
          let maxCursorIso = null;
          for (let i = 0; i < allRows.length; i++) {
            const ts = Date.parse(allRows[i].row_updated_at || "");
            if (Number.isFinite(ts) && ts >= maxCursorMs) {
              maxCursorMs = ts;
              maxCursorIso = allRows[i].row_updated_at;
            }
          }

          const slimRows = allRows.map(serializePostOfficeRow);
          const newJson = JSON.stringify(slimRows);
          const oldJson = localStorage.getItem("dakmitra_offline_db");
          if (typeof trackUsageMetric === "function") {
            trackUsageMetric(
              "server_reads",
              1,
              Math.max(1, Math.round(newJson.length / 1024))
            );
          }

          if (
            newJson !== oldJson ||
            !hasNormalizedPoCache ||
            effFullRebuild ||
            routingOrPacksChanged
          ) {
            supabasePostOfficesRaw = slimRows;
            rebuildMergedCocoonData();
            persistPostOfficeCache();
            officesOrPoChanged = true;
          }

          updatedMeta.po_cursor = maxCursorIso || new Date().toISOString();
        }

        saveScopedSyncMetaVersions(
          updatedMeta,
          serverMeta,
          "post_offices",
          dcs
        );
        saveScopedSyncMetaVersions(
          updatedMeta,
          serverMeta,
          "post_offices_hard_delete",
          dcs
        );
      } else if (routingOrPacksChanged) {
        rebuildMergedCocoonData();
      }

      // 3. Sync sparse branch_office_staff (~293 rows instead of 4,556)
      if (needBranchStaff) {
        const branchOk = await fetchBranchOfficeStaffBackground();
        if (
          branchOk &&
          serverMeta &&
          serverMeta.branch_office_staff !== undefined
        ) {
          updatedMeta.branch_office_staff = serverMeta.branch_office_staff;
        }
      }

      // 4. Sync cross-office duplicate resolutions (sync_meta gated)
      if (needDupRes) {
        const dupOk = await fetchDuplicateResolutionsBackground();
        if (
          dupOk &&
          serverMeta &&
          serverMeta.duplicate_resolutions !== undefined
        ) {
          updatedMeta.duplicate_resolutions = serverMeta.duplicate_resolutions;
        }
      }

      // 5. Sync compact reference-file index (sync_meta gated)
      if (needRefIndex) {
        const prevRefJson = localStorage.getItem(
          POST_OFFICE_REF_INDEX_CACHE_KEY
        );
        const refOk = await fetchPostOfficeRefIndexBackground(false);
        if (refOk) {
          if (
            localStorage.getItem(POST_OFFICE_REF_INDEX_CACHE_KEY) !==
            prevRefJson
          ) {
            refIndexChanged = true;
          }
          if (serverMeta && serverMeta.upload_batches !== undefined) {
            updatedMeta.upload_batches = serverMeta.upload_batches;
          }
        }
      }

      // 6. Sync shared office mnemonics (sync_meta gated, offline-first)
      if (needMnemonics) {
        const prevMnJson = localStorage.getItem(OFFICE_MNEMONICS_CACHE_KEY);
        const mnOk = await fetchOfficeMnemonicsBackground(false);
        if (mnOk) {
          if (localStorage.getItem(OFFICE_MNEMONICS_CACHE_KEY) !== prevMnJson) {
            mnemonicsChanged = true;
          }
          if (serverMeta && serverMeta.office_mnemonics !== undefined) {
            updatedMeta.office_mnemonics = serverMeta.office_mnemonics;
          }
        }
      }

      // 7. Sync sparse post_office_details (sync_meta gated)
      if (needPoDetails) {
        const detailsOk = await fetchPostOfficeDetailsBackground();
        if (
          detailsOk &&
          serverMeta &&
          serverMeta.post_office_details !== undefined
        ) {
          updatedMeta.post_office_details = serverMeta.post_office_details;
        }
      }

      if (serverMeta) {
        saveLocalSyncMeta(updatedMeta);
      }

      // Single consolidated in-place patch after all changed tables finish syncing
      if (officesOrPoChanged) {
        initializeSearchAndRender(true);
        scheduleBootSnapshotSave();
        if (typeof onLearnDatabaseUpdated === "function") {
          onLearnDatabaseUpdated();
        }
      } else if (refIndexChanged && cachedPostOffices.length > 0) {
        scheduleBootSnapshotSave();
        refreshSearchInPlace(true);
        refreshDirectoryInPlace();
      }

      if (mnemonicsChanged && typeof onOfficeMnemonicsUpdated === "function") {
        onOfficeMnemonicsUpdated();
      }

      lastServerSyncCheckAt = Date.now();
      return true;
    } catch (error) {
      console.error("Background sync failed:", error);
      return false;
    } finally {
      _syncInFlightPromise = null;
    }
  };

  _syncInFlightPromise = runSync();
  return _syncInFlightPromise;
}

// --- SMART 3-DIGIT PIN SUFFIX & DELIVERY OFFICE INDEX ---
let pinSuffixToOfficeMap = new Map();
let pinSuffixToOfficesMap = new Map();
let cachedDeliveryOfficesSummary = [];
window.activeCleanSearchQuery = "";
window.activeSmartOfficeFilter = null;

function buildPinSuffixIndex() {
  pinSuffixToOfficeMap.clear();
  pinSuffixToOfficesMap.clear();
  cachedDeliveryOfficesSummary = [];
  if (!cachedPostOffices || cachedPostOffices.length === 0) return;

  const officesMap = new Map();
  const fastOfficeLookup = new Map();

  for (let i = 0; i < cachedPostOffices.length; i++) {
    const row = cachedPostOffices[i];
    const fastKey =
      row.office_id !== undefined && row.office_id !== null
        ? row.office_id
        : row.Office;
    let entry = fastKey ? fastOfficeLookup.get(fastKey) : null;

    if (entry) {
      entry.count++;
      continue;
    }

    const pinStr = row.Pin ? String(row.Pin).trim() : "";
    const rawOffice = row.Office
      ? String(row.Office).trim().replace(/\s+/g, " ")
      : "";
    if (!rawOffice) continue;

    const key = normalizeOfficeKey(rawOffice);
    entry = officesMap.get(key);
    if (!entry) {
      const doRec =
        getDeliveryOfficeById(row.office_id) ||
        getDeliveryOfficeByName(rawOffice);
      entry = {
        office: rawOffice,
        officeLower: rawOffice.toLowerCase(),
        officeCore: stripPostalSuffixes(rawOffice),
        officePhonetic: postalPhoneticKey(rawOffice),
        officeSkeleton: postalPhoneticSkeleton(rawOffice),
        pin: pinStr,
        pinLower: pinStr.toLowerCase(),
        district_code:
          Number(row.district_code || doRec?.district_code || 0) || null,
        division_name: row.division_name || doRec?.division_name || "",
        lat: doRec?.lat ?? null,
        lng: doRec?.lng ?? null,
        count: 0,
      };
      officesMap.set(key, entry);
    }
    entry.count++;
    if (!entry.pin && pinStr) {
      entry.pin = pinStr;
      entry.pinLower = pinStr.toLowerCase();
    }
    if (fastKey) fastOfficeLookup.set(fastKey, entry);
  }

  // Include Home Hubs & zero-address Delivery Offices in active cocoon
  if (Array.isArray(cachedDeliveryOffices)) {
    for (let i = 0; i < cachedDeliveryOffices.length; i++) {
      const d = cachedDeliveryOffices[i];
      if (!d || !d.office_name) continue;
      const key = d.office_key || normalizeOfficeKey(d.office_name);
      if (officesMap.has(key)) continue;
      if (
        !d.is_home_hub &&
        !isSortingHubType(d.office_type) &&
        !d._isBasePack
      ) {
        continue;
      }
      const pinStr = d.pin ? String(d.pin).trim() : "";
      officesMap.set(key, {
        office: d.office_name,
        officeLower: d.office_name.toLowerCase(),
        officeCore: stripPostalSuffixes(d.office_name),
        officePhonetic: postalPhoneticKey(d.office_name),
        officeSkeleton: postalPhoneticSkeleton(d.office_name),
        pin: pinStr,
        pinLower: pinStr.toLowerCase(),
        district_code: Number(d.district_code || 0) || null,
        division_name: d.division_name || "",
        lat: d.lat ?? null,
        lng: d.lng ?? null,
        count: 0,
        isHomeHub: Boolean(d.is_home_hub),
      });
    }
  }

  cachedDeliveryOfficesSummary = Array.from(officesMap.values());

  // Build 3-digit PIN suffix map: auto-filter only when suffix is unique inside active cocoon
  for (let i = 0; i < cachedDeliveryOfficesSummary.length; i++) {
    const item = cachedDeliveryOfficesSummary[i];
    if (item.isHomeHub) continue;
    if (item.pin && /^\d{6}$/.test(item.pin)) {
      const suffix = item.pin.slice(-3);
      let list = pinSuffixToOfficesMap.get(suffix);
      if (!list) {
        list = [];
        pinSuffixToOfficesMap.set(suffix, list);
      }
      if (!list.includes(item.office)) list.push(item.office);
    }
  }
  pinSuffixToOfficesMap.forEach((list, suffix) => {
    if (list.length === 1) {
      pinSuffixToOfficeMap.set(suffix, list[0]);
    }
  });
}

// --- CACHED FUSE.JS INSTANCES & DEFAULT SORTED LISTS ---
const fuseInstanceCache = new Map();
let cachedDefaultRecentResults = null;
let cachedDefaultPriorityResults = null;

function clearDefaultResultsCache() {
  cachedDefaultRecentResults = null;
  cachedDefaultPriorityResults = null;
}

function clearFuseCache() {
  fuseInstanceCache.clear();
  clearDefaultResultsCache();
}

function getDefaultSortedResults(sortByRecent = false) {
  if (sortByRecent) {
    if (!cachedDefaultRecentResults) {
      const rows = cachedPostOffices || [];
      const res = new Array(rows.length);
      for (let i = 0; i < rows.length; i++) {
        const r = rows[i];
        res[i] = {
          item: r,
          matches: [],
          _ts: getRowRecentTs(r),
          _id: Number(r?.id) || 0,
        };
      }
      res.sort((a, b) => b._ts - a._ts || b._id - a._id);
      cachedDefaultRecentResults = res;
    }
    return cachedDefaultRecentResults;
  }
  if (!cachedDefaultPriorityResults) {
    cachedDefaultPriorityResults = (cachedPostOffices || [])
      .map((item) => ({ item, matches: [] }))
      .sort((a, b) => compareByPriorityOnly(a.item, b.item));
  }
  return cachedDefaultPriorityResults;
}

function getCachedFuseInstance(filterVal, isNumericSearch) {
  if (!window.Fuse) return null;
  const cacheKey = `${filterVal}|${isNumericSearch ? "num" : "txt"}`;
  let instance = fuseInstanceCache.get(cacheKey);
  if (instance) return instance;

  let keysToSearch = ["Address", "Office", "Pin"];
  if (filterVal === "address") keysToSearch = ["Address"];
  if (filterVal === "office") keysToSearch = ["Office"];
  if (filterVal === "pin") keysToSearch = ["Pin"];

  instance = new Fuse(cachedPostOffices, {
    keys: keysToSearch,
    threshold: isNumericSearch ? 0.0 : 0.3,
    ignoreLocation: isNumericSearch ? true : false,
    location: 0,
    distance: 100,
    includeMatches: false,
    includeScore: true,
    getFn: (obj, path) => {
      const value = obj[path];
      return value === null || value === undefined ? "" : String(value);
    },
  });
  fuseInstanceCache.set(cacheKey, instance);
  return instance;
}

// --- PRECOMPUTED SEARCH & PRIORITY INDEX (ZERO-LAG MOBILE RANKING) ---
let searchIndexMap = new Map();

function parseTimestampMs(val) {
  if (!val) return 0;
  if (typeof val === "number") return Number.isFinite(val) ? val : 0;
  if (typeof val === "string" && val.length >= 19) {
    const isUtc =
      val.charCodeAt(val.length - 1) === 90 || val.endsWith("+00:00");
    if (
      isUtc &&
      val.charCodeAt(4) === 45 &&
      val.charCodeAt(7) === 45 &&
      (val.charCodeAt(10) === 84 || val.charCodeAt(10) === 32)
    ) {
      let y =
        (val.charCodeAt(0) - 48) * 1000 +
        (val.charCodeAt(1) - 48) * 100 +
        (val.charCodeAt(2) - 48) * 10 +
        (val.charCodeAt(3) - 48);
      const m = (val.charCodeAt(5) - 48) * 10 + (val.charCodeAt(6) - 48);
      const d = (val.charCodeAt(8) - 48) * 10 + (val.charCodeAt(9) - 48);
      const hh = (val.charCodeAt(11) - 48) * 10 + (val.charCodeAt(12) - 48);
      const mm = (val.charCodeAt(14) - 48) * 10 + (val.charCodeAt(15) - 48);
      const ss = (val.charCodeAt(17) - 48) * 10 + (val.charCodeAt(18) - 48);

      if (y >= 1970 && m >= 1 && m <= 12 && d >= 1 && d <= 31) {
        let fracMs = 0;
        if (val.length > 20 && val.charCodeAt(19) === 46) {
          const d1 = val.charCodeAt(20) - 48;
          const d2 = val.length > 21 ? val.charCodeAt(21) - 48 : -1;
          const d3 = val.length > 22 ? val.charCodeAt(22) - 48 : -1;
          if (d1 >= 0 && d1 <= 9) fracMs += d1 * 100;
          if (d2 >= 0 && d2 <= 9) fracMs += d2 * 10;
          if (d3 >= 0 && d3 <= 9) fracMs += d3;
        }
        if (m <= 2) y -= 1;
        const era = Math.floor(y / 400);
        const yoe = y - era * 400;
        const doy = Math.floor((153 * (m + (m > 2 ? -3 : 9)) + 2) / 5) + d - 1;
        const doe =
          yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
        const days = era * 146097 + doe - 719468;
        const total = (((days * 24 + hh) * 60 + mm) * 60 + ss) * 1000 + fracMs;
        if (Number.isFinite(total)) return total;
      }
    }
  }
  const ms = Date.parse(val);
  return Number.isFinite(ms) ? ms : 0;
}

function createSearchMeta(row) {
  const addrRaw = String(row.Address || "").trim();
  const offRaw = String(row.Office || "").trim();
  const officeType = detectOfficeType(addrRaw);
  const isPriority = Number(row.priority) >= 1;
  const isUnverified = isUnverifiedRecord(row);
  const effectivePriority = getEffectivePriority(row);
  const recentActivityTs = Math.max(
    parseTimestampMs(row.inserted_at),
    parseTimestampMs(row.address_updated_at)
  );
  const numericId =
    row.id !== undefined && row.id !== null && row.id !== ""
      ? Number(row.id)
      : NaN;

  const addrCore = stripPostalSuffixes(addrRaw);
  const addrWords = addrCore ? addrCore.split(" ") : [];
  const addrWordPhonetics = [];
  for (let i = 0; i < addrWords.length; i++) {
    const pk = postalPhoneticKey(addrWords[i]);
    if (pk) addrWordPhonetics.push(pk);
  }

  const officeCore = stripPostalSuffixes(offRaw);
  const officeWords = officeCore ? officeCore.split(" ") : [];
  const officeWordPhonetics = [];
  for (let i = 0; i < officeWords.length; i++) {
    const pk = postalPhoneticKey(officeWords[i]);
    if (pk) officeWordPhonetics.push(pk);
  }

  return {
    officeType,
    isPriority,
    isUnverified,
    effectivePriority,
    recentActivityTs,
    numericId,
    addrLower: addrRaw.toLowerCase(),
    addrCore,
    addrWords,
    addrPhonetic: postalPhoneticKey(addrRaw),
    addrNoNasal: stripPhoneticNasals(postalPhoneticKey(addrRaw)),
    addrSkeleton: postalPhoneticSkeleton(addrRaw),
    addrWordPhonetics,
    officeLower: offRaw.toLowerCase(),
    officeCore,
    officeWords,
    officePhonetic: postalPhoneticKey(offRaw),
    officeNoNasal: stripPhoneticNasals(postalPhoneticKey(offRaw)),
    officeSkeleton: postalPhoneticSkeleton(offRaw),
    officeWordPhonetics,
  };
}

const _rowRecentTsCache = new WeakMap();
let _searchIndexWarmSeq = 0;

function getRowRecentTs(row) {
  if (!row) return 0;
  let ts = _rowRecentTsCache.get(row);
  if (ts !== undefined) return ts;
  ts = Math.max(
    parseTimestampMs(row.inserted_at),
    parseTimestampMs(row.address_updated_at)
  );
  _rowRecentTsCache.set(row, ts);
  return ts;
}

function warmSearchIndexInBackground() {
  const seq = ++_searchIndexWarmSeq;
  const rows = cachedPostOffices;
  if (!rows || rows.length === 0) return;

  let i = 0;
  const CHUNK_SIZE = 20;
  const schedule = window.requestIdleCallback
    ? (fn) => window.requestIdleCallback(fn)
    : (fn) => setTimeout(() => fn({ timeRemaining: () => 6 }), 40);

  function step(deadline) {
    if (seq !== _searchIndexWarmSeq || rows !== cachedPostOffices) return;
    const startMs = performance.now();
    let count = 0;
    while (i < rows.length) {
      const row = rows[i++];
      if (row && row.id !== undefined && row.id !== null) {
        const key = String(row.id);
        if (!searchIndexMap.has(key)) {
          searchIndexMap.set(key, createSearchMeta(row));
        }
      }
      count++;
      if (
        count >= CHUNK_SIZE ||
        (deadline &&
          typeof deadline.timeRemaining === "function" &&
          deadline.timeRemaining() <= 8) ||
        performance.now() - startMs >= 6
      ) {
        break;
      }
    }
    if (i < rows.length) schedule(step);
  }

  schedule(step);
}

function buildSearchIndex() {
  clearFuseCache();
  searchIndexMap.clear();
  warmSearchIndexInBackground();
}

function updateSearchIndexRow(row) {
  if (!row || row.id === undefined || row.id === null) return;
  searchIndexMap.set(String(row.id), createSearchMeta(row));
  clearFuseCache();
}

function getSearchMeta(row) {
  if (!row) return null;
  const key = String(row.id);
  let meta = searchIndexMap.get(key);
  if (!meta) {
    meta = createSearchMeta(row);
    if (row.id !== undefined && row.id !== null) {
      searchIndexMap.set(key, meta);
    }
  }
  return meta;
}

function compareByPriorityOnly(aRow, bRow) {
  const aMeta = getSearchMeta(aRow);
  const bMeta = getSearchMeta(bRow);
  const prioDiff =
    (bMeta?.effectivePriority || 0) - (aMeta?.effectivePriority || 0);
  if (prioDiff !== 0) return prioDiff;
  return (aMeta?.addrLower || "").localeCompare(bMeta?.addrLower || "");
}

function compareByRecentActivity(aRow, bRow) {
  const timeDiff = getRowRecentTs(bRow) - getRowRecentTs(aRow);
  if (timeDiff !== 0) return timeDiff;

  const aId = Number(aRow?.id);
  const bId = Number(bRow?.id);
  if (Number.isFinite(aId) && Number.isFinite(bId) && aId !== bId) {
    return bId - aId;
  }

  return String(aRow?.Address || "").localeCompare(String(bRow?.Address || ""));
}

function parseSmartSearchQuery(
  rawInput,
  searchMode,
  manualOfficeFilter,
  manualPinFilter
) {
  let text = String(rawInput || "").trim();

  if (!text || manualOfficeFilter || manualPinFilter) {
    return { cleanQuery: text, detectedSuffix: null, targetOffice: null };
  }

  if (pinSuffixToOfficeMap.size === 0 && cachedPostOffices?.length > 0) {
    buildPinSuffixIndex();
  }

  text = text
    .replace(/(?:^|\s)(\d)\s+(\d)\s+(\d)$/, " $1$2$3")
    .replace(/^(\d)\s+(\d)\s+(\d)(?:\s|$)/, "$1$2$3 ")
    .trim();

  // Standalone 3-digit unique PIN suffix (e.g. "501" or voice "5 0 1" -> Kachhwa SO / 231501)
  if (/^\d{3}$/.test(text) && pinSuffixToOfficeMap.has(text)) {
    return {
      cleanQuery: "",
      detectedSuffix: text,
      targetOffice: pinSuffixToOfficeMap.get(text),
    };
  }

  if (searchMode === "pin") {
    return { cleanQuery: text, detectedSuffix: null, targetOffice: null };
  }

  const patterns = [
    { regex: /^(.*?)\s*[@\-/]\s*(\d{3})\s*$/, queryIdx: 1, suffixIdx: 2 },
    { regex: /^(.+?[a-zA-Z])\s*(\d{3})$/, queryIdx: 1, suffixIdx: 2 },
    { regex: /^(\d{3})\s*([a-zA-Z].*)$/, queryIdx: 2, suffixIdx: 1 },
  ];

  for (const { regex, queryIdx, suffixIdx } of patterns) {
    const match = text.match(regex);
    if (match && pinSuffixToOfficeMap.has(match[suffixIdx])) {
      const suffix = match[suffixIdx];
      return {
        cleanQuery: match[queryIdx].trim(),
        detectedSuffix: suffix,
        targetOffice: pinSuffixToOfficeMap.get(suffix),
      };
    }
  }

  return { cleanQuery: text, detectedSuffix: null, targetOffice: null };
}

function initializeSearchAndRender(dataChanged = false) {
  buildPinSuffixIndex();
  buildSearchIndex();
  const totalRecords = cachedPostOffices.length;
  const uniqueOffices = new Set(cachedPostOffices.map((o) => o.Office)).size;

  document.getElementById("stat-addresses").textContent = totalRecords;
  document.getElementById("stat-offices").textContent = uniqueOffices;

  clearFuseCache();

  syncFavoritesWithCache();

  const displayArea = document.getElementById("results-display-area");
  const alreadyRendered =
    displayArea && displayArea.querySelector(".list-item");

  if (dataChanged || !alreadyRendered) {
    refreshSearchInPlace();
    refreshDirectoryInPlace();
  }
}

let directoryGroupByKeyMap = new Map();

function buildDirectoryGroupedData() {
  directoryGroupByKeyMap.clear();
  if (!cachedPostOffices || cachedPostOffices.length === 0) {
    directoryGroupedData = [];
    return;
  }
  const grouped = {};
  cachedPostOffices.forEach((row) => {
    const rawOffice = String(row.Office || "Unknown Office")
      .trim()
      .replace(/\s+/g, " ");
    const officeKey = rawOffice.toLowerCase();

    if (!grouped[officeKey]) {
      grouped[officeKey] = {
        office: rawOffice,
        pin: row.Pin || "N/A",
        addresses: [],
      };
    }

    const rawPrio = Number(row.priority);
    const officeType = detectOfficeType(row.Address);
    const normalizedPrio = officeType
      ? rawPrio >= 1
        ? 1
        : 0
      : rawPrio >= 1
      ? 1
      : rawPrio === -1
      ? -1
      : 0;

    grouped[officeKey].addresses.push({
      id: row.id,
      Address: row.Address || "",
      Office: grouped[officeKey].office,
      Pin: row.Pin || "",
      officeType,
      priority: normalizedPrio,
      effectivePriority: getEffectivePriority(row),
    });
  });

  directoryGroupedData = Object.values(grouped)
    .sort((a, b) => a.office.localeCompare(b.office))
    .map((group) => {
      const built = {
        office: group.office,
        pin: group.pin,
        addresses: group.addresses.sort(
          (a, b) =>
            b.effectivePriority - a.effectivePriority ||
            String(a.Address).localeCompare(String(b.Address))
        ),
      };
      directoryGroupByKeyMap.set(group.office.toLowerCase(), built);
      return built;
    });
}

// --- UNIFIED REALTIME & LOCAL CACHE STORE ---
let uiRefreshTimer = null;

function persistPostOfficeCache() {
  try {
    const liveSource =
      Array.isArray(supabasePostOfficesRaw) &&
      (supabasePostOfficesRaw.length > 0 || loadedDistrictPacksMap.size > 0)
        ? supabasePostOfficesRaw
        : (cachedPostOffices || []).filter((r) => r && !r._isBasePack);
    const slimRows = liveSource.map(serializePostOfficeRow);
    if (typeof dmCacheSet === "function") {
      dmCacheSet("supabase_post_offices_v1", slimRows);
    }
    try {
      const json = JSON.stringify(slimRows);
      if (json.length < 2400000) {
        localStorage.setItem("dakmitra_offline_db", json);
      } else {
        localStorage.removeItem("dakmitra_offline_db");
      }
    } catch (_) {}
    _offlineDbHydrated = cachedPostOffices.length > 0;
    scheduleBootSnapshotSave();
  } catch (e) {
    console.warn("Failed to persist offline DB:", e);
  }
}

function syncFavoritesWithCache() {
  const favorites = getSafeStorage(FAV_KEY);
  if (!favorites.length) return;

  const byId = new Map(cachedPostOffices.map((r) => [String(r.id), r]));
  let changed = false;

  const updatedFavs = [];
  favorites.forEach((fav) => {
    const live = byId.get(String(fav.id));
    if (!live) {
      changed = true;
      return;
    }
    const nextPin = live.Pin ?? "";
    if (
      fav.address !== live.Address ||
      fav.office !== live.Office ||
      String(fav.pin ?? "") !== String(nextPin)
    ) {
      changed = true;
      updatedFavs.push({
        id: live.id,
        address: live.Address,
        office: live.Office,
        pin: nextPin,
      });
    } else {
      updatedFavs.push(fav);
    }
  });

  if (changed) {
    localStorage.setItem(FAV_KEY, JSON.stringify(updatedFavs));
    if (
      document.getElementById("view-favorites")?.classList.contains("active") &&
      typeof renderFavorites === "function"
    ) {
      renderFavorites();
    } else {
      window.markViewDirty?.("favorites");
    }
  }
}

function isRowDataUnchanged(existing, incoming) {
  if (!existing || !incoming) return false;
  const keys = Object.keys(incoming);
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i];
    const oldVal = existing[k];
    const newVal = incoming[k];
    if (oldVal === newVal) continue;
    if (
      oldVal !== null &&
      newVal !== null &&
      typeof oldVal === "object" &&
      typeof newVal === "object"
    ) {
      if (JSON.stringify(oldVal) === JSON.stringify(newVal)) continue;
    }
    return false;
  }
  return true;
}

function upsertLocalPostOffice(row) {
  if (!row || row.id === undefined || row.id === null) return;

  if (row.is_deleted === true) {
    removeLocalPostOffice(row.id);
    return;
  }

  const incoming = hydratePostOfficeRow({ ...row });
  const slimIncoming = serializePostOfficeRow(incoming);
  hydratePostOfficeRow(slimIncoming);

  const idx = cachedPostOffices.findIndex(
    (r) => String(r.id) === String(slimIncoming.id)
  );
  let savedRow = null;
  if (idx > -1) {
    const prevRow = cachedPostOffices[idx];
    const mergedRow = {
      ...prevRow,
      ...slimIncoming,
      _isBasePack: false,
      inserted_at:
        "inserted_at" in row ? slimIncoming.inserted_at : prevRow.inserted_at,
      address_updated_at:
        "address_updated_at" in row
          ? slimIncoming.address_updated_at
          : prevRow.address_updated_at,
      priority: "priority" in row ? slimIncoming.priority : prevRow.priority,
    };
    hydratePostOfficeRow(mergedRow);

    if (isRowDataUnchanged(prevRow, mergedRow)) {
      return;
    }

    const coreAddressChanged =
      mergedRow.Address !== prevRow.Address ||
      Number(mergedRow.office_id) !== Number(prevRow.office_id) ||
      mergedRow.Office !== prevRow.Office;

    if (coreAddressChanged && !("address_updated_at" in row)) {
      mergedRow.address_updated_at = new Date().toISOString();
    }
    if (
      (coreAddressChanged &&
        !("priority" in row) &&
        Number(prevRow.priority) === -1) ||
      (detectOfficeType(mergedRow.Address) && Number(mergedRow.priority) === -1)
    ) {
      mergedRow.priority = 0;
    }
    cachedPostOffices[idx] = mergedRow;
    savedRow = mergedRow;
    updateSearchIndexRow(cachedPostOffices[idx]);
  } else {
    const newRow = hydratePostOfficeRow({
      ...slimIncoming,
      _isBasePack: false,
      priority: "priority" in row ? slimIncoming.priority : 0,
      inserted_at: slimIncoming.inserted_at ?? new Date().toISOString(),
      address_updated_at:
        "address_updated_at" in row ? slimIncoming.address_updated_at : null,
    });
    // Replace matching base-pack placeholder row in MERGE districts so no duplicate appears
    const pinNum = Number(newRow.Pin);
    const newExact = normalizeExactAddressKey(newRow.Address);
    const newPhon = postalPhoneticKey(newRow.Address);
    const bpIdx = cachedPostOffices.findIndex(
      (r) =>
        r &&
        r._isBasePack &&
        Number(r.Pin) === pinNum &&
        ((newRow.base_village_code &&
          Number(r.base_village_code) === Number(newRow.base_village_code)) ||
          normalizeExactAddressKey(r.Address) === newExact ||
          (newPhon && postalPhoneticKey(r.Address) === newPhon))
    );
    if (bpIdx > -1) {
      const bp = cachedPostOffices[bpIdx];
      if (!newRow.subdistrict && bp.subdistrict)
        newRow.subdistrict = bp.subdistrict;
      if (newRow.lat == null && bp.lat != null) newRow.lat = bp.lat;
      if (newRow.lng == null && bp.lng != null) newRow.lng = bp.lng;
      searchIndexMap.delete(String(bp.id));
      cachedPostOffices[bpIdx] = newRow;
    } else {
      cachedPostOffices.push(newRow);
    }
    savedRow = newRow;
    updateSearchIndexRow(newRow);
  }

  if (savedRow && !savedRow._isBasePack) {
    const rawSlim = serializePostOfficeRow(savedRow);
    const rawIdx = supabasePostOfficesRaw.findIndex(
      (r) => String(r.id) === String(rawSlim.id)
    );
    if (rawIdx > -1) supabasePostOfficesRaw[rawIdx] = rawSlim;
    else supabasePostOfficesRaw.push(rawSlim);
  }

  persistPostOfficeCache();
  scheduleLocalUiRefresh();
}

function removeLocalPostOffice(id) {
  if (id === undefined || id === null) return;

  supabasePostOfficesRaw = supabasePostOfficesRaw.filter(
    (r) => String(r.id) !== String(id)
  );

  const beforeLen = cachedPostOffices.length;
  cachedPostOffices = cachedPostOffices.filter(
    (r) => String(r.id) !== String(id)
  );
  if (cachedPostOffices.length === beforeLen) return;
  searchIndexMap.delete(String(id));
  clearFuseCache();

  if (
    (typeof activeOfficeMode === "undefined" ||
      activeOfficeMode !== "parent") &&
    typeof activeOfficeRecord !== "undefined" &&
    activeOfficeRecord &&
    String(activeOfficeRecord.id) === String(id)
  ) {
    if (typeof closeOfficeDetailsModal === "function") {
      closeOfficeDetailsModal();
    }
  }

  if (
    typeof activePoInfoRecordId !== "undefined" &&
    activePoInfoRecordId !== null &&
    String(activePoInfoRecordId) === String(id) &&
    typeof closePoInfoModal === "function"
  ) {
    closePoInfoModal();
  }

  persistPostOfficeCache();
  scheduleLocalUiRefresh();
}

function scheduleLocalUiRefresh() {
  clearTimeout(uiRefreshTimer);
  uiRefreshTimer = setTimeout(() => {
    buildPinSuffixIndex();
    const statAddrEl = document.getElementById("stat-addresses");
    const statOffEl = document.getElementById("stat-offices");
    if (statAddrEl) statAddrEl.textContent = cachedPostOffices.length;
    if (statOffEl) {
      statOffEl.textContent = new Set(
        cachedPostOffices.map((o) => o.Office)
      ).size;
    }

    clearFuseCache();

    syncFavoritesWithCache();
    refreshSearchInPlace();
    refreshDirectoryInPlace();
    if (typeof onLearnDatabaseUpdated === "function") {
      onLearnDatabaseUpdated();
    }
  }, 80);
}

function refreshSearchInPlace(silent = true) {
  const searchView = document.getElementById("view-search");
  if (!searchView || !searchView.classList.contains("active")) {
    window.markViewDirty?.("search");
    return;
  }

  const displayArea = document.getElementById("results-display-area");
  if (
    silent &&
    (document
      .getElementById("force-ai-search-btn")
      ?.classList.contains("loading") ||
      displayArea?.querySelector(".ai-result-card, .ai-fallback-banner"))
  ) {
    return;
  }

  const prevLimit = window.searchDisplayLimit || 10;

  if (typeof triggerSearch === "function") {
    triggerSearch(false, { silent, preserveLimit: prevLimit });
  }
}

function refreshDirectoryInPlace() {
  const dirView = document.getElementById("view-directory");
  if (!dirView || !dirView.classList.contains("active")) {
    directoryGroupedData = [];
    directoryGroupByKeyMap.clear();
    window.markViewDirty?.("directory");
    return;
  }

  buildDirectoryGroupedData();

  const pagesToRender = Math.max(1, directoryCurrentPage);
  if (typeof applyDirectoryFilters === "function") {
    applyDirectoryFilters({
      preserveScroll: true,
      minPages: pagesToRender,
    });
  }
}

// --- SUPABASE REALTIME SYNC ---
let realtimeChannel = null;
let superadminAlertsChannel = null;
let syncMetaCatchupTimer = null;
const pendingSyncMetaTables = new Set();
let pendingRefIndexCatchup = false;
let realtimeInitInFlight = false;
let realtimeInitSeq = 0;
let realtimeHasDroppedOnce = false;
let realtimeReconnectTimer = null;
let lastApprovalsVisibilityRefreshAt = 0;

function refreshActiveApprovalsOnResume(force = false) {
  if (!navigator.onLine) return;
  const isApprovalsOpen = Boolean(
    document.getElementById("view-approvals")?.classList.contains("active")
  );
  if (!isApprovalsOpen) {
    invalidateApprovalsCache();
    window.markViewDirty?.("approvals");
    return;
  }
  const now = Date.now();
  if (!force && now - lastApprovalsVisibilityRefreshAt < 3000) return;
  lastApprovalsVisibilityRefreshAt = now;
  if (typeof scheduleApprovalsRealtimeRefresh === "function") {
    scheduleApprovalsRealtimeRefresh(true);
  } else {
    invalidateApprovalsCache();
  }
}

function scheduleSyncMetaCatchup(tableName, refreshRefIndex = false) {
  if (tableName) pendingSyncMetaTables.add(tableName);
  if (refreshRefIndex) pendingRefIndexCatchup = true;
  clearTimeout(syncMetaCatchupTimer);
  syncMetaCatchupTimer = setTimeout(async () => {
    const tables = Array.from(pendingSyncMetaTables);
    const shouldForceRefRefresh = pendingRefIndexCatchup;
    pendingSyncMetaTables.clear();
    pendingRefIndexCatchup = false;
    if (tables.length === 0 || !navigator.onLine || !supabaseClient) return;
    const serverMeta = await fetchServerSyncMeta();
    if (!serverMeta) return;
    const localMeta = getLocalSyncMeta();
    let changed = false;
    tables.forEach((tbl) => {
      if (serverMeta[tbl] !== undefined && localMeta[tbl] !== serverMeta[tbl]) {
        localMeta[tbl] = serverMeta[tbl];
        changed = true;
      }
    });
    const batchVersionChanged =
      serverMeta.upload_batches !== undefined &&
      localMeta.upload_batches !== serverMeta.upload_batches;
    if (batchVersionChanged || shouldForceRefRefresh) {
      const refOk = await fetchPostOfficeRefIndexBackground(true);
      if (refOk && serverMeta.upload_batches !== undefined) {
        localMeta.upload_batches = serverMeta.upload_batches;
        changed = true;
      }
    }
    if (changed) saveLocalSyncMeta(localMeta);
  }, 1500);
}

async function initRealtimeSync(accessToken = null) {
  if (
    !supabaseClient ||
    realtimeChannel ||
    realtimeInitInFlight ||
    !navigator.onLine
  ) {
    return;
  }

  const seq = ++realtimeInitSeq;
  realtimeInitInFlight = true;
  let token = accessToken;

  try {
    if (!token && typeof resolveActiveSupabaseSession === "function") {
      const resolved = await resolveActiveSupabaseSession(supabaseClient);
      token = resolved?.session?.access_token || null;
    }
  } catch (_) {
    token = null;
  } finally {
    if (seq === realtimeInitSeq) {
      realtimeInitInFlight = false;
    }
  }

  if (
    seq !== realtimeInitSeq ||
    !supabaseClient ||
    realtimeChannel ||
    !navigator.onLine
  ) {
    return;
  }

  if (!token) {
    const isLoggedInView = !document
      .getElementById("dashboard-view")
      ?.classList.contains("hidden");
    if (
      isLoggedInView &&
      document.visibilityState === "visible" &&
      navigator.onLine
    ) {
      clearTimeout(realtimeReconnectTimer);
      realtimeReconnectTimer = setTimeout(() => {
        realtimeReconnectTimer = null;
        if (document.visibilityState === "visible" && navigator.onLine) {
          initRealtimeSync();
        }
      }, 3000);
    }
    return;
  }

  if (supabaseClient.realtime) {
    supabaseClient.realtime.setAuth(token);
  }

  clearTimeout(realtimeReconnectTimer);
  realtimeReconnectTimer = null;

  const ch = supabaseClient.channel("dakmitra-live-sync");
  realtimeChannel = ch;

  ch.on(
    "postgres_changes",
    { event: "INSERT", schema: "public", table: "post_offices" },
    (payload) => {
      upsertLocalPostOffice(payload.new);
      notifyOfficeAdminRealtimePostOffice("INSERT", payload);
      scheduleSyncMetaCatchup("post_offices", Boolean(payload.new?.batch_id));
    }
  )
    .on(
      "postgres_changes",
      { event: "UPDATE", schema: "public", table: "post_offices" },
      (payload) => {
        upsertLocalPostOffice(payload.new);
        notifyOfficeAdminRealtimePostOffice("UPDATE", payload);
        const restoredWithBatch =
          payload.old?.is_deleted === true &&
          payload.new?.is_deleted === false &&
          Boolean(payload.new?.batch_id);
        scheduleSyncMetaCatchup("post_offices", restoredWithBatch);
      }
    )
    .on(
      "postgres_changes",
      { event: "DELETE", schema: "public", table: "post_offices" },
      (payload) => {
        notifyOfficeAdminRealtimePostOffice("DELETE", payload);
        if (payload.old?.id) removeLocalPostOffice(payload.old.id);
        scheduleSyncMetaCatchup("post_offices");
      }
    )
    .on(
      "postgres_changes",
      { event: "INSERT", schema: "public", table: "delivery_offices" },
      (payload) => {
        upsertLocalDeliveryOffice(payload.new);
        scheduleSyncMetaCatchup("delivery_offices");
      }
    )
    .on(
      "postgres_changes",
      { event: "UPDATE", schema: "public", table: "delivery_offices" },
      (payload) => {
        upsertLocalDeliveryOffice(payload.new);
        scheduleSyncMetaCatchup("delivery_offices");
      }
    )
    .on(
      "postgres_changes",
      { event: "DELETE", schema: "public", table: "delivery_offices" },
      (payload) => {
        if (payload.old) removeLocalDeliveryOffice(payload.old);
        scheduleSyncMetaCatchup("delivery_offices");
      }
    )
    .on(
      "postgres_changes",
      { event: "INSERT", schema: "public", table: "branch_office_staff" },
      (payload) => {
        upsertLocalBranchOfficeStaff(payload.new);
        scheduleSyncMetaCatchup("branch_office_staff");
      }
    )
    .on(
      "postgres_changes",
      { event: "UPDATE", schema: "public", table: "branch_office_staff" },
      (payload) => {
        upsertLocalBranchOfficeStaff(payload.new);
        scheduleSyncMetaCatchup("branch_office_staff");
      }
    )
    .on(
      "postgres_changes",
      { event: "DELETE", schema: "public", table: "branch_office_staff" },
      (payload) => {
        if (payload.old) removeLocalBranchOfficeStaff(payload.old);
        scheduleSyncMetaCatchup("branch_office_staff");
      }
    )
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "edit_requests" },
      (payload) => {
        notifyOfficeAdminRealtimeEditRequest(payload);
        if (typeof scheduleApprovalsRealtimeRefresh === "function") {
          scheduleApprovalsRealtimeRefresh();
        } else {
          invalidateApprovalsCache();
          window.markViewDirty?.("approvals");
        }
      }
    )
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "request_approvals" },
      () => {
        if (typeof scheduleApprovalsRealtimeRefresh === "function") {
          scheduleApprovalsRealtimeRefresh();
        } else {
          invalidateApprovalsCache();
          window.markViewDirty?.("approvals");
        }
      }
    )
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "feedback_items" },
      () => {
        if (typeof invalidateContributionsCache === "function") {
          invalidateContributionsCache();
        }
        if (typeof scheduleFeedbackRealtimeRefresh === "function") {
          scheduleFeedbackRealtimeRefresh();
        }
      }
    )
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "feedback_votes" },
      () => {
        if (typeof scheduleFeedbackRealtimeRefresh === "function") {
          scheduleFeedbackRealtimeRefresh();
        }
      }
    )
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "app_settings" },
      () => {
        if (typeof fetchAndApplyAppConfig === "function") {
          fetchAndApplyAppConfig();
        }
      }
    )
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "duplicate_resolutions" },
      (payload) => {
        if (payload.eventType === "DELETE") {
          const oldKey =
            payload.old?.match_key ||
            (typeof cachedDuplicateResolutions !== "undefined" &&
            Array.isArray(cachedDuplicateResolutions) &&
            payload.old?.id !== undefined
              ? cachedDuplicateResolutions.find(
                  (r) => String(r.id) === String(payload.old.id)
                )?.match_key
              : null);
          if (oldKey && typeof removeLocalDuplicateResolution === "function") {
            removeLocalDuplicateResolution(oldKey);
          } else if (
            typeof fetchDuplicateResolutionsBackground === "function"
          ) {
            fetchDuplicateResolutionsBackground();
          }
        } else if (
          payload.new?.match_key &&
          typeof upsertLocalDuplicateResolution === "function"
        ) {
          upsertLocalDuplicateResolution(payload.new);
        } else if (typeof fetchDuplicateResolutionsBackground === "function") {
          fetchDuplicateResolutionsBackground();
        }
        if (typeof invalidateContributionsCache === "function") {
          invalidateContributionsCache();
        }
        scheduleSyncMetaCatchup("duplicate_resolutions");
      }
    )
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "post_office_details" },
      (payload) => {
        if (payload?.eventType === "DELETE") {
          if (payload.old?.post_office_id !== undefined) {
            removeLocalPostOfficeDetail(payload.old.post_office_id);
          } else {
            fetchPostOfficeDetailsBackground();
          }
        } else if (payload?.new?.post_office_id !== undefined) {
          upsertLocalPostOfficeDetail(payload.new);
        } else {
          fetchPostOfficeDetailsBackground();
        }
        scheduleSyncMetaCatchup("post_office_details");
      }
    )
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "admins" },
      async () => {
        if (!currentUserId || typeof checkIfAdmin !== "function") return;
        const isAdm = await checkIfAdmin(currentUserId);
        isCurrentUserAdmin = isCurrentUserSuperadmin || isAdm;
        if (typeof applyAdminUI === "function") applyAdminUI();
        try {
          const prof =
            JSON.parse(localStorage.getItem("dakmitra_cached_profile")) || {};
          prof.is_admin = isCurrentUserAdmin;
          localStorage.setItem("dakmitra_cached_profile", JSON.stringify(prof));
        } catch (_) {}
      }
    )
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "profiles" },
      (payload) => {
        if (
          payload.new?.id &&
          String(payload.new.id) === String(currentUserId)
        ) {
          const blocked =
            typeof getAccountBlockReason === "function"
              ? getAccountBlockReason(payload.new, isCurrentUserSuperadmin)
              : null;
          const devMismatch =
            !blocked &&
            "device_id" in payload.new &&
            typeof getDeviceLockMismatchReason === "function"
              ? getDeviceLockMismatchReason(
                  payload.new,
                  isCurrentUserSuperadmin
                )
              : null;
          if (
            (blocked || devMismatch) &&
            typeof forceLogoutBlockedUser === "function"
          ) {
            const shouldAlert = Boolean(devMismatch && payload.new.device_id);
            forceLogoutBlockedUser(
              blocked || devMismatch,
              shouldAlert
                ? {
                    eventType: "SESSION_LOCKED",
                    email: payload.new.email || null,
                    source: "realtime",
                  }
                : null
            );
            return;
          }

          // Live-sync own office & Office Admin verification changes
          try {
            const p = payload.new;
            const prevCached =
              JSON.parse(localStorage.getItem("dakmitra_cached_profile")) || {};
            const officeChanged =
              p.office_id !== prevCached.office_id ||
              p.office_type !== prevCached.office_type ||
              p.branch_office_id !== prevCached.branch_office_id ||
              p.designation !== prevCached.designation ||
              Boolean(p.office_admin_verified) !==
                Boolean(prevCached.office_admin_verified);

            if (officeChanged) {
              const isEligible =
                !p.branch_office_id &&
                Boolean(p.office_id) &&
                ((p.designation === "Post Master (PM)" &&
                  p.office_type === "HO") ||
                  (p.designation === "Sub Post Master (SPM)" &&
                    p.office_type === "SO"));
              const nextAdminOffId =
                isEligible && p.office_admin_verified
                  ? Number(p.office_id)
                  : null;
              currentUserOfficeId = p.office_id ? Number(p.office_id) : null;
              currentUserOfficeAdminId = nextAdminOffId;
              const resolvedNames = resolveProfileOfficeNames(p, prevCached);
              const mergedProf = {
                ...prevCached,
                designation: p.designation,
                office_type: p.office_type || null,
                office_id: p.office_id || null,
                office_name: resolvedNames.office_name,
                branch_office_id: p.branch_office_id || null,
                branch_office_name: resolvedNames.branch_office_name,
                office_admin_verified: Boolean(p.office_admin_verified),
                office_admin_office_id: nextAdminOffId,
              };
              localStorage.setItem(
                "dakmitra_cached_profile",
                JSON.stringify(mergedProf)
              );
              if (typeof renderUserProfileUI === "function") {
                renderUserProfileUI(mergedProf, mergedProf.email || "");
              }
              if (typeof applyAdminUI === "function") applyAdminUI();
              if (p.office_id !== prevCached.office_id) {
                refreshOfficeNotifStateAfterOfficeChange();
              }
            }
          } catch (_) {}
        }

        // Refresh cached staff directory when any user's profile info changes
        if (typeof membersDirectoryLoaded !== "undefined") {
          membersDirectoryLoaded = false;
        }
        if (
          document
            .getElementById("view-members")
            ?.classList.contains("active") &&
          typeof renderMembersDirectory === "function"
        ) {
          renderMembersDirectory(true);
        } else {
          window.markViewDirty?.("members");
        }
        if (
          isCurrentUserSuperadmin &&
          typeof refreshSuperadminPendingBadge === "function"
        ) {
          const ev = payload.eventType;
          const newId = payload.new?.id ? String(payload.new.id) : null;
          const newStatus = payload.new?.approval_status;
          const cachedUser =
            ev === "UPDATE" &&
            newId &&
            typeof saState !== "undefined" &&
            Array.isArray(saState.users)
              ? saState.users.find((u) => String(u.id) === newId)
              : null;

          // Ignore last_seen_at heartbeats & profile edits when approval_status didn't change
          const statusUnchanged = Boolean(
            cachedUser && newStatus && cachedUser.approval_status === newStatus
          );
          if (!statusUnchanged) {
            refreshSuperadminPendingBadge();
          }
        }
      }
    )
    .subscribe((status) => {
      if (ch !== realtimeChannel) return;

      if (status === "SUBSCRIBED") {
        if (realtimeHasDroppedOnce) {
          realtimeHasDroppedOnce = false;
          refreshActiveApprovalsOnResume(false);
        }
        return;
      }

      if (
        status === "CHANNEL_ERROR" ||
        status === "TIMED_OUT" ||
        status === "CLOSED"
      ) {
        realtimeHasDroppedOnce = true;
        teardownRealtimeSync();
        if (document.visibilityState === "visible" && navigator.onLine) {
          clearTimeout(realtimeReconnectTimer);
          realtimeReconnectTimer = setTimeout(() => {
            realtimeReconnectTimer = null;
            if (document.visibilityState === "visible" && navigator.onLine) {
              initRealtimeSync();
              fetchFromServerBackground(false);
            }
          }, 3000);
        }
      }
    });
  initSuperadminAlertsRealtime();
}

let realtimePauseTimer = null;
let realtimePausedAt = 0;
const REALTIME_BG_PAUSE_MS = 90 * 1000; // Pause idle Realtime after 90s in background
const VISIBILITY_SYNC_COOLDOWN_MS = 5 * 60 * 1000; // 5-minute cooldown when Realtime stayed live
const LONG_PAUSE_HYDRATE_MS = 15 * 60 * 1000; // Re-verify session/device lock after 15+ min away

function initSuperadminAlertsRealtime() {
  if (
    !isCurrentUserSuperadmin ||
    !supabaseClient ||
    superadminAlertsChannel ||
    !navigator.onLine
  ) {
    return;
  }

  superadminAlertsChannel = supabaseClient
    .channel("dakmitra-superadmin-alerts")
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "auth_alerts" },
      (payload) => {
        if (typeof handleSuperadminAlertRealtimeEvent === "function") {
          handleSuperadminAlertRealtimeEvent(payload);
        }
      }
    )
    .subscribe((status) => {
      if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
        if (superadminAlertsChannel && supabaseClient) {
          supabaseClient.removeChannel(superadminAlertsChannel);
          superadminAlertsChannel = null;
        }
        if (
          document.visibilityState === "visible" &&
          navigator.onLine &&
          isCurrentUserSuperadmin
        ) {
          setTimeout(() => {
            if (
              document.visibilityState === "visible" &&
              navigator.onLine &&
              isCurrentUserSuperadmin
            ) {
              initSuperadminAlertsRealtime();
              if (typeof refreshSuperadminAlertsBadge === "function") {
                refreshSuperadminAlertsBadge();
              }
            }
          }, 3000);
        }
      }
    });
}

function teardownRealtimeSync() {
  realtimeInitSeq++;
  realtimeInitInFlight = false;
  clearTimeout(realtimePauseTimer);
  realtimePauseTimer = null;
  clearTimeout(realtimeReconnectTimer);
  realtimeReconnectTimer = null;
  if (realtimeChannel && supabaseClient) {
    const ch = realtimeChannel;
    realtimeChannel = null;
    supabaseClient.removeChannel(ch);
  }
  if (superadminAlertsChannel && supabaseClient) {
    const saCh = superadminAlertsChannel;
    superadminAlertsChannel = null;
    supabaseClient.removeChannel(saCh);
  }
}

// --- FULL OFFLINE-TO-ONLINE HYDRATION ENGINE ---
let wasOffline = !navigator.onLine;
let isHydratingOnline = false;
let onlineRetryTimer = null;

window.addEventListener("offline", () => {
  wasOffline = true;
  clearTimeout(onlineRetryTimer);
  teardownRealtimeSync();
  if (typeof enforceOfflineExpiryWhileOpen === "function") {
    enforceOfflineExpiryWhileOpen();
  }
  if (!window._dmOfflineGateActive) {
    showOfflineToast("Switched to offline cache.");
  }
});

function isRetryableAuthError(err) {
  if (!err) return false;
  if (!navigator.onLine) return true;
  if (typeof isNetworkError === "function" && isNetworkError(err)) return true;
  const name = String(err.name || "");
  const status = Number(err.status);
  if (name === "AuthRetryableFetchError") return true;
  if (
    Number.isFinite(status) &&
    (status === 0 || status === 429 || status >= 500)
  ) {
    return true;
  }
  return false;
}

async function resolveActiveSupabaseSession(client) {
  const readLocal = () =>
    typeof getInstantLocalSession === "function"
      ? getInstantLocalSession()
      : null;

  const localSess = readLocal();
  if (!client) {
    return {
      session: localSess,
      fromLocalFallback: Boolean(localSess),
      retryable: Boolean(localSess),
    };
  }

  let session = null;
  let getErr = null;
  try {
    const res = await client.auth.getSession();
    session = res?.data?.session || null;
    getErr = res?.error || null;
  } catch (err) {
    getErr = err;
  }

  const nowSec = Math.floor(Date.now() / 1000);
  if (
    session &&
    navigator.onLine &&
    (!session.expires_at || session.expires_at - nowSec < 120)
  ) {
    try {
      const { data: refreshed, error: refreshErr } =
        await client.auth.refreshSession();
      if (!refreshErr && refreshed?.session) {
        session = refreshed.session;
      } else if (refreshErr && !isRetryableAuthError(refreshErr)) {
        if (!readLocal()) {
          return { session: null, fromLocalFallback: false, retryable: false };
        }
      }
    } catch (_) {}
  }

  if (session && session.user) {
    return { session, fromLocalFallback: false, retryable: false };
  }

  const stillLocal = readLocal();
  if (!stillLocal || !stillLocal.user) {
    return { session: null, fromLocalFallback: false, retryable: false };
  }

  if (!navigator.onLine || isRetryableAuthError(getErr)) {
    return { session: stillLocal, fromLocalFallback: true, retryable: true };
  }

  if (stillLocal.refresh_token) {
    try {
      const { data: refreshed, error: refreshErr } =
        await client.auth.refreshSession({
          refresh_token: stillLocal.refresh_token,
        });
      if (!refreshErr && refreshed?.session?.user) {
        return {
          session: refreshed.session,
          fromLocalFallback: false,
          retryable: false,
        };
      }
      if (isRetryableAuthError(refreshErr)) {
        return {
          session: stillLocal,
          fromLocalFallback: true,
          retryable: true,
        };
      }
    } catch (err) {
      if (isRetryableAuthError(err)) {
        return {
          session: stillLocal,
          fromLocalFallback: true,
          retryable: true,
        };
      }
    }
  }

  return { session: null, fromLocalFallback: false, retryable: false };
}

async function hydrateOnlineState(attempt = 1) {
  if (typeof isPasswordRecoveryMode !== "undefined" && isPasswordRecoveryMode) {
    return;
  }
  if (isHydratingOnline) return;
  clearTimeout(onlineRetryTimer);

  const hasInternet = await checkActualInternet();
  if (!hasInternet) {
    if (attempt <= 4 && navigator.onLine) {
      const delays = [1500, 3000, 5000, 8000];
      onlineRetryTimer = setTimeout(
        () => hydrateOnlineState(attempt + 1),
        delays[attempt - 1]
      );
    }
    return;
  }

  isHydratingOnline = true;

  try {
    const client = await ensureSupabaseReady();
    if (!client) throw new Error("Supabase client failed to initialize.");

    if (window._dmOfflineGateActive || window._dmPendingOnlineVerify) {
      if (typeof checkUserSession === "function") {
        await checkUserSession();
      }
      const unlocked =
        !window._dmOfflineGateActive &&
        !window._dmPendingOnlineVerify &&
        !document
          .getElementById("dashboard-view")
          ?.classList.contains("hidden");
      if (unlocked && wasOffline) {
        wasOffline = false;
        showToast("🌐 Back online — verified & synced!", "success");
      }
      return;
    }

    const resolved = await resolveActiveSupabaseSession(client);
    if (resolved.retryable) {
      throw new Error("Transient auth refresh failure during reconnect.");
    }

    const session = resolved.session;
    if (!session || !session.user) {
      wasOffline = false;
      if (typeof checkUserSession === "function") checkUserSession();
      return;
    }

    currentUserId = session.user.id;

    let isSuper = isCurrentUserSuperadmin;
    let isAdm = isCurrentUserAdmin;
    let officeAdminId = currentUserOfficeAdminId;
    let profileData = null;

    const bootState = await fetchBootState();
    if (bootState) {
      isSuper = Boolean(bootState.is_superadmin);
      isAdm = Boolean(bootState.is_admin);
      officeAdminId = bootState.office_admin_office_id
        ? Number(bootState.office_admin_office_id)
        : null;
      profileData = bootState.profile || null;
      if (
        bootState.app_settings &&
        typeof applyRawAppSettingsMap === "function"
      ) {
        applyRawAppSettingsMap(bootState.app_settings, false);
      }
    } else {
      const [superRes, admRes, profRes] = await Promise.all([
        typeof checkIfSuperadmin === "function"
          ? checkIfSuperadmin(session.user.id)
          : false,
        checkIfAdmin(session.user.id),
        client
          .from("profiles")
          .select(
            "device_id, name, designation, employee_id, mobile, avatar_url, show_mobile, approval_status, status_note, office_type, office_id, branch_office_id, office_admin_verified"
          )
          .eq("id", session.user.id)
          .maybeSingle(),
      ]);
      isSuper = Boolean(superRes);
      isAdm = Boolean(admRes);
      profileData = profRes?.data || null;
      if (profileData) {
        const eligible =
          !profileData.branch_office_id &&
          Boolean(profileData.office_id) &&
          Boolean(profileData.office_admin_verified) &&
          ((profileData.designation === "Post Master (PM)" &&
            profileData.office_type === "HO") ||
            (profileData.designation === "Sub Post Master (SPM)" &&
              profileData.office_type === "SO"));
        officeAdminId = eligible ? Number(profileData.office_id) : null;
      }
    }

    isCurrentUserSuperadmin = Boolean(isSuper);
    isCurrentUserAdmin = isCurrentUserSuperadmin || Boolean(isAdm);
    currentUserOfficeId = profileData?.office_id
      ? Number(profileData.office_id)
      : null;
    currentUserOfficeAdminId = officeAdminId;
    if (profileData) {
      const blocked =
        typeof getAccountBlockReason === "function"
          ? getAccountBlockReason(profileData, isCurrentUserSuperadmin)
          : null;
      const devMismatch =
        !blocked && typeof getDeviceLockMismatchReason === "function"
          ? getDeviceLockMismatchReason(profileData, isCurrentUserSuperadmin)
          : null;
      if (
        (blocked || devMismatch) &&
        typeof forceLogoutBlockedUser === "function"
      ) {
        const alertMeta = blocked
          ? {
              eventType: "ACCOUNT_BLOCKED",
              email: session.user.email,
              source: "reconnect",
            }
          : profileData.device_id
          ? {
              eventType: "SESSION_LOCKED",
              email: session.user.email,
              source: "reconnect",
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
    if (bootState) {
      applyOfficeAdminBootCounts(bootState);
    }
    if (bootState && typeof hydrateUsageFromServer === "function") {
      hydrateUsageFromServer(bootState);
    }
    if (!bootState && typeof fetchAndApplyAppConfig === "function") {
      fetchAndApplyAppConfig();
    }

    if (profileData) {
      let existingProf = {};
      try {
        existingProf =
          JSON.parse(localStorage.getItem("dakmitra_cached_profile")) || {};
      } catch (_) {}
      const resolvedNames = resolveProfileOfficeNames(
        profileData,
        existingProf
      );
      const merged = {
        ...profileData,
        ...resolvedNames,
        email: session.user.email,
        is_admin: isCurrentUserAdmin,
        is_superadmin: isCurrentUserSuperadmin,
        office_admin_office_id: currentUserOfficeAdminId,
      };
      localStorage.setItem("dakmitra_cached_profile", JSON.stringify(merged));
      renderUserProfileUI(merged, session.user.email);
    }

    teardownRealtimeSync();
    initRealtimeSync(session.access_token || null);

    if (isCurrentUserSuperadmin) {
      if (typeof refreshSuperadminAlertsBadge === "function") {
        refreshSuperadminAlertsBadge();
      }
      if (typeof refreshSuperadminPendingBadge === "function") {
        refreshSuperadminPendingBadge();
      }
    }

    invalidateApprovalsCache();

    if (typeof invalidateFeedbackCache === "function") {
      invalidateFeedbackCache();
    }
    if (typeof refreshFeedbackOpenCount === "function") {
      refreshFeedbackOpenCount();
    }
    if (typeof syncLearningProgressInBackground === "function") {
      syncLearningProgressInBackground();
    }
    if (typeof flushUsageToServer === "function") {
      flushUsageToServer(false);
    }
    if (
      document.getElementById("view-feedback")?.classList.contains("active") &&
      typeof feedbackCurrentTab !== "undefined" &&
      feedbackCurrentTab === "board" &&
      typeof refreshFeedbackBoardInPlace === "function"
    ) {
      refreshFeedbackBoardInPlace();
    } else {
      window.markViewDirty?.("feedback");
    }

    if (
      document.getElementById("view-approvals")?.classList.contains("active") &&
      typeof refreshApprovalsInPlace === "function"
    ) {
      refreshApprovalsInPlace();
    } else {
      window.markViewDirty?.("approvals");
    }

    await fetchFromServerBackground();

    if (wasOffline) {
      wasOffline = false;
      showToast("🌐 Back online — synced!");
    }
  } catch (err) {
    console.warn("Online hydration failed:", err);
    if (attempt <= 3 && navigator.onLine) {
      onlineRetryTimer = setTimeout(
        () => hydrateOnlineState(attempt + 1),
        3000
      );
    }
  } finally {
    isHydratingOnline = false;
  }
}

window.addEventListener("online", () => {
  hydrateOnlineState(1);
});

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") {
    if (realtimeChannel && !realtimePauseTimer) {
      realtimePauseTimer = setTimeout(() => {
        realtimePauseTimer = null;
        if (document.visibilityState === "hidden" && realtimeChannel) {
          teardownRealtimeSync();
          realtimePausedAt = Date.now();
        }
      }, REALTIME_BG_PAUSE_MS);
    }
    return;
  }

  // Tab / PWA became visible again
  clearTimeout(realtimePauseTimer);
  realtimePauseTimer = null;

  if (!navigator.onLine) return;

  if (window._dmOfflineGateActive || window._dmPendingOnlineVerify) {
    hydrateOnlineState(1);
    return;
  }

  const isLoggedIn = !document
    .getElementById("dashboard-view")
    ?.classList.contains("hidden");
  if (!isLoggedIn) return;

  const needsPeriodicDeviceVerify =
    typeof getLastOfflineVerifiedTimestamp === "function" &&
    typeof isOfflineExpiryBypassed === "function" &&
    !isOfflineExpiryBypassed() &&
    Date.now() - getLastOfflineVerifiedTimestamp(currentUserId) >=
      12 * 60 * 60 * 1000;

  if (wasOffline || !supabaseClient || needsPeriodicDeviceVerify) {
    realtimePausedAt = 0;
    hydrateOnlineState(1);
    return;
  }

  if (!realtimeChannel) {
    const pausedDuration = realtimePausedAt ? Date.now() - realtimePausedAt : 0;
    realtimePausedAt = 0;

    if (pausedDuration >= LONG_PAUSE_HYDRATE_MS) {
      hydrateOnlineState(1);
    } else {
      initRealtimeSync();
      if (
        isCurrentUserSuperadmin &&
        typeof refreshSuperadminAlertsBadge === "function"
      ) {
        refreshSuperadminAlertsBadge();
      }
      fetchFromServerBackground(false);
      if (typeof fetchAndApplyAppConfig === "function") {
        fetchAndApplyAppConfig();
      }
      refreshActiveApprovalsOnResume(true);
    }
    return;
  }

  // Revive silently dropped Android WebSocket if channel is no longer joined
  if (
    realtimeChannel.state &&
    realtimeChannel.state !== "joined" &&
    realtimeChannel.state !== "joining"
  ) {
    realtimeHasDroppedOnce = true;
    teardownRealtimeSync();
    initRealtimeSync();
  }

  // Refresh Approvals immediately if returning directly to an open Approvals screen
  if (document.getElementById("view-approvals")?.classList.contains("active")) {
    refreshActiveApprovalsOnResume(false);
  }

  // Realtime stayed connected — skip redundant DB sync checks within the 5-minute cooldown
  if (Date.now() - lastServerSyncCheckAt >= VISIBILITY_SYNC_COOLDOWN_MS) {
    fetchFromServerBackground(false);
    if (typeof fetchAndApplyAppConfig === "function") {
      fetchAndApplyAppConfig();
    }
  }
});
