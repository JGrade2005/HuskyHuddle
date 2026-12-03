"""Builds Husky Pixel, the app's pixel display font, from Pixelify Sans.

Pixelify Sans draws its 5 like its S, its B like its 8, its Z like its 2, and its 7 with the same
hooked top as its 1. This script redraws those four on the font's own pixel grid, renames the
font, and saves it as WOFF2. Every other character is left as it is.

    python3 -m venv .venv && .venv/bin/pip install fonttools brotli
    curl -L -o PixelifySans.ttf \
      'https://github.com/google/fonts/raw/main/ofl/pixelifysans/PixelifySans%5Bwght%5D.ttf'
    .venv/bin/python scripts/build-husky-pixel-font.py PixelifySans.ttf \
      src/assets/fonts/husky-pixel.woff2

Pixelify Sans is under the SIL Open Font License 1.1, so the modified font is too. The license
is kept next to the font in src/assets/fonts/OFL.txt.
"""

import sys

from fontTools.ttLib import TTFont
from fontTools.ttLib.tables import ttProgram
from fontTools.ttLib.tables._g_l_y_f import Glyph, GlyphCoordinates
from fontTools.ttLib.tables.TupleVariation import TupleVariation
from fontTools.varLib.instancer import instantiateVariableFont

# Every glyph in Pixelify Sans is a union of pixel squares that overlap their neighbours a little.
# These are the squares' edges in font units at the lightest weight (400) and the boldest (700),
# taken from the font. Columns run left to right, rows bottom to top.
COLUMNS = {
    400: [(60, 161), (151, 251), (241, 343), (333, 433), (423, 525)],
    700: [(61, 188), (149, 276), (237, 365), (326, 453), (414, 542)],
}
ROWS = {
    400: [(-12, 88), (78, 179), (169, 270), (260, 359), (350, 450), (440, 540), (530, 631)],
    700: [(-11, 125), (74, 211), (160, 297), (246, 381), (331, 467), (416, 552), (501, 638)],
}

# The redrawn glyphs, top row first.
REDRAWN = {
    # A flat top and a straight left side, so it no longer matches the S.
    "five": ("#####", "#....", "####.", "....#", "....#", "#...#", ".###."),
    # A flat top with no hook, so it no longer matches the 1.
    "seven": ("#####", "....#", "...#.", "..#..", "..#..", "..#..", "..#.."),
    # A straight left side with square corners, like the D, so it no longer matches the 8.
    "B": ("####.", "#...#", "#...#", "####.", "#...#", "#...#", "####."),
    # A diagonal, so it no longer matches the 2.
    "Z": ("#####", "....#", "...#.", "..#..", ".#...", "#....", "#####"),
}

# Glyphs the font already draws this way, used to check the grid above before anything changes.
UNCHANGED = {
    "zero": (".###.", "#...#", "#...#", "#...#", "#...#", "#...#", ".###."),
    "seven": (".###.", "#...#", "....#", "....#", "....#", "....#", "....#"),
}

FAMILY = "Husky Pixel"
NOTE = " Modified for Husky Huddle in 2026: the 5, 7, B and Z are redrawn."
# Name records that must keep Pixelify Sans' wording: copyright, trademark, and credits.
KEPT_NAMES = {0, 7, 8, 9, 10, 11, 12, 13, 14}

Point = tuple[int, int]


def edges(lines: tuple[str, ...]) -> tuple[list[int], list[int], set[Point]]:
    """Returns the sorted column and row edges at weight 400 and the inked cells between them."""
    pixels = [
        (column, len(lines) - 1 - row)
        for row, line in enumerate(lines)
        for column, mark in enumerate(line)
        if mark == "#"
    ]
    xs = sorted({x for pair in COLUMNS[400] for x in pair})
    ys = sorted({y for pair in ROWS[400] for y in pair})
    inked = set()
    for i in range(len(xs) - 1):
        for j in range(len(ys) - 1):
            middle_x = (xs[i] + xs[i + 1]) / 2
            middle_y = (ys[j] + ys[j + 1]) / 2
            if any(
                COLUMNS[400][c][0] <= middle_x <= COLUMNS[400][c][1]
                and ROWS[400][r][0] <= middle_y <= ROWS[400][r][1]
                for c, r in pixels
            ):
                inked.add((i, j))
    return xs, ys, inked


def trace(inked: set[Point]) -> list[list[Point]]:
    """Traces the outline of the inked cells as clockwise outer and counterclockwise inner loops.

    Points are edge indices, not font units, so both weights get the same points in the same order.
    """
    following: dict[Point, Point] = {}
    for i, j in inked:
        sides = (
            ((i - 1, j), (i, j), (i, j + 1)),
            ((i, j + 1), (i, j + 1), (i + 1, j + 1)),
            ((i + 1, j), (i + 1, j + 1), (i + 1, j)),
            ((i, j - 1), (i + 1, j), (i, j)),
        )
        for neighbour, start, end in sides:
            if neighbour not in inked:
                if start in following:
                    raise ValueError(f"Two outlines touch at {start}")
                following[start] = end
    loops = []
    while following:
        start = min(following, key=lambda point: (point[1], point[0]))
        loop = [start]
        point = following.pop(start)
        while point != start:
            loop.append(point)
            point = following.pop(point)
        corners = [
            point
            for k, point in enumerate(loop)
            if not (
                (loop[k - 1][0] == point[0] == loop[(k + 1) % len(loop)][0])
                or (loop[k - 1][1] == point[1] == loop[(k + 1) % len(loop)][1])
            )
        ]
        loops.append(corners)
    return loops


def outline(lines: tuple[str, ...]) -> dict[int, list[list[Point]]]:
    """Returns the glyph's loops in font units at weights 400 and 700."""
    xs, ys, inked = edges(lines)
    weights = {}
    for weight in (400, 700):
        by_x = dict(zip(xs, [0] * len(xs), strict=True))
        by_y = dict(zip(ys, [0] * len(ys), strict=True))
        for light, heavy in zip(COLUMNS[400], COLUMNS[weight], strict=True):
            by_x[light[0]], by_x[light[1]] = heavy
        for light, heavy in zip(ROWS[400], ROWS[weight], strict=True):
            by_y[light[0]], by_y[light[1]] = heavy
        if [by_x[x] for x in xs] != sorted(by_x[x] for x in xs) or [by_y[y] for y in ys] != sorted(
            by_y[y] for y in ys
        ):
            raise ValueError(f"Pixel edges change order at weight {weight}")
        weights[weight] = [[(by_x[xs[i]], by_y[ys[j]]) for i, j in loop] for loop in trace(inked)]
    return weights


def check_grid(font: TTFont, bold: TTFont) -> None:
    """Fails unless redrawing UNCHANGED glyphs from their pixels gives the font's own outlines."""
    for name, lines in UNCHANGED.items():
        drawn = outline(lines)
        for weight, source in ((400, font), (700, bold)):
            glyf = source["glyf"]
            coordinates, ends, _ = glyf[name].getCoordinates(glyf)
            ours = {point for loop in drawn[weight] for point in loop}
            theirs = {(round(x), round(y)) for x, y in coordinates}
            if ours != theirs or len(ends) != len(drawn[weight]):
                raise ValueError(f"The pixel grid does not match {name} at weight {weight}")


def replace(font: TTFont, name: str, lines: tuple[str, ...]) -> None:
    """Swaps in a redrawn glyph and its bold variation, keeping its width."""
    # Read before the outline changes: the table is decoded against the glyph's point count.
    old = font["gvar"].variations[name][0].coordinates
    drawn = outline(lines)
    light = [point for loop in drawn[400] for point in loop]
    heavy = [point for loop in drawn[700] for point in loop]
    glyph = Glyph()
    glyph.numberOfContours = len(drawn[400])
    glyph.coordinates = GlyphCoordinates(light)
    glyph.endPtsOfContours = []
    total = 0
    for loop in drawn[400]:
        total += len(loop)
        glyph.endPtsOfContours.append(total - 1)
    glyph.flags = bytearray([1] * len(light))
    glyph.program = ttProgram.Program()
    glyph.program.fromBytecode(b"")
    glyf = font["glyf"]
    glyf[name] = glyph
    glyph.recalcBounds(glyf)
    width, _ = font["hmtx"][name]
    font["hmtx"][name] = (width, glyph.xMin)
    phantom = [delta or (0, 0) for delta in old[-4:]]
    moves = [(x1 - x0, y1 - y0) for (x0, y0), (x1, y1) in zip(light, heavy, strict=True)]
    font["gvar"].variations[name] = [TupleVariation({"wght": (0.0, 1.0, 1.0)}, moves + phantom)]


def rename(font: TTFont) -> None:
    """Names the font Husky Pixel and notes the change after the copyright."""
    for record in font["name"].names:
        text = record.toUnicode()
        if record.nameID == 0:
            record.string = text + NOTE
        elif record.nameID not in KEPT_NAMES:
            text = text.replace("Pixelify Sans", FAMILY)
            record.string = text.replace("PixelifySans", "HuskyPixel")


def main(source: str, target: str) -> None:
    """Builds the font from the Pixelify Sans variable TTF at `source` into WOFF2 at `target`."""
    # Keeping the source's timestamp makes every build of the same source identical.
    font = TTFont(source, recalcTimestamp=False)
    bold = instantiateVariableFont(TTFont(source), {"wght": 700})
    check_grid(font, bold)
    for name, lines in REDRAWN.items():
        replace(font, name, lines)
    rename(font)
    font.flavor = "woff2"
    font.save(target)


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit("Usage: build-husky-pixel-font.py PixelifySans.ttf husky-pixel.woff2")
    main(sys.argv[1], sys.argv[2])
