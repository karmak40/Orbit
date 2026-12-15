"""
Generates every app icon / splash asset from one parametric drawing of the
Orbit mark — the same composition as the animated launch splash
(src/ui/Splash.tsx): dark night backdrop, coral glow, a gold outer orbit and a
coral inner orbit each carrying a dot, and a coral→gold core.

Run from the repo root:  python scripts/generate-icons.py
Needs Pillow + numpy. Shapes are drawn as analytic signed-distance fields, so
edges are anti-aliased at any size without supersampling.

Outputs (assets/):
  icon.png                      1024  iOS / generic icon, opaque (App Store rejects alpha)
  android-icon-foreground.png   1024  adaptive foreground, mark inside the 66/108 safe zone
  android-icon-background.png   1024  adaptive background, night gradient
  android-icon-monochrome.png   1024  Android 13+ themed icon (single colour, alpha only)
  splash-icon.png               1024  native splash image, matches Splash.tsx's first frame
  favicon.png                     48  web
store/play-icon-512.png          512  Google Play listing icon
"""
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
ASSETS = ROOT / "assets"
STORE = ROOT / "store"

# Colours — the design's own tokens (src/ui/theme.ts).
INK = (0x24, 0x1F, 0x1B)       # color.ink / nightGradient end
INK_SOFT = (0x3A, 0x33, 0x2C)  # nightGradient start
CORAL = (0xD8, 0x5A, 0x4A)     # color.coral
GOLD = (0xC8, 0x91, 0x2F)      # color.gold
GOLD_LIGHT = (0xE0, 0xB2, 0x5A)  # color.goldLight
WHITE = (0xFF, 0xFF, 0xFF)


def grid(size):
    y, x = np.mgrid[0:size, 0:size].astype(np.float64) + 0.5
    return x, y


def coverage(sdf):
    """Signed distance in pixels (negative = inside) → 0..1 anti-aliased coverage."""
    return np.clip(0.5 - sdf, 0.0, 1.0)


def over(dst, rgb, alpha):
    """Composite a flat/array colour with per-pixel alpha over an RGBA float image."""
    rgb = np.broadcast_to(np.asarray(rgb, dtype=np.float64) / 255.0, dst[..., :3].shape)
    a = alpha[..., None]
    out_a = a + dst[..., 3:4] * (1 - a)
    out_rgb = np.where(out_a > 0, (rgb * a + dst[..., :3] * dst[..., 3:4] * (1 - a)) / np.maximum(out_a, 1e-9), 0)
    dst[..., :3] = out_rgb
    dst[..., 3:4] = out_a


def lerp(c0, c1, t):
    c0 = np.asarray(c0, dtype=np.float64)
    c1 = np.asarray(c1, dtype=np.float64)
    return c0 + (c1 - c0) * t[..., None]


def night_background(img, size):
    """Radial gradient like Splash.tsx: #3a332c at (50%, 35%) → #241f1b by 70% of r=85%."""
    x, y = grid(size)
    d = np.hypot(x - 0.5 * size, y - 0.35 * size) / (0.85 * size)
    t = np.clip(d / 0.70, 0, 1)
    over(img, lerp(INK_SOFT, INK, t), np.ones((size, size)))


def mark(img, size, box, *, style="icon", mono=None):
    """
    Draws the mark centred, scaled so the splash's 150-pt orbit box spans `box`
    (fraction of `size`). style="icon" thickens strokes and dots so the mark
    reads at launcher sizes; style="splash" keeps Splash.tsx's exact hairlines.
    `mono` draws every part as that one solid colour (themed icon).
    """
    x, y = grid(size)
    c = size / 2
    unit = box * size / 150.0  # one splash point, in pixels
    dist = np.hypot(x - c, y - c)

    if style == "splash":
        outer_r, inner_r = 61 * unit, 43 * unit
        stroke = 1.0 * unit
        gold_dot, coral_dot = 4 * unit, 3 * unit
        outer_alpha, inner_alpha = 0.35, 0.40
        gold_angle, coral_angle = 90.0, 270.0  # first frame: gold on top, coral at the bottom
        glow_alpha = 0.5
    else:
        outer_r, inner_r = 60 * unit, 42 * unit
        stroke = 3.2 * unit
        gold_dot, coral_dot = 7.5 * unit, 6.0 * unit
        outer_alpha, inner_alpha = 0.80, 0.85
        gold_angle, coral_angle = 40.0, 220.0  # mid-orbit, on the core's gradient diagonal
        glow_alpha = 0.85
    core_r = 28 * unit

    def dot(angle_deg, radius_on, r):
        a = np.radians(angle_deg)
        cx, cy = c + radius_on * np.cos(a), c - radius_on * np.sin(a)
        return coverage(np.hypot(x - cx, y - cy) - r)

    def ring(r):
        return coverage(np.abs(dist - r) - stroke / 2)

    if mono is not None:
        cov = np.maximum.reduce([
            ring(outer_r), ring(inner_r),
            dot(gold_angle, outer_r, gold_dot), dot(coral_angle, inner_r, coral_dot),
            coverage(dist - core_r),
        ])
        over(img, mono, cov)
        return

    # Glow: coral, 0.35 → 0 by 65% of the box radius (Splash.tsx "glow").
    g = np.clip(1 - (dist / (75 * unit)) / 0.65, 0, 1)
    over(img, CORAL, 0.35 * glow_alpha * g ** 1.6)

    over(img, GOLD, outer_alpha * ring(outer_r))
    over(img, CORAL, inner_alpha * ring(inner_r))
    over(img, GOLD_LIGHT, dot(gold_angle, outer_r, gold_dot))
    over(img, CORAL, dot(coral_angle, inner_r, coral_dot))

    # Core: linear coral → gold, top-left to bottom-right.
    t = np.clip(((x - (c - core_r)) + (y - (c - core_r))) / (4 * core_r), 0, 1)
    over(img, lerp(CORAL, GOLD, t), coverage(dist - core_r))


def blank(size):
    return np.zeros((size, size, 4), dtype=np.float64)


def save(img, path, *, opaque=False, size=None):
    arr = np.round(np.clip(img, 0, 1) * 255).astype(np.uint8)
    im = Image.fromarray(arr, "RGBA")
    if size:
        im = im.resize((size, size), Image.LANCZOS)
    if opaque:
        im = im.convert("RGB")
    path.parent.mkdir(parents=True, exist_ok=True)
    im.save(path, optimize=True)
    print(f"{path.relative_to(ROOT)}  {im.size[0]}x{im.size[1]} {im.mode}")


def main():
    S = 1024

    # iOS / generic icon: full-bleed night backdrop, mark at ~73% diameter.
    icon = blank(S)
    night_background(icon, S)
    mark(icon, S, box=0.90)
    save(icon, ASSETS / "icon.png", opaque=True)
    save(icon, STORE / "play-icon-512.png", size=512)
    save(icon, ASSETS / "favicon.png", size=48)

    # Android adaptive: the launcher mask may crop to a 66/108 circle (r ≈ 0.306),
    # so the whole mark — outer ring plus its dot — stays inside r ≈ 0.28,
    # with a little margin for launchers that crop tighter.
    fg = blank(S)
    mark(fg, S, box=0.62)
    save(fg, ASSETS / "android-icon-foreground.png")

    bg = blank(S)
    night_background(bg, S)
    save(bg, ASSETS / "android-icon-background.png", opaque=True)

    mono = blank(S)
    mark(mono, S, box=0.62, mono=WHITE)
    save(mono, ASSETS / "android-icon-monochrome.png")

    # Native splash: identical to Splash.tsx's first frame, so the hand-off from
    # the OS splash to the animated one doesn't jump. app.json's imageWidth is
    # 150, the same as Splash.tsx's ORBIT_BOX, so the box spans the whole image.
    splash = blank(S)
    mark(splash, S, box=1.0, style="splash")
    save(splash, ASSETS / "splash-icon.png")


if __name__ == "__main__":
    main()
