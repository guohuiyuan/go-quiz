"use strict";
const el = (id) => document.getElementById(id),
  root = el("practice"),
  tool = window.xhs?.miniTool;
const key = "qingti-" + bank.id,
  qs = bank.questions;
let pool = qs, assessment;
let i = 0,
  selected = "",
  revealed = false,
  recite = false,
  submitted = false,
  done = new Set(),
  persist = false,
  writing = Promise.resolve();
let cache,
  posting = false;
function rich(child, text) {
  const re = /\[img:([^\]]+)\]/g;
  let start = 0;
  for (const match of text.matchAll(re)) {
    const pic = bank.pictures?.[match[1]];
    if (!pic) continue;
    child.append(text.slice(start, match.index));
    const image = document.createElement("img");
    image.src = pic.path;
    image.alt = match[1].split("/")[0];
    if (match[1].startsWith("公式图/")) image.className = "formula";
    child.append(image);
    start = match.index + match[0].length;
  }
  child.append(text.slice(start));
}
function tag(name, text, parent = root) {
  const child = document.createElement(name);
  rich(child, String(text || ""));
  parent.append(child);
  return child;
}
function button(text, click, cls = "", parent = root) {
  const b = tag("button", text, parent);
  b.addEventListener("click", click);
  b.className = cls;
  return b;
}
function record() {
  el("record").textContent =
    "累计提交 " +
    done.size +
    " / " +
    new Set(qs.map((q) => q.id)).size +
    " 题" +
    (persist ? "" : " · 当前进度仅在本次打开时有效");
}
function save() {
  if (!persist) return;
  const data = JSON.stringify([...done]);
  writing = writing
    .then(async () => {
      if (!persist) return;
      const result = await tool.setStorage({ key, data });
      if (result?.errMsg !== "setStorage:ok") throw Error();
    })
    .catch(() => {
      persist = false;
      record();
    });
}
function show() {
  const q = pool[i];
  root.replaceChildren();
  tag(
    "small",
    i +
      1 +
      " / " +
      pool.length +
      "　" +
      q.section +
      " · " +
      q.rating +
      " 分　" +
      questionType(q),
  );
  if (q.material) tag("p", q.material);
  tag("h2", q.stem);
  if (!q.options?.length && !recite) {
    inputValues(q, selected).forEach((v, k) => {
      const field = tag(manual(q) ? "textarea" : "input", "");
      field.placeholder = manual(q) ? "写下答案，提交后自评" : "第 " + (k + 1) + " 空";
      field.value = v;
      field.className = "written";
      field.readOnly = revealed;
      field.maxLength = manual(q) ? 6000 : 500;
      field.oninput = () => {
        selected = writtenValue(root.querySelectorAll(".written"));
        root.querySelector(".primary").disabled = !selected;
      };
    });
  }
  (q.options || []).forEach((option, n) => {
    const l = "ABCDEFGHIJKLMNOPQRSTUVWXYZ"[n],
      picked = !recite && selected.includes(l);
    const cls = revealed
      ? q.answer.includes(l)
        ? "answer"
        : picked
          ? "bad"
          : ""
      : picked
        ? "active"
        : "";
    const b = button(
      l + "　" + option,
      () => {
        selected =
          q.answer.length === 1
            ? l
            : picked
              ? selected.replace(l, "")
              : [...selected, l].sort().join("");
        show();
      },
      cls,
    );
    b.disabled = revealed || recite;
  });
  if (revealed) {
    const waiting = !recite && manual(q) && assessment == null;
    const correct = manual(q) ? assessment : matchesAnswer(q, selected);
    tag(
      "strong",
      (recite || waiting ? "" : correct ? "答对了　" : "再想想　") +
        (manual(q) ? "参考答案 " : "正确答案 ") +
        q.answer,
    );
    tag("p", q.explanation);
    if (waiting) {
      for (const ok of [true, false]) button(ok ? "自评正确" : "自评错误", () => {
        assessment = ok;
        done.add(q.id);
        save();
        board.hidden = true;
        show();
      });
    }
    button(
      i === pool.length - 1 ? "从头再练" : "下一题",
      () => {
        i = (i + 1) % pool.length;
        selected = "";
        assessment = undefined;
        submitted = false;
        revealed = false;
        show();
      },
      "primary",
    );
  } else {
    const b = button(
      recite ? "显示答案" : "确认答案",
      () => {
        if (!recite) {
          submitted = true;
          if (!manual(q)) { done.add(q.id); save(); }
          board.hidden = true;
        }
        revealed = true;
        show();
      },
      "primary",
    );
    b.disabled = !recite && !selected;
  }
  const nav = tag("nav", "");
  el("mode").textContent = recite ? "返回练习" : "背诵模式";
  el("mode").onclick = () => {
    recite = !recite;
    revealed = !recite && submitted;
    show();
  };
  el("font").onclick = () => {
    const large = root.classList.toggle("large");
    el("font").textContent = large ? "标准字号" : "大字阅读";
  };
  button(
    "跳过",
    () => {
      i = (i + 1) % pool.length;
      selected = "";
      assessment = undefined;
      submitted = false;
      revealed = false;
      show();
    },
    "",
    nav,
  );
  record();
}
const board = el("board"),
  rank = el("ranking");
function unavailable() {
  rank.hidden = true;
  board.hidden = true;
}
async function openRank(send = false) {
  if (posting) return;
  posting = true;
  rank.disabled = true;
  board.hidden = false;
  board.textContent = "正在加载榜单…";
  try {
    if (send) {
      await tool.submitScore({ board: 1, score: done.size });
      cache = null;
    }
    if (!cache || Date.now() - cache.time > 45000) {
      const params = { board: 1, period: "all" };
      let list, mine;
      for (let n = 0; ; n++) {
        try {
          [list, mine] = await Promise.all([
            tool.getRankList(params),
            tool.getMyRank(params),
          ]);
          break;
        } catch (e) {
          if (n >= 2 || e.errCode !== 2002) throw e;
          await new Promise((r) => setTimeout(r, 500 * (n + 1)));
        }
      }
      cache = { time: Date.now(), rows: list.data, mine };
    }
    const { mine, rows } = cache;
    board.replaceChildren();
    tag(
      "strong",
      mine.status === "EXACT"
        ? "我的名次 " + mine.rank
        : mine.status === "OVER_LIMIT"
          ? "我的名次 500+"
          : "还没有排名",
      board,
    );
    tag("p", "仅提交本题库去重题数，榜单可显示你的平台昵称。", board);
    if (done.size)
      button("提交当前刷题量", () => openRank(true), "primary", board);
    if (!rows.length) tag("p", "还没有人上榜", board);
    rows.forEach((row) =>
      tag(
        "p",
        row.rank + "　" + (row.nickname || "同学") + "　" + row.score + " 题",
        board,
      ),
    );
  } catch (e) {
    if ([1005, 1006, 10003].includes(e.errCode)) unavailable();
    else board.textContent = "暂时无法确认成绩，请稍后再查。";
  } finally {
    rank.disabled = false;
    posting = false;
  }
}
async function init() {
  el("title").textContent = bank.title;
  el("source").textContent =
    bank.source +
    "\n" +
    bank.license +
    "\n知晴 · AGPL v3 · github.com/guohuiyuan/go-quiz";
  const papers = [...new Set(qs.map((q) => q.paper).filter(Boolean))];
  if (papers.length) {
    el("volume").hidden = false;
    el("paper").add(new Option("全部试卷", ""));
    for (const title of papers) el("paper").add(new Option(title, title));
    el("paper").onchange = () => {
      const name = el("paper").value;
      pool = name ? qs.filter((q) => q.paper === name) : qs;
      i = 0;
      assessment = undefined;
      submitted = false;
      revealed = false;
      selected = "";
      show();
    };
  }
  function ver(opts) {
    const n = String(opts?.miniToolEnv?.buildVersion || "");
    return /^[1-9]\d{6,}$/.test(n) ? Math.floor(Number(n) / 1000) : 0;
  }
  let version = ver(window.xhs?.launchOptions);
  if (!version && tool?.getLaunchOptions)
    try {
      version = ver(await tool.getLaunchOptions());
    } catch {}
  if (version >= 9460 && tool?.getStorage && tool?.setStorage) {
    try {
      const res = await tool.getStorage({ key });
      if (typeof res.data === "string") {
        const ids = JSON.parse(res.data || "[]");
        done = new Set(qs.filter((q) => ids.includes(q.id)).map((q) => q.id));
        persist = true;
      }
    } catch {}
  }
  if (
    version >= 9510 &&
    tool?.getRankList &&
    tool?.submitScore &&
    tool?.getMyRank
  ) {
    rank.hidden = false;
    rank.onclick = () => openRank();
  }
  show();
}
init();
