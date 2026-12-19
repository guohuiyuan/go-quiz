"""Build a local publish directory from the two Go exports. Never uploads."""

import argparse
import json
from pathlib import Path
import shutil
import subprocess
import tempfile
from zipfile import ZipFile


def convert(src, cli, dest):
    with tempfile.TemporaryDirectory() as tmp:
        root = Path(tmp)
        project = root / "canvas"
        project.mkdir()
        with ZipFile(src) as z:
            for name in ["index.html", "main.js", "spring.png"]:
                if z.getinfo(name).file_size > 64 * 1024 * 1024:
                    raise ValueError(name)
                (project / name).write_bytes(z.read(name))
        subprocess.run(
            [cli, "template", root / "sdk", "--engine", "canvas"], check=True
        )
        shutil.copy(root / "sdk" / "douyin-interact-bridge-sdk.js", project)
        html = project / "index.html"
        html.write_text(
            html.read_text("utf8").replace(
                "</head>",
                '<script src="douyin-interact-bridge-sdk.js"></script></head>',
            ),
            "utf8",
        )
        for command in [
            ["check", project],
            ["pack", project, "--out", root / "game.zip"],
        ]:
            result = subprocess.run([cli, *command, "--json"], stdout=subprocess.PIPE)
            status = json.loads(result.stdout)
            if result.returncode or not status["ok"]:
                raise RuntimeError(status)
            for warning in status.get("warnings", []):
                print(warning["message"])
        with ZipFile(root / "game.zip") as z:
            assert "game.js" in z.namelist()
        shutil.copy(root / "game.zip", dest)


def artwork(out, title, svg, spring, channel):
    from playwright.sync_api import sync_playwright
    from base64 import b64encode

    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel=channel)
        page = browser.new_page()
        for file, w, h, size, y in [
            ("icon.png", 512, 512, 1.12, 0),
            ("cover.jpg", 1200, 900, 0.66, 308),
            ("vertical.jpg", 1080, 1920, 0.497, 850),
        ]:
            page.set_viewport_size(dict(width=w, height=h))
            page.set_content(f"""<style>
            body{{margin:0;overflow:hidden;background:linear-gradient(#e2f3ff,#8fc6ff);font:bold 62px sans-serif;text-align:center;color:#3466d9}}
            img{{position:absolute;left:50%;transform:translateX(-61%);height:{h * size}px;top:{y}px}}
            section{{padding-top:{h * (0.045 if w == 1200 else 0.14)}px;position:relative}}
            h1{{font-size:{min(108 if w == 1200 else 150, 920 // max(1, len(title)))}px;color:#163c82;margin:24px 0}}
            footer{{position:absolute;bottom:40px;width:100%;font-size:40px;color:#285cc3}}
            body{{background:linear-gradient(#2e5fa854,transparent 75%),url(data:image/png;base64,{b64encode(spring).decode()}) 74% center/cover}}
            section,h1,footer{{color:white;text-shadow:0 3px 16px #183776}}
            footer{{background:#e486b5cc;border-radius:60px;bottom:150px;width:650px;left:215px;line-height:2.5}}
            img{{filter:drop-shadow(0 8px 20px #6a60874d)}}
            </style><img src="data:image/svg+xml;base64,{b64encode(svg).decode()}">""")
            if file != "icon.png":
                page.locator("img").evaluate("e=>e.style.display='none'")
                page.evaluate(
                    """t=>{let s=document.createElement('section');s.innerText='晴 题';
                  const h=document.createElement('h1');h.textContent=t;s.append(h);document.body.append(s)}""",
                    title,
                )
            if file == "vertical.jpg":
                page.evaluate(
                    """() => {const f=document.createElement('footer');f.textContent='选难度　·　练一组　·　看解析';document.body.append(f)}"""
                )
            page.locator("img").evaluate("e=>e.decode()")
            page.screenshot(path=out / file)
        browser.close()


def main():
    p = argparse.ArgumentParser()
    p.add_argument("folder", type=Path)
    p.add_argument("--cli", default="douyin-interact-bridge-cli")
    p.add_argument(
        "--channel",
        default=None,
        help="msedge, chrome or installed Playwright Chromium by default",
    )
    p.add_argument("--bili-only", action="store_true")
    a = p.parse_args()
    out = a.folder.resolve()
    with ZipFile(out / "bilibili.zip") as z:
        bank = json.JSONDecoder().raw_decode(
            z.read("bank.js").decode().split("=", 1)[1]
        )[0]
        title = bank["title"]
        artwork(out, title, z.read("sky.svg"), z.read("spring.png"), a.channel)
    config = {
        "bilibili": {
            "title": title,
            "slug": "qingti-" + bank["id"],
            "category": "GAME",
            "zip": "bilibili.zip",
            "icon": "icon.png",
            "cover": "cover.jpg",
        }
    }
    if not a.bili_only:
        with ZipFile(out / "douyin.zip") as z:
            other = json.JSONDecoder().raw_decode(
                z.read("main.js").decode().split("=", 1)[1]
            )[0]
            if other != bank:
                raise ValueError("两个平台的题库不一致")
        convert(out / "douyin.zip", a.cli, out / "game.zip")
        config["douyin"] = {
            "title": title,
            "zip": "game.zip",
            "cover": "vertical.jpg",
            "topics": ["刷题", title],
        }
    (out / "publish.json").write_text(
        json.dumps(config, ensure_ascii=False, indent=2), "utf8"
    )
    print(out / "publish.json")


if __name__ == "__main__":
    main()
