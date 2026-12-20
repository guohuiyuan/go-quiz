"""Generate isolated fixtures in the test's temporary directory."""
import json
import subprocess


def seed_test(args, root):
    for key, title, scores in (
        ("third", "初中语数英精选", [950, 1050]),
        ("other", "多选测试", [1000, 1100, 1230]),
        ("fixture", "临时测试", [880] + [1300] * 9 + [1800, 2180]),
    ):
        questions = [
            dict(id=f"q{i}", section="代数", stem=f"模拟题 {i}", rating=score,
                 options=list("甲乙丙丁"), explanation="测试解析",
                 answer="BC" if key == "other" else "D" if i == 2 else "C")
            for i, score in enumerate(scores, 1)
        ]
        path = root / (key + ".json")
        path.write_text(json.dumps(dict(id=key, title=title, source="test",
                            license="test", questions=questions)), encoding="utf8")
        subprocess.run([*args, "-import", path], check=True)
