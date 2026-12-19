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
 <label>题库链接<input id="bankUrl" type="text" placeholder="粘贴 GitHub 或 Gitee 公开链接" inputmode="url" maxlength="4096" autocomplete="off" spellcheck="false"></label>
 <div class="row wrap shortcuts"><small>快捷填入</small>
 <button id="officialRepo" class="compact on">晴题题库仓库</button>
 <button id="officialPaper" class="compact on">行测真题 ZIP</button>
 </div>
 <small>支持仓库、目录、晴题 JSON 文件和行测 ZIP。下次可离线练习。</small>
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
 <button id="readLink" class="primary">读取题库</button>
 </div>
 <div id="localForm" class="stack" hidden>
 <label>晴题 JSON 或行测 ZIP<input type="file" id="file" accept=".json,.zip"></label>
 <small>支持晴题转换版和 ERRRC/xingcezhenti 原版压缩包，无需解压。同 ID 导入会替换题目，清除当前练习和历史试卷，保留统计、错题、笔记、收藏与难度。</small>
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
    read.textContent = "读取题库";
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
  $("#officialPaper").onclick = () => {
    input.value = repo + "/blob/main/xingce/errrc-xingce.zip";
    reset();
  };
  modal.addEventListener("close", () => controller?.abort(), { once: true });
  function selected() {
    return Number(preview.querySelector("input:checked").value);
  }
  function refresh() {
    const choice = batch.choices[selected()];
    const note = $("#choiceNote");
    note.classList.toggle("wrong", choice.status === "replace");
    note.textContent =
      choice.status === "replace"
        ? "同 ID 题库将更新，当前练习和历史试卷会清除。统计、错题、收藏、笔记和手动难度会保留。"
        : choice.status === "same"
          ? "题目与本地一致，保留全部练习进度。"
          : "确认后将保存到本机。";
    read.textContent = {
      same: "打开题库",
      replace: "确认更新",
      new: "确认导入",
    }[choice.status];
  }
  function showChoices() {
    preview.innerHTML = `<b>找到 ${batch.choices.length} 个题库</b><div class="bank-options">${batch.choices
      .map(
        (item, i) =>
          `<label><input type="radio" name="candidate" value="${i}" ${i === 0 ? "checked" : ""}>
    <span><strong>${esc(item.title)}</strong><span class="counts">${item.count} 题${item.count === item.unique ? "" : ` · 去重 ${item.unique} 题`}</span>
    <small>${esc(item.file || item.id)}</small></span>
    <small>${{ new: "未导入", same: "已安装", replace: "有变化" }[item.status]}</small></label>`,
      )
      .join("")}</div><small id="choiceNote"></small>`;
    $("#sourceLabel").textContent = $("#mirrorSettings").hidden
      ? "Gitee 直连"
      : route.value === "custom"
        ? prefix.value
        : route.selectedOptions[0].text;
    $("#sourcePath").textContent = input.value.trim().split(/[?#]/)[0];
    $("#linkFields").hidden = true;
    $("#linkSummary").hidden = false;
    preview.hidden = false;
    const firstNew = batch.choices.findIndex((item) => item.status === "new");
    if (firstNew >= 0)
      preview.querySelectorAll("input")[firstNew].checked = true;
    preview.onchange = refresh;
    refresh();
    const choice = preview.querySelector("input:checked");
    choice.focus({ preventScroll: true });
    choice.scrollIntoView({ block: "nearest" });
    read.scrollIntoView({ block: "nearest" });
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
      showChoices();
    } catch (e) {
      if (controller === task && e.name !== "AbortError") {
        read.textContent = "重新读取";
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
      const same = !file && batch.choices[selected()].status === "same";
      const id = await (file
        ? request("/import", file)
        : request(
            "/remote/commit",
            JSON.stringify({ token: batch.token, index: selected() }),
          ));
      modal.close();
      await load(id);
      toast(same ? "已打开题库，进度已保留" : "导入完成");
    } catch (e) {
      committing = false;
      if (!file) reset();
      else action.textContent = "确认导入";
      if (modal.open) message(e.message, true);
      else toast(e.message);
    } finally {
      controls.forEach((e) => (e.disabled = false));
      modal.oncancel = null;
    }
  }
  read.onclick = () => {
    if (controller) reset();
    else if (batch) commit();
    else getChoices();
  };
  modal.querySelector('[data-action="install"]').onclick = () => {
    const file = $("#file").files[0];
    if (!file) return message("请先选择文件。", true);
    commit(file);
  };
  reset();
  input.focus();
}
