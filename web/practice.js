"use strict";
let autoAdvance;
const letters = "ABCDEFGH";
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
function dailyInfo() {
  const today = dateKey(),
    target = state.settings.date,
    left = Math.round((Date.parse(target) - Date.parse(today)) / 86400000);
  const r = state.run;
  return `<div class="daily-info"><div class="split"><small>坚持 ${Object.keys(state.days).length} 天</small><small>今日 ${state.days[today] || 0} 题</small></div>
 ${btn("prefs", left > 0 ? `距考试还有 ${left} 天` : left === 0 ? "今天考试，加油！" : "设置考试倒计时", "flat compact")}
 ${r ? `<small>${runLabel(r)} · ${esc(items()[r.ids[r.pos]].section)} · ${r.pos + 1}/${r.ids.length}</small>` : ""}</div>`;
}
function quickTools() {
  return `<div class="quick row wrap">${[
    ["daily", `每日 ${Math.min(10, distinct.length)} 题`],
    ["rounds", "分轮复习"],
    ["notes", "笔记本"],
    ["rank", "排行榜"],
    ["pk", "双人 PK"],
    ["prefs", "练习设置"],
  ]
    .map(([k, t]) => btn(k, t, "compact" + (k === "rank" ? " on" : "")))
    .join("")}</div>`;
}
const feedbackStyles = [
  ["book", "每题确认后看答案"],
  ["batch", "全部交卷后看答案"],
  ["recite", "背诵 · 自己翻答案"],
  ["study", "背题 · 直接看答案"],
];
function defaultStyle(mode) {
  return ["book", "random"].includes(mode)
    ? state.settings.feedback || "book"
    : mode;
}
function modeFields(mode) {
  const kind = select(
    "kind",
    "题型",
    [["", "不限题型"], ...["单选", "多选", "判断"].map((t) => [t, t])],
    "",
  );
  return `<div class="fields">${kind}${mode === "exam" ? "<small>限时作答，交卷后显示答案</small>" : select("feedback", "答案显示", feedbackStyles, defaultStyle(mode))}</div>`;
}
function questionType(q) {
  return q.answer.length > 1
    ? "多选"
    : q.options.length === 2
      ? "判断"
      : "单选";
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
    const t = Date.now();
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
function optionOrder(r, q) {
  const order = q.options.map((_, i) => i);
  if (
    isReading(r) || !r.randomOptions ||
    order.length <= 2 ||
    q.options.some((o) => /以上|上述|[A-H]项/.test(o))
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
  return order
    .map((v, i) => {
      const l = letters[v],
        picked = a.includes(l),
        cut = r.cuts?.[r.pos]?.includes(l);
      const style = show
        ? q.answer.includes(l)
          ? "right"
          : picked
            ? "wrong"
            : ""
        : picked
          ? "selected"
          : cut
            ? "excluded"
            : "";
      const content = `<span class="letter">${letters[i]}</span><span class="text">${rich(q.options[v])}</span>`;
      const choice = btn("pick:" + l, content, "choice " + style);
      if (!state.settings.exclude || show || isReading(r)) return choice;
      return `<div class="row option-row">${choice}${btn("exclude:" + l, cut ? "恢复" : "排除", "compact flat")}</div>`;
    })
    .join("");
}
function confirmAnswer(r, q, a) {
  if (r.done[r.pos] || !a || r.finished || deferred(r) || isReading(r)) return;
  const pos = r.pos;
  r.done[pos] = true;
  record(q, a);
  save();
  render();
  if (
    state.settings[a === q.answer ? "nextRight" : "nextWrong"] &&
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
      a === q.answer ? 850 : 1700,
    );
  }
}
function checkField(name, label, enabled) {
  return `<label class="toggle"><input id="${name}" type="checkbox" ${enabled ? "checked" : ""}>${label}</label>`;
}
const liveModes = [
  ["book", "逐题确认", "选好后确认，再看解析"],
  ["instant", "点选即判", "单选和判断点选即提交，多选仍需确认"],
  ["batch", "整组交卷", "全部做完再统一查看答案"],
  ["recite", "背诵模式", "先回忆，再手动显示答案"],
  ["study", "背题模式", "直接对照答案和解析"],
];
const canSwitch = (r) => r && !r.finished && !r.pk && r.mode !== "exam" && !r.end;
const liveMode = (r) =>
  r.mode === "book" || r.mode === "random"
    ? (r.instant ?? state.settings.instant) ? "instant" : "book"
    : r.mode;

function runTools(r) {
  const label = liveModes.find(([key]) => key === liveMode(r))?.[1];
  return `<div class="row run-tools">
    ${canSwitch(r) ? btn("switchMode", label + ' <span aria-hidden="true">▾</span>', "on compact") : ""}
    ${btn("prefs", "设置", "compact", "settings")}
  </div>`;
}
function chooseMode(r) {
  if (!canSwitch(r)) return;
  popup("切换本组模式", `<div class="stack mode-list">
    ${liveModes.map(([key, name, hint]) => `<button data-action="live:${key}" aria-pressed="${liveMode(r) === key}">
      <span>${name}</span><small>${hint}</small></button>`).join("")}
    <small>保留本组题目、当前位置和已选答案。背诵与背题不增加刷题量，已判过的题不会重复计分。</small>
  </div>`);
}
function switchMode(r, key) {
  if (!canSwitch(r) || !liveModes.some(([k]) => k === key)) return;
  if (liveMode(r) === key) return;
  r.orderMode ??= r.mode === "random" ? "random" : "book";
  const answer = key === "book" || key === "instant";
  r.mode = answer ? r.orderMode : key;
  r.style = answer ? "book" : key;
  if (answer) r.instant = key === "instant";
  if (key === "recite") r.revealed = {};
  r.randomOptions = !!state.settings.shuffle && !isReading(r);
}
function preferences() {
  const s = state.settings;
  const run = view === "run" ? current() : null;
  const modeField = !run
    ? select("defaultFeedback", "顺序与随机练习默认显示", feedbackStyles, s.feedback || "book")
    : canSwitch(run)
      ? select("runFeedback", "本组模式", liveModes.map(([k,t]) => [k,t]), liveMode(run))
      : `<small>${run.finished ? "正在复盘" : "考试和双人 PK 交卷前不显示答案"}，可以调整阅读设置。</small>`;
  let theme = "light";
  try {
    theme = localStorage.getItem("theme") || theme;
  } catch {}
  const switches = [
    ["instant", "单选、判断点选即提交"],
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
    !run || (canSwitch(run) ? !["instant", "noteReview"].includes(k) : ["source", "hideArrows", "exclude"].includes(k))
  );
  const size = (field, text, base) =>
    `<label>${text}<input type="number" id="${field}" min="15" max="28" required value="${+s[field] || base}"></label>`;
  popup(
    "练习设置",
    `<form id="preferences" class="stack">${modeField}
 <div class="fields">${select(
   "themePick",
   "主题",
   [
     ["light", "浅色"],
     ["dark", "深色"],
     ["system", "跟随系统"],
   ],
   theme,
 )}
 <label>考试倒计时<input type="date" id="deadline" value="${esc(s.date)}"></label></div>
 <div class="fields">${size("bodySize", "题目字号", 18)}${size("explainSize", "解析字号", 17)}</div>
 <div class="setting-grid">${visibleSwitches.map(([k, t, d]) => checkField(k, t, s[k] ?? d)).join("")}</div>
 <small>${run ? "保存后继续当前题。模拟考试、背诵和背题保留原选项顺序。" : "清空考试日期可关闭倒计时。"}</small>
 <div class="split">${btn("help", "使用帮助", "compact")}${run ? "" : btn("resetProgress", "重新刷题", "compact wrong")}<button type="submit" class="primary">保存设置</button></div></form>`,
  );
  modal.querySelectorAll("[data-action]").forEach((b) => (b.type = "button"));
  $("#preferences").onsubmit = (e) => {
    e.preventDefault();
    for (const [k] of visibleSwitches) s[k] = $("#" + k).checked;
    s.date = $("#deadline").value;
    if (!run) s.feedback = $("#defaultFeedback").value;
    if (canSwitch(run)) {
      switchMode(run, $("#runFeedback").value);
      run.randomOptions = !!s.shuffle && !isReading(run);
    }
    s.bodySize = +$("#bodySize").value;
    s.explainSize = +$("#explainSize").value;
    setFontSizes();
    const theme = $("#themePick").value;
    applyTheme(theme);
    try {
      localStorage.setItem("theme", theme);
    } catch {}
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
    delete p.n;
    delete p.ok;
    delete p.last;
  }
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
    const graded = r.finished || (!deferred(r) && r.done[k]);
    const status = isReading(r)
      ? r.seen?.[k]
        ? "on"
        : ""
      : graded
        ? r.done[k] && a === q.answer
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
  const submitted = Object.values(r.done).filter(Boolean).length;
  const attempts = Object.values(r.picks).filter(Boolean).length;
  const summary = isReading(r)
    ? `已浏览 ${Object.keys(r.seen || {}).length} 题`
    : deferred(r) && !r.finished
      ? `已选 ${attempts} 题 · 交卷前仅显示作答进度`
      : `已判 ${submitted} 题 · 答对 ${score(r)} 题`;
  popup(
    "答题卡",
    `<div class="stack">
 <small>${runLabel(r)} · 共 ${r.ids.length} 题 · ${summary}</small>
 ${groups.map((g) => `<div><h3>${g.label}</h3><div class="number-grid">${g.rows.map(({ k, status }) => btn("jump:" + k, k + 1, `compact ${status} ${r.pos === k ? "here" : ""}`)).join("")}</div></div>`).join("")}
 <div class="row wrap">${solo ? "" : btn("currentPDF", "导出本卷 PDF", "compact")}${btn("saveCard", "保存图片", "compact")}${r.finished || r.pk ? "" : btn("redo", "重新答题", "compact")}</div>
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
  ctx.fillStyle = "#fffef9";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#285947";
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
    ctx.fillStyle = "#1c3028";
    ctx.textAlign = "left";
    ctx.fillText(group.label, 40, y + 40);
    y += 68;
    ctx.textAlign = "center";
    group.rows.forEach(({ k, status }, i) => {
      const x = 40 + (i % cols) * 65,
        top = y + Math.floor(i / cols) * 48;
      ctx.fillStyle =
        { on: "#825613", right: "#217049", wrong: "#b63a25" }[status] ||
        "#e8eee4";
      ctx.fillRect(x, top, 60, 42);
      ctx.fillStyle = status ? "white" : "#515b50";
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
    `<div class="row wrap">${btn("card", "查看答题卡", "compact")}${r.pk ? "" : btn("rank", "排行榜", "compact")}${second < r.ids.length && !r.pk ? btn("retry", "重练错题与未答", "compact") : ""}</div>`
  );
}
function challenge(kind) {
  const pk = kind === "pk",
    daily = kind === "daily";
  const ids = distinct.map((q) => positions.get(q));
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
    `<div class="stack"><p>${pk ? "同一设备，两人依次做同一组题。每人交卷一次，答对多者获胜。对局不计入个人进度或排行榜。" : daily ? "每天从当前题库抽取一组题目，同一天题目相同。" : "从当前题库随机抽取，按题号去重。"}</p>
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
  const right = r.ids.filter((i, k) => r.picks[k] === items()[i].answer).length;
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
 <input type="color" value="#c54b29" aria-label="笔颜色"><input type="range" min="1" max="12" value="3" aria-label="线宽">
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
     const pool = state.byPaper ? qs : unique(qs);
     const types = ["单选", "多选", "判断"]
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
}
function practiceAction(a, x, r, q) {
  switch (a) {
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
      if (type === "p") modal.querySelector('[data-action="useAll"]').click();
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
        r.ids.filter((i, k) => !r.done[k] || r.picks[k] !== items()[i].answer),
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
        style: r.style || r.mode,
        instant: r.instant,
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
      save();
      render();
      break;
    }
    case "reveal":
    case "hideAnswer":
      if (!r.finished && r.mode === "recite") {
        (r.revealed ??= {})[r.pos] = a === "reveal";
        save();
        render();
      }
      break;
    case "unwrong":
      (state.data[q.id] ??= {}).wrong = false;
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
