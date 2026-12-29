// Loaded by the desktop and local web app only.
const quarkBanks = [
  [
    "https://pan.quark.cn/s/62efd9b61945?pwd=0nnL",
    "行测真题"
  ],
  [
    "https://pan.quark.cn/s/2eaceb4cf5fd?pwd=UdAM",
    "黄冈全优卷初中版"
  ],
  [
    "https://pan.quark.cn/s/566d2bc10e0c?pwd=i48H",
    "初中语数英精选"
  ],
  [
    "https://pan.quark.cn/s/546264aacf6d?pwd=o9Kt",
    "哈工大计算机复试资料题库"
  ],
  [
    "https://pan.quark.cn/s/01173542c512?pwd=p1fu",
    "考研英语一（2010—2027）"
  ],
  [
    "https://pan.quark.cn/s/48a7d18050d6?pwd=DZt2",
    "考研英语二（2010—2027）"
  ],
  [
    "https://pan.quark.cn/s/86090ab6113b?pwd=bt5i",
    "考研英语统考（1980—2009）"
  ],
  [
    "https://pan.quark.cn/s/330c41404747?pwd=KYpM",
    "考研数学一（1987—2027）"
  ],
  [
    "https://pan.quark.cn/s/78580d8ce182?pwd=xnlo",
    "考研数学二（1987—2027）"
  ],
  [
    "https://pan.quark.cn/s/c5d6d3950512?pwd=EnaK",
    "考研数学三（1987—2027）"
  ],
  [
    "https://pan.quark.cn/s/43831e659729?pwd=r7yZ",
    "考研思想政治理论（2003—2027）"
  ],
  [
    "https://pan.quark.cn/s/c3193218a8b6?pwd=hgML",
    "考研政治（文科）（1994—2002）"
  ],
  [
    "https://pan.quark.cn/s/a1cb153a495c?pwd=qF0p",
    "考研政治（理科）（1994—2002）"
  ],
  [
    "https://pan.quark.cn/s/f9cdff2bb6ef?pwd=v1fQ",
    "考研计算机408（2009—2027）"
  ],
  [
    "https://pan.quark.cn/s/8d5e30498e24?pwd=xEgj",
    "考研199管理类综合能力（2009—2027）"
  ],
  [
    "https://pan.quark.cn/s/93feffbda4a0?pwd=vRxu",
    "考研396经济类综合能力（2011—2027）"
  ],
  [
    "https://pan.quark.cn/s/542e50f8239f?pwd=2fyd",
    "考研306西医综合（1988—2026）"
  ],
  [
    "https://pan.quark.cn/s/9215519b83bd?pwd=yTGp",
    "考研307中医综合（1991—2026）"
  ],
  [
    "https://pan.quark.cn/s/ae309eecbe59?pwd=AtMV",
    "考研312心理学（2007—2026）"
  ],
  [
    "https://pan.quark.cn/s/89374fdfa88c?pwd=UGA2",
    "考研398法硕基础（非法学）（2014—2026）"
  ],
  [
    "https://pan.quark.cn/s/51165f8c7ba3?pwd=7yRk",
    "考研498法硕综合（非法学）（2014—2026）"
  ],
  [
    "https://pan.quark.cn/s/3a2d489fe2bd?pwd=GkfA",
    "考研311教育学（2007—2026）"
  ],
  [
    "https://pan.quark.cn/s/cca0343c189d?pwd=B67A",
    "考研333教育综合（2024—2026）"
  ],
  [
    "https://pan.quark.cn/s/9502fad004e4?pwd=aSiM",
    "考研313历史学（2007—2026）"
  ],
  [
    "https://pan.quark.cn/s/348aa9b6da48?pwd=syfq",
    "考研314数学（农）（2008—2026）"
  ],
  [
    "https://pan.quark.cn/s/9f3fcdb9c183?pwd=5KvZ",
    "考研315化学（农）（2008—2026）"
  ],
  [
    "https://pan.quark.cn/s/daa953fdac22?pwd=uAnK",
    "考研414植物生理学与生物化学（2025—2026）"
  ],
  [
    "https://pan.quark.cn/s/978423f581a5?pwd=D46z",
    "考研397法硕基础（法学）（2014—2026）"
  ],
  [
    "https://pan.quark.cn/s/2dbd594f8056?pwd=nvob",
    "考研497法硕综合（法学）（2014—2026）"
  ],
  [
    "https://pan.quark.cn/s/fe6297ed6044?pwd=zopQ",
    "考研203日语（2005—2026）"
  ]
];
function quarkURL(text) {
  const match = text.match(/https:\/\/pan\.quark\.cn\/s\/[\w-]+(?:\?[^\s，。】]*)?/);
  if (!match) return null;
  const url = new URL(match[0]);
  return { url: url.origin + url.pathname,
    code: url.searchParams.get("pwd") || text.match(/(?:提取码|密码)\s*[:：]?\s*([a-z0-9]{4})/i)?.[1] || "" };
}
async function openImport(restore) {
  let auth = localStudy() ? await request("/account/status").catch(() => ({})) : {};
  let connected = !!auth.connected;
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
 <button id="excelTab" aria-pressed="false">Excel 建库</button>
 </div>
 <div id="onlineForm" class="stack">
 <div id="linkFields" class="stack">
 <label>题库链接<input id="bankUrl" type="text" placeholder="粘贴夸克分享、GitHub 或 Gitee 链接" inputmode="url" maxlength="4096" autocomplete="off" spellcheck="false"></label>
 <div class="row wrap shortcuts"><small>快捷填入</small>
 ${localStudy() ? '<button id="quarkTab" class="compact on">夸克网盘</button>' : ""}
 <button id="officialRepo" class="compact on">知晴题库仓库</button>
 <button id="english1" class="compact">考研英语一</button><button id="english2" class="compact">考研英语二</button>
 </div>
 <div class="stack" id="quarkForm" hidden>
 ${select("quarkBank", "夸克题库", [["","使用粘贴的链接"], ...quarkBanks])}
 <label>提取码<input id="quarkCode" maxlength="4" autocomplete="off" placeholder="链接带码时自动填写"></label>
 <div id="driveLocked" class="stack">
 <small>在线转存需要先登录知晴。</small>
 <button id="unlockDrive" class="on">登录本机账号</button></div>
 <div id="quarkLogin" class="stack">
 <small>登录信息将加密保存在本机，直到你清除或夸克授权失效。</small>
 <button id="scanDrive" class="on">扫码登录夸克</button>
 <div id="qrBox" hidden><img width="220" height="220" alt="夸克登录二维码"><small>使用夸克 App 扫码并在手机上确认</small></div>
 <details><summary>使用 Cookie 登录</summary>
 <label>夸克网盘 Cookie<input id="quarkCookie" type="password" autocomplete="off" maxlength="16384" spellcheck="false" placeholder="仅在自己的设备上粘贴"></label>
 <small>请勿向他人提供 Cookie。</small>
 <button id="loginDrive" class="on">登录夸克</button></details>
 </div>
 <div id="quarkAccount" class="split" hidden><b>夸克已登录</b><button id="logoutDrive" class="compact">退出夸克</button></div>
 <small>在线导入会转存到夸克「知晴题库」，本人分享直接下载。</small>
 </div>
 <small id="repoHint">英语一、二各 18 套，含翻译、写作及 Part B。主仓库收录行测、哈工大复试和初中题库，其他分科请选夸克网盘。支持 GitHub、Gitee 和单个 ZIP、JSON、ESQ 链接。</small>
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
 <label>选择题库文件<input type="file" id="file" accept=".json,.zip,.esq,.xlsx"></label>
 <small>支持 ZIP、JSON 和 ESQ，单个文件不超过 64 MiB。夸克下载的题库和其他本地文件一样，直接选择原文件即可，无需登录或解压。</small>
 <small>相同题库会保留进度，内容有变化时会先请你确认。</small>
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
    committing = false,
    useQuark = false;
  const code = $("#quarkCode"), cookie = $("#quarkCookie"), bankPick = $("#quarkBank");
  $("#unlockDrive").onclick = () => {
    const saved = {url:input.value, code:code.value};
    localAccount(() => openImport(saved)).catch(e => message(e.message, true));
  };
  function account() {
    $("#driveLocked").hidden = !!auth.signedIn;
    $("#unlockDrive").textContent = auth.configured === false ? "创建本机账号" : "登录本机账号";
    $("#quarkLogin").hidden = !auth.signedIn || connected;
    $("#quarkAccount").hidden = !auth.signedIn || !connected;
    read.disabled = useQuark && !(auth.signedIn && connected);
    read.hidden = read.disabled;
    if (useQuark) read.textContent = "转存下载并导入";
  }
  async function refreshAccount() {
    auth = await request("/account/status").catch(() => ({}));
    connected = !!auth.connected;
    if (input.isConnected) account();
  }
  let scan = 0;
  function stopScan() {
    scan++;
    if ($("#qrBox")) {
      $("#qrBox").hidden = true;
      $("#qrBox img").removeAttribute("src");
    }
  }
  $("#scanDrive").onclick = async (e) => {
    const button = e.currentTarget;
    stopScan();
    const active = scan;
    const current = () => scan === active && button.isConnected && modal.open;
    button.disabled = true;
    message("正在获取二维码…");
    try {
      const {key,png} = JSON.parse(await request("/quark/qr",""));
      if (!current()) return;
      message();
      $("#qrBox img").src = "data:image/png;base64," + png;
      $("#qrBox").hidden = false;
      button.textContent = "刷新二维码";
      button.disabled = false;
      $("#qrBox").scrollIntoView({block:"nearest"});
      while (current()) {
        await new Promise(resolve => setTimeout(resolve, 2200));
        if (!current()) return;
        const result = JSON.parse(await request("/quark/poll", key));
        if (!current()) return;
        if (result.connected) {
          connected = true;
          cookie.value = "";
          stopScan();
          account();
          message("已登录夸克");
          return;
        }
      }
    } catch (err) {
      if (current()) { message(err.message,true); stopScan(); await refreshAccount(); }
    } finally { button.disabled = false; }
  };
  $("#loginDrive").onclick = async (e) => {
    stopScan();
    const button = e.currentTarget;
    if (!cookie.value.trim()) return message("请先填写 Cookie", true);
    button.disabled = true;
    message("正在登录夸克…");
    try {
      const response = await request("/quark/login", cookie.value);
      connected = JSON.parse(response).connected;
      if (button.isConnected) { account(); message(); }
    } catch (err) {
      if (button.isConnected) { message(err.message, true); await refreshAccount(); }
    } finally {
      cookie.value = "";
      button.disabled = false;
    }
  };
  $("#logoutDrive").onclick = async e => {
    const button = e.currentTarget;
    button.disabled = true;
    try {
      await request("/quark/logout", "");
      connected = false;
      if (button.isConnected) reset(true);
    } catch (err) {
      if (button.isConnected) { message(err.message, true); await refreshAccount(); }
    } finally { button.disabled = false; }
  };
  function selectQuark(value) {
    input.value = value;
    code.value = quarkURL(value)?.code || "";
    bankPick.value = value;
    reset(true);
  }
  bankPick.onchange = () => selectQuark(bankPick.value);
  if ($("#quarkTab")) $("#quarkTab").onclick = () => selectQuark(quarkURL(input.value)?.url ? input.value : quarkBanks[0][0]);
  code.oninput = () => reset(true);
  function message(s = "", error = false) {
    notice.hidden = !s;
    notice.textContent = s;
    notice.classList.toggle("wrong", error);
  }
  function reset(force = false) {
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
    useQuark = localStudy() && (force === true || !!quarkURL(input.value));
    $("#quarkForm").hidden = !useQuark;
    $("#repoHint").hidden = useQuark;
    $("#mirrorSettings").hidden = gitee || useQuark;
    if (!useQuark) { cookie.value = ""; stopScan(); }
    account();
    $("#customRow").hidden = route.value !== "custom";
    $("#proxyNote").hidden = !route.value;
  }
  function tab(useFile) {
    reset();
    stopScan();
    local.setAttribute("aria-pressed", String(useFile));
    online.setAttribute("aria-pressed", String(!useFile));
    $("#onlineForm").hidden = useFile;
    $("#localForm").hidden = !useFile;
    if (useFile) { cookie.value = ""; resetFile(); }
    else input.focus();
  }
  $("#editLink").onclick = () => {
    reset();
    input.focus();
    input.select();
  };
  $("#excelTab").onclick = openExcel;
  local.onclick = () => tab(true);
  const install = modal.querySelector('[data-action="install"]');
  function resetFile() {
    batch = null;
    install.textContent = "确认导入";
    message();
  }
  $("#file").onchange = resetFile;
  online.onclick = () => tab(false);
  input.oninput = () => {
    code.value = quarkURL(input.value)?.code || "";
    bankPick.value = quarkBanks.find(([url]) => url === input.value.trim())?.[0] || "";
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
  for (const n of [1,2]) $("#english"+n).onclick=()=>{
    const folder = n === 1 ? "english-one" : "english-two";
    input.value = repo + "/blob/pages-english/" + folder + "/kaoyan-en" + n + ".zip";
    bankPick.value = "";
    code.value = "";
    reset();
  };
  $("#officialRepo").onclick = () => {
    input.value = repo;
    bankPick.value = "";
    code.value = "";
    reset();
  };
  modal.addEventListener("close", () => { cookie.value = ""; scan++; controller?.abort(); }, { once: true });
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
          `<div class="import-result"><span><strong>${esc(item.title)}</strong><small>${item.unique || item.count} 题</small></span>
      <small class="${item.error ? "wrong" : ""}">${esc(item.error || (confirm ? { new: "待导入", same: "已是最新", replace: "待更新" } : status)[item.status])}</small></div>`,
      )
      .join("")}</div>
     ${confirm ? '<small class="wrong">更新会清除有变化的题库中的当前练习与历史试卷，保留统计、错题、收藏、笔记和难度。其他题库不受影响。</small>' : ""}`;
    read.textContent = confirm ? "确认更新并全部导入" : "完成";
    read.onclick = confirm ? () => commit() : () => modal.close();
    $("#sourceLabel").textContent = useQuark ? "夸克网盘" : $("#mirrorSettings").hidden
      ? "Gitee 直连"
      : route.value === "custom"
        ? prefix.value
        : route.selectedOptions[0].text;
    $("#sourcePath").textContent = quarkURL(input.value)?.url || input.value.trim().split(/[?#]/)[0];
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
    const share = useQuark && quarkURL(input.value);
    if (useQuark && !share) return message("请粘贴有效的夸克分享链接", true);
    const task = new AbortController();
    controller = task;
    read.textContent = "取消加载";
    message("正在下载并检查题库，大型试卷包可能需要一些时间…");
    try {
      const res = await fetch("/remote/preview", {
        method: "POST",
        headers: { "X-Quiz": "1" },
        body: JSON.stringify(share ? {url:share.url, passcode:code.value.trim()} : { url: input.value.trim(), mirror }),
        signal: task.signal,
      });
      if (share && res.status === 401 && controller === task) {
        await refreshAccount();
        if (controller !== task) return;
        connected = false;
        if (input.isConnected) account();
      }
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
    if (committing) return;
    const controls = [...modal.querySelectorAll("button:enabled,input:enabled,select:enabled")];
    const action = file ? install : read;
    committing = true;
    controls.forEach(e => e.disabled = true);
    modal.oncancel = e => e.preventDefault();
    message();
    try {
      await pending;
      if (file && !batch) {
        action.textContent = "正在检查题库…";
        batch = JSON.parse(await request("/import/preview", file));
        const item = batch.choices[0];
        const changed = item.status === "replace";
        if (changed || /\.esq$/i.test(file.name)) {
          const summary = [item.title, item.papers && item.papers+" 卷", item.unique+" 题",
            item.listening && "听力 "+item.listening+" 题"].filter(Boolean).join(" · ");
          action.textContent = changed ? "确认更新题库" : "确认导入";
          message(summary + (changed
            ? "。更新会清除当前练习和历史试卷，保留统计、错题、收藏、笔记和难度。请再次确认导入。"
            : "。请再次确认导入。"), changed);
          return;
        }
      }
      action.textContent = "正在保存…";
      const results = JSON.parse(await request("/import/commit", JSON.stringify({token:batch.token, all:true})));
      if (file && results[0].error) throw Error(results[0].error);
      const opened = results.find(o => o.status === "new") ||
        results.find(o => o.status === "replace") ||
        results.find(o => !o.error && o.id === bank?.id) ||
        results.find(o => !o.error);
      if (file) modal.close();
      if (opened) await load(opened.id);
      if (file) toast(opened.status === "same" ? "题库已是最新，进度已保留" : "导入完成");
      else showResults(results);
    } catch (e) {
      committing = false;
      if (file) resetFile();
      else reset();
      if (modal.open) message(e.message, true);
      else toast(e.message);
    } finally {
      committing = false;
      controls.forEach(e => e.disabled = false);
      modal.oncancel = null;
    }
  }
  function onRead() {
    if (controller) reset();
    else if (batch) commit();
    else getChoices();
  }
  install.onclick = () => {
    const file = $("#file").files[0];
    if (!file) return message("请先选择文件。", true);
    if (/\.xlsx$/i.test(file.name)) return openExcel(file);
    if (file.size > 64 * 1024 * 1024) return message("题库文件超过 64 MiB，请选择较小的题库。", true);
    if (!file.size || /\.(?:downloading|crdownload|part|tmp|qdownload)$/i.test(file.name))
      return message("文件还没下载完成，请等下载结束后重新选择。", true);
    commit(file);
  };
  if (restore) {
    selectQuark(restore.url);
    if (restore.code !== undefined) code.value = restore.code;
    bankPick.focus();
  } else {
    reset();
    input.focus();
  }
}

function packageDialog() {
  const targets = {bilibili:"B 站 Toy",douyin:"抖音小站",xiaohongshu:"小红书小工具"};
  popup("按平台打包", `<div class="stack">
    ${Object.entries(targets).map(([platform,name]) => `<div><strong>${name}</strong>
    ${banks.map(b=>`<label class="platform-bank"><input type="checkbox" data-platform="${platform}" value="${esc(b.id)}" ${b.id===bank.id?"checked":""}><span>${esc(b.title)}</span><small>${b.n} 题</small></label>`).join("")}</div>`).join("")}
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

// The public catalog keeps these descriptions in info.toml alongside the downloads.
// Installed ZIP/JSON files carry their own sources and license, but no catalog metadata.
const shelfCatalog = new Map([
  ["errrc-xingce", ["公考", ["行测"], "2025–2026 年各地行测真题，含国考和省考。保留原卷、材料、配图与解析。"]],
  ["esq-0e3c23eb01a6d00cde898de1", ["考研", ["英语一"], "旧版客观题。2002、2010–2026 年客观题，含完形填空、阅读理解和 Part B。"]],
  ["esq-a6de3009b6fe1283f0825854", ["考研", ["英语二"], "旧版客观题。2010–2025 年客观题，含完形填空、阅读理解和 Part B。"]],
  ["hit-cs-retest", ["考研", ["计算机复试"], "集合论与图论、数据库、代数、逻辑与算法，附解析及争议题校注。"]],
  ["course-huanggang", ["初中", ["数学", "英语", "物理", "生物", "历史", "地理"], "选自掌上100《初中全科目 黄冈全优卷》，收录七、八年级数学、英语、物理、生物、历史、地理。"]],
  ["junior-picks", ["初中", ["语文", "数学", "英语"], "选自《首席中考真题分类卷》，涵盖语文、数学、英语，配有参考答案和解析。"]],
]);
const shelfNumber = n => n.toLocaleString("zh-CN");
const shelfWords = text => text.toLowerCase().replace(/[\s()（）]/g, "");
const schoolSubjects = ["语文", "数学", "英语", "物理", "化学", "生物", "历史", "地理", "道德与法治", "思想政治", "科学", "信息技术"];
const examSubjects = new Map([
  ["kaoyan-en1", "英语一"], ["kaoyan-en2", "英语二"], ["kaoyan-en", "英语统考"],
  ["kaoyan-m1", "数学一"], ["kaoyan-m2", "数学二"], ["kaoyan-m3", "数学三"],
  ["kaoyan-pol", "思想政治理论"], ["kaoyan-polw", "政治（文科）"],
  ["kaoyan-pols", "政治（理科）"], ["kaoyan-cs", "计算机408"],
  ["kaoyan-199", "199管理类综合能力"], ["kaoyan-396", "396经济类综合能力"],
  ["kaoyan-203", "203日语"],
  ["kaoyan-306", "306西医综合"], ["kaoyan-307", "307中医综合"],
  ["kaoyan-psy", "312心理学"], ["kaoyan-398", "398法硕基础（非法学）"],
  ["kaoyan-311", "311教育学"], ["kaoyan-333", "333教育综合"],
  ["kaoyan-313", "313历史学"], ["kaoyan-314", "314数学（农）"],
  ["kaoyan-315", "315化学（农）"], ["kaoyan-414", "414植物生理学与生物化学"],
  ["kaoyan-498", "498法硕综合（非法学）"],
  ["kaoyan-397", "397法硕基础（法学）"], ["kaoyan-497", "497法硕综合（法学）"],
]);
const examSummaries = new Map([
  ["kaoyan-en1", "2010–2027 年，含阅读 Part B、翻译和大小作文。2027 年为回忆版。"],
  ["kaoyan-en2", "2010–2027 年，含阅读 Part B、翻译和大小作文。2027 年为回忆版。"],
  ["kaoyan-203", "2005–2026 年日语原卷，含基础知识、阅读、翻译和写作。"],
  ["kaoyan-306", "西医综合历年题与 CMB 专题练习，按来源区分。"],
  ["kaoyan-307", "历年试题选录与 CMB 专题练习。"],
  ["kaoyan-psy", "312 统考真题选录与 CPsyExam 考研专题练习。"],
  ["kaoyan-398", "刑法学、民法学。历年试题选录、章节训练与模拟卷。"],
  ["kaoyan-498", "法理学、宪法学、中国法制史。历年试题选录与模拟卷。"],
  ...["311", "333", "313", "314", "315", "414", "397", "497"].map(k => ["kaoyan-" + k, "统考真题选录，含回忆版。按年份选卷，主观题可对照答案自评。"]),
]);
const shelfSubjects = new Map([
  ["公考", ["行测", "申论", "国考", "省考", "面试", "公安招警", "选调生", "事业单位", "职测", "综应", "公共基础知识", "三支一扶", "军队文职", "教师招聘", "社区工作者", "金融监管", "证监会", "遴选", "时政专项"]],
  ["考研", [...examSubjects.values(), "计算机复试"]],
  ["初中", schoolSubjects], ["高中", schoolSubjects], ["小学", schoolSubjects],
]);

// Local imports have no info.toml. Combined banks use “科目 · 专题” sections.
function shelfClassification(card, groups) {
  if (card.id.startsWith("kb-")) {
    const title = shelfWords(card.title);
    const subjects = shelfSubjects.get("公考").filter(s => title.includes(s));
    if (subjects.length) {
      const summary = subjects.includes("面试") ? "按地区选题，口述后对照参考作答自评。" :
        subjects.includes("时政专项") ? "按考试年份选题，按当年政策及材料作答。" :
        "按年份、地区和出处选卷。回忆版及选录仅供学习。";
      return ["公考", subjects, summary];
    }
  }
  const civil = /^gk-(xc|sl)-([a-z0-9-]+)$/.exec(card.id);
  if (civil) {
    const exam = civil[1] === "xc" ? "行测" : "申论";
    const area = civil[2].split("-")[0];
    const national = area === "cn" || area === "early";
    const summary = national
      ? (area === "early" && exam === "行测" ? "保留原卷页和解析页，按题号作答。" :
          exam === "申论" ? "按年份和卷型练习，对照给定材料和参考作答自评。" : "按年份和卷型选择试卷，含材料、题图和参考答案。")
      : [...new Set((card.sources || []).map(s => /^省考\/([^/]+)\//.exec(s)?.[1]).filter(Boolean))].join("、");
    const subjects = area === "ga" ? [exam] : [exam, national ? "国考" : "省考"];
    const sources = card.sources || [];
    if (sources.some(s => s.includes("选调"))) subjects.push("选调生");
    if (area === "ga" || sources.some(s => /公安|招警|辅警/.test(s))) subjects.push("公安招警");
    return ["公考", subjects, summary || "按年份和地区选卷，参考答案仅供学习。"];
  }
  if (examSubjects.has(card.id)) return ["考研", [examSubjects.get(card.id)]];
  if (card.id === "kaoyan-zhenti") return ["考研", ["综合"]];
  const title = shelfWords(card.title);
  let category = [...shelfSubjects.keys()].find(name => title.includes(name));
  if (!category) {
    if (/公务员|考编|公基|行测|申论|国考|省考|职测|综应|事业单位|选调生|三支一扶|教师招聘|军队文职|公安招警|社区工作者|公共基础知识|时政专项/.test(title)) category = "公考";
    else if (/研究生|计算机复试|英语[一二]真题|数学[一二三]真题/.test(title)) category = "考研";
    else if (title.includes("中考")) category = "初中";
    else if (title.includes("高考")) category = "高中";
    else if (title.includes("小升初")) category = "小学";
    else return ["其他", []];
  }
  const known = shelfSubjects.get(category);
  const subjects = known.filter(name => title.includes(shelfWords(name)) || groups.includes(name));
  if (!subjects.length && category === "考研" && title.includes("政治")) subjects.push("思想政治理论");
  return [category, subjects.length ? subjects : ["综合"]];
}

function describeBank(card) {
  const subjects = [...new Set(card.sections.map(s => s.split(/\s+·\s+/, 1)[0].trim()))];
  const [category, subcategories, description] = shelfCatalog.get(card.id) || shelfClassification(card, subjects);
  const summary = description || examSummaries.get(card.id) || (examSubjects.has(card.id) ? "按年份和原卷整理，含参考答案与解析。" :
    subjects.length > 2 ? subjects.slice(0, 2).join("、") + "等" : subjects.join(" · "));
  const label = category + (subcategories.length ? " · " + subcategories.join("、") : "");
  // Preserve word boundaries between fields, but allow spaced and unspaced filenames.
  const search = [card.id, card.title, category, summary, card.source,
    ...subcategories.map(s => category + s), category === "公考" ? "公务员考试" : "",
    ...(category === "公考" ? subcategories.slice(1).map(s => s + subcategories[0]) : []),
    category === "公考" && subcategories.some(s => ["事业单位", "职测", "综应", "公共基础知识", "教师招聘"].includes(s)) ? "考编 事业编" : "",
    subcategories.includes("公共基础知识") ? "公基" : "",
    card.id === "hit-cs-retest" ? "大学计算机" : "",
    ...card.sections, ...(card.sources || [])].map(shelfWords).join("\n");
  return { ...card, category, subcategories, label, summary, search };
}

function shelfCard(card) {
  const current = card.id === bank.id;
  const pct = card.unique ? Math.floor(100 * card.practiced / card.unique) : 0;
  const unit = /^(gk|kb)-/.test(card.id) ? "份试卷或选录" : card.id === "errrc-xingce" || (card.category === "考研" && card.id !== "hit-cs-retest") ? "套试卷" : "个来源分组";
  const meta = card.papers ? `${card.papers} ${unit}` : `${card.sections.length} 个章节`;
  const coverTitle = card.title.replace(/（[12][0-9]{3}[^）]*）$/, "");
  const shortTitle = Array.from(coverTitle.replace(/\s/g, "")).slice(0, 8).join("");
  return `<article class="shelf-card" aria-current="${current}" style="--book-color: ${["#ca527d","#3882a9","#8271b1"][card.color]}">
    <div class="shelf-intro" data-action="chooseBank:${esc(card.id)}">
      <div class="shelf-cover" aria-hidden="true"><span>${esc(shortTitle)}</span></div>
      <div>
        <div class="shelf-category">${esc(card.label)}${current ? '<span>当前题库</span>' : ""}</div>
        <h2 class="shelf-name">${esc(card.title)}</h2>
        <strong class="shelf-meta">${shelfNumber(card.unique)} 题 · ${meta}</strong>
        <p class="shelf-subjects">${esc(card.summary)}</p>
      </div>
    </div>
    <div class="shelf-distribution">
      <div class="split"><b>难度分布</b><small>${card.low}–${card.high} 分</small></div>
      <div class="shelf-bands" aria-hidden="true">${card.bins.map(n => `<i style="flex:${n}" ${n ? "" : "hidden"}></i>`).join("")}</div>
      <div class="shelf-keys">${card.bins.map((n, i) => `<span>${ranges[i][2].replace(" ", "")} <b>${shelfNumber(n)}</b></span>`).join("")}</div>
    </div>
    <details><summary>章节、来源与许可</summary></details>
    <div class="shelf-foot">
      <div class="shelf-progress">
        <div>已练 ${shelfNumber(card.practiced)} 题 <b>${pct}%</b></div>
        <span class="bar"><i style="width:${pct}%"></i></span>
      </div>
      <button class="primary" data-action="chooseBank:${esc(card.id)}" aria-label="进入题库 ${esc(card.title)}">进入题库 ${icon("arrow")}</button>
    </div>
  </article>`;
}

async function openShelf() {
  main.innerHTML = `<section class="shelf-page">
    <div class="shelf-banner">
      <h1>我的书架</h1><p id="shelfTotal">正在读取进度…</p>
      <label>${icon("search")}<input id="findBank" type="search" aria-label="搜索题库、学科、出处、章节或 ID" placeholder="搜索题库、学科、出处或章节" autocomplete="off"></label>
    </div>
    <div class="shelf-toolbar">
      <div id="shelfFilters">
        <div id="shelfCategories" role="group" aria-label="题库大类"></div>
        <div id="shelfSubjects" role="group" aria-label="题库小类"></div>
      </div>
      <small id="shelfCount" role="status"></small>
    </div>
    <div id="bankCards"></div>
  </section>`;
  const input = $("#findBank"), result = $("#bankCards"), filters = $("#shelfFilters");
  await pending;
  let cards;
  try {
    cards = (await request("/shelf")).map(describeBank);
  } catch (e) {
    if (result.isConnected) {
      $("#shelfTotal").textContent = "书架加载失败";
      result.innerHTML = btn("shelf", "重试");
      toast(e.message);
    }
    return;
  }
  if (!result.isConnected) return;
  const byTitle = new Intl.Collator("zh-CN", { numeric: true });
  const order = [...shelfCatalog.keys()];
  const rank = card => shelfCatalog.has(card.id) ? order.indexOf(card.id) : order.length;
  cards.sort((a, b) => rank(a) - rank(b) || byTitle.compare(a.title, b.title) || a.id.localeCompare(b.id));
  cards.forEach((card, i) => { card.color = i % 3; });
  $("#shelfTotal").textContent = `${cards.length} 本题库　/　${shelfNumber(cards.reduce((n, c) => n + c.unique, 0))} 道题`;
  const categories = [...shelfSubjects.keys()];
  if (cards.some(c => c.category === "其他")) categories.push("其他");
  const primary = $("#shelfCategories"), secondary = $("#shelfSubjects");
  let category = "", subject = "";
  const buttons = names => ["", ...names].map(c =>
    `<button value="${esc(c)}" aria-pressed="${!c}">${esc(c || "全部")}</button>`).join("");
  primary.innerHTML = buttons(categories);

  function selectCategory(value) {
    category = value;
    subject = "";
    const available = new Set(cards.filter(c => c.category === category).flatMap(c => c.subcategories));
    const names = [...(shelfSubjects.get(category) || []), "综合"].filter(s => available.has(s));
    secondary.innerHTML = names.length ? buttons(names) : "";
    for (const b of primary.children) b.setAttribute("aria-pressed", b.value === category);
  }

  // Expand on demand: a single bank can contain hundreds of chapters.
  function filter() {
    const words = input.value.trim().split(/\s+/).map(shelfWords);
    const matches = cards.filter(c => (!category || c.category === category) &&
      (!subject || c.subcategories.includes(subject)) &&
      words.every(word => c.search.includes(word)));
    for (const b of secondary.children) b.setAttribute("aria-pressed", b.value === subject);
    $("#shelfCount").textContent = `共 ${matches.length} 本`;
    $("#shelfCount").classList.toggle("unfiltered", !category && !input.value.trim());
    result.innerHTML = matches.map(shelfCard).join("") ||
      '<div class="shelf-empty"><p>没有匹配的题库</p><button>清除筛选</button></div>';
    if (!matches.length) {
      result.querySelector("button").onclick = () => {
        input.value = "";
        selectCategory("");
        filter();
        input.focus();
      };
    }
    result.querySelectorAll("details").forEach((details, index) => {
      details.ontoggle = () => {
        if (!details.open || details.childElementCount > 1) return;
        const c = matches[index];
        details.insertAdjacentHTML("beforeend", `<div class="shelf-info" tabindex="0">
          <b>章节 · ${c.sections.length}</b><p>${esc(c.sections.join(" / "))}</p>
          <b>来源</b><p>${esc(c.source)}</p>
          <b>题库许可</b><p>${esc(c.license)}</p>
        </div>`);
      };
    });
  }
  filters.onclick = e => {
    const b = e.target.closest("button");
    if (!b) return;
    if (primary.contains(b)) selectCategory(b.value);
    else subject = b.value;
    filter();
  };
  input.oninput = filter;
  filter();
}

async function openExcel(initial) {
  popup("Excel 建库", `<div class="stack excel-form">
    <div class="note stack">
      <a class="btn" href="/template.xlsx" download="知晴题库模板.xlsx">下载 Excel 模板</a>
      <small>在「题目」页从第 4 行开始填写，每行一道题。可参考「示例」页。</small>
      <details><summary>怎样放入图片和录音？</summary>
        <p>把 PNG 或 JPG 图片插入题干、选项、材料或解析，对齐单元格左上角。</p>
        <p>在 Windows 上，把录音拖到知晴程序图标上，就能在录音旁得到已内置录音的 Excel。多题共用时复制 O 列的文件名。</p>
        <p>也可以在 Excel 中选「插入 → 对象 → 由文件创建」，取消「链接到文件」，在 O 列填录音文件名。</p>
      </details>
    </div>
    <label>选择填写好的 Excel<input id="workbook" type="file" accept=".xlsx"></label>
    <div class="text wrong" id="xlError" role="alert"></div>
    <div id="xlPreview" hidden>
      <div class="stack">
        <strong id="xlSummary"></strong>
        <label>题库名称<input id="xlTitle" maxlength="120"></label>
        <details><summary>来源与使用范围（可选）</summary>
        <label>来源<input id="xlSource" value="本地 Excel" maxlength="200"></label>
        <label>使用范围<input id="xlLicense" value="仅供个人学习，请遵循原资料许可。" maxlength="600"></label></details>
        <div id="xlRows" class="stack"></div>
        <div class="split"><button id="xlPrev" class="compact">上一页</button><small id="xlPage"></small><button id="xlNext" class="compact">下一页</button></div>
        <button id="xlCommit" class="primary">确认创建题库</button>
      </div>
    </div>
    <button id="xlBack" class="flat">其他导入方式</button>
  </div>`);
  const workbook=$("#workbook"), preview=$("#xlPreview"), error=$("#xlError"),install=$("#xlCommit");
  let draft, page=0, selected;
  const display = text => text.replace(/\[img:[^\]]+\]/g, "【图片】");
  const showRows=()=>{
    const qs=draft.bank.questions,start=page*8;
    $("#xlRows").innerHTML=qs.slice(start,start+8).map((q,i)=>`<details>
      <summary>第 ${draft.rows[start+i]} 行 · ${questionType(q)} · ${esc(display(q.stem).slice(0,42))}</summary>
      <div class="note text">${esc([q.paper,q.ocrSource,q.section,q.unit,q.rating+" 难度分",(q.points||1)+" 分",tagsFor(q).map(t=>t.name).join("、")].filter(Boolean).join(" · "))}\n${esc([q.material,q.stem,...(q.options||[]).map((o,j)=>letters[j]+". "+o),"答案　"+q.answer,q.explanation,q.transcript].filter(Boolean).map(display).join("\n"))}</div>
    </details>`).join("");
    $("#xlPage").parentElement.hidden=qs.length<=8;
    $("#xlPage").textContent=`${page+1} / ${Math.ceil(qs.length/8)}`;
    $("#xlPrev").disabled=!page;
    $("#xlNext").disabled=start+8>=qs.length;
  };
  async function read(file){
    draft=null;
    preview.hidden=true;
    error.textContent="正在校验…";
    if(!file || !file.name.toLowerCase().endsWith(".xlsx")){error.textContent="请选择 .xlsx 格式的工作簿";return;}
    workbook.disabled=true;
    try {
      const result=JSON.parse(await request("/excel",file));
      if(!preview.isConnected)return;
      draft=result;
      selected=file;
      error.textContent="";
      const qs=draft.bank.questions;
      $("#xlSummary").textContent=[
        `校验通过 · ${qs.length} 题`,
        draft.audio.length && `听力 ${qs.filter(q=>q.audio?.length).length} 题 · 录音 ${draft.audio.length} 份`,
        draft.images && `图片 ${draft.images} 张`,
      ].filter(Boolean).join(" · ");
      if(banks.some(item=>item.id===draft.bank.id)) $("#xlSummary").textContent+=" · 已导入过，将另建副本";
      $("#xlTitle").value=file.name.slice(0,-5);
      page=0;
      preview.hidden=false;
      showRows();
    } catch(e){error.textContent=e.message;workbook.value="";}
    finally {workbook.disabled=false;}
  }
  workbook.onchange=()=>read(workbook.files[0]);
  const back=$("#xlBack");
  back.onclick=()=>openImport();
  $("#xlPrev").onclick=()=>{page--;showRows();};
  $("#xlNext").onclick=()=>{page++;showRows();};
  install.onclick=async()=>{
    const b=draft.bank;
    b.title=$("#xlTitle").value.trim();
    b.source=$("#xlSource").value.trim();
    b.license=$("#xlLicense").value.trim();
    if(!b.title||!b.source||!b.license)return toast("请填写名称、来源和使用范围");
    if (banks.some(item=>item.id===b.id)) b.id="excel-"+Date.now();
    const form=new FormData();
    form.append("workbook",selected);
    for(const key of ["id","title","source","license"]) form.append(key,b[key]);
    back.disabled=install.disabled=workbook.disabled=true;
    modal.oncancel=e=>e.preventDefault();
    try {
      await pending;
      const id=await request("/excel/install",form);
      modal.close();
      await load(id);
      toast("已创建 "+b.title+" · "+b.questions.length+" 题");
    } catch(e){error.textContent=e.message;error.scrollIntoView({block:"nearest"});}
    finally {modal.oncancel=null;back.disabled=install.disabled=workbook.disabled=false;}
  };
  if(initial instanceof File)await read(initial);
}

// Ordinary practice is public. Only the local Web service exposes account routes.
async function localAccount(resume) {
  const state = await request("/account/status");
  if (!state.signedIn) return credentials(state.configured ? "login" : "setup", resume);
  popup("本机账号", `<div class="stack local-account">
    <div class="account-heading"><span class="account-icon">${icon("settings")}</span>
    <div><strong>${esc(state.user)}</strong><small>已登录知晴 · 仅限本机</small></div></div>
    <div class="split"><strong>夸克网盘</strong><small>${state.connected ? "已保存登录" : "未登录"}</small></div>
    <button class="on" id="accountDrive">${state.connected ? "从夸克导入题库" : "登录夸克"}</button>
    ${state.connected ? `<div class="account-actions"><button id="viewCookie">查看 Cookie</button>
    <button id="clearDrive">清除夸克登录</button></div>` : ""}
    <small>退出本机账号后，夸克登录仍加密保存在此设备。下次登录知晴即可使用。</small>
    <div class="account-actions"><button id="changePassword">修改密码</button>
    <button id="lockAccount" class="primary">退出本机账号</button></div>
    <small role="alert" class="wrong" id="accountError"></small></div>`);
  $("#accountDrive").onclick = () => openImport({url: quarkBanks[0][0]}).catch(e => toast(e.message));
  $("#changePassword").onclick = () => credentials("password");
  if (state.connected) {
    $("#viewCookie").onclick = () => credentials("reveal");
    $("#clearDrive").onclick = () => {
      if (confirm("清除本机保存的夸克登录？下次需要重新扫码或填写 Cookie，网盘文件会保留。"))
        change("/quark/logout");
    };
  }
  $("#lockAccount").onclick = () => change("/account/logout");
  async function change(path) {
    const error = $("#accountError");
    try {
      await request(path, "");
      if (!error.isConnected || !modal.open) return;
      if (path === "/account/logout") {
        modal.close();
        toast("已退出本机账号");
      } else await localAccount();
    } catch (e) { error.textContent = e.message; }
  }
}

function credentials(mode, resume) {
  const setup = mode === "setup", change = mode === "password", reveal = mode === "reveal";
  const titles = {setup:"创建本机账号", login:"登录知晴", password:"修改本机密码", reveal:"查看夸克 Cookie"};
  const message = setup ? "首次使用夸克，请为这台设备创建一个账号。密码用于加密夸克登录，请妥善保管。"
    : reveal ? "请再次输入本机密码。Cookie 可用于登录网盘，请勿分享。"
    : change ? "修改密码会重新加密本机保存的夸克登录。"
    : "输入本机账号和密码，解锁夸克网盘。";
  popup(titles[mode], `<form id="accountForm" method="post" class="stack local-account">
    <small>${message}</small>
    ${setup || mode === "login" ? '<label>用户名<input id="accountUser" autocomplete="username" maxlength="40" required></label>' : ""}
    <label>${change ? "当前密码" : "本机密码"}<input id="accountPass" type="password" required maxlength="256" autocomplete="${setup?"new-password":"current-password"}" ${setup?'placeholder="至少 8 个字符"':""}></label>
    ${change ? '<label>新密码<input id="newPass" type="password" required autocomplete="new-password" maxlength="256" placeholder="至少 8 个字符"></label>' : ""}
    ${setup || change ? '<label>确认密码<input id="repeatPass" type="password" autocomplete="new-password" maxlength="256" required></label>' : ""}
    <small role="alert" id="accountError" class="wrong"></small>
    <button id="accountSubmit" type="submit" class="primary">${setup ? "创建并登录" : change ? "保存新密码" : reveal ? "确认查看" : "登录"}</button>
    <button id="accountBack" type="button" class="flat">返回</button></form>`);
  const form = $("#accountForm"), error = $("#accountError"), button = $("#accountSubmit");
  form.querySelector("input").focus();
  modal.addEventListener("close", () => form.reset(), { once:true });
  $("#accountBack").onclick = () => {
    form.reset();
    if (resume) resume().catch(e => toast(e.message));
    else if (change || reveal) localAccount().catch(e => toast(e.message));
    else appSettings();
  };
  form.onsubmit = async e => {
    e.preventDefault();
    if (button.disabled) return;
    const password = $("#accountPass").value, newPassword = $("#newPass")?.value;
    if ((setup || change) && $("#repeatPass").value !== (change ? newPassword : password)) {
      error.textContent = "两次输入的密码不一致";
      return;
    }
    error.textContent = "";
    button.disabled = true;
    try {
      const result = await request("/account/"+mode, JSON.stringify({user:$("#accountUser")?.value, password, newPassword}));
      form.reset();
      if (!form.isConnected || !modal.open) return;
      if (reveal) {
        if (document.hidden || !document.hasFocus()) { modal.close(); return; }
        showDriveSecret(JSON.parse(result).cookie);
      }
      else if (resume) await resume();
      else await localAccount();
    } catch (e) {
      error.textContent = e.message;
      form.querySelectorAll('input[type="password"]').forEach(field => field.value = "");
      form.querySelector('input[type="password"]').focus();
    } finally { button.disabled = false; }
  };
}

function showDriveSecret(value) {
  popup("夸克 Cookie", `<div class="stack local-account">
    <small>20 秒后或离开窗口时自动隐藏。请勿截图或分享。</small>
    <textarea id="savedCookie" aria-label="夸克 Cookie" rows="5" spellcheck="false" readonly></textarea>
    <button id="hideCookie" class="primary">立即隐藏</button></div>`);
  const area = $("#savedCookie");
  area.value = value;
  const timer = setTimeout(hide, 20000);
  function hide() {
    area.value = "";
    clearTimeout(timer);
    window.removeEventListener("blur", hide);
    window.removeEventListener("pagehide", hide);
    document.removeEventListener("visibilitychange", hide);
    modal.removeEventListener("close", hide);
    if (area.isConnected && modal.open) modal.close();
  }
  window.addEventListener("blur", hide);
  window.addEventListener("pagehide", hide);
  document.addEventListener("visibilitychange", hide);
  modal.addEventListener("close", hide);
  $("#hideCookie").onclick = hide;
}
