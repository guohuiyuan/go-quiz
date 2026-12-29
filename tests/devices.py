"""Pair two isolated databases over loopback; no real network or user's data."""

import hashlib
import os
from pathlib import Path
import subprocess
import sys
import tempfile
from playwright.sync_api import sync_playwright, expect


def click(page, name):
    page.locator('[data-action="' + name + '"]').first.click()


def pair():
    click(a, "settings")
    click(a, "learn:pair")
    a.select_option("#localIP", "127.0.0.1")
    a.click("#makePair")
    a.wait_for_timeout(230)
    code = a.input_value("#pairCode")
    assert code.startswith("127.0.0.1:")
    click(b, "settings")
    click(b, "learn:pair")
    b.fill("#pairCode", code)
    b.click("#joinPair")
    for page in pages:
        expect(page.locator("dialog")).not_to_be_visible()
        expect(page.locator("#toast")).to_contain_text("同步完成")


with tempfile.TemporaryDirectory() as folder, sync_playwright() as pw:
    servers = []
    pages = []
    errors = []
    try:
        browser = pw.chromium.launch(channel=os.environ.get("CHANNEL"))
        for i in range(2):
            args = [Path(sys.argv[1]).resolve(), "-db", Path(folder) / f"case{i}.db"]
            source = Path(folder) / "study.json"
            source.write_text(
                '{"id":"peer","title":"Practice","source":"test","license":"Private","questions":[{"id":"one","section":"A","stem":"Which one?","answer":"A","rating":1200,"options":["A","B"],"explanation":"test"}]}',
                encoding="utf8",
            )
            subprocess.run([*args, "-import", source], check=True)
            server = subprocess.Popen([*args, "-serve"], stderr=subprocess.PIPE)
            servers.append(server)
            page = browser.new_page()
            page.set_default_timeout(6500)
            page.on("pageerror", lambda e: errors.append(str(e)))
            page.goto(server.stderr.readline().decode().split()[-1])
            pages.append(page)
        a, b = pages
        click(a, "learn:words")
        a.click("#newWord")
        a.fill("#vTerm", "library")
        a.click("#saveWord")
        click(a, "close")
        click(b, "setup:book")
        click(b, "start:book")
        click(b, "star")
        click(b, "pick:B")
        click(b, "check")
        click(b, "switchMode")
        click(b, "live:verdict")
        click(b, "home")
        pair()
        click(b, "learn:words")
        expect(b.locator("#wordList")).to_contain_text("library")
        b.locator("#wordList button").click()
        b.click("#forgetWord")
        click(b, "close")
        click(a, "resume")
        expect(a.locator('[data-action="star"]')).to_contain_text("已收藏")
        expect(a.locator("header")).to_contain_text("只判对错")
        expect(a.locator(".explanation")).to_have_count(0)
        click(a, "reveal")
        expect(a.locator("main")).to_contain_text("正确答案")
        click(a, "home")
        pair()
        click(a, "learn:words")
        expect(a.locator("#wordList")).not_to_contain_text("library")
        click(a, "close")
        click(a, "settings")
        click(a, "learn:diagnose")
        a.route(
            "**/updates/latest",
            lambda route: route.fulfill(
                headers={"Access-Control-Allow-Origin": "*"},
                json=dict(
                    tag_name="test-release",
                    assets=[
                        dict(
                            name="test.zip",
                            size=3,
                            digest="sha256:" + hashlib.sha256(b"abc").hexdigest(),
                            browser_download_url="https://github.com/guohuiyuan/go-quiz/releases/download/test/test.zip",
                        )
                    ],
                ),
            ),
        )
        a.click("#releaseInfo")
        a.locator("#releaseList summary").click()
        a.set_input_files(
            "#verifyAsset",
            {"name": "test.zip", "mimeType": "application/zip", "buffer": b"abc"},
        )
        expect(a.locator("#verifyResult")).to_contain_text("一致")
        a.set_input_files(
            "#verifyAsset",
            {"name": "test.zip", "mimeType": "application/zip", "buffer": b"xyz"},
        )
        expect(a.locator("#verifyResult")).to_contain_text("失败")
        click(a, "close")
        click(a, "import")
        a.click("#quarkTab")
        expect(a.locator('#onlineTab')).to_have_attribute("aria-pressed", "true")
        expect(a.locator("#quarkLocal")).to_have_count(0)
        expect(a.locator("#readLink")).to_be_disabled()
        expect(a.locator("#readLink")).not_to_be_visible()
        assert a.locator("#quarkBank option").count() >= 31
        for n, folder in enumerate(("english-one", "english-two"), 1):
            a.click(f"#english{n}")
            expect(a.locator("#bankUrl")).to_have_value(
                f"https://github.com/guohuiyuan/go-quiz-banks/blob/pages-english/{folder}/kaoyan-en{n}.zip"
            )
            expect(a.locator("#quarkForm")).not_to_be_visible()
        a.click("#quarkTab")
        # An already downloaded file works before any local or cloud account exists.
        cloud_calls = []
        def observe(req):
            if "/quark/" in req.url or "/remote/preview" in req.url or "/remote/commit" in req.url:
                cloud_calls.append(req.url)
        a.on("request", observe)
        a.click("#localTab")
        expect(a.locator("#quarkForm")).not_to_be_visible()
        with a.expect_file_chooser() as chooser:
            a.click("#file")
        expect(a.locator("#localTab")).to_have_attribute("aria-pressed", "true")
        chooser.value.set_files({"name": "sample.zip.part", "mimeType": "application/octet-stream", "buffer": b"partial"})
        click(a, "install")
        expect(a.locator("#importNotice")).to_contain_text("下载完成")
        bank = source.read_bytes().replace(b'"peer"', b'"offline"').replace(b'"Practice"', b'"Offline"')
        a.set_input_files("#file", {"name": "夸克下载 (1).json", "mimeType": "application/json", "buffer": bank})
        click(a, "install")
        expect(a.locator(".hero")).to_contain_text("Offline")
        click(a, "import")
        a.click("#localTab")
        a.set_input_files("#file", {"name":"changed.json", "mimeType":"application/json", "buffer":bank.replace(b"Offline", b"Updated")})
        click(a, "install")
        expect(a.locator("#importNotice")).to_contain_text("清除当前练习")
        expect(a.locator(".hero")).to_contain_text("Offline")
        # Changing the file discards the previous confirmation, even for the same ID.
        a.set_input_files("#file", {"name":"renamed.json", "mimeType":"application/json", "buffer":bank})
        click(a, "install")
        expect(a.locator("dialog")).not_to_be_visible()
        expect(a.locator(".hero")).to_contain_text("Offline")
        expect(a.locator("#toast")).to_contain_text("进度已保留")
        assert not cloud_calls, cloud_calls
        a.remove_listener("request", observe)
        click(a, "import")
        a.click("#quarkTab")
        a.fill("#bankUrl", "链接：https://pan.quark.cn/s/abcdef123456 提取码：aB12")
        expect(a.locator("#quarkCode")).to_have_value("aB12")
        expect(a.locator("#mirrorSettings")).not_to_be_visible()
        expect(a.locator("#scanDrive")).not_to_be_visible()
        a.click("#unlockDrive")
        a.fill("#accountUser", "practice")
        a.fill("#accountPass", "example-test-password")
        a.fill("#repeatPass", "does-not-match")
        a.click("#accountSubmit")
        expect(a.locator("#accountError")).to_contain_text("不一致")
        a.fill("#repeatPass", "example-test-password")
        a.click("#accountSubmit")
        expect(a.locator("#quarkCode")).to_have_value("aB12")
        expect(a.locator("#bankUrl")).to_have_value("链接：https://pan.quark.cn/s/abcdef123456 提取码：aB12")
        a.route("**/quark/login", lambda route: route.fulfill(json={"connected": True}))
        a.locator("#quarkLogin summary").click()
        a.fill("#quarkCookie", "session=mock")
        a.click("#loginDrive")
        expect(a.locator("#quarkAccount")).to_be_visible()
        expect(a.locator("#quarkCookie")).to_have_value("")
        expect(a.locator("#readLink")).to_be_enabled()
        expect(a.locator("#readLink")).to_be_visible()
        a.click("#logoutDrive")
        expect(a.locator("#scanDrive")).to_be_visible()
        expect(a.locator("#readLink")).to_be_disabled()
        a.route("**/quark/qr", lambda route: route.fulfill(json={"key":"test","png":"iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII="}))
        a.route("**/quark/poll", lambda route: route.fulfill(json={"connected": True}))
        a.click("#scanDrive")
        expect(a.locator("#qrBox")).to_be_visible()
        expect(a.locator("#quarkAccount")).to_be_visible()
        a.click("#logoutDrive")
        expect(a.locator("#scanDrive")).to_be_visible()
        a.click("#officialRepo")
        expect(a.locator("#readLink")).to_be_enabled()
        expect(a.locator("#quarkForm")).not_to_be_visible()
        click(a, "close")
        a.reload()
        click(a, "settings")
        click(a, "account")
        expect(a.locator(".account-heading")).to_contain_text("practice")
        a.click("#lockAccount")
        expect(a.locator("dialog")).not_to_be_visible()
        click(a, "settings")
        click(a, "account")
        expect(a.locator("#repeatPass")).to_have_count(0)
        a.fill("#accountUser", "practice")
        a.fill("#accountPass", "example-test-password")
        a.press("#accountPass", "Enter")
        expect(a.locator(".account-heading")).to_contain_text("practice")
        print("Pairing, resume, words, releases, local login, lock and Quark sign in/out OK")
        browser.close()
    finally:
        for s in servers:
            s.terminate()
            logs = s.communicate()[1]
            assert not logs, logs
        assert not errors, errors
