"""Music for the three solo piano pieces of Light Along the Way.
Durations are in eighth notes, ! denotes a sixteenth, x a rest. Plain c is
middle C, upper-case C is the octave above. Accidentals follow the key.
The vertical bars in the melody align one-to-one with the harmonies.
"""

from pathlib import Path
import math, re, json, io, collections
import mido
from mido import Message, MetaMessage

PPQ = 480


def pitch(token, key):
    letter = token[0].lower()
    if letter == "x":
        return None
    accidental = (
        (1 if letter in "fcgdaeb"[:key] else 0)
        if key >= 0
        else (-1 if letter in "beadgcf"[:-key] else 0)
    )
    if "n" in token:
        accidental = 0
    accidental += token.count("#") - token.count("_")
    oct = 4 + int(token[0].isupper()) + token.count("'") - token.count(",")
    return 12 * (oct + 1) + "c d ef g a b".index(letter) + accidental


def parse(s, key):
    s = s.replace(" ", "")
    rx = r"([a-gA-Gx][,'n#_]*)([!1-8]?)"
    tokens = re.findall(rx, s)
    assert "".join(a + b for a, b in tokens) == s, s
    return [
        ([pitch(t, key)] if t != "x" else [], 0.5 if span == "!" else int(span or 1))
        for t, span in tokens
    ]


class Piece:
    def __init__(self, idx, name, sub, key, bpm, meter, mark, color, description):
        self.idx = idx
        self.name = name
        self.sub = sub
        self.key = key
        self.bpm = bpm
        self.meter = meter
        self.mark = mark
        self.color = color
        self.description = description
        self.total = 8 if meter == "4/4" else 6
        self.bars = []

    def section(self, label, dyn, move, pace, text, chords):
        melody = [s.strip() for s in text.split("|")]
        harmonies = chords.split()
        assert len(melody) == len(harmonies), (label, len(melody), len(harmonies))
        for i, (part, chord) in enumerate(zip(melody, harmonies)):
            line = parse(part, self.key)
            if sum(n for _, n in line) != self.total:
                print(
                    self.name,
                    len(self.bars) + 1,
                    label,
                    part,
                    sum(n for _, n in line),
                    self.total,
                )
            self.bars.append(
                dict(
                    label=label if not i else "",
                    part=label,
                    dyn=dyn,
                    style=move,
                    pace=pace,
                    num=i,
                    melody=line,
                    symbol=chord,
                )
            )
        return self


def letters():
    p = Piece(
        "letters",
        "把晚霞寄给你",
        "Postcards at Dusk",
        2,
        78,
        "4/4",
        "Cantabile · 轻轻唱",
        "#a35235",
        "先听右手里两次短促的呼唤，接着是一个拉长的高音。第二遍副歌用低音八度托住更高的旋律，最后只剩开头的几个音。",
    )
    p.section(
        "前奏",
        "p",
        "haze",
        0.95,
        "x2aD3EF|E3C a2xa|b2Da f2ed|e4x2fa",
        "Gmaj9 D/F# Em7 A7sus",
    )
    p.section(
        "主歌",
        "mp",
        "flow",
        1,
        "f3e d2ef|a2e3xde|f2ab3af|e4x2de|f2aD3Ca|b2f3xef|g2b a2gef|e4x2fa",
        "Dadd9 A/C# Bm7 F#m7 Gmaj9 D/F# Em7 A7sus",
    )
    p.section(
        "预副歌",
        "mp",
        "lift",
        1.012,
        "b3a g2fa|bDC3xaf|g2bD2EFD|E3DC2xa",
        "Gmaj9 A/G Em7 A",
    )
    p.section(
        "副歌",
        "mf",
        "open",
        1.035,
        "aD3xEFE|C2a3aCD|F3ED2EF|E4xa bC|D3Cb2ab|aEF2ED2a|b2x a bDCb|a3EC2xa",
        "Gmaj9 F#m7 Bm7 A6 Gmaj9 D/F# Em7 A",
    )
    p.section(
        "间奏",
        "mp",
        "haze",
        0.97,
        "FD3x aED|C3a f2ed|b2Da f2ef|e4x2fa",
        "Dadd9 F#m7 Gmaj9 A7sus",
    )
    p.section(
        "主歌再现",
        "mp",
        "flow",
        1,
        "f3e d2ef|a2E3xDC|b2ab3af|e4x2ef",
        "Dadd9 A/C# Bm7 F#m7",
    )
    p.section(
        "桥段",
        "mp",
        "lift",
        1.01,
        "g2bD3af|g2b_D2E2D|b2a f2e d e|e3ga2x a",
        "Gmaj9 Gm6 D/F# A7sus",
    )
    p.section(
        "副歌再现",
        "f",
        "glow",
        1.04,
        "aD3xEFE|C2a3aCD|F3ED2EF|A3GF2EF|G3FE2DE|F2ax EDCa|b2D E3DC|D4x2ab",
        "Gmaj9 F#m7 Bm7 D/F# Gmaj9 D/F# Em7+A Dadd9",
    )
    p.section(
        "尾声",
        "p",
        "ending",
        0.935,
        "D3ax2EF|E2Ca2xef|g2bd e2fa|D8",
        "Gmaj9 F#m7 Em7+A Dadd9",
    )
    return p


def soda():
    p = Piece(
        "soda",
        "汽水列车",
        "Soda Pop Express",
        1,
        115,
        "4/4",
        "Con brio · 轻巧跳跃",
        "#007365",
        "把短音放在拍子之间，像车轮碰到铁轨接缝。副歌先向上跳，再一路唱下去。桥段暂时收住律动，留出重新起跑的空间。",
    )
    p.section(
        "前奏",
        "mp",
        "skip",
        0.98,
        "x bD2 b a g a|b2d2x g a b|E2D bg2a b|a3d x2d f",
        "G6 G6 Cmaj9 D9",
    )
    p.section(
        "主歌",
        "mp",
        "pop",
        1,
        "g2x b a2gb|a3 f x2d f|g2bf2xg a|b2a g2x d e|g2eg x b a g|a2dg3a b|a2ef g2b a|f2dx2d e f",
        "G6 D/F# Em9 Bm7 Cmaj9 G/B Am7 D9",
    )
    p.section(
        "预副歌",
        "mp",
        "push",
        1.015,
        "E2D b g2 a b|D3b xa bD|E2F E D2b a|a3fx dab",
        "Cmaj9 G/B Am7 D9",
    )
    p.section(
        "副歌",
        "mf",
        "bright",
        1.02,
        "x bD2 b a g a|b2G2 xF E D|E2D b g2 a b|a3d x d a b|x bD2 b a g a|b2A2 G2 F E|D2b a g a b a|g4x d e f",
        "G6 G/B Em7 D9 Cmaj9 G/B Am7+D G6",
    )
    p.section(
        "间奏",
        "mp",
        "skip",
        1,
        "g2bD x g bD|a2aD x f aD|g2bE D2bg|a2fx2def",
        "G6 D/F# Em7 D9",
    )
    p.section(
        "回应",
        "mp",
        "pop",
        1,
        "g2eg xb a g|a2dg3ab|C2ab a2gf|g3d x2df",
        "Cmaj9 G/B Am7+D G6",
    )
    p.section(
        "第二主歌",
        "mp",
        "pop",
        1.01,
        "g2x b a2g b|a3 f xd a b|D2b g2x ab|b2ag2xbD|E2D b xg a b|D2b a3g a|b2a g e2f g|a3f x d a b",
        "G6 D/F# Em9 Bm7 Cmaj9 G/B Am7 D9",
    )
    p.section(
        "桥段",
        "p",
        "drift",
        0.95,
        "E4 Db2a|b2 D3xga|b2E3DEG|F4x2ED|C2ED3ba|b2Dg2xfb|a2eg a2bC|D3FxDab",
        "Cmaj9 Bm7 Em7 Bm7 Cmaj9 G/B Am7 D9",
    )
    p.section(
        "副歌再现",
        "f",
        "burst",
        1.03,
        "x bD2 b a g a|b2G2 xF E D#|E2D b g2 a b|a3d x d a b|x bD2 b a g a|b2A2 G2 F E|D2b a g a b a|g3a b2D E",
        "G6 B7 Em7 D9 Cmaj9 G/B Am7+D G6",
    )
    p.section(
        "尾奏",
        "mf",
        "bright",
        1.025,
        "G2xD E2D b|a2D2 xD E F|G2bE D2bg|a3d x d a b|x bD2 b a g a|b2G2 F2ED|E2DC a2df|g8",
        "Cmaj9 D9 Em7 D9 Cmaj9 G/B Am7+D G6",
    )
    return p


def ocean():
    p = Piece(
        "tidal",
        "月亮入海时",
        "When the Moon Dips Low",
        -1,
        86,
        "6/8",
        "Dolce · 如潮汐",
        "#405d92",
        "右手的三个上行音从弱拍浮起，左手像缓慢的波浪。副歌从小调走向明亮的大调，末尾回到最初的音型。",
    )
    p.section(
        "前奏",
        "pp",
        "tide",
        0.94,
        "x2aDE F|E3 C2a|b3 a gf|g3 x2a",
        "Dm9 Am7 Bbmaj7 Cadd9",
    )
    p.section(
        "主歌",
        "p",
        "tide",
        1,
        "d2f a2g|f3 e2c|d2ea2f|g3 x2a|b2a g2f|a2f c2d|e2fg2f|e3x de",
        "Dm9 Am7 Bbmaj7 Cadd9 Gm9 F/A Bbmaj7 A7",
    )
    p.section(
        "预副歌", "mp", "wave", 1, "f2ga2b|C3 agf|g2ab2C|E3xg a", "Dm7 C/E Bbmaj7 C7"
    )
    p.section(
        "副歌",
        "mf",
        "sea",
        1.035,
        "C2a DEF|E3 C2g|a2C D2E|D3x fg|a2g f2a|G3 FED|C2a g2e|f3x ga",
        "Fadd9 C/E Dm9 Bbmaj7 F/A Gm9 C7 Fadd9",
    )
    p.section(
        "回声", "p", "tide", 0.97, "C2a DEF|E3 C2a|b2a g2f|e3x2a", "Bbmaj7 Am7 Gm9 A7"
    )
    p.section(
        "第二主歌",
        "mp",
        "wave",
        1,
        "d2f a2g|f3 e2c|f2ab2C|D3x C b",
        "Dm9 Am7 Bbmaj7 Cadd9",
    )
    p.section(
        "桥段", "mp", "wave", 1.01, "a2D F2E|C2ag2e|f2ab2D|E3x ga", "Dm9 C/E Bbmaj7 C7"
    )
    p.section(
        "副歌再现",
        "f",
        "crest",
        1.045,
        "C2a DEF|E3 C2g|a2C D2E|F3xEF|A2G F2E|G3 FED|C2a g2e|f3x ga",
        "Fadd9 C/E Dm9 Bbmaj7 F/A Gm9 C7 Fadd9",
    )
    p.section(
        "尾声",
        "pp",
        "ending",
        0.91,
        "C2a DEF|E3 C2a|g2fd2e|f6",
        "Bbmaj7 Am7 Gm7+C Fadd9",
    )
    return p


pieces = [letters(), soda(), ocean()]
if __name__ == "__main__":
    for p in pieces:
        print(p.idx, len(p.bars))

# Voicings, low to high. The first value is the bass (including slash chords).
chords = {
    "Dadd9": [38, 45, 50, 54, 57, 64],
    "D": [38, 45, 50, 54, 57, 62],
    "D/F#": [42, 45, 50, 54, 57, 62],
    "Gmaj9": [43, 50, 54, 57, 59, 62],
    "Em7": [40, 47, 50, 55, 59, 62],
    "A7sus": [33, 40, 45, 50, 55, 59],
    "A/C#": [37, 45, 49, 52, 57, 61],
    "Bm7": [35, 42, 47, 50, 54, 57],
    "F#m7": [42, 49, 52, 57, 61, 64],
    "A": [33, 40, 45, 49, 52, 57],
    "A6": [33, 40, 45, 49, 54, 57],
    "A/G": [43, 49, 52, 57, 61, 64],
    "Gm6": [43, 50, 52, 55, 58, 62],
    "G6": [43, 50, 52, 55, 59, 62],
    "Em9": [40, 47, 50, 54, 55, 59],
    "Bm": [35, 42, 47, 50, 54, 59],
    "Cmaj9": [36, 43, 47, 52, 55, 62],
    "G/B": [35, 43, 47, 50, 55, 59],
    "Am7": [33, 40, 45, 48, 52, 55],
    "D9": [38, 45, 48, 52, 54, 57],
    "B7": [35, 42, 47, 51, 57, 59],
    "A7": [33, 40, 45, 49, 52, 55],
    "Dm9": [38, 45, 48, 52, 53, 57],
    "Bbmaj7": [34, 41, 46, 50, 53, 57],
    "Cadd9": [36, 43, 48, 52, 55, 62],
    "Gm9": [31, 38, 43, 46, 53, 57],
    "F/A": [33, 41, 45, 48, 53, 57],
    "Dm7": [38, 45, 48, 53, 57, 60],
    "C/E": [40, 43, 48, 52, 55, 60],
    "C7": [36, 43, 46, 52, 55, 60],
    "Fadd9": [41, 48, 53, 55, 57, 60],
    "Gm7": [31, 38, 43, 46, 50, 53],
    "C": [36, 43, 48, 52, 55, 60],
}


def arrange(p):
    for bar, m in enumerate(p.bars):
        pattern = m["style"]
        i = m["num"]
        ch = m["symbol"].split("+")
        last = bar == len(p.bars) - 1
        lead = m["melody"]
        lowest = min(ns[0] for ns, d in lead if ns)
        left = []
        for sym in ch:
            seq = chords[sym]

            # Keep the melody clear when a figure descends into the middle register.
            def event(voices=(), length=1):
                a = {seq[int(k)] for k in str(voices)} if voices != () else set()
                a = {k for k in a if k < min(lowest - 1, 62)}
                if not a and voices != ():
                    a = {seq[2]}
                assert not a or max(a) - min(a) <= 12, (p.idx, bar + 1, sym, a)
                left.append((sorted(a), length))

            def line(pattern):
                for n in pattern.split():
                    keys, _, size = n.partition(":")
                    event(keys if keys != "-" else (), int(size or 1))

            if last:
                if p.idx == "soda":
                    line("0:2 23 1 02:4")
                elif p.idx == "tidal":
                    line("0 1 2 14:3")
                else:
                    line("0 1 2 3 14:4")
            elif len(ch) > 1:
                if p.idx == "soda":
                    line("0 34 1 23")
                elif p.idx == "tidal":
                    line("0 1 3")
                else:
                    line("0 1 2 3")
            elif pattern in ("skip", "pop", "push", "bright", "burst"):
                # A light, staggered offbeat against the long notes of the refrain.
                if sym in ["G6", "Cmaj9", "D9", "Am7", "B7", "Em9"]:
                    pair = {
                        "G6": "24",
                        "Cmaj9": "23",
                        "D9": "24",
                        "Am7": "35",
                        "B7": "34",
                        "Em9": "24",
                    }[sym]
                else:
                    pair = "34"
                texture = {
                    "skip": ["0:2 v - 1:2 v -", "0 - v 1 - v:2 -"],
                    "pop": [
                        "0:2 v - 1 v - 2",
                        "0 v - 1:2 v:2 -",
                        "0:2 v - 1 - v -",
                        "0 - 23:2 1:2 v -",
                    ],
                    "push": ["0:2 23 1 2 v:2 1", "0 1 2 3 v:2 - -"],
                    "bright": [
                        "0 v - 1 v - 1 v",
                        "0:2 v - 1 v - 2",
                        "0 v - 1 v:2 v -",
                        "0:2 v - 1 - 23 -",
                    ],
                    "burst": [
                        "0 v 1 23 0 v - 1",
                        "0 1 v - 1 v - 2",
                        "0 v - 1 2 v 1 23",
                        "0:2 v - 1 23 - 2",
                    ],
                }[pattern]
                line(texture[i % len(texture)].replace("v", pair))
            elif pattern == "tide":
                line(
                    ["0 1 2 4:2 1", "0 1 3 2:2 1", "0 1 2 3 4 3", "0 1 3 2:2 -"][i % 4]
                )
            elif pattern == "wave":
                line(
                    ["0 1 2 4 3 2", "0 1 3 4:2 1", "0 1 2 4 3 1", "0 1 2 34:2 -"][i % 4]
                )
            elif pattern in ["sea", "crest"]:
                if pattern == "crest":
                    line(
                        [
                            "02 1 2 34 2 1",
                            "0 1 2 4 3 1",
                            "02 1 3 24 3 2",
                            "0 1 2 34:2 1",
                        ][i % 4]
                    )
                else:
                    line(
                        ["0 1 2 4 3 1", "0 1 3 4 3 2", "0 1 2 4 2 1", "0 1 2 34:2 -"][
                            i % 4
                        ]
                    )
            elif pattern == "ending" and p.idx == "tidal":
                line("0 1 3 2:3")
            elif pattern in ["haze", "ending", "drift"]:
                line(
                    [
                        "0:2 1 3 4:2 3 1",
                        "0:2 2 3 4:3 1",
                        "0 1 2 3 4:2 1:2",
                        "0:2 12:2 34:3 -",
                    ][i % 4]
                )
            elif pattern == "flow":
                line(
                    [
                        "0 1 2 3 4:2 3 1",
                        "0 1 3 2 4 3 2 1",
                        "0 1 2 4 3:2 1 2",
                        "0 1 2 3 24:2 - 1",
                    ][i % 4]
                )
            elif pattern == "lift":
                line(
                    [
                        "0 1 2 3 4 3 2 1",
                        "0 1 3 4 2 3 4 1",
                        "0 1 2 3 4 3 1 3",
                        "0 1 2 3 24:2 - -",
                    ][i % 4]
                )
            elif pattern in ["open", "glow"]:
                if pattern == "open":
                    line(
                        [
                            "0 1 2 4 3 1 2 3",
                            "0 1 2 3 4 3 2 1",
                            "0 1 2 3 4 2 3 4",
                            "0 1 2 3 24:2 3 1",
                        ][i % 4]
                    )
                else:
                    line(
                        [
                            "02 1 2 4 3 1 2 3",
                            "0 1 2 3 4 3 2 1",
                            "02 1 2 3 4 2 3 4",
                            "0 1 2 3 24:2 3 1",
                        ][i % 4]
                    )
            else:
                raise ValueError(pattern)
        assert sum(d for _, d in left) == sum(d for _, d in lead) == p.total, (
            p.idx,
            bar,
        )
        # Add a quiet second line at structural notes, particularly in the reprise.
        topLeft = max(n for v, d in left for n in v)
        pos = 0
        for voices, d in lead:
            if voices:
                n = voices[-1]
                if last and p.idx == "soda":
                    voices[:] = [59, 62, 67]
                elif last and p.idx == "letters":
                    voices[:] = [64, 66, 69, 74]
                elif last:
                    voices[:] = [60, 65]
                elif (
                    pattern in ["glow", "crest", "burst"] and (d >= 2 or pos == 0)
                ) or (pattern in ["open", "bright", "sea", "lift", "wave"] and d >= 3):
                    sym = ch[int(len(ch) > 1 and pos >= p.total / 2)]
                    inside = [
                        n - k
                        for k in [4, 3, 7, 8, 9, 5, 12]
                        if (n - k) % 12 in {x % 12 for x in chords[sym]}
                        and n - k > topLeft + 2
                        and n - k >= 59
                    ]
                    if inside:
                        voices.insert(0, inside[0])
                        if (
                            pattern in ["glow", "crest", "burst"]
                            and d >= 3
                            and n >= 74
                            and n - 12 > topLeft + 1
                            and voices[0] > n - 10
                        ):
                            voices.insert(0, n - 12)
                assert min(voices) > topLeft, (p.idx, bar, voices, topLeft)
            pos += d
        m["left"] = left
        paces = [0.99, 1.005, 1.012, 0.965] if p.idx != "soda" else [1, 1.01, 1, 0.992]
        m["tempo"] = round(p.bpm * m["pace"] * paces[i % 4], 2)
        if bar >= len(p.bars) - 2:
            m["tempo"] *= 0.88 if not last else 0.72
        if bar == 0:
            m["tempo"] = p.bpm


def play(p):
    tracks = [[], [], []]

    def put(tr, t, message, priority=0):
        tracks[tr].append((round(PPQ * t / 2), priority, message))

    put(0, 0, MetaMessage("key_signature", key={-1: "F", 1: "G", 2: "D"}[p.key]))
    put(
        0,
        0,
        MetaMessage(
            "time_signature", numerator=int(p.meter[0]), denominator=int(p.meter[-1])
        ),
    )
    for i, m in enumerate(p.bars):
        home = i * p.total
        last = i == len(p.bars) - 1
        short = m["style"] in ("pop", "skip", "bright", "push", "burst")
        if m["label"]:
            put(0, home, MetaMessage("marker", text=m["label"]))
        put(0, home, MetaMessage("set_tempo", tempo=mido.bpm2tempo(m["tempo"])))
        # The syncopated piece has a slight lilt, written as tempo rather than displaced notes.
        if short and not last:
            for j in range(8):
                put(
                    0,
                    home + j,
                    MetaMessage(
                        "set_tempo",
                        tempo=mido.bpm2tempo(
                            m["tempo"] / (1.035 if j % 2 == 0 else 0.965)
                        ),
                    ),
                )
        elif not last:
            # A little time for the end of a line before the next pickup.
            breath = (
                0.927 if m["num"] % 4 == 3 else (0.965 if m["num"] % 4 == 1 else 1.018)
            )
            put(
                0,
                home + p.total - 2,
                MetaMessage("set_tempo", tempo=mido.bpm2tempo(m["tempo"] * breath)),
            )
        for side in (1, 2):
            lead = side == 1
            channel = side - 1
            line = m["melody"] if lead else m["left"]
            t = 0
            if (not short or last) or not lead:
                steps = (
                    1
                    if last
                    else 4
                    if short
                    else 2
                    if "+" in m["symbol"] or (lead and p.idx == "letters")
                    else 1
                )
                span = p.total / steps
                for pedal in range(steps):
                    a = home + span * pedal
                    for dt, v in [
                        (0.036, 93),
                        (span - (0.45 if short and not last else 0.075), 0),
                    ]:
                        put(
                            side,
                            a + dt,
                            Message(
                                "control_change", channel=channel, control=64, value=v
                            ),
                        )
            strength = {"pp": 48, "p": 55, "mp": 63, "mf": 72, "f": 76}[m["dyn"]]
            if m["style"] in ["lift", "push", "wave"]:
                strength += 2 * (m["num"] % 4)
            for ns, d in line:
                volume = (
                    strength
                    + 3 * math.sin((m["num"] % 4 + t / p.total) * 0.8)
                    + 2.3 * math.sin((home + t) * 0.91)
                )
                if last and not lead:
                    volume -= t * 2.9
                for k, n in enumerate(ns):
                    if lead:
                        v = (
                            volume
                            + (2 if t == 0 or d >= 3 else -2 if d == 1 else 0)
                            - (0 if k == len(ns) - 1 else 22)
                        )
                        leg = 0.83 if short and d == 1 else 0.975 if d >= 2 else 0.956
                    else:
                        v = (
                            volume * 0.605
                            + (8 if t == 0 else 1 if t == p.total / 2 else -2)
                            - (4 if len(ns) > 1 else 0)
                        )
                        leg = (0.51 if len(ns) > 1 else 0.76) if short else 0.936
                    if last:
                        leg = 0.99
                    put(
                        side,
                        home + t,
                        Message(
                            "note_on",
                            channel=channel,
                            note=n,
                            velocity=round(max(26, v)),
                        ),
                        1,
                    )
                    put(
                        side,
                        home + t + d * leg,
                        Message("note_off", channel=channel, note=n, velocity=0),
                    )
                t += d
    mid = mido.MidiFile(type=1, ticks_per_beat=PPQ, charset="utf8")
    for side, lane in enumerate(tracks):
        tr = mido.MidiTrack()
        tr.name = ["Sections", "Melody", "Accompaniment"][side]
        now = 0
        for at, _, e in sorted(lane, key=lambda x: x[:2]):
            tr.append(e.copy(time=at - now))
            now = at
        tr.append(
            MetaMessage(
                "end_of_track", time=round(len(p.bars) * p.total / 2 * PPQ) - now
            )
        )
        mid.tracks.append(tr)
    buf = io.BytesIO()
    mid.save(file=buf)
    return buf.getvalue()


if __name__ == "__main__":
    for song in pieces:
        arrange(song)
        raw = play(song)
        Path(song.idx + ".mid").write_bytes(raw)
        print(song.name, len(raw))
