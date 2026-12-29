"use strict";
let autoAdvance;
const letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const darkPreference = matchMedia("(prefers-color-scheme: dark)");
function applyTheme(theme) {
  document.documentElement.classList.toggle(
    "dark",
    theme === "dark" || (theme === "system" && darkPreference.matches),
  );
}
darkPreference.addEventListener?.("change", () => {
  try {
    if (localStorage.getItem("theme") === "system") applyTheme("system");
  } catch {}
});
function initPractice() {
  state.settings ??= {};
  // Older sessions used the same map for revealing a card and submitting an answer.
  const r = state.run;
  if (r?.mode === "recite" && !r.revealed) {
    r.revealed = r.done;
    r.done = {};
  }
  state.days ??= {};
  for (const p of Object.values(state.data)) {
    if (p.last || p.ok) p.ever = true;
    p.misses ??= Math.max(0, (p.n || 0) - (p.ok || 0));
  }
  setFontSizes();
}
function setFontSizes() {
  for (const field of ["bodySize", "explainSize"]) {
    document.documentElement.style.setProperty(
      "--" + field,
      Math.max(
        15,
        Math.min(
          28,
          +state.settings[field] || (field === "bodySize" ? 18 : 17),
        ),
      ) + "px",
    );
  }
}
function dateKey(d = new Date()) {
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
}
function trackAnswer(q) {
  const p = (state.data[q.id] ??= {}),
    today = dateKey();
  p.ever = true;
  p.updated=Date.now();
  if (p.day !== today) {
    state.days[today] = (state.days[today] || 0) + 1;
    p.day = today;
  }
}
function solvedCount() {
  return distinct.reduce((n, q) => n + Number(!!progress(q).ever), 0);
}
function accuracyOf(qs) {
  let n = 0,
    ok = 0;
  for (const q of unique(qs)) {
    const p = progress(q);
    n += p.n || 0;
    ok += p.ok || 0;
  }
  return n ? Math.round((100 * ok) / n) + "%" : "";
}
const heatWeeks = 14;
const weekdays = ["一", "二", "三", "四", "五", "六", "日"];
function dayCount(key) {
  const n = state.days[key];
  return Number.isSafeInteger(n) && n > 0 ? n : 0;
}
function heatLevel(n) {
  return n >= 20 ? 4 : n >= 10 ? 3 : n >= 5 ? 2 : n > 0 ? 1 : 0;
}
// Calendar arithmetic uses local noon, including weeks spanning a clock change.
function practiceHeatmap(today = new Date()) {
  const mondayIndex = (today.getDay() + 6) % 7;
  const last = (heatWeeks - 1) * 7 + mondayIndex;
  const months = [], days = [];
  for (let i = 0; i <= last; i++) {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() + i - last, 12);
    const key = dateKey(d), n = dayCount(key), currentDay = i === last;
    if (d.getDate() === 1) {
      const col = Math.floor(i / 7) + 1;
      months.push(`<span style="grid-column:${col}">${d.getMonth()+1}月</span>`);
    }
    const label = `${d.getFullYear()}年${d.getMonth()+1}月${d.getDate()}日，${n} 题`;
    days.push(`<button class="heat-day" data-date="${key}" data-heat="${heatLevel(n)}"
      aria-label="${label}" tabindex="${currentDay ? 0 : -1}" ${currentDay ? 'aria-current="date"' : ""}></button>`);
  }
  return `<section class="activity" aria-label="本题库最近 ${heatWeeks} 周做题量">
    <div class="split"><b>刷题日历</b>${btn("month", "查看月历", "flat compact", "arrow")}</div>
    <div class="heat-chart" style="--weeks:${heatWeeks}">
      <div class="heat-months" aria-hidden="true">${months.join("")}</div>
      <div class="heat-axis" aria-hidden="true">${weekdays.map((s,i)=>`<span>${i%2 ? "" : s}</span>`).join("")}</div>
      <div class="heat-grid">${days.join("")}</div>
    </div>
    <div class="split heat-foot">
      <output id="heatReadout"></output>
      <span class="heat-legend" title="0、1–4、5–9、10–19、20 题及以上">少${[0,1,2,3,4].map(i=>`<i data-heat="${i}"></i>`).join("")}多</span>
    </div>
  </section>`;
}
function bindCalendar() {
  const grid = $(".heat-grid");
  const days = [...grid.children];
  let pinned = days.at(-1);
  function show(day) {
    const key = day.dataset.date;
    $("#heatReadout").textContent = key.slice(5).replace("-", "/") + " · " + dayCount(key) + " 题";
    grid.querySelector(".inspected")?.classList.remove("inspected");
    day.classList.add("inspected");
  }
  show(pinned);
  grid.onpointerover = ({target}) => { if (target.dataset.date) show(target); };
  grid.onpointerleave = () => show(pinned);
  function selectDay({target}) {
    if (!target.dataset.date) return;
    pinned.tabIndex = -1;
    pinned = target;
    pinned.tabIndex = 0;
    show(pinned);
  }
  grid.addEventListener("focusin", selectDay);
  grid.onclick = selectDay;
  grid.onkeydown = (e) => {
    const move = {ArrowLeft:-7, ArrowRight:7, ArrowDown:1, ArrowUp:-1}[e.key];
    if (!move) return;
    e.preventDefault();
    days[days.indexOf(e.target) + move]?.focus();
  };
}
function showMonth() {
  const today = dateKey();
  const [year,month] = $(".heat-day.inspected").dataset.date.split("-").map(Number);
  let cursor = new Date(year, month-1, 1, 12);
  popup("刷题日历", `<div class="stack activity-month">
    <div class="split"><button id="prevMonth" class="compact">上月</button>
      <strong id="monthTitle" aria-live="polite"></strong><button id="nextMonth" class="compact">下月</button></div>
    <div id="monthGrid"></div>
    <div class="split"><b id="monthTotal"></b><button id="thisMonth" class="compact on">回到本月</button></div>
    <small>${esc(bank.title)} · 同一道题每天只计一次，重复练习不累加。</small>
  </div>`);
  function draw() {
    const y = cursor.getFullYear(), m = cursor.getMonth();
    const rows = weekdays.map(s => `<small>${s}</small>`);
    let total = 0, active = 0;
    for (let i = 0; i < (cursor.getDay()+6)%7; i++) rows.push("<span></span>");
    const length = new Date(y,m+1,0).getDate();
    for (let i = 1; i <= length; i++) {
      const key = dateKey(new Date(y,m,i,12)), n = dayCount(key);
      if (key > today) {
        rows.push(`<span class="future">${i}</span>`);
        continue;
      }
      total += n;
      if (n) active++;
      rows.push(`<div data-date="${key}" data-heat="${heatLevel(n)}" ${key === today ? 'aria-current="date"' : ""}>
        <span>${i}</span><b>${n} 题</b></div>`);
    }
    $("#monthTitle").textContent = y + " 年 " + (m+1) + " 月";
    $("#monthGrid").innerHTML = rows.join("");
    $("#monthTotal").textContent = `练习 ${active} 天 · 共 ${total} 题`;
    $("#nextMonth").disabled = dateKey(cursor).slice(0,7) >= today.slice(0,7);
    $("#prevMonth").disabled = y <= 1 && m === 0;
  }
  $("#prevMonth").onclick = () => { cursor.setMonth(cursor.getMonth()-1); draw(); };
  $("#nextMonth").onclick = () => { cursor.setMonth(cursor.getMonth()+1); draw(); };
  $("#thisMonth").onclick = () => { cursor = new Date(); cursor.setDate(1); draw(); };
  draw();
}
function dailyInfo() {
  const today = dateKey(),
    target = state.settings.date,
    left = Math.round((Date.parse(target) - Date.parse(today)) / 86400000);
  const r = state.run;
  return `<div class="daily-info"><div class="split"><small>坚持 ${Object.keys(state.days).length} 天</small><small>今日 ${dayCount(today)} 题</small></div>
 ${left >= 0 ? `<small>${left ? `距考试还有 ${left} 天` : "今天考试，加油！"}</small>` : ""}
 ${r ? `<small>${runLabel(r)} · ${esc(items()[r.ids[r.pos]].section)} · ${r.pos + 1}/${r.ids.length}</small>` : ""}</div>`;
}
function quickTools() {
  return `<div class="quick row wrap">${[
    ["daily", `每日 ${Math.min(10, distinct.length)} 题`],
    ["rounds", "分轮复习"],
    ["notes", "笔记本"],
    ["rank", "排行榜"],
    ["pk", "双人 PK"],
  ]
    .map(([k, t]) => btn(k, t, "compact" + (k === "rank" ? " on" : "")))
    .join("")}</div>`;
}
const liveModes = [
  ["book", "逐题确认", "确认本题后看答案和解析"],
  ["instant", "点选即判", "单选、判断点选即提交，其他题需确认"],
  ["verdict", "只判对错", "确认后只看对错，按需展开解析"],
  ["mistakes", "错题解析", "确认后只在答错时自动展开解析"],
  ["batch", "整组交卷", "做完整组，交卷后统一看答案"],
  ["recite", "背诵模式", "先回忆，再翻看答案"],
  ["study", "背题模式", "直接对照答案和解析"],
];
const feedbackStyles = liveModes.map(([key, name]) => [key, name]);
function defaultStyle(mode) {
  if (mode !== "book" && mode !== "random") return mode;
  const { feedback = "book", instant } = state.settings;
  // Older versions stored one-click grading as a separate preference.
  return feedback === "book" && instant ? "instant" : feedback;
}
const topicLabels = {
  conceptual: "概念", procedural: "步骤", reasoning: "推理",
  application: "应用", modeling: "建模",
};
const tagKey = (t) => t.id || "name:" + t.name.trim();
function tagCatalog(pool, type) {
  const catalog = new Map();
  for (const q of pool) {
    for (const t of tagsFor(q)) {
      if (type && t.type !== type) continue;
      const key = tagKey(t);
      if (!catalog.has(key)) catalog.set(key, {t, ids: new Set()});
      catalog.get(key).ids.add(q.id);
    }
  }
  return catalog;
}
function topicFields(pool) {
  const tags = pool.flatMap(tagsFor);
  if (!tags.length) return "";
  const kinds = Object.entries(topicLabels).filter(([id]) => tags.some((t) => t.type === id));
  const type = kinds.length ? select("topicType", "知识点类型", [["", "全部类型"], ...kinds], "") : "";
  return `${type}<details class="tag-picker"><summary id="tagSummary">按知识点组卷</summary>
    <div class="stack">
      <input id="tagQuery" type="search" placeholder="搜索知识点名称或编号" aria-label="搜索知识点">
      <div id="tagChoices"></div>
      <div class="split">${select("tagMatch", "多标签匹配", [["any", "匹配任一"], ["all", "全部匹配"]], "any")}
      <button id="tagClear" class="compact flat">清空已选</button></div>
      <small id="tagSelection"></small>
    </div></details>`;
}
function bindTags(adjust) {
  const list = $("#tagChoices");
  if (!list) return;
  const selected = new Map();
  list.selectedTags = selected;
  function summary() {
    $("#tagSummary").textContent = "按知识点组卷 · " + (selected.size
      ? [...selected.values()].slice(0, 2).join("、") + (selected.size > 2 ? " 等 " + selected.size + " 个" : "")
      : "不限");
    $("#tagSelection").textContent = selected.size > 2 ? [...selected.values()].join("、") : "";
    adjust();
  }
  function refresh() {
    const type = $("#topicType")?.value, query = $("#tagQuery").value.trim().toLowerCase();
    const scope = $("#scope"), section = $("#section").value, paper = $("#paper")?.value;
    const catalog = tagCatalog(scope.questionPool.filter(q =>
      (scope.value === "all" || inScope(q, scope.value)) &&
      (!section || q.section === section) && (!paper || q.paper === paper)
    ), type);
    for (const key of selected.keys()) if (!catalog.has(key)) selected.delete(key);
    const rows = [];
    for (const [key, {t, ids}] of catalog) {
      const meta = [t.id, topicLabels[t.type]].filter(Boolean).join(" · ");
      if (!(t.name + " " + meta).toLowerCase().includes(query)) continue;
      rows.push(`<label><input type="checkbox" value="${esc(key)}" ${selected.has(key) ? "checked" : ""}>
        <span>${esc(t.name)} <small>${esc(meta)}</small></span><small>${ids.size} 题</small></label>`);
    }
    list.innerHTML = rows.join("") || "<small>未找到知识点</small>";
    summary();
  }
  $("#tagQuery").oninput = refresh;
  $("#tagClear").onclick = () => { selected.clear(); $("#tagQuery").value = ""; refresh(); };
  list.onchange = ({target}) => {
    if (target.checked) selected.set(target.value, target.nextElementSibling.firstChild.textContent.trim());
    else selected.delete(target.value);
    summary();
  };
  for (const el of modal.querySelectorAll("#section,#paper,#topicType,#scope")) el.oninput = refresh;
  refresh();
}
function matchesTags(q, type, selected, all) {
  if (!type && !selected?.size) return true;
  const tags = tagsFor(q).filter((t) => !type || t.type === type);
  if (!selected?.size) return tags.length > 0;
  const hits = tags.filter((t) => selected.has(tagKey(t))).length;
  return all ? hits === selected.size : hits > 0;
}
function questionTypes(pool) {
  return [...new Set(pool.map(questionType))];
}
function modeFields(mode, pool) {
  const kind = select(
    "kind",
    "题型",
    [["", "不限题型"], ...questionTypes(pool).map((t) => [t, t])],
    "",
  );
  return `<div class="fields">${kind}${mode === "exam" ? "<small>限时作答，交卷后显示答案</small>" : select("feedback", "答题模式", feedbackStyles, defaultStyle(mode))}</div>`;
}
function awaitingGrade(r, k) {
  return !!(r.done[k] && r.picks[k] && manual(items()[r.ids[k]]) && r.self?.[k] == null);
}
function rightAt(r, k) {
  const q = items()[r.ids[k]];
  return r.done[k] && (manual(q) ? r.self?.[k] === true : matchesAnswer(q, r.picks[k]));
}
function pendingGrades(r) {
  return r.ids.map((_, k) => k).filter((k) => awaitingGrade(r, k));
}
function writtenHTML(r, q, a, show) {
  const reading = isReading(r), locked = show || r.done[r.pos];
  let html = "";
  if (!reading) {
    html = inputValues(q, a).map((value, k) =>
      q.type === "fill"
        ? `<label>第 ${k + 1} 空<input class="written" maxlength="500" autocomplete="off" value="${esc(value)}" ${locked ? "readonly" : ""}></label>`
        : `<label>我的作答 · 对照参考答案自评<textarea class="written" rows="6" maxlength="6000" placeholder="写下答案或解题过程，纸上作答可注明已完成" ${locked ? "readonly" : ""}>${esc(value)}</textarea></label>`
    ).join("");
  }
  if (!show) return html;
  const waiting = !reading && awaitingGrade(r, r.pos);
  const result = reading ? "" : waiting ? "待自评" : !a ? "未作答" : rightAt(r, r.pos) ? "回答正确" : "回答错误";
  return html + `<section class="note stack explanation">
    <b class="${reading || waiting ? "" : rightAt(r, r.pos) ? "right" : "wrong"}">${result}</b>
    <div class="text">参考答案　${esc(q.answer)}</div>
    <div class="text">${rich(q.explanation || "暂无解析")}</div>
    ${waiting ? '<div class="row wrap">' + btn("assess:yes", "自评正确", "on") + btn("assess:no", "自评错误") + "</div>" : ""}
  </section>`;
}
function inScope(q, scope) {
  const p = progress(q);
  switch (scope) {
    case "new":
      return !p.n;
    case "notes":
      return !!p.note?.trim();
    case "second":
      return p.misses || p.wrong || p.note?.trim() || p.fav;
    case "sprint":
      return p.misses >= 2 || p.wrong;
    default:
      return p[scope];
  }
}
const deferred = (r) => r.mode === "batch" || r.mode === "exam";
const isReading = (r) => r.mode === "recite" || r.mode === "study";
const runLabel = (r) =>
  r.pk
    ? (r.pk.first ? "玩家二" : "玩家一") + " · PK"
    : r.title || modes[r.mode][0];
function runClock(r) {
  if (r.finished) return;
  function tick() {
    const t = r.pausedAt || Date.now();
    if (r.end && r.end <= t) {
      modal.close();
      $("#scratchLayer")?.remove();
      finish();
      toast("考试时间到，已交卷");
      return;
    }
    const total = r.end
      ? Math.ceil((r.end - t) / 1000)
      : Math.max(0, Math.floor((t - (r.started || t)) / 1000));
    $("#time").textContent =
      String(Math.floor(total / 60)).padStart(2, "0") +
      ":" +
      String(total % 60).padStart(2, "0");
  }
  timer = setInterval(tick, 500);
  tick();
}
// Scanned pages already contain the printed option letters.
function printedChoices(q) {
  return q.stem?.includes("[img:") && q.options?.length > 1 &&
    q.options.every((text, i) => text.trim() === letters[i]);
}
function optionOrder(r, q) {
  const order = (q.options || []).map((_, i) => i);
  if (
    isReading(r) || !r.randomOptions ||
    order.length <= 2 || printedChoices(q) ||
    q.options.some((o) => /以上|上述|[A-Z]项/.test(o))
  )
    return order;
  // Reproduce the same order across navigation, saved sessions and review.
  let seed = (r.seed || r.started) + r.pos * 2654435761;
  for (let i = order.length - 1; i > 0; i--) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const j = Math.floor((seed / 4294967296) * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}
function displayLetters(order, a) {
  return order
    .map((v, i) => (a.includes(letters[v]) ? letters[i] : ""))
    .join("");
}
function choicesHTML(r, q, a, order, show) {
  const printed = printedChoices(q);
  const diagrams = q.options.every((o) => /^\[img:images\/[\w.-]+\]$/.test(o.trim()));
  const choices = order
    .map((v, i) => {
      const l = letters[v];
      const style = !show ? "" : q.answer.includes(l) ? "right" : a.includes(l) ? "wrong" : "";
      const content = `<span class="letter">${letters[i]}</span>` +
        (printed ? "" : `<span class="text">${rich(q.options[v])}</span>`);
      const choice = btn("pick:" + l, content, "choice " + style);
      const exclude = state.settings.exclude && !show && !isReading(r) && !r.done[r.pos];
      if (diagrams) {
        const zoom = '<button type="button" class="zoom-option compact flat" aria-label="放大选项 ' + letters[i] + '">放大</button>';
        return '<div class="diagram-option">' + choice + zoom +
          (exclude ? btn("exclude:" + l, "排除", "compact flat") : "") + "</div>";
      }
      if (!exclude) return choice;
      return `<div class="row option-row">${choice}${btn("exclude:" + l, "排除", "compact flat")}</div>`;
    })
    .join("");
  if (diagrams) return '<div class="diagram-grid">' + choices + "</div>";
  const short = q.options.length >= 4 && q.options.every(o => o.length <= 12 && !/\n|\[img:/.test(o));
  const tiny = short && !state.settings.exclude && q.options.every(o => o.length <= 3);
  return `<div class="choice-list${short ? " short-choices" : ""}${tiny ? " tiny-choices" : ""}">${choices}</div>`;
}
// Mutate the existing buttons so picking or crossing out an option never
// resets scroll, keyboard focus, a collapsed passage or loaded images.
function syncChoices(r) {
  const picks = r.picks[r.pos] || "", cuts = r.cuts?.[r.pos] || "";
  for (const button of main.querySelectorAll(".choice")) {
    const letter = button.dataset.action.split(":")[1];
    const picked = picks.includes(letter);
    button.classList.toggle("selected", picked);
    button.classList.toggle("excluded", !picked && cuts.includes(letter));
    button.setAttribute("aria-pressed", String(picked));
  }
  for (const button of main.querySelectorAll('[data-action^="exclude:"]')) {
    const cut = cuts.includes(button.dataset.action.split(":")[1]);
    button.textContent = cut ? "恢复" : "排除";
    button.setAttribute("aria-pressed", String(cut));
  }
}
function confirmAnswer(r, q, a) {
  if (r.done[r.pos] || !a || r.finished || deferred(r) || isReading(r)) return;
  const pos = r.pos;
  r.done[pos] = true;
  if (!manual(q)) record(q, a);
  save();
  render();
  if (
    !manual(q) && state.settings[matchesAnswer(q, a) ? "nextRight" : "nextWrong"] &&
    pos + 1 < r.ids.length
  ) {
    autoAdvance = setTimeout(
      () => {
        if (
          !modal.open &&
          !$("#scratchLayer") &&
          current() === r &&
          view === "run" &&
          pos === r.pos
        )
          act("next");
      },
      matchesAnswer(q, a) ? 850 : 1700,
    );
  }
}
function checkField(name, label, enabled) {
  return `<label class="toggle"><input id="${name}" type="checkbox" ${enabled ? "checked" : ""}>${label}</label>`;
}
const canSwitch = (r) => r && !r.finished && !r.pk && r.mode !== "exam" && !r.end;
function liveMode(r) {
  if (r.mode !== "book" && r.mode !== "random") return r.mode;
  if (r.style === "verdict" || r.style === "mistakes") return r.style;
  return (r.instant ?? state.settings.instant) ? "instant" : "book";
}
function briefFeedback(r, q) {
  if (r.finished || !r.done[r.pos] || manual(q) || r.revealed?.[r.pos]) return false;
  const mode = liveMode(r);
  return mode === "verdict" || (mode === "mistakes" && rightAt(r, r.pos));
}
function verdictHTML(r) {
  const correct = rightAt(r, r.pos);
  return `<div class="split note" role="status">
    <b class="${correct ? "right" : "wrong"}">${correct ? "回答正确" : "回答错误"}</b>
    ${btn("reveal", "查看答案与解析", "compact")}</div>`;
}
function runTools(r) {
  const label = liveModes.find(([key]) => key === liveMode(r))?.[1];
  return `<div class="row run-tools">
    ${canSwitch(r) ? `<button class="on compact" data-action="switchMode" aria-haspopup="dialog" aria-label="切换练习模式，当前${label}">
      <span class="mode-prefix">模式 ·</span>${label}<span aria-hidden="true">▾</span></button>` : ""}
    ${btn("prefs", "设置", "compact", "settings")}
  </div>`;
}
function chooseMode(r) {
  if (!canSwitch(r)) return;
  const active = liveMode(r);
  const group = (reading) => liveModes.filter(([mode]) => isReading({mode}) === reading)
    .map(([key, name, hint]) => `<button data-action="live:${key}" aria-pressed="${active === key}">
      <span>${name}</span><small>${hint}</small></button>`).join("");
  popup("切换练习模式", `<div class="mode-list">
    <strong>答题</strong>${group(false)}
    <strong>复习 · 不计分</strong>${group(true)}
    <small>保留进度和作答，已提交的题不重复计分。主观题需对照答案自评。</small>
  </div>`);
}
function switchMode(r, key) {
  if (!canSwitch(r) || !liveModes.some(([k]) => k === key) || liveMode(r) === key) return;
  r.orderMode ??= r.mode === "random" ? "random" : "book";
  r.mode = key === "batch" || isReading({mode:key}) ? key : r.orderMode;
  r.style = key;
  r.instant = key === "instant";
  r.revealed = {};
}
function themePicker() {
  let theme = "light";
  try {
    theme = localStorage.getItem("theme") || theme;
  } catch {}
  return select("themePick", "外观", [
    ["light", "浅色"], ["dark", "深色"], ["system", "跟随系统"],
  ], theme);
}
function setTheme(theme) {
  applyTheme(theme);
  try {
    localStorage.setItem("theme", theme);
  } catch {}
}
function appSettings() {
  const ready = !!banks.length;
  const link = (key, name, hint = "") =>
    btn(key, `<span>${name}${hint ? `<small>${esc(hint)}</small>` : ""}</span>${icon("arrow")}`, "setting-link");
  popup("设置", `<div class="settings-panel">
    ${localStudy() ? link("account", "本机账号", "登录与夸克 Cookie 管理") : ""}
    ${themePicker()}
    ${checkField("blossoms", "首页飘落樱花", !document.documentElement.classList.contains("no-petals"))}
    ${ready && !solo ? link("profile", "个人资料", nickname) : ""}
    ${ready ? link("prefs", "练习设置", "字号、答题偏好与考试倒计时") : ""}
    ${localStudy() ? (ready ? link("learn:pair", "局域网同步") : "") + link("learn:diagnose", "更新与诊断", installedTag ? "重新打开以使用 " + installedTag : lastRelease?.available ? "发现新版 " + lastRelease.tag_name : updateInfo?.version) : ""}
    ${!solo ? `<div class="creator-setting">
      ${checkField("platformPackaging", "按平台打包", platformPackaging)}
      <small>开启后可在这里打包题库、导出平台作品</small>
      <div id="platformActions" ${platformPackaging ? "" : "hidden"}>
        ${ready ? link("package", "选择题库与平台") + (personal() ? "" : link("works", "导出当前题库作品")) : "<small>请先导入题库</small>"}
      </div>
    </div>` : ""}
  </div>`);
  $("#themePick").onchange = (e) => setTheme(e.target.value);
  $("#blossoms").onchange = (e) => {
    const hide = !e.target.checked;
    document.documentElement.classList.toggle("no-petals", hide);
    try {
      localStorage.setItem("hidePetals", String(hide));
    } catch {}
  };
  const toggle = $("#platformPackaging");
  if (!toggle) return;
  const actions = $("#platformActions");
  toggle.onchange = async () => {
    toggle.disabled = true;
    try {
      await request("/platform-packaging", String(toggle.checked));
      platformPackaging = toggle.checked;
      actions.hidden = !platformPackaging;
    } catch (err) {
      toggle.checked = platformPackaging;
      toast(err.message);
    } finally {
      toggle.disabled = false;
    }
  };
}
function preferences() {
  const s = state.settings;
  const run = view === "run" ? current() : null;
  const modeField = !run
    ? select("defaultFeedback", "顺序与随机练习默认模式", feedbackStyles, defaultStyle("book"))
    : canSwitch(run)
      ? select("runFeedback", "本组模式", feedbackStyles, liveMode(run))
      : `<small>${run.finished ? "正在复盘" : "考试和双人 PK 交卷前不显示答案"}，可以调整阅读设置。</small>`;
  const switches = [
    ["exclude", "显示选项排除按钮"],
    ["nextRight", "答对后自动下一题"],
    ["nextWrong", "答错后自动下一题"],
    ["keepWrong", "答对后仍保留错题"],
    ["noteReview", "笔记默认用背诵模式"],
    ["source", "显示试卷来源与题号", true],
    ["shuffle", "打乱选项顺序"],
    ["hideArrows", "隐藏翻页按钮，用方向键、左右滑动或答题卡翻页"],
  ];
  const visibleSwitches = switches.filter(([k]) =>
    !run || (canSwitch(run) ? k !== "noteReview" : ["source", "hideArrows", "exclude"].includes(k))
  );
  const settingFor = (key) => key === "shuffle" && run?.whole ? run : s;
  const size = (field, text, base) =>
    `<label>${text}<input type="number" id="${field}" min="15" max="28" required value="${+s[field] || base}"></label>`;
  popup(
    "练习设置",
    `<form id="preferences" class="stack">${modeField}
 <div class="${run ? "fields" : "stack"}">${run ? themePicker() : ""}
 <label>考试倒计时<input type="date" id="deadline" value="${esc(s.date)}"></label></div>
 <div class="fields">${size("bodySize", "题目字号", 18)}${size("explainSize", "解析字号", 17)}</div>
 <div class="setting-grid">${visibleSwitches.map(([k, t, d]) => checkField(k, t, settingFor(k)[k] ?? d)).join("")}</div>
 <small>${run ? "保存后继续当前题。模拟考试、背诵和背题保留原选项顺序。" : "清空考试日期可关闭倒计时。"}</small>
 <div class="split">${btn("help", "使用帮助", "compact")}${run ? "" : btn("resetProgress", "重新刷题", "compact wrong")}<button type="submit" class="primary">保存设置</button></div></form>`,
  );
  modal.querySelectorAll("[data-action]").forEach((b) => (b.type = "button"));
  $("#preferences").onsubmit = async (e) => {
    e.preventDefault();
    for (const [k] of visibleSwitches) settingFor(k)[k] = $("#" + k).checked;
    s.date = $("#deadline").value;
    if (!run) {
      s.feedback = $("#defaultFeedback").value;
      delete s.instant;
    }
    if (canSwitch(run)) {
      switchMode(run, $("#runFeedback").value);
      run.randomOptions = !!settingFor("shuffle").shuffle;
    }
    s.bodySize = +$("#bodySize").value;
    s.explainSize = +$("#explainSize").value;
    setFontSizes();
    if (run) setTheme($("#themePick").value);
    modal.close();
    save();
    render();
  };
}
function askReset() {
  popup(
    "重新刷题",
    `<div class="stack"><p>将清空「${esc(bank.title)}」的练习进度、正确率和历史试卷。错题、笔记、收藏、难度、坚持天数与累计刷题量保留。</p><label>请输入“重新刷题”确认<input id="resetText" autocomplete="off"></label>${btn("doReset", "清空本题库进度", "wrong")}</div>`,
  );
}
function resetProgress() {
  if ($("#resetText").value !== "重新刷题") return toast("请输入“重新刷题”");
  for (const p of Object.values(state.data)) {
    p.updated=Date.now();
    delete p.attempts;
    delete p.n;
    delete p.ok;
    delete p.last;
  }
  state.runEnded=Date.now();
  state.run = null;
  state.history = [];
  modal.close();
  save();
  render("home");
}

function cardGroups(r) {
  const groups = new Map();
  r.ids.forEach((i, k) => {
    const q = items()[i],
      type = questionType(q),
      a = r.picks[k];
    if (!groups.has(type)) groups.set(type, []);
    const graded = !awaitingGrade(r, k) && (r.finished || (!deferred(r) && r.done[k]));
    const status = isReading(r)
      ? r.seen?.[k]
        ? "on"
        : ""
      : graded
        ? rightAt(r, k)
          ? "right"
          : "wrong"
        : a
          ? "on"
          : "";
    groups.get(type).push({ k, status, answered: !!a, graded });
  });
  return [...groups].map(([type, rows]) => {
    const answered = rows.filter((row) => row.answered).length;
    const graded = rows.filter((row) => row.graded).length,
      ok = rows.filter((row) => row.status === "right").length;
    const accuracy =
      graded && !isReading(r)
        ? ` · 正确率 ${Math.round((100 * ok) / graded)}%`
        : "";
    const label = `${type}　${isReading(r) ? rows.length + " 题" : `已选 ${answered}/${rows.length}${accuracy}`}`;
    return { label, rows };
  });
}
function answerCard(r) {
  const groups = cardGroups(r);
  const submitted = Object.values(r.done).filter(Boolean).length - pendingGrades(r).length;
  const attempts = Object.values(r.picks).filter(Boolean).length;
  const summary = isReading(r)
    ? `已浏览 ${Object.keys(r.seen || {}).length} 题`
    : deferred(r) && !r.finished
      ? `已选 ${attempts} 题 · 交卷前仅显示作答进度`
      : `已判 ${submitted} 题 · 答对 ${score(r)} 题`;
  popup(
    "答题卡",
    `<div class="stack">
 <small>${esc(runLabel(r))} · 共 ${r.ids.length} 题 · ${summary}</small>
 ${groups.map((g) => `<div><h3>${g.label}</h3><div class="number-grid">${g.rows.map(({ k, status }) => btn("jump:" + k, k + 1, `compact ${status} ${r.pos === k ? "here" : ""}`)).join("")}</div></div>`).join("")}
 <div class="row wrap">${solo ? "" : deferred(r) && !r.finished ? "<small>交卷后可导出本卷</small>" : btn("currentPDF", "导出本卷 PDF", "compact")}${btn("saveCard", "保存图片", "compact")}${r.finished || r.pk ? "" : btn("redo", "重新答题", "compact")}</div>
 ${r.finished ? btn("toResult", "查看结果", "primary") : btn(deferred(r) ? "submit" : "finish", deferred(r) ? "交卷" : "结束本组", "primary")}</div>`,
  );
}
function downloadBlob(blob, name) {
  if (!blob) return toast("导出失败");
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60000);
}
function saveCard(r) {
  const rows = cardGroups(r),
    cols = 16;
  const canvas = document.createElement("canvas");
  canvas.width = 1120;
  canvas.height =
    152 +
    rows.reduce((n, g) => n + 78 + Math.ceil(g.rows.length / cols) * 48, 0);
  if (canvas.height > 16000) return toast("答题卡过长，请分组练习后保存");
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#b92d61";
  ctx.font = "bold 32px sans-serif";
  ctx.fillText("知晴  /  " + bank.title, 40, 64, 1020);
  ctx.font = "23px sans-serif";
  ctx.fillText(
    runLabel(r) + "　" + dateKey() + "　共 " + r.ids.length + " 题",
    40,
    110,
  );
  let y = 132;
  for (const group of rows) {
    ctx.fillStyle = "#24242c";
    ctx.textAlign = "left";
    ctx.fillText(group.label, 40, y + 40);
    y += 68;
    ctx.textAlign = "center";
    group.rows.forEach(({ k, status }, i) => {
      const x = 40 + (i % cols) * 65,
        top = y + Math.floor(i / cols) * 48;
      ctx.fillStyle =
        { on: "#93590e", right: "#117563", wrong: "#c13731" }[status] ||
        "#ffeef4";
      ctx.fillRect(x, top, 60, 42);
      ctx.fillStyle = status ? "white" : "#636674";
      ctx.fillText(k + 1, x + 30, top + 29, 56);
    });
    y += Math.ceil(group.rows.length / cols) * 48 + 10;
  }
  canvas.toBlob((blob) =>
    downloadBlob(blob, "知晴-答题卡-" + dateKey() + ".png"),
  );
}
function extraReport(r) {
  if (isReading(r)) return "";
  const first = r.pk?.first,
    second = score(r);
  const result = first
    ? `<h3>玩家一 ${first.score} ∶ ${second} 玩家二　${first.score === second ? "平局" : first.score > second ? "玩家一胜" : "玩家二胜"}</h3><small>下方展示玩家二的作答情况</small>`
    : "";
  return (
    result +
    `<div class="row wrap">${btn("card", "查看答题卡", "compact")}${r.pk ? "" : btn("rank", "排行榜", "compact")}${second < r.ids.length - pendingGrades(r).length && !r.pk ? btn("retry", "重练错题与未答", "compact") : ""}</div>`
  );
}
function challenge(kind) {
  const pk = kind === "pk",
    daily = kind === "daily";
  const ids = distinct.filter((q) => !pk || !manual(q)).map((q) => positions.get(q));
  if (!ids.length) return toast("双人 PK 需要可自动评分的题目");
  if (daily) {
    let seed = Number(dateKey().replaceAll("-", ""));
    for (let i = ids.length - 1; i > 0; i--) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const j = Math.floor((seed / 4294967296) * (i + 1));
      [ids[i], ids[j]] = [ids[j], ids[i]];
    }
  } else {
    for (let i = ids.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [ids[i], ids[j]] = [ids[j], ids[i]];
    }
  }
  ids.length = Math.min(ids.length, pk || daily ? 10 : 33);
  const title =
    (pk ? "双人 PK" : daily ? "每日练习" : "随机练习") +
    " · " +
    ids.length +
    " 题";
  popup(
    title,
    `<div class="stack"><p>${pk ? "同一设备，两人依次做同一组可自动评分的题。每人交卷一次，答对多者获胜。对局不计入个人进度或排行榜。" : daily ? "每天从当前题库抽取一组题目，同一天题目相同。" : "从当前题库随机抽取，按题号去重。"}</p>
 ${state.run ? '<small class="wrong">新练习将替换未完成的练习。</small>' : ""}
 <button class="primary" id="beginChallenge">${pk ? "玩家一开始" : "开始练习"}</button></div>`,
  );
  $("#beginChallenge").onclick = () =>
    start(
      pk ? "batch" : "book",
      ids,
      pk ? { pk: {}, style: "batch" } : { title, style: defaultStyle("book") },
    );
}
function nextPlayer(r) {
  const right = r.ids.filter((i, k) => matchesAnswer(items()[i], r.picks[k])).length;
  r.pk.first = { score: right };
  r.pos = 0;
  r.done = {};
  r.picks = {};
  r.cuts = {};
  r.seed = r.seed || r.started;
  r.started = Date.now();
  save();
  render("run");
  popup(
    "轮到玩家二",
    `<div class="stack"><p>请将设备交给玩家二，两人均交卷后公布结果。</p>${btn("close", "玩家二开始", "primary")}</div>`,
  );
}
function scratch() {
  const layer = document.createElement("div");
  layer.id = "scratchLayer";
  layer.innerHTML = `<canvas aria-label="草稿纸"></canvas><div class="sketch-tools row wrap">
 <input type="color" value="#e24270" aria-label="笔颜色"><input type="range" min="1" max="12" value="3" aria-label="线宽">
 <button class="compact">撤销</button><button class="compact">清空</button><button class="compact primary">收起</button></div>`;
  document.body.append(layer);
  const canvas = layer.querySelector("canvas"),
    ctx = canvas.getContext("2d");
  const [color, width] = layer.querySelectorAll("input"),
    [undo, clear, close] = layer.querySelectorAll("button");
  const strokes = [];
  let drawing;
  function paint() {
    const w = canvas.clientWidth,
      h = canvas.clientHeight,
      scale = Math.min(devicePixelRatio, 3);
    canvas.width = w * scale;
    canvas.height = h * scale;
    ctx.scale(scale, scale);
    ctx.lineCap = ctx.lineJoin = "round";
    for (const s of strokes) {
      ctx.strokeStyle = s.color;
      ctx.lineWidth = s.width;
      ctx.beginPath();
      ctx.moveTo(...s.points[0]);
      for (const p of s.points) ctx.lineTo(...p);
      ctx.stroke();
    }
  }
  paint();
  canvas.onpointerdown = (e) => {
    if (!e.isPrimary) return;
    canvas.setPointerCapture(e.pointerId);
    drawing = {
      color: color.value,
      width: +width.value,
      points: [[e.offsetX, e.offsetY]],
    };
    strokes.push(drawing);
    paint();
  };
  canvas.onpointermove = (e) => {
    if (!e.isPrimary || !drawing) return;
    const p = [e.offsetX, e.offsetY];
    ctx.beginPath();
    ctx.moveTo(...drawing.points.at(-1));
    ctx.lineTo(...p);
    ctx.stroke();
    drawing.points.push(p);
  };
  canvas.onlostpointercapture = () => (drawing = null);
  undo.onclick = () => {
    strokes.pop();
    paint();
  };
  clear.onclick = () => {
    strokes.length = 0;
    paint();
  };
  close.onclick = () => layer.remove();
  const observer = new ResizeObserver(() => {
    if (layer.isConnected) paint();
    else observer.disconnect();
  });
  observer.observe(canvas);
  close.focus();
}
function correction(q) {
  popup(
    "题目纠错",
    `<div class="stack"><small>${esc(bank.title)} · ${esc(q.id)}</small><div>${esc(q.stem.slice(0, 120))}</div><label>问题与建议<textarea rows="4" maxlength="2000" id="problem"></textarea></label>
 <small>保存到本地后，可将反馈交给题库维护者。不会自动上传笔记或进度。</small>
 ${btn("saveIssue", "保存纠错反馈", "primary")}${feedbackLink()}</div>`,
  );
}
function feedbackLink() {
  return solo
    ? "<small>请在作品评论区反馈</small>"
    : '<a href="https://github.com/guohuiyuan/go-quiz/issues/new" target="_blank" rel="noopener">前往 GitHub 反馈</a>';
}

function directory(byPaper = false, reverse = false) {
  const previous = modal.open ? modal : main;
  const filters = previous.querySelector(".section-filters");
  const labels = byPaper ? [...papers.keys()] : sections();
  const data = labels.map((label, index) => ({
    label,
    index,
    qs: items().filter((q) => (byPaper ? q.paper : q.section) === label),
  }));
  if (reverse) data.reverse();
  popup(
    "题库目录",
    `<div class="stack">
 <div class="row wrap">${btn("directory:chapters", "按章练习", "compact" + (!byPaper ? " on" : ""))}
 ${papers.size ? btn("directory:papers", "原卷真题", "compact" + (byPaper ? " on" : "")) : ""}
 ${btn("directory:" + (byPaper ? "papers" : "chapters") + (reverse ? "" : "-rev"), reverse ? "恢复顺序" : "倒序", "compact")}</div>
 <small>${esc(bank.title)} · ${labels.length} ${byPaper ? "套卷" : "个章节"}</small>
 ${data
   .map(({ label, index, qs }) => {
     const pool = unique(qs);
     const types = questionTypes(pool)
       .map((t) => {
         const group = pool.filter((q) => questionType(q) === t);
         return group.length
           ? btn(
               `unit:${byPaper ? "p" : "s"}-${index}-${t}`,
               `${t} ${group.filter((q) => progress(q).n).length}/${group.length}`,
               "compact",
             )
           : "";
       })
       .join("");
     return `<div class="unit"><div class="split"><b>${esc(label)}</b>${btn(`unit:${byPaper ? "p" : "s"}-${index}`, "练习", "compact on")}</div>
 <small>已练 ${pool.filter((q) => progress(q).n).length}/${pool.length} · 正确率 ${accuracyOf(pool) || "—"}</small><div class="row wrap">${types}</div></div>`;
   })
   .join("")}</div>`,
  );
  if (!byPaper) sectionFilters(modal, ".unit", data.map((row) => row.label), filters);
}
function practiceAction(a, x, r, q) {
  switch (a) {
    case "month":
      showMonth();
      break;
    case "toQuestion":
      $(".response-pane").scrollIntoView({block: "start"});
      break;
    case "toMaterial":
      $("#readingMaterial").scrollIntoView({block: "start"});
      break;
    case "switchMode":
      chooseMode(r);
      break;
    case "live":
      if (view !== "run" || !canSwitch(r)) break;
      switchMode(r, x);
      modal.close();
      save();
      render();
      break;
    case "prefs":
      preferences();
      break;
    case "help":
      popup(
        "使用帮助",
        `<div class="stack"><p>按章节或原卷入门，用二刷回顾标记题，用冲刺集中练习错题。答题时左右滑动翻页，也可点答题卡跳题。</p><p>背诵时先回忆再显示答案，背题时直接看解析。两种模式均不影响正确率与排名。</p><p>知晴免费开源 · AGPL v3</p>${feedbackLink()}${btn("about", "题库来源与许可", "compact")}</div>`,
      );
      break;
    case "directory":
      directory(x?.startsWith("papers"), x?.endsWith("-rev"));
      break;
    case "unit": {
      const [type, id, kind] = x.split("-");
      setup("book", type === "s" ? sections()[+id] : "");
      if (type === "p") $("#paper").value = [...papers.keys()][+id];
      $("#kind").value = kind || "";
      $("#kind").oninput();
      break;
    }
    case "rank":
      rankPanel();
      break;
    case "rounds":
      popup(
        "分轮复习",
        `<div class="stack"><small>按本题库的个人练习记录筛选</small>
    ${[
      ["new", "一刷 · 仅未做"],
      ["second", "二刷 · 曾答错、收藏或有笔记"],
      ["sprint", "冲刺 · 当前错题或累计错两次以上"],
    ]
      .map(([k, t]) =>
        btn(
          "round:" + k,
          `${t}　${all.filter((q) => inScope(q, k)).length} 题`,
        ),
      )
      .join("")}
    ${btn("random33", "随机练习 · 最多 33 题")}</div>`,
      );
      break;
    case "round":
      setup("book", "", x);
      break;
    case "pk":
    case "daily":
    case "random33":
      challenge(a);
      break;
    case "resetProgress":
      askReset();
      break;
    case "doReset":
      resetProgress();
      break;
    case "correction":
      correction(q);
      break;
    case "saveIssue": {
      const text = $("#problem").value.trim();
      if (!text) return toast("请填写问题");
      downloadBlob(
        new Blob(
          [`${bank.title} (${bank.id})\n${q.id} · ${q.section}\n${text}\n`],
          { type: "text/plain;charset=utf-8" },
        ),
        "知晴纠错-" + q.id + ".txt",
      );
      break;
    }
    case "scratch":
      scratch();
      break;
    case "saveCard":
      saveCard(r);
      break;
    case "toResult":
      modal.close();
      render("report");
      break;
    case "retry":
      if (state.run)
        return popup(
          "重练错题与未答",
          `<p>这会替换未完成的练习。</p>${btn("retryNow", "开始重练", "primary")}`,
        );
      return practiceAction("retryNow", x, r, q);
    case "retryNow":
      start(
        "book",
        r.ids.filter((i, k) => !awaitingGrade(r, k) && !rightAt(r, k)),
        { style: "book" },
      );
      break;
    case "redo":
      popup(
        "重新答题",
        `<p>清空本组作答，保留已提交的统计。</p>${btn("restart", "重新开始", "primary")}`,
      );
      break;
    case "restart":
      start(r.mode, r.ids, {
        whole:r.whole, shuffle:r.shuffle, errors:r.errors, title:r.title,
        style: liveMode(r),
        orderMode: r.orderMode || (r.mode === "random" ? "random" : "book"),
        minutes: r.minutes || 15,
      });
      break;
    case "exclude": {
      if (r.done[r.pos] || r.finished || isReading(r)) break;
      r.cuts ??= {};
      const cuts = r.cuts[r.pos] || "";
      r.cuts[r.pos] = cuts.includes(x) ? cuts.replace(x, "") : cuts + x;
      r.picks[r.pos] = (r.picks[r.pos] || "").replace(x, "");
      syncChoices(r);
      save();
      break;
    }
    case "reveal":
    case "hideAnswer":
      if (!r.finished && (r.mode === "recite" || briefFeedback(r, q))) {
        (r.revealed ??= {})[r.pos] = a === "reveal";
        save();
        render();
      }
      break;
    case "unwrong":
      Object.assign(state.data[q.id] ??= {}, {wrong:false,updated:Date.now()});
      save();
      render();
      break;
    default:
      return false;
  }
  return true;
}
let swipe;
document.addEventListener(
  "touchstart",
  (e) => {
    swipe =
      view === "run" &&
      !modal.open &&
      e.touches.length === 1 &&
      !e.target.closest("textarea,input,canvas,dialog")
        ? e.touches[0]
        : null;
  },
  { passive: true },
);
document.addEventListener("touchend", (e) => {
  if (!swipe || view !== "run" || modal.open || $("#scratchLayer")) return;
  const dx = e.changedTouches[0].clientX - swipe.clientX,
    dy = e.changedTouches[0].clientY - swipe.clientY;
  swipe = null;
  const r = current();
  if (Math.abs(dx) < 65 || Math.abs(dx) < Math.abs(dy) * 2) return;
  if (dx > 0 && r.pos > 0) act("prev");
  else if (dx < 0 && r.pos < r.ids.length - 1) act("next");
});
document.addEventListener("focusin", (e) => {
  if (e.target.id === "note") clearTimeout(autoAdvance);
});

document.addEventListener("keydown", (e) => {
  if (
    view !== "run" ||
    modal.open ||
    $("#scratchLayer") ||
    e.target.closest("textarea,input,select") ||
    e.repeat ||
    e.ctrlKey ||
    e.metaKey ||
    e.altKey
  )
    return;
  const r = current();
  if (e.key === "ArrowLeft" && r.pos > 0) act("prev");
  else if (e.key === "ArrowRight" && r.pos < r.ids.length - 1) act("next");
  else return;
  e.preventDefault();
});
