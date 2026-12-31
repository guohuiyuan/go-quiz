"""Regression tests for desktop SQLite, standalone Toy and Canvas exports."""

import os
import re
from fixture import check_checkbox_layout, seed_test
import subprocess
import sys
import tempfile
import zipfile
from pathlib import Path

from playwright.sync_api import sync_playwright, expect


def click(action):
    page.locator(f'[data-action="{action}"]:visible').first.click()


def begin(mode, n=1):
    click("setup:" + mode)
    page.fill("#count", str(n))
    click("start:" + mode)


def submit():
    click("submit")
    click("finish")


def count(expected):
    assert page.evaluate("solvedCount()") == expected


def live_switch():
    begin("book", 3)
    expect(page.locator("header [data-action=switchMode]")).to_contain_text("逐题确认")
    for width in (320, 390, 768, 850, 1024, 1180):
        page.set_viewport_size({"width": width, "height": 790})
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth"), width
        click("switchMode")
        expect(page.locator(".mode-list button")).to_have_count(7)
        expect(page.locator('.mode-list [aria-pressed="true"]')).to_contain_text("逐题确认")
        assert page.locator("dialog").evaluate("d=>d.scrollWidth<=d.clientWidth"), width
        click("close")
    click("pick:C")
    click("check")
    click("next")
    click("pick:D")
    click("switchMode")
    click("live:recite")
    expect(page.locator(".choice.selected")).to_have_count(0)
    click("reveal")
    expect(page.locator(".explanation")).to_be_visible()
    count(1)
    click("switchMode")
    click("live:study")
    expect(page.locator(".explanation")).to_be_visible()
    click("prefs")
    page.select_option("#runFeedback", "batch")
    page.fill("#bodySize", "22")
    page.locator("#preferences button[type=submit]").click()
    assert page.locator(".stem").evaluate("e=>getComputedStyle(e).fontSize") == "22px"
    expect(page.locator(".explanation")).to_have_count(0)
    expect(page.locator(".choice.selected")).to_contain_text("D")
    page.evaluate("pending")
    page.reload()
    click("resume")
    expect(page.locator("main")).to_contain_text("2 / 3")
    expect(page.locator(".choice.selected")).to_contain_text("D")
    click("prev")
    click("pick:A")
    expect(page.locator(".choice.selected")).to_contain_text("C")
    expect(page.locator(".explanation")).to_have_count(0)
    click("next")
    click("switchMode")
    click("live:instant")
    click("pick:D")
    expect(page.locator(".explanation")).to_contain_text("回答正确")
    click("next")
    click("switchMode")
    click("live:batch")
    click("pick:C")
    submit()
    expect(page.locator("main")).to_contain_text("100%")
    assert page.evaluate("Object.values(state.data).reduce((n,q)=>n+(q.n||0),0)") == 3
    click("home")
    begin("exam", 2)
    expect(page.locator("[data-action=switchMode]")).to_have_count(0)
    click("prefs")
    expect(page.locator("#runFeedback")).to_have_count(0)
    page.fill("#bodySize","18")
    page.locator("#preferences button[type=submit]").click()
    expect(page.locator("#time")).to_have_text(re.compile(r"\d+:\d+"))
    click("pick:C")
    expect(page.locator(".explanation")).to_have_count(0)
    submit()
    click("home")
    print("Live modes, answer preservation, reload, single grading, responsive layout and exam lock OK")

def feedback_switch():
    click("setup:book")
    page.select_option("#feedback", "verdict")
    page.fill("#count", "3")
    click("start:book")
    click("pick:A")
    click("check")
    expect(page.locator("main [role=status]")).to_contain_text("回答错误")
    expect(page.locator(".explanation,.choice.right,.choice.wrong")).to_have_count(0)
    click("pick:C")
    expect(page.locator(".choice.selected")).to_contain_text("A")
    page.evaluate("pending")
    page.reload()
    click("resume")
    expect(page.locator("header")).to_contain_text("只判对错")
    expect(page.locator(".explanation")).to_have_count(0)
    click("reveal")
    expect(page.locator(".explanation")).to_contain_text("正确答案 C")
    click("switchMode")
    click("live:mistakes")
    expect(page.locator(".explanation")).to_contain_text("正确答案 C")
    click("next")
    click("pick:D")
    click("check")
    expect(page.locator("main [role=status]")).to_contain_text("回答正确")
    expect(page.locator(".explanation")).to_have_count(0)
    click("switchMode")
    click("live:batch")
    expect(page.locator("main [role=status],.explanation")).to_have_count(0)
    click("next")
    click("pick:C")
    click("switchMode")
    click("live:book")
    expect(page.locator(".choice.selected")).to_contain_text("C")
    click("card")
    click("finish")
    click("jump:2")
    expect(page.locator(".choice.selected")).to_contain_text("C")
    click("card")
    click("finish")
    click("submitDrafts")
    expect(page.locator("main")).to_contain_text("67%")
    assert page.evaluate("state.history[0].ids.every(i=>state.data[items()[i].id].n===1)")
    click("home")
    click("setup:book")
    expect(page.locator("#feedback")).to_have_value("book")
    click("close")
    click("learn:errors")
    page.locator("#errorList button").first.click()
    click("switchMode")
    click("live:recite")
    click("reveal")
    expect(page.locator(".explanation")).to_contain_text("正确答案 C")
    click("switchMode")
    click("live:instant")
    click("pick:C")
    click("finish")
    expect(page.locator("main")).to_contain_text("100%")
    print("Verdicts, optional explanations, mistakes, reload, draft submission and error review OK")


def check_choice_scroll():
    original = page.viewport_size
    for width, height in [(320, 640), (390, 844), (1180, 768)]:
        page.set_viewport_size({"width": width, "height": height})
        page.evaluate("""() => {
            state.settings.exclude = false;
            start("book", [0]);
        }""")
        assert page.evaluate("document.documentElement.scrollHeight <= innerHeight"), width
        if width <= 760:
            # Place the final controls just inside the viewport, behind the
            # fixed navigation unless there is real space to scroll into.
            page.evaluate("""() => {
                const stem = document.querySelector('.stem');
                const box = document.querySelector('.practice-page');
                stem.style.minHeight = Math.max(0, stem.offsetHeight + innerHeight
                    - box.getBoundingClientRect().bottom - 4) + 'px';
                window.scrollTo(0, document.documentElement.scrollHeight);
            }""")
            assert page.evaluate("""document.querySelector('.practice-actions').getBoundingClientRect().bottom
                <= document.querySelector('header nav').getBoundingClientRect().top + 1"""), width
            page.evaluate("window.scrollTo(0, 0)")
        for material in (False, True):
            page.evaluate("""withMaterial => {
                state.settings.exclude = true;
                const q = items()[1];
                q.stem = "很长的题干，需要滚动才能看到末尾。".repeat(70);
                q.options[3] = "长选项也应完整换行。".repeat(10);
                q.material = withMaterial ? "阅读材料，不能被截断。".repeat(120) : "";
                q.unit = withMaterial ? "阅读理解" : "";
                start("book", [1, 0]);
            }""", material)
            if material and width < 861:
                click("toQuestion")
                assert page.locator(".stem").bounding_box()["y"] < height
                click("toMaterial")
                expect(page.locator("#readingMaterial summary")).to_be_in_viewport()
            assert page.evaluate("""() => document.documentElement.scrollWidth <= innerWidth &&
                [...document.querySelectorAll('.practice-page *')].every(e =>
                  !['scroll', 'auto'].includes(getComputedStyle(e).overflowY) ||
                  e.scrollHeight <= e.clientHeight + 1)"""), width
            choice = page.locator('[data-action="pick:B"]')
            handle = choice.element_handle()
            choice.evaluate("e => e.scrollIntoView({block:'center'})")
            top = page.evaluate("scrollY")
            assert top > 100
            y = choice.bounding_box()["y"]
            for action, selected in [("pick:B", True), ("pick:C", True), ("pick:B", False),
                                     ("exclude:B", False), ("pick:B", True)]:
                button = page.locator(f'[data-action="{action}"]')
                box = button.bounding_box()
                # Click like a user, without Playwright's automatic scroll into view.
                page.mouse.click(box["x"] + 12, box["y"] + box["height"] / 2)
                assert handle.evaluate("e=>e.isConnected")
                if action == "exclude:B":
                    expect(button).to_have_text("恢复")
                    expect(choice).to_have_class(re.compile("excluded"))
                assert page.evaluate("scrollY") == top, (width, action)
                assert choice.bounding_box()["y"] == y
                expect(choice).to_have_attribute("aria-pressed", str(selected).lower())
            expect(page.locator(".choice.selected")).to_have_count(2)
            expect(page.locator(".choice.excluded")).to_have_count(0)
            if material:
                page.locator("#readingMaterial summary").click()
                click("pick:B")
                click("pick:B")
                expect(page.locator("#passage")).not_to_be_visible()
            click("check")
            expect(page.locator(".explanation")).to_contain_text("回答正确")
            click("next")
            assert page.evaluate("scrollY") == 0
    page.set_viewport_size(original)
    click("home")
    print("Single page scrolling, stable multi-select, exclusion and one-screen short questions OK")


def tablet_touch(browser, url):
    tablet = browser.new_page(viewport={"width": 820, "height": 1180},
                              has_touch=True, is_mobile=True, device_scale_factor=2)
    tablet.set_default_timeout(5500)
    tablet.on("pageerror", lambda e: errors.append(str(e)))
    tablet.goto(url)
    tablet.locator(".hero").wait_for()
    tablet.evaluate("""() => {
        const q = items()[0];
        Object.assign(q, {material: "一段用于测试平板阅读的材料。".repeat(140), unit: "阅读理解",
            options: ["甲", "乙", "丙", "丁"], answer: "BC", stem: "请选择正确的两项。"});
        start("book", [0, 1]);
    }""")
    selected = set()
    for width, height, key in [(820, 1180, "B"), (1180, 820, "C"), (768, 1024, "B"),
                               (1024, 768, "B"), (600, 960, "C"), (504, 768, "C")]:
        tablet.set_viewport_size({"width": width, "height": height})
        pick = tablet.locator(f'[data-action="pick:{key}"]')
        jump = tablet.locator('[data-action="toQuestion"]')
        expect(tablet.locator(".choice.selected")).to_have_count(len(selected))
        if width < 861:
            jump.tap()
        else:
            expect(jump).not_to_be_visible()
            tablet.evaluate("scrollTo(0, 600)")
        expect(pick).to_be_in_viewport()
        assert tablet.evaluate("document.documentElement.scrollWidth <= innerWidth"), width
        box = pick.bounding_box()
        assert box["height"] >= 44
        top = tablet.evaluate("scrollY")
        tablet.touchscreen.tap(box["x"] + 25, box["y"] + box["height"] / 2)
        selected.symmetric_difference_update({key})
        expect(tablet.locator(".choice.selected")).to_have_count(len(selected))
        assert tablet.evaluate("current().picks[0]") == "".join(sorted(selected))
        assert abs(tablet.evaluate("scrollY") - top) <= 1, width
        assert abs(pick.bounding_box()["y"] - box["y"]) <= 1, width
    tablet.locator('[data-action="check"]').tap()
    expect(tablet.locator(".explanation")).to_contain_text("回答正确")
    tablet.close()
    print("Tablet portrait, landscape, split screen and touch multi-select OK")


def test_heatmap():
    page.wait_for_selector(".heat-day")
    assert page.evaluate("""() => {
        const chart = document.createElement('div');
        chart.innerHTML=practiceHeatmap(new Date(2024,2,1,12));
        const days=[...chart.querySelectorAll(".heat-day")].map(el=>el.dataset.date);
        return days.at(-1)==="2024-03-01" && days.at(-2)==="2024-02-29" &&
            new Set(days).size===96 && days.includes("2023-12-31");
    }""")
    today = page.evaluate("dateKey()")
    expect(page.locator('.heat-day[aria-current="date"]')).to_have_attribute("data-date",today)
    page.evaluate("""() => {
        state.days={};
        trackAnswer(items()[0]); trackAnswer(items()[0]); trackAnswer(items()[1]);
        render('home');
    }""")
    expect(page.locator("#heatReadout")).to_contain_text("2 题")
    expect(page.locator(".heat-day").last).to_have_attribute("data-heat","1")
    page.locator(".heat-day").last.press("ArrowLeft")
    expect(page.locator("#heatReadout")).to_contain_text("0 题")
    click("month")
    page.click("#thisMonth")
    expect(page.locator("#monthTotal")).to_have_text("练习 1 天 · 共 2 题")
    expect(page.locator("#nextMonth")).to_be_disabled()
    expect(page.locator("#monthGrid [aria-current=date]")).to_contain_text("2 题")
    page.click("#prevMonth")
    expect(page.locator("#monthTotal")).to_have_text("练习 0 天 · 共 0 题")
    page.click("#nextMonth")
    expect(page.locator("#monthTotal")).to_have_text("练习 1 天 · 共 2 题")
    click("close")
    page.evaluate("state.days={};state.data=Object.create(null);render('home')")


def practice():
    test_heatmap()
    begin("batch", 2)
    click("pick:A")
    click("next")
    click("card")
    expect(page.locator("dialog")).to_contain_text("已选 1/2")
    expect(page.locator("dialog .right,dialog .wrong,.explanation")).to_have_count(0)
    with page.expect_download() as result:
        click("saveCard")
    assert result.value.path().read_bytes().startswith(b"\x89PNG")
    click("jump:0")
    # Keep the last answer queued until after navigation would cancel the write.
    page.evaluate("""async () => {
        await pending;
        const send=window.fetch;
        window.fetch=async (url,opts)=>{
            if (opts?.method==="POST" && url.startsWith("/state/"))
                await new Promise(r=>setTimeout(r,1200));
            return send(url,opts);
        }
    }""")
    click("pick:C")
    click("home")
    page.reload()
    click("resume")
    expect(page.locator(".choice.selected")).to_contain_text("C")
    count(0)
    page.evaluate("pending")
    page.reload()
    click("resume")
    expect(page.locator(".choice.selected")).to_contain_text("C")
    submit()
    count(1)
    expect(page.locator("main")).to_contain_text("50%")
    click("jump:0")
    expect(page.locator(".explanation")).to_contain_text("回答正确")
    page.fill("#note", "第一条复习笔记")
    click("home")
    click("notes")
    expect(page.locator("#results")).to_contain_text("第一条复习笔记")
    click("detail:0")
    page.fill("#detailNote", "修改后的笔记")
    click("update:0")
    expect(page.locator("#results")).to_contain_text("修改后的笔记")
    click("home")
    begin("recite", 2)
    expect(page.locator(".explanation")).to_have_count(0)
    click("reveal")
    expect(page.locator(".explanation")).to_contain_text("正确答案")
    click("hideAnswer")
    expect(page.locator(".explanation")).to_have_count(0)
    click("reveal")
    click("next")
    click("reveal")
    click("finish")
    count(1)
    click("home")
    begin("study", 2)
    expect(page.locator(".explanation")).to_be_visible()
    click("next")
    click("finish")
    count(1)
    click("home")
    click("settings")
    click("prefs")
    page.select_option("#defaultFeedback", "instant")
    page.check("#shuffle")
    page.check("#exclude")
    page.check("#keepWrong")
    page.fill("#deadline", "2099-01-01")
    page.fill("#bodySize", "21")
    page.locator("#preferences button[type=submit]").click()
    expect(page.locator(".daily-info")).to_contain_text("距考试")
    begin("book", 2)
    click("exclude:B")
    expect(page.locator(".excluded")).to_have_count(1)
    assert page.locator(".stem").evaluate("e=>getComputedStyle(e).fontSize") == "21px"
    click("scratch")
    page.mouse.move(120, 200)
    page.mouse.down()
    page.mouse.move(175, 210, steps=6)
    page.mouse.up()
    page.locator("#scratchLayer button").first.click()
    page.locator("#scratchLayer button").last.click()
    click("pick:C")
    expect(page.locator(".explanation")).to_contain_text("回答正确")
    expect(page.locator(".choice.right")).to_have_count(1)
    count(1)
    click("next")
    click("pick:A")
    click("finish")
    count(2)
    click("home")
    click("rounds")
    click("round:second")
    expect(page.locator("#scope")).to_have_value("second")
    click("close")
    click("directory")
    click("unit:s-0")
    assert page.input_value("#section")
    click("close")
    click("pk")
    page.click("#beginChallenge")
    expect(page.locator("[data-action=switchMode]")).to_have_count(0)
    click("pick:A")
    submit()
    expect(page.locator("dialog")).to_contain_text("轮到玩家二")
    click("close")
    expect(page.locator(".choice.selected,.explanation")).to_have_count(0)
    click("pick:A")
    submit()
    expect(page.locator("main")).to_contain_text("平局")
    count(2)
    click("home")
    begin("exam", 2)
    click("card")
    page.evaluate("state.run.end=Date.now()-1")
    expect(page.locator("main")).to_contain_text("本组完成")
    count(2)
    click("home")
    click("rank")
    expect(page.locator("dialog")).to_contain_text("累计 2 / 12 题")
    click("close")
    click("settings")
    click("prefs")
    click("resetProgress")
    page.fill("#resetText", "重新刷题")
    click("doReset")
    count(2)
    expect(page.locator(".profile .stats b").first).to_have_text("0")
    page.reload()
    click("notes")
    expect(page.locator("#results")).to_contain_text("修改后的笔记")
    click("home")
    count(2)
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")


def leaderboard():
    assert page.evaluate("sent") == []
    click("rank")
    expect(page.locator("#toyBoard")).to_contain_text("我的排名")
    expect(page.locator("#toyBoard img")).to_have_count(0)
    page.click("#submitCount")
    expect(page.locator("#toyBoard")).to_contain_text("已提交")
    assert page.evaluate("sent") == [{"board": 1, "score": 2}]
    check_checkbox_layout(page, "#autoRank")
    page.check("#autoRank")
    click("close")
    begin("batch", 3)
    click("card")
    click("jump:2")
    click("pick:A")
    submit()
    count(3)
    assert page.evaluate("sent") == [{"board": 1, "score": 2}, {"board": 1, "score": 3}]
    click("home")
    click("rank")
    page.evaluate("() => {window.toy.submitScore=async()=>{throw {code:307044}}}")
    page.click("#submitCount")
    expect(page.locator("dialog")).to_contain_text("操作频繁")
    click("close")


def canvas(root):
    checks = """
    window.testModes=() => {
        changeStyle(2);
        function hitLast(){buttons.at(-1).fn();draw()}
        draw();hitLast();
        if(!checked||right!==0)throw Error("recall");
        hitLast();
        if(pos!==1||checked)throw Error("advance");
        const current=pool[pos];
        changeStyle(0);picked="C";changeStyle(2);changeStyle(1);draw();
        if(pool[pos]!==current||pos!==1||picked!=="C")throw Error("switch lost current question");
        buttons[1].fn();draw();
        if(!largeText||pool[pos]!==current)throw Error("font");
        reset();draw();
        while(!finish){
            if(checked||right!==0)throw Error("early feedback");
            picked=pool[pos].answer;hitLast()
        }
        if(right!==pool.length)throw Error("batch score");
        buttons.at(-2).fn();draw();
        if(!checked||picked!==pool[0].answer||!reviewing)throw Error("review");
    }"""

    def serve(route):
        name = route.request.url.split("/")[-1]
        data = (root / name).read_bytes()
        if name == "main.js":
            data += checks.encode()
        route.fulfill(body=data, content_type={
            "index.html":"text/html", "main.js":"text/javascript", "spring.png":"image/png"
        }[name])

    page.route("https://localhost/quiz/**", serve)
    page.goto("https://localhost/quiz/index.html")
    page.wait_for_selector("canvas")
    page.evaluate("testModes()")


with tempfile.TemporaryDirectory() as temp, sync_playwright() as pw:
    root = Path(temp)
    args = [Path(sys.argv[1]).resolve(), "-db", root / "quiz.db"]
    seed_test(args, root)
    browser = pw.chromium.launch(channel=os.environ.get("CHANNEL"))
    errors = []
    page = browser.new_page(viewport={"width": 1150, "height": 820})
    page.set_default_timeout(5000)
    page.on("pageerror", lambda e: errors.append(str(e)))
    server = subprocess.Popen([*args, "-serve"], stderr=subprocess.PIPE)
    try:
        url = server.stderr.readline().decode().split()[-1]
        page.goto(url)
        page.select_option("#switch", "third")
        expect(page.locator("#switch")).to_have_value("third")
        feedback_switch()
        click("home")
        page.select_option("#switch", "other")
        expect(page.locator("#switch")).to_have_value("other")
        begin("batch")
        click("pick:B")
        click("switchMode")
        click("live:instant")
        click("pick:C")
        expect(page.locator(".choice.selected")).to_have_count(2)
        click("check")
        expect(page.locator(".explanation")).to_contain_text("回答正确")
        click("finish")
        click("home")
        check_choice_scroll()
        page.select_option("#switch", "fixture")
        expect(page.locator("#switch")).to_have_value("fixture")
        practice()
        print("SQLite modes, scratchpad, settings, notes, PK, cards, timeout and reset OK")
    finally:
        server.terminate()
        logs = server.communicate()[1]
        assert not logs, logs
    subprocess.run([*args, "-export", "fixture", "-out", root], check=True)
    for target in ["bilibili", "douyin"]:
        with zipfile.ZipFile(root / "fixture" / (target + ".zip")) as z:
            z.extractall(root / target)
    page.set_viewport_size({"width": 390, "height": 844})
    page.add_init_script("""window.sent=[];window.toy={
      getContainerState:async()=>({safeArea:{top:20,bottom:12}}),
      getRankList:async({board,limit,period})=>{
        if(board!==1||limit!==20||period!=="all")throw Error("wrong board");
        return [{nickname:'<img src=x>',rank:1,score:17}]
      },
      getMyRank:async()=>({rank:2,score:sent.at(-1)?.score||0}),
      submitScore:async s=>sent.push(s)
    }""")
    page.goto((root / "bilibili" / "index.html").as_uri())
    practice()
    leaderboard()
    print("Standalone Toy, de-duplication and opt-in rank SDK mock OK")
    page = browser.new_page(viewport={"width": 390, "height": 844})
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.set_default_timeout(5500)
    page.goto((root / "bilibili" / "index.html").as_uri())
    live_switch()
    tablet_touch(browser, (root / "bilibili" / "index.html").as_uri())
    canvas(root / "douyin")
    print("Canvas batch, result review and recitation OK")
    browser.close()
    assert not errors, errors
