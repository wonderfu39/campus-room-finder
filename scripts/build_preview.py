"""Build the GitHub Pages preview, also usable by opening index.html from disk."""

import argparse
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile

ROOT = Path(__file__).resolve().parents[1]
WEB = ROOT / "web"


def build(output):
    pnpm = shutil.which("pnpm")
    if not pnpm:
        raise SystemExit("Install pnpm and run pnpm --dir web install --frozen-lockfile first.")
    media = ROOT / "docs/media"
    movie = media / "multi-role.mp4"
    if not movie.is_file():
        raise SystemExit(f"Missing demonstration video: {movie}")

    subprocess.run([sys.executable, "scripts/export_demo.py"], cwd=WEB, check=True)
    with tempfile.TemporaryDirectory(prefix="roomfinder-preview-") as temporary:
        dist = Path(temporary)
        subprocess.run(
            [pnpm, "run", "build", "--outDir", str(dist), "--emptyOutDir"],
            cwd=WEB, env={**os.environ, "VITE_DEMO": "true"}, check=True,
        )
        # A file: URL cannot import browser ES modules. The preview-only Vite
        # build emits one classic script. Insert it after the Vue mount point.
        markup = (dist / "index.html").read_text(encoding="utf-8")
        script_tag, = re.findall(r'<script\b[^>]*src="[^"]+"[^>]*></script>', markup)
        style_tag, = re.findall(r'<link\b[^>]*rel="stylesheet"[^>]*>', markup)
        js_path = re.search(r'src="([^"]+)"', script_tag).group(1)
        css_path = re.search(r'href="([^"]+)"', style_tag).group(1)
        script = (dist / js_path).read_text(encoding="utf-8")
        styles = (dist / css_path).read_text(encoding="utf-8")
        script = re.sub(r"</script", lambda _: r"<\/script", script, flags=re.IGNORECASE)
        markup = markup.replace(script_tag, "").replace(style_tag, f"<style>{styles}</style>")
        markup = markup.replace("</body>", f"<script>{script}</script>\n</body>")

    output.mkdir(parents=True, exist_ok=True)
    (output / "media").mkdir(exist_ok=True)
    for source in [movie, media / "poster.jpg"]:
        if source.is_file():
            shutil.copyfile(source, output / "media" / source.name)
    (output / "index.html").write_text(markup, encoding="utf-8")
    print(f"Preview: {output / 'index.html'}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path, help="destination for index.html and media/")
    build(parser.parse_args().output.resolve())
