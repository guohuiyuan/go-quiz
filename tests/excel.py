"""Download, fill, preview and install the bundled workbook. Optional XLSX + MP3 sample."""

import os
from openpyxl.drawing.image import Image
import sys
import subprocess
import tempfile
import wave
import zipfile
from pathlib import Path
from openpyxl import load_workbook
from playwright.sync_api import sync_playwright, expect


def click(name):
    page.locator(f'[data-action="{name}"]').first.click()


with tempfile.TemporaryDirectory() as folder, sync_playwright() as pw:
    root = Path(folder)
    errors = []
    server = subprocess.Popen(
        [Path(sys.argv[1]).resolve(), "-serve", "-db", root / "test.db"],
        stderr=subprocess.PIPE,
    )
    try:
        url = server.stderr.readline().decode().split()[-1]
        browser = pw.chromium.launch(channel=os.environ.get("CHANNEL"))
        page = browser.new_page(viewport={"width": 390, "height": 844})
        page.set_default_timeout(6500)
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto(url)
        click("import")
        expect(page.locator(".import-tabs button")).to_have_text(["链接导入", "本地文件", "Excel 建库"])
        expect(page.locator("#onlineTab")).to_have_attribute("aria-pressed", "true")
        expect(page.locator("#fromDocs")).to_have_count(0)
        page.click("#excelTab")
        expect(page.locator('dialog input[type="file"]')).to_have_count(1)
        with page.expect_download() as wait:
            page.click('a[href="/template.xlsx"]')
        file = root / "练习.xlsx"
        wait.value.save_as(file)
        assert file.read_bytes() == Path("quiz-template.xlsx").read_bytes()
        book = load_workbook(file)
        assert book.sheetnames == ["题目", "示例", "填写说明"]
        sheet = book["题目"]
        for k, v in enumerate(["单选", "请选择质数", "C", "4", "7"], 1):
            sheet.cell(4, k).value = v
        book.save(file)
        page.set_input_files("#workbook", file)
        expect(page.locator("#xlError")).to_contain_text("第 4 行")
        assert not page.request.get(url + "banks").json()
        sheet["C4"] = "B"
        sheet["X4"] = "数学原卷.pdf"
        book.save(file)
        page.set_input_files("#workbook", file)
        expect(page.locator("#xlSummary")).to_contain_text("1 题")
        page.click("#xlCommit")
        expect(page.locator(".hero")).to_contain_text("练习")
        bank = page.request.get(url + "banks").json()[0]
        text = page.request.get(url + "export/" + bank["id"] + "/json").json()
        assert text["questions"][0]["answer"] == "B"
        assert text["questions"][0]["ocrSource"] == "数学原卷.pdf"
        click("import")
        page.click("#excelTab")
        if len(sys.argv) > 2:
            file = Path(sys.argv[2])
            audio = Path(sys.argv[3])
        else:
            audio = root / "图书馆.wav"
            with wave.open(str(audio), "wb") as f:
                f.setparams((1, 1, 8000, 0, "NONE", ""))
                f.writeframes(bytes([128]) * 8000 * 10)
            sheet["O4"] = audio.name
            book.save(file)
            page.set_input_files("#workbook", file)
            expect(page.locator("#xlError")).to_contain_text(audio.name)
            expect(page.locator("#xlPreview")).not_to_be_visible()
            binary = Path(sys.argv[1]).resolve()
            subprocess.run([binary, audio], check=True, stdout=subprocess.PIPE)
            book = load_workbook(root / "图书馆-听力题库.xlsx")
            sheet = book["题目"]
            assert sheet["O4"].value == audio.name
            for k, v in enumerate(["单选", "请选择质数", "B", "4", "7"], 1):
                sheet.cell(4, k).value = v
            sheet.add_image(Image("web/logo.png"), "B4")
            sheet["P4"] = "This is the transcript."
            for k, v in enumerate(["判断", "另一个问题", "错"], 1):
                sheet.cell(6, k).value = v
            sheet["O6"] = audio.name
            book.save(file)
        page.set_input_files("#workbook", file)
        expect(page.locator("#xlSummary")).to_contain_text("听力 2 题 · 录音 1 份 · 图片 1 张")
        expect(page.locator("#xlPage")).not_to_be_visible()
        for width in (1180, 390, 320):
            page.set_viewport_size({"width": width, "height": 844})
            assert page.locator("dialog").evaluate("e=>e.scrollWidth<=e.clientWidth+1")
        page.click("#xlCommit")
        click("learn:listen")
        page.click("#startUnits")
        page.locator("img[src*='images/']").first.evaluate("img=>img.decode()")
        page.locator("#listening audio").evaluate("p=>p.play()")
        page.wait_for_timeout(1100)
        assert page.locator("#listening audio").evaluate("p=>p.currentTime>0.1")
        current = page.request.get(url + "banks").json()[0]
        packed = page.request.get(url + "export/" + current["id"] + "/bank")
        assert packed.ok
        exported = root / "download.zip"
        exported.write_bytes(packed.body())
        with zipfile.ZipFile(exported) as z:
            assert len(z.namelist()) == 4
            # Excel can recompress the original picture while saving.
            with zipfile.ZipFile(file) as workbook:
                image = workbook.read(next(p for p in workbook.namelist() if p.startswith("xl/media/")))
            assert z.read(next(p for p in z.namelist() if p.startswith("images/"))) == image
            assert (
                z.read(next(p for p in z.namelist() if p.startswith("audio/")))
                == audio.read_bytes()
            )
        print(
            "Excel download, row errors, native JSON/ZIP, Chinese filename and shared playback OK"
        )
        browser.close()
    finally:
        server.terminate()
        assert not server.communicate()[1]
        assert not errors, errors
