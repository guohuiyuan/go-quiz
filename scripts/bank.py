"""Stage the verified bank for go:embed without adding third-party content to Git."""
from hashlib import sha256
from pathlib import Path
import sys
from urllib.request import urlopen

revision = "fcd423416191cbe0f73328162feb492581a3aa81"
url = f"https://raw.githubusercontent.com/guohuiyuan/go-quiz-banks/{revision}/xingce/errrc-xingce.zip"
dest = Path(__file__).resolve().parents[1] / "banks/errrc-xingce.zip"
if len(sys.argv) > 1:
    data = Path(sys.argv[1]).read_bytes()
else:
    with urlopen(url, timeout=120) as response:
        data = response.read()
if sha256(data).hexdigest() != "09c565b9fc1f65701d689e95bba051726f21bb4a21751221559589ad76dd54aa":
    raise ValueError("Unexpected bank checksum")
dest.write_bytes(data)
print("Verified", dest)
