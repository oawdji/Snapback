"""Generate Snapback extension icons (clock motif) into public/icons/."""
import os
from PIL import Image, ImageDraw

SIZES = [16, 32, 48, 128]
BG = (26, 27, 38, 255)      # #1a1b26
FG = (125, 207, 255, 255)   # #7dcfff


def make_icon(size: int) -> Image.Image:
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.rounded_rectangle([0, 0, size - 1, size - 1], radius=max(2, size // 5), fill=BG)

    m = size * 0.22
    box = [m, m, size - m, size - m]
    w = max(1, round(size / 24))
    d.ellipse(box, outline=FG, width=w)

    cx = cy = size / 2
    d.line([cx, cy, cx, m + size * 0.12], fill=FG, width=w)          # minute hand
    d.line([cx, cy, cx + size * 0.17, cy + size * 0.09], fill=FG, width=w)  # hour hand
    r = max(1, size / 16)
    d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=FG)
    return img


def main() -> None:
    out_dir = os.path.join("public", "icons")
    os.makedirs(out_dir, exist_ok=True)
    for s in SIZES:
        path = os.path.join(out_dir, f"icon-{s}.png")
        make_icon(s).save(path)
        print(f"wrote {path}")


if __name__ == "__main__":
    main()
