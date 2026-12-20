"""Stage the verified bank for go:embed without adding third-party content to Git."""
from hashlib import sha256
from pathlib import Path
import sys
from urllib.request import urlopen

revision = "45b19f495ab708391041f24786b7870824e16194"
url = f"https://raw.githubusercontent.com/guohuiyuan/go-quiz-banks/{revision}/xingce/errrc-xingce.zip"
dest = Path(__file__).resolve().parents[1] / "banks/errrc-xingce.zip"
if len(sys.argv) > 1:
    data = Path(sys.argv[1]).read_bytes()
else:
    with urlopen(url, timeout=120) as response:
        data = response.read()
if sha256(data).hexdigest() != "91a75339f34d527099d279d6cd27164be4970fe325be9d4fd374d3700f9b77ef":
    raise ValueError("Unexpected bank checksum")
dest.write_bytes(data)
print("Verified", dest)
