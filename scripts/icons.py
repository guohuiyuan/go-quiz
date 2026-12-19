"""Rebuild the multi-size Windows icon resources from the app artwork."""

from pathlib import Path
import os
import subprocess
import struct
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
os.chdir(root)
web = root / "web"
sizes = (16, 20, 24, 32, 40, 48, 64, 128, 256)
frames = []
with sync_playwright() as pw:
    browser = pw.chromium.launch(channel=os.getenv("CHANNEL"))
    page = browser.new_page(viewport={"width": 512, "height": 512})
    from base64 import b64encode

    src = b64encode(Path("artwork/logo.png").read_bytes()).decode()
    page.set_content(
        '<style>*{margin:0}img{width:100vw;height:100vh;display:block}</style><img src="data:image/png;base64,'
        + src
        + '">'
    )
    page.locator("img").evaluate("el=>el.decode()")
    page.screenshot(path=web / "logo.png", omit_background=True)
    for size in sizes:
        page.set_viewport_size({"width": size, "height": size})
        frames.append(page.screenshot(omit_background=True))
    browser.close()
with (web / "favicon.ico").open("wb") as f:
    f.write(struct.pack("<HHH", 0, 1, len(frames)))
    offset = 6 + 16 * len(frames)
    for size, img in zip(sizes, frames):
        f.write(
            struct.pack(
                "<BBBBHHII", size % 256, size % 256, 0, 0, 1, 32, len(img), offset
            )
        )
        offset += len(img)
    f.write(b"".join(frames))
subprocess.run(
    [
        "go-winres",
        "simply",
        "--manifest",
        "gui",  # Include the PerMonitorV2 manifest in every Windows build.
        "--arch",
        "amd64,arm64,386",
        "--icon",
        "web/favicon.ico",
        "--product-name",
        "晴题",
        "--file-description",
        "晴题 · Go Quiz",
    ],
    check=True,
)
