"""Playwright integration using intercepted, synthetic responses only."""

import json
import os
from pathlib import Path
import struct
import subprocess
import sys
import tempfile
import zlib
from playwright.sync_api import sync_playwright, expect


def frame():
    header = b"assistantResponseEvent"
    data = json.dumps({"content": '{"meaning":"词义"}'}).encode()
    start = struct.pack(">II", len(header) + len(data) + 16, len(header))
    body = start + struct.pack(">I", zlib.crc32(start)) + header + data
    return body + struct.pack(">I", zlib.crc32(body))


def mock(route):
    req = route.request
    assert req.url.startswith("https://mock.invalid/")
    headers = {"Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*"}
    if req.method == "OPTIONS":
        route.fulfill(status=204, headers=headers)
        return
    if req.method == "GET":
        route.fulfill(json={"data": [{"id": "mock"}]}, headers=headers)
        return
    calls.append(req.url)
    kind = req.url.split("/")[-1]
    if not kind:
        route.fulfill(body=frame(), headers=headers)
        return
    if kind == "generate":
        route.fulfill(body=json.dumps({"type":"text-delta","text":'{"meaning":"词义"}'})+"\n", headers=headers)
        return
    assert "常用中文" in req.post_data
    answer = '{"meaning":"词义","ipa":"IPA"}'
    data = {"choices": [{"message": {"content": answer}}]}
    if kind == "messages":
        data = {"content": [{"text": answer}]}
    if kind == "responses":
        data = {"output": [{"content": [{"text": answer}]}]}
    if kind.endswith(":generateContent"):
        data = {"candidates": [{"content": {"parts": [{"text": answer}]}}]}
    route.fulfill(json=data, headers=headers)


def click(action):
    page.locator(f'[data-action="{action}"]').first.click()


def configure(kind):
    page.select_option("#profileSelect", "new")
    page.fill("#profileName", kind)
    page.select_option("#protocol", kind)
    page.fill("#apiBase", "https://mock.invalid/api")
    page.fill("#apiSecret", "LOCAL_MOCK_SECRET")
    if kind == "kiro":
        page.fill("#modelName", "mock")
    else:
        page.click("#fetchModels")
        expect(page.locator("#modelName")).to_have_value("mock")
    page.click("#saveProfile")
    expect(page.locator("dialog")).not_to_be_visible()


errors = []
calls = []
with tempfile.TemporaryDirectory() as tmp, sync_playwright() as pw:
    root = Path(tmp)
    server = subprocess.Popen(
        [Path(sys.argv[1]).resolve(), "-db", root / "test.db", "-serve"],
        stderr=subprocess.PIPE,
    )
    try:
        url = server.stderr.readline().decode().split()[-1]
        browser = pw.chromium.launch(channel=os.environ.get("CHANNEL"))
        page = browser.new_page()
        page.set_default_timeout(5000)
        page.route("https://mock.invalid/**", mock)
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto(url)
        click("import")
        page.click("#localTab")
        fixture = root / "test.json"
        fixture.write_text(json.dumps(dict(
            id="test", title="test", source="test", license="test",
            questions=[dict(id="q1", section="test", unit="Clock", rating=1200,
                            stem="What time is it?", options=["Two", "Three"], answer="B")],
        )), encoding="utf8")
        page.set_input_files("#file", fixture)
        click("install")
        expect(page.locator(".hero")).to_contain_text("test")
        click("learn:units")
        page.click("#randomUnit")
        click("pick:A")
        click("submit")
        click("finish")
        click("jump:0")
        expect(page.locator('[data-action="learn:chat"]')).to_have_count(0)
        click("home")
        expect(page.locator('[data-action="learn:chat"]')).to_have_count(0)
        for kind in ["openai-chat", "openai-responses", "anthropic", "google", "kiro", "command-code"]:
            click("learn:words")
            click("learn:config")
            configure(kind)
            click("learn:words")
            page.click("#newWord")
            page.fill("#vTerm", "time")
            page.click("#translate")
            expect(page.locator("#vMeaning")).to_have_value("词义")
            click("close")
        settings = page.request.get(url + "tutor-settings").text()
        assert (
            len(json.loads(settings)["list"]) == 6
            and "LOCAL_MOCK_SECRET" not in settings
        )
        assert len(calls) == 6, calls
        print(
            "Vocabulary translation via 6 mocked protocols OK"
        )
        browser.close()
    finally:
        server.terminate()
        assert not server.communicate()[1]
        assert not errors, errors
