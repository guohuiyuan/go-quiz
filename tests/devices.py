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
        click(b, "home")
        pair()
        click(b, "learn:words")
        expect(b.locator("#wordList")).to_contain_text("library")
        b.locator("#wordList button").click()
        b.click("#forgetWord")
        click(b, "close")
        click(a, "resume")
        expect(a.locator('[data-action="star"]')).to_contain_text("已收藏")
        expect(a.locator("main")).to_contain_text("正确答案")
        click(a, "home")
        pair()
        click(a, "learn:words")
        expect(a.locator("#wordList")).not_to_contain_text("library")
        click(a, "close")
        click(a, "settings")
        click(a, "learn:diagnose")
        a.route(
            "https://api.github.com/repos/guohuiyuan/go-quiz/releases/latest",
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
        print("Pairing, resume, word deletion and mocked release integrity OK")
        browser.close()
    finally:
        for s in servers:
            s.terminate()
            logs = s.communicate()[1]
            assert not logs, logs
        assert not errors, errors
