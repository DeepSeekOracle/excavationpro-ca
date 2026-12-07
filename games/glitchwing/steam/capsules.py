"""Compose the Steam capsule set from captured game art.

    python steam/capsules.py

Layers: clean key art (steam/store/art/hub-clean.png), the game's own pixel wordmark keyed out of the
hub capture, and text set in Bahnschrift. Steam slot sizes are in the filenames.

These are production-shaped placeholders: replacement art drops in without moving a pixel of layout.
"""
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

HERE = Path(__file__).resolve().parent
SHOTS = HERE / "store" / "screenshots"
ART = HERE / "store" / "art"
OUT = HERE / "store" / "capsules"
OUT.mkdir(parents=True, exist_ok=True)

FONT_BOLD = r"C:\Windows\Fonts\bahnschrift.ttf"
WORDMARK_BOX = (70, 197, 610, 277)   # in 01-hub.png (1920x1080)
ACCENT = (255, 179, 71)
WHITE = (237, 244, 251)
TAG = "ONE JET. ONE DESERT. NO SECOND CHANCE."


def wordmark() -> Image.Image:
    hub = Image.open(SHOTS / "01-hub.png").convert("RGB")
    crop = hub.crop(WORDMARK_BOX).convert("L")
    # steep key: glyphs (near-white) stay, dusk sky goes to zero
    mask = crop.point(lambda v: 0 if v < 150 else min(255, int((v - 150) * 4.6)))
    layer = Image.new("RGBA", crop.size, (*WHITE, 0))
    layer.putalpha(mask)
    bbox = mask.getbbox()
    return layer.crop(bbox) if bbox else layer


def cover(img: Image.Image, w: int, h: int, focus=(0.5, 0.5)) -> Image.Image:
    scale = max(w / img.width, h / img.height)
    r = img.resize((round(img.width * scale), round(img.height * scale)), Image.LANCZOS)
    left = round((r.width - w) * focus[0])
    top = round((r.height - h) * focus[1])
    return r.crop((left, top, left + w, top + h))


def shade(img: Image.Image, amount: float, side: str | None = None) -> Image.Image:
    w, h = img.size
    if side:
        grad = Image.new("L", (w, 1))
        for x in range(w):
            t = x / max(1, w - 1)
            f = 1 - t if side == "left" else t
            grad.putpixel((x, 0), int(255 * amount * (1.0 - 0.75 * f)))
        veil = grad.resize((w, h))
    else:
        veil = Image.new("L", (w, h), int(255 * amount))
    return Image.composite(Image.new("RGB", (w, h), (4, 8, 13)), img, veil)


def text_width(font, text, tracking):
    d = ImageDraw.Draw(Image.new("RGB", (1, 1)))
    return sum(d.textlength(c, font=font) + tracking for c in text) - tracking


def draw_tracked(img, xy, text, size, fill=WHITE, tracking_ratio=0.32, max_w=None):
    """Draw letterspaced text, shrinking the size until it fits max_w."""
    x, y = xy
    d = ImageDraw.Draw(img)
    while size > 8:
        f = ImageFont.truetype(FONT_BOLD, size)
        tr = size * tracking_ratio
        w = text_width(f, text, tr)
        if max_w is None or w <= max_w:
            break
        size -= 1
    for ch in text:
        d.text((x, y), ch, font=f, fill=fill)
        x += d.textlength(ch, font=f) + tr
    return size


def logo_at(img, width, xy):
    lg = wordmark()
    s = width / lg.width
    lg = lg.resize((round(lg.width * s), round(lg.height * s)), Image.LANCZOS)
    img.paste(lg, xy, lg)


def capsule(size, art, focus, logo_w, logo_xy, sub=None, tag=None, side="left", amount=0.5,
            margin=30, name="out.png"):
    w, h = size
    img = shade(cover(Image.open(art), w, h, focus), amount, side=side)
    logo_at(img, logo_w, logo_xy)
    if sub:
        size_px, xy = sub
        draw_tracked(img, xy, "JET FIGHTER", size_px, WHITE, 0.34, max_w=w - margin * 2)
    if tag:
        size_px, xy = tag
        draw_tracked(img, xy, TAG, size_px, ACCENT, 0.18, max_w=w - margin * 2)
    img.save(OUT / name)
    print(name, img.size)


ART_HUB = ART / "hub-clean.png"

# main capsule — airfield, wordmark left
capsule((616, 353), ART_HUB, (0.62, 0.5), 360, (40, 118), (40, (44, 224)), (14, (46, 268)),
        amount=0.52, name="main_capsule_616x353.png")

# header — tighter crop on the runway/tower
capsule((460, 215), ART_HUB, (0.66, 0.46), 290, (28, 62), (30, (30, 122)),
        amount=0.55, name="header_capsule_460x215.png")

# small capsule — wordmark only
capsule((231, 87), ART_HUB, (0.6, 0.45), 196, (16, 22), None, None,
        amount=0.62, name="small_capsule_231x87.png")

# library capsule — vertical, sunset on the left half
capsule((600, 900), ART_HUB, (0.52, 0.42), 500, (50, 120), (54, (52, 672)), (17, (54, 742)),
        amount=0.42, name="library_capsule_600x900.png")

# vertical capsule (374×448)
capsule((374, 448), ART_HUB, (0.58, 0.4), 320, (24, 76), (38, (26, 300)),
        amount=0.48, name="vertical_capsule_374x448.png")

# library hero — 3840×1240, wordmark left on the same scene
hero = shade(cover(Image.open(ART_HUB), 3840, 1240, (0.62, 0.5)), 0.46, side="left")
logo_at(hero, 1450, (150, 430))
draw_tracked(hero, (156, 668), "JET FIGHTER", 92, WHITE, 0.34, max_w=2000)
draw_tracked(hero, (160, 806), TAG, 32, ACCENT, 0.18, max_w=2200)
hero.save(OUT / "library_hero_3840x1240.png")
print("library_hero_3840x1240.png", hero.size)

# library logo — transparent, wordmark + subtitle only
logo = Image.new("RGBA", (1280, 720), (0, 0, 0, 0))
logo_at(logo, 1080, (100, 205))
draw_tracked(logo, (104, 452), "JET FIGHTER", 96, WHITE, 0.34, max_w=1100)
logo.save(OUT / "library_logo_1280x720.png")
print("library_logo_1280x720.png", logo.size)
