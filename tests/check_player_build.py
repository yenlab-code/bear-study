"""Verify that the current English-listening generator emits compatible player pages."""
import json
import re
import subprocess
import sys
from pathlib import Path


workspace = Path(__file__).resolve().parents[2]
english = workspace / "英語"
sys.path.insert(0, str(english / "英文聽力題庫備份" / "automation" / "scripts"))
from build_audio import render_player  # noqa: E402


def get_json(html, pattern):
    return json.loads(re.search(pattern, html).group(1))


output = Path(sys.argv[1])
output.mkdir(parents=True, exist_ok=True)
for volume in ("L001", "L150"):
    original = (english / "英聽練習網站" / (volume + ".html")).read_text(encoding="utf-8")
    bank = get_json(original, r'<script id="bank-data" type="application/json">(.+?)</script>')
    audio = get_json(original, r"const AUDIO_BASE = ([^;]+);")
    result = render_player(bank, audio, home="./").decode("utf-8")
    assert get_json(result, r'<script id="bank-data" type="application/json">(.+?)</script>') == bank
    assert get_json(result, r"const AUDIO_BASE = ([^;]+);") == audio
    assert "connectPlayer(BANK, renderFamilySync)" in result
    assert "開始" in result
    script = re.search(r"<script>\s*([\s\S]+?)</script>", result).group(1)
    subprocess.run(["node", "--input-type=module", "--check"], input=script, encoding="utf-8", check=True)
    (output / (volume + ".html")).write_text(result, encoding="utf-8")
    print(f"{volume}: original questions and audio paths match, generated JavaScript parses")
