#!/usr/bin/env python3
"""Erzeugt die Druck-PDFs für Spielkarten und Geschenkkarte (A4, beidseitig, lange Kante)."""
import json
import random
import re
import sys
from pathlib import Path

import segno
from reportlab.lib.colors import HexColor, black, white
from reportlab.lib.pagesizes import A4
from reportlab.lib.units import mm
from reportlab.lib.utils import simpleSplit
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen import canvas

HERE = Path(__file__).resolve().parent
LISTS = ["songs.json", "songs-asozial.json", "songs-hits.json"]
OUT = HERE / "karten.pdf"
PLAYLIST = HERE / "karten-playlist.pdf"
SPECIAL = HERE / "karten-special-edition.pdf"  # enthält Namen, bleibt lokal (.gitignore)
GIFT = HERE / "geschenkkarte.pdf"
APP_URL = "https://nicomitgg.github.io/test/"
DARK = "#17151F"

CARD = 65 * mm  # wie die Original-Hitster-Karten
COLS, ROWS = 3, 4
QR = 44 * mm  # inklusive Ruhezone
BLEED = 2 * mm  # nur Vorderseite: läuft außen über die Schnittkante
W, H = A4
X0, Y0 = (W - COLS * CARD) / 2, (H - ROWS * CARD) / 2
FONT = "Anton"
COLORS = ["#FFD23F", "#FF7A59", "#6EDCC4", "#B79CFF", "#8CCBFF"]


def load_songs(source, seen):
    songs = json.loads(source.read_text(encoding="utf-8"))
    for s in songs:
        sid = s["spotifyId"]
        if not re.fullmatch(r"[A-Za-z0-9]{22}", sid):
            raise SystemExit(f"Ungültige Spotify-ID bei {s['title']!r}: {sid}")
        if sid in seen:
            raise SystemExit(f"Spotify-ID doppelt vergeben: {sid}")
        seen.add(sid)
    return songs


def mix(songs):
    """Mischt so, dass jeder Interpret über den ganzen Stapel verteilt ist.

    Der feste Startwert hält die Reihenfolge gleich, damit man Blätter nach
    und nach drucken kann.
    """
    rng = random.Random(1)
    groups = {}
    for s in songs:
        lead = re.split(r" feat\. |, | & (?!Abdi|Ford)| \(", s["artist"])[0]
        groups.setdefault(lead, []).append(s)
    placed = []
    for group in groups.values():
        rng.shuffle(group)
        offset = rng.random()
        placed += [((i + offset) / len(group), s) for i, s in enumerate(group)]
    return [s for _, s in sorted(placed, key=lambda p: p[0])]


def cell(i, mirrored):
    """Linke untere Ecke von Karte i; Rückseiten sind spaltenweise gespiegelt."""
    row, col = divmod(i, COLS)
    if mirrored:
        col = COLS - 1 - col
    return X0 + col * CARD, Y0 + (ROWS - 1 - row) * CARD


def backgrounds(c, count, mirrored, bleed, color):
    """Alle Flächen zuerst, damit der Überlauf keinen Inhalt verdeckt."""
    for i in range(count):
        x, y = cell(i, mirrored)
        c.setFillColor(HexColor(color(*divmod(i, COLS))))
        c.rect(x - bleed, y - bleed, CARD + 2 * bleed, CARD + 2 * bleed, stroke=0, fill=1)


def back_color(row, col):
    """Nachbarn haben immer verschiedene Farben: Der Farbwechsel ist die Schnittlinie."""
    return COLORS[(col + 2 * row) % len(COLORS)]


def crop_marks(c, x0=X0, y0=Y0, cols=COLS, rows=ROWS):
    c.setStrokeColor(black)
    c.setLineWidth(0.25)
    gap, length = 2.5 * mm, 2 * mm  # seitlich sind nur 7,5 mm Platz
    right, top = x0 + cols * CARD, y0 + rows * CARD
    for i in range(cols + 1):
        x = x0 + i * CARD
        c.line(x, y0 - gap, x, y0 - gap - length)
        c.line(x, top + gap, x, top + gap + length)
    for i in range(rows + 1):
        y = y0 + i * CARD
        c.line(x0 - gap, y, x0 - gap - length, y)
        c.line(right + gap, y, right + gap + length, y)


def draw_qr(c, x, y, url):
    qx, qy = x + (CARD - QR) / 2, y + (CARD - QR) / 2
    c.setFillColor(white)
    c.roundRect(qx, qy, QR, QR, 2.5 * mm, stroke=0, fill=1)
    qr = segno.make(url, error="m", micro=False)
    rows = [list(r) for r in qr.matrix_iter(border=4)]
    m = QR / len(rows)
    c.setFillColor(black)
    path = c.beginPath()
    for r, line in enumerate(rows):
        for k, dark in enumerate(line):
            if dark:
                path.rect(qx + k * m, qy + QR - (r + 1) * m, m, m)
    c.drawPath(path, stroke=0, fill=1)


def fit(text, width, size, max_lines):
    """Größte Schrift, bei der der Text in max_lines Zeilen passt."""
    while True:
        lines = simpleSplit(text, FONT, size, width)
        fits = all(pdfmetrics.stringWidth(l, FONT, size) <= width for l in lines)
        if fits and len(lines) <= max_lines:
            # Zeilen angleichen, damit kein einzelnes Wort übrig bleibt
            while len(narrower := simpleSplit(text, FONT, size, width - 1)) == len(lines) > 1:
                if any(pdfmetrics.stringWidth(l, FONT, size) > width - 1 for l in narrower):
                    break
                lines, width = narrower, width - 1
            return lines, size
        size -= 0.5
        if size < 6:
            raise SystemExit(f"Text zu lang für die Karte: {text}")


def draw_back(c, x, y, song):
    cx, width = x + CARD / 2, CARD - 12 * mm
    c.setFillColor(black)
    c.setFont(FONT, 58)
    c.drawCentredString(cx, y + CARD / 2 - 7.8 * mm, str(song["year"]))
    lines, size = fit(song["artist"], width, 16, 2)
    c.setFont(FONT, size)
    for i, line in enumerate(lines):
        c.drawCentredString(cx, y + CARD - 12 * mm - i * size * 1.25, line)
    lines, size = fit(song["title"], width, 16, 2)
    c.setFont(FONT, size)
    for i, line in enumerate(lines):
        c.drawCentredString(cx, y + 8 * mm + (len(lines) - 1 - i) * size * 1.25, line)


def new_pdf(out, title):
    c = canvas.Canvas(str(out), pagesize=A4, invariant=1)
    c.setTitle(title)
    # Druckdialoge sollen nicht verkleinern
    c.setViewerPreference("PrintScaling", "None")
    c.setViewerPreference("Duplex", "DuplexFlipLongEdge")
    return c


def centered(c, x, y, size, line):
    c.setFont(FONT, size)
    c.drawCentredString(x + CARD / 2, y, line)


def draw_info_front(c, x, y, heading):
    """Karte mit dem QR-Code der Web-App."""
    draw_qr(c, x, y, APP_URL)
    c.setFillColor(white)
    centered(c, x, y + 57.2 * mm, 15, heading)
    centered(c, x, y + 4.6 * mm, 9.5, "Mit der Handykamera scannen")


def draw_info_back(c, x, y, names=None):
    """Kurzanleitung; mit names wird die Überschrift zweizeilig."""
    c.setFillColor(black)
    if names:
        size = min(17, 17 * (CARD - 10 * mm) / pdfmetrics.stringWidth(names, FONT, 17))
        # Oberkante wie bei der einzeiligen Überschrift
        ascent = 0.86  # Höhe der Großbuchstaben in Anton
        centered(c, x, y + 53 * mm + (20 - size) * ascent, size, names)
        centered(c, x, y + 48.3 * mm, 13, "Hitster Special Edition")
        top, step = 41.3, 6.4
    else:
        centered(c, x, y + 53 * mm, 20, "Deutschrap-Hitster")
        top, step = 43.5, 7
    c.setFont(FONT, 12)
    for i, line in enumerate(["QR-Code scannen", "Mit Spotify anmelden", "Karte scannen und Jahr,"]):
        c.drawString(x + 7.5 * mm, y + (top - i * step) * mm, f"{i + 1}.")
        c.drawString(x + 13 * mm, y + (top - i * step) * mm, line)
    c.drawString(x + 13 * mm, y + (top - 2 * step - 6) * mm, "Interpret und Song raten")
    centered(c, x, y + 15 * mm, 9.5, "Schick Nico vorher deinen Spotify-Namen")
    centered(c, x, y + 10.5 * mm, 9.5, "und deine E-Mail, sonst geht es nicht.")
    centered(c, x, y + 5 * mm, 9.5, "Spotify Premium nötig")


def write_gift(out):
    """Eine Karte mit dem QR-Code der Web-App, auf beiden Seiten in der Blattmitte."""
    c = new_pdf(out, "Deutschrap-Hitster Geschenkkarte")
    x, y = (W - CARD) / 2, (H - CARD) / 2

    def base(color, bleed):
        crop_marks(c, x, y, 1, 1)
        c.setFillColor(HexColor(color))
        c.rect(x - bleed, y - bleed, CARD + 2 * bleed, CARD + 2 * bleed, stroke=0, fill=1)

    base(DARK, BLEED)
    draw_info_front(c, x, y, "Deutschrap-Hitster")
    c.showPage()
    base(COLORS[0], 0)
    draw_info_back(c, x, y)
    c.showPage()
    c.save()
    print(f"Geschenkkarte -> {out}")


def write_pdf(songs, out, title=None):
    """Mit title kommt nach dem letzten Song eine Titelkarte dazu."""
    c = new_pdf(out, "Deutschrap-Hitster Karten")
    per_page = COLS * ROWS
    cards = songs + ([None] if title else [])
    for start in range(0, len(cards), per_page):
        batch = cards[start:start + per_page]
        crop_marks(c)
        backgrounds(c, len(batch), False, BLEED, lambda row, col: DARK)
        for i, song in enumerate(batch):
            if song is None:
                draw_info_front(c, *cell(i, False), "Hitster Special Edition")
                continue
            draw_qr(c, *cell(i, False), f"https://open.spotify.com/track/{song['spotifyId']}")
        c.showPage()
        crop_marks(c)
        backgrounds(c, len(batch), True, 0, back_color)  # Farbe endet genau an der Schnittkante
        for i, song in enumerate(batch):
            if song is None:
                draw_info_back(c, *cell(i, True), title)
                continue
            draw_back(c, *cell(i, True), song)
        c.showPage()
    c.save()
    print(f"{len(songs)} Karten -> {out}")


def main():
    pdfmetrics.registerFont(TTFont(FONT, str(HERE / "fonts" / "Anton-Regular.ttf")))
    seen = set()  # über alle Listen, damit kein Song doppelt vorkommt
    songs = [s for name in LISTS for s in load_songs(HERE.parent / name, seen)]
    write_pdf(mix(songs), OUT)
    # Eigenes Paket, darf Songs aus den anderen Listen enthalten
    playlist = mix(load_songs(HERE.parent / "songs-playlist.json", set()))
    write_pdf(playlist, PLAYLIST)
    if len(sys.argv) > 1:  # Namen für die Titelkarte, z. B. "Anna, Ben & Cem"
        write_pdf(playlist, SPECIAL, sys.argv[1])
    write_gift(GIFT)


if __name__ == "__main__":
    main()
