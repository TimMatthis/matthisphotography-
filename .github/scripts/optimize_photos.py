"""Shrink published photos for the web before deploying.

Runs in GitHub Actions on every push. Every JPEG in photos/img is resized so
its long edge is at most MAX_EDGE and re-saved at QUALITY (which also drops
embedded metadata such as GPS). photos/manifest.json gets the new sizes.
The repository itself is not changed: only the deployed copy is.
"""
import json
import pathlib
import sys

from PIL import Image, ImageOps

MAX_EDGE = 2400
QUALITY = 84

root = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else ".")
img_dir = root / "photos" / "img"
sizes = {}
for f in sorted(img_dir.glob("*.jpg")):
    before = f.stat().st_size
    with Image.open(f) as im:
        im = ImageOps.exif_transpose(im).convert("RGB")
        im.thumbnail((MAX_EDGE, MAX_EDGE), Image.LANCZOS)
        icc = im.info.get("icc_profile")
        im.save(f, "JPEG", quality=QUALITY, optimize=True, progressive=True, icc_profile=icc)
        sizes["photos/img/" + f.name] = im.size
    print(f"{f.name}: {before/1e6:.2f} MB -> {f.stat().st_size/1e6:.2f} MB {sizes['photos/img/' + f.name]}")

mf = root / "photos" / "manifest.json"
data = json.loads(mf.read_text(encoding="utf-8"))

def fix(p):
    if p and p.get("src") in sizes:
        p["w"], p["h"] = sizes[p["src"]]

for p in data.get("featured", []):
    fix(p)
for g in data.get("galleries", []):
    fix(g.get("cover"))
    for p in g.get("photos", []):
        fix(p)
mf.write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
