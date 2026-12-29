# 知晴 · Go Quiz

用 Go、WebView 和 SQLite 做的离线刷题工具。选一本题库，按章节、原卷和难度练习，也可以把有分发权的题库分别打包为 B 站 Toy、抖音小站和小红书小工具。

![知晴首页](docs/home.png)

## 夸克网盘题库

下表链接自带提取码。在知晴 v1.0.1 或更高版本中，可以选择两种导入方式。

- **链接导入**　支持夸克、GitHub 和 Gitee。使用夸克时，选择题库或直接粘贴分享链接，登录知晴本机账号和夸克后点「转存下载并导入」。
- **本地文件**　已经下载的题库统一在这里选择，包括夸克下载的 ZIP、JSON 或 ESQ。无需会员或登录，ZIP 无需解压。

两种方式使用同一份题库文件。题库 ID、内容和媒体相同，换入口或改文件名再次导入也只保留一本，练习进度和历史试卷不变。同 ID 的内容有更新时，知晴会先请你确认。

| 题库 | 去重题数 | 分享链接 | 提取码 |
| --- | ---: | --- | --- |
| 行测真题 | 3,370 | [夸克下载](https://pan.quark.cn/s/62efd9b61945?pwd=0nnL) | `0nnL` | <!-- bank:errrc-xingce -->
| 黄冈全优卷初中版 | 2,092 | [夸克下载](https://pan.quark.cn/s/2eaceb4cf5fd?pwd=UdAM) | `UdAM` | <!-- bank:course-huanggang -->
| 初中语数英精选 | 1,947 | [夸克下载](https://pan.quark.cn/s/566d2bc10e0c?pwd=i48H) | `i48H` | <!-- bank:junior-picks -->
| 哈工大计算机复试资料题库 | 1,161 | [夸克下载](https://pan.quark.cn/s/546264aacf6d?pwd=o9Kt) | `o9Kt` | <!-- bank:hit-cs-retest -->

### 考研分科更新

[英语一在线练习](https://guohuiyuan.github.io/go-quiz-banks/practice/kaoyan-en1/) · [英语二在线练习](https://guohuiyuan.github.io/go-quiz-banks/practice/kaoyan-en2/) · [题库书架](https://guohuiyuan.github.io/go-quiz-banks/)

英语一、英语二各 18 套，覆盖 2010–2027 年，含完形填空、阅读理解、Part B 新题型、翻译和大小作文。2027 年为回忆版。2009 年及以前请选英语统考。

共 26 个分科题库，收录 46,252 道题，含历年卷选录和专题练习。2027 年为回忆版，部分年份有缺题，争议题按题内说明核对。英语统考 2002 至 2004 年提供模拟听力练习。题目和解析保留来源及原有许可，仅供个人复习。

复制对应的夸克链接，在知晴「导入题库 → 链接导入」中粘贴并确认。也可以下载单科 ZIP 或 JSON，从「本地文件」导入。更新时使用同一科目的链接，按提示确认替换。英语一、二已更新为含翻译和写作的分科版，旧版练习进度不会自动迁移。

| 科目与年份 | 收录题数 | 导入链接 | 提取码 |
| --- | ---: | --- | --- |
| 英语一（2010—2027） | 936 | [夸克下载](https://pan.quark.cn/s/01173542c512?pwd=p1fu) | `p1fu` | <!-- bank:kaoyan-en1 -->
| 英语二（2010—2027） | 864 | [夸克下载](https://pan.quark.cn/s/48a7d18050d6?pwd=DZt2) | `DZt2` | <!-- bank:kaoyan-en2 -->
| 英语统考（1980—2009） | 2,051 | [夸克下载](https://pan.quark.cn/s/86090ab6113b?pwd=bt5i) | `bt5i` | <!-- bank:kaoyan-en -->
| 数学一（1987—2027） | 1,124 | [夸克下载](https://pan.quark.cn/s/330c41404747?pwd=KYpM) | `KYpM` | <!-- bank:kaoyan-m1 -->
| 数学二（1987—2027） | 893 | [夸克下载](https://pan.quark.cn/s/78580d8ce182?pwd=xnlo) | `xnlo` | <!-- bank:kaoyan-m2 -->
| 数学三（1987—2027） | 1,113 | [夸克下载](https://pan.quark.cn/s/c5d6d3950512?pwd=EnaK) | `EnaK` | <!-- bank:kaoyan-m3 -->
| 思想政治理论（2003—2027） | 946 | [夸克下载](https://pan.quark.cn/s/43831e659729?pwd=r7yZ) | `r7yZ` | <!-- bank:kaoyan-pol -->
| 政治（文科）（1994—2002） | 282 | [夸克下载](https://pan.quark.cn/s/c3193218a8b6?pwd=hgML) | `hgML` | <!-- bank:kaoyan-polw -->
| 政治（理科）（1994—2002） | 286 | [夸克下载](https://pan.quark.cn/s/a1cb153a495c?pwd=qF0p) | `qF0p` | <!-- bank:kaoyan-pols -->
| 计算机408（2009—2027） | 893 | [夸克下载](https://pan.quark.cn/s/f9cdff2bb6ef?pwd=v1fQ) | `v1fQ` | <!-- bank:kaoyan-cs -->
| 199管理类综合能力（2009—2027） | 1,083 | [夸克下载](https://pan.quark.cn/s/8d5e30498e24?pwd=xEgj) | `xEgj` | <!-- bank:kaoyan-199 -->
| 396经济类综合能力（2011—2027） | 816 | [夸克下载](https://pan.quark.cn/s/93feffbda4a0?pwd=vRxu) | `vRxu` | <!-- bank:kaoyan-396 -->
| 306西医综合（1988—2026） | 12,326 | [夸克下载](https://pan.quark.cn/s/542e50f8239f?pwd=2fyd) | `2fyd` | <!-- bank:kaoyan-306 -->
| 307中医综合（1991—2026） | 9,106 | [夸克下载](https://pan.quark.cn/s/9215519b83bd?pwd=yTGp) | `yTGp` | <!-- bank:kaoyan-307 -->
| 312心理学（2007—2026） | 5,737 | [夸克下载](https://pan.quark.cn/s/ae309eecbe59?pwd=AtMV) | `AtMV` | <!-- bank:kaoyan-psy -->
| 398法硕基础（非法学）（2014—2026） | 1,190 | [夸克下载](https://pan.quark.cn/s/89374fdfa88c?pwd=UGA2) | `UGA2` | <!-- bank:kaoyan-398 -->
| 498法硕综合（非法学）（2014—2026） | 1,098 | [夸克下载](https://pan.quark.cn/s/51165f8c7ba3?pwd=7yRk) | `7yRk` | <!-- bank:kaoyan-498 -->
| 311教育学（2007—2026） | 1,122 | [夸克下载](https://pan.quark.cn/s/3a2d489fe2bd?pwd=GkfA) | `GkfA` | <!-- bank:kaoyan-311 -->
| 333教育综合（2024—2026） | 108 | [夸克下载](https://pan.quark.cn/s/cca0343c189d?pwd=B67A) | `B67A` | <!-- bank:kaoyan-333 -->
| 313历史学（2007—2026） | 622 | [夸克下载](https://pan.quark.cn/s/9502fad004e4?pwd=aSiM) | `aSiM` | <!-- bank:kaoyan-313 -->
| 314数学（农）（2008—2026） | 429 | [夸克下载](https://pan.quark.cn/s/348aa9b6da48?pwd=syfq) | `syfq` | <!-- bank:kaoyan-314 -->
| 315化学（农）（2008—2026） | 1,163 | [夸克下载](https://pan.quark.cn/s/9f3fcdb9c183?pwd=5KvZ) | `5KvZ` | <!-- bank:kaoyan-315 -->
| 414植物生理学与生物化学（2025—2026） | 64 | [夸克下载](https://pan.quark.cn/s/daa953fdac22?pwd=uAnK) | `uAnK` | <!-- bank:kaoyan-414 -->
| 397法硕基础（法学）（2014—2026） | 494 | [夸克下载](https://pan.quark.cn/s/978423f581a5?pwd=D46z) | `D46z` | <!-- bank:kaoyan-397 -->
| 497法硕综合（法学）（2014—2026） | 494 | [夸克下载](https://pan.quark.cn/s/2dbd594f8056?pwd=nvob) | `nvob` | <!-- bank:kaoyan-497 -->
| 203日语（2005—2026） | 1,012 | [夸克下载](https://pan.quark.cn/s/fe6297ed6044?pwd=zopQ) | `zopQ` | <!-- bank:kaoyan-203 -->
<!-- quark-banks:end -->

支持单个 ZIP、JSON 或 ESQ 文件，最大 64 MiB。转存目录为夸克网盘 `/知晴题库/分享ID`，本人分享直接下载。夸克登录加密保存在本机，重启后登录知晴即可继续使用。若夸克授权失效，需要重新登录夸克。「设置 → 本机账号」可以查看 Cookie、修改密码或清除夸克登录。清除登录不会删除网盘文件。下载和使用请遵守各题库原始许可。

### 本机账号与 Cookie

普通刷题、文件导入和公开仓库导入无需登录。访问夸克需要先登录本机账号。桌面、移动端和本机 `-serve` 的账号按数据库保存，`-public-host` 模式不开放账号和夸克接口。每个数据库只需创建一次账号，请妥善保管用户名和密码。

- **退出本机账号** 会锁定夸克功能，保留加密凭据。重新登录、修改密码或重启服务会让之前的网页会话失效。
- **查看 Cookie** 需要再次验证本机密码。明文显示 20 秒，切换窗口、切换标签页或关闭弹窗时提前隐藏。请勿将 Cookie 发给他人。
- **清除夸克登录** 会移除本机保存的夸克凭据，题库和学习记录不受影响。

知晴使用 Argon2id 从密码和随机盐派生密钥，使用 AES-256-GCM 加密夸克 Cookie。数据库不保存明文密码或解密密钥，题库导出和局域网同步均不包含账号记录。

## 按资料出处找题

在书架可输入原始资料名找题库。题库、错题和收藏页默认不限出处。点选多个出处标签可合并查看题目，点 × 可逐个移除。也可以点右侧「共 N 份」搜索并连续勾选资料，或把文件名、题号和知识点用空格分隔搜索。筛选会作用到列表练习、组卷与 PDF 选题。题库 JSON 的题目字段 `ocrSource` 对应 Excel 模板 X 列「资料出处」，旧版模板仍能导入。已经导入的旧题库需要更新到带出处的版本。

## Excel 建库与听力练习

选择「导入 → Excel 建库」即可下载[空白 Excel 模板](quiz-template.xlsx)。在「题目」页第 4 行开始填写，保留表头。只导入这一页，每行一道题，最多 10,000 行。选择题填连续选项和答案字母，判断题可填对或错。填空用分号分空，同一空的等价答案用竖线分隔。导入前可按行号检查错误，分页预览、填写来源与许可，确认后创建新题库。Excel 导入不调用模型。

- 只需选一个 Excel 文件。题干、选项 A 至 H、解析或材料可直接插入 PNG、JPG，浮动图片按左上角所在单元格归类。单张最多 1600 万像素。工作簿及解压后内容各限 64 MiB。
- 在 Windows 把一段或多段 MP3、WAV、OGG、M4A 录音拖到知晴程序图标，在第一段录音旁生成含录音的 Excel 模板（录音合计最多 32 MiB）。按行填写题目，O 列文件名已填好。多题共用可复制文件名，多段用竖线分隔。保留隐藏的「知晴录音」页。也可用 Excel「插入 → 对象 → 由文件创建」嵌入录音包，取消链接，O 列填原文件名。只写文件名或路径无法带入录音。
- 命令行可用 `go-quiz -import 我的试卷.xlsx`。运行 `go-quiz 校园.mp3` 可生成内置录音的模板。原生媒体 ZIP 包含 `bank.json`、`LICENSE` 和 `audio/` 下的录音，题目用 `"audio":["audio/example.mp3"]` 引用。听力包支持导出原生 ZIP 和独立网页，抖音与小红书轻量端暂不支持。纸质 PDF 标出音轨名，详细解析可附原文。
- 进入「专项练习」可以按卷、题型、整篇或随机一篇练习。共用音轨时切题不断播，支持选段、倍速、循环、前后跳转及暂存续练。暂停计时不影响播放。未答完会定位到首道缺题。整篇交卷后可按分项查看得分、原文和解析。
- 本地和链接导入支持[英语练习机](https://github.com/wssfk12138/android-english-multiple-choice-practice-machine)的 ESQ 1.0/1.1 有答案客观题。保留来源和许可，不附带第三方英语题库。未提供难度时估为 1600。未验证或不匹配的标签不参与导入。每题最多 26 个选项。
- 选中单词后点「摘录生词」，可补充音标、释义和语境，按 1、2、4、7、15、30 天间隔复习。错题回顾按试卷和篇目筛选，保留每题最近 12 次选择。
- 本机版的「生词本 → 翻译设置」支持配置允许浏览器跨域请求的 HTTPS 或本机接口。主动点击翻译才发送单词和例句，密钥仅保留在当前页面会话中。

### 设置

点击顶部粉色「设置」，可修改个人资料、切换浅色、深色或跟随系统，开关首页樱花动效。进入「练习设置」可调整当前题库的字号、答题偏好与考试倒计时。答题时顶部保留本组练习的快捷设置。

### 局域网同步与诊断

在两台设备上导入同一版本的题库，先校准系统时间。打开「设置 → 局域网同步」，在一端选择本机的局域网地址生成一次性配对码，在另一端粘贴并确认。配对码包含临时密钥，请只交给自己的设备，3 分钟内有效。默认不监听局域网，关闭配对窗口即停止等待。只交换这本题库的记录版本与有变化的逐题进度、错题、笔记、收藏、生词及普通练习断点。同条记录以较晚更新时间为准。同步中断可重新配对。历史试卷、双人 PK、限时考试、题库文件和模型设置不参与同步。

桌面版和 Android ARM64 在启动时及每 6 小时检查一次 GitHub 正式版，发现新版会在「设置」提醒。可在「设置 → 更新与诊断」关闭自动检查或手动检查。点击「下载并安装」后，程序按系统选择发行文件，并复核版本、大小和 SHA-256。Windows x64、Linux x64 便携版和 AppImage 在原目录保留一份旧程序，退出并重新打开后使用新版。macOS、Linux 系统包和 Android 交给系统安装器确认。网页服务、iOS 和其他平台请手动更新。诊断只记录本次运行最近 50 条事件的类别、时间和状态码以及汇总数量。

## 快速开始

在 [GitHub Actions](https://github.com/guohuiyuan/go-quiz/actions/workflows/release.yml) 的成功构建中下载对应平台的产物。Windows 需要 WebView2 Runtime。macOS 和 Linux 解压后可用 `chmod +x go-quiz` 赋予执行权限，二进制未签名。移动端用系统 WebView 连接进程内的 Go 服务和 SQLite。正式版 Android ARM64 APK 已签名，可直接安装。标有 unsigned 的 iOS IPA 需自行签名。移动端保存 PDF、下载 ZIP 推荐使用电脑。

点击首页左侧头像，可以设置本机昵称和头像（PNG、JPEG 或 WebP，最大 3 MiB）。头像、昵称和作答记录不会进入导出作品。

[在线题库书架](https://guohuiyuan.github.io/go-quiz-banks/) · [下载应用](https://github.com/guohuiyuan/go-quiz/releases) · [题库仓库](https://github.com/guohuiyuan/go-quiz-banks)。GitHub Release、Docker 和默认源码构建均不带题目。首次使用请导入题库，升级沿用已有数据库。网页版行测和三端作品默认内置行测。题库、图片和进度保存在本机，默认路径是 Go 的 `os.UserConfigDir()/go-quiz/quiz.db`，Windows 对应 `%APPDATA%\go-quiz\quiz.db`。备份时先退出，再复制这个文件。请勿将个人数据库放进仓库。

- 点「导入 → 链接导入」读取公开仓库，或在「本地文件」中选择知晴 JSON、媒体 ZIP、英语 ESQ 或行测 ZIP。确认更新同 ID 且内容有变化的题库后，会替换题目、清除当前组和历史试卷，保留按题号记录的统计、错题、收藏、笔记和手动难度。
- 「专题训练」和「题库目录 → 按章练习」支持按学科、册别或年份筛选长目录。章节名用 ` · ` 分隔时，第一段作为分组。搜索框支持用空格组合多个关键词，例如 `2024 绘画`。
- 点「顺序练习」或「随机练习」，按章节、原卷、题型、难度和练习记录筛选。带有配套知识点编号和类型的题库还可按知识点或概念、步骤、推理、应用、建模五类筛选，也可用知识点编号搜索。单选、判断可在设置中开启点选即提交，多选需要确认。
- 选题窗口默认选取全部匹配题目。「随机练习」默认打乱题序，其余入口默认按原始顺序出题，不继承题库列表的排序。筛选变化时题量自动更新，手填题量后点「全部选取」可恢复自动更新。需要打乱题序时，在「出题顺序」中选择「随机抽题」，也可按难度升序或降序排列。
- 点「知识点与难度组卷 / PDF」可设置考试时长，交卷后显示成绩与逐题解析。暂存后计时继续，超时后在作答页自动交卷。记录保留最近 20 组。
- 题目支持 `tags` 数组。展开「按知识点组卷」，按名称或 cn-math-taxonomy 编号搜索，勾选多个知识点，用「匹配任一」或「全部匹配」组卷。知识点类型会限定可选标签，切换章节、试卷或类型时会清除不在范围内的已选项。旧版单个知识点仍可使用。
- 填空题支持多空、每空多个可接受答案。简答、解答、计算、证明、写作、材料分析、翻译、作图和开放题可输入作答，对照参考答案和解析自评。整组交卷后点「待自评」补评，待评题不计入正确率与刷题量。双人 PK 只抽自动判分题。作图可以在纸上完成。格式和多标签示例见[建库指南](https://github.com/guohuiyuan/go-quiz-banks/blob/main/docs/FORMAT.md)。
- 桌面、Web 和 B 站 Toy 共用组卷与作答界面。小红书支持输入和自评。抖音 Canvas 版的填空与主观题采用纸上作答、查看答案后自评。
- 题库里可搜索题目并校准难度。可按分数升序或降序浏览。答题页点击分数也能修改。修改结果用于后续抽题与导出。

## 从 GitHub 或 Gitee 一键导入

1. 在桌面端或本机网页点「导入」，粘贴仓库首页链接，例如 [https://github.com/guohuiyuan/go-quiz-banks](https://github.com/guohuiyuan/go-quiz-banks)。也可以点「知晴题库仓库」自动填入。
2. 点「一键导入」。知晴会扫描默认分支的各层目录，一次导入所有识别出的题库。完成页会逐一显示题量、去重数和安装结果。回到首页用题库下拉框切换。
3. 内容相同会保留进度。同 ID 有更新时统一确认一次，更新会清除该题库的当前组和历史试卷，保留按题号记录的统计、错题、收藏、笔记与手动难度。同一仓库内有多个不同版本共用 ID 时会跳过冲突项。

![仓库首页链接批量导入结果](docs/import.png)

GitHub 默认直连，可选 GH-Proxy 或自定义 HTTPS 镜像前缀。自定义服务须支持「前缀 + 完整下载 URL」格式。镜像能看到下载地址并提供文件，请只选信任的服务。成功后记住线路，Gitee 始终直连。

仓库应包含知晴 JSON、媒体 ZIP、英语 ESQ 或行测题库 ZIP。也支持 [ERRRC/xingcezhenti 原仓库](https://github.com/ERRRC/xingcezhenti)、单独文件和 Raw 链接。单次下载上限 64 MiB。无需提供密码或令牌。导出的 B 站 Toy 和抖音小站只含所选题库，不提供远程导入。

命令行默认安装全部题库，会直接更新同 ID 内容。若只需要一个，可追加 `-bank-id errrc-xingce`。

```sh
go run . -import https://github.com/guohuiyuan/go-quiz-banks
go run . -import https://github.com/guohuiyuan/go-quiz-banks -mirror https://gh-proxy.com/
```

## 图文题库

导入完整的 `<题库ID>.zip` 即可离线使用配图。阅读材料、题干、选项与解析支持 `[img:images/figure.png]`。纯图片选项可直接点击作答，点「放大」查看原图。导出 PDF 以及 B 站、抖音和小红书的练习包时会带上所选题目的配图。

ZIP 根目录包含 `bank.json`、`LICENSE` 和 `images/`。用 [go-quiz-banks 打包工具](https://github.com/guohuiyuan/go-quiz-banks/blob/main/docs/FORMAT.md#图文题库) 制作。原行测专包仍使用原有目录和许可。

## 刷题与复习

| 模式 | 何时看答案 |
| --- | --- |
| 逐题确认 | 选好或填好后，点「确认答案」查看本题解析 |
| 点选即判 | 单选和判断点选后立即提交，多选、填空和主观题需确认 |
| 只判对错 | 确认后只提示对错，点「查看答案与解析」再展开 |
| 错题解析 | 答错自动展开，答对只提示正确，也可手动查看 |
| 整组交卷 | 交卷后统一看答案。交卷前可修改未提交的作答 |
| 模拟考试 | 限时，到时或手动交卷后查看成绩和解析 |
| 背诵 | 先回忆，再显示或遮住答案 |
| 背题 | 一开始就显示答案和解析 |

- 短选项在空间足够时并排显示。长题和阅读材料随页面一起滚动，勾选、取消、排除和恢复选项时保留阅读位置。电脑或平板横屏时可左右对照材料和题目，平板分屏或手机等窄屏可点「去答题」或「回看材料」跳转，也可点「阅读材料」收起全文。
- 「题库目录」按章节或试卷查看各题型的进度。答题卡能按题型统计、跳转、保存图片或重新答题。可以左右滑动或按方向键翻页。草稿纸可调颜色、粗细、撤销、清空，收起后不留存。
- 「分轮复习」中，一刷只练未做题，二刷汇总曾答错、收藏或写过笔记的题，冲刺练当前错题与累计错至少两次的题。每日练习按本地日期固定抽取最多 10 题。也可以随机练 33 题。
- 「练习设置」可调整主题、题目和解析字号、考试倒计时、选项排除与乱序、答对后保留错题、笔记背诵。乱序时解析会标注字母对应关系。重新刷题需输入确认词，保留错题、收藏、笔记、难度、坚持天数和累计刷题量。
- 「双人 PK」在同一台设备轮流答同一组题，以正确数决胜。「纠错」生成本地反馈文本，用户可自行提交给维护者。

## 刷题量排行榜

每个题库分别计算累计提交过的不同题号数。答错也算一次，同题重练和跨卷重复不重复累计。未答、背题、背诵和双人 PK 不计入。桌面和独立网页展示本机每日榜，每天按题号去重。

在支持排行榜的 B 站 Toy 宿主中，知晴使用 [Toy SDK](https://s1.hdslb.com/bfs/seed/toy/app/sdk/toy-sdk.js) 的 1 号榜展示玩家总榜和个人名次。为每个题库发布独立作品，按分数从高到低排名。玩家可点「提交刷题量」，或主动开启每组完成后自动提交。应用只传累计题数，排名由平台返回。计数基于本地记录，不提供跨设备进度合并或服务端防作弊。离线时可继续做题，联网后可手动提交。

抖音小站为独立 Canvas 轻量版，提供逐题练习、整组交卷后复盘、背诵和难度筛选。桌面版的 PDF、资料管理及 B 站排行榜不随抖音包发布。

## 答题中切换模式

在答题页右上角点当前模式，可在逐题确认、点选即判、只判对错、错题解析、整组交卷、背诵和背题之间切换。按卷、整篇、听力和错题回顾也支持切换。主观题提交后需对照参考答案自评。模拟考试和双人 PK 交卷前锁定模式。

切换保留题序、题号、作答和计时，听力继续播放。已提交的题不重复计分。从整组交卷切回逐题练习后，未确认的答案可以继续改，结束时可返回检查或一并提交。

答题中切换只影响本组。要修改顺序与随机练习的默认模式，打开「设置 → 练习设置」。答对和答错后的自动翻页也可以分别设置。

抖音小站支持逐题、交卷和背诵之间原题切换，小红书支持练习与背诵切换。两个轻量版均可在题目页切换大字阅读。

## 刷题日历

首页统计区用绿色方格显示当前题库最近 14 周的练习记录，每列一周。悬停、点击或用方向键选中日期可查看当天题量。由浅至深依次为 0、1–4、5–9、10–19 和 20 题以上。「查看月历」可按月翻阅每日题数、本月练习天数和总题量。

使用设备本地日期。每个题库单独统计，同一题号在同一天只计一次。历史记录沿用已经保存的每日统计，不按累计题数推算过去的日期。

## 从题库、错题本和收藏组卷

题目列表显示题干摘要、题型、难度、知识点和练习情况。点击题干查看全文、标签编号、原卷与解析。展开搜索框下方的「标签筛选」，即可按题量浏览当前列表里的知识点。标签旁的数字按当前关键词匹配的不同题号统计，勾选其他标签时仍能看到各标签本身的题数。支持按名称、编号或类型查找标签，可多选并切换「匹配任一标签」和「同时匹配全部」。收起后仍可点击已选标签移除，也可直接点击题目上的标签。题目搜索框支持用空格组合关键词，如 `数学 全等 证明` 或 `cnm_008 填空`。搜索覆盖完整题干、题号、试卷、章节、标签名称和编号、知识点类型、题型、难度分及个人笔记。

点击「组卷 / PDF」或「开始练习」会使用当前列表中所有匹配的题目，包括其他分页。在组卷窗口还能进一步选择题型、难度、知识点等条件。选择「全部选取」可使用全部匹配题目。独立 Toy 的入口为「组卷」，支持在线作答。

## 导出 PDF 做题本

桌面端和本机网页端都可以离线排版。首页点「知识点与难度组卷 / PDF」，限定范围和题量后直接导出。要打印整套试卷，选中试卷，保留全部章节及难度即可。修改选题条件前，重复导出和开始作答沿用同一组题及顺序。练习中的「答题卡」和已完成的学习记录也能导出本卷。考试和整组交卷模式需交卷后才能从答题卡导出本卷。

- A4 竖版每页最多 3 题，横版每页 1 题，A4 速刷版每页最多 7 题。长材料、图表和解析按实际长度续页。答题区留白，方便手写、演算和作图，题干中的填空标记保持原样。
- 默认选择「合并 PDF」，前半部分是题目册，后半部分是答案册。两部分各有目录，点击题号可在原题与答案之间跳转。
- 「双册 ZIP」包含题目、答案两份 PDF，按相同题号分别排版。「仅答案 PDF」只生成答案册。
- 三种方式的答案都带原题，包括材料、题干、配图和选项。勾选「附详细解析」可一并导出题库中已有的解析。
- 桌面版自动写入用户目录下的 `Downloads/知晴`，显示完整保存路径。网页端通过浏览器下载。B 站和抖音作品独立运行，不包含本地 PDF 服务。

## 如何按难度分练习

借鉴[灵茶山艾府的科学刷题方法](https://leetcode.cn/discuss/post/3141566/ru-he-ke-xue-shua-ti-by-endlesscheng-q3yd/)，知晴把专题和随机训练放在首页。

1. 先选一个专题，按分数从低到高练习。可以先把上限设为 1700，再逐渐提高。练整卷时选择原始顺序。
2. 隔一段时间回到「分段练习」，按 ≤1700、1701–2000、>2000 筛选题目。也可以输入任意整数区间，例如 1450–1650。两个端点都计入范围，随机练习和考试在判分前隐藏章节和考点。
3. 难度分越高，预计难度越大。800–4000 是本项目约定的题目分值范围。分数用于同一题库内选题，不能直接换算为个人水平、考试成绩或力扣竞赛分。

新 JSON 题库使用 `rating`。首次启动自动迁移旧数据库，保留原题序、练习进度、笔记、错题和收藏。旧版自定义题库的 `level` 1–8 和手动修订值依次对应 1000、1150、1300、1450、1600、1800、2000、2200 分。

## 考公真题

[国考与省考分卷目录及转换工具](https://github.com/guohuiyuan/go-quiz-banks/tree/main/gongkao) 支持把本地资料转成知晴题库。按需从「本地文件」导入单本 ZIP 或 JSON。进入「我的书架 → 公考」，可按行测、申论、职测、综应、公基、教师招聘等科目筛选，搜索地区和年份定位试卷。标有“选录”的卷子有缺题，申论按给定材料对照参考作答自评。资料仅供个人学习研究。另见[考公考编真题来源与分科目录](https://github.com/guohuiyuan/go-quiz-banks/blob/main/gongkao/expansion.md)。

## 行测真题

主分支整包收录行测、哈工大复试和两本初中题库。考研分科请使用上表的夸克链接，或在新版「链接导入」中选择英语一、英语二快捷入口。也可以从 [知晴题库仓库](https://github.com/guohuiyuan/go-quiz-banks/tree/main/xingce) 下载 `errrc-xingce.zip`，点击「导入 → 本地文件」选择完整压缩包。题目、解析、材料、配图和原始许可均在包内。已导入相同上游版本的用户无需重新导入。

也可从 [ERRRC/xingcezhenti](https://github.com/ERRRC/xingcezhenti) 的 Code → Download ZIP 获取原包，在知晴中直接导入 ZIP。导入器解析 Markdown、共享材料、选项、解析和本地图片，并在「来源和条款」中保留上游 LICENSE。适配测试版本为 [3016728](https://github.com/ERRRC/xingcezhenti/tree/3016728e6f8e07e335904b849435f2f116893e48)，72 套卷共 8,418 条，跨卷按 qid 去重后 3,370 题，含 4,595 张图片。8 道无选项的判断题按 A 正确、B 错误处理。

导入时逐个核对每份模块文件声明的题数。题库每个题号只计一次。跨卷重题在原卷目录中按题号引用，保留卷内顺序、材料差异和资料出处。选择指定原卷或出处后，按所选范围抽题。正确率按实际作答次数计算。

发行包与在线版使用[逐题标注版](https://github.com/guohuiyuan/go-quiz-banks/tree/main/xingce)的分值。Codex 结合题干、选项、材料、配图和解析估分，供组卷参考，分值不代表实测正确率。去重后，1700 分及以下 2,336 题，1701–2000 分 629 题，2000 分以上 405 题。同题号跨卷同分。升级时仅对已知旧版官方库自动同步难度，保留个人校准、答题进度与历史。直接导入上游原始 Markdown 时仍使用 [rating.go](rating.go) 估分。

按 [ERRRC 的原许可](https://github.com/ERRRC/xingcezhenti/blob/main/LICENSE)，普通用户可自行练习与导出个人做题本，未经另行授权不得二次分发或商用。真题及配图不适用程序的 AGPL v3。公开转换包的许可不向下载者转授。

### 已获单独授权的发布者

仅在分发许可包含相应用途的情况下，用独立的空数据库转换上游 ZIP。`-licensed` 是命令行打包时的显式确认，不授予任何权利，按平台打包只生成本地素材，不会提交投稿。

```sh
go run . -db dist/conversion.db -import xingcezhenti.zip -licensed -export errrc-xingce
python scripts/pack.py dist/errrc-xingce
```

输出目录中的 `bank.zip` 可在知晴中重新导入。包内的 `bank.json` 记录完整卷序及题目，`img/` 保存原图，`LICENSE` 保留原文。B 站和抖音包内按完整题目内容合并重复数据，启动时还原各卷题序，保留材料或解析不同的版本。图片均从包内加载。第二步需要下文所列的打包依赖，只进行本地转换与检查。

## 从源码运行

使用 Go 1.25.5 或以上。桌面版采用 Windows 的 go-webview2 和 Linux / macOS 的 webview_go。Linux 需要 C++ 编译器、pkg-config、GTK 3 和 WebKitGTK 4.1 开发包。macOS 需要 Xcode 命令行工具。前端随 Go 嵌入，无需 Node、Rust、Tao 或 Wry。

```sh
go run .
go run . -serve -port 8732
go build -tags server -o quiz-server .
```

第二行只在本机 127.0.0.1 启动网页服务。第三行构建无需桌面依赖的版本，运行时加 `-serve`。使用 `-db 文件名` 可指定独立数据库。Windows 窗口版构建见 [工作流](.github/workflows/release.yml)。

## 题库书架

在[在线书架](https://guohuiyuan.github.io/go-quiz-banks/catalog/)按学科筛选，查看难度分布、章节、来源与许可。可在线练习、下载单本或复制仓库地址导入。网页进度保存在当前浏览器。制作新题库可[下载模板](https://guohuiyuan.github.io/go-quiz-banks/starter.zip)。

在知晴首页点「我的书架」进入独立书架页。先选公考、考研、初中、高中或小学，再按已导入的科目筛选。英语一、英语二等分科包各自导入、更新和记录进度，旧合包仍可在「考研 → 综合」中打开。也可以输入题库名、学科、出处、章节或 ID 搜索。每本书展示去重后的题量、难度分布和已练进度，难度包含手动调整。展开卡片可查看章节、来源与许可。点「进入题库」回到该题库的练习首页，也可以在书架右上角导入新题库。首页仍可用下拉框快速切换。

## 自建离线版

只把希望内置的题库放入 `banks/`，纯文字题库用 `<题库ID>.json`，图文题库用 `<题库ID>.zip`。需要行测时先运行 `python scripts/bank.py` 下载校验，已有文件可用 `python scripts/bank.py /path/to/errrc-xingce.zip`。然后选择一种构建方式。

```sh
go build -tags bundled -o quiz-offline .
go build -tags server,bundled -o quiz-web-offline .
```

带 `bundled` 的版本启动时安装缺少的题库。已有同 ID 的自建题库不会被覆盖。默认构建即使本机存在这些文件也不会打包。详见[题库制作规范](https://github.com/guohuiyuan/go-quiz-banks/blob/main/docs/FORMAT.md)。

## 按平台选题库

平台打包默认关闭。打开顶部「设置」，勾选「按平台打包」后立即生效。关闭后仍可从题库页导出普通 JSON 或媒体 ZIP。

点击「选择题库与平台」，分别勾选 B 站 Toy、抖音小站和小红书小工具需要的题库。可下载合集或保存 JSON 清单交给 `-plan`。清单中的每个平台对应题库 ID 数组，留空即跳过。小红书按整卷分册，每册独立保存进度。打包只在本地完成。行测来源与许可随包保留，现有免费发布许可覆盖 B 站 Toy 和抖音小站，小红书须单独确认授权后发布。

开启后，设置中的「导出当前题库作品」提供 B 站网页 ZIP 和抖音 Canvas 源码 ZIP。批量整理投稿素材推荐使用命令行。以下命令在仓库根目录执行。

```sh
python scripts/bank.py
go run . -db dist/export.db -import banks/errrc-xingce.zip -plan platforms.example.json -out dist
go run . -import /path/to/my-bank.json -export my-bank
```

每个 `dist/<id>/` 文件夹中，`bilibili.zip` 根目录为 index.html，可解压直接运行。网页保留练习、考试、错题和收藏，使用 localStorage。`douyin.zip` 是竖屏 Canvas 工程，支持选难度、随机抽取最多 10 题、滑动阅读、判分、解析和再练一组。导出不带个人作答记录或笔记。

**生成各平台投稿素材**。安装 Python 3、Playwright、[抖音小站官方 CLI](https://creator.douyin.com/doubridge/sdk?tab=cli)，根据官方工具提示完成必要授权。

```sh
python -m pip install playwright
python -m playwright install chromium
python scripts/pack.py dist/errrc-xingce
```

使用系统 Edge 可省略下载 Chromium，打包命令加 `--channel msedge`。CLI 不在 PATH 时加 `--cli 完整路径`。每次导出请使用新的空目录。解压合集后，给脚本传入单个题库目录，脚本只处理其中已有的平台。只要 B 站素材可加 `--bili-only`。仅抖音需要官方 CLI，脚本调用 template、check、pack 生成 `game.zip`。小红书每册单独生成 `app.zip`、图标、封面和 `publish.json`。脚本不会上传。可用 [toy-publish](https://github.com/guohuiyuan/toy-publish) 做本地校验。投稿前在平台模拟器和目标设备检查交互与排版，并核对账号、作品名和 slug。修改程序后分发时请同步维护可获得的对应源代码。

## 构建和发布

版本号统一维护在 [version.go](version.go)，运行 `go-quiz -version` 可查看。发布前先更新 `AppVersion`，标签必须与代码中的 `v<版本号>` 一致。[Release](.github/workflows/release.yml) 在推送 `v*` 标签时生成版本包。所有平台成功且归档通过检查后，才会上传 GitHub Release 和 `SHA256SUMS`。手动选择分支运行只生成 Actions 构件，适合试打包。

- `desktop` 提供 Windows x64 ZIP、Linux x64 压缩包、DEB、RPM、AppImage，以及 macOS Intel 和 Apple 芯片版 DMG、PKG、压缩包。Linux 需要 GTK3 和 WebKitGTK 4.1。
- `cli` 包含 Linux、Windows、macOS 的命令行与网页服务。Linux 另有 32 位及 ARM 版本。
- Android ARM64 标签发布自动签名并验证 APK。须配置仓库密钥 `ANDROID_KEYSTORE_BASE64` 和 `ANDROID_KEYSTORE_PASSWORD`，可另设 `ANDROID_KEY_PASSWORD` 和变量 `ANDROID_KEY_ALIAS`。缺少签名配置时标签发布会失败。本地及分支试构建可生成未签名 APK。
- 知晴官方 Android 应用包名为 `com.guohuiyuan.goquiz`，自 v1.0.0 起签名证书 SHA-256 指纹为 `0ba714dbb5de01581f11d1e072938e4507ae0247c933593ffb31fc3d0ac1025e`。用 `apksigner verify --print-certs go-quiz-android-arm64.apk` 可核对证书。后续更新沿用同一签名密钥。
- iOS ARM64 默认生成 unsigned IPA。要追加签名版，配置变量 `IOS_APP_ID` 和密钥 `IOS_CERTIFICATE_P12_BASE64`、`IOS_CERTIFICATE_PASSWORD`、`IOS_PROVISION_PROFILE_BASE64`，使用匹配的显式 App ID。
- 主分支与 PR 检查模块、Go、前端和浏览器测试。`nightly.yml` 构建各平台可执行文件，`ios.yml` 单独检查 IPA。`pull-policy.yml` 沿用上游标题规则，含 `.go` 的 PR 会被关闭。
- Docker 并行构建 linux/amd64 与 linux/arm64。只有配置 `DOCKERHUB_USERNAME` 和 `DOCKERHUB_TOKEN` 才推送 Docker Hub。镜像默认空库，启动后导入题库。服务没有用户认证，只绑定本机端口使用，勿暴露到公网。

```sh
docker build -t go-quiz .
docker run --rm -p 127.0.0.1:8080:8080 -v go-quiz-data:/data go-quiz
```

用浏览器打开 `http://127.0.0.1:8080/`。只有手动运行 `python scripts/bank.py` 时才从固定的 [题库提交](https://github.com/guohuiyuan/go-quiz-banks/commit/fcd423416191cbe0f73328162feb492581a3aa81) 下载并核验 SHA-256。仓库内不保存题库副本。

## 测试

```sh
go test ./...
go vet ./...
golangci-lint run --build-tags=server ./...
golangci-lint run --build-tags=server,bundled ./...
go build -o quiz-test .
python tests/e2e.py ./quiz-test
python tests/practice.py ./quiz-test
```

推送与 PR 通过 golangci-lint v2.12.2 全量检查服务端和 Windows 桌面端，各覆盖默认空库与 `bundled` 模式。Windows 本地可另运行 `golangci-lint run ./...` 和 `golangci-lint run --build-tags=bundled ./...`。

E2E 依赖 Playwright，环境变量 `CHANNEL=msedge` 可指定浏览器。可选设 `XINGCE_ZIP` 为上述版本的本地 ZIP，额外检查真实数据与图片。测试使用临时数据库。排行榜测试通过模拟 SDK 检查提交值、去重和限流提示，不向线上榜单写入数据。

## 致谢和许可

写题人物标志由 ImageGen 根据作者提供的角色参考图生成。修改 [Logo 源图](artwork/logo.png) 后，可安装 Playwright、Chromium 和 `go install github.com/tc-hib/go-winres@v0.3.3`，执行 `python scripts/icons.py` 重建网页、浏览器标签和 Windows 多尺寸图标。Windows 资源包含 PerMonitorV2 高 DPI 声明，已随源码提交，普通构建无需重建。

PDF 内嵌 [Noto Serif SC](https://github.com/google/fonts/tree/main/ofl/notoserifsc) 的 400 字重，采用 [SIL Open Font License 1.1](fonts/OFL.txt)，可在「来源与许可」查看。

界面采用米白、松绿与朱红配色，樱花与浮动导航参考 [astro-koharu](https://github.com/cosZone/astro-koharu)，海边列车横幅使用 ImageGen 生成。交互参考 [Shiroha Quiz](https://github.com/reiqr/shiroha-quiz)，桌面技术参考 [go-music-dl](https://github.com/guohuiyuan/go-music-dl)。程序采用 [GNU AGPL v3](LICENSE)，导入内容遵循各自许可。
