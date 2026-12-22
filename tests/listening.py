"""Run with tests/listening.py <server binary> [native listening sample] [demo.esq]."""

import io
import json
import os
import wave
from pathlib import Path
import subprocess
import sys
import tempfile
import zipfile

from fixture import check_checkbox_layout
from playwright.sync_api import sync_playwright, expect

binary = Path(sys.argv[1]).resolve()
errors = []


def sample_bank(root):
    path = root / "campus-listening.zip"
    data = io.BytesIO()
    with wave.open(data, "wb") as audio:
        audio.setparams((1, 1, 8000, 0, "NONE", ""))
        audio.writeframes(bytes([128]) * 8000 * 18)
    q = dict(
        section="听力",
        unit="Library",
        rating=1200,
        points=2,
        options=["Yes", "No"],
        audio="audio/library.wav",
        transcript="Library",
        explanation="Example",
    )
    bank = dict(
        id="campus-listening",
        title="Listening",
        source="Tests",
        license="CC0",
        questions=[
            dict(q, id="a", stem="A?", answer="B"),
            dict(q, id="b", stem="B?", answer="A"),
        ],
    )
    with zipfile.ZipFile(path, "w") as archive:
        archive.writestr("bank.json", json.dumps(bank))
        archive.writestr("LICENSE", "CC0")
        archive.writestr("audio/library.wav", data.getvalue())
    return path


def click(name):
    page.locator(f'[data-action="{name}"]').first.click()


def play():
    player = page.locator("#listening audio")
    player.evaluate("p=>p.play()")
    page.wait_for_function("p => p.currentTime > 0.15", arg=player.element_handle(), timeout=8000)
    return player


def test_run():
    click("learn:listen")
    check_checkbox_layout(page, "#unitShuffle")
    page.check("#unitShuffle")
    page.click("#startUnits")
    expect(page.locator("main")).not_to_contain_text("听力原文")
    click("learn:pause")
    before = page.inner_text("#time")
    page.wait_for_timeout(1050)
    assert before == page.inner_text("#time")
    click("learn:pause")
    check_checkbox_layout(page, "#repeat")
    player = play()
    page.click("#forward")
    page.select_option("#speed", "1.25")
    click("pick:B")
    click("switchMode")
    click("live:verdict")
    expect(page.locator(".choice.selected")).to_contain_text("B")
    click("check")
    expect(page.locator("main")).not_to_contain_text("听力原文")
    click("switchMode")
    click("live:study")
    expect(page.locator("main")).to_contain_text("听力原文")
    click("switchMode")
    click("live:batch")
    expect(page.locator("main")).not_to_contain_text("听力原文")
    assert page.evaluate("state.run.randomOptions && state.run.done[0] && solvedCount()===1")
    click("submit")
    expect(page.locator("main")).to_contain_text("2 / 2")
    assert player.evaluate("p=>p.currentTime>4 && !p.paused && p.playbackRate===1.25")
    click("home")
    expect(player).to_have_count(0)
    click("resume")
    page.wait_for_function("p => p.currentTime > 4", arg=player.element_handle(), timeout=8000)
    click("pick:B")
    click("submit")
    click("finish")
    expect(page.locator("main")).to_contain_text("2 / 4 分")
    click("jump:1")
    expect(page.locator("main")).to_contain_text("听力原文")
    expect(page.locator("main")).to_contain_text("历次错选")
    click("learn:word")
    page.fill("#vTerm", "library")
    page.fill("#vMeaning", "图书馆")
    page.click("#saveWord")
    click("home")
    click("learn:words")
    expect(page.locator("#wordList")).to_contain_text("library")
    check_checkbox_layout(page, "#frequent")
    page.click("#reviewWords")
    page.locator("dialog summary").click()
    page.click("#known")
    click("close")
    assert page.evaluate("document.documentElement.scrollWidth<=window.innerWidth")
    print("Playback, seek, resume, scoring, transcript, word review OK")


def import_local(path):
    click("import")
    page.click("#localTab")
    page.set_input_files("#file", path)
    click("install")
    if path.suffix == ".esq":
        expect(page.locator("#importNotice")).to_contain_text("再次确认")
        click("install")
    expect(page.locator("dialog")).not_to_be_visible()


with tempfile.TemporaryDirectory() as tmp, sync_playwright() as pw:
    root = Path(tmp)
    sample = Path(sys.argv[2]) if len(sys.argv) > 2 else sample_bank(root)
    server = subprocess.Popen(
        [binary, "-serve", "-db", root / "test.db"], stderr=subprocess.PIPE
    )
    try:
        url = server.stderr.readline().decode().split()[-1]
        assert url.startswith("http://127.0.0.1:")
        browser = pw.chromium.launch(channel=os.environ.get("CHANNEL"))
        page = browser.new_page(viewport={"width": 1180, "height": 850})
        page.set_default_timeout(5500)
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto(url)
        import_local(sample)
        test_run()
        resp = page.request.get(url + "export/campus-listening/bank")
        assert resp.ok
        out = root / "copy.zip"
        out.write_bytes(resp.body())
        with zipfile.ZipFile(out) as z, zipfile.ZipFile(sample) as original:
            name = next(n for n in original.namelist() if n.startswith("audio/"))
            assert z.read(name) == original.read(name)
        import_local(out)
        click("learn:words")
        expect(page.locator("#wordList")).to_contain_text("library")
        click("close")
        resp = page.request.get(url + "export/campus-listening/bilibili")
        assert resp.ok
        out.write_bytes(resp.body())
        with zipfile.ZipFile(out) as z:
            z.extractall(root / "toy")
        if len(sys.argv) > 3:
            import_local(Path(sys.argv[3]))
            click("learn:units")
            page.click("#randomUnit")
            expect(page.locator("#passage")).to_be_visible()
            print("ESQ preview, import and passage OK")
        page.set_viewport_size({"width": 390, "height": 844})
        page.goto((root / "toy/index.html").as_uri())
        test_run()
        browser.close()
    finally:
        server.terminate()
        logs = server.communicate()[1]
        assert not logs, logs
        assert not errors, errors
