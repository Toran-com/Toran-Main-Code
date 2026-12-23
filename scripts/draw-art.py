"""Draws Toran's pictures (DESIGN.md, "Imagery"): the mandir covers, the
festival posters and the things beside events in public/art, as small SVGs. Plain shapes only: no
people and no deities. Run it again after changing a shape or a colour:

    python3 scripts/draw-art.py
"""

import math
import re
import pathlib
import random

OUT = pathlib.Path(__file__).resolve().parent.parent / "public" / "art"

# The light of each part of the day: the sky from top to horizon, the sun or
# moon, the mandir in light and in shade, the ground, and the street behind.
SKIES = {
    "dawn": dict(sky=("#5d5aa6", "#ee8f86", "#ffdca8"), orb="#fff4d6", light="#fff1df", shade="#e6b29b", deep="#b9748a", ground="#6b4274", street="#bb7c93", gold="#f2a52c"),
    "day": dict(sky=("#3f97d6", "#9ad3ee", "#fff2d2"), orb="#ffffff", light="#fffaf0", shade="#ead2ae", deep="#c99f78", ground="#3c7d62", street="#8ebccb", gold="#f2a52c"),
    "dusk": dict(sky=("#2a2466", "#b83a6e", "#ffa24d"), orb="#ffd97a", light="#ffdcab", shade="#d4707a", deep="#7c2f63", ground="#2b1a48", street="#7d2f64", gold="#ffc04d"),
    "night": dict(sky=("#0b1330", "#1c2b66", "#46539c"), orb="#f8efd2", light="#f6cf8e", shade="#8f76a8", deep="#4a4583", ground="#0a1029", street="#18214e", gold="#ffc04d"),
}

n = lambda v: f"{v:.1f}".rstrip("0").rstrip(".")


def grad(id_, stops, attrs='x1="0" y1="0" x2="0" y2="1"'):
    inner = "".join(f'<stop offset="{o}" stop-color="{c}"/>' for o, c in stops)
    return f'<linearGradient id="{id_}" {attrs}>{inner}</linearGradient>'


def crescent(x, y, r, fill):
    return f'<path d="M{n(x)} {n(y-r)}A{r} {r} 0 0 0 {n(x)} {n(y+r)}A{n(r*1.3)} {n(r*1.3)} 0 0 1 {n(x)} {n(y-r)}z" fill="{fill}" transform="rotate(-28 {n(x)} {n(y)})"/>'


def flag(x, y, s, c):
    if c.get("bare"):  # The home page's flags wave (components/skyline.tsx).
        return f'<path d="M{n(x)} {n(y)}v{n(-46*s)}" stroke="{c["deep"]}" stroke-width="{n(3*s)}"/>'
    return f'<path d="M{n(x)} {n(y)}v{n(-34*s)}" stroke="{c["deep"]}" stroke-width="{n(3*s)}"/><path d="M{n(x)} {n(y-34*s)}l{n(34*s)} {n(8*s)}-{n(34*s)} {n(9*s)}z" fill="{c["gold"]}"/>'


def kalash(x, y, s, c, with_flag=False):
    g = c["gold"]
    out = f'<ellipse cx="{n(x)}" cy="{n(y-5*s)}" rx="{n(17*s)}" ry="{n(7*s)}" fill="{c["shade"]}"/>'
    out += f'<circle cx="{n(x)}" cy="{n(y-18*s)}" r="{n(9*s)}" fill="{g}"/><path d="M{n(x-3*s)} {n(y-25*s)}L{n(x)} {n(y-44*s)}L{n(x+3*s)} {n(y-25*s)}z" fill="{g}"/>'
    return (flag(x + 9 * s, y - 14 * s, s * 1.15, c) if with_flag else "") + out


def tower(cx, base, w, h, c, bands=7, with_flag=False):
    """A curved shikhara, lit from the left."""
    t = w * 0.13
    half = lambda k: f"M{n(cx)} {n(base)}H{n(cx+k*w/2)}C{n(cx+k*w*0.5)} {n(base-h*0.5)} {n(cx+k*w*0.3)} {n(base-h*0.84)} {n(cx+k*t)} {n(base-h)}H{n(cx)}z"
    out = f'<path d="{half(-1)}" fill="{c["light"]}"/><path d="{half(1)}" fill="{c["shade"]}"/>'
    # Ribs that follow the curve, and courses across.
    for f in (0.32, 0.64):
        for k in (-1, 1):
            out += f'<path d="M{n(cx+k*w*0.5*f)} {n(base)}C{n(cx+k*w*0.5*f)} {n(base-h*0.5)} {n(cx+k*w*0.3*f)} {n(base-h*0.84)} {n(cx+k*t*f)} {n(base-h)}" stroke="{c["deep"]}" stroke-opacity=".28" stroke-width="{n(max(1.5,w*0.012))}" fill="none"/>'
    for i in range(1, bands):
        y = base - h * i / bands
        p = i / bands
        # Half-width of the curve at that height, near enough for a line.
        half_w = w / 2 * (1 - p**2.4) + t * p**2.4 - w * 0.012
        out += f'<path d="M{n(cx-half_w)} {n(y)}H{n(cx+half_w)}" stroke="{c["deep"]}" stroke-opacity=".2" stroke-width="{n(max(1.5,w*0.012))}"/>'
    s = max(0.4, w / 190)
    return out + kalash(cx, base - h, s, c, with_flag)


def dome(cx, base, r, c, with_flag=False):
    out = f'<path d="M{n(cx-r)} {n(base)}C{n(cx-r*1.08)} {n(base-r*0.75)} {n(cx-r*0.35)} {n(base-r*0.95)} {n(cx)} {n(base-r*1.18)}V{n(base)}z" fill="{c["light"]}"/>'
    out += f'<path d="M{n(cx+r)} {n(base)}C{n(cx+r*1.08)} {n(base-r*0.75)} {n(cx+r*0.35)} {n(base-r*0.95)} {n(cx)} {n(base-r*1.18)}V{n(base)}z" fill="{c["shade"]}"/>'
    out += f'<path d="M{n(cx-r*1.1)} {n(base)}H{n(cx+r*1.1)}" stroke="{c["gold"]}" stroke-width="{n(r*0.09)}"/>'
    return out + kalash(cx, base - r * 1.14, r / 95, c, with_flag)


def arches(x, y, w, h, count, c, lit):
    """A pillared hall: a row of cusped arches."""
    out = f'<path d="M{n(x)} {n(y)}h{n(w)}v{n(h)}h{n(-w)}z" fill="{c["light"]}"/><path d="M{n(x+w*0.62)} {n(y)}h{n(w*0.38)}v{n(h)}h{n(-w*0.38)}z" fill="{c["shade"]}" fill-opacity=".55"/>'
    out += f'<path d="M{n(x-8)} {n(y)}h{n(w+16)}v{n(-h*0.1)}h{n(-w-16)}z" fill="{c["shade"]}"/>'
    step = w / count
    for i in range(count):
        a, b = x + step * (i + 0.2), x + step * (i + 0.8)
        m = (a + b) / 2
        top = y + h * 0.2
        out += f'<path d="M{n(a)} {n(y+h)}V{n(top+h*0.26)}C{n(a)} {n(top+h*0.08)} {n(m-step*0.06)} {n(top+h*0.08)} {n(m)} {n(top)}C{n(m+step*0.06)} {n(top+h*0.08)} {n(b)} {n(top+h*0.08)} {n(b)} {n(top+h*0.26)}V{n(y+h)}z" fill="{lit}"/>'
    return out


def steps(cx, y, w, c, count=4):
    out = ""
    for i in range(count):
        ww = w + i * 46
        out += f'<path d="M{n(cx-ww/2)} {n(y+i*13)}h{n(ww)}v14h{n(-ww)}z" fill="{c["light"] if i % 2 == 0 else c["shade"]}"/>'
    return out


def nagara(c, lit):
    b = 560
    out = tower(376, b - 110, 140, 168, c, 6) + tower(824, b - 110, 140, 168, c, 6)
    out += tower(452, b - 70, 180, 290, c, 7) + tower(748, b - 70, 180, 290, c, 7)
    out += tower(600, b - 80, 260, 400, c, 9, True)
    out += arches(300, b - 110, 600, 118, 9, c, lit)
    return out + steps(600, b + 8, 640, c)


def dravida(c, lit):
    """A gopuram: storeys that step in, each with its little pavilions."""
    b, cx = 560, 600
    out = arches(250, b - 92, 700, 100, 11, c, lit)
    w, y = 340, b + 8
    heights = [126, 62, 56, 50, 45, 40]
    for i, h in enumerate(heights):
        nw = w * 0.87
        out += f'<path d="M{n(cx-w/2)} {n(y)}L{n(cx-nw/2-6)} {n(y-h)}H{n(cx)}V{n(y)}z" fill="{c["light"]}"/><path d="M{n(cx+w/2)} {n(y)}L{n(cx+nw/2+6)} {n(y-h)}H{n(cx)}V{n(y)}z" fill="{c["shade"]}"/>'
        out += f'<path d="M{n(cx-nw/2-14)} {n(y-h)}h{n(nw+28)}v8h{n(-nw-28)}z" fill="{c["gold"]}"/>'
        if i:
            k = 7
            for j in range(k):
                px = cx - nw / 2 + nw * (j + 0.5) / k
                pw = nw / k * 0.32
                out += f'<path d="M{n(px-pw)} {n(y)}v{n(-h*0.42)}a{n(pw)} {n(pw)} 0 0 1 {n(pw*2)} 0V{n(y)}z" fill="{c["deep"]}" fill-opacity="{".75" if j == k // 2 else ".32"}"/>'
        else:
            out += f'<path d="M{cx-46} {y}v-74a46 40 0 0 1 92 0v74z" fill="{lit}"/>'
        w, y = nw, y - h
    # The barrel roof, with a row of kalashas.
    out += f'<path d="M{n(cx-w/2)} {n(y)}C{n(cx-w/2-6)} {n(y-62)} {n(cx+w/2+6)} {n(y-62)} {n(cx+w/2)} {n(y)}z" fill="{c["gold"]}"/><path d="M{n(cx)} {n(y)}V{n(y-46)}C{n(cx+w*0.3)} {n(y-46)} {n(cx+w/2+2)} {n(y-34)} {n(cx+w/2)} {n(y)}z" fill="{c["deep"]}" fill-opacity=".22"/>'
    for j in range(5):
        out += kalash(cx - w * 0.36 + w * 0.18 * j, y - (38 if j in (0, 4) else 45), 0.42, c)
    out += dome(330, b - 100, 46, c) + dome(870, b - 100, 46, c)
    return out + steps(600, b + 8, 720, c)


def domes(c, lit):
    b = 560
    out = dome(330, b - 130, 62, c) + dome(870, b - 130, 62, c)
    out += tower(600, b - 150, 190, 300, c, 7, True)
    out += dome(470, b - 146, 92, c) + dome(730, b - 146, 92, c)
    out += arches(256, b - 140, 688, 148, 9, c, lit)
    return out + steps(600, b + 8, 730, c)


def hall(c, lit):
    """A mandir in a hall on an ordinary street, as many in the UK are."""
    b = 580
    out = f'<path d="M310 {b}V{b-190}L600 {b-318}V{b}z" fill="{c["light"]}"/><path d="M890 {b}V{b-190}L600 {b-318}V{b}z" fill="{c["shade"]}"/>'
    out += f'<path d="M286 {b-178}L600 {b-324}L914 {b-178}" stroke="{c["deep"]}" stroke-width="16" fill="none" stroke-linejoin="round"/>'
    for i in range(1, 7):
        out += f'<path d="M322 {b-i*26}H878" stroke="{c["deep"]}" stroke-opacity=".12" stroke-width="3"/>'
    out += tower(600, b - 306, 92, 122, c, 5, True)
    out += tower(330, b - 184, 56, 74, c, 4) + tower(870, b - 184, 56, 74, c, 4)
    for x in (392, 480, 720, 808):
        out += f'<path d="M{x-25} {b-46}v-66a25 27 0 0 1 50 0v66z" fill="{lit}"/>'
    out += f'<path d="M546 {b}v-104C546 {b-140} 590 {b-140} 600 {b-162}C610 {b-140} 654 {b-140} 654 {b-104}v104z" fill="{c["deep"]}"/><path d="M560 {b}v-98C560 {b-126} 592 {b-126} 600 {b-144}C608 {b-126} 640 {b-126} 640 {b-98}v98z" fill="{lit}"/>'
    # A toran over the door.
    out += f'<path d="M534 {b-150}Q600 {b-124} 666 {b-150}" stroke="{c["gold"]}" stroke-width="5" fill="none"/>'
    for i in range(9):
        x = 534 + 132 * i / 8
        y = b - 150 + 26 * (1 - ((i - 4) / 4) ** 2) * 0.5
        out += f'<circle cx="{n(x)}" cy="{n(y+7)}" r="6" fill="{c["gold"]}"/>'
    return out + steps(600, b, 200, c, 2)


STYLES = {"nagara": nagara, "dravida": dravida, "domes": domes, "hall": hall}


def street(c, sky, seed):
    """Terraced roofs and chimneys behind: these mandirs are in Britain."""
    r = random.Random(seed)
    x, d = -20, "M-20 640"
    windows = ""
    while x < 1220:
        w = r.choice([70, 84, 96])
        top = 560 - r.choice([0, 14, 26])
        d += f"V{top}l{w//2} -34l{w//2} 34"
        cx = x + w * 0.72
        d += f"M{n(cx)} {top-16}v-34h14v44z M{x+w} {top}"
        if sky in ("dusk", "night") and r.random() < 0.7:
            windows += f'<path d="M{n(x+w*0.3)} {top+22}h12v15h-12z" fill="{c["gold"]}" fill-opacity=".8"/>'
        x += w
        d += f"L{x} 640"
        d += f"H{x-w}V{top}M{x} 640"
    return f'<path d="{d}" fill="{c["street"]}" fill-rule="nonzero"/>{windows}'


def cover(style, sky):
    c = SKIES[sky]
    a, m, z = c["sky"]
    lit = c["gold"] if sky in ("dusk", "night") else c["deep"]
    s = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 700" preserveAspectRatio="xMidYMax slice" fill="none"><defs>{grad("s", [(0, a), (0.55, m), (1, z)])}'
    s += f'<radialGradient id="o"><stop offset="0" stop-color="{c["orb"]}" stop-opacity=".75"/><stop offset="1" stop-color="{c["orb"]}" stop-opacity="0"/></radialGradient></defs><path d="M0 0h1200v700H0z" fill="url(#s)"/>'
    ox, oy, r = {"dawn": (1010, 400, 74), "day": (930, 150, 56), "dusk": (330, 400, 84), "night": (900, 150, 50)}[sky]
    disc = f'<circle cx="{ox}" cy="{oy}" r="{r}" fill="{c["orb"]}"/>'
    if sky == "night":
        disc = crescent(ox, oy, r, c["orb"])
    s += f'<circle cx="{ox}" cy="{oy}" r="{r*4}" fill="url(#o)"/>{disc}'
    rnd = random.Random(style + sky)
    if sky == "night":
        s += "".join(f'<circle cx="{rnd.randint(20,1180)}" cy="{rnd.randint(20,360)}" r="{rnd.choice([1.6,2.2,3])}" fill="#fff" fill-opacity="{rnd.choice([.5,.8,1])}"/>' for _ in range(46))
    elif sky == "day":
        for x, y, k in ((190, 150, 1), (1040, 250, 0.7), (520, 70, 0.55)):
            s += f'<path d="M{x-90*k:.0f} {y}a{26*k:.0f} {26*k:.0f} 0 0 1 {34*k:.0f} -{24*k:.0f}a{40*k:.0f} {40*k:.0f} 0 0 1 {76*k:.0f} -6a{30*k:.0f} {30*k:.0f} 0 0 1 {46*k:.0f} {30*k:.0f}z" fill="#fff" fill-opacity=".85"/>'
    else:
        for i in range(4):
            y = 130 + i * 62 + rnd.randint(-14, 14)
            x = rnd.randint(40, 800)
            s += f'<path d="M{x} {y}q150 -20 330 0q-170 16 -330 0z" fill="{c["orb"]}" fill-opacity=".28"/>'
        for i in range(4):
            x, y = 180 + i * 44, 210 + (i % 2) * 26
            s += f'<path d="M{x} {y}q9 -10 17 0q8 -10 17 0" stroke="{c["deep"]}" stroke-width="4" stroke-linecap="round"/>'
    s += street(c, sky, style)
    s += STYLES[style](c, lit)
    s += f'<path d="M0 622Q600 596 1200 622V700H0z" fill="{c["ground"]}"/>'
    # Diyas along the front.
    for i in range(9):
        x = 200 + i * 100
        s += f'<path d="M{x-13} 650h26q-3 13-13 13t-13-13z" fill="{c["gold"]}"/><path d="M{x} 630q7 9 0 17q-7-8 0-17z" fill="#ffe9ad"/>'
    return s + "</svg>"


def skyline(sky):
    """The home page's welcome: three mandirs over a street of terraces, with
    no sky of its own (the page's is behind it) and its flagpoles bare."""
    c = {**SKIES[sky], "bare": True}
    lit = c["gold"] if sky in ("dusk", "night") else c["deep"]
    s = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 -150 2400 670" fill="none">'
    s += "".join(f'<g transform="translate({x} -120)">{street(c, sky, f"home{x}")}</g>' for x in (0, 1200))
    s += f'<g transform="translate(130 -10) scale(.86)">{hall(c, lit)}</g>'
    s += f'<g transform="translate(1290 -28) scale(.9)">{dravida(c, lit)}</g>'
    s += f'<g transform="translate(600 -108)">{nagara(c, lit)}</g>'
    s += f'<path d="M0 482Q1200 446 2400 482V520H0z" fill="{c["ground"]}"/>'
    for i in range(17):
        x = 80 + i * 140
        s += f'<path d="M{x-13} 496h26q-3 13-13 13t-13-13z" fill="{c["gold"]}"/><path d="M{x} 476q7 9 0 17q-7-8 0-17z" fill="#ffe9ad"/>'
    return s + "</svg>"


# --- Festival posters ---------------------------------------------------------

def moves(how, drawing, at="", after=None):
    """Marks part of a poster as something that moves, when a page brings
    the poster to life (components/moving-poster.tsx). "at": the point it
    turns or grows from; "after": how many seconds before it starts."""
    style = (f"transform-origin:{at};" if at else "") + (f"--d:{after:.2f}s" if after is not None else "")
    return f'<g class="m-{how}"' + (f' style="{style}"' if style else "") + f">{drawing}</g>"


def rays(cx, cy, r1, r2, count, fill, op=0.16):
    out = ""
    for i in range(count):
        a, b = 2 * math.pi * i / count, 2 * math.pi * (i + 0.5) / count
        out += f"M{n(cx+r1*math.cos(a))} {n(cy+r1*math.sin(a))}L{n(cx+r2*math.cos(a))} {n(cy+r2*math.sin(a))}L{n(cx+r2*math.cos(b))} {n(cy+r2*math.sin(b))}L{n(cx+r1*math.cos(b))} {n(cy+r1*math.sin(b))}z"
    return moves("spin", f'<path d="{out}" fill="{fill}" fill-opacity="{op}"/>', f"{cx}px {cy}px")


def petals(cx, cy, r, count, fill, w=0.3, inner=0.2, extra=""):
    out = ""
    for i in range(count):
        out += f'<path d="M0 {n(-r*inner)}C{n(-r*w)} {n(-r*0.5)} {n(-r*w*0.7)} {n(-r*0.85)} 0 {n(-r)}C{n(r*w*0.7)} {n(-r*0.85)} {n(r*w)} {n(-r*0.5)} 0 {n(-r*inner)}z" transform="translate({cx} {cy}) rotate({n(360*i/count)})" fill="{fill}" {extra}/>'
    return out


def marigold(x, y, r, a="#ffb52e", b="#f08a1c"):
    return petals(x, y, r, 12, b, 0.2, 0.1) + petals(x, y, r * 0.7, 10, a, 0.24, 0.1) + f'<circle cx="{n(x)}" cy="{n(y)}" r="{n(r*0.24)}" fill="{b}"/>'


def diya(cx, cy, s, after=0, body="#f2a52c", rim="#ffd27a", dark="#b8641a"):
    return (f'<g transform="translate({cx} {cy}) scale({s})"><path d="M-100 0H100C92 58 48 84 0 84S-92 58-100 0z" fill="{body}"/><path d="M0 84C48 84 92 58 100 0H34C30 40 16 66 0 84z" fill="{dark}" fill-opacity=".45"/><ellipse rx="100" ry="17" fill="{rim}"/><ellipse rx="78" ry="10" fill="{dark}"/>'
            + moves("light", moves("flick", '<path d="M0-128C30-88 36-58 36-38a36 36 0 0 1-72 0c0-20 6-50 36-90z" fill="#ff9a2e"/><path d="M0-86C16-62 19-46 19-34a19 19 0 0 1-38 0c0-12 3-28 19-52z" fill="#fff0b8"/>', after=-after), after=after) + "</g>")


def mod(*xs):
    return "".join(xs)


def f_diya(p):
    out = rays(400, 470, 120, 900, 24, "#ffd27a", 0.13) + moves("pulse", '<circle cx="400" cy="440" r="230" fill="#ffc04d" fill-opacity=".22"/><circle cx="400" cy="440" r="150" fill="#ffd98a" fill-opacity=".3"/>', "400px 440px")
    out += diya(400, 560, 1.75, 0.1)
    for i, (x, s) in enumerate(((120, .55), (260, .5), (540, .5), (680, .55))):
        out += diya(x, 810 if s > .5 else 850, s, 0.5 + i * 0.3)
    return out


def f_lamps(p):
    out = f'<path d="M0 640Q400 600 800 640V1000H0z" fill="#0c1a44"/>'
    for row, y in enumerate((520, 640, 770)):
        k = 5 + row
        for i in range(k):
            out += diya(800 * (i + 0.5) / k, y + 40, 0.42 + row * 0.1, 0.1 + row * 0.5 + i * 0.09)
    return out + '<circle cx="590" cy="190" r="70" fill="#f8efd2"/>'


def f_pot(p):
    """Dhanteras and Labh Pancham: a kalash of coins."""
    out = rays(400, 520, 160, 900, 20, "#ffe19a", 0.16)
    out += '<path d="M230 520C170 640 230 800 400 800S630 640 570 520z" fill="#f2a52c"/><path d="M400 800C570 800 630 640 570 520H470C520 640 480 760 400 800z" fill="#b8641a" fill-opacity=".45"/><path d="M250 470h300l24 52H226z" fill="#ffd27a"/><path d="M244 640q156 52 312 0" stroke="#c01f5b" stroke-width="16" fill="none"/>'
    for x, y in ((300, 452), (360, 430), (430, 436), (500, 452), (330, 400), (400, 385), (468, 402), (400, 340)):
        out += moves("drop", f'<circle cx="{x}" cy="{y}" r="38" fill="#ffd45e"/><circle cx="{x}" cy="{y}" r="27" stroke="#d98a1e" stroke-width="5"/>', after=(452 - y) / 100 + x / 2000)
    return out + marigold(400, 660, 44, "#ff7aa8", "#c01f5b")


def f_annakut(p):
    out = rays(400, 560, 160, 900, 18, "#fff0c2", 0.18) + '<ellipse cx="400" cy="800" rx="330" ry="46" fill="#7a2a14" fill-opacity=".35"/>'
    cols = ["#ffb52e", "#fff3d6", "#e2582b", "#7db04a", "#ffd45e"]
    r = random.Random(3)
    for row in range(6):
        k = 7 - row
        for i in range(k):
            x = 400 + (i - (k - 1) / 2) * 88
            y = 760 - row * 76
            col = cols[(i + row * 2) % 5]
            out += moves("drop", f'<circle cx="{n(x)}" cy="{y}" r="46" fill="{col}"/><path d="M{n(x)} {y+46}a46 46 0 0 0 40 -68q-6 48 -40 68z" fill="#7a2a14" fill-opacity=".18"/>', after=row * 0.22 + i * 0.03)
    return out + '<path d="M60 790h680q-24 60-90 60H150q-66 0-90-60z" fill="#ffd27a"/>'


def f_tilak(p):
    """Bhai Dooj: a thali with a diya, rice and kumkum."""
    out = rays(400, 500, 200, 900, 22, "#ffe9c9", 0.16)
    out += '<circle cx="400" cy="510" r="290" fill="#ffd27a"/><circle cx="400" cy="510" r="258" fill="#f2a52c"/><circle cx="400" cy="510" r="258" stroke="#b8641a" stroke-opacity=".35" stroke-width="8"/>'
    out += diya(400, 480, .8) + '<circle cx="270" cy="600" r="62" fill="#fff6e4"/><circle cx="270" cy="600" r="44" fill="#d21f4b"/><circle cx="530" cy="600" r="62" fill="#fff6e4"/>'
    r = random.Random(5)
    for _ in range(26):
        a, d = r.random() * 6.28, r.random() * 38
        out += f'<ellipse cx="{n(530+d*math.cos(a))}" cy="{n(600+d*math.sin(a))}" rx="9" ry="4" fill="#ffe2a0" transform="rotate({r.randint(0,180)} {n(530+d*math.cos(a))} {n(600+d*math.sin(a))})"/>'
    return out + marigold(400, 690, 52)


def f_garba(p):
    """Navratri: crossed dandiya and a garbo, the pot with a lamp inside."""
    out = moves("spin", petals(400, 500, 430, 18, "#ffd27a", 0.1, 0.45, 'fill-opacity=".2"'), "400px 500px")
    for k in (-1, 1):
        stick = f'<g transform="rotate({k*38} 400 500)"><rect x="382" y="120" width="36" height="760" rx="18" fill="#ffc04d"/>'
        for i in range(8):
            stick += f'<path d="M382 {190+i*88}l36 -26v26l-36 26z" fill="{"#c01f5b" if i%2 else "#1c7a78"}"/>'
        out += moves("clack-left" if k < 0 else "clack-right", stick + "</g>", "400px 860px")
    out += '<path d="M262 470C214 590 280 720 400 720S586 590 538 470z" fill="#d6452c"/><path d="M400 720C520 720 586 590 538 470H450C490 580 470 680 400 720z" fill="#7c1f3a" fill-opacity=".5"/><path d="M284 420h232l22 52H262z" fill="#ffd27a"/>'
    for y, k in ((530, 5), (600, 6), (665, 4)):
        for i in range(k):
            x = 400 + (i - (k - 1) / 2) * 46
            out += f'<path d="M{n(x)} {y-15}l13 15-13 15-13-15z" fill="#ffe9ad"/>'
    return out + moves("flick", '<path d="M400 300c26 34 30 58 30 76a30 30 0 0 1-60 0c0-18 4-42 30-76z" fill="#ffb52e"/><path d="M400 338c12 18 15 30 15 40a15 15 0 0 1-30 0c0-10 3-22 15-40z" fill="#fff0b8"/>', "400px 405px")


def f_bow(p, arrow="#ffd27a"):
    out = rays(400, 480, 200, 900, 26, "#ffe19a", 0.18) + '<circle cx="400" cy="480" r="200" fill="#ffd98a" fill-opacity=".35"/>'
    out += '<path d="M250 170C560 250 640 480 560 800" stroke="#7a2a14" stroke-width="34" stroke-linecap="round"/><path d="M250 170C560 250 640 480 560 800" stroke="#f2a52c" stroke-width="18" stroke-linecap="round"/><path d="M250 170L560 800" stroke="#fff6e4" stroke-width="7"/>'
    out += '<g transform="rotate(-27 405 485)">' + moves("draw", f'<path d="M150 485H640" stroke="{arrow}" stroke-width="16" stroke-linecap="round"/><path d="M700 485l-86-36 20 36-20 36z" fill="#fff6e4"/><path d="M150 485l-52-34h60l46 34-46 34h-60z" fill="#c01f5b"/>') + "</g>"
    return out + marigold(170, 800, 60) + marigold(650, 200, 48)


def f_gada(p):
    out = rays(400, 420, 160, 900, 24, "#ffe19a", 0.18)
    mace = '<g transform="rotate(24 400 500)"><rect x="378" y="430" width="44" height="430" rx="18" fill="#f2a52c"/><path d="M400 430h22v430h-22z" fill="#b8641a" fill-opacity=".4"/>'
    for y in (540, 640, 740):
        mace += f'<rect x="366" y="{y}" width="68" height="20" rx="10" fill="#ffd27a"/>'
    mace += '<circle cx="400" cy="870" r="34" fill="#ffd27a"/><circle cx="400" cy="300" r="152" fill="#ffc04d"/><path d="M400 148a152 152 0 0 1 0 304c70-40 100-90 100-152s-30-112-100-152z" fill="#b8641a" fill-opacity=".42"/><path d="M400 148c-60 90-60 214 0 304M400 148c60 90 60 214 0 304M248 300h304" stroke="#fff0c2" stroke-opacity=".7" stroke-width="9"/><path d="M372 150h56l-28-72z" fill="#ffd27a"/><rect x="346" y="436" width="108" height="30" rx="15" fill="#ffd27a"/></g>'
    out += moves("sway", mace, "250px 850px")
    return out + marigold(170, 250, 54) + marigold(660, 800, 62)


def f_trishul(p):
    out = crescent(600, 240, 120, "#f8efd2")
    r = random.Random(9)
    out += "".join(moves("twinkle", "".join(f'<circle cx="{r.randint(20,780)}" cy="{r.randint(20,560)}" r="{r.choice([2,3,4])}" fill="#fff" fill-opacity=".8"/>' for _ in range(10)), after=-k * 0.7) for k in range(4))
    out += '<path d="M0 1000L190 640 300 780 430 560 600 790 690 690 800 830V1000z" fill="#8f9ad8" fill-opacity=".55"/><path d="M430 560l64 87-34 26-34-22-40 30z" fill="#fff"/><path d="M0 1000L150 800 330 930 520 800 800 960V1000z" fill="#141c4a"/>'
    out += '<path d="M372 930V330" stroke="#ffc04d" stroke-width="26" stroke-linecap="round"/><path d="M372 150c34 50 34 96 0 176c-34-80-34-126 0-176z" fill="#ffd27a"/><path d="M372 420C250 420 232 330 252 212c44 40 58 70 54 104 0 40 30 56 66 56s66-16 66-56c-4-34 10-64 54-104 20 118 2 208-120 208z" fill="#ffc04d"/>'
    # A damaru tied to it, with its cord.
    return out + moves("sway", '<path d="M300 470h144l-50 60 50 60H300l50-60z" fill="#c01f5b"/><path d="M300 470h144M300 590h144" stroke="#ffd27a" stroke-width="13" stroke-linecap="round"/><path d="M350 530h44" stroke="#ffd27a" stroke-width="12"/>', "372px 440px")


def f_holi(p):
    r = random.Random(12)
    cols = ["#ff3d7f", "#ffb52e", "#2fb7a5", "#7a49d6", "#ff7a2e", "#3aa0ea"]
    out = ""
    for i in range(15):
        cx, cy, R, col = r.randint(30, 770), r.randint(60, 720), r.randint(70, 170), cols[i % 6]
        pts = []
        k = 14
        for j in range(k):
            a = 2 * math.pi * j / k
            rr = R * r.uniform(0.66, 1.08)
            pts.append((cx + rr * math.cos(a), cy + rr * math.sin(a)))
        d = f"M{n((pts[0][0]+pts[-1][0])/2)} {n((pts[0][1]+pts[-1][1])/2)}"
        for j in range(k):
            q = pts[(j + 1) % k]
            d += f"Q{n(pts[j][0])} {n(pts[j][1])} {n((pts[j][0]+q[0])/2)} {n((pts[j][1]+q[1])/2)}"
        blot = f'<path d="{d}z" fill="{col}" fill-opacity=".86"/>'
        for _ in range(4):
            a, dd = r.random() * 6.28, R * r.uniform(1.15, 1.5)
            blot += f'<circle cx="{n(cx+dd*math.cos(a))}" cy="{n(cy+dd*math.sin(a))}" r="{r.randint(5,15)}" fill="{col}"/>'
        # Thrown up out of one of the three bowls.
        out += moves("burst", blot, f"{(170, 400, 630)[i % 3]}px 760px", 0.05 + i * 0.07)
    for x, col, dk in ((170, "#ff3d7f", "#b01450"), (400, "#ffb52e", "#c9720f"), (630, "#2fb7a5", "#127a70")):
        out += f'<path d="M{x-96} 830C{x-60} 690 {x+60} 690 {x+96} 830z" fill="{col}"/><path d="M{x} 725c42 8 72 44 96 105H{x+30}c0-44-8-80-30-105z" fill="{dk}" fill-opacity=".5"/><path d="M{x-112} 826h224q-10 84-112 84t-112-84z" fill="#fff6e4"/><path d="M{x+20} 910q86-8 92-84h-54q-4 56-38 84z" fill="#d9b98c" fill-opacity=".6"/>'
    return out


def f_fire(p):
    out = '<circle cx="400" cy="600" r="380" fill="#ff8a2e" fill-opacity=".22"/><circle cx="400" cy="620" r="260" fill="#ffb52e" fill-opacity=".28"/><circle cx="610" cy="170" r="72" fill="#f8efd2"/>'
    for i, flame in enumerate((
        '<path d="M400 190C520 350 640 460 620 640C606 770 510 850 400 850S194 770 180 640C168 520 270 470 290 350C330 400 350 440 352 480C400 400 420 300 400 190z" fill="#f0531c"/>',
        '<path d="M410 380C470 480 552 540 540 670C532 770 470 830 400 830S268 770 262 680C258 610 310 570 326 510C360 540 372 570 374 600C410 540 420 460 410 380z" fill="#ff9a2e"/>',
        '<path d="M404 580C440 640 476 670 470 730C464 790 430 820 400 820S338 790 336 742C336 700 366 680 376 650C392 664 396 676 398 690C410 656 410 620 404 580z" fill="#ffe08a"/>',
    )):
        out += moves("flick", flame, "400px 850px", -i * 0.4)
    for x1, y1, x2, y2 in ((180, 900, 560, 800), (620, 900, 240, 800), (250, 920, 560, 920)):
        out += f'<path d="M{x1} {y1}L{x2} {y2}" stroke="#5a2414" stroke-width="44" stroke-linecap="round"/><path d="M{x1} {y1-8}L{x2} {y2-8}" stroke="#8a3d1e" stroke-width="16" stroke-linecap="round"/>'
    r = random.Random(4)
    return out + "".join(moves("rise", f'<circle cx="{r.randint(120,680)}" cy="{r.randint(120,520)}" r="{r.randint(4,9)}" fill="#ffd27a"/>', after=-i * 0.31) for i in range(22))


def f_moon(p):
    r = random.Random(8)
    out = "".join(f'<circle cx="{r.randint(20,780)}" cy="{r.randint(20,700)}" r="{r.choice([2,3,4])}" fill="#fff" fill-opacity=".8"/>' for _ in range(50))
    out += '' + moves("pulse", '<circle cx="400" cy="380" r="300" fill="#fff3c9" fill-opacity=".14"/>', "400px 380px") + '<circle cx="400" cy="380" r="210" fill="#fbf1d0"/><circle cx="340" cy="330" r="34" fill="#e8d6a4" fill-opacity=".7"/><circle cx="460" cy="430" r="50" fill="#e8d6a4" fill-opacity=".6"/><circle cx="450" cy="290" r="20" fill="#e8d6a4" fill-opacity=".7"/>'
    # A bowl of kheer left out in the moonlight.
    return out + '<path d="M0 860Q400 800 800 860V1000H0z" fill="#101a47"/><path d="M220 720h360q-14 150-180 150T220 720z" fill="#d9dcf2"/><path d="M400 870q166 0 180-150H470q-6 110-70 150z" fill="#8f9ad8" fill-opacity=".7"/><ellipse cx="400" cy="720" rx="180" ry="32" fill="#fffaf0"/>' + "".join(f'<ellipse cx="{x}" cy="{y}" rx="13" ry="6" fill="{c}"/>' for x, y, c in ((330, 716, "#7db04a"), (390, 726, "#f2a52c"), (450, 712, "#7db04a"), (420, 708, "#c01f5b")))


def f_kite(p):
    out = '<circle cx="640" cy="760" r="150" fill="#fff4d6" fill-opacity=".9"/>'
    for i, (x, y, s, a, c1, c2, c3) in enumerate(((300, 330, 1.25, -14, "#ff3d7f", "#ffb52e", "#7c1f5a"), (620, 230, .7, 16, "#2fb7a5", "#fff6e4", "#127a70"), (600, 560, .62, -8, "#7a49d6", "#ffb52e", "#4a2a94"), (130, 640, .5, 12, "#ff7a2e", "#fff6e4", "#b8481a"))):
        kite = f'<path d="M0 170C-30 260 40 330 -20 470" stroke="#fff" stroke-width="5" stroke-opacity=".85"/><path d="M0-180L150 0L0 170L-150 0z" fill="{c1}"/><path d="M0-180L150 0H0z" fill="{c2}"/><path d="M0 170L-150 0H0z" fill="{c2}"/><path d="M0-180V170M-150 0Q0-70 150 0" stroke="{c3}" stroke-width="7"/><path d="M-34 168L0 128 34 168 0 214z" fill="{c3}"/>'
        kite = f'<g transform="translate({x} {y}) rotate({a}) scale({s})">{moves("sway", kite, after=-i * 1.1)}</g>'
        out += moves("fly", moves("drift", kite, after=-i * 1.7), after=i * 0.18)
    return out


def f_veena(p):
    """Vasant Panchami: a veena among mustard flowers."""
    out = rays(400, 440, 180, 900, 22, "#fff6d6", 0.28)
    out += '<g transform="rotate(-34 400 480)"><rect x="372" y="130" width="56" height="560" rx="14" fill="#8a3d1e"/>'
    for i in range(12):
        out += f'<path d="M366 {190+i*36}h68" stroke="#ffd27a" stroke-width="7"/>'
    out += '<circle cx="400" cy="740" r="142" fill="#c8611f"/><path d="M400 598a142 142 0 0 1 0 284c50-40 74-88 74-142s-24-102-74-142z" fill="#6d2c14" fill-opacity=".5"/><circle cx="400" cy="730" r="34" fill="#4a1d10"/><circle cx="400" cy="200" r="82" fill="#e08a2c"/><path d="M386 130V800M400 130V800M414 130V800" stroke="#fff6e4" stroke-width="3"/><path d="M372 130c0-70 90-70 80-14-6 30-44 22-38-4" stroke="#8a3d1e" stroke-width="24" stroke-linecap="round"/></g>'
    r = random.Random(2)
    for i in range(16):
        x = 20 + i * 51
        h = r.randint(90, 210)
        stalk = f'<path d="M{x} 1000v-{h}" stroke="#3c7d3f" stroke-width="7"/>'
        for a, b in ((0, 0), (-16, 20), (16, 24), (-10, 46), (12, 52)):
            stalk += f'<circle cx="{x+a}" cy="{1000-h+b}" r="13" fill="{"#fff27a" if (a+b)%4 else "#ffd21e"}"/>'
        out += moves("sway", stalk, f"{x}px 1000px", -i * 0.4)
    return out


def f_flute(p):
    """Janmashtami: a peacock feather and a flute."""
    out = '<circle cx="400" cy="420" r="330" fill="#ffd27a" fill-opacity=".12"/>'
    feather = '<g transform="rotate(14 400 520)"><path d="M400 930C396 700 398 560 400 360" stroke="#ffd27a" stroke-width="10" stroke-linecap="round"/>'
    for i in range(17):
        y = 860 - i * 28
        L = 60 + i * 9
        for k in (-1, 1):
            feather += f'<path d="M400 {y}Q{400+k*L*0.7:.0f} {y-26} {400+k*L:.0f} {y-96}" stroke="{"#2fb7a5" if i%2 else "#7db04a"}" stroke-width="6" stroke-linecap="round"/>'
    feather += '<path d="M400 90C540 170 572 300 520 400C480 470 320 470 280 400C228 300 260 170 400 90z" fill="#1c9a8a"/><path d="M400 160C500 220 520 310 484 380C450 430 350 430 316 380C280 310 300 220 400 160z" fill="#ffc04d"/><path d="M400 210C466 254 478 314 452 362C430 396 370 396 348 362C322 314 334 254 400 210z" fill="#1c6fd0"/><path d="M400 254c40 30 46 66 24 98-14 12-20-14-24-14s-10 26-24 14c-22-32-16-68 24-98z" fill="#131b52"/></g>'
    out += moves("sway", feather, "300px 900px") + '<g transform="rotate(-20 400 780)"><rect x="60" y="750" width="680" height="50" rx="25" fill="#e0912c"/><path d="M60 775h680a25 25 0 0 1-25 25H85a25 25 0 0 1-25-25z" fill="#8a3d1e" fill-opacity=".5"/>'
    for x in (170, 330, 400, 470, 540, 610):
        out += f'<ellipse cx="{x}" cy="768" rx="12" ry="8" fill="#4a1d10"/>'
    return out + '<path d="M118 746v58M680 746v58" stroke="#c01f5b" stroke-width="16"/></g>'


def f_modak(p):
    out = rays(400, 500, 180, 900, 24, "#fff0c2", 0.2)
    def one(x, y, s):
        o = f'<g transform="translate({x} {y}) scale({s})"><path d="M0-190C20-120 160-70 150 50C142 120 60 130 0 130S-142 120-150 50C-160-70-20-120 0-190z" fill="#fff6e4"/><path d="M0-190C20-120 160-70 150 50C142 120 60 130 0 130C70 60 60-80 0-190z" fill="#e3bd8a" fill-opacity=".75"/>'
        for a in (-110, -62, -20, 20, 62, 110):
            o += f'<path d="M0-176Q{a*1.15:.0f}-60 {a} 118" stroke="#c98f52" stroke-opacity=".55" stroke-width="6"/>'
        return o + "</g>"
    for i, (x, y, k) in enumerate(((400, 420, 1.12), (240, 640, 1), (560, 640, 1), (400, 680, 1.06))):
        out += moves("drop", one(x, y, k), after=(0.6, 0.1, 0.25, 0.4)[i])
    out += '<path d="M90 790h620q-30 76-120 76H210q-90 0-120-76z" fill="#f2a52c"/><path d="M90 790h620l-8 18H98z" fill="#ffd27a"/>'
    return out + petals(130, 240, 74, 5, "#d21f4b", 0.4, 0.05) + petals(670, 280, 64, 5, "#d21f4b", 0.4, 0.05) + '<circle cx="130" cy="240" r="12" fill="#ffd45e"/><circle cx="670" cy="280" r="11" fill="#ffd45e"/>'


def f_rakhi(p):
    out = '<path d="M-20 640C160 560 260 520 400 500S660 430 820 330" stroke="#ffb52e" stroke-width="30"/><path d="M-20 640C160 560 260 520 400 500S660 430 820 330" stroke="#c01f5b" stroke-width="30" stroke-dasharray="22 22"/>'
    turning = "400px 500px"
    out += moves("spin", petals(400, 500, 250, 16, "#ffb52e", 0.2, 0.2), turning) + moves("spin-back", petals(400, 500, 196, 16, "#d21f4b", 0.2, 0.2), turning) + moves("spin", petals(400, 500, 140, 12, "#ffd98a", 0.22, 0.2), turning)
    out += '<circle cx="400" cy="500" r="62" fill="#1c7a78"/><circle cx="400" cy="500" r="36" fill="#ffd45e"/>'
    for i in range(16):
        a = 2 * math.pi * i / 16
        out += f'<circle cx="{n(400+214*math.cos(a))}" cy="{n(500+214*math.sin(a))}" r="12" fill="#fff6e4"/>'
    for x, y in ((80, 604), (160, 570), (240, 543), (560, 452), (640, 424), (720, 388)):
        out += f'<circle cx="{x}" cy="{y}" r="24" fill="#ffd45e"/><circle cx="{x}" cy="{y}" r="11" fill="#c01f5b"/>'
    return out


def f_book(p):
    """Guru Purnima: a book on its stand, under the full moon."""
    out = moves("pulse", '<circle cx="400" cy="280" r="250" fill="#fff3c9" fill-opacity=".16"/>', "400px 280px") + '<circle cx="400" cy="280" r="160" fill="#fbf1d0"/>'
    out += '<path d="M190 900L560 640M610 900L240 640" stroke="#8a3d1e" stroke-width="40" stroke-linecap="round"/><path d="M190 890L560 630" stroke="#c8611f" stroke-width="16" stroke-linecap="round"/>'
    out += '<path d="M400 640C330 580 220 570 110 600V730C220 700 330 710 400 770C470 710 580 700 690 730V600C580 570 470 580 400 640z" fill="#fffaf0"/><path d="M400 640C470 580 580 570 690 600V730C580 700 470 710 400 770z" fill="#ecd9b8"/>'
    for i in range(4):
        y = 628 + i * 24
        out += f'<path d="M150 {y}Q270 {y-26} 368 {y+36}M650 {y}Q530 {y-26} 432 {y+36}" stroke="#a8764a" stroke-opacity=".5" stroke-width="6" stroke-linecap="round"/>'
    return out + '<path d="M400 640V770" stroke="#c98f52" stroke-width="5"/>' + marigold(120, 850, 58) + marigold(680, 850, 58)


POSTERS = {
    "navratri": (f_garba, "#5a1248", "#d6336c"),
    "dussehra": (f_bow, "#a8341a", "#ff9a2e"),
    "sharad-purnima": (f_moon, "#0d1540", "#3a4ea0"),
    "dhanteras": (f_pot, "#0f5a58", "#2fa08c"),
    "diwali": (f_diya, "#1a1450", "#a52a68"),
    "annakut": (f_annakut, "#c84a1c", "#ffb84d"),
    "bhai-dooj": (f_tilak, "#a01a4a", "#f0657a"),
    "labh-pancham": (f_pot, "#8a1c4c", "#e0593a"),
    "dev-diwali": (f_lamps, "#0d1540", "#5a3a9a"),
    "uttarayan": (f_kite, "#2a86d0", "#ffd9a0"),
    "vasant-panchami": (f_veena, "#f2a81e", "#ffe38a"),
    "maha-shivaratri": (f_trishul, "#0d1540", "#4450b0"),
    "holika-dahan": (f_fire, "#2a1040", "#a8341a"),
    "holi": (f_holi, "#fff1dc", "#ffe3ee"),
    "ram-navami": (f_bow, "#e07a14", "#ffd25e"),
    "hanuman-jayanti": (f_gada, "#c23c14", "#ff9a3c"),
    "guru-purnima": (f_book, "#3a2470", "#d6705a"),
    "raksha-bandhan": (f_rakhi, "#ffd9b0", "#fff0d6"),
    "janmashtami": (f_flute, "#131b52", "#2a6fb0"),
    "ganesh-chaturthi": (f_modak, "#c8401c", "#ffa83a"),
    # Any festival without its own.
    "festival": (f_diya, "#8a1c4c", "#f08a3c"),
}


def poster(name):
    draw, top, foot = POSTERS[name]
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 1000" preserveAspectRatio="xMidYMid slice" fill="none"><defs>{grad(f"sky-{name}", [(0, top), (1, foot)])}</defs><path d="M0 0h800v1000H0z" fill="url(#sky-{name})"/>{draw(name)}</svg>'


# --- Things -------------------------------------------------------------------

# A small thing for each kind of event (lib/event-kinds.ts), beside it in
# every list: two flat tones each, lit from the left like the mandirs.
G, GL, GD, R, RD = "#f2a52c", "#ffd27a", "#b8641a", "#d6452c", "#8e2430"
CR, CRD, W, WD = "#fff3dc", "#e2c39a", "#a5673f", "#6f3f27"

THINGS = {
    # A diya.
    "festival": f'<path d="M10 58C10 78 28 90 48 90C70 90 84 76 92 52C80 59 66 60 52 60H12z" fill="{G}"/><path d="M48 90C70 90 84 76 92 52C86 56 80 58 72 59C70 74 62 84 48 90z" fill="{GD}"/><path d="M10 58c0-5 16-6 40-6s38-3 42 0C80 61 66 62 52 62S12 63 10 58z" fill="{GL}"/><path d="M77 10c10 13 13 21 13 28a13 13 0 0 1-26 0c0-7 3-15 13-28z" fill="#ff8a2a"/><path d="M77 25c5 7 7 11 7 15a7 7 0 0 1-14 0c0-4 2-8 7-15z" fill="#fff0b8"/><path d="M22 70l6 6 6-6 6 6 6-6 6 6 6-6" stroke="{R}" stroke-width="3" fill="none"/>',
    # The bell rung at aarti.
    "aarti": f'<path d="M50 8a7 7 0 1 1-.1 0zm0 4.500a2.500 2.500 0 1 0 .1 0z" fill="{GD}" fill-rule="evenodd"/><path d="M50 20C33 20 29 34 28 48C27 62 22 69 14 76H50z" fill="{G}"/><path d="M50 20C67 20 71 34 72 48C73 62 78 69 86 76H50z" fill="{GD}"/><path d="M12 74h76v8H12z" fill="{GL}"/><path d="M50 74h38v8H50z" fill="{G}"/><path d="M29 44h42M27 54h46" stroke="{GL}" stroke-width="2.500"/><circle cx="50" cy="88" r="7" fill="{GD}"/><path d="M38 26c-4 5-5 12-5 18" stroke="{CR}" stroke-width="3" stroke-linecap="round" fill="none"/>',
    # A dholak.
    "bhajan": f'<g transform="rotate(-16 50 50)"><path d="M18 28C36 18 64 18 82 28V50H18z" fill="{R}"/><path d="M18 72C36 82 64 82 82 72V50H18z" fill="{RD}"/><path d="M24 26l10 51 10-56 11 58 10-57 11 53" stroke="{GL}" stroke-width="2.600" fill="none" stroke-linejoin="round"/><ellipse cx="82" cy="50" rx="9" ry="22" fill="{GD}"/><ellipse cx="18" cy="50" rx="11" ry="24" fill="{G}"/><ellipse cx="17" cy="50" rx="8.500" ry="20" fill="{CR}"/><ellipse cx="16" cy="50" rx="3.500" ry="8" fill="#3a2430"/></g>',
    # A book open on its stand.
    "katha": f'<path d="M22 92L64 56h12L34 92z" fill="{WD}"/><path d="M78 92L36 56H24l42 36z" fill="{W}"/><path d="M50 34C38 24 20 24 8 30V62C20 56 38 57 50 66z" fill="{CR}"/><path d="M50 34C62 24 80 24 92 30V62C80 56 62 57 50 66z" fill="{CRD}"/><path d="M8 62C20 56 38 57 50 66C62 57 80 56 92 62v5C80 61 62 62 50 71C38 62 20 61 8 67z" fill="{R}"/><path d="M16 37c9-3 18-2 26 3M16 45c9-3 18-2 26 3M16 53c9-3 18-2 26 3M84 37c-9-3-18-2-26 3M84 45c-9-3-18-2-26 3M84 53c-9-3-18-2-26 3" stroke="{WD}" stroke-opacity=".55" stroke-width="2" fill="none"/><path d="M60 29l8-1v27l-4-4-4 5z" fill="{G}"/>',
    # A slate with the first Gujarati letter, ka.
    "class": f'<path d="M14 18h72a5 5 0 0 1 5 5v50a5 5 0 0 1-5 5H14a5 5 0 0 1-5-5V23a5 5 0 0 1 5-5z" fill="{W}"/><path d="M50 18h36a5 5 0 0 1 5 5v50a5 5 0 0 1-5 5H50z" fill="{WD}"/><path d="M17 26h66v44H17z" fill="#2b4a4a"/><path d="M51.3 61.5Q48 61.5 45.1 59.8Q42.3 58 40.5 54.7L42.2 53.4Q44.3 55.9 46.2 56.9Q48.2 57.9 49.8 57.9Q50.9 57.9 51.9 57.6Q52.9 57.2 53.6 56.5Q54.2 55.8 54.2 54.7Q54.2 53.6 53.7 52.6Q53.1 51.6 51.5 50.7L50.2 49.5Q47.8 48.2 46.3 46.6Q44.8 45 44.8 43.2Q44.8 41.8 45.6 40.7Q46.4 39.6 47.8 39Q49.1 38.4 50.9 38.4Q51.7 38.4 52.5 38.5L53.5 41.7L53.1 42.1Q51.4 42.2 50.2 42.7Q49.1 43.3 49.1 44.4Q49.1 45.3 49.9 46.2Q50.7 47.1 52.4 48.3L53.7 49.4Q56 50.8 57.2 52.5Q58.5 54.2 58.5 56Q58.5 58.5 56.5 60Q54.5 61.5 51.3 61.5ZM47.4 54 45.1 51.1V50.5L56.1 44.6L58.5 47.5V48.2Z" fill="{CR}" transform="translate(50 48) scale(1.25) translate(-50 -50)"/><path d="M60 88l26-7 1.500 5-26 7z" fill="{CR}"/>',
    # A thali.
    "community": f'<ellipse cx="50" cy="54" rx="44" ry="34" fill="#8f98a8"/><ellipse cx="50" cy="50" rx="44" ry="34" fill="#dfe4ec"/><ellipse cx="50" cy="50" rx="37" ry="27.500" fill="#c3cad6"/><ellipse cx="33" cy="40" rx="12" ry="9" fill="#eef1f6"/><ellipse cx="33" cy="41" rx="9.500" ry="6.800" fill="{G}"/><ellipse cx="57" cy="35" rx="12" ry="9" fill="#eef1f6"/><ellipse cx="57" cy="36" rx="9.500" ry="6.800" fill="#5f8f3c"/><path d="M24 60c2-9 24-11 28 0c-4 9-24 9-28 0z" fill="{CR}"/><circle cx="68" cy="57" r="13" fill="#d99a4e"/><path d="M68 44a13 13 0 0 1 0 26c6-7 6-19 0-26z" fill="#b8763a"/><circle cx="63" cy="54" r="2" fill="#8a5426"/><circle cx="68" cy="62" r="1.800" fill="#8a5426"/>',
    # A cricket bat and ball.
    "youth": f'<g transform="rotate(32 52 50)"><path d="M47 4h10v30H47z" fill="{R}"/><path d="M52 4h5v30h-5z" fill="{RD}"/><path d="M47 11h10M47 18h10M47 25h10" stroke="{CR}" stroke-width="2"/><path d="M41 38q0-6 6-6h10q6 0 6 6v50q0 7-11 7t-11-7z" fill="{CR}"/><path d="M52 32h5q6 0 6 6v50q0 7-11 7z" fill="{CRD}"/><path d="M44 40h16M44 45h16" stroke="{G}" stroke-width="2.5"/></g><circle cx="78" cy="78" r="14" fill="{R}"/><path d="M78 64a14 14 0 0 1 0 28c7-8 7-20 0-28z" fill="{RD}"/><path d="M69 68q7 10 1 21" stroke="{CR}" stroke-width="2" stroke-dasharray="2.5 2" fill="none"/>',
    # A serving bucket and its ladle.
    "seva": f'<path d="M20 40Q50-6 80 40" stroke="#8f98a8" stroke-width="3.5" fill="none"/><path d="M18 40h64l-8 46q-1 6-7 6H33q-6 0-7-6z" fill="#dfe4ec"/><path d="M50 40h32l-8 46q-1 6-7 6H50z" fill="#aab2c0"/><path d="M21 56h58M23 68h54" stroke="#8f98a8" stroke-width="2"/><ellipse cx="50" cy="40" rx="32" ry="9" fill="#eef1f6"/><ellipse cx="50" cy="41" rx="27" ry="6.5" fill="{G}"/><path d="M58 40L82 8" stroke="{GD}" stroke-width="5" stroke-linecap="round"/><path d="M46 40q1 7 8 7t9-6z" fill="{GD}"/>',
    # A marigold.
    "other": '<path d="M50 60C30 62 14 76 10 92C30 94 46 82 50 60z" fill="#5f8f3c"/><path d="M50 60C70 62 86 76 90 92C70 94 54 82 50 60z" fill="#3f6b2c"/>' + marigold(50, 44, 36),
}


def thing(kind):
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" fill="none">{THINGS[kind]}</svg>'


def light(svg):
    """Whole points only in the big shapes' paths: nobody can see a tenth of
    a point on a drawing this size, and a phone downloads less."""
    return re.sub(
        r'\bd="([^"]*)"',
        lambda m: 'd="' + re.sub(r"-?\d*\.\d+", lambda v: str(round(float(v[0]))), m[1]) + '"',
        svg,
    )


def main():
    for style in STYLES:
        for sky in SKIES:
            (OUT / "mandirs" / f"{style}-{sky}.svg").write_text(light(cover(style, sky)))
    for sky in SKIES:
        (OUT / f"skyline-{sky}.svg").write_text(light(skyline(sky)))
    for name in POSTERS:
        (OUT / "festivals" / f"{name}.svg").write_text(poster(name))
    (OUT / "things").mkdir(exist_ok=True)
    for kind in THINGS:
        (OUT / "things" / f"{kind}.svg").write_text(thing(kind))


if __name__ == "__main__":
    main()
