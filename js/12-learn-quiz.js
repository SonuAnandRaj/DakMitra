// =========================================================
// 12-LEARN-QUIZ.JS — Spaced-Repetition Learn, Quiz & Mastery
// Part 1: Store, Background Cloud Sync, Filters & 3D Flashcards
// =========================================================

const LEARN_RING_CIRCUMFERENCE = 263.89;
const LEARN_DAILY_GOAL_DEFAULT = 15;
const LEARN_LEADERBOARD_CACHE_KEY = "dakmitra_learning_leaderboard_cache";
const LEARN_SMART_MIX_KEY = "dakmitra_learn_smart_mix";
const LEARN_REAL_LETTER_KEY = "dakmitra_learn_real_letter";
const LEARN_REAL_LETTER_MIX_KEY = "dakmitra_learn_real_letter_mix";
const LEARN_MNEMONIC_SCRIPT_KEY = "dakmitra_mnemonic_script";
const LEARN_DEFAULT_CATEGORY = "priority";

// 5-Box Leitner Intervals (Box 0 = 2m, 1 = 4h, 2 = 1d, 3 = 3d, 4 = 7d, 5 = 21d)
const LEARN_BOX_INTERVALS_MS = [
  2 * 60 * 1000,
  4 * 60 * 60 * 1000,
  24 * 60 * 60 * 1000,
  3 * 24 * 60 * 60 * 1000,
  7 * 24 * 60 * 60 * 1000,
  21 * 24 * 60 * 60 * 1000,
];

const LEARN_BOX_LABELS = [
  "2 min",
  "4 hrs",
  "1 day",
  "3 days",
  "7 days",
  "21 days",
];

const learnState = {
  activeTab: "learn", // 'learn' | 'quiz' | 'mastery'
  learnSubMode: "flashcards", // 'flashcards' | 'tricks'
  mnemonicScript:
    localStorage.getItem(LEARN_MNEMONIC_SCRIPT_KEY) === "rom" ? "rom" : "hi",
  tricksRecallTest: false,
  tricksFocusStoryIdx: -1,
  fcHintStage: 0, // 0 = hidden | 1 = spoiler-free clue | 2 = full 1-line hook
  officeScope: "all", // 'all' | exact Delivery Office name (e.g. 'Amwar SO')
  categoryFilter: LEARN_DEFAULT_CATEGORY, // 'all' | 'office' | 'priority' | 'regular' | 'weak'
  smartMix: localStorage.getItem(LEARN_SMART_MIX_KEY) !== "false",
  realLetterMode: localStorage.getItem(LEARN_REAL_LETTER_KEY) === "true",
  realLetterMix:
    localStorage.getItem(LEARN_REAL_LETTER_MIX_KEY) === "traps"
      ? "traps"
      : "balanced",
  progress: null,
  loadedForUserId: null,
  fcActive: false,
  fcCurrentRecord: null,
  fcCurrentIsTrap: false,
  fcFlipped: false,
  fcRecentIds: [],
  fcHistory: [],
  fcHistoryIndex: -1,
  fcConsecutiveTraps: 0,
  fcIsTransitioning: false,
  syncTimer: null,
  pendingSyncChanges: 0,
  isSyncing: false,
  lastSyncedAt: null,
  cloudLoadedForUser: null,
  quiz: {
    active: false,
    mode: "standard",
    count: 15,
    timerEnabled: false,
    hidePin: false,
    pinAutoSubmit: true,
    autoNext: true,
    questions: [],
    index: 0,
    score: 0,
    streak: 0,
    bestStreak: 0,
    xpEarned: 0,
    answered: false,
    questionStartMs: 0,
    totalMs: 0,
    missedRecords: [],
    timerInterval: null,
    timeLeft: 10,
    autoNextTimer: null,
    paused: false,
    pausedAutoNext: false,
    elapsedBeforePauseMs: 0,
    customPool: null,
  },
  officePickerOpenScope: null, // null | 'learn' | 'quiz'
  officePickerSort: "az", // 'az' | 'mastery'
  masterySortLowest: true,
  masteryShowAllOffices: false,
  leaderboardSort: "mastered", // 'mastered' | 'xp' | 'accuracy' | 'streak'
};

// --- DATE & STORAGE HELPERS ---
function getLearnLocalDateKey(dateObj = new Date()) {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, "0");
  const d = String(dateObj.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function getLearnYesterdayKey() {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return getLearnLocalDateKey(d);
}

function getLearnStorageKey(uid = null) {
  const id = uid || currentUserId || "guest";
  return `dakmitra_learning_progress_${id}`;
}

function createEmptyLearnProgress() {
  return {
    version: 1,
    updatedAt: 0,
    leaderboardOptIn: true,
    stats: {
      streakDays: 0,
      lastPracticeDate: null,
      dailyDate: getLearnLocalDateKey(),
      dailyCount: 0,
      dailyGoal: LEARN_DAILY_GOAL_DEFAULT,
      totalAnswered: 0,
      totalCorrect: 0,
      xp: 0,
    },
    cards: {},
  };
}

function normalizeLearnProgress(raw) {
  const base = createEmptyLearnProgress();
  if (!raw || typeof raw !== "object") return base;

  base.updatedAt = Number(raw.updatedAt) || 0;
  base.leaderboardOptIn = true;

  if (raw.stats && typeof raw.stats === "object") {
    const s = raw.stats;
    base.stats.streakDays = Math.max(0, Number(s.streakDays) || 0);
    base.stats.lastPracticeDate =
      typeof s.lastPracticeDate === "string" ? s.lastPracticeDate : null;
    base.stats.dailyDate =
      typeof s.dailyDate === "string" ? s.dailyDate : getLearnLocalDateKey();
    base.stats.dailyCount = Math.max(0, Number(s.dailyCount) || 0);
    base.stats.dailyGoal = Math.max(
      5,
      Number(s.dailyGoal) || LEARN_DAILY_GOAL_DEFAULT
    );
    base.stats.totalAnswered = Math.max(0, Number(s.totalAnswered) || 0);
    base.stats.totalCorrect = Math.min(
      base.stats.totalAnswered,
      Math.max(0, Number(s.totalCorrect) || 0)
    );
    base.stats.xp = Math.max(0, Number(s.xp) || 0);
  }

  if (raw.cards && typeof raw.cards === "object") {
    Object.keys(raw.cards).forEach((idKey) => {
      const c = raw.cards[idKey];
      if (!c || typeof c !== "object") return;
      base.cards[String(idKey)] = {
        box: Math.min(5, Math.max(0, Number(c.box) || 0)),
        dueAt: Number(c.dueAt) || 0,
        hits: Math.max(0, Number(c.hits) || 0),
        misses: Math.max(0, Number(c.misses) || 0),
        avgMs: Math.max(0, Number(c.avgMs) || 0),
        lastSeen: Number(c.lastSeen) || 0,
      };
    });
  }

  // Reset daily counter cleanly if a new calendar day started
  const today = getLearnLocalDateKey();
  if (base.stats.dailyDate !== today) {
    base.stats.dailyDate = today;
    base.stats.dailyCount = 0;
  }

  return base;
}

function getLearnProgress() {
  const uid = currentUserId || "guest";
  if (learnState.progress && learnState.loadedForUserId === uid) {
    const today = getLearnLocalDateKey();
    if (learnState.progress.stats.dailyDate !== today) {
      learnState.progress.stats.dailyDate = today;
      learnState.progress.stats.dailyCount = 0;
    }
    return learnState.progress;
  }

  let parsed = null;
  try {
    const raw = localStorage.getItem(getLearnStorageKey(uid));
    if (raw) parsed = JSON.parse(raw);
  } catch (_) {}

  learnState.progress = normalizeLearnProgress(parsed);
  learnState.loadedForUserId = uid;
  return learnState.progress;
}

function getEffectiveStreakDays(prog) {
  const last = prog?.stats?.lastPracticeDate;
  if (!last) return 0;
  const today = getLearnLocalDateKey();
  const yesterday = getLearnYesterdayKey();
  if (last === today || last === yesterday) {
    return prog.stats.streakDays || 0;
  }
  return 0;
}

function saveLearnProgressLocal(prog, scheduleCloud = true) {
  prog.updatedAt = Date.now();
  learnState.progress = prog;
  learnState.loadedForUserId = currentUserId || "guest";

  try {
    localStorage.setItem(getLearnStorageKey(), JSON.stringify(prog));
  } catch (e) {
    console.warn("Could not save learning progress locally:", e);
  }

  updateSidebarLearnBadge();
  if (scheduleCloud) {
    scheduleLearnCloudSync();
  }
}

// --- METRICS & PRUNING ---
function isWeakLearnCard(card) {
  if (!card) return false;
  return card.misses >= 2 || (card.misses >= 1 && card.box === 0);
}

function getLearnEligibleRecords() {
  if (!Array.isArray(cachedPostOffices)) return [];
  return cachedPostOffices.filter((r) => !isUnverifiedRecord(r));
}

function computeLearnSummaryMetrics(prog = null, recordsOverride = null) {
  const p = prog || getLearnProgress();
  const records = Array.isArray(recordsOverride)
    ? recordsOverride
    : getLearnEligibleRecords();
  const totalAddresses = records.length;

  let masteredCount = 0;
  let reviewingCount = 0;
  let studiedCount = 0;
  let dueCount = 0;
  let weakCount = 0;
  const now = Date.now();

  for (let i = 0; i < records.length; i++) {
    const c = p.cards[String(records[i].id)];
    if (!c) continue;
    studiedCount++;
    if (c.box >= 4) masteredCount++;
    else reviewingCount++;
    if (c.dueAt <= now) dueCount++;
    if (isWeakLearnCard(c)) weakCount++;
  }

  const masteryPct =
    totalAddresses > 0 ? Math.round((masteredCount / totalAddresses) * 100) : 0;
  const totalAns = p.stats.totalAnswered || 0;
  const accuracyPct =
    totalAns > 0
      ? Math.round(((p.stats.totalCorrect || 0) / totalAns) * 100)
      : 0;

  return {
    totalAddresses,
    masteredCount,
    reviewingCount,
    studiedCount,
    dueCount,
    weakCount,
    masteryPct,
    accuracyPct,
    streakDays: getEffectiveStreakDays(p),
    dailyCount: p.stats.dailyCount || 0,
    dailyGoal: p.stats.dailyGoal || LEARN_DAILY_GOAL_DEFAULT,
    xp: p.stats.xp || 0,
  };
}

function pruneDeletedLearnCards() {
  if (!Array.isArray(cachedPostOffices) || cachedPostOffices.length === 0)
    return;
  const prog = getLearnProgress();
  const validIds = new Set(cachedPostOffices.map((r) => String(r.id)));
  let changed = false;

  Object.keys(prog.cards).forEach((idKey) => {
    if (!validIds.has(idKey)) {
      delete prog.cards[idKey];
      changed = true;
    }
  });

  if (Array.isArray(learnState.fcHistory) && learnState.fcHistory.length > 0) {
    learnState.fcHistory = learnState.fcHistory.filter((entry) =>
      validIds.has(String(entry.recordId))
    );
    if (learnState.fcHistoryIndex >= learnState.fcHistory.length) {
      learnState.fcHistoryIndex = learnState.fcHistory.length - 1;
    }
  }

  if (changed) {
    saveLearnProgressLocal(prog, true);
  }
}

function updateSidebarLearnBadge() {
  const badge = document.getElementById("sidebar-learn-badge");
  if (!badge) return;
  if (
    !currentUserId ||
    !Array.isArray(cachedPostOffices) ||
    !cachedPostOffices.length
  ) {
    badge.classList.add("hidden");
    return;
  }

  const prog = getLearnProgress();
  if (!prog?.cards || Object.keys(prog.cards).length === 0) {
    badge.classList.add("hidden");
    return;
  }

  const m = computeLearnSummaryMetrics(prog);
  if (m.studiedCount > 0) {
    badge.textContent = `${m.masteryPct}%`;
    badge.title = `${m.masteredCount} of ${m.totalAddresses} addresses mastered`;
    badge.classList.remove("hidden");
  } else {
    badge.classList.add("hidden");
  }
}

// --- BACKGROUND CLOUD SYNC (OFFLINE-FIRST + MERGE) ---
function updateLearnSyncStatusText(text) {
  const el = document.getElementById("learn-sync-status");
  if (el) el.textContent = text;
}

function mergeLearnProgress(localProg, cloudProg) {
  const merged = createEmptyLearnProgress();
  const l = normalizeLearnProgress(localProg);
  const c = normalizeLearnProgress(cloudProg);

  merged.updatedAt = Math.max(l.updatedAt, c.updatedAt);
  merged.leaderboardOptIn = true;

  // Merge cards per record ID (keep the more recently practiced state)
  const allIds = new Set([...Object.keys(l.cards), ...Object.keys(c.cards)]);
  allIds.forEach((idKey) => {
    const lc = l.cards[idKey];
    const cc = c.cards[idKey];
    if (lc && !cc) {
      merged.cards[idKey] = { ...lc };
    } else if (!lc && cc) {
      merged.cards[idKey] = { ...cc };
    } else if (lc && cc) {
      const lScore = lc.lastSeen || lc.hits + lc.misses;
      const cScore = cc.lastSeen || cc.hits + cc.misses;
      merged.cards[idKey] = lScore >= cScore ? { ...lc } : { ...cc };
    }
  });

  // Merge aggregate stats safely
  const today = getLearnLocalDateKey();
  merged.stats.totalAnswered = Math.max(
    l.stats.totalAnswered,
    c.stats.totalAnswered
  );
  merged.stats.totalCorrect = Math.min(
    merged.stats.totalAnswered,
    Math.max(l.stats.totalCorrect, c.stats.totalCorrect)
  );
  merged.stats.xp = Math.max(l.stats.xp, c.stats.xp);
  merged.stats.dailyGoal =
    c.updatedAt > l.updatedAt ? c.stats.dailyGoal : l.stats.dailyGoal;

  const lDate = l.stats.lastPracticeDate || "";
  const cDate = c.stats.lastPracticeDate || "";
  if (lDate === cDate) {
    merged.stats.lastPracticeDate = lDate || null;
    merged.stats.streakDays = Math.max(l.stats.streakDays, c.stats.streakDays);
  } else if (lDate > cDate) {
    merged.stats.lastPracticeDate = lDate;
    merged.stats.streakDays = l.stats.streakDays;
  } else {
    merged.stats.lastPracticeDate = cDate;
    merged.stats.streakDays = c.stats.streakDays;
  }

  merged.stats.dailyDate = today;
  const lToday = l.stats.dailyDate === today ? l.stats.dailyCount : 0;
  const cToday = c.stats.dailyDate === today ? c.stats.dailyCount : 0;
  merged.stats.dailyCount = Math.max(lToday, cToday);

  return merged;
}

const LEARN_CLOUD_SYNC_BATCH_SIZE = 10;
const LEARN_CLOUD_SYNC_IDLE_MS = 45 * 1000;

function scheduleLearnCloudSync(delayMs = null) {
  clearTimeout(learnState.syncTimer);
  learnState.pendingSyncChanges =
    Number(learnState.pendingSyncChanges || 0) + 1;

  if (!navigator.onLine) {
    updateLearnSyncStatusText("📴 Saved offline — will sync online");
    return;
  }

  const isExplicitFlush = typeof delayMs === "number";
  const effectiveDelay = isExplicitFlush
    ? delayMs
    : learnState.pendingSyncChanges >= LEARN_CLOUD_SYNC_BATCH_SIZE
    ? 1500
    : LEARN_CLOUD_SYNC_IDLE_MS;

  updateLearnSyncStatusText(
    effectiveDelay <= 2000
      ? "⏳ Syncing in background..."
      : "✓ Saved locally — syncs in background"
  );

  learnState.syncTimer = setTimeout(() => {
    pushLearningProgressToCloud();
  }, effectiveDelay);
}

function updateQuizSummarySyncStatus(statusText) {
  const quizSubEl = document.getElementById("quiz-sum-sub");
  const summaryView = document.getElementById("quiz-summary-view");
  if (quizSubEl && summaryView && !summaryView.classList.contains("hidden")) {
    quizSubEl.textContent = `Best streak: ${learnState.quiz.bestStreak}x • ${statusText}`;
  }
}

async function pushLearningProgressToCloud() {
  clearTimeout(learnState.syncTimer);
  learnState.syncTimer = null;

  if (!navigator.onLine || !currentUserId) {
    updateLearnSyncStatusText("📴 Saved offline — will sync online");
    updateQuizSummarySyncStatus("📴 Saved offline");
    return false;
  }

  try {
    await ensureSupabaseReady();
    if (!supabaseClient) return false;

    const prog = getLearnProgress();
    const metrics = computeLearnSummaryMetrics(prog);

    const payload = {
      user_id: currentUserId,
      progress_json: prog,
      mastered_count: metrics.masteredCount,
      streak_days: metrics.streakDays,
      total_answered: prog.stats.totalAnswered || 0,
      total_correct: prog.stats.totalCorrect || 0,
      accuracy_pct: metrics.accuracyPct,
      xp: prog.stats.xp || 0,
      leaderboard_opt_in: true,
    };

    const { error } = await supabaseClient
      .from("user_learning_progress")
      .upsert(payload, { onConflict: "user_id" });

    if (error) throw error;

    if (typeof trackUsageMetric === "function") {
      trackUsageMetric(
        "db_writes",
        1,
        Math.max(1, Math.round(JSON.stringify(payload).length / 1024))
      );
    }

    learnState.lastSyncedAt = Date.now();
    learnState.pendingSyncChanges = 0;
    updateLearnSyncStatusText("☁️ Cloud synced");
    updateQuizSummarySyncStatus("☁️ Synced to cloud");
    return true;
  } catch (err) {
    console.warn("Learning cloud push skipped:", err?.message || err);
    updateLearnSyncStatusText("📴 Saved locally (offline)");
    updateQuizSummarySyncStatus("📴 Saved offline");
    return false;
  }
}

async function syncLearningProgressInBackground() {
  if (learnState.isSyncing || !navigator.onLine || !currentUserId) return;
  learnState.isSyncing = true;

  try {
    await ensureSupabaseReady();
    if (!supabaseClient) return;

    const localProg = getLearnProgress();
    const { data, error } = await supabaseClient
      .from("user_learning_progress")
      .select("progress_json, updated_at")
      .eq("user_id", currentUserId)
      .maybeSingle();

    if (error) throw error;

    if (data && data.progress_json) {
      const cloudProg = normalizeLearnProgress(data.progress_json);
      if (!cloudProg.updatedAt && data.updated_at) {
        cloudProg.updatedAt = new Date(data.updated_at).getTime() || 0;
      }

      const merged = mergeLearnProgress(localProg, cloudProg);
      const localWasNewer = localProg.updatedAt > cloudProg.updatedAt;

      saveLearnProgressLocal(merged, false);
      learnState.cloudLoadedForUser = currentUserId;

      if (localWasNewer) {
        await pushLearningProgressToCloud();
      } else {
        learnState.lastSyncedAt = Date.now();
        updateLearnSyncStatusText("☁️ Cloud synced");
      }
    } else if (
      localProg.stats.totalAnswered > 0 ||
      Object.keys(localProg.cards).length > 0
    ) {
      await pushLearningProgressToCloud();
    } else {
      updateLearnSyncStatusText("☁️ Ready to sync");
    }

    if (document.getElementById("view-learn")?.classList.contains("active")) {
      renderLearnOverview();
      renderLearnFilterChips();
      if (
        learnState.activeTab === "mastery" &&
        typeof renderMasteryTab === "function"
      ) {
        renderMasteryTab(false);
      }
    }
  } catch (err) {
    console.warn("Background learning sync failed:", err?.message || err);
  } finally {
    learnState.isSyncing = false;
  }
}

// --- SPACED-REPETITION UPDATE ENGINE (SHARED BY FLASHCARDS & QUIZ) ---
function recordLearnCardOutcome(
  recordId,
  rating,
  responseMs = null,
  source = "flashcard"
) {
  if (recordId === undefined || recordId === null)
    return { xpDelta: 0, hitDailyGoal: false };

  const prog = getLearnProgress();
  const idKey = String(recordId);
  const now = Date.now();

  const card = prog.cards[idKey] || {
    box: 0,
    dueAt: 0,
    hits: 0,
    misses: 0,
    avgMs: 0,
    lastSeen: 0,
  };

  let isCorrect = rating === "good" || rating === "easy" || rating === true;
  let xpDelta = 0;

  if (rating === "again" || rating === false) {
    isCorrect = false;
    card.box = 0;
    card.misses += 1;
    card.dueAt = now + LEARN_BOX_INTERVALS_MS[0];
    xpDelta = 1;
  } else if (rating === "easy") {
    isCorrect = true;
    card.box = Math.min(5, card.box + 2);
    card.hits += 1;
    card.dueAt = now + LEARN_BOX_INTERVALS_MS[card.box];
    xpDelta = source === "quiz" ? 12 : 8;
  } else {
    isCorrect = true;
    card.box = Math.min(5, card.box + 1);
    card.hits += 1;
    card.dueAt = now + LEARN_BOX_INTERVALS_MS[card.box];
    xpDelta = source === "quiz" ? 10 : 5;
  }

  if (typeof responseMs === "number" && responseMs > 0 && responseMs < 60000) {
    const attempts = card.hits + card.misses;
    card.avgMs =
      attempts <= 1
        ? Math.round(responseMs)
        : Math.round((card.avgMs * (attempts - 1) + responseMs) / attempts);
  }
  card.lastSeen = now;
  prog.cards[idKey] = card;

  // Update daily goal & streak
  const today = getLearnLocalDateKey();
  const yesterday = getLearnYesterdayKey();
  const prevDaily = prog.stats.dailyDate === today ? prog.stats.dailyCount : 0;

  if (prog.stats.lastPracticeDate !== today) {
    if (prog.stats.lastPracticeDate === yesterday) {
      prog.stats.streakDays = (prog.stats.streakDays || 0) + 1;
    } else {
      prog.stats.streakDays = 1;
    }
    prog.stats.lastPracticeDate = today;
  }

  prog.stats.dailyDate = today;
  prog.stats.dailyCount = prevDaily + 1;
  prog.stats.totalAnswered = (prog.stats.totalAnswered || 0) + 1;
  if (isCorrect) prog.stats.totalCorrect = (prog.stats.totalCorrect || 0) + 1;
  prog.stats.xp = (prog.stats.xp || 0) + xpDelta;

  const hitDailyGoal =
    prevDaily < prog.stats.dailyGoal &&
    prog.stats.dailyCount >= prog.stats.dailyGoal;

  saveLearnProgressLocal(prog, source !== "quiz");
  return { xpDelta, hitDailyGoal, card };
}

// --- DECK FILTERING & 2-TIER SCOPE CHIPS ---
function isSingleOfficeLearnScope() {
  return Boolean(learnState.officeScope && learnState.officeScope !== "all");
}

function getLearnOfficeRecords(officeOverride = null) {
  const targetOffice =
    officeOverride !== null ? officeOverride : learnState.officeScope || "all";
  const records = getLearnEligibleRecords();
  if (!targetOffice || targetOffice === "all") return records;

  const targetLower = String(targetOffice).trim().toLowerCase();
  return records.filter(
    (r) =>
      String(r.Office || "")
        .trim()
        .toLowerCase() === targetLower
  );
}

function matchesLearnCategory(row, category, progOverride = null) {
  if (!category || category === "all") return true;
  if (category === "weak") {
    const prog = progOverride || getLearnProgress();
    return isWeakLearnCard(prog.cards[String(row.id)]);
  }
  const flags = getDirectoryItemFlags(row);
  if (category === "office") return flags.isOffice;
  if (category === "priority") return flags.isPriority;
  if (category === "regular") return flags.isRegular;
  return true;
}

function getFilteredLearnRecords(
  officeOverride = null,
  categoryOverride = null
) {
  const officeRows = getLearnOfficeRecords(officeOverride);
  const category =
    categoryOverride !== null
      ? categoryOverride
      : learnState.categoryFilter || LEARN_DEFAULT_CATEGORY;
  if (category === "all") return officeRows;

  const prog = getLearnProgress();
  return officeRows.filter((r) => matchesLearnCategory(r, category, prog));
}

function syncSmartMixTogglesUI() {
  const isSingle = isSingleOfficeLearnScope();
  const isOn = Boolean(learnState.smartMix);

  const learnBar = document.getElementById("learn-smart-mix-bar");
  const learnChk = document.getElementById("learn-opt-smart-mix");
  const learnSub = document.getElementById("learn-smart-mix-sub");

  if (learnBar) learnBar.classList.toggle("hidden", !isSingle);
  if (learnChk) learnChk.checked = isOn;
  if (learnSub) {
    learnSub.textContent = isOn
      ? "Neighbor traps"
      : `Pure ${learnState.officeScope} only`;
  }

  const quizRow = document.getElementById("quiz-opt-smart-mix-row");
  const quizChk = document.getElementById("quiz-opt-smart-mix");
  if (quizRow) quizRow.classList.toggle("hidden", !isSingle);
  if (quizChk) quizChk.checked = isOn;
}

function getLearnOfficeCatalog() {
  const allRecords = getLearnEligibleRecords();
  const prog = getLearnProgress();
  const map = new Map();

  const myOfficeRec =
    typeof currentUserOfficeId !== "undefined" &&
    currentUserOfficeId &&
    typeof getDeliveryOfficeById === "function"
      ? getDeliveryOfficeById(currentUserOfficeId)
      : null;
  const myOfficeLower = myOfficeRec?.office_name
    ? String(myOfficeRec.office_name).trim().toLowerCase()
    : "";

  let totalMastered = 0;

  for (let i = 0; i < allRecords.length; i++) {
    const r = allRecords[i];
    const off = String(r.Office || "").trim();
    if (!off) continue;
    const key = off.toLowerCase();

    let entry = map.get(key);
    if (!entry) {
      entry = {
        office: off,
        pin: r.Pin ? String(r.Pin).trim() : "",
        count: 0,
        mastered: 0,
        isMyOffice: Boolean(
          (myOfficeLower && key === myOfficeLower) ||
            (currentUserOfficeId &&
              r.office_id &&
              Number(r.office_id) === Number(currentUserOfficeId))
        ),
      };
      map.set(key, entry);
    }

    entry.count += 1;
    if (!entry.pin && r.Pin) entry.pin = String(r.Pin).trim();

    const card = prog.cards[String(r.id)];
    if (card && card.box >= 4) {
      entry.mastered += 1;
      totalMastered += 1;
    }
  }

  const offices = Array.from(map.values()).map((o) => ({
    ...o,
    pct: o.count > 0 ? Math.round((o.mastered / o.count) * 100) : 0,
  }));

  const totalCount = allRecords.length;
  const totalPct =
    totalCount > 0 ? Math.round((totalMastered / totalCount) * 100) : 0;

  return { offices, totalCount, totalPct };
}

function buildLearnOfficeOptionHTML(
  item,
  isSelected,
  isPinnedMyOffice = false
) {
  const safeOffice = escapeHTML(item.office);
  const safeOfficeJs = escapeForOnclick(item.office);
  const icon = isPinnedMyOffice || item.isMyOffice ? "🏠" : "🏢";
  const subParts = [];
  if (isPinnedMyOffice) subParts.push("My Office");
  if (item.pin) subParts.push(`PIN ${item.pin}`);
  const subHtml =
    subParts.length > 0
      ? `<span class="learn-office-option-sub">${escapeHTML(
          subParts.join(" • ")
        )}</span>`
      : "";
  const pctCls = item.pct >= 80 ? "is-high" : "";

  return `
    <button
      type="button"
      class="dup-office-option ${isSelected ? "is-selected" : ""}"
      onclick="setLearnOfficeScope('${safeOfficeJs}')"
    >
      <span class="learn-office-option-info">
        <span class="dup-office-option-name">${icon} ${safeOffice}</span>
        ${subHtml}
      </span>
      <span class="learn-office-option-meta">
        <span class="learn-office-mastery-pill ${pctCls}">${item.pct}%</span>
        <span class="dup-office-option-count">${item.count}</span>
      </span>
    </button>`;
}

function renderLearnOfficeList(scope, catalogOverride = null) {
  const listEl = document.getElementById(`${scope}-office-list`);
  if (!listEl) return;

  const { offices, totalCount, totalPct } =
    catalogOverride || getLearnOfficeCatalog();
  const rawQ = (
    document.getElementById(`${scope}-office-filter`)?.value || ""
  ).trim();
  const q = rawQ.toLowerCase();

  const activeLower = isSingleOfficeLearnScope()
    ? String(learnState.officeScope).trim().toLowerCase()
    : "";

  let matched;
  if (rawQ) {
    matched = offices
      .map((o) => ({
        item: o,
        rank: rankOfficeDropdownMatch(o.office, o.pin, rawQ),
      }))
      .filter((x) => x.rank >= 0)
      .sort((a, b) => {
        if (a.rank !== b.rank) return a.rank - b.rank;
        if (learnState.officePickerSort === "mastery") {
          const pctDiff = a.item.pct - b.item.pct;
          if (pctDiff !== 0) return pctDiff;
          const cntDiff = b.item.count - a.item.count;
          if (cntDiff !== 0) return cntDiff;
        }
        return a.item.office.localeCompare(b.item.office);
      })
      .map((x) => x.item);
  } else if (learnState.officePickerSort === "mastery") {
    matched = [...offices].sort(
      (a, b) =>
        a.pct - b.pct || b.count - a.count || a.office.localeCompare(b.office)
    );
  } else {
    matched = [...offices].sort((a, b) => a.office.localeCompare(b.office));
  }

  if (matched.length === 0) {
    listEl.innerHTML = `<div style="text-align: center; padding: 12px 8px; font-size: 12.5px; color: var(--text-light);">No matching offices found.</div>`;
    return;
  }

  let pinnedHtml = "";
  let listItems = matched;

  if (!q) {
    const allPctCls = totalPct >= 80 ? "is-high" : "";
    pinnedHtml += `
      <button
        type="button"
        class="dup-office-option ${!activeLower ? "is-selected" : ""}"
        onclick="setLearnOfficeScope('all')"
      >
        <span class="learn-office-option-info">
          <span class="dup-office-option-name">🌐 All Offices</span>
          <span class="learn-office-option-sub">${
            offices.length
          } delivery offices</span>
        </span>
        <span class="learn-office-option-meta">
          <span class="learn-office-mastery-pill ${allPctCls}">${totalPct}%</span>
          <span class="dup-office-option-count">${totalCount}</span>
        </span>
      </button>`;

    const myOff = matched.find((o) => o.isMyOffice);
    if (myOff) {
      pinnedHtml += buildLearnOfficeOptionHTML(
        myOff,
        myOff.office.toLowerCase() === activeLower,
        true
      );
      listItems = matched.filter((o) => o !== myOff);
    }

    if (listItems.length > 0) {
      pinnedHtml += `<div class="learn-office-divider" aria-hidden="true"></div>`;
    }
  }

  const rowsHtml = listItems
    .map((o, idx) =>
      buildLearnOfficeOptionHTML(
        o,
        Boolean(o.office.toLowerCase() === activeLower || (rawQ && idx === 0)),
        false
      )
    )
    .join("");

  listEl.innerHTML = pinnedHtml + rowsHtml;
  if (rawQ) listEl.scrollTop = 0;
}

function syncLearnOfficePickerUI(catalogOverride = null) {
  const catalog = catalogOverride || getLearnOfficeCatalog();
  const isSingle = isSingleOfficeLearnScope();
  const activeLower = isSingle
    ? String(learnState.officeScope).trim().toLowerCase()
    : "";
  const activeEntry = isSingle
    ? catalog.offices.find((o) => o.office.toLowerCase() === activeLower)
    : null;

  const labelText = isSingle
    ? activeEntry
      ? `${activeEntry.office}${
          activeEntry.pin ? ` • ${activeEntry.pin}` : ""
        } (${activeEntry.count})`
      : learnState.officeScope
    : catalog.offices.length > 0
    ? `All Offices (${catalog.offices.length})`
    : "All Offices";

  const isMasterySort = learnState.officePickerSort === "mastery";

  ["learn", "quiz"].forEach((scope) => {
    const isOpen = learnState.officePickerOpenScope === scope;
    const pickerBtn = document.getElementById(`${scope}-office-picker-btn`);
    const triggerBtn = pickerBtn?.querySelector(".dup-office-picker-main");
    const labelEl = document.getElementById(`${scope}-office-picker-label`);
    const clearBtn = document.getElementById(`clear-${scope}-office-btn`);
    const panelEl = document.getElementById(`${scope}-office-panel`);
    const sortBtn = document.getElementById(`${scope}-office-sort-btn`);

    if (labelEl) labelEl.textContent = labelText;
    pickerBtn?.classList.toggle("has-filter", isSingle);
    pickerBtn?.classList.toggle("is-open", isOpen);
    triggerBtn?.setAttribute("aria-expanded", isOpen ? "true" : "false");
    clearBtn?.classList.toggle("hidden", !isSingle);
    if (sortBtn) {
      sortBtn.textContent = isMasterySort ? "↕ Mastery" : "↕ A–Z";
      sortBtn.classList.toggle("is-mastery", isMasterySort);
    }

    if (isOpen) {
      renderLearnOfficeList(scope, catalog);
      positionLearnOfficePanel(scope, true);
      panelEl?.classList.remove("hidden");
    } else if (panelEl) {
      panelEl.classList.add("hidden");
      panelEl.style.top = "";
      panelEl.style.left = "";
      panelEl.style.width = "";
      panelEl.style.maxHeight = "";
    }
  });
}

function positionLearnOfficePanel(
  scopeOverride = null,
  alignPickerToTop = false
) {
  const scope = scopeOverride || learnState.officePickerOpenScope;
  if (!scope) return;

  const panelEl = document.getElementById(`${scope}-office-panel`);
  const pickerBtn = document.getElementById(`${scope}-office-picker-btn`);
  if (!panelEl || !pickerBtn) return;

  const vv = window.visualViewport;
  const vvTop = vv ? vv.offsetTop : 0;
  const vvHeight = vv ? vv.height : window.innerHeight;
  const vvBottom = vvTop + vvHeight;
  const isKeyboardOpen = document.body.classList.contains("keyboard-open");

  // Snap hero collapsed with zero transition & bring the picker button to the top of #learn-display-area
  if (alignPickerToTop || isKeyboardOpen) {
    const heroWrap = document.getElementById("learn-hero-collapse-wrap");
    if (
      heroWrap &&
      !heroWrap.classList.contains("collapsed") &&
      typeof learnHeroController !== "undefined"
    ) {
      const handleEl = heroWrap.nextElementSibling?.classList.contains(
        "hero-expand-handle"
      )
        ? heroWrap.nextElementSibling
        : null;
      heroWrap.style.transition = "none";
      if (handleEl) handleEl.style.transition = "none";
      learnHeroController.setCollapsed(true, true);
      void heroWrap.offsetHeight;
      heroWrap.style.transition = "";
      if (handleEl) handleEl.style.transition = "";
    }

    const scrollArea = document.getElementById("learn-display-area");
    if (scrollArea) {
      const areaRect = scrollArea.getBoundingClientRect();
      const curBtnRect = pickerBtn.getBoundingClientRect();
      const delta = Math.round(curBtnRect.top - (areaRect.top + 6));
      if (delta > 4) {
        scrollArea.scrollTop = Math.max(0, scrollArea.scrollTop + delta);
        if (typeof learnHeroController !== "undefined") {
          learnHeroController.syncScrollPosition?.();
        }
      }
    }
  }

  const btnRect = pickerBtn.getBoundingClientRect();
  if (btnRect.width <= 0) return;

  const header = document.querySelector(".app-bar");
  const headerBottom = header ? header.getBoundingClientRect().bottom : 64;
  const minTop = Math.max(vvTop + 8, Math.round(headerBottom) + 8);

  const bottomDock = document.getElementById("bottom-dock");
  const dockRect =
    !isKeyboardOpen && bottomDock && bottomDock.offsetParent !== null
      ? bottomDock.getBoundingClientRect()
      : null;
  const bottomLimit = isKeyboardOpen
    ? vvBottom - 10
    : dockRect && dockRect.top > minTop + 120
    ? Math.min(vvBottom - 12, dockRect.top - 10)
    : vvBottom - 16;

  const margin = 12;
  const width = Math.min(
    Math.max(260, Math.round(btnRect.width)),
    window.innerWidth - margin * 2
  );
  const left = Math.max(
    margin,
    Math.min(Math.round(btnRect.left), window.innerWidth - width - margin)
  );

  // Always keep the dropdown directly below the All Offices button
  const desiredTop = Math.max(minTop, Math.round(btnRect.bottom) + 6);
  const spaceBelow = Math.floor(bottomLimit - desiredTop);

  let top = desiredTop;
  let maxHeight;

  if (spaceBelow >= 140) {
    maxHeight = isKeyboardOpen ? spaceBelow : Math.min(380, spaceBelow);
  } else {
    top = Math.max(minTop, Math.floor(bottomLimit - 160));
    maxHeight = Math.max(140, Math.floor(bottomLimit - top));
  }

  panelEl.style.left = `${left}px`;
  panelEl.style.width = `${width}px`;
  panelEl.style.top = `${Math.round(top)}px`;
  panelEl.style.maxHeight = `${Math.round(maxHeight)}px`;
}
window.positionLearnOfficePanel = positionLearnOfficePanel;

function toggleLearnOfficePanel(scope) {
  const nextScope = learnState.officePickerOpenScope === scope ? null : scope;
  learnState.officePickerOpenScope = nextScope;

  const filterInput = document.getElementById(
    `${nextScope || scope}-office-filter`
  );
  if (nextScope && filterInput) {
    filterInput.value = "";
    window.syncInputClearButton?.(filterInput);
  } else if (!nextScope && filterInput) {
    filterInput.blur();
  }

  if (navigator.vibrate) navigator.vibrate(14);
  syncLearnOfficePickerUI();

  if (nextScope && filterInput) {
    try {
      filterInput.focus({ preventScroll: true });
    } catch (_) {
      filterInput.focus();
    }
  }
}

function closeLearnOfficePanels() {
  const wasOpen = Boolean(learnState.officePickerOpenScope);
  learnState.officePickerOpenScope = null;
  ["learn-office-filter", "quiz-office-filter"].forEach((id) => {
    const el = document.getElementById(id);
    if (el) {
      el.blur();
      el.value = "";
      window.syncInputClearButton?.(el);
    }
  });
  if (wasOpen) syncLearnOfficePickerUI();
}

(function initLearnOfficePanelOverlayListeners() {
  document.addEventListener(
    "pointerdown",
    (e) => {
      const scope = learnState.officePickerOpenScope;
      if (!scope || !(e.target instanceof Element)) return;
      if (
        e.target.closest(`#${scope}-office-panel`) ||
        e.target.closest(`#${scope}-office-picker-btn`)
      ) {
        return;
      }
      closeLearnOfficePanels();
    },
    true
  );

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && learnState.officePickerOpenScope) {
      e.preventDefault();
      closeLearnOfficePanels();
    }
  });

  document.addEventListener(
    "scroll",
    (e) => {
      if (
        learnState.officePickerOpenScope &&
        e.target instanceof Element &&
        e.target.id === "learn-display-area"
      ) {
        positionLearnOfficePanel();
      }
    },
    { capture: true, passive: true }
  );
})();

function handleLearnOfficeFilterInput(scope) {
  renderLearnOfficeList(scope);
}

function toggleLearnOfficePickerSort() {
  learnState.officePickerSort =
    learnState.officePickerSort === "az" ? "mastery" : "az";
  if (navigator.vibrate) navigator.vibrate(14);
  syncLearnOfficePickerUI();
}

function renderLearnFilterChips() {
  const categoryContainers = [
    document.getElementById("learn-category-chips"),
    document.getElementById("quiz-category-chips"),
  ].filter(Boolean);

  const prog = getLearnProgress();

  // Row 1: Synced inline searchable Delivery Office picker
  syncLearnOfficePickerUI();

  // Row 2: Directory-style categories calculated strictly for the selected office
  const officeRecords = getLearnOfficeRecords();
  let officeTypeCount = 0;
  let priorityCount = 0;
  let regularCount = 0;
  let weakCount = 0;

  for (let i = 0; i < officeRecords.length; i++) {
    const r = officeRecords[i];
    const flags = getDirectoryItemFlags(r);
    if (flags.isOffice) officeTypeCount++;
    if (flags.isPriority) priorityCount++;
    if (flags.isRegular) regularCount++;
    if (isWeakLearnCard(prog.cards[String(r.id)])) weakCount++;
  }

  const catChips = [
    { key: "all", label: "All", count: officeRecords.length, cls: "" },
    {
      key: "office",
      label: "📮 Offices",
      count: officeTypeCount,
      cls: "is-office",
    },
    {
      key: "priority",
      label: "⚡ Priority",
      count: priorityCount,
      cls: "is-priority",
    },
    {
      key: "regular",
      label: "Regular",
      count: regularCount,
      cls: "is-regular",
    },
  ];

  if (weakCount > 0 || learnState.categoryFilter === "weak") {
    catChips.push({
      key: "weak",
      label: "⚠️ Weak",
      count: weakCount,
      cls: "is-danger",
    });
  }

  const catHtml = catChips
    .map((ch) => {
      const isActive = learnState.categoryFilter === ch.key;
      return `
        <button
          type="button"
          class="dir-filter-chip ${ch.cls} ${isActive ? "active" : ""}"
          onclick="setLearnCategoryFilter('${escapeForOnclick(ch.key)}')"
        >
          <span>${escapeHTML(ch.label)}</span>
          <span class="dir-chip-count">${ch.count}</span>
        </button>`;
    })
    .join("");

  categoryContainers.forEach((el) => {
    const prevLeft = el.scrollLeft;
    el.innerHTML = catHtml;
    el.scrollLeft = prevLeft;
  });

  syncSmartMixTogglesUI();
  syncRealLetterTogglesUI();
  syncFlashcardSetupCTA();
  if (learnState.fcActive) syncFlashcardHudUI();
}

function resetLearnFlashcardDeck() {
  learnState.fcRecentIds = [];
  learnState.fcHistory = [];
  learnState.fcHistoryIndex = -1;
  learnState.fcCurrentRecord = null;
  learnState.fcCurrentIsTrap = false;
  learnState.fcConsecutiveTraps = 0;
}

function setLearnOfficeScope(newOffice) {
  const nextOffice = !newOffice || newOffice === "all" ? "all" : newOffice;
  learnState.officeScope = nextOffice;
  // Default to Priority when switching offices
  learnState.categoryFilter = LEARN_DEFAULT_CATEGORY;
  learnState.officePickerOpenScope = null;
  ["learn-office-filter", "quiz-office-filter"].forEach((id) => {
    const el = document.getElementById(id);
    if (el) {
      el.blur();
      el.value = "";
      window.syncInputClearButton?.(el);
    }
  });
  resetLearnFlashcardDeck();

  if (navigator.vibrate) navigator.vibrate(18);
  renderLearnOverview();
  renderLearnFilterChips();
  if (learnState.activeTab === "learn") {
    if (learnState.learnSubMode === "tricks") {
      learnState.tricksFocusStoryIdx = -1;
      renderLearnTricksPanel();
    } else if (learnState.fcActive) {
      loadNextFlashcard("none");
    }
  }
}

function setLearnCategoryFilter(category) {
  const next =
    category === "all" || learnState.categoryFilter === category
      ? "all"
      : category;
  learnState.categoryFilter = next;
  resetLearnFlashcardDeck();

  if (navigator.vibrate) navigator.vibrate(18);
  renderLearnFilterChips();
  if (learnState.activeTab === "learn" && learnState.fcActive) {
    loadNextFlashcard("none");
  }
}

function toggleLearnSmartMix(enabled) {
  learnState.smartMix = Boolean(enabled);
  try {
    localStorage.setItem(LEARN_SMART_MIX_KEY, String(learnState.smartMix));
  } catch (_) {}

  learnState.fcConsecutiveTraps = 0;
  syncSmartMixTogglesUI();
  syncFlashcardSetupCTA();
  if (navigator.vibrate) navigator.vibrate(18);
  showToast(
    learnState.smartMix
      ? "🔀 Smart Mix ON — Neighbor traps mixed in"
      : `🎯 Pure Focus ON — only ${learnState.officeScope}`,
    "info"
  );
}

// =========================================================
// REAL LETTER MODE — Synced Toggles, Offline Generator & Skins
// =========================================================
const RL_MALE_NAMES = [
  "Ramesh",
  "Suresh",
  "Rajesh",
  "Vimalesh",
  "Indra Bahadur",
  "Panchanand",
  "Dinesh",
  "Mahesh",
  "Santosh",
  "Ashok",
  "Vinod",
  "Manoj",
  "Anil",
  "Rakesh",
  "Pradeep",
  "Shiv Kumar",
  "Ram Prasad",
  "Harishankar",
  "Awadhesh",
  "Brijesh",
  "Kamlesh",
  "Sandeep",
  "Deepak",
  "Narendra",
  "Jitendra",
  "Shravan",
  "Pankaj",
  "Vivek",
  "Ravi Shankar",
  "Om Prakash",
];

const RL_FEMALE_NAMES = [
  "Sunita",
  "Anita",
  "Savita",
  "Kavita",
  "Vibha",
  "Akriti",
  "Rekha",
  "Suman",
  "Pooja",
  "Priya",
  "Geeta",
  "Meena",
  "Asha",
  "Usha",
  "Kiran",
  "Vandana",
  "Archana",
  "Shanti",
  "Nirmala",
  "Sangeeta",
];

const RL_SURNAMES = [
  "Maurya",
  "Dubey",
  "Mishra",
  "Prajapati",
  "Yadav",
  "Patel",
  "Tiwari",
  "Verma",
  "Dwivedi",
  "Bind",
  "Singh",
  "Sharma",
  "Tripathi",
  "Pandey",
  "Gupta",
  "Chauhan",
  "Srivastava",
  "Kushwaha",
  "Upadhyay",
  "Vishwakarma",
  "Gautam",
  "Pal",
  "Chaurasia",
  "Jaiswal",
  "Sahu",
];

const RL_LANDMARKS = [
  "Near Primary School",
  "Near Shiv Mandir",
  "Near Durga Mandir",
  "Near Pani Tanki",
  "Near Chauraha",
  "Near Hanuman Mandir",
  "Near Handpump",
  "Near Panchayat Bhawan",
  "Near Bazar Mod",
  "Near Inter College",
  "Near Petrol Pump",
  "Near Thana Road",
];

const RL_SENDERS = [
  {
    brand: "SBI Life Insurance",
    detail: "Central Processing Centre, Seawoods, Navi Mumbai - 400706",
  },
  {
    brand: "Indian Bank",
    detail: "Regional Office, Civil Lines, Prayagraj - 211001",
  },
  {
    brand: "LIC of India",
    detail: "Divisional Office, Bhelupur, Varanasi - 221010",
  },
  {
    brand: "Hazel Natural Enterprises",
    detail: "7/10 Adarsh Compound, Loni Ind. Area, Ghaziabad - 201007",
  },
  {
    brand: "Kisan Agro Mart",
    detail: "Plot 14, Transport Nagar, Lucknow - 226012",
  },
  {
    brand: "Arogya Care Direct",
    detail: "Okhla Industrial Estate Phase-II, New Delhi - 110020",
  },
  {
    brand: "Sumit G. Panchal",
    detail: "Navrangpura, Ahmedabad (Gujarat) - 380009",
  },
  {
    brand: "UP Board Regional Office",
    detail: "Varanasi Region, Cantt, Varanasi - 221002",
  },
];

const RL_MIRZAPUR_PINS = new Set([
  "231001",
  "231211",
  "231301",
  "231302",
  "231303",
  "231304",
  "231305",
  "231306",
  "231307",
  "231309",
  "231311",
  "231312",
  "231313",
  "231314",
  "231501",
]);

function rlPick(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

function getLearnDistrictInfo(officeName, pin) {
  const pinStr = String(pin || "").trim();
  const offLower = String(officeName || "")
    .trim()
    .toLowerCase();

  if (
    RL_MIRZAPUR_PINS.has(pinStr) ||
    /mirzapur|lalganj|chunar|vindhyachal|kachhwa|ahraura|adalhat|bijaipur|narainpur|sikhar|chilh|jigna|jamua|patehara/i.test(
      offLower
    )
  ) {
    return { district: "Mirzapur", hqPin: "231001" };
  }
  if (/^2312/.test(pinStr) && pinStr !== "231211") {
    return { district: "Sonbhadra", hqPin: "231216" };
  }
  if (/^221/.test(pinStr) || /varanasi/i.test(offLower)) {
    return { district: "Varanasi", hqPin: "221001" };
  }
  if (/^211/.test(pinStr) || /prayagraj/i.test(offLower)) {
    return { district: "Prayagraj", hqPin: "211001" };
  }
  return { district: "Mirzapur", hqPin: "231001" };
}

function stripBoSuffixForEnvelope(name) {
  return String(name || "")
    .replace(
      /\b(E\.?D\.?B\.?O\.?|B\.?O\.?|S\.?O\.?|H\.?O\.?|G\.?P\.?O\.?)\b/gi,
      ""
    )
    .replace(/\s+/g, " ")
    .trim();
}

function applyRealisticPostalDistortion(text) {
  const original = String(text || "").trim();
  if (original.length < 5) return { text: original, distorted: false };

  const candidates = [];
  const words = original.split(/\s+/);

  if (words.length === 2 && original.length <= 22) {
    candidates.push(words[0] + words[1]); // e.g. AurahiGhorawal
  }

  const rules = [
    [/ee/i, (m) => (m === "EE" ? "I" : "i")],
    [/oo/i, (m) => (m === "OO" ? "U" : "u")],
    [/aa/i, (m) => (m === "AA" ? "A" : "a")],
    [/har\b/i, (m) => m.slice(0, -1) + "d"],
    [/gar\b/i, (m) => m.slice(0, -1) + "d"],
    [/pur\b/i, () => "poor"],
    [/ganj\b/i, () => "gunj"],
    [/gaon\b/i, () => "gawn"],
    [/\bkalan\b/i, () => "Kala"],
    [/\bkala\b/i, () => "Kalan"],
    [/(.{2})sh/i, (_, p) => p + "s"],
    [/(.{2})kh/i, (_, p) => p + "k"],
    [/(.{2})th/i, (_, p) => p + "t"],
    [/(.{2})bh/i, (_, p) => p + "b"],
  ];

  for (let i = 0; i < rules.length; i++) {
    const [rx, repl] = rules[i];
    if (rx.test(original)) {
      const next = original.replace(rx, repl);
      if (next.toLowerCase() !== original.toLowerCase()) {
        candidates.push(next);
      }
    }
  }

  if (candidates.length === 0) return { text: original, distorted: false };
  return { text: rlPick(candidates), distorted: true };
}

function findSameOfficeBos(officeName) {
  const offLower = String(officeName || "")
    .trim()
    .toLowerCase();
  if (!offLower || !Array.isArray(cachedPostOffices)) return [];
  return cachedPostOffices.filter(
    (r) =>
      !isUnverifiedRecord(r) &&
      String(r.Office || "")
        .trim()
        .toLowerCase() === offLower &&
      detectOfficeType(r.Address) === "BO"
  );
}

function getPhysicallyNearbyOffices(officeName, pin, limit = 4) {
  const targetKey = String(officeName || "")
    .trim()
    .toLowerCase();
  const targetCoord = findOfficeCoord(officeName, pin);
  const others = getAllUniqueOffices().filter(
    (o) => o.office.toLowerCase() !== targetKey
  );

  if (targetCoord) {
    const byDist = others
      .map((o) => {
        const c = findOfficeCoord(o.office, o.pin);
        const dist = c
          ? learnHaversineKm(targetCoord.lat, targetCoord.lon, c.lat, c.lon)
          : 9999;
        return { office: o.office, pin: o.pin, dist };
      })
      .filter((o) => o.dist < 9000)
      .sort((a, b) => a.dist - b.dist);

    if (byDist.length > 0) {
      return byDist.slice(0, limit);
    }
  }

  return getSmartDistractorOffices(officeName, pin, limit);
}

function findSafeWrongNeighborBo(rec) {
  const targetPhon = postalPhoneticKey(rec.Address || "");
  const neighbors = getPhysicallyNearbyOffices(rec.Office, rec.Pin, 8);
  const allRows = getLearnEligibleRecords();
  const candidates = [];
  let matchedOffices = 0;

  for (let i = 0; i < neighbors.length; i++) {
    const nOff = neighbors[i];
    const nLower = nOff.office.toLowerCase();
    const nRows = allRows.filter(
      (r) =>
        String(r.Office || "")
          .trim()
          .toLowerCase() === nLower
    );

    // Fairness guard: skip neighbor if it also contains a same-name/phonetic village
    if (
      targetPhon &&
      nRows.some((r) => postalPhoneticKey(r.Address || "") === targetPhon)
    ) {
      continue;
    }

    const nBos = nRows.filter((r) => detectOfficeType(r.Address) === "BO");
    if (nBos.length === 0) continue;

    matchedOffices++;
    for (let j = 0; j < nBos.length; j++) {
      candidates.push({
        boName: stripBoSuffixForEnvelope(nBos[j].Address),
        boFull: nBos[j].Address,
        office: nOff.office,
        pin: nOff.pin,
      });
    }
    if (matchedOffices >= 4) break;
  }

  return candidates.length > 0 ? rlPick(candidates) : null;
}

function generateRealLetterForRecord(rec, options = {}) {
  const forPinSniper = Boolean(options.forPinSniper);
  const mix = options.mix || learnState.realLetterMix || "balanced";

  const trueAddress = String(rec.Address || "").trim();
  const trueOffice = String(rec.Office || "").trim();
  const truePin = /^\d{6}$/.test(String(rec.Pin || "").trim())
    ? String(rec.Pin).trim()
    : "";
  const isOfficeRec = Boolean(detectOfficeType(trueAddress));
  const distInfo = getLearnDistrictInfo(trueOffice, truePin);

  // Person & relation generator
  const isFemale = Math.random() < 0.32;
  const surname = rlPick(RL_SURNAMES);
  const firstName = rlPick(isFemale ? RL_FEMALE_NAMES : RL_MALE_NAMES);
  const titlePrefix = Math.random() < 0.14 ? (isFemale ? "Ms. " : "Dr. ") : "";
  const fullName = `${titlePrefix}${firstName} ${surname}`;
  const guardianName = `${rlPick(RL_MALE_NAMES)} ${surname}`;
  const relTag = isFemale
    ? rlPick(["W/o", "D/o"])
    : Math.random() < 0.22
    ? "S/o Late"
    : "S/o";
  const phone = `${rlPick([
    "94",
    "98",
    "91",
    "88",
    "83",
    "70",
    "95",
    "96",
  ])}${String(Math.floor(10000000 + Math.random() * 89999999))}`;
  const landmark = Math.random() < 0.55 ? rlPick(RL_LANDMARKS) : "";
  const sender = Math.random() < 0.38 ? rlPick(RL_SENDERS) : null;
  const skin = rlPick(["handwritten", "window", "ecom", "formal"]);

  // Decide trap vs clean (50/50 in balanced; 100% trap in traps-only or PIN Sniper)
  const shouldBeTrap =
    forPinSniper || mix === "traps" ? true : Math.random() < 0.5;

  // Same-office BO pool for realistic village envelopes
  const sameOfficeBos = !isOfficeRec ? findSameOfficeBos(trueOffice) : [];
  const cleanSameBo =
    sameOfficeBos.length > 0
      ? stripBoSuffixForEnvelope(rlPick(sameOfficeBos).Address)
      : "";

  let trapType = "clean";
  let writtenBo = "";
  let wrongBoTrueOffice = "";
  let wrongPinOffice = "";
  let writtenPin = truePin;
  let hasWrongBo = false;
  let hasWrongPin = false;
  let hasMissingPin = false;

  if (!shouldBeTrap) {
    trapType = "clean";
    writtenBo =
      !isOfficeRec && cleanSameBo && Math.random() < 0.35 ? cleanSameBo : "";
    writtenPin = truePin;
  } else {
    const weighted = [];
    const nearbyRaw = getPhysicallyNearbyOffices(trueOffice, truePin, 5).filter(
      (n) => /^\d{6}$/.test(n.pin) && n.pin !== truePin
    );
    const nonHqNearby = nearbyRaw.filter((n) => n.pin !== distInfo.hqPin);
    const neighborOffices = (
      nonHqNearby.length > 0 ? nonHqNearby : nearbyRaw
    ).slice(0, 4);

    const canHqPin = Boolean(
      truePin && distInfo.hqPin && distInfo.hqPin !== truePin
    );
    const canNearPin = Boolean(truePin && neighborOffices.length > 0);
    const wrongBoCandidate = !isOfficeRec ? findSafeWrongNeighborBo(rec) : null;

    if (canHqPin && canNearPin) {
      weighted.push({ type: "hq_pin", w: 42 });
      weighted.push({ type: "neighbor_pin", w: 38 });
    } else if (canHqPin) {
      weighted.push({ type: "hq_pin", w: 80 });
    } else if (canNearPin) {
      weighted.push({ type: "neighbor_pin", w: 80 });
    }
    if (wrongBoCandidate) {
      weighted.push({ type: "wrong_bo", w: 10 });
    }
    weighted.push({ type: "missing_pin", w: 10 });

    const totalW = weighted.reduce((s, x) => s + x.w, 0);
    let r = Math.random() * totalW;
    trapType = weighted[0].type;
    for (let i = 0; i < weighted.length; i++) {
      r -= weighted[i].w;
      if (r <= 0) {
        trapType = weighted[i].type;
        break;
      }
    }

    if (trapType === "hq_pin") {
      writtenBo =
        !isOfficeRec && cleanSameBo && Math.random() < 0.3 ? cleanSameBo : "";
      writtenPin = distInfo.hqPin;
      hasWrongPin = true;
    } else if (trapType === "neighbor_pin") {
      const pickedNeighbor = rlPick(neighborOffices);
      writtenBo =
        !isOfficeRec && cleanSameBo && Math.random() < 0.3 ? cleanSameBo : "";
      writtenPin = pickedNeighbor.pin;
      wrongPinOffice = pickedNeighbor.office || "";
      hasWrongPin = true;
    } else if (trapType === "wrong_bo" && wrongBoCandidate) {
      writtenBo = wrongBoCandidate.boName;
      wrongBoTrueOffice = wrongBoCandidate.office;
      hasWrongBo = true;

      const pinRoll = Math.random();
      if (
        pinRoll < 0.6 &&
        /^\d{6}$/.test(wrongBoCandidate.pin) &&
        wrongBoCandidate.pin !== truePin
      ) {
        writtenPin = wrongBoCandidate.pin;
        hasWrongPin = true;
      } else if (
        pinRoll < 0.85 &&
        distInfo.hqPin &&
        distInfo.hqPin !== truePin
      ) {
        writtenPin = distInfo.hqPin;
        hasWrongPin = true;
      } else {
        writtenPin = "";
        hasMissingPin = true;
      }
    } else {
      trapType = "missing_pin";
      writtenBo =
        !isOfficeRec && cleanSameBo && Math.random() < 0.3 ? cleanSameBo : "";
      writtenPin = "";
      hasMissingPin = true;
    }
  }

  // Occasional (~30%) minor realistic spelling/spacing distortion
  const cleanAnchorBase = isOfficeRec
    ? stripBoSuffixForEnvelope(trueAddress) || trueAddress
    : trueAddress;
  const distAnchor =
    Math.random() < 0.3
      ? applyRealisticPostalDistortion(cleanAnchorBase)
      : { text: cleanAnchorBase, distorted: false };

  const distBo =
    writtenBo && Math.random() < 0.25
      ? applyRealisticPostalDistortion(writtenBo)
      : { text: writtenBo, distorted: false };

  const displayVillage = distAnchor.text;
  const displayBo = distBo.text;

  // Build trap explanation text
  let trapExplanation = "";
  if (trapType === "clean") {
    trapExplanation = `✅ Valid envelope — written details match ${trueOffice}${
      truePin ? ` (${truePin})` : ""
    }.`;
  } else if (trapType === "hq_pin") {
    trapExplanation = `⚠️ HQ PIN Trap: ${distInfo.district} HQ PIN ${writtenPin} was written instead of ${truePin} (${trueOffice}).`;
  } else if (trapType === "neighbor_pin") {
    const nearOffTag = wrongPinOffice ? ` (${wrongPinOffice})` : "";
    trapExplanation = `⚠️ Wrong Nearby PIN: ${writtenPin}${nearOffTag} was written instead of ${truePin} (${trueOffice}).`;
  } else if (trapType === "wrong_bo") {
    const pinPart = hasWrongPin
      ? ` & wrong PIN ${writtenPin}`
      : hasMissingPin
      ? " & missing PIN"
      : "";
    trapExplanation = `⚠️ Wrong BO Trap: Nearby BO "${writtenBo}" (${wrongBoTrueOffice})${pinPart} was written — Village "${trueAddress}" belongs to ${trueOffice}${
      truePin ? ` (${truePin})` : ""
    }.`;
  } else {
    trapExplanation = `⚠️ Missing PIN: No PIN was written on the letter — routes to ${trueOffice}${
      truePin ? ` (${truePin})` : ""
    }.`;
  }

  if (distAnchor.distorted) {
    trapExplanation += ` (Spelled "${displayVillage}" for "${trueAddress}")`;
  }

  // Full spoken address for TTS
  const spokenParts = [
    `To ${fullName}, ${relTag
      .replace("S/o", "son of")
      .replace("W/o", "wife of")
      .replace("D/o", "daughter of")} ${guardianName}`,
    `${isOfficeRec ? "Post Office" : "Village"} ${displayVillage}`,
  ];
  if (landmark && (skin === "ecom" || skin === "formal")) {
    spokenParts.push(landmark);
  }
  if (displayBo) spokenParts.push(`Post ${displayBo}`);
  spokenParts.push(`District ${distInfo.district}, Uttar Pradesh`);
  spokenParts.push(
    writtenPin
      ? `Pin code ${writtenPin.split("").join(" ")}`
      : "Pin code not mentioned"
  );

  return {
    skin,
    fullName,
    relTag,
    guardianName,
    landmark,
    phone,
    sender,
    isOfficeRec,
    trueAddress,
    displayVillage,
    wasDistorted: distAnchor.distorted,
    writtenBo,
    displayBo,
    wrongBoTrueOffice,
    district: distInfo.district,
    hqPin: distInfo.hqPin,
    trueOffice,
    truePin,
    writtenPin,
    isTrap: trapType !== "clean",
    trapType,
    hasWrongBo,
    hasWrongPin,
    hasMissingPin,
    trapExplanation,
    spokenText: spokenParts.join(". ") + ".",
    trackingCode: `${rlPick(["EU", "RU", "JN", "EZ"])}${Math.floor(
      100000000 + Math.random() * 899999999
    )}IN`,
    codAmount: Math.floor(250 + Math.random() * 1450),
    weightGms: rlPick([120, 180, 230, 340, 480, 650]),
    refNo: Math.floor(1100 + Math.random() * 8800),
  };
}

function renderRealLetterEnvelopeHTML(letter, revealed = false) {
  if (!letter) return "";

  const safeName = escapeHTML(letter.fullName);
  const safeRel = escapeHTML(`${letter.relTag} ${letter.guardianName}`);
  const safeVill = escapeHTML(letter.displayVillage);
  const safeDist = escapeHTML(letter.district);
  const safePhone = escapeHTML(letter.phone);
  const safeLandmark = letter.landmark ? escapeHTML(letter.landmark) : "";

  const boTextHtml = letter.displayBo
    ? revealed && letter.hasWrongBo
      ? `<span class="rl-wrong-val">${escapeHTML(
          letter.displayBo
        )}</span><span class="rl-red-fix">✕ Wrong BO → ${escapeHTML(
          letter.trueOffice
        )}</span>`
      : escapeHTML(letter.displayBo)
    : "";

  const pinTextHtml = letter.writtenPin
    ? revealed && letter.hasWrongPin
      ? `<span class="rl-wrong-val">${escapeHTML(
          letter.writtenPin
        )}</span><span class="rl-red-fix">→ ${escapeHTML(
          letter.truePin || letter.trueOffice
        )}</span>`
      : escapeHTML(letter.writtenPin)
    : revealed && letter.hasMissingPin
    ? `<span class="rl-red-fix">+ PIN: ${escapeHTML(
        letter.truePin || "N/A"
      )}</span>`
    : "";

  const cleanStampHtml =
    revealed && !letter.isTrap
      ? `<div class="rl-clean-stamp">✓ Valid Envelope — BO &amp; PIN Match</div>`
      : "";

  const senderHtml = letter.sender
    ? `<div class="rl-env-sender"><strong>${
        letter.skin === "ecom" ? "Return To:" : "From:"
      }</strong>${escapeHTML(letter.sender.brand)}, ${escapeHTML(
        letter.sender.detail
      )}</div>`
    : "";

  const anchorPrefix = letter.isOfficeRec ? "PO / Add" : "Vill";

  if (letter.skin === "window") {
    const boPart = boTextHtml ? `POST - ${boTextHtml}` : "";
    const pinLine = letter.writtenPin
      ? `UTTAR PRADESH - ${pinTextHtml}`
      : `UTTAR PRADESH ${pinTextHtml}`;

    return `
      <div class="rl-envelope rl-skin-window">
        <div class="rl-env-head">
          <span>INDIA POST • SPEED / BNPL</span>
          <span class="rl-env-barcode" aria-hidden="true"></span>
        </div>
        <div class="rl-window-box">
          <div class="rl-env-lines">
            <span class="rl-env-line" style="font-size:10px; opacity:0.65;">${escapeHTML(
              letter.trackingCode
            )}</span>
            <span class="rl-env-line rl-env-name">${safeName}</span>
            <span class="rl-env-line rl-env-rel">${safeRel}</span>
            <span class="rl-env-line rl-env-addr">${
              letter.isOfficeRec ? "POST" : "VILL"
            } - ${safeVill}</span>
            ${
              boPart
                ? `<span class="rl-env-line rl-env-addr">${boPart}</span>`
                : ""
            }
            <span class="rl-env-line">${safeDist}</span>
            <span class="rl-env-line rl-env-pin">${pinLine}</span>
          </div>
          ${cleanStampHtml}
        </div>
        ${senderHtml}
      </div>`;
  }

  if (letter.skin === "ecom") {
    const messyPinLine = letter.writtenPin
      ? `${safeDist} ${pinTextHtml} ${safeDist} UP India`
      : `${safeDist} Uttar Pradesh India ${pinTextHtml}`;
    return `
      <div class="rl-envelope rl-skin-ecom">
        <div class="rl-ecom-meta">
          <span>ORDER #DM${letter.refNo}</span>
          <span>COD Rs. ${letter.codAmount}.00 • ${letter.weightGms}g</span>
        </div>
        <div class="rl-env-to-tag">DELIVERY ADDRESS</div>
        <div class="rl-env-lines">
          <span class="rl-env-line rl-env-name">${safeName}</span>
          <span class="rl-env-line rl-env-addr">${anchorPrefix}- ${safeVill}${
      safeLandmark ? `, ${safeLandmark}` : ""
    }${boTextHtml ? `, Post ${boTextHtml}` : ""}</span>
          <span class="rl-env-line rl-env-pin">${messyPinLine}</span>
          <span class="rl-env-line rl-env-phone">MOB: ${safePhone}</span>
        </div>
        ${cleanStampHtml}
        ${senderHtml}
      </div>`;
  }

  if (letter.skin === "formal") {
    const distPinLine = letter.writtenPin
      ? `${safeDist} (UP) - ${pinTextHtml}`
      : `${safeDist} (UP) ${pinTextHtml}`;
    return `
      <div class="rl-envelope rl-skin-formal">
        <div class="rl-env-head">
          <span>REF #${letter.refNo} • ${escapeHTML(letter.trackingCode)}</span>
          <span class="rl-env-barcode" aria-hidden="true"></span>
        </div>
        <div class="rl-env-lines">
          <span class="rl-env-line rl-env-name">${safeName}</span>
          <span class="rl-env-line rl-env-rel">${safeRel}</span>
          ${
            safeLandmark
              ? `<span class="rl-env-line">${safeLandmark}</span>`
              : ""
          }
          <span class="rl-env-line rl-env-addr">${safeVill}${
      boTextHtml ? `, Post: ${boTextHtml}` : ""
    }</span>
          <span class="rl-env-line rl-env-pin">${distPinLine}</span>
          <span class="rl-env-line rl-env-phone">Mob no. ${safePhone}</span>
        </div>
        ${cleanStampHtml}
        ${senderHtml}
      </div>`;
  }

  // Default Skin: Handwritten Parcel / Speed Post Slip
  return `
    <div class="rl-envelope rl-skin-handwritten">
      <div class="rl-env-to-tag">To,</div>
      <div class="rl-env-lines">
        <span class="rl-env-line rl-env-name">Name = ${safeName}</span>
        <span class="rl-env-line rl-env-rel">${escapeHTML(
          letter.relTag
        )} = ${escapeHTML(letter.guardianName)}</span>
        <span class="rl-env-line rl-env-addr">${
          letter.isOfficeRec ? "Add" : "Vill"
        } = ${safeVill}</span>
        ${
          boTextHtml
            ? `<span class="rl-env-line rl-env-addr">Po = ${boTextHtml}</span>`
            : ""
        }
        <span class="rl-env-line">Dist = ${safeDist}, Uttar Pradesh</span>
        ${
          letter.writtenPin || (revealed && letter.hasMissingPin)
            ? `<span class="rl-env-line rl-env-pin">Pin = ${pinTextHtml}</span>`
            : ""
        }
        <span class="rl-env-line rl-env-phone">Ph = ${safePhone}</span>
      </div>
      ${cleanStampHtml}
      ${senderHtml}
    </div>`;
}

function speakRawLearnText(rawText) {
  if (!("speechSynthesis" in window)) {
    return showToast("Voice playback is not supported on this browser.");
  }
  window.speechSynthesis.cancel();
  const text = formatTextForPostalTTS(String(rawText || "").trim());
  if (!text) return;

  const utter = new SpeechSynthesisUtterance(text);
  if (typeof preferredIndianVoice !== "undefined" && preferredIndianVoice) {
    utter.voice = preferredIndianVoice;
  } else {
    utter.lang = "en-IN";
  }
  utter.rate = 0.92;
  window.speechSynthesis.speak(utter);
}

function syncRealLetterTogglesUI() {
  const isOn = Boolean(learnState.realLetterMode);
  const mix = learnState.realLetterMix === "traps" ? "traps" : "balanced";
  const isIntruder = learnState.quiz.mode === "intruder";
  const isPinSniper = learnState.quiz.mode === "pin";

  const learnChk = document.getElementById("learn-opt-real-letter");
  const learnSub = document.getElementById("learn-real-letter-sub");
  const learnMixRow = document.getElementById("learn-real-letter-mix-row");
  if (learnChk) learnChk.checked = isOn;
  if (learnMixRow) learnMixRow.classList.toggle("hidden", !isOn);
  if (learnSub) {
    learnSub.textContent = !isOn
      ? "Full envelopes & traps"
      : mix === "traps"
      ? "100% wrong PIN / BO traps"
      : "Some valid • Some traps";
  }

  const quizRow = document.getElementById("quiz-opt-real-letter-row");
  const quizChk = document.getElementById("quiz-opt-real-letter");
  const quizSub = document.getElementById("quiz-real-letter-sub");
  const quizMixRow = document.getElementById("quiz-real-letter-mix-row");
  if (quizRow) quizRow.classList.toggle("hidden", isIntruder);
  if (quizChk) quizChk.checked = isOn;
  if (quizMixRow) quizMixRow.classList.toggle("hidden", !isOn || isPinSniper);
  if (quizSub) {
    quizSub.textContent = !isOn
      ? "Practice full envelopes with wrong PIN/BO traps"
      : isPinSniper
      ? "Always hides or traps PIN so it never leaks the answer"
      : mix === "traps"
      ? "100% wrong PIN / BO traps on every envelope"
      : "Some valid envelopes • Some wrong PIN / BO traps";
  }

  document.querySelectorAll("[data-rl-mix]").forEach((btn) => {
    btn.classList.toggle("active", btn.getAttribute("data-rl-mix") === mix);
  });
}

function toggleLearnRealLetter(enabled) {
  learnState.realLetterMode = Boolean(enabled);
  try {
    localStorage.setItem(
      LEARN_REAL_LETTER_KEY,
      String(learnState.realLetterMode)
    );
  } catch (_) {}

  syncRealLetterTogglesUI();
  if (navigator.vibrate) navigator.vibrate(18);

  if (learnState.activeTab === "learn" && learnState.fcHistoryIndex >= 0) {
    const curEntry = learnState.fcHistory[learnState.fcHistoryIndex];
    if (curEntry) {
      if (learnState.realLetterMode && !curEntry.letter) {
        curEntry.letter = generateRealLetterForRecord(curEntry.record);
      }
      renderFlashcardEntry(curEntry, "none");
    }
  }

  showToast(
    learnState.realLetterMode
      ? "✉️ Real Letter Mode ON — full envelopes active"
      : "📇 Standard Address Cards restored",
    "info"
  );
}

function setLearnRealLetterMix(mix) {
  const next = mix === "traps" ? "traps" : "balanced";
  if (learnState.realLetterMix === next) return;
  learnState.realLetterMix = next;
  try {
    localStorage.setItem(LEARN_REAL_LETTER_MIX_KEY, next);
  } catch (_) {}

  syncRealLetterTogglesUI();
  if (navigator.vibrate) navigator.vibrate(15);

  if (
    learnState.realLetterMode &&
    learnState.activeTab === "learn" &&
    learnState.fcHistoryIndex >= 0
  ) {
    const curEntry = learnState.fcHistory[learnState.fcHistoryIndex];
    if (curEntry) {
      curEntry.letter = generateRealLetterForRecord(curEntry.record);
      renderFlashcardEntry(curEntry, "none");
    }
  }

  showToast(
    next === "traps"
      ? "🎯 Traps Only — every letter has a PIN/BO trap"
      : "⚖️ Mix — Some valid, Some traps",
    "info"
  );
}

// --- PROGRESS ANIMATION & SMART COLOR CONTROLLER ---
const LEARN_PROGRESS_TIERS = ["is-tier-low", "is-tier-mid", "is-tier-high"];
const learnAnimState = {
  lastRingPct: 0,
  ringRafId: null,
  dailyRafId: null,
  masteryRafIds: [],
  masteryTimers: [],
};

function prefersReducedLearnMotion() {
  return Boolean(
    window.matchMedia &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

function getLearnProgressTierClass(pct) {
  const p = Number(pct) || 0;
  if (p <= 0) return "";
  if (p < 40) return "is-tier-low";
  if (p < 80) return "is-tier-mid";
  return "is-tier-high";
}

function applyLearnTierClass(el, pct) {
  if (!el) return;
  el.classList.remove(...LEARN_PROGRESS_TIERS);
  const cls = getLearnProgressTierClass(pct);
  if (cls) el.classList.add(cls);
}

function cancelLearnProgressAnimations(scope = "all") {
  if (scope === "all" || scope === "overview") {
    if (learnAnimState.ringRafId) {
      cancelAnimationFrame(learnAnimState.ringRafId);
      learnAnimState.ringRafId = null;
    }
    if (learnAnimState.dailyRafId) {
      cancelAnimationFrame(learnAnimState.dailyRafId);
      learnAnimState.dailyRafId = null;
    }
  }
  if (scope === "all" || scope === "mastery") {
    learnAnimState.masteryRafIds.forEach((id) => cancelAnimationFrame(id));
    learnAnimState.masteryRafIds = [];
    learnAnimState.masteryTimers.forEach((id) => clearTimeout(id));
    learnAnimState.masteryTimers = [];
  }
}

function paintGappedMasteryRing(pct) {
  const ringEl = document.getElementById("learn-ring-progress");
  const trackEl = document.querySelector(
    "#learn-overview-card .learn-ring-track"
  );
  if (!ringEl) return;

  const C = LEARN_RING_CIRCUMFERENCE;
  const clamped = Math.max(0, Math.min(100, Number(pct) || 0));

  if (clamped <= 0.05) {
    ringEl.style.opacity = "0";
    ringEl.style.strokeDasharray = `0 ${C}`;
    ringEl.style.strokeDashoffset = "0";
    if (trackEl) {
      trackEl.style.opacity = "1";
      trackEl.style.strokeDasharray = `${C} 0`;
      trackEl.style.strokeDashoffset = "0";
    }
    return;
  }

  if (clamped >= 99.9) {
    ringEl.style.opacity = "1";
    ringEl.style.strokeDasharray = `${C} 0`;
    ringEl.style.strokeDashoffset = "0";
    if (trackEl) {
      trackEl.style.opacity = "0";
      trackEl.style.strokeDasharray = `0 ${C}`;
      trackEl.style.strokeDashoffset = "0";
    }
    return;
  }

  const activeLen = (clamped / 100) * C;
  ringEl.style.opacity = "1";
  ringEl.style.strokeDasharray = `${activeLen.toFixed(2)} ${C}`;
  ringEl.style.strokeDashoffset = "0";

  if (trackEl) {
    const gap = 15 * Math.min(1, clamped / 4);
    const trackLen = C - activeLen - 2 * gap;
    if (trackLen <= 0.5) {
      trackEl.style.opacity = "0";
      trackEl.style.strokeDasharray = `0 ${C}`;
    } else {
      const startPos = activeLen + gap;
      trackEl.style.opacity = String(Math.min(1, trackLen / 8));
      trackEl.style.strokeDasharray = `${trackLen.toFixed(2)} ${(
        C - trackLen
      ).toFixed(2)}`;
      trackEl.style.strokeDashoffset = (C - startPos).toFixed(2);
    }
  }
}

function animateLearnNumber(
  fromVal,
  toVal,
  durationMs,
  onStep,
  bucket = "mastery"
) {
  const start = Number(fromVal) || 0;
  const end = Number(toVal) || 0;

  if (
    prefersReducedLearnMotion() ||
    durationMs <= 0 ||
    Math.abs(end - start) < 0.05
  ) {
    onStep(end);
    return;
  }

  const t0 = performance.now();
  const tick = (now) => {
    const t = Math.min(1, (now - t0) / durationMs);
    const eased = 1 - Math.pow(1 - t, 3);
    onStep(start + (end - start) * eased);
    if (t < 1) {
      const rafId = requestAnimationFrame(tick);
      if (bucket === "ring") learnAnimState.ringRafId = rafId;
      else learnAnimState.masteryRafIds.push(rafId);
    } else {
      onStep(end);
      if (bucket === "ring") learnAnimState.ringRafId = null;
    }
  };

  const firstId = requestAnimationFrame(tick);
  if (bucket === "ring") learnAnimState.ringRafId = firstId;
  else learnAnimState.masteryRafIds.push(firstId);
}

// --- OVERVIEW RING & STREAK RENDERER (DYNAMIC PER SELECTED OFFICE) ---
function renderLearnOverview(animateFromZero = false) {
  const scopedRows = getLearnOfficeRecords();
  const m = computeLearnSummaryMetrics(null, scopedRows);
  const targetPct = Math.max(0, Math.min(100, m.masteryPct));

  const setTxt = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.textContent = val;
  };

  setTxt("learn-streak-num", `${m.streakDays}-Day`);
  setTxt("learn-daily-label", `${m.dailyCount} / ${m.dailyGoal}`);
  setTxt(
    "learn-cards-studied",
    `${m.studiedCount} / ${m.totalAddresses} studied • ${m.dueCount} due`
  );

  // 1. Gapped Mastery Ring + Percentage Count-Up
  cancelLearnProgressAnimations("overview");
  const ringWrap = document.querySelector(
    "#learn-overview-card .learn-ring-wrap"
  );
  const pctEl = document.getElementById("learn-ring-pct");
  applyLearnTierClass(ringWrap, targetPct);

  const startPct = animateFromZero ? 0 : learnAnimState.lastRingPct;
  const ringDuration = animateFromZero ? 720 : 520;
  paintGappedMasteryRing(startPct);
  if (pctEl) pctEl.textContent = `${Math.round(startPct)}%`;

  animateLearnNumber(
    startPct,
    targetPct,
    ringDuration,
    (val) => {
      learnAnimState.lastRingPct = val;
      paintGappedMasteryRing(val);
      if (pctEl) pctEl.textContent = `${Math.round(val)}%`;
    },
    "ring"
  );

  // 2. Daily Goal Material 3 Linear Bar
  const dailyFill = document.getElementById("learn-daily-fill");
  const dailyLabel = document.getElementById("learn-daily-label");
  const dailyTrack = dailyFill?.parentElement;
  const dailyPct = Math.min(
    100,
    Math.round((m.dailyCount / m.dailyGoal) * 100)
  );

  applyLearnTierClass(dailyFill, dailyPct);
  applyLearnTierClass(dailyLabel, dailyPct);
  if (dailyTrack) dailyTrack.classList.toggle("is-full", dailyPct >= 96);

  if (dailyFill) {
    dailyFill.classList.toggle("has-tip-dot", dailyPct >= 12);
    if (animateFromZero && dailyPct > 0 && !prefersReducedLearnMotion()) {
      dailyFill.style.transition = "none";
      dailyFill.style.width = "0%";
      learnAnimState.dailyRafId = requestAnimationFrame(() => {
        learnAnimState.dailyRafId = requestAnimationFrame(() => {
          learnAnimState.dailyRafId = null;
          dailyFill.style.transition = "";
          dailyFill.style.width = `${dailyPct}%`;
        });
      });
    } else {
      dailyFill.style.transition = "";
      dailyFill.style.width = `${dailyPct}%`;
    }
  }
}

// --- INDIAN-ACCENT PRONUNCIATION HELPER (REUSES 06-SEARCH-AI VOICE) ---
function speakLearnText(address, office = null, pin = null) {
  if (!("speechSynthesis" in window)) {
    return showToast("Voice playback is not supported on this browser.");
  }
  window.speechSynthesis.cancel();

  let parts = [String(address || "").trim()];
  if (office) parts.push(`Office ${String(office).trim()}`);
  if (pin) {
    const lastThree = String(pin).slice(-3);
    const spokenPin =
      typeof convertToHindiWords === "function"
        ? convertToHindiWords(lastThree)
        : lastThree.split("").join(" ");
    parts.push(`Pin code ${spokenPin}`);
  }

  let text = formatTextForPostalTTS(parts.filter(Boolean).join(". "));

  const utter = new SpeechSynthesisUtterance(text);
  if (typeof preferredIndianVoice !== "undefined" && preferredIndianVoice) {
    utter.voice = preferredIndianVoice;
  } else {
    utter.lang = "en-IN";
  }
  utter.rate = 0.92;
  window.speechSynthesis.speak(utter);
}

// --- 3D FLASHCARD PICKER, SMART MIX & HISTORY NAVIGATION ---
function canAdvanceLearnDeck() {
  const pool = getFilteredLearnRecords();
  if (pool.length > 1) return true;
  if (
    pool.length === 1 &&
    isSingleOfficeLearnScope() &&
    learnState.smartMix &&
    getAllUniqueOffices().length > 1
  ) {
    return true;
  }
  return false;
}

function getNeighborTrapRecords(targetOffice, category = "all", options = {}) {
  const targetLower = String(targetOffice || "")
    .trim()
    .toLowerCase();
  const allRows = getLearnEligibleRecords();
  if (!targetLower || allRows.length === 0) return [];

  const targetRows = getLearnOfficeRecords(targetOffice);
  const targetPin = String(targetRows[0]?.Pin || "").trim();
  const targetAddrSet = new Set(
    targetRows.map((r) =>
      String(r.Address || "")
        .trim()
        .toLowerCase()
    )
  );
  const targetPhonSet = new Set(
    targetRows.map((r) => postalPhoneticKey(r.Address || "")).filter(Boolean)
  );
  const excludeIds = options.excludeIds || null;
  const distinctPin = Boolean(options.distinctPin);

  const neighborOffices = getSmartDistractorOffices(
    targetOffice,
    targetPin,
    6
  ).map((n) => n.office.toLowerCase());
  const neighborSet = new Set(neighborOffices);

  const isValidTrap = (r) => {
    const offLower = String(r.Office || "")
      .trim()
      .toLowerCase();
    if (!offLower || offLower === targetLower) return false;
    if (excludeIds && excludeIds.has(String(r.id))) return false;
    const addrLower = String(r.Address || "")
      .trim()
      .toLowerCase();
    if (!addrLower || targetAddrSet.has(addrLower)) return false;
    if (distinctPin) {
      const p = String(r.Pin || "").trim();
      if (!/^\d{6}$/.test(p) || (targetPin && p === targetPin)) return false;
    }
    return true;
  };

  const geoAll = [];
  const geoSameCat = [];
  const phoneticLookalikes = [];

  for (let i = 0; i < allRows.length; i++) {
    const r = allRows[i];
    if (!isValidTrap(r)) continue;

    const offLower = String(r.Office || "")
      .trim()
      .toLowerCase();
    const inNeighbor = neighborSet.has(offLower);

    if (inNeighbor) {
      geoAll.push(r);
      if (category !== "all" && category !== "weak") {
        if (matchesLearnCategory(r, category)) geoSameCat.push(r);
      }
    } else if (targetPhonSet.size > 0) {
      const pk = postalPhoneticKey(r.Address || "");
      if (pk && targetPhonSet.has(pk)) {
        phoneticLookalikes.push(r);
      }
    }
  }

  // Category anti-cheat: match Priority/Offices/Regular badges when enough traps exist
  let primaryPool =
    category !== "all" && category !== "weak" && geoSameCat.length >= 3
      ? geoSameCat
      : geoAll;

  if (phoneticLookalikes.length > 0) {
    const seen = new Set(primaryPool.map((r) => String(r.id)));
    const extras = phoneticLookalikes.filter((r) => !seen.has(String(r.id)));
    primaryPool = primaryPool.concat(extras.slice(0, 6));
  }

  if (primaryPool.length === 0) {
    primaryPool = allRows.filter(isValidTrap);
  }

  return primaryPool;
}

function pickWeightedFromList(list, prog, now) {
  if (!list || list.length === 0) return null;
  if (list.length === 1) return list[0];

  const overdueWeak = [];
  const overdueReview = [];
  const unseen = [];
  const upcoming = [];

  for (let i = 0; i < list.length; i++) {
    const row = list[i];
    const card = prog.cards[String(row.id)];
    if (!card) {
      unseen.push(row);
    } else if (card.dueAt <= now) {
      if (isWeakLearnCard(card)) overdueWeak.push(row);
      else overdueReview.push(row);
    } else {
      upcoming.push({ row, dueAt: card.dueAt });
    }
  }

  if (overdueWeak.length > 0) {
    return overdueWeak[Math.floor(Math.random() * overdueWeak.length)];
  }
  if (overdueReview.length > 0) {
    return overdueReview[Math.floor(Math.random() * overdueReview.length)];
  }
  if (unseen.length > 0) {
    unseen.sort((a, b) => getEffectivePriority(b) - getEffectivePriority(a));
    const topSlice = Math.min(unseen.length, 6);
    return unseen[Math.floor(Math.random() * topSlice)];
  }

  upcoming.sort((a, b) => a.dueAt - b.dueAt);
  return upcoming[0]?.row || list[0];
}

function pickNextFlashcardRecord() {
  const pool = getFilteredLearnRecords();
  if (pool.length === 0) return null;

  const prog = getLearnProgress();
  const now = Date.now();

  // Smart Mix (~25% neighbor traps) when practicing a single Delivery Office
  const shouldConsiderTrap =
    isSingleOfficeLearnScope() &&
    learnState.smartMix &&
    learnState.fcHistory.length > 0 &&
    learnState.fcConsecutiveTraps < 1 &&
    Math.random() < 0.25;

  if (shouldConsiderTrap) {
    const recentTrapSet = new Set(learnState.fcRecentIds.slice(-30));
    const trapPool = getNeighborTrapRecords(
      learnState.officeScope,
      learnState.categoryFilter,
      { excludeIds: recentTrapSet }
    );
    const trapRec = pickWeightedFromList(trapPool, prog, now);
    if (trapRec) {
      learnState.fcConsecutiveTraps += 1;
      return { record: trapRec, isTrap: true };
    }
  }

  learnState.fcConsecutiveTraps = 0;
  if (pool.length === 1) return { record: pool[0], isTrap: false };

  const windowSize = Math.min(pool.length - 1, 25);
  const recentSet = new Set(learnState.fcRecentIds.slice(-windowSize));

  let candidates = pool.filter((r) => !recentSet.has(String(r.id)));
  if (candidates.length === 0) {
    candidates = pool.filter(
      (r) => String(r.id) !== String(learnState.fcCurrentRecord?.id)
    );
  }
  const list = candidates.length > 0 ? candidates : pool;
  const chosen = pickWeightedFromList(list, prog, now);
  return chosen ? { record: chosen, isTrap: false } : null;
}

function bounceFlashcardEdge(direction = "left") {
  const wrap = document.getElementById("learn-card-swipe-wrap");
  if (!wrap) return;
  const offset = direction === "left" ? -26 : 26;
  const tilt = direction === "left" ? -1.5 : 1.5;
  wrap.classList.remove("is-dragging");
  wrap.style.transform = `translate3d(${offset}px, 0, 0) rotate(${tilt}deg)`;
  setTimeout(() => {
    wrap.style.transform = "";
  }, 150);
}

function animateFlashcardExit(direction, callback) {
  const wrap = document.getElementById("learn-card-swipe-wrap");
  if (!wrap) {
    callback();
    return;
  }
  learnState.fcIsTransitioning = true;
  wrap.classList.remove("is-dragging", "is-entering-left", "is-entering-right");
  wrap.classList.add(
    direction === "right" ? "is-exiting-right" : "is-exiting-left"
  );
  setTimeout(() => {
    learnState.fcIsTransitioning = false;
    callback();
  }, 190);
}

function updateFlashcardActionBars() {
  const ratingBar = document.getElementById("learn-rating-bar");
  const navBar = document.getElementById("learn-nav-bar");
  const prevBtn = document.getElementById("learn-prev-btn");
  const nextBtn = document.getElementById("learn-next-btn");
  const counterEl = document.getElementById("learn-nav-counter");

  if (!learnState.fcCurrentRecord) {
    ratingBar?.classList.add("hidden");
    navBar?.classList.add("hidden");
    return;
  }

  if (learnState.fcFlipped) {
    navBar?.classList.add("hidden");
    ratingBar?.classList.remove("hidden");
  } else {
    ratingBar?.classList.add("hidden");
    navBar?.classList.remove("hidden");
  }

  const pool = getFilteredLearnRecords();
  const idx = learnState.fcHistoryIndex;
  const totalHist = learnState.fcHistory.length;

  if (prevBtn) prevBtn.disabled = idx <= 0;
  if (nextBtn) {
    nextBtn.disabled = !canAdvanceLearnDeck() && idx >= totalHist - 1;
  }
  if (counterEl) {
    if (idx < totalHist - 1) {
      counterEl.textContent = `Card ${idx + 1} of ${totalHist}`;
    } else if (pool.length <= 30) {
      const mixSuffix =
        isSingleOfficeLearnScope() && learnState.smartMix ? "+mix" : "";
      counterEl.textContent = `Card ${idx + 1} (${
        pool.length
      }${mixSuffix} in deck)`;
    } else {
      counterEl.textContent = `Card ${idx + 1}`;
    }
  }
}

function renderFlashcardEntry(entry, animDir = "none") {
  const stage = document.getElementById("learn-flashcard-stage");
  if (!stage) return;

  if (!entry) {
    learnState.fcCurrentRecord = null;
    learnState.fcCurrentIsTrap = false;
    learnState.fcFlipped = false;
    updateFlashcardActionBars();

    const isWeak = learnState.categoryFilter === "weak";
    const isPriority = learnState.categoryFilter === "priority";
    const msg = isWeak
      ? "No weak spots in this selection! 🎉 Switch category or try a Quiz."
      : isPriority
      ? `No ⚡ Priority addresses in ${
          isSingleOfficeLearnScope()
            ? escapeHTML(learnState.officeScope)
            : "this selection"
        } yet.`
      : "No addresses available in this filter.";
    const resetAction =
      learnState.categoryFilter !== "all"
        ? `<button type="button" class="dm-btn dm-btn-secondary dm-btn-sm" onclick="setLearnCategoryFilter('all')">Show All in ${
            isSingleOfficeLearnScope()
              ? escapeHTML(learnState.officeScope)
              : "Division"
          }</button>`
        : isSingleOfficeLearnScope()
        ? `<button type="button" class="dm-btn dm-btn-secondary dm-btn-sm" onclick="setLearnOfficeScope('all')">Show All Offices</button>`
        : "";

    stage.innerHTML = `
        <div class="list-empty" style="gap: 12px; margin: 0;">
          <span>${msg}</span>
          ${resetAction}
        </div>`;
    return;
  }

  const liveRec =
    (cachedPostOffices || []).find(
      (r) => String(r.id) === String(entry.recordId)
    ) || entry.record;

  if (!liveRec) {
    learnState.fcHistory.splice(learnState.fcHistoryIndex, 1);
    learnState.fcHistoryIndex = Math.min(
      learnState.fcHistoryIndex,
      learnState.fcHistory.length - 1
    );
    if (learnState.fcHistoryIndex >= 0) {
      renderFlashcardEntry(
        learnState.fcHistory[learnState.fcHistoryIndex],
        animDir
      );
    } else {
      loadNextFlashcard(animDir);
    }
    return;
  }

  learnState.fcCurrentRecord = liveRec;
  learnState.fcCurrentIsTrap = Boolean(entry.isTrap);
  learnState.fcFlipped = false;
  learnState.fcHintStage = 0;

  const idKey = String(liveRec.id);
  learnState.fcRecentIds = learnState.fcRecentIds.filter((id) => id !== idKey);
  learnState.fcRecentIds.push(idKey);
  const maxRecent = Math.max(30, getFilteredLearnRecords().length + 10);
  if (learnState.fcRecentIds.length > maxRecent) {
    learnState.fcRecentIds.shift();
  }

  const prog = getLearnProgress();
  const card = prog.cards[idKey];
  const currentBox = card ? card.box : 0;
  const boxLabel = !card
    ? "New"
    : currentBox === 0
    ? "🔁 Relearning"
    : currentBox >= 4
    ? "⭐ Mastered"
    : `Stage ${currentBox}/3`;

  const officeType = detectOfficeType(liveRec.Address);
  const isPrio = Number(liveRec.priority) >= 1;
  const typeBadgeHtml = officeType
    ? `<span class="badge badge-primary" style="margin:0; padding:3px 9px; font-size:11px;">📮 ${escapeHTML(
        officeType
      )}</span>`
    : isPrio
    ? `<span class="badge learn-priority-badge">⚡ Priority</span>`
    : `<span class="badge" style="margin:0; padding:3px 9px; font-size:11px;">📍 Locality</span>`;

  const ratedLabels = { again: "Again", good: "Good", easy: "Easy" };
  const ratedBadgeHtml = entry.rating
    ? `<span class="learn-rated-pill is-${escapeHTML(entry.rating)}">Rated: ${
        ratedLabels[entry.rating] || ""
      }</span>`
    : "";

  const trapBackBadgeHtml =
    entry.isTrap && isSingleOfficeLearnScope()
      ? `<div class="learn-trap-pill">🔀 Neighbor Trap • Not ${escapeHTML(
          learnState.officeScope
        )}</div>`
      : "";

  const goodBox = Math.min(5, currentBox + 1);
  const easyBox = Math.min(5, currentBox + 2);
  const setInt = (id, txt) => {
    const el = document.getElementById(id);
    if (el) el.textContent = txt;
  };
  setInt("fc-int-again", LEARN_BOX_LABELS[0]);
  setInt("fc-int-good", LEARN_BOX_LABELS[goodBox]);
  setInt("fc-int-easy", LEARN_BOX_LABELS[easyBox]);

  document
    .querySelectorAll("#learn-rating-bar .learn-rate-btn")
    .forEach((b) => {
      b.classList.toggle(
        "is-selected",
        Boolean(entry.rating && b.getAttribute("data-rate") === entry.rating)
      );
    });

  updateFlashcardActionBars();

  const enterCls =
    animDir === "left"
      ? "is-entering-right"
      : animDir === "right"
      ? "is-entering-left"
      : "";

  const activeLetter = learnState.realLetterMode
    ? entry.letter || (entry.letter = generateRealLetterForRecord(liveRec))
    : null;

  const safeAddr = escapeHTML(liveRec.Address);
  const safeOff = escapeHTML(liveRec.Office);
  const safePin = escapeHTML(liveRec.Pin || "N/A");

  const frontSpeakCall = activeLetter
    ? `speakRawLearnText('${escapeForOnclick(activeLetter.spokenText)}')`
    : `speakLearnText('${escapeForOnclick(liveRec.Address)}')`;

  const frontBodyHtml = activeLetter
    ? `<div class="learn-card-body is-real-letter">${renderRealLetterEnvelopeHTML(
        activeLetter,
        false
      )}</div>`
    : `<div class="learn-card-body">
           <div class="learn-card-address">${safeAddr}</div>
           <div class="learn-card-hint">Which Delivery Office &amp; PIN serves this?</div>
         </div>`;

  const backLetterExplainHtml = activeLetter
    ? `<div class="rl-trap-explain-box ${
        activeLetter.isTrap ? "" : "is-clean"
      }">${escapeHTML(activeLetter.trapExplanation)}</div>`
    : "";

  const mnDisplay = getMnemonicDisplayForRecord(liveRec);
  const frontHintBtnHtml = mnDisplay.hasFrontHint
    ? `<button
                type="button"
                id="learn-fc-hint-btn"
                class="learn-speak-btn mn-fc-hint-trigger"
                onclick="event.stopPropagation(); toggleFlashcardMnemonicHint()"
                title="Forgot? Tap for memory clue"
                aria-label="Show memory clue"
              >
                💡
              </button>`
    : "";

  const backMnemonicHtml = mnDisplay.hasAny
    ? `<div id="learn-fc-back-mnemonic" class="mn-fc-back-box" onclick="event.stopPropagation()">${buildFlashcardBackMnemonicInnerHTML(
        liveRec,
        mnDisplay
      )}</div>`
    : "";

  stage.innerHTML = `
             <div id="learn-card-swipe-wrap" class="learn-card-swipe-wrap ${enterCls}">
               <div
                 id="learn-active-flashcard"
                 class="learn-flashcard"
                 role="button"
                 tabindex="0"
                 aria-label="Flashcard for ${safeAddr}. Tap to reveal sorting office, or swipe left and right."
               >
                 <!-- FRONT FACE (Zero trap giveaway) -->
                 <div class="dm-surface learn-card-face learn-card-front">
                   <div class="learn-card-top-row">
                     <div class="learn-card-badges">
                       ${typeBadgeHtml}
                       <span class="learn-box-pill">${boxLabel}</span>
                       ${ratedBadgeHtml}
                     </div>
                     <div class="learn-card-top-actions">
                       ${frontHintBtnHtml}
                       <button
                         type="button"
                         class="learn-speak-btn"
                         onclick="event.stopPropagation(); ${frontSpeakCall}"
                         title="Hear address"
                         aria-label="Hear address"
                       >
                         🔊
                       </button>
                     </div>
                   </div>
         
                   ${frontBodyHtml}
                   <div id="learn-fc-hint-box" class="mn-fc-hint-box hidden" onclick="event.stopPropagation()"></div>
         
                   <div class="learn-card-footer">
                     <span>👆 Tap to flip • Swipe ‹ ›</span>
                   </div>
                 </div>
         
                 <!-- BACK FACE -->
                 <div class="dm-surface learn-card-face learn-card-back">
                   <div class="learn-card-top-row">
                     <div class="learn-card-badges">
                       <span class="learn-box-pill">${safeAddr}</span>
                       ${ratedBadgeHtml}
                     </div>
                     <button
                       type="button"
                       class="learn-speak-btn"
                       onclick="event.stopPropagation(); speakLearnText('${escapeForOnclick(
                         liveRec.Address
                       )}', '${escapeForOnclick(
    liveRec.Office
  )}', '${escapeForOnclick(liveRec.Pin || "")}')"
                       title="Hear full routing"
                       aria-label="Hear full routing"
                     >
                       🔊
                     </button>
                   </div>
         
                   <div class="learn-card-body">
                     ${trapBackBadgeHtml}
                     <div class="learn-card-back-office">🏢 ${safeOff}</div>
                     <div class="learn-card-back-badges">
                       <span class="badge badge-primary" style="margin:0;">📍 PIN: ${safePin}</span>
                       ${typeBadgeHtml}
                     </div>
                     ${backLetterExplainHtml}
                     ${backMnemonicHtml}
                   </div>
         
                   <div class="learn-card-footer">
                     <span>Rate recall below or swipe ‹ ›</span>
                   </div>
                   </div>
                   </div>
                 </div>
               `;

  if (typeof bindFlashcardSwipeGestures === "function") {
    bindFlashcardSwipeGestures();
  }
  requestAnimationFrame(syncFlashcardBodyScrollability);
}

function syncFlashcardBodyScrollability() {
  const card = document.getElementById("learn-active-flashcard");
  if (!card) return;
  card.querySelectorAll(".learn-card-body").forEach((body) => {
    const overflows = body.scrollHeight > body.clientHeight + 3;
    body.classList.toggle("is-scrollable", overflows);
  });
}

function loadNextFlashcard(animDir = "none") {
  if (learnState.fcHistoryIndex < learnState.fcHistory.length - 1) {
    learnState.fcHistoryIndex += 1;
    renderFlashcardEntry(
      learnState.fcHistory[learnState.fcHistoryIndex],
      animDir
    );
    return;
  }

  const picked = pickNextFlashcardRecord();
  if (!picked || !picked.record) {
    renderFlashcardEntry(null, "none");
    return;
  }

  const entry = {
    recordId: String(picked.record.id),
    record: picked.record,
    isTrap: Boolean(picked.isTrap),
    letter: learnState.realLetterMode
      ? generateRealLetterForRecord(picked.record)
      : null,
    prevCardSnapshot: null,
    lastOutcome: null,
    rating: null,
  };
  learnState.fcHistory.push(entry);
  learnState.fcHistoryIndex = learnState.fcHistory.length - 1;
  renderFlashcardEntry(entry, animDir);
}

function goToNextFlashcard(fromSwipe = false) {
  if (learnState.fcIsTransitioning || !learnState.fcCurrentRecord) return;

  if (learnState.fcHistoryIndex < learnState.fcHistory.length - 1) {
    dmFeedback("tap");
    animateFlashcardExit("left", () => {
      learnState.fcHistoryIndex += 1;
      renderFlashcardEntry(
        learnState.fcHistory[learnState.fcHistoryIndex],
        "left"
      );
    });
    return;
  }

  if (!canAdvanceLearnDeck()) {
    dmFeedback("warning", { hapticOnly: true });
    bounceFlashcardEdge("left");
    if (fromSwipe) showToast("Only 1 card in this deck", "info");
    return;
  }

  dmFeedback("tap");
  animateFlashcardExit("left", () => {
    loadNextFlashcard("left");
  });
}

function goToPrevFlashcard(fromSwipe = false) {
  if (learnState.fcIsTransitioning || !learnState.fcCurrentRecord) return;

  if (learnState.fcHistoryIndex <= 0) {
    dmFeedback("warning", { hapticOnly: true });
    bounceFlashcardEdge("right");
    if (fromSwipe) showToast("Already at first card", "info");
    return;
  }

  dmFeedback("tap");
  animateFlashcardExit("right", () => {
    learnState.fcHistoryIndex -= 1;
    renderFlashcardEntry(
      learnState.fcHistory[learnState.fcHistoryIndex],
      "right"
    );
  });
}

// --- LIGHTWEIGHT GPU FIREWORKS & WRONG-ANSWER FX ---
let learnFxTimers = [];

function getLearnFxLayer() {
  let layer = document.getElementById("learn-fx-layer");
  if (!layer) {
    layer = document.createElement("div");
    layer.id = "learn-fx-layer";
    layer.className = "learn-fx-layer";
    layer.setAttribute("aria-hidden", "true");
    document.body.appendChild(layer);
  }
  return layer;
}

function clearLearnFeedbackFx() {
  learnFxTimers.forEach((id) => clearTimeout(id));
  learnFxTimers = [];
  const layer = document.getElementById("learn-fx-layer");
  if (layer) layer.innerHTML = "";
}

function triggerLearnFeedbackFx(type, anchorEl = null, options = {}) {
  if (
    window.matchMedia &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  ) {
    return;
  }

  const isCorrect = type === "correct";
  const intense = Boolean(options.intense);

  if (anchorEl && !options.skipAnchorAnim) {
    const animCls = isCorrect ? "learn-fx-pop" : "learn-fx-shake";
    anchorEl.classList.remove("learn-fx-pop", "learn-fx-shake");
    void anchorEl.offsetWidth;
    anchorEl.classList.add(animCls);
    setTimeout(() => anchorEl.classList.remove(animCls), 440);
  }

  let x = typeof options.x === "number" ? options.x : window.innerWidth / 2;
  let y =
    typeof options.y === "number"
      ? options.y
      : Math.round(window.innerHeight * 0.42);

  if (
    options.x === undefined &&
    anchorEl &&
    typeof anchorEl.getBoundingClientRect === "function"
  ) {
    const rect = anchorEl.getBoundingClientRect();
    if (rect.width > 0 || rect.height > 0) {
      x = rect.left + rect.width / 2;
      y = rect.top + rect.height / 2;
    }
  }

  x = Math.max(24, Math.min(window.innerWidth - 24, Math.round(x)));
  y = Math.max(72, Math.min(window.innerHeight - 24, Math.round(y)));

  const layer = getLearnFxLayer();
  const burst = document.createElement("div");
  burst.className = `learn-fx-burst ${isCorrect ? "is-correct" : "is-wrong"}`;
  burst.style.setProperty("--fx-x", `${x}px`);
  burst.style.setProperty("--fx-y", `${y}px`);

  const frag = document.createDocumentFragment();

  const spanLimit = Math.max(
    120,
    Math.min(260, Math.round(window.innerWidth * 0.42))
  );

  const glow = document.createElement("span");
  glow.className = "learn-fx-glow";
  glow.style.setProperty(
    "--fx-glow-color",
    isCorrect ? "rgba(16, 185, 129, 0.52)" : "rgba(239, 68, 68, 0.4)"
  );
  frag.appendChild(glow);

  const ring = document.createElement("span");
  ring.className = "learn-fx-ring";
  ring.style.setProperty(
    "--fx-ring-color",
    isCorrect ? "#10b981" : "rgba(239, 68, 68, 0.9)"
  );
  ring.style.setProperty(
    "--fx-ring-scale",
    isCorrect ? (intense ? "11.5" : "9.2") : "8.0"
  );
  frag.appendChild(ring);

  if (isCorrect) {
    const palette = [
      "#10b981",
      "#fbbf24",
      "#6366f1",
      "#34d399",
      "#f59e0b",
      "#ec4899",
      "#38bdf8",
    ];

    if (intense) {
      const outerRing = document.createElement("span");
      outerRing.className = "learn-fx-ring is-outer";
      outerRing.style.setProperty("--fx-ring-color", "#fbbf24");
      outerRing.style.setProperty("--fx-ring-scale", "14.2");
      frag.appendChild(outerRing);
    }

    const rayCount = intense ? 16 : 12;
    for (let i = 0; i < rayCount; i++) {
      const ray = document.createElement("span");
      ray.className = "learn-fx-ray";
      const angle = (360 / rayCount) * i + (Math.random() * 14 - 7);
      const dist = spanLimit * (intense ? 0.72 : 0.56) + Math.random() * 48;
      ray.style.setProperty("--fx-angle", `${angle.toFixed(1)}deg`);
      ray.style.setProperty("--fx-dist", `${dist.toFixed(1)}px`);
      ray.style.setProperty(
        "--fx-len",
        `${(18 + Math.random() * 10).toFixed(1)}px`
      );
      ray.style.setProperty("--fx-color", palette[i % palette.length]);
      ray.style.setProperty(
        "--fx-dur",
        `${(1.02 + Math.random() * 0.24).toFixed(2)}s`
      );
      ray.style.setProperty(
        "--fx-delay",
        `${(Math.random() * 0.08).toFixed(2)}s`
      );
      frag.appendChild(ray);
    }

    const sparkCount = intense ? 16 : 12;
    for (let i = 0; i < sparkCount; i++) {
      const spark = document.createElement("span");
      spark.className = "learn-fx-spark";
      const rad =
        ((360 / sparkCount) * i + 14 + Math.random() * 18) * (Math.PI / 180);
      const dist = spanLimit * (intense ? 0.68 : 0.52) + Math.random() * 56;
      spark.style.setProperty(
        "--fx-dx",
        `${(Math.cos(rad) * dist).toFixed(1)}px`
      );
      spark.style.setProperty(
        "--fx-dy",
        `${(Math.sin(rad) * dist - 14).toFixed(1)}px`
      );
      spark.style.setProperty(
        "--fx-size",
        `${(7 + Math.random() * 4.5).toFixed(1)}px`
      );
      spark.style.setProperty("--fx-color", palette[(i + 1) % palette.length]);
      spark.style.setProperty(
        "--fx-dur",
        `${(1.08 + Math.random() * 0.28).toFixed(2)}s`
      );
      spark.style.setProperty(
        "--fx-delay",
        `${(Math.random() * 0.1).toFixed(2)}s`
      );
      frag.appendChild(spark);
    }
  } else {
    const wrongColors = ["#ef4444", "#f87171", "#fb7185", "#f97316"];
    for (let i = 0; i < 12; i++) {
      const ember = document.createElement("span");
      ember.className = "learn-fx-ember";
      const spreadX = Math.min(180, Math.round(window.innerWidth * 0.34));
      const dx =
        ((i + 0.5) / 12 - 0.5) * 2 * spreadX + (Math.random() * 16 - 8);
      const dy = 38 + Math.random() * 56;
      ember.style.setProperty("--fx-dx", `${dx.toFixed(1)}px`);
      ember.style.setProperty("--fx-dy", `${dy.toFixed(1)}px`);
      ember.style.setProperty(
        "--fx-size",
        `${(7 + Math.random() * 3.5).toFixed(1)}px`
      );
      ember.style.setProperty(
        "--fx-color",
        wrongColors[i % wrongColors.length]
      );
      ember.style.setProperty(
        "--fx-delay",
        `${(Math.random() * 0.08).toFixed(2)}s`
      );
      frag.appendChild(ember);
    }
  }

  burst.appendChild(frag);
  layer.appendChild(burst);

  const cleanupId = setTimeout(
    () => {
      burst.remove();
    },
    isCorrect ? 1500 : 1200
  );
  learnFxTimers.push(cleanupId);
}

function flipLearnCard() {
  const cardEl = document.getElementById("learn-active-flashcard");
  if (!cardEl || !learnState.fcCurrentRecord || learnState.fcIsTransitioning) {
    return;
  }

  learnState.fcFlipped = !learnState.fcFlipped;
  cardEl.classList.toggle("is-flipped", learnState.fcFlipped);
  updateFlashcardActionBars();
  dmFeedback("flip");
}

function rateLearnCard(rating) {
  const rec = learnState.fcCurrentRecord;
  if (!rec || learnState.fcIsTransitioning) return;

  const prog = getLearnProgress();
  const idKey = String(rec.id);
  const entry = learnState.fcHistory[learnState.fcHistoryIndex];
  let isReRating = false;

  const alreadyRatedThisCard = Boolean(
    entry && entry.recordId === idKey && entry.rating !== null
  );
  if (!alreadyRatedThisCard && typeof trackAndCheckQuota === "function") {
    const qCheck = trackAndCheckQuota("learn", 1);
    if (!qCheck.allowed) return;
  }

  // Delta-safe re-rating: only reverts THIS card's prior box & XP without touching later cards
  if (entry && entry.recordId === idKey) {
    if (entry.rating !== null && entry.prevCardSnapshot && entry.lastOutcome) {
      isReRating = true;
      if (entry.prevCardSnapshot === "__NEW__") {
        delete prog.cards[idKey];
      } else {
        prog.cards[idKey] = { ...entry.prevCardSnapshot };
      }

      prog.stats.totalAnswered = Math.max(
        0,
        (prog.stats.totalAnswered || 0) - 1
      );
      if (entry.lastOutcome.wasCorrect) {
        prog.stats.totalCorrect = Math.max(
          0,
          (prog.stats.totalCorrect || 0) - 1
        );
      }
      prog.stats.xp = Math.max(
        0,
        (prog.stats.xp || 0) - (entry.lastOutcome.xpDelta || 0)
      );
      if (entry.lastOutcome.dailyDate === getLearnLocalDateKey()) {
        prog.stats.dailyCount = Math.max(0, (prog.stats.dailyCount || 0) - 1);
      }
    } else {
      entry.prevCardSnapshot = prog.cards[idKey]
        ? { ...prog.cards[idKey] }
        : "__NEW__";
    }
    entry.rating = rating;
  }

  const outcome = recordLearnCardOutcome(rec.id, rating, null, "flashcard");

  if (entry && entry.recordId === idKey) {
    entry.lastOutcome = {
      xpDelta: outcome.xpDelta,
      wasCorrect: rating === "good" || rating === "easy",
      dailyDate: getLearnLocalDateKey(),
    };
  }

  const rateBtn = document.querySelector(
    `#learn-rating-bar .learn-rate-btn[data-rate="${CSS.escape(
      String(rating)
    )}"]`
  );
  if (rating === "again") {
    triggerLearnFeedbackFx("wrong", rateBtn);
    dmFeedback("quiz_wrong");
  } else {
    triggerLearnFeedbackFx("correct", rateBtn, {
      intense: rating === "easy" || (outcome.hitDailyGoal && !isReRating),
    });
    if (outcome.hitDailyGoal && !isReRating) {
      dmFeedback("celebrate");
    } else {
      dmFeedback("quiz_correct", {
        streak: rating === "easy" ? 3 : 1,
        intense: true,
      });
    }
  }

  if (outcome.hitDailyGoal && !isReRating) {
    showToast("🎉 Daily learning goal reached!", "success");
  }

  renderLearnOverview();
  renderLearnFilterChips();
  syncFlashcardHudUI();

  animateFlashcardExit("left", () => {
    loadNextFlashcard("left");
  });
}

function syncFlashcardSetupCTA() {
  const btn = document.getElementById("fc-start-btn");
  if (!btn) return;
  const count = getFilteredLearnRecords().length;
  const mixTag =
    count > 0 && isSingleOfficeLearnScope() && learnState.smartMix
      ? "+mix"
      : "";
  btn.textContent =
    count > 0
      ? `🃏 Start Flashcards (${count}${mixTag})`
      : "🃏 Start Flashcards (0)";
}

function syncFlashcardHudUI() {
  const titleEl = document.getElementById("fc-hud-title");
  const fillEl = document.getElementById("fc-hud-progress-fill");
  const m = computeLearnSummaryMetrics(null, getLearnOfficeRecords());
  const dailyPct = Math.min(
    100,
    Math.round((m.dailyCount / Math.max(1, m.dailyGoal)) * 100)
  );

  if (titleEl) {
    const scopeText = isSingleOfficeLearnScope()
      ? learnState.officeScope
      : "All Offices";
    const prefix = learnState.realLetterMode ? "✉️ " : "";
    titleEl.textContent = `${prefix}${scopeText} • ${m.dailyCount}/${m.dailyGoal} today`;
  }
  if (fillEl) {
    fillEl.style.width = `${dailyPct}%`;
  }
  syncQuizMuteBtnUI();
}

function startFlashcardSession() {
  const pool = getFilteredLearnRecords();
  if (pool.length === 0) {
    const msg =
      learnState.categoryFilter === "weak"
        ? "✨ No weak spots in this selection!"
        : learnState.categoryFilter === "priority"
        ? "⚠️ No ⚡ Priority addresses in this office. Tap All or another category."
        : "⚠️ No addresses available in this filter.";
    return showToast(msg, "info");
  }

  closeLearnOfficePanels();
  learnState.fcActive = true;

  document.getElementById("view-learn")?.classList.add("is-fc-active");
  document.getElementById("fc-active-view")?.classList.remove("hidden");
  window.updateAppBarHeader?.("learn");

  const area = document.getElementById("learn-display-area");
  if (area) area.scrollTop = 0;

  if (typeof window.pushPwaNavStep === "function") {
    window.pushPwaNavStep("learn-fc", "learn");
  }

  syncFlashcardHudUI();
  dmFeedback("tap");
  if (typeof dmSyncMusicForView === "function") {
    dmSyncMusicForView("learn", true);
  }

  if (
    !learnState.fcCurrentRecord ||
    !document.getElementById("learn-active-flashcard")
  ) {
    loadNextFlashcard("none");
  } else {
    updateFlashcardActionBars();
    requestAnimationFrame(syncFlashcardBodyScrollability);
  }
}

function exitFlashcardSession(silent = false) {
  if (!learnState.fcActive) return;

  learnState.fcActive = false;
  if ("speechSynthesis" in window) window.speechSynthesis.cancel();
  clearLearnFeedbackFx();

  document.getElementById("view-learn")?.classList.remove("is-fc-active");
  document.getElementById("fc-active-view")?.classList.add("hidden");
  window.updateAppBarHeader?.("learn");

  const area = document.getElementById("learn-display-area");
  if (area) area.scrollTop = 0;
  if (typeof learnHeroController !== "undefined") {
    learnHeroController.setCollapsed(false, true);
  }

  renderLearnOverview(false);
  syncFlashcardSetupCTA();
  if (learnState.pendingSyncChanges > 0 && navigator.onLine && currentUserId) {
    scheduleLearnCloudSync(400);
  }
  if (!silent) dmFeedback("tap");
}

// --- TAB SWITCHING & LIFECYCLE HOOKS ---
function switchLearnTab(tab) {
  if (learnState.quiz.active && tab !== "quiz") {
    if (typeof confirmExitQuiz === "function") {
      confirmExitQuiz(() => switchLearnTab(tab));
      return;
    }
  }
  if (learnState.fcActive && tab !== "learn") {
    exitFlashcardSession(true);
  }

  const nextTab = ["learn", "quiz", "mastery"].includes(tab) ? tab : "learn";
  const tabChanged = learnState.activeTab !== nextTab;
  learnState.activeTab = nextTab;

  const tabsEl = document.getElementById("learn-segmented-tabs");
  const tabIndex =
    learnState.activeTab === "learn"
      ? 0
      : learnState.activeTab === "quiz"
      ? 1
      : 2;
  if (tabsEl) {
    tabsEl.classList.toggle("is-tab-1", tabIndex === 1);
    tabsEl.classList.toggle("is-tab-2", tabIndex === 2);
  }

  document
    .getElementById("tab-learn-cards")
    ?.classList.toggle("active", learnState.activeTab === "learn");
  document
    .getElementById("tab-learn-quiz")
    ?.classList.toggle("active", learnState.activeTab === "quiz");
  document
    .getElementById("tab-learn-mastery")
    ?.classList.toggle("active", learnState.activeTab === "mastery");

  document
    .getElementById("learn-panel-cards")
    ?.classList.toggle("hidden", learnState.activeTab !== "learn");
  document
    .getElementById("learn-panel-quiz")
    ?.classList.toggle("hidden", learnState.activeTab !== "quiz");
  document
    .getElementById("learn-panel-mastery")
    ?.classList.toggle("hidden", learnState.activeTab !== "mastery");

  closeLearnOfficePanels();

  if (tabChanged) {
    const area = document.getElementById("learn-display-area");
    if (area) area.scrollTop = 0;
    if (typeof learnHeroController !== "undefined") {
      learnHeroController.setCollapsed(false, true);
    }
  }

  if (learnState.activeTab === "learn") {
    renderLearnOverview(tabChanged || learnAnimState.lastRingPct === 0);
    renderLearnFilterChips();
    syncLearnSubModeUI();
    if (learnState.learnSubMode === "tricks") {
      renderLearnTricksPanel();
    } else if (learnState.fcActive && !learnState.fcCurrentRecord) {
      loadNextFlashcard();
    }
  } else if (learnState.activeTab === "quiz") {
    renderLearnFilterChips();
    if (typeof renderQuizSetupView === "function") {
      renderQuizSetupView();
    }
  } else if (learnState.activeTab === "mastery") {
    if (typeof renderMasteryTab === "function") {
      renderMasteryTab();
    }
  }
}

function startQuizQuestionTimer() {
  const q = learnState.quiz;
  if (q.timerInterval) {
    clearInterval(q.timerInterval);
    q.timerInterval = null;
  }
  const timerPill = document.getElementById("quiz-timer-pill");
  if (!q.timerEnabled) {
    timerPill?.classList.add("hidden");
    return;
  }
  if (timerPill) {
    timerPill.classList.remove("hidden");
    timerPill.classList.toggle("is-urgent", q.timeLeft <= 3);
    timerPill.textContent = `⏱ ${Math.max(0, q.timeLeft)}s`;
  }
  if (!q.active || q.answered || q.paused || q.timeLeft <= 0) return;

  q.timerInterval = setInterval(() => {
    if (!q.active || q.answered || q.paused) {
      clearInterval(q.timerInterval);
      q.timerInterval = null;
      return;
    }
    q.timeLeft--;
    if (timerPill) {
      timerPill.textContent = `⏱ ${Math.max(0, q.timeLeft)}s`;
      timerPill.classList.toggle("is-urgent", q.timeLeft <= 3);
    }
    if (q.timeLeft > 0 && q.timeLeft <= 3) {
      dmFeedback("tick");
    }
    if (q.timeLeft <= 0) {
      handleQuizTimeout();
    }
  }, 1000);
}

function resumeLearnView() {
  const q = learnState.quiz;
  if (!q.active) {
    if (learnState.fcActive) {
      syncFlashcardHudUI();
      return;
    }
    if (
      learnState.activeTab === "learn" &&
      learnState.learnSubMode === "flashcards"
    ) {
      renderLearnOverview(true);
    } else if (
      learnState.activeTab === "mastery" &&
      typeof renderMasteryTab === "function"
    ) {
      renderMasteryTab(true);
    }
    return;
  }
  if (!q.paused) return;

  q.paused = false;
  if (!q.answered) {
    q.questionStartMs = performance.now();
    if (q.timerEnabled) {
      if (q.timeLeft <= 0) handleQuizTimeout();
      else startQuizQuestionTimer();
    }
  } else if (q.pausedAutoNext) {
    q.pausedAutoNext = false;
    q.autoNextTimer = setTimeout(() => {
      advanceQuizQuestion();
    }, 1000);
  }
}

function renderLearnView() {
  pruneDeletedLearnCards();
  renderLearnFilterChips();

  if (learnState.quiz.active) {
    renderLearnOverview(false);
    resumeLearnView();
  } else if (learnState.fcActive) {
    renderLearnOverview(false);
    syncFlashcardHudUI();
    const cur = learnState.fcCurrentRecord;
    const stillValid =
      cur &&
      cachedPostOffices.some(
        (r) => String(r.id) === String(cur.id) && !isUnverifiedRecord(r)
      );
    if (!stillValid) loadNextFlashcard("none");
  } else {
    switchLearnTab(learnState.activeTab);
    if (
      learnState.activeTab === "learn" &&
      learnState.learnSubMode === "flashcards"
    ) {
      renderLearnOverview(true);
    }
  }

  if (
    navigator.onLine &&
    currentUserId &&
    learnState.cloudLoadedForUser !== currentUserId
  ) {
    syncLearningProgressInBackground();
  }
}

function pauseOrLeaveLearnView(forceAbort = false) {
  if ("speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }
  clearLearnFeedbackFx();
  cancelLearnProgressAnimations("all");
  if (forceAbort && learnState.fcActive) {
    exitFlashcardSession(true);
  }
  const q = learnState.quiz;

  if (q.timerInterval) {
    clearInterval(q.timerInterval);
    q.timerInterval = null;
  }

  const hadAutoNext = Boolean(q.autoNextTimer);
  if (q.autoNextTimer) {
    clearTimeout(q.autoNextTimer);
    q.autoNextTimer = null;
  }

  if (
    !q.active &&
    learnState.pendingSyncChanges > 0 &&
    navigator.onLine &&
    currentUserId
  ) {
    pushLearningProgressToCloud();
  }

  if (!q.active) return;

  if (forceAbort) {
    const hadAnswers = q.index > 0 || q.answered;
    q.active = false;
    q.paused = false;
    q.pausedAutoNext = false;
    q.elapsedBeforePauseMs = 0;
    q.customPool = null;
    if (hadAnswers) scheduleLearnCloudSync(400);
    document.getElementById("view-learn")?.classList.remove("is-quiz-active");
    window.updateAppBarHeader?.("learn");
    document.getElementById("learn-top-controls")?.classList.remove("hidden");
    document.getElementById("quiz-active-view")?.classList.add("hidden");
    document.getElementById("quiz-summary-view")?.classList.add("hidden");
    document.getElementById("quiz-setup-view")?.classList.remove("hidden");
    return;
  }

  // Pause in-place so returning to Learn resumes the exact question & timer
  if (!q.paused) {
    q.paused = true;
    if (!q.answered && q.questionStartMs > 0) {
      q.elapsedBeforePauseMs += Math.max(
        0,
        performance.now() - q.questionStartMs
      );
    }
    if (q.answered && hadAutoNext) {
      q.pausedAutoNext = true;
    }
  }
}

document.addEventListener("visibilitychange", () => {
  if (
    document.visibilityState === "hidden" &&
    learnState.pendingSyncChanges > 0 &&
    navigator.onLine &&
    currentUserId
  ) {
    pushLearningProgressToCloud();
  }
  const learnActive = Boolean(
    document.getElementById("view-learn")?.classList.contains("active")
  );
  if (!learnActive || !learnState.quiz.active) return;
  if (document.visibilityState === "hidden") {
    pauseOrLeaveLearnView(false);
  } else {
    resumeLearnView();
  }
});

function handleLearnBackNavigation() {
  const viewEl = document.getElementById("view-learn");
  if (!viewEl || !viewEl.classList.contains("active")) return false;

  if (learnState.officePickerOpenScope) {
    closeLearnOfficePanels();
    return true;
  }

  if (learnState.quiz.active) {
    if (typeof confirmExitQuiz === "function") {
      confirmExitQuiz();
    } else {
      pauseOrLeaveLearnView();
    }
    return true;
  }

  if (learnState.fcActive) {
    exitFlashcardSession();
    return true;
  }

  if (
    learnState.activeTab === "learn" &&
    learnState.learnSubMode === "tricks"
  ) {
    switchLearnSubMode("flashcards");
    return true;
  }

  if (learnState.activeTab !== "learn") {
    switchLearnTab("learn");
    return true;
  }

  return false;
}

function onLearnDatabaseUpdated() {
  pruneDeletedLearnCards();
  updateSidebarLearnBadge();
  const isLearnActive = Boolean(
    document.getElementById("view-learn")?.classList.contains("active")
  );
  if (!isLearnActive) {
    window.markViewDirty?.("learn");
    return;
  }

  renderLearnOverview();
  renderLearnFilterChips();

  if (learnState.activeTab === "learn") {
    if (learnState.learnSubMode === "tricks") {
      renderLearnTricksPanel();
    } else if (learnState.fcActive) {
      const cur = learnState.fcCurrentRecord;
      const stillValid =
        cur &&
        cachedPostOffices.some(
          (r) => String(r.id) === String(cur.id) && !isUnverifiedRecord(r)
        );
      if (!stillValid) {
        loadNextFlashcard();
      }
    }
  } else if (
    learnState.activeTab === "mastery" &&
    typeof renderMasteryTab === "function"
  ) {
    renderMasteryTab();
  }
}

function resetLearnMemoryState() {
  pauseOrLeaveLearnView(true);
  clearTimeout(learnState.syncTimer);
  learnState.syncTimer = null;
  learnState.pendingSyncChanges = 0;
  learnState.progress = null;
  learnState.loadedForUserId = null;
  learnState.cloudLoadedForUser = null;
  learnState.officeScope = "all";
  learnState.categoryFilter = LEARN_DEFAULT_CATEGORY;
  learnState.officePickerOpenScope = null;
  learnState.officePickerSort = "az";
  learnState.activeTab = "learn";
  learnState.learnSubMode = "flashcards";
  learnState.tricksRecallTest = false;
  learnState.tricksFocusStoryIdx = -1;
  learnState.fcHintStage = 0;
  learnState.leaderboardSort = "mastered";
  cancelLearnProgressAnimations("all");
  learnAnimState.lastRingPct = 0;
  resetLearnFlashcardDeck();
  learnLeaderboardMemCache = { ts: 0, rows: null };
  const badge = document.getElementById("sidebar-learn-badge");
  if (badge) badge.classList.add("hidden");
}

// =========================================================
// Part 2: Smart Distractors & 3-Mode Quiz Engine
// =========================================================

// Verified Mirzapur & Sonbhadra Delivery Office Coordinates (merged from Division CSV + centroid fixes)
const LEARN_SO_COORDS = [
  // Mirzapur District
  { office: "Mirzapur HO", pin: "231001", lat: 25.1601, lon: 82.5912 },
  { office: "Lalganj SO", pin: "231211", lat: 25.012, lon: 82.362 },
  { office: "Ahraura SO", pin: "231301", lat: 25.0165, lon: 83.016 },
  { office: "Adalhat SO", pin: "231302", lat: 25.1318, lon: 83.0351 },
  { office: "Bijaipur SO", pin: "231303", lat: 25.1327, lon: 82.4156 },
  { office: "Chunar SO", pin: "231304", lat: 25.085, lon: 82.7826 },
  { office: "Narainpur SO", pin: "231305", lat: 25.161, lon: 82.976 },
  { office: "Sikhar SO", pin: "231306", lat: 25.0742, lon: 82.4857 },
  { office: "Vindhyachal SO", pin: "231307", lat: 25.1629, lon: 82.4998 },
  { office: "Kubari Patehara SO", pin: "231309", lat: 25.0454, lon: 82.3401 },
  {
    office: "Chunar Cement Factory SO",
    pin: "231311",
    lat: 24.9555,
    lon: 82.8839,
  },
  { office: "Chilh SO", pin: "231312", lat: 25.2056, lon: 82.527 },
  { office: "Jigna RS SO", pin: "231313", lat: 25.1656, lon: 82.3202 },
  { office: "Jamua SO", pin: "231314", lat: 25.205, lon: 82.778 },
  { office: "Kachhwa SO", pin: "231501", lat: 25.211, lon: 82.716 },
  // Sonbhadra District
  { office: "Chopan SO", pin: "231205", lat: 24.5521, lon: 82.9673 },
  { office: "Churk SO", pin: "231206", lat: 24.6412, lon: 83.0988 },
  { office: "Dalla SO", pin: "231207", lat: 24.4391, lon: 83.0946 },
  { office: "Dudhi SO", pin: "231208", lat: 24.2132, lon: 83.2374 },
  { office: "Gurma Markundi SO", pin: "231209", lat: 24.3612, lon: 83.1236 },
  { office: "Ghorawal SO", pin: "231210", lat: 24.7522, lon: 82.7832 },
  { office: "Amwar SO", pin: "231212", lat: 24.0675, lon: 83.2294 },
  { office: "Ram Garh SO", pin: "231213", lat: 24.6647, lon: 83.2412 },
  { office: "Rajpur SO", pin: "231215", lat: 24.716, lon: 82.922 },
  { office: "Robertsganj HO", pin: "231216", lat: 24.6878, lon: 83.0656 },
  { office: "Renukoot SO", pin: "231217", lat: 24.2143, lon: 83.0353 },
  { office: "Renusagar SO", pin: "231218", lat: 24.1059, lon: 82.5508 },
  { office: "Obra SO", pin: "231219", lat: 24.4456, lon: 82.9737 },
  { office: "Beena Project SO", pin: "231220", lat: 24.1564, lon: 82.7952 },
  { office: "Turra SO", pin: "231221", lat: 24.2035, lon: 83.0205 },
  { office: "Shaktinagar SO", pin: "231222", lat: 24.0659, lon: 82.685 },
  { office: "Beej Pur SO", pin: "231223", lat: 24.0296, lon: 82.7906 },
  { office: "Kakari Project SO", pin: "231224", lat: 24.1057, lon: 82.4657 },
  { office: "Anpara TPS SO", pin: "231225", lat: 24.2692, lon: 82.9035 },
  { office: "Wyndhamganj SO", pin: "231226", lat: 24.201, lon: 83.394 },
  // Outside Mirzapur and Sonbhadra District
  { office: "Varanasi NSH", pin: "221002", lat: 25.336, lon: 82.9825 },
  { office: "Prayagraj NSH", pin: "211003", lat: 25.4449, lon: 81.8263 },
];

function learnHaversineKm(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function learnShuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function findOfficeCoord(officeName, pin) {
  const norm = String(officeName || "")
    .trim()
    .toLowerCase();
  const phon = postalPhoneticKey(officeName || "");
  const pinStr = String(pin || "").trim();

  return (
    LEARN_SO_COORDS.find((c) => c.office.toLowerCase() === norm) ||
    LEARN_SO_COORDS.find((c) => phon && postalPhoneticKey(c.office) === phon) ||
    LEARN_SO_COORDS.find((c) => pinStr && c.pin === pinStr) ||
    null
  );
}

function getAllUniqueOffices() {
  const map = new Map();
  const rows = Array.isArray(cachedPostOffices) ? cachedPostOffices : [];
  for (let i = 0; i < rows.length; i++) {
    const off = String(rows[i].Office || "").trim();
    if (!off) continue;
    const key = off.toLowerCase();
    if (!map.has(key)) {
      map.set(key, { office: off, pin: String(rows[i].Pin || "").trim() });
    }
  }
  return Array.from(map.values());
}

// Picks 3 hard distractors: 2 geographically nearest SOs + 1 PIN/phonetically similar SO
function getSmartDistractorOffices(correctOffice, correctPin, count = 3) {
  const targetKey = String(correctOffice || "")
    .trim()
    .toLowerCase();
  const targetPinNum = parseInt(String(correctPin || ""), 10);
  const targetPhon = postalPhoneticKey(correctOffice || "");
  const targetCoord = findOfficeCoord(correctOffice, correctPin);

  const others = getAllUniqueOffices().filter(
    (o) => o.office.toLowerCase() !== targetKey
  );
  if (others.length <= count) return learnShuffle(others);

  const chosen = [];
  const chosenKeys = new Set();

  // 1. Geographic neighbors (closest 5 offices by Haversine distance)
  if (targetCoord) {
    const withDist = others
      .map((o) => {
        const c = findOfficeCoord(o.office, o.pin);
        const dist = c
          ? learnHaversineKm(targetCoord.lat, targetCoord.lon, c.lat, c.lon)
          : 9999;
        return { ...o, dist };
      })
      .filter((o) => o.dist < 9000)
      .sort((a, b) => a.dist - b.dist);

    const nearPool = learnShuffle(
      withDist.slice(0, Math.min(5, withDist.length))
    );
    const geoTarget = Math.max(1, count - 1);
    for (let i = 0; i < nearPool.length && chosen.length < geoTarget; i++) {
      const k = nearPool[i].office.toLowerCase();
      if (!chosenKeys.has(k)) {
        chosenKeys.add(k);
        chosen.push({ office: nearPool[i].office, pin: nearPool[i].pin });
      }
    }
  }

  // 2. PIN-proximity & phonetic similarity fallback / wild-card distractor
  const remaining = others
    .filter((o) => !chosenKeys.has(o.office.toLowerCase()))
    .map((o) => {
      const oPinNum = parseInt(o.pin, 10);
      const pinDiff =
        !isNaN(targetPinNum) && !isNaN(oPinNum)
          ? Math.abs(targetPinNum - oPinNum)
          : 500;
      const oPhon = postalPhoneticKey(o.office);
      const sameStart =
        targetPhon && oPhon && oPhon[0] === targetPhon[0] ? -40 : 0;
      const samePinPrefix =
        correctPin &&
        o.pin &&
        o.pin.slice(0, 4) === String(correctPin).slice(0, 4)
          ? -60
          : 0;
      return {
        ...o,
        score: pinDiff + sameStart + samePinPrefix + Math.random() * 25,
      };
    })
    .sort((a, b) => a.score - b.score);

  for (let i = 0; i < remaining.length && chosen.length < count; i++) {
    chosenKeys.add(remaining[i].office.toLowerCase());
    chosen.push({ office: remaining[i].office, pin: remaining[i].pin });
  }

  return chosen;
}

// --- QUIZ SETUP UI CONTROLS ---
function renderQuizSetupView() {
  const q = learnState.quiz;
  if (q.active) return;

  document.getElementById("view-learn")?.classList.remove("is-quiz-active");
  window.updateAppBarHeader?.("learn");
  document.getElementById("learn-top-controls")?.classList.remove("hidden");
  document.getElementById("quiz-setup-view")?.classList.remove("hidden");
  document.getElementById("quiz-active-view")?.classList.add("hidden");
  document.getElementById("quiz-summary-view")?.classList.add("hidden");

  document.querySelectorAll("[data-quiz-mode]").forEach((btn) => {
    btn.classList.toggle(
      "active",
      btn.getAttribute("data-quiz-mode") === q.mode
    );
  });

  document.querySelectorAll("[data-quiz-count]").forEach((btn) => {
    btn.classList.toggle(
      "active",
      Number(btn.getAttribute("data-quiz-count")) === q.count
    );
  });

  // Hard Mode (Hide PINs) only applies to Standard Sort MCQ
  document
    .getElementById("quiz-opt-hide-pin-row")
    ?.classList.toggle("hidden", q.mode !== "standard");
  document
    .getElementById("quiz-opt-pin-autosubmit-row")
    ?.classList.toggle("hidden", q.mode !== "pin");
  syncSmartMixTogglesUI();
  syncRealLetterTogglesUI();
}

function selectQuizMode(mode) {
  if (!["standard", "pin", "intruder"].includes(mode)) return;
  learnState.quiz.mode = mode;
  if (navigator.vibrate) navigator.vibrate(15);
  renderQuizSetupView();
}

function selectQuizCount(count) {
  learnState.quiz.count = [10, 15, 25].includes(Number(count))
    ? Number(count)
    : 15;
  if (navigator.vibrate) navigator.vibrate(15);
  renderQuizSetupView();
}

function showQuizSetup() {
  stopQuizTimers();
  learnState.quiz.active = false;
  learnState.quiz.customPool = null;
  renderQuizSetupView();
  renderLearnFilterChips();
}

// --- PRIORITY-WEIGHTED SESSION QUEUE BUILDER (60% Due/Weak, 30% Unseen, 10% Mastered) ---
function selectWeightedQuizRecords(pool, targetCount) {
  if (pool.length <= targetCount) return learnShuffle(pool);

  const prog = getLearnProgress();
  const now = Date.now();

  const dueOrWeak = [];
  const unseen = [];
  const refresher = [];

  for (let i = 0; i < pool.length; i++) {
    const r = pool[i];
    const c = prog.cards[String(r.id)];
    if (!c) {
      unseen.push(r);
    } else if (isWeakLearnCard(c) || c.dueAt <= now) {
      dueOrWeak.push(r);
    } else {
      refresher.push(r);
    }
  }

  const pick = [];
  const usedIds = new Set();
  const takeFrom = (arr, limit) => {
    const shuffled = learnShuffle(arr);
    for (
      let i = 0;
      i < shuffled.length && pick.length < targetCount && limit > 0;
      i++
    ) {
      const idStr = String(shuffled[i].id);
      if (usedIds.has(idStr)) continue;
      usedIds.add(idStr);
      pick.push(shuffled[i]);
      limit--;
    }
  };

  takeFrom(dueOrWeak, Math.ceil(targetCount * 0.6));
  takeFrom(unseen, Math.ceil(targetCount * 0.3));
  takeFrom(refresher, Math.max(1, Math.floor(targetCount * 0.1)));

  // Fill any remaining slots if one bucket had fewer items
  if (pick.length < targetCount) {
    takeFrom(
      [...dueOrWeak, ...unseen, ...refresher],
      targetCount - pick.length
    );
  }

  return learnShuffle(pick);
}

// --- QUESTION GENERATORS FOR ALL 3 MODES (WITH SMART MIX) ---
function buildSmartMixQuizPool(basePool, count, options = {}) {
  const useSmartMix =
    isSingleOfficeLearnScope() &&
    learnState.smartMix &&
    !learnState.quiz.customPool &&
    basePool.length > 0;

  if (!useSmartMix) {
    return selectWeightedQuizRecords(basePool, count).map((rec) => ({
      record: rec,
      isTrap: false,
    }));
  }

  const targetOffice = learnState.officeScope;
  const trapPool = getNeighborTrapRecords(
    targetOffice,
    learnState.categoryFilter,
    options
  );

  if (trapPool.length === 0) {
    return selectWeightedQuizRecords(basePool, count).map((rec) => ({
      record: rec,
      isTrap: false,
    }));
  }

  // Keep ~75% target office + ~25% neighbor traps, scaling cleanly for small filtered decks
  const primaryCap = Math.min(
    basePool.length,
    Math.max(1, Math.round(count * 0.75))
  );
  const primarySelected = selectWeightedQuizRecords(basePool, primaryCap);

  const proportionalTraps = Math.max(1, Math.round(primarySelected.length / 3));
  const remainingSlots = Math.max(1, count - primarySelected.length);
  const trapTarget = Math.min(
    trapPool.length,
    proportionalTraps,
    remainingSlots
  );
  const trapSelected = selectWeightedQuizRecords(trapPool, trapTarget);

  const combined = [
    ...primarySelected.map((record) => ({ record, isTrap: false })),
    ...trapSelected.map((record) => ({ record, isTrap: true })),
  ];

  // Spread traps so the user never gets 3 traps back-to-back
  const shuffled = learnShuffle(combined);
  for (let i = 2; i < shuffled.length; i++) {
    if (
      shuffled[i].isTrap &&
      shuffled[i - 1].isTrap &&
      shuffled[i - 2].isTrap
    ) {
      const swapIdx = shuffled.findIndex((x, idx) => idx > i && !x.isTrap);
      if (swapIdx !== -1) {
        [shuffled[i], shuffled[swapIdx]] = [shuffled[swapIdx], shuffled[i]];
      }
    }
  }
  return shuffled;
}

function buildStandardQuestions(basePool, count) {
  const chosenEntries = buildSmartMixQuizPool(basePool, count);
  const activeOffice = isSingleOfficeLearnScope()
    ? learnState.officeScope
    : null;
  const activeOfficeLower = activeOffice ? activeOffice.toLowerCase() : "";
  const activeOfficePin = activeOffice
    ? String(getLearnOfficeRecords(activeOffice)[0]?.Pin || "").trim()
    : "";

  return chosenEntries.map(({ record: rec, isTrap }) => {
    let distractors = getSmartDistractorOffices(rec.Office, rec.Pin, 3);

    // Anti-Tell Rule: on trap questions, always include the target office as a distractor
    if (
      isTrap &&
      activeOffice &&
      String(rec.Office || "")
        .trim()
        .toLowerCase() !== activeOfficeLower
    ) {
      const hasTarget = distractors.some(
        (d) => d.office.toLowerCase() === activeOfficeLower
      );
      if (!hasTarget) {
        distractors = [
          { office: activeOffice, pin: activeOfficePin },
          ...distractors.slice(0, 2),
        ];
      }
    }

    const options = learnShuffle([
      {
        office: rec.Office,
        pin: String(rec.Pin || "").trim(),
        isCorrect: true,
      },
      ...distractors.map((d) => ({
        office: d.office,
        pin: d.pin,
        isCorrect: false,
      })),
    ]);
    return {
      type: "standard",
      record: rec,
      options,
      isTrap,
      letter: learnState.realLetterMode
        ? generateRealLetterForRecord(rec)
        : null,
    };
  });
}

function buildPinSniperQuestions(basePool, count) {
  const validPinPool = basePool.filter((r) =>
    /^\d{6}$/.test(String(r.Pin || "").trim())
  );
  if (validPinPool.length === 0) return [];

  const chosenEntries = buildSmartMixQuizPool(validPinPool, count, {
    distinctPin: true,
  });

  return chosenEntries.map(({ record: rec, isTrap }) => {
    const pinStr = String(rec.Pin).trim();
    return {
      type: "pin",
      record: rec,
      pinPrefix: pinStr.slice(0, 3),
      pinSuffix: pinStr.slice(3),
      fullPin: pinStr,
      isTrap,
      letter: learnState.realLetterMode
        ? generateRealLetterForRecord(rec, { forPinSniper: true })
        : null,
    };
  });
}

function buildIntruderQuestions(basePool, count) {
  const allRows = getLearnEligibleRecords();

  // Group ALL records by office for accurate membership & intruder verification
  const byOfficeAll = new Map();
  for (let i = 0; i < allRows.length; i++) {
    const r = allRows[i];
    const off = String(r.Office || "").trim();
    if (!off) continue;
    const key = off.toLowerCase();
    if (!byOfficeAll.has(key)) {
      byOfficeAll.set(key, {
        office: off,
        pin: String(r.Pin || "").trim(),
        rows: [],
      });
    }
    byOfficeAll.get(key).rows.push(r);
  }

  // Group scoped records to find eligible offices (>= 3 addresses)
  const scopedOffices = new Map();
  for (let i = 0; i < basePool.length; i++) {
    const off = String(basePool[i].Office || "").trim();
    if (!off) continue;
    const key = off.toLowerCase();
    if (!scopedOffices.has(key)) scopedOffices.set(key, []);
    scopedOffices.get(key).push(basePool[i]);
  }

  let eligibleGroups = Array.from(scopedOffices.entries())
    .map(([key, rows]) => {
      const fullGroup = byOfficeAll.get(key);
      return {
        office: fullGroup ? fullGroup.office : rows[0].Office,
        pin: fullGroup ? fullGroup.pin : String(rows[0].Pin || "").trim(),
        rows: rows.length >= 3 ? rows : fullGroup ? fullGroup.rows : rows,
      };
    })
    .filter((g) => g.rows.length >= 3);

  if (eligibleGroups.length === 0) {
    eligibleGroups = Array.from(byOfficeAll.values()).filter(
      (g) => g.rows.length >= 3
    );
  }

  if (eligibleGroups.length === 0 || byOfficeAll.size < 2) return [];

  // In single-office Smart Mix, ~25% of Spot Intruder rounds flip to a Neighbor SO
  // with 1 target-office address as the intruder so staff can't just scan for unfamiliar names
  const useFlippedRounds =
    isSingleOfficeLearnScope() &&
    learnState.smartMix &&
    !learnState.quiz.customPool &&
    eligibleGroups.length === 1;

  const primaryGroup = eligibleGroups[0];
  let neighborFlipGroups = [];
  if (useFlippedRounds) {
    neighborFlipGroups = getSmartDistractorOffices(
      primaryGroup.office,
      primaryGroup.pin,
      5
    )
      .map((n) => byOfficeAll.get(n.office.toLowerCase()))
      .filter((g) => g && g.rows.length >= 3);
  }

  const questions = [];
  const shuffledGroups = learnShuffle(eligibleGroups);

  for (let i = 0; i < count; i++) {
    const isFlippedRound =
      useFlippedRounds && neighborFlipGroups.length > 0 && i % 4 === 3;

    const group = isFlippedRound
      ? neighborFlipGroups[
          Math.floor(Math.random() * neighborFlipGroups.length)
        ]
      : shuffledGroups[i % shuffledGroups.length];

    const memberSet = new Set(
      (byOfficeAll.get(group.office.toLowerCase())?.rows || group.rows).map(
        (r) =>
          String(r.Address || "")
            .trim()
            .toLowerCase()
      )
    );

    const threeMembers = selectWeightedQuizRecords(group.rows, 3);
    if (threeMembers.length < 3) continue;

    let intruderCandidates = [];
    if (isFlippedRound) {
      intruderCandidates = primaryGroup.rows.filter(
        (r) =>
          !memberSet.has(
            String(r.Address || "")
              .trim()
              .toLowerCase()
          )
      );
    } else {
      const neighbors = getSmartDistractorOffices(group.office, group.pin, 5);
      for (let n = 0; n < neighbors.length; n++) {
        const nGroup = byOfficeAll.get(neighbors[n].office.toLowerCase());
        if (!nGroup) continue;
        const clean = nGroup.rows.filter(
          (r) =>
            !memberSet.has(
              String(r.Address || "")
                .trim()
                .toLowerCase()
            )
        );
        intruderCandidates = intruderCandidates.concat(clean);
        if (intruderCandidates.length >= 12) break;
      }
    }

    if (intruderCandidates.length === 0) {
      intruderCandidates = allRows.filter(
        (r) =>
          String(r.Office || "")
            .trim()
            .toLowerCase() !== group.office.toLowerCase() &&
          !memberSet.has(
            String(r.Address || "")
              .trim()
              .toLowerCase()
          )
      );
    }
    if (intruderCandidates.length === 0) continue;

    const intruder =
      intruderCandidates[Math.floor(Math.random() * intruderCandidates.length)];

    const options = learnShuffle([
      ...threeMembers.map((r) => ({ record: r, isIntruder: false })),
      { record: intruder, isIntruder: true },
    ]);

    questions.push({
      type: "intruder",
      targetOffice: group.office,
      targetPin: group.pin,
      record: intruder,
      options,
      isTrap: isFlippedRound,
    });
  }

  return questions;
}

// --- START, RENDER & MANAGE ACTIVE QUIZ ---
function stopQuizTimers() {
  clearLearnFeedbackFx();
  if (learnState.quiz.timerInterval) {
    clearInterval(learnState.quiz.timerInterval);
    learnState.quiz.timerInterval = null;
  }
  if (learnState.quiz.autoNextTimer) {
    clearTimeout(learnState.quiz.autoNextTimer);
    learnState.quiz.autoNextTimer = null;
  }
}

function startLearnQuiz(customOptions = null) {
  const q = learnState.quiz;
  stopQuizTimers();

  if (typeof getQuotaSnapshot === "function") {
    const qSnap = getQuotaSnapshot();
    if (
      qSnap.mode === "hard_limit" &&
      !qSnap.isExempt &&
      (qSnap.offlineLocked || qSnap.buckets.learn.exhausted)
    ) {
      const reason = qSnap.offlineLocked
        ? "OFFLINE_VERIFY_REQUIRED"
        : "QUOTA_EXCEEDED";
      if (typeof window.onQuotaBlocked === "function") {
        window.onQuotaBlocked({
          reason,
          bucket: "learn",
          label: "Learn & Quiz",
          used: qSnap.buckets.learn.used,
          limit: qSnap.buckets.learn.limit,
          message: qSnap.offlineLocked ? qSnap.offlineReason : "",
          refillText: qSnap.refillText,
          snapshot: qSnap,
        });
      } else {
        showToast(
          qSnap.offlineLocked
            ? `📴 ${qSnap.offlineReason}`
            : `⏳ Daily Learn & Quiz limit reached. Refills in ${qSnap.refillText}.`,
          "warning"
        );
      }
      return;
    }
  }

  if (customOptions?.mode) q.mode = customOptions.mode;
  if (customOptions?.count) q.count = customOptions.count;
  q.customPool = Array.isArray(customOptions?.pool) ? customOptions.pool : null;

  q.timerEnabled = Boolean(document.getElementById("quiz-opt-timer")?.checked);
  q.hidePin = Boolean(document.getElementById("quiz-opt-hide-pin")?.checked);
  q.pinAutoSubmit =
    document.getElementById("quiz-opt-pin-autosubmit")?.checked !== false;
  q.autoNext = document.getElementById("quiz-opt-auto-next")?.checked !== false;

  const basePool = q.customPool || getFilteredLearnRecords();
  if (basePool.length === 0) {
    return showToast(
      !q.customPool && learnState.categoryFilter === "priority"
        ? "⚠️ No ⚡ Priority addresses in this office. Tap All or another category."
        : "⚠️ No addresses available in this scope."
    );
  }

  const allOfficesCount = getAllUniqueOffices().length;
  if ((q.mode === "standard" || q.mode === "intruder") && allOfficesCount < 2) {
    return showToast(
      "⚠️ Add at least 2 Delivery Offices to run this quiz mode."
    );
  }

  let questions = [];
  if (q.mode === "standard") {
    questions = buildStandardQuestions(basePool, q.count);
  } else if (q.mode === "pin") {
    questions = buildPinSniperQuestions(basePool, q.count);
    if (questions.length === 0) {
      return showToast("⚠️ No 6-digit PIN records found in this filter.");
    }
  } else if (q.mode === "intruder") {
    questions = buildIntruderQuestions(basePool, q.count);
    if (questions.length === 0) {
      return showToast(
        "⚠️ Need an office with at least 3 addresses for Spot Intruder."
      );
    }
  }

  if (questions.length === 0) {
    return showToast("⚠️ Could not build quiz questions for this selection.");
  }

  q.active = true;
  q.questions = questions;
  q.index = 0;
  q.score = 0;
  q.streak = 0;
  q.bestStreak = 0;
  q.xpEarned = 0;
  q.totalMs = 0;
  q.missedRecords = [];
  q.answered = false;

  // Hide hero & top segmented tabs during active drill for distraction-free focus
  document.getElementById("view-learn")?.classList.add("is-quiz-active");
  window.updateAppBarHeader?.("learn");
  document.getElementById("learn-top-controls")?.classList.add("hidden");
  document.getElementById("quiz-setup-view")?.classList.add("hidden");
  document.getElementById("quiz-summary-view")?.classList.add("hidden");
  document.getElementById("quiz-active-view")?.classList.remove("hidden");

  // Push a history step so Android Back button prompts Exit Quiz cleanly
  if (typeof window.pushPwaNavStep === "function") {
    window.pushPwaNavStep("learn-quiz", "learn");
  }

  const modeLabels = {
    standard: "📮 Standard Sort",
    pin: "🎯 PIN Sniper",
    intruder: "🕵️ Spot Intruder",
  };
  const modePill = document.getElementById("quiz-mode-pill");
  if (modePill) {
    const baseModeLabel = modeLabels[q.mode] || "Quiz";
    modePill.textContent =
      learnState.realLetterMode && q.mode !== "intruder"
        ? `✉️ ${baseModeLabel}`
        : baseModeLabel;
  }

  syncQuizMuteBtnUI();
  dmFeedback("jingle_start");
  if (typeof dmSyncMusicForView === "function") {
    dmSyncMusicForView("learn", true);
  }
  renderQuizQuestion();
}

function syncQuizMuteBtnUI() {
  if (typeof getSensoryPrefs !== "function") return;
  const prefs = getSensoryPrefs();
  const isMuted =
    (typeof dmIsSessionMuted === "function" && dmIsSessionMuted()) ||
    (prefs.sfx === "off" && prefs.music === "off");
  ["quiz-mute-btn", "fc-mute-btn"].forEach((id) => {
    const btn = document.getElementById(id);
    if (!btn) return;
    btn.textContent = isMuted ? "🔇" : "🔊";
    btn.setAttribute("aria-pressed", isMuted ? "true" : "false");
    btn.title = isMuted ? "Unmute audio" : "Mute audio";
  });
}

function toggleQuizSoundMute() {
  if (typeof getSensoryPrefs !== "function") return;
  const prefs = getSensoryPrefs();
  if (prefs.sfx === "off" && prefs.music === "off") {
    dmHaptic("tap");
    return showToast("🔇 Sound & music are off in Settings.", "info");
  }
  const muted = dmToggleSessionMute();
  syncQuizMuteBtnUI();
  const label = learnState.fcActive ? "Flashcard" : "Quiz";
  showToast(muted ? `🔇 ${label} audio muted` : `🔊 ${label} audio on`, "info");
}

function renderQuizQuestion() {
  const q = learnState.quiz;
  stopQuizTimers();
  q.answered = false;
  q.paused = false;
  q.pausedAutoNext = false;
  q.elapsedBeforePauseMs = 0;
  q.questionStartMs = performance.now();

  const item = q.questions[q.index];
  if (!item) {
    finishLearnQuiz();
    return;
  }

  const total = q.questions.length;
  const pct = Math.round((q.index / total) * 100);

  const hudText = document.getElementById("quiz-hud-progress-text");
  const progFill = document.getElementById("quiz-progress-fill");
  const streakPill = document.getElementById("quiz-streak-pill");
  const nextWrap = document.getElementById("quiz-next-wrap");
  const nextBtn = document.getElementById("quiz-next-btn");
  const answerArea = document.getElementById("quiz-answer-area");

  if (hudText) hudText.textContent = `Question ${q.index + 1} of ${total}`;
  if (progFill) progFill.style.width = `${pct}%`;
  if (streakPill) streakPill.textContent = `🔥 ${q.streak}x Streak`;
  if (nextWrap) nextWrap.classList.add("hidden");
  if (nextBtn) {
    nextBtn.textContent =
      q.index + 1 >= total ? "View Results 🎉" : "Next Address →";
  }

  const letterStage = document.getElementById("quiz-letter-stage");
  const kickerEl = document.getElementById("quiz-parcel-kicker");
  const titleEl = document.getElementById("quiz-parcel-title");
  const subEl = document.getElementById("quiz-parcel-subtitle");

  const hasLetter = Boolean(item.letter);
  if (letterStage) {
    letterStage.classList.toggle("hidden", !hasLetter);
    letterStage.innerHTML = hasLetter
      ? renderRealLetterEnvelopeHTML(item.letter, false)
      : "";
  }
  if (titleEl) {
    titleEl.classList.toggle("hidden", hasLetter);
  }

  if (item.type === "standard") {
    if (kickerEl) {
      kickerEl.textContent = hasLetter
        ? "REAL LETTER • STANDARD SORT"
        : "POSTAL ADDRESS TAG";
    }
    if (titleEl) titleEl.textContent = item.record.Address;
    if (subEl) subEl.textContent = "Sort to which Delivery Office?";

    if (answerArea) {
      answerArea.innerHTML = item.options
        .map(
          (opt, idx) => `
            <button
              type="button"
              class="quiz-option-btn"
              data-opt-idx="${idx}"
              onclick="handleStandardAnswer(${idx})"
            >
              <span class="quiz-option-main">
                <span class="quiz-option-title">🏢 ${escapeHTML(
                  opt.office
                )}</span>
                ${
                  !q.hidePin && opt.pin
                    ? `<span class="quiz-option-sub">PIN: ${escapeHTML(
                        opt.pin
                      )}</span>`
                    : ""
                }
              </span>
              <span class="quiz-option-icon">›</span>
            </button>`
        )
        .join("");
    }
  } else if (item.type === "pin") {
    if (kickerEl) {
      kickerEl.textContent = hasLetter
        ? "REAL LETTER • PIN SNIPER"
        : "PIN SNIPER";
    }
    if (titleEl) titleEl.textContent = item.record.Address;
    if (subEl) {
      subEl.textContent = hasLetter
        ? "Verify the letter & enter the true last 3 PIN digits"
        : "Enter last 3 PIN digits";
    }

    if (answerArea) {
      answerArea.innerHTML = `
          <div class="quiz-pin-box">
            <div class="quiz-pin-input-row">
              <span class="quiz-pin-prefix">${escapeHTML(item.pinPrefix)}</span>
              <input
                type="tel"
                inputmode="numeric"
                pattern="[0-9]*"
                maxlength="3"
                id="learn-pin-input"
                class="quiz-pin-input"
                placeholder="___"
                autocomplete="off"
                oninput="handlePinSniperInput(this)"
              />
            </div>
            <button
              type="button"
              id="learn-pin-submit-btn"
              class="dm-btn dm-btn-primary dm-btn-full"
              onclick="submitPinSniperAnswer()"
            >
              Check PIN
            </button>
          </div>`;

      setTimeout(() => {
        const pinEl = document.getElementById("learn-pin-input");
        if (pinEl) pinEl.focus();
      }, 60);
    }
  } else if (item.type === "intruder") {
    if (kickerEl) kickerEl.textContent = "SPOT THE INTRUDER";
    if (titleEl) titleEl.textContent = `🏢 ${item.targetOffice}`;
    if (subEl) {
      subEl.textContent = `${
        item.targetPin ? `PIN ${item.targetPin} • ` : ""
      }Tap the 1 address that does NOT belong here`;
    }

    if (answerArea) {
      answerArea.innerHTML = item.options
        .map(
          (opt, idx) => `
            <button
              type="button"
              class="quiz-option-btn"
              data-opt-idx="${idx}"
              onclick="handleIntruderAnswer(${idx})"
            >
              <span class="quiz-option-main">
                <span class="quiz-option-title">${escapeHTML(
                  opt.record.Address
                )}</span>
              </span>
              <span class="quiz-option-icon">›</span>
            </button>`
        )
        .join("");
    }
  }

  // Start Rapid-Fire Timer if enabled
  q.timeLeft = 10;
  startQuizQuestionTimer();

  const scrollArea = document.getElementById("learn-display-area");
  if (scrollArea) scrollArea.scrollTop = 0;
}

function speakCurrentQuizPrompt() {
  const item = learnState.quiz.questions[learnState.quiz.index];
  if (!item) return;
  if (item.letter?.spokenText) {
    speakRawLearnText(item.letter.spokenText);
    return;
  }
  if (item.type === "intruder") {
    speakLearnText(item.targetOffice);
  } else {
    speakLearnText(item.record.Address);
  }
}

function handlePinSniperInput(inputEl) {
  if (!inputEl) return;
  inputEl.value = inputEl.value.replace(/\D/g, "").slice(0, 3);
  if (
    inputEl.value.length === 3 &&
    learnState.quiz.active &&
    !learnState.quiz.answered &&
    learnState.quiz.pinAutoSubmit
  ) {
    setTimeout(() => {
      if (
        learnState.quiz.active &&
        !learnState.quiz.answered &&
        inputEl.value.length === 3
      ) {
        submitPinSniperAnswer();
      }
    }, 60);
  }
}

function handleStandardAnswer(selectedIdx) {
  const q = learnState.quiz;
  if (!q.active || q.answered) return;

  const item = q.questions[q.index];
  const chosen = item.options[selectedIdx];
  const isCorrect = Boolean(chosen && chosen.isCorrect);

  let selectedBtn = null;
  document
    .querySelectorAll("#quiz-answer-area .quiz-option-btn")
    .forEach((btn, idx) => {
      btn.disabled = true;
      if (idx === selectedIdx) selectedBtn = btn;
      const opt = item.options[idx];
      const icon = btn.querySelector(".quiz-option-icon");
      if (opt.isCorrect) {
        btn.classList.add("is-correct");
        if (icon) icon.textContent = "✓";
      } else if (idx === selectedIdx && !isCorrect) {
        btn.classList.add("is-wrong");
        if (icon) icon.textContent = "✕";
      }
    });

  const note = isCorrect
    ? `✅ Correct! ${item.record.Address} → ${item.record.Office}${
        item.record.Pin ? ` (${item.record.Pin})` : ""
      }`
    : `❌ ${item.record.Address} routes to ${item.record.Office}${
        item.record.Pin ? ` (${item.record.Pin})` : ""
      }`;

  finishQuizAnswer(isCorrect, item.record, note, selectedBtn);
}

function submitPinSniperAnswer() {
  const q = learnState.quiz;
  if (!q.active || q.answered) return;

  const inputEl = document.getElementById("learn-pin-input");
  const submitBtn = document.getElementById("learn-pin-submit-btn");
  const typed = (inputEl?.value || "").replace(/\D/g, "");

  if (typed.length < 3) {
    showToast("✏️ Enter all 3 last digits of the PIN");
    inputEl?.focus();
    return;
  }

  const item = q.questions[q.index];
  const isCorrect = typed === item.pinSuffix;

  if (inputEl) {
    inputEl.disabled = true;
    inputEl.blur();
  }
  if (submitBtn) submitBtn.disabled = true;

  const note = isCorrect
    ? `✅ Bullseye! ${item.record.Office} PIN is ${item.fullPin}`
    : `❌ You entered ${item.pinPrefix}${typed}. Correct PIN is ${item.fullPin} (${item.record.Office})`;

  const pinBox =
    document.querySelector("#quiz-answer-area .quiz-pin-box") || inputEl;
  finishQuizAnswer(isCorrect, item.record, note, pinBox);
}

function handleIntruderAnswer(selectedIdx) {
  const q = learnState.quiz;
  if (!q.active || q.answered) return;

  const item = q.questions[q.index];
  const chosen = item.options[selectedIdx];
  const isCorrect = Boolean(chosen && chosen.isIntruder);

  let selectedBtn = null;
  document
    .querySelectorAll("#quiz-answer-area .quiz-option-btn")
    .forEach((btn, idx) => {
      btn.disabled = true;
      if (idx === selectedIdx) selectedBtn = btn;
      const opt = item.options[idx];
      const icon = btn.querySelector(".quiz-option-icon");
      if (opt.isIntruder) {
        btn.classList.add("is-correct");
        if (icon) icon.textContent = "✓";
      } else if (idx === selectedIdx && !isCorrect) {
        btn.classList.add("is-wrong");
        if (icon) icon.textContent = "✕";
      }
    });

  const intr = item.record;
  const note = isCorrect
    ? `✅ Spotted! "${intr.Address}" belongs to ${intr.Office}${
        intr.Pin ? ` (${intr.Pin})` : ""
      }`
    : `❌ "${chosen.record.Address}" belongs to ${item.targetOffice}. Intruder was "${intr.Address}" → ${intr.Office}`;

  // If user wrongly tapped a real member, flag it for review without double-counting question stats
  if (!isCorrect && chosen?.record) {
    const prog = getLearnProgress();
    const cid = String(chosen.record.id);
    const now = Date.now();
    const prev = prog.cards[cid] || {
      box: 0,
      dueAt: 0,
      hits: 0,
      misses: 0,
      avgMs: 0,
      lastSeen: 0,
    };
    prog.cards[cid] = {
      ...prev,
      box: 0,
      misses: prev.misses + 1,
      dueAt: now + LEARN_BOX_INTERVALS_MS[0],
      lastSeen: now,
    };
  }

  finishQuizAnswer(isCorrect, intr, note, selectedBtn);
}

function handleQuizTimeout() {
  const q = learnState.quiz;
  if (!q.active || q.answered) return;
  const item = q.questions[q.index];
  const parcelCard = document.querySelector(
    "#quiz-active-view .quiz-parcel-card"
  );

  if (item.type === "standard") {
    document
      .querySelectorAll("#quiz-answer-area .quiz-option-btn")
      .forEach((btn, idx) => {
        btn.disabled = true;
        if (item.options[idx].isCorrect) {
          btn.classList.add("is-correct");
          const icon = btn.querySelector(".quiz-option-icon");
          if (icon) icon.textContent = "✓";
        }
      });
    finishQuizAnswer(
      false,
      item.record,
      `⏱ Time's up! ${item.record.Address} → ${item.record.Office}`,
      parcelCard
    );
  } else if (item.type === "pin") {
    const inputEl = document.getElementById("learn-pin-input");
    const submitBtn = document.getElementById("learn-pin-submit-btn");
    if (inputEl) {
      inputEl.disabled = true;
      inputEl.blur();
    }
    if (submitBtn) submitBtn.disabled = true;
    finishQuizAnswer(
      false,
      item.record,
      `⏱ Time's up! Correct PIN for ${item.record.Office} is ${item.fullPin}`,
      document.querySelector("#quiz-answer-area .quiz-pin-box") || parcelCard
    );
  } else if (item.type === "intruder") {
    document
      .querySelectorAll("#quiz-answer-area .quiz-option-btn")
      .forEach((btn, idx) => {
        btn.disabled = true;
        if (item.options[idx].isIntruder) {
          btn.classList.add("is-correct");
          const icon = btn.querySelector(".quiz-option-icon");
          if (icon) icon.textContent = "✓";
        }
      });
    finishQuizAnswer(
      false,
      item.record,
      `⏱ Time's up! Intruder was "${item.record.Address}" → ${item.record.Office}`,
      parcelCard
    );
  }
}

function finishQuizAnswer(isCorrect, targetRecord, noteText, anchorEl = null) {
  const q = learnState.quiz;
  stopQuizTimers();
  q.answered = true;

  const elapsedMs = Math.max(
    200,
    Math.round(
      (q.elapsedBeforePauseMs || 0) + (performance.now() - q.questionStartMs)
    )
  );
  q.elapsedBeforePauseMs = 0;
  q.paused = false;
  q.pausedAutoNext = false;
  q.totalMs += elapsedMs;

  if (isCorrect) {
    q.score += 1;
    q.streak += 1;
    if (q.streak > q.bestStreak) q.bestStreak = q.streak;
    triggerLearnFeedbackFx("correct", anchorEl, { intense: q.streak >= 3 });
  } else {
    q.streak = 0;
    if (
      targetRecord &&
      !q.missedRecords.some((r) => String(r.id) === String(targetRecord.id))
    ) {
      q.missedRecords.push(targetRecord);
    }
    triggerLearnFeedbackFx("wrong", anchorEl);
  }

  const outcome = recordLearnCardOutcome(
    targetRecord?.id,
    isCorrect ? "good" : "again",
    elapsedMs,
    "quiz"
  );

  if (isCorrect) {
    dmFeedback(outcome.hitDailyGoal ? "celebrate" : "quiz_correct", {
      streak: q.streak,
      intense: true,
    });
  } else {
    dmFeedback("quiz_wrong");
  }
  q.xpEarned += outcome.xpDelta;
  if (typeof trackAndCheckQuota === "function") {
    trackAndCheckQuota("learn", 1);
  }

  const streakPill = document.getElementById("quiz-streak-pill");
  if (streakPill) streakPill.textContent = `🔥 ${q.streak}x Streak`;

  const curItem = q.questions[q.index];
  if (curItem?.letter) {
    const letterStage = document.getElementById("quiz-letter-stage");
    if (letterStage) {
      letterStage.innerHTML = renderRealLetterEnvelopeHTML(
        curItem.letter,
        true
      );
    }
  }

  const noteEl = document.getElementById("quiz-feedback-note");
  const nextWrap = document.getElementById("quiz-next-wrap");
  if (noteEl) {
    let feedbackHtml = `<div>${escapeHTML(noteText)}</div>`;
    if (curItem?.letter) {
      feedbackHtml += `<div style="margin-top:4px; font-weight:600; font-size:12px; opacity:0.92;">${escapeHTML(
        curItem.letter.trapExplanation
      )}</div>`;
    }
    if (!isCorrect && targetRecord) {
      const mnQuiz = getMnemonicDisplayForRecord(targetRecord);
      if (mnQuiz.hasAny) {
        feedbackHtml += buildQuizMistakeMnemonicHTML(targetRecord, mnQuiz);
      }
    }
    noteEl.innerHTML = feedbackHtml;
    noteEl.className = `quiz-feedback-note ${
      isCorrect ? "is-correct" : "is-wrong"
    }`;
  }
  if (nextWrap) nextWrap.classList.remove("hidden");

  if (outcome.hitDailyGoal) {
    showToast("🎉 Daily learning goal reached!", "success");
  }

  // Auto-advance only on correct answers when enabled (always pause on mistakes so user learns)
  if (isCorrect && q.autoNext) {
    q.autoNextTimer = setTimeout(
      () => {
        advanceQuizQuestion();
      },
      curItem?.letter ? 2500 : 2000
    );
  }
}

function advanceQuizQuestion() {
  const q = learnState.quiz;
  stopQuizTimers();
  if (!q.active) return;

  q.index += 1;
  if (q.index >= q.questions.length) {
    finishLearnQuiz();
    return;
  }

  if (typeof getQuotaSnapshot === "function") {
    const qSnap = getQuotaSnapshot();
    if (
      qSnap.mode === "hard_limit" &&
      !qSnap.isExempt &&
      (qSnap.offlineLocked || qSnap.buckets.learn.exhausted)
    ) {
      finishLearnQuiz();
      if (typeof window.onQuotaBlocked === "function") {
        window.onQuotaBlocked({
          reason: qSnap.offlineLocked
            ? "OFFLINE_VERIFY_REQUIRED"
            : "QUOTA_EXCEEDED",
          bucket: "learn",
          label: "Learn & Quiz",
          used: qSnap.buckets.learn.used,
          limit: qSnap.buckets.learn.limit,
          message: qSnap.offlineLocked ? qSnap.offlineReason : "",
          refillText: qSnap.refillText,
          snapshot: qSnap,
        });
      }
      return;
    }
  }

  renderQuizQuestion();
}

function finishLearnQuiz() {
  const q = learnState.quiz;
  stopQuizTimers();
  q.active = false;

  const total = q.questions.length || 1;
  const acc = Math.round((q.score / total) * 100);
  const avgSec = (q.totalMs / total / 1000).toFixed(1);

  document.getElementById("view-learn")?.classList.remove("is-quiz-active");
  window.updateAppBarHeader?.("learn");
  document.getElementById("learn-top-controls")?.classList.remove("hidden");
  document.getElementById("quiz-active-view")?.classList.add("hidden");
  document.getElementById("quiz-summary-view")?.classList.remove("hidden");
  const scrollArea = document.getElementById("learn-display-area");
  if (scrollArea) scrollArea.scrollTop = 0;
  if (typeof learnHeroController !== "undefined") {
    learnHeroController.setCollapsed(false, true);
  }

  const gradeText =
    acc >= 90
      ? "🏆 Sorting Master!"
      : acc >= 75
      ? "🎉 Great Sorting!"
      : acc >= 50
      ? "👍 Good Practice!"
      : "💪 Keep Drilling!";

  const setTxt = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.textContent = val;
  };

  setTxt("quiz-sum-grade", gradeText);
  setTxt("quiz-sum-score", `${q.score} / ${total}`);
  setTxt(
    "quiz-sum-sub",
    `Best streak: ${q.bestStreak}x • ${
      navigator.onLine ? "Syncing to cloud..." : "Saved offline"
    }`
  );
  setTxt("quiz-sum-acc", `${acc}%`);
  setTxt("quiz-sum-speed", `${avgSec}s`);
  setTxt("quiz-sum-xp", `+${q.xpEarned}`);

  const missedWrap = document.getElementById("quiz-sum-missed-wrap");
  const missedList = document.getElementById("quiz-sum-missed-list");
  const retryBtn = document.getElementById("quiz-retry-missed-btn");

  if (q.missedRecords.length > 0 && missedWrap && missedList && retryBtn) {
    missedList.innerHTML = q.missedRecords
      .map((r) => {
        const hasCustomMap =
          typeof hasCustomPoMapLink === "function" && hasCustomPoMapLink(r.id);
        return `
          <div class="mastery-weak-row"
               onclick="openDirectoryChipActions(this)"
               data-record-id="${escapeHTML(r.id)}"
               data-address="${escapeHTML(r.Address)}"
               data-office="${escapeHTML(r.Office)}"
               data-pin="${escapeHTML(r.Pin || "")}"
               title="Tap for address options">
            <div class="mastery-weak-info">
              <strong>${escapeHTML(r.Address)}</strong>
              <span>
                <span ondblclick="event.stopPropagation(); goToDirectoryOffice('${escapeForOnclick(
                  r.Office
                )}')" title="Double-tap to open in Directory">🏢 ${escapeHTML(
          r.Office
        )}</span> • <span class="pin-map-inline${
          hasCustomMap ? " has-custom-map" : ""
        }" ondblclick="event.stopPropagation(); openRecordGoogleMaps('${escapeForOnclick(
          r.id
        )}', '${escapeForOnclick(r.Pin || "")}')" title="${
          hasCustomMap
            ? "Custom map pin saved — double-tap to open in Google Maps"
            : "Double-tap to open PIN in Google Maps"
        }">📍 ${escapeHTML(r.Pin || "N/A")}</span>
              </span>
            </div>
          </div>`;
      })
      .join("");
    missedWrap.classList.remove("hidden");
    retryBtn.textContent = `🎯 Drill ${q.missedRecords.length} Missed ${
      q.missedRecords.length === 1 ? "Address" : "Addresses"
    }`;
    retryBtn.classList.remove("hidden");
  } else {
    missedWrap?.classList.add("hidden");
    retryBtn?.classList.add("hidden");
  }

  // Celebratory summary FX
  const scoreEl = document.getElementById("quiz-sum-score");
  if (acc >= 75) {
    dmFeedback("celebrate");
    const rect = scoreEl?.getBoundingClientRect();
    const cx = rect ? rect.left + rect.width / 2 : window.innerWidth / 2;
    const cy = rect ? rect.top + rect.height / 2 : window.innerHeight * 0.32;
    triggerLearnFeedbackFx("correct", scoreEl, { intense: true });
    learnFxTimers.push(
      setTimeout(() => {
        dmFeedback("cracker_sparkle", { soundOnly: true });
        triggerLearnFeedbackFx("correct", null, {
          x: cx - 64,
          y: cy - 22,
          intense: acc >= 90,
        });
      }, 180)
    );
    if (acc >= 90) {
      learnFxTimers.push(
        setTimeout(() => {
          dmFeedback("cracker_sparkle", { soundOnly: true });
          triggerLearnFeedbackFx("correct", null, {
            x: cx + 64,
            y: cy - 18,
            intense: true,
          });
        }, 360)
      );
    }
  } else if (acc >= 50) {
    dmFeedback("quiz_correct", { streak: 2, intense: true });
    triggerLearnFeedbackFx("correct", scoreEl);
  } else {
    dmFeedback("quiz_wrong");
    triggerLearnFeedbackFx("wrong", scoreEl, { skipAnchorAnim: true });
  }

  // Single background cloud write for the entire quiz session
  scheduleLearnCloudSync(400);
  renderLearnOverview();
  renderLearnFilterChips();
}

function drillMissedFromSummary() {
  const missed = [...learnState.quiz.missedRecords];
  if (missed.length === 0) return;
  const targetMode =
    learnState.quiz.mode === "intruder" ? "standard" : learnState.quiz.mode;
  startLearnQuiz({
    mode: targetMode,
    count: missed.length,
    pool: missed,
  });
}

function confirmExitQuiz(afterExitCallback = null) {
  const q = learnState.quiz;
  if (!q.active) {
    if (typeof afterExitCallback === "function") afterExitCallback();
    return;
  }

  const doExit = () => {
    const hadAnswers = q.index > 0 || q.answered;
    stopQuizTimers();
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    q.active = false;
    q.customPool = null;
    if (hadAnswers) scheduleLearnCloudSync(400);
    renderQuizSetupView();
    renderLearnOverview();
    if (typeof afterExitCallback === "function") afterExitCallback();
  };

  if (q.index === 0 && !q.answered) {
    doExit();
    return;
  }

  showCustomConfirm(
    "Exit Quiz?",
    "Your answers so far are saved, but this quiz session will end.",
    "Exit Quiz",
    doExit
  );
}

// =========================================================
// Part 3: Mastery Analytics, Weak Spots, Leaderboard & Directory Hook
// =========================================================

let learnLeaderboardMemCache = { ts: 0, rows: null };
const LEARN_LEADERBOARD_TTL_MS = 45 * 1000;

function renderMasteryTab(animate = true) {
  const prog = getLearnProgress();
  const m = computeLearnSummaryMetrics(prog);
  cancelLearnProgressAnimations("mastery");

  const masteredEl = document.getElementById("mastery-kpi-mastered");
  const reviewingEl = document.getElementById("mastery-kpi-reviewing");
  const accEl = document.getElementById("mastery-kpi-accuracy");
  applyLearnTierClass(accEl, m.accuracyPct);

  if (animate && !prefersReducedLearnMotion()) {
    animateLearnNumber(0, m.masteredCount, 560, (v) => {
      if (masteredEl) masteredEl.textContent = String(Math.round(v));
    });
    animateLearnNumber(0, m.reviewingCount, 560, (v) => {
      if (reviewingEl) reviewingEl.textContent = String(Math.round(v));
    });
    animateLearnNumber(0, m.accuracyPct, 640, (v) => {
      if (accEl) accEl.textContent = `${Math.round(v)}%`;
    });
  } else {
    if (masteredEl) masteredEl.textContent = String(m.masteredCount);
    if (reviewingEl) reviewingEl.textContent = String(m.reviewingCount);
    if (accEl) accEl.textContent = `${m.accuracyPct}%`;
  }

  if (!learnState.isSyncing) {
    if (!navigator.onLine) {
      updateLearnSyncStatusText("📴 Offline mode — saved on device");
    } else if (learnState.lastSyncedAt) {
      updateLearnSyncStatusText("☁️ Cloud synced");
    } else {
      updateLearnSyncStatusText("☁️ Synced locally");
    }
  }

  renderMasteryOfficeList(prog, animate);
  renderMasteryWeakList(prog);
  loadLearningLeaderboard(false);
}

// --- OFFICE-WISE MASTERY BARS ---
function renderMasteryOfficeList(progOverride = null, animate = true) {
  const listEl = document.getElementById("mastery-office-list");
  const expandBtn = document.getElementById("mastery-office-expand-btn");
  const sortBtn = document.getElementById("mastery-sort-btn");
  if (!listEl) return;

  const prog = progOverride || getLearnProgress();
  const records = getLearnEligibleRecords();

  if (records.length === 0) {
    listEl.innerHTML = `<div class="list-empty" style="margin:0; padding:20px;">No database records loaded yet.</div>`;
    expandBtn?.classList.add("hidden");
    return;
  }

  const officeMap = new Map();
  for (let i = 0; i < records.length; i++) {
    const r = records[i];
    const off = String(r.Office || "Unknown Office").trim();
    const key = off.toLowerCase();
    if (!officeMap.has(key)) {
      officeMap.set(key, {
        office: off,
        pin: String(r.Pin || "").trim(),
        total: 0,
        mastered: 0,
        studied: 0,
      });
    }
    const entry = officeMap.get(key);
    entry.total += 1;
    const card = prog.cards[String(r.id)];
    if (card) {
      entry.studied += 1;
      if (card.box >= 4) entry.mastered += 1;
    }
  }

  const offices = Array.from(officeMap.values()).map((o) => ({
    ...o,
    pct: o.total > 0 ? Math.round((o.mastered / o.total) * 100) : 0,
  }));

  if (learnState.masterySortLowest) {
    offices.sort(
      (a, b) =>
        a.pct - b.pct || b.total - a.total || a.office.localeCompare(b.office)
    );
  } else {
    offices.sort(
      (a, b) =>
        b.pct - a.pct ||
        b.mastered - a.mastered ||
        a.office.localeCompare(b.office)
    );
  }

  if (sortBtn) {
    sortBtn.textContent = learnState.masterySortLowest
      ? "↕ Lowest"
      : "↕ Highest";
  }

  const visible = learnState.masteryShowAllOffices
    ? offices
    : offices.slice(0, 6);

  const shouldAnim = Boolean(animate && !prefersReducedLearnMotion());

  listEl.innerHTML = visible
    .map((o) => {
      const tierCls = getLearnProgressTierClass(o.pct);
      const trackCls = o.pct >= 96 ? "is-full" : "";
      const tipCls = o.pct >= 8 ? "has-tip-dot" : "";
      const ratioStr = `(${o.mastered}/${o.total})`;
      const initPct = shouldAnim && o.pct > 0 ? 0 : o.pct;

      return `
        <button
          type="button"
          class="mastery-office-row"
          onclick="practiceOfficeFromLearn('${escapeForOnclick(o.office)}')"
          title="Tap to practice ${escapeHTML(o.office)}"
        >
          <div class="mastery-office-meta">
            <span>🏢 ${escapeHTML(o.office)}</span>
            <span
              class="mastery-office-pct ${tierCls}"
              data-target-pct="${o.pct}"
              data-ratio="${escapeHTML(ratioStr)}"
            >${initPct}% ${ratioStr}</span>
          </div>
          <div class="mastery-bar-track ${trackCls}">
            <div
              class="mastery-bar-fill ${tierCls} ${tipCls}"
              data-target-width="${o.pct}"
              style="width: ${initPct}%"
            ></div>
          </div>
        </button>`;
    })
    .join("");

  if (shouldAnim) {
    const rows = Array.from(listEl.querySelectorAll(".mastery-office-row"));
    rows.forEach((rowEl, idx) => {
      const fillEl = rowEl.querySelector(".mastery-bar-fill");
      const pctEl = rowEl.querySelector(".mastery-office-pct");
      const target = Number(fillEl?.getAttribute("data-target-width") || 0);
      if (target <= 0) return;

      const delayMs = Math.min(idx, 10) * 35;
      const timerId = setTimeout(() => {
        const rafId = requestAnimationFrame(() => {
          if (fillEl) fillEl.style.width = `${target}%`;
          if (pctEl) {
            const ratio = pctEl.getAttribute("data-ratio") || "";
            animateLearnNumber(0, target, 620, (v) => {
              pctEl.textContent = `${Math.round(v)}% ${ratio}`;
            });
          }
        });
        learnAnimState.masteryRafIds.push(rafId);
      }, delayMs);
      learnAnimState.masteryTimers.push(timerId);
    });
  }

  if (expandBtn) {
    if (offices.length > 6) {
      expandBtn.classList.remove("hidden");
      expandBtn.textContent = learnState.masteryShowAllOffices
        ? "Show Fewer"
        : `Show All ${offices.length} Offices`;
    } else {
      expandBtn.classList.add("hidden");
    }
  }
}

function toggleMasteryOfficeSort() {
  learnState.masterySortLowest = !learnState.masterySortLowest;
  if (navigator.vibrate) navigator.vibrate(15);
  renderMasteryOfficeList();
}

function toggleMasteryShowAllOffices() {
  learnState.masteryShowAllOffices = !learnState.masteryShowAllOffices;
  renderMasteryOfficeList();
}

function practiceOfficeFromLearn(officeName) {
  if (!officeName) return;
  learnState.officeScope = officeName;
  learnState.categoryFilter = LEARN_DEFAULT_CATEGORY;
  resetLearnFlashcardDeck();
  switchLearnTab("learn");
  showToast(`🎯 Deck set to ${officeName} — flip cards or tap Quiz!`);
}

// --- TRICKY ADDRESSES (WEAK SPOTS) ---
function getWeakRecordsSorted(progOverride = null) {
  const prog = progOverride || getLearnProgress();
  const records = getLearnEligibleRecords();
  const weak = [];

  for (let i = 0; i < records.length; i++) {
    const r = records[i];
    const c = prog.cards[String(r.id)];
    if (isWeakLearnCard(c)) {
      weak.push({ record: r, card: c });
    }
  }

  weak.sort(
    (a, b) =>
      b.card.misses - a.card.misses ||
      a.card.box - b.card.box ||
      (b.card.lastSeen || 0) - (a.card.lastSeen || 0)
  );
  return weak;
}

function renderMasteryWeakList(progOverride = null) {
  const listEl = document.getElementById("mastery-weak-list");
  const drillBtn = document.getElementById("mastery-drill-weak-btn");
  if (!listEl) return;

  const weak = getWeakRecordsSorted(progOverride);

  if (weak.length === 0) {
    listEl.innerHTML = `<div class="list-empty" style="margin:0; padding:22px 14px; font-size:13.5px;">✨ No tricky addresses right now. Keep drilling!</div>`;
    drillBtn?.classList.add("hidden");
    return;
  }

  listEl.innerHTML = weak
    .slice(0, 8)
    .map(({ record, card }) => {
      const missText = card.misses === 1 ? "1 miss" : `${card.misses} misses`;
      const hasCustomMap =
        typeof hasCustomPoMapLink === "function" &&
        hasCustomPoMapLink(record.id);
      return `
        <div class="mastery-weak-row"
             onclick="openDirectoryChipActions(this)"
             data-record-id="${escapeHTML(record.id)}"
             data-address="${escapeHTML(record.Address)}"
             data-office="${escapeHTML(record.Office)}"
             data-pin="${escapeHTML(record.Pin || "")}"
             title="Tap for address options">
          <div class="mastery-weak-info">
            <strong>${escapeHTML(record.Address)}</strong>
            <span>
              <span ondblclick="event.stopPropagation(); goToDirectoryOffice('${escapeForOnclick(
                record.Office
              )}')" title="Double-tap to open in Directory">🏢 ${escapeHTML(
        record.Office
      )}</span> • <span class="pin-map-inline${
        hasCustomMap ? " has-custom-map" : ""
      }" ondblclick="event.stopPropagation(); openRecordGoogleMaps('${escapeForOnclick(
        record.id
      )}', '${escapeForOnclick(record.Pin || "")}')" title="${
        hasCustomMap
          ? "Custom map pin saved — double-tap to open in Google Maps"
          : "Double-tap to open PIN in Google Maps"
      }">📍 ${escapeHTML(record.Pin || "N/A")}</span>
            </span>
          </div>
          <span class="mastery-miss-pill">${missText}</span>
        </div>`;
    })
    .join("");

  if (drillBtn) {
    const drillCount = Math.min(weak.length, 15);
    drillBtn.textContent = `⚡ Drill ${drillCount} Weak ${
      drillCount === 1 ? "Spot" : "Spots"
    }`;
    drillBtn.classList.remove("hidden");
  }
}

function drillWeakSpotsNow() {
  const weak = getWeakRecordsSorted().map((w) => w.record);
  if (weak.length === 0) {
    return showToast("✨ No weak spots to drill!");
  }

  learnState.officeScope = "all";
  learnState.categoryFilter = "weak";
  switchLearnTab("quiz");
  startLearnQuiz({
    mode: "standard",
    count: Math.min(weak.length, 15),
    pool: weak,
  });
}

// --- OPT-IN DIVISION LEADERBOARD ---
const LEARN_LB_MEDAL_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="6"></circle><path d="M15.477 12.89 17 22l-5-3-5 3 1.523-9.11"></path></svg>`;
const LEARN_LB_ACC_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"></polyline></svg>`;
const LEARN_LB_STREAK_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"></path></svg>`;

function getLeaderboardOfficeLookup() {
  const map = new Map();
  const formatOffice =
    typeof formatProfileOfficeDisplay === "function"
      ? formatProfileOfficeDisplay
      : null;

  if (typeof getCachedMembersListForStaff === "function") {
    const members = getCachedMembersListForStaff();
    for (let i = 0; i < members.length; i++) {
      const m = members[i];
      if (!m?.id) continue;
      const primary = formatOffice
        ? formatOffice(m).primary
        : m.branch_office_name || m.office_name || "";
      if (primary) map.set(String(m.id), primary);
    }
  }

  if (currentUserId && !map.has(String(currentUserId))) {
    try {
      const prof = JSON.parse(localStorage.getItem("dakmitra_cached_profile"));
      if (prof) {
        const primary = formatOffice
          ? formatOffice(prof).primary
          : prof.branch_office_name || prof.office_name || "";
        if (primary) map.set(String(currentUserId), primary);
      }
    } catch (_) {}
  }
  return map;
}

function sortLeaderboardRows(rows, sortKey = "mastered") {
  const list = [...(Array.isArray(rows) ? rows : [])];
  const n = (v) => Number(v || 0);
  const byName = (a, b) =>
    String(a.name || "").localeCompare(String(b.name || ""));

  if (sortKey === "xp") {
    return list.sort(
      (a, b) =>
        n(b.xp) - n(a.xp) ||
        n(b.mastered_count) - n(a.mastered_count) ||
        n(b.accuracy_pct) - n(a.accuracy_pct) ||
        byName(a, b)
    );
  }
  if (sortKey === "accuracy") {
    return list.sort(
      (a, b) =>
        n(b.accuracy_pct) - n(a.accuracy_pct) ||
        n(b.total_answered) - n(a.total_answered) ||
        n(b.mastered_count) - n(a.mastered_count) ||
        byName(a, b)
    );
  }
  if (sortKey === "streak") {
    return list.sort(
      (a, b) =>
        n(b.streak_days) - n(a.streak_days) ||
        n(b.mastered_count) - n(a.mastered_count) ||
        n(b.xp) - n(a.xp) ||
        byName(a, b)
    );
  }
  return list.sort(
    (a, b) =>
      n(b.mastered_count) - n(a.mastered_count) ||
      n(b.xp) - n(a.xp) ||
      n(b.accuracy_pct) - n(a.accuracy_pct) ||
      n(b.streak_days) - n(a.streak_days) ||
      byName(a, b)
  );
}

function getLeaderboardScoreDisplay(row, sortKey) {
  const mastered = Number(row.mastered_count || 0);
  const xp = Number(row.xp || 0);
  const acc = Number(row.accuracy_pct || 0);
  const streak = Number(row.streak_days || 0);
  const answered = Number(row.total_answered || 0);

  if (sortKey === "xp") {
    return {
      main: `${xp.toLocaleString("en-IN")} XP`,
      sub: `${mastered} mastered`,
    };
  }
  if (sortKey === "accuracy") {
    return {
      main: `${acc}% acc`,
      sub:
        answered > 0
          ? `${answered.toLocaleString("en-IN")} ans`
          : `${mastered} mastered`,
    };
  }
  if (sortKey === "streak") {
    return {
      main: `${streak}d streak`,
      sub: `${mastered} mastered`,
    };
  }
  return {
    main: `${mastered} mastered`,
    sub: `${xp.toLocaleString("en-IN")} XP`,
  };
}

function syncLeaderboardSortUI() {
  const active = learnState.leaderboardSort || "mastered";
  document
    .querySelectorAll("#learn-lb-sort-pills [data-lb-sort]")
    .forEach((btn) => {
      btn.classList.toggle(
        "active",
        btn.getAttribute("data-lb-sort") === active
      );
    });
}

function setLeaderboardSort(sortKey) {
  const allowed = ["mastered", "xp", "accuracy", "streak"];
  learnState.leaderboardSort = allowed.includes(sortKey) ? sortKey : "mastered";
  syncLeaderboardSortUI();
  if (navigator.vibrate) navigator.vibrate(14);
  if (Array.isArray(learnLeaderboardMemCache.rows)) {
    renderLearningLeaderboardRows(
      learnLeaderboardMemCache.rows,
      !navigator.onLine
    );
  }
}

function scrollToMyLeaderboardRow() {
  const el = document.getElementById("learn-lb-row-me");
  if (!el) return;
  el.scrollIntoView({ behavior: "smooth", block: "center" });
  el.classList.remove("record-updated-flash");
  void el.offsetWidth;
  el.classList.add("record-updated-flash");
  setTimeout(() => el.classList.remove("record-updated-flash"), 1200);
}

function buildLeaderboardRowHTML(row, rankNum, sortKey, officeMap) {
  const isMe = currentUserId && String(row.user_id) === String(currentUserId);
  const name = row.name || "DakMitra User";
  const initial = name.trim().charAt(0).toUpperCase() || "U";
  const avatar =
    typeof getUserAvatarInfo === "function"
      ? getUserAvatarInfo({
          userId: row.user_id,
          name,
          avatarUrl: row.avatar_url,
          lazy: true,
          idSuffix: "list",
        })
      : { isCrest: false, html: escapeHTML(initial) };
  const desig = row.designation || "Employee";
  const officeName = officeMap.get(String(row.user_id)) || "";
  const subline = officeName ? `${desig} • ${officeName}` : desig;

  const acc = Number(row.accuracy_pct || 0);
  const streak = Number(row.streak_days || 0);
  const answered = Number(row.total_answered || 0);
  const score = getLeaderboardScoreDisplay(row, sortKey);

  const rankCls =
    rankNum === 1
      ? "is-gold"
      : rankNum === 2
      ? "is-silver"
      : rankNum === 3
      ? "is-bronze"
      : "";
  const rankInner = rankNum <= 3 ? LEARN_LB_MEDAL_SVG : `#${rankNum}`;

  const rowClasses = [
    "learn-lb-row",
    isMe ? "is-me" : "",
    rankNum === 1 ? "is-rank-1" : "",
  ]
    .filter(Boolean)
    .join(" ");

  const statPills = [
    `<span class="learn-lb-stat-pill is-acc">${LEARN_LB_ACC_SVG}${acc}%</span>`,
    `<span class="learn-lb-stat-pill is-streak">${LEARN_LB_STREAK_SVG}${streak}d</span>`,
  ];
  if (answered > 0) {
    statPills.push(
      `<span class="learn-lb-stat-pill">${answered.toLocaleString(
        "en-IN"
      )} ans</span>`
    );
  }

  return `
    <div
      ${isMe ? 'id="learn-lb-row-me"' : ""}
      class="${rowClasses}"
      onclick="if (typeof openUserProfileModal === 'function') openUserProfileModal('${escapeForOnclick(
        row.user_id
      )}', '${escapeForOnclick(name)}')"
      title="Tap to view ${escapeHTML(name)}'s profile"
    >
    <span class="learn-lb-rank ${rankCls}" aria-label="Rank ${rankNum}">${rankInner}</span>
    <span class="learn-lb-avatar${
      avatar.isCrest ? " is-crest-avatar" : ""
    }" aria-hidden="true">${avatar.html}</span>
      <div class="learn-lb-info">
        <div class="learn-lb-name-row">
          <span class="learn-lb-name">${escapeHTML(name)}</span>
          ${isMe ? `<span class="member-you-badge">You</span>` : ""}
          ${row.is_admin ? getAdminBadgeHTML() : ""}
        </div>
        <div class="learn-lb-subline">${escapeHTML(subline)}</div>
        <div class="learn-lb-stats">${statPills.join("")}</div>
      </div>
      <div class="learn-lb-score">
        <strong class="learn-lb-score-main">${escapeHTML(score.main)}</strong>
        <span class="learn-lb-score-sub">${escapeHTML(score.sub)}</span>
      </div>
    </div>`;
}

function buildLeaderboardPodiumCardHTML(row, rankNum, sortKey) {
  const isMe = currentUserId && String(row.user_id) === String(currentUserId);
  const name = row.name || "DakMitra User";
  const shortName = name.trim().split(/\s+/).slice(0, 2).join(" ");
  const initial = name.trim().charAt(0).toUpperCase() || "U";
  const avatar =
    typeof getUserAvatarInfo === "function"
      ? getUserAvatarInfo({
          userId: row.user_id,
          name,
          avatarUrl: row.avatar_url,
          lazy: false,
          idSuffix: "pod",
        })
      : { isCrest: false, html: escapeHTML(initial) };
  const score = getLeaderboardScoreDisplay(row, sortKey);

  return `
    <div
      ${isMe ? 'id="learn-lb-row-me"' : ""}
      class="learn-lb-podium-card is-rank-${rankNum} ${isMe ? "is-me" : ""}"
      onclick="if (typeof openUserProfileModal === 'function') openUserProfileModal('${escapeForOnclick(
        row.user_id
      )}', '${escapeForOnclick(name)}')"
      title="Rank #${rankNum}: ${escapeHTML(name)} — Tap to view profile"
    >
      <div class="learn-lb-podium-avatar${
        avatar.isCrest ? " is-crest-avatar" : ""
      }" aria-hidden="true">
        ${avatar.html}
        <span class="learn-lb-podium-num">${rankNum}</span>
      </div>
      <div class="learn-lb-podium-name">${escapeHTML(shortName)}</div>
      <div class="learn-lb-podium-score">${escapeHTML(score.main)}</div>
      <div class="learn-lb-podium-sub">${isMe ? "You • " : ""}${escapeHTML(
    score.sub
  )}</div>
    </div>`;
}

function renderLearningLeaderboardRows(rows, isOfflineCache = false) {
  const listEl = document.getElementById("learn-leaderboard-list");
  const podiumEl = document.getElementById("learn-lb-podium");
  const myRankEl = document.getElementById("learn-lb-my-rank");
  const sortEl = document.getElementById("learn-lb-sort-pills");
  const subEl = document.getElementById("learn-lb-sub");
  if (!listEl) return;

  if (typeof hydrateMemberContribStatsFromLocalCache === "function") {
    hydrateMemberContribStatsFromLocalCache();
  }
  syncLeaderboardSortUI();

  if (!Array.isArray(rows) || rows.length === 0) {
    podiumEl?.classList.add("hidden");
    if (podiumEl) podiumEl.innerHTML = "";
    myRankEl?.classList.add("hidden");
    if (myRankEl) myRankEl.innerHTML = "";
    sortEl?.classList.add("hidden");
    if (subEl) {
      subEl.textContent = isOfflineCache
        ? "Offline — connect to view rankings"
        : "Division ranking across colleagues";
    }
    listEl.innerHTML = `
      <div class="list-empty" style="margin:0; padding:22px 14px; font-size:13px;">
        ${
          isOfflineCache
            ? "Offline: Connect to the internet to load the Division Leaderboard."
            : "No active learners yet. Practice 1 flashcard or quiz to claim #1!"
        }
      </div>`;
    return;
  }

  const sortKey = learnState.leaderboardSort || "mastered";
  const sorted = sortLeaderboardRows(rows, sortKey);
  const officeMap = getLeaderboardOfficeLookup();
  const total = sorted.length;

  sortEl?.classList.remove("hidden");

  if (subEl) {
    const countLabel = `${total} ${total === 1 ? "colleague" : "colleagues"}`;
    subEl.textContent = isOfflineCache
      ? `${countLabel} • Cached offline`
      : `${countLabel} ranked`;
  }

  // Personal Standing Strip
  const myIdx = currentUserId
    ? sorted.findIndex((r) => String(r.user_id) === String(currentUserId))
    : -1;

  if (myRankEl) {
    if (myIdx !== -1) {
      const rank = myIdx + 1;
      const myScore = getLeaderboardScoreDisplay(sorted[myIdx], sortKey);
      const topPct =
        total >= 4 ? Math.max(1, Math.round((rank / total) * 100)) : null;
      const subtitle =
        rank === 1 && total > 1
          ? "Leading the division!"
          : topPct !== null && topPct <= 25
          ? `Top ${topPct}% • ${myScore.main}`
          : `${myScore.main} • ${myScore.sub}`;
      const showJump = total > 3;

      myRankEl.className = `learn-lb-my-rank${showJump ? " is-clickable" : ""}`;
      myRankEl.onclick = showJump ? scrollToMyLeaderboardRow : null;
      myRankEl.innerHTML = `
        <div class="learn-lb-my-rank-left">
          <span class="learn-lb-my-rank-badge">#${rank} / ${total}</span>
          <div class="learn-lb-my-rank-text">
            Your Standing
            <span>${escapeHTML(subtitle)}</span>
          </div>
        </div>
        ${showJump ? `<span class="learn-lb-my-rank-cta">Jump ↓</span>` : ""}`;
    } else {
      const hasPractice =
        Number(getLearnProgress().stats?.totalAnswered || 0) > 0;
      if (!hasPractice) {
        myRankEl.className = "learn-lb-my-rank is-unranked is-clickable";
        myRankEl.onclick = () => switchLearnTab("learn");
        myRankEl.innerHTML = `
          <div class="learn-lb-my-rank-text">
            Not ranked yet
            <span>Practice 1 flashcard or quiz to join the board</span>
          </div>
          <span class="learn-lb-my-rank-cta">Start →</span>`;
      } else {
        myRankEl.className = "learn-lb-my-rank hidden";
        myRankEl.onclick = null;
        myRankEl.innerHTML = "";
      }
    }
  }

  // Adaptive Top-3 Podium (only when 3+ colleagues are on the board)
  const usePodium = sorted.length >= 3;
  if (podiumEl) {
    if (usePodium) {
      podiumEl.innerHTML = [0, 1, 2]
        .map((idx) =>
          buildLeaderboardPodiumCardHTML(sorted[idx], idx + 1, sortKey)
        )
        .join("");
      podiumEl.classList.remove("hidden");
    } else {
      podiumEl.classList.add("hidden");
      podiumEl.innerHTML = "";
    }
  }

  const listRows = usePodium ? sorted.slice(3) : sorted;
  const startRank = usePodium ? 4 : 1;

  let listHtml = listRows
    .map((row, i) =>
      buildLeaderboardRowHTML(row, startRank + i, sortKey, officeMap)
    )
    .join("");

  if (sorted.length < 3) {
    listHtml += `
      <div class="learn-lb-invite-note">
        Top-3 Podium unlocks automatically once 3 colleagues start practicing.
      </div>`;
  }

  listEl.innerHTML = listHtml;
}

async function loadLearningLeaderboard(forceRefresh = false) {
  const listEl = document.getElementById("learn-leaderboard-list");
  const refreshBtn = document.getElementById("learn-lb-refresh-btn");
  if (!listEl) return;

  if (typeof ensureMembersContribStatsLoaded === "function") {
    const prevContribTs =
      typeof memberContribStatsLoadedAt !== "undefined"
        ? memberContribStatsLoadedAt
        : 0;
    ensureMembersContribStatsLoaded(false).then(() => {
      const nextContribTs =
        typeof memberContribStatsLoadedAt !== "undefined"
          ? memberContribStatsLoadedAt
          : 0;
      if (
        nextContribTs !== prevContribTs &&
        document.getElementById("view-learn")?.classList.contains("active") &&
        learnState.activeTab === "mastery" &&
        Array.isArray(learnLeaderboardMemCache.rows)
      ) {
        renderLearningLeaderboardRows(
          learnLeaderboardMemCache.rows,
          !navigator.onLine
        );
      }
    });
  }

  // 1. Instant paint from memory or localStorage cache
  if (!learnLeaderboardMemCache.rows) {
    try {
      const saved = JSON.parse(
        localStorage.getItem(LEARN_LEADERBOARD_CACHE_KEY)
      );
      if (saved && Array.isArray(saved.rows)) {
        learnLeaderboardMemCache = saved;
      }
    } catch (_) {}
  }

  if (Array.isArray(learnLeaderboardMemCache.rows)) {
    renderLearningLeaderboardRows(
      learnLeaderboardMemCache.rows,
      !navigator.onLine
    );
  } else if (navigator.onLine) {
    listEl.innerHTML = `
      <div class="skeleton-card" style="margin:0; padding:12px;">
        <div class="skeleton-line medium" style="margin-bottom:8px;"></div>
        <div class="skeleton-line short" style="margin-bottom:0;"></div>
      </div>`;
  }

  if (!navigator.onLine) {
    if (!learnLeaderboardMemCache.rows) {
      renderLearningLeaderboardRows([], true);
    }
    return;
  }

  // Flush any pending debounced learning sync so user's latest quiz/cards appear immediately
  let flushedPendingSync = false;
  if (
    (learnState.syncTimer || learnState.pendingSyncChanges > 0) &&
    currentUserId
  ) {
    flushedPendingSync = await pushLearningProgressToCloud();
  }

  const isFresh =
    !forceRefresh &&
    !flushedPendingSync &&
    learnLeaderboardMemCache.rows &&
    Date.now() - learnLeaderboardMemCache.ts < LEARN_LEADERBOARD_TTL_MS;
  if (isFresh) return;

  if (refreshBtn) {
    refreshBtn.classList.add("is-spinning");
    refreshBtn.disabled = true;
  }

  try {
    await ensureSupabaseReady();
    if (!supabaseClient) return;

    const { data, error } = await supabaseClient.rpc(
      "get_learning_leaderboard",
      {
        p_limit: 50,
      }
    );
    if (error) throw error;

    const rows = Array.isArray(data) ? data : [];
    learnLeaderboardMemCache = { ts: Date.now(), rows };
    try {
      localStorage.setItem(
        LEARN_LEADERBOARD_CACHE_KEY,
        JSON.stringify(learnLeaderboardMemCache)
      );
    } catch (_) {}

    renderLearningLeaderboardRows(rows, false);
  } catch (err) {
    console.warn("Leaderboard fetch failed:", err?.message || err);
    if (!learnLeaderboardMemCache.rows) {
      listEl.innerHTML = `<div class="list-empty" style="margin:0; padding:20px; font-size:13px;">Could not load leaderboard right now.</div>`;
    }
  } finally {
    if (refreshBtn) {
      refreshBtn.classList.remove("is-spinning");
      refreshBtn.disabled = false;
    }
  }
}

// --- RESET PROGRESS ---
function confirmResetLearnProgress() {
  showCustomConfirm(
    "Reset Learning Progress?",
    "This clears your mastery count, daily streak, XP, and weak-spot history on this device and in the cloud.",
    "Reset All",
    async () => {
      const fresh = createEmptyLearnProgress();
      saveLearnProgressLocal(fresh, false);

      resetLearnFlashcardDeck();
      learnState.fcFlipped = false;

      renderLearnOverview();
      renderLearnFilterChips();
      renderMasteryTab();
      if (learnState.fcActive) loadNextFlashcard("none");
      showToast("🗑️ Learning progress reset.");

      if (navigator.onLine) {
        await pushLearningProgressToCloud();
        loadLearningLeaderboard(true);
      }
    }
  );
}

// --- DIRECTORY "PRACTICE THIS OFFICE" ENTRY POINT ---
function practiceOfficeFromDirectory(officeName) {
  if (!officeName) return;
  if (typeof closeAllDirectoryActionTrays === "function") {
    closeAllDirectoryActionTrays();
  }

  pauseOrLeaveLearnView(true);
  learnState.officeScope = officeName;
  learnState.categoryFilter = LEARN_DEFAULT_CATEGORY;
  learnState.activeTab = "learn";
  learnState.learnSubMode = "flashcards";
  resetLearnFlashcardDeck();
  window.markViewDirty?.("learn");

  if (typeof switchDashboardView === "function") {
    switchDashboardView("learn");
  }
  showToast(`🎯 Practicing ${officeName}`);
}

// --- FLASHCARD SWIPE PHYSICS (TOUCH & MOUSE) ---
function bindFlashcardSwipeGestures() {
  const wrap = document.getElementById("learn-card-swipe-wrap");
  if (!wrap || wrap.dataset.swipeBound === "1") return;
  wrap.dataset.swipeBound = "1";

  let activePointerId = null;
  let startX = 0;
  let startY = 0;
  let startTime = 0;
  let dx = 0;
  let dy = 0;
  let axis = null; // null | "x" | "y"
  let captured = false;
  let canInnerScrollY = false;

  wrap.addEventListener("dragstart", (e) => e.preventDefault());

  wrap.addEventListener("pointerdown", (e) => {
    if (learnState.fcIsTransitioning) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    if (e.target.closest("button, a, input")) return;

    const scrollBox = e.target.closest(
      ".learn-card-body.is-scrollable, .mn-fc-hint-box"
    );
    canInnerScrollY = Boolean(
      scrollBox && scrollBox.scrollHeight > scrollBox.clientHeight + 3
    );

    activePointerId = e.pointerId;
    startX = e.clientX;
    startY = e.clientY;
    startTime = performance.now();
    dx = 0;
    dy = 0;
    axis = null;
    captured = false;
  });

  wrap.addEventListener("pointermove", (e) => {
    if (e.pointerId !== activePointerId) return;

    dx = e.clientX - startX;
    dy = e.clientY - startY;

    if (axis === null) {
      if (canInnerScrollY) {
        if (Math.hypot(dx, dy) < 8) return;
        if (Math.abs(dx) > Math.abs(dy) * 1.15) {
          axis = "x";
        } else {
          // Tall card body -> yield to inner vertical scroll
          axis = "y";
          activePointerId = null;
          return;
        }
      } else {
        // Locked focus stage -> never abort swipe for vertical drift
        if (Math.abs(dx) < 8) return;
        axis = "x";
      }

      wrap.classList.remove("is-entering-left", "is-entering-right");
      wrap.classList.add("is-dragging");
      try {
        wrap.setPointerCapture(e.pointerId);
        captured = true;
      } catch (_) {}
    }

    if (axis !== "x") return;

    const canPrev = learnState.fcHistoryIndex > 0;
    const canNext =
      learnState.fcHistoryIndex < learnState.fcHistory.length - 1 ||
      canAdvanceLearnDeck();
    const isBlockedEdge = (dx > 0 && !canPrev) || (dx < 0 && !canNext);

    if (isBlockedEdge) {
      const damped = Math.max(-52, Math.min(52, dx * 0.24));
      const tilt = damped * 0.04;
      wrap.style.transform = `translate3d(${damped}px, 0, 0) rotate(${tilt}deg)`;
      wrap.style.opacity = "";
    } else {
      const tilt = Math.max(-10, Math.min(10, dx * 0.045));
      const opacity = Math.max(0.55, 1 - Math.abs(dx) / 420);
      wrap.style.transform = `translate3d(${dx}px, 0, 0) rotate(${tilt}deg)`;
      wrap.style.opacity = String(opacity);
    }
  });

  function finishPointerGesture(e, cancelled = false) {
    if (e.pointerId !== activePointerId) return;

    const finalAxis = axis;
    const finalDx = dx;
    const finalDy = dy;
    const elapsed = Math.max(1, performance.now() - startTime);

    activePointerId = null;
    axis = null;

    if (captured) {
      try {
        wrap.releasePointerCapture(e.pointerId);
      } catch (_) {}
      captured = false;
    }

    wrap.classList.remove("is-dragging");

    if (cancelled) {
      wrap.style.transform = "";
      wrap.style.opacity = "";
      return;
    }

    // Clean tap -> flip flashcard
    if (finalAxis === null && Math.hypot(finalDx, finalDy) <= 10) {
      flipLearnCard();
      return;
    }

    if (finalAxis !== "x") return;

    const cardWidth = wrap.offsetWidth || 320;
    const distanceThreshold = Math.min(95, cardWidth * 0.26);
    const velocity = Math.abs(finalDx) / elapsed;
    const triggered =
      Math.abs(finalDx) >= distanceThreshold ||
      (Math.abs(finalDx) >= 42 && velocity >= 0.35);

    const canPrev = learnState.fcHistoryIndex > 0;
    const canNext =
      learnState.fcHistoryIndex < learnState.fcHistory.length - 1 ||
      canAdvanceLearnDeck();

    if (triggered && finalDx < 0) {
      if (canNext) {
        wrap.style.transform = "";
        wrap.style.opacity = "";
        goToNextFlashcard(true);
        return;
      }
      if (Math.abs(finalDx) > 32) showToast("Only 1 card in this deck", "info");
    } else if (triggered && finalDx > 0) {
      if (canPrev) {
        wrap.style.transform = "";
        wrap.style.opacity = "";
        goToPrevFlashcard(true);
        return;
      }
      if (finalDx > 32) showToast("Already at first card", "info");
    }

    // Snap back smoothly
    wrap.style.transform = "";
    wrap.style.opacity = "";
  }

  wrap.addEventListener("pointerup", (e) => finishPointerGesture(e, false));
  wrap.addEventListener("pointercancel", (e) => finishPointerGesture(e, true));
}

// --- DESKTOP / TABLET KEYBOARD SHORTCUTS FOR FLASHCARDS ---
(function initLearnKeyboardShortcuts() {
  document.addEventListener("keydown", (e) => {
    const viewEl = document.getElementById("view-learn");
    if (!viewEl || !viewEl.classList.contains("active")) return;
    if (
      learnState.activeTab !== "learn" ||
      learnState.learnSubMode !== "flashcards" ||
      !learnState.fcActive ||
      learnState.quiz.active
    ) {
      return;
    }
    if (document.querySelector(".modal-overlay.show")) return;
    if (document.getElementById("sidebar")?.classList.contains("open")) return;

    const activeEl = document.activeElement;
    if (
      activeEl &&
      (activeEl.tagName === "INPUT" ||
        activeEl.tagName === "TEXTAREA" ||
        activeEl.tagName === "SELECT" ||
        activeEl.isContentEditable)
    ) {
      return;
    }

    if (e.key === "Escape") {
      e.preventDefault();
      exitFlashcardSession();
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      goToNextFlashcard(false);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      goToPrevFlashcard(false);
    } else if (e.key === " ") {
      if (
        activeEl &&
        activeEl.tagName === "BUTTON" &&
        activeEl.id !== "learn-active-flashcard"
      ) {
        return;
      }
      e.preventDefault();
      flipLearnCard();
    } else if (
      e.key === "Enter" &&
      activeEl &&
      activeEl.id === "learn-active-flashcard"
    ) {
      e.preventDefault();
      flipLearnCard();
    } else if (learnState.fcFlipped) {
      if (e.key === "1") {
        e.preventDefault();
        rateLearnCard("again");
      } else if (e.key === "2") {
        e.preventDefault();
        rateLearnCard("good");
      } else if (e.key === "3") {
        e.preventDefault();
        rateLearnCard("easy");
      }
    }
  });
})();

// =========================================================
// Part 4: Memory Tricks (4-Tier Priority, Sub-Mode, Hints & Recall Modal)
// =========================================================

// Strict 4-Tier Classifier:
// 1 = Non-Delivery SO | 2 = Priority BO | 3 = Priority Only | 4 = BO Only
// Regular villages (priority = 0) & Unverified (priority = -1) return null.
function classifyMnemonicRecord(row) {
  if (!row || isUnverifiedRecord(row)) return null;
  if (isSelfParentOfficeRow(row.Address, row.Office)) return null;

  const ot = detectOfficeType(row.Address);
  const isPrio = Number(row.priority) >= 1;

  if (ot === "SO" || ot === "HO") {
    return {
      rank: 1,
      tier: "non_delivery_so",
      badge: "🏢 ND-SO",
      cls: "is-ndso",
    };
  }
  if (ot === "BO" && isPrio) {
    return {
      rank: 2,
      tier: "priority_bo",
      badge: "📮⚡ Priority BO",
      cls: "is-priobo",
    };
  }
  if (!ot && isPrio) {
    return {
      rank: 3,
      tier: "priority_only",
      badge: "⚡ Priority",
      cls: "is-prio",
    };
  }
  if (ot === "BO") {
    return { rank: 4, tier: "bo_only", badge: "📮 BO", cls: "is-bo" };
  }
  return null;
}

function getEligibleMnemonicRecordsForOffice(officeName) {
  const offLower = String(officeName || "")
    .trim()
    .toLowerCase();
  if (!offLower || !Array.isArray(cachedPostOffices)) return [];

  const list = [];
  for (let i = 0; i < cachedPostOffices.length; i++) {
    const r = cachedPostOffices[i];
    if (
      String(r.Office || "")
        .trim()
        .toLowerCase() !== offLower
    ) {
      continue;
    }
    const meta = classifyMnemonicRecord(r);
    if (!meta) continue;
    list.push({ record: r, ...meta });
  }

  list.sort(
    (a, b) =>
      a.rank - b.rank ||
      String(a.record.Address || "").localeCompare(
        String(b.record.Address || "")
      )
  );
  return list;
}

function pickMnemonicScriptText(hiText, romText) {
  const hi = String(hiText || "").trim();
  const rom = String(romText || "").trim();
  if (learnState.mnemonicScript === "rom") return rom || hi;
  return hi || rom;
}

function getMnemonicScriptLabel() {
  return learnState.mnemonicScript === "rom" ? "Hinglish" : "हिंदी";
}

function getMnemonicDisplayForRecord(row) {
  if (!row || !classifyMnemonicRecord(row)) {
    return {
      hasAny: false,
      hasFrontHint: false,
      hookText: "",
      clueText: "",
      mascotText: "",
      pack: null,
      hook: null,
    };
  }
  const found =
    typeof getOfficeMnemonicForRecord === "function"
      ? getOfficeMnemonicForRecord(row)
      : null;
  if (!found || !found.pack) {
    return {
      hasAny: false,
      hasFrontHint: false,
      hookText: "",
      clueText: "",
      mascotText: "",
      pack: null,
      hook: null,
    };
  }
  const { pack, hook } = found;
  const hookText = hook ? pickMnemonicScriptText(hook.hi, hook.rom) : "";
  const clueText = hook
    ? pickMnemonicScriptText(hook.clue_hi, hook.clue_rom)
    : "";
  const mascotText = pickMnemonicScriptText(pack.mascot_hi, pack.mascot_rom);
  const hasFrontHint = Boolean(clueText);
  const hasAny = Boolean(hookText || mascotText);
  return { hasAny, hasFrontHint, hookText, clueText, mascotText, pack, hook };
}

function speakMnemonicText(rawText) {
  if (!("speechSynthesis" in window)) {
    return showToast("Voice playback is not supported on this browser.");
  }
  const clean = String(rawText || "").trim();
  if (!clean) return;
  window.speechSynthesis.cancel();

  const hasDevanagari = /[\u0900-\u097F]/.test(clean);
  const utter = new SpeechSynthesisUtterance(
    hasDevanagari ? clean : formatTextForPostalTTS(clean)
  );
  const voices = window.speechSynthesis.getVoices();
  if (hasDevanagari) {
    const hiVoice = voices.find((v) =>
      String(v.lang || "")
        .toLowerCase()
        .startsWith("hi")
    );
    if (hiVoice) utter.voice = hiVoice;
    utter.lang = "hi-IN";
  } else if (
    typeof preferredIndianVoice !== "undefined" &&
    preferredIndianVoice
  ) {
    utter.voice = preferredIndianVoice;
  } else {
    utter.lang = "en-IN";
  }
  utter.rate = 0.92;
  window.speechSynthesis.speak(utter);
}

// --- FLASHCARD HINT & BACK TRICK + QUIZ MISTAKE HOOK ---
function buildFlashcardBackMnemonicInnerHTML(row, mnDisplay) {
  const mainText = mnDisplay.hookText || mnDisplay.mascotText;
  const scriptLbl = getMnemonicScriptLabel();
  const safeIdJs = escapeForOnclick(row.id);
  const safeOffJs = escapeForOnclick(row.Office || "");

  return `
    <div class="mn-fc-back-head">
      <span class="mn-fc-back-title">💡 Memory Trick</span>
      <div class="mn-fc-back-actions">
        <button
          type="button"
          class="mn-mini-chip-btn"
          onclick="event.stopPropagation(); toggleMnemonicScript()"
          title="Switch between हिंदी and Hinglish"
        >${scriptLbl}</button>
        <button
          type="button"
          class="mn-mini-chip-btn"
          onclick="event.stopPropagation(); speakMnemonicText('${escapeForOnclick(
            mainText
          )}')"
          title="Listen to trick"
          aria-label="Listen to trick"
        >🔊</button>
        <button
          type="button"
          class="mn-mini-chip-btn is-story"
          onclick="event.stopPropagation(); jumpToRecordStoryFromLearn('${safeIdJs}', '${safeOffJs}')"
          title="Read mini-story for this address"
        >📖 Story</button>
      </div>
    </div>
    <div class="mn-fc-back-text">${escapeHTML(mainText)}</div>
  `;
}

function buildQuizMistakeMnemonicHTML(row, mnDisplay) {
  const mainText = mnDisplay.hookText || mnDisplay.mascotText;
  const scriptLbl = getMnemonicScriptLabel();
  return `
    <div class="mn-quiz-hook-wrap" data-mn-quiz-po-id="${escapeHTML(row.id)}">
      <div class="mn-quiz-hook-head">
        <span>💡 Memory Trick</span>
        <button
          type="button"
          class="mn-mini-chip-btn"
          onclick="toggleMnemonicScript()"
        >${scriptLbl}</button>
      </div>
      <div class="mn-quiz-hook-text">${escapeHTML(mainText)}</div>
    </div>`;
}

function renderFlashcardFrontHintBox() {
  const box = document.getElementById("learn-fc-hint-box");
  const btn = document.getElementById("learn-fc-hint-btn");
  const rec = learnState.fcCurrentRecord;
  if (!box || !rec) return;

  if (learnState.fcHintStage === 0) {
    box.classList.add("hidden");
    box.innerHTML = "";
    btn?.classList.remove("is-active");
    requestAnimationFrame(syncFlashcardBodyScrollability);
    return;
  }

  const mn = getMnemonicDisplayForRecord(rec);
  if (!mn.hasFrontHint) {
    box.classList.add("hidden");
    box.innerHTML = "";
    btn?.classList.remove("is-active");
    return;
  }

  btn?.classList.add("is-active");
  const scriptLbl = getMnemonicScriptLabel();
  const canRevealFull = Boolean(mn.hookText || mn.mascotText);

  if (learnState.fcHintStage === 1 || !canRevealFull) {
    box.innerHTML = `
      <div class="mn-fc-hint-row">
        <span class="mn-fc-hint-label">💡 Clue (No Spoiler)</span>
        <button type="button" class="mn-mini-chip-btn" onclick="event.stopPropagation(); toggleMnemonicScript()">${scriptLbl}</button>
      </div>
      <div class="mn-fc-hint-text">${escapeHTML(mn.clueText)}</div>
      ${
        canRevealFull
          ? `<button
        type="button"
        class="mn-fc-reveal-full-btn"
        onclick="event.stopPropagation(); revealFullFlashcardMnemonicHint()"
      >Still blank? Reveal full trick →</button>`
          : ""
      }
    `;
  } else {
    const fullText = mn.hookText || mn.mascotText;
    box.innerHTML = `
      <div class="mn-fc-hint-row">
        <span class="mn-fc-hint-label">💡 Full Memory Trick</span>
        <button type="button" class="mn-mini-chip-btn" onclick="event.stopPropagation(); toggleMnemonicScript()">${scriptLbl}</button>
      </div>
      <div class="mn-fc-hint-text">${escapeHTML(fullText)}</div>
    `;
  }

  box.classList.remove("hidden");
  requestAnimationFrame(syncFlashcardBodyScrollability);
}

function toggleFlashcardMnemonicHint() {
  const rec = learnState.fcCurrentRecord;
  if (!rec) return;
  const mn = getMnemonicDisplayForRecord(rec);
  if (!mn.hasFrontHint) return;
  const canRevealFull = Boolean(mn.hookText || mn.mascotText);

  if (learnState.fcHintStage === 0) {
    learnState.fcHintStage = 1;
  } else if (learnState.fcHintStage === 1 && canRevealFull) {
    learnState.fcHintStage = 2;
  } else {
    learnState.fcHintStage = 0;
  }
  if (navigator.vibrate) navigator.vibrate(15);
  renderFlashcardFrontHintBox();
}

function revealFullFlashcardMnemonicHint() {
  learnState.fcHintStage = 2;
  if (navigator.vibrate) navigator.vibrate(15);
  renderFlashcardFrontHintBox();
}

function toggleMnemonicScript() {
  learnState.mnemonicScript = learnState.mnemonicScript === "hi" ? "rom" : "hi";
  try {
    localStorage.setItem(LEARN_MNEMONIC_SCRIPT_KEY, learnState.mnemonicScript);
  } catch (_) {}

  if (navigator.vibrate) navigator.vibrate(14);

  // Live-refresh every currently mounted mnemonic surface without losing state
  if (
    learnState.activeTab === "learn" &&
    learnState.learnSubMode === "tricks"
  ) {
    renderLearnTricksPanel();
  }
  if (learnState.fcCurrentRecord) {
    if (learnState.fcHintStage > 0) renderFlashcardFrontHintBox();
    const backBox = document.getElementById("learn-fc-back-mnemonic");
    if (backBox) {
      const mn = getMnemonicDisplayForRecord(learnState.fcCurrentRecord);
      if (mn.hasAny) {
        backBox.innerHTML = buildFlashcardBackMnemonicInnerHTML(
          learnState.fcCurrentRecord,
          mn
        );
      }
    }
  }
  const quizHookWrap = document.querySelector(
    "#quiz-feedback-note .mn-quiz-hook-wrap"
  );
  if (quizHookWrap) {
    const poId = quizHookWrap.getAttribute("data-mn-quiz-po-id");
    const rec = (cachedPostOffices || []).find(
      (r) => String(r.id) === String(poId)
    );
    if (rec) {
      const mn = getMnemonicDisplayForRecord(rec);
      if (mn.hasAny) {
        const temp = document.createElement("div");
        temp.innerHTML = buildQuizMistakeMnemonicHTML(rec, mn);
        if (temp.firstElementChild) {
          quizHookWrap.replaceWith(temp.firstElementChild);
        }
      }
    }
  }
  if (
    document
      .getElementById("mnemonic-recall-modal-overlay")
      ?.classList.contains("show")
  ) {
    renderMnemonicRecallModalBody();
  }
}

// =========================================================
// Part 5: Superadmin Mnemonics AI Generator & Editor Modal
// =========================================================

const mnemonicEditorState = {
  officeId: null,
  officeName: "",
  pin: "",
  eligibleItems: [],
  existingPack: null,
  stories: [],
  itemHooks: {},
  isBusy: false,
  initialSnapshot: "",
  manualPanelOpen: false,
  manualPasteMode: "full", // 'full' | 'missing_only'
};

function getMnemonicEditorSnapshot() {
  syncMnemonicEditorDraftFromDom();
  const mascot_hi = (
    document.getElementById("mn-ed-mascot-hi")?.value || ""
  ).trim();
  const mascot_rom = (
    document.getElementById("mn-ed-mascot-rom")?.value || ""
  ).trim();
  const border_trap_hi = (
    document.getElementById("mn-ed-trap-hi")?.value || ""
  ).trim();
  const border_trap_rom = (
    document.getElementById("mn-ed-trap-rom")?.value || ""
  ).trim();

  const stories = (mnemonicEditorState.stories || []).map((s) => ({
    title_hi: String(s.title_hi || "").trim(),
    title_rom: String(s.title_rom || "").trim(),
    text_hi: String(s.text_hi || "").trim(),
    text_rom: String(s.text_rom || "").trim(),
    item_ids: Array.isArray(s.item_ids)
      ? Array.from(new Set(s.item_ids.map(String))).sort()
      : [],
  }));

  const hooks = {};
  Object.keys(mnemonicEditorState.itemHooks || {})
    .sort()
    .forEach((k) => {
      const h = mnemonicEditorState.itemHooks[k];
      if (!h) return;
      const hi = String(h.hi || "").trim();
      const rom = String(h.rom || "").trim();
      const clue_hi = String(h.clue_hi || "").trim();
      const clue_rom = String(h.clue_rom || "").trim();
      if (hi || rom || clue_hi || clue_rom) {
        hooks[k] = { hi, rom, clue_hi, clue_rom };
      }
    });

  return JSON.stringify({
    mascot_hi,
    mascot_rom,
    border_trap_hi,
    border_trap_rom,
    stories,
    hooks,
  });
}

function getMnemonicMissingEligibleItems() {
  return mnemonicEditorState.eligibleItems.filter((e) => {
    const h = mnemonicEditorState.itemHooks[String(e.record.id)];
    return !(h && (String(h.hi || "").trim() || String(h.rom || "").trim()));
  });
}

function syncMnemonicEditorHeaderButtons() {
  const missingBtn = document.getElementById("mn-ai-gen-missing-btn");
  const deleteBtn = document.getElementById("mn-editor-delete-btn");
  const hasExisting = Boolean(mnemonicEditorState.existingPack);
  const missingCount = getMnemonicMissingEligibleItems().length;
  const hasAnyFilled = mnemonicEditorState.eligibleItems.length > missingCount;

  if (missingBtn) {
    const showMissing = hasAnyFilled && missingCount > 0;
    missingBtn.classList.toggle("hidden", !showMissing);
    if (showMissing && !missingBtn.classList.contains("is-loading")) {
      missingBtn.textContent = `➕ Missing (${missingCount})`;
      delete missingBtn.dataset.originalHtml;
    }
  }
  if (deleteBtn) {
    deleteBtn.classList.toggle("hidden", !hasExisting);
  }
  const copyMissingBtn = document.getElementById("mn-copy-missing-prompt-btn");
  if (copyMissingBtn) {
    const showMissingPrompt = hasAnyFilled && missingCount > 0;
    copyMissingBtn.classList.toggle("hidden", !showMissingPrompt);
    if (showMissingPrompt) {
      copyMissingBtn.textContent = `➕ Missing Prompt (${missingCount})`;
    }
  }
}

function openMnemonicEditorModal(officeId, autoRunMode = null) {
  if (!isCurrentUserSuperadmin) {
    return showToast("🚫 Unauthorized action.", "warning");
  }

  const offRec =
    typeof getDeliveryOfficeById === "function"
      ? getDeliveryOfficeById(officeId)
      : null;
  if (!offRec) {
    return showToast("⚠️ Delivery Office not found.", "warning");
  }

  window.ensureModalMounted?.("mnemonic-editor-modal-overlay");

  const eligible = getEligibleMnemonicRecordsForOffice(offRec.office_name);
  if (eligible.length === 0) {
    return showToast(
      `ℹ️ ${offRec.office_name} has no BO, Non-Delivery SO, or Priority addresses yet.`,
      "info"
    );
  }

  const existing = getOfficeMnemonicByOfficeId(offRec.id) || null;

  mnemonicEditorState.officeId = Number(offRec.id);
  mnemonicEditorState.officeName = offRec.office_name;
  mnemonicEditorState.pin = offRec.pin ? String(offRec.pin) : "";
  mnemonicEditorState.eligibleItems = eligible;
  mnemonicEditorState.existingPack = existing;
  mnemonicEditorState.isBusy = false;
  mnemonicEditorState.manualPanelOpen = false;
  mnemonicEditorState.manualPasteMode = "full";

  document.getElementById("mn-manual-panel")?.classList.add("hidden");
  document
    .getElementById("mn-manual-toggle-btn")
    ?.classList.remove("is-active");
  const rawInput = document.getElementById("mn-manual-raw-input");
  if (rawInput) rawInput.value = "";
  document.querySelectorAll("[data-mn-paste-mode]").forEach((btn) => {
    btn.classList.toggle(
      "active",
      btn.getAttribute("data-mn-paste-mode") === "full"
    );
  });

  mnemonicEditorState.stories = Array.isArray(existing?.stories)
    ? existing.stories.map((s) => ({
        title_hi: String(s?.title_hi || ""),
        title_rom: String(s?.title_rom || ""),
        text_hi: String(s?.text_hi || ""),
        text_rom: String(s?.text_rom || ""),
        item_ids: Array.isArray(s?.item_ids) ? s.item_ids.map(String) : [],
      }))
    : [];

  mnemonicEditorState.itemHooks = {};
  if (existing?.item_hooks && typeof existing.item_hooks === "object") {
    Object.keys(existing.item_hooks).forEach((k) => {
      const h = existing.item_hooks[k];
      if (!h || typeof h !== "object") return;
      mnemonicEditorState.itemHooks[String(k)] = {
        hi: String(h.hi || ""),
        rom: String(h.rom || ""),
        clue_hi: String(h.clue_hi || ""),
        clue_rom: String(h.clue_rom || ""),
      };
    });
  }

  const setVal = (id, v) => {
    const el = document.getElementById(id);
    if (el) {
      el.value = v || "";
      window.syncInputClearButton?.(el);
    }
  };

  document.getElementById("mn-editor-title").textContent =
    offRec.office_name || "Edit Memory Tricks";
  document.getElementById("mn-editor-subtitle").textContent = `📍 ${
    mnemonicEditorState.pin || "N/A"
  } • ${eligible.length} eligible (ND-SO / BO / Priority)`;

  setVal("mn-ed-mascot-hi", existing?.mascot_hi || "");
  setVal("mn-ed-mascot-rom", existing?.mascot_rom || "");
  setVal("mn-ed-trap-hi", existing?.border_trap_hi || "");
  setVal("mn-ed-trap-rom", existing?.border_trap_rom || "");

  const saveBtn = document.getElementById("mn-editor-save-btn");
  if (saveBtn) {
    delete saveBtn.dataset.originalHtml;
    setButtonState(
      saveBtn,
      "idle",
      `${DM_ICONS.save}<span>Save Tricks Live</span>`
    );
  }
  const genFullBtn = document.getElementById("mn-ai-gen-full-btn");
  if (genFullBtn) {
    delete genFullBtn.dataset.originalHtml;
    setButtonState(genFullBtn, "idle", "✨ AI Generate All");
  }

  renderMnemonicEditorStories();
  renderMnemonicEditorHooks();
  syncMnemonicEditorHeaderButtons();
  mnemonicEditorState.initialSnapshot = getMnemonicEditorSnapshot();

  const scrollEl = document.getElementById("mn-editor-scroll");
  if (scrollEl) scrollEl.scrollTop = 0;

  document
    .getElementById("mnemonic-editor-modal-overlay")
    ?.classList.add("show");

  if (autoRunMode === "missing_only") {
    setTimeout(() => generateOfficeMnemonicsWithAI("missing_only"), 120);
  }
}

function closeMnemonicEditorModal(force = false) {
  const overlay = document.getElementById("mnemonic-editor-modal-overlay");
  if (!overlay || !overlay.classList.contains("show")) return;

  if (!force) {
    if (mnemonicEditorState.isBusy) {
      showToast("⏳ Please wait for the current action to finish.", "info");
      return;
    }
    if (
      mnemonicEditorState.initialSnapshot &&
      getMnemonicEditorSnapshot() !== mnemonicEditorState.initialSnapshot
    ) {
      showCustomConfirm(
        "Discard Unsaved Tricks?",
        "You have unsaved edits or AI-generated tricks for this office. Close without saving?",
        "Discard",
        () => closeMnemonicEditorModal(true),
        { tone: "danger" }
      );
      return;
    }
  }

  overlay.classList.remove("show");
  mnemonicEditorState.isBusy = false;
  mnemonicEditorState.initialSnapshot = "";
}

function syncMnemonicEditorDraftFromDom() {
  const storyCards = document.querySelectorAll(
    "#mn-ed-stories-list .mn-ed-story-card"
  );
  if (storyCards.length > 0) {
    const nextStories = [];
    storyCards.forEach((card) => {
      const idx = Number(card.getAttribute("data-story-idx"));
      const prevIds = Array.isArray(mnemonicEditorState.stories[idx]?.item_ids)
        ? [...mnemonicEditorState.stories[idx].item_ids]
        : [];
      nextStories.push({
        title_hi: card.querySelector(".mn-ed-st-title-hi")?.value || "",
        title_rom: card.querySelector(".mn-ed-st-title-rom")?.value || "",
        text_hi: card.querySelector(".mn-ed-st-text-hi")?.value || "",
        text_rom: card.querySelector(".mn-ed-st-text-rom")?.value || "",
        item_ids: prevIds,
      });
    });
    mnemonicEditorState.stories = nextStories;
  }

  const hookCards = document.querySelectorAll(
    "#mn-ed-hooks-list .mn-ed-hook-card"
  );
  if (hookCards.length > 0) {
    hookCards.forEach((card) => {
      const poId = card.getAttribute("data-hook-id");
      if (!poId) return;
      const hi = card.querySelector(".mn-ed-hk-hi")?.value || "";
      const rom = card.querySelector(".mn-ed-hk-rom")?.value || "";
      const clueHi = card.querySelector(".mn-ed-hk-clue-hi")?.value || "";
      const clueRom = card.querySelector(".mn-ed-hk-clue-rom")?.value || "";

      if (hi.trim() || rom.trim() || clueHi.trim() || clueRom.trim()) {
        mnemonicEditorState.itemHooks[poId] = {
          hi,
          rom,
          clue_hi: clueHi,
          clue_rom: clueRom,
        };
      } else {
        delete mnemonicEditorState.itemHooks[poId];
      }
    });
  }
}

function renderMnemonicEditorStories() {
  const container = document.getElementById("mn-ed-stories-list");
  if (!container) return;

  const stories = mnemonicEditorState.stories;
  if (stories.length === 0) {
    container.innerHTML = `<div class="mn-ed-empty">No mini-stories yet. Tap <b>✨ AI Generate All</b> or <b>➕ Story</b>.</div>`;
    return;
  }

  const eligible = mnemonicEditorState.eligibleItems;

  container.innerHTML = stories
    .map((st, idx) => {
      const selectedSet = new Set((st.item_ids || []).map(String));
      const chipsHtml = eligible
        .map((e) => {
          const idStr = String(e.record.id);
          const isSel = selectedSet.has(idStr);
          return `<button
            type="button"
            class="mn-ed-link-chip ${isSel ? "is-selected" : ""}"
            onclick="toggleMnemonicStoryItem(${idx}, '${escapeForOnclick(
            idStr
          )}', this)"
          >${escapeHTML(e.record.Address)}</button>`;
        })
        .join("");

      return `
        <div class="mn-ed-story-card" data-story-idx="${idx}">
          <div class="mn-ed-card-head">
            <span class="mn-scene-badge">Scene ${idx + 1}</span>
            <button
              type="button"
              class="staff-remove-btn"
              onclick="removeMnemonicStoryEditorCard(${idx})"
            >✕ Remove</button>
          </div>
          <div class="mn-ed-two-col">
            <input type="text" class="mn-ed-input mn-ed-st-title-hi" placeholder="Scene title (हिंदी)" value="${escapeHTML(
              st.title_hi
            )}" autocomplete="off" />
            <input type="text" class="mn-ed-input mn-ed-st-title-rom" placeholder="Scene title (Hinglish)" value="${escapeHTML(
              st.title_rom
            )}" autocomplete="off" />
          </div>
          <textarea class="mn-ed-textarea mn-ed-st-text-hi" placeholder="Mini-story in हिंदी (pure English words in Roman)...">${escapeHTML(
            st.text_hi
          )}</textarea>
          <textarea class="mn-ed-textarea mn-ed-st-text-rom" placeholder="Matching mini-story in Hinglish...">${escapeHTML(
            st.text_rom
          )}</textarea>
          <div class="mn-ed-links-label">Linked addresses (tap to toggle):</div>
          <div class="mn-ed-link-chips">${chipsHtml}</div>
        </div>`;
    })
    .join("");
}

function addMnemonicStoryEditorCard() {
  syncMnemonicEditorDraftFromDom();
  mnemonicEditorState.stories.push({
    title_hi: "",
    title_rom: "",
    text_hi: "",
    text_rom: "",
    item_ids: [],
  });
  renderMnemonicEditorStories();
}

function removeMnemonicStoryEditorCard(idx) {
  syncMnemonicEditorDraftFromDom();
  mnemonicEditorState.stories.splice(idx, 1);
  renderMnemonicEditorStories();
}

function toggleMnemonicStoryItem(storyIdx, poIdStr, chipEl) {
  const st = mnemonicEditorState.stories[storyIdx];
  if (!st) return;
  const id = String(poIdStr);
  const pos = st.item_ids.indexOf(id);
  if (pos > -1) {
    st.item_ids.splice(pos, 1);
    chipEl?.classList.remove("is-selected");
  } else {
    st.item_ids.push(id);
    chipEl?.classList.add("is-selected");
  }
}

function renderMnemonicEditorHooks() {
  const container = document.getElementById("mn-ed-hooks-list");
  if (!container) return;

  const eligible = mnemonicEditorState.eligibleItems;
  container.innerHTML = eligible
    .map((e) => {
      const idStr = String(e.record.id);
      const h = mnemonicEditorState.itemHooks[idStr] || {
        hi: "",
        rom: "",
        clue_hi: "",
        clue_rom: "",
      };
      const hasHook = Boolean(h.hi.trim() || h.rom.trim());

      return `
        <div class="mn-ed-hook-card ${
          hasHook ? "" : "is-missing"
        }" data-hook-id="${escapeHTML(idStr)}">
          <div class="mn-ed-card-head">
            <strong style="font-size:13px; color:var(--text);">${escapeHTML(
              e.record.Address
            )}</strong>
            <span class="mn-tier-pill ${e.cls}">${e.badge}</span>
          </div>
          <input type="text" class="mn-ed-input mn-ed-hk-hi" placeholder="1-line hook (हिंदी, English words in Roman)" value="${escapeHTML(
            h.hi
          )}" autocomplete="off" />
          <input type="text" class="mn-ed-input mn-ed-hk-rom" placeholder="1-line hook (Hinglish)" value="${escapeHTML(
            h.rom
          )}" autocomplete="off" />
          <div class="mn-ed-two-col">
            <input type="text" class="mn-ed-input mn-ed-hk-clue-hi" placeholder="No-spoiler clue (हिंदी)" value="${escapeHTML(
              h.clue_hi
            )}" autocomplete="off" />
            <input type="text" class="mn-ed-input mn-ed-hk-clue-rom" placeholder="No-spoiler clue (Hinglish)" value="${escapeHTML(
              h.clue_rom
            )}" autocomplete="off" />
          </div>
        </div>`;
    })
    .join("");
}

async function generateOfficeMnemonicsWithAI(mode = "full") {
  if (!isCurrentUserSuperadmin || mnemonicEditorState.isBusy) return;
  if (
    !(await ensureOnline("Connect to internet to generate tricks with AI."))
  ) {
    return;
  }

  syncMnemonicEditorDraftFromDom();

  const isMissingOnly = mode === "missing_only";
  const targetEntries = isMissingOnly
    ? getMnemonicMissingEligibleItems()
    : mnemonicEditorState.eligibleItems;

  if (targetEntries.length === 0) {
    return showToast(
      "✅ All eligible addresses already have memory hooks!",
      "info"
    );
  }

  const activeBtn = document.getElementById(
    isMissingOnly ? "mn-ai-gen-missing-btn" : "mn-ai-gen-full-btn"
  );
  const otherBtn = document.getElementById(
    isMissingOnly ? "mn-ai-gen-full-btn" : "mn-ai-gen-missing-btn"
  );
  const saveBtn = document.getElementById("mn-editor-save-btn");

  mnemonicEditorState.isBusy = true;
  if (otherBtn) otherBtn.disabled = true;
  if (saveBtn) saveBtn.disabled = true;
  setButtonState(
    activeBtn,
    "loading",
    isMissingOnly ? "Generating..." : "Generating AI..."
  );

  try {
    await ensureSupabaseReady();

    const nearby = getPhysicallyNearbyOffices(
      mnemonicEditorState.officeName,
      mnemonicEditorState.pin,
      5
    ).map((n) => ({ office: n.office, pin: n.pin }));

    const payload = {
      mode: isMissingOnly ? "missing_only" : "full",
      officeName: mnemonicEditorState.officeName,
      pin: mnemonicEditorState.pin,
      items: targetEntries.map((e) => ({
        id: String(e.record.id),
        address: e.record.Address,
        tier: e.tier,
      })),
      nearbyOffices: nearby,
      existing: {
        mascot_hi:
          document.getElementById("mn-ed-mascot-hi")?.value.trim() || "",
        mascot_rom:
          document.getElementById("mn-ed-mascot-rom")?.value.trim() || "",
      },
    };

    const { data, error } = await supabaseClient.functions.invoke(
      "generate-office-mnemonics",
      { body: payload }
    );

    if (error) {
      let msg = error.message || "AI generation failed.";
      try {
        const errBody = await error.context?.json();
        if (errBody?.error) msg = errBody.error;
      } catch (_) {}
      throw new Error(msg);
    }

    const gen = data?.data;
    if (!gen || typeof gen !== "object") {
      throw new Error(data?.error || "Empty AI response.");
    }

    applyGeneratedMnemonicDraft(gen, isMissingOnly);
    const truncated = Number(data?.truncatedCount || 0);
    if (truncated > 0) {
      showToast(
        `✨ Draft ready! ${truncated} more ${
          truncated === 1 ? "address" : "addresses"
        } left — tap ➕ Missing next.`,
        "info"
      );
    } else {
      showToast(
        "✨ Draft generated! Review and tap Save Tricks Live.",
        "success"
      );
    }
  } catch (err) {
    showToast("❌ " + (err?.message || "AI generation failed."), "error");
  } finally {
    mnemonicEditorState.isBusy = false;
    setButtonState(activeBtn, "idle");
    if (otherBtn) otherBtn.disabled = false;
    if (saveBtn) saveBtn.disabled = false;
    syncMnemonicEditorHeaderButtons();
  }
}

function applyGeneratedMnemonicDraft(gen, isMissingOnly = false) {
  if (!gen || typeof gen !== "object") {
    throw new Error("Empty AI response.");
  }

  const setValIf = (id, val, force) => {
    const el = document.getElementById(id);
    if (!el) return;
    if (force || !el.value.trim()) {
      el.value = String(val || "").trim();
      window.syncInputClearButton?.(el);
    }
  };

  setValIf("mn-ed-mascot-hi", gen.mascot_hi, !isMissingOnly);
  setValIf("mn-ed-mascot-rom", gen.mascot_rom, !isMissingOnly);
  if (!isMissingOnly) {
    setValIf("mn-ed-trap-hi", gen.border_trap_hi || "", true);
    setValIf("mn-ed-trap-rom", gen.border_trap_rom || "", true);
  }

  const validIds = new Set(
    mnemonicEditorState.eligibleItems.map((e) => String(e.record.id))
  );
  const incomingStories = (Array.isArray(gen.stories) ? gen.stories : []).map(
    (s) => ({
      title_hi: String(s?.title_hi || "").trim(),
      title_rom: String(s?.title_rom || "").trim(),
      text_hi: String(s?.text_hi || "").trim(),
      text_rom: String(s?.text_rom || "").trim(),
      item_ids: (Array.isArray(s?.item_ids) ? s.item_ids : [])
        .map(String)
        .filter((id) => validIds.has(id)),
    })
  );

  if (isMissingOnly) {
    mnemonicEditorState.stories = [
      ...mnemonicEditorState.stories,
      ...incomingStories,
    ];
  } else {
    mnemonicEditorState.stories = incomingStories;
    mnemonicEditorState.itemHooks = {};
  }

  let matchedHooksCount = 0;
  if (gen.item_hooks && typeof gen.item_hooks === "object") {
    Object.keys(gen.item_hooks).forEach((k) => {
      const idStr = String(k);
      if (!validIds.has(idStr)) return;
      const h = gen.item_hooks[k];
      if (!h || typeof h !== "object") return;
      const hi = String(h.hi || "").trim();
      const rom = String(h.rom || "").trim();
      const clue_hi = String(h.clue_hi || "").trim();
      const clue_rom = String(h.clue_rom || "").trim();
      mnemonicEditorState.itemHooks[idStr] = {
        hi,
        rom,
        clue_hi,
        clue_rom,
      };
      if (hi || rom || clue_hi || clue_rom) matchedHooksCount++;
    });
  }

  renderMnemonicEditorStories();
  renderMnemonicEditorHooks();
  syncMnemonicEditorHeaderButtons();

  return {
    storiesCount: incomingStories.length,
    matchedHooksCount,
    totalEligible: mnemonicEditorState.eligibleItems.length,
  };
}

function toggleMnemonicManualPanel() {
  const panel = document.getElementById("mn-manual-panel");
  const toggleBtn = document.getElementById("mn-manual-toggle-btn");
  if (!panel) return;

  const willOpen = panel.classList.contains("hidden");
  mnemonicEditorState.manualPanelOpen = willOpen;
  panel.classList.toggle("hidden", !willOpen);
  toggleBtn?.classList.toggle("is-active", willOpen);
  syncMnemonicEditorHeaderButtons();
  if (navigator.vibrate) navigator.vibrate(14);
}

function setMnemonicManualPasteMode(mode) {
  const next = mode === "missing_only" ? "missing_only" : "full";
  mnemonicEditorState.manualPasteMode = next;
  document.querySelectorAll("[data-mn-paste-mode]").forEach((btn) => {
    btn.classList.toggle(
      "active",
      btn.getAttribute("data-mn-paste-mode") === next
    );
  });
  if (navigator.vibrate) navigator.vibrate(12);
}

function buildOfficeMnemonicPromptText(mode = "full") {
  const isMissingOnly = mode === "missing_only";
  const targetEntries = isMissingOnly
    ? getMnemonicMissingEligibleItems()
    : mnemonicEditorState.eligibleItems;

  if (!Array.isArray(targetEntries) || targetEntries.length === 0) {
    return "";
  }

  const officeName = mnemonicEditorState.officeName || "";
  const pin = mnemonicEditorState.pin || "";
  const pinLast3 = /^\d{6}$/.test(pin) ? pin.slice(-3) : pin;

  const nearbyOffices = getPhysicallyNearbyOffices(officeName, pin, 5);
  const nearbyText =
    nearbyOffices.length > 0
      ? nearbyOffices
          .map((n) => `- ${n.office}${n.pin ? ` (PIN ${n.pin})` : ""}`)
          .join("\n")
      : "None provided.";

  const itemsListText = targetEntries
    .map(
      (e, idx) =>
        `${idx + 1}. id="${String(e.record.id)}" | address="${String(
          e.record.Address || ""
        ).trim()}" | tier="${e.tier}"`
    )
    .join("\n");

  const existingMascotHi = (
    document.getElementById("mn-ed-mascot-hi")?.value || ""
  ).trim();
  const existingMascotRom = (
    document.getElementById("mn-ed-mascot-rom")?.value || ""
  ).trim();

  const modeInstruction =
    isMissingOnly && (existingMascotHi || existingMascotRom)
      ? `MODE: MISSING_ONLY.
You MUST reuse this existing SO Mascot & PIN anchor (do NOT invent a new mascot):
- mascot_hi: "${existingMascotHi}"
- mascot_rom: "${existingMascotRom}"
Generate ONLY new mini-stories (3 to 5 addresses per story) covering the newly added addresses listed below, and item_hooks for EVERY id listed below. Set border_trap_hi and border_trap_rom to null.`
      : `MODE: FULL.
Create a catchy SO Mascot + last-3-PIN anchor ("${
          pinLast3 || pin || "N/A"
        }"), chunked mini-stories (3 to 5 addresses per story, strictly respecting the input priority order: non_delivery_so -> priority_bo -> priority_only -> bo_only so highest-priority items appear in Scene 1), an optional border trap warning if any address name sounds similar to a nearby SO, and item_hooks for EVERY id listed below.`;

  return `You are a creative Hindi memory coach helping India Post mail sorters memorize which Branch Offices (BO), Non-Delivery SOs, and Priority localities belong under a specific Delivery Post Office.

Target Delivery Office: "${officeName}" (PIN: ${
    pin || "N/A"
  }, last 3 digits: "${pinLast3 || "N/A"}")

Nearby Neighbor Delivery Offices (for checking confusing border names):
${nearbyText}

Addresses to memorize (ALREADY sorted in strict priority order: non_delivery_so -> priority_bo -> priority_only -> bo_only):
${itemsListText}

${modeInstruction}

CRITICAL LANGUAGE & STYLE RULES:
1. For ALL "_hi" fields (Devanagari Hindi):
   - Write natural, funny, simple spoken Hindi in Devanagari script.
   - IMPORTANT: Write ALL pure English words in Roman English script — NEVER transliterate English words into Devanagari!
     * GOOD: "अदालत में case चल रहा है — 300-series का पहला office!", "ground में notice मिला", "ticket लेकर market गए"
     * BAD: "केस", "सीरीज़", "ऑफिस", "ग्राउंड", "नोटिस", "टिकट", "मार्केट"
   - Always include the exact English address name in parentheses next to its Hindi sound-alike (e.g., "खास भूल (Bhuelikhas BO)", "शेर (Sherwa BO)").
2. For ALL "_rom" fields (Hinglish):
   - Write the exact same meaning in clean, easy-to-read Roman Hinglish.
   - Always include the exact English address name in parentheses next to its Hinglish sound-alike (e.g., "Adalat (Adalhat 302) mein Sher (Sherwa BO) jaisa judge hai.").
3. Mini-Stories ("stories" array):
   - Group 3 to 5 addresses per story (never cram 8+ into one story).
   - Keep each story 2 to 3 crisp sentences max, visually funny and vivid, always featuring the SO mascot.
   - Every item id from the list above MUST appear in at least one story's "item_ids" array (as strings matching the exact input id).
4. Individual 1-Line Recall Hooks ("item_hooks" object, keyed by exact string id):
   - "hi" & "rom": Short 8–16 word punchy recall hook linking that address directly to the SO mascot + last 3 PIN digits.
   - "clue_hi" & "clue_rom": SPOILER-FREE 4–8 word cue for the FRONT of a flashcard. MUST NEVER mention the Delivery Office name ("${officeName}"), the SO mascot word, or the PIN code! Give only the address's own wordplay/scene trigger (e.g., "याद करो: 'खास भूल' वाला notice" / "Yaad karo: 'khas bhool' wala notice").
5. Border Trap ("border_trap_hi" / "border_trap_rom"):
   - Only include if an address genuinely sounds similar to one of the nearby SOs or could be easily confused; otherwise return null.
6. Return ONLY valid JSON matching this exact schema (no markdown, no commentary):
{
  "mascot_hi": "string",
  "mascot_rom": "string",
  "border_trap_hi": "string or null",
  "border_trap_rom": "string or null",
  "stories": [
    {
      "title_hi": "short scene title",
      "title_rom": "short scene title in Hinglish",
      "text_hi": "2-3 sentence mini-story in Devanagari (pure English words in Roman)",
      "text_rom": "matching 2-3 sentence mini-story in Hinglish",
      "item_ids": ["123", "456"]
    }
  ],
  "item_hooks": {
    "123": {
      "hi": "1-line hook in Devanagari (pure English words in Roman)",
      "rom": "1-line hook in Hinglish",
      "clue_hi": "spoiler-free front clue (NO SO name/mascot/PIN)",
      "clue_rom": "spoiler-free front clue in Hinglish (NO SO name/mascot/PIN)"
    }
  }
}`;
}

async function copyTextWithFallback(text) {
  if (!text) return false;
  if (
    navigator.clipboard &&
    typeof navigator.clipboard.writeText === "function"
  ) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch (_) {}
  }

  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(ta);
    return Boolean(ok);
  } catch (_) {
    return false;
  }
}

async function copyOfficeMnemonicPrompt(mode = "full") {
  syncMnemonicEditorDraftFromDom();
  const isMissingOnly = mode === "missing_only";
  if (isMissingOnly && getMnemonicMissingEligibleItems().length === 0) {
    return showToast("✅ All eligible addresses already have hooks!", "info");
  }

  const promptText = buildOfficeMnemonicPromptText(
    isMissingOnly ? "missing_only" : "full"
  );
  if (!promptText) {
    return showToast("⚠️ No eligible addresses to build prompt.", "warning");
  }

  const copied = await copyTextWithFallback(promptText);
  setMnemonicManualPasteMode(isMissingOnly ? "missing_only" : "full");

  if (copied) {
    showToast(
      isMissingOnly
        ? "📋 Missing prompt copied! Paste AI answer below."
        : "📋 Full prompt copied! Paste AI answer below.",
      "success"
    );
  } else {
    const rawInput = document.getElementById("mn-manual-raw-input");
    if (rawInput) {
      rawInput.value = promptText;
      rawInput.focus();
      rawInput.select();
    }
    showToast(
      "⚠️ Auto-copy blocked — prompt placed in box to copy.",
      "warning"
    );
  }
}

async function pasteMnemonicClipboardIntoInput() {
  const rawInput = document.getElementById("mn-manual-raw-input");
  if (!rawInput) return;

  if (
    navigator.clipboard &&
    typeof navigator.clipboard.readText === "function"
  ) {
    try {
      const clipText = await navigator.clipboard.readText();
      if (clipText && clipText.trim()) {
        rawInput.value = clipText.trim();
        if (navigator.vibrate) navigator.vibrate(14);
        showToast("📥 Pasted from clipboard!", "info");
        return;
      }
    } catch (_) {}
  }

  rawInput.focus();
  showToast("Tap & hold inside the box to paste.", "info");
}

function parseRawMnemonicAiResponse(rawText) {
  let cleaned = String(rawText || "")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2018\u2019]/g, "'")
    .trim();

  if (!cleaned) {
    throw new Error("Paste the AI response first.");
  }

  // Extract fenced block if present, otherwise strip surrounding fences
  const fenceMatch = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenceMatch && fenceMatch[1]) {
    cleaned = fenceMatch[1].trim();
  } else {
    cleaned = cleaned
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```$/i, "")
      .trim();
  }

  let parsed = null;
  try {
    parsed = JSON.parse(cleaned);
  } catch (_) {
    const objMatch = cleaned.match(/\{[\s\S]*\}/);
    if (objMatch) {
      try {
        parsed = JSON.parse(objMatch[0]);
      } catch (innerErr) {
        throw new Error(
          `Could not parse JSON (${innerErr?.message || "invalid format"}).`
        );
      }
    }
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("Response must be a JSON object.");
  }

  const candidate =
    parsed.data &&
    typeof parsed.data === "object" &&
    !Array.isArray(parsed.data) &&
    (Array.isArray(parsed.data.stories) ||
      (parsed.data.item_hooks && typeof parsed.data.item_hooks === "object"))
      ? parsed.data
      : parsed;

  const hasStories =
    Array.isArray(candidate.stories) && candidate.stories.length > 0;
  const hasHooks =
    Boolean(candidate.item_hooks) &&
    typeof candidate.item_hooks === "object" &&
    !Array.isArray(candidate.item_hooks) &&
    Object.keys(candidate.item_hooks).length > 0;
  const hasMascot = Boolean(
    String(candidate.mascot_hi || "").trim() ||
      String(candidate.mascot_rom || "").trim()
  );

  if (!hasStories && !hasHooks && !hasMascot) {
    throw new Error("JSON is missing stories, item_hooks, and mascot fields.");
  }

  return candidate;
}

function applyPastedMnemonicResponse() {
  if (mnemonicEditorState.isBusy) return;
  syncMnemonicEditorDraftFromDom();

  const rawInput = document.getElementById("mn-manual-raw-input");
  const rawVal = rawInput?.value || "";

  let parsed;
  try {
    parsed = parseRawMnemonicAiResponse(rawVal);
  } catch (err) {
    return showToast("❌ " + (err?.message || "Invalid AI response."), "error");
  }

  const isMissingOnly = mnemonicEditorState.manualPasteMode === "missing_only";

  try {
    const summary = applyGeneratedMnemonicDraft(parsed, isMissingOnly);

    if (rawInput) rawInput.value = "";
    mnemonicEditorState.manualPanelOpen = false;
    document.getElementById("mn-manual-panel")?.classList.add("hidden");
    document
      .getElementById("mn-manual-toggle-btn")
      ?.classList.remove("is-active");

    const scrollEl = document.getElementById("mn-editor-scroll");
    if (scrollEl) scrollEl.scrollTop = 0;

    if (navigator.vibrate) navigator.vibrate(20);
    showToast(
      `⚡ Auto-filled ${summary.storiesCount} scenes & ${summary.matchedHooksCount}/${summary.totalEligible} hooks! Tap Save Tricks Live.`,
      "success"
    );
  } catch (err) {
    showToast("❌ " + (err?.message || "Could not apply response."), "error");
  }
}

async function saveOfficeMnemonicFromEditor() {
  if (!isCurrentUserSuperadmin || mnemonicEditorState.isBusy) return;
  if (!(await ensureOnline("Connect to internet to save memory tricks."))) {
    return;
  }

  syncMnemonicEditorDraftFromDom();

  const mascotHi = (
    document.getElementById("mn-ed-mascot-hi")?.value || ""
  ).trim();
  const mascotRom = (
    document.getElementById("mn-ed-mascot-rom")?.value || ""
  ).trim();
  const trapHi = (document.getElementById("mn-ed-trap-hi")?.value || "").trim();
  const trapRom = (
    document.getElementById("mn-ed-trap-rom")?.value || ""
  ).trim();

  if (!mascotHi && !mascotRom) {
    return showToast(
      "⚠️ Enter an SO Mascot & PIN anchor (or tap AI Generate All).",
      "warning"
    );
  }

  const cleanStories = mnemonicEditorState.stories
    .map((s) => ({
      title_hi: String(s.title_hi || "").trim(),
      title_rom: String(s.title_rom || "").trim(),
      text_hi: String(s.text_hi || "").trim(),
      text_rom: String(s.text_rom || "").trim(),
      item_ids: Array.isArray(s.item_ids)
        ? Array.from(new Set(s.item_ids.map(String)))
        : [],
    }))
    .filter((s) => s.text_hi || s.text_rom);

  const cleanHooks = {};
  Object.keys(mnemonicEditorState.itemHooks).forEach((k) => {
    const h = mnemonicEditorState.itemHooks[k];
    if (!h) return;
    const hi = String(h.hi || "").trim();
    const rom = String(h.rom || "").trim();
    const clueHi = String(h.clue_hi || "").trim();
    const clueRom = String(h.clue_rom || "").trim();
    if (hi || rom || clueHi || clueRom) {
      cleanHooks[String(k)] = {
        hi,
        rom,
        clue_hi: clueHi,
        clue_rom: clueRom,
      };
    }
  });

  const saveBtn = document.getElementById("mn-editor-save-btn");
  mnemonicEditorState.isBusy = true;
  setButtonState(saveBtn, "loading", "Saving...");

  try {
    await ensureSupabaseReady();
    const { data, error } = await supabaseClient.rpc(
      "superadmin_save_office_mnemonic",
      {
        p_office_id: mnemonicEditorState.officeId,
        p_mascot_hi: mascotHi,
        p_mascot_rom: mascotRom,
        p_border_trap_hi: trapHi || null,
        p_border_trap_rom: trapRom || null,
        p_stories: cleanStories,
        p_item_hooks: cleanHooks,
      }
    );
    if (error) throw error;

    if (data && typeof upsertLocalOfficeMnemonic === "function") {
      upsertLocalOfficeMnemonic(data);
    }
    if (typeof scheduleSyncMetaCatchup === "function") {
      scheduleSyncMetaCatchup("office_mnemonics");
    }

    setButtonState(saveBtn, "success", "Published!");
    showToast(
      `✅ Tricks saved live for ${mnemonicEditorState.officeName}!`,
      "success"
    );

    setTimeout(() => {
      closeMnemonicEditorModal(true);
      setButtonState(
        saveBtn,
        "idle",
        `${DM_ICONS.save}<span>Save Tricks Live</span>`
      );
    }, 550);
  } catch (err) {
    mnemonicEditorState.isBusy = false;
    setButtonState(
      saveBtn,
      "idle",
      `${DM_ICONS.save}<span>Save Tricks Live</span>`
    );
    showToast("❌ " + (err?.message || "Failed to save tricks."), "error");
  }
}

function confirmDeleteOfficeMnemonic() {
  if (!isCurrentUserSuperadmin || !mnemonicEditorState.officeId) return;
  const offId = mnemonicEditorState.officeId;
  const offName = mnemonicEditorState.officeName;

  showCustomConfirm(
    `Delete Tricks for ${offName}?`,
    "Removes all shared mini-stories and 1-line recall hooks for this office.",
    "Delete Tricks",
    async () => {
      if (!(await ensureOnline("Connect to internet to delete tricks."))) {
        return;
      }
      try {
        await ensureSupabaseReady();
        const { error } = await supabaseClient.rpc(
          "superadmin_delete_office_mnemonic",
          { p_office_id: offId }
        );
        if (error) throw error;

        if (typeof removeLocalOfficeMnemonic === "function") {
          removeLocalOfficeMnemonic(offId);
        }
        if (typeof scheduleSyncMetaCatchup === "function") {
          scheduleSyncMetaCatchup("office_mnemonics");
        }
        closeMnemonicEditorModal(true);
        showToast(`🗑️ Tricks deleted for ${offName}.`, "success");
      } catch (err) {
        showToast("❌ " + (err?.message || "Failed to delete."), "error");
      }
    },
    { tone: "danger" }
  );
}

// --- SUB-MODE SWITCHER (FLASHCARDS | TRICKS) ---
function syncLearnSubModeUI() {
  const isTricks = learnState.learnSubMode === "tricks";

  const tabsEl = document.getElementById("learn-submode-tabs");
  tabsEl?.classList.toggle("is-signup", isTricks);

  const fcBtn = document.getElementById("subtab-learn-flashcards");
  const trBtn = document.getElementById("subtab-learn-tricks");
  if (fcBtn) {
    fcBtn.classList.toggle("active", !isTricks);
    fcBtn.setAttribute("aria-selected", !isTricks ? "true" : "false");
  }
  if (trBtn) {
    trBtn.classList.toggle("active", isTricks);
    trBtn.setAttribute("aria-selected", isTricks ? "true" : "false");
  }

  document
    .getElementById("learn-overview-card")
    ?.classList.toggle("hidden", isTricks);
  document
    .getElementById("learn-fc-controls-wrap")
    ?.classList.toggle("hidden", isTricks);
  document
    .getElementById("learn-subpanel-flashcards")
    ?.classList.toggle("hidden", isTricks);
  document
    .getElementById("learn-subpanel-tricks")
    ?.classList.toggle("hidden", !isTricks);
}

function switchLearnSubMode(mode, silent = false) {
  const next = mode === "tricks" ? "tricks" : "flashcards";
  if (next === "tricks" && learnState.fcActive) {
    exitFlashcardSession(true);
  }
  learnState.learnSubMode = next;
  syncLearnSubModeUI();

  if (!silent && navigator.vibrate) navigator.vibrate(15);

  if (next === "tricks") {
    renderLearnTricksPanel();
  } else {
    renderLearnOverview(true);
    renderLearnFilterChips();
    if (learnState.fcActive && !learnState.fcCurrentRecord) {
      loadNextFlashcard("none");
    }
  }
}

function jumpToRecordStoryFromLearn(recordId, officeName) {
  if (!officeName) return;

  const applyJump = () => {
    if (learnState.fcActive) exitFlashcardSession(true);
    if (learnState.officeScope !== officeName) {
      resetLearnFlashcardDeck();
    }
    learnState.officeScope = officeName;
    learnState.categoryFilter = LEARN_DEFAULT_CATEGORY;
    learnState.learnSubMode = "tricks";

    const offRec =
      typeof getDeliveryOfficeByName === "function"
        ? getDeliveryOfficeByName(officeName)
        : null;
    const pack = offRec ? getOfficeMnemonicByOfficeId(offRec.id) : null;
    const stories = Array.isArray(pack?.stories) ? pack.stories : [];
    const foundIdx = stories.findIndex(
      (s) =>
        Array.isArray(s.item_ids) &&
        s.item_ids.map(String).includes(String(recordId))
    );
    learnState.tricksFocusStoryIdx = foundIdx;
    learnState.tricksRecallTest = false;

    if (learnState.activeTab !== "learn") {
      switchLearnTab("learn");
    } else {
      renderLearnOverview();
      renderLearnFilterChips();
      syncLearnSubModeUI();
      renderLearnTricksPanel();
    }

    if (foundIdx >= 0) {
      setTimeout(() => {
        const card = document.getElementById(`mn-story-card-${foundIdx}`);
        card?.scrollIntoView({ behavior: "smooth", block: "center" });
      }, 80);
    }
  };

  if (learnState.quiz.active && typeof confirmExitQuiz === "function") {
    confirmExitQuiz(applyJump);
    return;
  }
  applyJump();
}

// --- RECALL TEST BLANKING HELPERS ---
function escapeRegExpForMnemonic(str) {
  return String(str || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function renderStoryTextHTML(rawText, linkedAddresses, recallTestMode) {
  const text = String(rawText || "");
  if (!text) return "";

  const variantSet = new Set();
  (Array.isArray(linkedAddresses) ? linkedAddresses : []).forEach((addr) => {
    const full = String(addr || "").trim();
    if (full.length >= 2) variantSet.add(full);
    const base = stripBoSuffixForEnvelope(full);
    if (base && base.length >= 3 && base.toLowerCase() !== full.toLowerCase()) {
      variantSet.add(base);
    }
  });

  const names = Array.from(variantSet).sort((a, b) => b.length - a.length);
  if (names.length === 0) return escapeHTML(text);

  const rx = new RegExp(names.map(escapeRegExpForMnemonic).join("|"), "gi");
  const isAsciiAlnum = (ch) => Boolean(ch && /[A-Za-z0-9]/.test(ch));

  let out = "";
  let lastPos = 0;
  let match;
  while ((match = rx.exec(text)) !== null) {
    const matched = match[0];
    const start = match.index;
    const end = start + matched.length;
    const prevCh = start > 0 ? text[start - 1] : "";
    const nextCh = end < text.length ? text[end] : "";

    if (
      (isAsciiAlnum(matched[0]) && isAsciiAlnum(prevCh)) ||
      (isAsciiAlnum(matched[matched.length - 1]) && isAsciiAlnum(nextCh))
    ) {
      rx.lastIndex = start + 1;
      continue;
    }

    if (start > lastPos) {
      out += escapeHTML(text.slice(lastPos, start));
    }
    if (recallTestMode) {
      out += `<button type="button" class="mn-blank-pill" data-reveal="${escapeHTML(
        matched
      )}" onclick="revealMnemonicBlank(this)">Tap to reveal</button>`;
    } else {
      out += `<strong class="mn-addr-highlight">${escapeHTML(
        matched
      )}</strong>`;
    }
    lastPos = end;
  }

  if (lastPos < text.length) {
    out += escapeHTML(text.slice(lastPos));
  }
  return out;
}

function revealMnemonicBlank(btnEl) {
  if (!btnEl) return;
  const revealed = btnEl.classList.toggle("is-revealed");
  const val = btnEl.getAttribute("data-reveal") || "";
  btnEl.textContent = revealed ? val : "Tap to reveal";
  if (navigator.vibrate) navigator.vibrate(12);
}

function toggleTricksRecallTest(enabled) {
  learnState.tricksRecallTest = Boolean(enabled);
  if (navigator.vibrate) navigator.vibrate(15);
  renderLearnTricksPanel();
}

function speakActiveOfficeStories() {
  if (!isSingleOfficeLearnScope()) return;
  const pack = getOfficeMnemonicByName(learnState.officeScope);
  if (!pack) return;
  const parts = [];
  const mascot = pickMnemonicScriptText(pack.mascot_hi, pack.mascot_rom);
  if (mascot) parts.push(mascot);
  const stories = Array.isArray(pack.stories) ? pack.stories : [];
  stories.forEach((s, idx) => {
    const t = pickMnemonicScriptText(s.title_hi, s.title_rom);
    const body = pickMnemonicScriptText(s.text_hi, s.text_rom);
    if (body) parts.push(`Scene ${idx + 1}. ${t ? t + ". " : ""}${body}`);
  });
  speakMnemonicText(parts.join(" "));
}

// --- TRICKS PANEL RENDERER (ALL-OFFICES SHEET & SINGLE-SO VIEW) ---
function renderLearnTricksPanel() {
  const stage = document.getElementById("learn-tricks-stage");
  if (!stage) return;

  const isHi = learnState.mnemonicScript !== "rom";
  const scriptToggleHtml = `
    <div class="mn-script-switch" role="group" aria-label="Mnemonic language script">
      <button type="button" class="mn-script-opt ${
        isHi ? "active" : ""
      }" onclick="if(learnState.mnemonicScript!=='hi') toggleMnemonicScript()">हिंदी</button>
      <button type="button" class="mn-script-opt ${
        !isHi ? "active" : ""
      }" onclick="if(learnState.mnemonicScript!=='rom') toggleMnemonicScript()">Hinglish</button>
    </div>`;

  // MODE 1: ALL OFFICES -> MASCOT & PIN CHEAT SHEET
  if (!isSingleOfficeLearnScope()) {
    const offices = (
      Array.isArray(cachedDeliveryOffices) ? cachedDeliveryOffices : []
    )
      .filter((d) => d && !d.is_home_hub)
      .sort((a, b) =>
        String(a.office_name || "").localeCompare(String(b.office_name || ""))
      );

    let readyCount = 0;
    let eligibleOfficeCount = 0;
    const cardsHtml = offices
      .map((d) => {
        const eligible = getEligibleMnemonicRecordsForOffice(d.office_name);
        if (eligible.length === 0) return "";
        eligibleOfficeCount++;
        const pack = getOfficeMnemonicByOfficeId(d.id);
        const hooks = pack?.item_hooks || {};
        const covered = eligible.filter((e) =>
          Boolean(hooks[String(e.record.id)])
        ).length;
        const missing = eligible.length - covered;
        if (pack) readyCount++;

        const mascotText = pack
          ? pickMnemonicScriptText(pack.mascot_hi, pack.mascot_rom)
          : "";
        const pinLast3 = /^\d{6}$/.test(String(d.pin || ""))
          ? String(d.pin).slice(-3)
          : String(d.pin || "");
        const safeOffJs = escapeForOnclick(d.office_name);

        const statusPill = pack
          ? missing > 0
            ? `<span class="mn-cov-pill is-partial">${covered}/${eligible.length}</span>`
            : `<span class="mn-cov-pill is-done">✓ ${covered}/${eligible.length}</span>`
          : `<span class="mn-cov-pill">0/${eligible.length}</span>`;

        return `
          <div class="dm-surface mn-so-summary-card" onclick="setLearnOfficeScope('${safeOffJs}')">
            <div class="mn-so-summary-top">
              <div class="mn-so-summary-name">
                <span>🏢 ${escapeHTML(d.office_name)}</span>
                ${
                  pinLast3
                    ? `<span class="mn-pin-chip">${escapeHTML(pinLast3)}</span>`
                    : ""
                }
              </div>
              <div style="display:flex; align-items:center; gap:6px;">
                ${statusPill}
                ${
                  isCurrentUserSuperadmin
                    ? `<button
                         type="button"
                         class="mn-mini-chip-btn"
                         onclick="event.stopPropagation(); openMnemonicEditorModal(${Number(
                           d.id
                         )})"
                         title="Generate or edit tricks for ${escapeHTML(
                           d.office_name
                         )}"
                       >${pack ? "✏️" : "✨"}</button>`
                    : ""
                }
              </div>
            </div>
            <div class="mn-so-summary-mascot ${pack ? "" : "is-empty"}">
              ${
                mascotText
                  ? escapeHTML(mascotText)
                  : "No memory tricks added yet — tap to view BO & Priority list"
              }
            </div>
          </div>`;
      })
      .join("");

    stage.innerHTML = `
      <div class="mn-toolbar-row">
        <div class="mn-toolbar-title">
          <strong>🗺️ SO Mascots &amp; PIN Sheet</strong>
          <span>${readyCount} / ${eligibleOfficeCount} offices ready • Tap any SO for stories</span>
        </div>
        ${scriptToggleHtml}
      </div>
      <div class="mn-so-sheet-list">
        ${
          cardsHtml ||
          `<div class="list-empty" style="margin:0;">No Delivery Offices loaded yet.</div>`
        }
      </div>
    `;
    return;
  }

  // MODE 2: SPECIFIC DELIVERY SO -> MASCOT, BORDER TRAP, MINI-STORIES & 1-LINE HOOKS
  const officeName = learnState.officeScope;
  const offRec =
    typeof getDeliveryOfficeByName === "function"
      ? getDeliveryOfficeByName(officeName)
      : null;
  const eligible = getEligibleMnemonicRecordsForOffice(officeName);
  const pack = offRec ? getOfficeMnemonicByOfficeId(offRec.id) : null;
  const hooksMap = pack?.item_hooks || {};
  const missingItems = eligible.filter((e) => !hooksMap[String(e.record.id)]);
  const byId = new Map(eligible.map((e) => [String(e.record.id), e]));

  const superadminBarHtml =
    isCurrentUserSuperadmin && offRec
      ? `<div class="mn-admin-bar">
           <button
             type="button"
             class="dm-btn dm-btn-primary dm-btn-sm"
             style="flex: 1"
             onclick="openMnemonicEditorModal(${Number(offRec.id)})"
           >${
             pack ? "✏️ Edit / AI Regenerate" : "✨ Generate Tricks with AI"
           }</button>
           ${
             pack && missingItems.length > 0
               ? `<button
                    type="button"
                    class="dm-btn dm-btn-secondary dm-btn-sm"
                    onclick="openMnemonicEditorModal(${Number(
                      offRec.id
                    )}, 'missing_only')"
                  >➕ ${missingItems.length} New</button>`
               : ""
           }
         </div>`
      : "";

  if (!pack) {
    const eligibleChipsHtml = eligible
      .map(
        (e) =>
          `<span class="mn-tier-pill ${e.cls}">${e.badge} • ${escapeHTML(
            e.record.Address
          )}</span>`
      )
      .join("");

    stage.innerHTML = `
      ${superadminBarHtml}
      <div class="dm-surface mn-empty-card">
        <div style="font-size: 30px; margin-bottom: 6px;">📖</div>
        <strong>No Memory Tricks for ${escapeHTML(officeName)} yet</strong>
        <p>${
          eligible.length
        } high-priority addresses (ND-SO, BO &amp; ⚡ Priority) are ready to memorize.</p>
        ${
          eligible.length > 0
            ? `<div class="mn-eligible-preview">${eligibleChipsHtml}</div>`
            : ""
        }
        <button
          type="button"
          class="dm-btn dm-btn-secondary dm-btn-sm"
          style="margin-top: 12px;"
          onclick="switchLearnSubMode('flashcards')"
        >🃏 Practice Flashcards Instead</button>
      </div>`;
    return;
  }

  const mascotText = pickMnemonicScriptText(pack.mascot_hi, pack.mascot_rom);
  const borderTrapText = pickMnemonicScriptText(
    pack.border_trap_hi,
    pack.border_trap_rom
  );
  const stories = Array.isArray(pack.stories) ? pack.stories : [];
  const recallOn = Boolean(learnState.tricksRecallTest);
  const pinStr = offRec?.pin ? String(offRec.pin) : "";

  const storiesHtml = stories
    .map((st, idx) => {
      const title = pickMnemonicScriptText(st.title_hi, st.title_rom);
      const body = pickMnemonicScriptText(st.text_hi, st.text_rom);
      const ids = Array.isArray(st.item_ids) ? st.item_ids.map(String) : [];
      const linkedEntries = ids.map((id) => byId.get(id)).filter(Boolean);
      const linkedNames = linkedEntries.map((e) => e.record.Address);
      const isFocused = idx === learnState.tricksFocusStoryIdx;

      const chipsHtml = linkedEntries
        .map(
          (e) =>
            `<span class="mn-story-chip ${e.cls}">${escapeHTML(
              e.record.Address
            )}</span>`
        )
        .join("");
      const storyBodyHtml = renderStoryTextHTML(body, linkedNames, recallOn);
      const fallbackBlankChipsHtml =
        recallOn &&
        !storyBodyHtml.includes("mn-blank-pill") &&
        linkedEntries.length > 0
          ? `<div class="mn-story-chips">${linkedEntries
              .map(
                (e) =>
                  `<button type="button" class="mn-blank-pill" data-reveal="${escapeHTML(
                    e.record.Address
                  )}" onclick="revealMnemonicBlank(this)">Tap to reveal</button>`
              )
              .join("")}</div>`
          : "";

      return `
        <div id="mn-story-card-${idx}" class="dm-surface mn-story-card ${
        isFocused ? "is-focused" : ""
      }">
          <div class="mn-story-head">
            <span class="mn-scene-badge">Scene ${idx + 1}</span>
            <strong class="mn-story-title">${escapeHTML(
              title || `Story ${idx + 1}`
            )}</strong>
            <button
              type="button"
              class="learn-speak-btn"
              style="width:30px; height:30px; font-size:13px;"
              onclick="speakMnemonicText('${escapeForOnclick(
                `${title ? title + ". " : ""}${body}`
              )}')"
              title="Listen to Scene ${idx + 1}"
              aria-label="Listen to Scene ${idx + 1}"
            >🔊</button>
          </div>
          <div class="mn-story-text">${storyBodyHtml}</div>
          ${
            !recallOn && chipsHtml
              ? `<div class="mn-story-chips">${chipsHtml}</div>`
              : fallbackBlankChipsHtml
          }
        </div>`;
    })
    .join("");

  const hooksHtml = eligible
    .map((e) => {
      const h = hooksMap[String(e.record.id)];
      const hookText = h ? pickMnemonicScriptText(h.hi, h.rom) : "";
      const clueText = h ? pickMnemonicScriptText(h.clue_hi, h.clue_rom) : "";
      const safeHookJs = escapeForOnclick(hookText);

      return `
        <div class="mn-hook-row">
          <div class="mn-hook-row-top">
            <strong>${escapeHTML(e.record.Address)}</strong>
            <span class="mn-tier-pill ${e.cls}">${e.badge}</span>
          </div>
          ${
            hookText
              ? recallOn
                ? `<div class="mn-hook-recall-wrap">
                     ${
                       clueText
                         ? `<span class="mn-hook-clue">Clue: ${escapeHTML(
                             clueText
                           )}</span>`
                         : ""
                     }
                     <button type="button" class="mn-blank-pill" data-reveal="${escapeHTML(
                       hookText
                     )}" onclick="revealMnemonicBlank(this)">Tap to reveal trick</button>
                   </div>`
                : `<div class="mn-hook-text-row">
                     <span>${escapeHTML(hookText)}</span>
                     <button type="button" class="mn-mini-chip-btn" onclick="speakMnemonicText('${safeHookJs}')" title="Listen">🔊</button>
                   </div>`
              : `<div class="mn-hook-missing">No 1-line hook yet</div>`
          }
        </div>`;
    })
    .join("");

  stage.innerHTML = `
    ${superadminBarHtml}

    <div class="mn-toolbar-row">
      <button
        type="button"
        class="mn-mini-chip-btn"
        onclick="setLearnOfficeScope('all')"
      >‹ All SOs</button>
      <div style="display:flex; align-items:center; gap:6px;">
        <button
          type="button"
          class="mn-mini-chip-btn"
          onclick="speakActiveOfficeStories()"
          title="Listen to all scenes"
        >🔊 Listen</button>
        ${scriptToggleHtml}
      </div>
    </div>

    <div class="dm-surface mn-mascot-hero">
      <div class="mn-mascot-kicker">
        <span>🏢 ${escapeHTML(officeName)}</span>
        ${
          pinStr
            ? `<span class="mn-pin-chip">📍 ${escapeHTML(pinStr)}</span>`
            : ""
        }
      </div>
      <div class="mn-mascot-text">${escapeHTML(mascotText)}</div>
      <div class="mn-recall-toggle-row">
        <div>
          <strong>👁️ Recall Test Mode</strong>
          <span>Hide addresses in stories &amp; tap blanks to check memory</span>
        </div>
        <label class="dm-toggle-switch learn-mini-toggle">
          <input
            type="checkbox"
            ${recallOn ? "checked" : ""}
            onchange="toggleTricksRecallTest(this.checked)"
          />
          <span class="dm-toggle-slider"></span>
        </label>
      </div>
    </div>

    ${
      borderTrapText
        ? `<div class="mn-border-trap-box">
             <strong>⚠️ Border Trap Alert</strong>
             <div>${escapeHTML(borderTrapText)}</div>
           </div>`
        : ""
    }

    ${
      storiesHtml
        ? `<div class="mn-section-label">📖 Mini-Stories (${stories.length} ${
            stories.length === 1 ? "Scene" : "Scenes"
          })</div>
           <div class="mn-stories-list">${storiesHtml}</div>`
        : ""
    }

    <div class="mn-section-label">💡 1-Line Recall Hooks (${
      eligible.length
    } Priority &amp; BOs)</div>
    <div class="dm-surface mn-hooks-card">${hooksHtml}</div>

    <div class="mn-bottom-ctas">
      <button
        type="button"
        class="dm-btn dm-btn-secondary"
        style="flex: 1"
        onclick="switchLearnSubMode('flashcards')"
      >🃏 Flashcards</button>
      <button
        type="button"
        class="dm-btn dm-btn-primary"
        style="flex: 1"
        onclick="switchLearnTab('quiz')"
      >⚡ Quiz This SO</button>
    </div>
  `;
}

// --- QUICK-RECALL MODAL (USED BY SEARCH & DIRECTORY FLOATING BAR) ---
let activeMnemonicRecallRecord = null;

function openMnemonicRecallModal(recordId) {
  if (typeof closeAllDirectoryActionTrays === "function") {
    closeAllDirectoryActionTrays();
  }
  const rec = (cachedPostOffices || []).find(
    (r) => String(r.id) === String(recordId)
  );
  if (!rec) return showToast("⚠️ Address not found.", "warning");

  window.ensureModalMounted?.("mnemonic-recall-modal-overlay");
  activeMnemonicRecallRecord = rec;
  renderMnemonicRecallModalBody();

  document
    .getElementById("mnemonic-recall-modal-overlay")
    ?.classList.add("show");
  if (navigator.vibrate) navigator.vibrate(15);
}

function closeMnemonicRecallModal() {
  document
    .getElementById("mnemonic-recall-modal-overlay")
    ?.classList.remove("show");
  activeMnemonicRecallRecord = null;
}

function renderMnemonicRecallModalBody() {
  const rec = activeMnemonicRecallRecord;
  if (!rec) return;

  const titleEl = document.getElementById("mn-recall-title");
  const subEl = document.getElementById("mn-recall-subtitle");
  const scriptBtn = document.getElementById("mn-recall-script-btn");
  const bodyEl = document.getElementById("mn-recall-body");

  if (titleEl) titleEl.textContent = rec.Address || "Memory Trick";
  if (subEl) {
    subEl.textContent = `🏢 ${rec.Office || "N/A"} • 📍 ${rec.Pin || "N/A"}`;
  }
  if (scriptBtn) scriptBtn.textContent = getMnemonicScriptLabel();
  if (!bodyEl) return;

  const mn = getMnemonicDisplayForRecord(rec);
  const tierMeta = classifyMnemonicRecord(rec);

  if (!mn.hasAny) {
    const offRec =
      typeof getDeliveryOfficeByName === "function"
        ? getDeliveryOfficeByName(rec.Office)
        : null;
    bodyEl.innerHTML = `
      <div class="list-empty" style="margin:0; padding: 24px 14px; gap: 10px;">
        <span>No memory trick saved for <b>${escapeHTML(
          rec.Address
        )}</b> yet.</span>
        ${
          isCurrentUserSuperadmin && offRec
            ? `<button type="button" class="dm-btn dm-btn-primary dm-btn-sm" onclick="closeMnemonicRecallModal(); openMnemonicEditorModal(${Number(
                offRec.id
              )})">✨ Generate Tricks for ${escapeHTML(rec.Office)}</button>`
            : ""
        }
      </div>`;
    return;
  }

  const stories = Array.isArray(mn.pack?.stories) ? mn.pack.stories : [];
  const matchingStory = stories.find(
    (s) =>
      Array.isArray(s.item_ids) &&
      s.item_ids.map(String).includes(String(rec.id))
  );
  const storyTitle = matchingStory
    ? pickMnemonicScriptText(matchingStory.title_hi, matchingStory.title_rom)
    : "";
  const storyText = matchingStory
    ? pickMnemonicScriptText(matchingStory.text_hi, matchingStory.text_rom)
    : "";

  const mainHook = mn.hookText || mn.mascotText;

  bodyEl.innerHTML = `
    ${
      tierMeta
        ? `<div style="margin-bottom:8px;"><span class="mn-tier-pill ${tierMeta.cls}">${tierMeta.badge}</span></div>`
        : ""
    }
    <div class="mn-recall-hook-card">
      <div class="mn-recall-card-head">
        <span>💡 1-Line Recall Hook</span>
        <button type="button" class="mn-mini-chip-btn" onclick="speakMnemonicText('${escapeForOnclick(
          mainHook
        )}')">🔊 Listen</button>
      </div>
      <div class="mn-recall-hook-text">${escapeHTML(mainHook)}</div>
    </div>

    ${
      mn.mascotText
        ? `<div class="mn-recall-mascot-box">
             <strong>🎯 ${escapeHTML(rec.Office)} Mascot</strong>
             <div>${escapeHTML(mn.mascotText)}</div>
           </div>`
        : ""
    }

    ${
      storyText
        ? `<div class="mn-recall-story-box">
             <strong>📖 ${escapeHTML(storyTitle || "Mini-Story Scene")}</strong>
             <div>${renderStoryTextHTML(storyText, [rec.Address], false)}</div>
           </div>`
        : ""
    }
  `;
}

function openSoTricksFromRecallModal() {
  const rec = activeMnemonicRecallRecord;
  if (!rec) return;
  closeMnemonicRecallModal();
  if (typeof switchDashboardView === "function") {
    switchDashboardView("learn");
  }
  setTimeout(() => {
    jumpToRecordStoryFromLearn(rec.id, rec.Office);
  }, 40);
}

function onOfficeMnemonicsUpdated() {
  if (
    document.getElementById("view-learn")?.classList.contains("active") &&
    learnState.activeTab === "learn"
  ) {
    if (learnState.learnSubMode === "tricks") {
      renderLearnTricksPanel();
    } else if (learnState.fcCurrentRecord && learnState.fcHistoryIndex >= 0) {
      const curEntry = learnState.fcHistory[learnState.fcHistoryIndex];
      if (curEntry) {
        const wasFlipped = learnState.fcFlipped;
        const prevHintStage = learnState.fcHintStage;
        renderFlashcardEntry(curEntry, "none");
        if (wasFlipped) {
          learnState.fcFlipped = true;
          document
            .getElementById("learn-active-flashcard")
            ?.classList.add("is-flipped");
          updateFlashcardActionBars();
        } else if (prevHintStage > 0) {
          const mn = getMnemonicDisplayForRecord(learnState.fcCurrentRecord);
          if (mn.hasFrontHint) {
            learnState.fcHintStage =
              prevHintStage === 2 && (mn.hookText || mn.mascotText) ? 2 : 1;
            renderFlashcardFrontHintBox();
          }
        }
      }
    }
  }
  if (
    document
      .getElementById("mnemonic-recall-modal-overlay")
      ?.classList.contains("show")
  ) {
    renderMnemonicRecallModalBody();
  }
}
