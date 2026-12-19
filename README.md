# 晴题 · Go Quiz

用 Go、WebView 和 SQLite 做的离线刷题工具。选一本题库，按章节、原卷和难度练习，也可以把有分发权的题库分别打包为 B 站 Toy 和抖音小站。

![晴题首页](docs/home.png)

## 快速开始

在 [GitHub Actions](https://github.com/guohuiyuan/go-quiz/actions/workflows/build.yml) 的成功构建中下载对应平台的产物。Windows 需要 WebView2 Runtime。macOS 和 Linux 解压后可用 `chmod +x go-quiz` 赋予执行权限，二进制未签名。移动设备可用导出的独立网页，或使用两个平台的作品。当前没有 Android / iOS 原生安装包。

打开后可直接练习内置的 [行测轻练、初中数学](https://github.com/guohuiyuan/go-quiz-banks)。题库、图片和进度保存在本机，默认路径是 Go 的 `os.UserConfigDir()/go-quiz/quiz.db`，Windows 对应 `%APPDATA%\go-quiz\quiz.db`。备份时先退出，再复制这个文件。请勿将个人数据库放进仓库。

- 点「导入」选择晴题 JSON。同 ID 导入会替换题目、清除当前组和历史试卷，保留按题号记录的统计、错题、收藏、笔记和手动难度。
- 点「顺序练习」「随机练习」或「背题模式」，可限定章节、卷名、未做题、错题或收藏。单选和多选都需确认答案，最近一次答对后自动移出错题本。
- 点「按难度组卷」选择 1–8 级的上下限、题量和时长。随机无放回抽题，考试交卷后显示成绩与逐题解析。暂存后计时继续，超时后在作答页自动交卷。记录保留最近 20 组。
- 题库里可搜索题目并校准难度。答题页点 Lv. 也能修改。修改结果用于后续抽题与导出。

## 个人行测真题

从 [ERRRC/xingcezhenti](https://github.com/ERRRC/xingcezhenti) 的 Code → Download ZIP 获取原包，在晴题中直接导入 ZIP。导入器解析 Markdown、共享材料、选项、解析和本地图片，并在「来源和条款」中保留上游 LICENSE。适配测试版本为 [3016728](https://github.com/ERRRC/xingcezhenti/tree/3016728e6f8e07e335904b849435f2f116893e48)，72 套卷共 8,418 条，跨卷按 qid 去重后 3,370 题，含 4,595 张图片。8 道无选项的判断题按 A 正确、B 错误处理。

真题没有统一难度。初始估算以 1 为起点，每 130 个解析字符加一级，多选每多一个正确选项加一级，材料题或数量关系加一级，最高 8 级。该值只供初筛，建议根据实际体验修订。

**[上游条款](https://github.com/ERRRC/xingcezhenti/blob/main/LICENSE)仅允许个人非商业学习，未经许可禁止二次分发。** 本项目不包含真题，导入的该库在界面和导出服务中均禁用打包。其他题库请自行核实分发权。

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

交互参考 [Shiroha Quiz](https://github.com/reiqr/shiroha-quiz)，桌面技术参考 [go-music-dl](https://github.com/guohuiyuan/go-music-dl)。插画和界面独立绘制。程序与内置原创题采用 [GNU AGPL v3](LICENSE)，导入内容遵循各自许可。
