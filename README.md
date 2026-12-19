# 晴题 · Go Quiz

用 Go、WebView 和 SQLite 做的离线刷题工具。选一本题库，按章节、原卷和难度练习，也可以把有分发权的题库分别打包为 B 站 Toy 和抖音小站。

![晴题首页](docs/home.png)

## 快速开始

在 [GitHub Actions](https://github.com/guohuiyuan/go-quiz/actions/workflows/build.yml) 的成功构建中下载对应平台的产物。Windows 需要 WebView2 Runtime。macOS 和 Linux 解压后可用 `chmod +x go-quiz` 赋予执行权限，二进制未签名。移动设备可用导出的独立网页，或使用两个平台的作品。当前没有 Android / iOS 原生安装包。

点击首页左侧头像，可以设置本机昵称和头像（PNG、JPEG 或 WebP，最大 3 MiB）。头像、昵称和作答记录不会进入导出作品。

打开后可直接练习内置的 [行测轻练、初中数学](https://github.com/guohuiyuan/go-quiz-banks)。题库、图片和进度保存在本机，默认路径是 Go 的 `os.UserConfigDir()/go-quiz/quiz.db`，Windows 对应 `%APPDATA%\go-quiz\quiz.db`。备份时先退出，再复制这个文件。请勿将个人数据库放进仓库。

- 点「导入 → 链接导入」读取公开仓库，或在「本地文件」中选择晴题 JSON、行测 ZIP。从本地文件导入同 ID 题库时会替换题目、清除当前组和历史试卷，保留按题号记录的统计、错题、收藏、笔记和手动难度。
- 点「顺序练习」「随机练习」或「背题模式」，可限定章节、卷名、未做题、错题或收藏。单选和多选都需确认答案，最近一次答对后自动移出错题本。
- 点「按难度组卷 / PDF」填写 800–4000 之间的难度分上下限、题量和时长。默认随机无放回抽题，也能按题库顺序或难度升序选题，考试交卷后显示成绩与逐题解析。暂存后计时继续，超时后在作答页自动交卷。记录保留最近 20 组。
- 题库里可搜索题目并校准难度。可按分数升序或降序浏览。答题页点击分数也能修改。修改结果用于后续抽题与导出。

## 从 GitHub 或 Gitee 导入题库

1. 桌面端或本机网页点击「导入 → 链接导入」，粘贴公开 HTTPS 链接。也可以点「晴题题库仓库」或「行测真题 ZIP」自动填入。
2. GitHub 默认直连，可选 GH-Proxy 或自定义 HTTPS 镜像前缀。自定义服务须支持「前缀 + 完整下载 URL」格式。镜像能看到下载地址并提供文件，请只选信任的服务。导入成功后记住线路，Gitee 始终直连。
3. 点击「读取题库」，查看题名、文件路径、题量和安装状态。选中一本，确认后保存到本机。预览保留 5 分钟，关闭窗口不会安装。再次读取同一版本可直接打开并保留进度。同 ID 内容有变化时会提示确认更新，更新会清除当前组和历史试卷，保留按题号记录的统计、错题、收藏、笔记和手动难度。

![选择题库](docs/import.png)

可以直接粘贴这些链接。

- [完整题库仓库](https://github.com/guohuiyuan/go-quiz-banks) 包含行测轻练、初中数学和行测真题。
- [行测目录](https://github.com/guohuiyuan/go-quiz-banks/tree/main/xingce) 仅列出该目录下的题库。
- [初中数学 JSON](https://github.com/guohuiyuan/go-quiz-banks/blob/main/junior-math.json) 和 [行测真题 ZIP](https://github.com/guohuiyuan/go-quiz-banks/blob/main/xingce/errrc-xingce.zip) 是单文件示例。也可以使用 Raw 文件链接。
- [ERRRC/xingcezhenti](https://github.com/ERRRC/xingcezhenti) 可直接按原仓库结构读取。其他题库需要采用晴题 JSON 或支持的压缩包格式。Gitee 支持类似 `https://gitee.com/用户名/仓库名/blob/master/bank.json` 的文件链接。

仓库或目录通常需要下载完整分支 ZIP。单次下载上限 64 MiB，大仓库建议直接粘贴文件链接。无需提供密码或令牌。练习时不需要联网。导出的 B 站 Toy 和抖音小站只含所选题库，不提供远程导入。

也可使用命令行。多个题库用 `-bank-id` 指定，只有一个时可省略。命令行会直接安装选中的题库。

```sh
go run . -import https://github.com/guohuiyuan/go-quiz-banks -bank-id errrc-xingce
go run . -import https://github.com/guohuiyuan/go-quiz-banks/blob/main/junior-math.json -mirror https://gh-proxy.com/
```

## 导出 PDF 做题本

桌面端和本机网页端都可以离线排版。首页点「按难度组卷 / PDF」，限定范围和题量后直接导出。要打印整套试卷，选中试卷，保留全部章节及难度，选择「原始顺序」和「全部选取」。修改选题条件前，重复导出和开始作答沿用同一组题及顺序。练习中的「答题卡」和已完成的学习记录也能导出本卷。正在进行的考试只能从答题卡导出题目。

- A4 竖版每页最多 3 题，横版每页 1 题，A4 速刷版每页最多 7 题。长材料、图表和解析按实际长度续页。
- 可单独导出题目册、答案册，或选择双册 ZIP。双册使用同一份分页表，目录可跳转，答题位置与页码一一对应。需要详细解析时建议选双册并勾选「答案册附详细解析」。
- 桌面版自动写入用户目录下的 `Downloads/晴题`，显示完整保存路径。网页端通过浏览器下载。B 站和抖音作品独立运行，不包含本地 PDF 服务。

## 如何按难度分练习

借鉴[灵茶山艾府的科学刷题方法](https://leetcode.cn/discuss/post/3141566/ru-he-ke-xue-shua-ti-by-endlesscheng-q3yd/)，晴题把专题和随机训练放在首页。

1. 先选一个专题，按分数从低到高练习。可以先把上限设为 1700，再逐渐提高。练整卷时选择原始顺序。
2. 隔一段时间回到「分段练习」，按 ≤1700、1701–2000、>2000 随机抽题。也可以输入任意整数区间，例如 1450–1650。两个端点都计入范围，随机练习和考试在判分前隐藏章节和考点。
3. 难度分越高，预计难度越大。800–4000 是本项目约定的题目分值范围。分数用于同一题库内选题，不能直接换算为个人水平、考试成绩或力扣竞赛分。

新 JSON 题库使用 `rating`。首次启动自动迁移旧数据库，保留原题序、练习进度、笔记、错题和收藏。旧版自定义题库的 `level` 1–8 和手动修订值依次对应 1000、1150、1300、1450、1600、1800、2000、2200 分。

## 行测真题

点「导入 → 行测真题 ZIP → 读取题库」即可预览。也可以从 [晴题题库仓库](https://github.com/guohuiyuan/go-quiz-banks/tree/main/xingce) 下载 `errrc-xingce.zip`，点击「导入 → 本地文件」选择完整压缩包。题目、解析、材料、配图和原始许可均在包内。已导入相同上游版本的用户无需重新导入。

也可从 [ERRRC/xingcezhenti](https://github.com/ERRRC/xingcezhenti) 的 Code → Download ZIP 获取原包，在晴题中直接导入 ZIP。导入器解析 Markdown、共享材料、选项、解析和本地图片，并在「来源和条款」中保留上游 LICENSE。适配测试版本为 [3016728](https://github.com/ERRRC/xingcezhenti/tree/3016728e6f8e07e335904b849435f2f116893e48)，72 套卷共 8,418 条，跨卷按 qid 去重后 3,370 题，含 4,595 张图片。8 道无选项的判断题按 A 正确、B 错误处理。

导入时逐个核对每份模块文件声明的题数。首页和题库可切换「按题号去重」（默认）与「按原卷计数」。切换会改变专题、难度分段、浏览和抽题范围。按原卷计数时，同一道题在不同试卷中分别展示，允许重复抽到，题号相同的记录和难度仍共享。正确率按实际作答次数计算。

真题没有公开作答统计，初始分由题干和解析长度、材料、公式图片、多选等特征粗估，按 10 分取整，见 [rating.go](rating.go)。同一题号在不同试卷里共用首次出现的估分和手动校准分。

按 [ERRRC 的原许可](https://github.com/ERRRC/xingcezhenti/blob/main/LICENSE)，普通用户可自行练习与导出个人做题本，未经另行授权不得二次分发或商用。真题及配图不适用程序的 AGPL v3。公开转换包的许可不向下载者转授。

### 已获单独授权的发布者

仅在分发许可包含相应用途的情况下，用独立的空数据库转换上游 ZIP。`-licensed` 是命令行打包时的显式确认，不授予任何权利，常规网页接口仍不开放真题打包。

```sh
go run . -db dist/conversion.db -import xingcezhenti.zip -licensed -export errrc-xingce
python scripts/pack.py dist/errrc-xingce
```

输出目录中的 `bank.zip` 可在晴题中重新导入。包内的 `bank.json` 记录完整卷序及题目，`img/` 保存原图，`LICENSE` 保留原文。B 站和抖音包内按完整题目内容合并重复数据，启动时还原各卷题序，保留材料或解析不同的版本。图片均从包内加载。第二步需要下文所列的打包依赖，只进行本地转换与检查。

## 从源码运行

使用 Go 1.25.1 或以上。桌面版采用 Windows 的 go-webview2 和 Linux / macOS 的 webview_go。Linux 需要 C++ 编译器、pkg-config、GTK 3 和 WebKitGTK 4.1 开发包。macOS 需要 Xcode 命令行工具。前端随 Go 嵌入，无需 Node、Rust、Tao 或 Wry。

```sh
go run .
go run . -serve -port 8732
go build -tags server -o quiz-server .
```

第二行只在本机 127.0.0.1 启动网页服务。第三行构建无需桌面依赖的版本，运行时加 `-serve`。使用 `-db 文件名` 可指定独立数据库。Windows 窗口版构建见 [工作流](.github/workflows/build.yml)。

## 每个题库独立导出

题库页的「导出作品」提供 B 站网页 ZIP 和抖音 Canvas 源码 ZIP。批量整理投稿素材推荐使用命令行。以下命令在仓库根目录执行。

```sh
go run . -export aptitude
go run . -export junior-math
go run . -import /path/to/my-bank.json -export my-bank
```

每个 `dist/<id>/` 文件夹中，`bilibili.zip` 根目录为 index.html，可解压直接运行。网页保留练习、考试、错题和收藏，使用 localStorage。`douyin.zip` 是竖屏 Canvas 工程，支持选难度、随机抽取最多 10 题、滑动阅读、判分、解析和再练一组。导出不带个人作答记录或笔记。

**生成抖音投稿包和双端封面**。安装 Python 3、Playwright、[抖音小站官方 CLI](https://creator.douyin.com/doubridge/sdk?tab=cli)，根据官方工具提示完成必要授权。

```sh
python -m pip install playwright
python -m playwright install chromium
python scripts/pack.py dist/aptitude
python scripts/pack.py dist/junior-math
```

使用系统 Edge 可省略下载 Chromium，打包命令加 `--channel msedge`。CLI 不在 PATH 时加 `--cli 完整路径`。只要 B 站素材可加 `--bili-only`。脚本调用官方 template、check、pack，生成以 game.js 为入口的 `game.zip`、两张封面、图标与 `publish.json`，不会上传。可用 [toy-publish](https://github.com/guohuiyuan/toy-publish) 做本地校验。投稿前在平台模拟器和目标设备检查交互与排版，并核对账号、作品名和 slug。修改程序后分发时请同步维护可获得的对应源代码。

## 测试

```sh
go test ./...
go vet ./...
go build -o quiz-test .
python tests/e2e.py ./quiz-test
```

E2E 依赖 Playwright，环境变量 `CHANNEL=msedge` 可指定浏览器。可选设 `XINGCE_ZIP` 为上述版本的本地 ZIP，额外检查真实数据与图片。测试使用临时数据库。

## 致谢和许可

写题人物标志由 ImageGen 根据作者提供的角色参考图生成。修改 [Logo 源图](artwork/logo.png) 后，可安装 Playwright、Chromium 和 `go install github.com/tc-hib/go-winres@v0.3.3`，执行 `python scripts/icons.py` 重建网页、浏览器标签和 Windows 多尺寸图标。Windows 资源包含 PerMonitorV2 高 DPI 声明，已随源码提交，普通构建无需重建。

PDF 内嵌 [Noto Serif SC](https://github.com/google/fonts/tree/main/ofl/notoserifsc) 的 400 字重，采用 [SIL Open Font License 1.1](fonts/OFL.txt)，可在「来源与许可」查看。

界面采用米白、松绿与朱红配色，樱花与浮动导航参考 [astro-koharu](https://github.com/cosZone/astro-koharu)，海边列车横幅使用 ImageGen 生成。交互参考 [Shiroha Quiz](https://github.com/reiqr/shiroha-quiz)，桌面技术参考 [go-music-dl](https://github.com/guohuiyuan/go-music-dl)。程序与内置原创题采用 [GNU AGPL v3](LICENSE)，导入内容遵循各自许可。
