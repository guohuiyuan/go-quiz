"""Mixed written and choice papers with multiple taxonomy tags."""

import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import zipfile

from fixture import check_checkbox_layout
from playwright.sync_api import expect, sync_playwright


def check_lists(page, pdf):
    def click(action):
        page.locator(f'[data-action="{action}"]:visible').first.click()

    click("banks")
    expect(page.locator("#results .question-info")).to_have_count(4)
    picker = page.locator("#libraryTags summary")
    axis = page.locator('#listTagChoices input[value="axis"]')
    numeric = page.locator('#listTagChoices input[value="numeric"]')
    picker.click()
    expect(page.locator("#listTagChoices input")).to_have_count(3)
    check_checkbox_layout(page, "#listTagChoices input")
    expect(axis.locator("..")).to_contain_text("3 题")
    page.fill("#listTagQuery", "AXIS")
    expect(page.locator("#listTagChoices input")).to_have_count(1)
    axis.check()
    page.fill("#listTagQuery", "步骤")
    numeric.check()
    expect(page.locator("#results .question-info")).to_have_count(3)
    page.select_option("#listTagMatch", "all")
    expect(page.locator("#results .question-info")).to_have_count(2)
    picker.click()
    expect(page.locator("#listSummary")).to_contain_text("数字计算")
    click("listExam")
    assert page.evaluate("candidates().map(q=>positions.get(q))") == [0, 1]
    click("close")
    click("clearTag:0")
    picker.click()
    page.fill("#listTagQuery", "")
    expect(axis).not_to_be_checked()
    expect(numeric).to_be_checked()
    page.click("#listTagClear")
    expect(page.locator("#results .question-info")).to_have_count(4)
    page.fill("#query", "完整题干末尾")
    expect(axis.locator("..")).to_contain_text("1 题")
    expect(page.locator("#listTagChoices input")).to_have_count(2)
    click("clearSearch")
    picker.click()
    first = page.locator("#results .question-info").first
    for word in ("题号 q0", "专项卷", "未做"):
        expect(first).not_to_contain_text(word)
    for word in ("填空", "数轴", "1200 分"):
        expect(first).to_contain_text(word)
    expect(first.locator(".open-question")).not_to_contain_text("完整题干末尾")
    page.fill("#query", " AXIS   数学  完整题干末尾  1200分 ")
    expect(page.locator("#results .question-info")).to_have_count(1)
    click("detail:0")
    expect(page.locator("dialog")).to_contain_text("完整题干末尾")
    for word in ("数学", "题号 q0", "步骤", "专项卷", "numeric"):
        expect(page.locator("dialog")).to_contain_text(word)
    click("close")
    click("clearSearch")
    click("filterTag:0-1")
    expect(page.locator("#results .question-info")).to_have_count(3)
    page.fill("#query", "数字计算")
    page.select_option("#sort", "desc")
    click("listExam")
    expect(page.locator("#count")).to_have_value("2")
    expect(page.locator("#order")).to_have_value("original")
    assert page.evaluate("choose()") == [0, 1]
    page.select_option("#order", "desc")
    assert page.evaluate("choose()") == [1, 0]
    click("close")
    page.fill("#query", "不存在的标签")
    expect(page.locator('[data-action="listExam"]')).to_be_disabled()
    click("clearSearch")
    # Keep this setup isolated from the subsequent practice and history checks.
    page.evaluate("""() => {
      state.data.q0 = {fav:true, wrong:true, n:1, misses:1};
      state.data.q1 = {wrong:true};
      state.data.q2 = {fav:true};
    }""")
    for view, expected in [("wrong", [0, 1]), ("fav", [0, 2])]:
        click(view)
        picker.click()
        expect(page.locator("#listTagChoices input")).to_have_count(2)
        expect(axis.locator("..")).to_contain_text("2 题")
        expect(numeric.locator("..")).to_contain_text("2 题" if view=="wrong" else "1 题")
        numeric.check()
        click("listExam")
        assert page.evaluate("candidates().map(q=>positions.get(q))") == ([0,1] if view=="wrong" else [0])
        click("close")
        page.click("#listTagClear")
        picker.click()
        expect(page.locator("#results .question-info")).to_have_count(2)
        expect(page.locator("#results")).to_contain_text("错 1 次")
        click("listExam")
        expect(page.locator("#scope")).to_have_value(view)
        assert page.evaluate("candidates().map(q=>positions.get(q))") == expected
        click("close")
        page.fill("#query", "数轴 填空")
        click("practice")
        assert page.evaluate("choose()") == [0]
        click("close")
        click("listExam")
        assert page.evaluate("choose()") == [0]
        expect(page.locator("#kind option")).to_have_count(2)
        if pdf:
            with page.expect_request("**/pdf/mixed") as sent, page.expect_download() as dl:
                page.click("#pdf")
            assert sent.value.post_data_json["ids"] == [0]
            assert dl.value.path().read_bytes().startswith(b"%PDF")
        page.fill("#min", "1201")
        expect(page.locator('[data-action="start:exam"]')).to_be_disabled()
        click("close")
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
    page.evaluate("state.data = Object.create(null)")
    click("home")


def check(page, pdf):
    check_lists(page, pdf)
    def click(action):
        page.locator(f'[data-action="{action}"]:visible').first.click()

    click("setup:exam")
    page.locator("#tagSummary").click()
    check_checkbox_layout(page, "#tagChoices input")
    page.fill("#tagQuery", "numeric")
    page.check('#tagChoices input[value="numeric"]')
    page.fill("#tagQuery", "数轴")
    page.check('#tagChoices input[value="axis"]')
    expect(page.locator("#count")).to_have_value("3")
    page.select_option("#tagMatch", "all")
    expect(page.locator("#count")).to_have_value("2")
    page.select_option("#topicType", "procedural")
    expect(page.locator("#count")).to_have_value("2")
    page.fill("#min", "1201")
    expect(page.locator("#count")).to_have_value("1")
    page.select_option("#kind", "填空")
    expect(page.locator("#count")).to_have_value("0")
    page.fill("#min", "800")
    page.select_option("#kind", "")
    page.select_option("#order", "original")
    page.locator("#tagSummary").click()
    if pdf:
        page.select_option("#part", "both")
        with page.expect_download(timeout=25000) as download:
            page.click("#pdf")
        with zipfile.ZipFile(download.value.path()) as z:
            assert len(z.namelist()) == 2
            assert all(z.read(f).startswith(b"%PDF") for f in z.namelist())
    click("start:exam")
    page.locator(".written").first.fill(" ３ ")
    page.locator(".written").last.fill("四")
    click("next")
    page.fill("textarea.written", "<b>过程</b>")
    expect(page.locator(".explanation")).to_have_count(0)
    click("submit")
    click("finish")
    expect(page.locator("main")).to_contain_text("待自评 1 题")
    expect(page.locator("main")).to_contain_text("100%")
    click("jump:1")
    expect(page.locator(".written")).to_have_value("<b>过程</b>")
    click("assess:no")
    click("report")
    expect(page.locator("main")).to_contain_text("50%")
    page.evaluate("pending")
    page.reload()
    click("history")
    click("historyItem:0")
    click("jump:1")
    expect(page.locator('[data-action="assess:no"]')).to_have_count(0)
    assert page.evaluate(
        "state.data.q1.n===1 && state.data.q1.wrong && solvedCount()===2"
    )
    click("home")
    click("setup:book")
    page.select_option("#kind", "填空")
    page.select_option("#feedback", "batch")
    click("start:book")
    page.locator(".written").first.fill("3")
    page.locator(".written").last.fill("四")
    click("switchMode")
    click("live:mistakes")
    click("check")
    expect(page.locator("main [role=status]")).to_contain_text("回答正确")
    expect(page.locator(".explanation")).to_have_count(0)
    click("reveal")
    expect(page.locator(".explanation")).to_contain_text("参考答案")
    click("finish")
    click("home")
    click("setup:book")
    page.select_option("#kind", "证明")
    click("start:book")
    page.fill(".written", "证毕")
    click("switchMode")
    click("live:verdict")
    expect(page.locator(".written")).to_have_value("证毕")
    click("check")
    click("assess:yes")
    click("finish")
    expect(page.locator("main")).to_contain_text("100%")
    assert page.evaluate("state.data.q1.n===2 && state.data.q1.ok===1")


with tempfile.TemporaryDirectory() as tmp, sync_playwright() as pw:
    root = Path(tmp)
    axis = dict(id="axis", name="数轴", type="conceptual")
    num = dict(id="numeric", name="数字计算", type="procedural")
    qs = [
        dict(type="fill", answer="3；4", blanks=[["3"], ["4", "四"]], tags=[num, axis]),
        dict(type="proof", answer="证毕", tags=[axis, num]),
        dict(
            answer="A",
            options=["甲", "乙"],
            topic="数轴",
            topicType="conceptual",
            topicId="axis",
        ),
        dict(answer="B", options=["正确", "错误"], tags=["分类"]),
    ]
    for i, question in enumerate(qs):
        question.update(
            id=f"q{i}",
            section="数学",
            stem=f"练习 {i}" + ("这是一道用于检验题干摘要显示长度的题目完整题干末尾" if not i else ""),
            paper="专项卷",
            rating=1200 + i,
            explanation="详细解析",
        )
    src = root / "mixed.json"
    src.write_text(
        json.dumps(
            dict(id="mixed", title="综合", source="test", license="test", questions=qs)
        )
    )
    args = [Path(sys.argv[1]).resolve(), "-db", root / "test.db"]
    plan = root / "plan.json"
    plan.write_text(
        json.dumps({k: ["mixed"] for k in ["bilibili", "douyin", "xiaohongshu"]})
    )
    subprocess.run([*args, "-import", src, "-plan", plan, "-out", root], check=True)
    browser = pw.chromium.launch(channel=os.environ.get("CHANNEL"))
    page = browser.new_page(viewport={"width": 390, "height": 844})
    page.set_default_timeout(6000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    server = subprocess.Popen([*args, "-serve"], stderr=subprocess.PIPE)
    try:
        page.goto(server.stderr.readline().decode().split()[-1])
        check(page, True)
        assert not page.evaluate("matchesAnswer({type:'fill',answer:'x²'},'x2')")
        assert page.evaluate("items().map(questionType)") == [
            "填空",
            "证明",
            "单选",
            "判断",
        ]
    finally:
        server.terminate()
        logs = server.communicate()[1]
        assert not logs, logs
    for target in ["bilibili", "xiaohongshu", "douyin"]:
        with zipfile.ZipFile(root / "mixed" / (target + ".zip")) as z:
            z.extractall(root / target)
        if target != "douyin":
            page.goto((root / target / "index.html").as_uri())
        if target == "bilibili":
            check(page, False)
        elif target == "xiaohongshu":
            page.locator(".written").first.fill("3")
            page.locator(".written").last.fill("4")
            page.get_by_text("确认答案", exact=True).click()
            expect(page.locator("strong").first).to_contain_text("答对了")
            page.get_by_text("下一题", exact=True).click()
            page.fill(".written", "我的证明")
            page.get_by_text("确认答案", exact=True).click()
            page.get_by_text("自评正确", exact=True).click()
            expect(page.locator("#record")).to_contain_text("累计提交 2")
        else:

            def serve(route):
                name = route.request.url.split("/")[-1]
                body = (root / "douyin" / name).read_bytes()
                if name == "main.js":
                    body += b"""\nwindow.paperTest = () => {
                      pool = [packaged.questions[1]]; pos=0; style=0; draw();
                      buttons.at(-1).fn(); draw(); buttons.at(-2).fn(); draw();
                      return answers[0] === true && right === 1;
                    }"""
                mime = {
                    "index.html": "text/html",
                    "main.js": "text/javascript",
                    "spring.png": "image/png",
                }
                route.fulfill(body=body, content_type=mime[name])

            page.route("https://localhost/check/**", serve)
            page.goto("https://localhost/check/index.html")
            page.wait_for_selector("canvas")
            assert page.evaluate("paperTest()")
    assert not errors, errors
    browser.close()
    print("Multi-tag filters, mixed exam, PDF, history and all three exports OK")
