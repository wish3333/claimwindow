#!/usr/bin/env python3
"""Generate the icon set and the social card from code, so the brand can be
regenerated instead of redrawn.

    python3 tools/make-assets.py

Writes icons/icon{16,32,48,128,512}.png and og.png next to the site files.
"""
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
ICONS = ROOT / "icons"
BRAND = (15, 118, 110, 255)
BRAND_LIGHT = (94, 234, 212, 255)
INK = (15, 23, 42, 255)
WHITE = (255, 255, 255, 255)

FONT_BOLD = "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf"
FONT_REG = "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf"


def icon(size: int = 512, detail=None) -> Image.Image:
    """A teal tile with a bold check.

    Small sizes drop the window frame: at 16px the frame and the check merge
    into a grey smudge, while a single thick check stays readable.
    """
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    r = int(size * 0.22)
    d.rounded_rectangle([0, 0, size - 1, size - 1], radius=r, fill=BRAND)

    if detail is None:
        detail = size > 32
    if detail:
        pad = int(size * 0.20)
        d.rounded_rectangle(
            [pad, int(size * 0.16), size - pad, size - int(size * 0.14)],
            radius=int(size * 0.07), outline=WHITE, width=max(2, int(size * 0.045))
        )
        d.line(
            [(pad, int(size * 0.31)), (size - pad, int(size * 0.31))],
            fill=WHITE, width=max(2, int(size * 0.035))
        )
        pts = [
            (int(size * 0.33), int(size * 0.50)),
            (int(size * 0.45), int(size * 0.62)),
            (int(size * 0.68), int(size * 0.40)),
        ]
        stroke = int(size * 0.075)
        dot = int(size * 0.037)
    else:
        pts = [
            (int(size * 0.24), int(size * 0.52)),
            (int(size * 0.43), int(size * 0.72)),
            (int(size * 0.77), int(size * 0.30)),
        ]
        stroke = max(2, int(size * 0.15))
        dot = max(1, int(size * 0.075))

    d.line(pts, fill=WHITE, width=stroke, joint="curve")
    for x, y in pts:
        d.ellipse([x - dot, y - dot, x + dot, y + dot], fill=WHITE)
    return img


def social_card() -> Image.Image:
    W, H = 1200, 630
    img = Image.new("RGB", (W, H), INK)
    d = ImageDraw.Draw(img)

    # Soft vertical wash so the card is not a flat rectangle.
    for i in range(H):
        t = i / H
        d.line([(0, i), (W, i)], fill=(int(15 + 8 * (1 - t)), int(23 + 30 * (1 - t) * 0.6), int(42 + 26 * (1 - t) * 0.5)))

    # Panel on the right.
    d.rounded_rectangle([790, 60, 1140, 570], radius=30, fill=(12, 74, 69))

    f_label = ImageFont.truetype(FONT_BOLD, 24)
    f_h1 = ImageFont.truetype(FONT_BOLD, 62)
    f_h2 = ImageFont.truetype(FONT_BOLD, 76)
    f_sub = ImageFont.truetype(FONT_REG, 29)
    f_small = ImageFont.truetype(FONT_REG, 23)
    f_tiny = ImageFont.truetype(FONT_BOLD, 19)
    f_num = ImageFont.truetype(FONT_BOLD, 56)
    f_plus = ImageFont.truetype(FONT_BOLD, 26)

    d.text((76, 66), "CLAIMWINDOW  \u00b7  2026 FBA FEES", font=f_label, fill=BRAND_LIGHT)
    d.text((76, 132), "The rate card says", font=f_h1, fill=(203, 213, 225))
    d.text((76, 202), "$4.60.", font=f_h2, fill=WHITE)
    d.text((76, 306), "You pay", font=f_h1, fill=(203, 213, 225))
    d.text((76, 376), "$5.06.", font=f_h2, fill=BRAND_LIGHT)
    d.text((76, 496), "3.5% fuel surcharge plus the holiday peak,", font=f_sub, fill=(148, 163, 184))
    d.text((76, 532), "worked out per unit.", font=f_sub, fill=(148, 163, 184))
    d.text((76, 584), "Free calculator \u00b7 no signup \u00b7 nothing uploaded", font=f_small, fill=(100, 116, 139))

    # Panel content: three stacked readings.
    rows = [
        ("RATE CARD", "$4.60", "1 lb large standard, $10\u2013$50", None),
        ("TODAY, WITH 3.5%", "$4.76", "surcharge on the fee", "+3.5%"),
        ("HOLIDAY PEAK", "$5.06", "Oct 15 \u2013 Jan 14, plus fuel", None),
    ]
    y = 96
    for i, (label, value, note, plus) in enumerate(rows):
        if i:
            d.line([(822, y), (1108, y)], fill=(24, 112, 104), width=2)
            y += 22
        d.text((822, y), label, font=f_tiny, fill=(153, 246, 228))
        d.text((822, y + 26), value, font=f_num, fill=WHITE)
        if plus:
            d.text((1000, y + 40), plus, font=f_plus, fill=BRAND_LIGHT)
        d.text((822, y + 92), note, font=f_small, fill=(148, 163, 184))
        y += 140

    mark = icon(52)
    img.paste(mark, (1064, 576), mark)
    return img


def main() -> None:
    ICONS.mkdir(exist_ok=True)
    icon(1024).save(ICONS / "icon512.png")
    for size in (128, 48, 32, 16):
        # Draw at 4x and downsample, so the simplified small-size design still
        # gets smooth edges.
        icon(size * 4, detail=size > 32).resize((size, size), Image.LANCZOS).save(ICONS / f"icon{size}.png")
    card = social_card()
    card.save(ROOT / "og.png", optimize=True)
    print("wrote", ", ".join(str(p.relative_to(ROOT)) for p in sorted(ICONS.glob("*.png"))), "and og.png")


if __name__ == "__main__":
    main()
