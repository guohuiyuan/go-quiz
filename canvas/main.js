// SPDX-License-Identifier: AGPL-3.0-only
// https://github.com/guohuiyuan/go-quiz
const host = typeof dy === "undefined" ? null : dy;
let signal;
if (typeof dy !== "undefined") {
  const ready = dy.deferFeedReady();
  signal = () => ready();
}
const canvas = document.createElement("canvas");
document.body.appendChild(canvas);
const ctx = canvas.getContext("2d");
const spring = new Image();
let painted = false;
spring.onload = () => {
  painted = true;
  if (width) draw();
};
spring.src = "spring.png";
let width,
  height,
  left,
  topY,
  bottom,
  scale,
  scroll = 0,
  limit = 0,
  drag = null,
  buttons = [];
let pool = [],
  pos = 0,
  right = 0,
  picked = "",
  checked = false,
  finish = false,
  band = 0,
  info = false;
const styles = ["逐题练习", "整组交卷", "背诵模式"];
let largeText = false;
let style = 0,
  answers = [],
  reviewing = false;
function changeStyle(i) {
  if (reviewing) {
    style = i;
    reset();
    return;
  }
  if (i === style) return;
  style = i;
  checked = style === 0 && answers[pos] !== undefined;
  scroll = 0;
}
function canvasCorrect(q, k) {
  return q.options?.length ? q.answer === answers[k] : answers[k] === true;
}
function advance() {
  checked = false;
  picked = "";
  scroll = 0;
  images.clear();
  pos++;
  if (pos === pool.length) {
    right = pool.filter(canvasCorrect).length;
    finish = true;
    return;
  }
  if (reviewing) {
    picked = answers[pos];
    checked = true;
  }
}
const bands = [
  [800, 4000, "全部"],
  [800, 1700, "≤1700"],
  [1701, 2000, "1701–2000"],
  [2001, 4000, ">2000"],
].filter(([lo, hi]) =>
  packaged.questions.some((q) => q.rating >= lo && q.rating <= hi),
);
const accent = "#b92d61",
  ink = "#24242c",
  gray = "#636674",
  green = "#117563",
  red = "#c13731";
const images = new Map();
function reset() {
  images.clear();
  const [lo, hi] = bands[band],
    seen = new Set();
  pool = packaged.questions.filter(
    (q) =>
      q.rating >= lo && q.rating <= hi && !seen.has(q.id) && seen.add(q.id),
  );
  for (let i = pool.length - 1; i > 0; i--) {
    let j = Math.floor(Math.random() * (i + 1));
    const q = pool[i];
    pool[i] = pool[j];
    pool[j] = q;
  }
  pool = pool.slice(0, 10);
  pos = right = scroll = 0;
  checked = finish = reviewing = false;
  answers = [];
  picked = "";
}
let feed = !!host;
let safeSnapshot = null;

// Host rectangles use logical viewport pixels, before the canvas DPR transform.
function practiceBounds(w, h, snapshot, inFeed) {
  const area = snapshot?.safeArea;
  const valid = area && area.right > area.left && area.bottom > area.top;
  let bounds = valid
    ? { left: Math.max(0, area.left), top: Math.max(0, area.top),
        right: Math.min(w, area.right), bottom: Math.min(h, area.bottom) }
    : { left: w * 56 / 720, top: h * 196 / 1560, right: w * 0.8, bottom: h * 0.75 };
  // Some Feed snapshots omit the floating entry button from avoidAreas.
  // Always keep the lower quarter free, even during the first layout or a scene change.
  if (inFeed) bounds.bottom = Math.min(bounds.bottom, h * 0.75);
  for (const r of snapshot?.avoidAreas || []) {
    const { left, top, right, bottom } = bounds;
    if (!(r.right > r.left && r.bottom > r.top) ||
        r.left >= right || r.right <= left || r.top >= bottom || r.bottom <= top) continue;
    const candidates = [
      { ...bounds, bottom: r.top }, { ...bounds, top: r.bottom },
      { ...bounds, right: r.left }, { ...bounds, left: r.right },
    ];
    const size = b => Math.max(0, b.right - b.left) * Math.max(0, b.bottom - b.top);
    bounds = candidates.reduce((best, b) => size(b) > size(best) ? b : best);
  }
  return bounds;
}
function resize() {
  const w = window.innerWidth,
    h = window.innerHeight,
    d = Math.min(2, window.devicePixelRatio || 1);
  if (!w || !h) return;
  drag = null;
  canvas.width = Math.round(w * d);
  canvas.height = Math.round(h * d);
  const area = host ? practiceBounds(w, h, safeSnapshot, feed)
    : {left: 0, top: 0, right: w, bottom: h};
  const span = area.bottom - area.top;
  if (span <= 0 || area.right <= area.left) {
    buttons = [];
    width = 0;
    return;
  }
  width = 360;
  scale = Math.min(1.5, (area.right - area.left) / width, span / 380);
  height = h / scale;
  left = (area.left + area.right - width * scale) / 2;
  topY = area.top / scale + 14;
  bottom = area.bottom / scale - (feed ? 18 : 10);
  ctx.setTransform(scale * d, 0, 0, scale * d, left * d, 0);
  draw();
}
function box(x, y, w, h, color) {
  const r = Math.min(14, h / 2, w / 2);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.fill();
}
const family =
  'px "Segoe UI", "Microsoft YaHei UI", "Microsoft YaHei", sans-serif';
function text(s, x, y, color = ink, size = 16, bold = false) {
  ctx.fillStyle = color;
  ctx.font = (bold ? "bold " : "") + size + family;
  ctx.textBaseline = "top";
  ctx.fillText(String(s), x, y);
}
function lines(s, size, w) {
  ctx.font = size + family;
  let result = [],
    line = "";
  for (const c of s) {
    if (c === "\n" || ctx.measureText(line + c).width > w) {
      result.push(line);
      line = "";
    }
    if (c !== "\n") line += c;
  }
  result.push(line);
  return result;
}
// Reserve the final dimensions before images finish loading so tap targets stay fixed.
function paragraph(s, w, size) {
  if (!packaged.pictures || !s.includes("[img:")) {
    const rows = lines(s, size, w);
    return {
      height: rows.length * (size + 9),
      paint(x, y, color) {
        for (const line of rows) {
          text(line, x, y, color, size);
          y += size + 9;
        }
      },
    };
  }
  ctx.font = size + family;
  let rows = [],
    parts = [],
    offset = 0,
    h = size,
    total = 0;
  function line() {
    rows.push({ parts, h });
    total += h + 9;
    parts = [];
    h = size;
    offset = 0;
  }
  for (const token of s.split(/(\[img:[^\]]+\])/g)) {
    const name = token.slice(5, -1);
    const pic = token.startsWith("[img:") && packaged.pictures[name];
    if (pic) {
      const formula = name.startsWith("公式图/");
      const ratio = Math.min(
        w / pic.width,
        formula ? Math.min(1.4, (2 * size) / pic.height) : 1,
      );
      const pw = ratio * pic.width,
        ph = ratio * pic.height;
      if (offset && (!formula || offset + pw > w)) line();
      parts.push({ pic, x: offset, pw, ph });
      offset += pw + 2;
      h = Math.max(h, ph);
      if (!formula) line();
    } else {
      let value = "",
        begin = offset;
      for (const char of token) {
        const len = ctx.measureText(char).width;
        if (char === "\n" || offset + len > w) {
          if (value) parts.push({ value, x: begin });
          line();
          value = "";
          begin = 0;
          if (char === "\n") continue;
        }
        value += char;
        offset += len;
      }
      if (value) parts.push({ value, x: begin });
    }
  }
  if (parts.length) line();
  return {
    height: total,
    paint(x, y, color) {
      for (const row of rows) {
        for (const part of row.parts) {
          if (!part.pic) {
            text(part.value, x + part.x, y + (row.h - size) / 2, color, size);
            continue;
          }
          const src = part.pic.path;
          let entry = images.get(src);
          if (!entry) {
            const img = new Image();
            entry = { img, ready: false };
            images.set(src, entry);
            const item = entry;
            img.onload = () => {
              item.ready = true;
              if (images.has(src)) draw();
            };
            img.onerror = () => {
              item.failed = true;
              if (images.has(src)) draw();
            };
            img.src = src;
          }
          const dx = x + part.x,
            dy = y + (row.h - part.ph) / 2;
          ctx.fillStyle = "white";
          ctx.fillRect(dx, dy, part.pw, part.ph);
          if (entry.ready) ctx.drawImage(entry.img, dx, dy, part.pw, part.ph);
          else text(entry.failed ? "×" : "…", dx, dy, gray, 12);
        }
        y += row.h + 9;
      }
    },
  };
}
function para(s, x, y, w, size, color) {
  const part = paragraph(s, w, size);
  part.paint(x, y, color);
  return y + part.height;
}
function button(x, y, w, h, label, fn, on = true) {
  box(x, y, w, h, on ? accent : "#ffffff");
  ctx.font = "bold 15" + family;
  text(
    label,
    x + (w - ctx.measureText(label).width) / 2,
    y + (h - 15) / 2,
    on ? "white" : accent,
    15,
    true,
  );
  buttons.push({ x, y, w, h, fn });
}
function draw() {
  if (!width) return;
  const contentEnd = bottom - (feed ? 66 : 0);
  let action;

  ctx.fillStyle = "#f7f8fb";
  ctx.fillRect(-left / scale, 0, canvas.width / scale, height + 1);
  buttons = [];

  let y = topY - scroll;
  const banner = feed && packaged.id !== "errrc-xingce" ? 86 : 120;
  if (painted) {
    ctx.drawImage(spring, 0, y, 360, banner);
    ctx.fillStyle = "rgba(47,43,21,0.63)";
    ctx.fillRect(0, y, 360, banner);
  }
  text(
    "知晴  /  " + packaged.title.slice(0, 6),
    14,
    y + 12,
    painted ? "#ffffff" : ink,
    18,
    true,
  );
  button(
    275,
    y,
    70,
    34,
    info ? "返回" : "关于",
    () => {
      info = !info;
      scroll = 0;
    },
    false,
  );
  if (!info && !finish)
    button(205, y, 62, 34, largeText ? "标准字" : "大字", () => {
      largeText = !largeText;
      scroll = 0;
    }, largeText);
  if (!info && !finish)
    styles.forEach((label, i) =>
      button(
        14 + i * 113,
        y + 44,
        106,
        33,
        label,
        () => changeStyle(i),
        style === i,
      ),
    );
  if (packaged.id === "errrc-xingce")
    text(
      "题源  ERRRC/xingcezhenti   ·   仅供个人学习",
      14,
      y + 86,
      painted ? "white" : ink,
      13,
      true,
    );
  y += banner + 12;
  if (info) {
    y = para(
      packaged.title +
        "\n\n题库来源\n" +
        packaged.source +
        "\n" +
        packaged.license +
        "\n\n知晴程序 · AGPL v3\nhttps://github.com/guohuiyuan/go-quiz",
      15,
      y,
      330,
      16,
      ink,
    );
  } else if (finish) {
    text(style === 2 ? "背诵完成" : "完成挑战", 15, y, ink, 26, true);
    y += 60;
    text(
      style === 2
        ? "已浏览 " + pool.length + " 题"
        : "答对 " + right + " / " + pool.length + " 题" +
          (answers.includes("paper") ? " · 待自评 " + answers.filter(a => a === "paper").length : ""),
      15,
      y,
      green,
      23,
      true,
    );
    y += 70;
    if (style === 1) {
      button(15, y, 330, 50, "逐题查看解析", () => {
        reviewing = true;
        finish = false;
        pos = 0;
        scroll = 0;
        checked = true;
        picked = answers[0];
      });
      y += 65;
    }
    button(15, y, 330, 50, "再来一组", reset);
    y += 55;
  } else {
    const q = pool[pos];
    const w = 340 / bands.length;
    bands.forEach((b, i) =>
      button(
        13 + i * w,
        y,
        w - 6,
        38,
        b[2],
        () => {
          band = i;
          reset();
        },
        i === band,
      ),
    );
    y += 54;
    text(
      pos +
        1 +
        " / " +
        pool.length +
        "    " +
        q.rating +
        " 分" +
        "   " +
        questionType(q) +
        " · " +
        (checked ? q.section.slice(0, 5) : "随机练习"),
      15,
      y,
      gray,
      14,
    );
    if (style === 0 || reviewing)
      text("答对 " + right, 287, y, accent, 14, true);
    y += 25;
    box(15, y, 330, 6, "#e6e4ee");
    box(15, y, (330 * (pos + 1)) / pool.length, 6, accent);
    y += 20;
    if (q.material) y = para(q.material, 15, y, 330, largeText ? 19 : 15, gray) + 10;
    y = para(q.stem, 15, y, 330, largeText ? 22 : 18, ink) + 12;
    const paper = !q.options?.length;
    if (paper && !checked && style !== 2) {
      y = para("请在纸上作答，" + (style === 1 ? "交卷后查看解析并自评。" : "完成后对照参考答案自评。"), 15, y, 330, 16, gray) + 10;
      picked = "paper";
    }
    (q.options || []).forEach((o, i) => {
      const letter = "ABCDEFGHIJKLMNOPQRSTUVWXYZ"[i],
        active = style !== 2 && picked.includes(letter),
        correct = checked && q.answer.includes(letter);
      const color = correct
        ? green
        : active
          ? checked
            ? red
            : accent
          : "white";
      const option = paragraph(o, 272, largeText ? 20 : 16);
      const h = option.height + 22;
      box(14, y, 332, h, color);
      text(letter, 28, y + 13, active || correct ? "white" : accent, 17, true);
      option.paint(59, y + 12, active || correct ? "white" : ink);
      buttons.push({
        x: 14,
        y,
        w: 332,
        h,
        fn: () => {
          if (checked || style === 2 || answers[pos]) return;
          picked =
            q.answer.length === 1
              ? letter
              : active
                ? picked.replace(letter, "")
                : [...picked, letter].sort().join("");
        },
      });
      y += h + 10;
    });
    const awaiting = checked && paper && style !== 2 && answers[pos] === "paper";
    if (checked && paper) {
      y = para("参考答案  " + q.answer, 15, y, 330, 17, ink) + 10;
      y = para(q.explanation, 15, y, 330, largeText ? 19 : 15, gray) + 10;
      if (awaiting) {
        [true, false].forEach((ok, k) => button(14 + 170*k, y, 162, 48, ok ? "自评正确" : "自评错误", () => {
          answers[pos] = ok;
          right = pool.filter(canvasCorrect).length;
        }));
        y += 60;
      } else if (style !== 2) {
        y = para(answers[pos] ? "自评正确" : "自评错误", 15, y, 330, 16, ink) + 10;
      }
    } else if (checked) {
      text(
        (style === 2 ? "" : picked === q.answer ? "回答正确" : "再接再厉") +
          "    正确答案 " +
          q.answer,
        15,
        y + 4,
        style === 2 || picked === q.answer ? green : red,
        17,
        true,
      );
      y += 37;
      y = para(q.explanation, 15, y, 330, largeText ? 19 : 15, gray) + 10;
    }
    if (!awaiting) action = (x, anchor, size) => button(
      x,
      anchor,
      size,
      50,
      checked
        ? pos === pool.length - 1
          ? style === 2
            ? "完成背诵"
            : "查看成绩"
          : "下一题"
        : style === 2
          ? "显示答案"
          : !picked
            ? "请选择答案"
            : style === 1
              ? pos === pool.length - 1
                ? "交卷"
                : "下一题"
              : paper ? (feed ? "查看参考答案" : "已作答，查看参考答案") : "确认答案",
      () => {
        if (checked) return advance();
        if (style === 2) {
          checked = true;
          return;
        }
        if (!picked) return;
        answers[pos] = picked;
        if (style === 1) {
          advance();
        } else {
          checked = true;
          right = pool.filter(canvasCorrect).length;
        }
      },
      !!picked || style === 2,
    );
    if (!feed && action) {
      action(14, y, 332);
      y += 65;
    }
  }
  // Mask overflow with the page background; the host canvas has no clip().
  ctx.fillStyle = "#f7f8fb";
  ctx.fillRect(-left / scale, 0, canvas.width / scale, topY);
  ctx.fillRect(-left / scale, contentEnd, canvas.width / scale, height - contentEnd + 1);
  limit = Math.max(0, y + scroll - contentEnd);
  if (scroll > limit) {
    scroll = limit;
    draw();
    return;
  }
  if (limit)
    box(354, topY + ((contentEnd - topY - 32) * scroll) / limit, 4, 32, "#fb7299");
  if (feed) {
    // Only Feed has fixed controls that can overlap scrolled options.
    buttons = buttons.filter(b => b.y < contentEnd && b.y + b.h > topY);
    for (const b of buttons) b.h = Math.min(b.h, contentEnd - b.y);
    // Feed swipes belong to Douyin. Page long questions with a little overlap.
    const row = bottom - 50;
    const step = Math.max(1, contentEnd - topY - 60);
    if (limit) {
      if (scroll > 0)
        button(14, row, 84, 50, "上一页", () => { scroll = Math.max(0, scroll - step); }, false);
      if (scroll < limit)
        button(262, row, 84, 50, "下一页", () => { scroll = Math.min(limit, scroll + step); }, false);
    }
    if (action) action(limit ? 106 : 14, row, limit ? 148 : 332);
  }
}
canvas.addEventListener("pointerdown", (e) => {
  const y = e.clientY / scale;
  if (e.clientX < left || e.clientX > left + width * scale || y < topY || y > bottom) return;
  drag = { x: e.clientX, start: e.clientY, time: e.timeStamp, base: scroll, moved: false };
});
canvas.addEventListener("pointermove", (e) => {
  if (!drag) return;
  const dy = (drag.start - e.clientY) / scale;
  if (Math.abs(dy) > 6 || Math.abs(e.clientX - drag.x) > 6 * scale) drag.moved = true;
  if (drag.moved && !feed) {
    scroll = Math.max(0, Math.min(limit, drag.base + dy));
    draw();
  }
});
canvas.addEventListener("pointercancel", () => (drag = null));
canvas.addEventListener("pointerup", (e) => {
  const x = (e.clientX - left) / scale,
    y = e.clientY / scale,
    old = drag;
  drag = null;
  if (!old || old.moved || y < topY || y > bottom) return;
  if (feed && (e.timeStamp - old.time > 500 || Math.hypot(e.clientX - old.x, e.clientY - old.start) > 8 * scale)) return;
  const hit = buttons.find(
    (b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h,
  );
  if (hit) {
    hit.fn();
    draw();
  }
});
reset();
function updateArea(snapshot) {
  safeSnapshot = snapshot;
  resize();
}
function refreshLayout() {
  host?.refreshSafeArea?.();
  updateArea(host?.getSafeArea?.() ?? null);
}
window.addEventListener("resize", refreshLayout);
if (host) {
  const watcher = host.watchSafeArea?.(updateArea);
  if (!watcher) host.onSafeAreaChange(updateArea);
  const onScene = state => {
    drag = null;
    if (state.type === "hide") return;
    feed = state.scene !== "detail";
    refreshLayout();
  };
  host.onLifecycleChange(onScene);
  window.addEventListener("unload", () => {
    if (watcher) watcher.unsubscribe();
    else host.offSafeAreaChange?.(updateArea);
    host.offLifecycleChange?.(onScene);
  });
}
refreshLayout();
if (signal) signal();
