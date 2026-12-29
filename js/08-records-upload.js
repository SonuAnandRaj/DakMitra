// =========================================================
// 08-RECORDS-UPLOAD.JS — Edit, Delete, History, Manual/Bulk & Excel
// =========================================================

// --- IN-PLACE EDIT RECORD MODAL ---
let activeInlineEditRecord = null;

function formatOptionalInfoHintText(desc, mapUrl, isEditMode = false) {
  const hasDesc = Boolean(String(desc || "").trim());
  const hasMap = Boolean(String(mapUrl || "").trim());
  if (!hasDesc && !hasMap) {
    return "Add description or map link (optional)";
  }
  const suffix = isEditMode ? "saved — Edit" : "added";
  if (hasDesc && hasMap) return `Description & Map ${suffix}`;
  if (hasDesc) return `Description ${suffix}`;
  return `Map link ${suffix}`;
}

async function savePostOfficeDetailsDirect(postOfficeId, desc, mapUrl) {
  await ensureSupabaseReady();
  const { data, error } = await supabaseClient.rpc(
    "upsert_post_office_details",
    {
      p_post_office_id: Number(postOfficeId),
      p_description: desc || null,
      p_maps_url: mapUrl || null,
    }
  );
  if (error) throw error;

  const isDeleted = Boolean(data?.deleted);
  if (isDeleted) {
    if (typeof removeLocalPostOfficeDetail === "function") {
      removeLocalPostOfficeDetail(postOfficeId);
    }
  } else if (data?.row && typeof upsertLocalPostOfficeDetail === "function") {
    upsertLocalPostOfficeDetail({
      ...data.row,
      post_office_id: Number(postOfficeId),
    });
  }
  if (typeof scheduleSyncMetaCatchup === "function") {
    scheduleSyncMetaCatchup("post_office_details");
  }
  return { deleted: isDeleted, row: data?.row || null };
}

function setInlineEditInfoDrawerOpen(open) {
  const isOpen = Boolean(open);
  const toggleBtn = document.getElementById("inline-edit-info-toggle");
  const collapseEl = document.getElementById("inline-edit-info-collapse");
  if (toggleBtn) {
    toggleBtn.classList.toggle("is-open", isOpen);
    toggleBtn.setAttribute("aria-expanded", isOpen ? "true" : "false");
  }
  if (collapseEl) {
    collapseEl.classList.toggle("is-open", isOpen);
    collapseEl.setAttribute("aria-hidden", isOpen ? "false" : "true");
  }
}

function syncInlineEditInfoHintUI() {
  const toggleBtn = document.getElementById("inline-edit-info-toggle");
  const hintEl = document.getElementById("inline-edit-info-hint");
  const descVal = document.getElementById("inline-edit-info-desc")?.value || "";
  const mapVal = document.getElementById("inline-edit-info-map")?.value || "";
  const hasAny = Boolean(descVal.trim() || mapVal.trim());
  const isAlreadySaved = Boolean(
    activeInlineEditRecord &&
      (activeInlineEditRecord.oldDesc || activeInlineEditRecord.oldMapUrl) &&
      descVal.trim().replace(/\s+/g, " ") === activeInlineEditRecord.oldDesc &&
      mapVal.trim() === activeInlineEditRecord.oldMapUrl
  );

  if (toggleBtn) toggleBtn.classList.toggle("has-info", hasAny);
  if (hintEl) {
    hintEl.textContent = formatOptionalInfoHintText(
      descVal,
      mapVal,
      isAlreadySaved
    );
  }
}

function toggleInlineEditInfoDrawer() {
  const collapseEl = document.getElementById("inline-edit-info-collapse");
  if (!collapseEl) return;
  const willOpen = !collapseEl.classList.contains("is-open");
  setInlineEditInfoDrawerOpen(willOpen);
  if (navigator.vibrate) navigator.vibrate(14);
  if (willOpen) {
    setTimeout(() => {
      document.getElementById("inline-edit-info-desc")?.focus();
    }, 120);
  }
}

function handleInlineEditInfoInput() {
  syncInlineEditInfoHintUI();
  refreshInlineEditSaveBtnLabel();
}

function launchInlineEditGoogleMaps() {
  if (!activeInlineEditRecord) return;
  const typedRaw = (
    document.getElementById("inline-edit-info-map")?.value || ""
  ).trim();
  if (typedRaw) {
    const parsed = normalizePoMapInput(typedRaw);
    if (parsed.ok && parsed.value) {
      window.open(parsed.value, "_blank", "noopener,noreferrer");
      return;
    }
  }
  const curPin =
    document.getElementById("inline-edit-pin")?.value.trim() ||
    activeInlineEditRecord.oldPin;
  const det = getPostOfficeDetail(activeInlineEditRecord.id);
  const { url } = resolvePoMapLaunchInfo({ Pin: curPin }, det);
  window.open(url, "_blank", "noopener,noreferrer");
}

function getInlineEditDirtyState() {
  if (!activeInlineEditRecord) {
    return { coreChanged: false, infoChanged: false };
  }
  const curAddr =
    document.getElementById("inline-edit-address")?.value.trim() || "";
  const curOff = getLockedOfficeInputValue("inline-edit-office");
  const curPin = document.getElementById("inline-edit-pin")?.value.trim() || "";
  const coreChanged =
    curAddr !== activeInlineEditRecord.oldAddress ||
    curOff !== activeInlineEditRecord.oldOffice ||
    curPin !== activeInlineEditRecord.oldPin;

  const curDesc =
    document
      .getElementById("inline-edit-info-desc")
      ?.value.trim()
      .replace(/\s+/g, " ") || "";
  const rawMap =
    document.getElementById("inline-edit-info-map")?.value.trim() || "";
  const parsedMap = normalizePoMapInput(rawMap);
  const effectiveMap = parsedMap.ok ? parsedMap.value : rawMap;

  const infoChanged =
    curDesc !== (activeInlineEditRecord.oldDesc || "") ||
    effectiveMap !== (activeInlineEditRecord.oldMapUrl || "");

  return { coreChanged, infoChanged };
}

function closeEditRecordModal() {
  document.getElementById("edit-record-modal-overlay").classList.remove("show");
  setInlineEditInfoDrawerOpen(false);
  closeAllDropdowns();
  activeInlineEditRecord = null;
}

function canDirectEditRecord(oldOfficeName, newOfficeName = oldOfficeName) {
  if (isCurrentUserAdmin || isCurrentUserSuperadmin) return true;
  if (typeof canAdminOffice !== "function") return false;
  const oldRec =
    typeof getDeliveryOfficeByName === "function"
      ? getDeliveryOfficeByName(oldOfficeName)
      : null;
  const newRec =
    typeof getDeliveryOfficeByName === "function"
      ? getDeliveryOfficeByName(newOfficeName)
      : null;
  return Boolean(
    oldRec && newRec && canAdminOffice(oldRec.id) && canAdminOffice(newRec.id)
  );
}

function getInlineSaveBtnDefaultHTML() {
  const { coreChanged, infoChanged } = getInlineEditDirtyState();
  let label;
  if (!coreChanged && infoChanged) {
    label = "Save Info";
  } else {
    const oldOff = activeInlineEditRecord?.oldOffice || "";
    const curOff = getLockedOfficeInputValue("inline-edit-office") || oldOff;
    label = canDirectEditRecord(oldOff, curOff)
      ? "Save Changes"
      : "Submit Edit";
  }
  return `
    ${DM_ICONS.save}
    <span>${label}</span>
  `;
}

function updateRecord(id, currentAddress, currentOffice, currentPin) {
  closeAllDirectoryActionTrays();
  window.ensureModalMounted?.("edit-record-modal-overlay");

  const safePin =
    !currentPin || currentPin === "null" || currentPin === "undefined"
      ? ""
      : String(currentPin).trim();
  const det =
    typeof getPostOfficeDetail === "function" ? getPostOfficeDetail(id) : null;

  activeInlineEditRecord = {
    id: id,
    oldAddress: currentAddress || "",
    oldOffice: currentOffice || "",
    oldPin: safePin,
    oldDesc: det?.description || "",
    oldMapUrl: det?.maps_url || "",
  };

  const addrInput = document.getElementById("inline-edit-address");
  const offInput = document.getElementById("inline-edit-office");
  const pinInput = document.getElementById("inline-edit-pin");
  const clearOffBtn = document.getElementById("inline-edit-office-clear");
  const descInput = document.getElementById("inline-edit-info-desc");
  const mapInput = document.getElementById("inline-edit-info-map");
  const saveBtn = document.getElementById("inline-edit-save-btn");
  const saveBtnContent = document.getElementById(
    "inline-edit-save-btn-content"
  );

  if (addrInput && addrInput.dataset.saveLabelBound !== "1") {
    addrInput.dataset.saveLabelBound = "1";
    addrInput.addEventListener("input", refreshInlineEditSaveBtnLabel);
  }

  addrInput.value = activeInlineEditRecord.oldAddress;
  setOfficeInputLocked(
    offInput,
    Boolean(activeInlineEditRecord.oldOffice),
    activeInlineEditRecord.oldOffice,
    clearOffBtn
  );
  pinInput.value = activeInlineEditRecord.oldPin;

  if (descInput) descInput.value = activeInlineEditRecord.oldDesc;
  if (mapInput) {
    mapInput.value = activeInlineEditRecord.oldMapUrl;
    window.syncInputClearButton?.(mapInput);
  }
  setInlineEditInfoDrawerOpen(false);
  syncInlineEditInfoHintUI();

  saveBtn.classList.remove("is-loading", "is-success");
  saveBtn.disabled = false;
  saveBtnContent.innerHTML = getInlineSaveBtnDefaultHTML();

  document.getElementById("edit-record-modal-overlay").classList.add("show");
  setTimeout(() => addrInput.focus(), 140);
}

function applyLocalRecordEdit(id, newAddress, officeRec) {
  upsertLocalPostOffice({
    id: id,
    Address: newAddress,
    office_id: officeRec.id,
    Office: officeRec.office_name,
    Pin: officeRec.pin,
  });
}

async function saveInlineEditInfoOnly(recordId, nextDesc, nextUrl) {
  const saveBtn = document.getElementById("inline-edit-save-btn");
  const saveBtnContent = document.getElementById(
    "inline-edit-save-btn-content"
  );

  if (saveBtn) {
    saveBtn.classList.add("is-loading");
    saveBtn.disabled = true;
  }
  if (saveBtnContent) {
    saveBtnContent.innerHTML = `<div class="btn-spinner"></div><span>Saving Info...</span>`;
  }

  try {
    if (!(await ensureOnline("Connect to internet to save changes."))) {
      throw new Error("No internet connection.");
    }
    let targetId = recordId;
    if (
      typeof isBasePackRecord === "function" &&
      isBasePackRecord(targetId) &&
      typeof promoteBasePackPostOffice === "function"
    ) {
      const liveRow = await promoteBasePackPostOffice(targetId);
      targetId = liveRow.id;
    }
    const res = await savePostOfficeDetailsDirect(targetId, nextDesc, nextUrl);
    showToast(
      res.deleted ? "🗑️ Info details cleared!" : "✅ Info details saved!",
      "success"
    );
    closeEditRecordModal();
  } catch (err) {
    if (isNetworkError(err)) {
      showOfflineToast("Connect to internet to save changes.", true);
    } else {
      showToast(`⚠️ ${err?.message || "Could not save info."}`, "warning");
    }
  } finally {
    if (saveBtn) {
      saveBtn.classList.remove("is-loading", "is-success");
      saveBtn.disabled = false;
    }
    if (saveBtnContent) {
      saveBtnContent.innerHTML = getInlineSaveBtnDefaultHTML();
    }
  }
}

function saveInlineEditRecord() {
  const saveBtn = document.getElementById("inline-edit-save-btn");
  if (saveBtn?.classList.contains("is-loading")) return;
  if (!activeInlineEditRecord) return;

  if (!navigator.onLine) {
    showOfflineToast("Connect to internet to save changes.", true);
    return;
  }

  closeAllDropdowns();

  const newAddress = document
    .getElementById("inline-edit-address")
    .value.trim();
  const newOfficeInput = getLockedOfficeInputValue("inline-edit-office");

  const nextDesc =
    document
      .getElementById("inline-edit-info-desc")
      ?.value.trim()
      .replace(/\s+/g, " ") || "";
  const rawMapVal =
    document.getElementById("inline-edit-info-map")?.value || "";
  const parsedMap = normalizePoMapInput(rawMapVal);
  if (!parsedMap.ok) {
    setInlineEditInfoDrawerOpen(true);
    setTimeout(() => {
      document.getElementById("inline-edit-info-map")?.focus();
    }, 80);
    return showToast(`⚠️ ${parsedMap.error}`, "warning");
  }
  const nextUrl = parsedMap.value;
  const infoChanged =
    nextDesc !== (activeInlineEditRecord.oldDesc || "") ||
    nextUrl !== (activeInlineEditRecord.oldMapUrl || "");

  if (!newAddress) {
    return showToast("⚠️ Address is required.", "warning");
  }
  if (!newOfficeInput) {
    return showToast(
      "⚠️ Please select a Delivery Office from the dropdown list.",
      "warning"
    );
  }

  const officeRec =
    typeof getDeliveryOfficeByName === "function"
      ? getDeliveryOfficeByName(newOfficeInput)
      : null;
  if (!officeRec || officeRec.is_home_hub) {
    return showToast(
      `⚠️ Unknown Delivery Office "${newOfficeInput}". Please select a delivery office from the list.`,
      "warning"
    );
  }

  const newOffice = officeRec.office_name;
  const newPin = String(officeRec.pin ?? "");

  if (isSelfParentOfficeRow(newAddress, newOffice)) {
    return showToast(
      "ℹ️ Parent HO/SO is already shown as the office header. Tap 👥 Staff there instead."
    );
  }

  const coreChanged =
    newAddress !== activeInlineEditRecord.oldAddress ||
    newOffice !== activeInlineEditRecord.oldOffice ||
    newPin !== activeInlineEditRecord.oldPin;

  if (!coreChanged && !infoChanged) {
    closeEditRecordModal();
    return showToast("No changes made.");
  }

  // Info-only change: save directly in 1 tap (bypasses Approvals, History & Confirm dialog)
  if (!coreChanged && infoChanged) {
    saveInlineEditInfoOnly(activeInlineEditRecord.id, nextDesc, nextUrl);
    return;
  }

  const recordSnapshot = { ...activeInlineEditRecord };
  const infoDraft = infoChanged ? { desc: nextDesc, mapUrl: nextUrl } : null;
  const analysis = analyzeUploadEntries(
    [{ address: newAddress, office: newOffice, pin: newPin, priority: 0 }],
    { excludeId: recordSnapshot.id }
  );
  const sameDupItem = analysis.sameOfficeDupItems[0] || null;
  const liveRow = (cachedPostOffices || []).find(
    (r) => String(r.id) === String(recordSnapshot.id)
  );
  const willVerifyOnSave = isUnverifiedRecord(liveRow);

  const sameDupWarningHtml = sameDupItem
    ? `<div class="confirm-callout is-warning">
         ⚠️ <strong>Similar entry already exists in ${escapeHTML(
           newOffice
         )}:</strong> "${escapeHTML(
        sameDupItem.sameOfficeMatchName
      )}". Double-check to avoid creating a duplicate.
       </div>`
    : "";

  const verifyNoteHtml = willVerifyOnSave
    ? `<div class="confirm-callout is-info">✅ Saving this edit will also mark this record as <b>Verified</b>.</div>`
    : "";

  const infoNoteHtml = infoDraft
    ? `<div class="confirm-callout is-info">ℹ️ Description / Map link will save directly (outside Approvals &amp; History).</div>`
    : "";

  const bodyHtml = `
    <div class="confirm-hero-box">
      ${renderConfirmDiffLine("📮", recordSnapshot.oldAddress, newAddress)}
      ${renderConfirmDiffLine("🏢", recordSnapshot.oldOffice, newOffice)}
      ${renderConfirmDiffLine("📍", recordSnapshot.oldPin, newPin)}
    </div>

    ${sameDupWarningHtml}
    ${buildSameOfficeVariantWarningHTML(analysis)}
    ${buildCrossOfficeWarningHTML(analysis)}
    ${verifyNoteHtml}
    ${infoNoteHtml}
    ${buildUploadDestinationHTML(
      canDirectEditRecord(recordSnapshot.oldOffice, newOffice)
    )}
  `;

  const isEffEditAdmin = canDirectEditRecord(
    recordSnapshot.oldOffice,
    newOffice
  );

  showCustomConfirm(
    isEffEditAdmin ? "Confirm Record Edit" : "Submit Record Edit?",
    "Review the changes below before saving.",
    isEffEditAdmin ? "Save Changes" : "Submit Edit",
    () => {
      executeInlineEditSave({
        recordSnapshot,
        newAddress,
        officeRec,
        infoDraft,
      });
    },
    { tone: "primary", bodyHtml }
  );
}

async function executeInlineEditSave({
  recordSnapshot,
  newAddress,
  officeRec,
  infoDraft = null,
}) {
  const snap = { ...recordSnapshot };
  const addrDraft = newAddress;
  const offDraft = { ...officeRec };
  const editedId = snap.id;
  const newOffice = offDraft.office_name;
  const isDirect = canDirectEditRecord(snap.oldOffice, newOffice);

  // Close edit modal immediately so user can continue working
  closeEditRecordModal();

  let resolvedId = editedId;
  let resolvedOff = offDraft;
  let coreSaved = false;
  let infoSaved = !infoDraft;

  runBackgroundJob({
    label: isDirect
      ? `Saving "${addrDraft}"...`
      : `Submitting edit for "${addrDraft}"...`,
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

      if (
        typeof isBasePackRecord === "function" &&
        isBasePackRecord(resolvedId) &&
        typeof promoteBasePackPostOffice === "function"
      ) {
        const liveRow = await promoteBasePackPostOffice(resolvedId);
        resolvedId = liveRow.id;
      }

      if (
        typeof isBasePackDeliveryOffice === "function" &&
        isBasePackDeliveryOffice(resolvedOff) &&
        typeof ensureDeliveryOfficeProvisioned === "function"
      ) {
        resolvedOff = await ensureDeliveryOfficeProvisioned(resolvedOff);
      }

      if (!coreSaved) {
        const reqData = {
          post_office_id: resolvedId,
          action_type: "EDIT",
          proposed_data: {
            Address: addrDraft,
            office_id: resolvedOff.id,
            Office: resolvedOff.office_name,
            Pin: resolvedOff.pin,
          },
          original_data: {
            Address: snap.oldAddress,
            Office: snap.oldOffice,
            Pin: snap.oldPin || null,
          },
          requested_by: session.user.id,
        };

        if (isDirect) {
          const { error } = await supabaseClient.rpc("admin_direct_submit", {
            request_payloads: [reqData],
          });
          if (error) throw error;

          applyLocalRecordEdit(resolvedId, addrDraft, resolvedOff);
          invalidateApprovalsCache();
          highlightUpdatedRecord(resolvedId);
        } else {
          const { error } = await supabaseClient
            .from("edit_requests")
            .insert([reqData]);
          if (error) throw error;

          invalidateApprovalsCache();
        }
        coreSaved = true;
      }

      if (infoDraft && !infoSaved) {
        await savePostOfficeDetailsDirect(
          resolvedId,
          infoDraft.desc,
          infoDraft.mapUrl
        );
        infoSaved = true;
      }

      showToast(
        isDirect
          ? "✨ Changes saved instantly!"
          : infoDraft
          ? "✅ Edit submitted & info saved!"
          : "✅ Edit request submitted for approval!"
      );
    },
    restore: () => {
      updateRecord(snap.id, snap.oldAddress, snap.oldOffice, snap.oldPin);
      const addrInput = document.getElementById("inline-edit-address");
      const offInput = document.getElementById("inline-edit-office");
      const pinInput = document.getElementById("inline-edit-pin");
      const clearOffBtn = document.getElementById("inline-edit-office-clear");
      if (addrInput) addrInput.value = addrDraft;
      setOfficeInputLocked(offInput, true, newOffice, clearOffBtn);
      if (pinInput) pinInput.value = String(offDraft.pin ?? "");
      if (infoDraft) {
        const descInput = document.getElementById("inline-edit-info-desc");
        const mapInput = document.getElementById("inline-edit-info-map");
        if (descInput) descInput.value = infoDraft.desc || "";
        if (mapInput) {
          mapInput.value = infoDraft.mapUrl || "";
          window.syncInputClearButton?.(mapInput);
        }
        setInlineEditInfoDrawerOpen(true);
        syncInlineEditInfoHintUI();
      }
      refreshInlineEditSaveBtnLabel();
      showToast("↩️ Restored your edit draft.", "info");
    },
  });
}

function highlightUpdatedRecord(id) {
  const safeId = CSS.escape(String(id));
  document.querySelectorAll(`[data-record-id="${safeId}"]`).forEach((el) => {
    el.classList.remove("record-updated-flash");
    void el.offsetWidth;
    el.classList.add("record-updated-flash");
    setTimeout(() => el.classList.remove("record-updated-flash"), 1200);
  });
}

// --- DELETE SINGLE RECORD ---
function deleteRecord(id) {
  if (typeof isBasePackRecord === "function" && isBasePackRecord(id)) {
    closeAllDirectoryActionTrays();
    return showToast(
      "ℹ️ Base-pack addresses can't be deleted directly — edit or move them instead.",
      "info"
    );
  }
  const liveRec = (cachedPostOffices || []).find(
    (r) => String(r.id) === String(id)
  );
  const isEffDelAdmin = Boolean(
    isCurrentUserAdmin ||
      (liveRec &&
        typeof canAdminOffice === "function" &&
        canAdminOffice(liveRec.office_id))
  );

  let title = "Request Deletion?";
  let message =
    "This will submit a deletion request to the community for approval. Continue?";
  let btnText = "Request Delete";

  if (isEffDelAdmin) {
    title = "Admin: Force Delete?";
    message =
      "As an Admin, this deletion will be applied immediately without requiring community votes. Continue?";
    btnText = "Delete Instantly";
  }

  showCustomConfirm(title, message, btnText, () => {
    closeAllDirectoryActionTrays();
    const recLabel = liveRec?.Address ? `"${liveRec.Address}"` : "record";

    runBackgroundJob({
      label: isEffDelAdmin
        ? `Deleting ${recLabel}...`
        : `Submitting delete request for ${recLabel}...`,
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

        const reqData = {
          post_office_id: id,
          action_type: "DELETE",
          proposed_data: {},
          requested_by: session.user.id,
        };

        if (isEffDelAdmin) {
          const { error } = await supabaseClient.rpc("admin_direct_submit", {
            request_payloads: [reqData],
          });
          if (error) throw error;
          removeLocalPostOffice(id);
          showToast("🗑️ Admin: Record deleted instantly.");
        } else {
          const { error } = await supabaseClient
            .from("edit_requests")
            .insert(reqData);
          if (error) throw error;
          showToast("📝 Deletion request submitted for approval.");
        }
        invalidateApprovalsCache();
      },
    });
  });
}

// --- RECORD HISTORY AUDIT MODAL ---
const historyEntriesById = new Map();

function closeHistoryModal() {
  document.getElementById("history-modal-overlay").classList.remove("show");
}

async function viewHistory(postOfficeId) {
  closeAllDirectoryActionTrays();
  window.ensureModalMounted?.("history-modal-overlay");
  const contentDiv = document.getElementById("history-modal-content");
  contentDiv.innerHTML = `<ul class="list-container"><li class="list-empty">Fetching records...</li></ul>`;
  document.getElementById("history-modal-overlay").classList.add("show");

  if (
    typeof isBasePackRecord === "function" &&
    isBasePackRecord(postOfficeId)
  ) {
    contentDiv.innerHTML = `<ul class="list-container"><li class="list-empty">📦 Offline Base Pack record — no edit history yet. Full audit history starts once verified or edited.</li></ul>`;
    return;
  }

  const showCachedHistoryFallback = () => {
    showOfflineToast("Showing cached history.");
    let savedHistory = "";
    try {
      const raw = localStorage.getItem("dakmitra_history_" + postOfficeId);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object" && parsed.html) {
          savedHistory = parsed.html;
          if (Array.isArray(parsed.entries)) {
            parsed.entries.forEach((log) => {
              if (log && log.id) {
                historyEntriesById.set(String(log.id), log);
              }
            });
          }
        } else {
          savedHistory = raw;
        }
      }
    } catch (_) {}
    contentDiv.innerHTML =
      savedHistory ||
      `<ul class="list-container"><li class="list-empty">📴 No internet connection. No cached history for this record.</li></ul>`;
  };

  if (!navigator.onLine) {
    showCachedHistoryFallback();
    return;
  }

  try {
    await ensureSupabaseReady();
    const { data, error } = await supabaseClient
      .from("post_offices_history")
      .select("*")
      .eq("post_office_id", postOfficeId)
      .order("changed_at", { ascending: false });

    if (error) throw error;

    if (!data || data.length === 0) {
      contentDiv.innerHTML = `<ul class="list-container"><li class="list-empty">No history recorded for this entry yet.</li></ul>`;
      return;
    }

    // Collect unique user IDs and upload batch IDs
    historyEntriesById.clear();
    const userIdsToFetch = new Set();
    const batchIdsToFetch = new Set();
    data.forEach((log) => {
      if (log.id) historyEntriesById.set(String(log.id), log);
      if (log.changed_by) userIdsToFetch.add(log.changed_by);
      if (log.approved_by) userIdsToFetch.add(log.approved_by);
      if (log.reverted_by) userIdsToFetch.add(log.reverted_by);
      const bId = log.new_data?.batch_id || log.old_data?.batch_id;
      if (bId) batchIdsToFetch.add(String(bId));
      if (log.new_data?.verification_batch_id) {
        batchIdsToFetch.add(String(log.new_data.verification_batch_id));
      }
      if (log.new_data?.reverted_batch_id) {
        batchIdsToFetch.add(String(log.new_data.reverted_batch_id));
      }
    });

    const profilesMap = {};
    if (userIdsToFetch.size > 0) {
      const { data: profileData, error: profileErr } = await supabaseClient.rpc(
        "get_public_profiles_by_ids",
        {
          user_ids: Array.from(userIdsToFetch),
        }
      );
      if (profileErr) throw profileErr;
      if (Array.isArray(profileData)) {
        profileData.forEach((p) => {
          profilesMap[p.id] = p;
        });
      }
    }

    const batchesMap = {};
    if (batchIdsToFetch.size > 0) {
      const { data: batchData } = await supabaseClient
        .from("upload_batches")
        .select(
          "id, upload_type, description, file_name, target_office, row_count, reverted_at, reference_path, reference_name, reference_mime, reference_size, reference_sha256"
        )
        .in("id", Array.from(batchIdsToFetch));
      if (Array.isArray(batchData)) {
        batchData.forEach((b) => {
          batchesMap[b.id] = b;
        });
      }
    }

    const livePoRow = (cachedPostOffices || []).find(
      (r) => String(r.id) === String(postOfficeId)
    );
    const latestLog = data[0];
    const latestIsDeleted =
      latestLog?.action === "DELETE"
        ? true
        : latestLog?.new_data && "is_deleted" in latestLog.new_data
        ? Boolean(latestLog.new_data.is_deleted)
        : !livePoRow;
    const canAdminUndo = Boolean(isCurrentUserAdmin || isCurrentUserSuperadmin);

    let html = `<div style="display: flex; flex-direction: column; gap: 12px; margin-top: 10px;">`;

    data.forEach((log) => {
      const dateStr = new Date(log.changed_at).toLocaleString("en-IN", {
        dateStyle: "medium",
        timeStyle: "short",
      });

      const reqProfile = log.changed_by ? profilesMap[log.changed_by] : null;
      const appProfile = log.approved_by ? profilesMap[log.approved_by] : null;

      const requesterName = reqProfile?.name || "System / Direct Upload";
      const requesterId = reqProfile?.employee_id || "No ID";
      const requesterLink = renderUserProfileLink(
        log.changed_by,
        requesterName
      );

      let approverHtml = "";
      if (appProfile) {
        const approverId = appProfile.employee_id || "No ID";
        const approverLink = renderUserProfileLink(
          log.approved_by,
          appProfile.name
        );
        if (appProfile.is_admin) {
          approverHtml = `
            <div style="font-size: 12px; color: var(--success-text); margin-top: 4px;">
              ✅ <b>Admin Approved</b> (Approved by: ${approverLink} - ${escapeHTML(
            approverId
          )})
            </div>`;
        } else if (appProfile.is_office_admin) {
          approverHtml = `
            <div style="font-size: 12px; color: var(--success-text); margin-top: 4px;">
              🛡️ <b>Office Admin Approved</b> (Approved by: ${approverLink} - ${escapeHTML(
            approverId
          )})
            </div>`;
        } else {
          approverHtml = `
            <div style="font-size: 12px; color: var(--primary); margin-top: 4px;">
              👥 <b>Community Approved</b> (Final vote by: ${approverLink} - ${escapeHTML(
            approverId
          )})
            </div>`;
        }
      }

      let actionBadge = "";
      let changesHtml = "";

      const formatField = (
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

        const oldHtml = linkTargets
          ? renderDirectoryLink(
              sOld,
              linkTargets.oldOffice,
              linkTargets.oldPin,
              "is-muted"
            )
          : escapeHTML(sOld);

        const newHtml = linkTargets
          ? renderDirectoryLink(sNew, linkTargets.newOffice, linkTargets.newPin)
          : escapeHTML(sNew);

        if (sOld !== sNew) {
          return `<div style="margin-bottom: 4px;">${prefix} <span style="text-decoration:line-through; color:var(--text-light);">${oldHtml}</span> ➡️ <b>${newHtml}</b></div>`;
        }
        return `<div style="margin-bottom: 4px;">${prefix} ${newHtml}</div>`;
      };

      const formatPrioTier = (prioVal, addrStr) => {
        if (detectOfficeType(addrStr)) {
          return Number(prioVal) >= 1 ? "📮 Office ⚡" : "📮 Office";
        }
        const p = Number(prioVal);
        if (p >= 1) return "⚡ Priority";
        if (p === -1) return "⚠️ Unverified";
        return "✅ Verified";
      };

      const isRevertLog = Boolean(log.new_data?.is_revert);
      const isVerificationLog =
        log.action === "UPDATE" && Boolean(log.new_data?.is_verification_event);
      const verEventType = String(log.new_data?.verification_event_type || "");
      const verSource = String(log.new_data?.verification_source || "");
      const verUploadMethod = String(
        log.new_data?.verification_upload_method || "bulk_same_office"
      );
      const uploadedAddr = String(log.new_data?.uploaded_address || "").trim();
      const verNote = String(log.new_data?.verification_note || "").trim();
      const revertAction = String(log.new_data?.revert_action || "");
      const revertLogReason = log.new_data?.revert_reason || "";
      const revertedBatchId = log.new_data?.reverted_batch_id || "";
      const oldDel = Boolean(log.old_data?.is_deleted);
      const newDel = Boolean(log.new_data?.is_deleted);

      if (log.action === "INSERT") {
        actionBadge = `<span class="badge" style="background:#dcfce7;color:#166534; padding: 4px 8px; font-size: 12px;">➕ CREATED</span>`;
        const newOff = log.new_data?.Office || log.new_data?.office || "";
        const newPin = log.new_data?.Pin ?? log.new_data?.pin ?? "";
        changesHtml = `
          <div style="margin-bottom: 4px;"><b>${escapeHTML(
            log.new_data?.Address
          )}</b></div>
          <div style="margin-bottom: 4px;">🏢 ${renderDirectoryLink(
            newOff || "Unknown Office",
            newOff,
            newPin
          )}</div>
          <div>📍 ${renderDirectoryLink(newPin || "N/A", newOff, newPin)}</div>
        `;
      } else if (log.action === "UPDATE") {
        if (isRevertLog) {
          const revertBadgeMap = {
            UNDO_ADD: `<span class="badge dm-revert-pill">↩️ UNDO ADD</span>`,
            UNDO_EDIT: `<span class="badge dm-revert-pill">↩️ UNDO EDIT</span>`,
            UNDO_DELETE: `<span class="badge" style="background:var(--success-bg);color:var(--success-text); padding: 4px 8px; font-size: 12px;">♻️ RESTORED</span>`,
            UNDO_BATCH: `<span class="badge dm-revert-pill">📦 UNDO BATCH</span>`,
            UNDO_RESTORE: `<span class="badge dm-revert-pill">↩️ UNDO RESTORE</span>`,
            UNDO_VERIFY: `<span class="badge dm-revert-pill">↩️ UNDO VERIFY</span>`,
            UNDO_UNVERIFY: `<span class="badge" style="background:var(--success-bg);color:var(--success-text); padding: 4px 8px; font-size: 12px;">✅ RE-VERIFIED</span>`,
          };
          actionBadge =
            revertBadgeMap[revertAction] ||
            `<span class="badge dm-revert-pill">↩️ REVERTED</span>`;
        } else if (isVerificationLog) {
          const verifyBadgeMap = {
            BATCH_VERIFY: `<span class="badge" style="background:var(--success-bg);color:var(--success-text); padding: 4px 8px; font-size: 12px;">✅ VERIFIED BY BATCH</span>`,
            BATCH_VERIFY_PRIORITY: `<span class="badge" style="background:var(--success-bg);color:var(--success-text); padding: 4px 8px; font-size: 12px;">✅ VERIFIED &amp; ⚡ PRIORITY</span>`,
            BATCH_PRIORITY: `<span class="badge fb-pill-feature" style="padding: 4px 8px; font-size: 12px;">⚡ PRIORITY VIA BATCH</span>`,
            BATCH_UPGRADE: `<span class="badge badge-primary" style="padding: 4px 8px; font-size: 12px;">📮 UPGRADED BY BATCH</span>`,
            BATCH_REFERENCE: `<span class="badge badge-primary" style="padding: 4px 8px; font-size: 12px;">📎 REFERENCED BY BATCH</span>`,
            MANUAL_VERIFY: `<span class="badge" style="background:var(--success-bg);color:var(--success-text); padding: 4px 8px; font-size: 12px;">✅ VERIFIED</span>`,
            MANUAL_UNVERIFY: `<span class="badge dm-revert-pill">↩️ UNVERIFIED</span>`,
            DUPLICATE_REVIEW_VERIFY: `<span class="badge" style="background:var(--success-bg);color:var(--success-text); padding: 4px 8px; font-size: 12px;">✅ VERIFIED (DUPLICATE REVIEW)</span>`,
          };
          actionBadge =
            verifyBadgeMap[verEventType] ||
            `<span class="badge" style="background:var(--success-bg);color:var(--success-text); padding: 4px 8px; font-size: 12px;">✅ VERIFIED</span>`;
        } else if (!oldDel && newDel) {
          actionBadge = `<span class="badge" style="background:#fee2e2;color:#991b1b; padding: 4px 8px; font-size: 12px;">🗑️ DELETED</span>`;
        } else if (oldDel && !newDel) {
          actionBadge = `<span class="badge" style="background:#dcfce7;color:#166534; padding: 4px 8px; font-size: 12px;">♻️ RESTORED</span>`;
        } else {
          actionBadge = `<span class="badge" style="background:#fef9c3;color:#854d0e; padding: 4px 8px; font-size: 12px;">✏️ EDITED</span>`;
        }

        const oldD = log.old_data || {};
        const newD = log.new_data || {};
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
          formatField(
            oldD.Address || oldD.address,
            newD.Address || newD.address,
            "📮",
            "Unknown Address"
          ) +
          formatField(oldOff, newOff, "🏢", "Unknown Office", linkTargets) +
          formatField(oldPin, newPin, "📍", "N/A", linkTargets);

        if (oldDel !== newDel) {
          changesHtml += `<div style="margin-top: 8px;"><b>Status:</b> ${
            newDel ? "Marked as Deleted 🗑️" : "Restored ♻️"
          }</div>`;
        } else if (
          (isVerificationLog || isRevertLog) &&
          oldD.priority !== undefined &&
          newD.priority !== undefined &&
          Number(oldD.priority) !== Number(newD.priority)
        ) {
          changesHtml += `<div style="margin-top: 6px;"><b>Status:</b> ${formatPrioTier(
            oldD.priority,
            oldD.Address
          )} ➡️ <b>${formatPrioTier(newD.priority, newD.Address)}</b></div>`;
        }

        if (
          isVerificationLog &&
          uploadedAddr &&
          uploadedAddr.toLowerCase() !==
            String(newD.Address || "")
              .trim()
              .toLowerCase()
        ) {
          changesHtml += `<div style="margin-top: 4px; font-size: 12px; color: var(--text-light);">🔤 Matched uploaded spelling: <b>${escapeHTML(
            uploadedAddr
          )}</b></div>`;
        }

        if (isVerificationLog && verNote) {
          changesHtml += `<div class="dm-batch-note" style="margin-top: 6px;">📝 ${escapeHTML(
            verNote
          )}</div>`;
        }

        if (isRevertLog && revertedBatchId) {
          changesHtml += `<div style="margin-top: 6px;">📦 Batch: <span class="dm-batch-id-pill">${escapeHTML(
            revertedBatchId
          )}</span></div>`;
        }
        if (isRevertLog && revertLogReason) {
          changesHtml += `<div class="dm-revert-box">📝 Reason: ${escapeHTML(
            revertLogReason
          )}</div>`;
        }
      } else if (log.action === "DELETE") {
        actionBadge = `<span class="badge" style="background:#fee2e2;color:#991b1b; padding: 4px 8px; font-size: 12px;">🗑️ DELETED</span>`;
        const oldOff = log.old_data?.Office || log.old_data?.office || "";
        const oldPin = log.old_data?.Pin ?? log.old_data?.pin ?? "";
        changesHtml = `
          <div style="text-decoration: line-through; color: var(--text-light); margin-bottom: 4px;"><b>${escapeHTML(
            log.old_data?.Address
          )}</b></div>
          <div style="text-decoration: line-through; color: var(--text-light); margin-bottom: 4px;">🏢 ${renderDirectoryLink(
            oldOff || "Unknown Office",
            oldOff,
            oldPin,
            "is-muted"
          )}</div>
          <div style="text-decoration: line-through; color: var(--text-light);">📍 ${renderDirectoryLink(
            oldPin || "N/A",
            oldOff,
            oldPin,
            "is-muted"
          )}</div>
          <div style="margin-top: 8px; color: #991b1b; font-weight: 600;">Record was permanently deleted.</div>
        `;
      }

      const uploadMethod = log.new_data?.upload_method || "manual";
      const verBatchId = isVerificationLog
        ? log.new_data?.verification_batch_id || null
        : null;
      const batchId =
        log.action === "INSERT" ? log.new_data?.batch_id || null : verBatchId;
      const batchInfo = batchId ? batchesMap[batchId] || null : null;
      const isBulkExcelUpload =
        log.action === "INSERT" && uploadMethod === "excel_bulk";
      const isManualBulkUpload =
        log.action === "INSERT" &&
        (uploadMethod === "bulk_same_office" || uploadMethod === "quick_add");

      const batchPillHtml = batchId
        ? `<span class="dm-batch-id-pill">${escapeHTML(batchId)}</span>`
        : "";
      const batchMetaParts = [];
      if (batchInfo?.file_name) {
        batchMetaParts.push(`📄 ${escapeHTML(batchInfo.file_name)}`);
      }
      if (batchInfo?.row_count > 0) {
        batchMetaParts.push(
          `${batchInfo.row_count} ${batchInfo.row_count === 1 ? "row" : "rows"}`
        );
      }
      const recordAddrForRef =
        log.new_data?.Address ||
        log.old_data?.Address ||
        livePoRow?.Address ||
        "";
      const batchRefBtnHtml =
        batchInfo?.reference_path &&
        typeof buildBatchReferenceButtonHTML === "function"
          ? buildBatchReferenceButtonHTML(batchInfo, {
              batchId,
              batchDescription: batchInfo.description || "",
              highlightPoId: postOfficeId,
              highlightAddress: recordAddrForRef,
              uploadedAddress: uploadedAddr || recordAddrForRef,
            })
          : "";

      const batchDetailsHtml =
        batchInfo?.description || batchMetaParts.length > 0 || batchRefBtnHtml
          ? `<div class="dm-batch-note">
               ${
                 batchInfo?.description
                   ? `<div>📝 ${escapeHTML(batchInfo.description)}</div>`
                   : ""
               }
               ${
                 batchMetaParts.length > 0
                   ? `<div style="font-size: 11px; color: var(--text-light); margin-top: ${
                       batchInfo?.description ? "3px" : "0"
                     };">${batchMetaParts.join(" • ")}</div>`
                   : ""
               }
               ${batchRefBtnHtml}
             </div>`
          : "";

      const bulkTypeLabel =
        uploadMethod === "quick_add"
          ? "⚡ Added via Directory Quick-Add"
          : "⚡ Added via Bulk Same-Office Upload";

      const verMethodLabel =
        verBatchId && verUploadMethod === "excel_bulk"
          ? `${DM_ICONS.excel} Matched via Excel Bulk Upload`
          : verBatchId && verUploadMethod === "quick_add"
          ? "⚡ Matched via Directory Quick-Add"
          : verBatchId
          ? "⚡ Matched via Bulk Same-Office Upload"
          : verSource === "single_verify"
          ? "✓ 1-Tap Verify"
          : verSource === "bulk_verify"
          ? verEventType === "MANUAL_UNVERIFY"
            ? "↩️ Directory Bulk Unverify"
            : "✓ Directory Bulk Verify"
          : verSource === "duplicate_review"
          ? "👯 Cross-Office Duplicate Review"
          : "📝 Matched via Manual Upload";

      const attributionHtml = isRevertLog
        ? `<div style="font-size: 12px; color: var(--text-light); margin-top: 12px; padding-top: 8px; border-top: 1px dashed var(--border);">
             <div>↩️ Undone by Admin ${requesterLink} (${escapeHTML(
            requesterId
          )})</div>
           </div>`
        : isVerificationLog
        ? `<div style="font-size: 12px; color: var(--text-light); margin-top: 12px; padding-top: 8px; border-top: 1px dashed var(--border);">
                <div style="color: var(--primary); margin-bottom: 4px;"><b>${verMethodLabel}</b>${batchPillHtml}</div>
                <div>👤 ${
                  verBatchId
                    ? "Uploaded by"
                    : verEventType === "MANUAL_UNVERIFY"
                    ? "Unverified by"
                    : "Verified by"
                }: ${requesterLink} (${escapeHTML(requesterId)})</div>
                ${
                  verBatchId || verSource === "manual_match" ? approverHtml : ""
                }
                ${batchDetailsHtml}
              </div>`
        : isBulkExcelUpload
        ? `<div style="font-size: 12px; color: var(--success-text); margin-top: 12px; padding-top: 8px; border-top: 1px dashed var(--border);">
                   <div>${
                     DM_ICONS.excel
                   } <b>Added via Excel Bulk Upload</b>${batchPillHtml}</div>
             <div style="color: var(--text-light); margin-top: 3px;">By Admin ${requesterLink} (${escapeHTML(
            requesterId
          )})</div>
             ${batchDetailsHtml}
           </div>`
        : `<div style="font-size: 12px; color: var(--text-light); margin-top: 12px; padding-top: 8px; border-top: 1px dashed var(--border);">
             ${
               isManualBulkUpload || batchId
                 ? `<div style="color: var(--primary); margin-bottom: 4px;"><b>${bulkTypeLabel}</b>${batchPillHtml}</div>`
                 : ""
             }
             <div>👤 Requested by: ${requesterLink} (${escapeHTML(
            requesterId
          )})</div>
             ${approverHtml}
             ${batchDetailsHtml}
           </div>`;

      let entryRevertedHtml = "";
      if (log.reverted_at) {
        const revProf = log.reverted_by ? profilesMap[log.reverted_by] : null;
        const revLink = log.reverted_by
          ? renderUserProfileLink(log.reverted_by, revProf?.name || "Admin")
          : `<b>Admin</b>`;
        const revDateStr = new Date(log.reverted_at).toLocaleString("en-IN", {
          dateStyle: "medium",
          timeStyle: "short",
        });
        entryRevertedHtml = `
          <div class="dm-revert-box">
            <div>↩️ <b>Already Undone by Admin:</b> ${revLink}${
          revProf?.employee_id ? ` (${escapeHTML(revProf.employee_id)})` : ""
        } • ${escapeHTML(revDateStr)}</div>
            ${
              log.revert_reason
                ? `<div style="margin-top: 3px;">📝 Reason: ${escapeHTML(
                    log.revert_reason
                  )}</div>`
                : ""
            }
          </div>`;
      }

      const adminBtns = [];
      if (canAdminUndo && batchId) {
        adminBtns.push(
          `<button type="button" class="dm-btn dm-btn-secondary dm-btn-sm" onclick="openBatchRefEditorFromHistory('${escapeForOnclick(
            batchId
          )}', '${escapeForOnclick(postOfficeId)}')">${
            batchInfo?.reference_path
              ? "✏️ Edit Batch / File"
              : "📎 Attach File / Note"
          }</button>`
        );
      }

      if (canAdminUndo && !isRevertLog && !log.reverted_at && log.id) {
        const safeLogIdJs = escapeForOnclick(log.id);

        if (log.action === "INSERT" && !latestIsDeleted) {
          adminBtns.push(
            `<button type="button" class="dm-btn dm-btn-danger-soft dm-btn-sm" onclick="undoHistoryEntry('${safeLogIdJs}')">↩️ Undo Add</button>`
          );
          if (batchId && !batchInfo?.reverted_at) {
            adminBtns.push(
              `<button type="button" class="dm-btn dm-btn-secondary dm-btn-sm" onclick="undoBatchFromHistory('${escapeForOnclick(
                batchId
              )}', '${escapeForOnclick(postOfficeId)}')">📦 Undo Batch</button>`
            );
          }
        } else if (isVerificationLog) {
          if (verEventType !== "BATCH_REFERENCE" && !latestIsDeleted) {
            if (verEventType === "MANUAL_UNVERIFY") {
              adminBtns.push(
                `<button type="button" class="dm-btn dm-btn-success-soft dm-btn-sm" onclick="undoHistoryEntry('${safeLogIdJs}')">↩️ Undo Unverify</button>`
              );
            } else if (Number(log.old_data?.priority) === -1) {
              adminBtns.push(
                `<button type="button" class="dm-btn dm-btn-danger-soft dm-btn-sm" onclick="undoHistoryEntry('${safeLogIdJs}')">↩️ Undo Verify</button>`
              );
            } else {
              adminBtns.push(
                `<button type="button" class="dm-btn dm-btn-danger-soft dm-btn-sm" onclick="undoHistoryEntry('${safeLogIdJs}')">↩️ Undo Upgrade</button>`
              );
            }
          }
        } else if (log.action === "UPDATE") {
          if (!oldDel && newDel && latestIsDeleted) {
            adminBtns.push(
              `<button type="button" class="dm-btn dm-btn-success-soft dm-btn-sm" onclick="undoHistoryEntry('${safeLogIdJs}')">♻️ Restore</button>`
            );
          } else if (oldDel && !newDel && !latestIsDeleted) {
            adminBtns.push(
              `<button type="button" class="dm-btn dm-btn-danger-soft dm-btn-sm" onclick="undoHistoryEntry('${safeLogIdJs}')">↩️ Undo Restore</button>`
            );
          } else if (oldDel === newDel && !latestIsDeleted) {
            adminBtns.push(
              `<button type="button" class="dm-btn dm-btn-danger-soft dm-btn-sm" onclick="undoHistoryEntry('${safeLogIdJs}')">↩️ Undo Edit</button>`
            );
          }
        }
      }

      const hasAdminDrawer = adminBtns.length > 0;
      const adminUndoActionsHtml = hasAdminDrawer
        ? `<div class="dm-card-admin-drawer">${adminBtns.join("")}</div>`
        : "";

      html += `
        <div class="history-entry-card ${isRevertLog ? "is-revert-log" : ""} ${
        hasAdminDrawer ? "dm-has-admin-actions" : ""
      }"${
        hasAdminDrawer ? ` onclick="toggleCardAdminActions(this, event)"` : ""
      }>
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; gap: 8px;">
            ${actionBadge}
            <span style="font-size: 12px; color: var(--text-light); font-weight: 600;">${dateStr}</span>
          </div>
          <div style="font-size: 14px; margin-bottom: 8px; color: var(--text); line-height: 1.4;">
            ${changesHtml}
          </div>
          ${attributionHtml}
          ${entryRevertedHtml}
          ${adminUndoActionsHtml}
        </div>
      `;
    });

    html += `</div>`;
    contentDiv.innerHTML = html;
    try {
      const historyKeys = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith("dakmitra_history_")) historyKeys.push(k);
      }
      const serializedPayload = JSON.stringify({ html, entries: data });
      if (historyKeys.length >= 25) {
        historyKeys
          .slice(0, historyKeys.length - 24)
          .forEach((k) => localStorage.removeItem(k));
      }
      localStorage.setItem(
        "dakmitra_history_" + postOfficeId,
        serializedPayload
      );
    } catch (_) {
      try {
        clearAllCachedRecordHistories();
        localStorage.setItem(
          "dakmitra_history_" + postOfficeId,
          JSON.stringify({ html, entries: data })
        );
      } catch (__) {}
    }
  } catch (err) {
    if (isNetworkError(err)) {
      showCachedHistoryFallback();
      return;
    }
    contentDiv.innerHTML = `<ul class="list-container"><li class="list-empty" style="color: red;">Error: ${escapeHTML(
      err.message
    )}</li></ul>`;
  }
}

function undoHistoryEntry(historyId) {
  if (!isCurrentUserAdmin && !isCurrentUserSuperadmin) {
    return showToast("🚫 Admin privileges required.", "warning");
  }
  if (!navigator.onLine) {
    showOfflineToast("Connect to internet to undo this change.", true);
    return;
  }

  const log = historyEntriesById.get(String(historyId));
  if (!log || log.reverted_at) return;

  const oldD = log.old_data || {};
  const newD = log.new_data || {};
  const oldDel = Boolean(oldD.is_deleted);
  const newDel = Boolean(newD.is_deleted);
  const liveRow = (cachedPostOffices || []).find(
    (r) => String(r.id) === String(log.post_office_id)
  );

  const curAddr = liveRow?.Address || newD.Address || oldD.Address || "";
  const curOff = liveRow?.Office || newD.Office || oldD.Office || "";
  const curPin = liveRow?.Pin ?? newD.Pin ?? oldD.Pin ?? "";

  let title = "Undo History Change?";
  let confirmBtnText = "Undo Change";
  let tone = "danger";
  let previewHtml = "";
  let driftWarningHtml = "";

  if (log.action === "INSERT") {
    title = "Undo Record Creation?";
    confirmBtnText = "Undo Add";
    tone = "danger";
    previewHtml = `
      <div class="confirm-hero-box">
        <div class="confirm-hero-office" style="text-decoration:line-through; color:#dc2626;">🗑️ ${escapeHTML(
          curAddr || "Unknown"
        )}</div>
        <div class="confirm-hero-meta">
          <span>🏢 ${escapeHTML(curOff || "Unknown")}</span>
          <span>•</span>
          <span>📍 ${escapeHTML(curPin || "N/A")}</span>
        </div>
      </div>`;

    if (
      liveRow &&
      newD.Address &&
      (liveRow.Address.toLowerCase() !== String(newD.Address).toLowerCase() ||
        (newD.Office &&
          liveRow.Office.toLowerCase() !== String(newD.Office).toLowerCase()))
    ) {
      driftWarningHtml = `
        <div class="confirm-callout is-warning">
          ⚠️ <strong>Edited After Creation:</strong> This record was modified later and is now <b>${escapeHTML(
            liveRow.Address
          )}</b> (${escapeHTML(liveRow.Office)}).
        </div>`;
    }
  } else if (log.action === "UPDATE" && !oldDel && newDel) {
    title = "Restore Deleted Record?";
    confirmBtnText = "Restore Address";
    tone = "verify";
    previewHtml = `
      <div class="confirm-hero-box">
        <div class="confirm-hero-office">♻️ ${escapeHTML(
          oldD.Address || curAddr || "Unknown"
        )}</div>
        <div class="confirm-hero-meta">
          <span>🏢 ${escapeHTML(oldD.Office || curOff || "Unknown")}</span>
          <span>•</span>
          <span>📍 ${escapeHTML(oldD.Pin ?? curPin ?? "N/A")}</span>
        </div>
      </div>`;
  } else if (log.action === "UPDATE" && oldDel && !newDel) {
    title = "Undo Restore (Delete Again)?";
    confirmBtnText = "Mark Deleted";
    tone = "danger";
    previewHtml = `
        <div class="confirm-hero-box">
          <div class="confirm-hero-office" style="text-decoration:line-through; color:#dc2626;">🗑️ ${escapeHTML(
            curAddr || "Unknown"
          )}</div>
          <div class="confirm-hero-meta">
            <span>🏢 ${escapeHTML(curOff || "Unknown")}</span>
            <span>•</span>
            <span>📍 ${escapeHTML(curPin || "N/A")}</span>
          </div>
        </div>`;
  } else if (log.action === "UPDATE" && Boolean(newD.is_verification_event)) {
    const tierLabel = (p, a) => {
      if (detectOfficeType(a))
        return Number(p) >= 1 ? "📮 Office ⚡" : "📮 Office";
      if (Number(p) >= 1) return "⚡ Priority";
      if (Number(p) === -1) return "⚠️ Unverified";
      return "✅ Verified";
    };
    const oldPrio = Number(oldD.priority ?? 0);
    const newPrio = Number(newD.priority ?? 0);
    const curPrio = liveRow ? Number(liveRow.priority ?? 0) : newPrio;

    if (oldPrio === -1) {
      title = "Undo Verification?";
      confirmBtnText = "Mark Unverified";
      tone = "danger";
    } else if (newPrio === -1) {
      title = "Undo Unverify?";
      confirmBtnText = "Restore Verified";
      tone = "verify";
    } else {
      title = "Undo Batch Upgrade?";
      confirmBtnText = "Revert Upgrade";
      tone = "priority";
    }

    const nameChanged =
      oldD.Address &&
      newD.Address &&
      String(oldD.Address).toLowerCase() !== String(newD.Address).toLowerCase();

    previewHtml = `
      <div class="confirm-hero-box">
        ${
          nameChanged
            ? renderConfirmDiffLine("📮", curAddr, oldD.Address)
            : `<div class="confirm-hero-office">📮 ${escapeHTML(
                curAddr || "Unknown"
              )}</div>`
        }
        <div class="confirm-hero-meta">
          <span>🏢 ${escapeHTML(curOff || "Unknown")}</span>
          <span>•</span>
          <span>📍 ${escapeHTML(curPin || "N/A")}</span>
        </div>
        ${renderConfirmDiffLine(
          "🏷️",
          tierLabel(curPrio, curAddr),
          tierLabel(oldPrio, oldD.Address || curAddr)
        )}
      </div>`;
  } else {
    title = "Revert to Earlier Version?";
    confirmBtnText = "Revert Edit";
    tone = "priority";
    previewHtml = `
    <div class="confirm-hero-box">
      ${renderConfirmDiffLine("📮", curAddr, oldD.Address || oldD.address)}
      ${renderConfirmDiffLine("🏢", curOff, oldD.Office || oldD.office)}
      ${renderConfirmDiffLine("📍", curPin, oldD.Pin ?? oldD.pin)}
    </div>`;

    if (
      liveRow &&
      newD.Address &&
      (liveRow.Address.toLowerCase() !== String(newD.Address).toLowerCase() ||
        (newD.Office &&
          liveRow.Office.toLowerCase() !== String(newD.Office).toLowerCase()))
    ) {
      driftWarningHtml = `
        <div class="confirm-callout is-warning">
          ⚠️ <strong>Newer Edits Exist:</strong> This record changed again after this edit. Reverting will overwrite those newer changes.
        </div>`;
    }
  }

  const bodyHtml = `
    ${previewHtml}
    ${driftWarningHtml}
    <div class="input-group" style="margin-bottom: 0;">
      <label for="history-undo-reason-input" style="font-size: 11.5px; margin-bottom: 5px;">Reason for Undo (Optional)</label>
      <input
        type="text"
        id="history-undo-reason-input"
        maxlength="200"
        placeholder="e.g. Incorrect edit / restore previous spelling"
        autocomplete="off"
        style="padding: 10px 12px; font-size: 13px;"
      />
    </div>
    <div class="confirm-callout is-info">
      🕒 <strong>Full Audit Preserved:</strong> Past entries stay untouched and this rollback is recorded as a new history entry.
    </div>
  `;

  let reasonDraft = "";
  showCustomConfirm(
    title,
    "Review what will change before reverting.",
    confirmBtnText,
    () => executeUndoHistoryEntry(historyId, reasonDraft),
    {
      tone,
      bodyHtml,
      onReady: ({ bodyEl }) => {
        const input = bodyEl?.querySelector("#history-undo-reason-input");
        if (input) {
          input.addEventListener("input", () => {
            reasonDraft = input.value.trim();
          });
        }
      },
    }
  );
}

async function executeUndoHistoryEntry(historyId, reason = "") {
  if (!isCurrentUserAdmin && !isCurrentUserSuperadmin) return;
  if (!(await ensureOnline("Connect to internet to undo this change."))) return;

  showToast("⏳ Undoing change...", "info");
  try {
    const { data, error } = await supabaseClient.rpc(
      "admin_undo_history_entry",
      {
        p_history_id: historyId,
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

    if (
      document.getElementById("view-approvals")?.classList.contains("active") &&
      typeof switchApprovalTab === "function"
    ) {
      switchApprovalTab(currentApprovalTab, true);
    }

    if (data?.post_office_id) {
      await viewHistory(data.post_office_id);
    }

    const toastMsg =
      data?.revert_action === "UNDO_DELETE"
        ? "♻️ Address restored & logged in history!"
        : data?.revert_action === "UNDO_ADD"
        ? "↩️ Address removed & logged in history!"
        : data?.revert_action === "UNDO_VERIFY"
        ? "↩️ Verification undone & logged in history!"
        : data?.revert_action === "UNDO_UNVERIFY"
        ? "✅ Address re-verified & logged in history!"
        : "↩️ Change reverted & logged in history!";
    showToast(toastMsg, "success");
  } catch (err) {
    alert("Could not undo change: " + err.message);
  }
}

function undoBatchFromHistory(batchId, postOfficeId) {
  if (typeof undoUploadBatch !== "function") return;
  undoUploadBatch(batchId, {
    onComplete: () => {
      if (
        postOfficeId &&
        document
          .getElementById("history-modal-overlay")
          ?.classList.contains("show")
      ) {
        viewHistory(postOfficeId);
      }
    },
  });
}

// --- MANUAL ENTRY ROWS ---
function getManualEntryRowHTML(rowNumber = 1) {
  return `
    <div class="manual-entry-row">
      <div class="manual-row-head">
        <span class="manual-row-badge">Record #${rowNumber}</span>
        <button
          type="button"
          class="dm-close-btn"
          style="width: 28px; height: 28px; font-size: 12px;"
          onclick="removeManualEntryRow(this)"
          title="Remove row"
          aria-label="Remove row"
        >✕</button>
      </div>

      <div class="manual-row-grid">
        <div class="input-group" style="text-align: left;">
          <label>Address</label>
          <div class="profile-input-wrapper">
            <svg class="field-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"></path>
              <polyline points="9 22 9 12 15 12 15 22"></polyline>
            </svg>
            <input
              type="search"
              class="manual-address"
              placeholder="Village, Mohalla, or BO"
              autocomplete="off"
              oninput="updateManualSubmitCount()"
            />
          </div>
        </div>

        <div class="input-group" style="text-align: left;">
          <label>Delivery Office</label>
          <div class="autocomplete-wrapper">
            <div class="profile-input-wrapper">
              <svg class="field-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <rect x="4" y="2" width="16" height="20" rx="2" ry="2"></rect>
                <path d="M9 22v-4h6v4"></path>
                <path d="M8 6h.01"></path>
                <path d="M16 6h.01"></path>
                <path d="M12 6h.01"></path>
                <path d="M12 10h.01"></path>
              </svg>
              <input
                type="search"
                class="manual-office"
                placeholder="Search & Select Office..."
                autocomplete="off"
                oninput="handleOfficeInput(this)"
                onfocus="handleOfficeInput(this)"
                onclick="handleOfficeInput(this)"
                onblur="scheduleOfficeBlurCleanup(this)"
                style="padding-right: 40px; width: 100%;"
              />
              <button
                type="button"
                class="clear-btn hidden"
                onpointerdown="event.preventDefault()"
                style="position: absolute; right: 6px; top: 50%; transform: translateY(-50%); width: 34px; height: 34px; padding: 0; margin: 0; z-index: 2;"
                onclick="clearOfficeInput(this)"
                title="Clear Office"
              >✕</button>
            </div>
            <div class="autocomplete-dropdown"></div>
          </div>
        </div>

        <div class="input-group" style="text-align: left;">
          <label>PIN Code</label>
          <div class="profile-input-wrapper">
            <svg class="field-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path>
              <circle cx="12" cy="10" r="3"></circle>
            </svg>
            <input
              type="text"
              class="manual-Pin"
              placeholder="Auto-filled from Office"
              autocomplete="off"
              readonly
            />
          </div>
        </div>
      </div>

      <div class="dm-opt-info-wrap">
        <button
          type="button"
          class="dm-opt-info-toggle"
          aria-expanded="false"
          onclick="toggleManualRowInfoDrawer(this)"
        >
          <span class="dm-opt-info-toggle-left">
            <span aria-hidden="true">ℹ️</span>
            <span class="dm-opt-info-hint-text">
              Add description or map link (optional)
            </span>
          </span>
          <span class="dm-opt-info-chev" aria-hidden="true">▾</span>
        </button>

        <div class="dm-opt-info-collapse" aria-hidden="true">
          <div class="dm-opt-info-inner">
            <div class="dm-opt-info-body">
              <div class="input-group" style="margin-bottom: 10px;">
                <label>📝 Description / Landmark (Max 250 chars)</label>
                <textarea
                  class="bulk-textarea dm-opt-info-textarea manual-info-desc"
                  maxlength="250"
                  placeholder="e.g. Near primary school, beat 2, 1.5 km east of SO..."
                  oninput="syncManualRowInfoHint(this)"
                ></textarea>
              </div>

              <div class="input-group" style="margin-bottom: 6px;">
                <label>🗺️ Google Maps Link / Coordinates</label>
                <input
                  type="search"
                  class="manual-info-map"
                  maxlength="600"
                  placeholder="https://maps.app.goo.gl/... or 25.1601, 82.5912"
                  autocomplete="off"
                  oninput="syncManualRowInfoHint(this)"
                />
              </div>

              <div class="dm-opt-info-note">
                Optional — saves to Address Info, away from Approvals &amp; History.
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  `;
}

function setManualRowInfoDrawerOpen(row, open) {
  if (!row) return;
  const isOpen = Boolean(open);
  const toggleBtn = row.querySelector(".dm-opt-info-toggle");
  const collapseEl = row.querySelector(".dm-opt-info-collapse");
  if (toggleBtn) {
    toggleBtn.classList.toggle("is-open", isOpen);
    toggleBtn.setAttribute("aria-expanded", isOpen ? "true" : "false");
  }
  if (collapseEl) {
    collapseEl.classList.toggle("is-open", isOpen);
    collapseEl.setAttribute("aria-hidden", isOpen ? "false" : "true");
  }
}

function toggleManualRowInfoDrawer(btnEl) {
  const row = btnEl?.closest(".manual-entry-row");
  const collapseEl = row?.querySelector(".dm-opt-info-collapse");
  if (!row || !collapseEl) return;
  const willOpen = !collapseEl.classList.contains("is-open");
  setManualRowInfoDrawerOpen(row, willOpen);
  if (navigator.vibrate) navigator.vibrate(14);
  if (willOpen) {
    setTimeout(() => {
      row.querySelector(".manual-info-desc")?.focus();
    }, 120);
  }
}

function syncManualRowInfoHint(elInRow) {
  const row = elInRow?.closest?.(".manual-entry-row") || elInRow;
  if (!row) return;
  const toggleBtn = row.querySelector(".dm-opt-info-toggle");
  const hintEl = row.querySelector(".dm-opt-info-hint-text");
  const descVal = row.querySelector(".manual-info-desc")?.value || "";
  const mapVal = row.querySelector(".manual-info-map")?.value || "";
  const hasAny = Boolean(descVal.trim() || mapVal.trim());
  if (toggleBtn) toggleBtn.classList.toggle("has-info", hasAny);
  if (hintEl) {
    hintEl.textContent = formatOptionalInfoHintText(descVal, mapVal, false);
  }
}

function renumberManualRows() {
  const rows = document.querySelectorAll(
    "#manual-entries-container .manual-entry-row"
  );
  rows.forEach((row, idx) => {
    const badge = row.querySelector(".manual-row-badge");
    if (badge) badge.textContent = `Record #${idx + 1}`;
  });
  updateManualSubmitCount();
}

function removeManualEntryRow(btnEl) {
  const container = document.getElementById("manual-entries-container");
  const row = btnEl?.closest(".manual-entry-row");
  if (!container || !row) return;

  const allRows = container.querySelectorAll(".manual-entry-row");
  if (allRows.length <= 1) {
    const addr = row.querySelector(".manual-address");
    const off = row.querySelector(".manual-office");
    const pin = row.querySelector(".manual-Pin");
    const clearBtn = row.querySelector(".clear-btn");
    const infoDesc = row.querySelector(".manual-info-desc");
    const infoMap = row.querySelector(".manual-info-map");
    if (addr) addr.value = "";
    setOfficeInputLocked(off, false, "", clearBtn);
    if (pin) pin.value = "";
    if (infoDesc) infoDesc.value = "";
    if (infoMap) {
      infoMap.value = "";
      window.syncInputClearButton?.(infoMap);
    }
    setManualRowInfoDrawerOpen(row, false);
    syncManualRowInfoHint(row);
    updateManualSubmitCount();
    showToast("🧹 Row cleared", "info");
    return;
  }

  row.remove();
  renumberManualRows();
}

const UPLOAD_ICON_UP_SVG = `<svg class="dm-icon-up" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="17 8 12 3 7 8"></polyline><line x1="12" y1="3" x2="12" y2="15"></line></svg>`;

const UPLOAD_ICON_BOLT_SVG = `<svg class="dm-icon-pop" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"></polygon></svg>`;

let manualRowsPriority = 0;

function setManualRowsPriority(val, silent = false) {
  manualRowsPriority = Number(val) === 1 ? 1 : 0;
  document
    .getElementById("manual-prio-regular")
    ?.classList.toggle("active", manualRowsPriority === 0);
  document
    .getElementById("manual-prio-priority")
    ?.classList.toggle("active", manualRowsPriority === 1);

  if (!silent && navigator.vibrate) navigator.vibrate(15);
  updateManualSubmitCount();
}

function updateManualSubmitCount() {
  const btn = document.getElementById("submit-multiple-btn");
  if (
    !btn ||
    btn.classList.contains("is-loading") ||
    btn.classList.contains("is-success")
  ) {
    return;
  }

  const rows = document.querySelectorAll(
    "#manual-entries-container .manual-entry-row"
  );
  let readyCount = 0;
  let allAdminRows = true;
  rows.forEach((row) => {
    const a = row.querySelector(".manual-address")?.value.trim();
    const o = getLockedOfficeInputValue(row.querySelector(".manual-office"));
    if (a && o) {
      readyCount++;
      if (!isCurrentUserAdmin) {
        const rec =
          typeof getDeliveryOfficeByName === "function"
            ? getDeliveryOfficeByName(o)
            : null;
        if (
          !rec ||
          rec.is_home_hub ||
          typeof canAdminOffice !== "function" ||
          !canAdminOffice(rec.id)
        ) {
          allAdminRows = false;
        }
      }
    }
  });

  const isEffAdmin = isCurrentUserAdmin || (readyCount > 0 && allAdminRows);
  const actionVerb = isEffAdmin ? "Add" : "Submit";
  const prioLabel = manualRowsPriority === 1 ? "Priority" : "Regular";
  const iconSvg =
    manualRowsPriority === 1 ? UPLOAD_ICON_BOLT_SVG : UPLOAD_ICON_UP_SVG;
  const label =
    readyCount > 0
      ? `${actionVerb} ${readyCount} as ${prioLabel}`
      : `${actionVerb} All as ${prioLabel}`;
  btn.innerHTML = `${iconSvg}<span>${escapeHTML(label)}</span>`;
}

function ensureManualEntriesInitialized() {
  const container = document.getElementById("manual-entries-container");
  if (container && !container.querySelector(".manual-entry-row")) {
    container.innerHTML = getManualEntryRowHTML(1);
    updateManualSubmitCount();
  }
}

function addInputRow() {
  const container = document.getElementById("manual-entries-container");
  if (!container) return;
  const nextNum = container.querySelectorAll(".manual-entry-row").length + 1;
  container.insertAdjacentHTML("beforeend", getManualEntryRowHTML(nextNum));
  const lastRow = container.lastElementChild;
  lastRow?.querySelector(".manual-address")?.focus();
  updateManualSubmitCount();
}

async function submitMultipleRecords() {
  const btn = document.getElementById("submit-multiple-btn");
  if (btn?.classList.contains("is-loading")) return;

  if (!navigator.onLine) {
    showOfflineToast("Connect to internet to save changes.", true);
    return;
  }

  const rows = document.querySelectorAll(".manual-entry-row");
  const selectedPriority = manualRowsPriority;
  const parsedEntries = [];
  const seenKeys = new Set();
  let skippedParentOffice = 0;
  let incompleteRows = 0;
  let inFormDupCount = 0;
  const unknownOffices = [];

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const address = row.querySelector(".manual-address")?.value.trim() || "";
    const offEl = row.querySelector(".manual-office");
    const rawOffice = offEl?.value.trim() || "";
    const office = getLockedOfficeInputValue(offEl);
    const infoDesc =
      row
        .querySelector(".manual-info-desc")
        ?.value.trim()
        .replace(/\s+/g, " ") || "";
    const rawInfoMap = row.querySelector(".manual-info-map")?.value || "";

    if (!address && !rawOffice && !infoDesc && !rawInfoMap.trim()) continue;
    if (rawOffice && !office) {
      if (!unknownOffices.includes(rawOffice)) unknownOffices.push(rawOffice);
      continue;
    }
    if (!address || !office) {
      incompleteRows++;
      continue;
    }

    const parsedMap = normalizePoMapInput(rawInfoMap);
    if (!parsedMap.ok) {
      setManualRowInfoDrawerOpen(row, true);
      setTimeout(() => {
        row.querySelector(".manual-info-map")?.focus();
      }, 80);
      return showToast(`⚠️ Record #${i + 1}: ${parsedMap.error}`, "warning");
    }
    const infoMapUrl = parsedMap.value;
    const infoDetails =
      infoDesc || infoMapUrl
        ? { description: infoDesc || null, maps_url: infoMapUrl || null }
        : null;

    const officeRec =
      typeof getDeliveryOfficeByName === "function"
        ? getDeliveryOfficeByName(office)
        : null;
    if (!officeRec || officeRec.is_home_hub) {
      if (!unknownOffices.includes(office)) unknownOffices.push(office);
      continue;
    }
    if (isSelfParentOfficeRow(address, officeRec.office_name)) {
      skippedParentOffice++;
      continue;
    }

    const dedupKey = `${officeRec.id}|${address.toLowerCase()}`;
    if (seenKeys.has(dedupKey)) {
      inFormDupCount++;
      continue;
    }
    seenKeys.add(dedupKey);

    parsedEntries.push({
      address,
      office: officeRec.office_name,
      pin: String(officeRec.pin ?? ""),
      officeRec,
      priority: selectedPriority,
      infoDetails,
    });
  }

  if (unknownOffices.length > 0) {
    return showToast(
      `⚠️ Unknown Delivery Office: ${unknownOffices.join(
        ", "
      )}. Select from the list.`,
      "warning"
    );
  }

  if (parsedEntries.length === 0) {
    return showToast(
      skippedParentOffice > 0
        ? "ℹ️ Parent HO/SO staff is managed from the Directory office header (👥 Staff)."
        : "Please fill in at least one complete row."
    );
  }

  const analysis = analyzeUploadEntries(parsedEntries);
  const distinctOffices = [];
  const officeSeen = new Set();
  analysis.items.forEach((it) => {
    if (!officeSeen.has(it.office)) {
      officeSeen.add(it.office);
      distinctOffices.push({ office: it.office, pin: it.pin });
    }
  });

  const isSingleOffice = distinctOffices.length === 1;
  const heroTitle = isSingleOffice
    ? `🏢 ${escapeHTML(distinctOffices[0].office)}`
    : `🏢 ${distinctOffices.length} Delivery Offices`;
  const heroMeta = isSingleOffice
    ? `📍 PIN: ${escapeHTML(distinctOffices[0].pin || "N/A")}`
    : distinctOffices
        .slice(0, 3)
        .map((o) => escapeHTML(o.office))
        .join(" • ") +
      (distinctOffices.length > 3
        ? ` +${distinctOffices.length - 3} more`
        : "");

  const dupCount = analysis.sameOfficeDupItems.length;
  const newCount = analysis.newItems.length;
  const upgradeCount = analysis.upgradeItems.length;
  const defaultSkipDups = dupCount > 0 && newCount > 0 && upgradeCount === 0;

  const notes = [];
  if (incompleteRows > 0) {
    notes.push(
      `${incompleteRows} incomplete ${
        incompleteRows === 1 ? "row" : "rows"
      } ignored`
    );
  }
  if (inFormDupCount > 0) {
    notes.push(
      `${inFormDupCount} duplicate ${
        inFormDupCount === 1 ? "row" : "rows"
      } merged`
    );
  }
  if (skippedParentOffice > 0) {
    notes.push(
      `${skippedParentOffice} parent HO/SO ${
        skippedParentOffice === 1 ? "row" : "rows"
      } skipped`
    );
  }

  const dupStatusText =
    dupCount === 0
      ? `✅ All ${newCount} ${newCount === 1 ? "record is" : "records are"} new`
      : upgradeCount > 0
      ? `${newCount} new • ${dupCount} already exist (${upgradeCount} will upgrade)`
      : `${newCount} new • ${dupCount} already exist in DB`;

  const skipToggleHtml =
    dupCount > 0
      ? `
      <div class="dm-toggle-row">
        <div style="min-width:0;">
          <strong style="display:block; font-size:12.5px; color:var(--text);">
            Skip ${dupCount} already-existing ${
          dupCount === 1 ? "record" : "records"
        }
          </strong>
          <span style="display:block; font-size:11.5px; color:var(--text-light); margin-top:2px;">
            Submit only the ${newCount} new ${
          newCount === 1 ? "record" : "records"
        }.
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

  const previewChipsHtml = analysis.items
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
        : it.priority === 1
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
      const baseLabel = isSingleOffice
        ? it.address
        : `${it.address} (${it.office})`;
      const label = showConflict
        ? `${baseLabel} ≈ ${it.sameOfficeMatchName}`
        : baseLabel;
      const dupAttr = it.isExactSameOfficeDup
        ? "exact"
        : it.isPhoneticSameOfficeDup
        ? "phonetic"
        : "0";
      return `<span class="${cls}" data-confirm-dup="${dupAttr}"${tip}>${icon}${escapeHTML(
        label
      )}</span>`;
    })
    .join("");

  let skipDuplicates = defaultSkipDups;
  let allowPhoneticDup = false;
  const isAllAdminItems = (list) =>
    list.length > 0 &&
    list.every(
      (it) =>
        typeof canAdminOffice === "function" && canAdminOffice(it.officeRec.id)
    );
  const getActiveManualItems = (skip, allowPhon = false) => {
    const list = resolveConfirmUploadItems(analysis, skip, allowPhon);
    return list.length > 0 ? list : analysis.items;
  };

  const bodyHtml = `
    <div class="confirm-hero-box">
      <div class="confirm-hero-office">${heroTitle}</div>
      <div class="confirm-hero-meta">${heroMeta}</div>
    </div>

    <div class="confirm-stat-grid">
      <div class="confirm-stat-tile">
        <span>Records</span>
        <strong id="confirm-upload-count-val">${
          defaultSkipDups ? newCount : analysis.totalCount
        } ready</strong>
      </div>
      <div class="confirm-stat-tile">
        <span>Upload Type</span>
        <div style="margin-top:2px;">${
          selectedPriority === 1
            ? `<span class="confirm-pill is-priority">⚡ Priority</span>`
            : `<span class="confirm-pill is-regular">✓ Regular (Verified)</span>`
        }</div>
      </div>
      <div class="confirm-stat-tile is-full">
        <span>Duplicate Check</span>
        <strong style="font-size:12.5px;">${dupStatusText}</strong>
      </div>
    </div>

    ${
      notes.length > 0
        ? `<div class="confirm-callout is-info">ℹ️ ${escapeHTML(
            notes.join(" • ")
          )}</div>`
        : ""
    }
    ${(() => {
      const infoCnt = analysis.items.filter((it) =>
        Boolean(it.infoDetails)
      ).length;
      if (infoCnt === 0) return "";
      return `<div class="confirm-callout is-info">ℹ️ ${infoCnt} ${
        infoCnt === 1 ? "record includes" : "records include"
      } optional Description / Map info (saves to Address Info, outside Approvals &amp; History).</div>`;
    })()}
    ${buildSameOfficeDupWarningHTML(analysis, !isSingleOffice)}
    ${buildSameOfficeVariantWarningHTML(analysis)}
    ${buildCrossOfficeWarningHTML(analysis)}
    ${buildPhoneticOverrideToggleHTML(analysis)}
    ${skipToggleHtml}

    <div class="confirm-chips-section">
      <span class="confirm-chips-label">Records Preview</span>
      <div class="confirm-chips-wrap">${previewChipsHtml}</div>
    </div>

    <div id="confirm-upload-dest-wrap">
      ${buildUploadDestinationHTML(
        isAllAdminItems(getActiveManualItems(skipDuplicates))
      )}
    </div>
  `;

  const formatLabel = (count) => {
    if (count <= 0) return "0 New Records";
    const actionVerb = isAllAdminItems(
      getActiveManualItems(skipDuplicates, allowPhoneticDup)
    )
      ? "Add"
      : "Submit";
    return `${actionVerb} ${count} ${count === 1 ? "Record" : "Records"}`;
  };

  showCustomConfirm(
    "Confirm Manual Upload",
    "Review the records and target offices before submitting.",
    formatLabel(skipDuplicates ? newCount : analysis.totalCount),
    () => {
      const finalItems = resolveConfirmUploadItems(
        analysis,
        skipDuplicates,
        allowPhoneticDup
      );
      if (finalItems.length === 0) return;
      executeMultipleRecordsSubmit(finalItems, selectedPriority);
    },
    {
      tone: selectedPriority === 1 ? "priority" : "primary",
      bodyHtml,
      onReady: ({ bodyEl, submitBtn }) => {
        wireConfirmSkipDupsToggle({
          bodyEl,
          submitBtn,
          analysis,
          newCount,
          totalCount: analysis.totalCount,
          formatLabel,
          onToggle: (skip, allowPhon) => {
            skipDuplicates = skip;
            allowPhoneticDup = allowPhon;
            const destWrap = bodyEl?.querySelector("#confirm-upload-dest-wrap");
            if (destWrap) {
              destWrap.innerHTML = buildUploadDestinationHTML(
                isAllAdminItems(getActiveManualItems(skip, allowPhon))
              );
            }
          },
        });
      },
    }
  );
}

async function executeMultipleRecordsSubmit(finalItems, priority = 0) {
  const normalizedPrio = Number(priority) === 1 ? 1 : 0;
  const prioText = normalizedPrio === 1 ? "Priority " : "";
  const itemsSnapshot = finalItems.map((it) => ({ ...it }));
  const count = itemsSnapshot.length;
  const isEffManualAdmin =
    count > 0 &&
    itemsSnapshot.every(
      (it) =>
        typeof canAdminOffice === "function" && canAdminOffice(it.officeRec.id)
    );

  // Reset form & auto-switch to Search immediately
  setManualRowsPriority(0, true);
  const container = document.getElementById("manual-entries-container");
  if (container) container.innerHTML = getManualEntryRowHTML(1);
  updateManualSubmitCount();
  switchDashboardView("search");

  runBackgroundJob({
    label: `Saving ${count} ${count === 1 ? "record" : "records"}...`,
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

      if (
        typeof isBasePackDeliveryOffice === "function" &&
        typeof ensureDeliveryOfficeProvisioned === "function"
      ) {
        const provisionedByKey = new Map();
        for (let i = 0; i < itemsSnapshot.length; i++) {
          const rec = itemsSnapshot[i].officeRec;
          if (!isBasePackDeliveryOffice(rec)) continue;
          const k = rec.office_key || normalizeOfficeKey(rec.office_name);
          let liveOff = provisionedByKey.get(k);
          if (!liveOff) {
            liveOff = await ensureDeliveryOfficeProvisioned(rec);
            provisionedByKey.set(k, liveOff);
          }
          itemsSnapshot[i].officeRec = liveOff;
        }
      }

      const payloads = itemsSnapshot.map((it) => ({
        action_type: "ADD",
        proposed_data: {
          Address: it.address,
          office_id: it.officeRec.id,
          Office: it.officeRec.office_name,
          Pin: it.officeRec.pin,
          priority: it.priority ?? normalizedPrio,
          ...(it.allowPhoneticDup ? { allow_phonetic_dup: true } : {}),
          ...(!isEffManualAdmin && it.infoDetails
            ? { _info_details: it.infoDetails }
            : {}),
        },
        ...(isEffManualAdmin && it.infoDetails
          ? { info_details: it.infoDetails }
          : {}),
        requested_by: session.user.id,
      }));

      if (isEffManualAdmin) {
        const { error } = await supabaseClient.rpc("admin_direct_submit", {
          request_payloads: payloads,
        });
        if (error) throw error;
        await fetchAllPostOffices(true);
        showToast(
          `✅ Admin: Added ${payloads.length} ${prioText}${
            payloads.length === 1 ? "record" : "records"
          } instantly!`
        );
      } else {
        const { error } = await supabaseClient
          .from("edit_requests")
          .insert(payloads);
        if (error) throw error;
        showToast(
          `✅ ${payloads.length} ${prioText}${
            payloads.length === 1 ? "request" : "requests"
          } submitted for approval!`
        );
      }
      invalidateApprovalsCache();
    },
    restore: () => {
      switchDashboardView("upload");
      switchManualUploadTab("rows");
      setManualRowsPriority(normalizedPrio, true);
      const wrap = document.getElementById("manual-entries-container");
      if (wrap) {
        wrap.innerHTML = itemsSnapshot
          .map((_, idx) => getManualEntryRowHTML(idx + 1))
          .join("");
        const rowEls = wrap.querySelectorAll(".manual-entry-row");
        itemsSnapshot.forEach((it, idx) => {
          const row = rowEls[idx];
          if (!row) return;
          const addrEl = row.querySelector(".manual-address");
          const offEl = row.querySelector(".manual-office");
          const pinEl = row.querySelector(".manual-Pin");
          const clearBtn = row.querySelector(".clear-btn");
          if (addrEl) addrEl.value = it.address || "";
          setOfficeInputLocked(offEl, true, it.officeRec.office_name, clearBtn);
          if (pinEl) pinEl.value = String(it.officeRec.pin ?? "");
          if (it.infoDetails) {
            const descEl = row.querySelector(".manual-info-desc");
            const mapEl = row.querySelector(".manual-info-map");
            if (descEl) descEl.value = it.infoDetails.description || "";
            if (mapEl) {
              mapEl.value = it.infoDetails.maps_url || "";
              window.syncInputClearButton?.(mapEl);
            }
            setManualRowInfoDrawerOpen(row, true);
            syncManualRowInfoHint(row);
          }
        });
      }
      updateManualSubmitCount();
      showToast("↩️ Restored manual rows to Upload form.", "info");
    },
  });
}

// --- SHARED BATCH REFERENCE FILE PICKER STATE (BULK, QUICK-ADD & EXCEL) ---
const batchRefFiles = {
  bulk: null,
  "quick-add": null,
  excel: null,
};

function getBatchRefFile(scope) {
  return batchRefFiles[scope] || null;
}

function applyBatchRefFileToScope(scope, prepared) {
  if (!prepared) {
    clearBatchRefFile(scope);
    return;
  }

  if (batchRefFiles[scope]?.previewUrl) {
    URL.revokeObjectURL(batchRefFiles[scope].previewUrl);
  }
  batchRefFiles[scope] = prepared;

  const { kind, badge } = getBatchReferenceTypeMeta(
    prepared.mime,
    prepared.name
  );
  const badgeEl = document.getElementById(`${scope}-ref-badge`);
  const nameEl = document.getElementById(`${scope}-ref-name`);
  const metaEl = document.getElementById(`${scope}-ref-meta`);

  if (badgeEl) {
    if (kind === "image" && prepared.previewUrl) {
      badgeEl.innerHTML = `<img src="${escapeHTML(
        prepared.previewUrl
      )}" alt="Preview" onclick="previewPendingBatchRefImage('${escapeForOnclick(
        scope
      )}')" title="Tap to preview image" />`;
    } else {
      badgeEl.textContent = badge;
    }
  }
  if (nameEl) nameEl.textContent = prepared.name;
  if (metaEl) {
    const sizeText = formatFileSizeCompact(prepared.size);
    const statusText = prepared.isExisting
      ? "Shared file (no re-upload)"
      : "Ready to attach";
    metaEl.textContent = sizeText ? `${sizeText} • ${statusText}` : statusText;
  }

  document.getElementById(`${scope}-ref-picker-btn`)?.classList.add("hidden");
  document.getElementById(`${scope}-ref-preview`)?.classList.remove("hidden");
}

async function handleBatchRefFileSelect(scope, event) {
  const file = event?.target?.files?.[0];
  if (!file) {
    clearBatchRefFile(scope);
    return;
  }

  try {
    const prepared = await prepareBatchReferenceFile(file);
    if (!prepared) return;
    applyBatchRefFileToScope(scope, prepared);
  } catch (err) {
    if (event?.target) event.target.value = "";
    showToast(`⚠️ ${err.message || "Could not attach file."}`, "warning");
  }
}

function clearBatchRefFile(scope, keepBlobUrl = false) {
  if (!keepBlobUrl && batchRefFiles[scope]?.previewUrl) {
    URL.revokeObjectURL(batchRefFiles[scope].previewUrl);
  }
  batchRefFiles[scope] = null;

  const input = document.getElementById(`${scope}-ref-file-input`);
  if (input) input.value = "";
  const badgeEl = document.getElementById(`${scope}-ref-badge`);
  if (badgeEl) badgeEl.textContent = "FILE";

  document.getElementById(`${scope}-ref-preview`)?.classList.add("hidden");
  document
    .getElementById(`${scope}-ref-picker-btn`)
    ?.classList.remove("hidden");
}

function previewPendingBatchRefImage(scope) {
  const ref = batchRefFiles[scope];
  if (!ref?.previewUrl || typeof openProfilePhotoModal !== "function") return;
  openProfilePhotoModal({
    src: ref.previewUrl,
    name: ref.name || "Reference Image",
    readOnly: true,
    isScreenshot: true,
  });
}

function toggleExcelSelfReference(enabled) {
  const isSelf = Boolean(enabled);
  if (isSelf) clearBatchRefFile("excel");
  document
    .getElementById("excel-ref-picker-group")
    ?.classList.toggle("hidden", isSelf);
}

// --- BULK SAME OFFICE UPLOAD TAB ---
let bulkAddPriority = 0;

function setBulkPriority(val, silent = false) {
  bulkAddPriority = Number(val) === 1 ? 1 : 0;
  document
    .getElementById("bulk-prio-priority")
    ?.classList.toggle("active", bulkAddPriority === 1);
  document
    .getElementById("bulk-prio-regular")
    ?.classList.toggle("active", bulkAddPriority === 0);

  if (!silent && navigator.vibrate) navigator.vibrate(15);
  updateBulkAddressPreview();
}

let currentUploadTab = "rows";

function syncUploadAdminUI() {
  const canExcel = Boolean(isCurrentUserAdmin || isCurrentUserSuperadmin);
  const tabsWrap = document.getElementById("upload-segmented-tabs");
  const excelTabBtn = document.getElementById("tab-manual-excel");
  const roleBanner = document.getElementById("upload-role-banner");

  if (excelTabBtn) excelTabBtn.classList.toggle("hidden", !canExcel);
  if (tabsWrap) tabsWrap.classList.toggle("has-excel-tab", canExcel);

  const officeAdminRec =
    !canExcel &&
    currentUserOfficeAdminId &&
    typeof getDeliveryOfficeById === "function"
      ? getDeliveryOfficeById(currentUserOfficeAdminId)
      : null;

  if (roleBanner) {
    roleBanner.classList.toggle(
      "is-admin",
      canExcel || Boolean(officeAdminRec)
    );
    roleBanner.innerHTML = canExcel
      ? `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink: 0;"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path><polyline points="9 12 11 14 15 10"></polyline></svg><span style="flex: 1; min-width: 0;"><strong>Admin Mode:</strong> Records publish directly.</span><button type="button" class="dm-btn dm-btn-secondary dm-btn-sm upload-past-batches-btn" onclick="openPastBatchesModal()">🗂️ Past Batches</button>`
      : officeAdminRec
      ? `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink: 0;"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path><polyline points="9 12 11 14 15 10"></polyline></svg><span><strong>Office Admin (${escapeHTML(
          officeAdminRec.office_name
        )}):</strong> Records for your office publish directly; other offices go to Approvals.</span>`
      : `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink: 0;"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="16" y1="13" x2="8" y2="13"></line><line x1="16" y1="17" x2="8" y2="17"></line></svg><span>Submissions go to <strong>Approvals</strong> for colleague review before publishing.</span>`;
  }

  if (!canExcel && currentUploadTab === "excel") {
    currentUploadTab = "rows";
  }
  switchManualUploadTab(currentUploadTab, true);
  updateManualSubmitCount();
  updateBulkAddressPreview();
}

function switchManualUploadTab(tab, silent = false) {
  const canExcel = Boolean(isCurrentUserAdmin || isCurrentUserSuperadmin);
  const nextTab =
    tab === "excel" && canExcel ? "excel" : tab === "bulk" ? "bulk" : "rows";
  currentUploadTab = nextTab;

  const tabsWrap = document.getElementById("upload-segmented-tabs");
  if (tabsWrap) {
    tabsWrap.classList.toggle("is-tab-1", nextTab === "bulk");
    tabsWrap.classList.toggle("is-tab-2", nextTab === "excel");
  }

  [
    ["rows", "tab-manual-rows", "manual-panel-rows"],
    ["bulk", "tab-manual-bulk", "manual-panel-bulk"],
    ["excel", "tab-manual-excel", "manual-panel-excel"],
  ].forEach(([key, btnId, panelId]) => {
    const isActive = key === nextTab;
    const btn = document.getElementById(btnId);
    if (btn) {
      btn.classList.toggle("active", isActive);
      btn.setAttribute("aria-selected", isActive ? "true" : "false");
    }
    document.getElementById(panelId)?.classList.toggle("hidden", !isActive);
  });

  if (!silent) {
    closeAllDropdowns();
    const area = document.getElementById("upload-display-area");
    if (area) area.scrollTop = 0;
    if (typeof uploadHeroController !== "undefined") {
      uploadHeroController.setCollapsed(false, true);
    }
  }
}
function clearBulkOffice(shouldFocus = true) {
  const offInput = document.getElementById("bulk-office-input");
  const pinInput = document.getElementById("bulk-pin-input");
  const clearBtn = document.getElementById("bulk-office-clear");
  setOfficeInputLocked(offInput, false, "", clearBtn);
  if (pinInput) pinInput.value = "";

  if (shouldFocus && offInput) {
    offInput.focus();
    handleBulkOfficeInput(offInput);
  } else {
    closeAllDropdowns();
    updateBulkAddressPreview();
  }
}

function parseBulkAddresses() {
  return parseDelimitedAddresses(
    document.getElementById("bulk-addresses-input")?.value || ""
  );
}

function updateBulkAddressPreview() {
  const addresses = parseBulkAddresses();
  const submitBtn = document.getElementById("submit-bulk-btn");
  const bulkOffVal = getLockedOfficeInputValue("bulk-office-input");

  renderBulkAddressPreview({
    addresses,
    officeName: bulkOffVal,
    priority: bulkAddPriority,
    boxId: "bulk-preview-box",
    countElId: "bulk-preview-count",
    chipsElId: "bulk-preview-chips",
    removeFnName: "removeBulkAddressAt",
  });

  if (
    submitBtn &&
    !submitBtn.classList.contains("is-loading") &&
    !submitBtn.classList.contains("is-success")
  ) {
    const bulkOffRec =
      bulkOffVal && typeof getDeliveryOfficeByName === "function"
        ? getDeliveryOfficeByName(bulkOffVal)
        : null;
    const isEffBulkAdmin = Boolean(
      isCurrentUserAdmin ||
        (bulkOffRec &&
          typeof canAdminOffice === "function" &&
          canAdminOffice(bulkOffRec.id))
    );
    const actionVerb = isEffBulkAdmin ? "Add" : "Submit";
    const prioLabel = bulkAddPriority === 1 ? "Priority" : "Regular";
    const iconSvg =
      bulkAddPriority === 1 ? UPLOAD_ICON_BOLT_SVG : UPLOAD_ICON_UP_SVG;
    const label =
      addresses.length === 0
        ? `${actionVerb} All as ${prioLabel}`
        : `${actionVerb} ${addresses.length} ${
            addresses.length === 1 ? "Address" : "Addresses"
          } (${prioLabel})`;
    submitBtn.innerHTML = `${iconSvg}<span>${escapeHTML(label)}</span>`;
  }
}

function removeBulkAddressAt(indexToRemove) {
  const addresses = parseBulkAddresses();
  addresses.splice(indexToRemove, 1);
  const textarea = document.getElementById("bulk-addresses-input");
  if (textarea) textarea.value = addresses.join("\n");
  updateBulkAddressPreview();
}

function clearBulkAddresses() {
  const textarea = document.getElementById("bulk-addresses-input");
  if (textarea) textarea.value = "";
  updateBulkAddressPreview();
}

async function submitBulkSameOffice() {
  const btn = document.getElementById("submit-bulk-btn");
  if (btn?.classList.contains("is-loading")) return;

  if (!navigator.onLine) {
    showOfflineToast("Connect to internet to save changes.", true);
    return;
  }

  const officeInput = getLockedOfficeInputValue("bulk-office-input");
  const rawText = document.getElementById("bulk-addresses-input")?.value || "";
  const rawAddresses = parseBulkAddresses();

  if (!officeInput) {
    return showToast(
      "⚠️ Please select a Delivery Office from the dropdown list.",
      "warning"
    );
  }

  const officeRec =
    typeof getDeliveryOfficeByName === "function"
      ? getDeliveryOfficeByName(officeInput)
      : null;
  if (!officeRec || officeRec.is_home_hub) {
    return showToast(
      `⚠️ Unknown Delivery Office "${officeInput}". Please select a delivery office from the list.`,
      "warning"
    );
  }

  const office = officeRec.office_name;
  if (rawAddresses.length === 0) {
    return showToast("⚠️ Please enter at least one address.");
  }

  const addresses = rawAddresses.filter(
    (addr) => !isSelfParentOfficeRow(addr, office)
  );
  if (addresses.length === 0) {
    return showToast(
      "ℹ️ Parent office staff is managed from the Directory office header (👥 Staff)."
    );
  }

  const batchDesc =
    document.getElementById("bulk-batch-description")?.value.trim() || "";
  const selectedPriority = bulkAddPriority;
  const referenceFile = getBatchRefFile("bulk");

  confirmBulkSameOfficeUpload({
    office,
    pin: String(officeRec.pin ?? ""),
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
      executeBulkSameOfficeSubmit({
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

async function executeBulkSameOfficeSubmit({
  officeRec,
  addresses,
  priority,
  batchDesc,
  referenceFile = null,
  phoneticOverrideAddrs = [],
}) {
  const office = officeRec.office_name;
  const prioText = priority === 1 ? "Priority " : "";
  const addrWord = addresses.length === 1 ? "address" : "addresses";
  const addressesSnapshot = [...addresses];
  const overrideSet = new Set(
    (phoneticOverrideAddrs || []).map((a) => String(a || "").toLowerCase())
  );

  // Reset form & auto-switch to Search immediately
  setBulkPriority(0, true);
  clearBulkOffice(false);
  clearBulkAddresses();
  clearBatchRefFile("bulk", Boolean(referenceFile));
  const descEl = document.getElementById("bulk-batch-description");
  if (descEl) descEl.value = "";
  updateBulkAddressPreview();
  switchDashboardView("search");

  let createdBatch = null;

  runBackgroundJob({
    label: `Saving ${addressesSnapshot.length} ${addrWord} (${office})...`,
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

      let resolvedOff = officeRec;
      if (
        typeof isBasePackDeliveryOffice === "function" &&
        isBasePackDeliveryOffice(resolvedOff) &&
        typeof ensureDeliveryOfficeProvisioned === "function"
      ) {
        resolvedOff = await ensureDeliveryOfficeProvisioned(resolvedOff);
      }

      if (!createdBatch) {
        createdBatch = await createUploadBatchRecord({
          uploadType: "bulk_same_office",
          description: batchDesc,
          targetOffice: resolvedOff.office_name,
          rowCount: addressesSnapshot.length,
          userId: session.user.id,
          referenceFile,
        });
      }
      const batch = createdBatch;

      const payloads = addressesSnapshot.map((addr) => ({
        action_type: "ADD",
        proposed_data: {
          Address: addr,
          office_id: resolvedOff.id,
          Office: resolvedOff.office_name,
          Pin: resolvedOff.pin,
          priority,
          upload_method: "bulk_same_office",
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
        showToast(
          `✅ Admin: Added ${addressesSnapshot.length} ${prioText}${addrWord} (${batch.id})!`
        );
      } else {
        const { error } = await supabaseClient
          .from("edit_requests")
          .insert(payloads);
        if (error) throw error;
        showToast(
          `✅ ${addressesSnapshot.length} ${prioText}${addrWord} submitted (${batch.id})!`
        );
      }
      if (referenceFile?.previewUrl) {
        URL.revokeObjectURL(referenceFile.previewUrl);
        referenceFile.previewUrl = null;
      }
      invalidateApprovalsCache();
    },
    restore: () => {
      switchDashboardView("upload");
      switchManualUploadTab("bulk");
      setBulkPriority(priority, true);
      const offInput = document.getElementById("bulk-office-input");
      const pinInput = document.getElementById("bulk-pin-input");
      const clearBtn = document.getElementById("bulk-office-clear");
      setOfficeInputLocked(offInput, true, office, clearBtn);
      if (pinInput) pinInput.value = String(officeRec.pin ?? "");
      const textarea = document.getElementById("bulk-addresses-input");
      if (textarea) textarea.value = addressesSnapshot.join("\n");
      const dEl = document.getElementById("bulk-batch-description");
      if (dEl) dEl.value = batchDesc || "";
      if (referenceFile) applyBatchRefFileToScope("bulk", referenceFile);
      updateBulkAddressPreview();
      showToast("↩️ Restored bulk draft to Upload form.", "info");
    },
  });
}

// --- UNIFIED OFFICE AUTOCOMPLETE DROPDOWNS ---
function buildOfficeOptionHTML(office, pin, mode, isSelected = false) {
  return `<div class="autocomplete-item${
    isSelected ? " is-selected" : ""
  }" onpointerdown="event.preventDefault(); cancelCloseDropdowns(); cancelOfficeBlurCleanup(this);" onclick="pickOfficeOption(this, '${escapeForOnclick(
    office
  )}', '${escapeForOnclick(pin)}', '${mode}')">
    <div class="ac-item-main">
      <span class="ac-item-icon">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
          <rect x="4" y="2" width="16" height="20" rx="2" ry="2"></rect>
          <path d="M9 22v-4h6v4"></path>
          <path d="M8 6h.01"></path><path d="M16 6h.01"></path>
          <path d="M12 6h.01"></path><path d="M12 10h.01"></path>
        </svg>
      </span>
      <span class="ac-item-name">${escapeHTML(office)}</span>
    </div>
    ${pin ? `<span class="ac-item-pin">${escapeHTML(pin)}</span>` : ""}
  </div>`;
}

function getOfficePinMap() {
  const officeMap = new Map();
  if (
    Array.isArray(cachedDeliveryOffices) &&
    cachedDeliveryOffices.length > 0
  ) {
    cachedDeliveryOffices.forEach((row) => {
      if (
        row.office_name &&
        !row.is_home_hub &&
        !officeMap.has(row.office_name)
      ) {
        officeMap.set(row.office_name, row.pin ? String(row.pin) : "");
      }
    });
  } else if (cachedPostOffices) {
    cachedPostOffices.forEach((row) => {
      if (row.Office && !officeMap.has(row.Office)) {
        officeMap.set(row.Office, row.Pin || "");
      }
    });
  }
  return officeMap;
}

function renderOfficeAutocomplete({
  inputEl,
  dropdownEl,
  clearBtnEl = null,
  pinInputEl = null,
  mode,
}) {
  cancelCloseDropdowns();
  cancelOfficeBlurCleanup(inputEl);

  document.querySelectorAll(".autocomplete-dropdown.show").forEach((el) => {
    if (el !== dropdownEl) el.classList.remove("show");
  });

  const val = inputEl ? inputEl.value : "";
  const isLocked = isOfficeInputLocked(inputEl);
  const selectedLower = isLocked ? val.trim().toLowerCase() : "";

  if (clearBtnEl) {
    clearBtnEl.classList.toggle("hidden", val.length === 0);
  }

  const officeMap = getOfficePinMap();

  if (dropdownEl) {
    const q = isLocked ? "" : val.trim();
    let matchedOffices = Array.from(officeMap.keys());
    if (q) {
      matchedOffices = matchedOffices
        .map((o) => ({
          office: o,
          rank: rankOfficeDropdownMatch(o, officeMap.get(o), q),
        }))
        .filter((x) => x.rank >= 0)
        .sort((a, b) => a.rank - b.rank || a.office.localeCompare(b.office))
        .map((x) => x.office);
    } else {
      matchedOffices.sort((a, b) => a.localeCompare(b));
    }

    if (matchedOffices.length === 0) {
      dropdownEl.innerHTML = `<div class="autocomplete-item" style="cursor:default; color:var(--text-light); font-size:13px;">No matching office found</div>`;
      dropdownEl.classList.add("show");
    } else {
      dropdownEl.innerHTML = matchedOffices
        .map((office, idx) =>
          buildOfficeOptionHTML(
            office,
            officeMap.get(office),
            mode,
            Boolean(
              (selectedLower && office.toLowerCase() === selectedLower) ||
                (q && idx === 0)
            )
          )
        )
        .join("");
      dropdownEl.scrollTop = 0;
      dropdownEl.classList.add("show");
    }
  }

  if (pinInputEl && !isLocked) {
    pinInputEl.value = "";
  }
}

function pickOfficeOption(itemEl, office, pin, mode) {
  cancelOfficeBlurCleanup(itemEl);
  if (mode === "inline") {
    const input = document.getElementById("inline-edit-office");
    const pinInput = document.getElementById("inline-edit-pin");
    const clearBtn = document.getElementById("inline-edit-office-clear");
    setOfficeInputLocked(input, true, office, clearBtn);
    if (pinInput) pinInput.value = pin || "";
    input?.blur();
    refreshInlineEditSaveBtnLabel();
  } else if (mode === "manual") {
    const wrapper = itemEl.closest(".autocomplete-wrapper");
    const row = wrapper?.closest(".manual-entry-row");
    const input = wrapper?.querySelector(".manual-office");
    const clearBtn = wrapper?.querySelector(".clear-btn");
    const pinInput = row?.querySelector(".manual-Pin");
    setOfficeInputLocked(input, true, office, clearBtn);
    if (pinInput) pinInput.value = pin || "";
    input?.blur();
    updateManualSubmitCount();
  } else if (mode === "bulk") {
    const input = document.getElementById("bulk-office-input");
    const pinInput = document.getElementById("bulk-pin-input");
    const clearBtn = document.getElementById("bulk-office-clear");
    setOfficeInputLocked(input, true, office, clearBtn);
    if (pinInput) pinInput.value = pin || "";
    input?.blur();
    updateBulkAddressPreview();
  } else if (mode === "search-filter") {
    selectSearchOfficeFilter(office);
    return;
  } else if (mode === "dir-filter") {
    selectDirectoryOfficeFilter(office);
    return;
  } else if (mode === "appr-filter") {
    if (typeof selectApprovalsOffice === "function") {
      selectApprovalsOffice(office);
    }
    return;
  }
  closeAllDropdowns();
}

function refreshInlineEditSaveBtnLabel() {
  const saveBtn = document.getElementById("inline-edit-save-btn");
  const saveBtnContent = document.getElementById(
    "inline-edit-save-btn-content"
  );
  if (
    saveBtn &&
    saveBtnContent &&
    !saveBtn.classList.contains("is-loading") &&
    !saveBtn.classList.contains("is-success")
  ) {
    saveBtnContent.innerHTML = getInlineSaveBtnDefaultHTML();
  }
}

function handleInlineEditOfficeInput(inputElement) {
  renderOfficeAutocomplete({
    inputEl: inputElement,
    dropdownEl: document.getElementById("inline-edit-office-dropdown"),
    clearBtnEl: document.getElementById("inline-edit-office-clear"),
    pinInputEl: document.getElementById("inline-edit-pin"),
    mode: "inline",
  });
  refreshInlineEditSaveBtnLabel();
}

function clearInlineEditOffice() {
  const offInput = document.getElementById("inline-edit-office");
  const pinInput = document.getElementById("inline-edit-pin");
  const clearBtn = document.getElementById("inline-edit-office-clear");
  setOfficeInputLocked(offInput, false, "", clearBtn);
  if (pinInput) pinInput.value = "";
  offInput.focus();
  handleInlineEditOfficeInput(offInput);
}

function handleOfficeInput(inputElement) {
  const wrapper = inputElement.closest(".autocomplete-wrapper");
  renderOfficeAutocomplete({
    inputEl: inputElement,
    dropdownEl: wrapper.querySelector(".autocomplete-dropdown"),
    clearBtnEl: wrapper.querySelector(".clear-btn"),
    pinInputEl: wrapper
      .closest(".manual-entry-row")
      .querySelector(".manual-Pin"),
    mode: "manual",
  });
  updateManualSubmitCount();
}

function clearOfficeInput(btnElement) {
  const wrapper = btnElement.closest(".autocomplete-wrapper");
  const row = wrapper.closest(".manual-entry-row");
  const input = wrapper.querySelector(".manual-office");
  const pinInput = row?.querySelector(".manual-Pin");
  setOfficeInputLocked(input, false, "", btnElement);
  if (pinInput) pinInput.value = "";
  input.focus();
  handleOfficeInput(input);
}

function handleBulkOfficeInput(inputElement) {
  renderOfficeAutocomplete({
    inputEl: inputElement,
    dropdownEl: document.getElementById("bulk-office-dropdown"),
    clearBtnEl: document.getElementById("bulk-office-clear"),
    pinInputEl: document.getElementById("bulk-pin-input"),
    mode: "bulk",
  });
  updateBulkAddressPreview();
}

function handleSearchOfficeFilterInput(inputElement) {
  renderOfficeAutocomplete({
    inputEl: inputElement,
    dropdownEl: document.getElementById("filter-office-dropdown"),
    clearBtnEl: document.getElementById("clear-office-btn"),
    mode: "search-filter",
  });
}

function selectSearchOfficeFilter(officeName) {
  const input = document.getElementById("filter-office");
  setOfficeInputLocked(
    input,
    true,
    officeName,
    document.getElementById("clear-office-btn")
  );
  closeAllDropdowns();
  document.getElementById("advanced-filters-panel")?.classList.add("hidden");

  triggerSearch();

  const searchInput = document.getElementById("search-input");
  if (searchInput) searchInput.focus();
}

function handleDirectoryOfficeFilterInput(inputElement) {
  renderOfficeAutocomplete({
    inputEl: inputElement,
    dropdownEl: document.getElementById("dir-filter-office-dropdown"),
    clearBtnEl: document.getElementById("clear-dir-office-btn"),
    mode: "dir-filter",
  });
}

function selectDirectoryOfficeFilter(officeName) {
  const input = document.getElementById("dir-filter-office");
  setOfficeInputLocked(
    input,
    true,
    officeName,
    document.getElementById("clear-dir-office-btn")
  );
  closeAllDropdowns();
  document
    .getElementById("dir-advanced-filters-panel")
    ?.classList.add("hidden");

  filterDirectory();

  const searchInput = document.getElementById("directory-filter-input");
  if (searchInput) searchInput.focus();
}

// --- EXCEL BULK UPLOAD & TEMPLATE ---

function handleExcelFileSelect(event) {
  const file = event?.target?.files?.[0];
  if (!file) {
    clearExcelFileSelection();
    return;
  }

  const ext = (file.name.split(".").pop() || "").toUpperCase();
  if (ext !== "XLSX" && ext !== "XLS") {
    clearExcelFileSelection();
    return showToast("⚠️ Please select an .xlsx or .xls file.", "warning");
  }

  const sizeText =
    file.size >= 1024 * 1024
      ? `${(file.size / (1024 * 1024)).toFixed(2)} MB`
      : `${Math.max(1, Math.round(file.size / 1024))} KB`;

  const extEl = document.getElementById("excel-file-ext");
  const nameEl = document.getElementById("excel-file-name");
  const metaEl = document.getElementById("excel-file-meta");

  if (extEl) extEl.textContent = ext;
  if (nameEl) nameEl.textContent = file.name;
  if (metaEl) metaEl.textContent = `${sizeText} • Ready to upload`;

  document.getElementById("excel-dropzone-btn")?.classList.add("hidden");
  document.getElementById("excel-file-preview")?.classList.remove("hidden");
}

function clearExcelFileSelection() {
  const fileInput = document.getElementById("excel-file");
  if (fileInput) fileInput.value = "";
  document.getElementById("excel-file-preview")?.classList.add("hidden");
  document.getElementById("excel-dropzone-btn")?.classList.remove("hidden");
}

function toggleExcelFormatGuide() {
  const box = document.getElementById("excel-format-guide");
  const btn = document.getElementById("excel-guide-toggle-btn");
  if (!box) return;
  const isNowOpen = !box.classList.toggle("hidden");
  btn?.setAttribute("aria-expanded", isNowOpen ? "true" : "false");
  if (navigator.vibrate) navigator.vibrate(14);
}

async function uploadExcel() {
  const uploadBtn = document.getElementById("upload-excel-btn");
  if (uploadBtn?.classList.contains("is-loading")) return;

  if (!(await ensureOnline("Connect to internet to save changes."))) return;

  const fileInput = document.getElementById("excel-file");
  const file = fileInput?.files?.[0];
  if (!file) return alert("Please select an Excel file first.");

  if (
    !Array.isArray(cachedDeliveryOffices) ||
    cachedDeliveryOffices.length === 0
  ) {
    return showToast(
      "⚠️ Delivery offices not loaded yet. Tap Sync in Settings first.",
      "warning"
    );
  }

  setButtonState(uploadBtn, "loading", "Reading file...");
  try {
    await ensureXLSXLoaded();
  } catch (err) {
    setButtonState(uploadBtn, "idle");
    return alert(err.message || "Failed to load Excel library.");
  }

  const saveSelfRef = Boolean(
    document.getElementById("excel-save-self-ref")?.checked
  );
  let excelReferenceFile = null;
  if (saveSelfRef) {
    try {
      excelReferenceFile = await prepareBatchReferenceFile(file);
    } catch (refErr) {
      setButtonState(uploadBtn, "idle");
      return showToast(`⚠️ ${refErr.message}`, "warning");
    }
  } else {
    excelReferenceFile = getBatchRefFile("excel");
  }

  const reader = new FileReader();
  reader.onload = function (e) {
    try {
      const data = new Uint8Array(e.target.result);
      const workbook = XLSX.read(data, { type: "array" });
      const firstSheetName = workbook.SheetNames[0];
      const jsonData = XLSX.utils.sheet_to_json(
        workbook.Sheets[firstSheetName]
      );
      if (jsonData.length === 0) {
        alert("The Excel file is empty.");
        setButtonState(uploadBtn, "idle");
        return;
      }

      const markVerified = Boolean(
        document.getElementById("excel-mark-verified")?.checked
      );
      const batchDesc =
        document.getElementById("excel-batch-description")?.value.trim() || "";

      const getSheetCell = (rowObj, targetKeys) => {
        const keys = Array.isArray(targetKeys) ? targetKeys : [targetKeys];
        for (let k = 0; k < keys.length; k++) {
          if (rowObj[keys[k]] !== undefined) return rowObj[keys[k]];
        }
        const lowerTargets = keys.map((k) => k.toLowerCase());
        const foundKey = Object.keys(rowObj).find((rk) =>
          lowerTargets.includes(rk.trim().toLowerCase())
        );
        return foundKey !== undefined ? rowObj[foundKey] : "";
      };

      const isBlankMarker = (val) => {
        const s = String(val ?? "")
          .trim()
          .toLowerCase();
        return (
          s === "" ||
          s === "n/a" ||
          s === "na" ||
          s === "-" ||
          s === "null" ||
          s === "none"
        );
      };

      // Build fast 6-digit PIN -> Delivery Office lookup map (excludes Home Hubs)
      const deliveryByPinMap = new Map();
      cachedDeliveryOffices.forEach((d) => {
        if (d?.is_home_hub) return;
        const pinStr = String(d?.pin ?? "").trim();
        if (/^\d{6}$/.test(pinStr)) {
          deliveryByPinMap.set(pinStr, d);
        }
      });

      const dedupMap = new Map();
      const unknownPins = new Set();
      const unknownOffices = new Set();
      const pinOverrideSamples = [];
      let resolvedByPinCount = 0;
      let resolvedByOfficeOnlyCount = 0;
      let pinOverrodeOfficeCount = 0;
      let skippedBlankRows = 0;
      let skippedDeletedStatusRows = 0;
      let skippedParentRows = 0;
      let inSheetDupRows = 0;

      for (let i = 0; i < jsonData.length; i++) {
        const row = jsonData[i];
        const sheetRowNum = i + 2;

        // Skip rows marked Deleted when re-importing an exported DB sheet
        const rawStatus = String(getSheetCell(row, "Status") ?? "")
          .trim()
          .toLowerCase();
        if (rawStatus === "deleted") {
          skippedDeletedStatusRows++;
          continue;
        }

        const address = String(getSheetCell(row, "Address") ?? "").trim();
        const rawOfficeCell = String(getSheetCell(row, "Office") ?? "").trim();
        const rawPinCell = String(
          getSheetCell(row, ["Pin", "Pincode", "PIN Code"]) ?? ""
        ).trim();

        const office = isBlankMarker(rawOfficeCell) ? "" : rawOfficeCell;
        const pinText = isBlankMarker(rawPinCell) ? "" : rawPinCell;
        const cleanPinDigits = pinText.replace(/\.0+$/, "").replace(/\s+/g, "");

        if (!address || (!cleanPinDigits && !office)) {
          skippedBlankRows++;
          continue;
        }

        // Resolution priority: 6-digit PIN first, fallback to Office when PIN is blank
        let officeRec = null;
        if (cleanPinDigits) {
          if (/^\d{6}$/.test(cleanPinDigits)) {
            officeRec = deliveryByPinMap.get(cleanPinDigits) || null;
          }
          if (!officeRec) {
            unknownPins.add(pinText);
            continue;
          }
          resolvedByPinCount++;

          if (office) {
            const officeByName =
              typeof getDeliveryOfficeByName === "function"
                ? getDeliveryOfficeByName(office)
                : null;
            if (
              !officeByName ||
              Number(officeByName.id) !== Number(officeRec.id)
            ) {
              pinOverrodeOfficeCount++;
              if (pinOverrideSamples.length < 4) {
                pinOverrideSamples.push(
                  `Row ${sheetRowNum} "${escapeHTML(address)}": "${escapeHTML(
                    office
                  )}" → <b>${escapeHTML(
                    officeRec.office_name
                  )}</b> (${escapeHTML(cleanPinDigits)})`
                );
              }
            }
          }
        } else {
          officeRec =
            typeof getDeliveryOfficeByName === "function"
              ? getDeliveryOfficeByName(office)
              : null;
          if (!officeRec || officeRec.is_home_hub) {
            unknownOffices.add(office);
            continue;
          }
          resolvedByOfficeOnlyCount++;
        }

        if (isSelfParentOfficeRow(address, officeRec.office_name)) {
          skippedParentRows++;
          continue;
        }

        const rawPrio = String(getSheetCell(row, "Priority") ?? "")
          .trim()
          .toLowerCase();
        const rawVer = String(
          getSheetCell(row, ["Verification", "Verified"]) ?? ""
        )
          .trim()
          .toLowerCase();

        const isHighPrio = [
          "1",
          "high",
          "frequent",
          "yes",
          "true",
          "priority",
        ].includes(rawPrio);
        const verExplicitVerified = [
          "verified",
          "yes",
          "true",
          "1",
          "v",
        ].includes(rawVer);
        const verExplicitUnverified = [
          "unverified",
          "no",
          "false",
          "0",
          "-1",
          "u",
        ].includes(rawVer);
        const isOfficeRow = Boolean(detectOfficeType(address));

        let priorityVal;
        if (isHighPrio) {
          priorityVal = 1;
        } else if (isOfficeRow) {
          priorityVal = 0;
        } else if (rawPrio === "verified" || verExplicitVerified) {
          priorityVal = 0;
        } else if (
          verExplicitUnverified ||
          rawPrio === "-1" ||
          rawPrio === "unverified"
        ) {
          priorityVal = -1;
        } else {
          priorityVal = markVerified ? 0 : -1;
        }

        const dedupKey = `${officeRec.id}|${address.toLowerCase()}`;
        if (dedupMap.has(dedupKey)) {
          inSheetDupRows++;
          const prev = dedupMap.get(dedupKey);
          if (priorityVal > prev.priority) prev.priority = priorityVal;
          continue;
        }

        dedupMap.set(dedupKey, {
          address,
          office: officeRec.office_name,
          pin: String(officeRec.pin ?? ""),
          officeRec,
          priority: priorityVal,
        });
      }

      setButtonState(uploadBtn, "idle");

      if (unknownPins.size > 0 || unknownOffices.size > 0) {
        const errBlocks = [];
        if (unknownPins.size > 0) {
          const pinList = Array.from(unknownPins).slice(0, 8).join(", ");
          errBlocks.push(`Invalid / Unknown 6-digit PIN(s):\n${pinList}`);
        }
        if (unknownOffices.size > 0) {
          const offList = Array.from(unknownOffices).slice(0, 8).join(", ");
          errBlocks.push(`Unknown Delivery Office(s):\n${offList}`);
        }
        alert(
          `Upload blocked:\n\n${errBlocks.join(
            "\n\n"
          )}\n\nTip: Download the Sample file and check the "Valid Offices" sheet for exact PINs & Office names.`
        );
        return;
      }

      const parsedEntries = Array.from(dedupMap.values());
      if (parsedEntries.length === 0) {
        showToast("ℹ️ No valid Address + PIN/Office rows found to upload.");
        return;
      }

      const analysis = analyzeUploadEntries(parsedEntries);

      // Per-office counts sorted by highest volume
      const perOfficeCounts = new Map();
      let prioCount = 0;
      let verifiedCount = 0;
      let unverifiedCount = 0;
      analysis.items.forEach((it) => {
        const key = `${it.office}|${it.pin}`;
        if (!perOfficeCounts.has(key)) {
          perOfficeCounts.set(key, {
            office: it.office,
            pin: it.pin,
            count: 0,
          });
        }
        perOfficeCounts.get(key).count++;

        if (it.priority === 1) prioCount++;
        else if (it.priority === 0) verifiedCount++;
        else unverifiedCount++;
      });

      const officeBreakdownList = Array.from(perOfficeCounts.values()).sort(
        (a, b) => b.count - a.count || a.office.localeCompare(b.office)
      );

      const tierPills = [];
      if (prioCount > 0) {
        tierPills.push(
          `<span class="confirm-pill is-priority">⚡ ${prioCount} Priority</span>`
        );
      }
      if (verifiedCount > 0) {
        tierPills.push(
          `<span class="confirm-pill is-regular">✓ ${verifiedCount} Verified</span>`
        );
      }
      if (unverifiedCount > 0) {
        tierPills.push(
          `<span class="confirm-pill is-unverified">⚠️ ${unverifiedCount} Unverified</span>`
        );
      }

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

      const resolutionParts = [];
      if (resolvedByPinCount > 0) {
        resolutionParts.push(`📍 ${resolvedByPinCount} via PIN`);
      }
      if (resolvedByOfficeOnlyCount > 0) {
        resolutionParts.push(`🏢 ${resolvedByOfficeOnlyCount} via Office`);
      }

      const pinOverrideWarningHtml =
        pinOverrodeOfficeCount > 0
          ? `<div class="confirm-callout is-warning">
               <strong>📍 PIN Overrode Office Name (${pinOverrodeOfficeCount} ${
              pinOverrodeOfficeCount === 1 ? "row" : "rows"
            })</strong>
               <div style="margin-top:4px;">${pinOverrideSamples.join("<br>")}${
              pinOverrodeOfficeCount > pinOverrideSamples.length
                ? `<br><span style="opacity:0.85;">+${
                    pinOverrodeOfficeCount - pinOverrideSamples.length
                  } more row(s)</span>`
                : ""
            }</div>
             </div>`
          : "";

      const hasRefFile = Boolean(excelReferenceFile);
      const dupCount = analysis.sameOfficeDupItems.length;
      const newCount = analysis.newItems.length;
      const verifyCount = analysis.verifyItems.length;
      const upgradeCount = analysis.upgradeItems.length;
      const defaultSkipDups =
        dupCount > 0 && newCount > 0 && upgradeCount === 0 && !hasRefFile;

      const sheetNotes = [];
      if (skippedBlankRows > 0) {
        sheetNotes.push(`${skippedBlankRows} blank/incomplete skipped`);
      }
      if (skippedDeletedStatusRows > 0) {
        sheetNotes.push(`${skippedDeletedStatusRows} Deleted-status skipped`);
      }
      if (inSheetDupRows > 0) {
        sheetNotes.push(`${inSheetDupRows} duplicate sheet rows merged`);
      }
      if (skippedParentRows > 0) {
        sheetNotes.push(`${skippedParentRows} parent HO/SO rows skipped`);
      }

      const dupDetails = [];
      if (verifyCount > 0) dupDetails.push(`${verifyCount} will verify`);
      const otherUpgrades = Math.max(0, upgradeCount - verifyCount);
      if (otherUpgrades > 0) dupDetails.push(`${otherUpgrades} will upgrade`);
      if (hasRefFile) dupDetails.push("linked to reference file");

      const dupStatusText =
        dupCount === 0
          ? `✅ All ${newCount} rows are new to the database`
          : dupDetails.length > 0
          ? `${newCount} new • ${dupCount} matched in DB (${dupDetails.join(
              ", "
            )})`
          : `${newCount} new • ${dupCount} already exist in DB`;

      const skipSubText = hasRefFile
        ? `Off by default so matched ${
            dupCount === 1 ? "row gets" : "rows get"
          } linked to your reference file in Record History.`
        : upgradeCount > 0
        ? `Turning this ON also skips ${
            verifyCount > 0 ? "verifying/upgrading" : "upgrading"
          } ${upgradeCount} existing ${
            upgradeCount === 1 ? "entry" : "entries"
          }.`
        : `Insert only the ${newCount} new ${newCount === 1 ? "row" : "rows"}.`;

      const skipToggleHtml =
        dupCount > 0
          ? `
          <div class="dm-toggle-row">
            <div style="min-width:0;">
              <strong style="display:block; font-size:12.5px; color:var(--text);">
                Skip ${dupCount} already-existing ${
              dupCount === 1 ? "row" : "rows"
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

      const OFFICE_CHIPS_LIMIT = 20;
      const officeBreakdownHtml =
        officeBreakdownList.length > 1
          ? `<div class="confirm-chips-section">
               <span class="confirm-chips-label">Target Offices (${
                 officeBreakdownList.length
               })</span>
               <div class="confirm-chips-wrap">
                 ${officeBreakdownList
                   .slice(0, OFFICE_CHIPS_LIMIT)
                   .map(
                     (o) =>
                       `<span class="confirm-chip is-office">🏢 ${escapeHTML(
                         o.office
                       )} (${escapeHTML(o.pin)}) — <b>${o.count}</b></span>`
                   )
                   .join("")}
                 ${
                   officeBreakdownList.length > OFFICE_CHIPS_LIMIT
                     ? `<span class="confirm-chip">+${
                         officeBreakdownList.length - OFFICE_CHIPS_LIMIT
                       } more offices</span>`
                     : ""
                 }
               </div>
             </div>`
          : "";

      const PREVIEW_LIMIT = 45;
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
            : it.priority === 1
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
          const baseLabel =
            officeBreakdownList.length === 1
              ? it.address
              : `${it.address} (${it.office})`;
          const label = showConflict
            ? `${baseLabel} ≈ ${it.sameOfficeMatchName}`
            : baseLabel;
          const dupAttr = it.isExactSameOfficeDup
            ? "exact"
            : it.isPhoneticSameOfficeDup
            ? "phonetic"
            : "0";
          return `<span class="${cls}" data-confirm-dup="${dupAttr}"${tip}>${icon}${escapeHTML(
            label
          )}</span>`;
        })
        .join("");
      const extraChipsHtml =
        analysis.totalCount > PREVIEW_LIMIT
          ? `<span class="confirm-chip">+${
              analysis.totalCount - PREVIEW_LIMIT
            } more</span>`
          : "";

      const officeSummary =
        officeBreakdownList.length === 1
          ? `🏢 ${escapeHTML(officeBreakdownList[0].office)} • 📍 ${escapeHTML(
              officeBreakdownList[0].pin
            )}`
          : `🏢 ${
              officeBreakdownList.length
            } Delivery Offices • Sheet: ${escapeHTML(firstSheetName)}`;

      const batchNoteHtml = batchDesc
        ? `<strong>📝 ${escapeHTML(batchDesc)}</strong>`
        : `<strong style="color:var(--text-light); font-weight:600;">No batch note added</strong>`;

      const excelRefMeta = excelReferenceFile
        ? getBatchReferenceTypeMeta(
            excelReferenceFile.mime,
            excelReferenceFile.name
          )
        : null;
      const excelRefTileHtml = excelReferenceFile
        ? `<div class="confirm-stat-tile is-full">
             <span>Reference File</span>
             <strong>${excelRefMeta.icon} ${escapeHTML(
            excelReferenceFile.name
          )}${
            excelReferenceFile.size
              ? ` (${escapeHTML(
                  formatFileSizeCompact(excelReferenceFile.size)
                )})`
              : ""
          }${
            saveSelfRef
              ? " • Imported Sheet"
              : excelReferenceFile.isExisting
              ? " • Shared File"
              : ""
          }</strong>
           </div>`
        : "";

      const bodyHtml = `
        <div class="confirm-hero-box">
          <div class="confirm-hero-office">📄 ${escapeHTML(file.name)}</div>
          <div class="confirm-hero-meta">
            <span>${officeSummary}</span>
          </div>
        </div>

        <div class="confirm-stat-grid">
          <div class="confirm-stat-tile">
            <span>Rows to Upload</span>
            <strong id="confirm-upload-count-val">${
              defaultSkipDups ? newCount : analysis.totalCount
            } ready</strong>
            <div style="font-size:11px; color:var(--text-light); margin-top:2px;">${
              breakdownParts.length
                ? breakdownParts.join(" • ")
                : `of ${jsonData.length} sheet rows`
            }</div>
          </div>
          <div class="confirm-stat-tile">
            <span>Office Lookup</span>
            <strong style="font-size:12px;">${
              resolutionParts.join(" • ") || "Matched"
            }</strong>
            <div style="font-size:11px; color:var(--text-light); margin-top:2px;">${
              officeBreakdownList.length
            } ${officeBreakdownList.length === 1 ? "office" : "offices"}</div>
          </div>
          <div class="confirm-stat-tile is-full">
            <span>Row Tiers</span>
            <div style="display:flex; flex-wrap:wrap; gap:5px; margin-top:4px;">${tierPills.join(
              ""
            )}</div>
          </div>
          <div class="confirm-stat-tile is-full">
            <span>Duplicate Check (Same Office)</span>
            <strong style="font-size:12.5px;">${dupStatusText}</strong>
          </div>
          <div class="confirm-stat-tile is-full">
            <span>Batch Description</span>
            ${batchNoteHtml}
          </div>
          ${excelRefTileHtml}
        </div>

        ${
          sheetNotes.length > 0
            ? `<div class="confirm-callout is-info">ℹ️ ${escapeHTML(
                sheetNotes.join(" • ")
              )}</div>`
            : ""
        }
        ${pinOverrideWarningHtml}
        ${buildSameOfficeDupWarningHTML(
          analysis,
          officeBreakdownList.length > 1
        )}
        ${buildSameOfficeVariantWarningHTML(analysis)}
        ${buildCrossOfficeWarningHTML(analysis)}
        ${buildPhoneticOverrideToggleHTML(analysis)}
        ${skipToggleHtml}
        ${officeBreakdownHtml}

        <div class="confirm-chips-section">
          <span class="confirm-chips-label">Addresses Preview (${
            analysis.totalCount
          })</span>
          <div class="confirm-chips-wrap">${previewChipsHtml}${extraChipsHtml}</div>
        </div>

        ${buildUploadDestinationHTML(true)}
      `;

      let skipDuplicates = defaultSkipDups;
      let allowPhoneticDup = false;
      const formatLabel = (count) =>
        count <= 0
          ? "0 New Rows"
          : `Upload ${count} ${count === 1 ? "Row" : "Rows"}`;

      showCustomConfirm(
        "Confirm Excel Bulk Upload",
        "Review offices, PIN routing, tiers, and addresses before importing.",
        formatLabel(skipDuplicates ? newCount : analysis.totalCount),
        () => {
          const finalEntries = resolveConfirmUploadItems(
            analysis,
            skipDuplicates,
            allowPhoneticDup
          );
          if (finalEntries.length === 0) return;
          executeExcelUpload({
            entries: finalEntries,
            fileName: file.name || null,
            batchDesc,
            referenceFile: excelReferenceFile,
          });
        },
        {
          tone: "primary",
          bodyHtml,
          onReady: ({ bodyEl, submitBtn }) => {
            wireConfirmSkipDupsToggle({
              bodyEl,
              submitBtn,
              analysis,
              newCount,
              totalCount: analysis.totalCount,
              formatLabel,
              onToggle: (skip, allowPhon) => {
                skipDuplicates = skip;
                allowPhoneticDup = allowPhon;
              },
            });
          },
        }
      );
    } catch (err) {
      console.error(err);
      alert("Error reading Excel file.");
      setButtonState(uploadBtn, "idle");
    }
  };
  reader.onerror = function () {
    alert("Could not read the selected Excel file. Please try again.");
    setButtonState(uploadBtn, "idle");
  };
  reader.readAsArrayBuffer(file);
}

async function executeExcelUpload({
  entries,
  fileName,
  batchDesc,
  referenceFile = null,
}) {
  const entriesSnapshot = entries.map((it) => ({ ...it }));
  const total = entriesSnapshot.length;

  // Reset Excel form & auto-switch to Search immediately
  const fileInput = document.getElementById("excel-file");
  if (fileInput) fileInput.value = "";
  clearExcelFileSelection();
  clearBatchRefFile("excel", Boolean(referenceFile));
  const selfRefChk = document.getElementById("excel-save-self-ref");
  if (selfRefChk) selfRefChk.checked = false;
  toggleExcelSelfReference(false);
  const excelDescEl = document.getElementById("excel-batch-description");
  if (excelDescEl) excelDescEl.value = "";
  const verifyChkEl = document.getElementById("excel-mark-verified");
  if (verifyChkEl) verifyChkEl.checked = false;
  switchDashboardView("search");

  let createdBatch = null;
  let normalDone = 0;
  let overrideDone = 0;

  runBackgroundJob({
    label: `Uploading ${total} Excel ${total === 1 ? "row" : "rows"}...`,
    run: async (updateLabel) => {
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

      if (
        typeof isBasePackDeliveryOffice === "function" &&
        typeof ensureDeliveryOfficeProvisioned === "function"
      ) {
        const provisionedByKey = new Map();
        const needsProvision = entriesSnapshot.some((it) =>
          isBasePackDeliveryOffice(it.officeRec)
        );
        if (needsProvision) {
          updateLabel("Provisioning Delivery Offices...");
          for (let i = 0; i < entriesSnapshot.length; i++) {
            const rec = entriesSnapshot[i].officeRec;
            if (!isBasePackDeliveryOffice(rec)) continue;
            const k = rec.office_key || normalizeOfficeKey(rec.office_name);
            let liveOff = provisionedByKey.get(k);
            if (!liveOff) {
              liveOff = await ensureDeliveryOfficeProvisioned(rec);
              provisionedByKey.set(k, liveOff);
            }
            entriesSnapshot[i].officeRec = liveOff;
          }
        }
      }

      if (!createdBatch) {
        createdBatch = await createUploadBatchRecord({
          uploadType: "excel_bulk",
          description: batchDesc,
          fileName,
          rowCount: total,
          userId: session.user.id,
          referenceFile,
        });
      }
      const batch = createdBatch;

      const normalEntries = entriesSnapshot.filter(
        (it) => !it.allowPhoneticDup
      );
      const overrideEntries = entriesSnapshot.filter((it) =>
        Boolean(it.allowPhoneticDup)
      );

      const CHUNK_SIZE = 500;
      let uploadedCount = normalDone + overrideDone;

      if (normalEntries.length > normalDone) {
        const formattedData = normalEntries.map((it) => ({
          Address: it.address,
          office_id: it.officeRec.id,
          priority: it.priority,
          user_id: session.user.id,
          last_modified_by: session.user.id,
          last_approved_by: session.user.id,
          upload_method: "excel_bulk",
          batch_id: batch.id,
          is_deleted: false,
        }));

        for (
          let start = normalDone;
          start < formattedData.length;
          start += CHUNK_SIZE
        ) {
          const chunk = formattedData.slice(start, start + CHUNK_SIZE);
          updateLabel(
            `Uploading Excel ${Math.min(
              uploadedCount + chunk.length,
              total
            )} / ${total}...`
          );
          const { error } = await supabaseClient
            .from("post_offices")
            .insert(chunk);
          if (error) {
            if (uploadedCount > 0) await fetchAllPostOffices(true);
            throw new Error(
              `Upload failed after ${uploadedCount} rows: ${error.message}`
            );
          }
          normalDone += chunk.length;
          uploadedCount = normalDone + overrideDone;
        }
      }

      if (overrideEntries.length > overrideDone) {
        const OVERRIDE_CHUNK = 200;
        const overridePayload = overrideEntries.map((it) => ({
          Address: it.address,
          office_id: it.officeRec.id,
          priority: it.priority,
          batch_id: batch.id,
          allow_phonetic_dup: true,
        }));

        for (
          let start = overrideDone;
          start < overridePayload.length;
          start += OVERRIDE_CHUNK
        ) {
          const chunk = overridePayload.slice(start, start + OVERRIDE_CHUNK);
          updateLabel(
            `Uploading Excel ${Math.min(
              uploadedCount + chunk.length,
              total
            )} / ${total}...`
          );
          const { error } = await supabaseClient.rpc(
            "admin_excel_bulk_insert",
            { p_rows: chunk }
          );
          if (error) {
            if (uploadedCount > 0) await fetchAllPostOffices(true);
            throw new Error(
              `Upload failed after ${uploadedCount} rows: ${error.message}`
            );
          }
          overrideDone += chunk.length;
          uploadedCount = normalDone + overrideDone;
        }
      }

      if (referenceFile?.previewUrl) {
        URL.revokeObjectURL(referenceFile.previewUrl);
        referenceFile.previewUrl = null;
      }
      await fetchAllPostOffices(true);
      if (typeof invalidateContributionsCache === "function") {
        invalidateContributionsCache();
      }
      showToast(`✅ Uploaded ${uploadedCount} rows (${batch.id})! (+25 pts)`);
    },
    restore: () => {
      switchDashboardView("upload");
      switchManualUploadTab("excel");
      const dEl = document.getElementById("excel-batch-description");
      if (dEl) dEl.value = batchDesc || "";
      if (referenceFile) applyBatchRefFileToScope("excel", referenceFile);
      showToast(
        "↩️ Restored Excel note/reference — re-select the Excel file to re-upload.",
        "info"
      );
    },
  });
}

async function downloadSampleExcel() {
  try {
    await ensureXLSXLoaded();
  } catch (_) {
    return showOfflineToast(
      "Excel library needs internet the first time.",
      true
    );
  }

  const offices =
    Array.isArray(cachedDeliveryOffices) && cachedDeliveryOffices.length > 0
      ? cachedDeliveryOffices
          .filter((d) => !d.is_home_hub)
          .sort((a, b) =>
            String(a.office_name || "").localeCompare(
              String(b.office_name || "")
            )
          )
      : [
          { office_name: "Chopan SO", office_type: "SO", pin: 231205 },
          { office_name: "Bijaipur SO", office_type: "SO", pin: 231303 },
        ];

  const off1 = offices[0];
  const off2 = offices[1] || offices[0];

  const wb = XLSX.utils.book_new();

  // Sheet 1: Upload Data (Only Sheet 1 is read on import)
  const sampleRows = [
    {
      Address: "Example Village BO",
      Office: off1.office_name,
      Pin: String(off1.pin || ""),
      Priority: "",
      Verification: "Verified",
    },
    {
      Address: "Example Priority Village",
      Office: off1.office_name,
      Pin: String(off1.pin || ""),
      Priority: 1,
      Verification: "Verified",
    },
    {
      Address: "Example PIN-Only Village",
      Office: "",
      Pin: String(off2.pin || ""),
      Priority: "",
      Verification: "Verified",
    },
    {
      Address: "Example Regular Village",
      Office: off2.office_name,
      Pin: "",
      Priority: "",
      Verification: "",
    },
  ];
  const wsData = XLSX.utils.json_to_sheet(sampleRows);
  wsData["!cols"] = [
    { wch: 28 },
    { wch: 24 },
    { wch: 12 },
    { wch: 12 },
    { wch: 15 },
  ];
  XLSX.utils.book_append_sheet(wb, wsData, "Upload Data");

  // Sheet 2: Live Valid Offices & PINs (synced directly from delivery_offices)
  const validOfficeRows = offices.map((o) => ({
    Office: o.office_name || "",
    Type: o.office_type || "SO",
    Pin: o.pin ? String(o.pin) : "",
  }));
  const wsOffices = XLSX.utils.json_to_sheet(validOfficeRows);
  wsOffices["!cols"] = [{ wch: 28 }, { wch: 10 }, { wch: 12 }];
  XLSX.utils.book_append_sheet(wb, wsOffices, "Valid Offices");

  // Sheet 3: Format Guide
  const guideRows = [
    {
      Column: "Address",
      Required: "Yes *",
      Accepted_Values: "Village, Mohalla, Locality, or BO name",
      Notes:
        "BO rows are always Verified. Parent HO/SO self-rows are skipped automatically.",
    },
    {
      Column: "Pin",
      Required: "Pin OR Office *",
      Accepted_Values: "Valid 6-digit PIN from 'Valid Offices' sheet",
      Notes:
        "Takes priority over Office if both are filled (prevents office spelling typos). Office can be left blank when Pin is valid.",
    },
    {
      Column: "Office",
      Required: "Pin OR Office *",
      Accepted_Values: "Exact Delivery Office name from 'Valid Offices' sheet",
      Notes:
        "Used when Pin is blank. If both Pin and Office are filled, Pin decides the target office.",
    },
    {
      Column: "Priority",
      Required: "Optional",
      Accepted_Values: "1, yes, high, frequent, verified, or blank",
      Notes:
        "1/yes/high/frequent = Priority (always Verified). Blank = Regular.",
    },
    {
      Column: "Verification",
      Required: "Optional",
      Accepted_Values: "Verified, Unverified, or blank",
      Notes:
        "Compatible with exported DB sheets. Blank follows the in-app 'Mark Regular Rows as Verified' toggle. BO & Priority are always Verified.",
    },
    {
      Column: "Status",
      Required: "Optional",
      Accepted_Values: "Active or Deleted (from DB exports)",
      Notes:
        "Rows marked Deleted are automatically skipped if re-importing an exported database sheet.",
    },
    {
      Column: "General Tips",
      Required: "Info",
      Accepted_Values: "Only Sheet 1 ('Upload Data') is imported",
      Notes:
        "Delete the 4 example rows before uploading. Re-uploading an existing address in the same office verifies/upgrades it and links any attached reference file.",
    },
  ];
  const wsGuide = XLSX.utils.json_to_sheet(guideRows);
  wsGuide["!cols"] = [{ wch: 16 }, { wch: 18 }, { wch: 40 }, { wch: 62 }];
  XLSX.utils.book_append_sheet(wb, wsGuide, "Guide");

  XLSX.writeFile(wb, "DakMitra_Upload_Template.xlsx");
  showToast(
    `📥 Template downloaded (${validOfficeRows.length} valid offices included)!`,
    "success"
  );
}

// =========================================================
// PAST UPLOAD BATCHES MANAGER & SHARED REFERENCE LIBRARY
// =========================================================
const pastBatchesState = {
  items: [],
  profilesMap: {},
  filter: "all", // 'all' | 'missing' | 'hasfile'
  search: "",
  selectedIds: new Set(),
  searchTimer: null,
};

const batchRefModalState = {
  mode: "picker", // 'picker' | 'edit'
  targetScope: null, // 'bulk' | 'quick-add' | 'excel'
  batchIds: [],
  origDesc: "",
  stagedRef: null,
  refDirty: false,
  clearRef: false,
  libraryItems: [],
  libraryOpen: true,
  onSaved: null,
};

async function openPastBatchesModal() {
  if (!isCurrentUserAdmin && !isCurrentUserSuperadmin) {
    return showToast("🚫 Admin privileges required.", "warning");
  }
  if (!(await ensureOnline("Connect to internet to manage past batches."))) {
    return;
  }

  window.ensureModalMounted?.("past-batches-modal-overlay");
  pastBatchesState.filter = "all";
  pastBatchesState.search = "";
  pastBatchesState.selectedIds.clear();
  const searchEl = document.getElementById("past-batches-search");
  if (searchEl) searchEl.value = "";

  document.getElementById("past-batches-modal-overlay")?.classList.add("show");
  if (navigator.vibrate) navigator.vibrate(16);
  await loadPastBatchesList();
}

function closePastBatchesModal() {
  document
    .getElementById("past-batches-modal-overlay")
    ?.classList.remove("show");
  pastBatchesState.selectedIds.clear();
}

async function loadPastBatchesList() {
  const listEl = document.getElementById("past-batches-list");
  if (!listEl) return;
  listEl.innerHTML = `<div class="skeleton-card"><div class="skeleton-line medium"></div><div class="skeleton-line short"></div></div>`;

  try {
    await ensureSupabaseReady();
    const { data, error } = await supabaseClient
      .from("upload_batches")
      .select(
        "id, upload_type, description, file_name, target_office, row_count, created_by, created_at, reverted_at, revert_reason, reference_path, reference_name, reference_mime, reference_size, reference_sha256"
      )
      .order("created_at", { ascending: false })
      .limit(200);
    if (error) throw error;

    const rows = Array.isArray(data) ? data : [];
    pastBatchesState.items = rows;

    const uids = Array.from(
      new Set(rows.map((r) => r.created_by).filter(Boolean))
    );
    const profilesMap = {};
    if (uids.length > 0) {
      const { data: pData } = await supabaseClient.rpc(
        "get_public_profiles_by_ids",
        { user_ids: uids }
      );
      if (Array.isArray(pData)) {
        pData.forEach((p) => {
          profilesMap[p.id] = p;
        });
      }
    }
    pastBatchesState.profilesMap = profilesMap;

    const validIds = new Set(rows.map((r) => r.id));
    pastBatchesState.selectedIds.forEach((id) => {
      if (!validIds.has(id)) pastBatchesState.selectedIds.delete(id);
    });

    renderPastBatchesList();
  } catch (err) {
    listEl.innerHTML = `<div class="list-empty" style="color: #ef4444;">Failed to load batches: ${escapeHTML(
      err.message
    )}</div>`;
  }
}

function setPastBatchesFilter(filter) {
  pastBatchesState.filter = ["all", "missing", "hasfile"].includes(filter)
    ? filter
    : "all";
  if (navigator.vibrate) navigator.vibrate(14);
  renderPastBatchesList();
}

function handlePastBatchesSearch() {
  clearTimeout(pastBatchesState.searchTimer);
  pastBatchesState.searchTimer = setTimeout(() => {
    pastBatchesState.search = (
      document.getElementById("past-batches-search")?.value || ""
    )
      .trim()
      .toLowerCase();
    renderPastBatchesList();
  }, 150);
}

function getFilteredPastBatches() {
  const q = pastBatchesState.search;
  const textMatched = pastBatchesState.items.filter((b) => {
    if (!q) return true;
    const creator = pastBatchesState.profilesMap[b.created_by]?.name || "";
    const hay = `${b.id} ${b.target_office || ""} ${b.file_name || ""} ${
      b.description || ""
    } ${b.reference_name || ""} ${creator}`.toLowerCase();
    return hay.includes(q);
  });

  const filtered = textMatched.filter((b) => {
    if (pastBatchesState.filter === "missing") return !b.reference_path;
    if (pastBatchesState.filter === "hasfile") return Boolean(b.reference_path);
    return true;
  });

  return { textMatched, filtered };
}

function togglePastBatchSelection(batchId) {
  const id = String(batchId || "");
  if (!id) return;
  if (pastBatchesState.selectedIds.has(id)) {
    pastBatchesState.selectedIds.delete(id);
  } else {
    pastBatchesState.selectedIds.add(id);
  }
  if (navigator.vibrate) navigator.vibrate(14);
  renderPastBatchesList();
}

function selectVisibleMissingBatches() {
  const { filtered } = getFilteredPastBatches();
  filtered.forEach((b) => {
    if (!b.reference_path) pastBatchesState.selectedIds.add(b.id);
  });
  if (navigator.vibrate) navigator.vibrate(16);
  renderPastBatchesList();
}

function clearPastBatchesSelection() {
  pastBatchesState.selectedIds.clear();
  renderPastBatchesList();
}

function renderPastBatchesList() {
  const listEl = document.getElementById("past-batches-list");
  if (!listEl) return;

  const { textMatched, filtered } = getFilteredPastBatches();
  const missingCnt = textMatched.filter((b) => !b.reference_path).length;
  const hasFileCnt = textMatched.length - missingCnt;

  const setTxt = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.textContent = String(val);
  };
  setTxt("pb-count-all", textMatched.length);
  setTxt("pb-count-missing", missingCnt);
  setTxt("pb-count-hasfile", hasFileCnt);

  const subEl = document.getElementById("past-batches-subtitle");
  if (subEl) {
    const totalAll = pastBatchesState.items.length;
    const totalMissing = pastBatchesState.items.filter(
      (b) => !b.reference_path
    ).length;
    subEl.textContent = `${totalAll} batches • ${totalMissing} missing reference file`;
  }

  ["all", "missing", "hasfile"].forEach((k) => {
    document
      .getElementById(`pb-chip-${k}`)
      ?.classList.toggle("active", pastBatchesState.filter === k);
  });

  const selCount = pastBatchesState.selectedIds.size;
  const bulkBar = document.getElementById("past-batches-bulk-bar");
  const selInfo = document.getElementById("past-batches-select-info");
  const clearSelBtn = document.getElementById("pb-clear-select-btn");
  const attachSelBtn = document.getElementById("pb-attach-selected-btn");
  const selMissingBtn = document.getElementById("pb-select-missing-btn");

  bulkBar?.classList.toggle("has-selection", selCount > 0);
  if (selInfo) {
    selInfo.textContent =
      selCount > 0
        ? `${selCount} ${selCount === 1 ? "batch" : "batches"} selected`
        : "Select batches to link 1 shared file";
  }
  clearSelBtn?.classList.toggle("hidden", selCount === 0);
  attachSelBtn?.classList.toggle("hidden", selCount === 0);
  if (attachSelBtn && selCount > 0) {
    attachSelBtn.textContent = `📎 Attach to ${selCount}`;
  }
  selMissingBtn?.classList.toggle(
    "hidden",
    filtered.every((b) => Boolean(b.reference_path))
  );

  // Count shared file reuse across all loaded batches
  const pathCountMap = new Map();
  pastBatchesState.items.forEach((b) => {
    if (b.reference_path) {
      pathCountMap.set(
        b.reference_path,
        (pathCountMap.get(b.reference_path) || 0) + 1
      );
    }
  });

  if (filtered.length === 0) {
    listEl.innerHTML = `<div class="list-empty" style="margin: 0; padding: 26px 14px;">No upload batches match this filter.</div>`;
    return;
  }

  const typeLabelMap = {
    excel_bulk: `${DM_ICONS.excel} Excel`,
    quick_add: "⚡ Quick-Add",
    bulk_same_office: "⚡ Bulk",
  };

  listEl.innerHTML = filtered
    .map((b) => {
      const isSelected = pastBatchesState.selectedIds.has(b.id);
      const safeIdJs = escapeForOnclick(b.id);
      const typeLabel = typeLabelMap[b.upload_type] || b.upload_type;
      const dtStr = b.created_at
        ? new Date(b.created_at).toLocaleDateString("en-IN", {
            day: "numeric",
            month: "short",
            year: "numeric",
          })
        : "";
      const creatorName =
        pastBatchesState.profilesMap[b.created_by]?.name || "Staff / Admin";
      const metaParts = [];
      if (b.target_office) metaParts.push(`🏢 ${escapeHTML(b.target_office)}`);
      if (b.file_name) metaParts.push(`📄 ${escapeHTML(b.file_name)}`);
      metaParts.push(`${b.row_count || 0} rows`);
      metaParts.push(`👤 ${escapeHTML(creatorName)}`);
      if (dtStr) metaParts.push(escapeHTML(dtStr));

      const sharedCount = b.reference_path
        ? pathCountMap.get(b.reference_path) || 1
        : 0;
      const sharedBadgeHtml =
        sharedCount > 1
          ? `<span class="past-batch-shared-tag" title="Linked to ${sharedCount} batches">🔗 Shared (${sharedCount})</span>`
          : "";
      const refBtnHtml = b.reference_path
        ? buildBatchReferenceButtonHTML(b)
        : "";

      return `
        <div class="past-batch-card ${isSelected ? "is-selected" : ""}">
          <div class="past-batch-head">
            <button
              type="button"
              class="dup-row-select-btn"
              onclick="togglePastBatchSelection('${safeIdJs}')"
              aria-pressed="${isSelected ? "true" : "false"}"
              title="Select batch"
            >✓</button>
            <div class="past-batch-main" onclick="openPastBatchSummary('${safeIdJs}')" title="Tap to view batch summary &amp; uploaded addresses">
              <div class="past-batch-top">
                <span class="dm-batch-id-pill">${escapeHTML(b.id)}</span>
                <span class="dup-pill is-neutral">${typeLabel}</span>
                ${
                  b.reverted_at
                    ? `<span class="dup-pill is-reopened">↩️ Undone</span>`
                    : ""
                }
                ${sharedBadgeHtml}
                <span class="past-batch-chevron" aria-hidden="true">›</span>
              </div>
              <div class="past-batch-meta">${metaParts.join(" • ")}</div>
              ${
                b.description
                  ? `<div class="dm-batch-note" style="margin-top: 6px;">📝 ${escapeHTML(
                      b.description
                    )}</div>`
                  : ""
              }
              ${refBtnHtml}
            </div>
          </div>

          <div class="past-batch-footer">
            <button
              type="button"
              class="dm-btn ${
                b.reference_path ? "dm-btn-secondary" : "dm-btn-primary-soft"
              } dm-btn-sm"
              onclick="openBatchRefEditorForIds(['${safeIdJs}'])"
            >${
              b.reference_path ? "✏️ Edit / Replace" : "📎 Attach File / Note"
            }</button>
            ${
              b.reference_path
                ? `<button
                     type="button"
                     class="dm-btn dm-btn-danger-soft dm-btn-sm"
                     onclick="confirmRemoveBatchReference('${safeIdJs}', ${sharedCount})"
                   >🗑️ Remove File</button>`
                : ""
            }
          </div>
        </div>`;
    })
    .join("");
}

function confirmRemoveBatchReference(batchId, sharedCount = 1) {
  const note =
    sharedCount > 1
      ? `This unlinks the file from batch ${batchId}. Other ${
          sharedCount - 1
        } shared batch(es) will keep using it safely.`
      : `This removes the reference file from batch ${batchId} and deletes it from Storage.`;

  showCustomConfirm(
    "Remove Reference File?",
    note,
    "Remove File",
    async () => {
      if (!(await ensureOnline("Connect to internet to update batch."))) return;
      try {
        await updateUploadBatchesMetadata({
          batchIds: [batchId],
          updateReference: true,
          clearReference: true,
          userId: currentUserId,
        });
        clearAllCachedRecordHistories();
        invalidateApprovalsCache();
        if (typeof fetchPostOfficeRefIndexBackground === "function") {
          fetchPostOfficeRefIndexBackground(true);
        }
        showToast("🗑️ Reference file removed.", "success");
        await loadPastBatchesList();
      } catch (err) {
        alert("Failed to remove file: " + err.message);
      }
    },
    { tone: "danger" }
  );
}
// --- BATCH UPLOAD SUMMARY MODAL ---
const pastBatchSummaryCache = new Map();
const batchSummaryState = {
  openSeq: 0,
  batchId: "",
  batch: null,
  items: [],
  filter: "all",
  search: "",
  showAll: false,
  searchTimer: null,
};

function closePastBatchSummary() {
  batchSummaryState.openSeq++;
  clearTimeout(batchSummaryState.searchTimer);
  batchSummaryState.searchTimer = null;
  document
    .getElementById("batch-summary-modal-overlay")
    ?.classList.remove("show");
}

function getBatchSummaryLinkMeta(linkType) {
  switch (String(linkType || "")) {
    case "PENDING_ADD":
      return { tag: "⏳", label: "Pending approval", isMatched: false };
    case "BATCH_VERIFY":
      return { tag: "✓", label: "Verified by this batch", isMatched: true };
    case "BATCH_VERIFY_PRIORITY":
      return {
        tag: "⚡",
        label: "Verified & set Priority by this batch",
        isMatched: true,
      };
    case "BATCH_PRIORITY":
      return {
        tag: "⚡",
        label: "Set Priority by this batch",
        isMatched: true,
      };
    case "BATCH_UPGRADE":
      return { tag: "📮", label: "Upgraded by this batch", isMatched: true };
    case "BATCH_REFERENCE":
      return { tag: "📎", label: "Referenced by this batch", isMatched: true };
    default:
      return { tag: "", label: "Added in this batch", isMatched: false };
  }
}

async function openPastBatchSummary(batchId, options = {}) {
  const cleanId = String(batchId || "").trim();
  if (!cleanId) return;

  const batch = pastBatchesState.items.find((b) => b.id === cleanId) || null;
  if (!batch) return;

  window.ensureModalMounted?.("batch-summary-modal-overlay");
  const seq = ++batchSummaryState.openSeq;
  batchSummaryState.batchId = cleanId;
  batchSummaryState.batch = batch;
  batchSummaryState.items = [];
  batchSummaryState.filter = "all";
  batchSummaryState.search = "";
  batchSummaryState.showAll = false;

  const searchEl = document.getElementById("bsum-search-input");
  if (searchEl) {
    searchEl.value = "";
    window.syncInputClearButton?.(searchEl);
  }
  const scrollEl = document.getElementById("bsum-scroll");
  if (scrollEl) scrollEl.scrollTop = 0;

  document.getElementById("bsum-title").textContent = `Batch ${cleanId}`;
  document.getElementById("bsum-subtitle").textContent =
    "Loading uploaded addresses...";
  document.getElementById("bsum-filter-wrap")?.classList.add("hidden");
  const listEl = document.getElementById("bsum-addresses-list");
  if (listEl) {
    listEl.innerHTML = `<div class="skeleton-card"><div class="skeleton-line medium"></div><div class="skeleton-line short"></div></div>`;
  }

  renderBatchSummaryMeta();
  renderBatchSummaryFooter();
  document.getElementById("batch-summary-modal-overlay")?.classList.add("show");
  if (navigator.vibrate) navigator.vibrate(14);

  let items = null;
  if (!options.forceRefresh) {
    if (pastBatchSummaryCache.has(cleanId)) {
      items = pastBatchSummaryCache.get(cleanId);
    } else if (
      typeof refViewerBatchAddrCache !== "undefined" &&
      refViewerBatchAddrCache.has(cleanId)
    ) {
      items = refViewerBatchAddrCache.get(cleanId);
    }
  }

  if (!items) {
    if (!navigator.onLine) {
      if (seq !== batchSummaryState.openSeq) return;
      document.getElementById("bsum-subtitle").textContent =
        "Offline — not cached yet";
      if (listEl) {
        listEl.innerHTML = `<div class="list-empty" style="margin: 0; padding: 22px 14px;">📴 Connect to internet once to load addresses for this batch.</div>`;
      }
      return;
    }

    try {
      await ensureSupabaseReady();
      const { data, error } = await supabaseClient.rpc("get_batch_addresses", {
        p_batch_id: cleanId,
      });
      if (error) throw error;
      items = Array.isArray(data) ? data : [];
      pastBatchSummaryCache.set(cleanId, items);
      if (typeof refViewerBatchAddrCache !== "undefined") {
        refViewerBatchAddrCache.set(cleanId, items);
      }
    } catch (err) {
      if (seq !== batchSummaryState.openSeq) return;
      document.getElementById("bsum-subtitle").textContent =
        "Could not load addresses";
      if (listEl) {
        listEl.innerHTML = `<div class="list-empty" style="margin: 0; padding: 22px 14px; color: #ef4444;">Failed to load addresses: ${escapeHTML(
          err?.message || "Unknown error"
        )}</div>`;
      }
      return;
    }
  }

  if (seq !== batchSummaryState.openSeq) return;
  batchSummaryState.items = items.map((it, idx) => ({ ...it, _idx: idx }));
  renderBatchSummaryMeta();
  renderBatchSummaryAddresses();
  renderBatchSummaryFooter();
}

function renderBatchSummaryMeta() {
  const metaEl = document.getElementById("bsum-meta-area");
  const subEl = document.getElementById("bsum-subtitle");
  const b = batchSummaryState.batch;
  if (!metaEl || !b) return;

  const items = batchSummaryState.items;
  const typeLabelMap = {
    excel_bulk: `${DM_ICONS.excel} Excel Upload`,
    quick_add: "⚡ Quick-Add",
    bulk_same_office: "⚡ Bulk Same-Office",
  };
  const typeLabelHtml =
    typeLabelMap[b.upload_type] || escapeHTML(b.upload_type || "");
  const dtStr = b.created_at
    ? new Date(b.created_at).toLocaleString("en-IN", {
        dateStyle: "medium",
        timeStyle: "short",
      })
    : "";
  const creatorProf = b.created_by
    ? pastBatchesState.profilesMap[b.created_by]
    : null;
  const creatorLink = renderUserProfileLink(
    b.created_by,
    creatorProf?.name || "Staff / Admin"
  );

  const officeSet = new Set(
    items.map((it) => `${it.office_name || ""}|${it.pin || ""}`)
  );

  let createdCnt = 0;
  let matchedCnt = 0;
  let pendingCnt = 0;
  let boCnt = 0;
  let prioCnt = 0;
  let verifiedCnt = 0;
  let unverifiedCnt = 0;

  items.forEach((it) => {
    const isPending = it.link_type === "PENDING_ADD";
    if (it.link_type === "CREATED") createdCnt++;
    else if (isPending) pendingCnt++;
    else matchedCnt++;

    const ot = detectOfficeType(it.address);
    const pr = Number(it.priority);
    if (ot) boCnt++;
    else if (pr >= 1) prioCnt++;
    else if (pr === -1) unverifiedCnt++;
    else if (!isPending) verifiedCnt++;
  });

  if (subEl) {
    const offCount = officeSet.size || (b.target_office ? 1 : 0);
    subEl.innerHTML = `${typeLabelHtml} • ${items.length} active/pending${
      offCount > 0
        ? ` • ${offCount} ${offCount === 1 ? "office" : "offices"}`
        : ""
    }`;
  }

  const tierPills = [];
  if (boCnt > 0) {
    tierPills.push(`<span class="dup-pill is-neutral">📮 ${boCnt} BO</span>`);
  }
  if (prioCnt > 0) {
    tierPills.push(
      `<span class="confirm-pill is-priority">⚡ ${prioCnt} Priority</span>`
    );
  }
  if (verifiedCnt > 0) {
    tierPills.push(
      `<span class="confirm-pill is-regular">✓ ${verifiedCnt} Verified</span>`
    );
  }
  if (unverifiedCnt > 0) {
    tierPills.push(
      `<span class="confirm-pill is-unverified">⚠️ ${unverifiedCnt} Unverified</span>`
    );
  }
  if (pendingCnt > 0) {
    tierPills.push(
      `<span class="dup-pill is-phonetic">⏳ ${pendingCnt} Pending</span>`
    );
  }

  const linkBreakdown = [];
  if (createdCnt > 0) linkBreakdown.push(`${createdCnt} added`);
  if (matchedCnt > 0) linkBreakdown.push(`${matchedCnt} matched/verified`);
  if (pendingCnt > 0) linkBreakdown.push(`${pendingCnt} pending`);

  const heroTitle = b.file_name
    ? `📄 ${escapeHTML(b.file_name)}`
    : b.target_office
    ? `🏢 ${escapeHTML(b.target_office)}`
    : `📦 ${escapeHTML(b.id)}`;

  const refBtnHtml = b.reference_path
    ? buildBatchReferenceButtonHTML(b, {
        batchId: b.id,
        batchDescription: b.description || "",
      })
    : `<span style="font-size: 12px; color: var(--text-light); font-weight: 600;">No reference file attached</span>`;

  const undoneHtml = b.reverted_at
    ? `<div class="confirm-callout is-warning" style="margin-top: 8px;">
         ↩️ <strong>Batch Undone</strong> on ${escapeHTML(
           new Date(b.reverted_at).toLocaleString("en-IN", {
             dateStyle: "medium",
             timeStyle: "short",
           })
         )}${
        b.revert_reason ? `<br>📝 Reason: ${escapeHTML(b.revert_reason)}` : ""
      }
       </div>`
    : "";

  const diffNoteHtml =
    !b.reverted_at &&
    items.length > 0 &&
    Number(b.row_count || 0) > items.length
      ? `<div class="confirm-callout is-info" style="margin-top: 8px;">
           ℹ️ Uploaded <b>${b.row_count}</b> rows originally; <b>${items.length}</b> are currently active/pending (others may have been deleted or merged).
         </div>`
      : "";

  metaEl.innerHTML = `
    <div class="confirm-hero-box">
      <div class="confirm-hero-office">${heroTitle}</div>
      <div class="confirm-hero-meta">
        <span>👤 ${creatorLink}</span>
        ${dtStr ? `<span>•</span><span>${escapeHTML(dtStr)}</span>` : ""}
      </div>
      ${
        b.description
          ? `<div class="dm-batch-note" style="margin-top: 6px;">📝 ${escapeHTML(
              b.description
            )}</div>`
          : ""
      }
    </div>

    <div class="confirm-stat-grid" style="margin-top: 8px;">
      <div class="confirm-stat-tile">
        <span>Uploaded Rows</span>
        <strong>${b.row_count || 0}</strong>
      </div>
      <div class="confirm-stat-tile">
        <span>Active in Batch</span>
        <strong>${items.length}</strong>
        ${
          linkBreakdown.length > 0
            ? `<div style="font-size: 11px; color: var(--text-light); margin-top: 2px;">${escapeHTML(
                linkBreakdown.join(" • ")
              )}</div>`
            : ""
        }
      </div>
      ${
        tierPills.length > 0
          ? `<div class="confirm-stat-tile is-full">
               <span>Live Breakdown</span>
               <div style="display: flex; flex-wrap: wrap; gap: 5px; margin-top: 4px;">${tierPills.join(
                 ""
               )}</div>
             </div>`
          : ""
      }
      <div class="confirm-stat-tile is-full">
        <span>Reference File</span>
        <div style="margin-top: 2px;">${refBtnHtml}</div>
      </div>
    </div>
    ${undoneHtml}
    ${diffNoteHtml}
  `;
}

function handleBatchSummarySearch() {
  clearTimeout(batchSummaryState.searchTimer);
  batchSummaryState.searchTimer = setTimeout(() => {
    batchSummaryState.search = (
      document.getElementById("bsum-search-input")?.value || ""
    )
      .trim()
      .toLowerCase();
    batchSummaryState.showAll = false;
    renderBatchSummaryAddresses();
  }, 150);
}

function setBatchSummaryFilter(filter) {
  batchSummaryState.filter = filter || "all";
  batchSummaryState.showAll = false;
  if (navigator.vibrate) navigator.vibrate(14);
  renderBatchSummaryAddresses();
}

function expandBatchSummaryAddresses() {
  batchSummaryState.showAll = true;
  renderBatchSummaryAddresses();
}

function renderBatchSummaryAddresses() {
  const filterWrap = document.getElementById("bsum-filter-wrap");
  const chipsEl = document.getElementById("bsum-filter-chips");
  const listEl = document.getElementById("bsum-addresses-list");
  const b = batchSummaryState.batch;
  if (!listEl || !b) return;

  const all = batchSummaryState.items;
  if (all.length === 0) {
    filterWrap?.classList.add("hidden");
    listEl.innerHTML = `<div class="list-empty" style="margin: 0; padding: 22px 14px;">${
      b.reverted_at
        ? "All addresses from this batch were undone."
        : "No active or pending addresses remain for this batch."
    }</div>`;
    return;
  }

  filterWrap?.classList.remove("hidden");

  const q = batchSummaryState.search;
  const textMatched = q
    ? all.filter((it) => {
        const hay = `${it.address || ""} ${it.uploaded_address || ""} ${
          it.office_name || ""
        } ${it.pin || ""}`.toLowerCase();
        return hay.includes(q);
      })
    : all;

  const isCat = (it, cat) => {
    const ot = detectOfficeType(it.address);
    const pr = Number(it.priority);
    const isPending = it.link_type === "PENDING_ADD";
    if (cat === "office") return Boolean(ot);
    if (cat === "priority") return !ot && pr >= 1;
    if (cat === "verified") return !ot && pr === 0 && !isPending;
    if (cat === "unverified") return !ot && pr === -1;
    if (cat === "matched") return it.link_type !== "CREATED" && !isPending;
    if (cat === "pending") return isPending;
    return true;
  };

  const catDefs = [
    { key: "all", label: "All", cls: "" },
    { key: "office", label: "📮 Offices", cls: "is-office" },
    { key: "priority", label: "⚡ Priority", cls: "is-priority" },
    { key: "verified", label: "✓ Verified", cls: "is-regular" },
    { key: "unverified", label: "⚠️ Unverified", cls: "is-unverified" },
    { key: "matched", label: "🔗 Matched", cls: "is-office" },
    { key: "pending", label: "⏳ Pending", cls: "is-priority" },
  ];

  if (chipsEl) {
    const visibleCats = catDefs.filter(
      (c) => c.key === "all" || all.some((it) => isCat(it, c.key))
    );
    if (!visibleCats.some((c) => c.key === batchSummaryState.filter)) {
      batchSummaryState.filter = "all";
    }
    chipsEl.innerHTML = visibleCats
      .map((c) => {
        const cnt =
          c.key === "all"
            ? textMatched.length
            : textMatched.filter((it) => isCat(it, c.key)).length;
        const active = batchSummaryState.filter === c.key ? "active" : "";
        return `<button type="button" class="dir-filter-chip ${c.cls} ${active}" onclick="setBatchSummaryFilter('${c.key}')">
          <span>${c.label}</span>
          <span class="dir-chip-count">${cnt}</span>
        </button>`;
      })
      .join("");
  }

  const filtered =
    batchSummaryState.filter === "all"
      ? textMatched
      : textMatched.filter((it) => isCat(it, batchSummaryState.filter));

  if (filtered.length === 0) {
    listEl.innerHTML = `<div class="list-empty" style="margin: 0; padding: 20px 14px;">No addresses match this filter.</div>`;
    return;
  }

  const RENDER_CAP = 120;
  const visible = batchSummaryState.showAll
    ? filtered
    : filtered.slice(0, RENDER_CAP);
  const remaining = filtered.length - visible.length;

  const groups = new Map();
  visible.forEach((it) => {
    const offName = it.office_name || "Unknown Office";
    const pinStr = it.pin ? String(it.pin) : "";
    const gKey = `${offName}|${pinStr}`;
    if (!groups.has(gKey)) {
      groups.set(gKey, { office: offName, pin: pinStr, items: [] });
    }
    groups.get(gKey).items.push(it);
  });

  const hintText = b.reference_path
    ? "💡 Tap any address to open & highlight it in the reference file."
    : "💡 Tap any address to view its Record History (attach a file to highlight in-file).";

  const groupsHtml = Array.from(groups.values())
    .map((g) => {
      const chipsHtml = g.items
        .map((it) => {
          const ot = detectOfficeType(it.address);
          const pr = Number(it.priority);
          const isPending = it.link_type === "PENDING_ADD";
          const linkMeta = getBatchSummaryLinkMeta(it.link_type);
          const addr = String(it.address || "").trim();
          const upAddr = String(it.uploaded_address || "").trim();
          const showAlt = upAddr && upAddr.toLowerCase() !== addr.toLowerCase();

          const tierCls = isPending
            ? "is-pending"
            : ot
            ? "clickable-office-chip"
            : pr >= 1
            ? "priority-address-chip"
            : pr === -1
            ? "unverified-address-chip"
            : "verified-address-chip";

          const icon = isPending
            ? "⏳ "
            : ot
            ? "📮 "
            : pr >= 1
            ? "⚡ "
            : pr === -1
            ? "⚠️ "
            : "";

          const tip = [
            linkMeta.label,
            showAlt ? `Uploaded as: ${upAddr}` : "",
            b.reference_path ? "Tap to highlight in reference file" : "",
          ]
            .filter(Boolean)
            .join(" • ");

          return `<button
            type="button"
            class="directory-address-chip bsum-addr-chip ${tierCls}"
            title="${escapeHTML(tip)}"
            onclick="openBatchSummaryAddress(${it._idx})"
          >
            <span>${icon}${escapeHTML(addr)}</span>
            ${
              showAlt
                ? `<span class="bsum-addr-alt">(${escapeHTML(upAddr)})</span>`
                : ""
            }
          </button>`;
        })
        .join("");

      return `
        <div class="bsum-office-group">
          <div class="bsum-office-head">
            <span class="bsum-office-name">🏢 ${escapeHTML(g.office)}</span>
            <span class="bsum-office-pin">${
              g.pin ? `📍 ${escapeHTML(g.pin)} • ` : ""
            }${g.items.length}</span>
          </div>
          <div class="bsum-chips-wrap">${chipsHtml}</div>
        </div>`;
    })
    .join("");

  const moreHtml =
    remaining > 0
      ? `<div style="text-align: center; padding: 4px 0;">
           <button type="button" class="dm-btn dm-btn-secondary dm-btn-sm" onclick="expandBatchSummaryAddresses()">
             Show All (${remaining} more)
           </button>
         </div>`
      : "";

  listEl.innerHTML = `<div class="bsum-hint-line">${hintText}</div>${groupsHtml}${moreHtml}`;
}

function openBatchSummaryAddress(idx) {
  const b = batchSummaryState.batch;
  const it = batchSummaryState.items[idx];
  if (!b || !it) return;

  if (b.reference_path) {
    openBatchReferenceFile(
      b.reference_path,
      b.reference_name || "Reference File",
      b.reference_mime || "",
      {
        batchId: b.id,
        batchDescription: b.description || "",
        highlightPoId: it.post_office_id ?? null,
        highlightAddress: it.address || "",
        uploadedAddress: it.uploaded_address || it.address || "",
      }
    );
    return;
  }

  if (it.post_office_id) {
    viewHistory(it.post_office_id);
  } else {
    showToast(
      "⏳ Pending approval — attach a reference file to inspect in-file.",
      "info"
    );
  }
}

function renderBatchSummaryFooter() {
  const footerEl = document.getElementById("bsum-footer-actions");
  const b = batchSummaryState.batch;
  if (!footerEl || !b) return;

  const canUndo =
    !b.reverted_at &&
    (isCurrentUserAdmin || isCurrentUserSuperadmin) &&
    typeof undoUploadBatch === "function";

  footerEl.innerHTML = `
    <button
      type="button"
      class="dm-btn ${
        b.reference_path ? "dm-btn-secondary" : "dm-btn-primary-soft"
      } dm-btn-sm"
      onclick="editBatchFromSummary()"
    >${
      b.reference_path ? "✏️ Edit Batch / File" : "📎 Attach File / Note"
    }</button>
    ${
      canUndo
        ? `<button
             type="button"
             class="dm-btn dm-btn-danger-soft dm-btn-sm"
             onclick="undoBatchFromSummary()"
           >↩️ Undo Batch</button>`
        : ""
    }
  `;
}

function refreshOpenBatchSummary(forceReloadAddresses = false) {
  const overlay = document.getElementById("batch-summary-modal-overlay");
  if (!overlay?.classList.contains("show") || !batchSummaryState.batchId) {
    return;
  }
  const latest = pastBatchesState.items.find(
    (b) => b.id === batchSummaryState.batchId
  );
  if (!latest) {
    closePastBatchSummary();
    return;
  }
  if (forceReloadAddresses) {
    openPastBatchSummary(latest.id, { forceRefresh: true });
    return;
  }
  batchSummaryState.batch = latest;
  renderBatchSummaryMeta();
  renderBatchSummaryAddresses();
  renderBatchSummaryFooter();
}

function editBatchFromSummary() {
  const b = batchSummaryState.batch;
  if (!b) return;
  openBatchRefEditorForIds([b.id], {
    onSaved: () => refreshOpenBatchSummary(false),
  });
}

function undoBatchFromSummary() {
  const b = batchSummaryState.batch;
  if (!b || typeof undoUploadBatch !== "function") return;
  const targetId = b.id;
  undoUploadBatch(targetId, {
    onComplete: async () => {
      pastBatchSummaryCache.delete(targetId);
      if (typeof refViewerBatchAddrCache !== "undefined") {
        refViewerBatchAddrCache.delete(targetId);
      }
      if (
        document
          .getElementById("past-batches-modal-overlay")
          ?.classList.contains("show")
      ) {
        await loadPastBatchesList();
      }
      refreshOpenBatchSummary(true);
    },
  });
}
// --- SHARED REFERENCE LIBRARY & BATCH EDITOR MODAL ---
async function openSharedRefLibraryModal(scope) {
  if (!(await ensureOnline("Connect to internet to browse existing files."))) {
    return;
  }

  window.ensureModalMounted?.("batch-ref-modal-overlay");
  batchRefModalState.mode = "picker";
  batchRefModalState.targetScope = scope;
  batchRefModalState.batchIds = [];
  batchRefModalState.stagedRef = null;
  batchRefModalState.refDirty = false;
  batchRefModalState.clearRef = false;
  batchRefModalState.libraryOpen = true;
  batchRefModalState.onSaved = null;

  document.getElementById("bref-modal-title").textContent =
    "Reuse Existing File";
  document.getElementById("bref-modal-subtitle").textContent =
    "Link an already-uploaded file (zero duplicate upload)";
  document.getElementById("bref-desc-group")?.classList.add("hidden");
  document.getElementById("bref-editor-file-section")?.classList.add("hidden");
  document.getElementById("bref-modal-actions")?.classList.add("hidden");
  document.getElementById("bref-library-section")?.classList.remove("hidden");

  const searchEl = document.getElementById("bref-library-search");
  if (searchEl) searchEl.value = "";

  document.getElementById("batch-ref-modal-overlay")?.classList.add("show");
  await loadBatchRefLibraryItems();
}

function openBatchRefEditorForSelected() {
  const ids = Array.from(pastBatchesState.selectedIds);
  if (ids.length === 0) return;
  openBatchRefEditorForIds(ids);
}

async function openBatchRefEditorFromHistory(batchId, postOfficeId) {
  if (!isCurrentUserAdmin && !isCurrentUserSuperadmin) {
    return showToast("🚫 Admin privileges required.", "warning");
  }
  await openBatchRefEditorForIds([batchId], {
    onSaved: () => {
      if (
        postOfficeId &&
        document
          .getElementById("history-modal-overlay")
          ?.classList.contains("show")
      ) {
        viewHistory(postOfficeId);
      }
    },
  });
}

async function openBatchRefEditorForIds(batchIds = [], options = {}) {
  if (!isCurrentUserAdmin && !isCurrentUserSuperadmin) {
    return showToast("🚫 Admin privileges required.", "warning");
  }
  const cleanIds = Array.from(
    new Set(batchIds.map((id) => String(id || "").trim()).filter(Boolean))
  );
  if (cleanIds.length === 0) return;
  if (!(await ensureOnline("Connect to internet to edit batch."))) return;
  window.ensureModalMounted?.("batch-ref-modal-overlay");

  let singleBatch = null;
  if (cleanIds.length === 1) {
    singleBatch =
      pastBatchesState.items.find((b) => b.id === cleanIds[0]) || null;
    if (!singleBatch) {
      try {
        await ensureSupabaseReady();
        const { data } = await supabaseClient
          .from("upload_batches")
          .select(
            "id, description, reference_path, reference_name, reference_mime, reference_size, reference_sha256"
          )
          .eq("id", cleanIds[0])
          .maybeSingle();
        singleBatch = data || null;
      } catch (_) {}
    }
  }

  batchRefModalState.mode = "edit";
  batchRefModalState.targetScope = null;
  batchRefModalState.batchIds = cleanIds;
  batchRefModalState.origDesc = String(singleBatch?.description || "").trim();
  batchRefModalState.refDirty = false;
  batchRefModalState.clearRef = false;
  batchRefModalState.onSaved =
    typeof options.onSaved === "function" ? options.onSaved : null;

  if (batchRefModalState.stagedRef?.previewUrl) {
    URL.revokeObjectURL(batchRefModalState.stagedRef.previewUrl);
  }
  batchRefModalState.stagedRef = singleBatch?.reference_path
    ? {
        isExisting: true,
        path: singleBatch.reference_path,
        name: singleBatch.reference_name || "Reference File",
        mime: singleBatch.reference_mime || "",
        size: singleBatch.reference_size ?? null,
        sha256: singleBatch.reference_sha256 || null,
      }
    : null;

  const isMulti = cleanIds.length > 1;
  document.getElementById("bref-modal-title").textContent = isMulti
    ? `Attach File to ${cleanIds.length} Batches`
    : `Edit Batch ${cleanIds[0]}`;
  document.getElementById("bref-modal-subtitle").textContent = isMulti
    ? "1 file links to all selected batches (zero duplicates)"
    : "Attach/reuse reference file or update batch description";

  const descInput = document.getElementById("bref-desc-input");
  if (descInput) descInput.value = isMulti ? "" : batchRefModalState.origDesc;
  document
    .getElementById("bref-desc-hint")
    ?.classList.toggle("hidden", !isMulti);
  document.getElementById("bref-desc-group")?.classList.remove("hidden");
  document
    .getElementById("bref-editor-file-section")
    ?.classList.remove("hidden");
  document.getElementById("bref-modal-actions")?.classList.remove("hidden");

  const uploadInput = document.getElementById("bref-upload-input");
  if (uploadInput) uploadInput.value = "";
  const searchEl = document.getElementById("bref-library-search");
  if (searchEl) searchEl.value = "";

  batchRefModalState.libraryOpen = !batchRefModalState.stagedRef;
  document
    .getElementById("bref-library-section")
    ?.classList.toggle("hidden", !batchRefModalState.libraryOpen);

  renderStagedBatchRefModalPreview();
  document.getElementById("batch-ref-modal-overlay")?.classList.add("show");
  await loadBatchRefLibraryItems();
}

function closeBatchRefModal() {
  if (batchRefModalState.stagedRef?.previewUrl) {
    URL.revokeObjectURL(batchRefModalState.stagedRef.previewUrl);
  }
  batchRefModalState.stagedRef = null;
  document.getElementById("batch-ref-modal-overlay")?.classList.remove("show");
}

function toggleBatchRefLibrarySection() {
  batchRefModalState.libraryOpen = !batchRefModalState.libraryOpen;
  document
    .getElementById("bref-library-section")
    ?.classList.toggle("hidden", !batchRefModalState.libraryOpen);
  if (batchRefModalState.libraryOpen) {
    renderBatchRefLibraryList();
  }
}

async function loadBatchRefLibraryItems() {
  const listEl = document.getElementById("bref-library-list");
  if (listEl) {
    listEl.innerHTML = `<div style="text-align: center; padding: 14px; font-size: 12px; color: var(--text-light);">Loading existing reference files...</div>`;
  }
  try {
    batchRefModalState.libraryItems = await fetchSharedBatchReferencesLibrary();
    renderBatchRefLibraryList();
  } catch (err) {
    if (listEl) {
      listEl.innerHTML = `<div style="text-align: center; padding: 14px; font-size: 12px; color: #ef4444;">${escapeHTML(
        err.message
      )}</div>`;
    }
  }
}

function renderBatchRefLibraryList() {
  const listEl = document.getElementById("bref-library-list");
  if (!listEl) return;

  const q = (document.getElementById("bref-library-search")?.value || "")
    .trim()
    .toLowerCase();
  const items = batchRefModalState.libraryItems.filter(
    (it) =>
      !q ||
      String(it.name || "")
        .toLowerCase()
        .includes(q)
  );

  if (items.length === 0) {
    listEl.innerHTML = `<div style="text-align: center; padding: 14px; font-size: 12px; color: var(--text-light);">${
      batchRefModalState.libraryItems.length === 0
        ? "No reference files uploaded yet. Upload one to start your shared library."
        : "No matching files found."
    }</div>`;
    return;
  }

  const activePath = batchRefModalState.stagedRef?.path || "";
  listEl.innerHTML = items
    .map((it) => {
      const { badge } = getBatchReferenceTypeMeta(it.mime, it.name);
      const sizeStr = formatFileSizeCompact(it.size);
      const safePathJs = escapeForOnclick(it.path);
      const isActive = Boolean(activePath && activePath === it.path);
      const subParts = [
        sizeStr,
        `Used by ${it.batchCount} ${it.batchCount === 1 ? "batch" : "batches"}`,
      ].filter(Boolean);

      return `
        <div
          class="bref-library-item ${isActive ? "is-active" : ""}"
          onclick="selectSharedRefLibraryItem('${safePathJs}')"
        >
          <div class="batch-ref-file-badge">${escapeHTML(badge)}</div>
          <div class="bref-library-info">
            <strong>${escapeHTML(it.name)}</strong>
            <span>${escapeHTML(subParts.join(" • "))}</span>
          </div>
          <button
            type="button"
            class="dup-mini-btn"
            onclick="event.stopPropagation(); openBatchReferenceFile('${safePathJs}', '${escapeForOnclick(
        it.name
      )}', '${escapeForOnclick(it.mime || "")}')"
            title="Preview file"
          >👁️</button>
        </div>`;
    })
    .join("");
}

function selectSharedRefLibraryItem(path) {
  const found = batchRefModalState.libraryItems.find((it) => it.path === path);
  if (!found) return;

  const picked = {
    isExisting: true,
    path: found.path,
    name: found.name,
    mime: found.mime,
    size: found.size,
    sha256: found.sha256,
    previewUrl: null,
  };

  if (batchRefModalState.mode === "picker" && batchRefModalState.targetScope) {
    applyBatchRefFileToScope(batchRefModalState.targetScope, picked);
    showToast(`📚 Linked shared file: ${picked.name}`, "success");
    closeBatchRefModal();
    return;
  }

  if (batchRefModalState.stagedRef?.previewUrl) {
    URL.revokeObjectURL(batchRefModalState.stagedRef.previewUrl);
  }
  batchRefModalState.stagedRef = picked;
  batchRefModalState.refDirty = true;
  batchRefModalState.clearRef = false;
  renderStagedBatchRefModalPreview();
  renderBatchRefLibraryList();
}

async function handleBatchRefModalFileInput(event) {
  const file = event?.target?.files?.[0];
  if (!file) return;
  try {
    const prepared = await prepareBatchReferenceFile(file);
    if (!prepared) return;
    if (batchRefModalState.stagedRef?.previewUrl) {
      URL.revokeObjectURL(batchRefModalState.stagedRef.previewUrl);
    }
    batchRefModalState.stagedRef = prepared;
    batchRefModalState.refDirty = true;
    batchRefModalState.clearRef = false;
    renderStagedBatchRefModalPreview();
    renderBatchRefLibraryList();
  } catch (err) {
    if (event?.target) event.target.value = "";
    showToast(`⚠️ ${err.message || "Could not read file."}`, "warning");
  }
}

function clearStagedBatchRefModalFile() {
  if (batchRefModalState.stagedRef?.previewUrl) {
    URL.revokeObjectURL(batchRefModalState.stagedRef.previewUrl);
  }
  batchRefModalState.stagedRef = null;
  batchRefModalState.refDirty = true;
  batchRefModalState.clearRef = true;
  const uploadInput = document.getElementById("bref-upload-input");
  if (uploadInput) uploadInput.value = "";
  renderStagedBatchRefModalPreview();
  renderBatchRefLibraryList();
}

function previewStagedBatchRefModalFile() {
  const ref = batchRefModalState.stagedRef;
  if (!ref) return;
  if (ref.isExisting && ref.path) {
    openBatchReferenceFile(ref.path, ref.name, ref.mime);
  } else if (ref.previewUrl && typeof openProfilePhotoModal === "function") {
    openProfilePhotoModal({
      src: ref.previewUrl,
      name: ref.name || "Reference Image",
      readOnly: true,
      isScreenshot: true,
    });
  }
}

function renderStagedBatchRefModalPreview() {
  const previewEl = document.getElementById("bref-selected-preview");
  const badgeEl = document.getElementById("bref-selected-badge");
  const nameEl = document.getElementById("bref-selected-name");
  const metaEl = document.getElementById("bref-selected-meta");
  const openBtn = document.getElementById("bref-preview-open-btn");
  const ref = batchRefModalState.stagedRef;

  if (!ref) {
    previewEl?.classList.add("hidden");
    return;
  }

  const { kind, badge } = getBatchReferenceTypeMeta(ref.mime, ref.name);
  if (badgeEl) {
    if (kind === "image" && ref.previewUrl) {
      badgeEl.innerHTML = `<img src="${escapeHTML(
        ref.previewUrl
      )}" alt="Preview" onclick="previewStagedBatchRefModalFile()" />`;
    } else {
      badgeEl.textContent = badge;
    }
  }
  if (nameEl) nameEl.textContent = ref.name || "Reference File";
  if (metaEl) {
    const sizeText = formatFileSizeCompact(ref.size);
    const tag = ref.isExisting ? "Shared file (no re-upload)" : "New upload";
    metaEl.textContent = sizeText ? `${sizeText} • ${tag}` : tag;
  }
  openBtn?.classList.toggle("hidden", !ref.isExisting && !ref.previewUrl);
  previewEl?.classList.remove("hidden");
}

async function saveBatchRefModalChanges() {
  if (batchRefModalState.mode !== "edit") return;
  const ids = batchRefModalState.batchIds;
  if (ids.length === 0) return;

  const isMulti = ids.length > 1;
  const newDesc = (
    document.getElementById("bref-desc-input")?.value || ""
  ).trim();
  const updateDescription = isMulti
    ? newDesc.length > 0
    : newDesc !== batchRefModalState.origDesc;
  const updateReference = isMulti
    ? batchRefModalState.refDirty &&
      (Boolean(batchRefModalState.stagedRef) || batchRefModalState.clearRef)
    : batchRefModalState.refDirty;

  if (!updateDescription && !updateReference) {
    if (isMulti) {
      return showToast(
        "⚠️ Pick a reference file or enter a batch description first.",
        "warning"
      );
    }
    closeBatchRefModal();
    return showToast("No changes made.", "info");
  }

  if (!(await ensureOnline("Connect to internet to save batch changes."))) {
    return;
  }

  const saveBtn = document.getElementById("bref-save-btn");
  setButtonState(saveBtn, "loading", "Saving...");

  try {
    await ensureSupabaseReady();
    let uid = currentUserId;
    if (!uid) {
      const {
        data: { session },
      } = await supabaseClient.auth.getSession();
      uid = session?.user?.id || null;
    }
    if (!uid) throw new Error("Session expired. Please sign in again.");

    const res = await updateUploadBatchesMetadata({
      batchIds: ids,
      description: newDesc,
      updateDescription,
      referenceFile: batchRefModalState.stagedRef,
      updateReference,
      clearReference: batchRefModalState.clearRef,
      userId: uid,
    });

    clearAllCachedRecordHistories();
    invalidateApprovalsCache();
    if (typeof fetchPostOfficeRefIndexBackground === "function") {
      fetchPostOfficeRefIndexBackground(true);
    }

    const onSavedCb = batchRefModalState.onSaved;
    closeBatchRefModal();

    if (
      document
        .getElementById("past-batches-modal-overlay")
        ?.classList.contains("show")
    ) {
      pastBatchesState.selectedIds.clear();
      await loadPastBatchesList();
    }
    if (
      document.getElementById("view-approvals")?.classList.contains("active") &&
      typeof switchApprovalTab === "function"
    ) {
      switchApprovalTab(currentApprovalTab, true);
    }
    if (typeof onSavedCb === "function") onSavedCb(res);

    const msg = res.deduped
      ? `🔗 Linked shared file to ${ids.length} ${
          ids.length === 1 ? "batch" : "batches"
        } (no duplicate uploaded)!`
      : updateReference && batchRefModalState.clearRef
      ? `🗑️ Reference removed from ${ids.length} ${
          ids.length === 1 ? "batch" : "batches"
        }.`
      : `✅ Updated ${ids.length} ${ids.length === 1 ? "batch" : "batches"}!`;
    showToast(msg, "success");
  } catch (err) {
    alert("Failed to update batch: " + err.message);
  } finally {
    setButtonState(saveBtn, "idle");
  }
}
