"use strict";

// Only records from this bank may cross the temporary pairing connection.
function learningChanges() {
  const records = {};
  for (const [id, p] of Object.entries(state.data))
    records["q:" + id] = {
      time: p.updated || 1,
      data: { ...p, level: state.levels[id] },
    };
  for (const [name, time] of Object.entries(state.deletedWords || {}))
    records["w:" + name] = { time, data: null };
  for (const w of state.words || [])
    records["w:" + w.text.toLowerCase()] = { time: w.updated || 1, data: w };
  const r = state.run;
  if (r && !r.pk && !r.end)
    records.run = { time: r.updated || r.started, data: r };
  else if (!r && state.runEnded)
    records.run = { time: state.runEnded, data: null };
  return records;
}

function mergeRecords(records) {
  const next = JSON.parse(JSON.stringify(state));
  const changes = learningChanges();
  const valid = new Set(items().map((q) => q.id));
  next.words ||= [];
  next.deletedWords = Object.assign(Object.create(null), next.deletedWords);
  next.data = Object.assign(Object.create(null), next.data);
  next.levels = Object.assign(Object.create(null), next.levels);
  const problem = () => {
    throw Error("对方的学习记录不完整，本次未写入");
  };
  let count = 0;
  for (const [key, { time, data }] of Object.entries(records)) {
    if (!Number.isSafeInteger(time) || time > Date.now() + 86400000) problem();
    if (time <= (changes[key]?.time || 0)) continue;
    const id = key.slice(2);
    if (key.startsWith("q:") && valid.has(id)) {
      const p = { updated: time };
      for (const k of ["n", "ok", "misses"])
        if (Number.isSafeInteger(data[k])) p[k] = data[k];
      for (const k of ["wrong", "fav", "ever"])
        if (typeof data[k] === "boolean") p[k] = data[k];
      if (typeof data.last === "string" || data.last === true)
        p.last = data.last;
      if (typeof data.note === "string") p.note = data.note.slice(0, 2000);
      if (Array.isArray(data.attempts))
        p.attempts = data.attempts
          .filter(
            (t) =>
              typeof t.choice === "string" &&
              /^[A-Z]+$/.test(t.choice) &&
              Number.isSafeInteger(t.at),
          )
          .slice(0, 12)
          .map((t) => ({ at: t.at, ok: !!t.ok, choice: t.choice }));
      if (
        Number.isInteger(data.level) &&
        data.level >= 800 &&
        data.level <= 4000
      )
        next.levels[id] = data.level;
      next.data[id] = p;
    } else if (key.startsWith("w:")) {
      next.words = next.words.filter((w) => w.text.toLowerCase() !== id);
      if (!data) next.deletedWords[id] = time;
      else {
        if (
          typeof data.text !== "string" ||
          data.text.toLowerCase() !== id ||
          data.text.length > 100
        )
          problem();
        const word = { text: data.text, updated: time };
        for (const k of ["ipa", "meaning", "sense", "context", "related"])
          word[k] = String(data[k] || "").slice(0, 500);
        for (const k of ["due", "stage", "count"])
          word[k] = Number.isSafeInteger(data[k]) ? data[k] : 0;
        if (word.stage < 0 || word.stage > 5) problem();
        next.words.unshift(word);
        delete next.deletedWords[id];
      }
    } else if (key === "run" && !next.run?.pk && !next.run?.end) {
      if (!data) {
        next.run = null;
        next.runEnded = time;
      } else {
        const { ids, mode, pos, started } = data;
        if (
          !Array.isArray(ids) ||
          !ids.length ||
          ids.some((i) => !Number.isInteger(i) || !items()[i]) ||
          !Number.isInteger(pos) ||
          pos < 0 ||
          pos >= ids.length ||
          !Number.isSafeInteger(started) ||
          !["book", "batch", "recite", "study", "random"].includes(mode)
        )
          problem();
        const r = {
          ids,
          mode,
          pos,
          started,
          updated: time,
          style: mode,
          orderMode: mode === "random" ? "random" : "book",
          end: 0,
        };
        for (const k of [
          "randomOptions",
          "whole",
          "errors",
          "shuffle",
          "instant",
        ])
          if (typeof data[k] === "boolean") r[k] = data[k];
        for (const k of ["pausedAt", "seed"])
          if (Number.isSafeInteger(data[k])) r[k] = data[k];
        for (const k of ["picks", "done", "cuts", "revealed", "self", "seen"]) {
          r[k] = {};
          ids.forEach((id, i) => {
            const value = data[k]?.[i];
            if (value == null) return;
            if (k === "picks" || k === "cuts") {
              if (
                typeof value !== "string" ||
                (items()[id].options?.length && !/^[A-Z]*$/.test(value))
              )
                problem();
              if (
                k === "picks" &&
                items()[id].type === "fill" &&
                value &&
                blankRows(items()[id]).length > 1 &&
                !Array.isArray(JSON.parse(value))
              )
                problem();
              r[k][i] = value;
            } else r[k][i] = !!value;
          });
        }
        next.run = r;
      }
    } else continue;
    count++;
  }
  return { next, count };
}

async function pairDevices() {
  await pending;
  const id = bank.id;
  const ips = await request("/pairing");
  popup(
    "局域网同步",
    `<div class="stack">
    <p>两端先导入同一版本的题库。仅同步当前题库的逐题进度、错题、笔记、收藏、生词与未完成的普通练习。同条记录取时间较新的一份，请校准设备时间。</p>
    <small>不传题库文件、模型配置与对话。请仅与自己的设备配对，关闭窗口即停止等待。完成后两端会分别保存。</small>
    ${
      ips.length
        ? select(
            "localIP",
            "在这台设备生成配对码",
            ips.map((ip) => [ip, ip === "127.0.0.1" ? "仅本机" : ip]),
          ) + '<button id="makePair">开启一次性配对 · 3 分钟有效</button>'
        : ""
    }
    <label>配对码<input id="pairCode" autocomplete="off" placeholder="从另一台设备粘贴"></label>
    <button class="primary" id="joinPair">配对并双向合并</button>
    <small id="pairStatus"></small></div>`,
  );
  const status = $("#pairStatus"),
    field = $("#pairCode"),
    join = $("#joinPair"),
    host = $("#makePair");
  let timer,
    code = "";
  const post = async (action, values) =>
    JSON.parse(
      (await request(
        "/pairing/" + id + "/" + action,
        JSON.stringify(values),
      )) || "null",
    );
  function stop() {
    clearTimeout(timer);
    if (code) post("stop", { code }).catch(() => {});
    code = "";
  }
  modal.addEventListener("close", stop, { once: true });
  function pendingPair(waiting) {
    join.disabled = field.readOnly = waiting;
    if (host) host.disabled = waiting;
  }
  function fail(e) {
    stop();
    pendingPair(false);
    status.textContent = e.message;
  }
  async function apply(changes) {
    code = "";
    if (bank.id !== id || !status.isConnected) return;
    const { next, count } = mergeRecords(changes);
    if (count) {
      await request("/state/" + id, JSON.stringify(next));
      await load(id);
    }
    modal.close();
    toast("同步完成 · 本机更新 " + count + " 条");
  }
  async function poll() {
    if (!code) return;
    try {
      const delta = await post("poll", { code });
      if (delta) await apply(delta);
      else timer = setTimeout(poll, 1200);
    } catch (e) {
      fail(e);
    }
  }
  if (host)
    host.onclick = async () => {
      pendingPair(true);
      try {
        code = await post("create", {
          ip: $("#localIP").value,
          changes: learningChanges(),
        });
        if (!modal.open || !field.isConnected) return stop();
        field.value = code;
        field.select();
        status.textContent = "将配对码复制到另一台设备，等待连接…";
        timer = setTimeout(poll, 1200);
      } catch (e) {
        fail(e);
      }
    };
  join.onclick = async () => {
    pendingPair(true);
    status.textContent = "正在合并…";
    try {
      await apply(
        await post("join", {
          code: field.value.trim(),
          changes: learningChanges(),
        }),
      );
    } catch (e) {
      fail(e);
    }
  };
}

const diagnosticEvents = [];
function logEvent(kind, code) {
  // Enum and numeric status only, never messages, paths, questions or credentials.
  diagnosticEvents.push({
    at: new Date().toISOString(),
    kind,
    code: Number(code) || 0,
  });
  if (diagnosticEvents.length > 50) diagnosticEvents.shift();
}
window.addEventListener("error", () => logEvent("页面错误", 0));
window.addEventListener("unhandledrejection", () => logEvent("异步错误", 0));
function diagnostics() {
  const summary = {
    题目: banks.length ? all.length : 0,
    音轨: new Set((bank?.questions || []).flatMap((q) => q.audio || [])).size,
    历史试卷: state.history?.length || 0,
    生词: state.words?.length || 0,
    本次运行事件: diagnosticEvents.slice(),
  };
  popup(
    "更新与诊断",
    `<div class="stack">
    <small>检查更新时仅请求 guohuiyuan/go-quiz 的公开 GitHub Release。下载后可选择文件在本机核对大小与 SHA-256。</small>
    <button id="releaseInfo">检查正式版</button><div id="releaseList" class="stack"></div>
    <details><summary>本次运行的脱敏诊断</summary><pre class="text">${esc(JSON.stringify(summary, null, 2))}</pre></details>
    <button id="diagnosticFile">导出诊断 JSON</button></div>`,
  );
  $("#diagnosticFile").onclick = () =>
    downloadBlob(
      new Blob([JSON.stringify(summary, null, 2)], {
        type: "application/json",
      }),
      "go-quiz-diagnostics.json",
    );
  const result = $("#releaseList"),
    button = $("#releaseInfo");
  button.onclick = async () => {
    button.disabled = true;
    try {
      const r = await fetch(
        "https://api.github.com/repos/guohuiyuan/go-quiz/releases/latest",
        {
          headers: { Accept: "application/vnd.github+json" },
          credentials: "omit",
          referrerPolicy: "no-referrer",
          redirect: "error",
        },
      );
      if (!r.ok) throw Error("GitHub HTTP " + r.status);
      const release = await r.json();
      const prefix = "https://github.com/guohuiyuan/go-quiz/releases/download/";
      const files = release.assets.filter(
        (f) =>
          f.browser_download_url.startsWith(prefix) &&
          /\.(apk|zip|ipa)$/i.test(f.name),
      );
      if (!result.isConnected) return;
      result.innerHTML = `<b>最新正式版 ${esc(release.tag_name)}</b>${files.map((f) => `<a href="${esc(f.browser_download_url)}" rel="noreferrer noopener" target="_blank">${esc(f.name)} · ${(f.size / 1048576).toFixed(1)} MiB</a>`).join("")}
        <label>核对已下载的文件<input id="verifyAsset" type="file" accept=".zip,.apk,.ipa"></label>
        <small id="verifyResult"></small>`;
      const verdict = $("#verifyResult");
      $("#verifyAsset").onchange = async (e) => {
        const file = e.target.files[0],
          meta = files.find((f) => f.name === file?.name);
        if (!meta || meta.size !== file.size) {
          verdict.textContent = "文件名或大小与正式版不一致，请勿安装";
          return;
        }
        if (!/^sha256:[0-9a-f]{64}$/i.test(meta.digest)) {
          verdict.textContent = "此版本未提供可用摘要，无法自动校验";
          return;
        }
        verdict.textContent = "正在本机校验…";
        try {
          const hash = await crypto.subtle.digest(
            "SHA-256",
            await file.arrayBuffer(),
          );
          const sum = Array.from(new Uint8Array(hash), (v) =>
            v.toString(16).padStart(2, "0"),
          ).join("");
          verdict.textContent =
            "sha256:" + sum === meta.digest.toLowerCase()
              ? "文件大小与 SHA-256 一致"
              : "文件校验失败，请勿安装";
        } catch {
          verdict.textContent = "无法完成校验，请检查设备内存";
        }
      };
    } catch {
      logEvent("检查更新失败", 0);
      result.textContent = "无法读取 GitHub 正式版，请稍后重试";
    } finally {
      button.disabled = false;
    }
  };
}
