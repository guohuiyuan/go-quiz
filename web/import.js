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
 <label>知晴 JSON 或行测 ZIP<input type="file" id="file" accept=".json,.zip"></label>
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

async function openShelf() {
  popup("我的书架", `<div class="stack">
    <input id="findBank" type="search" aria-label="搜索题库" placeholder="搜索题库、章节或 ID">
    <div id="bankCards" class="stack" aria-live="polite">正在读取进度…</div>
    ${btn("import", "导入题库", "on", "plus")}
  </div>`);
  const input = $("#findBank"), result = $("#bankCards");
  input.focus();
  await pending;
  const cards = await request("/shelf");
  function filter() {
    const words = input.value.trim().toLowerCase().split(/\s+/);
    const matches = cards.filter((card) => {
      const text = [card.id, card.title, ...card.sections].join(" ").toLowerCase();
      return words.every((word) => text.includes(word));
    });
    result.innerHTML = matches.map((card) => {
      const count = card.count === card.unique ? "" : ` · ${card.count} 题次`;
      const pct = Math.round(100 * card.practiced / card.unique);
      return btn("chooseBank:" + card.id, `
        <span class="split"><b>${esc(card.title)}</b><small>${card.id === bank.id ? "当前题库" : "打开 →"}</small></span>
        <small>${esc(card.sections.slice(0, 4).join(" / "))}${card.sections.length > 4 ? " 等" : ""}</small>
        <span class="split"><span>已练 ${card.practiced} / ${card.unique} 题${count}</span><span>${card.low}–${card.high} 分</span></span>
        <span class="bar"><i style="width:${pct}%"></i></span>`,
        "shelf-card" + (card.id === bank.id ? " on" : ""));
    }).join("") || "<p>没有匹配的题库，请换个关键词。</p>";
  }
  input.oninput = filter;
  filter();
}
