import html
import re
import urllib.request
from pathlib import Path

URLS = [
    "https://www.51test.net/show/9966754.html",
    "https://m.51test.net/show/9078776.html",
    "https://www.51test.net/show/9592898.html",
]

out = []
for url in URLS:
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    data = urllib.request.urlopen(req, timeout=30).read()
    text = None
    for enc in ("gb18030", "gbk", "utf-8"):
        try:
            text = data.decode(enc)
            break
        except Exception:
            continue
    if text is None:
        continue
    body = re.sub(r"<script.*?</script>|<style.*?</style>", "", text, flags=re.S)
    body = re.sub(r"<[^>]+>", "\n", body)
    body = html.unescape(body)
    body = re.sub(r"\n\s*\n+", "\n", body)
    out.append(f"===== {url} =====\n{body[:20000]}\n")

path = Path(__file__).resolve().parent.parent / "reference" / "chinese-unit1-source.txt"
path.write_text("\n".join(out), encoding="utf-8")
print(path)
print("\n".join(out)[:4000])
