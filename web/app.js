"use strict";
const solo = typeof packaged !== "undefined",
  $ = (s) => document.querySelector(s),
  main = $("main"),
  modal = $("dialog");
const icons = {
  book: "M12 6Q8 2 2 5v15q6-3 10 0 4-3 10 0V5q-6-3-10 1v14",
  home: "M3 10l9-8 9 8v11h-6v-7H9v7H3z",
  banks: "M4 4h13a3 3 0 0 1 3 3v14H6a3 3 0 0 1-3-3V5zM4 16h16M8 8h7",
  wrong: "M5 3h14v18H5zM9 8l6 6m0-6-6 6",
  fav: "M12 2l3 6.6 7 1-5 5 1.2 7L12 18l-6.2 3.6 1.2-7-5-5 7-1Z",
  history: "M3 11a9 9 0 1 1 2 7M3 4v7h6m3-4v6l3 2",
  moon: "M21 14A9 9 0 0 1 10 3a9 9 0 1 0 11 11Z",
  arrow: "M4 12h16m-6-6 6 6-6 6",
  close: "M6 6l12 12M18 6 6 18",
  random:
    "M3 6h3c5 0 6 12 12 12h3m-3-3 3 3-3 3M3 18h3c5 0 6-12 12-12h3m-3-3 3 3-3 3",
  exam: "M5 4h14v17H5zM9 2h6v4H9zM9 11h6m-6 5h3",
  study:
    "M12 4a9 9 0 1 1-9 9 9 9 0 0 1 9-9m0 5a4 4 0 1 0 0 8 4 4 0 0 0 0-8m0 4 9-10",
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
  let str = esc(s);
  return personal()
    ? str.replace(
        /\[img:((题目图|公式图)\/[\w.-]+)\]/g,
        (_, path, kind) =>
          `<img class="${kind === "公式图" ? "formula" : ""}" src="${solo ? esc(bank.pictures[path].path) : "/img/" + path}" alt="${kind}" loading="lazy">`,
      )
    : str;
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
  if (!r.ok) throw Error(await r.text());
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
  book: ["顺序练习", "按章节依次作答"],
  random: ["随机练习", "打乱顺序，自由挑战"],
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
  page = 0,
  review;
const personal = () => bank.id === "errrc-xingce";
const level = (q) => state.levels[q.id] || q.rating;
const unique = (qs) => {
  let ids = new Set();
  return qs.filter((q) => !ids.has(q.id) && ids.add(q.id));
};
const key = () => "go-quiz-v1-" + bank.id;
const current = () => review || state.run;
const items = () => bank.questions;
const progress = (q) => state.data[q.id] || {};
const subset = (type) =>
  all.filter((q) =>
    type === "fav"
      ? progress(q).fav
      : type === "wrong"
        ? progress(q).wrong
        : true,
  );
function save() {
  const id = bank.id,
    txt = JSON.stringify(state);
  if (solo) {
    try {
      localStorage.setItem(key(), txt);
    } catch {
      toast("存储不可用，进度仅在本次有效");
    }
  } else
    pending = pending
      .then(() => request("/state/" + id, txt))
      .catch((e) => toast("进度保存失败 " + e.message));
  return pending;
}
async function load(id) {
  clearInterval(timer);
  main.textContent = "正在打开题库…";
  $("header").innerHTML = "";
  await pending;
  banks = solo ? [packaged] : await request("/banks");
  bank = solo
    ? packaged
    : await request("/bank/" + (banks.find((b) => b.id === id) || banks[0]).id);
  let saved = {};
  if (solo) {
    try {
      saved = JSON.parse(localStorage.getItem(key())) || {};
    } catch {}
  } else {
    saved = await request("/state/" + bank.id);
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
  distinct = unique(items());
  all = state.byPaper ? items() : distinct;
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
  $("header").innerHTML =
    `<div><button class="brand" data-action="home"><img class="brand-logo" src="logo.png" alt="">晴题</button><nav>${Object.entries(
      nav,
    )
      .map(([k, n]) => btn(k, n, view === k ? "on" : "", k))
      .join(
        "",
      )}</nav><div class="tools">${solo ? "" : btn("import", "导入", "compact", "plus")}<button data-action="theme" aria-label="切换明暗主题">${icon("moon")}</button></div></div>`;
}
function render(v) {
  clearInterval(timer);
  if (v) {
    view = v;
    query = "";
    page = 0;
    window.scrollTo(0, 0);
  }
  if (view in nav) review = null;
  head();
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
        done = qs.filter((q) => progress(q).n).length;
      return btn(
        "section:" + i,
        `<span class="index">${String(i + 1).padStart(2, "0")}</span><span class="chapter-name">${esc(s)}</span><span class="bar"><i style="width:${(100 * done) / qs.length}%"></i></span><small>${done} / ${qs.length}</small>${icon("arrow")}`,
        "chapter",
      );
    })
    .join("");
  main.innerHTML = `<section class="hero">${petals()}<h1>${esc(bank.title)}</h1>
 <p>${bankSize()}</p>
 ${btn(current() ? "resume" : "setup:random", (current() ? `继续练习 · ${current().pos + 1}/${current().ids.length}` : "开始练习") + icon("arrow"), "primary")}
 <svg class="waves" viewBox="0 0 1200 65" preserveAspectRatio="none"><path opacity=".42" d="M0 13Q270 -20 620 27T1200 7V66H0Z"/><path opacity=".6" d="M0 14Q340 78 730 22T1200 27V66H0Z"/><path d="M0 29Q300 0 600 37T1200 26V66H0Z"/></svg></section>
 <div class="journal"><aside class="stack"><section class="box profile">
 <div class="identity">${solo ? avatar() : btn("profile", avatar(), "edit")}<div class="bio"><h2>${esc(nickname)}</h2><small>${personal() ? "真题自习室" : "晴题自习室"}</small></div></div>
 ${stats([
   [practiced, "已练习"],
   [subset("wrong").length, "错题"],
   [subset("fav").length, "收藏"],
 ])}
 <div class="progress"><div class="split"><small>题库进度</small><b>${pct}%</b></div><div class="bar"><i style="width:${pct}%"></i></div>
 <div class="split"><small>正确率　${n ? Math.round((correct * 100) / n) + "%" : "—"}</small>${btn("history", "学习记录", "flat compact")}</div></div>
 <div class="bankpick">${solo ? esc(bank.title) : switcher()}${btn("about", personal() ? "仅限个人学习 · 来源与许可" : "题库来源与许可", "flat compact")}</div>${counter()}
 </section></aside>
 <div class="stack"><section class="box"><div class="split"><h2>练习模式</h2>${btn("setup:exam", solo ? "按难度组卷" : "按难度组卷 / PDF", "on compact", "settings")}</div>
 <div class="modes">${Object.entries(modes)
   .map(([k, [t, d]]) =>
     btn(
       "setup:" + k,
       `<span class="tile">${icon(k)}</span><span>${t}<small>${d}</small></span>`,
     ),
   )
   .join("")}</div></section>
 <section class="box ladder"><div class="split"><h2>分段练习</h2><small>${personal() ? "初始分为估算值" : "按难度分随机抽题"}</small></div><div class="ranges">${ranges
   .map(([lo, hi, label], i) => {
     const size = all.filter((q) => level(q) >= lo && level(q) <= hi).length;
     return `<button data-action="range:${i}" ${size ? "" : "disabled"}>${label}<small>${size} 题</small></button>`;
   })
   .join("")}</div></section>
 <section class="box chapters"><div class="split"><h2>专题训练</h2><small>按难度从低到高</small></div>${list}</section>
 </div></div>
 <footer>晴题　·　${solo ? "github.com/guohuiyuan/go-quiz" : '<a href="https://github.com/guohuiyuan/go-quiz" target="_blank" rel="noopener">Go Quiz 源代码</a>'}　·　程序 AGPL v3${personal() ? "　·　题库 ERRRC/xingcezhenti，适用原许可" : ""}</footer>`;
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
    ? `${papers.size} 套卷 · 卷内 ${items().length} 题 · 去重 ${distinct.length} 题`
    : `${sections().length} 个章节　·　${all.length} 道题目`;
}
function counter() {
  if (distinct.length === items().length) return "";
  return `<div class="counter"><div class="row wrap">${btn("countMode:unique", "按题号去重", "compact " + (!state.byPaper ? "on" : ""))}${btn("countMode:paper", "按原卷计数", "compact " + (state.byPaper ? "on" : ""))}</div><small>同一题号的练习记录、收藏和难度共享</small></div>`;
}
function switcher() {
  return select(
    "switch",
    "",
    banks.map((b) => [
      b.id,
      b.title + " · " + b.n + (b.id === "errrc-xingce" ? " 题次" : " 题"),
    ]),
    bank.id,
  );
}
function sections() {
  return [...new Set(items().map((q) => q.section))];
}
function options(list) {
  return [["", "全部"], ...list.map((v) => [v, v])];
}
function pdfControls(locked = false) {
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
 ${
   locked
     ? ""
     : select(
         "part",
         "导出内容",
         [
           ["questions", "题目册 PDF"],
           ["answers", "答案册 PDF"],
           ["both", "题目＋答案 ZIP"],
         ],
         "questions",
       )
 }
 </div>
 <label class="row" id="withExplain" hidden><input type="checkbox" id="explain">答案册附详细解析</label>
 <button type="button" class="on" id="pdf">导出 PDF</button>
 ${personal() ? "<small>行测真题仅供个人学习，请勿转发。</small>" : ""}
 <small role="status" id="pdfStatus"></small></div>`;
}
function bindPDF(selection) {
  const part = $("#part"),
    button = $("#pdf"),
    status = $("#pdfStatus");
  if (part)
    part.onchange = () => {
      $("#withExplain").hidden = part.value === "questions";
      button.textContent = part.value === "both" ? "导出双册 ZIP" : "导出 PDF";
    };
  button.onclick = async () => {
    const ids = selection();
    if (!ids) return;
    const save = new URLSearchParams(location.search).get("desktop") === "1";
    const id = bank.id;
    const opts = {
      ids,
      layout: $("#layout").value,
      part: part?.value || "questions",
      explain: !$("#withExplain").hidden && $("#explain").checked,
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
      if (!r.ok) throw Error(await r.text());
      if (save) status.textContent = "已保存至 " + (await r.text());
      else {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(await r.blob());
        a.download = `晴题-${id}-${ids.length}题-${{ questions: "题目.pdf", answers: "答案.pdf", both: "双册.zip" }[opts.part]}`;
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
  ascending = false,
) {
  let draft;
  function preview() {
    if (!$("#count").reportValidity() || !+$("#count").value) return;
    return (draft ??= choose(mode));
  }
  popup(
    mode === "exam" && !solo ? "按难度组卷" : modes[mode][0],
    `<div class="stack">${select("section", "章节", options(sections()), section)}
 ${papers.size ? select("paper", "试卷", [["", "全部试卷"], ...Array.from(papers, ([p, n]) => [p, `${p} · ${n} 题`])], "") : ""}
 <div class="row wrap presets">${[[800, 4000, "全部"], ...ranges].map(([lo, hi, label]) => `<button class="compact" data-low="${lo}" data-high="${hi}">${label}</button>`).join("")}</div>
 <div class="fields">${scoreInput("min", "最低难度分", range[0])}${scoreInput("max", "最高难度分", range[1])}</div>
 <div class="${mode === "exam" ? "fields" : ""}">${select(
   "scope",
   "出题范围",
   [
     ["all", "全部题目"],
     ["new", "仅未做"],
     ["wrong", "错题本"],
     ["fav", "收藏"],
   ],
   source,
 )}${
   mode === "exam"
     ? select(
         "order",
         "出题顺序",
         [
           ["random", "随机抽题"],
           ["original", "原始顺序"],
           ["asc", "难度从低到高"],
         ],
         "random",
       )
     : ""
 }</div>
 <div class="fields"><label>题量<input id="count" type="number" min="1" value="10" required></label>${mode === "exam" ? '<label>时间（分钟）<input id="minutes" type="number" min="1" max="300" value="15" required></label>' : ""}</div>
 ${
   mode === "book" || mode === "study"
     ? select(
         "order",
         "出题顺序",
         [
           ["original", "原始顺序"],
           ["asc", "难度从低到高"],
         ],
         ascending ? "asc" : "original",
       )
     : ""
 }
 <div class="split"><small id="matched"></small>${btn("useAll", "全部选取", "flat compact")}</div>${current() ? '<small class="wrong">开始新练习将替换未完成的练习。</small>' : ""}</div>${solo ? "" : pdfControls()}${btn("start:" + mode, mode === "exam" ? "开始考试" : "开始作答", "primary")}`,
  );
  let wanted = 10;
  $("#count").oninput = () => {
    draft = null;
    wanted = Number($("#count").value) || 10;
  };
  modal.querySelector('[data-action="useAll"]').onclick = () => {
    wanted = +$("#count").max;
    adjust();
  };
  modal.querySelector(".primary").onclick = () => {
    const ids = preview();
    if (ids && (!$("#minutes") || $("#minutes").reportValidity()))
      start(mode, ids);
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
        : `匹配 ${n} 题 · ${personal() ? (state.byPaper ? "按原卷计数，含重复" : "已按题号去重") : "难度分范围 800–4000"}`;
    $("#count").max = n;
    $("#count").value = Math.min(wanted, n);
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
    .querySelectorAll("#section,#paper,#scope,#order,#min,#max")
    .forEach((el) => (el.oninput = adjust));
  adjust();
}
function candidates() {
  const lo = +$("#min").value,
    hi = +$("#max").value,
    p = $("#paper")?.value,
    s = $("#section").value,
    scope = $("#scope").value;
  const matches = items().filter(
    (q) =>
      (!p || q.paper === p) &&
      (!s || q.section === s) &&
      level(q) >= lo &&
      level(q) <= hi &&
      (scope === "all" ||
        (scope === "new" ? !progress(q).n : progress(q)[scope])),
  );
  return state.byPaper ? matches : unique(matches);
}
function choose(mode) {
  let qs = candidates();
  if ($("#order")?.value === "asc") qs.sort((a, b) => level(a) - level(b));
  if (mode === "random" || $("#order")?.value === "random")
    for (let i = qs.length - 1; i > 0; i--) {
      let j = Math.floor(Math.random() * (i + 1));
      [qs[i], qs[j]] = [qs[j], qs[i]];
    }
  return qs.slice(0, +$("#count").value).map((q) => positions.get(q));
}
function start(mode, ids) {
  const minutes = +($("#minutes")?.value || 0);
  modal.close();
  state.run = {
    ids,
    mode,
    pos: 0,
    picks: {},
    done: {},
    end: minutes ? Date.now() + minutes * 60000 : 0,
  };
  save();
  render("run");
}
function record(q, a) {
  const p = (state.data[q.id] ??= {});
  p.n = (p.n || 0) + 1;
  p.ok = (p.ok || 0) + Number(q.answer === a);
  p.wrong = q.answer !== a;
  p.last = a;
}
function finish() {
  const r = state.run;
  if (r.mode === "exam")
    r.ids.forEach((i, k) => {
      record(items()[i], r.picks[k] || "");
      r.done[k] = true;
    });
  r.finished = true;
  r.pos = 0;
  r.date = new Date().toLocaleString("zh-CN");
  if (r.mode !== "study") {
    state.history.unshift({ ...r });
    state.history = state.history.slice(0, 20);
  }
  review = r;
  state.run = null;
  save();
  render("report");
}
function score(r) {
  return r.ids.filter((i, k) => r.done[k] && r.picks[k] === items()[i].answer)
    .length;
}
function report() {
  const r = current(),
    n = r.ids.length,
    ok = score(r);
  main.innerHTML = `<section class="box stack article"><h2>${r.mode === "study" ? "背题结束" : "本组完成"}</h2>${
    r.mode === "study"
      ? `已浏览 ${n} 题`
      : stats([
          [Math.round((ok / n) * 100) + "%", "正确率"],
          [ok, "答对"],
          [n - ok, "答错或未答"],
        ])
  }
 <div class="row wrap">${r.ids.map((i, k) => btn("jump:" + k, k + 1, "compact " + (r.mode === "study" ? "" : r.picks[k] === items()[i].answer ? "right" : "wrong"))).join("")}</div>
 <small>点击题号查看解析</small>${solo ? "" : btn("currentPDF", "导出本卷 PDF")}${btn("home", "返回首页", "primary")}</section>`;
}

function question() {
  const r = current(),
    { ids, pos, mode, picks } = r,
    q = items()[ids[pos]],
    p = progress(q),
    a = picks[pos] || "",
    multi = q.answer.length > 1,
    exam = mode === "exam" && !r.finished,
    show = r.finished || mode === "study" || r.done[pos],
    last = pos === ids.length - 1;
  main.innerHTML = `<div class="stack article"><div class="split">${btn(r.finished ? "report" : "home", r.finished ? "返回结果" : "暂存退出", "compact")}<b>${modes[mode][0]}　${pos + 1} / ${ids.length}</b>${btn("card", exam ? '<span id="time"></span> 答题卡' : "答题卡", "compact")}</div>
 <div class="bar"><i style="width:${(100 * (pos + 1)) / ids.length}%"></i></div><div class="box stack">
 <div class="split"><div class="row wrap"><span class="badge">${multi ? "多选" : q.options.length === 2 ? "判断" : "单选"}</span>${btn("rate", scoreTag(q), "flat compact")}<small>${!show && (exam || mode === "random") ? "" : esc(q.section) + " " + esc(q.topic)}</small></div>${btn("star", p.fav ? "已收藏" : "收藏", "compact " + (p.fav ? "on" : ""), "fav")}</div>
 ${q.paper ? `<small>${esc(q.paper)} · ${esc(q.id)}</small>` : ""}
 ${q.material ? `<details open><summary>阅读材料</summary><div class="text note">${rich(q.material)}</div></details>` : ""}
 <div class="text stem">${rich(q.stem)}</div>
 ${q.options
   .map((o, i) => {
     const l = "ABCDEFGH"[i],
       picked = a.includes(l);
     return btn(
       "pick:" + l,
       `<span class="letter">${l}</span><span class="text">${rich(o)}</span>`,
       "choice " +
         (show
           ? q.answer.includes(l)
             ? "right selected"
             : picked
               ? "wrong selected"
               : ""
           : picked
             ? "selected"
             : ""),
     );
   })
   .join("")}
 ${show ? `<section class="note stack"><b class="${a === q.answer ? "right" : mode === "study" ? "" : "wrong"}">${mode === "study" ? "" : a === q.answer ? "回答正确　" : `你的答案 ${a || "未答"}　`}正确答案 ${esc(q.answer)}</b><div class="text">${rich(q.explanation || "暂无解析")}</div></section>` : ""}
 ${show && !solo ? `<label>我的笔记<textarea id="note" rows="2" maxlength="2000">${esc(p.note)}</textarea></label>` : ""}
 <div class="split">${pos ? btn("prev", "上一题") : "<span></span>"}${exam ? btn("submit", "交卷", last ? "primary" : "") : ""}${!exam && !show ? btn("check", "确认答案", "primary") : !last ? btn("next", "下一题", "primary") : exam ? "" : btn(r.finished ? "report" : "finish", "查看结果", "primary")}</div></div></div>`;
  if (exam) {
    const tick = () => {
      let t = Math.ceil((r.end - Date.now()) / 1000);
      if (t <= 0) {
        modal.close();
        finish();
        return;
      }
      $("#time").textContent =
        Math.floor(t / 60) + ":" + String(t % 60).padStart(2, "0");
    };
    timer = setInterval(tick, 500);
    tick();
  }
}
function historyPage() {
  main.innerHTML = `<section class="stack box"><h2>学习记录 · ${esc(bank.title)}</h2><small>最近 20 组练习与考试，点击查看结果</small>${state.history.map((r, k) => btn("historyItem:" + k, `${modes[r.mode][0]}　${score(r)} / ${r.ids.length}　<small>${esc(r.date)}</small>`)).join("") || "还没有完成练习"}</section>`;
}
function library() {
  const list = subset(view);
  main.innerHTML = `<section class="stack box"><div class="split mobilewrap"><h2>${nav[view]} · ${esc(bank.title)}（${list.length}）</h2><div class="row wrap">${view === "banks" && !solo && !personal() ? btn("export", "导出作品") : ""}${list.length ? btn("practice", "开始练习", "primary") : ""}</div></div>
 ${view === "banks" && !solo ? switcher() : ""}
 ${distinct.length !== items().length ? `<small>${bankSize()}</small>${counter()}` : ""}
 ${personal() ? btn("about", "ERRRC/xingcezhenti · 仅限个人学习 · 查看使用条款", "compact") : ""}
 <div class="searchbar"><input type="search" id="query" value="${esc(query)}" placeholder="搜索题干、题号或章节">${select(
   "sort",
   "",
   [
     ["orig", "原始顺序"],
     ["asc", "难度升序"],
     ["desc", "难度降序"],
   ],
   "orig",
 )}</div><div id="results" class="list"></div></section>`;
  results();
}
function results() {
  const qs = subset(view).filter((q) =>
    (q.stem + q.section + q.id + q.topic + (q.paper || "")).includes(query),
  );
  const order = $("#sort").value;
  if (order !== "orig")
    qs.sort((a, b) => (level(a) - level(b)) * (order === "asc" ? 1 : -1));
  $("#results").innerHTML =
    qs
      .slice(page * 20, page * 20 + 20)
      .map((q) =>
        btn(
          "detail:" + positions.get(q),
          `<span class="ellipsis">${state.byPaper && q.paper ? `<small>${esc(q.paper)}</small><br>` : ""}${esc(q.stem)}</span>${scoreTag(q)}`,
        ),
      )
      .join("") || "<small>暂无题目</small>";
  $("#results").innerHTML +=
    `<div class="split">${page ? btn("back", "上一页") : ""}<small>共 ${qs.length} 题</small>${qs.length > (page + 1) * 20 ? btn("more", "下一页") : ""}</div>`;
}
async function act(action) {
  const [a, x] = action.split(":"),
    r = current(),
    q = r && items()[r.ids[r.pos]],
    pick = r?.picks[r.pos] || "";
  if (a in nav) return render(a);
  if (a === "close") return modal.close();
  if (a === "theme") {
    document.documentElement.classList.toggle("dark");
    try {
      localStorage.setItem("theme", document.documentElement.className);
    } catch {}
    return;
  }
  if (a === "import")
    return popup(
      "导入题库",
      `<p>选择晴题 JSON，或从 <a href="https://github.com/ERRRC/xingcezhenti" target="_blank" rel="noopener">ERRRC/xingcezhenti</a> 下载的原版 ZIP。也可导入 <a href="https://github.com/guohuiyuan/go-quiz-banks/tree/main/xingce" target="_blank" rel="noopener">晴题版行测 ZIP</a>，包含配图与原许可。</p><small>同 ID 会替换题目并清除旧试卷和练习记录，保留按题号保存的统计、笔记、收藏及难度。</small><input type="file" id="file" accept=".json,.zip">${btn("install", "确认导入", "primary")}`,
    );
  if (a === "install") {
    const f = $("#file").files[0];
    if (!f) return toast("请先选择文件");
    const button = modal.querySelector(".primary");
    button.disabled = true;
    button.textContent = "导入中…";
    try {
      await pending;
      const id = await request("/import", f);
      modal.close();
      await load(id);
      toast("导入完成");
    } finally {
      button.disabled = false;
      button.textContent = "确认导入";
    }
    return;
  }
  if (a === "about")
    return popup(
      "来源与许可",
      `<div class="text">${esc(bank.source)}\n\n${esc(bank.license)}</div>${solo ? "" : btn("fontLicense", "PDF 字体许可 · Noto Serif SC", "flat compact")}`,
    );
  if (a === "export") {
    await pending;
    return popup(
      "导出 · " + esc(bank.title),
      `<p>仅包含当前题库及修订难度，发布前请确认题目可分发。</p><div class="stack"><a class="btn" download href="/export/${bank.id}/bilibili">B 站 Toy · 网页 ZIP</a><a class="btn" download href="/export/${bank.id}/douyin">抖音小站 · Canvas 源码 ZIP</a><small>抖音源码需用仓库 scripts/pack.py 调用官方 CLI 转换后投稿。</small></div>`,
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
  if (a === "range") return setup("random", "", "all", ranges[x]);
  if (a === "setup") return setup(x);
  if (a === "practice")
    return setup("book", "", view === "banks" ? "all" : view);
  if (a === "section")
    return setup("book", sections()[x], "all", [800, 4000], true);

  if (a === "currentPDF" && !solo) {
    popup(
      `导出本卷 · ${r.ids.length} 题`,
      pdfControls(r.mode === "exam" && !r.finished),
    );
    bindPDF(() => r.ids);
    return;
  }
  if (a === "countMode") {
    state.byPaper = x === "paper";
    all = state.byPaper ? items() : distinct;
    page = 0;
    save();
    return render();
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
      `<div class="stack">${item.material ? `<div class="text note">${rich(item.material)}</div>` : ""}<div class="text">${rich(item.stem)}</div>${item.options.map((o, i) => `<div class="text">${"ABCDEFGH"[i]}. ${rich(o)}</div>`).join("")}<details><summary>查看答案与解析</summary><div class="text">${esc(item.answer)}\n${rich(item.explanation)}</div></details>${scoreInput("rating", "难度分 · 800–4000", level(item))}${btn("update:" + x, "保存难度", "primary")}</div>`,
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
    state.levels[items()[x].id] = +$("#rating").value;
    modal.close();
    save();
    return render();
  }
  if (a === "star") {
    const p = (state.data[q.id] ??= {});
    p.fav = !p.fav;
  }
  if (a === "pick") {
    if (r.finished || r.mode === "study" || r.done[r.pos]) return;
    r.picks[r.pos] =
      q.answer.length === 1
        ? x
        : pick.includes(x)
          ? pick.replace(x, "")
          : [...pick, x].sort().join("");
  }
  if (a === "check") {
    if (!pick) return toast("请先选择答案");
    record(q, pick);
    r.done[r.pos] = true;
  }
  if (a === "card")
    return popup(
      "答题卡",
      `${solo ? "" : btn("currentPDF", "导出本卷 PDF", "compact")}<div class="row wrap">${r.ids.map((_, i) => btn("jump:" + i, i + 1, "compact " + (i === r.pos ? "primary" : r.picks[i] ? "on" : ""))).join("")}</div>`,
    );
  if (a === "submit")
    return popup(
      "确认交卷",
      `还有 ${r.ids.filter((_, i) => !r.picks[i]).length} 题未答，未答按错误计分。${btn("finish", "确认交卷", "primary")}`,
    );
  if (a === "finish") {
    modal.close();
    return finish();
  }
  if (a === "jump" || a === "prev" || a === "next") {
    modal.close();
    r.pos = a === "jump" ? +x : r.pos + (a === "prev" ? -1 : 1);
    window.scrollTo(0, 0);
  }
  save();
  render("run");
}
document.addEventListener("click", (e) => {
  if (e.target.tagName === "IMG" && !e.target.closest(".edit,.brand")) {
    popup(
      "查看图片",
      `<img style="width:100%;background:white" src="${esc(e.target.src)}">`,
    );
    return;
  }
  const b = e.target.closest("[data-action]");
  if (b && !b.onclick) act(b.dataset.action).catch((e) => toast(e.message));
});
document.addEventListener("change", (e) => {
  if (e.target.id === "sort") {
    page = 0;
    results();
  }
  if (e.target.id === "switch")
    load(e.target.value).catch((e) => toast(e.message));
});
document.addEventListener("input", (e) => {
  if (e.target.id === "query") {
    query = e.target.value;
    page = 0;
    results();
  }
  if (e.target.id === "note") {
    const r = current(),
      q = items()[r.ids[r.pos]];
    (state.data[q.id] ??= {}).note = e.target.value;
    save();
  }
});

try {
  if (localStorage.getItem("theme") === "dark")
    document.documentElement.className = "dark";
} catch {}
load().catch((e) => (main.textContent = e.message));
