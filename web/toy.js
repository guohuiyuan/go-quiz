"use strict";
// One exported bank per Toy. Only an opt-in aggregate goes to board 1.
const toyBoard = { board: 1, period: "all" };
let toyReady = Promise.resolve(null),
  syncing = false;
function initToy() {
  if (!solo) return;
  const platform = /(^|\.)(bilibili|bilibilitoy|biligame|hdslb)\.com$/i;
  let hosted =
    platform.test(location.hostname) || /BiliApp/i.test(navigator.userAgent);
  try {
    hosted ||= platform.test(new URL(document.referrer).hostname);
  } catch {}
  if (!window.toy && (!hosted || location.protocol === "file:")) return;
  toyReady = new Promise((resolve) => {
    if (window.toy) return resolve(window.toy);
    const script = document.createElement("script");
    script.src = "https://s1.hdslb.com/bfs/seed/toy/app/sdk/toy-sdk.js";
    script.onload = () => resolve(window.toy || null);
    script.onerror = () => resolve(null);
    document.head.append(script);
    setTimeout(() => resolve(null), 9000);
  });
  function safeArea(container) {
    for (const side of ["top", "bottom", "left", "right"]) {
      document.documentElement.style.setProperty(
        "--safe-" + side,
        Math.max(0, Number(container?.safeArea?.[side]) || 0) + "px",
      );
    }
  }
  toyReady
    .then(async (sdk) => {
      if (!sdk) return;
      sdk.onContainerChange?.(safeArea);
      if (sdk.getContainerState) safeArea(await sdk.getContainerState());
    })
    .catch(() => {});
}
function rankError(error) {
  return error?.code === 307044
    ? "操作频繁，请稍后再试"
    : "暂时无法访问 B 站榜单，请确认已登录并在支持排行榜的 Toy 内打开。";
}
async function syncCount(manual) {
  if (!solo || syncing || (!manual && !state.settings.autoRank)) return;
  const count = solvedCount();
  if (!count || (!manual && count <= (state.lastSync || 0))) return;
  syncing = true;
  try {
    const sdk = await toyReady;
    if (!sdk?.submitScore) throw Error("SDK unavailable");
    await sdk.submitScore({ board: toyBoard.board, score: count });
    state.lastSync = count;
    save();
    if (manual && modal.open && $("#toyBoard"))
      await showToyRank(sdk, $("#toyBoard"), true);
  } catch (e) {
    if (manual || state.settings.autoRank) toast(rankError(e));
  } finally {
    syncing = false;
  }
}
async function showToyRank(sdk, panel, sent = false) {
  const submit = $("#submitCount");
  if (submit) submit.disabled = true;
  panel.textContent = sent
    ? "刷题量已提交，正在更新榜单…"
    : "正在获取 B 站排行榜…";
  try {
    const [res, mine] = await Promise.all([
      sdk.getRankList({ ...toyBoard, limit: 20 }),
      sdk.getMyRank?.(toyBoard).catch(() => null),
    ]);
    const list = Array.isArray(res) ? res : res?.list;
    if (!Array.isArray(list)) throw Error("Unknown leaderboard response");
    panel.innerHTML =
      `<b>${sent ? "已提交 · " : ""}${mine?.rank > 0 ? "我的排名　" + esc(mine.rank) + " 名 · " + esc(mine.score) + " 题" : "B 站总榜"}</b>` +
      (list
        .slice(0, 20)
        .map(
          (row, i) =>
            `<div class="ranking"><b>${esc(row.rank || i + 1)}</b><span>${esc(row.nickname || row.uname || row.name || row.userName || row.user?.uname || row.user?.nickname || "用户")}</span><b>${esc(row.score)} 题</b></div>`,
        )
        .join("") || "<small>还没有人上榜</small>");
  } catch (e) {
    panel.textContent = (sent ? "已提交。" : "") + rankError(e);
  } finally {
    if (submit) submit.disabled = !solvedCount();
  }
}
async function rankPanel() {
  const days = Object.entries(state.days)
    .sort(([a, x], [b, y]) => y - x || b.localeCompare(a))
    .slice(0, 20);
  popup(
    "刷题量排行榜",
    `<div class="stack"><div><b>${esc(bank.title)}　·　累计 ${solvedCount()} / ${distinct.length} 题</b>
 <p><small>每个题号提交后只计一次。未答、背题、背诵和双人 PK 不计入。</small></p></div>
 <div id="onlineRank" class="stack"></div>
 <h3>我的每日榜</h3><small>本机记录，每天按题号去重</small>
 ${days.map(([day, n], i) => `<div class="ranking"><b>${i + 1}</b><span>${esc(day)}</span><b>${n} 题</b></div>`).join("") || "<small>提交第一题后，这里会记录当天刷题量。</small>"}</div>`,
  );
  const container = $("#onlineRank"),
    sdk = await toyReady;
  if (!container.isConnected) return;
  if (!sdk?.getRankList || !sdk?.submitScore) {
    container.innerHTML =
      "<small>B 站玩家总榜需在支持排行榜的 Toy 中打开。</small>";
    return;
  }
  container.innerHTML = `<div class="split"><h3>B 站玩家榜</h3><button id="submitCount" class="primary compact">提交刷题量</button></div>
 <small>仅提交本题库累计题数，排名由 B 站展示给其他玩家。</small>
 ${checkField("autoRank", "每组结束后自动提交新增题数", state.settings.autoRank)}
 <div class="stack" id="toyBoard" aria-live="polite"></div>`;
  $("#autoRank").onchange = (e) => {
    state.settings.autoRank = e.target.checked;
    save();
  };
  $("#submitCount").onclick = async (e) => {
    const button = e.currentTarget;
    button.disabled = true;
    await syncCount(true);
    button.disabled = false;
  };
  await showToyRank(sdk, $("#toyBoard"));
}
