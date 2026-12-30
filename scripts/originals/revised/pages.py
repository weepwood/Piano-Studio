from score import *
import xml.etree.ElementTree as ET
from html import escape
import verovio


def elem(p, tag, val=None, **kw):
    z = ET.SubElement(p, tag, {k.replace("_", "-"): str(v) for k, v in kw.items()})
    if val != None:
        z.text = str(val)
    return z


def spelling(n, key):
    step, alt = (
        ("C", 0),
        ("C", 1),
        ("D", 0),
        ("E", -1) if key < 0 else ("D", 1),
        ("E", 0),
        ("F", 0),
        ("G", -1) if key == -2 else ("F", 1),
        ("G", 0),
        ("A", -1) if key < 0 else ("G", 1),
        ("A", 0),
        ("B", -1),
        ("B", 0),
    )[n % 12]
    return step, alt, n // 12 - 1


def xml(p, forprint=False):
    root = ET.Element("score-partwise", version="4.0")
    elem(elem(root, "work"), "work-title", p.name)
    elem(root, "movement-title", p.name)
    elem(elem(root, "identification"), "creator", "弦间原创", type="composer")
    a = elem(elem(root, "part-list"), "score-part", id="P1")
    elem(a, "part-name", "Piano")
    elem(elem(a, "score-instrument", id="P1-I1"), "instrument-name", "Piano")
    mid = elem(a, "midi-instrument", id="P1-I1")
    elem(mid, "midi-channel", 1)
    elem(mid, "midi-program", 1)
    part = elem(root, "part", id="P1")
    for i, m in enumerate(p.bars):
        bar = elem(part, "measure", number=i + 1)
        if i and i % 4 == 0:
            elem(
                bar,
                "print",
                **({"new_page": "yes"} if i % 16 == 0 else {"new_system": "yes"}),
            )
        if not i:
            a = elem(bar, "attributes")
            elem(a, "divisions", 4)
            key = elem(a, "key")
            elem(key, "fifths", p.key)
            elem(
                key,
                "mode",
                "minor" if p.idx in ["headwind", "unread", "tidal"] else "major",
            )
            ts = elem(a, "time")
            elem(ts, "beats", p.meter[0])
            elem(ts, "beat-type", p.meter[-1])
            elem(a, "staves", 2)
            for no, letter, number in [(1, "G", 2), (2, "F", 4)]:
                clef = elem(a, "clef", number=no)
                elem(clef, "sign", letter)
                elem(clef, "line", number)
        if m["label"] or i >= len(p.bars) - 2:
            if m["label"] and not forprint:
                dr = elem(bar, "direction", placement="above")
                elem(elem(dr, "direction-type"), "rehearsal", m["label"])
                elem(dr, "staff", 1)
            if not forprint:
                elem(bar, "sound", tempo=round(m["tempo"], 2))
            if m["label"]:
                dr = elem(bar, "direction", placement="below")
                elem(elem(elem(dr, "direction-type"), "dynamics"), m["dyn"])
                elem(dr, "staff", 1)
        for j, sym in enumerate(m["symbol"].split("+")):
            s, slash, bass = sym.partition("/")
            rootname = re.match("^[A-G][#b]?", s)[0]
            ext = s[len(rootname) :]
            hm = elem(bar, "harmony", placement="above")
            r = elem(hm, "root")
            elem(r, "root-step", rootname[0])
            if len(rootname) > 1:
                elem(r, "root-alter", 1 if rootname[1] == "#" else -1)
            k = {
                "": "major",
                "m": "minor",
                "add9": "major",
                "maj9": "major-ninth",
                "9": "dominant-ninth",
                "m9": "minor-ninth",
                "maj7": "major-seventh",
                "m7": "minor-seventh",
                "m6": "minor-sixth",
                "6": "major-sixth",
                "7": "dominant",
                "7sus": "suspended-fourth",
            }[ext]
            elem(
                hm,
                "kind",
                k,
                text=ext
                if ext not in ("add9", "7sus")
                else "sus4"
                if ext == "7sus"
                else "",
            )
            if bass:
                ba = elem(hm, "bass")
                elem(ba, "bass-step", bass[0])
                if len(bass) > 1:
                    elem(ba, "bass-alter", 1 if bass[1] == "#" else -1)
            if ext in ("add9", "7sus"):
                deg = elem(hm, "degree")
                elem(deg, "degree-value", 9 if ext == "add9" else 7)
                elem(deg, "degree-alter", 0)
                elem(deg, "degree-type", "add")
            if j:
                elem(hm, "offset", p.total)
            elem(hm, "staff", 1)
        for hand, line in enumerate([m["melody"], m["left"]], 1):
            if hand == 2:
                elem(elem(bar, "backup"), "duration", p.total * 2)
            at = 0
            group = 3 if p.meter == "6/8" else 2 if p.meter == "3/4" else 4
            for j, (notes, d) in enumerate(line):
                dur = int(2 * d)
                name = {
                    1: "16th",
                    2: "eighth",
                    4: "quarter",
                    6: "quarter",
                    8: "half",
                    12: "half",
                    16: "whole",
                }[dur]
                for nn, n in enumerate(notes or [None]):
                    ev = elem(bar, "note")
                    if nn:
                        elem(ev, "chord")
                    if n == None:
                        elem(ev, "rest")
                    else:
                        letter, alter, oct = spelling(n, p.key)
                        if n % 12 == 8 and m["symbol"] == "Fm6":
                            letter, alter = "A", -1
                        pitch = elem(ev, "pitch")
                        elem(pitch, "step", letter)
                        if alter:
                            elem(pitch, "alter", alter)
                        elem(pitch, "octave", oct)
                    elem(ev, "duration", dur)
                    elem(ev, "voice", hand)
                    elem(ev, "type", name)
                    if dur in [6, 12]:
                        elem(ev, "dot")
                    elem(ev, "staff", hand)
                    if d == 1 and notes and not nn:
                        before = (
                            at % group and j and line[j - 1][0] and line[j - 1][1] == 1
                        )
                        after = (
                            (at + 1) % group
                            and j + 1 < len(line)
                            and line[j + 1][0]
                            and line[j + 1][1] == 1
                        )
                        if before or after:
                            elem(
                                ev,
                                "beam",
                                "continue"
                                if before and after
                                else "begin"
                                if after
                                else "end",
                                number=1,
                            )
                    if d == 0.5 and notes and not nn:
                        for beam in [1, 2]:
                            elem(
                                ev,
                                "beam",
                                "begin"
                                if j + 1 < len(line) and line[j + 1][1] == 0.5
                                else "end",
                                number=beam,
                            )
                    if i == len(p.bars) - 1 and nn == 0 and hand == 1:
                        elem(elem(ev, "notations"), "fermata")
                at += d
        if i == len(p.bars) - 1:
            elem(elem(bar, "barline", location="right"), "bar-style", "light-heavy")
    ET.indent(root)
    return ET.tostring(root, encoding="utf-8", xml_declaration=True).decode()


def engrave(p):
    tk = verovio.toolkit()
    tk.setOptions(
        {
            "pageWidth": 2160,
            "pageHeight": 3070,
            "scale": 40,
            "adjustPageHeight": True,
            "breaks": "encoded",
            "header": "none",
            "footer": "none",
            "spacingStaff": 11,
            "spacingSystem": 10,
            "pageMarginTop": 0,
            "pageMarginLeft": 0,
            "pageMarginRight": 0,
            "pageMarginBottom": 0,
            "font": "Bravura",
            "svgViewBox": True,
            "noJustification": False,
            "minLastJustification": 0.05,
            "mnumInterval": 0,
            "evenNoteSpacing": False,
            "spacingNonLinear": 0.6,
            "spacingLinear": 0.18,
        }
    )
    assert tk.loadData(xml(p, True))
    print(p.idx, tk.getPageCount())
    for j in range(1, tk.getPageCount() + 1):
        lines = tk.renderToSVG(j)
        print(re.findall(r'viewBox="[^"]+"', lines)[:2], lines.count('class="system"'))
        Path(f"{p.idx}-{j}.svg").write_text(lines)


if __name__ == "__main__":
    for p in pieces:
        arrange(p)
        Path(p.idx + ".musicxml").write_text(xml(p))
        engrave(p)
