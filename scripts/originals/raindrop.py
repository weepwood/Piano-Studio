"""Generate the 4th edition's printable grand staff from the checked performance.
Run python3 scripts/originals/raindrop.py from the repository root.
Requires fontTools, the project's Bravura font and Noto Sans CJK Regular.
"""
from collections import defaultdict
import json
from pathlib import Path
import sys
import zlib

from fontTools.pens.basePen import BasePen
from fontTools.ttLib import TTFont

SOURCE = Path("docs/creative/sixth-raindrop")
OUT = Path("public/scores/sixth-raindrop")
song = json.loads(SOURCE.with_suffix(".json").read_text(encoding="utf8"))
music = TTFont("node_modules/@vexflow-fonts/bravura/bravura.otf")
chinese = TTFont("/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc", fontNumber=2)
W, H, U = 595, 842, 5.5
LEFT, RIGHT, START = 42, 562, 108
WIDTH = (RIGHT - START) / 4
TITLE = "第六滴雨"
sections = {s["bar"]: s for s in song["sections"]}
events = defaultdict(list)
for note in song["notes"]:
    # Quantize only the engraving. The source uses an 8 tick spread for inner notes
    # and a small release gap. These are deliberately preserved in the MIDI.
    m, tick = divmod(note["tick"], 1440)
    assert tick % 240 in (0, 8)
    events[m + 1, note["hand"]].append((tick // 240, round(note["ticks"]/240), note["midi"]))

commands = []
emit = commands.append


class Outline(BasePen):
    def _moveTo(self, p):
        emit("%.2f %.2f m" % p)

    def _lineTo(self, p):
        emit("%.2f %.2f l" % p)

    def _curveToOne(self, a, b, c):
        emit("%.2f %.2f %.2f %.2f %.2f %.2f c" % (*a, *b, *c))

    def _closePath(self):
        emit("h")


def glyph(font, code, x, y, size):
    name = font.getBestCmap()[code]
    scale = size / font["head"].unitsPerEm
    emit(f"q {scale:.7f} 0 0 {scale:.7f} {x:.2f} {H-y:.2f} cm")
    gs = font.getGlyphSet()
    gs[name].draw(Outline(gs))
    emit("f Q")
    return font["hmtx"][name][0] * scale


def cn(text, x, y, size):
    for c in text:
        x += glyph(chinese, ord(c), x, y, size)


def symbol(code, x, y, factor=1):
    return glyph(music, code, x, y, U*4*factor)


def text(s, x, y, size=9, font="F"):
    emit(f"BT /{font} {size} Tf {x:.2f} {H-y:.2f} Td ({s}) Tj ET")


def line(x1, y1, x2, y2, width=0.55):
    emit(f"{width} w {x1:.2f} {H-y1:.2f} m {x2:.2f} {H-y2:.2f} l S")


def pos(p, top, hand):
    # Diatonic distance from F5 (treble) or A3 (bass), D major spelling.
    step = {1: 0, 2: 1, 4: 2, 6: 3, 7: 4, 9: 5, 11: 6}[p % 12]
    return top + ((38 if hand == "right" else 26) - ((p//12-1)*7 + step))*U/2


def staff(top, hand):
    for i in range(5):
        line(LEFT, top+i*U, RIGHT, top+i*U, 0.42)
    treble = hand == "right"
    symbol(0xE050 if treble else 0xE062, LEFT+5, top+(3 if treble else 1)*U)
    for j in (0, 1):
        symbol(0xE262, LEFT+26+j*7, top+(j*1.5 + (0 if treble else 1))*U)
    for n, row in ((6, 1), (8, 3)):
        symbol(0xE080+n, LEFT+44, top+row*U)


def measure(m, hand, x, top):
    where = lambda j: x + 10 + j * (WIDTH-14) / 6
    groups = defaultdict(list)
    for j, dur, pitch in events[m, hand]:
        groups[j, dur].append(pos(pitch, top, hand))
    if not groups:
        symbol(0xE4E3, x+WIDTH*.48, top+U)
        return
    used = set()
    beams = defaultdict(list)
    for (j, dur), ys in sorted(groups.items()):
        assert 0 <= j < j+dur <= 6
        used.update(range(j, j+dur))
        # At bar 62 the last quarter of the answer continues below two eighths.
        separate = m == 62 and hand == "right" and j >= 4
        up = (dur == 1) if separate else (sum(ys)/len(ys) >= top+2*U)
        xx = where(j)
        for y in ys:
            assert top-6*U < y < top+10*U
            for row in range(-1, -7, -1):
                if y <= top+row*U:
                    line(xx-2, top+row*U, xx+9, top+row*U, .7)
            for row in range(5, 11):
                if y >= top+row*U:
                    line(xx-2, top+row*U, xx+9, top+row*U, .7)
            symbol(0xE0A3 if dur >= 4 else 0xE0A4, xx, y)
            if dur in (3, 6):
                at = (top-y)/U
                symbol(0xE1E7, xx+9.5, y-U/2 if at.is_integer() else y)
        if dur == 1:
            beams[j//3].append((j, xx, ys))
        else:
            stem(xx, ys, up)
    for beat in beams.values():
        ys = [y for _, _, chord in beat for y in chord]
        up = (m == 62 and hand == "right") or sum(ys)/len(ys) >= top+2*U
        if len(beat) == 1:
            j, xx, notes = beat[0]
            sx, sy = stem(xx, notes, up)
            symbol(0xE240 if up else 0xE241, sx, sy)
        else:
            assert beat[-1][0]-beat[0][0]+1 == len(beat)
            sy = min(ys)-U*3 if up else max(ys)+U*3
            stems = [stem(xx, notes, up, sy)[0] for _, xx, notes in beat]
            line(stems[0]-.3, sy, stems[-1]+.3, sy, 2.6)
    for j in set(range(6))-used:
        symbol(0xE4E6, where(j), top+2*U)


def stem(x, ys, up, end=None):
    xx = x + (6.45 if up else .35)
    if end is None:
        end = min(ys)-U*3.3 if up else max(ys)+U*3.3
    line(xx, max(ys) if up else min(ys), xx, end, .72)
    return xx, end


def system(first, top):
    lower = top + 65
    staff(top, "right")
    staff(lower, "left")
    line(LEFT, top, LEFT, lower+4*U, 1.05)
    # A single brace joins the two five-line staves.
    mid = (top+lower+4*U)/2
    emit(f"1.4 w 38 {H-top} m 26 {H-top-10} 45 {H-mid+10} 31 {H-mid} c "
         f"45 {H-mid-10} 26 {H-lower-12} 38 {H-lower-4*U} c S")
    for k in range(4):
        m = first + k
        x = START + k*WIDTH
        bar = song["bars"][m-1]
        if m in sections:
            cn(sections[m]["name"], x, top-44, 10)
        text(f"{m:02}", x, top-31, 8, "B")
        text(bar["chord"], x+19, top-31, 9, "B")
        symbol(0xE1D5, x+72, top-31, .53)
        symbol(0xE1E7, x+77, top-32, .63)
        text("= "+str(bar["tempo"]), x+81, top-31, 7.5)
        measure(m, "right", x, top)
        measure(m, "left", x, lower)
        line(x+WIDTH, top, x+WIDTH, lower+4*U, 2 if m==72 else .65)
        if m == 72:
            line(x+WIDTH-4, top, x+WIDTH-4, lower+4*U)
        if m in (1, 9, 19, 31, 36, 41, 49, 53, 55, 61, 63, 65, 69, 72):
            v = max(n["velocity"] for n in song["notes"] if n["role"]=="lead" and n["tick"]//1440==m-1)
            mark = ("pp","p","mp","mf","f","ff")[sum(v>=b for b in (38,50,60,75,93))]
            text(mark, x+14, top+44, 10, "I")


def build():
    # A4 pages, four systems per page, four bars per system (pageFor).
    pages = []
    for i in range(5):
        commands.clear()
        emit("0.08 0.13 0.17 rg 0.08 0.13 0.17 RG")
        cn(TITLE, 34, 44, 19)
        text("THE SIXTH RAINDROP", 133, 43, 10, "B")
        cn("弦间原创   /   钢琴独奏   /   第四版", 401, 43, 9)
        line(34, 60, RIGHT, 60, .8)
        cn("D 大调    6/8    每拍三格，按和声轻换踏板", 34, 78, 9)
        text(f"PIANO     /     {i+1}  OF  5", 477, 78, 8)
        for r in range(4):
            m = i*16+r*4+1
            if m <= 72:
                system(m, 144+r*175)
        if i == 4:
            cn("演奏提示", 42, 505, 14)
            cn("从第 19 小节听低处的回答，第 45 小节让左手接过这一句。", 42, 535, 10)
            cn("第 54 小节末松开双手和踏板。第 55 小节起，把高音唱在八度与内声之上。", 42, 555, 10)
            cn("故事段落", 42, 610, 14)
            for j, (bar, sec) in enumerate(sections.items()):
                x, y = 42+(j%4)*132, 646+(j//4)*36
                text(str(bar), x, y, 10, "B")
                cn(sec["name"], x+20, y, 10)
                t = int(sec["start"])
                text(f"{t//60}:{t%60:02}", x+78, y, 9)
        line(34, 795, RIGHT, 795)
        text("XIANJIAN     /     ORIGINAL PIANO SERIES", 34, 812, 8)
        text(f"{i*16+1:02}  -  {min(72,i*16+16)}", 524, 812, 8)
        pages.append(zlib.compress("\n".join(commands).encode("ascii"), 9))
    objects = [b"<< /Type /Catalog /Pages 2 0 R >>",
               b"<< /Type /Pages /Count 5 /Kids [6 0 R 8 0 R 10 0 R 12 0 R 14 0 R] >>"]
    for name in ("Helvetica","Helvetica-Bold","Times-BoldItalic"):
        objects.append(f"<< /Type /Font /Subtype /Type1 /BaseFont /{name} >>".encode())
    for i, stream in enumerate(pages):
        objects.append((f"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 {W} {H}] "
                        "/Resources << /Font << /F 3 0 R /B 4 0 R /I 5 0 R >> >> "
                        f"/Contents {7+2*i} 0 R >>").encode())
        objects.append(f"<< /Length {len(stream)} /Filter /FlateDecode >>\nstream\n".encode()+stream+b"\nendstream")
    pdf = bytearray(b"%PDF-1.4\n%\xd3\xeb\xe9\xe1\n")
    starts = []
    for i, obj in enumerate(objects, 1):
        starts.append(len(pdf))
        pdf.extend(f"{i} 0 obj\n".encode()+obj+b"\nendobj\n")
    start = len(pdf)
    pdf.extend(f"xref\n0 {len(objects)+1}\n0000000000 65535 f \n".encode())
    for pos in starts:
        pdf.extend(f"{pos:010d} 00000 n \n".encode())
    pdf.extend(f"trailer\n<< /Root 1 0 R /Size {len(objects)+1} >>\nstartxref\n{start}\n%%EOF\n".encode())
    return bytes(pdf)


if __name__ == "__main__":
    assert len(song["bars"]) == 72 and sum(map(len, events.values())) == 650
    for ext, data in ((".pdf",build()), (".mid",SOURCE.with_suffix(".mid").read_bytes())):
        target = OUT.with_suffix(ext)
        if "--check" in sys.argv:
            assert target.read_bytes() == data, target
        else:
            target.write_bytes(data)
        print(target, len(data), "bytes")
