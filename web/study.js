"use strict";

// The player lives outside <main>. Rebuilding the answer area must never reload a recording.
const listening = (() => {
  let key, run, index, audio;
  function clear() {
    if (!audio) return;
    audio.pause();
    audio.removeAttribute("src");
    audio.load();
    audio = key = run = null;
    $("#listening").replaceChildren();
    $("#listening").hidden = true;
  }
  function mount(q, r) {
    if (!q.audio?.length) return clear();
    const tracks = [].concat(q.audio);
    const id = JSON.stringify([bank.id, tracks]);
    if (key === id && run === r) return;
    clear();
    key = id;
    run = r;
    const panel = $("#listening");
    panel.hidden = false;
    panel.innerHTML = `<div class="row wrap"><b>听力</b>
      ${
        tracks.length > 1
          ? select(
              "track",
              "",
              tracks.map((_, i) => [i, "音轨 " + (i + 1)]),
              0,
            )
          : ""
      }
      <button id="rewind" class="compact">退 5 秒</button>
      <button id="forward" class="compact">进 5 秒</button>
      ${select(
        "speed",
        "",
        [0.5, 0.75, 1, 1.25, 1.5, 2].map((n) => [n, n + "×"]),
        state.settings.speed || 1,
      )}
      <label class="row"><input id="repeat" type="checkbox">循环</label></div>
      <audio controls playsinline preload="metadata"></audio><small role="alert"></small>`;
    const player = (audio = panel.querySelector("audio"));
    const track = $("#track"),
      speed = $("#speed");
    speed.setAttribute("aria-label", "播放速度");
    track?.setAttribute("aria-label", "选择音轨");
    const play = () =>
      player.play().catch(() => {
        if (player === audio)
          toast("请点播放按钮，或检查系统是否支持此音频编码");
      });
    function loadTrack(i, time, auto) {
      index = i;
      if (track) track.value = i;
      panel.querySelector("small").textContent = "";
      player.src = audioURL(tracks[i]);
      player.defaultPlaybackRate = player.playbackRate = +speed.value;
      player.onloadedmetadata = () => {
        if (time && time < player.duration) player.currentTime = time;
      };
      if (auto) play();
    }
    player.onerror = () => {
      if (player === audio) logEvent("媒体播放", player.error?.code || 0);
      if (player === audio)
        panel.querySelector("small").textContent =
          "无法播放音轨，请检查文件或更换音频编码";
    };
    player.onended = () => {
      if (index + 1 < tracks.length) loadTrack(index + 1, 0, true);
    };
    if (track)
      track.onchange = () => loadTrack(+track.value, 0, !player.paused);
    $("#repeat").onchange = (e) => (player.loop = e.target.checked);
    $("#rewind").onclick = () =>
      (player.currentTime = Math.max(0, player.currentTime - 5));
    $("#forward").onclick = () =>
      (player.currentTime = Math.min(
        player.duration || 0,
        player.currentTime + 5,
      ));
    speed.onchange = () => {
      state.settings.speed =
        player.defaultPlaybackRate =
        player.playbackRate =
          +speed.value;
      save();
    };
    const last = r.playhead?.id === id && !r.finished ? r.playhead : null;
    loadTrack(last?.index || 0, last?.time || 0, false);
    player.ontimeupdate = () => {
      if (player !== audio || r.finished || !player.readyState) return;
      r.playhead = { id, index, time: player.currentTime };
    };
    player.onpause = () => {
      if (player === audio && !r.finished) save();
    };
  }
  return { mount, clear };
})();
function audioURL(name) {
  return solo ? name : "/audio/" + bank.id + "/" + name.slice(6);
}
function transcript(q) {
  return q.transcript
    ? `<details><summary>听力原文</summary><div class="text note">${rich(q.transcript)}</div></details>`
    : "";
}
function unitKey(q) {
  return JSON.stringify([
    q.paper,
    q.section,
    q.unit || q.audio || q.material || q.id,
  ]);
}
function studyHome() {
  const count = items().filter((q) => q.audio?.length).length;
  const units = count || items().some((q) => q.unit || q.material || q.paper);
  const words = state.words || [];
  const due = words.filter((w) => w.due <= Date.now()).length;
  return `<section class="box stack"><div class="split"><h2>专项练习</h2><small>${count ? "听力 " + count + " 题 · " : ""}生词 ${words.length} 个</small></div>
    <div class="row wrap">
    ${count ? btn("learn:listen", "听力练习", "primary") : ""}
    ${units ? btn("learn:units", "按卷 / 整篇练习") : ""}
    ${btn("learn:errors", "错题回顾")}
    ${localStudy() ? btn("learn:chat", "学习助手") + btn("learn:pair", "局域网同步", "compact") + btn("learn:diagnose", "更新与诊断", "flat compact") : ""}
    ${btn("learn:words", "生词本" + (due ? " · 待复习 " + due : ""))}
    </div></section>`;
}
function unitPicker(onlyAudio) {
  const qs = items().filter((q) => !onlyAudio || q.audio?.length);
  const values = (list, key, title) => [
    ["", title],
    ...Array.from(new Set(list.map((q) => q[key]).filter(Boolean)), (v) => [
      v,
      v,
    ]),
  ];
  popup(
    onlyAudio ? "听力练习" : "按卷 / 整篇练习",
    `<div class="stack">
    ${select("paperFilter", "试卷 / 年份", values(qs, "paper", "全部试卷"))}
    <div id="sectionChoice"></div><div id="unitList" class="stack"></div>
    <label class="row"><input id="unitShuffle" type="checkbox">打乱选项（题序不变）</label>
    <small>按原题顺序练习，交卷后查看解析与分项得分。${state.run ? "开始后将替换暂存的练习。" : ""}</small>
    <div class="row wrap"><button id="randomUnit">随机一篇</button><button id="startUnits" class="primary">开始练习</button></div></div>`,
  );
  const begin = (list) =>
    start(
      "batch",
      list.map((q) => positions.get(q)),
      {
        whole: true,
        shuffle: $("#unitShuffle").checked,
        title: onlyAudio ? "听力练习" : "整篇练习",
        style: "batch",
      },
    );
  function sections() {
    const list = qs.filter(
      (q) => !$("#paperFilter").value || q.paper === $("#paperFilter").value,
    );
    $("#sectionChoice").innerHTML = select(
      "sectionFilter",
      "题型",
      values(list, "section", "全部题型"),
    );
    function units() {
      const filtered = list.filter(
        (q) =>
          !$("#sectionFilter").value || q.section === $("#sectionFilter").value,
      );
      const groups = new Map();
      for (const q of filtered) {
        const k = unitKey(q);
        if (!groups.has(k)) groups.set(k, []);
        groups.get(k).push(q);
      }
      const choices = Array.from(groups.values());
      $("#unitList").innerHTML = select("unitFilter", "篇目", [
        ["", "全部 · " + filtered.length + " 题"],
        ...choices.map(([q, ...rest], i) => [
          i,
          [
            q.paper,
            q.section,
            q.unit || q.stem.slice(0, 36),
            1 + rest.length + " 题",
          ]
            .filter(Boolean)
            .join(" · "),
        ]),
      ]);
      $("#startUnits").onclick = () =>
        begin(choices[$("#unitFilter").value] || filtered);
      $("#randomUnit").onclick = () =>
        begin(choices[Math.floor(Math.random() * choices.length)]);
    }
    $("#sectionFilter").onchange = units;
    units();
  }
  $("#paperFilter").onchange = sections;
  sections();
}
function unitReport(r) {
  if (
    r.pk ||
    (!r.ids.some(
      (i) => items()[i].unit || items()[i].audio || items()[i].points,
    ) &&
      !r.whole)
  )
    return "";
  const scores = new Map();
  let total = 0,
    got = 0;
  r.ids.forEach((i, k) => {
    const q = items()[i],
      points = q.points || 1;
    const label = [q.paper, q.section, q.unit].filter(Boolean).join(" · ");
    const s = scores.get(label) || { k, got: 0, total: 0 };
    total += points;
    s.total += points;
    if (rightAt(r, k)) {
      s.got += points;
      got += points;
    }
    scores.set(label, s);
  });
  const fmt = (n) => +n.toFixed(3);
  return `<details open class="stack"><summary>分项得分　${fmt(got)} / ${fmt(total)} 分</summary>${Array.from(scores, ([label, s]) => btn("jump:" + s.k, esc(label) + "　" + fmt(s.got) + " / " + fmt(s.total), "compact")).join("")}</details>`;
}
function studyTools(q, r, show, order) {
  if (r.pk) return "";
  const attempts = progress(q).attempts || [];
  return `<div class="row wrap">
    ${q.unit ? "<b>" + esc(q.unit) + "</b>" : ""}
    ${q.points ? "<small>" + q.points + " 分</small>" : ""}
    ${r.whole && !r.finished ? btn("learn:pause", r.pausedAt ? "继续计时" : "暂停计时", "compact") : ""}
    ${q.unit || q.audio || /[a-zA-Z]{3}/.test(q.stem + (q.material || "")) ? btn("learn:word", "摘录生词", "compact") : ""}
    ${localStudy() && show && !q.audio?.length ? btn("learn:chat", "请教本题", "compact") : ""}
    ${attempts.length && !r.end && (!deferred(r) || show || r.errors) ? `<details><summary>选择记录与历次错选</summary>${attempts.map((t) => `<p>${new Date(t.at).toLocaleDateString()} · ${t.ok && !show ? "已答对" : esc(displayLetters(order, t.choice)) + (t.ok ? " ✓" : " ×")}</p>`).join("")}</details>` : ""}
    </div>${show ? transcript(q) : ""}`;
}
function mountStudy(q, r, scroll) {
  listening.mount(q, r);
  const pane = $("#passage"),
    grip = $("#divider");
  if (!pane) return;
  pane.scrollTop = scroll;
  const split = pane.parentElement;
  function resize(n) {
    const value = Math.min(72, Math.max(25, n));
    split.style.setProperty("--reading", value + "%");
    grip.value = value;
    state.settings.reading = value;
  }
  resize(state.settings.reading || 45);
  grip.oninput = () => resize(+grip.value);
  grip.onchange = () => save();
}
function errorPicker() {
  const qs = items().filter((q) => progress(q).wrong);
  if (!qs.length) return toast("还没有待复习的错题");
  popup(
    "错题回顾",
    `<div class="stack">
  ${select("errorPick", "范围", [
    ["all", "全部错题"],
    ["often", "高频 · 错两次以上"],
    ["recent", "最近 7 天"],
  ])}
  ${select("errorPaper", "试卷", [["", "全部试卷"], ...Array.from(new Set(qs.map((q) => q.paper).filter(Boolean)), (v) => [v, v])])}
  <div id="errorList" class="stack"></div></div>`,
  );
  function list() {
    const groups = new Map();
    const selected = qs.filter((q) => {
      const p = progress(q);
      return (
        (!$("#errorPaper").value || q.paper === $("#errorPaper").value) &&
        ($("#errorPick").value === "often"
          ? p.misses >= 2
          : $("#errorPick").value !== "recent" ||
            p.attempts?.some((t) => !t.ok && Date.now() - t.at < 7 * 86400000))
      );
    });
    for (const q of selected) {
      const key = [q.paper, q.section, q.unit].filter(Boolean).join(" · ");
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(q);
    }
    const div = $("#errorList");
    div.replaceChildren();
    if (!selected.length) div.textContent = "暂无符合条件的错题";
    else
      for (const [name, group] of [["重练全部", selected], ...groups]) {
        const b = document.createElement("button");
        b.textContent = name + " · " + group.length + " 题";
        b.onclick = () =>
          start(
            "batch",
            group.map((q) => positions.get(q)),
            { title: "错题回顾", style: "batch", whole: true, errors: true },
          );
        div.append(b);
      }
  }
  $("#errorPick").onchange = $("#errorPaper").onchange = list;
  list();
}

function localStudy() {
  return !solo && ["localhost", "127.0.0.1"].includes(location.hostname);
}
let selectedWord = "";
document.addEventListener("selectionchange", () => {
  const s = window.getSelection();
  if (s?.anchorNode && main.contains(s.anchorNode) && s.toString().trim())
    selectedWord = s.toString().trim().slice(0, 100);
});
function say(text) {
  if (!window.speechSynthesis) return toast("此设备未提供语音朗读");
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = "en-US";
  speechSynthesis.cancel();
  speechSynthesis.speak(utterance);
}
function markWordDeleted(text) {
  state.deletedWords = Object.assign(Object.create(null), state.deletedWords);
  state.deletedWords[text.toLowerCase()] = Date.now();
}
function editWord(word, q) {
  const words = (state.words ||= []);
  const old =
    typeof word === "object"
      ? word
      : words.find((w) => w.text.toLowerCase() === word.toLowerCase());
  const text = old?.text || word;
  const context = q
    ? [q.material, q.stem, ...(q.options || [])].filter(Boolean).join("\n")
    : "";
  const index = context.toLowerCase().indexOf(text.toLowerCase());
  const excerpt = context.slice(
    Math.max(0, index - 75),
    Math.max(index, 0) + 150,
  );
  popup(
    "摘录生词",
    `<div class="stack">
    <label>单词或短语<input id="vTerm" maxlength="100" value="${esc(text)}" placeholder="可在材料中选中文字后摘录"></label>
    <label>音标<input id="vIPA" maxlength="100" value="${esc(old?.ipa)}"></label>
    <label>常用释义<input id="vMeaning" maxlength="300" value="${esc(old?.meaning)}"></label>
    <label>语境释义<input id="vSense" maxlength="300" value="${esc(old?.sense)}"></label>
    <label>同义 / 反义 / 形近词<input id="vRelated" maxlength="500" value="${esc(old?.related)}"></label>
    <label>例句<textarea id="vContext" maxlength="500">${esc(excerpt || old?.context)}</textarea></label>
    ${localStudy() && !q ? '<button id="translate">发送单词与例句给模型 · 翻译 / 重试</button>' : ""}
    <div class="row wrap"><button id="speakWord">朗读</button>${old ? '<button id="forgetWord">删除</button>' : ""}<button id="saveWord" class="primary">保存生词</button></div></div>`,
  );
  if ($("#translate"))
    $("#translate").onclick = (e) => tutor.translate(e.currentTarget);
  $("#speakWord").onclick = () => say($("#vTerm").value);
  if (old)
    $("#forgetWord").onclick = () => {
      markWordDeleted(old.text);
      words.splice(words.indexOf(old), 1);
      save();
      wordBook();
    };
  $("#saveWord").onclick = () => {
    const term = $("#vTerm").value.trim();
    if (!term) return toast("请填写单词或短语");
    if (
      words.some(
        (w) => w !== old && w.text.toLowerCase() === term.toLowerCase(),
      )
    )
      return toast("已有同名生词，请从生词本编辑");
    const w = old || { count: 0, due: 0, stage: 0 };
    if (old && old.text.toLowerCase() !== term.toLowerCase())
      markWordDeleted(old.text);
    if (state.deletedWords) delete state.deletedWords[term.toLowerCase()];
    Object.assign(w, {
      updated: Date.now(),
      text: term,
      related: $("#vRelated").value,
      ipa: $("#vIPA").value,
      meaning: $("#vMeaning").value,
      sense: $("#vSense").value,
      context: $("#vContext").value,
    });
    if (q || !old) w.count++;
    if (!old) words.unshift(w);
    save();
    if (view === "home") {
      render();
      wordBook();
    } else {
      modal.close();
      toast("已保存到生词本");
    }
  };
}
function wordBook() {
  const words = state.words || [];
  popup(
    "生词本",
    `<div class="stack">
  <div class="row wrap"><input id="vSearch" placeholder="搜索单词、释义"><button id="newWord">添加</button><button id="reviewWords" class="primary">复习到期词</button></div>
  <label class="row"><input id="frequent" type="checkbox">仅看高频词（摘录两次及以上）</label><div class="stack" id="wordList"></div></div>`,
  );
  function filtered() {
    const term = $("#vSearch").value.toLowerCase().trim();
    return words.filter(
      (w) =>
        (!$("#frequent").checked || w.count >= 2) &&
        [w.text, w.meaning, w.sense].join(" ").toLowerCase().includes(term),
    );
  }
  function list() {
    const div = $("#wordList");
    div.replaceChildren();
    for (const w of filtered()) {
      const b = document.createElement("button");
      b.textContent = `${w.text}  ${w.ipa} · ${w.meaning || w.sense || "待补释义"} · ${w.count} 次 · ${w.due <= Date.now() ? "待复习" : new Date(w.due).toLocaleDateString()}`;
      b.onclick = () => editWord(w);
      div.append(b);
    }
    if (!div.children.length)
      div.textContent = "暂无生词。练习时选中单词，点「摘录生词」。";
  }
  $("#vSearch").oninput = $("#frequent").onchange = list;
  $("#newWord").onclick = () => editWord("");
  $("#reviewWords").onclick = () =>
    reviewWords(filtered().filter((w) => w.due <= Date.now()));
  list();
}
function reviewWords(queue) {
  if (!queue.length) {
    wordBook();
    return toast("当前范围没有待复习的词");
  }
  const w = queue.shift();
  popup(
    "复习生词 · 剩余 " + (queue.length + 1),
    `<div class="stack"><h2>${esc(w.text)}</h2><small>${esc(w.ipa)}</small><button id="speakWord">朗读</button><div class="text">${esc(w.context)}</div>
    <details><summary>回忆后查看释义</summary><p>${esc(w.meaning || "未填写释义")}</p><p>${esc(w.sense)}</p><p>${esc(w.related)}</p>
    <div class="row wrap"><button id="again">再练一次</button><button id="known" class="primary">记住了</button></div></details></div>`,
  );
  $("#speakWord").onclick = () => say(w.text);
  $("#again").onclick = () => {
    w.updated = Date.now();
    w.stage = w.due = 0;
    queue.push(w);
    save();
    reviewWords(queue);
  };
  $("#known").onclick = () => {
    const days = [1, 2, 4, 7, 15, 30][w.stage];
    w.stage = Math.min(5, w.stage + 1);
    w.updated = Date.now();
    w.due = Date.now() + days * 86400000;
    save();
    render();
    if (queue.length) reviewWords(queue);
    else wordBook();
  };
}
function learnAction(x, r, q) {
  switch (x) {
    case "units":
    case "listen":
      return unitPicker(x === "listen");
    case "config":
      return tutor.configure();
    case "diagnose":
      return diagnostics();
    case "pair":
      return pairDevices();
    case "chat":
      return tutor.chat(view === "run" ? q : null);
    case "errors":
      return errorPicker();
    case "words":
      return wordBook();
    case "word":
      return editWord(selectedWord, q);
    case "pause":
      if (r.pausedAt) {
        r.seed ||= r.started;
        r.started += Date.now() - r.pausedAt;
        delete r.pausedAt;
      } else r.pausedAt = Date.now();
      save();
      render();
  }
}
