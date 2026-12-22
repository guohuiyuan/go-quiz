"""Generate isolated fixtures in the test's temporary directory."""
import json
import subprocess


def seed_test(args, root):
    for key, title, scores in (
        ("third", "大学计算机复试资料综合练习精选题库", [950, 1050, 1150, 1250]),
        ("other", "多选测试", [1000, 1100, 1230]),
        ("fixture", "临时测试", [880] + [1300] * 9 + [1800, 2180]),
    ):
        questions = [
            dict(id=f"q{i}", section="代数", stem=f"模拟题 {i}", rating=score,
                 options=list("甲乙丙丁"), explanation="测试解析",
                 answer="BC" if key == "other" else "D" if i == 2 else "C")
            for i, score in enumerate(scores, 1)
        ]
        if key == "third":
            for q, section in zip(questions, [
                "集合论与图论 · 第 1 讲 集合与幂集",
                "集合论与图论 · 第 2 讲 二元关系",
                "数据库系统原理与应用综合测试" * 4,
                "算法设计 · 动态规划",
            ]):
                q["section"] = section
                q["ocrSource"] = "离散数学 第1册.pdf" if section.startswith("集合") else "综合题.png"
        path = root / (key + ".json")
        path.write_text(json.dumps(dict(id=key, title=title, source="test",
                            license="test", questions=questions)), encoding="utf8")
        subprocess.run([*args, "-import", path], check=True)


def check_checkbox_layout(page, selector):
    """The checkbox box must stay beside the label, even in narrow dialogs."""
    original = page.viewport_size
    boxes = page.locator(selector)
    boxes.first.wait_for(state="visible")
    try:
        for width in (320, 390, 768, 1180):
            page.set_viewport_size({"width": width, "height": original["height"]})
            issues = boxes.evaluate_all("""boxes => boxes.flatMap(box => {
                const label = box.closest('label'), b = box.getBoundingClientRect();
                const r = label.getBoundingClientRect();
                const caption = document.createRange();
                caption.selectNodeContents(box.nextElementSibling || box.nextSibling);
                const gap = caption.getBoundingClientRect().left - b.right;
                if (b.width >= 16 && b.width <= 22 && b.height === b.width &&
                    b.left - r.left <= 14 && gap >= 4 && gap <= 14 &&
                    Math.abs(b.top + b.height/2 - (r.top + r.height/2)) <= 2 &&
                    label.scrollWidth <= label.clientWidth + 1 && r.right <= innerWidth + 1)
                    return [];
                return [{id: box.id || box.value, width: b.width, gap, left: b.left-r.left}];
            })""")
            assert not issues, (width, selector, issues[:3])
    finally:
        page.set_viewport_size(original)
