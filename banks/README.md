这里只放要内置的纯文本 `<题库ID>.json`、图文 `<题库ID>.zip` 和可选的 `errrc-xingce.zip`，不要放其他资料。用 `python scripts/bank.py` 下载并校验[行测真题](https://github.com/guohuiyuan/go-quiz-banks/tree/main/xingce)。题目保留原署名和许可。

`go build -tags bundled .` 构建含题版，`go build .` 和 GitHub Release 均为空库。首次启动后用「导入」更新自建题库。
