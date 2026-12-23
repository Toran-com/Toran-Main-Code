"""Builds Toran's two icon sheets, assets/icons.svg (the ones most pages
show, in COMMON) and assets/icons-more.svg (the rest), from Phosphor (MIT,
phosphoricons.com), a professional icon family, plus three it doesn't have,
drawn to match: a diya, a dholak and a mandir. Used by components/icon.tsx.

To add an icon: put it in ICONS below (its Phosphor name and weight), then

    npm pack @phosphor-icons/core@2.1.1 && tar xzf phosphor-icons-core-*.tgz
    python3 scripts/build-icons.py package/assets

and add its name to components/icon.tsx (the test compares them). Coordinates are
rounded to whole points on Phosphor's 256 grid: a tenth of a pixel on a
phone.
"""

import pathlib
import re
import subprocess
import sys
import tempfile

ROOT = pathlib.Path(__file__).resolve().parent.parent
D, B, F = "duotone", "bold", "fill"

ICONS = {
    # The kinds of event.
    "aarti": ("bell", D),
    "katha": ("book-open-text", D),
    "class": ("graduation-cap", D),
    "youth": ("users-three", D),
    "seva": ("hand-heart", D),
    "community": ("cooking-pot", D),
    "lotus": ("flower-lotus", D),
    # Places and times.
    "pin": ("map-pin", D),
    "map": ("map-trifold", D),
    "calendar": ("calendar-dots", D),
    "calendar-add": ("calendar-plus", D),
    "clock": ("clock", D),
    "morning": ("sun-horizon", D),
    "sun": ("sun", D),
    "moon": ("moon-stars", D),
    "locate": ("crosshair-simple", D),
    # At the mandir.
    "heart": ("heart", D),
    "parking": ("car-profile", D),
    "shoes": ("sneaker", D),
    "prasad": ("bowl-food", D),
    "children": ("baby", D),
    "cleaning": ("broom", D),
    "welcome": ("hand-waving", D),
    "clothes": ("t-shirt", D),
    "eye": ("eye", D),
    "camera": ("camera", D),
    # You.
    "bookmark": ("bookmark-simple", D),
    "follow": ("bell-ringing", D),
    "following": ("bell-ringing", F),
    "user": ("user-circle", D),
    "gear": ("gear-six", D),
    "list": ("list-bullets", D),
    # Doing things.
    "search": ("magnifying-glass", B),
    "menu": ("list", B),
    "close": ("x", B),
    "plus": ("plus", B),
    "check": ("check", B),
    "right": ("caret-right", B),
    "left": ("caret-left", B),
    "down": ("caret-down", B),
    "arrow-down": ("arrow-down", B),
    "filter": ("sliders-horizontal", B),
    "more": ("dots-three", B),
    "stop": ("stop", F),
    "speaker": ("speaker-high", D),
    "phone": ("phone", D),
    "globe": ("globe", D),
    "video": ("play-circle", D),
    "link": ("link", B),
    "whatsapp": ("whatsapp-logo", D),
    "share": ("share-network", D),
    "help": ("question", D),
    "warning": ("warning", D),
    "undo": ("arrow-counter-clockwise", B),
    # Committees and the admin area.
    "message": ("chat-text", D),
    "write": ("pencil-simple-line", D),
    "table": ("table", D),
    "mail": ("envelope-simple", D),
    "send": ("paper-plane-tilt", D),
    "website": ("browser", D),
    "document": ("file-text", D),
    "print": ("printer", D),
    "megaphone": ("megaphone", D),
    "done": ("list-checks", D),
    "grid": ("squares-four", D),
    "inbox": ("tray", D),
    "copy": ("copy", D),
    "language": ("translate", D),
    "chart": ("chart-bar", D),
    "target": ("target", D),
    "pulse": ("pulse", B),
}

# On the header, the bar along the bottom, the home page or What's on: kept
# apart so a visitor's first page doesn't wait for the committee's icons.
COMMON = """festival mandir bhajan aarti katha class youth seva community lotus
pin calendar bookmark search menu close user right left check plus list map
filter""".split()

LINE = 'fill="none" stroke="currentColor" stroke-width="16" stroke-linecap="round" stroke-linejoin="round"'
BOWL = "M24 128c0 50 42 84 92 84 58 0 98-40 120-104-30 16-64 20-100 20z"
DRUM = "M64 70c40-22 88-22 128 0 22 30 22 86 0 116-40 22-88 22-128 0z"
SPIRE = "M80 208v-36c0-48 28-68 36-100h24c8 32 36 52 36 100v36z"
OWN = {
    "festival": (BOWL, f'<path d="{BOWL}M196 24c18 22 24 34 24 46a24 24 0 0 1-48 0c0-12 6-24 24-46z"/>'),
    "bhajan": (DRUM, '<g transform="rotate(-14 128 128)"><ellipse cx="60" cy="128" rx="24" ry="60"/><path d="M60 68c44-24 92-24 136 0M60 188c44 24 92 24 136 0M196 68c17 14 24 36 24 60s-7 46-24 60M96 54l28 150 28-152 28 142"/></g>'),
    "mandir": (SPIRE, f'<path d="{SPIRE}M80 164H44v44M176 164h36v44M28 208h200M112 208v-28a16 16 0 0 1 32 0v28M128 72V22l34 12-34 12"/>'),
}


# Whole points, keeping curves true (each step is measured from the last).
ROUND = """module.exports = { plugins: [{ name: "convertPathData", params: {
  floatPrecision: 0, transformPrecision: 2, makeArcs: false,
  straightCurves: false, convertToQ: false } }] };"""


def inner(svg):
    return re.sub(r"^<svg[^>]*>|</svg>$", "", svg.strip())


def main(assets):
    out = {}
    for name, (source, weight) in ICONS.items():
        end = "" if weight == "regular" else f"-{weight}"
        svg = (pathlib.Path(assets) / weight / f"{source}{end}.svg").read_text()
        out[name] = f'<symbol id="{name}" viewBox="0 0 256 256">{inner(svg)}</symbol>'
    for name, (soft, line) in OWN.items():
        out[name] = f'<symbol id="{name}" viewBox="0 0 256 256"><path d="{soft}" opacity=".2"/><g {LINE}>{line}</g></symbol>'
    save("icons", [out[name] for name in COMMON])
    save("icons-more", [symbol for name, symbol in out.items() if name not in COMMON])


def save(name, symbols):
    with tempfile.TemporaryDirectory() as tmp:
        config = pathlib.Path(tmp) / "svgo.config.cjs"
        config.write_text(ROUND)
        sheet = pathlib.Path(tmp) / "icons.svg"
        sheet.write_text('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256">' + "".join(symbols) + "</svg>")
        subprocess.run(
            ["npx", "--yes", "svgo@3.3.2", "--config", config, sheet, "-o", ROOT / "assets" / f"{name}.svg"],
            check=True,
        )


if __name__ == "__main__":
    main(sys.argv[1])
