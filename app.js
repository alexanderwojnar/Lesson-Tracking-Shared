/* global SEED_ROSTER, SEED_LESSONS, SEED_GENERATED_AT */

(function () {
  "use strict";

  const STORAGE_KEY = "cadet-night-tracker:v1";

  const RANK_OPTIONS = ["REC", "CDT", "LCPL", "CPL", "SGT", "CUO", "WO2", "WO1"];
  const RANK_SORT = { WO1: 1, WO2: 2, CUO: 3, SGT: 4, CPL: 5, LCPL: 6, CDT: 7, REC: 8 };
  const CADET_LESSON_LISTS = ["basic", "complex"];

  const GROUPS = [
    { key: "recruits", title: "Recruits", pillClass: "recruit" },
    { key: "cadets_basic", title: "Cadets (Basic)", pillClass: "cadet" },
    { key: "cadets_complex", title: "Cadets (Complex)", pillClass: "cadet" },
    { key: "ncos", title: "NCOs", pillClass: "nco" },
  ];

  const REQUIRED_LESSON_COUNTS = {
    c1acty11: 2,
    c1acty31: 2,
    c1amil12: 2,
    c1amil14: 2,
    c1amil22: 2,
    c1amil23: 2,
    c1amil29: 2,
    c1alam13: 2,
    c1aadm11: 2,
    c1acty12: 3,
    c1amil21: 3,
  };

  const el = {
    statusText: document.getElementById("statusText"),
    statusMeta: document.getElementById("statusMeta"),

    tabButtons: Array.from(document.querySelectorAll(".tab-btn")),
    tabPanels: {
      night: document.getElementById("tab-night"),
      roster: document.getElementById("tab-roster"),
      lessons: document.getElementById("tab-lessons"),
      progress: document.getElementById("tab-progress"),
      backup: document.getElementById("tab-backup"),
    },

    termSelect: document.getElementById("termSelect"),
    weekSelect: document.getElementById("weekSelect"),
    prevWeekBtn: document.getElementById("prevWeekBtn"),
    nextWeekBtn: document.getElementById("nextWeekBtn"),
    markAllPresentBtn: document.getElementById("markAllPresentBtn"),
    exportNightCsvBtn: document.getElementById("exportNightCsvBtn"),
    showInactiveToggle: document.getElementById("showInactiveToggle"),

    nightTables: document.getElementById("nightTables"),

    addCadetForm: document.getElementById("addCadetForm"),
    newRank: document.getElementById("newRank"),
    newName: document.getElementById("newName"),
    rosterTableBody: document.querySelector("#rosterTable tbody"),
    exportRosterCsvBtn: document.getElementById("exportRosterCsvBtn"),

    addLessonForm: document.getElementById("addLessonForm"),
    newLesson: document.getElementById("newLesson"),
    lessonSearch: document.getElementById("lessonSearch"),
    lessonsTableBody: document.querySelector("#lessonsTable tbody"),

    lessonsDatalist: document.getElementById("lessonsDatalist"),

    progressSearch: document.getElementById("progressSearch"),
    progressShowInactiveToggle: document.getElementById("progressShowInactiveToggle"),
    progressTableHead: document.querySelector("#progressTable thead"),
    progressTableBody: document.querySelector("#progressTable tbody"),
    progressMeta: document.getElementById("progressMeta"),

    exportBtn: document.getElementById("exportBtn"),
    importInput: document.getElementById("importInput"),
    resetBtn: document.getElementById("resetBtn"),
    backupInfo: document.getElementById("backupInfo"),
  };

  const ui = {
    tab: "night",
    term: 1,
    week: 1,
    showInactive: false,
    progressShowInactive: true,
  };

  let state = loadState();
  let saveTimer = null;
  let dirtySince = null;

  init();

  function init() {
    initSelectors();
    initTabs();
    initNightEvents();
    initRosterEvents();
    initLessonEvents();
    initProgressEvents();
    initBackupEvents();

    renderAll();
    setStatus("Ready.");
    setMeta();
  }

  function initSelectors() {
    el.termSelect.innerHTML = "";
    el.weekSelect.innerHTML = "";
    for (let t = 1; t <= 4; t++) {
      const opt = document.createElement("option");
      opt.value = String(t);
      opt.textContent = String(t);
      el.termSelect.appendChild(opt);
    }
    for (let w = 1; w <= 12; w++) {
      const opt = document.createElement("option");
      opt.value = String(w);
      opt.textContent = String(w);
      el.weekSelect.appendChild(opt);
    }

    el.termSelect.value = String(ui.term);
    el.weekSelect.value = String(ui.week);
  }

  function initTabs() {
    el.tabButtons.forEach((btn) => {
      btn.addEventListener("click", () => {
        setActiveTab(btn.dataset.tab);
      });
    });
  }

  function initNightEvents() {
    el.termSelect.addEventListener("change", () => {
      ui.term = clampInt(el.termSelect.value, 1, 4);
      renderNightTables();
      setStatus(sessionLabel());
    });
    el.weekSelect.addEventListener("change", () => {
      ui.week = clampInt(el.weekSelect.value, 1, 12);
      renderNightTables();
      setStatus(sessionLabel());
    });

    el.prevWeekBtn.addEventListener("click", () => {
      if (ui.week > 1) ui.week -= 1;
      else if (ui.term > 1) {
        ui.term -= 1;
        ui.week = 12;
      }
      syncTermWeekSelectors();
      renderNightTables();
      setStatus(sessionLabel());
    });

    el.nextWeekBtn.addEventListener("click", () => {
      if (ui.week < 12) ui.week += 1;
      else if (ui.term < 4) {
        ui.term += 1;
        ui.week = 1;
      }
      syncTermWeekSelectors();
      renderNightTables();
      setStatus(sessionLabel());
    });

    el.showInactiveToggle.addEventListener("change", () => {
      ui.showInactive = !!el.showInactiveToggle.checked;
      renderNightTables();
    });

    el.markAllPresentBtn.addEventListener("click", () => {
      const key = sessionKey(ui.term, ui.week);
      const session = getOrInitSession(key);
      const cadets = getVisibleCadets();
      cadets.forEach((c) => {
        const entry = getOrInitEntry(session, c.id);
        entry.attendance = "Present";
        entry.awayReason = "";
      });
      scheduleSave("Marked all present.");
      renderNightTables();
    });

    if (el.exportNightCsvBtn) {
      el.exportNightCsvBtn.addEventListener("click", () => {
        const term = ui.term;
        const week = ui.week;
        const key = sessionKey(term, week);
        const session = getOrInitSession(key);
        const csv = buildNightCsv(term, week, key, session, getVisibleCadets());
        downloadTextFile(`cadet-night-T${term}-W${week}-${localDateStamp()}.csv`, csv, "text/csv;charset=utf-8");
      });
    }

    el.nightTables.addEventListener("change", handleNightChange);
    el.nightTables.addEventListener("input", handleNightInput);
    el.nightTables.addEventListener("click", handleNightClick);
    el.nightTables.addEventListener("keydown", handleNightKeydown);
  }

  function initRosterEvents() {
    if (el.exportRosterCsvBtn) {
      el.exportRosterCsvBtn.addEventListener("click", () => {
        const csv = buildRosterCsv(state.roster || []);
        downloadTextFile(`cadet-roster-${localDateStamp()}.csv`, csv, "text/csv;charset=utf-8");
      });
    }

    el.addCadetForm.addEventListener("submit", (ev) => {
      ev.preventDefault();
      const rank = String(el.newRank.value || "CDT").toUpperCase();
      const name = String(el.newName.value || "").trim();
      if (!name) return;

      const id = nextIdForName(name, state.roster.map((c) => c.id));
      const category = categoryForRank(rank);
      state.roster.push({
        id,
        name,
        rank,
        category,
        active: true,
        cadetLessonList: category === "Cadet" ? "basic" : "",
      });
      el.newName.value = "";
      scheduleSave(`Added ${rank} ${name}.`);
      renderAll();
    });

    el.rosterTableBody.addEventListener("change", (ev) => {
      const target = ev.target;
      const tr = target.closest("tr[data-cadet-id]");
      if (!tr) return;
      const cadetId = tr.dataset.cadetId;
      const cadet = state.roster.find((c) => c.id === cadetId);
      if (!cadet) return;

      if (target.matches("input[data-field='active']")) {
        cadet.active = !!target.checked;
        scheduleSave("Roster updated.");
        renderNightTables();
        return;
      }

      if (target.matches("select[data-field='rank']")) {
        cadet.rank = String(target.value || cadet.rank).toUpperCase();
        cadet.category = categoryForRank(cadet.rank);
        if (cadet.category === "Cadet") cadet.cadetLessonList = cadet.cadetLessonList || "basic";
        else cadet.cadetLessonList = "";
        scheduleSave("Roster updated.");
        renderAll();
        return;
      }

      if (target.matches("select[data-field='cadetLessonList']")) {
        cadet.cadetLessonList = String(target.value || cadet.cadetLessonList || "basic").toLowerCase();
        if (!CADET_LESSON_LISTS.includes(cadet.cadetLessonList)) cadet.cadetLessonList = "basic";
        scheduleSave("Roster updated.");
        renderNightTables();
        return;
      }
    });

    el.rosterTableBody.addEventListener("input", (ev) => {
      const target = ev.target;
      const tr = target.closest("tr[data-cadet-id]");
      if (!tr) return;
      const cadetId = tr.dataset.cadetId;
      const cadet = state.roster.find((c) => c.id === cadetId);
      if (!cadet) return;
      if (target.matches("input[data-field='name']")) {
        cadet.name = String(target.value || "").trimStart();
        scheduleSave("Roster updated.");
        renderNightTables();
      }
    });
  }

  function initLessonEvents() {
    el.addLessonForm.addEventListener("submit", (ev) => {
      ev.preventDefault();
      const lesson = normalizeLesson(el.newLesson.value);
      if (!lesson) return;
      addLessonToList(lesson);
      el.newLesson.value = "";
      renderLessons();
      renderLessonsDatalist();
      scheduleSave("Lesson added.");
    });

    el.lessonSearch.addEventListener("input", () => {
      renderLessons();
    });

    el.lessonsTableBody.addEventListener("click", (ev) => {
      const btn = ev.target.closest("button[data-lesson]");
      if (!btn) return;
      const key = btn.dataset.lessonKey;
      const lesson = btn.dataset.lesson;
      const lessonId = key || lessonKey(lesson);
      if (!lessonId) return;
      state.lessons = (state.lessons || []).filter((l) => lessonKey(l) !== lessonId);
      scheduleSave("Lesson removed.");
      renderLessons();
      renderLessonsDatalist();
    });

    el.lessonsTableBody.addEventListener("focusin", (ev) => {
      const input = ev.target;
      if (!input.matches || !input.matches("input[data-action='editLesson']")) return;
      input.dataset.original = input.value;
    });

    el.lessonsTableBody.addEventListener("keydown", (ev) => {
      const input = ev.target;
      if (!input.matches || !input.matches("input[data-action='editLesson']")) return;
      if (ev.key === "Enter") {
        ev.preventDefault();
        input.blur();
      }
      if (ev.key === "Escape") {
        ev.preventDefault();
        input.value = input.dataset.original || input.value;
        input.blur();
      }
    });

    el.lessonsTableBody.addEventListener("change", (ev) => {
      const input = ev.target;
      if (!input.matches || !input.matches("input[data-action='editLesson']")) return;
      const from = normalizeLesson(input.dataset.original || "");
      const to = normalizeLesson(input.value || "");
      if (!from) {
        input.value = to;
        input.dataset.original = to;
        return;
      }
      if (!to) {
        input.value = from;
        input.dataset.original = from;
        return;
      }

      const changed = renameLessonEverywhere(from, to);
      if (!changed) {
        input.value = from;
        input.dataset.original = from;
        return;
      }

      scheduleSave("Lesson renamed.");
      renderAll();
    });
  }

  function initProgressEvents() {
    if (!el.progressSearch) return;
    if (el.progressShowInactiveToggle) el.progressShowInactiveToggle.checked = ui.progressShowInactive;

    el.progressSearch.addEventListener("input", () => {
      if (ui.tab === "progress") renderProgress();
    });

    if (el.progressShowInactiveToggle) {
      el.progressShowInactiveToggle.addEventListener("change", () => {
        ui.progressShowInactive = !!el.progressShowInactiveToggle.checked;
        if (ui.tab === "progress") renderProgress();
      });
    }
  }

  function initBackupEvents() {
    el.exportBtn.addEventListener("click", () => {
      const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `cadet-tracker-backup-${localDateStamp()}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    });

    el.importInput.addEventListener("change", async () => {
      const file = el.importInput.files && el.importInput.files[0];
      if (!file) return;
      const text = await file.text();
      try {
        const imported = JSON.parse(text);
        state = normalizeImportedState(imported);
        persistState();
        scheduleSave("Imported.");
        renderAll();
      } catch (err) {
        alert("Import failed: invalid JSON or schema.");
        console.error(err);
      } finally {
        el.importInput.value = "";
      }
    });

    el.resetBtn.addEventListener("click", () => {
      const ok = confirm("Reset everything back to the original roster/lessons? This clears your saved data.");
      if (!ok) return;
      localStorage.removeItem(STORAGE_KEY);
      state = loadState(true);
      dirtySince = null;
      renderAll();
      setStatus("Reset to original list.");
      setMeta();
    });
  }

  function setActiveTab(tab) {
    if (!tab || !el.tabPanels[tab]) return;
    ui.tab = tab;
    el.tabButtons.forEach((b) => b.classList.toggle("is-active", b.dataset.tab === tab));
    Object.entries(el.tabPanels).forEach(([k, panel]) => {
      panel.classList.toggle("is-active", k === tab);
    });
    setStatus(tab === "night" ? sessionLabel() : tabLabel(tab));
    if (tab === "progress") renderProgress();
  }

  function tabLabel(tab) {
    if (tab === "roster") return "Roster";
    if (tab === "lessons") return "Lessons";
    if (tab === "progress") return "Progress";
    if (tab === "backup") return "Backup";
    return "Night entry";
  }

  function syncTermWeekSelectors() {
    el.termSelect.value = String(ui.term);
    el.weekSelect.value = String(ui.week);
  }

  function sessionKey(term, week) {
    return `T${term}W${week}`;
  }

  function sessionLabel() {
    return `Term ${ui.term} · Week ${ui.week}`;
  }

  function setStatus(text) {
    el.statusText.textContent = text;
  }

  function setMeta() {
    const rosterCount = state.roster.length;
    const lessonsCount = state.lessons.length;
    const sessionsCount = Object.keys(state.sessions || {}).length;
    const seedAt = typeof SEED_GENERATED_AT === "string" ? `Seed: ${SEED_GENERATED_AT}` : "";
    el.statusMeta.textContent = [seedAt, `${rosterCount} people`, `${lessonsCount} lessons`, `${sessionsCount} nights`]
      .filter(Boolean)
      .join(" · ");
    el.backupInfo.textContent = `${rosterCount} people · ${lessonsCount} lessons · ${sessionsCount} nights saved`;
  }

  function renderAll() {
    renderLessonsDatalist();
    renderNightTables();
    renderRoster();
    renderLessons();
    if (ui.tab === "progress") renderProgress();
    setMeta();
  }

  function renderLessonsDatalist() {
    el.lessonsDatalist.innerHTML = "";
    const lessons = normalizeLessonList(state.lessons || []).sort((a, b) =>
      a.localeCompare(b, undefined, { sensitivity: "base" })
    );
    lessons.forEach((lesson) => {
      const opt = document.createElement("option");
      opt.value = lesson;
      el.lessonsDatalist.appendChild(opt);
    });
  }

  function renderNightTables() {
    const key = sessionKey(ui.term, ui.week);
    const session = getOrInitSession(key);
    const visible = getVisibleCadets();

    el.nightTables.innerHTML = "";
    GROUPS.forEach((group) => {
      const list = visible
        .filter((c) => groupKeyForCadet(c) === group.key)
        .slice()
        .sort(cadetSort);
      el.nightTables.appendChild(renderGroupPanel(group, list, session));
    });
    setMeta();
  }

  function groupKeyForCadet(cadet) {
    const category = cadet.category || categoryForRank(cadet.rank);
    if (category === "Recruit") return "recruits";
    if (category === "Cadet") return cadet.cadetLessonList === "complex" ? "cadets_complex" : "cadets_basic";
    return "ncos";
  }

  function getPlan(session, groupKey) {
    if (!session.plans || typeof session.plans !== "object") session.plans = {};
    if (!Array.isArray(session.plans[groupKey])) session.plans[groupKey] = [];
    session.plans[groupKey] = normalizeLessonList(session.plans[groupKey]);
    return session.plans[groupKey];
  }

  function parseLessonList(text) {
    return normalizeLessonList(String(text || "").split(/[\n,;]+/g));
  }

  function getEffectiveLessons(plan, entry) {
    const planNorm = normalizeLessonList(plan || []);
    const planSet = new Set(planNorm.map((l) => lessonKey(l)));
    const skipped = new Set(normalizeLessonList(entry.skippedLessons || []).map((l) => lessonKey(l)));

    const planVisible = planNorm.filter((l) => !skipped.has(lessonKey(l)));
    const extra = normalizeLessonList(entry.extraLessons || []).filter((l) => !planSet.has(lessonKey(l)));

    return [
      ...planVisible.map((lesson) => ({ lesson, source: "plan" })),
      ...extra.map((lesson) => ({ lesson, source: "extra" })),
    ];
  }

  function renderGroupPanel(group, cadets, session) {
    const panel = document.createElement("div");
    panel.className = "panel";

    const title = document.createElement("div");
    title.className = "night-title";
    const h3 = document.createElement("h3");
    h3.textContent = `${group.title} (${cadets.length})`;
    const meta = document.createElement("div");
    meta.className = "meta";
    const pill = document.createElement("span");
    pill.className = `pill ${group.pillClass}`;
    pill.textContent = group.key === "ncos" ? "NCO" : group.key === "recruits" ? "Recruit" : "Cadet";
    meta.appendChild(pill);
    title.appendChild(h3);
    title.appendChild(meta);

    const planEditor = document.createElement("div");
    planEditor.className = "plan-editor";
    const planId = `plan-${group.key}`;
    const planLabel = document.createElement("label");
    planLabel.setAttribute("for", planId);
    planLabel.textContent = "Teach lesson list (comma or newline separated)";
    const planBox = document.createElement("textarea");
    planBox.id = planId;
    planBox.rows = 2;
    planBox.placeholder = "e.g. C1AMIL11, C1AMIL12";
    planBox.dataset.action = "plan";
    planBox.dataset.groupKey = group.key;
    planBox.value = getPlan(session, group.key).join("\n");
    planEditor.appendChild(planLabel);
    planEditor.appendChild(planBox);

    const wrap = document.createElement("div");
    wrap.className = "table-wrap";

    const table = document.createElement("table");
    table.className = "data-table";
    table.innerHTML = `
      <thead>
        <tr>
          <th>Name</th>
          <th>Attendance</th>
          <th>Away reason</th>
          <th>Lessons</th>
        </tr>
      </thead>
      <tbody></tbody>
    `;
    const tbody = table.querySelector("tbody");

    cadets.forEach((cadet) => {
      const entry = getOrInitEntry(session, cadet.id);
      tbody.appendChild(renderNightRow(cadet, entry, session));
    });

    wrap.appendChild(table);
    panel.appendChild(title);
    panel.appendChild(planEditor);
    panel.appendChild(wrap);
    return panel;
  }

  function renderNightRow(cadet, entry, session) {
    const tr = document.createElement("tr");
    tr.dataset.cadetId = cadet.id;
    if ((entry.attendance || "Present") === "Away") tr.classList.add("row-away");

    const nameTd = document.createElement("td");
    nameTd.className = "cell-name";
    nameTd.textContent = `${cadet.rank} ${cadet.name}`;

    const attendanceTd = document.createElement("td");
    const attendanceSelect = document.createElement("select");
    attendanceSelect.className = "inline-select";
    attendanceSelect.dataset.field = "attendance";
    attendanceSelect.dataset.cadetId = cadet.id;
    ["Present", "Away"].forEach((v) => {
      const opt = document.createElement("option");
      opt.value = v;
      opt.textContent = v;
      attendanceSelect.appendChild(opt);
    });
    attendanceSelect.value = entry.attendance || "Present";
    attendanceTd.appendChild(attendanceSelect);

    const reasonTd = document.createElement("td");
    const reasonInput = document.createElement("input");
    reasonInput.type = "text";
    reasonInput.placeholder = "Reason (if away)…";
    reasonInput.dataset.field = "awayReason";
    reasonInput.dataset.cadetId = cadet.id;
    reasonInput.value = entry.awayReason || "";
    reasonInput.disabled = (attendanceSelect.value || "Present") !== "Away";
    reasonTd.appendChild(reasonInput);

    const lessonsTd = document.createElement("td");
    lessonsTd.dataset.role = "lessons";
    lessonsTd.appendChild(renderLessonsCell(cadet, entry, session));

    tr.appendChild(nameTd);
    tr.appendChild(attendanceTd);
    tr.appendChild(reasonTd);
    tr.appendChild(lessonsTd);
    return tr;
  }

  function renderLessonsCell(cadet, entry, session) {
    const groupKey = groupKeyForCadet(cadet);
    const plan = getPlan(session, groupKey);
    const effective = getEffectiveLessons(plan, entry);
    const attendance = entry.attendance || "Present";

    const wrap = document.createElement("div");
    wrap.className = "lessons-cell";

    const items = document.createElement("div");
    items.className = "lesson-items";

    if (effective.length === 0) {
      const empty = document.createElement("div");
      empty.className = "muted small";
      empty.textContent = "No lessons set for this cadet (set the teach list above, or add an extra lesson).";
      items.appendChild(empty);
    } else {
      effective.forEach((item) => {
        const row = document.createElement("div");
        row.className = "lesson-item";

        const name = document.createElement("div");
        name.className = "lesson-name";
        name.textContent = item.lesson;

        const tag = document.createElement("span");
        tag.className = `lesson-tag ${item.source}`;
        tag.textContent = item.source === "plan" ? "Teach" : "Extra";

        const remove = document.createElement("button");
        remove.type = "button";
        remove.className = "tiny-btn clear";
        remove.textContent = "Remove";
        remove.dataset.action = "removeLesson";
        remove.dataset.cadetId = cadet.id;
        remove.dataset.lesson = item.lesson;
        remove.dataset.source = item.source;
        remove.disabled = attendance === "Away";

        row.appendChild(name);
        row.appendChild(tag);
        row.appendChild(remove);
        items.appendChild(row);
      });
    }

    const add = document.createElement("div");
    add.className = "lesson-add";
    const addInput = document.createElement("input");
    addInput.type = "text";
    addInput.placeholder = "Extra lesson…";
    addInput.setAttribute("list", "lessonsDatalist");
    addInput.dataset.action = "extraLessonInput";
    addInput.dataset.cadetId = cadet.id;
    addInput.disabled = attendance === "Away";
    const addBtn = document.createElement("button");
    addBtn.type = "button";
    addBtn.className = "tiny-btn";
    addBtn.textContent = "Add";
    addBtn.dataset.action = "addExtraLesson";
    addBtn.dataset.cadetId = cadet.id;
    addBtn.disabled = attendance === "Away";
    add.appendChild(addInput);
    add.appendChild(addBtn);

    wrap.appendChild(items);
    wrap.appendChild(add);
    return wrap;
  }

  function handleNightChange(ev) {
    const target = ev.target;
    if (!target) return;

    if (target.matches("textarea[data-action='plan']")) {
      const groupKey = target.dataset.groupKey;
      if (!groupKey) return;
      const key = sessionKey(ui.term, ui.week);
      const session = getOrInitSession(key);
      const lessons = parseLessonList(target.value);
      session.plans[groupKey] = lessons;
      lessons.forEach(addLessonToList);
      renderLessonsDatalist();
      scheduleSave("Teach list updated.");
      renderNightTables();
      return;
    }

    const cadetId = target.dataset ? target.dataset.cadetId : null;
    if (!cadetId) return;
    const key = sessionKey(ui.term, ui.week);
    const session = getOrInitSession(key);
    const entry = getOrInitEntry(session, cadetId);

    if (target.matches("select[data-field='attendance']")) {
      entry.attendance = target.value === "Away" ? "Away" : "Present";
      if (entry.attendance !== "Away") entry.awayReason = "";
      scheduleSave("Attendance updated.");
      syncNightRow(cadetId);
      return;
    }
  }

  function handleNightInput(ev) {
    const target = ev.target;
    if (!target) return;
    if (!target.matches("input[data-field='awayReason']")) return;
    const cadetId = target.dataset.cadetId;
    if (!cadetId) return;
    const key = sessionKey(ui.term, ui.week);
    const session = getOrInitSession(key);
    const entry = getOrInitEntry(session, cadetId);
    entry.awayReason = String(target.value || "");
    scheduleSave("Updated.");
  }

  function handleNightClick(ev) {
    const btn = ev.target.closest("button[data-action]");
    if (!btn) return;
    const action = btn.dataset.action;
    const cadetId = btn.dataset.cadetId;
    if (!cadetId) return;
    const key = sessionKey(ui.term, ui.week);
    const session = getOrInitSession(key);
    const cadet = state.roster.find((c) => c.id === cadetId);
    if (!cadet) return;
    const entry = getOrInitEntry(session, cadetId);

    if (action === "removeLesson") {
      const lesson = normalizeLesson(btn.dataset.lesson);
      const source = btn.dataset.source;
      if (!lesson) return;
      const key = lessonKey(lesson);
      if (source === "plan") {
        entry.skippedLessons = normalizeLessonList([...(entry.skippedLessons || []), lesson]);
      } else {
        entry.extraLessons = normalizeLessonList(
          (entry.extraLessons || []).filter((l) => lessonKey(l) !== key)
        );
      }
      scheduleSave("Removed.");
      syncNightRow(cadetId);
      return;
    }

    if (action === "addExtraLesson") {
      const tr = btn.closest("tr[data-cadet-id]");
      if (!tr) return;
      const input = tr.querySelector("input[data-action='extraLessonInput']");
      if (!input) return;
      const lesson = normalizeLesson(input.value);
      if (!lesson) return;
      addLessonToList(lesson);

      const groupKey = groupKeyForCadet(cadet);
      const plan = getPlan(session, groupKey);
      const lessonId = lessonKey(lesson);
      const inPlan = plan.some((l) => lessonKey(l) === lessonId);
      if (inPlan) {
        entry.skippedLessons = normalizeLessonList(
          (entry.skippedLessons || []).filter((l) => lessonKey(l) !== lessonId)
        );
      } else {
        entry.extraLessons = normalizeLessonList([...(entry.extraLessons || []), lesson]);
      }
      input.value = "";
      renderLessonsDatalist();
      scheduleSave("Added.");
      syncNightRow(cadetId);
      return;
    }
  }

  function handleNightKeydown(ev) {
    const target = ev.target;
    if (!target || !target.matches("input[data-action='extraLessonInput']")) return;
    if (ev.key !== "Enter") return;
    ev.preventDefault();
    const cadetId = target.dataset.cadetId;
    if (!cadetId) return;
    const key = sessionKey(ui.term, ui.week);
    const session = getOrInitSession(key);
    const cadet = state.roster.find((c) => c.id === cadetId);
    if (!cadet) return;
    const entry = getOrInitEntry(session, cadetId);

    const lesson = normalizeLesson(target.value);
    if (!lesson) return;
    addLessonToList(lesson);
    const groupKey = groupKeyForCadet(cadet);
    const plan = getPlan(session, groupKey);
    const lessonId = lessonKey(lesson);
    const inPlan = plan.some((l) => lessonKey(l) === lessonId);
    if (inPlan) {
      entry.skippedLessons = normalizeLessonList(
        (entry.skippedLessons || []).filter((l) => lessonKey(l) !== lessonId)
      );
    } else {
      entry.extraLessons = normalizeLessonList([...(entry.extraLessons || []), lesson]);
    }
    target.value = "";
    renderLessonsDatalist();
    scheduleSave("Added.");
    syncNightRow(cadetId);
  }

  function syncNightRow(cadetId) {
    const tr = el.nightTables.querySelector(`tr[data-cadet-id='${cssEscape(cadetId)}']`);
    if (!tr) return;
    const key = sessionKey(ui.term, ui.week);
    const session = getOrInitSession(key);
    const cadet = state.roster.find((c) => c.id === cadetId);
    if (!cadet) return;
    const entry = getOrInitEntry(session, cadetId);

    const attendance = entry.attendance || "Present";
    tr.classList.toggle("row-away", attendance === "Away");

    const attendanceSelect = tr.querySelector("select[data-field='attendance']");
    if (attendanceSelect) attendanceSelect.value = attendance;

    const reason = tr.querySelector("input[data-field='awayReason']");
    if (reason) {
      reason.disabled = attendance !== "Away";
      reason.value = entry.awayReason || "";
      if (attendance !== "Away") reason.value = "";
    }

    const lessonsTd = tr.querySelector("td[data-role='lessons']");
    if (lessonsTd) {
      lessonsTd.innerHTML = "";
      lessonsTd.appendChild(renderLessonsCell(cadet, entry, session));
    }
  }

  function renderRoster() {
    el.rosterTableBody.innerHTML = "";
    state.roster
      .slice()
      .sort(cadetSort)
      .forEach((cadet) => {
        const tr = document.createElement("tr");
        tr.dataset.cadetId = cadet.id;

        const activeTd = document.createElement("td");
        const active = document.createElement("input");
        active.type = "checkbox";
        active.dataset.field = "active";
        active.checked = cadet.active !== false;
        activeTd.appendChild(active);

        const rankTd = document.createElement("td");
        const rank = document.createElement("select");
        rank.dataset.field = "rank";
        RANK_OPTIONS.forEach((r) => {
          const opt = document.createElement("option");
          opt.value = r;
          opt.textContent = r;
          rank.appendChild(opt);
        });
        rank.value = String(cadet.rank || "CDT").toUpperCase();
        rankTd.appendChild(rank);

        const nameTd = document.createElement("td");
        const name = document.createElement("input");
        name.type = "text";
        name.dataset.field = "name";
        name.value = cadet.name || "";
        nameTd.appendChild(name);

        const catTd = document.createElement("td");
        catTd.textContent = cadet.category || categoryForRank(cadet.rank);

        const listTd = document.createElement("td");
        if ((cadet.category || categoryForRank(cadet.rank)) === "Cadet") {
          const listSel = document.createElement("select");
          listSel.dataset.field = "cadetLessonList";
          CADET_LESSON_LISTS.forEach((k) => {
            const opt = document.createElement("option");
            opt.value = k;
            opt.textContent = k === "complex" ? "Complex" : "Basic";
            listSel.appendChild(opt);
          });
          listSel.value = cadet.cadetLessonList === "complex" ? "complex" : "basic";
          listTd.appendChild(listSel);
        } else {
          listTd.textContent = "—";
          listTd.className = "muted";
        }

        tr.appendChild(activeTd);
        tr.appendChild(rankTd);
        tr.appendChild(nameTd);
        tr.appendChild(catTd);
        tr.appendChild(listTd);
        el.rosterTableBody.appendChild(tr);
      });
  }

  function renderLessons() {
    const q = String(el.lessonSearch.value || "").trim().toLowerCase();
    const lessons = (state.lessons || [])
      .map(normalizeLesson)
      .filter(Boolean)
      .filter((l) => !q || l.toLowerCase().includes(q))
      .sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }));

    el.lessonsTableBody.innerHTML = "";
    lessons.forEach((lesson) => {
      const key = lessonKey(lesson);
      const tr = document.createElement("tr");
      const td1 = document.createElement("td");
      const input = document.createElement("input");
      input.type = "text";
      input.value = lesson;
      input.dataset.action = "editLesson";
      input.dataset.original = lesson;
      td1.appendChild(input);
      const td2 = document.createElement("td");
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "tiny-btn";
      btn.textContent = "Remove";
      btn.dataset.lesson = lesson;
      btn.dataset.lessonKey = key;
      td2.appendChild(btn);
      tr.appendChild(td1);
      tr.appendChild(td2);
      el.lessonsTableBody.appendChild(tr);
    });
  }

  function requiredCountForLessonKey(key) {
    const k = String(key || "").toLowerCase();
    return REQUIRED_LESSON_COUNTS[k] || 1;
  }

  function buildCompletionCounts() {
    const counts = {};
    for (const session of Object.values(state.sessions || {})) {
      if (!session || typeof session !== "object") continue;
      const entries = session.entries && typeof session.entries === "object" ? session.entries : {};
      for (const [cadetId, entry] of Object.entries(entries)) {
        if (!entry || typeof entry !== "object") continue;
        if (entry.attendance === "Away") continue;
        const cadet = state.roster.find((c) => c.id === cadetId);
        if (!cadet) continue;
        const groupKey = groupKeyForCadet(cadet);
        const plan = getPlan(session, groupKey);
        const effective = getEffectiveLessons(plan, entry);
        for (const item of effective) {
          const key = lessonKey(item.lesson);
          if (!key) continue;
          if (!counts[cadetId]) counts[cadetId] = {};
          counts[cadetId][key] = (counts[cadetId][key] || 0) + 1;
        }
      }
    }
    return counts;
  }

  function defaultLessonLabel(key) {
    const k = String(key || "");
    if (!k) return "";
    if (!k.includes(" ") && /^[a-z0-9]+$/i.test(k)) return k.toUpperCase();
    return k;
  }

  function collectLessonCatalog(countsByCadet) {
    const labelByKey = {};

    const add = (lesson) => {
      const label = normalizeLesson(lesson);
      const key = lessonKey(label);
      if (!key) return;
      if (!labelByKey[key]) labelByKey[key] = label;
    };

    (state.lessons || []).forEach(add);

    for (const session of Object.values(state.sessions || {})) {
      if (!session || typeof session !== "object") continue;

      if (session.plans && typeof session.plans === "object") {
        for (const plan of Object.values(session.plans)) {
          (plan || []).forEach(add);
        }
      }

      const entries = session.entries && typeof session.entries === "object" ? session.entries : {};
      for (const entry of Object.values(entries)) {
        if (!entry || typeof entry !== "object") continue;
        (entry.extraLessons || []).forEach(add);
        (entry.skippedLessons || []).forEach(add);

        const done = entry.done && typeof entry.done === "object" ? entry.done : {};
        for (const doneKey of Object.keys(done)) {
          const key = lessonKey(doneKey);
          if (!key) continue;
          if (!labelByKey[key]) labelByKey[key] = defaultLessonLabel(key);
        }
      }
    }

    for (const cadetCounts of Object.values(countsByCadet || {})) {
      for (const key of Object.keys(cadetCounts || {})) {
        const k = lessonKey(key);
        if (!k) continue;
        if (!labelByKey[k]) labelByKey[k] = defaultLessonLabel(k);
      }
    }

    for (const key of Object.keys(REQUIRED_LESSON_COUNTS)) {
      if (!labelByKey[key]) labelByKey[key] = defaultLessonLabel(key);
    }

    return Object.entries(labelByKey)
      .map(([key, label]) => ({ key, label, required: requiredCountForLessonKey(key) }))
      .filter((l) => l.key !== "c")
      .sort((a, b) => a.label.localeCompare(b.label, undefined, { sensitivity: "base" }));
  }

  function progressCellText(count, required) {
    if (required <= 1) {
      if (!count) return "";
      if (count === 1) return "✓";
      return String(count);
    }
    return `${count}/${required}`;
  }

  function progressCadetSort(a, b) {
    const order = { recruits: 1, cadets_basic: 2, cadets_complex: 3, ncos: 4 };
    const ga = order[groupKeyForCadet(a)] || 9;
    const gb = order[groupKeyForCadet(b)] || 9;
    if (ga !== gb) return ga - gb;
    return cadetSort(a, b);
  }

  function renderProgress() {
    if (!el.progressTableHead || !el.progressTableBody) return;
    if (el.progressShowInactiveToggle) ui.progressShowInactive = !!el.progressShowInactiveToggle.checked;

    const query = String((el.progressSearch && el.progressSearch.value) || "").trim().toLowerCase();
    const people = state.roster
      .filter((c) => ui.progressShowInactive || c.active !== false)
      .filter((c) => {
        if (!query) return true;
        const hay = `${c.rank || ""} ${c.name || ""}`.toLowerCase();
        return hay.includes(query);
      })
      .slice()
      .sort(progressCadetSort);

    const countsByCadet = buildCompletionCounts();
    const lessons = collectLessonCatalog(countsByCadet);

    const headRow = document.createElement("tr");
    const th0 = document.createElement("th");
    th0.textContent = "Person";
    headRow.appendChild(th0);
    lessons.forEach((lesson) => {
      const th = document.createElement("th");
      const label = document.createElement("span");
      label.textContent = lesson.label;
      th.appendChild(label);
      if (lesson.required > 1) {
        const req = document.createElement("span");
        req.className = "req";
        req.textContent = `×${lesson.required}`;
        th.appendChild(req);
      }
      headRow.appendChild(th);
    });

    el.progressTableHead.innerHTML = "";
    el.progressTableHead.appendChild(headRow);

    el.progressTableBody.innerHTML = "";
    people.forEach((cadet) => {
      const tr = document.createElement("tr");
      const nameTd = document.createElement("td");
      nameTd.className = "cell-name";
      nameTd.textContent = `${cadet.rank} ${cadet.name}`;
      tr.appendChild(nameTd);

      const cadetCounts = countsByCadet[cadet.id] || {};
      lessons.forEach((lesson) => {
        const count = cadetCounts[lesson.key] || 0;
        const required = lesson.required || 1;
        const td = document.createElement("td");
        td.className = count >= required ? "cell-ok" : "cell-miss";
        td.textContent = progressCellText(count, required);
        td.title = required <= 1 ? `${lesson.label}: ${count}` : `${lesson.label}: ${count}/${required}`;
        tr.appendChild(td);
      });

      el.progressTableBody.appendChild(tr);
    });

    if (el.progressMeta) {
      el.progressMeta.textContent = `${people.length} people shown · ${lessons.length} lessons shown`;
    }
  }

  function getVisibleCadets() {
    return state.roster.filter((c) => ui.showInactive || c.active !== false);
  }

  function cadetSort(a, b) {
    const ra = String(a.rank || "").toUpperCase();
    const rb = String(b.rank || "").toUpperCase();
    const oa = RANK_SORT[ra] || 99;
    const ob = RANK_SORT[rb] || 99;
    if (a.category !== b.category) {
      const order = { Recruit: 1, Cadet: 2, NCO: 3 };
      const ca = order[a.category] || 9;
      const cb = order[b.category] || 9;
      if (ca !== cb) return ca - cb;
    }
    if (oa !== ob) return oa - ob;
    return String(a.name || "").localeCompare(String(b.name || ""), undefined, { sensitivity: "base" });
  }

  function groupBy(list, keyFn) {
    return list.reduce((acc, item) => {
      const k = keyFn(item);
      acc[k] = acc[k] || [];
      acc[k].push(item);
      return acc;
    }, {});
  }

  function categoryForRank(rank) {
    const r = String(rank || "").toUpperCase();
    if (r === "REC") return "Recruit";
    if (["LCPL", "CPL", "SGT", "CUO", "WO2", "WO1"].includes(r)) return "NCO";
    return "Cadet";
  }

  function normalizeLesson(value) {
    return String(value || "").trim().replace(/\s+/g, " ");
  }

  function lessonKey(value) {
    const lesson = normalizeLesson(value);
    if (!lesson) return "";
    const token = lesson.split(/\s+/)[0] || "";
    if (isLessonCodeToken(token)) return token.toLowerCase();
    return lesson.toLowerCase();
  }

  function isLessonCodeToken(token) {
    // Matches typical lesson codes like C1AMIL12, C1AMIL2A, etc.
    return /^[A-Za-z]\d[A-Za-z]{4}[0-9A-Za-z]{2}$/.test(String(token || ""));
  }

  function normalizeLessonList(list) {
    const seen = new Set();
    const out = [];
    (list || []).forEach((v) => {
      const lesson = normalizeLesson(v);
      if (!lesson) return;
      const key = lessonKey(lesson);
      if (seen.has(key)) return;
      seen.add(key);
      out.push(lesson);
    });
    return out;
  }

  function migrateEntry(entry) {
    const attendance = entry.attendance === "Away" ? "Away" : "Present";
    const awayReason = typeof entry.awayReason === "string" ? entry.awayReason : "";

    let extraLessons = Array.isArray(entry.extraLessons) ? entry.extraLessons : [];
    let skippedLessons = Array.isArray(entry.skippedLessons) ? entry.skippedLessons : [];

    if (typeof entry.lesson === "string" && normalizeLesson(entry.lesson)) {
      extraLessons = extraLessons.concat([entry.lesson]);
    }
    if (typeof entry.extraLesson === "string" && normalizeLesson(entry.extraLesson)) {
      extraLessons = extraLessons.concat([entry.extraLesson]);
    }

    return {
      attendance,
      awayReason,
      extraLessons: normalizeLessonList(extraLessons),
      skippedLessons: normalizeLessonList(skippedLessons),
    };
  }

  function nextIdForName(name, existingIds) {
    const base = slugify(name);
    if (!existingIds.includes(base)) return base;
    let i = 2;
    while (existingIds.includes(`${base}-${i}`)) i++;
    return `${base}-${i}`;
  }

  function slugify(value) {
    const slug = String(value || "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
    return slug || "cadet";
  }

  function clampInt(value, min, max) {
    const n = parseInt(String(value || ""), 10);
    if (Number.isNaN(n)) return min;
    return Math.min(max, Math.max(min, n));
  }

  function getOrInitSession(key) {
    if (!state.sessions) state.sessions = {};
    if (!state.sessions[key]) state.sessions[key] = { entries: {}, plans: {} };
    if (!state.sessions[key].entries) state.sessions[key].entries = {};
    if (!state.sessions[key].plans) state.sessions[key].plans = {};
    return state.sessions[key];
  }

  function getOrInitEntry(session, cadetId) {
    if (!session.entries) session.entries = {};
    if (!session.entries[cadetId]) {
      session.entries[cadetId] = {
        attendance: "Present",
        awayReason: "",
        extraLessons: [],
        skippedLessons: [],
      };
    }
    return session.entries[cadetId];
  }

  function addLessonToList(lesson) {
    const normalized = normalizeLesson(lesson);
    if (!normalized) return;
    if (!state.lessons) state.lessons = [];
    const key = lessonKey(normalized);
    if (!key) return;
    if (state.lessons.some((l) => lessonKey(l) === key)) return;
    state.lessons.push(normalized);
    state.lessons = normalizeLessonList(state.lessons);
    state.lessons.sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }));
  }

  function normalizeLessonListWithPreferredLabel(list, preferredKey, preferredLabel) {
    const prefKey = String(preferredKey || "");
    const prefLabel = normalizeLesson(preferredLabel);
    if (!prefKey || !prefLabel) return normalizeLessonList(list);
    const seen = new Set();
    const out = [];
    (list || []).forEach((v) => {
      const lesson = normalizeLesson(v);
      if (!lesson) return;
      const key = lessonKey(lesson);
      if (!key || seen.has(key)) return;
      seen.add(key);
      out.push(key === prefKey ? prefLabel : lesson);
    });
    return out;
  }

  function renameLessonEverywhere(fromLesson, toLesson) {
    const from = normalizeLesson(fromLesson);
    const to = normalizeLesson(toLesson);
    const fromKey = lessonKey(from);
    const toKey = lessonKey(to);
    if (!fromKey || !toKey) return false;

    const replaceList = (list) => {
      const mapped = (list || []).map((l) => (lessonKey(l) === fromKey ? to : l));
      return normalizeLessonListWithPreferredLabel(mapped, toKey, to);
    };

    state.lessons = replaceList(state.lessons || []);
    if (!state.lessons.some((l) => lessonKey(l) === toKey)) state.lessons.push(to);
    state.lessons = normalizeLessonListWithPreferredLabel(state.lessons, toKey, to);
    state.lessons.sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }));

    for (const session of Object.values(state.sessions || {})) {
      if (!session || typeof session !== "object") continue;

      if (session.plans && typeof session.plans === "object") {
        GROUPS.forEach((g) => {
          if (!Array.isArray(session.plans[g.key])) return;
          session.plans[g.key] = replaceList(session.plans[g.key]);
        });
      }

      const entries = session.entries && typeof session.entries === "object" ? session.entries : {};
      for (const entry of Object.values(entries)) {
        if (!entry || typeof entry !== "object") continue;
        entry.extraLessons = replaceList(entry.extraLessons || []);
        entry.skippedLessons = replaceList(entry.skippedLessons || []);
      }
    }

    return true;
  }

  function loadState(forceSeed) {
    if (!forceSeed) {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) return normalizeImportedState(JSON.parse(raw));
      } catch (err) {
        console.warn("Failed to load saved data, using seed.", err);
      }
    }

    const roster = Array.isArray(window.SEED_ROSTER) ? window.SEED_ROSTER : [];
    const lessons = Array.isArray(window.SEED_LESSONS) ? window.SEED_LESSONS : [];
    return normalizeImportedState({
      version: 2,
      roster: roster.map((c) => ({ ...c, active: true, category: c.category || categoryForRank(c.rank) })),
      lessons: lessons.map(normalizeLesson).filter(Boolean),
      sessions: {},
    });
  }

  function normalizeImportedState(raw) {
    const next = {
      version: 2,
      roster: [],
      lessons: [],
      sessions: {},
    };

    if (raw && typeof raw === "object") {
      if (Array.isArray(raw.roster)) next.roster = raw.roster;
      if (Array.isArray(raw.lessons)) next.lessons = raw.lessons;
      if (raw.sessions && typeof raw.sessions === "object") next.sessions = raw.sessions;
      if (typeof raw.version === "number") next.version = Math.max(2, raw.version);
    }

    next.roster = next.roster
      .filter((c) => c && typeof c === "object")
      .map((c) => ({
        id: String(c.id || nextIdForName(c.name || "cadet", next.roster.map((x) => x.id))),
        name: String(c.name || "").trim() || "Unnamed",
        rank: String(c.rank || "CDT").toUpperCase(),
        category: String(c.category || categoryForRank(c.rank)),
        active: c.active !== false,
        cadetLessonList: String(c.cadetLessonList || "").toLowerCase(),
      }))
      .map((c) => {
        const category = categoryForRank(c.rank);
        let cadetLessonList = c.cadetLessonList;
        if (category === "Cadet") {
          if (!cadetLessonList) cadetLessonList = c.id === "hughes" ? "complex" : "basic";
          if (!CADET_LESSON_LISTS.includes(cadetLessonList)) cadetLessonList = "basic";
        } else {
          cadetLessonList = "";
        }
        return { ...c, category, cadetLessonList };
      });

    next.lessons = normalizeLessonList(next.lessons);
    next.lessons.sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }));

    if (!next.sessions) next.sessions = {};
    for (const [k, v] of Object.entries(next.sessions)) {
      if (!v || typeof v !== "object") continue;
      if (!v.entries || typeof v.entries !== "object") v.entries = {};

      if (!v.plans || typeof v.plans !== "object") v.plans = {};
      GROUPS.forEach((g) => {
        const plan = Array.isArray(v.plans[g.key]) ? v.plans[g.key] : [];
        v.plans[g.key] = normalizeLessonList(plan);
      });

      for (const [cadetId, entry] of Object.entries(v.entries)) {
        if (!entry || typeof entry !== "object") continue;
        const migrated = migrateEntry(entry);
        v.entries[cadetId] = migrated;
      }
    }
    return next;
  }

  function persistState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      dirtySince = null;
      setMeta();
    } catch (err) {
      console.error(err);
      setStatus("Could not save (browser storage blocked/full). Use Backup → Export JSON.");
    }
  }

  function scheduleSave(message) {
    if (!dirtySince) dirtySince = Date.now();
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      persistState();
      setStatus(message || "Saved.");
      setMeta();
    }, 200);
  }

  function localDateStamp() {
    const d = new Date();
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const dd = String(d.getDate()).padStart(2, "0");
    return `${yyyy}-${mm}-${dd}`;
  }

  function csvEscape(value) {
    const s = String(value ?? "");
    if (/["\n,]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
    return s;
  }

  function buildRosterCsv(roster) {
    const header = ["ID", "Rank", "Name", "Category", "Cadet list", "Active"];
    const lines = [header.join(",")];
    (roster || []).forEach((c) => {
      const category = categoryForRank(c.rank);
      const cadetList = category === "Cadet" ? (c.cadetLessonList === "complex" ? "complex" : "basic") : "";
      const active = c.active !== false ? "TRUE" : "FALSE";
      lines.push(
        [
          csvEscape(c.id || ""),
          csvEscape(String(c.rank || "").toUpperCase()),
          csvEscape(c.name || ""),
          csvEscape(category),
          csvEscape(cadetList),
          csvEscape(active),
        ].join(",")
      );
    });
    // UTF-8 BOM helps Excel open UTF-8 correctly.
    return `\ufeff${lines.join("\n")}\n`;
  }

  function joinLessonsForCsv(list) {
    return normalizeLessonList(list || []).join("; ");
  }

  function buildNightCsv(term, week, sessionId, session, roster) {
    const groupTitleByKey = GROUPS.reduce((acc, g) => {
      acc[g.key] = g.title;
      return acc;
    }, {});

    const header = [
      "Term",
      "Week",
      "Session",
      "Group",
      "Cadet ID",
      "Rank",
      "Name",
      "Category",
      "Cadet list",
      "Attendance",
      "Away reason",
      "Teach lesson list",
      "Extra lessons",
      "Removed lessons",
      "Completed lessons",
    ];
    const lines = [header.join(",")];

    (roster || [])
      .slice()
      .sort(progressCadetSort)
      .forEach((c) => {
        const category = categoryForRank(c.rank);
        const cadetList = category === "Cadet" ? (c.cadetLessonList === "complex" ? "complex" : "basic") : "";
        const groupKey = groupKeyForCadet(c);
        const groupTitle = groupTitleByKey[groupKey] || groupKey;
        const plan = getPlan(session, groupKey);
        const rawEntry =
          session && session.entries && typeof session.entries === "object" && session.entries[c.id]
            ? session.entries[c.id]
            : {};
        const entry = migrateEntry(rawEntry);
        const effective = getEffectiveLessons(plan, entry).map((x) => x.lesson);
        const completed = entry.attendance === "Away" ? [] : effective;

        lines.push(
          [
            csvEscape(term),
            csvEscape(week),
            csvEscape(sessionId),
            csvEscape(groupTitle),
            csvEscape(c.id || ""),
            csvEscape(String(c.rank || "").toUpperCase()),
            csvEscape(c.name || ""),
            csvEscape(category),
            csvEscape(cadetList),
            csvEscape(entry.attendance || "Present"),
            csvEscape(entry.awayReason || ""),
            csvEscape(joinLessonsForCsv(plan)),
            csvEscape(joinLessonsForCsv(entry.extraLessons || [])),
            csvEscape(joinLessonsForCsv(entry.skippedLessons || [])),
            csvEscape(joinLessonsForCsv(completed)),
          ].join(",")
        );
      });

    // UTF-8 BOM helps Excel open UTF-8 correctly.
    return `\ufeff${lines.join("\n")}\n`;
  }

  function downloadTextFile(filename, content, mime) {
    const blob = new Blob([content], { type: mime || "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  // css.escape is not available everywhere (older Safari); keep simple.
  function cssEscape(value) {
    return String(value || "").replace(/'/g, "\\'");
  }
})();
