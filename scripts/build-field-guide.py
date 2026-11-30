"""Render the canonical crew guide into FireLine's cached app module."""
import json
import subprocess
from pathlib import Path

root = Path(__file__).resolve().parent.parent
source = (root / "CREW-GUIDE.md").read_text(encoding="utf-8")
# The in-app dialog already supplies the page title.
content = source.partition("\n")[2]
html = subprocess.run(
    ["pandoc", "--from=commonmark", "--to=html", "--shift-heading-level-by=1"],
    input=content,
    text=True,
    capture_output=True,
    check=True,
).stdout
deploy_root = root / "dist" if (root / "dist/index.html").is_file() else root
(deploy_root / "field-guide.mjs").write_text(
    "// Generated from CREW-GUIDE.md by scripts/build-field-guide.py.\n"
    "export const fieldGuide = " + json.dumps(html, ensure_ascii=False) + ";\n",
    encoding="utf-8",
)
