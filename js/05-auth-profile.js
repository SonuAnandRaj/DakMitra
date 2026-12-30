// =========================================================
// 05-AUTH-PROFILE.JS — Auth, Passkeys, Profile, Cropper & Lightbox
// =========================================================

// --- AUTH TABS & ALERTS ---
function switchTab(mode) {
  currentMode = mode;
  const signinTab = document.getElementById("tab-signin");
  const signupTab = document.getElementById("tab-signup");
  const tabsContainer = document.getElementById("auth-segmented-tabs");
  const authBtn = document.getElementById("auth-btn");
  const extraFields = document.getElementById("signup-extra-fields");
  const passkeyWrap = document.getElementById("passkey-signin-wrap");
  const forgotWrap = document.getElementById("forgot-password-link-wrap");

  hideAlert();
  if (mode === "signin") {
    signinTab.classList.add("active");
    signupTab.classList.remove("active");
    tabsContainer?.classList.remove("is-signup");
    authBtn.textContent = "Sign In";
    extraFields.classList.add("hidden");
    passkeyWrap?.classList.remove("hidden");
    forgotWrap?.classList.remove("hidden");
  } else {
    signupTab.classList.add("active");
    signinTab.classList.remove("active");
    tabsContainer?.classList.add("is-signup");
    authBtn.textContent = "Create Account";
    extraFields.classList.remove("hidden");
    passkeyWrap?.classList.add("hidden");
    forgotWrap?.classList.add("hidden");
    ensureSignupOfficesLoaded();
    ensureSignupLocationReady();
  }
}

// --- CASCADING DESIGNATION -> OFFICE TYPE -> OFFICE (+ BO) PICKER ---
const DESIGNATION_OFFICE_TYPES = {
  "Post Master (PM)": ["HO"],
  "Sub Post Master (SPM)": ["SO"],
  "Postal Assistant (PA)": ["SO", "HO"],
  "Post Man": ["SO", "HO"],
  "Sorting Assistant (SA)": ["RMS"],
  "Multi Tasking Staff (MTS)": ["SO", "HO", "RMS"],
  "Branch Post Master (BPM)": ["BO"],
  "Assistant Branch Post Master (ABPM)": ["BO"],
};

const OFFICE_TYPE_LABELS = {
  HO: "Head Post Office (HO)",
  SO: "Sub Post Office (SO)",
  BO: "Branch Post Office (BO)",
  RMS: "RMS Office",
  NSH: "National Sorting Hub (NSH)",
  ICH: "Intra Circle Hub (ICH)",
  L1_PH: "Parcel Hub (PH)",
  L2_PH: "Parcel Hub (PH)",
};

let signupOfficesCache = [];
let signupOfficesPromise = null;
const signupBosCacheByParent = new Map();

const signupDistrictCatalogCache = new Map();

const profileOfficePickerState = {
  signup: {
    officeType: "",
    districtCode: null,
    sortingHubId: null,
    officeId: null,
    officeName: "",
    officePin: null,
    parentOfficeName: "",
    officeDivision: "",
    officeLat: null,
    officeLng: null,
    branchOfficeId: null,
    branchOfficeName: "",
    isNonDeliverySo: false,
    lastOfficeOptions: [],
    lastBoOptions: [],
  },
  "edit-profile": {
    officeType: "",
    officeId: null,
    officeName: "",
    branchOfficeId: null,
    branchOfficeName: "",
    isNonDeliverySo: false,
    lastOfficeOptions: [],
    lastBoOptions: [],
    origDesignation: "",
    origOfficeType: "",
    origOfficeId: null,
    origBranchOfficeId: null,
    origOfficeAdminVerified: false,
  },
};

async function ensureSignupLocationReady() {
  const stateSel = document.getElementById("signup-state-select");
  if (!stateSel || typeof ensureIndiaMetaLoaded !== "function") return null;

  const meta = await ensureIndiaMetaLoaded(false);
  if (!meta?.districts?.length) return null;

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
  }
  return meta;
}

function handleSignupStateChange() {
  const stateSel = document.getElementById("signup-state-select");
  const distSel = document.getElementById("signup-district-select");
  const statusEl = document.getElementById("signup-district-status");
  const st = profileOfficePickerState.signup;
  if (!stateSel || !distSel) return;

  st.districtCode = null;
  clearProfileOfficeField("signup", false);
  document.getElementById("signup-office-group")?.classList.add("hidden");
  document.getElementById("signup-bo-group")?.classList.add("hidden");
  if (statusEl) {
    statusEl.textContent = "";
    statusEl.classList.add("hidden");
  }

  const chosenState = stateSel.value;
  if (!chosenState || !indiaMetaCache?.districts) {
    distSel.innerHTML = `<option value="">Select District</option>`;
    distSel.disabled = true;
    return;
  }

  const dists = indiaMetaCache.districts
    .filter((d) => d.sn === chosenState)
    .sort((a, b) => a.dn.localeCompare(b.dn));

  distSel.innerHTML =
    `<option value="">Select District (${dists.length})</option>` +
    dists
      .map(
        (d) =>
          `<option value="${d.dc}">${escapeHTML(d.dn)} (${d.do} SO/HO)</option>`
      )
      .join("");
  distSel.disabled = false;
}

async function ensureSignupDistrictCatalogLoaded(districtCode) {
  const dc = Number(districtCode);
  if (!Number.isFinite(dc) || dc <= 0)
    return { offices: [], bosByPin: new Map() };
  if (signupDistrictCatalogCache.has(dc)) {
    return signupDistrictCatalogCache.get(dc);
  }

  const [dbCatalog, pack] = await Promise.all([
    ensureSignupOfficesLoaded(),
    typeof loadDistrictPack === "function"
      ? loadDistrictPack(dc, { isExplore: true })
      : Promise.resolve(null),
  ]);

  const offices = [];
  const doByPin = new Map();
  const doByNameKey = new Map();
  const ndSoKeys = new Set();

  // 1. Add real Supabase offices in this district first (preserves real positive IDs)
  (Array.isArray(dbCatalog) ? dbCatalog : []).forEach((o) => {
    if (Number(o.district_code) !== dc) return;
    if (o.is_home_hub || isSortingHubType(o.office_type)) {
      return;
    }
    const item = { ...o, _fromPack: false };
    offices.push(item);
    if (!o.is_non_delivery) {
      if (o.pin) doByPin.set(Number(o.pin), item);
      const nk = normalizeOfficeKey(o.office_name);
      if (nk) doByNameKey.set(nk, item);
    } else if (o.pin) {
      ndSoKeys.add(`${Number(o.pin)}|${normalizeOfficeKey(o.office_name)}`);
    }
  });

  const bosByPin = new Map();

  // 2. Merge missing Delivery HO/SOs, Non-Delivery SOs & BOs from static district pack
  if (pack && Number(pack.dc) === dc) {
    const divs = Array.isArray(pack.divs) ? pack.divs : [];
    const dosArr = Array.isArray(pack.dos) ? pack.dos : [];
    const posArr = Array.isArray(pack.pos) ? pack.pos : [];

    for (let i = 0; i < dosArr.length; i++) {
      const [pin, name, type, divIdx, lat, lng] = dosArr[i];
      const pinNum = Number(pin);
      const cleanName = String(name || "").trim();
      if (!Number.isFinite(pinNum) || !cleanName) continue;
      const divName = divs[divIdx] || "";
      const existing =
        doByPin.get(pinNum) || doByNameKey.get(normalizeOfficeKey(cleanName));
      if (existing) {
        if (!existing.division_name && divName)
          existing.division_name = divName;
        if (existing.lat == null && lat != null) existing.lat = lat;
        if (existing.lng == null && lng != null) existing.lng = lng;
        continue;
      }
      const packDo = {
        id: null,
        office_name: cleanName,
        office_type: type === "HO" ? "HO" : "SO",
        pin: pinNum,
        is_home_hub: false,
        branch_office_id: null,
        parent_office_name: null,
        is_non_delivery: false,
        district_code: dc,
        division_name: divName,
        lat: lat ?? null,
        lng: lng ?? null,
        _fromPack: true,
      };
      offices.push(packDo);
      doByPin.set(pinNum, packDo);
      doByNameKey.set(normalizeOfficeKey(cleanName), packDo);
    }

    for (let i = 0; i < posArr.length; i++) {
      const [pin, name, _type, isDel, divIdx] = posArr[i];
      const pinNum = Number(pin);
      const cleanName = String(name || "").trim();
      const parent = doByPin.get(pinNum);
      if (!parent || !cleanName) continue;
      const ot = detectOfficeType(cleanName);

      if (ot === "BO") {
        let list = bosByPin.get(pinNum);
        if (!list) {
          list = [];
          bosByPin.set(pinNum, list);
        }
        list.push({
          id: null,
          office_name: cleanName,
          office_id: parent.id || null,
          _fromPack: true,
        });
      } else if (
        ot === "SO" &&
        isDel === 0 &&
        normalizeOfficeKey(cleanName) !== normalizeOfficeKey(parent.office_name)
      ) {
        const ndKey = `${pinNum}|${normalizeOfficeKey(cleanName)}`;
        if (ndSoKeys.has(ndKey)) continue;
        ndSoKeys.add(ndKey);
        offices.push({
          id: parent.id || null,
          office_name: cleanName,
          office_type: "SO",
          pin: pinNum,
          is_home_hub: false,
          branch_office_id: null,
          parent_office_name: parent.office_name,
          is_non_delivery: true,
          district_code: dc,
          division_name: parent.division_name || divs[divIdx] || "",
          lat: parent.lat ?? null,
          lng: parent.lng ?? null,
          _fromPack: true,
        });
      }
    }
  }

  const built = { offices, bosByPin };
  signupDistrictCatalogCache.set(dc, built);
  return built;
}

async function handleSignupDistrictChange() {
  const distSel = document.getElementById("signup-district-select");
  const statusEl = document.getElementById("signup-district-status");
  const offGroup = document.getElementById("signup-office-group");
  const st = profileOfficePickerState.signup;
  if (!distSel) return;

  const dc = Number(distSel.value) || null;
  st.districtCode = dc;
  clearProfileOfficeField("signup", false);
  document.getElementById("signup-bo-group")?.classList.add("hidden");

  if (!dc) {
    offGroup?.classList.add("hidden");
    if (statusEl) {
      statusEl.textContent = "";
      statusEl.classList.add("hidden");
    }
    return;
  }

  if (statusEl) {
    statusEl.textContent = "⏳ Loading district offices...";
    statusEl.classList.remove("hidden");
  }

  const loaded = await ensureSignupDistrictCatalogLoaded(dc);
  if (st.districtCode !== dc) return;

  const deliveryCount = loaded.offices.filter((o) => !o.is_non_delivery).length;
  if (statusEl) {
    statusEl.textContent =
      deliveryCount > 0
        ? `✓ ${deliveryCount} Delivery Offices ready — search below`
        : "No offices found for this district";
  }
  offGroup?.classList.remove("hidden");
}

function buildOfflineOfficeCatalogFallback() {
  const list = [];
  if (
    Array.isArray(cachedDeliveryOffices) &&
    cachedDeliveryOffices.length > 0
  ) {
    cachedDeliveryOffices.forEach((d) => {
      const idNum = Number(d?.id);
      if (!d || d._isBasePack || !Number.isFinite(idNum) || idNum <= 0) return;
      list.push({
        id: idNum,
        office_name: d.office_name,
        office_type: d.office_type,
        pin: d.pin,
        is_home_hub: Boolean(d.is_home_hub),
        district_code: d.district_code ?? null,
        sorting_hub_id: d.sorting_hub_id ?? null,
        branch_office_id: null,
        parent_office_name: null,
        is_non_delivery: false,
      });
    });

    if (Array.isArray(cachedPostOffices) && cachedPostOffices.length > 0) {
      cachedPostOffices.forEach((po) => {
        const poIdNum = Number(po?.id);
        if (!po || po._isBasePack || !Number.isFinite(poIdNum) || poIdNum <= 0)
          return;
        if (detectOfficeType(po.Address) !== "SO") return;
        const parent =
          typeof getDeliveryOfficeById === "function"
            ? getDeliveryOfficeById(po.office_id)
            : null;
        if (
          !parent ||
          parent._isBasePack ||
          parent.is_home_hub ||
          !(Number(parent.id) > 0)
        ) {
          return;
        }
        if (parent.office_type !== "SO" && parent.office_type !== "HO") return;
        if (isSelfParentOfficeRow(po.Address, parent.office_name)) return;
        list.push({
          id: Number(parent.id),
          office_name: po.Address,
          office_type: "SO",
          pin: parent.pin,
          is_home_hub: false,
          branch_office_id: poIdNum,
          parent_office_name: parent.office_name,
          is_non_delivery: true,
        });
      });
    }
  }
  return list;
}

async function ensureSignupOfficesLoaded(force = false) {
  if (!force && signupOfficesCache.length > 0) return signupOfficesCache;

  if (!navigator.onLine) {
    return buildOfflineOfficeCatalogFallback();
  }

  if (!signupOfficesPromise || force) {
    signupOfficesPromise = (async () => {
      try {
        await ensureSupabaseReady();
        if (!supabaseClient) return buildOfflineOfficeCatalogFallback();
        const { data, error } = await supabaseClient.rpc("get_signup_offices");
        if (error) throw error;
        if (Array.isArray(data) && data.length > 0) {
          const list = [...data];
          if (
            !hubRoutingBundle &&
            typeof fetchHubRoutingBundleBackground === "function"
          ) {
            await fetchHubRoutingBundleBackground();
          }
          // Group active sorting_hubs by RMS so staff pick 1 RMS office with branch tags (e.g. NSH · PH)
          const rmsGroups = new Map();
          const hubIdToRmsKey = new Map();
          (hubRoutingBundle?.hubs || []).forEach((h) => {
            if (!h || !isSortingHubType(h.type)) return;
            const rmsLabel = String(h.rms || h.name || "").trim();
            const rmsKey = normalizeOfficeKey(rmsLabel);
            if (!rmsKey) return;
            hubIdToRmsKey.set(Number(h.id), rmsKey);

            let grp = rmsGroups.get(rmsKey);
            if (!grp) {
              grp = {
                rmsName: rmsLabel,
                defaultHubId: Number(h.id),
                hasMailDefault: h.stream === "MAIL",
                pin: h.pin || null,
                types: [],
                searchTerms: new Set(),
              };
              rmsGroups.set(rmsKey, grp);
            } else if (!grp.hasMailDefault && h.stream === "MAIL") {
              grp.defaultHubId = Number(h.id);
              grp.hasMailDefault = true;
              if (h.pin) grp.pin = h.pin;
            }
            if (!grp.pin && h.pin) grp.pin = h.pin;
            const shortType =
              h.type === "L1_PH" || h.type === "L2_PH" ? "PH" : h.type;
            if (!grp.types.includes(shortType)) grp.types.push(shortType);
            if (h.name) grp.searchTerms.add(String(h.name));
            if (Array.isArray(h.aliases)) {
              h.aliases.forEach((a) => {
                if (a) grp.searchTerms.add(String(a));
              });
            }
          });

          const existingRmsKeys = new Set();
          list.forEach((o) => {
            if (!o.is_home_hub && !isSortingHubType(o.office_type)) return;
            const rk =
              hubIdToRmsKey.get(Number(o.sorting_hub_id || 0)) ||
              normalizeOfficeKey(o.office_name);
            if (rk) existingRmsKeys.add(rk);
            const grp = rk ? rmsGroups.get(rk) : null;
            if (grp) {
              o.rms_branches_pill = grp.types.join(" · ");
              o.rms_branches_text = Array.from(grp.searchTerms).join(" ");
            }
          });

          rmsGroups.forEach((grp, rmsKey) => {
            if (existingRmsKeys.has(rmsKey)) return;
            list.push({
              id: null,
              office_name: grp.rmsName,
              office_type: "RMS",
              pin: grp.pin,
              is_home_hub: true,
              branch_office_id: null,
              parent_office_name: null,
              is_non_delivery: false,
              district_code: null,
              sorting_hub_id: grp.defaultHubId,
              rms_branches_pill: grp.types.join(" · "),
              rms_branches_text: Array.from(grp.searchTerms).join(" "),
              _fromHubBundle: true,
            });
          });
          signupOfficesCache = list;
          return signupOfficesCache;
        }
      } catch (err) {
        console.warn("get_signup_offices failed:", err?.message || err);
      } finally {
        signupOfficesPromise = null;
      }
      return buildOfflineOfficeCatalogFallback();
    })();
  }
  return signupOfficesPromise;
}

async function ensureSignupBosLoaded(parentOfficeId) {
  const pid = Number(parentOfficeId);
  if (!pid) return [];
  if (signupBosCacheByParent.has(pid)) return signupBosCacheByParent.get(pid);

  if (Array.isArray(cachedPostOffices) && cachedPostOffices.length > 0) {
    const localBos = cachedPostOffices
      .filter((r) => {
        const idNum = Number(r?.id);
        return (
          r &&
          !r._isBasePack &&
          Number.isFinite(idNum) &&
          idNum > 0 &&
          Number(r.office_id) === pid &&
          detectOfficeType(r.Address) === "BO"
        );
      })
      .map((r) => ({
        id: Number(r.id),
        office_name: r.Address,
        office_id: pid,
      }))
      .sort((a, b) => a.office_name.localeCompare(b.office_name));
    if (localBos.length > 0 || !navigator.onLine) {
      signupBosCacheByParent.set(pid, localBos);
      return localBos;
    }
  }

  if (!navigator.onLine) return [];
  try {
    await ensureSupabaseReady();
    const { data, error } = await supabaseClient.rpc(
      "get_signup_branch_offices",
      { p_parent_office_id: pid }
    );
    if (error) throw error;
    const rows = Array.isArray(data) ? data : [];
    signupBosCacheByParent.set(pid, rows);
    return rows;
  } catch (err) {
    console.warn("get_signup_branch_offices failed:", err?.message || err);
    return [];
  }
}

function getOfficeAdminBadgeHTML(extraStyle = "") {
  const styleAttr = extraStyle ? ` style="${escapeHTML(extraStyle)}"` : "";
  return `<span class="member-admin-badge"${styleAttr} title="Office Admin for their delivery office"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path></svg><span>Office Admin</span></span>`;
}

function formatProfileOfficeDisplay(profileData) {
  if (!profileData) return { primary: "", secondary: "" };
  const oType = String(profileData.office_type || "").toUpperCase();
  const officeId = profileData.office_id ? Number(profileData.office_id) : null;
  const branchId = profileData.branch_office_id
    ? Number(profileData.branch_office_id)
    : null;

  let parentName = String(profileData.office_name || "").trim();
  if (!parentName && officeId && typeof getDeliveryOfficeById === "function") {
    parentName = getDeliveryOfficeById(officeId)?.office_name || "";
  }

  let branchName = String(profileData.branch_office_name || "").trim();
  if (!branchName && branchId && Array.isArray(cachedPostOffices)) {
    const boRow = cachedPostOffices.find((r) => Number(r.id) === branchId);
    if (boRow) branchName = boRow.Address || "";
  }

  if (branchId && branchName) {
    const subPrefix = oType === "SO" ? "Non-Delivery SO" : "Branch Office";
    return {
      primary: branchName,
      secondary: parentName ? `${subPrefix} • Under ${parentName}` : subPrefix,
    };
  }
  if (parentName) {
    return {
      primary: parentName,
      secondary: OFFICE_TYPE_LABELS[oType] || oType || "",
    };
  }
  return { primary: "", secondary: "" };
}

function syncEditProfileAdminPauseNote() {
  const noteEl = document.getElementById("edit-profile-admin-pause-note");
  if (!noteEl) return;
  if (isCurrentUserSuperadmin || isCurrentUserAdmin) {
    noteEl.classList.add("hidden");
    return;
  }

  const st = profileOfficePickerState["edit-profile"];
  const curDesig =
    document.getElementById("edit-profile-designation")?.value || "";
  const curType =
    document.getElementById("edit-profile-office-type")?.value || "";

  const changed =
    curDesig !== st.origDesignation ||
    curType !== st.origOfficeType ||
    (st.officeId ?? null) !== (st.origOfficeId ?? null) ||
    (st.branchOfficeId ?? null) !== (st.origBranchOfficeId ?? null);

  const isEligibleNow =
    !st.branchOfficeId &&
    Boolean(st.officeId) &&
    ((curDesig === "Post Master (PM)" && curType === "HO") ||
      (curDesig === "Sub Post Master (SPM)" && curType === "SO"));

  const showPause = changed && (st.origOfficeAdminVerified || isEligibleNow);
  noteEl.classList.toggle("hidden", !showPause);
}

function clearProfileBoField(scope, shouldFocus = true) {
  const st = profileOfficePickerState[scope];
  if (!st) return;
  st.branchOfficeId = null;
  st.branchOfficeName = "";
  const boInput = document.getElementById(`${scope}-bo-input`);
  const boClear = document.getElementById(`${scope}-bo-clear`);
  setOfficeInputLocked(boInput, false, "", boClear);
  if (shouldFocus && boInput) {
    boInput.focus();
    handleProfileBoSearchInput(scope, boInput);
  }
  if (scope === "edit-profile") syncEditProfileAdminPauseNote();
}

function clearProfileOfficeField(scope, shouldFocus = true) {
  const st = profileOfficePickerState[scope];
  if (!st) return;
  st.officeId = null;
  st.officeName = "";
  st.branchOfficeId = null;
  st.branchOfficeName = "";
  st.isNonDeliverySo = false;
  if (scope === "signup") {
    st.sortingHubId = null;
    st.officePin = null;
    st.parentOfficeName = "";
    st.officeDivision = "";
    st.officeLat = null;
    st.officeLng = null;
  }

  const offInput = document.getElementById(`${scope}-office-input`);
  const offClear = document.getElementById(`${scope}-office-clear`);
  const boInput = document.getElementById(`${scope}-bo-input`);
  const boClear = document.getElementById(`${scope}-bo-clear`);
  setOfficeInputLocked(offInput, false, "", offClear);
  document.getElementById(`${scope}-bo-group`)?.classList.add("hidden");
  setOfficeInputLocked(boInput, false, "", boClear);

  if (shouldFocus && offInput) {
    offInput.focus();
    handleProfileOfficeSearchInput(scope, offInput);
  }
  if (scope === "edit-profile") syncEditProfileAdminPauseNote();
}

function handleProfileOfficeDesignationChange(
  scope,
  preserveSelection = false
) {
  const st = profileOfficePickerState[scope];
  const desigEl = document.getElementById(`${scope}-designation`);
  const typeGroup = document.getElementById(`${scope}-office-type-group`);
  const typeSelect = document.getElementById(`${scope}-office-type`);
  const offGroup = document.getElementById(`${scope}-office-group`);
  const boGroup = document.getElementById(`${scope}-bo-group`);
  if (!st || !desigEl || !typeSelect) return;

  const desig = desigEl.value || "";
  const allowedTypes = DESIGNATION_OFFICE_TYPES[desig] || [];

  if (allowedTypes.length === 0) {
    st.officeType = "";
    typeSelect.innerHTML = "";
    typeSelect.value = "";
    clearProfileOfficeField(scope, false);
    typeGroup?.classList.add("hidden");
    if (scope === "signup") {
      document.getElementById("signup-location-group")?.classList.add("hidden");
    }
    offGroup?.classList.add("hidden");
    boGroup?.classList.add("hidden");
    if (scope === "edit-profile") syncEditProfileAdminPauseNote();
    return;
  }

  let optionsHtml = "";
  if (allowedTypes.length > 1) {
    optionsHtml += `<option value="" disabled ${
      !preserveSelection || !allowedTypes.includes(st.officeType)
        ? "selected"
        : ""
    }>Select office type</option>`;
  }
  allowedTypes.forEach((t) => {
    optionsHtml += `<option value="${t}">${escapeHTML(
      OFFICE_TYPE_LABELS[t] || t
    )}</option>`;
  });
  typeSelect.innerHTML = optionsHtml;
  typeGroup?.classList.toggle("hidden", allowedTypes.length === 1);

  let nextType = "";
  if (allowedTypes.length === 1) {
    nextType = allowedTypes[0];
  } else if (preserveSelection && allowedTypes.includes(st.officeType)) {
    nextType = st.officeType;
  }
  typeSelect.value = nextType;

  // Post Man cannot stay linked to a Non-Delivery SO
  const keepOffice =
    preserveSelection &&
    nextType === st.officeType &&
    !(desig === "Post Man" && st.isNonDeliverySo);

  handleProfileOfficeTypeChange(scope, keepOffice);
  if (!preserveSelection) {
    ensureSignupOfficesLoaded();
  }
}

function handleProfileOfficeTypeChange(scope, preserveSelection = false) {
  const st = profileOfficePickerState[scope];
  const typeSelect = document.getElementById(`${scope}-office-type`);
  const offGroup = document.getElementById(`${scope}-office-group`);
  const offLabel = document.getElementById(`${scope}-office-label`);
  const offInput = document.getElementById(`${scope}-office-input`);
  const boGroup = document.getElementById(`${scope}-bo-group`);
  const locGroup =
    scope === "signup"
      ? document.getElementById("signup-location-group")
      : null;
  if (!st || !typeSelect) return;

  const nextType = typeSelect.value || "";
  st.officeType = nextType;

  if (!preserveSelection) {
    clearProfileOfficeField(scope, false);
  }

  if (!nextType) {
    locGroup?.classList.add("hidden");
    offGroup?.classList.add("hidden");
    boGroup?.classList.add("hidden");
    if (scope === "edit-profile") syncEditProfileAdminPauseNote();
    return;
  }

  const needsDistrictPicker =
    scope === "signup" && ["HO", "SO", "BO"].includes(nextType);

  if (locGroup) {
    locGroup.classList.toggle("hidden", !needsDistrictPicker);
    if (needsDistrictPicker) {
      ensureSignupLocationReady();
    }
  }

  const hideOfficeUntilDistrict = Boolean(
    needsDistrictPicker && !st.districtCode
  );
  offGroup?.classList.toggle("hidden", hideOfficeUntilDistrict);

  const hasOfficePicked = Boolean(st.officeId || st.officePin);
  if (nextType === "BO") {
    if (offLabel) offLabel.textContent = "Parent SO / HO";
    if (offInput) {
      offInput.placeholder = "Search & Select Parent SO or HO...";
    }
    boGroup?.classList.toggle(
      "hidden",
      hideOfficeUntilDistrict || !hasOfficePicked
    );
  } else if (nextType === "RMS") {
    if (offLabel) offLabel.textContent = "RMS Office";
    if (offInput) {
      offInput.placeholder = "Search & Select RMS Office...";
    }
    boGroup?.classList.add("hidden");
  } else {
    if (offLabel) offLabel.textContent = `Office (${nextType})`;
    if (offInput) {
      offInput.placeholder = `Search & Select ${nextType}...`;
    }
    boGroup?.classList.add("hidden");
  }

  if (scope === "edit-profile") syncEditProfileAdminPauseNote();
}

async function handleProfileOfficeSearchInput(scope, inputEl) {
  cancelCloseDropdowns();
  cancelOfficeBlurCleanup(inputEl);
  const st = profileOfficePickerState[scope];
  const dropdown = document.getElementById(`${scope}-office-dropdown`);
  const clearBtn = document.getElementById(`${scope}-office-clear`);
  if (!st || !dropdown || !inputEl) return;

  document.querySelectorAll(".autocomplete-dropdown.show").forEach((el) => {
    if (el !== dropdown) el.classList.remove("show");
  });

  const isLocked = isOfficeInputLocked(inputEl);
  const rawVal = inputEl.value || "";
  clearBtn?.classList.toggle("hidden", rawVal.length === 0);

  if (!isLocked && (st.officeId || st.officeName)) {
    st.officeId = null;
    st.officeName = "";
    st.branchOfficeId = null;
    st.branchOfficeName = "";
    st.isNonDeliverySo = false;
    if (scope === "signup") {
      st.sortingHubId = null;
      st.officePin = null;
      st.parentOfficeName = "";
      st.officeDivision = "";
      st.officeLat = null;
      st.officeLng = null;
    }
    document.getElementById(`${scope}-bo-group`)?.classList.add("hidden");
    setOfficeInputLocked(
      document.getElementById(`${scope}-bo-input`),
      false,
      "",
      document.getElementById(`${scope}-bo-clear`)
    );
    if (scope === "edit-profile") syncEditProfileAdminPauseNote();
  }

  const reqSeq = (inputEl._officeSearchSeq =
    (inputEl._officeSearchSeq || 0) + 1);
  const desig = document.getElementById(`${scope}-designation`)?.value || "";
  const oType = st.officeType;

  let catalog = [];
  if (
    scope === "signup" &&
    ["HO", "SO", "BO"].includes(oType) &&
    st.districtCode
  ) {
    const distCat = await ensureSignupDistrictCatalogLoaded(st.districtCode);
    catalog = distCat.offices || [];
  } else {
    catalog = await ensureSignupOfficesLoaded();
  }
  if (inputEl._officeSearchSeq !== reqSeq || inputEl._officeBlurTimer) return;

  // Edit Profile: keep choices strictly inside the signed-in user's own RMS / cocoon
  if (scope === "edit-profile" && !isCurrentUserSuperadmin) {
    const myHubId = Number(activeCocoon?.sorting_hub_id || 0);
    const myRmsKey = normalizeOfficeKey(activeCocoon?.rms_name || "");
    const myRmsHubIds = new Set(
      (typeof getAvailableDutyHubs === "function"
        ? getAvailableDutyHubs()
        : []
      ).map((h) => Number(h.sorting_hub_id))
    );
    if (myHubId) myRmsHubIds.add(myHubId);
    const mySyncDcs =
      typeof getSyncCocoonDistricts === "function"
        ? getSyncCocoonDistricts()
        : [];

    catalog = catalog.filter((o) => {
      if (o.is_home_hub || isSortingHubType(o.office_type)) {
        if (myRmsKey && normalizeOfficeKey(o.office_name) === myRmsKey) {
          return true;
        }
        return (
          myRmsHubIds.size === 0 ||
          myRmsHubIds.has(Number(o.sorting_hub_id || 0))
        );
      }
      if (mySyncDcs.length > 0 && o.district_code) {
        return mySyncDcs.includes(Number(o.district_code));
      }
      return (
        typeof isDistrictInActiveCocoon !== "function" ||
        isDistrictInActiveCocoon(o.district_code)
      );
    });
  }

  let pool = catalog.filter((o) => {
    if (oType === "BO") {
      return (
        !o.is_home_hub &&
        !o.is_non_delivery &&
        (o.office_type === "SO" || o.office_type === "HO")
      );
    }
    if (oType === "SO") {
      if (o.office_type !== "SO") return false;
      if (desig === "Post Man" && o.is_non_delivery) return false;
      return true;
    }
    if (oType === "RMS") {
      return Boolean(o.is_home_hub || isSortingHubType(o.office_type));
    }
    return o.office_type === oType;
  });

  const q = isLocked ? "" : rawVal.trim();
  if (q) {
    pool = pool
      .map((o) => ({
        item: o,
        rank: rankOfficeDropdownMatch(
          o.office_name,
          o.pin,
          q,
          o.parent_office_name || o.rms_branches_text || ""
        ),
      }))
      .filter((x) => x.rank >= 0)
      .sort(
        (a, b) =>
          a.rank - b.rank ||
          String(a.item.office_name || "").localeCompare(
            String(b.item.office_name || "")
          )
      )
      .map((x) => x.item);
  } else {
    pool.sort((a, b) =>
      String(a.office_name || "").localeCompare(String(b.office_name || ""))
    );
  }

  st.lastOfficeOptions = pool;

  if (pool.length === 0) {
    dropdown.innerHTML = `<div class="autocomplete-item" style="cursor:default; color:var(--text-light); font-size:13px;">No matching ${escapeHTML(
      oType || "office"
    )} found</div>`;
    dropdown.classList.add("show");
    return;
  }

  dropdown.scrollTop = 0;
  dropdown.innerHTML = pool
    .map((o, idx) => {
      const tagText = o.is_non_delivery
        ? `ND • ${o.parent_office_name || o.pin || ""}`
        : o.rms_branches_pill
        ? o.rms_branches_pill
        : o.pin
        ? String(o.pin)
        : o.office_type;
      const isSelected = Boolean(
        (isLocked &&
          st.officeName &&
          normalizeOfficeKey(o.office_name) ===
            normalizeOfficeKey(st.officeName) &&
          Boolean(o.is_non_delivery) === Boolean(st.isNonDeliverySo)) ||
          (q && idx === 0)
      );

      return `<div class="autocomplete-item${
        isSelected ? " is-selected" : ""
      }" onpointerdown="event.preventDefault(); cancelCloseDropdowns(); cancelOfficeBlurCleanup(this);" onclick="pickProfileOfficeByIndex('${escapeForOnclick(
        scope
      )}', ${idx})">
        <div class="ac-item-main">
          <span class="ac-item-icon">🏢</span>
          <span class="ac-item-name">${escapeHTML(o.office_name)}</span>
        </div>
        <span class="ac-item-pin">${escapeHTML(tagText)}</span>
      </div>`;
    })
    .join("");
  dropdown.classList.add("show");
}

function pickProfileOfficeByIndex(scope, idx) {
  const st = profileOfficePickerState[scope];
  const opt = st?.lastOfficeOptions?.[Number(idx)];
  if (!st || !opt) return;

  st.officeId = opt.id !== null && opt.id !== undefined ? Number(opt.id) : null;
  st.officeName = String(opt.office_name || "");
  st.isNonDeliverySo = Boolean(opt.is_non_delivery);

  if (scope === "signup") {
    st.sortingHubId = opt.sorting_hub_id ? Number(opt.sorting_hub_id) : null;
    st.officePin = opt.pin ? Number(opt.pin) : null;
    st.parentOfficeName = opt.is_non_delivery
      ? String(opt.parent_office_name || "")
      : st.officeName;
    st.officeDivision = String(opt.division_name || "");
    st.officeLat = opt.lat ?? null;
    st.officeLng = opt.lng ?? null;
    if (!st.districtCode && opt.district_code) {
      st.districtCode = Number(opt.district_code);
    }
  }

  const offInput = document.getElementById(`${scope}-office-input`);
  const offClear = document.getElementById(`${scope}-office-clear`);
  setOfficeInputLocked(offInput, true, st.officeName, offClear);
  offInput?.blur();
  closeAllDropdowns();

  if (st.officeType === "BO") {
    st.branchOfficeId = null;
    st.branchOfficeName = "";
    const boInput = document.getElementById(`${scope}-bo-input`);
    const boClear = document.getElementById(`${scope}-bo-clear`);
    setOfficeInputLocked(boInput, false, "", boClear);
    document.getElementById(`${scope}-bo-group`)?.classList.remove("hidden");
    getProfileBoListForState(scope).then(() => {
      if (boInput && !isOfficeInputLocked(boInput)) {
        boInput.focus();
        handleProfileBoSearchInput(scope, boInput);
      }
    });
  } else if (opt.is_non_delivery) {
    st.branchOfficeId = opt.branch_office_id
      ? Number(opt.branch_office_id)
      : null;
    st.branchOfficeName = st.officeName;
    document.getElementById(`${scope}-bo-group`)?.classList.add("hidden");
  } else {
    st.branchOfficeId = null;
    st.branchOfficeName = "";
    document.getElementById(`${scope}-bo-group`)?.classList.add("hidden");
  }

  if (scope === "edit-profile") syncEditProfileAdminPauseNote();
}

async function getProfileBoListForState(scope) {
  const st = profileOfficePickerState[scope];
  if (!st) return [];

  const merged = [];
  const seenKeys = new Set();

  if (st.officeId) {
    const dbBos = await ensureSignupBosLoaded(st.officeId);
    (Array.isArray(dbBos) ? dbBos : []).forEach((b) => {
      const k = normalizeOfficeKey(b.office_name);
      if (k) seenKeys.add(k);
      merged.push(b);
    });
  }

  if (scope === "signup" && st.districtCode && st.officePin) {
    const distCat = await ensureSignupDistrictCatalogLoaded(st.districtCode);
    const packBos = distCat.bosByPin?.get(Number(st.officePin)) || [];
    packBos.forEach((b) => {
      const k = normalizeOfficeKey(b.office_name);
      if (k && seenKeys.has(k)) return;
      if (k) seenKeys.add(k);
      merged.push(b);
    });
  }

  merged.sort((a, b) =>
    String(a.office_name || "").localeCompare(String(b.office_name || ""))
  );
  return merged;
}

async function handleProfileBoSearchInput(scope, inputEl) {
  cancelCloseDropdowns();
  cancelOfficeBlurCleanup(inputEl);
  const st = profileOfficePickerState[scope];
  const dropdown = document.getElementById(`${scope}-bo-dropdown`);
  const clearBtn = document.getElementById(`${scope}-bo-clear`);
  if (!st || !dropdown || !inputEl || (!st.officeId && !st.officePin)) return;

  document.querySelectorAll(".autocomplete-dropdown.show").forEach((el) => {
    if (el !== dropdown) el.classList.remove("show");
  });

  const isLocked = isOfficeInputLocked(inputEl);
  const rawVal = inputEl.value || "";
  clearBtn?.classList.toggle("hidden", rawVal.length === 0);

  if (!isLocked && (st.branchOfficeId || st.branchOfficeName)) {
    st.branchOfficeId = null;
    st.branchOfficeName = "";
    if (scope === "edit-profile") syncEditProfileAdminPauseNote();
  }

  const reqSeq = (inputEl._officeSearchSeq =
    (inputEl._officeSearchSeq || 0) + 1);
  let bos = await getProfileBoListForState(scope);
  if (inputEl._officeSearchSeq !== reqSeq || inputEl._officeBlurTimer) return;

  const q = isLocked ? "" : rawVal.trim();
  if (q) {
    bos = bos
      .map((b) => ({
        item: b,
        rank: rankOfficeDropdownMatch(b.office_name, "", q),
      }))
      .filter((x) => x.rank >= 0)
      .sort(
        (a, b) =>
          a.rank - b.rank ||
          String(a.item.office_name || "").localeCompare(
            String(b.item.office_name || "")
          )
      )
      .map((x) => x.item);
  }

  st.lastBoOptions = bos;

  if (bos.length === 0) {
    dropdown.innerHTML = `<div class="autocomplete-item" style="cursor:default; color:var(--text-light); font-size:13px;">No Branch Offices found under ${escapeHTML(
      st.officeName || "this office"
    )}</div>`;
    dropdown.classList.add("show");
    return;
  }

  dropdown.scrollTop = 0;
  dropdown.innerHTML = bos
    .map((b, idx) => {
      const isSelected = Boolean(
        (isLocked &&
          st.branchOfficeName &&
          normalizeOfficeKey(b.office_name) ===
            normalizeOfficeKey(st.branchOfficeName)) ||
          (q && idx === 0)
      );
      return `<div class="autocomplete-item${
        isSelected ? " is-selected" : ""
      }" onpointerdown="event.preventDefault(); cancelCloseDropdowns(); cancelOfficeBlurCleanup(this);" onclick="pickProfileBoByIndex('${escapeForOnclick(
        scope
      )}', ${idx})">
        <div class="ac-item-main">
          <span class="ac-item-icon">📮</span>
          <span class="ac-item-name">${escapeHTML(b.office_name)}</span>
        </div>
        <span class="ac-item-pin">BO</span>
      </div>`;
    })
    .join("");
  dropdown.classList.add("show");
}

function pickProfileBoByIndex(scope, idx) {
  const st = profileOfficePickerState[scope];
  const opt = st?.lastBoOptions?.[Number(idx)];
  if (!st || !opt) return;

  st.branchOfficeId =
    opt.id !== null && opt.id !== undefined ? Number(opt.id) : null;
  st.branchOfficeName = String(opt.office_name || "");
  const boInput = document.getElementById(`${scope}-bo-input`);
  const boClear = document.getElementById(`${scope}-bo-clear`);
  setOfficeInputLocked(boInput, true, st.branchOfficeName, boClear);
  boInput?.blur();
  closeAllDropdowns();
  if (scope === "edit-profile") syncEditProfileAdminPauseNote();
}

function hydrateEditProfileOfficePicker(profileData) {
  const st = profileOfficePickerState["edit-profile"];
  if (!st) return;

  const desig = profileData?.designation || "";
  const rawType = String(profileData?.office_type || "").toUpperCase();
  const oType = isSortingHubType(rawType) ? "RMS" : rawType;
  const officeId = profileData?.office_id
    ? Number(profileData.office_id)
    : null;
  const branchId = profileData?.branch_office_id
    ? Number(profileData.branch_office_id)
    : null;
  const fmt = formatProfileOfficeDisplay(profileData);

  let parentName = String(profileData?.office_name || "").trim();
  if (!parentName && officeId && typeof getDeliveryOfficeById === "function") {
    parentName = getDeliveryOfficeById(officeId)?.office_name || "";
  }

  st.origDesignation = desig;
  st.origOfficeType = oType;
  st.origOfficeId = officeId;
  st.origBranchOfficeId = branchId;
  st.origOfficeAdminVerified = Boolean(profileData?.office_admin_verified);

  st.officeType = oType;
  st.officeId = officeId;
  st.branchOfficeId = branchId;
  st.isNonDeliverySo = Boolean(oType === "SO" && branchId);

  if (oType === "BO") {
    st.officeName = parentName;
    st.branchOfficeName = fmt.primary || "";
  } else if (oType === "SO" && branchId) {
    st.officeName = fmt.primary || "";
    st.branchOfficeName = fmt.primary || "";
  } else {
    st.officeName = parentName;
    st.branchOfficeName = "";
  }

  handleProfileOfficeDesignationChange("edit-profile", true);

  const desigEl = document.getElementById("edit-profile-designation");
  const typeEl = document.getElementById("edit-profile-office-type");
  st.origDesignation = desigEl ? desigEl.value || "" : desig;
  st.origOfficeType = typeEl ? typeEl.value || "" : oType;

  const offInput = document.getElementById("edit-profile-office-input");
  const offClear = document.getElementById("edit-profile-office-clear");
  setOfficeInputLocked(
    offInput,
    Boolean(st.officeId && st.officeName),
    st.officeName || "",
    offClear
  );

  const boGroup = document.getElementById("edit-profile-bo-group");
  const boInput = document.getElementById("edit-profile-bo-input");
  const boClear = document.getElementById("edit-profile-bo-clear");
  if (oType === "BO" && officeId) {
    boGroup?.classList.remove("hidden");
    setOfficeInputLocked(
      boInput,
      Boolean(st.branchOfficeId && st.branchOfficeName),
      st.branchOfficeName || "",
      boClear
    );
  } else {
    boGroup?.classList.add("hidden");
    setOfficeInputLocked(boInput, false, "", boClear);
  }

  syncEditProfileAdminPauseNote();
}

function validateProfileOfficeSelection(scope, requireSelection = true) {
  const st = profileOfficePickerState[scope];
  const desig = document.getElementById(`${scope}-designation`)?.value || "";
  const oType = document.getElementById(`${scope}-office-type`)?.value || "";
  const offTyped = (
    document.getElementById(`${scope}-office-input`)?.value || ""
  ).trim();

  if (!requireSelection && !st.officeId && !offTyped && !st.origOfficeId) {
    return {
      ok: true,
      office_type: null,
      office_id: null,
      branch_office_id: null,
      office_name: null,
      branch_office_name: null,
    };
  }

  if (!desig) {
    return { ok: false, error: "Please select your designation." };
  }
  if (!oType) {
    return { ok: false, error: "Please select your Office Type." };
  }
  if (
    scope === "signup" &&
    ["HO", "SO", "BO"].includes(oType) &&
    !st.districtCode
  ) {
    return { ok: false, error: "Please select your State and District." };
  }

  const hasOffice =
    Boolean(st.officeId) ||
    (scope === "signup" &&
      Boolean(st.officeName) &&
      (Boolean(st.officePin) || Boolean(st.sortingHubId)));

      if (!hasOffice) {
        return {
          ok: false,
          error:
            oType === "BO"
              ? "Please select your Parent SO / HO from the list."
              : oType === "RMS"
              ? "Please select your RMS Office from the list."
              : `Please select your ${oType} from the list.`,
        };
      }

  const hasBo =
    Boolean(st.branchOfficeId) ||
    (scope === "signup" && Boolean(st.branchOfficeName));

  if (oType === "BO" && !hasBo) {
    return {
      ok: false,
      error: "Please select your Branch Office (BO) from the list.",
    };
  }
  if (desig === "Post Man" && st.isNonDeliverySo) {
    return {
      ok: false,
      error: "Post Man can only be linked to a Delivery SO or HO.",
    };
  }

  return {
    ok: true,
    office_type: oType,
    office_id: st.officeId || null,
    branch_office_id: st.branchOfficeId || null,
    home_district_code: st.districtCode || null,
    sorting_hub_id: st.sortingHubId || null,
    office_pin: st.officePin || null,
    parent_office_name:
      scope === "signup" ? st.parentOfficeName || st.officeName || null : null,
    office_division: st.officeDivision || null,
    office_lat: st.officeLat ?? null,
    office_lng: st.officeLng ?? null,
    office_name:
      oType === "BO" || !st.isNonDeliverySo
        ? st.officeName
        : (typeof getDeliveryOfficeById === "function"
            ? getDeliveryOfficeById(st.officeId)?.office_name
            : null) ||
          st.parentOfficeName ||
          st.officeName,
    branch_office_name:
      st.branchOfficeId || (scope === "signup" && st.branchOfficeName)
        ? st.branchOfficeName
        : null,
  };
}

function switchToSignUpFromAlert() {
  switchTab("signup");
  setTimeout(() => {
    const nameInput = document.getElementById("signup-name");
    if (nameInput) {
      nameInput.focus();
      nameInput.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, 80);
}

// --- FORGOT PASSWORD (6-DIGIT OTP CODE) & CHANGE PASSWORD ---
let isPasswordRecoveryMode = false;
let fpResetTargetEmail = "";
let fpOtpVerifiedEmail = null;
let fpCooldownTimer = null;
let fpCooldownRemaining = 0;

function hasRecoveryUrlParams() {
  const hash = String(window.location.hash || "");
  const search = String(window.location.search || "");
  return /type=recovery/i.test(hash) || /type=recovery/i.test(search);
}

function setModalAlert(boxId, message, type = "error") {
  const box = document.getElementById(boxId);
  if (!box) return;
  if (!message) {
    box.className = "alert";
    box.textContent = "";
    return;
  }
  box.className = `alert ${type}`;
  box.textContent = message;
  if (type === "error" && navigator.vibrate) {
    navigator.vibrate([50, 50, 50]);
  }
}

function setForgotPasswordInputsDisabled(
  requestDisabled,
  resetDisabled = requestDisabled
) {
  const emailEl = document.getElementById("fp-email-input");
  const otpEl = document.getElementById("fp-otp-input");
  const newPwEl = document.getElementById("fp-new-password");
  const confPwEl = document.getElementById("fp-confirm-password");

  if (emailEl) emailEl.disabled = requestDisabled;
  if (otpEl) {
    if (resetDisabled) otpEl.value = "";
    otpEl.disabled = resetDisabled || Boolean(fpOtpVerifiedEmail);
  }
  if (newPwEl) {
    if (resetDisabled) newPwEl.value = "";
    newPwEl.disabled = resetDisabled;
  }
  if (confPwEl) {
    if (resetDisabled) confPwEl.value = "";
    confPwEl.disabled = resetDisabled;
  }
}

function syncForgotPasswordStepUI(mode = "request") {
  const isReset = mode === "reset";
  const titleEl = document.getElementById("fp-modal-title");
  const subEl = document.getElementById("fp-modal-subtitle");
  const emailDisp = document.getElementById("fp-reset-email-display");
  const otpGroup = document.getElementById("fp-otp-group");

  document
    .getElementById("fp-request-step")
    ?.classList.toggle("hidden", isReset);
  document
    .getElementById("fp-reset-step")
    ?.classList.toggle("hidden", !isReset);

  if (emailDisp) {
    emailDisp.textContent = fpResetTargetEmail || "your email";
  }
  if (otpGroup) {
    otpGroup.classList.toggle("hidden", Boolean(fpOtpVerifiedEmail));
  }

  setForgotPasswordInputsDisabled(isReset, !isReset);

  if (titleEl) {
    titleEl.textContent = isReset ? "Reset Password" : "Forgot Password";
  }
  if (subEl) {
    subEl.textContent = isReset
      ? "Enter your 6-digit code and new password"
      : "Receive a 6-digit reset code by email";
  }
}

function updateForgotCooldownUI() {
  const sendBtn = document.getElementById("fp-send-btn");
  if (
    sendBtn &&
    !sendBtn.classList.contains("is-loading") &&
    !sendBtn.classList.contains("is-success")
  ) {
    if (fpCooldownRemaining > 0) {
      sendBtn.disabled = true;
      sendBtn.textContent = `Resend in ${fpCooldownRemaining}s`;
    } else {
      sendBtn.disabled = false;
      sendBtn.textContent = "Send 6-Digit Code";
    }
  }

  const resendBtn = document.getElementById("fp-resend-btn");
  if (resendBtn && resendBtn.dataset.sending !== "1") {
    if (fpCooldownRemaining > 0) {
      resendBtn.disabled = true;
      resendBtn.style.opacity = "0.55";
      resendBtn.textContent = `Resend in ${fpCooldownRemaining}s`;
    } else {
      resendBtn.disabled = false;
      resendBtn.style.opacity = "";
      resendBtn.textContent = "Resend Code";
    }
  }
}

function startForgotCooldown(seconds = 60) {
  clearInterval(fpCooldownTimer);
  fpCooldownRemaining = Math.max(1, Number(seconds) || 60);
  updateForgotCooldownUI();

  fpCooldownTimer = setInterval(() => {
    fpCooldownRemaining--;
    if (fpCooldownRemaining <= 0) {
      fpCooldownRemaining = 0;
      clearInterval(fpCooldownTimer);
      fpCooldownTimer = null;
    }
    updateForgotCooldownUI();
  }, 1000);
}

function openForgotPasswordModal(forceResetStep = false) {
  window.ensureModalMounted?.("forgot-password-modal-overlay");
  setModalAlert("fp-alert-box", "");
  const emailInput = document.getElementById("fp-email-input");
  const authEmail = document.getElementById("email")?.value.trim() || "";
  if (emailInput && authEmail) {
    emailInput.value = authEmail;
  }

  fpOtpVerifiedEmail = forceResetStep ? "__LINK_RECOVERY__" : null;
  if (!forceResetStep) {
    fpResetTargetEmail = authEmail;
  }

  ["fp-otp-input", "fp-new-password", "fp-confirm-password"].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.value = "";
  });

  const sendBtn = document.getElementById("fp-send-btn");
  if (sendBtn) {
    delete sendBtn.dataset.originalHtml;
    setButtonState(sendBtn, "idle");
  }
  const saveBtn = document.getElementById("fp-save-btn");
  if (saveBtn) {
    delete saveBtn.dataset.originalHtml;
    setButtonState(saveBtn, "idle", "Update Password");
  }

  const isReset = Boolean(forceResetStep || isPasswordRecoveryMode);
  syncForgotPasswordStepUI(isReset ? "reset" : "request");
  updateForgotCooldownUI();

  document
    .getElementById("forgot-password-modal-overlay")
    ?.classList.add("show");
  setTimeout(() => {
    if (isReset) {
      const target = fpOtpVerifiedEmail
        ? document.getElementById("fp-new-password")
        : document.getElementById("fp-otp-input");
      target?.focus();
    } else {
      emailInput?.focus();
    }
  }, 120);
}

async function backToForgotPasswordRequestStep() {
  setModalAlert("fp-alert-box", "");
  if (isPasswordRecoveryMode || fpOtpVerifiedEmail) {
    isPasswordRecoveryMode = false;
    fpOtpVerifiedEmail = null;
    try {
      await ensureSupabaseReady();
      if (supabaseClient) await supabaseClient.auth.signOut({ scope: "local" });
    } catch (_) {}
  }
  syncForgotPasswordStepUI("request");
  updateForgotCooldownUI();
  setTimeout(() => document.getElementById("fp-email-input")?.focus(), 80);
}

async function closeForgotPasswordModal() {
  document
    .getElementById("forgot-password-modal-overlay")
    ?.classList.remove("show");
  const hadRecoverySession = Boolean(
    isPasswordRecoveryMode || fpOtpVerifiedEmail
  );
  isPasswordRecoveryMode = false;
  fpOtpVerifiedEmail = null;
  setForgotPasswordInputsDisabled(true);

  if (hadRecoverySession) {
    try {
      await ensureSupabaseReady();
      if (supabaseClient) await supabaseClient.auth.signOut({ scope: "local" });
    } catch (_) {}
  }
}

async function sendForgotPasswordCode() {
  if (fpCooldownRemaining > 0) {
    return showToast(
      `⏳ Please wait ${fpCooldownRemaining}s before requesting again.`,
      "info"
    );
  }
  if (!(await ensureOnline("Connect to internet to send a reset code."))) {
    return;
  }

  const emailEl = document.getElementById("fp-email-input");
  const email = (emailEl?.value || "").trim();
  setModalAlert("fp-alert-box", "");

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    setModalAlert(
      "fp-alert-box",
      "Please enter a valid registered email address."
    );
    emailEl?.focus();
    return;
  }

  const btn = document.getElementById("fp-send-btn");
  delete btn.dataset.originalHtml;
  setButtonState(btn, "loading", "Checking...");

  try {
    await ensureSupabaseReady();

    let accountExists = null;
    try {
      const { data, error: chkErr } = await supabaseClient.rpc(
        "check_login_account_exists",
        { p_email: email }
      );
      if (!chkErr && typeof data === "boolean") {
        accountExists = data;
      }
    } catch (_) {}

    if (accountExists === false) {
      setButtonState(btn, "idle");
      updateForgotCooldownUI();
      setModalAlert(
        "fp-alert-box",
        "No account found for this email. Check spelling or create an account on the Sign Up tab."
      );
      return;
    }

    setButtonState(btn, "loading", "Sending...");
    const { error } = await supabaseClient.auth.resetPasswordForEmail(email);
    if (error) throw error;

    fpResetTargetEmail = email;
    fpOtpVerifiedEmail = null;

    delete btn.dataset.originalHtml;
    setButtonState(btn, "idle");
    startForgotCooldown(60);

    syncForgotPasswordStepUI("reset");
    showToast("✉️ 6-digit reset code sent!", "success");
    setTimeout(() => document.getElementById("fp-otp-input")?.focus(), 100);
  } catch (err) {
    delete btn.dataset.originalHtml;
    setButtonState(btn, "idle");
    updateForgotCooldownUI();
    const rawMsg = String(err?.message || "Could not send reset code.");
    if (/rate limit|too many requests|429/i.test(rawMsg)) {
      startForgotCooldown(60);
      setModalAlert(
        "fp-alert-box",
        "Too many email requests right now. Please wait a minute or ask the admin for a password reset."
      );
    } else {
      setModalAlert("fp-alert-box", rawMsg);
    }
  }
}

async function resendForgotPasswordCode() {
  if (fpCooldownRemaining > 0) {
    return showToast(
      `⏳ Please wait ${fpCooldownRemaining}s before resending.`,
      "info"
    );
  }
  if (!fpResetTargetEmail) {
    return backToForgotPasswordRequestStep();
  }
  if (!(await ensureOnline("Connect to internet to resend the reset code."))) {
    return;
  }

  const resendBtn = document.getElementById("fp-resend-btn");
  if (resendBtn) {
    resendBtn.dataset.sending = "1";
    resendBtn.disabled = true;
    resendBtn.textContent = "Sending...";
  }
  setModalAlert("fp-alert-box", "");

  try {
    await ensureSupabaseReady();
    const { error } = await supabaseClient.auth.resetPasswordForEmail(
      fpResetTargetEmail
    );
    if (error) throw error;

    fpOtpVerifiedEmail = null;
    document.getElementById("fp-otp-group")?.classList.remove("hidden");
    const otpEl = document.getElementById("fp-otp-input");
    if (otpEl) {
      otpEl.disabled = false;
      otpEl.value = "";
      otpEl.focus();
    }

    if (resendBtn) delete resendBtn.dataset.sending;
    startForgotCooldown(60);
    showToast("✉️ New 6-digit code sent!", "success");
  } catch (err) {
    if (resendBtn) delete resendBtn.dataset.sending;
    updateForgotCooldownUI();
    const rawMsg = String(err?.message || "Could not resend code.");
    if (/rate limit|too many requests|429/i.test(rawMsg)) {
      startForgotCooldown(60);
      setModalAlert(
        "fp-alert-box",
        "Too many email requests right now. Please wait a minute and try again."
      );
    } else {
      setModalAlert("fp-alert-box", rawMsg);
    }
  }
}

async function submitRecoveryNewPassword() {
  if (!(await ensureOnline("Connect to internet to update password."))) return;

  const otpEl = document.getElementById("fp-otp-input");
  const otp = (otpEl?.value || "").replace(/\D/g, "");
  const newPw = document.getElementById("fp-new-password")?.value || "";
  const confPw = document.getElementById("fp-confirm-password")?.value || "";
  setModalAlert("fp-alert-box", "");

  const alreadyVerified =
    fpOtpVerifiedEmail === "__LINK_RECOVERY__" ||
    (fpOtpVerifiedEmail && fpOtpVerifiedEmail === fpResetTargetEmail);

  if (!alreadyVerified && otp.length !== 6) {
    setModalAlert(
      "fp-alert-box",
      "Please enter the 6-digit verification code from your email."
    );
    otpEl?.focus();
    return;
  }

  if (newPw.length < 6) {
    setModalAlert(
      "fp-alert-box",
      "New password must be at least 6 characters."
    );
    document.getElementById("fp-new-password")?.focus();
    return;
  }
  if (newPw !== confPw) {
    setModalAlert("fp-alert-box", "New passwords do not match.");
    document.getElementById("fp-confirm-password")?.focus();
    return;
  }

  const btn = document.getElementById("fp-save-btn");
  delete btn.dataset.originalHtml;
  setButtonState(
    btn,
    "loading",
    alreadyVerified ? "Updating..." : "Verifying..."
  );

  try {
    await ensureSupabaseReady();

    if (!alreadyVerified) {
      if (!fpResetTargetEmail) {
        throw new Error(
          "Email address missing. Go back and request a new code."
        );
      }

      isPasswordRecoveryMode = true;
      const { error: otpErr } = await supabaseClient.auth.verifyOtp({
        email: fpResetTargetEmail,
        token: otp,
        type: "recovery",
      });

      if (otpErr) {
        isPasswordRecoveryMode = false;
        const msg = String(otpErr.message || "");
        if (/expired|invalid|token/i.test(msg)) {
          throw new Error(
            "Invalid or expired 6-digit code. Check the code or tap Resend Code."
          );
        }
        throw otpErr;
      }

      // Mark verified so a retry (e.g. same-password error) won't re-submit the spent OTP
      fpOtpVerifiedEmail = fpResetTargetEmail;
      document.getElementById("fp-otp-group")?.classList.add("hidden");
      if (otpEl) otpEl.disabled = true;
      setButtonState(btn, "loading", "Updating...");
    }

    const { data: sessData } = await supabaseClient.auth.getSession();
    if (!sessData?.session) {
      fpOtpVerifiedEmail = null;
      document.getElementById("fp-otp-group")?.classList.remove("hidden");
      if (otpEl) otpEl.disabled = false;
      throw new Error("Recovery session expired. Please request a new code.");
    }

    const { error } = await supabaseClient.auth.updateUser({ password: newPw });
    if (error) throw error;

    // Cleanly end temporary recovery session so normal login & device_id lock apply
    isPasswordRecoveryMode = false;
    fpOtpVerifiedEmail = null;
    fpResetTargetEmail = "";
    try {
      window.history.replaceState(
        {},
        document.title,
        window.location.pathname + window.location.search
      );
    } catch (_) {}
    await supabaseClient.auth.signOut({ scope: "local" }).catch(() => {});

    setButtonState(btn, "success", "Updated!");
    showToast(
      "🔑 Password updated! Please sign in with your new password.",
      "success"
    );

    setTimeout(() => {
      document
        .getElementById("forgot-password-modal-overlay")
        ?.classList.remove("show");
      setForgotPasswordInputsDisabled(true);
      delete btn.dataset.originalHtml;
      setButtonState(btn, "idle", "Update Password");
      const pwInput = document.getElementById("password");
      if (pwInput) {
        pwInput.value = "";
        pwInput.focus();
      }
      if (typeof checkUserSession === "function") checkUserSession();
    }, 650);
  } catch (err) {
    delete btn.dataset.originalHtml;
    setButtonState(btn, "idle", "Update Password");
    setModalAlert("fp-alert-box", err?.message || "Could not update password.");
  }
}

function openChangePasswordModal() {
  window.ensureModalMounted?.("change-password-modal-overlay");
  setModalAlert("cp-alert-box", "");
  ["cp-current-password", "cp-new-password", "cp-confirm-password"].forEach(
    (id) => {
      const el = document.getElementById(id);
      if (el) {
        el.disabled = false;
        el.value = "";
      }
    }
  );
  const btn = document.getElementById("cp-save-btn");
  if (btn) {
    delete btn.dataset.originalHtml;
    setButtonState(btn, "idle", "Save Password");
  }
  document
    .getElementById("change-password-modal-overlay")
    ?.classList.add("show");
  setTimeout(() => {
    document.getElementById("cp-current-password")?.focus();
  }, 120);
}

function closeChangePasswordModal() {
  document
    .getElementById("change-password-modal-overlay")
    ?.classList.remove("show");
  ["cp-current-password", "cp-new-password", "cp-confirm-password"].forEach(
    (id) => {
      const el = document.getElementById(id);
      if (el) {
        el.value = "";
        el.disabled = true;
      }
    }
  );
}

async function submitChangePassword() {
  if (!(await ensureOnline("Connect to internet to change password."))) return;

  const curPw = document.getElementById("cp-current-password")?.value || "";
  const newPw = document.getElementById("cp-new-password")?.value || "";
  const confPw = document.getElementById("cp-confirm-password")?.value || "";
  setModalAlert("cp-alert-box", "");

  if (!curPw) {
    setModalAlert("cp-alert-box", "Please enter your current password.");
    document.getElementById("cp-current-password")?.focus();
    return;
  }
  if (newPw.length < 6) {
    setModalAlert(
      "cp-alert-box",
      "New password must be at least 6 characters."
    );
    document.getElementById("cp-new-password")?.focus();
    return;
  }
  if (newPw !== confPw) {
    setModalAlert("cp-alert-box", "New passwords do not match.");
    document.getElementById("cp-confirm-password")?.focus();
    return;
  }
  if (curPw === newPw) {
    setModalAlert(
      "cp-alert-box",
      "New password must be different from your current password."
    );
    document.getElementById("cp-new-password")?.focus();
    return;
  }

  const btn = document.getElementById("cp-save-btn");
  delete btn.dataset.originalHtml;
  setButtonState(btn, "loading", "Verifying...");

  try {
    await ensureSupabaseReady();
    const {
      data: { session },
    } = await supabaseClient.auth.getSession();
    const email = session?.user?.email;
    if (!email) {
      throw new Error("Session expired. Please sign in again.");
    }

    // Re-authenticate with current password before changing password
    const { error: reauthErr } = await supabaseClient.auth.signInWithPassword({
      email,
      password: curPw,
    });
    if (reauthErr) {
      throw new Error("Current password is incorrect.");
    }

    setButtonState(btn, "loading", "Updating...");
    const { error: updErr } = await supabaseClient.auth.updateUser({
      password: newPw,
    });
    if (updErr) throw updErr;

    setButtonState(btn, "success", "Password Changed!");
    showToast("✅ Password updated successfully!", "success");

    setTimeout(() => {
      closeChangePasswordModal();
    }, 650);
  } catch (err) {
    delete btn.dataset.originalHtml;
    setButtonState(btn, "idle", "Save Password");
    setModalAlert("cp-alert-box", err?.message || "Could not change password.");
  }
}

(function initPasswordRecoveryListener() {
  const activateRecoveryUI = () => {
    // Do not wipe the modal if the user is already completing an in-app 6-digit OTP reset
    if (
      document
        .getElementById("forgot-password-modal-overlay")
        ?.classList.contains("show")
    ) {
      return;
    }
    isPasswordRecoveryMode = true;
    document.getElementById("dashboard-view")?.classList.add("hidden");
    document.getElementById("auth-view")?.classList.remove("hidden");
    document.getElementById("splash-screen")?.classList.add("hidden-splash");
    if (typeof switchTab === "function") switchTab("signin");
    openForgotPasswordModal(true);
  };

  if (hasRecoveryUrlParams()) {
    isPasswordRecoveryMode = true;
    if (document.readyState === "loading") {
      window.addEventListener("DOMContentLoaded", activateRecoveryUI, {
        once: true,
      });
    } else {
      setTimeout(activateRecoveryUI, 0);
    }
  }

  const attachAuthListener = () => {
    const client =
      supabaseClient ||
      (typeof initSupabaseClient === "function" ? initSupabaseClient() : null);
    if (!client?.auth?.onAuthStateChange || client._dmRecoveryBound) return;
    client._dmRecoveryBound = true;

    client.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY" || hasRecoveryUrlParams()) {
        activateRecoveryUI();
      }
    });
  };

  window._bindPasswordRecoveryAuthListener = attachAuthListener;

  if (supabaseClient) {
    attachAuthListener();
  } else if (
    hasRecoveryUrlParams() &&
    typeof ensureSupabaseReady === "function"
  ) {
    ensureSupabaseReady()
      .then(attachAuthListener)
      .catch(() => {});
  }
})();

function showAlert(message, type = "error", action = null) {
  const box = document.getElementById("alert-box");
  if (!box) return;
  box.className = `alert ${type}`;
  box.textContent = "";

  const textEl = document.createElement("div");
  textEl.textContent = message;
  box.appendChild(textEl);

  if (action && action.label && typeof action.onClick === "function") {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "dm-btn dm-btn-primary dm-btn-sm";
    btn.style.marginTop = "10px";
    btn.textContent = action.label;
    btn.addEventListener("click", action.onClick);
    box.appendChild(btn);
  }

  if (navigator.vibrate) navigator.vibrate([50, 50, 50]);
}

function hideAlert() {
  const box = document.getElementById("alert-box");
  if (!box) return;
  box.className = "alert";
  box.textContent = "";
}

// --- SUPERADMIN AUTH & LOCKOUT ALERT REPORTER ---
function isPasskeyUserCancel(err) {
  const name = String(err?.name || "");
  const msg = String(err?.message || err || "").toLowerCase();
  return (
    name === "NotAllowedError" ||
    name === "AbortError" ||
    msg.includes("notallowederror") ||
    msg.includes("cancel") ||
    msg.includes("aborted") ||
    msg.includes("timed out")
  );
}

async function reportAuthAlert(
  eventType,
  email,
  errorMessage,
  source = "signin"
) {
  try {
    if (!navigator.onLine) return;
    if (typeof isNetworkError === "function" && isNetworkError(errorMessage)) {
      return;
    }
    if (!supabaseClient && typeof initSupabaseClient === "function") {
      initSupabaseClient();
    }
    if (!supabaseClient) return;

    const meta =
      typeof collectFeedbackDeviceMeta === "function"
        ? collectFeedbackDeviceMeta()
        : {
            app_version:
              typeof APP_VERSION !== "undefined" ? `v${APP_VERSION}` : "",
            viewport: `${window.innerWidth}x${window.innerHeight}`,
            standalone:
              window.matchMedia("(display-mode: standalone)").matches ||
              window.navigator.standalone === true,
            ua_short: String(navigator.userAgent || "").slice(0, 160),
          };

    const rpcCall = supabaseClient.rpc("report_auth_alert", {
      p_event_type: eventType,
      p_email: email ? String(email).trim() : null,
      p_error_message: String(errorMessage || "Authentication error").slice(
        0,
        300
      ),
      p_source: source,
      p_device_meta: meta,
    });

    await Promise.race([
      rpcCall,
      new Promise((resolve) => setTimeout(resolve, 1500)),
    ]);
  } catch (_) {}
}

// --- AUTHENTICATION & DEVICE REGISTRATION ---
async function handleAuth() {
  const offlineActionMsg =
    currentMode === "signup"
      ? "Connect to internet to create an account."
      : "Connect to internet to sign in.";
  if (!(await ensureOnline(offlineActionMsg))) return;
  hideAlert();
  const email = document.getElementById("email").value.trim();
  const password = document.getElementById("password").value.trim();
  if (!email || !password)
    return showAlert("Please fill in all required fields.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    return showAlert("Please enter a valid email address.");

  const splashScreen = document.getElementById("splash-screen");
  showSplashScreen();

  if (currentMode === "signup") {
    const name = document.getElementById("signup-name").value.trim();
    const empIdInput = document.getElementById("signup-empid");
    const employeeId = (empIdInput?.value || "").replace(/\D/g, "").slice(0, 8);
    if (empIdInput && empIdInput.value !== employeeId) {
      empIdInput.value = employeeId;
    }
    const mobile = document.getElementById("signup-mobile").value.trim();
    const designation = document
      .getElementById("signup-designation")
      .value.trim();

    if (!name || !employeeId || !mobile || !designation) {
      splashScreen.classList.add("hidden-splash");
      return showAlert("Please complete all profile fields.");
    }

    if (!/^\d{8}$/.test(employeeId)) {
      splashScreen.classList.add("hidden-splash");
      empIdInput?.focus();
      return showAlert("Please enter a valid 8-digit employee code.");
    }

    if (!/^\d{10}$/.test(mobile)) {
      splashScreen.classList.add("hidden-splash");
      return showAlert("Please enter a valid 10-digit mobile number.");
    }

    const officeCheck = validateProfileOfficeSelection("signup", true);
    if (!officeCheck.ok) {
      splashScreen.classList.add("hidden-splash");
      return showAlert(officeCheck.error);
    }

    const { data: signUpData, error: authError } =
      await supabaseClient.auth.signUp({
        email,
        password,
        options: {
          data: {
            name,
            employee_id: employeeId,
            mobile,
            designation,
            office_type: officeCheck.office_type,
            office_id: officeCheck.office_id,
            branch_office_id: officeCheck.branch_office_id,
            home_district_code: officeCheck.home_district_code,
            sorting_hub_id: officeCheck.sorting_hub_id,
            office_pin: officeCheck.office_pin,
            office_name:
              officeCheck.parent_office_name || officeCheck.office_name,
            office_division: officeCheck.office_division,
            office_lat: officeCheck.office_lat,
            office_lng: officeCheck.office_lng,
            branch_office_name: officeCheck.branch_office_name,
          },
          emailRedirectTo: window.location.origin + window.location.pathname,
        },
      });

    if (authError) {
      reportAuthAlert("SIGNUP_FAILED", email, authError.message, "signup");
      splashScreen.classList.add("hidden-splash");
      return showAlert(authError.message);
    }

    if (typeof fetchAndApplyAppConfig === "function") {
      await fetchAndApplyAppConfig();
    }

    if (isConfigFlagEnabled(appConfig.require_user_approval, false)) {
      // When email verification is OFF, Supabase auto-creates a session — revoke it immediately
      if (signUpData?.session) {
        await supabaseClient.auth.signOut();
      }
      splashScreen.classList.add("hidden-splash");
      showToast("⏳ Account created! Waiting for the admin approval.");
      switchTab("signin");
      showAlert(
        "Registration successful! Your account must be approved by the admin before you can sign in.",
        "success"
      );
      return;
    }

    if (signUpData?.session) {
      const signUpUser = signUpData.user || signUpData.session.user;
      const { data: newProfile, error: newProfileErr } = await supabaseClient
        .from("profiles")
        .select(
          "device_id, name, designation, employee_id, mobile, avatar_url, show_mobile, approval_status, status_note, office_type, office_id, branch_office_id, office_admin_verified, home_district_code, sorting_hub_id"
        )
        .eq("id", signUpUser.id)
        .maybeSingle();

      if (newProfileErr || !newProfile) {
        await supabaseClient.auth.signOut();
        splashScreen.classList.add("hidden-splash");
        switchTab("signin");
        showAlert(
          "Account created! Please sign in to finish setting up your device.",
          "success"
        );
        return;
      }

      const isSuper =
        typeof checkIfSuperadmin === "function"
          ? await checkIfSuperadmin(signUpUser.id)
          : false;

      const blockedMsg = getAccountBlockReason(newProfile, isSuper);
      if (blockedMsg) {
        await forceLogoutBlockedUser(blockedMsg, {
          eventType: "ACCOUNT_BLOCKED",
          email: signUpUser.email || email,
          source: "signup",
        });
        splashScreen.classList.add("hidden-splash");
        return;
      }

      const devCheck = await enforceAndBindDeviceOnSignIn(
        signUpUser.id,
        newProfile,
        isSuper
      );
      if (!devCheck.ok) {
        await forceLogoutBlockedUser(devCheck.reason, {
          eventType: "DEVICE_LOCKED",
          email: signUpUser.email || email,
          source: "signup",
        });
        splashScreen.classList.add("hidden-splash");
        return;
      }

      localStorage.setItem(
        "dakmitra_cached_profile",
        JSON.stringify({
          ...newProfile,
          device_id: devCheck.device_id,
          email: signUpUser.email || email,
          is_superadmin: isSuper,
        })
      );
      markOfflineSessionVerified(signUpUser.id);

      showToast("🎉 Account created! Signing you in...");
      checkUserSession();
      return;
    }

    splashScreen.classList.add("hidden-splash");
    showToast("✉️ Account created!");
    switchTab("signin");
    showAlert("Registration successful! You can now sign in.", "success");
  } else {
    const { data: authData, error: authError } =
      await supabaseClient.auth.signInWithPassword({
        email,
        password,
      });

    if (authError) {
      const isInvalidCreds =
        authError.code === "invalid_credentials" ||
        /invalid login credentials/i.test(authError.message || "");

      if (isInvalidCreds && !isNetworkError(authError)) {
        let accountExists = null;
        try {
          const { data, error: checkErr } = await supabaseClient.rpc(
            "check_login_account_exists",
            { p_email: email }
          );
          if (!checkErr && typeof data === "boolean") {
            accountExists = data;
          }
        } catch (_) {}

        if (accountExists === false) {
          reportAuthAlert(
            "LOGIN_FAILED",
            email,
            "No account found (not signed up yet)",
            "signin"
          );
          splashScreen.classList.add("hidden-splash");
          return showAlert(
            "No account found for this email. Please create an account first to sign in.",
            "error",
            {
              label: "Create Account →",
              onClick: switchToSignUpFromAlert,
            }
          );
        }

        if (accountExists === true) {
          reportAuthAlert(
            "LOGIN_FAILED",
            email,
            "Incorrect password",
            "signin"
          );
          splashScreen.classList.add("hidden-splash");
          return showAlert(
            "Incorrect password. Try again, reset your password via email, or contact the admin.",
            "error",
            {
              label: "Forgot Password?",
              onClick: () => openForgotPasswordModal(false),
            }
          );
        }
      }

      reportAuthAlert("LOGIN_FAILED", email, authError.message, "signin");
      splashScreen.classList.add("hidden-splash");
      return showAlert(authError.message);
    }

    const { data: profileData, error: profileError } = await supabaseClient
      .from("profiles")
      .select(
        "device_id, name, designation, employee_id, mobile, avatar_url, show_mobile, approval_status, status_note, office_type, office_id, branch_office_id, office_admin_verified, home_district_code, sorting_hub_id"
      )
      .eq("id", authData.user.id)
      .single();

    if (profileError) {
      await reportAuthAlert(
        "PROFILE_ERROR",
        authData.user?.email || email,
        profileError.message || "Error checking account profile.",
        "signin"
      );
      await supabaseClient.auth.signOut();
      splashScreen.classList.add("hidden-splash");
      return showAlert("Error checking account profile.");
    }

    const isSuper =
      typeof checkIfSuperadmin === "function"
        ? await checkIfSuperadmin(authData.user.id)
        : false;

    const blockedMsg = getAccountBlockReason(profileData, isSuper);
    if (blockedMsg) {
      await forceLogoutBlockedUser(blockedMsg, {
        eventType: "ACCOUNT_BLOCKED",
        email: authData.user?.email || email,
        source: "signin",
      });
      splashScreen.classList.add("hidden-splash");
      return;
    }

    const devCheck = await enforceAndBindDeviceOnSignIn(
      authData.user.id,
      profileData,
      isSuper
    );
    if (!devCheck.ok) {
      await forceLogoutBlockedUser(devCheck.reason, {
        eventType: "DEVICE_LOCKED",
        email: authData.user?.email || email,
        source: "signin",
      });
      splashScreen.classList.add("hidden-splash");
      return;
    }

    localStorage.setItem(
      "dakmitra_cached_profile",
      JSON.stringify({
        ...profileData,
        device_id: devCheck.device_id,
        email: authData.user.email,
        is_superadmin: isSuper,
      })
    );
    markOfflineSessionVerified(authData.user.id);
    checkUserSession();
  }
}

async function checkEmailVerificationRedirect() {
  const hash = window.location.hash;
  if (hash && hash.includes("type=signup")) {
    const splashScreen = document.getElementById("splash-screen");
    splashScreen.classList.remove("hidden-splash");
    setTimeout(() => {
      splashScreen.classList.add("hidden-splash");
      showCustomConfirm(
        "🎉 Email Verified Successfully!",
        "Your DakMitra account is now active.",
        "Sign In Now",
        () => {
          window.history.replaceState(
            {},
            document.title,
            window.location.pathname
          );
          switchTab("signin");
        },
        { tone: "verify" }
      );
    }, 1000);
  }
}

function getAccountBlockReason(profileData, isSuper = false) {
  if (isSuper) return null;
  const status = String(
    profileData?.approval_status || "APPROVED"
  ).toUpperCase();
  const note = profileData?.status_note
    ? ` Reason: ${profileData.status_note}`
    : "";

  if (status === "PENDING") {
    return "Account Pending Approval: Please wait for the admin to approve your account.";
  }
  if (status === "REJECTED") {
    return `Registration Rejected.${note}`;
  }
  if (status === "SUSPENDED") {
    return `Account Suspended by the admin.${note}`;
  }
  return null;
}

const DEVICE_ID_PATTERN = /^dev_[a-z0-9]{10,64}$/;

function getOrCreateLocalDeviceId() {
  let localDeviceId = localStorage.getItem("dakmitra_device_id");
  if (!localDeviceId || !DEVICE_ID_PATTERN.test(localDeviceId)) {
    localDeviceId =
      "dev_" + Math.random().toString(36).substring(2) + Date.now();
    localStorage.setItem("dakmitra_device_id", localDeviceId);
  }
  return localDeviceId;
}

function getDeviceLockMismatchReason(profileData, isSuper = false) {
  if (isSuper || profileData?.device_id === "NO_LOCK") return null; // Keeps Superadmin and test profile accessible across dev & mobile
  const localDeviceId = localStorage.getItem("dakmitra_device_id");
  if (!profileData?.device_id) {
    return "Session Ended: Your device lock was reset by the admin. Please sign in again.";
  }
  if (!localDeviceId || profileData.device_id !== localDeviceId) {
    return "Session Ended: Account is registered on another device.";
  }
  return null;
}

async function enforceAndBindDeviceOnSignIn(
  userId,
  profileData,
  isSuper = false
) {
  if (isSuper || profileData?.device_id === "NO_LOCK") {
    return { ok: true, device_id: profileData?.device_id || null };
  }

  const localDeviceId = getOrCreateLocalDeviceId();
  if (profileData?.device_id && profileData.device_id !== localDeviceId) {
    return {
      ok: false,
      reason: "Login Denied: Account already registered on another device.",
    };
  }

  if (!profileData?.device_id) {
    const { error } = await supabaseClient
      .from("profiles")
      .update({ device_id: localDeviceId })
      .eq("id", userId);
    if (error) {
      return { ok: false, reason: "Error binding device: " + error.message };
    }
  }

  return { ok: true, device_id: localDeviceId };
}

// --- OFFLINE SESSION EXPIRY (48H SOFT GATE MATCHING USAGE GRACE) ---
const OFFLINE_AUTH_VERIFIED_KEY = "dakmitra_offline_verified_at";
const OFFLINE_CLOCK_HWM_KEY = "dakmitra_offline_clock_hwm";
const OFFLINE_CLOCK_BACKWARD_TOLERANCE_MS = 10 * 60 * 1000;
window._dmOfflineGateActive = false;

function getOfflineAuthGraceHours() {
  const fromUsageCfg =
    typeof getUsagePlansConfig === "function"
      ? Number(getUsagePlansConfig()?.offline_grace_hours)
      : Number(appConfig?.usage_plans_config?.offline_grace_hours);
  return Number.isFinite(fromUsageCfg) && fromUsageCfg >= 1 ? fromUsageCfg : 48;
}

function isOfflineExpiryBypassed(profileData = null, isSuperFlag = false) {
  if (isSuperFlag || isCurrentUserSuperadmin) return true;
  let prof = profileData;
  if (!prof) {
    try {
      prof = JSON.parse(localStorage.getItem("dakmitra_cached_profile"));
    } catch (_) {}
  }
  return Boolean(prof?.is_superadmin || prof?.device_id === "NO_LOCK");
}

function getLastOfflineVerifiedTimestamp(userId) {
  try {
    const raw = JSON.parse(localStorage.getItem(OFFLINE_AUTH_VERIFIED_KEY));
    if (
      raw &&
      Number.isFinite(Number(raw.ts)) &&
      Number(raw.ts) > 0 &&
      (!userId || !raw.userId || String(raw.userId) === String(userId))
    ) {
      return Number(raw.ts);
    }
  } catch (_) {}

  // Smooth first-rollout fallback for already signed-in users
  const lastPingTs = Number(localStorage.getItem(LAST_SEEN_PING_KEY) || 0);
  return Number.isFinite(lastPingTs) && lastPingTs > 0 ? lastPingTs : 0;
}

function markOfflineSessionVerified(userId = null) {
  const uid = userId || currentUserId || null;
  const now = Date.now();
  window._dmOfflineGateActive = false;
  try {
    localStorage.setItem(
      OFFLINE_AUTH_VERIFIED_KEY,
      JSON.stringify({ userId: uid ? String(uid) : null, ts: now })
    );
    localStorage.setItem(OFFLINE_CLOCK_HWM_KEY, String(now));
  } catch (_) {}
}

function getOfflineSessionExpiryReason(
  userId,
  profileData = null,
  isSuperFlag = false
) {
  if (isOfflineExpiryBypassed(profileData, isSuperFlag)) return null;

  const now = Date.now();
  const hwm = Number(localStorage.getItem(OFFLINE_CLOCK_HWM_KEY) || 0);
  if (hwm > 0 && now < hwm - OFFLINE_CLOCK_BACKWARD_TOLERANCE_MS) {
    return "Device date/time changed while offline. Connect to the internet to verify your account and continue.";
  }
  if (now > hwm) {
    try {
      localStorage.setItem(OFFLINE_CLOCK_HWM_KEY, String(now));
    } catch (_) {}
  }

  const graceHours = getOfflineAuthGraceHours();
  const lastVerifiedTs = getLastOfflineVerifiedTimestamp(userId);
  if (!lastVerifiedTs || now - lastVerifiedTs >= graceHours * 3600 * 1000) {
    return `Offline session expired (${graceHours}h limit). Connect to the internet to verify your device and continue.`;
  }
  return null;
}

function showOfflineExpirySoftGate(reasonMsg = null, userEmail = null) {
  const msg =
    reasonMsg ||
    `Offline session expired (${getOfflineAuthGraceHours()}h limit). Connect to the internet to verify your device and continue.`;

  window._dmOfflineGateActive = true;
  if (typeof teardownRealtimeSync === "function") teardownRealtimeSync();
  if (typeof closeSidebar === "function") closeSidebar();
  document
    .querySelectorAll(".modal-overlay.show:not(#maintenance-overlay)")
    .forEach((m) => m.classList.remove("show"));

  document.getElementById("dashboard-view")?.classList.add("hidden");
  document.getElementById("auth-view")?.classList.remove("hidden");
  document.getElementById("splash-screen")?.classList.add("hidden-splash");
  switchTab("signin");

  if (userEmail) {
    const emailEl = document.getElementById("email");
    if (emailEl && !emailEl.value.trim()) emailEl.value = userEmail;
  }

  showAlert(msg, "error", {
    label: "🔄 Verify & Continue",
    onClick: () => retryOfflineSessionVerify(),
  });
}

async function retryOfflineSessionVerify() {
  if (
    !(await ensureOnline(
      "Connect to the internet to verify your device and continue."
    ))
  ) {
    return;
  }
  hideAlert();
  showSplashScreen();
  if (typeof checkUserSession === "function") {
    await checkUserSession();
  }
}

function enforceOfflineExpiryWhileOpen() {
  if (navigator.onLine) return;
  const dash = document.getElementById("dashboard-view");
  if (!dash || dash.classList.contains("hidden")) return;
  if (!currentUserId) return;

  const reason = getOfflineSessionExpiryReason(currentUserId);
  if (reason) {
    let email = null;
    try {
      email =
        JSON.parse(localStorage.getItem("dakmitra_cached_profile"))?.email ||
        null;
    } catch (_) {}
    showOfflineExpirySoftGate(reason, email);
  }
}

setInterval(() => {
  if (document.visibilityState === "visible") {
    enforceOfflineExpiryWhileOpen();
  }
}, 5 * 60 * 1000);

function clearSessionCachesAndState() {
  isCurrentUserAdmin = false;
  isCurrentUserSuperadmin = false;
  currentUserId = null;
  currentUserOfficeId = null;
  currentUserOfficeAdminId = null;
  currentUserAdminHubId = null;
  window._dmOfflineGateActive = false;
  signupOfficesCache = [];
  signupBosCacheByParent.clear();

  // Clear cocoon, hub-scoped private caches & search/explore memory (keep public static packs in IDB)
  if (typeof setActiveCocoon === "function") setActiveCocoon(null);
  activeSearchScope = "local";
  activeExploreDistrictCode = null;
  activeExploreDistrictMeta = null;
  activeExplorePostOffices = [];
  activeExploreDeliveryOffices = [];
  if (typeof renderSearchScopeBar === "function") renderSearchScopeBar();

  localStorage.removeItem("dakmitra_cached_profile");
  localStorage.removeItem("dakmitra_members_cache");
  localStorage.removeItem("dakmitra_feedback_cache");
  localStorage.removeItem("dakmitra_feedback_draft");
  localStorage.removeItem("dakmitra_learning_leaderboard_cache");
  localStorage.removeItem("dakmitra_approvals_cache_pending");
  localStorage.removeItem("dakmitra_approvals_cache_resolved");
  localStorage.removeItem("dakmitra_last_seen_ping_ts");
  localStorage.removeItem(OFFLINE_AUTH_VERIFIED_KEY);
  localStorage.removeItem(OFFLINE_CLOCK_HWM_KEY);
  localStorage.removeItem("dakmitra_offline_db");
  localStorage.removeItem(BOOT_SNAPSHOT_CACHE_KEY);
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
  if (typeof dmCacheDelete === "function") {
    dmCacheDelete("supabase_post_offices_v1").catch(() => {});
  }
  if (typeof resetOfflineDbHydratedFlag === "function") {
    resetOfflineDbHydratedFlag();
  }
  if (typeof supabasePostOfficesRaw !== "undefined") {
    supabasePostOfficesRaw = [];
  }
  if (typeof supabaseDeliveryOfficesRaw !== "undefined") {
    supabaseDeliveryOfficesRaw = [];
  }
  cachedPostOffices = [];
  currentFilteredData = [];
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
  if (typeof searchIndexMap !== "undefined") searchIndexMap.clear();
  if (typeof clearFuseCache === "function") clearFuseCache();
  if (typeof pinSuffixToOfficeMap !== "undefined") pinSuffixToOfficeMap.clear();
  if (typeof pinSuffixToOfficesMap !== "undefined") {
    pinSuffixToOfficesMap.clear();
  }
  if (typeof cachedDeliveryOfficesSummary !== "undefined") {
    cachedDeliveryOfficesSummary = [];
  }
  if (typeof searchUnfilteredResults !== "undefined") {
    searchUnfilteredResults = [];
  }
  if (typeof searchDomPatchState !== "undefined") {
    searchDomPatchState.mode = null;
  }
  clearAllCachedRecordHistories();

  if (typeof invalidateApprovalsCache === "function") {
    invalidateApprovalsCache();
  }
  if (typeof resetApprovalsFiltersStateOnly === "function") {
    resetApprovalsFiltersStateOnly();
  }
  if (typeof invalidateFeedbackCache === "function") invalidateFeedbackCache();
  if (typeof clearBatchReferenceUrlCache === "function") {
    clearBatchReferenceUrlCache();
  }
  if (typeof clearBackgroundJobs === "function") {
    clearBackgroundJobs();
  }
  if (typeof clearReferenceFilesCache === "function") {
    clearReferenceFilesCache();
  } else if ("caches" in window && typeof REF_FILES_CACHE_NAME === "string") {
    caches.delete(REF_FILES_CACHE_NAME).catch(() => {});
  }
  if (typeof clearBatchRefFile === "function") {
    clearBatchRefFile("bulk");
    clearBatchRefFile("quick-add");
    clearBatchRefFile("excel");
  }
  if (typeof updateSidebarFeedbackBadge === "function") {
    updateSidebarFeedbackBadge(0);
  }
  if (typeof approvalsItemsById !== "undefined") approvalsItemsById.clear();
  if (typeof historyEntriesById !== "undefined") historyEntriesById.clear();
  if (typeof pastBatchSummaryCache !== "undefined") {
    pastBatchSummaryCache.clear();
  }
  if (typeof feedbackItemsById !== "undefined") feedbackItemsById.clear();
  if (typeof feedbackSignedUrlCache !== "undefined") {
    feedbackSignedUrlCache.clear();
  }
  if (typeof clearFeedbackScreenshot === "function") clearFeedbackScreenshot();
  if (typeof closeRefViewerModal === "function") closeRefViewerModal();
  if (typeof resetLearnMemoryState === "function") resetLearnMemoryState();
  if (typeof resetSuperadminState === "function") resetSuperadminState();
  if (typeof resetOfficeAdminNotifState === "function") {
    resetOfficeAdminNotifState();
  }
  if (typeof resetUsageMemoryState === "function") resetUsageMemoryState();
  if (typeof renderUsagePlanUI === "function") renderUsagePlanUI();

  membersDirectoryData = [];
  membersDirectoryLoaded = false;
  if (typeof userProfileCache !== "undefined") userProfileCache.clear();
  if (typeof resetContributionsState === "function") {
    resetContributionsState();
  }

  if (typeof resetAllViewRenderState === "function") {
    resetAllViewRenderState();
  }
  lastRenderedProfileSig = "";
  lastMembersRenderedSig = "";
  document.getElementById("maintenance-overlay")?.classList.remove("show");
  if (typeof closeAllDirectoryActionTrays === "function") {
    closeAllDirectoryActionTrays();
  }
}

async function forceLogoutBlockedUser(reasonMsg, alertMeta = null) {
  if (alertMeta && alertMeta.eventType) {
    await reportAuthAlert(
      alertMeta.eventType,
      alertMeta.email || null,
      reasonMsg,
      alertMeta.source || "session"
    );
  }

  try {
    teardownRealtimeSync();
    if (supabaseClient) await supabaseClient.auth.signOut();
  } catch (_) {}

  clearSessionCachesAndState();

  document.getElementById("dashboard-view")?.classList.add("hidden");
  document.getElementById("auth-view")?.classList.remove("hidden");
  switchTab("signin");
  if (reasonMsg) showAlert(reasonMsg, "error");
}

function signOutApp() {
  const isOffline = !navigator.onLine;
  const userName =
    document.getElementById("user-name-display")?.textContent?.trim() || "";
  const userEmail =
    document.getElementById("user-email-display")?.textContent?.trim() || "";

  const bodyHtml = isOffline
    ? `
      <div class="confirm-callout is-warning">
        📴 <strong>You are currently offline.</strong> If you sign out now, you will need an active internet connection to sign back in.
      </div>`
    : userEmail
    ? `
      <div class="confirm-hero-box">
        <div class="confirm-hero-office">👤 ${escapeHTML(
          userName || "Signed-in Account"
        )}</div>
        <div class="confirm-hero-meta">${escapeHTML(userEmail)}</div>
      </div>`
    : "";

  showCustomConfirm(
    "Sign Out of DakMitra?",
    "You will need to sign in again to access the app.",
    "Sign Out",
    () => executeSignOutApp(),
    { tone: "danger", bodyHtml }
  );
}

async function executeSignOutApp() {
  teardownRealtimeSync();
  try {
    if (navigator.onLine) {
      await ensureSupabaseReady();
      if (supabaseClient) await supabaseClient.auth.signOut();
    } else if (supabaseClient) {
      await supabaseClient.auth.signOut({ scope: "local" });
    }
  } catch (_) {}

  // Ensure Supabase auth token is cleared even if SDK could not load offline
  try {
    const keysToRemove = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith("sb-") && k.endsWith("-auth-token")) {
        keysToRemove.push(k);
      }
    }
    keysToRemove.forEach((k) => localStorage.removeItem(k));
  } catch (_) {}

  clearSessionCachesAndState();
  closeSidebar();
  checkUserSession();
}

// --- DEVICE PASSKEYS ---
async function registerDevicePasskey() {
  if (!(await ensureOnline("Connect to internet to lock this device."))) return;

  const btn = document.getElementById("register-passkey-btn");
  setButtonState(btn, "loading", "Verifying Device...");

  try {
    const { error } = await supabaseClient.auth.registerPasskey();
    if (error) throw error;
    setButtonState(btn, "success", "Device Locked!");
    showToast("✅ Device successfully registered!");
    setTimeout(() => setButtonState(btn, "idle"), 2000);
  } catch (err) {
    setButtonState(btn, "idle");
    showCustomAlert(
      "Passkey Failed",
      "Passkey registration failed: " + err.message,
      "⚠️"
    );
  }
}

async function signInWithDevice() {
  if (!(await ensureOnline("Connect to internet to sign in with device."))) {
    return;
  }
  hideAlert();
  const splashScreen = document.getElementById("splash-screen");
  showSplashScreen();

  try {
    const { data: authData, error } =
      await supabaseClient.auth.signInWithPasskey();
    if (error) throw error;

    const user =
      authData?.user || (await supabaseClient.auth.getUser())?.data?.user;
    if (!user) throw new Error("Unable to verify user session.");

    const { data: profileData, error: profileError } = await supabaseClient
      .from("profiles")
      .select(
        "device_id, name, designation, employee_id, mobile, avatar_url, show_mobile, approval_status, status_note, office_type, office_id, branch_office_id, office_admin_verified, home_district_code, sorting_hub_id"
      )
      .eq("id", user.id)
      .single();

    if (profileError) {
      await reportAuthAlert(
        "PROFILE_ERROR",
        user.email,
        profileError.message || "Error checking account profile.",
        "passkey"
      );
      await supabaseClient.auth.signOut();
      splashScreen.classList.add("hidden-splash");
      return showAlert("Error checking account profile.");
    }

    const isSuper =
      typeof checkIfSuperadmin === "function"
        ? await checkIfSuperadmin(user.id)
        : false;

    const blockedMsg = getAccountBlockReason(profileData, isSuper);
    if (blockedMsg) {
      await forceLogoutBlockedUser(blockedMsg, {
        eventType: "ACCOUNT_BLOCKED",
        email: user.email,
        source: "passkey",
      });
      splashScreen.classList.add("hidden-splash");
      return;
    }

    const devCheck = await enforceAndBindDeviceOnSignIn(
      user.id,
      profileData,
      isSuper
    );
    if (!devCheck.ok) {
      await forceLogoutBlockedUser(devCheck.reason, {
        eventType: "DEVICE_LOCKED",
        email: user.email,
        source: "passkey",
      });
      splashScreen.classList.add("hidden-splash");
      return;
    }

    localStorage.setItem(
      "dakmitra_cached_profile",
      JSON.stringify({
        ...profileData,
        device_id: devCheck.device_id,
        email: user.email,
        is_superadmin: isSuper,
      })
    );
    markOfflineSessionVerified(user.id);

    showToast("🔓 Verified by Device");
    checkUserSession();
  } catch (err) {
    if (!isPasskeyUserCancel(err)) {
      const typedEmail = document.getElementById("email")?.value.trim() || null;
      reportAuthAlert(
        "PASSKEY_FAILED",
        typedEmail,
        err?.message || "Device authentication failed.",
        "passkey"
      );
    }
    splashScreen.classList.add("hidden-splash");
    showAlert("Device authentication failed. Try again.");
  }
}

// --- SILENT LAST-SEEN ACTIVITY PING (15-MIN THROTTLE) ---
const LAST_SEEN_PING_KEY = "dakmitra_last_seen_ping_ts";
const LAST_SEEN_THROTTLE_MS = 15 * 60 * 1000;
let lastSeenPingInFlight = false;

async function pingUserLastSeen(force = false) {
  try {
    if (lastSeenPingInFlight || !navigator.onLine) return;
    if (typeof supabaseClient === "undefined" || !supabaseClient) return;
    if (!currentUserId) return;

    const now = Date.now();
    if (!force) {
      const lastTs = Number(localStorage.getItem(LAST_SEEN_PING_KEY) || 0);
      if (lastTs && now - lastTs < LAST_SEEN_THROTTLE_MS) return;
    }

    lastSeenPingInFlight = true;
    const { error } = await supabaseClient.rpc("touch_last_seen");
    if (!error) {
      localStorage.setItem(LAST_SEEN_PING_KEY, String(Date.now()));
    }
  } catch (_) {
    // Silent fail — never interrupt user experience
  } finally {
    lastSeenPingInFlight = false;
  }
}

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") {
    enforceOfflineExpiryWhileOpen();
    pingUserLastSeen(false);
  }
});

// --- PROFILE RENDER & EDIT ---
let lastRenderedProfileSig = "";

function renderUserProfileUI(profileData, userEmail) {
  const name = profileData?.name || userEmail.split("@")[0] || "User";
  const designation = profileData?.designation || "Employee";
  const empId = profileData?.employee_id || "Not Set";
  const mobile = profileData?.mobile || "Not Set";
  const avatarUrl = profileData?.avatar_url || null;
  const initial = name.charAt(0).toUpperCase();
  const officeDisplay = formatProfileOfficeDisplay(profileData);

  const isProfileMounted = Boolean(
    document.getElementById("profile-page-name")
  );
  const profileSig = [
    isProfileMounted ? "1" : "0",
    name,
    designation,
    empId,
    mobile,
    userEmail,
    avatarUrl || "",
    profileData?.show_mobile !== false ? "1" : "0",
    profileData?.office_type || "",
    profileData?.office_id || "",
    profileData?.branch_office_id || "",
    officeDisplay.primary || "",
    officeDisplay.secondary || "",
    profileData?.office_admin_verified ? "1" : "0",
    isCurrentUserAdmin ? "1" : "0",
  ].join("|");

  if (profileSig === lastRenderedProfileSig) {
    pingUserLastSeen(false);
    return;
  }
  lastRenderedProfileSig = profileSig;

  const setTxt = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.textContent = val;
  };

  setTxt("user-name-display", name);
  setTxt("user-designation-display", designation);
  setTxt("user-email-display", userEmail);

  setTxt("profile-page-name", name);
  setTxt("profile-page-designation", designation);
  setTxt("profile-page-empid", empId);
  setTxt("profile-page-mobile", mobile);
  setTxt("profile-page-email", userEmail);

  const officePageEl = document.getElementById("profile-page-office");
  const officeSubEl = document.getElementById("profile-page-office-sub");
  if (officePageEl) {
    officePageEl.textContent = officeDisplay.primary || "Not Assigned";
  }
  if (officeSubEl) {
    const subParts = [];
    if (officeDisplay.secondary) subParts.push(officeDisplay.secondary);
    const isEligibleAdminRole =
      !profileData?.branch_office_id &&
      Boolean(profileData?.office_id) &&
      ((designation === "Post Master (PM)" &&
        profileData?.office_type === "HO") ||
        (designation === "Sub Post Master (SPM)" &&
          profileData?.office_type === "SO"));
    if (isEligibleAdminRole && !isCurrentUserAdmin) {
      subParts.push(
        profileData?.office_admin_verified
          ? "🛡️ Office Admin Active"
          : "⏳ Office Admin Pending Verification"
      );
    }
    officeSubEl.textContent = subParts.join(" • ");
    officeSubEl.classList.toggle("hidden", subParts.length === 0);
  }

  // Avoid clobbering the Edit Profile form while the user is actively typing in it
  const editCard = document.querySelector("#view-profile .profile-edit-card");
  const isEditingForm = Boolean(
    editCard &&
      document.activeElement &&
      editCard.contains(document.activeElement)
  );
  if (!isEditingForm) {
    const nameInput = document.getElementById("edit-profile-name");
    const mobileInput = document.getElementById("edit-profile-mobile");
    const desigSelect = document.getElementById("edit-profile-designation");
    if (nameInput) nameInput.value = name;
    if (mobileInput) mobileInput.value = profileData?.mobile || "";
    if (desigSelect) {
      const rawDesig = profileData?.designation || "";
      const hasOption = Array.from(desigSelect.options).some(
        (opt) => opt.value === rawDesig && rawDesig !== ""
      );
      desigSelect.value = hasOption ? rawDesig : "";
      hydrateEditProfileOfficePicker(profileData);
    }

    const showMobileToggle = document.getElementById(
      "edit-profile-show-mobile"
    );
    if (showMobileToggle) {
      showMobileToggle.checked = profileData?.show_mobile !== false;
    }
  }

  applySelfAvatarElements(avatarUrl, name, getCachedMyContribSnapshot());

  if (typeof loadMyProfileContributions === "function") {
    const isProfileOpen = Boolean(
      document.getElementById("view-profile")?.classList.contains("active")
    );
    loadMyProfileContributions(false, !isProfileOpen);
  }
  if (typeof renderUsagePlanUI === "function") {
    renderUsagePlanUI();
  }

  pingUserLastSeen(false);
}

async function saveProfileDetails() {
  if (!(await ensureOnline("Connect to internet to save changes."))) return;
  const newName = document.getElementById("edit-profile-name").value.trim();
  const newMobile = document.getElementById("edit-profile-mobile").value.trim();
  const newDesignation = document.getElementById(
    "edit-profile-designation"
  ).value;

  if (!newName) return showToast("⚠️ Name cannot be empty.");
  if (!newDesignation) {
    return showToast("⚠️ Please select your designation.", "warning");
  }
  if (newMobile && !/^\d{10}$/.test(newMobile)) {
    return showToast("⚠️ Please enter a valid 10-digit mobile number.");
  }

  const officeCheck = validateProfileOfficeSelection("edit-profile", false);
  if (!officeCheck.ok) {
    return showToast("⚠️ " + officeCheck.error, "warning");
  }

  const btn = document.getElementById("save-profile-btn");
  const btnContent = document.getElementById("save-profile-btn-content");

  const defaultHTML = `
      ${DM_ICONS.save}
      <span>Save Profile Changes</span>
    `;

  btn.classList.add("is-loading");
  btn.disabled = true;
  btnContent.innerHTML = `
      <div class="btn-spinner"></div>
      <span>Updating Profile...</span>
    `;

  const {
    data: { session },
  } = await supabaseClient.auth.getSession();

  const showMobile =
    document.getElementById("edit-profile-show-mobile")?.checked !== false;

  if (session) {
    const prevWasOfficeAdmin = Boolean(currentUserOfficeAdminId);
    const editPickerState = profileOfficePickerState["edit-profile"];
    const officeOrRoleChanged = Boolean(
      editPickerState &&
        (newDesignation !== (editPickerState.origDesignation || "") ||
          (officeCheck.office_type || "") !==
            (editPickerState.origOfficeType || "") ||
          (officeCheck.office_id ?? null) !==
            (editPickerState.origOfficeId ?? null) ||
          (officeCheck.branch_office_id ?? null) !==
            (editPickerState.origBranchOfficeId ?? null))
    );
    const { data: updatedProf, error } = await supabaseClient
      .from("profiles")
      .update({
        name: newName,
        mobile: newMobile || null,
        designation: newDesignation,
        show_mobile: showMobile,
        office_type: officeCheck.office_type,
        office_id: officeCheck.office_id,
        branch_office_id: officeCheck.branch_office_id,
      })
      .eq("id", session.user.id)
      .select("office_type, office_id, branch_office_id, office_admin_verified")
      .single();

    if (error) {
      btn.classList.remove("is-loading");
      btn.disabled = false;
      btnContent.innerHTML = defaultHTML;
      alert("Error updating profile: " + error.message);
      return;
    }

    const isEligibleNow =
      !updatedProf?.branch_office_id &&
      Boolean(updatedProf?.office_id) &&
      ((newDesignation === "Post Master (PM)" &&
        updatedProf?.office_type === "HO") ||
        (newDesignation === "Sub Post Master (SPM)" &&
          updatedProf?.office_type === "SO"));
    const nextOfficeAdminId =
      isEligibleNow && updatedProf?.office_admin_verified
        ? Number(updatedProf.office_id)
        : null;

    currentUserOfficeId = updatedProf?.office_id
      ? Number(updatedProf.office_id)
      : null;
    currentUserOfficeAdminId = nextOfficeAdminId;

    let cachedProfile = {};
    try {
      cachedProfile =
        JSON.parse(localStorage.getItem("dakmitra_cached_profile")) || {};
    } catch (e) {}
    cachedProfile.name = newName;
    cachedProfile.mobile = newMobile || null;
    cachedProfile.designation = newDesignation;
    cachedProfile.show_mobile = showMobile;
    cachedProfile.office_type = updatedProf?.office_type || null;
    cachedProfile.office_id = updatedProf?.office_id || null;
    cachedProfile.office_name = officeCheck.office_name || null;
    cachedProfile.branch_office_id = updatedProf?.branch_office_id || null;
    cachedProfile.branch_office_name = officeCheck.branch_office_name || null;
    cachedProfile.office_admin_verified = Boolean(
      updatedProf?.office_admin_verified
    );
    cachedProfile.office_admin_office_id = nextOfficeAdminId;

    userProfileCache.delete(String(session.user.id));
    membersDirectoryLoaded = false;
    localStorage.removeItem("dakmitra_members_cache");
    localStorage.setItem(
      "dakmitra_cached_profile",
      JSON.stringify(cachedProfile)
    );
    if (typeof ensureMembersDirectoryWarmed === "function") {
      ensureMembersDirectoryWarmed(true).then(() => {
        if (typeof refreshSearchInPlace === "function")
          refreshSearchInPlace(true);
        if (typeof refreshDirectoryInPlace === "function")
          refreshDirectoryInPlace();
      });
    }

    const nextSavedOfficeId = updatedProf?.office_id
      ? Number(updatedProf.office_id)
      : null;
    const officeIdChanged = Boolean(
      editPickerState &&
        nextSavedOfficeId !== (editPickerState.origOfficeId ?? null)
    );
    renderUserProfileUI(cachedProfile, session.user.email);
    if (editPickerState) {
      editPickerState.origDesignation = newDesignation;
      editPickerState.origOfficeType = updatedProf?.office_type || "";
      editPickerState.origOfficeId = nextSavedOfficeId;
      editPickerState.origBranchOfficeId = updatedProf?.branch_office_id
        ? Number(updatedProf.branch_office_id)
        : null;
      editPickerState.origOfficeAdminVerified = Boolean(
        updatedProf?.office_admin_verified
      );
      syncEditProfileAdminPauseNote();
    }
    if (typeof applyAdminUI === "function") applyAdminUI();
    if (officeIdChanged) {
      if (typeof refreshOfficeNotifStateAfterOfficeChange === "function") {
        refreshOfficeNotifStateAfterOfficeChange();
      }
      if (
        navigator.onLine &&
        typeof fetchBootState === "function" &&
        (isCurrentUserSuperadmin ||
          !(typeof getTrackedOfficeId === "function" && getTrackedOfficeId()))
      ) {
        fetchBootState().then(() => {
          if (typeof renderDutyOrientationUI === "function") {
            renderDutyOrientationUI();
          }
        });
      }
    }

    btn.classList.remove("is-loading");
    btn.classList.add("is-success");
    btnContent.innerHTML = `
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
            <polyline class="checkmark-path" points="20 6 9 17 4 12"></polyline>
          </svg>
          <span>Changes Saved!</span>
        `;

    const wasPaused =
      !isCurrentUserSuperadmin &&
      !isCurrentUserAdmin &&
      isEligibleNow &&
      !updatedProf?.office_admin_verified &&
      (officeOrRoleChanged || prevWasOfficeAdmin);
    showToast(
      wasPaused
        ? "⏳ Profile saved! Office Admin rights are paused pending verification."
        : "✨ Profile updated successfully!",
      wasPaused ? "warning" : "success"
    );

    setTimeout(() => {
      btn.classList.remove("is-success");
      btn.disabled = false;
      btnContent.innerHTML = defaultHTML;
    }, 2200);
  } else {
    btn.classList.remove("is-loading");
    btn.disabled = false;
    btnContent.innerHTML = defaultHTML;
    showToast("⚠️ Session expired. Please sign in again.");
  }
}

const AVATAR_BUCKET = "avatars";

async function cleanupOldStorageAvatars(userId, keepFileName = null) {
  if (!userId || !supabaseClient) return;
  try {
    const { data: files, error } = await supabaseClient.storage
      .from(AVATAR_BUCKET)
      .list(String(userId));
    if (error || !Array.isArray(files) || files.length === 0) return;

    const toRemove = files
      .filter((f) => f?.name && f.name !== keepFileName)
      .map((f) => `${userId}/${f.name}`);

    if (toRemove.length > 0) {
      await supabaseClient.storage.from(AVATAR_BUCKET).remove(toRemove);
    }
  } catch (_) {}
}

async function updateAvatarInDatabase(avatarUrlOrBlob) {
  if (!(await ensureOnline("Connect to internet to update your photo.")))
    return false;

  const {
    data: { session },
  } = await supabaseClient.auth.getSession();
  if (!session) {
    showToast("⚠️ Please sign in to update your photo.");
    return false;
  }

  const userId = session.user.id;
  showToast("⏳ Updating profile picture...");

  let nextAvatarUrl = null;
  let uploadedFileName = null;
  let uploadedPath = null;

  try {
    if (avatarUrlOrBlob instanceof Blob) {
      const isWebp = avatarUrlOrBlob.type === "image/webp";
      const ext = isWebp ? "webp" : "jpg";
      const contentType = isWebp ? "image/webp" : "image/jpeg";
      uploadedFileName = `avatar_${Date.now()}.${ext}`;
      uploadedPath = `${userId}/${uploadedFileName}`;

      const { error: uploadErr } = await supabaseClient.storage
        .from(AVATAR_BUCKET)
        .upload(uploadedPath, avatarUrlOrBlob, {
          contentType,
          cacheControl: "31536000",
          upsert: false,
        });

      if (uploadErr) throw uploadErr;

      const { data: publicData } = supabaseClient.storage
        .from(AVATAR_BUCKET)
        .getPublicUrl(uploadedPath);
      nextAvatarUrl = publicData?.publicUrl || null;
      if (!nextAvatarUrl) throw new Error("Could not resolve avatar URL.");
    } else if (typeof avatarUrlOrBlob === "string" && avatarUrlOrBlob.trim()) {
      nextAvatarUrl = avatarUrlOrBlob.trim();
    }

    const { error } = await supabaseClient
      .from("profiles")
      .update({ avatar_url: nextAvatarUrl })
      .eq("id", userId);

    if (error) {
      if (uploadedPath) {
        supabaseClient.storage
          .from(AVATAR_BUCKET)
          .remove([uploadedPath])
          .catch(() => {});
      }
      throw error;
    }

    // Delete older files in Storage only after the DB update succeeds
    await cleanupOldStorageAvatars(userId, uploadedFileName);

    let cachedProfile = {};
    try {
      cachedProfile =
        JSON.parse(localStorage.getItem("dakmitra_cached_profile")) || {};
    } catch (e) {}
    cachedProfile.avatar_url = nextAvatarUrl;
    localStorage.setItem(
      "dakmitra_cached_profile",
      JSON.stringify(cachedProfile)
    );

    userProfileCache.delete(String(userId));
    membersDirectoryLoaded = false;

    renderUserProfileUI(cachedProfile, session.user.email);
    showToast(
      nextAvatarUrl
        ? "✨ Profile picture updated!"
        : "🗑️ Profile picture removed."
    );
    return true;
  } catch (err) {
    alert("Failed to update picture: " + err.message);
    return false;
  }
}

function removeProfilePic() {
  showCustomConfirm(
    "Remove Profile Picture?",
    "Your profile will revert to the default letter avatar.",
    "Remove",
    async () => {
      await updateAvatarInDatabase(null);
      const input = document.getElementById("profile-pic-input");
      if (input) input.value = "";
    }
  );
}

// =========================================================
// MODERN PINCH-TO-ZOOM PROFILE PHOTO CROPPER (WITH LIVE DUAL PREVIEW)
// =========================================================
const cropState = {
  img: null,
  natW: 0,
  natH: 0,
  scale: 1,
  minScale: 1,
  maxScale: 5,
  tx: 0,
  ty: 0,
  rotation: 0,
  guideShape: "round",
  cropSize: 300,
  previewSquareSize: 50,
  previewRoundSize: 48,
  pointers: new Map(),
  lastPinchDist: 0,
  lastPinchMid: null,
  lastTapTime: 0,
  objectUrl: null,
};

function getCropSize() {
  const cutout = document.getElementById("crop-cutout");
  if (!cutout) return 300;
  return cutout.offsetWidth || cutout.getBoundingClientRect().width || 300;
}

function syncCropMetrics() {
  cropState.cropSize = getCropSize();
  const sqFrame = document.getElementById("crop-preview-square-frame");
  const rdFrame = document.getElementById("crop-preview-round-frame");
  if (sqFrame && sqFrame.clientWidth > 0) {
    cropState.previewSquareSize = sqFrame.clientWidth;
  }
  if (rdFrame && rdFrame.clientWidth > 0) {
    cropState.previewRoundSize = rdFrame.clientWidth;
  }
}

function setCropGuideShape(shape) {
  cropState.guideShape = shape === "square" ? "square" : "round";
  const cutout = document.getElementById("crop-cutout");
  const sqBtn = document.getElementById("crop-preview-square-btn");
  const rdBtn = document.getElementById("crop-preview-round-btn");

  cutout?.classList.toggle("is-square", cropState.guideShape === "square");
  sqBtn?.classList.toggle("active", cropState.guideShape === "square");
  rdBtn?.classList.toggle("active", cropState.guideShape === "round");

  if (navigator.vibrate) navigator.vibrate(20);
}

function computeCropBounds() {
  const cropSize = cropState.cropSize || getCropSize();
  const swapped = cropState.rotation % 180 !== 0;
  const baseW = swapped ? cropState.natH : cropState.natW;
  const baseH = swapped ? cropState.natW : cropState.natH;

  const coverSize = cropSize + 2;
  cropState.minScale = Math.max(coverSize / baseW, coverSize / baseH);
  cropState.maxScale = cropState.minScale * 4.5;
  cropState.scale = Math.min(
    Math.max(cropState.scale, cropState.minScale),
    cropState.maxScale
  );

  const effW = baseW * cropState.scale;
  const effH = baseH * cropState.scale;
  const maxTx = Math.max(0, (effW - cropSize) / 2);
  const maxTy = Math.max(0, (effH - cropSize) / 2);

  cropState.tx = Math.min(Math.max(cropState.tx, -maxTx), maxTx);
  cropState.ty = Math.min(Math.max(cropState.ty, -maxTy), maxTy);
}

function applyCropTransform(animate = false) {
  const imgEl = document.getElementById("crop-source-img");
  if (!imgEl) return;

  imgEl.classList.toggle("is-animating", animate);
  imgEl.style.transform = `translate3d(calc(-50% + ${cropState.tx}px), calc(-50% + ${cropState.ty}px), 0) scale(${cropState.scale}) rotate(${cropState.rotation}deg)`;

  // Sync both live previews at 60fps using exact scaled GPU transforms
  const cropSize = cropState.cropSize || getCropSize() || 300;
  const previews = [
    {
      el: document.getElementById("crop-preview-square-img"),
      size: cropState.previewSquareSize,
    },
    {
      el: document.getElementById("crop-preview-round-img"),
      size: cropState.previewRoundSize,
    },
  ];

  previews.forEach(({ el, size }) => {
    if (!el || !size) return;
    const ratio = size / cropSize;
    el.classList.toggle("is-animating", animate);
    el.style.transform = `translate3d(calc(-50% + ${
      cropState.tx * ratio
    }px), calc(-50% + ${cropState.ty * ratio}px), 0) scale(${
      cropState.scale * ratio
    }) rotate(${cropState.rotation}deg)`;
  });
}

function handleProfilePicUpload(event) {
  const file = event.target.files?.[0];
  if (!file) return;
  if (!file.type.startsWith("image/")) {
    return showToast("⚠️ Please select a valid image file.");
  }

  if (cropState.objectUrl) URL.revokeObjectURL(cropState.objectUrl);
  cropState.objectUrl = URL.createObjectURL(file);

  const imgEl = document.getElementById("crop-source-img");
  const sqPrevImg = document.getElementById("crop-preview-square-img");
  const rdPrevImg = document.getElementById("crop-preview-round-img");

  const loader = new Image();
  loader.onload = () => {
    cropState.img = loader;
    cropState.natW = loader.naturalWidth;
    cropState.natH = loader.naturalHeight;
    cropState.rotation = 0;
    cropState.tx = 0;
    cropState.ty = 0;

    [imgEl, sqPrevImg, rdPrevImg].forEach((el) => {
      if (!el) return;
      el.src = cropState.objectUrl;
      el.style.width = `${cropState.natW}px`;
      el.style.height = `${cropState.natH}px`;
    });

    setCropGuideShape("round");
    document.getElementById("crop-modal-overlay").classList.add("show");

    requestAnimationFrame(() => {
      syncCropMetrics();
      cropState.scale = 0;
      computeCropBounds();
      applyCropTransform(false);
    });
  };
  loader.src = cropState.objectUrl;
}

function rotateCropImage() {
  cropState.rotation = (cropState.rotation + 90) % 360;
  computeCropBounds();
  applyCropTransform(true);
}

function closeCropModal() {
  document.getElementById("crop-modal-overlay").classList.remove("show");
  const input = document.getElementById("profile-pic-input");
  if (input) input.value = "";
  cropState.pointers.clear();

  if (cropState.objectUrl) {
    const urlToRevoke = cropState.objectUrl;
    cropState.objectUrl = null;
    setTimeout(() => URL.revokeObjectURL(urlToRevoke), 320);
  }
}

function renderCropToCanvas() {
  const canvas = document.getElementById("crop-canvas");
  if (!canvas || !cropState.img) return null;

  const outSize = canvas.width;
  const ratio = outSize / getCropSize();
  const ctx = canvas.getContext("2d");

  ctx.clearRect(0, 0, outSize, outSize);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.save();
  ctx.translate(outSize / 2, outSize / 2);
  ctx.translate(cropState.tx * ratio, cropState.ty * ratio);
  ctx.scale(cropState.scale * ratio, cropState.scale * ratio);
  ctx.rotate((cropState.rotation * Math.PI) / 180);
  ctx.drawImage(
    cropState.img,
    -cropState.natW / 2,
    -cropState.natH / 2,
    cropState.natW,
    cropState.natH
  );
  ctx.restore();
  return canvas;
}

async function applyCropAndUpload() {
  const canvas = renderCropToCanvas();
  if (!canvas) return;

  const btn = document.getElementById("apply-crop-btn");
  btn.textContent = "Saving...";
  btn.disabled = true;

  try {
    let blob = await new Promise((resolve) => {
      canvas.toBlob((b) => resolve(b), "image/webp", 0.82);
    });
    if (!blob || blob.type !== "image/webp") {
      blob = await new Promise((resolve, reject) => {
        canvas.toBlob(
          (b) => (b ? resolve(b) : reject(new Error("Image encoding failed."))),
          "image/jpeg",
          0.85
        );
      });
    }

    const ok = await updateAvatarInDatabase(blob);
    if (ok) closeCropModal();
  } catch (err) {
    showToast("❌ " + (err.message || "Could not process photo."), "error");
  } finally {
    btn.textContent = "Save Photo";
    btn.disabled = false;
  }
}

(function initCropGestures() {
  const stage = document.getElementById("crop-stage");
  if (!stage) return;

  function getPinchMetrics() {
    const pts = Array.from(cropState.pointers.values());
    const dx = pts[0].x - pts[1].x;
    const dy = pts[0].y - pts[1].y;
    return {
      dist: Math.hypot(dx, dy),
      mid: { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 },
    };
  }

  stage.addEventListener("pointerdown", (e) => {
    stage.setPointerCapture(e.pointerId);
    cropState.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    stage.classList.add("is-interacting");

    if (cropState.pointers.size === 1) {
      const now = Date.now();
      if (now - cropState.lastTapTime < 280) {
        const targetScale =
          cropState.scale > cropState.minScale * 1.15
            ? cropState.minScale
            : cropState.minScale * 2.2;
        cropState.scale = targetScale;
        if (targetScale === cropState.minScale) {
          cropState.tx = 0;
          cropState.ty = 0;
        }
        computeCropBounds();
        applyCropTransform(true);
        cropState.lastTapTime = 0;
      } else {
        cropState.lastTapTime = now;
      }
    } else if (cropState.pointers.size === 2) {
      const { dist, mid } = getPinchMetrics();
      cropState.lastPinchDist = dist;
      cropState.lastPinchMid = mid;
    }
  });

  stage.addEventListener("pointermove", (e) => {
    if (!cropState.pointers.has(e.pointerId)) return;
    const prev = cropState.pointers.get(e.pointerId);
    const curr = { x: e.clientX, y: e.clientY };
    cropState.pointers.set(e.pointerId, curr);

    if (cropState.pointers.size === 1) {
      cropState.tx += curr.x - prev.x;
      cropState.ty += curr.y - prev.y;
      computeCropBounds();
      applyCropTransform(false);
    } else if (cropState.pointers.size === 2) {
      const { dist, mid } = getPinchMetrics();
      if (cropState.lastPinchDist > 0) {
        const rect = stage.getBoundingClientRect();
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;

        const oldScale = cropState.scale;
        const newScale = Math.min(
          Math.max(
            oldScale * (dist / cropState.lastPinchDist),
            cropState.minScale
          ),
          cropState.maxScale
        );
        const factor = newScale / oldScale;

        const mx = mid.x - cx;
        const my = mid.y - cy;
        cropState.tx =
          mx -
          (mx - cropState.tx) * factor +
          (mid.x - cropState.lastPinchMid.x);
        cropState.ty =
          my -
          (my - cropState.ty) * factor +
          (mid.y - cropState.lastPinchMid.y);
        cropState.scale = newScale;

        computeCropBounds();
        applyCropTransform(false);
      }
      cropState.lastPinchDist = dist;
      cropState.lastPinchMid = mid;
    }
  });

  function handlePointerEnd(e) {
    cropState.pointers.delete(e.pointerId);
    if (cropState.pointers.size < 2) {
      cropState.lastPinchDist = 0;
      cropState.lastPinchMid = null;
    }
    if (cropState.pointers.size === 0) {
      stage.classList.remove("is-interacting");
    }
  }

  stage.addEventListener("pointerup", handlePointerEnd);
  stage.addEventListener("pointercancel", handlePointerEnd);

  stage.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      const zoomFactor = e.deltaY < 0 ? 1.1 : 0.91;
      cropState.scale *= zoomFactor;
      computeCropBounds();
      applyCropTransform(false);
    },
    { passive: false }
  );

  window.addEventListener("resize", () => {
    if (
      cropState.img &&
      document.getElementById("crop-modal-overlay")?.classList.contains("show")
    ) {
      syncCropMetrics();
      computeCropBounds();
      applyCropTransform(false);
    }
  });
})();

// =========================================================
// MODERN SWIPE-DOWN & PINCH-ZOOM PROFILE LIGHTBOX
// =========================================================
const lbState = {
  scale: 1,
  tx: 0,
  ty: 0,
  hasPhoto: false,
  pointers: new Map(),
  lastPinchDist: 0,
  lastTapTime: 0,
  tapTimer: null,
  moved: false,
};

function applyLightboxTransform(dragging = false) {
  const overlay = document.getElementById("avatar-lightbox-overlay");
  const frame = document.getElementById("avatar-lightbox-frame");
  if (!frame) return;

  frame.classList.toggle("is-dragging", dragging);

  if (lbState.scale === 1 && lbState.ty > 0) {
    const progress = Math.min(lbState.ty / 260, 1);
    const shrink = 1 - progress * 0.18;
    frame.style.transform = `translate3d(${lbState.tx * 0.35}px, ${
      lbState.ty
    }px, 0) scale(${shrink})`;
    if (overlay) {
      overlay.style.backgroundColor = `rgba(0, 0, 0, ${
        0.96 - progress * 0.65
      })`;
    }
  } else {
    frame.style.transform = `translate3d(${lbState.tx}px, ${lbState.ty}px, 0) scale(${lbState.scale})`;
    if (overlay) overlay.style.backgroundColor = "";
  }
}

let lightboxCloseTimer = null;

function openProfilePhotoModal(customOptions = null) {
  clearTimeout(lightboxCloseTimer);
  lightboxCloseTimer = null;
  const avatarEl = document.getElementById("profile-page-avatar");
  const frame = document.getElementById("avatar-lightbox-frame");
  const nameEl = document.getElementById("lightbox-user-name");
  const deleteBtn = document.getElementById("lightbox-delete-btn");
  const bottomBar = document.getElementById("lightbox-bottombar");
  const shell = document.getElementById("lightbox-shell");
  const overlay = document.getElementById("avatar-lightbox-overlay");

  const isReadOnly = Boolean(customOptions && customOptions.readOnly);
  let imgSrc = null;
  let displayName = "Profile Photo";
  let initial = "U";

  let crestLevel = 0;
  if (customOptions) {
    imgSrc = customOptions.src || null;
    displayName = customOptions.name || "Profile Photo";
    initial = (customOptions.initial || displayName || "U")
      .trim()
      .charAt(0)
      .toUpperCase();
    crestLevel = Number(customOptions.crestLevel || 0);
  } else {
    const existingImg = avatarEl?.querySelector("img:not(.level-crest-img)");
    imgSrc = existingImg?.src || null;
    displayName =
      document.getElementById("profile-page-name")?.textContent?.trim() ||
      "Profile Photo";
    initial = (displayName || "U").trim().charAt(0).toUpperCase() || "U";
    if (!imgSrc) {
      const myStats = getCachedMyContribSnapshot();
      const myLv = myStats
        ? getContributorLevelInfo(myStats.total_points)
        : null;
      if (myLv && !myLv.isUnranked) crestLevel = myLv.level;
    }
  }

  if (nameEl) nameEl.textContent = displayName;
  shell?.classList.remove("ui-hidden");
  bottomBar?.classList.toggle("hidden", isReadOnly);

  lbState.scale = 1;
  lbState.tx = 0;
  lbState.ty = 0;
  lbState.hasPhoto = Boolean(imgSrc);

  if (lbState.hasPhoto) {
    frame.innerHTML = `<img src="${escapeHTML(imgSrc)}" alt="Profile Photo" />`;
    deleteBtn?.classList.toggle("hidden", isReadOnly);
  } else if (crestLevel >= 1) {
    frame.innerHTML = `<div class="lightbox-initial-circle is-crest-avatar">${buildLevelCrestSVG(
      crestLevel,
      "lb"
    )}</div>`;
    deleteBtn?.classList.add("hidden");
  } else {
    frame.innerHTML = `<div class="lightbox-initial-circle">${escapeHTML(
      initial
    )}</div>`;
    deleteBtn?.classList.add("hidden");
  }

  overlay.style.backgroundColor = "";
  frame.style.transform = "";
  frame?.classList.toggle(
    "is-screenshot",
    Boolean(customOptions && customOptions.isScreenshot)
  );
  overlay.classList.add("show");
}

function closeProfilePhotoModal() {
  const overlay = document.getElementById("avatar-lightbox-overlay");
  const frame = document.getElementById("avatar-lightbox-frame");
  overlay?.classList.remove("show");
  clearTimeout(lightboxCloseTimer);
  lightboxCloseTimer = setTimeout(() => {
    lightboxCloseTimer = null;
    if (overlay) overlay.style.backgroundColor = "";
    if (frame) frame.style.transform = "";
    frame?.classList.remove("is-screenshot");
    lbState.scale = 1;
    lbState.tx = 0;
    lbState.ty = 0;
  }, 260);
}

function triggerPhotoChangeFromLightbox() {
  closeProfilePhotoModal();
  setTimeout(() => {
    document.getElementById("profile-pic-input")?.click();
  }, 180);
}

function removePhotoFromLightbox() {
  closeProfilePhotoModal();
  if (typeof removeProfilePic === "function") removeProfilePic();
}

(function initLightboxGestures() {
  const stage = document.getElementById("lightbox-stage");
  const shell = document.getElementById("lightbox-shell");
  if (!stage) return;

  function clampLightboxPan() {
    const frame = document.getElementById("avatar-lightbox-frame");
    if (!frame) return;
    const maxOffsetX = (frame.offsetWidth * (lbState.scale - 1)) / 2;
    const maxOffsetY = (frame.offsetHeight * (lbState.scale - 1)) / 2;
    lbState.tx = Math.min(Math.max(lbState.tx, -maxOffsetX), maxOffsetX);
    lbState.ty = Math.min(Math.max(lbState.ty, -maxOffsetY), maxOffsetY);
  }

  stage.addEventListener("pointerdown", (e) => {
    stage.setPointerCapture(e.pointerId);
    lbState.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    lbState.moved = false;

    if (lbState.pointers.size === 2) {
      const pts = Array.from(lbState.pointers.values());
      lbState.lastPinchDist = Math.hypot(
        pts[0].x - pts[1].x,
        pts[0].y - pts[1].y
      );
    }
  });

  stage.addEventListener("pointermove", (e) => {
    if (!lbState.pointers.has(e.pointerId)) return;
    const prev = lbState.pointers.get(e.pointerId);
    const curr = { x: e.clientX, y: e.clientY };
    lbState.pointers.set(e.pointerId, curr);

    const dx = curr.x - prev.x;
    const dy = curr.y - prev.y;
    if (Math.hypot(dx, dy) > 2) lbState.moved = true;

    if (lbState.pointers.size === 1) {
      if (lbState.scale > 1) {
        lbState.tx += dx;
        lbState.ty += dy;
        clampLightboxPan();
        applyLightboxTransform(true);
      } else {
        lbState.tx += dx;
        lbState.ty = Math.max(0, lbState.ty + dy);
        applyLightboxTransform(true);
      }
    } else if (lbState.pointers.size === 2 && lbState.hasPhoto) {
      const pts = Array.from(lbState.pointers.values());
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      if (lbState.lastPinchDist > 0) {
        lbState.scale = Math.min(
          Math.max(lbState.scale * (dist / lbState.lastPinchDist), 1),
          4
        );
        clampLightboxPan();
        applyLightboxTransform(true);
      }
      lbState.lastPinchDist = dist;
    }
  });

  function handleLbEnd(e) {
    lbState.pointers.delete(e.pointerId);
    if (lbState.pointers.size < 2) lbState.lastPinchDist = 0;
    if (lbState.pointers.size > 0) return;

    if (!lbState.moved) {
      const now = Date.now();
      if (now - lbState.lastTapTime < 260) {
        clearTimeout(lbState.tapTimer);
        lbState.lastTapTime = 0;
        if (lbState.hasPhoto) {
          lbState.scale = lbState.scale > 1.1 ? 1 : 2.4;
          lbState.tx = 0;
          lbState.ty = 0;
          applyLightboxTransform(false);
        }
      } else {
        lbState.lastTapTime = now;
        lbState.tapTimer = setTimeout(() => {
          shell?.classList.toggle("ui-hidden");
        }, 260);
      }
      return;
    }

    if (lbState.scale <= 1.02) {
      if (lbState.ty > 95) {
        closeProfilePhotoModal();
      } else {
        lbState.scale = 1;
        lbState.tx = 0;
        lbState.ty = 0;
        applyLightboxTransform(false);
      }
    }
  }

  stage.addEventListener("pointerup", handleLbEnd);
  stage.addEventListener("pointercancel", handleLbEnd);
})();

// =========================================================
// PUBLIC USER PROFILES & MEMBERS DIRECTORY
// =========================================================
const MEMBERS_CACHE_KEY = "dakmitra_members_cache";
const USER_PROFILE_CACHE_TTL_MS = 5 * 60 * 1000;

let membersDirectoryData = [];
let membersDirectoryLoaded = false;
let activeMemberRoleFilter = "all";
const userProfileCache = new Map();
let activeViewedProfile = null;

// Shared inline clickable user-name helper (used by Approvals & Record History)
function renderUserProfileLink(userId, displayName, extraClass = "") {
  const safeName = escapeHTML(displayName || "Unknown User");
  if (
    !userId ||
    !displayName ||
    displayName === "System / Direct Upload" ||
    displayName === "Unknown User"
  ) {
    return `<b>${safeName}</b>`;
  }
  return `<button type="button" class="history-dir-link ${extraClass}" onclick="event.stopPropagation(); openUserProfileModal('${escapeForOnclick(
    userId
  )}', '${escapeForOnclick(
    displayName
  )}')" title="View ${safeName}'s profile">${safeName}</button>`;
}

const MEMBER_ROLE_CHIPS = [
  { key: "all", label: "All" },
  { key: "admin", label: "🛡️ Admins" },
  { key: "Post Master (PM)", label: "PM" },
  { key: "Sub Post Master (SPM)", label: "SPM" },
  { key: "Postal Assistant (PA)", label: "PA" },
  { key: "Post Man", label: "Post Man" },
  { key: "Sorting Assistant (SA)", label: "SA" },
  { key: "Multi Tasking Staff (MTS)", label: "MTS" },
  { key: "Branch Post Master (BPM)", label: "BPM" },
  { key: "Assistant Branch Post Master (ABPM)", label: "ABPM" },
];

async function renderMembersDirectory(forceRefresh = false) {
  const contentEl = document.getElementById("members-content");
  if (!contentEl) return;

  // Hydrate cached badge stats synchronously so badges appear on frame 0
  hydrateMemberContribStatsFromLocalCache();

  // 1. Instant render from local cache if available
  if (membersDirectoryData.length === 0) {
    try {
      const cached = JSON.parse(localStorage.getItem(MEMBERS_CACHE_KEY));
      if (Array.isArray(cached) && cached.length > 0) {
        membersDirectoryData = cached;
      }
    } catch (_) {}
  }

  if (membersDirectoryData.length > 0) {
    renderMembersListUI();
  } else {
    contentEl.innerHTML = `
      <div class="skeleton-card"><div class="skeleton-line medium"></div><div class="skeleton-line short"></div></div>
      <div class="skeleton-card"><div class="skeleton-line medium"></div><div class="skeleton-line short"></div></div>
      <div class="skeleton-card"><div class="skeleton-line medium"></div><div class="skeleton-line short"></div></div>`;
  }

  ensureMembersContribStatsLoaded(forceRefresh);

  if (membersDirectoryLoaded && !forceRefresh) return;

  // 2. Refresh fresh list from Supabase RPC
  const handleOfflineEmployees = () => {
    if (membersDirectoryData.length === 0) {
      contentEl.innerHTML = `<div class="list-empty">📡 No internet connection and no cached employees saved yet.</div>`;
    } else {
      showOfflineToast("Showing cached employees.");
    }
  };

  if (!navigator.onLine) {
    handleOfflineEmployees();
    return;
  }

  try {
    await ensureSupabaseReady();
    const { data, error } = await supabaseClient.rpc("get_members_directory");
    if (error) throw error;

    const nextRows = Array.isArray(data) ? data : [];
    const nextJson = JSON.stringify(nextRows);
    const prevJson = localStorage.getItem(MEMBERS_CACHE_KEY);

    membersDirectoryData = nextRows;
    membersDirectoryLoaded = true;
    if (nextJson !== prevJson) {
      try {
        localStorage.setItem(MEMBERS_CACHE_KEY, nextJson);
      } catch (_) {}
      renderMembersListUI();
    } else if (!document.getElementById("members-content")?.children.length) {
      renderMembersListUI();
    }
  } catch (err) {
    if (isNetworkError(err)) {
      handleOfflineEmployees();
      return;
    }
    if (membersDirectoryData.length === 0) {
      contentEl.innerHTML = `<div class="list-empty" style="color: #ef4444;">Failed to load employees: ${escapeHTML(
        err.message
      )}</div>`;
    }
  }
}

function setMemberRoleFilter(roleKey) {
  activeMemberRoleFilter = roleKey || "all";
  if (navigator.vibrate) navigator.vibrate(18);
  renderMembersListUI();
}

function filterMembersDirectory() {
  renderMembersListUI();
}

let lastMembersRenderedSig = "";

function renderMembersListUI() {
  const contentEl = document.getElementById("members-content");
  const chipsEl = document.getElementById("members-filter-chips");
  const displayArea = document.getElementById("members-display-area");
  if (!contentEl) return;

  const q = (document.getElementById("members-filter-input")?.value || "")
    .trim()
    .toLowerCase();

  const renderSig = `${activeMemberRoleFilter}|${q}|${currentUserId || ""}|${
    membersDirectoryData.length
  }|${membersDirectoryData
    .map(
      (m) =>
        `${m.id}:${m.name || ""}:${m.avatar_url || ""}:${m.designation || ""}:${
          m.employee_id || ""
        }:${m.office_id || ""}:${m.branch_office_id || ""}:${
          m.is_admin ? 1 : 0
        }:${m.is_office_admin ? 1 : 0}:${getMemberContribSig(m.id)}`
    )
    .join(";")}`;

  if (renderSig === lastMembersRenderedSig && contentEl.children.length > 0) {
    return;
  }
  const prevScroll = displayArea ? displayArea.scrollTop : 0;
  lastMembersRenderedSig = renderSig;

  const textMatched = q
    ? membersDirectoryData.filter((m) => {
        const hay = `${m.name || ""} ${m.employee_id || ""} ${
          m.designation || ""
        } ${m.office_name || ""} ${m.branch_office_name || ""}`.toLowerCase();
        return hay.includes(q);
      })
    : membersDirectoryData;

  if (chipsEl) {
    chipsEl.innerHTML = MEMBER_ROLE_CHIPS.map((chip) => {
      let count = textMatched.length;
      if (chip.key === "admin") {
        count = textMatched.filter((m) => Boolean(m.is_admin)).length;
      } else if (chip.key !== "all") {
        count = textMatched.filter(
          (m) => String(m.designation || "") === chip.key
        ).length;
      }

      if (
        chip.key !== "all" &&
        count === 0 &&
        activeMemberRoleFilter !== chip.key
      ) {
        return "";
      }

      const activeCls = activeMemberRoleFilter === chip.key ? "active" : "";
      const styleCls = chip.key === "admin" ? "is-priority" : "is-office";

      return `
        <button
          type="button"
          class="dir-filter-chip ${
            chip.key === "all" ? "" : styleCls
          } ${activeCls}"
          onclick="setMemberRoleFilter('${escapeForOnclick(chip.key)}')"
        >
          <span>${escapeHTML(chip.label)}</span>
          <span class="dir-chip-count">${count}</span>
        </button>`;
    }).join("");
  }

  const filtered = textMatched.filter((m) => {
    if (activeMemberRoleFilter === "all") return true;
    if (activeMemberRoleFilter === "admin") return Boolean(m.is_admin);
    return String(m.designation || "") === activeMemberRoleFilter;
  });

  if (filtered.length === 0) {
    contentEl.innerHTML = `<div class="list-empty">No matching employees found.</div>`;
    return;
  }

  contentEl.innerHTML = filtered
    .map((m, idx) => {
      const name = m.name || "DakMitra User";
      const isSelf = currentUserId && String(m.id) === String(currentUserId);
      const desig = m.designation || "Employee";
      const empId = m.employee_id || "No ID";
      const officeDisp = formatProfileOfficeDisplay(m);
      const roleBadgeHtml = m.is_admin
        ? getAdminBadgeHTML()
        : m.is_office_admin
        ? getOfficeAdminBadgeHTML()
        : "";
      const contribStats = getMemberContribStats(m.id);
      const pts = contribStats ? Number(contribStats.total_points || 0) : 0;
      const lv = pts > 0 ? getContributorLevelInfo(pts) : null;
      const avatar = getUserAvatarInfo({
        userId: m.id,
        name,
        avatarUrl: m.avatar_url,
        points: pts,
        lazy: true,
        idSuffix: "list",
      });
      const crestHtml =
        lv && avatar.mode === "photo"
          ? `<span class="member-level-crest ${lv.tierCls}" title="${escapeHTML(
              `Level ${lv.level} • ${lv.title} (${lv.points.toLocaleString(
                "en-IN"
              )} pts)`
            )}" aria-hidden="true">${buildLevelCrestSVG(
              lv.level,
              "list"
            )}</span>`
          : "";

      return `
          <button
            type="button"
            class="member-card"
            onclick="openUserProfileModal('${escapeForOnclick(
              m.id
            )}', '${escapeForOnclick(name)}')"
          >
            <div class="member-avatar-wrap">
              <div class="member-avatar${
                avatar.isCrest ? " is-crest-avatar" : ""
              }">${avatar.html}</div>
              ${crestHtml}
            </div>
            <div class="member-info">
              <div class="member-name-row">
                <span class="member-name">${escapeHTML(name)}</span>
                ${roleBadgeHtml}
                ${isSelf ? `<span class="member-you-badge">You</span>` : ""}
              </div>
              <div class="member-meta">
                <span>${escapeHTML(desig)}</span>
                <span>•</span>
                <span style="display: inline-flex; align-items: center; gap: 4px;">${
                  DM_ICONS.empId
                }<span>${escapeHTML(empId)}</span></span>
                ${
                  officeDisp.primary
                    ? `<span>•</span><span>🏢 ${escapeHTML(
                        officeDisp.primary
                      )}</span>`
                    : ""
                }
              </div>
            </div>
          <svg class="member-chevron" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
            <polyline points="9 18 15 12 9 6"></polyline>
          </svg>
          </button>`;
    })
    .join("");

  if (displayArea) displayArea.scrollTop = prevScroll;
}

function closeUserProfileModal() {
  document
    .getElementById("user-profile-modal-overlay")
    ?.classList.remove("show");
}

function openViewedUserPhotoLightbox() {
  if (!activeViewedProfile) return;
  const name = activeViewedProfile.name || "User Profile";
  openProfilePhotoModal({
    src: activeViewedProfile.avatar_url || null,
    name: name,
    initial: name.trim().charAt(0).toUpperCase() || "U",
    readOnly: true,
  });
}

function renderUserProfileModalContent(profile, isOfflineBasic = false) {
  const bodyEl = document.getElementById("user-modal-body");
  const actionsEl = document.getElementById("user-modal-actions");
  if (!bodyEl) return;

  activeViewedProfile = profile;
  const name = profile.name || "DakMitra User";
  const initial = name.trim().charAt(0).toUpperCase() || "U";
  const designation = profile.designation || "Employee";
  const empId = profile.employee_id || "Not Set";
  const isSelf = currentUserId && String(profile.id) === String(currentUserId);
  const modalContrib =
    profile._contributions ||
    (profile.id ? getMemberContribStats(profile.id) : null);
  const modalPts = modalContrib ? Number(modalContrib.total_points || 0) : null;
  const modalAvatar = getUserAvatarInfo({
    userId: profile.id,
    name,
    avatarUrl: profile.avatar_url,
    points: modalPts,
    lazy: false,
    idSuffix: "um",
  });
  const avatarHtml = modalAvatar.html;
  const modalAvatarCls = modalAvatar.isCrest
    ? "user-modal-avatar is-crest-avatar is-crest-framed"
    : "user-modal-avatar";
  const modalAvatarClick = modalAvatar.isCrest
    ? `openLevelCrestModal(${modalAvatar.level}, { points: ${Math.max(
        0,
        modalPts || 0
      )}, ownerName: '${isSelf ? "" : escapeForOnclick(name)}' })`
    : `openViewedUserPhotoLightbox()`;
  const modalAvatarTitle = modalAvatar.isCrest
    ? `Tap to inspect Level ${modalAvatar.level} crest`
    : "Tap to view photo";

  const hasMobile = Boolean(profile.mobile && String(profile.mobile).trim());
  const cleanPhone = hasMobile
    ? String(profile.mobile).replace(/[^\d+]/g, "")
    : "";

  let mobileValueHtml = "";
  if (isOfflineBasic) {
    mobileValueHtml = `<strong style="color: var(--text-light); font-weight: 600;">Available online</strong>`;
  } else if (hasMobile) {
    mobileValueHtml = `
      <div class="user-modal-mobile-row">
        <div>
          <strong>${escapeHTML(profile.mobile)}</strong>
          ${
            isSelf && profile.show_mobile === false
              ? `<div style="font-size: 11px; color: var(--text-light); margin-top: 2px;">Hidden from colleagues</div>`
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
      </div>`;
  } else if (profile.show_mobile === false) {
    mobileValueHtml = `<strong style="color: var(--text-light); font-weight: 600;">Hidden by user</strong>`;
  } else {
    mobileValueHtml = `<strong style="color: var(--text-light); font-weight: 600;">Not Set</strong>`;
  }

  const memberSinceHtml = profile.created_at
    ? `<div class="profile-detail-box" style="grid-column: 1 / -1">
         <span>Joined</span>
         <strong>${escapeHTML(
           new Date(profile.created_at).toLocaleDateString("en-IN", {
             month: "long",
             year: "numeric",
           })
         )}</strong>
       </div>`
    : "";

  const safeUid = escapeForOnclick(profile.id || "");
  const safeNameArg = escapeForOnclick(name);
  const safeEmpArg = escapeForOnclick(profile.employee_id || "");

  const statsHtml = isOfflineBasic
    ? ""
    : `<div class="member-stats-grid">
           <button
             type="button"
             class="member-stat-pill is-clickable"
             onclick="openApprovalsForUser('${safeUid}', '${safeNameArg}', '${safeEmpArg}', 'resolved', 'requested')"
             title="View ${escapeHTML(name)}'s resolved requests"
           >
             <strong>${Number(profile.approved_requests_count || 0)}</strong>
             <span>Approved Edits</span>
           </button>
           <button
             type="button"
             class="member-stat-pill is-clickable"
             onclick="openApprovalsForUser('${safeUid}', '${safeNameArg}', '${safeEmpArg}', 'resolved', 'voted')"
             title="View requests ${escapeHTML(name)} voted on"
           >
             <strong>${Number(profile.votes_cast_count || 0)}</strong>
             <span>Votes Cast</span>
           </button>
         </div>`;

  bodyEl.innerHTML = `
         <div class="user-modal-banner"></div>
         <div class="user-modal-avatar-wrap">
           <div
             class="${modalAvatarCls}"
             onclick="${modalAvatarClick}"
             title="${escapeHTML(modalAvatarTitle)}"
           >
             ${avatarHtml}
           </div>
           ${profile.avatar_url ? buildUserModalAvatarCrestHTML(profile) : ""}
         </div>

    <div style="padding: 0 20px;">
    <div style="display: flex; align-items: center; justify-content: center; gap: 6px; flex-wrap: wrap; margin-bottom: 6px;">
    <h3 style="font-size: 20px; font-weight: 800; color: var(--text); margin: 0;">
      ${escapeHTML(name)}
    </h3>
    ${
      profile.is_admin
        ? getAdminBadgeHTML()
        : profile.is_office_admin
        ? getOfficeAdminBadgeHTML()
        : ""
    }
    ${isSelf ? `<span class="member-you-badge">You</span>` : ""}
  </div>

  <div class="sidebar-designation" style="margin: 0 auto 4px; font-size: 12px; padding: 5px 12px;">
    ${escapeHTML(designation)}
  </div>
  ${buildUserModalContributionHeaderHTML(profile)}
</div>

${statsHtml}${buildUserModalBadgesHTML(profile)}

<div class="profile-info-grid" style="padding: 14px 20px 18px;">
  <div class="profile-detail-box">
    <span>Employee ID</span>
    <strong>${escapeHTML(empId)}</strong>
  </div>
  <div class="profile-detail-box">
    <span>Mobile Number</span>
    ${mobileValueHtml}
  </div>
  ${(() => {
    const offDisp = formatProfileOfficeDisplay(profile);
    if (!offDisp.primary) return "";
    return `<div class="profile-detail-box" style="grid-column: 1 / -1">
      <span>Office</span>
      <strong>🏢 ${escapeHTML(offDisp.primary)}</strong>
      ${
        offDisp.secondary
          ? `<div style="font-size: 11.5px; color: var(--text-light); margin-top: 3px; font-weight: 600;">${escapeHTML(
              offDisp.secondary
            )}</div>`
          : ""
      }
    </div>`;
  })()}
  ${memberSinceHtml}
</div>
  `;

  if (actionsEl) {
    actionsEl.innerHTML = isSelf
      ? `<button type="button" class="dm-btn dm-btn-secondary" style="flex: 1" onclick="openApprovalsForUser('${safeUid}', '${safeNameArg}', '${safeEmpArg}', 'resolved', 'requested')">📋 My Approvals</button>
         <button type="button" class="dm-btn dm-btn-primary" style="flex: 1" onclick="closeUserProfileModal(); switchDashboardView('profile');">Edit Profile</button>`
      : `<button type="button" class="dm-btn dm-btn-secondary" style="flex: 0.42" onclick="closeUserProfileModal()">Close</button>
         <button type="button" class="dm-btn dm-btn-primary" style="flex: 1" onclick="openApprovalsForUser('${safeUid}', '${safeNameArg}', '${safeEmpArg}', 'resolved', 'requested')">📋 View Approvals</button>`;
  }
}

async function openUserProfileModal(userId, fallbackName = "") {
  if (!userId) return;

  const overlay = document.getElementById("user-profile-modal-overlay");
  const bodyEl = document.getElementById("user-modal-body");
  const actionsEl = document.getElementById("user-modal-actions");
  if (!overlay || !bodyEl) return;

  const cacheKey = String(userId);
  const cachedEntry = userProfileCache.get(cacheKey);
  if (cachedEntry && Date.now() - cachedEntry.ts < USER_PROFILE_CACHE_TTL_MS) {
    renderUserProfileModalContent(cachedEntry.data);
    overlay.classList.add("show");
    return;
  }

  // Show immediate loading skeleton inside modal
  const tempInitial = (fallbackName || "U").trim().charAt(0).toUpperCase();
  bodyEl.innerHTML = `
    <div class="user-modal-banner"></div>
    <div class="user-modal-avatar-wrap">
      <div class="user-modal-avatar">${escapeHTML(tempInitial)}</div>
    </div>
    <div style="padding: 0 20px 24px;">
      <h3 style="font-size: 19px; font-weight: 800; color: var(--text); margin-bottom: 12px;">
        ${escapeHTML(fallbackName || "Loading profile...")}
      </h3>
      <div class="skeleton-line medium" style="margin: 0 auto 10px;"></div>
      <div class="skeleton-line short" style="margin: 0 auto;"></div>
    </div>
  `;
  if (actionsEl) {
    actionsEl.innerHTML = `<button type="button" class="dm-btn dm-btn-secondary dm-btn-full" onclick="closeUserProfileModal()">Close</button>`;
  }
  overlay.classList.add("show");

  const handleOfflineProfile = () => {
    const basicMember = membersDirectoryData.find(
      (m) => String(m.id) === cacheKey
    );
    if (basicMember) {
      renderUserProfileModalContent(basicMember, true);
      showOfflineToast("Showing cached basic profile.");
    } else {
      bodyEl.innerHTML = `<div style="padding: 40px 20px; color: var(--text-light); font-size: 14px;">📡 Connect to the internet to load this user's profile.</div>`;
    }
  };

  if (!navigator.onLine) {
    handleOfflineProfile();
    return;
  }

  try {
    await ensureSupabaseReady();
    const [profileRes, contribRes] = await Promise.all([
      supabaseClient.rpc("get_user_public_profile", {
        target_user_id: userId,
      }),
      supabaseClient
        .rpc("get_user_contributions", {
          p_target_user_id: userId,
          p_period: "all_time",
        })
        .then((r) => r)
        .catch(() => ({ data: null, error: null })),
    ]);

    if (profileRes.error) throw profileRes.error;

    const profile = Array.isArray(profileRes.data)
      ? profileRes.data[0]
      : profileRes.data;
    if (!profile) {
      bodyEl.innerHTML = `<div style="padding: 40px 20px; color: var(--text-light); font-size: 14px;">Profile not found.</div>`;
      return;
    }

    const contribRow = Array.isArray(contribRes?.data)
      ? contribRes.data[0]
      : contribRes?.data;
    if (contribRow && typeof contribRow === "object") {
      profile._contributions = contribRow;
    }

    userProfileCache.set(cacheKey, { data: profile, ts: Date.now() });
    renderUserProfileModalContent(profile);
  } catch (err) {
    if (isNetworkError(err)) {
      handleOfflineProfile();
      return;
    }
    bodyEl.innerHTML = `<div style="padding: 40px 20px; color: #ef4444; font-size: 14px;">Error loading profile: ${escapeHTML(
      err.message
    )}</div>`;
  }
}

// =========================================================
// CONTRIBUTIONS, LEVELS, BADGES & TOP CONTRIBUTORS BOARD
// =========================================================
const CONTRIB_MY_CACHE_PREFIX = "dakmitra_my_contrib_";
const CONTRIB_LB_CACHE_KEY = "dakmitra_contrib_lb_cache";
const CONTRIB_CACHE_TTL_MS = 60 * 1000;

const CONTRIB_LEVELS = [
  { level: 1, title: "Dak Runner", minPts: 1 },
  { level: 2, title: "Beat Helper", minPts: 25 },
  { level: 3, title: "Mail Sorter", minPts: 75 },
  { level: 4, title: "Route Mapper", minPts: 150 },
  { level: 5, title: "Pin Pathfinder", minPts: 300 },
  { level: 6, title: "Beat Verifier", minPts: 600 },
  { level: 7, title: "Circle Guide", minPts: 1200 },
  { level: 8, title: "Division Expert", minPts: 2500 },
  { level: 9, title: "Postal Architect", minPts: 5000 },
  { level: 10, title: "DakMitra Legend", minPts: 10000 },
];

const CONTRIB_BADGES = [
  {
    key: "trailblazer",
    icon: "🗺️",
    name: "Trailblazer",
    unit: "addresses added",
    desc: "Add approved new villages, localities, or BOs (+10 pts each).",
    thresholds: [5, 25, 100],
    getValue: (s) => Number(s?.adds_count || 0),
  },
  {
    key: "fact_checker",
    icon: "✏️",
    name: "Fact Checker",
    unit: "edits approved",
    desc: "Fix spellings, office mappings, or PIN codes (+8 pts each).",
    thresholds: [5, 25, 75],
    getValue: (s) => Number(s?.edits_count || 0),
  },
  {
    key: "truth_seeker",
    icon: "✅",
    name: "Truth Seeker",
    unit: "addresses verified",
    desc: "Verify unverified bulk-uploaded addresses (+3 pts each).",
    thresholds: [10, 50, 200],
    getValue: (s) => Number(s?.verifies_count || 0),
  },
  {
    key: "community_pillar",
    icon: "🗳️",
    name: "Community Pillar",
    unit: "votes cast",
    desc: "Review and vote on colleagues' approval requests (+2 pts each).",
    thresholds: [10, 50, 150],
    getValue: (s) => Number(s?.votes_count || 0),
  },
  {
    key: "data_sweeper",
    icon: "🧹",
    name: "Data Sweeper",
    unit: "cleanups",
    desc: "Remove outdated entries & audit cross-office duplicates (+5 pts each).",
    thresholds: [5, 20, 60],
    getValue: (s) =>
      Number(s?.deletes_count || 0) + Number(s?.dup_reviews_count || 0),
  },
  {
    key: "proof_collector",
    icon: "📎",
    name: "Proof Collector",
    unit: "proof files",
    desc: "Attach reference proof files to approved upload batches (+15 pts each).",
    thresholds: [1, 5, 15],
    getValue: (s) => Number(s?.ref_batches_count || 0),
  },
  {
    key: "bug_hunter",
    icon: "🐛",
    name: "Bug Hunter",
    unit: "resolved reports",
    desc: "Report bugs fixed or suggest features shipped (+20 pts each).",
    thresholds: [1, 3, 10],
    getValue: (s) => Number(s?.resolved_feedback_count || 0),
  },
];

let membersActiveTab = "colleagues"; // 'colleagues' | 'contributors'
let contribPeriod = "all_time"; // 'all_time' | 'month'
let contribExcludeAdmins = false;
const contribLeaderboardCache = new Map();
const memberContribStatsById = new Map();
let memberContribStatsLoadedAt = 0;
let membersContribWarmPromise = null;
const myProfileContribState = {
  userId: null,
  ts: 0,
  data: null,
  selectedBadgeKey: null,
  isExpanded: false,
};

function syncMemberContribStatsMap(rows, ts = Date.now()) {
  if (!Array.isArray(rows)) return;
  memberContribStatsById.clear();
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    if (r && r.user_id) {
      memberContribStatsById.set(String(r.user_id), r);
    }
  }
  memberContribStatsLoadedAt = Number(ts) || Date.now();
}

function hydrateMemberContribStatsFromLocalCache() {
  if (memberContribStatsById.size > 0) return true;

  const mem = contribLeaderboardCache.get("all_time|0");
  if (mem && Array.isArray(mem.rows)) {
    syncMemberContribStatsMap(mem.rows, mem.ts);
    return true;
  }

  try {
    const saved = JSON.parse(localStorage.getItem(CONTRIB_LB_CACHE_KEY));
    if (saved && Array.isArray(saved.rows)) {
      contribLeaderboardCache.set("all_time|0", saved);
      syncMemberContribStatsMap(saved.rows, saved.ts);
      return true;
    }
  } catch (_) {}
  return false;
}

function getMemberContribStats(userId) {
  if (!userId) return null;
  const key = String(userId);
  const hit = memberContribStatsById.get(key);
  if (hit) return hit;
  if (
    currentUserId &&
    key === String(currentUserId) &&
    myProfileContribState.data
  ) {
    return myProfileContribState.data;
  }
  return null;
}

function getMemberContribSig(userId) {
  const s = getMemberContribStats(userId);
  return s ? String(Number(s.total_points || 0)) : "";
}

function ensureMembersContribStatsLoaded(forceRefresh = false) {
  hydrateMemberContribStatsFromLocalCache();

  const isFresh =
    !forceRefresh &&
    memberContribStatsLoadedAt > 0 &&
    Date.now() - memberContribStatsLoadedAt < CONTRIB_CACHE_TTL_MS;
  if (isFresh || !navigator.onLine) {
    return Promise.resolve();
  }

  if (membersContribWarmPromise && !forceRefresh) {
    return membersContribWarmPromise;
  }

  membersContribWarmPromise = (async () => {
    try {
      await ensureSupabaseReady();
      if (!supabaseClient) return;
      const { data, error } = await supabaseClient.rpc(
        "get_contributors_leaderboard",
        {
          p_period: "all_time",
          p_exclude_admins: false,
          p_limit: 100,
        }
      );
      if (error || !Array.isArray(data)) return;

      const entry = { ts: Date.now(), rows: data };
      contribLeaderboardCache.set("all_time|0", entry);
      syncMemberContribStatsMap(data, entry.ts);
      try {
        localStorage.setItem(CONTRIB_LB_CACHE_KEY, JSON.stringify(entry));
      } catch (_) {}

      if (
        document.getElementById("view-members")?.classList.contains("active") &&
        membersActiveTab === "colleagues"
      ) {
        renderMembersListUI();
      }
    } catch (err) {
      console.warn("Could not warm employee badges:", err?.message || err);
    } finally {
      membersContribWarmPromise = null;
    }
  })();

  return membersContribWarmPromise;
}

function getContributorLevelInfo(rawPoints) {
  const pts = Math.max(0, Number(rawPoints || 0));
  const first = CONTRIB_LEVELS[0];

  if (pts < first.minPts) {
    return {
      points: pts,
      level: 0,
      isUnranked: true,
      title: "Unranked",
      minPts: 0,
      nextLevel: first.level,
      nextTitle: first.title,
      nextPts: first.minPts,
      remainingPts: Math.max(1, first.minPts - pts),
      pct: 0,
      tierCls: "",
    };
  }

  let cur = first;
  let next = CONTRIB_LEVELS[1] || null;

  for (let i = 0; i < CONTRIB_LEVELS.length; i++) {
    if (pts >= CONTRIB_LEVELS[i].minPts) {
      cur = CONTRIB_LEVELS[i];
      next = CONTRIB_LEVELS[i + 1] || null;
    } else {
      break;
    }
  }

  const pct = next
    ? Math.min(
        100,
        Math.max(
          0,
          Math.round(((pts - cur.minPts) / (next.minPts - cur.minPts)) * 100)
        )
      )
    : 100;

  const tierCls =
    cur.level >= 10
      ? "is-tier-legend"
      : cur.level >= 7
      ? "is-tier-high"
      : cur.level >= 4
      ? "is-tier-mid"
      : "";

  return {
    points: pts,
    level: cur.level,
    isUnranked: false,
    title: cur.title,
    minPts: cur.minPts,
    nextLevel: next ? next.level : null,
    nextTitle: next ? next.title : null,
    nextPts: next ? next.minPts : null,
    remainingPts: next ? Math.max(0, next.minPts - pts) : 0,
    pct,
    tierCls,
  };
}

function evaluateContributorBadges(stats) {
  return CONTRIB_BADGES.map((def) => {
    const val = def.getValue(stats);
    const [b, s, g] = def.thresholds;
    let tierIndex = 0;
    let tierKey = "locked";
    let tierLabel = "Locked";
    let nextTarget = b;

    if (val >= g) {
      tierIndex = 3;
      tierKey = "gold";
      tierLabel = "Master";
      nextTarget = g;
    } else if (val >= s) {
      tierIndex = 2;
      tierKey = "silver";
      tierLabel = "Expert";
      nextTarget = g;
    } else if (val >= b) {
      tierIndex = 1;
      tierKey = "bronze";
      tierLabel = "Novice";
      nextTarget = s;
    }

    const progressPct = Math.min(
      100,
      Math.round((val / Math.max(1, nextTarget)) * 100)
    );

    return {
      ...def,
      value: val,
      tierIndex,
      tierKey,
      tierLabel,
      nextTarget,
      progressPct,
    };
  });
}

function renderContributorLevelPillHTML(points, includeTitle = false) {
  const info = getContributorLevelInfo(points);
  if (info.isUnranked) return "";
  const label = includeTitle
    ? `★ Level ${info.level} • ${info.title}`
    : `★ Level ${info.level}`;
  return `<span class="contrib-level-pill ${info.tierCls}">${escapeHTML(
    label
  )}</span>`;
}

function buildUserModalAvatarCrestHTML(profile) {
  const c =
    profile?._contributions ||
    (profile?.id && typeof getMemberContribStats === "function"
      ? getMemberContribStats(profile.id)
      : null);
  if (!c) return "";
  const pts = Math.max(0, Number(c.total_points || 0) || 0);
  const info = getContributorLevelInfo(pts);
  if (info.isUnranked) return "";
  const isSelf =
    currentUserId &&
    profile?.id &&
    String(profile.id) === String(currentUserId);
  const ownerArg = isSelf ? "" : escapeForOnclick(profile?.name || "");
  const label = `Level ${info.level} • ${info.title} (${pts.toLocaleString(
    "en-IN"
  )} pts) — Tap to inspect`;
  return `
    <button
      type="button"
      class="user-modal-level-crest ${info.tierCls}"
      onclick="event.stopPropagation(); openLevelCrestModal(${
        info.level
      }, { points: ${pts}, ownerName: '${ownerArg}' })"
      title="${escapeHTML(label)}"
      aria-label="${escapeHTML(label)}"
    >${buildLevelCrestSVG(info.level, "um")}</button>`;
}

function buildUserModalContributionHeaderHTML(profile) {
  const c = profile?._contributions;
  if (!c) return "";
  const pts = Number(c.total_points || 0);
  const info = getContributorLevelInfo(pts);
  if (info.isUnranked) return "";
  const isSelf =
    currentUserId &&
    profile?.id &&
    String(profile.id) === String(currentUserId);
  const ownerArg = isSelf ? "" : escapeForOnclick(profile?.name || "");
  return `
    <div class="contrib-modal-level-row">
      <button
        type="button"
        class="contrib-level-pill is-tappable ${info.tierCls}"
        onclick="openLevelCrestModal(${
          info.level
        }, { points: ${pts}, ownerName: '${ownerArg}' })"
        title="Tap to inspect Level ${info.level} crest"
      >★ Level ${info.level} • ${escapeHTML(info.title)}</button>
      <span class="contrib-metric-pill"><b>${pts.toLocaleString(
        "en-IN"
      )}</b> pts</span>
    </div>`;
}

function getLevelCrestImagePath(level) {
  const lv = Math.min(10, Math.max(1, Number(level) || 1));
  return `assets/badges/lv-${lv}.webp`;
}

function buildLevelCrestSVG(level, idSuffix = "sb") {
  const lv = Math.min(10, Math.max(1, Number(level) || 1));
  const src = getLevelCrestImagePath(lv);
  const loading =
    idSuffix === "mb" || idSuffix === "list" || idSuffix === "sa"
      ? "lazy"
      : "eager";
  return `<img class="level-crest-img" src="${src}" alt="" aria-hidden="true" width="256" height="256" loading="${loading}" decoding="async" draggable="false" />`;
}

function getUserAvatarInfo({
  userId = null,
  name = "U",
  avatarUrl = null,
  points = null,
  lazy = true,
  idSuffix = "list",
} = {}) {
  const cleanUrl = avatarUrl ? String(avatarUrl).trim() : "";
  const initial =
    String(name || "U")
      .trim()
      .charAt(0)
      .toUpperCase() || "U";

  if (cleanUrl) {
    return {
      mode: "photo",
      key: `img:${cleanUrl}`,
      level: 0,
      isCrest: false,
      html: `<img src="${escapeHTML(cleanUrl)}" alt="${escapeHTML(
        name || "Profile"
      )}"${lazy ? ' loading="lazy" decoding="async"' : ""} />`,
    };
  }

  let resolvedPts =
    typeof points === "number" && Number.isFinite(points) ? points : null;
  if (resolvedPts === null && userId) {
    const stats = getMemberContribStats(userId);
    if (stats) resolvedPts = Number(stats.total_points || 0);
  }

  const lvInfo =
    resolvedPts !== null && resolvedPts > 0
      ? getContributorLevelInfo(resolvedPts)
      : null;

  if (lvInfo && !lvInfo.isUnranked) {
    return {
      mode: "crest",
      key: `crest:${lvInfo.level}`,
      level: lvInfo.level,
      isCrest: true,
      html: buildLevelCrestSVG(lvInfo.level, lazy ? "list" : idSuffix),
    };
  }

  return {
    mode: "initial",
    key: `txt:${initial}`,
    level: 0,
    isCrest: false,
    html: escapeHTML(initial),
  };
}

function applySelfAvatarElements(avatarUrl, name, stats = null) {
  const pts =
    stats && typeof stats === "object" ? Number(stats.total_points || 0) : null;
  const info = getUserAvatarInfo({
    userId: currentUserId,
    name,
    avatarUrl,
    points: pts,
    lazy: false,
    idSuffix: "sb",
  });

  [
    { id: "top-profile-btn", framed: false },
    { id: "avatar-letter", framed: false },
    { id: "profile-page-avatar", framed: true },
  ].forEach(({ id, framed }) => {
    const el = document.getElementById(id);
    if (!el || el.dataset.renderedAvatar === info.key) return;
    el.dataset.renderedAvatar = info.key;
    el.classList.toggle("is-crest-avatar", info.isCrest);
    if (framed) el.classList.toggle("is-crest-framed", info.isCrest);
    el.innerHTML = info.html;
  });
}

function buildUserModalBadgesHTML(profile) {
  const c = profile?._contributions;
  if (!c) return "";
  const unlocked = evaluateContributorBadges(c).filter((b) => b.tierIndex > 0);
  if (unlocked.length === 0) return "";

  return `
    <div class="contrib-modal-badges" aria-label="Earned badges">
      ${unlocked
        .map((b) => {
          const infoText = `${b.icon} ${b.name} (${b.tierLabel}) — ${b.value} ${b.unit}`;
          return `<button
            type="button"
            class="contrib-modal-badge-circle is-${b.tierKey}"
            onclick="showToast('${escapeForOnclick(infoText)}', 'info')"
            title="${escapeHTML(infoText)}"
            aria-label="${escapeHTML(infoText)}"
          >
            <span aria-hidden="true">${b.icon}</span>
            <span class="contrib-badge-stars" aria-hidden="true">${"★".repeat(
              b.tierIndex
            )}</span>
          </button>`;
        })
        .join("")}
    </div>`;
}

function invalidateContributionsCache() {
  contribLeaderboardCache.clear();
  memberContribStatsLoadedAt = 0;
  myProfileContribState.ts = 0;
  if (currentUserId && typeof userProfileCache !== "undefined") {
    userProfileCache.delete(String(currentUserId));
  }
}

function resetContributionsState() {
  membersActiveTab = "colleagues";
  contribPeriod = "all_time";
  contribExcludeAdmins = false;
  contribLeaderboardCache.clear();
  memberContribStatsById.clear();
  memberContribStatsLoadedAt = 0;
  membersContribWarmPromise = null;
  myProfileContribState.userId = null;
  myProfileContribState.ts = 0;
  myProfileContribState.data = null;
  myProfileContribState.selectedBadgeKey = null;
  myProfileContribState.isExpanded = false;

  if (typeof resetContribRewardRuntime === "function") {
    resetContribRewardRuntime();
  }
  document.getElementById("sidebar-contrib-nudge")?.classList.add("hidden");

  try {
    localStorage.removeItem(CONTRIB_LB_CACHE_KEY);
    const contribKeys = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (
        k &&
        (k.startsWith(CONTRIB_MY_CACHE_PREFIX) ||
          k.startsWith(CONTRIB_MILESTONE_SEEN_PREFIX))
      ) {
        contribKeys.push(k);
      }
    }
    contribKeys.forEach((k) => localStorage.removeItem(k));
  } catch (_) {}

  // Reset Employees tab switcher & Contributors DOM back to default Colleagues view
  document
    .getElementById("members-segmented-tabs")
    ?.classList.remove("is-signup");
  const colBtn = document.getElementById("tab-members-colleagues");
  const conBtn = document.getElementById("tab-members-contributors");
  if (colBtn) {
    colBtn.classList.add("active");
    colBtn.setAttribute("aria-selected", "true");
  }
  if (conBtn) {
    conBtn.classList.remove("active");
    conBtn.setAttribute("aria-selected", "false");
  }
  document.getElementById("members-search-wrap")?.classList.remove("hidden");
  document
    .getElementById("members-colleagues-filter-bar")
    ?.classList.remove("hidden");
  document
    .getElementById("members-contributors-filter-bar")
    ?.classList.add("hidden");
  document.getElementById("members-content")?.classList.remove("hidden");
  const contribEl = document.getElementById("contributors-content");
  if (contribEl) {
    contribEl.classList.add("hidden");
    contribEl.innerHTML = "";
  }
  syncContributorsFilterUI();

  renderSidebarLevelBadge(null);
  renderProfileHeroLevel(null);

  // Reset Profile Contributions card back to skeleton for next sign-in
  const subEl = document.getElementById("profile-contrib-sub");
  if (subEl) subEl.textContent = "Your database accuracy points & level";
  const bodyEl = document.getElementById("profile-contrib-body");
  if (bodyEl) {
    bodyEl.innerHTML = `
      <div class="skeleton-line medium"></div>
      <div class="skeleton-line short" style="margin-bottom: 0"></div>`;
  }
}

// --- PROFILE PAGE: MY CONTRIBUTIONS & BADGES CARD ---
function getMyContribStorageKey() {
  return `${CONTRIB_MY_CACHE_PREFIX}${currentUserId || "guest"}`;
}

function toggleProfileContributionsCard() {
  const detailsEl = document.getElementById("profile-contrib-details");
  const toggleBtn = document.getElementById("profile-contrib-toggle-btn");
  if (!detailsEl || !toggleBtn) return;

  myProfileContribState.isExpanded = !myProfileContribState.isExpanded;
  const isOpen = myProfileContribState.isExpanded;

  detailsEl.classList.toggle("is-open", isOpen);
  detailsEl.setAttribute("aria-hidden", isOpen ? "false" : "true");
  toggleBtn.classList.toggle("is-open", isOpen);
  toggleBtn.setAttribute("aria-expanded", isOpen ? "true" : "false");

  const labelEl = toggleBtn.querySelector(".contrib-expand-label");
  if (labelEl) {
    labelEl.textContent = isOpen ? "Hide details" : "Show breakdown & badges";
  }

  if (navigator.vibrate) navigator.vibrate(14);
}

function selectProfileContribBadge(badgeKey) {
  myProfileContribState.selectedBadgeKey =
    myProfileContribState.selectedBadgeKey === badgeKey ? null : badgeKey;
  if (navigator.vibrate) navigator.vibrate(14);
  if (myProfileContribState.data) {
    renderMyProfileContributionsCard(myProfileContribState.data);
  }
}

function jumpToQuickContribution(action = "verify") {
  if (typeof closeContribRewardModal === "function") {
    closeContribRewardModal(true);
  }
  if (typeof closeSidebar === "function") closeSidebar();

  if (action === "vote") {
    const openVoteQueue = () => {
      if (typeof resetApprovalsFiltersStateOnly === "function") {
        resetApprovalsFiltersStateOnly();
      }
      if (typeof setApprovalsPendingScope === "function") {
        if (
          currentApprovalTab !== "pending" &&
          typeof switchApprovalTab === "function"
        ) {
          switchApprovalTab("pending", false);
        }
        setApprovalsPendingScope("needs_my_vote");
      }
    };
    switchDashboardView("approvals");
    if (typeof setApprovalsPendingScope === "function") {
      openVoteQueue();
    } else if (typeof ensureFeatureScript === "function") {
      ensureFeatureScript("js/09-approvals-favs.js").then((ok) => {
        if (ok) openVoteQueue();
      });
    }
    showToast("🗳️ Tap Approve on any request to earn +2 pts!", "info");
    return;
  }

  // Default: Verify 1 unverified address (+3 pts)
  const hasUnverified =
    Array.isArray(cachedPostOffices) &&
    cachedPostOffices.some(
      (r) => typeof isUnverifiedRecord === "function" && isUnverifiedRecord(r)
    );

  if (hasUnverified) {
    switchDashboardView("search");
    if (typeof resetSearchUniversalFilters === "function") {
      resetSearchUniversalFilters(false);
    }
    if (typeof toggleSearchFilterChip === "function") {
      toggleSearchFilterChip("unverified");
    }
    showToast("✓ Tap the green ✓ on any address to earn +3 pts!", "info");
  } else {
    switchDashboardView("upload");
    showToast(
      "✨ All addresses are verified! Add a new address to earn +10 pts.",
      "info"
    );
  }
}

function renderSidebarLevelBadge(stats) {
  const badgeEl = document.getElementById("sidebar-level-badge");
  const nudgeEl = document.getElementById("sidebar-contrib-nudge");
  const lv = stats ? getContributorLevelInfo(stats.total_points) : null;
  const isUnranked = Boolean(currentUserId && lv && lv.isUnranked);

  let cachedProf = null;
  try {
    cachedProf = JSON.parse(localStorage.getItem("dakmitra_cached_profile"));
  } catch (_) {}
  const hasPhoto = Boolean(cachedProf?.avatar_url);

  if (currentUserId && cachedProf) {
    applySelfAvatarElements(
      cachedProf.avatar_url || null,
      cachedProf.name || cachedProf.email || "U",
      stats
    );
  }

  if (nudgeEl) {
    nudgeEl.classList.toggle("hidden", !isUnranked);
  }

  if (!badgeEl) return;

  if (!currentUserId || !lv || lv.isUnranked || !hasPhoto) {
    badgeEl.className = "sidebar-level-badge hidden";
    badgeEl.innerHTML = "";
    badgeEl.removeAttribute("title");
    badgeEl.removeAttribute("aria-label");
    return;
  }

  const label = `Level ${lv.level} • ${lv.title} (${lv.points.toLocaleString(
    "en-IN"
  )} pts)`;
  badgeEl.className = ["sidebar-level-badge", lv.tierCls]
    .filter(Boolean)
    .join(" ");
  badgeEl.innerHTML = buildLevelCrestSVG(lv.level, "sb");
  badgeEl.title = label;
  badgeEl.setAttribute("aria-label", label);
}

function getProfileHeroLevelTier(level) {
  const lv = Number(level) || 1;
  if (lv <= 2) return 1;
  if (lv <= 4) return 2;
  if (lv <= 6) return 3;
  if (lv <= 8) return 4;
  if (lv === 9) return 5;
  return 6;
}

function renderProfileHeroLevel(stats) {
  const cardEl = document.getElementById("profile-hero-card");
  const barEl = document.getElementById("profile-hero-banner-bar");
  const rankEl = document.getElementById("profile-hero-rank-pill");
  const ptsEl = document.getElementById("profile-hero-pts-pill");
  const progWrap = document.getElementById("profile-banner-progress");
  const progFill = document.getElementById("profile-banner-progress-fill");
  const watermarkEl = document.getElementById("profile-banner-watermark");
  if (!cardEl) return;

  const lv = stats ? getContributorLevelInfo(stats.total_points) : null;
  if (!currentUserId || !lv || lv.isUnranked) {
    cardEl.removeAttribute("data-level-tier");
    barEl?.classList.add("hidden");
    progWrap?.classList.add("hidden");
    if (rankEl) rankEl.innerHTML = "";
    if (watermarkEl) watermarkEl.innerHTML = "";
    if (progFill) progFill.style.width = "0%";
    return;
  }

  const tier = getProfileHeroLevelTier(lv.level);
  const label = `Level ${lv.level} • ${lv.title} (${lv.points.toLocaleString(
    "en-IN"
  )} pts)`;

  cardEl.setAttribute("data-level-tier", String(tier));

  if (rankEl) {
    rankEl.innerHTML = `<span class="profile-pill-crest" aria-hidden="true">${buildLevelCrestSVG(
      lv.level,
      "hero"
    )}</span><span class="profile-pill-label">${escapeHTML(lv.title)}</span>`;
    rankEl.title = label;
    rankEl.setAttribute("aria-label", label);
  }
  if (ptsEl) ptsEl.textContent = `${lv.points.toLocaleString("en-IN")} pts`;
  barEl?.classList.remove("hidden");

  if (watermarkEl) {
    watermarkEl.innerHTML = tier >= 4 ? buildLevelCrestSVG(lv.level, "wm") : "";
  }

  if (progWrap && progFill) {
    progWrap.classList.remove("hidden");
    progFill.style.width = `${lv.pct}%`;
  }
}

function renderMyProfileContributionsCard(stats, isOffline = false) {
  renderSidebarLevelBadge(stats);
  renderProfileHeroLevel(stats);

  const bodyEl = document.getElementById("profile-contrib-body");
  const subEl = document.getElementById("profile-contrib-sub");
  if (!bodyEl) return;

  const data = stats || {
    total_points: 0,
    adds_count: 0,
    edits_count: 0,
    deletes_count: 0,
    verifies_count: 0,
    votes_count: 0,
    ref_batches_count: 0,
    excel_batches_count: 0,
    dup_reviews_count: 0,
    resolved_feedback_count: 0,
  };

  const lv = getContributorLevelInfo(data.total_points);
  const badges = evaluateContributorBadges(data);
  const unlockedCount = badges.filter((b) => b.tierIndex > 0).length;

  if (subEl) {
    subEl.textContent = `${unlockedCount} / ${badges.length} badges unlocked${
      isOffline ? " • Offline cache" : ""
    }`;
  }

  const breakdownItems = [
    { icon: "➕", label: "Added", val: Number(data.adds_count || 0) },
    { icon: "✏️", label: "Edited", val: Number(data.edits_count || 0) },
    { icon: "✅", label: "Verified", val: Number(data.verifies_count || 0) },
    { icon: "🗳️", label: "Votes", val: Number(data.votes_count || 0) },
    {
      icon: "🧹",
      label: "Cleanups",
      val:
        Number(data.deletes_count || 0) + Number(data.dup_reviews_count || 0),
    },
    { icon: "📎", label: "Proofs", val: Number(data.ref_batches_count || 0) },
    {
      icon: DM_ICONS.excel,
      label: "Excel",
      val: Number(data.excel_batches_count || 0),
    },
    {
      icon: "🐛",
      label: "Fixed",
      val: Number(data.resolved_feedback_count || 0),
    },
  ].filter((m) => m.val > 0);

  const breakdownHtml =
    breakdownItems.length > 0
      ? `<div class="contrib-breakdown-strip">${breakdownItems
          .map(
            (m) =>
              `<span class="contrib-metric-pill">${m.icon} <b>${m.val}</b> ${m.label}</span>`
          )
          .join("")}</div>`
      : `<div class="contrib-how-box" style="margin-top: 0; margin-bottom: 12px;">
           Start earning points by adding villages (+10), fixing details (+8), verifying bulk entries (+3), or voting on approvals (+2).
         </div>`;

  const selectedBadge = myProfileContribState.selectedBadgeKey
    ? badges.find((b) => b.key === myProfileContribState.selectedBadgeKey)
    : null;

  const badgeGridHtml = badges
    .map((b) => {
      const isSelected = selectedBadge && selectedBadge.key === b.key;
      const progText =
        b.tierIndex >= 3 ? `${b.value} ★` : `${b.value}/${b.nextTarget}`;
      return `
        <button
          type="button"
          class="contrib-badge-tile is-${b.tierKey} ${
        isSelected ? "is-selected" : ""
      }"
          onclick="selectProfileContribBadge('${escapeForOnclick(b.key)}')"
          title="${escapeHTML(`${b.name} (${b.tierLabel}) — ${progText}`)}"
          aria-label="${escapeHTML(`${b.name}, ${b.tierLabel}, ${progText}`)}"
        >
          <span class="contrib-badge-circle">
            <span class="contrib-badge-ico" aria-hidden="true">${b.icon}</span>
            ${
              b.tierIndex > 0
                ? `<span class="contrib-badge-stars" aria-hidden="true">${"★".repeat(
                    b.tierIndex
                  )}</span>`
                : ""
            }
          </span>
          <span class="contrib-badge-name">${escapeHTML(b.name)}</span>
        </button>`;
    })
    .join("");

  let detailHtml = "";
  if (selectedBadge) {
    const tierNames = ["Novice", "Expert", "Master"];
    const tiersRow = selectedBadge.thresholds
      .map((t, idx) => {
        const done = selectedBadge.value >= t;
        return `<span class="contrib-badge-tier-chip ${
          done ? "is-done" : ""
        }">${done ? "✓ " : ""}${tierNames[idx]} (${t})</span>`;
      })
      .join("");

    detailHtml = `
      <div class="contrib-badge-detail">
        <div class="contrib-badge-detail-head">
          <strong>${selectedBadge.icon} ${escapeHTML(
      selectedBadge.name
    )} — ${escapeHTML(selectedBadge.tierLabel)}</strong>
          <span style="font-size: 11.5px; font-weight: 800; color: var(--primary);">${
            selectedBadge.value
          } ${escapeHTML(selectedBadge.unit)}</span>
        </div>
        <p>${escapeHTML(selectedBadge.desc)}</p>
        <div class="contrib-badge-tiers-row">${tiersRow}</div>
      </div>`;
  }

  const isUnranked = Boolean(lv.isUnranked);
  const nextLineLeft = isUnranked
    ? `Unlock: Level ${lv.nextLevel} • ${lv.nextTitle}`
    : lv.nextLevel
    ? `Next: Level ${lv.nextLevel} • ${lv.nextTitle}`
    : "Max Level Reached";
  const nextLineRight = isUnranked
    ? "1st contribution to unlock"
    : lv.nextLevel
    ? `${lv.remainingPts.toLocaleString("en-IN")} pts to go`
    : "🏆 Legend";

  const heroCrestHtml = isUnranked
    ? `<button
        type="button"
        class="contrib-level-crest is-tappable is-locked-preview"
        onclick="event.stopPropagation(); openLevelCrestModal(1)"
        title="Make 1 contribution to unlock Level 1 • Dak Runner"
        aria-label="Preview locked Level 1 Dak Runner crest"
      >${buildLevelCrestSVG(
        1,
        "pf"
      )}<span class="contrib-crest-lock-pill" aria-hidden="true">🔒</span></button>`
    : `<button
        type="button"
        class="contrib-level-crest is-tappable"
        onclick="event.stopPropagation(); openLevelCrestModal(${lv.level})"
        title="Tap to view Level ${lv.level} crest in large"
        aria-label="View Level ${lv.level} crest in large"
      >${buildLevelCrestSVG(lv.level, "pf")}</button>`;

  const heroTitleText = isUnranked ? "No Badge Yet" : lv.title;
  const heroSubText = isUnranked
    ? "Contribute once to earn your 1st crest"
    : `Level ${lv.level} of 10`;

  const starterCardHtml = isUnranked
    ? `<div class="contrib-starter-card">
         <div class="contrib-starter-head">
           <strong>🎯 Earn your first badge in 10 seconds</strong>
           <span>Verify an unverified village or vote on a request to unlock <b>Level 1 • Dak Runner</b>.</span>
         </div>
         <div class="contrib-starter-actions">
           <button type="button" class="dm-btn dm-btn-primary-soft dm-btn-sm" onclick="jumpToQuickContribution('verify')">✓ Verify 1 (+3 pts)</button>
           <button type="button" class="dm-btn dm-btn-secondary dm-btn-sm" onclick="jumpToQuickContribution('vote')">🗳️ Vote 1 (+2 pts)</button>
         </div>
         <button type="button" class="contrib-starter-guide-link" onclick="openContribGuideModal('points')">See how points, levels &amp; badges work →</button>
       </div>`
    : "";

  const isOpen = Boolean(myProfileContribState.isExpanded);

  bodyEl.innerHTML = `
      <div
        class="contrib-level-hero is-clickable"
        onclick="toggleProfileContributionsCard()"
        title="Tap to show or hide contribution details"
      >
      <div class="contrib-level-hero-top">
      <div class="contrib-level-identity">
      ${heroCrestHtml}
      <div class="contrib-level-title-wrap">
              <strong>${escapeHTML(heroTitleText)}</strong>
              <span>${escapeHTML(heroSubText)}</span>
            </div>
          </div>
          <div class="contrib-pts-total">
            <strong>${lv.points.toLocaleString("en-IN")}</strong>
            <span>Points</span>
          </div>
        </div>
        <div class="contrib-progress-track">
          <div class="contrib-progress-fill" style="width: ${lv.pct}%"></div>
        </div>
        <div class="contrib-progress-meta">
          <span>${escapeHTML(nextLineLeft)}</span>
          <span>${escapeHTML(nextLineRight)}</span>
        </div>
      </div>
      ${starterCardHtml}
  
      <button
        type="button"
        id="profile-contrib-toggle-btn"
        class="contrib-expand-toggle ${isOpen ? "is-open" : ""}"
        aria-expanded="${isOpen ? "true" : "false"}"
        aria-controls="profile-contrib-details"
        onclick="toggleProfileContributionsCard()"
      >
        <span class="contrib-expand-label">${
          isOpen ? "Hide details" : "Show breakdown & badges"
        }</span>
        <span class="contrib-expand-chevron" aria-hidden="true">▾</span>
      </button>
  
      <div
        id="profile-contrib-details"
        class="contrib-details-collapse ${isOpen ? "is-open" : ""}"
        aria-hidden="${isOpen ? "false" : "true"}"
      >
        <div class="contrib-details-inner">
          <div class="contrib-details-content">
            ${breakdownHtml}
  
            <div class="contrib-badges-head">
              <span class="appr-filter-label">Badges (Tap for details)</span>
              <span style="font-size: 11.5px; font-weight: 700; color: var(--text-light);">${unlockedCount} / ${
    badges.length
  }</span>
            </div>
            <div class="contrib-badges-grid">${badgeGridHtml}</div>
            ${detailHtml}
          </div>
        </div>
      </div>
    `;
}

async function loadMyProfileContributions(force = false, cacheOnly = false) {
  if (!currentUserId) return;
  const bodyEl = document.getElementById("profile-contrib-body");

  // 1. Instant paint from memory or localStorage
  if (
    myProfileContribState.userId !== currentUserId ||
    !myProfileContribState.data
  ) {
    try {
      const saved = JSON.parse(localStorage.getItem(getMyContribStorageKey()));
      if (saved && saved.data) {
        myProfileContribState.userId = currentUserId;
        myProfileContribState.data = saved.data;
        myProfileContribState.ts = Number(saved.ts || 0);
      }
    } catch (_) {}
  }

  if (myProfileContribState.data) {
    renderMyProfileContributionsCard(
      myProfileContribState.data,
      !navigator.onLine
    );
  }

  if (cacheOnly || !navigator.onLine) {
    if (!myProfileContribState.data && !navigator.onLine) {
      renderMyProfileContributionsCard(null, true);
    }
    return;
  }

  const isFresh =
    !force &&
    myProfileContribState.data &&
    Date.now() - myProfileContribState.ts < CONTRIB_CACHE_TTL_MS;
  if (isFresh) return;

  try {
    await ensureSupabaseReady();
    if (!supabaseClient) return;
    const { data, error } = await supabaseClient.rpc("get_user_contributions", {
      p_target_user_id: currentUserId,
      p_period: "all_time",
    });
    if (error) throw error;

    const row = Array.isArray(data) ? data[0] : data;
    if (row) {
      myProfileContribState.userId = currentUserId;
      myProfileContribState.data = row;
      myProfileContribState.ts = Date.now();
      try {
        localStorage.setItem(
          getMyContribStorageKey(),
          JSON.stringify({ ts: myProfileContribState.ts, data: row })
        );
      } catch (_) {}
      renderMyProfileContributionsCard(row, false);
      if (
        document
          .getElementById("contrib-guide-modal-overlay")
          ?.classList.contains("show")
      ) {
        renderContribGuideBody();
      }
      if (typeof handleServerContributionsLoaded === "function") {
        handleServerContributionsLoaded(row);
      }
    }
  } catch (err) {
    console.warn("Could not load user contributions:", err?.message || err);
    if (!myProfileContribState.data && bodyEl) {
      bodyEl.innerHTML = `<div class="list-empty" style="margin: 0; padding: 18px 12px; font-size: 13px;">Could not load contributions right now.</div>`;
    }
  }
}

// --- EMPLOYEES VIEW: COLLEAGUES | TOP CONTRIBUTORS TAB & LEADERBOARD ---
function syncContributorsFilterUI() {
  document
    .getElementById("contrib-period-all")
    ?.classList.toggle("active", contribPeriod === "all_time");
  document
    .getElementById("contrib-period-month")
    ?.classList.toggle("active", contribPeriod === "month");
  document
    .getElementById("contrib-exclude-admins-chip")
    ?.classList.toggle("active", Boolean(contribExcludeAdmins));
}

function switchMembersTab(tab) {
  const next = tab === "contributors" ? "contributors" : "colleagues";
  const isContrib = next === "contributors";
  const tabChanged = membersActiveTab !== next;
  membersActiveTab = next;

  const tabsEl = document.getElementById("members-segmented-tabs");
  tabsEl?.classList.toggle("is-signup", isContrib);

  const colBtn = document.getElementById("tab-members-colleagues");
  const conBtn = document.getElementById("tab-members-contributors");
  colBtn?.classList.toggle("active", !isContrib);
  colBtn?.setAttribute("aria-selected", !isContrib ? "true" : "false");
  conBtn?.classList.toggle("active", isContrib);
  conBtn?.setAttribute("aria-selected", isContrib ? "true" : "false");

  document
    .getElementById("members-search-wrap")
    ?.classList.toggle("hidden", isContrib);
  document
    .getElementById("members-colleagues-filter-bar")
    ?.classList.toggle("hidden", isContrib);
  document
    .getElementById("members-contributors-filter-bar")
    ?.classList.toggle("hidden", !isContrib);
  document
    .getElementById("members-content")
    ?.classList.toggle("hidden", isContrib);
  document
    .getElementById("contributors-content")
    ?.classList.toggle("hidden", !isContrib);

  if (tabChanged) {
    const area = document.getElementById("members-display-area");
    if (area) area.scrollTop = 0;
    if (typeof membersHeroController !== "undefined") {
      membersHeroController.setCollapsed(false, true);
    }
    if (navigator.vibrate) navigator.vibrate(14);
  }

  if (isContrib) {
    syncContributorsFilterUI();
    loadContributorsLeaderboard(false);
  }
}

function openContributorsLeaderboard() {
  if (typeof switchDashboardView === "function") {
    switchDashboardView("members");
  }
  switchMembersTab("contributors");
}

function setContributorsPeriod(period) {
  const next = period === "month" ? "month" : "all_time";
  if (contribPeriod === next) return;
  contribPeriod = next;
  syncContributorsFilterUI();
  if (navigator.vibrate) navigator.vibrate(14);
  loadContributorsLeaderboard(false);
}

function toggleContributorsExcludeAdmins() {
  contribExcludeAdmins = !contribExcludeAdmins;
  syncContributorsFilterUI();
  if (navigator.vibrate) navigator.vibrate(14);
  loadContributorsLeaderboard(false);
}

function scrollToMyContribRow() {
  const el = document.getElementById("contrib-lb-row-me");
  if (!el) return;
  el.scrollIntoView({ behavior: "smooth", block: "center" });
  el.classList.remove("record-updated-flash");
  void el.offsetWidth;
  el.classList.add("record-updated-flash");
  setTimeout(() => el.classList.remove("record-updated-flash"), 1200);
}

function buildContribPodiumCardHTML(row, rankNum) {
  const isMe = currentUserId && String(row.user_id) === String(currentUserId);
  const name = row.name || "DakMitra User";
  const shortName = name.trim().split(/\s+/).slice(0, 2).join(" ");
  const pts = Number(row.total_points || 0);
  const allTimeStats =
    contribPeriod === "month" ? getMemberContribStats(row.user_id) : null;
  const avatarPts = allTimeStats ? Number(allTimeStats.total_points || 0) : pts;
  const lv = getContributorLevelInfo(pts);
  const avatar = getUserAvatarInfo({
    userId: row.user_id,
    name,
    avatarUrl: row.avatar_url,
    points: avatarPts,
    lazy: false,
    idSuffix: "pod",
  });

  return `
    <div
      ${isMe ? 'id="contrib-lb-row-me"' : ""}
      class="contrib-podium-card is-rank-${rankNum} ${isMe ? "is-me" : ""}"
      onclick="openUserProfileModal('${escapeForOnclick(
        row.user_id
      )}', '${escapeForOnclick(name)}')"
      title="Rank #${rankNum}: ${escapeHTML(name)} — Tap to view profile"
    >
      <div class="contrib-podium-avatar${
        avatar.isCrest ? " is-crest-avatar" : ""
      }" aria-hidden="true">
        ${avatar.html}
        <span class="contrib-podium-num">${rankNum}</span>
      </div>
      <div class="contrib-podium-name">${escapeHTML(shortName)}</div>
      <div class="contrib-podium-pts">${pts.toLocaleString("en-IN")} pts</div>
      <div class="contrib-podium-lvl">${
        isMe ? `You • Lv ${lv.level}` : `Level ${lv.level}`
      }</div>
    </div>`;
}

function buildContribRowHTML(row, rankNum) {
  const isMe = currentUserId && String(row.user_id) === String(currentUserId);
  const name = row.name || "DakMitra User";
  const desig = row.designation || "Employee";
  const officeName = row.branch_office_name || row.office_name || "";
  const subline = officeName ? `${desig} • ${officeName}` : desig;
  const pts = Number(row.total_points || 0);
  const allTimeStats =
    contribPeriod === "month" ? getMemberContribStats(row.user_id) : null;
  const avatarPts = allTimeStats ? Number(allTimeStats.total_points || 0) : pts;
  const avatar = getUserAvatarInfo({
    userId: row.user_id,
    name,
    avatarUrl: row.avatar_url,
    points: avatarPts,
    lazy: true,
    idSuffix: "list",
  });

  const rankCls =
    rankNum === 1
      ? "is-gold"
      : rankNum === 2
      ? "is-silver"
      : rankNum === 3
      ? "is-bronze"
      : "";

  const roleBadge = row.is_admin
    ? getAdminBadgeHTML()
    : row.is_office_admin
    ? getOfficeAdminBadgeHTML()
    : "";

  const chips = [];
  if (Number(row.adds_count) > 0) {
    chips.push(`<span class="contrib-lb-chip">➕ ${row.adds_count}</span>`);
  }
  if (Number(row.edits_count) > 0) {
    chips.push(`<span class="contrib-lb-chip">✏️ ${row.edits_count}</span>`);
  }
  if (Number(row.verifies_count) > 0) {
    chips.push(`<span class="contrib-lb-chip">✅ ${row.verifies_count}</span>`);
  }
  if (Number(row.votes_count) > 0) {
    chips.push(`<span class="contrib-lb-chip">🗳️ ${row.votes_count}</span>`);
  }
  const cleanups =
    Number(row.deletes_count || 0) + Number(row.dup_reviews_count || 0);
  if (cleanups > 0) {
    chips.push(`<span class="contrib-lb-chip">🧹 ${cleanups}</span>`);
  }
  if (Number(row.ref_batches_count) > 0) {
    chips.push(
      `<span class="contrib-lb-chip">📎 ${Number(row.ref_batches_count)}</span>`
    );
  }
  if (Number(row.excel_batches_count) > 0) {
    chips.push(
      `<span class="contrib-lb-chip">${DM_ICONS.excel} ${Number(
        row.excel_batches_count
      )}</span>`
    );
  }
  if (Number(row.resolved_feedback_count) > 0) {
    chips.push(
      `<span class="contrib-lb-chip">🐛 ${Number(
        row.resolved_feedback_count
      )}</span>`
    );
  }

  return `
    <div
      ${isMe ? 'id="contrib-lb-row-me"' : ""}
      class="contrib-lb-row ${isMe ? "is-me" : ""}"
      onclick="openUserProfileModal('${escapeForOnclick(
        row.user_id
      )}', '${escapeForOnclick(name)}')"
      title="Tap to view ${escapeHTML(name)}'s profile & badges"
    >
    <span class="contrib-lb-rank ${rankCls}">#${rankNum}</span>
    <span class="contrib-lb-avatar${
      avatar.isCrest ? " is-crest-avatar" : ""
    }" aria-hidden="true">${avatar.html}</span>
      <div class="contrib-lb-info">
        <div class="contrib-lb-name-row">
          <span class="contrib-lb-name">${escapeHTML(name)}</span>
          ${isMe ? `<span class="member-you-badge">You</span>` : ""}
          ${roleBadge}
        </div>
        <div class="contrib-lb-sub">${escapeHTML(subline)}</div>
        ${
          chips.length > 0
            ? `<div class="contrib-lb-chips">${chips
                .slice(0, 4)
                .join("")}</div>`
            : ""
        }
      </div>
      <div class="contrib-lb-score">
        <span class="contrib-lb-pts">${pts.toLocaleString("en-IN")} pts</span>
        ${renderContributorLevelPillHTML(pts, false)}
      </div>
    </div>`;
}

function renderContributorsLeaderboardRows(rows, isOffline = false) {
  const container = document.getElementById("contributors-content");
  if (!container) return;

  const list = Array.isArray(rows) ? rows : [];
  const howBoxHtml = `
    <div
      class="contrib-guide-cta"
      role="button"
      tabindex="0"
      onclick="openContribGuideModal('points')"
      onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();openContribGuideModal('points');}"
    >
      <div class="contrib-guide-cta-top">
        <div class="contrib-guide-cta-icon" aria-hidden="true">🏆</div>
        <div class="contrib-guide-cta-text">
          <strong>Points, Badges &amp; Levels Guide</strong>
          <span>See how every contribution earns points &amp; upgrades your crest</span>
        </div>
        <span class="contrib-guide-cta-arrow" aria-hidden="true">›</span>
      </div>
      <div class="contrib-guide-cta-pills">
        <button type="button" class="contrib-guide-pill" onclick="event.stopPropagation(); openContribGuideModal('points')">⭐ Points</button>
        <button type="button" class="contrib-guide-pill" onclick="event.stopPropagation(); openContribGuideModal('badges')">🏅 7 Badges</button>
        <button type="button" class="contrib-guide-pill" onclick="event.stopPropagation(); openContribGuideModal('levels')">🛡️ 10 Levels</button>
      </div>
    </div>`;

  if (list.length === 0) {
    const isMonth = contribPeriod === "month";
    container.innerHTML = `
      <div class="list-empty" style="margin: 0; padding: 26px 16px; gap: 10px;">
        <span>${
          isOffline
            ? "📴 Offline — connect to the internet to load Top Contributors."
            : isMonth
            ? "No contributions recorded yet this month — be #1!"
            : "No contributions recorded yet."
        }</span>
        ${
          isMonth && !isOffline
            ? `<button type="button" class="dm-btn dm-btn-secondary dm-btn-sm" onclick="setContributorsPeriod('all_time')">View All Time</button>`
            : ""
        }
      </div>
      ${howBoxHtml}`;
    return;
  }

  const total = list.length;
  const myIdx = currentUserId
    ? list.findIndex((r) => String(r.user_id) === String(currentUserId))
    : -1;

  let myRankHtml = "";
  if (myIdx !== -1) {
    const rank = myIdx + 1;
    const myRow = list[myIdx];
    const myPts = Number(myRow.total_points || 0);
    const myLv = getContributorLevelInfo(myPts);
    const showJump = total > 3;
    myRankHtml = `
      <div class="contrib-my-rank ${showJump ? "is-clickable" : ""}" ${
      showJump ? 'onclick="scrollToMyContribRow()"' : ""
    }>
        <div class="contrib-my-rank-left">
          <span class="contrib-my-rank-badge">#${rank} / ${total}</span>
          <div class="contrib-my-rank-text">
          Your Rank ${isOffline ? "(Offline cache)" : ""}
          <span>${myPts.toLocaleString("en-IN")} pts • Level ${
      myLv.level
    } • ${escapeHTML(myLv.title)}</span>
          </div>
        </div>
        ${showJump ? `<span class="contrib-my-rank-cta">Jump ↓</span>` : ""}
      </div>`;
  } else if (contribExcludeAdmins && isCurrentUserAdmin) {
    myRankHtml = `
      <div class="contrib-my-rank">
        <div class="contrib-my-rank-text">
          Showing non-admin staff only
          <span>Tap "Exclude Admins" above to include Admins on the board</span>
        </div>
      </div>`;
  }

  const usePodium = list.length >= 3;
  const podiumHtml = usePodium
    ? `<div class="contrib-podium">${[0, 1, 2]
        .map((idx) => buildContribPodiumCardHTML(list[idx], idx + 1))
        .join("")}</div>`
    : "";

  const listRows = usePodium ? list.slice(3) : list;
  const startRank = usePodium ? 4 : 1;
  const rowsHtml = listRows
    .map((row, idx) => buildContribRowHTML(row, startRank + idx))
    .join("");

  container.innerHTML = `
    ${myRankHtml}
    ${podiumHtml}
    ${rowsHtml ? `<div class="contrib-lb-list">${rowsHtml}</div>` : ""}
    ${howBoxHtml}
  `;
}

async function loadContributorsLeaderboard(forceRefresh = false) {
  const container = document.getElementById("contributors-content");
  const refreshBtn = document.getElementById("contrib-lb-refresh-btn");
  if (!container) return;

  const cacheKey = `${contribPeriod}|${contribExcludeAdmins ? 1 : 0}`;
  let cached = contribLeaderboardCache.get(cacheKey);

  if (!cached && cacheKey === "all_time|0") {
    try {
      const saved = JSON.parse(localStorage.getItem(CONTRIB_LB_CACHE_KEY));
      if (saved && Array.isArray(saved.rows)) {
        cached = saved;
        contribLeaderboardCache.set(cacheKey, cached);
      }
    } catch (_) {}
  }

  if (cached && Array.isArray(cached.rows)) {
    renderContributorsLeaderboardRows(cached.rows, !navigator.onLine);
  } else if (navigator.onLine) {
    container.innerHTML = `
      <div class="skeleton-card"><div class="skeleton-line medium"></div><div class="skeleton-line short"></div></div>
      <div class="skeleton-card"><div class="skeleton-line medium"></div><div class="skeleton-line short"></div></div>`;
  }

  if (!navigator.onLine) {
    if (!cached) renderContributorsLeaderboardRows([], true);
    return;
  }

  const isFresh =
    !forceRefresh &&
    cached &&
    Date.now() - Number(cached.ts || 0) < CONTRIB_CACHE_TTL_MS;
  if (isFresh) return;

  if (refreshBtn) {
    refreshBtn.classList.add("is-spinning");
    refreshBtn.disabled = true;
  }

  try {
    await ensureSupabaseReady();
    if (!supabaseClient) return;

    const { data, error } = await supabaseClient.rpc(
      "get_contributors_leaderboard",
      {
        p_period: contribPeriod,
        p_exclude_admins: Boolean(contribExcludeAdmins),
        p_limit: 100,
      }
    );
    if (error) throw error;

    const rows = Array.isArray(data) ? data : [];
    const entry = { ts: Date.now(), rows };
    contribLeaderboardCache.set(cacheKey, entry);

    if (cacheKey === "all_time|0") {
      syncMemberContribStatsMap(rows, entry.ts);
      try {
        localStorage.setItem(CONTRIB_LB_CACHE_KEY, JSON.stringify(entry));
      } catch (_) {}
    }

    // Only paint if user didn't switch filter while request was in-flight
    if (`${contribPeriod}|${contribExcludeAdmins ? 1 : 0}` === cacheKey) {
      renderContributorsLeaderboardRows(rows, false);
    }
  } catch (err) {
    console.warn("Contributors leaderboard failed:", err?.message || err);
    if (!cached) {
      container.innerHTML = `<div class="list-empty" style="margin: 0; padding: 24px 14px; font-size: 13px;">Could not load Top Contributors right now.</div>`;
    }
  } finally {
    if (refreshBtn) {
      refreshBtn.classList.remove("is-spinning");
      refreshBtn.disabled = false;
    }
  }
}

// --- CONTRIBUTION POINTS, BADGES & LEVELS GUIDE MODAL ---
const CONTRIB_POINT_RULES_CORE = [
  {
    icon: "➕",
    title: "Add New Address",
    desc: "Submit a new village, locality, or BO once approved",
    pts: "+10",
  },
  {
    icon: "✏️",
    title: "Edit & Fix Record",
    desc: "Correct spelling, office, or PIN (max 1 per record/day)",
    pts: "+8",
  },
  {
    icon: "🗑️",
    title: "Remove Outdated Entry",
    desc: "Approved deletion of wrong or obsolete addresses",
    pts: "+5",
  },
  {
    icon: "✅",
    title: "Verify Unverified Address",
    desc: "Confirm unverified bulk entries via 1-tap or Bulk Verify",
    pts: "+3",
  },
  {
    icon: "🗳️",
    title: "Vote on Approvals",
    desc: "Review & vote on colleagues' pending change requests",
    pts: "+2",
  },
];

const CONTRIB_POINT_RULES_BONUS = [
  {
    icon: DM_ICONS.excel,
    title: "Excel Bulk Upload Batch",
    desc: "Flat bonus per approved Admin Excel batch (fair to all staff)",
    pts: "+25",
  },
  {
    icon: "🐛",
    title: "Resolved Bug / Feature",
    desc: "Report a bug that gets fixed or suggest a shipped feature",
    pts: "+20",
  },
  {
    icon: "📎",
    title: "Attach Reference Proof File",
    desc: "Attach PDF, Excel, or image proof to an approved batch",
    pts: "+15",
  },
  {
    icon: "👯",
    title: "Cross-Office Duplicate Audit",
    desc: "Admin review confirming homonyms or clearing duplicates",
    pts: "+5",
  },
];

let contribGuideActiveTab = "points";

function getContribLevelCrestMeta(level) {
  const lv = Number(level) || 1;
  if (lv <= 2) return "Indigo Coin";
  if (lv <= 4) return "Emerald Shield";
  if (lv <= 6) return "Ocean Hexagon";
  if (lv <= 8) return "Gold Starburst";
  if (lv === 9) return "Violet Seal";
  return "Royal Crest";
}

function getCachedMyContribSnapshot() {
  if (myProfileContribState.data) return myProfileContribState.data;
  try {
    const saved = JSON.parse(localStorage.getItem(getMyContribStorageKey()));
    if (saved && saved.data) return saved.data;
  } catch (_) {}
  return null;
}

function openContribGuideModal(tab = "points") {
  window.ensureModalMounted?.("contrib-guide-modal-overlay");
  switchContribGuideTab(tab, true);
  document.getElementById("contrib-guide-modal-overlay")?.classList.add("show");
  if (navigator.vibrate) navigator.vibrate(14);
  if (typeof loadMyProfileContributions === "function") {
    loadMyProfileContributions(false, false);
  }
}

function closeContribGuideModal() {
  document
    .getElementById("contrib-guide-modal-overlay")
    ?.classList.remove("show");
}

function switchContribGuideTab(tab, silent = false) {
  const next = ["points", "badges", "levels"].includes(tab) ? tab : "points";
  contribGuideActiveTab = next;

  const tabsEl = document.getElementById("contrib-guide-tabs");
  if (tabsEl) {
    tabsEl.classList.toggle("is-tab-1", next === "badges");
    tabsEl.classList.toggle("is-tab-2", next === "levels");
  }

  ["points", "badges", "levels"].forEach((key) => {
    const btn = document.getElementById(`cguide-tab-${key}`);
    if (btn) {
      const isAct = key === next;
      btn.classList.toggle("active", isAct);
      btn.setAttribute("aria-selected", isAct ? "true" : "false");
    }
  });

  if (!silent && navigator.vibrate) navigator.vibrate(14);
  renderContribGuideBody();

  const bodyEl = document.getElementById("contrib-guide-body");
  if (bodyEl) bodyEl.scrollTop = 0;
}

function renderContribGuidePointsTabHTML() {
  const renderRows = (rules) =>
    rules
      .map(
        (r) => `
      <div class="cguide-point-row">
        <span class="cguide-point-ico" aria-hidden="true">${r.icon}</span>
        <div class="cguide-point-info">
          <strong>${escapeHTML(r.title)}</strong>
          <span>${escapeHTML(r.desc)}</span>
        </div>
        <span class="cguide-point-pill">${escapeHTML(r.pts)} pts</span>
      </div>`
      )
      .join("");

  return `
    <div class="cguide-intro-box">
      Every approved action that improves DakMitra's postal accuracy earns points toward your <b>Level Crest</b>, <b>Specialist Badges</b>, and the <b>Contributors Board</b>.
    </div>

    <div class="cguide-section-label">Core Postal Actions</div>
    <div class="cguide-card-list">${renderRows(CONTRIB_POINT_RULES_CORE)}</div>

    <div class="cguide-section-label">Bonus &amp; Quality Contributions</div>
    <div class="cguide-card-list">${renderRows(CONTRIB_POINT_RULES_BONUS)}</div>

    <div class="cguide-rules-box">
      <strong>⚖️ Fair Play &amp; Accuracy Rules</strong>
      <ul>
        <li>Only <b>approved &amp; active</b> changes count — undone or reverted changes are deducted automatically.</li>
        <li><b>Edits</b> count once per address per day so repeated tweaks can't inflate scores.</li>
        <li><b>Verifications</b> count once per verified address — toggling verify/unverify won't farm points.</li>
        <li><b>Self-votes</b> and Admin direct self-approvals do not earn vote points.</li>
        <li><b>This Month</b> resets on the 1st of every month; your <b>Level &amp; Badges</b> track All-Time progress.</li>
      </ul>
    </div>`;
}

function renderContribGuideBadgesTabHTML(myStats) {
  const evaluated = evaluateContributorBadges(myStats || {});
  const tierNames = ["Novice ★", "Expert ★★", "Master ★★★"];

  const rowsHtml = evaluated
    .map((b) => {
      const tiersHtml = b.thresholds
        .map((target, idx) => {
          const done = Boolean(myStats) && b.value >= target;
          return `<span class="contrib-badge-tier-chip ${
            done ? "is-done" : ""
          }">${done ? "✓ " : ""}${tierNames[idx]} • ${target}</span>`;
        })
        .join("");

      const statusBadge = myStats
        ? `<span class="cguide-badge-val">${b.value} ${escapeHTML(
            b.unit
          )}</span>`
        : "";

      return `
        <div class="cguide-badge-row">
          <div class="contrib-badge-tile is-${b.tierKey} is-static">
            <span class="contrib-badge-circle">
              <span class="contrib-badge-ico" aria-hidden="true">${
                b.icon
              }</span>
              ${
                b.tierIndex > 0
                  ? `<span class="contrib-badge-stars" aria-hidden="true">${"★".repeat(
                      b.tierIndex
                    )}</span>`
                  : ""
              }
            </span>
          </div>
          <div class="cguide-badge-info">
            <div class="cguide-badge-head">
              <strong>${escapeHTML(b.name)}</strong>
              ${statusBadge}
            </div>
            <p>${escapeHTML(b.desc)}</p>
            <div class="contrib-badge-tiers-row">${tiersHtml}</div>
          </div>
        </div>`;
    })
    .join("");

  return `
    <div class="cguide-intro-box">
      Unlock <b>7 Specialist Badges</b> across 3 tiers — <b>Novice (★ Bronze)</b>, <b>Expert (★★ Silver)</b>, and <b>Master (★★★ Gold)</b>. Earned badges appear on your Profile and public colleague card.
    </div>
    <div class="cguide-badge-list">${rowsHtml}</div>`;
}

function renderContribGuideLevelsTabHTML(myStats) {
  const myLv = myStats ? getContributorLevelInfo(myStats.total_points) : null;

  const rowsHtml = CONTRIB_LEVELS.map((item) => {
    const isCurrent = Boolean(myLv && myLv.level === item.level);
    const isReached = Boolean(myLv && myLv.level > item.level);
    const crestShape = getContribLevelCrestMeta(item.level);
    const ptsText =
      item.minPts === 1
        ? "1+ pt"
        : `${item.minPts.toLocaleString("en-IN")} pts`;

    return `
        <div
          class="cguide-level-row is-clickable ${
            isCurrent ? "is-current" : ""
          } ${isReached ? "is-reached" : ""}"
          role="button"
          tabindex="0"
          onclick="openLevelCrestModal(${item.level})"
          onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();openLevelCrestModal(${
            item.level
          });}"
          title="Tap to inspect Level ${item.level} crest"
        >
          <div class="cguide-level-crest" aria-hidden="true">${buildLevelCrestSVG(
            item.level,
            "cg"
          )}</div>
          <div class="cguide-level-info">
            <div class="cguide-level-title-row">
              <strong>Level ${item.level} • ${escapeHTML(item.title)}</strong>
              ${
                isCurrent
                  ? `<span class="member-you-badge">Current</span>`
                  : isReached
                  ? `<span class="cguide-reached-check" aria-label="Reached">✓</span>`
                  : ""
              }
            </div>
            <span>${escapeHTML(crestShape)}</span>
          </div>
          <span class="cguide-level-pts">${escapeHTML(ptsText)}</span>
        </div>`;
  }).join("");

  return `
      <div class="cguide-intro-box">
        Your <b>Level Crest</b> evolves in shape and color from <b>Level 1 to Level 10</b>. Tap any level below to inspect its crest up close.
      </div>
      <div class="cguide-level-list">${rowsHtml}</div>`;
}

function renderContribGuideBody() {
  const bodyEl = document.getElementById("contrib-guide-body");
  if (!bodyEl) return;

  const myStats = getCachedMyContribSnapshot();
  if (contribGuideActiveTab === "badges") {
    bodyEl.innerHTML = renderContribGuideBadgesTabHTML(myStats);
  } else if (contribGuideActiveTab === "levels") {
    bodyEl.innerHTML = renderContribGuideLevelsTabHTML(myStats);
  } else {
    bodyEl.innerHTML = renderContribGuidePointsTabHTML();
  }
}

// --- LEVEL CREST SHOWCASE MODAL (LARGE PREVIEW + SWIPE) ---
const levelCrestModalState = {
  level: 1,
  ownerName: "",
  ownerPoints: null,
  swipeBound: false,
  keyBound: false,
};

function bindLevelCrestShowcaseControls() {
  const stage = document.getElementById("level-crest-stage");
  if (stage && !levelCrestModalState.swipeBound) {
    levelCrestModalState.swipeBound = true;
    let startX = 0;
    let startY = 0;
    let tracking = false;

    stage.addEventListener(
      "touchstart",
      (e) => {
        if (e.touches.length !== 1) return;
        startX = e.touches[0].clientX;
        startY = e.touches[0].clientY;
        tracking = true;
      },
      { passive: true }
    );

    stage.addEventListener(
      "touchend",
      (e) => {
        if (!tracking || !e.changedTouches.length) return;
        tracking = false;
        const dx = e.changedTouches[0].clientX - startX;
        const dy = e.changedTouches[0].clientY - startY;
        if (Math.abs(dx) >= 42 && Math.abs(dx) > Math.abs(dy) * 1.25) {
          stepLevelCrestModal(dx < 0 ? 1 : -1);
        }
      },
      { passive: true }
    );

    stage.addEventListener(
      "touchcancel",
      () => {
        tracking = false;
      },
      { passive: true }
    );
  }

  if (!levelCrestModalState.keyBound) {
    levelCrestModalState.keyBound = true;
    document.addEventListener("keydown", (e) => {
      if (
        !document
          .getElementById("level-crest-modal-overlay")
          ?.classList.contains("show")
      ) {
        return;
      }
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        stepLevelCrestModal(-1);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        stepLevelCrestModal(1);
      }
    });
  }
}

function openLevelCrestModal(level = 1, options = null) {
  window.ensureModalMounted?.("level-crest-modal-overlay");
  bindLevelCrestShowcaseControls();

  levelCrestModalState.level = Math.min(10, Math.max(1, Number(level) || 1));
  levelCrestModalState.ownerName = String(options?.ownerName || "").trim();
  levelCrestModalState.ownerPoints =
    typeof options?.points === "number" && Number.isFinite(options.points)
      ? options.points
      : null;

  renderLevelCrestModalBody("none");
  document.getElementById("level-crest-modal-overlay")?.classList.add("show");
  if (navigator.vibrate) navigator.vibrate(14);
}

function closeLevelCrestModal() {
  document
    .getElementById("level-crest-modal-overlay")
    ?.classList.remove("show");
}

function stepLevelCrestModal(delta) {
  const next = Math.min(10, Math.max(1, levelCrestModalState.level + delta));
  if (next === levelCrestModalState.level) return;
  levelCrestModalState.level = next;
  if (navigator.vibrate) navigator.vibrate(12);
  renderLevelCrestModalBody(delta > 0 ? "next" : "prev");
}

function jumpToLevelCrest(targetLevel) {
  const next = Math.min(10, Math.max(1, Number(targetLevel) || 1));
  if (next === levelCrestModalState.level) return;
  const dir = next > levelCrestModalState.level ? "next" : "prev";
  levelCrestModalState.level = next;
  if (navigator.vibrate) navigator.vibrate(12);
  renderLevelCrestModalBody(dir);
}

function renderLevelCrestModalBody(animDir = "none") {
  const lv = levelCrestModalState.level;
  const item = CONTRIB_LEVELS[lv - 1] || CONTRIB_LEVELS[0];
  const nextItem = CONTRIB_LEVELS[lv] || null;
  const tier = getProfileHeroLevelTier(lv);
  const shape = getContribLevelCrestMeta(lv);

  const cardEl = document.getElementById("level-crest-card");
  const counterEl = document.getElementById("level-crest-counter");
  const svgWrap = document.getElementById("level-crest-svg-wrap");
  const titleEl = document.getElementById("level-crest-title");
  const shapeEl = document.getElementById("level-crest-shape");
  const statusEl = document.getElementById("level-crest-status");
  const ptsEl = document.getElementById("level-crest-pts");
  const dotsEl = document.getElementById("level-crest-dots");
  const prevBtn = document.getElementById("level-crest-prev-btn");
  const nextBtn = document.getElementById("level-crest-next-btn");

  if (cardEl) cardEl.setAttribute("data-level-tier", String(tier));
  if (counterEl) counterEl.textContent = `Level ${lv} of 10`;
  if (titleEl) titleEl.textContent = `Level ${lv} • ${item.title}`;
  if (shapeEl) shapeEl.textContent = shape;

  if (svgWrap) {
    svgWrap.innerHTML = buildLevelCrestSVG(lv, "sc");
    svgWrap.classList.remove("is-slide-next", "is-slide-prev");
    if (animDir === "next" || animDir === "prev") {
      void svgWrap.offsetWidth;
      svgWrap.classList.add(
        animDir === "next" ? "is-slide-next" : "is-slide-prev"
      );
    }
    [lv - 1, lv + 1].forEach((adj) => {
      if (adj >= 1 && adj <= 10) {
        const pre = new Image();
        pre.src = getLevelCrestImagePath(adj);
      }
    });
  }

  const refPts =
    levelCrestModalState.ownerPoints !== null
      ? levelCrestModalState.ownerPoints
      : getCachedMyContribSnapshot()?.total_points ?? null;
  const ownerShort = levelCrestModalState.ownerName
    ? levelCrestModalState.ownerName.split(/\s+/)[0]
    : "";

  if (statusEl) {
    let statusText = "Milestone Crest";
    let statusCls = "";
    if (refPts !== null) {
      const refLv = getContributorLevelInfo(refPts);
      if (refLv.level === lv) {
        statusText = ownerShort
          ? `${ownerShort}'s Current Level`
          : "★ Current Level";
        statusCls = "is-current";
      } else if (refLv.level > lv) {
        statusText = ownerShort ? `✓ Unlocked by ${ownerShort}` : "✓ Unlocked";
        statusCls = "is-unlocked";
      } else {
        const gap = Math.max(0, item.minPts - Number(refPts));
        statusText =
          Number(refPts) === 0 && item.level === 1
            ? "🔒 1st contribution to unlock"
            : `🔒 ${gap.toLocaleString("en-IN")} ${
                gap === 1 ? "pt" : "pts"
              } to unlock`;
        statusCls = "is-locked";
      }
    }
    statusEl.className = ["crest-showcase-status", statusCls]
      .filter(Boolean)
      .join(" ");
    statusEl.textContent = statusText;
  }

  if (ptsEl) {
    ptsEl.textContent = nextItem
      ? `${item.minPts.toLocaleString("en-IN")} – ${(
          nextItem.minPts - 1
        ).toLocaleString("en-IN")} pts`
      : `${item.minPts.toLocaleString("en-IN")}+ pts`;
  }

  if (dotsEl) {
    dotsEl.innerHTML = CONTRIB_LEVELS.map((l) => {
      const active = l.level === lv;
      return `<button
        type="button"
        class="crest-showcase-dot ${active ? "active" : ""}"
        onclick="jumpToLevelCrest(${l.level})"
        aria-label="View Level ${l.level}"
        aria-selected="${active ? "true" : "false"}"
      ></button>`;
    }).join("");
  }

  if (prevBtn) prevBtn.disabled = lv <= 1;
  if (nextBtn) nextBtn.disabled = lv >= 10;
}

// --- BADGE UNLOCK CELEBRATION & ONE-TIME 0-PT WELCOME SHEET ---
const CONTRIB_MILESTONE_SEEN_PREFIX = "dakmitra_contrib_seen_";
const CONTRIB_WELCOME_SEEN_PREFIX = "dakmitra_contrib_welcome_";

let contribRewardQueue = [];
let contribActiveReward = null;
let contribMilestoneCheckTimer = null;
let contribRewardRetryTimer = null;
let contribWelcomeDelayTimer = null;
let contribWelcomeScheduledForUser = null;

function getContribSeenKey(uid = currentUserId) {
  return `${CONTRIB_MILESTONE_SEEN_PREFIX}${uid || "guest"}`;
}

function getContribWelcomeKey(uid = currentUserId) {
  return `${CONTRIB_WELCOME_SEEN_PREFIX}${uid || "guest"}`;
}

function resetContribRewardRuntime() {
  contribRewardQueue = [];
  contribActiveReward = null;
  contribWelcomeScheduledForUser = null;
  clearTimeout(contribMilestoneCheckTimer);
  clearTimeout(contribRewardRetryTimer);
  clearTimeout(contribWelcomeDelayTimer);
  contribMilestoneCheckTimer = null;
  contribRewardRetryTimer = null;
  contribWelcomeDelayTimer = null;
  document
    .getElementById("contrib-reward-modal-overlay")
    ?.classList.remove("show");
}

function buildContribMilestoneSnapshot(stats) {
  const lv = getContributorLevelInfo(stats?.total_points || 0);
  const badges = {};
  evaluateContributorBadges(stats || {}).forEach((b) => {
    badges[b.key] = Number(b.tierIndex || 0);
  });
  return {
    v: 1,
    level: Number(lv.level || 0),
    badges,
  };
}

function readContribSeenSnapshot() {
  if (!currentUserId) return null;
  try {
    const raw = JSON.parse(localStorage.getItem(getContribSeenKey()));
    if (raw && typeof raw === "object" && typeof raw.level === "number") {
      return raw;
    }
  } catch (_) {}
  return null;
}

function saveContribSeenSnapshot(snap) {
  if (!currentUserId || !snap) return;
  try {
    localStorage.setItem(getContribSeenKey(), JSON.stringify(snap));
  } catch (_) {}
}

function canAutoShowContribModal(forWelcome = false) {
  if (!currentUserId) return false;
  const dash = document.getElementById("dashboard-view");
  if (!dash || dash.classList.contains("hidden")) return false;
  if (
    document.getElementById("maintenance-overlay")?.classList.contains("show")
  ) {
    return false;
  }
  if (
    document.getElementById("view-learn")?.classList.contains("is-quiz-active")
  ) {
    return false;
  }
  if (document.body.classList.contains("keyboard-open")) return false;
  if (document.getElementById("sidebar")?.classList.contains("open")) {
    return false;
  }
  if (
    document.querySelector(
      ".modal-overlay.show:not(#contrib-reward-modal-overlay)"
    )
  ) {
    return false;
  }
  if (forWelcome) {
    const activeEl = document.activeElement;
    if (
      activeEl &&
      (activeEl.tagName === "INPUT" || activeEl.tagName === "TEXTAREA")
    ) {
      return false;
    }
  }
  return true;
}

function buildRewardSparksHTML() {
  const colors = [
    "#f59e0b",
    "#10b981",
    "#6366f1",
    "#06b6d4",
    "#ec4899",
    "#eab308",
  ];
  let html = "";
  const count = 14;
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + (i % 2 === 0 ? 0.12 : -0.08);
    const dist = 54 + (i % 3) * 18;
    const tx = Math.round(Math.cos(angle) * dist);
    const ty = Math.round(Math.sin(angle) * dist);
    const rot = Math.round((i * 47) % 180) - 90;
    const delay = ((i % 4) * 0.045).toFixed(3);
    const color = colors[i % colors.length];
    html += `<span class="crm-spark" style="--tx:${tx}px;--ty:${ty}px;--rot:${rot}deg;--spark-delay:${delay}s;--spark-color:${color};"></span>`;
  }
  return html;
}

function replayRewardStageAnimations() {
  const badgeWrap = document.getElementById("crm-badge-wrap");
  const pulseRing = document.getElementById("crm-pulse-ring");
  [badgeWrap, pulseRing].forEach((el) => {
    if (!el) return;
    el.style.animation = "none";
    void el.offsetWidth;
    el.style.animation = "";
  });
}

function renderContribRewardItem(item) {
  window.ensureModalMounted?.("contrib-reward-modal-overlay");
  const cardEl = document.getElementById("contrib-reward-card");
  const badgeWrap = document.getElementById("crm-badge-wrap");
  const sparksEl = document.getElementById("crm-sparks");
  const pulseRing = document.getElementById("crm-pulse-ring");
  const kickerEl = document.getElementById("crm-kicker");
  const titleEl = document.getElementById("crm-title");
  const subEl = document.getElementById("crm-subtitle");
  const metaEl = document.getElementById("crm-meta-pill");
  const welcomeOptsEl = document.getElementById("crm-welcome-options");
  const actionsEl = document.getElementById("crm-actions");
  const dismissLinkEl = document.getElementById("crm-dismiss-link");
  if (!cardEl || !badgeWrap) return;

  contribActiveReward = item;
  const remainingMore = contribRewardQueue.length;
  const isWelcome = item.kind === "welcome";

  cardEl.setAttribute("data-reward-kind", item.kind || "level1");
  badgeWrap.classList.toggle("is-welcome-preview", isWelcome);

  if (pulseRing) pulseRing.classList.toggle("hidden", isWelcome);
  if (sparksEl) {
    sparksEl.innerHTML = isWelcome ? "" : buildRewardSparksHTML();
  }

  if (isWelcome) {
    badgeWrap.innerHTML = `${buildLevelCrestSVG(
      1,
      "rw"
    )}<span class="contrib-crest-lock-pill" aria-hidden="true">🔒</span>`;
    if (kickerEl) kickerEl.textContent = "🎯 Start Your Badge Journey";
    if (titleEl) titleEl.textContent = "Unlock Level 1 • Dak Runner";
    if (subEl) {
      subEl.textContent =
        "Badges are earned, not auto-given. Make just 1 contribution to unlock your first crest!";
    }
    if (metaEl) metaEl.classList.add("hidden");
    if (welcomeOptsEl) {
      welcomeOptsEl.innerHTML = `
        <button type="button" class="crm-welcome-option-btn" onclick="jumpToQuickContribution('verify')">
          <span class="crm-welcome-opt-ico" aria-hidden="true">✓</span>
          <span class="crm-welcome-opt-copy">
            <strong>Verify 1 Unverified Address</strong>
            <span>Tap ✓ on any unverified village in Search</span>
          </span>
          <span class="crm-welcome-opt-pts">+3 pts</span>
        </button>
        <button type="button" class="crm-welcome-option-btn is-vote" onclick="jumpToQuickContribution('vote')">
          <span class="crm-welcome-opt-ico" aria-hidden="true">🗳️</span>
          <span class="crm-welcome-opt-copy">
            <strong>Vote on 1 Colleague Request</strong>
            <span>Help review a pending change in Approvals</span>
          </span>
          <span class="crm-welcome-opt-pts">+2 pts</span>
        </button>`;
      welcomeOptsEl.classList.remove("hidden");
    }
    if (actionsEl) {
      actionsEl.classList.remove("is-single");
      actionsEl.innerHTML = `
        <button type="button" class="dm-btn dm-btn-secondary" onclick="closeContribRewardModal(true); openContribGuideModal('points');">
          How Badges Work
        </button>
        <button type="button" class="dm-btn dm-btn-primary" onclick="closeContribRewardModal(true)">
          Got It
        </button>`;
    }
    if (dismissLinkEl) {
      dismissLinkEl.textContent = "Maybe later — don't show this again";
      dismissLinkEl.onclick = () => closeContribRewardModal(true);
      dismissLinkEl.classList.remove("hidden");
    }
  } else {
    if (welcomeOptsEl) {
      welcomeOptsEl.classList.add("hidden");
      welcomeOptsEl.innerHTML = "";
    }
    if (dismissLinkEl) dismissLinkEl.classList.add("hidden");

    if (item.kind === "badge") {
      const stars = "★".repeat(Math.max(1, Math.min(3, item.tierIndex || 1)));
      badgeWrap.innerHTML = `
        <div class="crm-specialist-medallion is-tier-${item.tierIndex || 1}">
          <span class="crm-specialist-icon">${item.icon}</span>
          <span class="crm-specialist-stars">${stars}</span>
        </div>`;
      if (kickerEl) {
        kickerEl.textContent =
          item.tierIndex > 1
            ? "🏅 Badge Tier Upgraded!"
            : "🏅 Specialist Badge Unlocked!";
      }
      if (titleEl) {
        titleEl.textContent = `${item.name} • ${item.tierLabel}`;
      }
      if (subEl) {
        subEl.textContent = `You reached ${item.value} ${item.unit}! ${item.desc}`;
      }
      if (metaEl) {
        metaEl.textContent = `${stars} ${item.tierLabel} Tier • ${Number(
          item.points || 0
        ).toLocaleString("en-IN")} total pts`;
        metaEl.classList.remove("hidden");
      }
    } else {
      badgeWrap.innerHTML = buildLevelCrestSVG(item.level, "rw");
      const isFirstUnlock = item.kind === "level1";
      if (kickerEl) {
        kickerEl.textContent = isFirstUnlock
          ? "🎉 First Crest Unlocked!"
          : "⬆️ Level Up!";
      }
      if (titleEl) {
        titleEl.textContent = `Level ${item.level} • ${item.title}`;
      }
      if (subEl) {
        subEl.textContent = isFirstUnlock
          ? "Welcome to the contributors board! Your Level 1 crest is now live on your profile."
          : item.prevLevel === 0
          ? `Incredible start! Your contributions unlocked straight to Level ${item.level}!`
          : `Awesome accuracy! Your crest evolved from Level ${item.prevLevel} to Level ${item.level}.`;
      }
      if (metaEl) {
        metaEl.textContent = `⭐ ${Number(item.points || 0).toLocaleString(
          "en-IN"
        )} pts • ${getContribLevelCrestMeta(item.level)}`;
        metaEl.classList.remove("hidden");
      }
    }

    if (actionsEl) {
      actionsEl.classList.remove("is-single");
      if (remainingMore > 0) {
        actionsEl.innerHTML = `
          <button type="button" class="dm-btn dm-btn-secondary" onclick="openProfileFromContribReward()">
            View Profile
          </button>
          <button type="button" class="dm-btn dm-btn-primary" onclick="advanceContribRewardQueue()">
            Next (${remainingMore} more) →
          </button>`;
      } else {
        actionsEl.innerHTML = `
          <button type="button" class="dm-btn dm-btn-secondary" onclick="openProfileFromContribReward()">
            View Profile
          </button>
          <button type="button" class="dm-btn dm-btn-primary" onclick="closeContribRewardModal(true)">
            Awesome!
          </button>`;
      }
    }
  }

  replayRewardStageAnimations();

  const overlay = document.getElementById("contrib-reward-modal-overlay");
  overlay?.classList.add("show");

  if (typeof dmFeedback === "function") {
    dmFeedback(isWelcome ? "tap" : "celebrate");
  } else if (navigator.vibrate) {
    navigator.vibrate(isWelcome ? 14 : [25, 40, 35]);
  }
}

function flushContribRewardQueue(attempt = 0) {
  clearTimeout(contribRewardRetryTimer);
  contribRewardRetryTimer = null;
  if (contribRewardQueue.length === 0) return;

  const overlay = document.getElementById("contrib-reward-modal-overlay");
  if (overlay?.classList.contains("show")) return;

  if (!canAutoShowContribModal(false)) {
    if (attempt < 14) {
      contribRewardRetryTimer = setTimeout(
        () => flushContribRewardQueue(attempt + 1),
        1100
      );
    }
    return;
  }

  const nextItem = contribRewardQueue.shift();
  if (nextItem) renderContribRewardItem(nextItem);
}

function advanceContribRewardQueue() {
  if (contribRewardQueue.length === 0) {
    closeContribRewardModal(true);
    return;
  }
  const nextItem = contribRewardQueue.shift();
  if (nextItem) renderContribRewardItem(nextItem);
}

function closeContribRewardModal(clearQueue = true) {
  document
    .getElementById("contrib-reward-modal-overlay")
    ?.classList.remove("show");
  contribActiveReward = null;
  if (clearQueue) {
    contribRewardQueue = [];
    clearTimeout(contribRewardRetryTimer);
    contribRewardRetryTimer = null;
  }
}

function openProfileFromContribReward() {
  closeContribRewardModal(true);
  myProfileContribState.isExpanded = true;
  if (typeof switchDashboardView === "function") {
    switchDashboardView("profile");
  }
  if (myProfileContribState.data) {
    renderMyProfileContributionsCard(myProfileContribState.data, false);
  }
}

function openContribWelcomeSheet(isManual = false) {
  if (!currentUserId) return;
  if (isManual && typeof closeSidebar === "function") closeSidebar();
  try {
    localStorage.setItem(getContribWelcomeKey(), "1");
  } catch (_) {}
  contribRewardQueue = [];
  renderContribRewardItem({ kind: "welcome" });
}

function maybeScheduleOneTimeContribWelcome(stats) {
  if (!currentUserId || !stats) return;
  const pts = Math.max(0, Number(stats.total_points || 0));
  if (pts > 0) return;
  if (localStorage.getItem(getContribWelcomeKey()) === "1") return;
  if (contribWelcomeScheduledForUser === String(currentUserId)) return;

  contribWelcomeScheduledForUser = String(currentUserId);
  clearTimeout(contribWelcomeDelayTimer);
  contribWelcomeDelayTimer = setTimeout(() => {
    contribWelcomeDelayTimer = null;
    if (!currentUserId) return;
    if (localStorage.getItem(getContribWelcomeKey()) === "1") return;
    const latestPts = Number(myProfileContribState.data?.total_points || 0);
    if (latestPts > 0) return;
    if (!canAutoShowContribModal(true)) return;
    openContribWelcomeSheet(false);
  }, 2200);
}

function handleServerContributionsLoaded(stats) {
  if (!currentUserId || !stats) return;

  const curSnap = buildContribMilestoneSnapshot(stats);
  const prevSnap = readContribSeenSnapshot();

  if (!prevSnap) {
    // First sync on this device: establish silent baseline (0 for new users, current level for existing users)
    saveContribSeenSnapshot(curSnap);
    if (curSnap.level === 0) {
      maybeScheduleOneTimeContribWelcome(stats);
    }
    return;
  }

  const unlocked = [];
  const lv = getContributorLevelInfo(stats.total_points || 0);

  if (curSnap.level > Number(prevSnap.level || 0)) {
    unlocked.push({
      kind: prevSnap.level === 0 && curSnap.level === 1 ? "level1" : "levelup",
      level: lv.level,
      prevLevel: Number(prevSnap.level || 0),
      title: lv.title,
      points: lv.points,
    });
  }

  const evaluatedBadges = evaluateContributorBadges(stats);
  evaluatedBadges.forEach((b) => {
    const prevTier = Number(prevSnap.badges?.[b.key] || 0);
    if (b.tierIndex > prevTier) {
      unlocked.push({
        kind: "badge",
        badgeKey: b.key,
        icon: b.icon,
        name: b.name,
        tierIndex: b.tierIndex,
        tierLabel: b.tierLabel,
        value: b.value,
        unit: b.unit,
        desc: b.desc,
        points: lv.points,
      });
    }
  });

  // Always persist updated snapshot (also handles downward adjustments if admin undid an edit)
  saveContribSeenSnapshot(curSnap);

  if (unlocked.length > 0) {
    try {
      localStorage.setItem(getContribWelcomeKey(), "1");
    } catch (_) {}
    contribRewardQueue.push(...unlocked);
    flushContribRewardQueue(0);
  } else if (curSnap.level === 0) {
    maybeScheduleOneTimeContribWelcome(stats);
  }
}

function scheduleContribMilestoneCheck(delayMs = 350) {
  if (!currentUserId || !navigator.onLine) return;
  clearTimeout(contribMilestoneCheckTimer);
  contribMilestoneCheckTimer = setTimeout(() => {
    contribMilestoneCheckTimer = null;
    if (typeof loadMyProfileContributions === "function") {
      loadMyProfileContributions(true, false);
    }
  }, Math.max(100, Number(delayMs) || 350));
}
window.scheduleContribMilestoneCheck = scheduleContribMilestoneCheck;

// =========================================================
// USER USAGE & PLAN UI (SIDEBAR PILL, PROFILE CARD & UPGRADE SHEET)
// =========================================================
const USAGE_BUCKET_UI_META = [
  { key: "lookups", icon: "🔍", label: "Daily Lookups" },
  { key: "learn", icon: "🎓", label: "Learn & Quiz" },
  { key: "ai_calls", icon: "✨", label: "AI Lookups" },
  { key: "ref_downloads", icon: "📎", label: "Ref File Downloads" },
];

const usageUiState = {
  expanded: { profile: false, settings: false },
  selectedPlanId: null,
  modalContext: null,
  countdownTimer: null,
  lastServerRefreshMs: 0,
};

function formatUsageMinutesLabel(totalSec) {
  const sec = Math.max(0, Number(totalSec || 0));
  if (sec < 60) return `${sec}s`;
  const mins = Math.floor(sec / 60);
  if (mins < 60) return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  const remMin = mins % 60;
  return remMin > 0 ? `${hrs}h ${remMin}m` : `${hrs}h`;
}

function formatPlanDisplayLabel(snap) {
  if (!snap) return "Free Plan";
  if (snap.isExempt || snap.effectivePlan === "unlimited") {
    return "✓ Unlimited";
  }
  if (snap.effectivePlan === "pro") return "⭐ Pro Plan";
  return "Free Plan";
}

function buildUsageBucketsListHTML(snap, highlightBucket = null) {
  return `<div class="usage-bucket-list">${USAGE_BUCKET_UI_META.map((m) => {
    const b = snap.buckets[m.key] || {
      used: 0,
      limit: -1,
      pct: 0,
      unlimited: true,
      exhausted: false,
    };
    const isHl = Boolean(highlightBucket && highlightBucket === m.key);
    const valText = b.unlimited
      ? `${b.used} used • Unlimited`
      : `${b.used} / ${b.limit}`;
    const fillCls = b.unlimited
      ? "is-unlimited"
      : b.exhausted
      ? "is-exhausted"
      : b.pct >= 80
      ? "is-warn"
      : "";
    const barWidth = b.unlimited ? 100 : Math.max(0, Math.min(100, b.pct));

    return `
      <div class="usage-bucket-row ${isHl ? "is-highlight" : ""}">
        <div class="usage-bucket-head">
          <span>${m.icon} ${escapeHTML(m.label)}</span>
          <span class="usage-bucket-val ${
            b.exhausted ? "is-exhausted" : ""
          }">${escapeHTML(valText)}</span>
        </div>
        <div class="usage-bar-track">
          <div class="usage-bar-fill ${fillCls}" style="width: ${barWidth}%"></div>
        </div>
      </div>`;
  }).join("")}</div>`;
}

function renderUsageCardSlot(scope, snap, planLabel, isPro) {
  const cardEl = document.getElementById(`${scope}-usage-card`);
  if (!cardEl) return;

  cardEl.classList.remove("hidden");
  const subEl = document.getElementById(`${scope}-usage-sub`);
  const upgBtn = document.getElementById(`${scope}-usage-upgrade-btn`);
  const bodyEl = document.getElementById(`${scope}-usage-body`);

  if (subEl) {
    if (snap.effectivePlan === "pro" && snap.planExpiresAt) {
      const expStr = new Date(snap.planExpiresAt).toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
      });
      subEl.textContent = `Active until ${expStr}`;
    } else if (snap.isExempt || snap.effectivePlan === "unlimited") {
      subEl.textContent = "Unlimited daily access";
    } else {
      subEl.textContent = `Refills in ${snap.refillText} (midnight IST)`;
    }
  }
  if (upgBtn) {
    upgBtn.classList.toggle(
      "hidden",
      snap.isExempt || snap.effectivePlan === "unlimited"
    );
    upgBtn.textContent = isPro ? "⭐ Extend →" : "⭐ Upgrade →";
  }

  if (bodyEl) {
    const cfg = getUsagePlansConfig();
    const isOpen = Boolean(usageUiState.expanded[scope]);
    const bonusBadge =
      snap.bonusLookups > 0
        ? `<span class="contrib-metric-pill">🎁 <b>+${snap.bonusLookups}</b> bonus lookups</span>`
        : "";
    const activeBadge = `<span class="contrib-metric-pill">⏱ <b>${escapeHTML(
      formatUsageMinutesLabel(snap.activeSeconds)
    )}</b> active today</span>`;
    const contribTip =
      cfg.contribution_bonus?.enabled &&
      !snap.isExempt &&
      snap.effectivePlan === "free"
        ? `<div class="contrib-how-box" style="margin-top: 10px;">
             💡 <b>Earn Free Bonus Quota:</b> Verifying (+${cfg.contribution_bonus.per_verify_lookups}) or getting new/edited addresses approved unlocks extra lookups automatically today!
           </div>`
        : "";

    bodyEl.innerHTML = `
      <div class="contrib-breakdown-strip" style="margin-bottom: 10px;">
        <span class="contrib-metric-pill"><b>${escapeHTML(planLabel)}</b></span>
        ${activeBadge}
        ${bonusBadge}
      </div>

      <button
        type="button"
        id="${scope}-usage-toggle-btn"
        class="contrib-expand-toggle ${isOpen ? "is-open" : ""}"
        aria-expanded="${isOpen ? "true" : "false"}"
        aria-controls="${scope}-usage-details"
        onclick="toggleUsageCard('${scope}')"
      >
        <span class="contrib-expand-label">${
          isOpen ? "Hide breakdown" : "Show daily usage breakdown"
        }</span>
        <span class="contrib-expand-chevron" aria-hidden="true">▾</span>
      </button>

      <div
        id="${scope}-usage-details"
        class="contrib-details-collapse ${isOpen ? "is-open" : ""}"
        aria-hidden="${isOpen ? "false" : "true"}"
      >
        <div class="contrib-details-inner">
          <div class="contrib-details-content">
            ${buildUsageBucketsListHTML(snap)}
            ${contribTip}
          </div>
        </div>
      </div>`;
  }
}

function renderUsagePlanUI() {
  const sidebarPill = document.getElementById("sidebar-usage-pill");
  const profileCard = document.getElementById("profile-usage-card");
  const settingsCard = document.getElementById("settings-usage-card");
  if (!sidebarPill && !profileCard && !settingsCard) return;

  if (!currentUserId || typeof getQuotaSnapshot !== "function") {
    sidebarPill?.classList.add("hidden");
    profileCard?.classList.add("hidden");
    settingsCard?.classList.add("hidden");
    return;
  }

  const snap = getQuotaSnapshot();
  const visibleToUser = snap.mode === "soft_warn" || snap.mode === "hard_limit";

  if (!visibleToUser) {
    sidebarPill?.classList.add("hidden");
    profileCard?.classList.add("hidden");
    settingsCard?.classList.add("hidden");
    return;
  }

  const planLabel = formatPlanDisplayLabel(snap);
  const lk = snap.buckets.lookups;
  const anyExhausted = Object.values(snap.buckets).some((b) => b.exhausted);
  const isPro = snap.effectivePlan === "pro";

  // 1. Compact Sidebar Usage Pill
  if (sidebarPill) {
    const metaTxt = lk.unlimited
      ? `${lk.used} lookups today`
      : lk.exhausted
      ? `Limit reached • ${snap.refillText}`
      : `${lk.remaining} / ${lk.limit} left`;
    const fillCls = lk.unlimited
      ? "is-unlimited"
      : lk.exhausted
      ? "is-exhausted"
      : lk.pct >= 80
      ? "is-warn"
      : "";
    const widthPct = lk.unlimited ? 100 : Math.min(100, lk.pct);

    sidebarPill.className = [
      "sidebar-usage-pill",
      anyExhausted || snap.offlineLocked
        ? "is-exhausted"
        : lk.pct >= 80
        ? "is-warn"
        : "",
    ]
      .filter(Boolean)
      .join(" ");

    sidebarPill.innerHTML = `
      <div class="sidebar-usage-top">
        <span class="sidebar-usage-plan-tag ${
          isPro ? "is-pro" : ""
        }">${escapeHTML(planLabel)}</span>
        <span class="sidebar-usage-meta">${escapeHTML(metaTxt)}</span>
      </div>
      <div class="usage-bar-track">
        <div class="usage-bar-fill ${fillCls}" style="width: ${widthPct}%"></div>
      </div>`;
    sidebarPill.classList.remove("hidden");
  }

  // 2. Collapsible Profile & Settings Usage Cards
  renderUsageCardSlot("profile", snap, planLabel, isPro);
  renderUsageCardSlot("settings", snap, planLabel, isPro);

  // Keep open Quota Modal synced if currently visible
  if (
    document
      .getElementById("quota-plan-modal-overlay")
      ?.classList.contains("show")
  ) {
    renderQuotaPlanModalBody();
  }
}

function toggleUsageCard(scope = "profile") {
  const target = scope === "settings" ? "settings" : "profile";
  const detailsEl = document.getElementById(`${target}-usage-details`);
  const toggleBtn = document.getElementById(`${target}-usage-toggle-btn`);
  if (!detailsEl || !toggleBtn) return;

  usageUiState.expanded[target] = !usageUiState.expanded[target];
  const isOpen = usageUiState.expanded[target];

  detailsEl.classList.toggle("is-open", isOpen);
  detailsEl.setAttribute("aria-hidden", isOpen ? "false" : "true");
  toggleBtn.classList.toggle("is-open", isOpen);
  toggleBtn.setAttribute("aria-expanded", isOpen ? "true" : "false");

  const labelEl = toggleBtn.querySelector(".contrib-expand-label");
  if (labelEl) {
    labelEl.textContent = isOpen
      ? "Hide breakdown"
      : "Show daily usage breakdown";
  }
  if (navigator.vibrate) navigator.vibrate(14);
}

function toggleProfileUsageCard() {
  toggleUsageCard("profile");
}

function getSelectedUpgradePlanObj(cfg) {
  const plans = cfg?.pricing?.plans || [];
  if (!plans.length) return null;
  const found = plans.find((p) => p.id === usageUiState.selectedPlanId);
  if (found) return found;
  const preferred = plans.find((p) => p.badge) || plans[0];
  usageUiState.selectedPlanId = preferred.id;
  return preferred;
}

function selectUpgradePlanOption(planId) {
  usageUiState.selectedPlanId = String(planId || "");
  if (navigator.vibrate) navigator.vibrate(14);
  renderQuotaPlanModalBody();
}

function buildPlanUpgradePaymentDetails(plan) {
  let prof = {};
  try {
    prof = JSON.parse(localStorage.getItem("dakmitra_cached_profile")) || {};
  } catch (_) {}
  const name = prof.name || "DakMitra User";
  const empId = prof.employee_id || "Not Set";
  const email = prof.email || "";
  const price = Number(plan?.price_inr || 0);
  const label = plan?.label || "Pro Plan";
  const days = Number(plan?.days || 30);

  const note = `DakMitra ${label} (${empId})`;
  const waBody =
    `Hi, I want to activate DakMitra ${label} (₹${price} for ${days} days).\n\n` +
    `Name: ${name}\nEmployee ID: ${empId}\nEmail: ${email}\n\n` +
    `Attaching my UPI payment screenshot below:`;

  return { name, empId, email, price, label, days, note, waBody };
}

const UPI_QR_LIB_URL =
  "https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.min.js";
let upiQrLibPromise = null;
const upiQrDataUrlCache = new Map();

function ensureUpiQrLibLoaded() {
  if (typeof window.qrcode === "function")
    return Promise.resolve(window.qrcode);
  if (upiQrLibPromise) return upiQrLibPromise;

  upiQrLibPromise = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = UPI_QR_LIB_URL;
    script.async = true;
    script.onload = () => {
      if (typeof window.qrcode === "function") {
        resolve(window.qrcode);
      } else {
        upiQrLibPromise = null;
        reject(new Error("QR generator unavailable"));
      }
    };
    script.onerror = () => {
      upiQrLibPromise = null;
      reject(new Error("Failed to load QR generator"));
    };
    document.head.appendChild(script);
  });
  return upiQrLibPromise;
}

// Static P2P-safe UPI QR (omits &am= so PhonePe/GPay gallery scanners never block it)
function buildStaticUpiQrPayload(upiId, upiName) {
  return (
    `upi://pay?pa=${encodeURIComponent(upiId)}` +
    `&pn=${encodeURIComponent(upiName || "DakMitra")}` +
    `&cu=INR`
  );
}

function drawQrModulesOnCanvas(ctx, qr, x, y, boxSize) {
  const count = qr.getModuleCount();
  const quiet = 4;
  const total = count + quiet * 2;
  const cell = Math.max(2, Math.floor(boxSize / total));
  const actualSize = cell * total;
  const offsetX = x + Math.floor((boxSize - actualSize) / 2);
  const offsetY = y + Math.floor((boxSize - actualSize) / 2);

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(x, y, boxSize, boxSize);

  ctx.fillStyle = "#000000";
  for (let r = 0; r < count; r++) {
    for (let c = 0; c < count; c++) {
      if (qr.isDark(r, c)) {
        ctx.fillRect(
          offsetX + (c + quiet) * cell,
          offsetY + (r + quiet) * cell,
          cell,
          cell
        );
      }
    }
  }
}

function createUpiQrMatrix(upiId, upiName) {
  const qr = window.qrcode(0, "M");
  qr.addData(buildStaticUpiQrPayload(upiId, upiName));
  qr.make();
  return qr;
}

function getOrBuildUpiQrDataUrl(upiId, upiName) {
  const key = `${upiId}|${upiName}`;
  if (upiQrDataUrlCache.has(key)) return upiQrDataUrlCache.get(key);
  if (typeof window.qrcode !== "function") return null;

  const qr = createUpiQrMatrix(upiId, upiName);
  const canvas = document.createElement("canvas");
  const size = 280;
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  drawQrModulesOnCanvas(ctx, qr, 0, 0, size);

  const dataUrl = canvas.toDataURL("image/png");
  upiQrDataUrlCache.set(key, dataUrl);
  return dataUrl;
}

async function hydratePlanUpiQrImage(upiId, upiName) {
  if (!upiId) return;
  const frameEl = document.getElementById("quota-upi-qr-frame");
  if (!frameEl) return;

  const key = `${upiId}|${upiName}`;
  const existing = getOrBuildUpiQrDataUrl(upiId, upiName);
  if (existing) {
    frameEl.innerHTML = `<img src="${existing}" alt="UPI QR Code for ${escapeHTML(
      upiId
    )}" class="quota-upi-qr-img" />`;
    return;
  }

  try {
    await ensureUpiQrLibLoaded();
    const url = getOrBuildUpiQrDataUrl(upiId, upiName);
    const liveFrame = document.getElementById("quota-upi-qr-frame");
    if (url && liveFrame && liveFrame.dataset.qrKey === key) {
      liveFrame.innerHTML = `<img src="${url}" alt="UPI QR Code for ${escapeHTML(
        upiId
      )}" class="quota-upi-qr-img" />`;
    }
  } catch (_) {
    const liveFrame = document.getElementById("quota-upi-qr-frame");
    if (liveFrame && liveFrame.dataset.qrKey === key) {
      liveFrame.innerHTML = `<span class="quota-upi-qr-fallback">QR offline<br/>Copy UPI ID</span>`;
    }
  }
}

async function savePlanUpiQrImage(btnEl = null) {
  const cfg = getUsagePlansConfig();
  const plan = getSelectedUpgradePlanObj(cfg);
  const upiId = String(cfg.pricing?.upi_id || "").trim();
  if (!plan || !upiId) {
    return showToast("⚠️ UPI payment ID is not configured yet.", "warning");
  }
  const upiName = String(cfg.pricing?.upi_name || "DakMitra").trim();
  const info = buildPlanUpgradePaymentDetails(plan);

  if (btnEl) setButtonState(btnEl, "loading", "Saving...");

  try {
    await ensureUpiQrLibLoaded();
    const qr = createUpiQrMatrix(upiId, upiName);

    // Export a crisp white card so PhonePe/GPay Scan -> Gallery reads it reliably
    const canvas = document.createElement("canvas");
    canvas.width = 640;
    canvas.height = 820;
    const ctx = canvas.getContext("2d");

    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.fillStyle = "#4f46e5";
    ctx.fillRect(0, 0, canvas.width, 12);

    ctx.textAlign = "center";
    ctx.fillStyle = "#0f172a";
    ctx.font = "bold 30px Inter, system-ui, sans-serif";
    ctx.fillText("DakMitra Pro • UPI QR", canvas.width / 2, 68);

    ctx.fillStyle = "#475569";
    ctx.font = "600 22px Inter, system-ui, sans-serif";
    ctx.fillText(upiName, canvas.width / 2, 106);

    drawQrModulesOnCanvas(ctx, qr, 100, 134, 440);

    ctx.fillStyle = "#047857";
    ctx.font = "bold 36px Inter, system-ui, sans-serif";
    ctx.fillText(`Pay ₹${info.price}`, canvas.width / 2, 626);

    ctx.fillStyle = "#334155";
    ctx.font = "600 21px Inter, system-ui, sans-serif";
    ctx.fillText(`${info.label} (${info.days} days)`, canvas.width / 2, 664);

    ctx.fillStyle = "#0f172a";
    ctx.font = "600 22px ui-monospace, SFMono-Regular, monospace";
    ctx.fillText(upiId, canvas.width / 2, 710);

    ctx.fillStyle = "#64748b";
    ctx.font = "500 18px Inter, system-ui, sans-serif";
    ctx.fillText(
      "Open PhonePe / GPay / Paytm → Scan → Gallery",
      canvas.width / 2,
      764
    );

    const fileName = `DakMitra_UPI_QR_${info.price}.png`;
    const blob = await new Promise((resolve) =>
      canvas.toBlob((b) => resolve(b), "image/png")
    );

    const dlUrl = blob
      ? URL.createObjectURL(blob)
      : canvas.toDataURL("image/png");
    const a = document.createElement("a");
    a.href = dlUrl;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    if (blob) setTimeout(() => URL.revokeObjectURL(dlUrl), 4000);

    if (typeof dmFeedback === "function") dmFeedback("success");
    showToast(
      `📥 QR saved! Open PhonePe/GPay → Scan → Gallery & pay ₹${info.price}.`,
      "success"
    );
  } catch (err) {
    showToast(
      "⚠️ Could not save QR right now. Copy UPI ID to pay instead.",
      "warning"
    );
  } finally {
    if (btnEl && btnEl.isConnected) setButtonState(btnEl, "idle");
  }
}

function requestPlanActivationContact() {
  const cfg = getUsagePlansConfig();
  const plan = getSelectedUpgradePlanObj(cfg);
  const info = buildPlanUpgradePaymentDetails(plan);
  const sup =
    typeof getSupportContactConfig === "function"
      ? getSupportContactConfig()
      : { whatsappEnabled: false, emailEnabled: false };

  if (sup.whatsappEnabled && sup.whatsapp) {
    const digits = sup.whatsapp.replace(/\D/g, "");
    const waNum = digits.length === 10 ? "91" + digits : digits;
    if (waNum) {
      window.open(
        `https://wa.me/${waNum}?text=${encodeURIComponent(info.waBody)}`,
        "_blank",
        "noopener,noreferrer"
      );
      return;
    }
  }

  if (sup.emailEnabled && sup.email) {
    const subject = `DakMitra Plan Activation — ${info.label} (${info.empId})`;
    window.location.href = `mailto:${sup.email}?subject=${encodeURIComponent(
      subject
    )}&body=${encodeURIComponent(info.waBody)}`;
    return;
  }

  if (typeof openSupportModal === "function") {
    closeQuotaPlanModal();
    openSupportModal("help");
  } else {
    showToast("ℹ️ Contact the admin to activate your plan.", "info");
  }
}

function refreshActiveViewAfterQuotaUnlock() {
  const snap =
    typeof getQuotaSnapshot === "function" ? getQuotaSnapshot() : null;
  const stillLookupLocked = Boolean(
    snap &&
      snap.mode === "hard_limit" &&
      !snap.isExempt &&
      (snap.offlineLocked || snap.buckets?.lookups?.exhausted)
  );

  if (
    document.getElementById("view-search")?.classList.contains("active") &&
    typeof refreshSearchInPlace === "function"
  ) {
    refreshSearchInPlace(stillLookupLocked);
  } else if (
    document.getElementById("view-directory")?.classList.contains("active") &&
    typeof applyDirectoryFilters === "function"
  ) {
    applyDirectoryFilters({ preserveScroll: stillLookupLocked, minPages: 1 });
  }
}

async function retryOfflineQuotaSyncFromModal() {
  if (!(await ensureOnline("Connect to internet to refresh your quota."))) {
    return;
  }
  showToast("🔄 Syncing your quota...", "info");
  usageUiState.lastServerRefreshMs = Date.now();
  const ok =
    typeof flushUsageToServer === "function"
      ? await flushUsageToServer(true)
      : false;
  if (ok) {
    showToast("✅ Quota refreshed!", "success");
    closeQuotaPlanModal();
    refreshActiveViewAfterQuotaUnlock();
  } else {
    showToast("⚠️ Could not refresh right now. Please retry.", "warning");
  }
}

async function checkPlanStatusFromModal(btnEl = null) {
  if (!(await ensureOnline("Connect to internet to check your plan status."))) {
    return;
  }
  const prevCtx = usageUiState.modalContext;
  const wasBlocked = Boolean(
    prevCtx &&
      (prevCtx.reason === "QUOTA_EXCEEDED" ||
        prevCtx.reason === "OFFLINE_VERIFY_REQUIRED")
  );
  const prevPlan =
    typeof getQuotaSnapshot === "function"
      ? getQuotaSnapshot().effectivePlan
      : "free";

  if (btnEl) setButtonState(btnEl, "loading", "Checking...");
  usageUiState.lastServerRefreshMs = Date.now();

  const ok =
    typeof flushUsageToServer === "function"
      ? await flushUsageToServer(true)
      : false;

  if (!ok) {
    if (btnEl && btnEl.isConnected) setButtonState(btnEl, "idle");
    return showToast("⚠️ Could not check plan status right now.", "warning");
  }

  const nextSnap = getQuotaSnapshot();
  const stillBlocked =
    wasBlocked &&
    (nextSnap.offlineLocked ||
      Boolean(prevCtx?.bucket && nextSnap.buckets[prevCtx.bucket]?.exhausted));

  if (wasBlocked && !stillBlocked) {
    showToast("✅ Access unlocked! Plan & quota updated.", "success");
    closeQuotaPlanModal();
    refreshActiveViewAfterQuotaUnlock();
  } else if (nextSnap.effectivePlan !== prevPlan) {
    showToast(
      `🎉 ${formatPlanDisplayLabel(nextSnap)} is now active!`,
      "success"
    );
    refreshActiveViewAfterQuotaUnlock();
  } else {
    showToast("✅ Plan & quota are up to date.", "info");
  }

  if (btnEl && btnEl.isConnected) setButtonState(btnEl, "idle");
}

function renderQuotaPlanModalBody() {
  const bodyEl = document.getElementById("quota-modal-body");
  const titleEl = document.getElementById("quota-modal-title");
  const subEl = document.getElementById("quota-modal-subtitle");
  const iconEl = document.getElementById("quota-modal-icon");
  const closeBtn = document.getElementById("quota-modal-close-btn");
  if (!bodyEl || typeof getQuotaSnapshot !== "function") return;

  const snap = getQuotaSnapshot();
  const cfg = getUsagePlansConfig();
  let ctx = usageUiState.modalContext || {};
  if (ctx.reason === "OFFLINE_VERIFY_REQUIRED" && !snap.offlineLocked) {
    usageUiState.modalContext = null;
    ctx = {};
  } else if (
    ctx.reason === "QUOTA_EXCEEDED" &&
    (snap.isExempt ||
      (ctx.bucket &&
        snap.buckets[ctx.bucket] &&
        !snap.buckets[ctx.bucket].exhausted))
  ) {
    usageUiState.modalContext = null;
    ctx = {};
  }
  const isBlocked =
    ctx.reason === "QUOTA_EXCEEDED" || ctx.reason === "OFFLINE_VERIFY_REQUIRED";
  const isOfflineLock = ctx.reason === "OFFLINE_VERIFY_REQUIRED";

  if (iconEl) {
    iconEl.textContent = isBlocked ? "⏳" : "⚡";
    iconEl.className = `dm-icon-badge ${
      isBlocked ? "danger" : "usage-icon-badge"
    }`;
  }
  if (titleEl) {
    titleEl.textContent = isOfflineLock
      ? "Quick Online Check Needed"
      : isBlocked
      ? `${ctx.label || "Daily Quota"} Reached`
      : "Your Plan & Daily Quota";
  }
  if (subEl) {
    subEl.textContent = isOfflineLock
      ? "Connect briefly to refresh your free quota"
      : `${formatPlanDisplayLabel(snap)} • Resets daily at midnight IST`;
  }
  if (closeBtn) {
    closeBtn.textContent = isBlocked
      ? `Wait for Refill (${snap.refillText})`
      : "Close";
  }

  let alertBannerHtml = "";
  if (isOfflineLock) {
    alertBannerHtml = `
      <div class="quota-alert-banner">
        <strong>📴 Offline Grace Period Ended</strong>
        <span>${escapeHTML(
          ctx.message ||
            snap.offlineReason ||
            "Connect to the internet briefly to refresh your free daily quota."
        )}</span>
        <button
          type="button"
          class="dm-btn dm-btn-primary dm-btn-full"
          style="height: 40px; margin-top: 10px; font-size: 13px;"
          onclick="retryOfflineQuotaSyncFromModal()"
        >🔄 Refresh Quota Online</button>
      </div>`;
  } else if (isBlocked) {
    alertBannerHtml = `
      <div class="quota-alert-banner">
        <strong>You've used today's free ${escapeHTML(
          ctx.label || "quota"
        )}</strong>
        <span>Upgrade to Pro for higher limits, or wait for automatic refill at midnight IST. Upload, Verify &amp; Approvals remain free!</span>
      </div>`;
  }

  const refillStripHtml = `
    <div class="quota-refill-strip">
      <span>🔄 Next Free Refill (Midnight IST)</span>
      <span id="quota-refill-countdown" class="quota-refill-countdown">${escapeHTML(
        snap.refillText
      )}</span>
    </div>`;

  const bucketsHtml = buildUsageBucketsListHTML(snap, ctx.bucket || null);

  let upgradeSectionHtml = "";
  if (!snap.isExempt && snap.effectivePlan !== "unlimited") {
    const plans = cfg.pricing?.plans || [];
    const selectedPlan = getSelectedUpgradePlanObj(cfg);
    const upiId = String(cfg.pricing?.upi_id || "").trim();
    const proAi = cfg.pro_limits?.ai_calls ?? 25;
    const proRefs = cfg.pro_limits?.ref_downloads ?? 50;
    const proPerks = `Unlimited Lookups & Learn • ${
      proAi < 0 ? "Unlimited" : proAi
    } AI/day • ${proRefs < 0 ? "Unlimited" : proRefs} Ref Files/day`;

    const planCardsHtml = plans
      .map((pl) => {
        const isSel = selectedPlan && selectedPlan.id === pl.id;
        return `
          <button
            type="button"
            class="quota-plan-option ${isSel ? "is-selected" : ""}"
            onclick="selectUpgradePlanOption('${escapeForOnclick(pl.id)}')"
          >
            <div class="quota-plan-left">
              <div class="quota-plan-title-row">
                <strong>${escapeHTML(pl.label)}</strong>
                ${
                  pl.badge
                    ? `<span class="quota-plan-badge">${escapeHTML(
                        pl.badge
                      )}</span>`
                    : ""
                }
              </div>
              <span class="quota-plan-sub">${Number(
                pl.days || 30
              )} days • ${escapeHTML(proPerks)}</span>
            </div>
            <span class="quota-plan-price">₹${Number(pl.price_inr || 0)}</span>
          </button>`;
      })
      .join("");

    const sup =
      typeof getSupportContactConfig === "function"
        ? getSupportContactConfig()
        : { whatsappEnabled: false, emailEnabled: false };
    const activateLabel = sup.whatsappEnabled
      ? "💬 Send Screenshot on WhatsApp"
      : sup.emailEnabled
      ? "✉️ Request Activation via Email"
      : "🛟 Contact Admin to Activate";

    const upiName = String(cfg.pricing?.upi_name || "DakMitra").trim();
    const payInfo = selectedPlan
      ? buildPlanUpgradePaymentDetails(selectedPlan)
      : null;
    const qrKey = `${upiId}|${upiName}`;
    const cachedQrUrl = upiId ? getOrBuildUpiQrDataUrl(upiId, upiName) : null;

    const upiBlockHtml = upiId
      ? `
          <div class="quota-upi-qr-card">
            <div
              id="quota-upi-qr-frame"
              class="quota-upi-qr-frame"
              data-qr-key="${escapeHTML(qrKey)}"
              onclick="savePlanUpiQrImage()"
              title="Tap to save QR code to gallery"
            >
              ${
                cachedQrUrl
                  ? `<img src="${cachedQrUrl}" alt="UPI QR Code for ${escapeHTML(
                      upiId
                    )}" class="quota-upi-qr-img" />`
                  : `<span class="quota-upi-qr-loading">Loading QR...</span>`
              }
            </div>
            <div class="quota-upi-meta-col">
              <span class="quota-upi-amount-pill">Pay ₹${Number(
                selectedPlan?.price_inr || 0
              )}</span>
              <span class="quota-upi-payee">${escapeHTML(upiName)}</span>
              <code class="quota-upi-vpa">${escapeHTML(upiId)}</code>
              ${
                payInfo?.note
                  ? `<button
                       type="button"
                       class="quota-upi-note-copy"
                       onclick="copySupportValue('${escapeForOnclick(
                         payInfo.note
                       )}', 'Payment note')"
                       title="Copy payment note to paste in UPI remarks"
                     >📋 Copy Note: ${escapeHTML(payInfo.empId)}</button>`
                  : ""
              }
            </div>
          </div>
          <div class="quota-upi-btn-row">
            <button
              type="button"
              class="dm-btn dm-btn-primary"
              onclick="copySupportValue('${escapeForOnclick(upiId)}', 'UPI ID')"
            >📋 Copy UPI ID</button>
            <button
              type="button"
              class="dm-btn dm-btn-secondary"
              onclick="savePlanUpiQrImage(this)"
            >📥 Save QR</button>
          </div>
          <div class="quota-upi-actions">
            <button
              type="button"
              class="dm-btn dm-btn-success-soft dm-btn-full"
              onclick="requestPlanActivationContact()"
            >${activateLabel}</button>
          </div>`
      : `
          <div class="quota-upi-actions">
            <button
              type="button"
              class="dm-btn dm-btn-primary dm-btn-full"
              onclick="requestPlanActivationContact()"
            >${activateLabel}</button>
          </div>`;

    upgradeSectionHtml = `
          <div class="cguide-section-label">⭐ Upgrade to DakMitra Pro</div>
          <div class="quota-plan-list">${planCardsHtml}</div>
          <div class="quota-upi-box">
            <span class="quota-upi-steps-hint">
              1. Pay ₹${Number(
                selectedPlan?.price_inr || 0
              )} via UPI ID or Save QR (Scan → Gallery) • 2. Send screenshot
            </span>
            ${upiBlockHtml}
            <button
              type="button"
              class="dm-btn dm-btn-secondary dm-btn-full"
              style="height: 42px; font-size: 13px;"
              onclick="checkPlanStatusFromModal(this)"
            >🔄 Already Paid? Check Plan Status</button>
          </div>`;
  }

  bodyEl.innerHTML = `
        ${alertBannerHtml}
        ${refillStripHtml}
        ${bucketsHtml}
        ${upgradeSectionHtml}`;

  const activeUpiId = String(cfg.pricing?.upi_id || "").trim();
  if (activeUpiId && !snap.isExempt && snap.effectivePlan !== "unlimited") {
    const activeUpiName = String(cfg.pricing?.upi_name || "DakMitra").trim();
    hydratePlanUpiQrImage(activeUpiId, activeUpiName);
  }
}

function openQuotaPlanModal(context = null) {
  if (typeof closeSidebar === "function") closeSidebar();
  window.ensureModalMounted?.("quota-plan-modal-overlay");
  usageUiState.modalContext = context || null;
  renderQuotaPlanModalBody();

  clearInterval(usageUiState.countdownTimer);
  usageUiState.countdownTimer = setInterval(() => {
    const cdEl = document.getElementById("quota-refill-countdown");
    if (cdEl && typeof formatTimeUntilIstRefill === "function") {
      cdEl.textContent = formatTimeUntilIstRefill(getEffectiveNowMs());
    }
  }, 30000);

  document.getElementById("quota-plan-modal-overlay")?.classList.add("show");
  if (navigator.vibrate) navigator.vibrate(16);

  if (
    navigator.onLine &&
    typeof flushUsageToServer === "function" &&
    Date.now() - Number(usageUiState.lastServerRefreshMs || 0) > 15000
  ) {
    usageUiState.lastServerRefreshMs = Date.now();
    flushUsageToServer(true);
  }
}

function closeQuotaPlanModal() {
  clearInterval(usageUiState.countdownTimer);
  usageUiState.countdownTimer = null;
  usageUiState.modalContext = null;
  document.getElementById("quota-plan-modal-overlay")?.classList.remove("show");
}

window.onUsageStateUpdated = renderUsagePlanUI;
window.onQuotaBlocked = function (info) {
  openQuotaPlanModal(info || { reason: "QUOTA_EXCEEDED" });
};
