// Loaded by the desktop and local web app only.
async function openImport() {
  const repo = "https://github.com/guohuiyuan/go-quiz-banks";
  const proxy = "https://gh-proxy.com/";
  const { mirror } = await request("/remote/settings");
  const custom = mirror && mirror !== proxy;
  popup(
    "导入题库",
    `
 <div class="import-box">
 <div class="import-tabs">
 <button id="onlineTab" aria-pressed="true">链接导入</button>
 <button id="localTab" aria-pressed="false">本地文件</button>
 </div>
 <div id="onlineForm" class="stack">
 <div id="linkFields" class="stack">
 <label>仓库链接<input id="bankUrl" type="text" placeholder="https://github.com/guohuiyuan/go-quiz-banks" inputmode="url" maxlength="4096" autocomplete="off" spellcheck="false"></label>
 <div class="row wrap shortcuts"><small>快捷填入</small>
 <button id="officialRepo" class="compact on">知晴题库仓库</button>
 </div>
 <small>粘贴 GitHub 或 Gitee 仓库首页链接，自动导入所有题库。也支持单个 JSON 或 ZIP 链接。</small>
 <div class="stack" id="mirrorSettings">
 ${select(
   "mirror",
   "GitHub 下载线路",
   [
     ["", "GitHub 直连"],
     [proxy, "GH-Proxy 镜像 · gh-proxy.com"],
     ["custom", "自定义镜像前缀"],
   ],
   custom ? "custom" : mirror,
 )}
 <label id="customRow" hidden>镜像前缀<input type="url" id="mirrorUrl" value="${custom ? esc(mirror) : ""}" maxlength="512" autocomplete="off" placeholder="https://mirror.example.org/"></label>
 <small id="proxyNote" hidden>镜像会收到公开下载地址，请仅使用信任的服务。</small>
 </div>
 </div>
 <div class="split" id="linkSummary" hidden>
 <div><b id="sourceLabel"></b><small id="sourcePath"></small></div>
 <button id="editLink" class="compact">修改链接</button>
 </div>
 <div id="bankPreview" class="stack" aria-live="polite" hidden></div>
 <button id="readLink" class="primary">一键导入</button>
 </div>
 <div id="localForm" class="stack" hidden>
 <label>知晴 JSON 或图文 ZIP（含行测）<input type="file" id="file" accept=".json,.zip"></label>
 <small>支持知晴转换版和 ERRRC/xingcezhenti 原版压缩包，无需解压。同 ID 导入会替换题目，清除当前练习和历史试卷，保留统计、错题、笔记、收藏与难度。</small>
 ${btn("install", "确认导入", "primary")}
 </div>
 <small id="importNotice" role="status" hidden></small>
 </div>`,
  );
  const input = $("#bankUrl"),
    route = $("#mirror"),
    prefix = $("#mirrorUrl"),
    read = $("#readLink"),
    preview = $("#bankPreview"),
    notice = $("#importNotice"),
    local = $("#localTab"),
    online = $("#onlineTab");
  let batch = null,
    controller = null,
    committing = false;
  function message(s = "", error = false) {
    notice.hidden = !s;
    notice.textContent = s;
    notice.classList.toggle("wrong", error);
  }
  function reset() {
    if (committing) return;
    controller?.abort();
    controller = null;
    batch = null;
    read.onclick = onRead;
    read.textContent = "一键导入";
    preview.replaceChildren();
    preview.hidden = true;
    $("#linkFields").hidden = false;
    $("#linkSummary").hidden = true;
    message();
    const gitee =
      /^(?:https?:\/\/)?(?:(?:www\.)?gitee\.com|raw\.giteeusercontent\.com)\//i.test(
        input.value.trim(),
      );
    $("#mirrorSettings").hidden = gitee;
    $("#customRow").hidden = route.value !== "custom";
    $("#proxyNote").hidden = !route.value;
  }
  function tab(useFile) {
    reset();
    local.setAttribute("aria-pressed", String(useFile));
    online.setAttribute("aria-pressed", String(!useFile));
    $("#onlineForm").hidden = useFile;
    $("#localForm").hidden = !useFile;
    if (!useFile) input.focus();
  }
  $("#editLink").onclick = () => {
    reset();
    input.focus();
    input.select();
  };
  local.onclick = () => tab(true);
  online.onclick = () => tab(false);
  input.oninput = () => {
    if (input.value.trim().startsWith(proxy + "https://")) {
      input.value = input.value.trim().slice(proxy.length);
      route.value = proxy;
    }
    reset();
  };
  route.onchange = prefix.oninput = reset;
  input.onkeydown = prefix.onkeydown = (e) => {
    if (e.key === "Enter" && !e.isComposing && !controller && !batch)
      read.click();
  };
  $("#officialRepo").onclick = () => {
    input.value = repo;
    reset();
  };
  modal.addEventListener("close", () => controller?.abort(), { once: true });
  function showResults(items, confirm = false) {
    const n = items.filter((item) => !item.error).length;
    const status = {
      new: "已导入",
      same: "已是最新",
      replace: "已更新",
      failed: "导入失败",
    };
    const heading = confirm
      ? "发现同 ID 题库有更新"
      : `已导入 ${n} 个题库${n < items.length ? `，失败 ${items.length - n} 个` : ""}`;
    preview.innerHTML = `<b>${heading}</b><div class="bank-options">${items
      .map(
        (item) =>
          `<div class="import-result"><span><strong>${esc(item.title)}</strong><small>${item.count} 题${item.unique && item.unique !== item.count ? ` · 去重 ${item.unique} 题` : ""}</small></span>
      <small class="${item.error ? "wrong" : ""}">${esc(item.error || (confirm ? { new: "待导入", same: "已是最新", replace: "待更新" } : status)[item.status])}</small></div>`,
      )
      .join("")}</div>
     ${confirm ? '<small class="wrong">更新会清除有变化的题库中的当前练习与历史试卷，保留统计、错题、收藏、笔记和难度。其他题库不受影响。</small>' : ""}`;
    read.textContent = confirm ? "确认更新并全部导入" : "完成";
    read.onclick = confirm ? () => commit() : () => modal.close();
    $("#sourceLabel").textContent = $("#mirrorSettings").hidden
      ? "Gitee 直连"
      : route.value === "custom"
        ? prefix.value
        : route.selectedOptions[0].text;
    $("#sourcePath").textContent = input.value.trim().split(/[?#]/)[0];
    $("#linkFields").hidden = true;
    $("#linkSummary").hidden = false;
    preview.hidden = false;
    read.focus();
  }
  async function getChoices() {
    if (!input.value.trim()) {
      input.focus();
      return message("请粘贴题库链接，或选择上方示例。", true);
    }
    const mirror = $("#mirrorSettings").hidden
      ? ""
      : route.value === "custom"
        ? prefix.value.trim()
        : route.value;
    if (!$("#mirrorSettings").hidden && route.value === "custom" && !mirror) {
      prefix.focus();
      return message("请填写镜像前缀。", true);
    }
    const task = new AbortController();
    controller = task;
    read.textContent = "取消加载";
    message("正在下载并检查题库，大型试卷包可能需要一些时间…");
    try {
      const res = await fetch("/remote/preview", {
        method: "POST",
        headers: { "X-Quiz": "1" },
        body: JSON.stringify({ url: input.value.trim(), mirror }),
        signal: task.signal,
      });
      if (!res.ok) throw Error(await res.text());
      const result = await res.json();
      if (controller !== task || !preview.isConnected) return;
      batch = result;
      message();
      if (batch.choices.some((o) => o.status === "replace"))
        showResults(batch.choices, true);
      else await commit();
    } catch (e) {
      if (controller === task && e.name !== "AbortError") {
        read.textContent = "重试导入";
        message(e.message, true);
      }
    } finally {
      if (controller === task) controller = null;
    }
  }
  async function commit(file) {
    const controls = modal.querySelectorAll("button,input,select");
    const action = file ? modal.querySelector('[data-action="install"]') : read;
    committing = true;
    controls.forEach((e) => (e.disabled = true));
    modal.oncancel = (e) => e.preventDefault();
    action.textContent = "正在保存…";
    message();
    try {
      await pending;
      if (file) {
        const id = await request("/import", file);
        modal.close();
        await load(id);
        toast("导入完成");
      } else {
        const results = JSON.parse(
          await request(
            "/remote/commit",
            JSON.stringify({ token: batch.token, all: true }),
          ),
        );
        const opened =
          results.find((o) => o.status === "new") ||
          results.find((o) => o.status === "replace") ||
          results.find((o) => !o.error && o.id === bank?.id) ||
          results.find((o) => !o.error);
        if (opened) await load(opened.id);
        showResults(results);
      }
    } catch (e) {
      committing = false;
      if (!file) reset();
      else action.textContent = "确认导入";
      if (modal.open) message(e.message, true);
      else toast(e.message);
    } finally {
      committing = false;
      controls.forEach((e) => (e.disabled = false));
      modal.oncancel = null;
    }
  }
  function onRead() {
    if (controller) reset();
    else if (batch) commit();
    else getChoices();
  }
  modal.querySelector('[data-action="install"]').onclick = () => {
    const file = $("#file").files[0];
    if (!file) return message("请先选择文件。", true);
    commit(file);
  };
  reset();
  input.focus();
}

function packageDialog() {
  const targets = {bilibili:"B 站 Toy",douyin:"抖音小站",xiaohongshu:"小红书小工具"};
  popup("按平台打包", `<div class="stack">
    ${Object.entries(targets).map(([platform,name]) => `<div><strong>${name}</strong>
    ${banks.map(b=>`<label class="row"><input type="checkbox" data-platform="${platform}" value="${esc(b.id)}" ${b.id===bank.id?"checked":""}>${esc(b.title)} · ${b.n} 题</label>`).join("")}</div>`).join("")}
    <small>抖音源码需用官方 CLI 打包。小红书按整卷自动分册。仅生成本地文件，发布前请确认平台授权并保留题源和原许可。</small>
    <div class="row wrap"><button id="savePlan">保存清单</button><button class="primary" id="makePackages">下载合集</button></div><small id="packStatus" role="status"></small></div>`);
  function plan() {
    const selected = {};
    for (const el of modal.querySelectorAll("[data-platform]:checked"))
      (selected[el.dataset.platform] ||= []).push(el.value);
    if (!Object.keys(selected).length) throw Error("请至少选择一个题库和平台");
    return JSON.stringify(selected,null,2);
  }
  const button = $("#makePackages"), status = $("#packStatus");
  $("#savePlan").onclick = () => {
    try { downloadBlob(new Blob([plan()], {type:"application/json"}),"platforms.json"); }
    catch(e){ status.textContent=e.message; }
  };
  button.onclick = async () => {
    try {
      const body = plan();
      button.disabled = true;
      status.textContent = "正在整理题目和配图…";
      await pending;
      const res = await fetch("/packages",{method:"POST",headers:{"X-Quiz":"1"},body});
      if(!res.ok) throw Error(await res.text());
      downloadBlob(await res.blob(),"zhiqing-packages.zip");
      status.textContent = "已生成合集";
    } catch(e) {status.textContent = e.message;}
    finally {button.disabled=false;}
  };
}

// The cover stays with its bank across searches and changes of selection.
function shelfCover(id) {
  let hash = 0;
  for (const ch of id) hash = (5 * hash + ch.codePointAt(0)) >>> 0;
  const scenes = [
    // Mountain railway
    `<path fill="#f6e5bd" d="M0 0h300v110H0z"/>
    <circle cx="208" cy="40" r="23" fill="#eea55d"/>
    <path fill="#93ae8e" d="M0 22 45 50 88 37 144 68 170 55 201 64 262 29 300 44V110H0Z"/>
    <path fill="#4f826b" d="M0 44Q81 42 166 81L300 50V110H0Z"/>
    <path fill="#d3c978" d="M0 68Q68 59 175 84T300 67V110H0Z"/>
    <path stroke="#365949" stroke-width="4" d="M0 84H300"/>
    <path fill="#fffae4" d="M56 62h160q12 0 17 18H56z"/>
    <path fill="#b84d30" d="M56 75h175l2 5H56zM56 61h160l7 3H56z"/>
    <path stroke="#416058" stroke-width="6" stroke-dasharray="10 4" d="M61 70H226"/>
    <path stroke="#716d58" stroke-width="2" d="M111 62v18m55-18v18M42 29v54m-9-49h21m198 4v45m-10-40h21"/>
    <path fill="none" stroke="#526857" d="M0 26Q26 34 42 34Q150 63 252 43L300 37"/>
    <path fill="#24503e" d="M0 73Q40 86 67 101T180 98L300 79V110H0ZM269 94l13-45 14 45zM8 95l10-42 11 42z"/>`,
    // Sunset, tiled roofs and a watchtower
    `<path fill="#f6d3b1" d="M0 0h300v110H0z"/>
    <circle fill="#df7853" cx="116" cy="49" r="29"/>
    <path fill="#dda17d" d="M0 53 35 48 84 69 156 49 188 59 247 36 300 57V110H0z"/>
    <path fill="#b56848" d="M0 65 44 64 115 88 180 69 240 75 300 57V110H0z"/>
    <path fill="#fff0cd" d="M0 91H300V110H0zM193 46h29v45h-29z"/>
    <path stroke="#92452c" stroke-width="6" stroke-dasharray="4 5" d="M194 51h28m-28 16h28m-28 16h28"/>
    <path fill="#533f32" d="M207 11l2 14q9 12 24 14l-9 6h-33l-10-6q15-2 24-14zM191 53h33l13 3-12 6h-35l-12-6zM190 69h35l15 3-13 6h-39l-13-6z"/>
    <path fill="#744634" d="M0 74 25 70 56 85 78 84 100 95 162 96 193 89 224 88 255 72 300 79V110H0z"/>
    <path fill="#51392d" d="M0 85 31 77 63 93 88 93 130 110H0ZM184 110l71-24 45-2v26z"/>
    <path fill="none" stroke="#704130" stroke-width="1.6" d="M48 42q6-1 9 4 4-6 10-5m5-11q4-1 7 3 3-4 7-3"/>`,
    // Coastal lighthouse
    `<path fill="#c5dfce" d="M0 0h300v110H0z"/>
    <circle cx="192" cy="39" r="24" fill="#fff2bf"/>
    <path fill="#8ab5a3" d="M0 29 52 41 94 70 144 51 176 70 300 61V110H0Z"/>
    <path fill="#fdf6df" d="M0 67H300V110H0Z"/>
    <path fill="#508d80" d="M0 70H300V110H0Z"/>
    <path stroke="#e3ecd1" stroke-width="2" d="M131 82h44m14 0h24m15 0h72m-172 10h23m59 6h42m-57-22h42"/>
    <path fill="#fff6d5" d="M228 78l14-25v25zm17 0V59l10 19z"/>
    <path fill="#234e43" d="M226 80h32l-6 5h-21zM0 57l64 6 39 15 57 32H0z"/>
    <path fill="#51784f" d="M0 54Q55 53 105 75L0 88Z"/>
    <path fill="#fff9e6" d="M66 70l5-37h12l6 41zM39 66V54h26v15z"/>
    <path fill="#b44f37" d="M69 45h16l1 9H68zM35 54l16-11 17 11zM66 23l11-8 11 8z"/>
    <path fill="#214e42" d="M68 24h18v10H68zM74 61h6v10h-6zM47 58h6v8h-6z"/>
    <path fill="#ffe9a3" d="M72 25h10v6H72z"/>
    <path fill="none" stroke="#365947" stroke-width="1.6" d="M135 31q4-1 8 4 4-5 9-4m6-10q3 0 6 3 3-4 7-3"/>`,
  ];
  const scene = hash % scenes.length;
  return `<svg class="shelf-art" viewBox="0 0 300 110" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><g class="scene-${scene}">${scenes[scene]}</g></svg>`;
}

function shelfCard(card) {
  const current = card.id === bank.id;
  const pct = card.unique ? (100 * card.practiced) / card.unique : 0;
  const count = card.count === card.unique ? "" : ` · ${card.count} 题次`;
  const sections = card.sections.slice(0, 6).map(esc);
  if (card.sections.length > sections.length) sections.push("等");
  return `<button class="shelf-card" data-action="chooseBank:${esc(card.id)}" aria-current="${current}">
    <span class="shelf-cover">${shelfCover(card.id)}
      ${current ? '<span class="shelf-current">当前题库</span>' : ""}
    </span>
    <span class="shelf-name">${esc(card.title)}${icon("arrow")}</span>
    <span class="shelf-subjects">${sections.map(s => `<span>${s}</span>`).join("")}</span>
    <span class="shelf-meta"><span><b>${card.unique}</b> 题${count}</span><span>${card.low}–${card.high} 分</span></span>
    <span class="shelf-progress"><span>已练 ${card.practiced} 题</span><b>${Math.floor(pct)}%</b></span>
    <span class="bar"><i style="width:${pct}%"></i></span>
  </button>`;
}

async function openShelf() {
  popup(`我的书架 <small id="shelfCount"></small>`, `
    <div class="shelf-actions">
      <input id="findBank" type="search" aria-label="搜索题库" placeholder="搜索题库、章节或 ID">
      ${btn("import", "导入题库", "primary", "plus")}
    </div>
    <div id="bankCards" aria-live="polite">正在读取进度…</div>`);
  const input = $("#findBank"), result = $("#bankCards");
  if (!matchMedia("(pointer: coarse)").matches) input.focus({ preventScroll: true });
  await pending;
  const cards = await request("/shelf");
  if (!result.isConnected) return;
  const byTitle = new Intl.Collator("zh-CN", { numeric: true });
  cards.sort((a, b) => byTitle.compare(a.title, b.title) || a.id.localeCompare(b.id));
  modal.dataset.shelfSize = Math.min(cards.length, 3);
  function filter() {
    const words = input.value.trim().toLowerCase().split(/\s+/);
    const matches = cards.filter((card) => {
      const text = [card.id, card.title, ...card.sections].join(" ").toLowerCase();
      return words.every((word) => text.includes(word));
    });
    $("#shelfCount").textContent = matches.length === cards.length
      ? `共 ${cards.length} 本` : `${matches.length} / ${cards.length} 本`;
    result.innerHTML = matches.map(shelfCard).join("") ||
      "<p>没有匹配的题库，请换个关键词。</p>";
  }
  input.oninput = filter;
  filter();
}
