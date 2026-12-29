"use strict";
const solo = typeof packaged !== "undefined",
  $ = (s) => document.querySelector(s),
  main = $("main"),
  modal = $("dialog");
const icons = {
  batch: "M4 5h12v16H4zM8 2h12v15M7 11l2 2 4-5M7 17h6",
  recite: "M4 4h16v16H4zM9 9a3 3 0 1 1 4 3q-1 0-1 2m0 3v.1",
  book: "M12 6Q8 2 2 5v15q6-3 10 0 4-3 10 0V5q-6-3-10 1v14",
  home: "M3 10l9-8 9 8v11h-6v-7H9v7H3z",
  banks: "M4 4h13a3 3 0 0 1 3 3v14H6a3 3 0 0 1-3-3V5zM4 16h16M8 8h7",
  wrong: "M5 3h14v18H5zM9 8l6 6m0-6-6 6",
  fav: "M12 2l3 6.6 7 1-5 5 1.2 7L12 18l-6.2 3.6 1.2-7-5-5 7-1Z",
  history: "M3 11a9 9 0 1 1 2 7M3 4v7h6m3-4v6l3 2",
  arrow: "M4 12h16m-6-6 6 6-6 6",
  close: "M6 6l12 12M18 6 6 18",
  random:
    "M3 6h3c5 0 6 12 12 12h3m-3-3 3 3-3 3M3 18h3c5 0 6-12 12-12h3m-3-3 3 3-3 3",
  exam: "M5 4h14v17H5zM9 2h6v4H9zM9 11h6m-6 5h3",
  study:
    "M12 4a9 9 0 1 1-9 9 9 9 0 0 1 9-9m0 5a4 4 0 1 0 0 8 4 4 0 0 0 0-8m0 4 9-10",
  search: "M20 20l-5-5M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0",
  plus: "M12 4v16M4 12h16",
  settings: "M3 7h6m4 0h8M3 17h10m4 0h4M9 4h4v6H9zm4 10h4v6h-4z",
};
const icon = (i) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${icons[i]}"/></svg>`;
const esc = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
function rich(s) {
  return esc(s).replace(
    /\[img:((题目图|公式图|images)\/[\w.-]+)\]/g,
    (token, path, kind) => {
      if (personal() === (kind === "images")) return token;
      const src = solo ? bank.pictures?.[path]?.path
        : "/img/" + (personal() ? "" : bank.id + "/") + path;
      if (!src) return token;
      return '<img class="' + (kind === "公式图" ? "formula" : "") +
        '" src="' + esc(src) + '" alt="' + (kind === "images" ? "题目配图" : kind) + '" loading="lazy">';
    },
  );
}
const btn = (a, t, c = "", i = "") =>
  `<button data-action="${a}" class="${c}">${i ? icon(i) : ""}${t}</button>`;
function select(id, label, opts, value) {
  return `<label>${label}<select id="${id}">${opts.map(([k, v]) => `<option value="${esc(k)}" ${k == value ? "selected" : ""}>${esc(v)}</option>`).join("")}</select></label>`;
}
function popup(title, html) {
  modal.innerHTML = `<div class="split"><h2>${title}</h2><button data-action="close" class="flat compact" aria-label="关闭">${icon("close")}</button></div>${html}`;
  modal.showModal();
}
let notice;
function toast(s) {
  if (modal.open) {
    let p =
      modal.querySelector(".error") ||
      modal.appendChild(document.createElement("p"));
    p.className = "error wrong";
    p.textContent = s;
    return;
  }
  $("#toast").textContent = s;
  clearTimeout(notice);
  notice = setTimeout(() => ($("#toast").textContent = ""), 3500);
}
async function request(url, data) {
  const r = await fetch(
    url,
    data === undefined
      ? {}
      : { method: "POST", body: data, headers: { "X-Quiz": "1" } },
  );
  if (!r.ok) { logEvent("本地服务",r.status);throw Error(await r.text()); }
  return data === undefined ? r.json() : r.text();
}
const nav = {
  home: "首页",
  banks: "题库",
  wrong: "错题本",
  fav: "收藏",
  history: "记录",
};
const modes = {
  book: ["顺序练习", "按章节，逐题看解析"],
  random: ["随机练习", "打乱题序，不重复抽题"],
  batch: ["整组对答案", "不限时，做完再看"],
  recite: ["背诵模式", "先回忆，再翻答案"],
  exam: ["模拟考试", "限时组卷，交卷评分"],
  study: ["背题模式", "对照答案与解析"],
};
let bank,
  banks,
  state,
  all,
  positions,
  distinct,
  papers,
  view = "home",
  timer,
  pending = Promise.resolve(),
  query = "",
  sourceFilter = new Set(),
  platformPackaging = false,
  tagMode = "any",
  libraryOrder = "orig",
  page = 0,
  review;
const activeTags = new Map();
const personal = () => bank.id === "errrc-xingce";
const level = (q) => state.levels[q.id] || q.rating;
const unique = (qs) => {
  let ids = new Set();
  return qs.filter((q) => !ids.has(q.id) && ids.add(q.id));
};
const key = () => "go-quiz-v1-" + bank.id;
const current = () => review || state.run;
// Saved runs and PDFs use original paper positions, including on older installs.
let paperItems;
const items = () => paperItems;
function indexPapers(b) {
  if (!b.paperIndex) return b.questions;
  const byID = new Map(b.questions.map(q => [q.id, q]));
  return b.paperIndex.flatMap(({ paper, ocrSource, ids, materials }) =>
    ids.map(id => {
      const q = byID.get(id);
      return { ...q, paper, ocrSource, material: materials && Object.hasOwn(materials, id) ? materials[id] : q.material };
    }),
  );
}
const progress = (q) => state.data[q.id] || {};
const subset = (type) =>
  all.filter((q) =>
    type === "notes"
      ? !!progress(q).note?.trim()
      : type === "fav"
        ? progress(q).fav
        : type === "wrong"
          ? progress(q).wrong
          : true,
  );
// A reload cancels queued fetches. Keep the most recent unsent snapshot in
// this tab only, and recover it on reload of the same bank and server.
let unsaved;
const restoreKey = "go-quiz-pending";
window.addEventListener("pagehide", () => {
  if (!unsaved) return;
  try {
    sessionStorage.setItem(restoreKey, JSON.stringify(unsaved));
  } catch {}
});
function recoverState() {
  try {
    const copy = JSON.parse(sessionStorage.getItem(restoreKey));
    sessionStorage.removeItem(restoreKey);
    if (
      copy?.id === bank.id &&
      performance.getEntriesByType("navigation")[0]?.type === "reload"
    )
      return JSON.parse(copy.txt);
  } catch {}
}
function save() {
  if(view==="run" && state.run && !review)state.run.updated=Date.now();
  const id = bank.id,
    txt = JSON.stringify(state);
  if (solo) {
    try {
      localStorage.setItem(key(), txt);
    } catch {
      toast("存储不可用，进度仅在本次有效");
    }
  } else {
    const snapshot = { id, txt };
    unsaved = snapshot;
    pending = pending
      .then(async () => {
        // Skip intermediate writes if another keystroke is already queued.
        if (unsaved !== snapshot) return;
        await request("/state/" + id, txt);
        if (unsaved === snapshot) unsaved = null;
      })
      .catch((e) => toast("进度保存失败 " + e.message));
  }
  return pending;
}
async function load(id) {
  listening.clear();
  clearInterval(timer);
  main.textContent = "正在打开题库…";
  $("header").innerHTML = "";
  await pending;
  if (solo) banks = [packaged];
  else [banks, platformPackaging] = await Promise.all([request("/banks"), request("/platform-packaging")]);
  if (!banks.length) {
    state = {};
    main.innerHTML = `<section class="stack box"><img width="72" src="logo.png" alt=""><h2>知晴</h2><p>导入行测真题或自己的题库，开始练习。</p>${btn("import", "导入题库", "primary")}${btn("excel","Excel 建库")}${btn("settings","设置","on","settings")}</section>`;
    return;
  }
  bank = solo
    ? packaged
    : await request("/bank/" + (banks.find((b) => b.id === id) || banks[0]).id);
  let saved = {},
    recovered;
  if (solo) {
    try {
      saved = JSON.parse(localStorage.getItem(key())) || {};
    } catch {}
  } else {
    if (!id) recovered = recoverState();
    saved = recovered || (await request("/state/" + bank.id));
    nickname = (await (await fetch("/nickname")).text()) || "我的学习";
  }
  if (solo && saved.levels)
    for (const [id, old] of Object.entries(saved.levels)) {
      if (old >= 1 && old <= 8)
        saved.levels[id] = [0, 1000, 1150, 1300, 1450, 1600, 1800, 2000, 2200][
          old
        ];
    }
  state = {
    history: [],
    ...saved,
    data: Object.assign(Object.create(null), saved.data),
    levels: Object.assign(Object.create(null), saved.levels),
  };
  delete state.byPaper;
  paperItems = indexPapers(bank);
  distinct = unique(items());
  initPractice();
  if (recovered) save();
  all = distinct;
  papers = new Map();
  for (const { paper } of items())
    if (paper) papers.set(paper, (papers.get(paper) || 0) + 1);
  positions = new Map(items().map((q, i) => [q, i]));
  if (!solo && id) await request("/select/" + bank.id, "");
  render("home");
}
function head() {
  document.body.classList.toggle("landing", view === "home");
  updateBar();
  const brand = '<button class="brand" data-action="home"><img class="brand-logo" src="logo.png" alt="">知晴</button>';
  if (view === "shelf") {
    $("header").innerHTML = `<div>${brand}<div class="tools">
      ${btn("home", "返回首页", "flat compact")}${btn("import", "导入题库", "primary compact", "plus")}
    </div></div>`;
    return;
  }
  $("header").innerHTML =
    `<div>${brand}<nav>${Object.entries(
      nav,
    )
      .map(([k, n]) => btn(k, n, view === k ? "on" : "", k))
      .join(
        "",
      )}</nav>${view === "run" ? runTools(current()) : `<div class="tools">${solo ? "" : btn("import", "导入", "compact", "plus")}${btn("settings", "设置", "primary settings-open", "settings")}</div>`}</div>`;
}
function render(v) {
  clearTimeout(autoAdvance);
  clearInterval(timer);
  if (v) {
    view = v;
    activeTags.clear();
    tagMode = "any";
    libraryOrder = "orig";
    query = "";
    sourceFilter = new Set();
    page = 0;
    window.scrollTo(0, 0);
  }
  if (view in nav || view === "notes") review = null;
  readingSizes?.disconnect();
  if (view !== "run") listening.clear();
  head();
  if (view === "shelf" && !solo) return openShelf();
  if (view === "home") home();
  else if (view === "run") question();
  else if (view === "report") report();
  else if (view === "history") historyPage();
  else library();
}
function stats(list) {
  return `<div class="stats">${list.map(([n, t]) => `<div><b>${n}</b><small>${t}</small></div>`).join("")}</div>`;
}
let nickname = "我的学习",
  avatarVersion = 0;
function petals() {
  return `<div class="petals" aria-hidden="true">${Array.from({ length: 15 }, (_, i) => `<i style="left:${(i * 47) % 100}%;animation-duration:${8 + (i % 6)}s;animation-delay:-${i * 1.31}s"></i>`).join("")}</div>`;
}
const avatar = () =>
  `<img class="portrait ${nickname === "我的学习" ? "default" : ""}" alt="头像" src="${solo ? "logo.png" : "/avatar?v=" + avatarVersion}">`;
function home() {
  const practiced = all.filter((q) => progress(q).n).length,
    pct = Math.round((100 * practiced) / all.length);
  const n = distinct.reduce((a, q) => a + (progress(q).n || 0), 0),
    correct = distinct.reduce((a, q) => a + (progress(q).ok || 0), 0);
  const list = sections()
    .map((s, i) => {
      const qs = all.filter((q) => q.section === s),
        done = qs.filter((q) => progress(q).n).length,
        accuracy = accuracyOf(qs);
      return btn(
        "section:" + i,
        `<span class="index">${String(i + 1).padStart(2, "0")}</span><span class="chapter-name">${esc(s)}</span><span class="bar"><i style="width:${(100 * done) / qs.length}%"></i></span><small>${done} / ${qs.length}${accuracy ? "　" + accuracy : ""}</small>${icon("arrow")}`,
        "chapter",
      );
    })
    .join("");
  main.innerHTML = `<section class="hero">${petals()}<h1>${esc(bank.title)}</h1>
 <p>${bankSize()}</p>
 ${btn(current() ? "resume" : "setup:book", (current() ? `继续练习 · ${current().pos + 1}/${current().ids.length}` : "开始练习") + icon("arrow"), "primary")}
 <svg class="waves" viewBox="0 0 1200 65" preserveAspectRatio="none"><path opacity=".42" d="M0 13Q270 -20 620 27T1200 7V66H0Z"/><path opacity=".6" d="M0 14Q340 78 730 22T1200 27V66H0Z"/><path d="M0 29Q300 0 600 37T1200 26V66H0Z"/></svg></section>
 <div class="journal"><aside class="stack"><section class="box profile">
 <div class="identity">${solo ? avatar() : btn("profile", avatar(), "edit")}<div class="bio"><h2>${esc(nickname)}</h2><small>${personal() ? "真题自习室" : "知晴自习室"}</small></div></div>
 ${stats([
   [practiced, "已练习"],
   [subset("wrong").length, "错题"],
   [subset("fav").length, "收藏"],
 ])}
 ${dailyInfo()}
 ${practiceHeatmap()}
 <div class="progress"><div class="split"><small>题库进度</small><b>${pct}%</b></div><div class="bar"><i style="width:${pct}%"></i></div>
 <div class="split"><small>正确率　${n ? Math.round((correct * 100) / n) + "%" : "—"}</small>${btn("history", "学习记录", "flat compact")}</div></div>
 <div class="bankpick">${solo ? esc(bank.title) : switcher()}${btn("about", personal() ? "仅限个人学习 · 来源与许可" : "题库来源与许可", "flat compact")}</div>
 </section></aside>
 <div class="stack"><section class="box"><div class="split"><h2>练习模式</h2>${btn("setup:exam", solo ? "知识点与难度组卷" : "知识点与难度组卷 / PDF", "on compact", "settings")}</div>
 <div class="modes">${Object.entries(modes)
   .map(([k, [t, d]]) =>
     btn(
       "setup:" + k,
       `<span class="tile">${icon(k)}</span><span>${t}<small>${d}</small></span>`,
     ),
   )
   .join("")}</div>${quickTools()}</section>
 ${studyHome()}
 <section class="box ladder"><div class="split"><h2>分段练习</h2><small>${personal() ? "初始分为估算值" : "按难度范围选题"}</small></div><div class="ranges">${ranges
   .map(([lo, hi, label], i) => {
     const size = all.filter((q) => level(q) >= lo && level(q) <= hi).length;
     return `<button data-action="range:${i}" ${size ? "" : "disabled"}>${label}<small>${size} 题</small></button>`;
   })
   .join("")}</div></section>
 <section class="box chapters"><div class="split"><h2>专题训练</h2>${btn("directory", "题库目录", "compact on", "book")}</div>${list}</section>
 </div></div>
 <footer>知晴　·　${solo ? "github.com/guohuiyuan/go-quiz" : '<a href="https://github.com/guohuiyuan/go-quiz" target="_blank" rel="noopener">Go Quiz 源代码</a>'}　·　程序 AGPL v3${personal() ? "　·　题库 ERRRC/xingcezhenti，适用原许可" : ""}</footer>`;
  bindCalendar();
  sectionFilters(main.querySelector(".chapters"), ".chapter", sections());
}
const ranges = [
  [800, 1700, "≤ 1700"],
  [1701, 2000, "1701–2000"],
  [2001, 4000, "> 2000"],
];
function scoreInput(id, label, value) {
  return `<label>${label}<input id="${id}" type="number" min="800" max="4000" step="1" inputmode="numeric" required value="${value}"></label>`;
}
function scoreTag(q) {
  const r = level(q);
  return `<span class="score band${r <= 1300 ? 1 : r <= 1700 ? 2 : r <= 2000 ? 3 : 4}" title="${state.levels[q.id] ? "手动校准" : personal() ? "估算难度分" : "题库难度分"}">${r} 分</span>`;
}
function updateBar() {
  document.body.classList.toggle("floating", window.scrollY > 90);
}
window.addEventListener("scroll", updateBar, { passive: true });
function bankSize() {
  return papers.size
    ? `${papers.size} 套卷 · ${distinct.length} 题`
    : `${sections().length} 个章节　·　${all.length} 道题目`;
}
function switcher() {
  return btn("shelf", "我的书架 · " + banks.length + " 本", "compact on shelf-open", "book") + select(
    "switch",
    "",
    banks.map((b) => [
      b.id,
      b.title + " · " + b.n + " 题",
    ]),
    bank.id,
  );
}
function sections() {
  return [...new Set(items().map((q) => q.section))];
}
// Keep the original section as the practice key, including regional paper terminology.
const xingceGroups = [
  ["政治理论", /^(政治理论|时事政治|新思想)$/],
  ["常识判断", /^(常识|基本常识|人文常识|经济常识|科技常识)/],
  ["言语理解与表达", /^(言语|阅读理解|片段阅读|段落阅读|语句表达|实词填空|选词填空|逻辑填空)/],
  ["数量关系", /^(数量关系|数字推理|数学运算)/],
  ["判断推理", /^(判断推理|推理判断|定义判断|逻辑推理|类比推理|图形推理|演绎推理|逻辑判断|科学推理|思维能力测验)/],
  ["资料分析", /^(资料分析|资科分析|资料分斩|增长|比重)$/],
];
function sectionGroups(label, xingce) {
  const parts = label.split(" · ");
  if (!xingce) return parts.length > 1 ? [parts[0].trim()] : [];
  if (parts[0] === "行测" && parts.length > 1) parts.shift();
  const [area, topic] = parts;
  if (area === "数理能力" || area === "数量关系与资料分析") {
    if (!topic || topic === "综合") return ["数量关系", "资料分析"];
    if (/统计[图表]|资料|增长|比重|现期|基期|综合分析|比值|两期平均数/.test(topic)) return ["资料分析"];
    return ["数量关系"];
  }
  return [xingceGroups.find(([, pattern]) => pattern.test(area))?.[0] || area];
}
// Filter rendered rows in place so practice actions keep their original section indices.
function sectionFilters(root, selector, labels, copyFrom) {
  const xingce = personal() || bank.id.startsWith("gk-xc-") ||
    (bank.id.startsWith("kb-") && bank.title.includes("行测"));
  if (labels.length < (xingce ? 2 : 4)) return;
  const prefixes = labels.map((s) => sectionGroups(s, xingce));
  const present = new Set(prefixes.flat());
  const ordered = xingce ? xingceGroups.map(([s]) => s).filter(s => present.has(s)) : [];
  const groups = [...new Set([...ordered, ...present])];
  const grouped = groups.length > 1 && (xingce || groups.length < labels.length);
  if (!grouped && labels.length < 10) return;
  const rows = [...root.querySelectorAll(selector)];
  const tools = document.createElement("div");
  tools.className = "section-filters";
  tools.innerHTML = `${grouped ? `<select aria-label="专题分组"><option value="">全部分组</option>${groups.map((s) => `<option>${esc(s)}</option>`).join("")}</select>` : ""}
    <input type="search" placeholder="搜索专题" aria-label="搜索专题">
    <small role="status"></small>`;
  rows[0].before(tools);
  const group = tools.querySelector("select"), search = tools.querySelector("input");
  if (copyFrom) {
    if (group) group.value = copyFrom.querySelector("select")?.value || "";
    search.value = copyFrom.querySelector("input").value;
  }
  function filter() {
    const words = search.value.trim().toLowerCase().split(/\s+/);
    let count = 0;
    rows.forEach((row, i) => {
      row.hidden = !!group?.value && !prefixes[i].includes(group.value) ||
        !words.every((word) => [labels[i], ...prefixes[i]].some(s => s.toLowerCase().includes(word)));
      if (!row.hidden) count++;
    });
    tools.querySelector("small").textContent = count ? `${count} 个专题` : "没有匹配的专题";
  }
  search.oninput = filter;
  if (group) group.onchange = filter;
  filter();
}
function options(list) {
  return [["", "全部"], ...list.map((v) => [v, v])];
}
function pdfControls() {
  return `<div class="pdf-controls stack">
 <div class="fields">
 ${select(
   "layout",
   "做题本版式",
   [
     ["portrait", "竖版 A4 · 每页 3 题"],
     ["wide", "横版 · 每页 1 题"],
     ["quick", "速刷 A4 · 每页 7 题"],
   ],
   "portrait",
 )}
 ${select(
   "part",
   "导出方式",
   [
     ["combined", "合并 PDF"],
     ["both", "双册 ZIP"],
     ["answers", "仅答案 PDF"],
   ],
   "combined",
 )}
 </div>
 <small id="pdfHint" aria-live="polite"></small>
 <label class="row"><input type="checkbox" id="explain">附详细解析</label>
 <button type="button" class="on" id="pdf">导出 PDF</button>
 ${personal() ? "<small>行测真题仅供个人学习，请勿转发。</small>" : ""}
 <small role="status" id="pdfStatus"></small></div>`;
}
function bindPDF(selection) {
  const part = $("#part"),
    button = $("#pdf"),
    status = $("#pdfStatus");
  part.onchange = () => {
    $("#pdfHint").textContent = {
      combined: "同一份 PDF，先排题目，再排含原题的答案。",
      both: "压缩包内有两份 PDF，分别是题目册和含原题的答案册。",
      answers: "只导出答案册，每道题先列原题，再给答案。",
    }[part.value];
    button.textContent = part.value === "both" ? "导出双册 ZIP" : "导出 PDF";
  };
  part.onchange();
  button.onclick = async () => {
    const ids = selection();
    if (!ids) return;
    const save = new URLSearchParams(location.search).get("desktop") === "1";
    const id = bank.id;
    const opts = {
      ids,
      layout: $("#layout").value,
      part: part.value,
      explain: $("#explain").checked,
      save,
    };
    button.disabled = true;
    status.textContent = `正在排版 ${ids.length} 题…`;
    try {
      await pending;
      const r = await fetch("/pdf/" + id, {
        method: "POST",
        headers: { "X-Quiz": "1" },
        body: JSON.stringify(opts),
      });
      if (!r.ok) { logEvent("本地服务",r.status);throw Error(await r.text()); }
      if (save) status.textContent = "已保存至 " + (await r.text());
      else {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(await r.blob());
        a.download = `知晴-${id}-${ids.length}题-${{ combined: "题目与答案.pdf", answers: "答案含原题.pdf", both: "双册.zip" }[opts.part]}`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 60000);
        status.textContent = `已导出 ${ids.length} 题`;
      }
    } catch (e) {
      status.textContent = "导出失败 · " + e.message;
    } finally {
      if (status.isConnected) status.scrollIntoView({ block: "nearest" });
      button.disabled = !!$("#count") && +$("#count").max === 0;
    }
  };
}
function setup(
  mode,
  section = "",
  source = "all",
  range = [800, 4000],
  fromList = false,
) {
  const pool = fromList ? listMatches() : items();
  const order = select(
    "order",
    "出题顺序",
    [
      ["original", "原始顺序"],
      ["asc", "难度从低到高"],
      ["desc", "难度从高到低"],
      ["random", "随机抽题"],
    ],
    mode === "random" ? "random" : "original",
  );
  const paperCounts = fromList ? new Map() : papers;
  if (fromList) {
    for (const {paper} of pool)
      if (paper) paperCounts.set(paper, (paperCounts.get(paper) || 0) + 1);
  }
  const sourceNames = sourceFilter.size > 2
    ? `已选 ${sourceFilter.size} 份出处`
    : [...sourceFilter].map(sourceLabel).join(" 或 ");
  const context = fromList ? [nav[view] || "笔记本", sourceNames, chosenTagLabel(), query.trim()].filter(Boolean).map(esc).join(" · ") : "";
  let draft;
  function preview() {
    if (!$("#count").reportValidity() || !+$("#count").value) return;
    return (draft ??= choose());
  }
  popup(
    mode === "exam" && !solo ? "知识点与难度组卷" : modes[mode][0],
    `<div class="stack">${context ? `<small class="list-context">来自${context} · ${unique(pool).length} 题</small>` : ""}<div class="paper-fields stack">${select("section", "章节", options([...new Set(pool.map(q => q.section))]), section)}
 ${paperCounts.size ? select("paper", "试卷", [["", "全部试卷"], ...Array.from(paperCounts, ([p, n]) => [p, `${p} · ${n} 题`])], "") : ""}
 </div>${topicFields(pool)}${modeFields(mode, pool)}<div class="row wrap presets">${[[800, 4000, "全部"], ...ranges].map(([lo, hi, label]) => `<button class="compact" data-low="${lo}" data-high="${hi}">${label}</button>`).join("")}</div>
 <div class="fields">${scoreInput("min", "最低难度分", range[0])}${scoreInput("max", "最高难度分", range[1])}</div>
 <div class="${mode === "exam" ? "fields" : ""}">${select(
   "scope",
   fromList ? "在当前列表内筛选" : "出题范围",
   [
     ["all", fromList ? "当前列表全部题目" : "全部题目"],
     ["new", "仅未做"],
     ["wrong", "错题本"],
     ["fav", "收藏"],
     ["notes", "有笔记"],
     ["second", "二刷 · 易错与标记"],
     ["sprint", "冲刺 · 反复出错"],
   ].filter(([key]) => !fromList || source === "all" || key !== "all"),
   source,
 )}${mode === "exam" ? order : ""}</div>
 <div class="fields"><label>题量<input id="count" type="number" min="1" required></label>${mode === "exam" ? '<label>时间（分钟）<input id="minutes" type="number" min="1" max="300" value="15" required></label>' : ""}</div>
 ${mode === "exam" ? "" : order}
 <div class="split"><small id="matched"></small>${btn("useAll", "全部选取", "flat compact")}</div>${current() ? '<small class="wrong">开始新练习将替换未完成的练习。</small>' : ""}</div>${solo ? "" : pdfControls()}${btn("start:" + mode, mode === "exam" ? "开始考试" : "开始作答", "primary")}`,
  );
  $("#scope").questionPool = pool;
  // null tracks the full match count, including when a filter is removed.
  let wanted = null;
  $("#count").oninput = () => {
    draft = null;
    wanted = Number($("#count").value) || null;
  };
  modal.querySelector('[data-action="useAll"]').onclick = () => {
    wanted = null;
    adjust();
  };
  modal.querySelector(".primary").onclick = () => {
    const ids = preview();
    if (!ids || ($("#minutes") && !$("#minutes").reportValidity())) return;
    const orderMode = $("#order").value === "random" ? "random" : "book";
    start(mode === "exam" ? "exam" : orderMode, ids);
  };
  if (!solo) bindPDF(preview);
  function adjust() {
    draft = null;
    if (!solo) $("#pdfStatus").textContent = "";
    const lo = $("#min"),
      hi = $("#max"),
      bad = !lo.validity.valid || !hi.validity.valid;
    const n = bad ? 0 : candidates().length;
    $("#matched").textContent = bad
      ? "请输入 800–4000 的整数"
      : +lo.value > +hi.value
        ? "最低分不能高于最高分"
        : `匹配 ${n} 题 · 难度分范围 800–4000`;
    $("#count").max = n;
    $("#count").value = Math.min(wanted ?? n, n);
    modal.querySelector(".primary").disabled = !n;
    if (!solo) $("#pdf").disabled = !n;
    modal.querySelector('[data-action="useAll"]').disabled = !n;
    for (const el of modal.querySelectorAll("[data-low]"))
      el.classList.toggle(
        "on",
        el.dataset.low === lo.value && el.dataset.high === hi.value,
      );
  }
  for (const el of modal.querySelectorAll("[data-low]"))
    el.onclick = () => {
      $("#min").value = el.dataset.low;
      $("#max").value = el.dataset.high;
      adjust();
    };
  modal
    .querySelectorAll("#section,#paper,#scope,#order,#min,#max,#kind,#tagMatch")
    .forEach((el) => (el.oninput = adjust));
  bindTags(adjust);
  adjust();
}
function candidates() {
  const lo = +$("#min").value,
    hi = +$("#max").value,
    p = $("#paper")?.value,
    s = $("#section").value,
    kind = $("#kind")?.value,
    selected = $("#tagChoices")?.selectedTags,
    allTags = $("#tagMatch")?.value === "all",
    topicType = $("#topicType")?.value,
    scope = $("#scope").value;
  const matches = $("#scope").questionPool.filter(
    (q) =>
      (!p || q.paper === p) &&
      (!s || q.section === s) &&
      (!kind || questionType(q) === kind) &&
      matchesTags(q, topicType, selected, allTags) &&
      level(q) >= lo &&
      level(q) <= hi &&
      (scope === "all" || inScope(q, scope)),
  );
  return unique(matches);
}
function choose() {
  const qs = candidates(), order = $("#order").value;
  if (order === "asc") qs.sort((a, b) => level(a) - level(b));
  if (order === "desc") qs.sort((a, b) => level(b) - level(a));
  if (order === "random")
    for (let i = qs.length - 1; i > 0; i--) {
      let j = Math.floor(Math.random() * (i + 1));
      [qs[i], qs[j]] = [qs[j], qs[i]];
    }
  return qs.slice(0, +$("#count").value).map((q) => positions.get(q));
}
function start(mode, ids, options = {}) {
  const orderMode = mode === "random" ? "random" : "book";
  const minutes =
    mode === "exam" ? +(options.minutes || $("#minutes")?.value || 15) : 0;
  const style =
    options.style ||
    (modal.open && $("#feedback")?.value) ||
    defaultStyle(mode);
  if (style === "study" || style === "recite" || style === "batch")
    mode = style;
  else if (mode !== "random" && mode !== "exam") mode = "book";
  review = null;
  modal.close();
  state.run = {
    ids,
    mode,
    style,
    minutes,
    orderMode,
    revealed: {},
    started: Date.now(),
    ...options,
    instant: style === "instant",
    randomOptions:
      (options.whole ? !!options.shuffle : !!state.settings.shuffle) && mode !== "exam",
    pos: 0,
    self: {},
    picks: {},
    done: {},
    end: minutes ? Date.now() + minutes * 60000 : 0,
  };
  save();
  render("run");
}
function record(q, a, correct = matchesAnswer(q, a)) {
  if (!a) return;
  trackAnswer(q);
  const p = (state.data[q.id] ??= {});
  p.n = (p.n || 0) + 1;
  p.ok = (p.ok || 0) + Number(correct);
  if (!correct) {
    p.misses = (p.misses || 0) + 1;
    p.wrong = true;
  } else if (!state.settings.keepWrong) p.wrong = false;
  if (q.options?.length) {
    (p.attempts ||= []).unshift({at:Date.now(), choice:a, ok:correct});
    p.attempts.length = Math.min(12, p.attempts.length);
  }
  p.last = q.options?.length ? a : true;
}
function finish(submitDrafts = false) {
  const r = state.run;
  if (!r || r.finished) return;
  if (r.pk && !r.pk.first) return nextPlayer(r);
  if (deferred(r) || submitDrafts)
    r.ids.forEach((i, k) => {
      if (!r.pk && !r.done[k] && !manual(items()[i])) record(items()[i], r.picks[k] || "");
      r.done[k] = true;
    });
  r.finished = true;
  r.pos = 0;
  r.date = new Date().toLocaleString("zh-CN");
  if (!isReading(r)) {
    state.history.unshift({ ...r });
    state.history = state.history.slice(0, 20);
  }
  review = r;
  if(!r.pk && !r.end)state.runEnded=Date.now();
  state.run = null;
  if (!isReading(r) && !r.pk) syncCount(false);
  save();
  render("report");
}
function score(r) {
  return r.ids.filter((_, k) => rightAt(r, k)).length;
}
function report() {
  const r = current(),
    n = r.ids.length,
    pendingSelf = pendingGrades(r),
    graded = n - pendingSelf.length,
    ok = score(r);
  main.innerHTML = `<section class="box stack article"><h2>${isReading(r) ? "背题结束" : "本组完成"}</h2>${
    isReading(r)
      ? `已浏览 ${Object.keys(r.seen || {}).length} / ${n} 题`
      : stats([
          [graded ? Math.round((ok / graded) * 100) + "%" : "—", pendingSelf.length ? "已判正确率" : "正确率"],
          [ok, "答对"],
          [graded - ok, "答错或未答"],
        ])
  }
 ${!isReading(r) && pendingSelf.length ? btn("jump:" + pendingSelf[0], "待自评 " + pendingSelf.length + " 题 · 去自评", "on") : ""}
 ${unitReport(r)}${extraReport(r)}<div class="row wrap">${r.ids.map((i, k) => btn("jump:" + k, k + 1, "compact " + (isReading(r) ? "" : awaitingGrade(r, k) ? "on" : rightAt(r, k) ? "right" : "wrong"))).join("")}</div>
 <small>点击题号查看解析</small>${solo ? "" : btn("currentPDF", "导出本卷 PDF")}${btn("home", "返回首页", "primary")}</section>`;
}

function question() {
  const r = current(),
    { ids, pos, mode, picks } = r,
    q = items()[ids[pos]],
    p = progress(q),
    a = isReading(r) || (r.finished && !r.done[pos]) ? "" : picks[pos] || "",
    exam = deferred(r) && !r.finished,
    order = optionOrder(r, q),
    brief = briefFeedback(r, q),
    show = r.finished || mode === "study" ||
      (mode === "recite" ? r.revealed?.[pos] : !exam && !brief && r.done[pos]),
    last = pos === ids.length - 1;
  if (isReading(r) && !r.finished && !r.seen?.[pos]) {
    (r.seen ??= {})[pos] = true;
    save();
  }
  const oldMaterial = $("#readingMaterial");
  const sameMaterial = oldMaterial && items()[+oldMaterial.dataset.index]?.material === q.material;
  const openMaterial = !sameMaterial || oldMaterial.open;
  selectedWord = "";
  main.innerHTML = `<div class="stack article practice-page"><div class="split">${btn(r.finished ? "report" : "home", r.finished ? "返回结果" : "暂存退出", "compact")}<b>${esc(runLabel(r))}　${pos + 1} / ${ids.length}</b>${btn("card", r.finished ? "答题卡" : '<span id="time"></span> 答题卡', "compact")}</div>
 <div class="bar"><i style="width:${(100 * (pos + 1)) / ids.length}%"></i></div><div class="box stack">
 <div class="split"><div class="row wrap"><span class="badge">${questionType(q)}</span>${r.pk && !r.finished ? scoreTag(q) : btn("rate", scoreTag(q), "flat compact")}<small>${!show && (exam || mode === "random") ? "" : esc(q.section) + " " + tagsFor(q).map(t => `<span class="knowledge-tag" title="${esc(t.id)}">${esc(t.name)}${t.type ? " · " + topicLabels[t.type] : ""}</span>`).join(" ")}</small></div>${r.pk && !r.finished ? "" : btn("star", p.fav ? "已收藏" : "收藏", "compact " + (p.fav ? "on" : ""), "fav")}</div>
 ${(q.paper || q.ocrSource) && state.settings.source !== false ? `<small class="origin-name">${[q.paper, !/^kb-[a-f0-9]{24}$/.test(q.id) && q.id, q.ocrSource && "出处　" + q.ocrSource].filter(Boolean).map(esc).join(" · ")}</small>` : ""}
 ${studyTools(q, r, show, order, brief)}
 ${q.material ? `<div class="reading-split">
   <div class="material-pane">
     <details id="readingMaterial" data-index="${ids[pos]}" ${openMaterial ? "open" : ""}>
       <summary>阅读材料</summary><div class="text note" id="passage">${rich(q.material)}</div>
     </details>
     ${btn("toQuestion", "去答题 ↓", "compact flat")}
   </div>
   <div class="stack response-pane">${btn("toMaterial", "↑ 回看材料", "compact flat")}` : ""}
 <div class="text stem">${rich(q.stem)}</div>
 ${exam && r.done[pos] ? "<small>本题已在逐题模式提交，交卷时会保留原判分。</small>" : ""}
 ${q.options?.length ? choicesHTML(r, q, a, order, show) : writtenHTML(r, q, a, show)}
 ${brief ? verdictHTML(r) : ""}
 ${show && q.options?.length ? `<section class="note stack explanation"><b class="${a === q.answer ? "right" : isReading(r) ? "" : "wrong"}">${isReading(r) ? "" : a === q.answer ? "回答正确　" : `${a ? "你的答案 " + displayLetters(order, a) : "未作答"}　`}正确答案 ${displayLetters(order, q.answer)}</b><div class="text">${rich(q.explanation || "暂无解析")}</div>${order.some((v, i) => v !== i) ? `<small>解析中的原选项对应当前 ${order.map((v, i) => "ABCDEFGHIJKLMNOPQRSTUVWXYZ"[v] + "→" + "ABCDEFGHIJKLMNOPQRSTUVWXYZ"[i]).join("、")}</small>` : ""}</section>` : ""}
 ${show && !r.pk ? `<label>我的笔记<textarea id="note" rows="2" maxlength="2000">${esc(p.note)}</textarea></label>` : ""}
 <div class="practice-actions"><div class="row wrap practice-toolbar">${show && p.wrong && !r.pk ? btn("unwrong", "移出错题本", "compact") : ""}${btn("scratch", "草稿纸", "compact")}${btn("correction", "纠错", "compact")}${mode === "recite" && show && !r.finished ? btn("hideAnswer", "遮住答案", "compact") : ""}</div>
 <div class="split mobilewrap ${state.settings.hideArrows ? "hide-arrows" : ""}">${pos ? btn("prev", "上一题") : ""}${exam ? btn("submit", "交卷", last ? "primary" : "") : ""}${!exam && !show && !brief ? (mode === "recite" ? btn("reveal", "显示答案与解析", "primary") : btn("check", "确认答案", "primary")) : !last ? btn("next", "下一题", "primary") : exam ? "" : btn(r.finished ? "report" : "finish", "查看结果", "primary")}</div></div>${q.material ? "</div></div>" : ""}</div></div>`;
  if (q.options?.length && !show && !isReading(r)) syncChoices(r);
  listening.mount(q, r);
  if (q.material) {
    for (const pane of main.querySelectorAll(".reading-split > *")) readingSizes?.observe(pane);
    // A shared passage may fill several screens above the next question.
    const response = $(".response-pane");
    if (sameMaterial && +oldMaterial.dataset.index !== ids[pos] &&
        response.getBoundingClientRect().top > innerHeight - 120)
      response.scrollIntoView({block: "start"});
  }
  runClock(r);
}
function historyPage() {
  main.innerHTML = `<section class="stack box"><h2>学习记录 · ${esc(bank.title)}</h2><small>最近 20 组练习与考试，点击查看结果</small>${state.history.map((r, k) => btn("historyItem:" + k, `${r.pk ? "双人 PK" : esc(runLabel(r))}　${score(r)} / ${r.ids.length}　${pendingGrades(r).length ? "待自评 " + pendingGrades(r).length + " 题　" : ""}<small>${esc(r.date)}</small>`)).join("") || "还没有完成练习"}</section>`;
}
function listTagPicker() {
  return `<details id="libraryTags">
    <summary><strong>标签筛选</strong><small id="tagInventory"></small>
      <span class="tag-toggle"></span></summary>
    <div class="tag-tools">
      <input type="search" id="listTagQuery" placeholder="查找标签名称、编号或类型" aria-label="查找列表标签">
      ${select("listTagMatch", "", [["any", "匹配任一标签"], ["all", "同时匹配全部"]], tagMode)}
      <button class="flat compact" id="listTagClear">清空已选</button>
    </div>
    <div id="listTagChoices" role="group" aria-label="可选标签"></div>
  </details>`;
}
function bindListTags() {
  const panel = $("#libraryTags"), choices = $("#listTagChoices");
  const input = $("#listTagQuery"), mode = $("#listTagMatch");
  mode.setAttribute("aria-label", "列表标签匹配方式");
  function draw() {
    if (!panel.open) return;
    const needle = normalizeSearch(input.value);
    const rows = [];
    for (const [key, {t, ids}] of panel.catalog) {
      const type = topicLabels[t.type] || "";
      if (needle && !normalizeSearch([t.name, t.id, type, t.type].join(" ")).includes(needle)) continue;
      rows.push(`<label title="${esc(t.id || t.name)}">
        <input type="checkbox" value="${esc(key)}" ${activeTags.has(key) ? "checked" : ""}>
        <span>${esc(t.name)}${type ? ` <small>${type}</small>` : ""}</span>
        <small>${ids.size} 题</small></label>`);
    }
    choices.innerHTML = rows.join("") || `<small>${needle ? "没找到这个标签" : "当前范围内暂无标签"}</small>`;
    choices.scrollTop = 0;
  }
  panel.ontoggle = draw;
  input.oninput = draw;
  choices.onchange = ({target}) => {
    const key = target.value;
    if (target.checked) activeTags.set(key, panel.catalog.get(key).t.name);
    else activeTags.delete(key);
    page = 0;
    results();
  };
  mode.onchange = () => {
    tagMode = mode.value;
    page = 0;
    results();
  };
  $("#listTagClear").onclick = () => {
    activeTags.clear();
    input.value = "";
    page = 0;
    results();
    draw();
  };
  // Keep the scroll position and keyboard focus when toggling individual tags.
  panel.sync = (pool) => {
    if (panel.sourceQuery !== query || panel.sourceFilter !== sourceFilter) {
      panel.sourceFilter = sourceFilter;
      panel.sourceQuery = query;
      const byCount = [...tagCatalog(pool)].sort((a,b) => b[1].ids.size - a[1].ids.size);
      panel.catalog = new Map(byCount);
      draw();
    } else if (panel.open) {
      for (const el of choices.querySelectorAll("input"))
        el.checked = activeTags.has(el.value);
    }
    $("#tagInventory").textContent = panel.catalog.size + " 个" +
      (activeTags.size ? " · 已选 " + activeTags.size : "");
    $("#listTagClear").disabled = !activeTags.size;
  };
}
function chosenTagLabel() {
  return [...activeTags.values()].join(tagMode === "all" ? " 且 " : " 或 ");
}
function sourceLabel(name) {
  const paper = name.match(/^考研英语[（(]([一二])[）)] · papers\/(\d{4})\.json$/);
  if (paper) return `英语${paper[1]} · ${paper[2]}`;
  // Distinguish papers on narrow screens before the long, repeated exam title.
  const exam = name.match(/^\d{2}-([^/]+)\/(\d{4})年(.+)\.md$/);
  if (exam) {
    const title = exam[3].replace(/网友回忆版/g, "").replace(/（([^）]*)）/g, " $1")
      .replace(/(?:公务员录用考试|公务员考试)《行测》试?题/, "").trim();
    return `${exam[2]} ${title} · ${exam[1]}`;
  }
  return name.replace(/\.(pdf|png|jpe?g|md)$/i, "").replace(/^QQ截图(\d{8})(\d{2})(\d{2})(\d{2})$/,
    "截图 $1 · $2:$3:$4").replace(/ · 题目$/, "");
}
function bindSources(sources) {
  const strip = $("#sourceChoices");
  if (!strip) return;
  const entries = sources.map((name, i) => ({ name, i, label:sourceLabel(name) }));
  const years = entries.every(e => /^英语[一二] · \d{4}$/.test(e.label));
  if (years) entries.sort((a,b) => b.label.localeCompare(a.label));
  function chip({name, i, label}, compact = false) {
    const text = compact && years ? label.slice(-4) : label;
    return `<button type="button" class="source-chip" data-source="${i}" aria-pressed="${sourceFilter.has(name)}" title="${esc(name)}" aria-label="${esc(name)}">
      <span>${esc(text)}</span><span class="source-remove" aria-hidden="true">×</span></button>`;
  }
  function refresh() {
    const selected = [], available = [];
    for (const entry of entries) {
      if (sourceFilter.has(entry.name)) selected.push(chip(entry, true));
      else if (available.length < 16) available.push(chip(entry, true));
    }
    strip.innerHTML = selected.join("") + (available.length
      ? `<div class="source-suggestions">${available.join("")}</div>` : "");
  }
  strip.onclick = (e) => {
    const button = e.target.closest("[data-source]");
    if (!button) return;
    const index = button.dataset.source;
    toggleSource(sources[index]);
    if (!e.detail) strip.querySelector(`[data-source="${index}"]`)?.focus();
  };
  strip.refresh = refresh;
  refresh();
  $("#allSources").onclick = () => {
    popup("资料出处", `<div class="stack"><input type="search" id="sourceSearch" aria-label="搜索出处" placeholder="搜索文件名、年份…">
      <div id="sourceGrid" role="group" aria-label="资料出处多选"></div>
      <div class="split"><small role="status" id="sourceCount"></small><div class="row">
        <button id="resetSources" class="compact flat">清除出处</button>
        <button data-action="close" class="primary compact">完成</button></div></div></div>`);
    const input = $("#sourceSearch"), grid = $("#sourceGrid"), clear = $("#resetSources");
    function count() {
      $("#sourceCount").textContent = sourceFilter.size ? `已选 ${sourceFilter.size} 份` : "可多选";
      clear.disabled = !sourceFilter.size;
    }
    function draw() {
      const words = normalizeSearch(input.value).split(/\s+/);
      const matches = entries.filter(e => words.every(w => normalizeSearch(e.name + " " + e.label).includes(w)));
      grid.innerHTML = matches.map(e => chip(e)).join("") || "<small>没有匹配的资料</small>";
      grid.scrollTop = 0;
    }
    input.oninput = draw;
    grid.onclick = (e) => {
      const button = e.target.closest("[data-source]");
      if (!button) return;
      const name = sources[button.dataset.source];
      toggleSource(name);
      button.setAttribute("aria-pressed", sourceFilter.has(name));
      count();
    };
    clear.onclick = () => {
      updateSources(new Set());
      draw();
      count();
    };
    draw();
    count();
    input.focus();
  };
}
function toggleSource(name) {
  // A new set also invalidates the knowledge-tag catalog for the previous scope.
  const next = new Set(sourceFilter);
  if (next.has(name)) next.delete(name);
  else next.add(name);
  updateSources(next);
}
function updateSources(next) {
  sourceFilter = next;
  page = 0;
  $("#sourceChoices").refresh();
  results();
}
function library() {
  const list = subset(view), manage = view === "banks" && !solo;
  const sources = new Set(items().filter(q => view === "banks" || inScope(q, view))
    .map(q => q.ocrSource).filter(Boolean));
  sourceFilter = new Set([...sourceFilter].filter(name => sources.has(name)));
  main.innerHTML = `<section class="stack box library">
    <div class="split library-heading"><div><h2>${nav[view] || "笔记本"}<small>共 ${list.length} 题</small></h2>
      <small>${esc(bank.title)}</small></div>
      <div class="row list-actions">${btn("practice", "开始练习", "", "book")}${btn("listExam", solo ? "组卷" : "组卷 / PDF", "primary", "exam")}</div>
    </div>
    ${manage ? `<div class="manage-bank">${switcher()}${personal() ? "" : btn("export", "导出题库", "compact")}</div>` : ""}
    ${personal() ? btn("about", "ERRRC/xingcezhenti · 仅限个人学习 · 查看使用条款", "compact") : ""}
    <div class="searchbar"><input type="search" id="query" value="${esc(query)}" aria-label="搜索资料出处、题干、标签、题型、题号、试卷或难度" placeholder="搜索题目或出处">
    ${select("sort", "", [["orig","原始顺序"],["asc","难度升序"],["desc","难度降序"]], libraryOrder)}</div>
    ${sources.size ? `<div class="source-filter"><strong>出处</strong>
      <div id="sourceChoices" role="group" aria-label="按资料出处筛选"></div>
      <button id="allSources" class="compact flat" aria-label="选择资料出处，共 ${sources.size} 份，可多选">共 ${sources.size} 份 ›</button></div>` : ""}
    ${listTagPicker()}
    <div id="listSummary" class="split wrap"></div>
    <div id="results" class="list"></div></section>`;
  $("#sort").setAttribute("aria-label", "题目排序");
  bindSources([...sources]);
  bindListTags();
  results();
}
function stemPreview(q) {
  // The ESQ cloze stem is a generic instruction. Show the actual gap in context.
  if (q.unitType === "cloze" && q.material) {
    const number = /^第\s*(\d+)\s*题/.exec(q.stem)?.[1];
    const gap = `（${number}）____`, at = number ? q.material.indexOf(gap) : -1;
    if (at >= 0) {
      const context = s => s.replace(/（\d+）____/g, "____").replace(/\s+/g, " ").trim();
      const left = context(q.material.slice(0,at)).split(/[.!?]\s*/).pop().split(" ").slice(-5).join(" ");
      const right = context(q.material.slice(at+gap.length)).split(" ").slice(0,7).join(" ");
      return esc(`${number}. ${left} ____ ${right}`);
    }
  }
  const text = q.stem.replace(/\[img:[^\]]+\]/g, "〔图〕").replace(/\s+/g," ").trim();
  const limit = /[\u3400-\u9fff]/.test(text) ? 22 : 124;
  const chars = Array.from(text.slice(0, limit * 2 + 1));
  return esc(chars.slice(0, limit).join("") + (chars.length > limit ? "…" : ""));
}
function questionInfo(q, detail = false) {
  const p = progress(q), index = positions.get(q);
  const source = [q.section, q.paper, "题号 " + q.id].filter(Boolean);
  const tags = tagsFor(q).map((t, k) => {
    const label = esc(t.name) + (detail && topicLabels[t.type] ? `<span>${topicLabels[t.type]}</span>` : "");
    return detail
      ? `<span class="list-tag">${label}${t.id ? `<code>${esc(t.id)}</code>` : ""}</span>`
      : `<button class="list-tag" data-action="filterTag:${index}-${k}" aria-pressed="${activeTags.has(tagKey(t))}" title="${esc(t.id || t.name)}" aria-label="筛选标签 ${esc(t.name)}">${label}</button>`;
  });
  if (!detail) {
    const doc = q.ocrSource;
    const origin = doc ? `<button class="origin-chip" data-action="filterSource:${index}"
        title="${esc(doc)}" aria-label="筛选出处 ${esc(doc)}" aria-pressed="${sourceFilter.has(doc)}">
        ${icon("book")}<span>${esc(sourceLabel(doc))}</span></button>` : "";
    const extra = tags.length > 2 ? `<span class="more-labels">+${tags.length - 2}</span>` : "";
    const mobileExtra = doc && tags.length > 1 ? `<span class="mobile-labels">+${tags.length - 1}</span>` : "";
    const status = [p.fav && "★", p.wrong && `错 ${p.misses || 1} 次`, p.note?.trim() && "有笔记"].filter(Boolean);
    return `<div class="question-info">
      <div class="question-head"><span class="kind-label">${questionType(q)}</span>
        ${btn("detail:" + index, stemPreview(q), "open-question")}${scoreTag(q)}</div>
      <div class="preview-tags">${origin}${tags.slice(0,2).join("")}${extra}${mobileExtra}${status.length ? `<small class="preview-status">${status.join(" · ")}</small>` : ""}</div>
      ${view === "notes" ? `<small class="ellipsis">${esc(p.note)}</small>` : ""}
    </div>`;
  }
  const stats = [
    p.fav && '<span class="marked">★ 已收藏</span>',
    p.wrong && '<span class="wrong">错题</span>',
    p.note?.trim() && "有笔记",
    p.n ? `已做 ${esc(p.n)} 次 · 错 ${esc(p.misses || 0)} 次` : "未做",
  ].filter(Boolean);
  return `<div class="question-info">
    <div class="question-head"><span class="kind-label">${questionType(q)}</span>
      ${scoreTag(q)}</div>
    ${tags.length ? `<div class="list-tags">${tags.join("")}</div>` : ""}
    <div class="question-meta"><span class="question-source">${source.map(esc).join(" · ")}</span>
      <span class="question-stats">${stats.join(" ")}</span></div>
    ${q.ocrSource ? `<small class="origin-name">出处　${esc(q.ocrSource)}</small>` : ""}
  </div>`;
}
const normalizeSearch = (s) => String(s).normalize("NFKC").toLowerCase().trim();
const searchIndex = new WeakMap();
function searchable(q) {
  if (!searchIndex.has(q)) {
    const kind = questionType(q);
    searchIndex.set(q, normalizeSearch([
      q.stem, q.section, q.id, q.paper, q.ocrSource, q.ocrSource?.replace(/[\s()（）]/g, ""), kind.endsWith("题") ? kind : kind + "题", q.type,
      kind === "单选" || kind === "多选" ? kind.slice(0, 1) + "项选择题 选择题" : "",
      ...tagsFor(q).flatMap(t => [t.name, t.id, t.type, topicLabels[t.type]]),
    ].join(" ")));
  }
  return searchIndex.get(q);
}
function listSearch() {
  const terms = normalizeSearch(query).split(/\s+/).filter(Boolean);
  // Filter paper variants first so a matching later edition is not lost.
  return items().filter(q => {
    if (view !== "banks" && !inScope(q, view)) return false;
    if (sourceFilter.size && !sourceFilter.has(q.ocrSource)) return false;
    if (!terms.length) return true;
    const p = progress(q);
    const text = searchable(q) + " " + level(q) + "分 " + normalizeSearch(p.note || "")
      + (p.fav ? " 已收藏" : "") + (p.wrong ? " 错题" : "") + (p.n ? " 已做" : " 未做");
    return terms.every(term => text.includes(term));
  });
}
function listMatches(pool = listSearch()) {
  return activeTags.size
    ? pool.filter(q => matchesTags(q, "", activeTags, tagMode === "all"))
    : pool;
}
function results() {
  const base = listSearch();
  $("#libraryTags").sync(base);
  const pool = listMatches(base), qs = unique(pool);
  if (libraryOrder !== "orig")
    qs.sort((a, b) => (level(a) - level(b)) * (libraryOrder === "asc" ? 1 : -1));
  page = Math.min(page, Math.max(0, Math.ceil(qs.length / 20) - 1));
  const filtered = activeTags.size || sourceFilter.size || query.trim();
  for (const b of main.querySelectorAll(".list-actions button")) b.disabled = !qs.length;
  $("#listSummary").hidden = !filtered;
  $("#listSummary").innerHTML = `<div class="row wrap">
    ${activeTags.size > 1 ? `<small>${tagMode === "all" ? "同时匹配" : "匹配任一"}</small>` : ""}
    ${[...activeTags.values()].map((name, k) => btn("clearTag:" + k, esc(name) + " ×", "on compact")).join("")}
    <small role="status">${filtered ? "匹配 " + qs.length + " 题" : ""}</small></div>
    ${filtered ? btn("clearSearch", "清空筛选", "compact flat") : ""}`;
  $("#results").innerHTML = (qs.slice(page * 20, page * 20 + 20).map(q => questionInfo(q)).join("") ||
    `<small class="empty-list">${filtered ? "没有匹配的题目，请尝试其他关键词。" : "暂无题目"}</small>`) +
    `<div class="split">${page ? btn("back", "上一页") : ""}<small>共 ${qs.length} 题</small>${qs.length > (page + 1) * 20 ? btn("more", "下一页") : ""}</div>`;
}
async function act(action) {
  const [a, x] = action.split(":"),
    r = current(),
    q = r && items()[r.ids[r.pos]],
    pick = r?.picks[r.pos] || "";
  clearTimeout(autoAdvance);
  if (a === "learn") return learnAction(x,r,q);
  if (a in nav && view === "run" && r?.playhead && !r.finished) save();
  if (r?.whole && !isReading(r) && (a === "submit" || a === "finish")) {
    const missing = r.ids.findIndex((_,i)=>!r.picks[i]);
    if (missing >= 0) {
      modal.close();
      r.pos=missing;
      save();
      render("run");
      return toast("已跳至首道未答题，请完成后交卷");
    }
  }
  if (a === "notes") return render("notes");
  if (a in nav) return render(a);
  if (practiceAction(a, x, r, q)) return;
  if (a === "close") return modal.close();
  if (a === "settings") return appSettings();
  if (a === "account" && localStudy()) return localAccount();
  if (a === "shelf" && !solo) return render("shelf");
  if (a === "chooseBank" && !solo) {
    const subject = $("#shelfSubjects [aria-pressed=true]")?.value;
    if (x !== bank.id) await load(x);
    else render("home");
    // Carry the shelf selection into a combined bank's topic list.
    const group = $(".chapters .section-filters select");
    if (subject && group && [...group.options].some(o => o.value === subject)) {
      group.value = subject;
      group.dispatchEvent(new Event("change"));
    }
    return;
  }
  if (a === "excel" && !solo) return openExcel();
  if (a === "import" && !solo) return openImport();
  if (a === "about")
    return popup(
      "来源与许可",
      `<div class="text">${esc(bank.source)}\n\n${esc(bank.license)}</div>${solo ? "" : btn("fontLicense", "PDF 字体许可 · Noto Serif SC", "flat compact")}`,
    );
  if (a === "package" && !solo && platformPackaging) return packageDialog();
  if (!solo && !personal() && (a === "export" || (a === "works" && platformPackaging))) {
    await pending;
    return popup(
      "导出 · " + esc(bank.title),
      `<p>仅包含当前题库及修订难度，发布前请确认题目可分发。</p><div class="stack">${a === "works" ? `<a class="btn" download href="/export/${bank.id}/bilibili">B 站 Toy · 网页 ZIP</a>` : ""}${a === "works" ? "" : items().some(q=>q.audio?.length || [q.stem,q.explanation,q.material,...(q.options||[])].some(v=>v?.includes("[img:"))) ? `<a class="btn" download href="/export/${bank.id}/bank">知晴媒体题库 ZIP</a>` : `<a class="btn" download href="/export/${bank.id}/json">知晴题库 JSON</a>`}${a !== "works" || items().some(q=>q.audio?.length) ? "" : `<a class="btn" download href="/export/${bank.id}/douyin">抖音小站 · Canvas 源码 ZIP</a><small>抖音源码需用仓库 scripts/pack.py 调用官方 CLI 转换后投稿。</small>`}</div>`,
    );
  }
  if (a === "fontLicense" && !solo) {
    const license = await (await fetch("/font-license")).text();
    return popup("Noto Serif SC", `<div class="text">${esc(license)}</div>`);
  }
  if (a === "profile" && !solo)
    return popup(
      "个人资料",
      `<div class="stack"><label>昵称<input maxlength="24" id="nickname" required value="${esc(nickname)}"></label><label>更换头像<input type="file" id="portraitFile" accept="image/png,image/jpeg,image/webp"></label><small>只保存在本机，不随题库导出。</small></div>${btn("saveProfile", "保存", "primary")}`,
    );
  if (a === "saveProfile" && !solo) {
    const name = $("#nickname").value.trim(),
      f = $("#portraitFile").files[0];
    if (!name) return toast("请填写昵称");
    if (f) {
      await request("/avatar", f);
      avatarVersion++;
    }
    await request("/nickname", name);
    nickname = name;
    modal.close();
    return render("home");
  }
  if (a === "range") return setup("book", "", "all", ranges[x]);
  if (a === "setup") return setup(x);
  if (a === "filterSource") {
    toggleSource(items()[Number(x)].ocrSource);
    $(".searchbar").scrollIntoView({block:"nearest"});
    return;
  }
  if (a === "filterTag" || a === "clearTag" || a === "clearSearch") {
    if (a === "filterTag") {
      const [index, k] = x.split("-").map(Number);
      const tag = tagsFor(items()[index])[k];
      const key = tagKey(tag);
      if (activeTags.has(key)) activeTags.delete(key);
      else activeTags.set(key, tag.name);
    } else if (a === "clearTag") {
      activeTags.delete([...activeTags.keys()][Number(x)]);
    } else {
      activeTags.clear();
      query = $("#query").value = "";
      sourceFilter = new Set();
      $("#sourceChoices")?.refresh();
      $("#listTagQuery").value = "";
      $("#listTagQuery").dispatchEvent(new Event("input"));
      tagMode = $("#listTagMatch").value = "any";
    }
    page = 0;
    results();
    $(".searchbar").scrollIntoView({block:"nearest"});
    return;
  }
  if (a === "practice" || a === "listExam") {
    const mode = a === "listExam" ? "exam"
      : view === "notes" && state.settings.noteReview ? "recite" : "book";
    return setup(mode, "", view === "banks" ? "all" : view, undefined, true);
  }
  if (a === "section")
    return setup("book", sections()[x]);

  if (a === "currentPDF" && !solo) {
    if (deferred(r) && !r.finished) return toast("交卷后可导出本卷");
    popup(`导出本卷 · ${r.ids.length} 题`, pdfControls());
    bindPDF(() => r.ids);
    return;
  }
  if (a === "resume") return render("run");
  if (a === "report") return render("report");
  if (a === "historyItem") {
    review = { ...state.history[x] };
    return render("report");
  }
  if (a === "more" || a === "back") {
    page += a === "more" ? 1 : -1;
    results();
    window.scrollTo(0, 0);
    return;
  }
  if (a === "detail") {
    const item = items()[x];
    return popup(
      esc(item.section),
      `<div class="stack">${questionInfo(item, true)}${(item.audio || []).map(name=>`<audio controls preload="metadata" src="${esc(audioURL(name))}"></audio>`).join("")}${item.material ? `<div class="text note">${rich(item.material)}</div>` : ""}<div class="text">${rich(item.stem)}</div>${(item.options || []).map((o, i) => `<div class="text">${"ABCDEFGHIJKLMNOPQRSTUVWXYZ"[i]}. ${rich(o)}</div>`).join("")}<details><summary>查看答案与解析</summary>${transcript(item)}<div class="text">${esc(item.answer)}\n${rich(item.explanation)}</div></details>${view === "notes" ? `<label>我的笔记<textarea id="detailNote" maxlength="2000" rows="4">${esc(progress(item).note)}</textarea></label>` : ""}${scoreInput("rating", "难度分 · 800–4000", level(item))}${btn("update:" + x, view === "notes" ? "保存笔记和难度" : "保存难度", "primary")}</div>`,
    );
  }
  if (a === "rate")
    return popup(
      "修改难度",
      scoreInput("rating", "难度分 · 800–4000", level(q)) +
        btn("update:" + r.ids[r.pos], "保存难度", "primary"),
    );
  if (a === "update") {
    if (!$("#rating").reportValidity()) return;
    (state.data[items()[x].id] ??= {}).updated=Date.now();
    state.levels[items()[x].id] = +$("#rating").value;
    if ($("#detailNote"))
      (state.data[items()[x].id] ??= {}).note = $("#detailNote").value;
    modal.close();
    save();
    return render();
  }

  if (a === "star") {
    const p = (state.data[q.id] ??= {});
    p.updated=Date.now();
    p.fav = !p.fav;
  }
  if (a === "assess") {
    if (isReading(r) || (!r.finished && deferred(r)) || !awaitingGrade(r, r.pos)) return;
    const correct = x === "yes";
    (r.self ??= {})[r.pos] = correct;
    record(q, pick, correct);
    if (r.finished) syncCount(false);
  }
  if (a === "pick") {
    if (r.finished || isReading(r) || r.done[r.pos]) return;
    if (r.cuts?.[r.pos]) r.cuts[r.pos] = r.cuts[r.pos].replace(x, "");
    r.picks[r.pos] =
      q.answer.length === 1
        ? x
        : pick.includes(x)
          ? pick.replace(x, "")
          : [...pick, x].sort().join("");
    if (q.answer.length === 1 && liveMode(r) === "instant")
      return confirmAnswer(r, q, x);
    syncChoices(r);
    return save();
  }
  if (a === "check") {
    if (!pick) return toast(q.options?.length ? "请先选择答案" : "请先填写答案");
    return confirmAnswer(r, q, pick);
  }
  if (a === "card") return answerCard(r);
  if (a === "submit")
    return popup(
      "确认交卷",
      `还有 ${r.ids.filter((_, i) => !r.picks[i]).length} 题未答，未答按错误计分，不增加刷题量。${btn("finish", "确认交卷", "primary")}`,
    );
  if (a === "finish" && isReading(r) && Object.values(r.picks).some(Boolean))
    return popup("结束阅读", `<p>本组还有作答记录。切回练习可以继续答题，直接结束只保留已经判过的统计。</p>
      <div class="row wrap">${btn("endReading", "结束阅读")}${btn("switchMode", "切回练习", "primary")}</div>`);
  if (a === "finish" && !isReading(r) && !deferred(r)) {
    const drafts = Object.keys(r.picks).filter(i => r.picks[i] && !r.done[i]);
    if (drafts.length)
      return popup("还有未确认的答案", `<p>有 ${drafts.length} 题已作答但未确认，可以返回检查，或一并提交。</p>
        <div class="row wrap">${btn("jump:" + drafts[0], "返回检查")}${btn("submitDrafts", "一并提交", "primary")}</div>`);
  }
  if (a === "finish" || a === "endReading" || a === "submitDrafts") {
    modal.close();
    return finish(a === "submitDrafts");
  }
  if (a === "jump" || a === "prev" || a === "next") {
    modal.close();
    r.pos = a === "jump" ? +x : r.pos + (a === "prev" ? -1 : 1);
    save();
    return render("run");
  }
  save();
  render();
}
document.addEventListener("click", (e) => {
  const zoom = e.target.closest(".zoom-option");
  const preview = zoom ? zoom.parentElement.querySelector("img") :
    e.target.tagName === "IMG" && !e.target.closest(".edit,.brand,.diagram-option") && e.target;
  if (preview) {
    popup(
      "查看图片",
      `<img style="width:100%;background:white" src="${esc(preview.src)}">`,
    );
    return;
  }
  const b = e.target.closest("[data-action]");
  if (b?.classList.contains("choice") && window.getSelection()?.toString().trim()) return;
  if (b && !b.onclick) act(b.dataset.action).catch((e) => toast(e.message));
});
document.addEventListener("change", (e) => {
  if (e.target.id === "sort") {
    libraryOrder = e.target.value;
    page = 0;
    results();
  }
  if (e.target.id === "switch")
    load(e.target.value).catch((e) => toast(e.message));
});
document.addEventListener("input", (e) => {
  if (e.target.classList.contains("written")) {
    const r = current();
    if (r.finished || r.done[r.pos] || isReading(r)) return;
    r.picks[r.pos] = writtenValue(main.querySelectorAll(".written"));
    save();
  }
  if (e.target.id === "query") {
    query = e.target.value;
    page = 0;
    results();
  }
  if (e.target.id === "note") {
    const r = current(),
      q = items()[r.ids[r.pos]];
    Object.assign(state.data[q.id] ??= {}, {note:e.target.value,updated:Date.now()});
    save();
  }
});

try {
  applyTheme(localStorage.getItem("theme"));
  document.documentElement.classList.toggle("no-petals", localStorage.getItem("hidePetals") === "true");
} catch {}
initToy();
load().then(initUpdates).catch((e) => (main.textContent = e.message));
