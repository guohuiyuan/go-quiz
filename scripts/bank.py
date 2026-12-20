"""Stage the verified bank for go:embed without adding third-party content to Git."""
from hashlib import sha256
from pathlib import Path
import sys
from urllib.request import urlopen

revision = "252e72b28cb48ba12f5e77bb68aa04e31d870f4e"
url = f"https://raw.githubusercontent.com/guohuiyuan/go-quiz-banks/{revision}/xingce/errrc-xingce.zip"
dest = Path(__file__).resolve().parents[1] / "banks/errrc-xingce.zip"
if len(sys.argv) > 1:
    data = Path(sys.argv[1]).read_bytes()
else:
    with urlopen(url, timeout=120) as response:
        data = response.read()
if sha256(data).hexdigest() != "9cddae66f8164e9c8d6736a7c940b42a04e2220b08dea50feba0638906fa2cfa":
    raise ValueError("Unexpected bank checksum")
dest.write_bytes(data)
print("Verified", dest)
