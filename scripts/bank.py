"""Stage the verified bank for go:embed without adding third-party content to Git."""
from hashlib import sha256
from pathlib import Path
import sys
from urllib.request import urlopen

revision = "bcb30cae5869ffab3572dfa00990baa95a54a2df"
url = f"https://raw.githubusercontent.com/guohuiyuan/go-quiz-banks/{revision}/xingce/errrc-xingce.zip"
dest = Path(__file__).resolve().parents[1] / "banks/errrc-xingce.zip"
if len(sys.argv) > 1:
    data = Path(sys.argv[1]).read_bytes()
else:
    with urlopen(url, timeout=120) as response:
        data = response.read()
if sha256(data).hexdigest() != "043634064fb0f661c3978ebc9fa0eefde7583105f30de7b48dcbf05ea9a64ee2":
    raise ValueError("Unexpected bank checksum")
dest.write_bytes(data)
print("Verified", dest)
