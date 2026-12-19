"""Build a local publish directory from selected platform exports. Never uploads."""

import argparse
import json
import re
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
            images = [
                n for n in z.namelist() if re.fullmatch(r"img/[0-9]+\.(jpg|png)", n)
            ]
            if images:
                (project / "img").mkdir()
            for name in ["index.html", "main.js", "spring.png", *images]:
                if z.getinfo(name).file_size > 64 * 1024 * 1024:
                    raise ValueError(name)
                (project / name).write_bytes(z.read(name))
        if images:
            # Treat large question sets as data so the CLI needn't traverse every
            # question and option as an individual JavaScript binding.
            js = project / "main.js"
            raw = js.read_text("utf8").removeprefix("const packaged=")
            _, end = json.JSONDecoder().raw_decode(raw)
            js.write_text(
                "const packaged=JSON.parse("
                + json.dumps(raw[:end], ensure_ascii=False)
                + ")"
                + raw[end:],
                "utf8",
            )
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


def artwork(out, title, spring, channel):
    from playwright.sync_api import sync_playwright
    from base64 import b64encode

    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel=channel)
        page = browser.new_page()
        for file, w, h in [
            ("cover.jpg", 1200, 900),
            ("vertical.jpg", 1080, 1920),
        ]:
            page.set_viewport_size(dict(width=w, height=h))
            page.set_content(f"""<style>
            body{{margin:0;overflow:hidden;background:#f6f3eb;font:bold 62px sans-serif;text-align:center;color:#285947}}
            img{{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:74% center;filter:sepia(.55) saturate(.9) hue-rotate(-24deg)}}
            section{{padding-top:{h * (0.045 if w == 1200 else 0.14)}px;position:relative}}
            h1{{font-size:{min(108 if w == 1200 else 150, 920 // max(1, len(title)))}px;color:#253f37;margin:24px 0}}
            footer{{position:absolute;bottom:40px;width:100%;font-size:40px;color:#285947}}
            body:after{{content:"";position:absolute;inset:0;background:linear-gradient(#342b1785,transparent 75%)}}
            section,h1,footer{{z-index:1;color:white;text-shadow:0 3px 16px #302516}}
            footer{{background:#a9412adc;border-radius:60px;bottom:150px;width:650px;left:215px;line-height:2.5}}
            </style><img src="data:image/png;base64,{b64encode(spring).decode()}">""")
            page.evaluate(
                """t=>{let s=document.createElement('section');s.innerText='知 晴';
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
    config = {}
    bank = None
    if (out / "bilibili.zip").exists() or a.bili_only:
        with ZipFile(out / "bilibili.zip") as z:
            bank = read_bank(z, "bank.js")
            artwork(out, bank["title"], z.read("spring.png"), a.channel)
            (out / "icon.png").write_bytes(z.read("logo.png"))
        config["bilibili"] = {
            "title": bank["title"],
            "slug": "zhiqing-" + bank["id"],
            "category": "GAME",
            "zip": "bilibili.zip",
            "icon": "icon.png",
            "cover": "cover.jpg",
        }
    if not a.bili_only and (out / "douyin.zip").exists():
        with ZipFile(out / "douyin.zip") as z:
            other = read_bank(z, "main.js")
            if bank is None:
                artwork(out, other["title"], z.read("spring.png"), a.channel)
            elif other != bank:
                raise ValueError("两个平台的题库不一致")
        convert(out / "douyin.zip", a.cli, out / "game.zip")
        config["douyin"] = {
            "title": other["title"],
            "zip": "game.zip",
            "cover": "vertical.jpg",
            "topics": ["刷题", other["title"]],
        }
    if config:
        write_config(out, config)
    parts = [] if a.bili_only else sorted(out.glob("xiaohongshu*.zip"))
    if not config and not parts:
        p.error("请选择包含目标平台 ZIP 的单个题库目录")
    for part in parts:
        folder = out / part.stem
        folder.mkdir(exist_ok=True)
        with ZipFile(part) as z:
            meta = read_bank(z, "bank.js")
            (folder / "icon.png").write_bytes(z.read("logo.png"))
        spring = Path(__file__).resolve().parents[1] / "web" / "spring.png"
        artwork(folder, meta["title"], spring.read_bytes(), a.channel)
        shutil.copyfile(part, folder / "app.zip")
        write_config(folder, {"xiaohongshu": {
            "title": meta["title"], "zip": "app.zip", "version": "1.0.0",
            "icon": "icon.png", "cover": "cover.jpg",
            "slogan": "按卷练习，随时背诵", "categories": [], "authorizations": [],
        }})


def read_bank(archive, script):
    return json.JSONDecoder().raw_decode(
        archive.read(script).decode().split("=", 1)[1]
    )[0]


def write_config(out, config):
    (out / "publish.json").write_text(
        json.dumps(config, ensure_ascii=False, indent=2), "utf8"
    )
    print(out / "publish.json")


if __name__ == "__main__":
    main()
