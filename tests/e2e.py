"""Run with a fresh SQLite database and Chromium (or set CHANNEL=msedge)."""

import os
from fixture import check_checkbox_layout, seed_test
from pathlib import Path
import subprocess
import sys
import tempfile
import zipfile
from playwright.sync_api import sync_playwright, expect

binary = Path(sys.argv[1]).resolve()
errors = []


def click(action):
    page.locator('[data-action="' + action + '"]').first.click()


def test_quiz():
    expect(page.locator(".hero")).to_contain_text("临时测试")
    assert page.locator(".modes button").first.evaluate(
        "e=>parseFloat(getComputedStyle(e).fontSize) >= 16"
    )
    expect(page.locator('.hero [data-action="setup:book"]')).to_be_visible()
    expect(page.locator('.modes [data-action="setup:random"]')).to_contain_text("随机练习")
    for mode in ("book", "random", "batch", "recite", "study", "exam"):
        click("setup:" + mode)
        expect(page.locator("#order")).to_have_value("random" if mode == "random" else "original")
        expect(page.locator("#count")).to_have_value("12")
        if mode == "random":
            # Fix the shuffle only for this call so a valid identity permutation cannot flake.
            ids = page.evaluate("""() => {
                const random = Math.random;
                try { Math.random = () => 0; return choose(); }
                finally { Math.random = random; }
            }""")
            assert sorted(ids) == list(range(12)) and ids != list(range(12))
        else:
            assert page.evaluate("choose()") == list(range(12))
        page.fill("#min", "1701")
        expect(page.locator("#count")).to_have_value("2")
        page.fill("#min", "800")
        expect(page.locator("#count")).to_have_value("12")
        click("close")
    click("banks")
    click("listExam")
    expect(page.locator("#order")).to_have_value("original")
    expect(page.locator("#count")).to_have_value("12")
    page.fill("#count", "3")
    page.fill("#min", "1701")
    click("useAll")
    page.fill("#min", "800")
    expect(page.locator("#count")).to_have_value("12")
    page.select_option("#order", "random")
    assert sorted(page.evaluate("choose()")) == list(range(12))
    page.select_option("#order", "desc")
    assert page.evaluate("choose()[0]") == 11
    click("close")
    page.select_option("#sort", "asc")
    expect(page.locator("#results .score").first).to_have_text("880 分")
    page.select_option("#sort", "desc")
    expect(page.locator("#results .score").first).to_have_text("2180 分")
    click("home")
    click("section:0")
    expect(page.locator("#order")).to_have_value("original")
    expect(page.locator("#count")).to_have_value("12")
    click("close")
    click("range:0")
    expect(page.locator("#max")).to_have_value("1700")
    expect(page.locator("#matched")).to_contain_text("匹配 10 题")
    expect(page.locator("#order")).to_have_value("original")
    expect(page.locator("#count")).to_have_value("10")
    assert page.evaluate("choose()") == list(range(10))
    page.fill("#min", "1701")
    expect(page.locator('[data-action="start:book"]')).to_be_disabled()
    click("close")
    click("setup:book")
    page.fill("#count", "2")
    click("start:book")
    click("star")
    assert page.locator('[data-action="star"]').evaluate(
        "e=>e.offsetHeight <= 50 && e.scrollWidth <= e.clientWidth"
    )
    click("pick:A")
    click("check")
    expect(page.locator(".note")).to_contain_text("正确答案 C")
    click("next")
    click("home")
    page.reload()
    click("resume")
    expect(page.locator("main")).to_contain_text("2 / 2")
    click("pick:D")
    click("check")
    click("finish")
    expect(page.locator("main")).to_contain_text("50%")
    click("wrong")
    expect(page.locator("#results")).to_contain_text("模拟题 1")
    click("fav")
    expect(page.locator("#results")).to_contain_text("模拟题 1")
    click("home")
    click("setup:exam")
    expect(page.locator("#order")).to_have_value("original")
    expect(page.locator("#count")).to_have_value("12")
    assert page.evaluate("choose()") == list(range(12))
    page.fill("#min", "2001")
    expect(page.locator("#matched")).to_contain_text("匹配 1 题")
    click("start:exam")
    click("pick:C")
    expect(page.locator(".note")).to_have_count(0)
    click("submit")
    click("finish")
    expect(page.locator("main")).to_contain_text("100%")
    click("history")
    click("historyItem:0")
    click("jump:0")
    expect(page.locator(".note")).to_contain_text("回答正确")
    click("home")
    assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")


def test_pdf(url):
    page.locator(".brand-logo").evaluate("e=>e.decode()")
    assert page.locator(".brand-logo").evaluate("e=>e.naturalWidth") == 512
    assert page.locator('link[rel="icon"]').first.get_attribute("href") == "favicon.ico"
    assert page.request.get(url + "favicon.ico").body()[:6] == bytes([0, 0, 1, 0, 9, 0])
    click("about")
    click("fontLicense")
    expect(page.locator("dialog")).to_contain_text("SIL OPEN FONT LICENSE")
    click("close")
    click("setup:random")
    with page.expect_request("**/pdf/fixture") as sent, page.expect_download() as dl:
        page.click("#pdf")
    random_ids = sent.value.post_data_json["ids"]
    assert sorted(random_ids) == list(range(12))
    assert dl.value.path().read_bytes().startswith(b"%PDF-")
    click("start:random")
    assert page.evaluate("state.run.mode") == "random"
    assert page.evaluate("state.run.ids") == random_ids
    click("home")
    click("setup:batch")
    with page.expect_request("**/pdf/fixture") as sent, page.expect_download() as dl:
        page.click("#pdf")
    assert sent.value.post_data_json["ids"] == list(range(12))
    assert dl.value.path().read_bytes().startswith(b"%PDF-")
    click("start:batch")
    assert page.evaluate("state.run.mode === 'batch' && state.run.ids.every((id,i)=>id===i) && state.run.ids.length===12")
    click("home")
    click("setup:exam")
    expect(page.locator("#order")).to_have_value("original")
    expect(page.locator("#count")).to_have_value("12")
    page.fill("#min", "4000")
    expect(page.locator("#count")).to_have_value("0")
    page.fill("#min", "800")
    expect(page.locator("#count")).to_have_value("12")
    page.fill("#count", "5")
    page.fill("#min", "1701")
    expect(page.locator("#count")).to_have_value("2")
    page.fill("#min", "800")
    expect(page.locator("#count")).to_have_value("5")
    expect(page.locator("#part")).to_have_value("combined")
    assert page.locator("#part option").evaluate_all("opts=>opts.map(o=>o.value)") == [
        "combined", "both", "answers"
    ]
    check_checkbox_layout(page, "#explain")
    expect(page.locator("#explain")).to_be_visible()
    with page.expect_request("**/pdf/fixture") as sent, page.expect_download() as dl:
        page.click("#pdf")
    ids = sent.value.post_data_json["ids"]
    assert sent.value.post_data_json["part"] == "combined"
    assert dl.value.suggested_filename.endswith("题目与答案.pdf")
    assert ids == list(range(5)) and dl.value.path().read_bytes().startswith(b"%PDF-")
    page.select_option("#part", "both")
    page.select_option("#layout", "quick")
    page.check("#explain")
    with page.expect_request("**/pdf/fixture") as sent, page.expect_download() as dl:
        page.click("#pdf")
    assert sent.value.post_data_json["ids"] == ids
    with zipfile.ZipFile(dl.value.path()) as z:
        assert len(z.namelist()) == 2 and all(
            z.read(n).startswith(b"%PDF-") for n in z.namelist()
        )
    click("start:exam")
    click("card")
    expect(page.locator('[data-action="currentPDF"]')).to_have_count(0)
    expect(page.locator("dialog")).to_contain_text("交卷后可导出本卷")
    click("close")
    click("submit")
    click("finish")
    click("currentPDF")
    page.select_option("#part", "answers")
    with page.expect_request("**/pdf/fixture") as sent, page.expect_download() as dl:
        page.click("#pdf")
    assert sent.value.post_data_json["ids"] == ids
    assert sent.value.post_data_json["part"] == "answers"
    assert dl.value.suggested_filename.endswith("答案含原题.pdf")
    assert dl.value.path().read_bytes().startswith(b"%PDF-")
    click("close")
    click("home")


def test_import_form():
    click("import")
    expect(page.locator("#onlineTab")).to_have_attribute("aria-pressed", "true")
    page.click("#readLink")
    expect(page.locator("#importNotice")).to_contain_text("请粘贴")
    page.fill("#bankUrl", "https://gitee.com/a/b/tree/master/math")
    expect(page.locator("#mirrorSettings")).to_be_hidden()
    page.click("#officialRepo")
    expect(page.locator("#mirrorSettings")).to_be_visible()
    page.select_option("#mirror", "custom")
    page.fill("#mirrorUrl", "http://localhost:1234/")
    page.click("#readLink")
    expect(page.locator("#importNotice")).to_contain_text("HTTPS")
    page.fill("#bankUrl", "https://gh-proxy.com/https://github.com/a/b")
    expect(page.locator("#bankUrl")).to_have_value("https://github.com/a/b")
    expect(page.locator("#mirror")).to_have_value("https://gh-proxy.com/")
    page.click("#localTab")
    expect(page.locator("#file")).to_be_visible()
    click("close")


def test_server(url):
    page.goto(url)
    test_import_form()
    test_pdf(url)
    click("profile")
    page.fill("#nickname", "LocalProfileOnly")
    page.set_input_files(
        "#portraitFile", Path(__file__).resolve().parents[1] / "web" / "spring.png"
    )
    click("saveProfile")
    expect(page.locator(".bio h2")).to_have_text("LocalProfileOnly")
    page.reload()
    expect(page.locator(".bio h2")).to_have_text("LocalProfileOnly")
    page.locator(".portrait").evaluate("e=>e.decode()")
    assert page.locator(".portrait").evaluate("e=>e.naturalWidth") > 800
    test_quiz()
    click("shelf")
    cards = page.locator(".shelf-card")
    expect(cards).to_have_count(3)
    expect(page.locator("dialog")).not_to_be_visible()
    expect(page.locator("#shelfTotal")).to_contain_text("3 本题库")
    third = cards.filter(has=page.locator('[data-action="chooseBank:third"]'))
    brief = third.locator(".shelf-subjects")
    expect(third.locator(".shelf-keys b")).to_have_text(["4", "0", "0"])
    expect(page.locator('.shelf-card[aria-current="true"] .shelf-keys b')).to_have_text(
        ["10", "1", "1"]
    )
    third.locator("summary").click()
    expect(third.locator(".shelf-info")).to_contain_text("动态规划")
    expect(third.locator(".shelf-info")).to_contain_text("题库许可")
    third.locator("summary").click()
    assert brief.inner_text().count("集合论与图论") == 1
    assert "动态规划" not in brief.inner_text()
    titles = page.locator(".shelf-name").all_text_contents()
    expect(page.locator('.shelf-card[aria-current="true"]')).to_contain_text("临时测试")
    viewport = page.viewport_size
    for width in (1180, 768, 390, 320):
        page.set_viewport_size({"width": width, "height": 800})
        positions = cards.evaluate_all(
            "els => els.map(e => [e.offsetTop, e.offsetLeft, e.scrollWidth <= e.clientWidth])"
        )
        assert all(fits for _, _, fits in positions)
        assert brief.evaluate(
            "el => el.offsetHeight <= 3 * parseFloat(getComputedStyle(el).lineHeight) + 1"
        )
        columns = 3 if width >= 1081 else 2 if width > 680 else 1
        assert len({x for y, x, _ in positions}) == columns
        assert len({y for y, x, _ in positions}) == (3 + columns - 1) // columns
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    page.set_viewport_size(viewport)
    expect(page.locator("#shelfCategories button")).to_have_text(
        ["全部", "公考", "考研", "初中", "高中", "小学", "其他"]
    )
    assert page.evaluate("""() => [
        sectionGroups("行测 · 言语理解", true),
        sectionGroups("数量关系与资料分析 · 现期比重", true),
        sectionGroups("数理能力 · 行程问题", true),
        sectionGroups("数理能力 · 综合", true),
        sectionGroups("常识判断（多选题）", true),
        sectionGroups("科技常识 · 基础", false),
        sectionGroups("知觉速度与准确性", true),
    ]""") == [
        ["言语理解与表达"], ["资料分析"], ["数量关系"], ["数量关系", "资料分析"],
        ["常识判断"], ["科技常识"], ["知觉速度与准确性"],
    ]
    civil = page.evaluate("""() => [
        {id: "gk-xc-cn", title: "国考行测真题"},
        {id: "gk-sl-east1", title: "华东申论真题", sources: ["省考/江苏/2024/申论-A类.md", "省考/上海/2025/申论-B类.md"]},
        {id: "gk-xc-early-1", title: "国考行测真题（原卷图版）"},
        {id: "kb-zc-a", title: "事业单位职测 A类"},
        {id: "kb-zy-e", title: "事业单位综应 E类"},
        {id: "kb-gj", title: "公共基础知识"},
        {id: "kb-js", title: "教师招聘"},
        {id: "gk-sl-ga", title: "公安招警申论"},
        {id: "gk-xc-hb", title: "湖北行测", sources: ["省考/湖北/2025/行测-选调生.md"]},
    ].map(c => describeBank({sections: [], source: "资料", ...c}))""")
    assert civil[0]["subcategories"] == ["行测", "国考"]
    assert civil[1]["category"] == "公考" and "省考" in civil[1]["subcategories"]
    assert civil[1]["summary"] == "江苏、上海" and "省考申论" in civil[1]["search"]
    assert "原卷页" in civil[2]["summary"]
    assert civil[3]["subcategories"] == ["事业单位", "职测"]
    assert civil[4]["subcategories"] == ["事业单位", "综应"]
    assert "考编" in civil[5]["search"] and "公基" in civil[5]["search"]
    assert civil[6]["category"] == "公考" and civil[6]["subcategories"] == ["教师招聘"]
    assert page.evaluate("""() => {
        const scan = {stem: "[img:images/exam.png]", options: ["A", "B", "C", "D"]};
        return printedChoices(scan) && !printedChoices({...scan, stem: "Plain"}) &&
          !printedChoices({...scan, options: ["A", "D", "B", "C"]}) &&
          optionOrder({randomOptions: true, seed: 17, pos: 1}, scan).join("") === "0123";
    }""")
    assert "公安招警" in civil[7]["subcategories"]
    assert civil[8]["subcategories"] == ["行测", "省考", "选调生"]
    page.locator('#shelfCategories button[value="考研"]').click()
    page.locator('#shelfSubjects button[value="计算机复试"]').click()
    expect(cards).to_have_count(1)
    expect(brief).to_be_visible()
    page.locator('#shelfCategories button[value="其他"]').click()
    expect(page.locator("#shelfSubjects button")).to_have_count(0)
    expect(cards).to_have_count(2)
    page.locator('#shelfCategories button[value="小学"]').click()
    page.locator(".shelf-empty button").click()
    expect(cards).to_have_count(3)
    page.fill("#findBank", "第1册.pdf")
    expect(cards).to_have_count(1)
    expect(brief).to_be_visible()
    page.fill("#findBank", "动态规划")
    expect(cards).to_have_count(1)
    expect(brief).to_be_visible()
    click("chooseBank:third")
    expect(page.locator(".hero")).to_contain_text("大学计算机")
    controls = page.locator(".chapters .section-filters")
    controls.locator("select").select_option(label="集合论与图论")
    expect(page.locator(".chapter:visible")).to_have_count(2)
    controls.locator("input").fill("不存在")
    expect(controls).to_contain_text("没有匹配")
    controls.locator("input").fill("集合 二元")
    expect(page.locator(".chapter:visible")).to_have_count(1)
    click("directory")
    click("directory:chapters-rev")
    expect(page.locator("dialog .unit:visible")).to_have_count(1)
    click("unit:s-1")
    expect(page.locator("#section")).to_have_value("集合论与图论 · 第 2 讲 二元关系")
    click("close")
    click("banks")
    selected = page.locator("#sourceChoices [aria-pressed=true]")
    expect(page.locator("#sourceChoices button")).to_have_count(2)
    expect(selected).to_have_count(0)
    expect(page.get_by_role("button", name="全部", exact=True)).to_have_count(0)
    page.fill("#query", "离散数学第1册.pdf 模拟题")
    expect(page.locator("#results .question-info")).to_have_count(2)
    page.click("#allSources")
    page.fill("#sourceSearch", "综合题")
    expect(page.locator("#sourceGrid button")).to_have_count(1)
    page.click("#sourceGrid button")
    expect(page.locator("#sourceCount")).to_have_text("已选 1 份")
    page.fill("#sourceSearch", "离散数学")
    page.click("#sourceGrid button")
    expect(page.locator("#sourceCount")).to_have_text("已选 2 份")
    page.click("#sourceGrid .source-remove")
    page.get_by_role("button", name="完成", exact=True).click()
    expect(page.locator("#results .question-info")).to_have_count(0)
    page.fill("#query", "")
    expect(page.locator("#results .question-info")).to_have_count(2)
    expect(page.locator("#results .origin-chip").first).to_have_attribute("title", "综合题.png")
    page.locator("#results .origin-chip").first.click()
    expect(page.locator("#results .question-info")).to_have_count(4)
    page.locator("#sourceChoices button[title='离散数学 第1册.pdf']").click()
    expect(page.locator("#results .question-info")).to_have_count(2)
    page.locator("#sourceChoices button[title='综合题.png']").click()
    expect(selected).to_have_count(2)
    expect(page.locator("#listSummary")).to_contain_text("匹配 4 题")
    click("practice")
    expect(page.locator("#matched")).to_contain_text("匹配 4 题")
    click("close")
    selected.filter(has_text="综合题").locator(".source-remove").click()
    expect(page.locator("#listSummary")).to_contain_text("匹配 2 题")
    click("listExam")
    expect(page.locator("#matched")).to_contain_text("匹配 2 题")
    click("close")
    selected.locator(".source-remove").click()
    expect(page.locator("#listSummary")).to_be_hidden()
    expect(page.locator("#results .question-info")).to_have_count(4)
    page.click("#allSources")
    page.click("#sourceGrid button")
    page.click("#resetSources")
    expect(page.locator("#sourceCount")).to_have_text("可多选")
    expect(page.locator("#resetSources")).to_be_disabled()
    click("close")
    expect(selected).to_have_count(0)
    page.locator("#sourceChoices button").first.click()
    click("clearSearch")
    expect(selected).to_have_count(0)
    expect(page.locator("#results .question-info")).to_have_count(4)
    page.select_option("#switch", "fixture")
    expect(page.locator(".hero")).to_contain_text("临时测试")
    click("shelf")
    page.fill("#findBank", "空结果")
    expect(page.locator("#bankCards")).to_contain_text("没有匹配")
    page.locator(".shelf-empty button").click()
    expect(cards).to_have_count(3)
    page.fill("#findBank", "代数 多选")
    expect(page.locator(".shelf-card")).to_have_count(1)
    click("chooseBank:other")
    expect(page.locator(".hero")).to_contain_text("多选测试")
    click("shelf")
    expect(cards).to_have_count(3)
    expect(page.locator('.shelf-card[aria-current="true"]')).to_contain_text("多选测试")
    assert page.locator(".shelf-name").all_text_contents() == titles
    click("import")
    expect(page.locator("#onlineTab")).to_be_visible()
    click("close")
    expect(cards).to_have_count(3)
    click("home")
    page.select_option("#switch", "fixture")
    expect(page.locator(".hero")).to_contain_text("临时测试")
    page.select_option("#switch", "other")
    expect(page.locator(".hero")).to_contain_text("多选测试")
    click("setup:book")
    page.select_option("#section", "代数")
    page.fill("#min", "1230")
    page.fill("#max", "1230")
    click("start:book")
    click("pick:C")
    click("pick:B")
    for width in (320, 390, 768, 1180):
        page.set_viewport_size({"width": width, "height": 800})
        expect(page.locator(".choice.selected")).to_have_count(2)
        assert page.locator(".choice").evaluate_all(
            "buttons=>buttons.every(b=>b.scrollWidth<=b.clientWidth+1 && b.getBoundingClientRect().right<=innerWidth)"
        )
    page.set_viewport_size(viewport)
    click("check")
    expect(page.locator(".note")).to_contain_text("回答正确")
    click("rate")
    page.fill("#rating", "1835")
    click("update:2")
    expect(page.locator("[data-action=rate]")).to_contain_text("1835 分")
    click("home")
    click("banks")
    expect(page.locator('main [data-action="package"]')).to_have_count(0)
    click("export")
    expect(page.locator("dialog a[download]")).to_have_count(1)
    click("close")
    click("home")
    expect(page.locator('main [data-action="learn:pair"], [data-action="learn:chat"], main [data-action="learn:diagnose"]')).to_have_count(0)
    click("settings")
    page.select_option("#themePick", "dark")
    page.uncheck("#blossoms")
    expect(page.locator(".petals")).not_to_be_visible()
    click("prefs")
    check_checkbox_layout(page, "#preferences input[type=checkbox]")
    expect(page.locator("#platformPackaging")).to_have_count(0)
    click("close")
    click("settings")
    expect(page.locator("#platformPackaging")).not_to_be_checked()
    expect(page.locator("#platformActions")).not_to_be_visible()
    check_checkbox_layout(page, ".settings-panel input[type=checkbox]")
    page.check("#platformPackaging")
    expect(page.locator("#platformActions")).to_be_visible()
    page.reload()
    click("settings")
    expect(page.locator("#themePick")).to_have_value("dark")
    expect(page.locator("#blossoms")).not_to_be_checked()
    page.select_option("#themePick", "light")
    page.check("#blossoms")
    click("package")
    check_checkbox_layout(page, "dialog [data-platform]")
    page.uncheck('[data-platform="douyin"]:checked')
    page.check('[data-platform="xiaohongshu"][value="fixture"]')
    with page.expect_download() as package:
        page.click("#makePackages")
    with zipfile.ZipFile(package.value.path()) as z:
        assert sorted(z.namelist()) == ["fixture/xiaohongshu.zip", "other/bilibili.zip", "other/xiaohongshu.zip"]
    click("close")
    click("settings")
    click("works")
    with page.expect_download() as download:
        page.locator("a[download]").first.click()
    with zipfile.ZipFile(download.value.path()) as z:
        data = z.read("bank.js").decode()
        assert '"rating":1835' in data and "临时测试" not in data
    click("close")
    click("home")
    click("settings")
    page.uncheck("#platformPackaging")
    expect(page.locator("#platformActions")).not_to_be_visible()
    click("close")
    click("banks")
    expect(page.locator('main [data-action="package"]')).to_have_count(0)
    if os.getenv("XINGCE_ZIP"):
        click("import")
        page.click("#localTab")
        page.set_input_files("#file", os.environ["XINGCE_ZIP"])
        click("install")
        expect(page.locator(".hero")).to_contain_text("3370", timeout=30000)
        expect(page.locator(".hero")).to_contain_text(
            "72 套卷 · 3370 题"
        )
        expect(page.locator('[data-action^="countMode"]')).to_have_count(0)
        click("learn:units")
        expect(page.locator("#unitFilter option").first).to_have_text("全部 · 3370 题")
        expect(page.locator("#paperFilter option")).to_have_count(73)
        click("close")
        first_section_count = page.evaluate("all.filter(q=>q.section===sections()[0]).length")
        expect(page.locator(".chapter").first).to_contain_text(f"0 / {first_section_count}")
        click("setup:exam")
        expect(page.locator("#matched")).to_contain_text("匹配 3370 题")
        expect(page.locator("#order")).to_have_value("original")
        expect(page.locator("#count")).to_have_value("3370")
        page.locator("#paper").select_option(index=1)
        total = page.input_value("#count")
        assert 30 <= int(total) <= 180
        with (
            page.expect_request("**/pdf/errrc-xingce") as sent,
            page.expect_download(timeout=30000) as dl,
        ):
            page.click("#pdf")
        actual = sent.value.post_data_json["ids"]
        assert actual == sorted(actual) and len(actual) == int(total)
        assert dl.value.path().read_bytes().startswith(b"%PDF-")
        expect(page.locator("#paper option:checked")).to_contain_text(
            "· " + total + " 题"
        )
        click("close")
        click("banks")
        expect(page.locator("#results")).to_contain_text("共 3370 题")
        if page.locator("#sourceChoices").count():
            page.click("#allSources")
            page.fill("#sourceSearch", "上海 2025 政治理论")
            papers = page.locator("#sourceGrid button")
            expect(papers).to_have_count(2)
            assert len(set(papers.all_text_contents())) == 2
            papers.first.click()
            papers.last.click()
            page.get_by_role("button", name="完成", exact=True).click()
            assert page.evaluate("""() => {
                const pool = listMatches()
                return new Set(pool.map(q=>q.ocrSource)).size === 2 &&
                  document.querySelector("#listSummary").textContent.includes("匹配 " + unique(pool).length + " 题")
            }""")
            click("clearSearch")
        page.fill("#query", "类比推理")
        expect(page.locator("#results .question-info")).to_have_count(20)
        click("more")
        click("listExam")
        expect(page.locator("#order")).to_have_value("original")
        assert page.evaluate("""() => {
            const pool = candidates()
            return pool.length > 20 && pool.every(q => searchable(q).includes("类比推理")) &&
              Number(document.querySelector("#count").value) === pool.length
        }""")
        click("close")
        # A later paper may contain another version of a shared question.
        ref = page.evaluate("""() => {
            const row = items().find(q => !distinct.includes(q) && q.paper)
            return [row.paper,row.id]
        }""")
        page.fill("#query", " ".join(ref))
        click("listExam")
        assert page.evaluate("([paper,id])=>candidates().some(q=>q.id===id && q.paper===paper)", ref)
        click("close")
        click("home")
        n = page.locator(".ranges button small").first.inner_text()
        click("range:0")
        expect(page.locator("#matched")).to_contain_text("匹配 " + n)
        click("close")
        click("setup:study")
        section = page.evaluate("sections().find(s => s.startsWith('资料分析'))")
        page.select_option("#section", section)
        click("start:study")
        expect(page.locator("details").filter(has_text="阅读材料")).to_contain_text("阅读材料")
        page.locator("main img").first.scroll_into_view_if_needed()
        page.locator("main img").first.evaluate("img => img.decode()")
        click("banks")
        expect(page.locator('[data-action="export"]')).to_have_count(0)
        assert page.request.get(url + "export/errrc-xingce/bilibili").status == 400


with tempfile.TemporaryDirectory() as tmp, sync_playwright() as pw:
    root = Path(tmp)
    db = root / "test.db"
    args = [binary, "-db", db]
    seed_test(args, root)
    browser = pw.chromium.launch(channel=os.environ.get("CHANNEL"))
    page = browser.new_page(viewport={"width": 1180, "height": 820})
    page.set_default_timeout(7000)
    page.on("pageerror", lambda e: errors.append(str(e)))
    s = subprocess.Popen([*args, "-serve"], stderr=subprocess.PIPE)
    try:
        url = s.stderr.readline().decode().split()[-1]
        assert url.startswith("http://127.0.0.1:")
        test_server(url)
        print("Desktop HTTP + SQLite OK")
    finally:
        s.terminate()
        logs = s.communicate()[1]
        assert not logs, logs
    subprocess.run([*args, "-export", "fixture", "-out", root], check=True)
    page.set_viewport_size({"width": 390, "height": 844})
    with zipfile.ZipFile(root / "fixture" / "bilibili.zip") as z:
        assert "import.js" not in z.namelist()
        assert b"import.js" not in z.read("index.html")
        z.extractall(root / "toy")
    page.goto((root / "toy" / "index.html").as_uri())
    test_quiz()
    expect(page.locator(".bio h2")).not_to_have_text("LocalProfileOnly")
    print("Mobile standalone Toy OK")
    browser.close()
    assert not errors, errors
