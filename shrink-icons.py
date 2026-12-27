# Joins the downloads into one picture sheet for the planner.
#   Parts:    python3 shrink-icons.py <folder get-icons.mjs filled>
#   Machines: python3 shrink-icons.py <folder get-machines.mjs filled> machines
# Writes the sheet (.webp), its order (src/*.json) and the originals (*-full/).
import json, pathlib, sys
from PIL import Image

name = sys.argv[2] if len(sys.argv) > 2 else "icons"
COLS, CELL, PAD = {"icons": (13, 120, 3), "machines": (6, 160, 2)}[name]
src, here = pathlib.Path(sys.argv[1]), pathlib.Path(__file__).resolve().parent
(here / f"{name}-full").mkdir(exist_ok=True)
files = json.loads((src / "files.json").read_text())
order = sorted(files)
sheet = Image.new("RGBA", (COLS * CELL, -(-len(order) // COLS) * CELL), (0, 0, 0, 0))
for k, item in enumerate(order):
    im = Image.open(src / f"{item}.img").convert("RGBA")
    im.save(here / f"{name}-full" / files[item].get("file", f"{item}.png"))
    im = im.crop(im.getchannel("A").getbbox())
    im.thumbnail((CELL - 2 * PAD, CELL - 2 * PAD), Image.LANCZOS)
    sheet.paste(im, (k % COLS * CELL + (CELL - im.width) // 2, k // COLS * CELL + (CELL - im.height) // 2))
sheet.save(here / f"{name}.webp", quality=84, method=6)
(here / f"src/{name}.json").write_text(json.dumps(order))
