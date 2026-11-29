"""The right answers for the accuracy test set (decision 0035).

Reads each saved website (tests/fixtures/accuracy/sites/*.json) with its own
code, written separately from Toran's readers and using a different
calendar library, and writes down every date each event happens on in the
six months after the site was saved: name, date, start time, end time,
place and price, as the website gives them. Toran's readers are then
scored against these answers (tests/unit/accuracy-set.test.ts), so a
mistake in Toran's reading can't hide in its own answers.

Usage: python3 scripts/accuracy-answers.py <sites-dir> <answers-dir>
Needs: pip install icalendar recurring-ical-events
"""
import html
import json
import re
import sys
from datetime import date, datetime, time, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo

import icalendar
import recurring_ical_events

LONDON = ZoneInfo("Europe/London")
WINDOW_DAYS = 180


def clean(text):
    """Text as a person would read it: entities decoded, tags and extra
    spaces gone."""
    text = html.unescape(html.unescape(str(text or "")))
    text = re.sub(r"<[^>]*>", " ", text)
    return re.sub(r"\s+", " ", text).strip()


def written_time(text):
    """When a listing gives no start time, the one its description gives:
    the first time written like 11:30am (or 7 pm), else like 19:30."""
    text = clean(text)
    m = re.search(r"\b(1[0-2]|0?[1-9])(?:[:.]([0-5][0-9]))?\s*([ap])\.?\s?m\b\.?", text, re.I)
    if m:
        hour = int(m.group(1)) % 12 + (12 if m.group(3).lower() == "p" else 0)
        value = f"{hour:02d}:{m.group(2) or '00'}"
        return "" if value == "00:00" else value
    m = re.search(r"\b([01][0-9]|2[0-3]):([0-5][0-9])\b", text)
    if m and m.group(0) != "00:00":
        return m.group(0)
    return ""


def hhmm(value):
    return value.strftime("%H:%M")


def end_time(start, end):
    """An end time on the start's own day, after it; not a site's 23:59 for
    'the end of the day'."""
    if end is None or end.date() != start.date():
        return ""
    if end <= start or hhmm(end) >= "23:59":
        return ""
    return hhmm(end)


def days(first, last):
    """Every day from first to last, inclusive."""
    d = first
    while d <= last:
        yield d
        d += timedelta(days=1)


def from_ics(text, window):
    out = []
    cal = icalendar.Calendar.from_ical(text)
    start, stop = window
    for ev in recurring_ical_events.of(cal).between(start, stop):
        if str(ev.get("STATUS", "")).upper() == "CANCELLED":
            continue
        title = clean(ev.get("SUMMARY"))
        place = clean(ev.get("LOCATION"))
        written = written_time(f"{title} {ev.get('DESCRIPTION') or ''}")
        s = ev.decoded("DTSTART")
        e = ev.decoded("DTEND") if ev.get("DTEND") else None
        if isinstance(s, datetime):
            s = s.astimezone(LONDON) if s.tzinfo else s.replace(tzinfo=LONDON)
            if isinstance(e, datetime):
                e = e.astimezone(LONDON) if e.tzinfo else e.replace(tzinfo=LONDON)
            # Midnight to midnight is a whole day.
            if hhmm(s) == "00:00" and (e is None or hhmm(e) == "00:00"):
                last = (e.date() - timedelta(days=1)) if e and e.date() > s.date() else s.date()
                for d in days(s.date(), last):
                    out.append(answer(title, d, written, "", place, ""))
            else:
                out.append(answer(title, s.date(), hhmm(s), end_time(s, e), place, ""))
        else:
            # A date: all day, and DTEND is the day after the last.
            last = (e - timedelta(days=1)) if isinstance(e, date) and e > s else s
            for d in days(s, last):
                out.append(answer(title, d, written, "", place, ""))
    return out


def parse_local(value):
    """'2026-11-29 11:30:00' or '2026-11-29T11:30:00', in London."""
    m = re.match(r"^(\d{4}-\d{2}-\d{2})(?:[ T](\d{2}):(\d{2}))?", str(value or ""))
    if not m:
        return None
    d = date.fromisoformat(m.group(1))
    if not m.group(2):
        return datetime.combine(d, time(0, 0), LONDON)
    return datetime.combine(d, time(int(m.group(2)), int(m.group(3))), LONDON)


def from_events_plugin(data):
    """The Events Calendar's list: times in the site's own zone (London)."""
    out = []
    for ev in data.get("events", []):
        s = parse_local(ev.get("start_date"))
        if not s:
            continue
        e = parse_local(ev.get("end_date"))
        title = clean(ev.get("title"))
        venue = ev.get("venue") or {}
        place = clean(venue.get("venue")) if isinstance(venue, dict) else ""
        cost = clean(ev.get("cost"))
        written = written_time(f"{title} {ev.get('excerpt') or ev.get('description') or ''}")
        if ev.get("all_day"):
            for d in days(s.date(), e.date() if e else s.date()):
                out.append(answer(title, d, written, "", place, cost))
        elif hhmm(s) == "00:00":
            out.append(answer(title, s.date(), written, "", place, cost))
        else:
            out.append(answer(title, s.date(), hhmm(s), end_time(s, e), place, cost))
    return out


def from_events_feed(data):
    """A site's own feed: start_date, start_time, end_time, is_all_day."""
    items = data if isinstance(data, list) else data.get("events") or data.get("data") or []
    out = []
    for ev in items:
        if not isinstance(ev, dict) or not ev.get("start_date"):
            continue
        first = date.fromisoformat(str(ev["start_date"])[:10])
        last = date.fromisoformat(str(ev.get("end_date") or ev["start_date"])[:10])
        title = clean(ev.get("title"))
        place = clean(ev.get("location"))
        start = str(ev.get("start_time") or "")[:5]
        end = str(ev.get("end_time") or "")[:5]
        if ev.get("is_all_day") or not start or start == "00:00":
            written = written_time(f"{title} {ev.get('description') or ''}")
            for d in days(first, max(first, last)):
                out.append(answer(title, d, written, "", place, ""))
        else:
            ok = end and end > start and end < "23:59" and last == first
            out.append(answer(title, first, start, end if ok else "", place, ""))
    return out


def from_page(text):
    """Events a page describes in JSON-LD."""
    out = []
    for block in re.findall(
        r'<script type="application/ld\+json">(.*?)</script>', text, re.S
    ):
        try:
            data = json.loads(block)
        except ValueError:
            continue
        stack = [data]
        while stack:
            node = stack.pop()
            if isinstance(node, list):
                stack.extend(node)
                continue
            if not isinstance(node, dict):
                continue
            kinds = node.get("@type")
            kinds = kinds if isinstance(kinds, list) else [kinds]
            if any(isinstance(k, str) and k.endswith("Event") for k in kinds):
                s = iso(node.get("startDate"))
                e = iso(node.get("endDate"))
                if s:
                    title = clean(node.get("name"))
                    place = place_of(node.get("location"))
                    price = price_of(node.get("offers"))
                    written = written_time(f"{title} {node.get('description') or ''}")
                    if len(str(node.get("startDate"))) <= 10 or hhmm(s) == "00:00":
                        for d in days(s.date(), e.date() if e and e.date() > s.date() else s.date()):
                            out.append(answer(title, d, written, "", place, price))
                    else:
                        out.append(answer(title, s.date(), hhmm(s), end_time(s, e), place, price))
            for key in ("@graph", "event", "events", "subEvent", "itemListElement", "item"):
                if key in node:
                    stack.append(node[key])
    return out


def iso(value):
    if not isinstance(value, str) or not value:
        return None
    try:
        d = datetime.fromisoformat(value.replace("Z", "+00:00"))
    except ValueError:
        return None
    return d.astimezone(LONDON) if d.tzinfo else d.replace(tzinfo=LONDON)


def price_of(offers):
    """What an event costs, from its JSON-LD offers: nothing is Free."""
    if isinstance(offers, list):
        offers = offers[0] if offers else None
    if not isinstance(offers, dict):
        return ""
    price = offers.get("price")
    if price is None or price == "":
        return ""
    try:
        amount = float(price)
    except (TypeError, ValueError):
        return clean(price)
    if amount == 0:
        return "Free"
    shown = f"{amount:g}" if amount != int(amount) else str(int(amount))
    return f"£{shown}" if offers.get("priceCurrency", "GBP") == "GBP" else shown


def place_of(loc):
    if isinstance(loc, list):
        loc = loc[0] if loc else None
    if isinstance(loc, str):
        return clean(loc)
    if not isinstance(loc, dict):
        return ""
    parts = [clean(loc.get("name"))]
    addr = loc.get("address")
    if isinstance(addr, str):
        parts.append(clean(addr))
    elif isinstance(addr, dict):
        parts += [clean(addr.get(k)) for k in ("streetAddress", "addressLocality", "postalCode")]
    return ", ".join(p for p in parts if p)


def answer(title, d, start, end, place, price):
    # Midnight is "no time given".
    if start == "00:00":
        start, end = "", ""
    return {
        "title": title,
        "date": d.isoformat(),
        "time": start,
        "end": end,
        "place": place,
        "price": price,
    }


def answers_for(site):
    saved = datetime.fromisoformat(site["savedAt"].replace("Z", "+00:00"))
    today = saved.astimezone(LONDON).date()
    window = (today, today + timedelta(days=WINDOW_DAYS))
    found = []
    for url, res in site["responses"].items():
        body = res.get("body")
        if not body or url.endswith("/robots.txt"):
            continue
        text = body.strip()
        if text.startswith("BEGIN:VCALENDAR"):
            found += from_ics(text, window)
        elif text.startswith("{") or text.startswith("["):
            try:
                data = json.loads(text)
            except ValueError:
                continue
            if isinstance(data, dict) and isinstance(data.get("events"), list) and "/tribe/" in url:
                found += from_events_plugin(data)
            elif "/api/events" in url:
                found += from_events_feed(data)
        else:
            found += from_page(text)
    # Within the window, each date of each event once. A site can list
    # one event in two or three places (its events plugin, its calendar,
    # the page), saying more in one than another: they're one answer,
    # with the most each says. A date with no time is the same as one at
    # a time, if there's only one.
    groups = {}
    for a in found:
        if not (window[0].isoformat() <= a["date"] < window[1].isoformat()):
            continue
        # A note on when to end a fast ("Break fast 07:58 (sunrise)",
        # "(Fast till noon) for ...", "Parana") isn't an event to go to.
        if re.match(r"^\W*(break\s?fast\b.*\d[:.]\d\d|fast(ing)?\s+(till|until)\b|parana\b)", a["title"], re.I):
            continue
        name = re.sub(r"[^\w]+", " ", a["title"].lower()).strip()
        groups.setdefault((name, a["date"]), []).append(a)
    out = []
    for listed in groups.values():
        times = sorted({a["time"] for a in listed if a["time"]})
        for t in times or [""]:
            same = [a for a in listed if a["time"] == t or (not a["time"] and len(times) <= 1)]
            merged = dict(same[0])
            merged["time"] = t
            for field in ("end", "price"):
                merged[field] = next((a[field] for a in same if a[field]), "")
            # The place as the fullest copy gives it.
            merged["place"] = max((a["place"] for a in same), key=len)
            out.append(merged)
    return sorted(out, key=lambda a: (a["date"], a["time"], a["title"]))


def main():
    sites, out = Path(sys.argv[1]), Path(sys.argv[2])
    out.mkdir(parents=True, exist_ok=True)
    for path in sorted(sites.glob("*.json")):
        site = json.loads(path.read_text())
        answers = answers_for(site)
        (out / path.name).write_text(
            json.dumps({"slug": site["slug"], "savedAt": site["savedAt"], "answers": answers},
                       ensure_ascii=False, indent=1) + "\n"
        )
        print(f"{site['slug']}: {len(answers)} dates")


main()
