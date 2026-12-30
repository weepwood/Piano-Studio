"""Second performing edition of the two Xianjian piano albums.
The previous melodic sources remain available in their original directories.
A digit denotes duration in eighths, x is a rest, capitals raise an octave.
"""

import importlib.util, re, math, io
from pathlib import Path
import mido
from mido import Message, MetaMessage

root = Path(__file__).resolve().parent.parent


def source(path):
    spec = importlib.util.spec_from_file_location("album", root / path / "score.py")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


a = source("")
b = source("sunshowers")
pieces = a.pieces + b.pieces
parse = b.parse


# Changes to the tune. Keep each repeated cell intact, alter its answer.
def replace(p, first, line):
    for i, bar in enumerate(line.split("|"), first - 1):
        if not bar.strip():
            continue
        v = parse(bar.strip(), p.key)
        assert sum(d for _, d in v) == p.total, (p.idx, i + 1, bar)
        p.bars[i]["melody"] = v


def edit(p):
    def at(first, mel):
        replace(p, first, mel)

    if p.idx == "letters":
        p.guide = "第一句从弱拍轻轻托起。换气处放开右手，让长音自己消退。"
        p.description = (
            "副歌的两次呼唤之间留出半拍。第二遍只把后半句抬高，最后像把信轻轻合上。"
        )
        at(1, "x2 a D3 E F|E3 C a2 x2|b2 D a3 f e|e4 x2 f a")
        at(6, "a2 e4 x2|f2 a b3 a f|e4 x2 d e")
        at(10, "b2 f4 x2|g2 b a3 g f|e4 x2 f a")
        at(15, "g2 b D3 E D|C4 x3 a")
        call = "a D3 x E F E|C2 a4 x2|F3 E D2 E F|E4 x2 b C"
        at(17, call + "|D3 C b2 a b|a2 F3 E D a|b2 D E3 D b|a4 x4")
        at(25, "F D3 x2 E D|C3 a f2 x2|b2 a f3 e f|e4 x2 f a")
        at(34, "g2 b_ D3 E D|a2 f3 e d e|e2 g a2 x3")
        at(37, call + "|D3 C b2 D E|F2 A3 G F E|D2 b E3 D C|D6 x2")
        at(45, "a D3 x2 E F|E2 C a3 x2|g2 b a3 f e|d8")
    if p.idx == "soda":
        p.guide = "拍子放稳，让弱拍上的短句弹起来。左手只在右手停住时回答。"
        p.description = (
            "先错开半拍，再弹出轻快的短句。把第二次跳进留给句尾，车轮声在左手里。"
        )
        at(1, "x b D2 b a g a|b2 d3 x3|E2 D b g2 a b|a4 x2 d f")
        at(9, "g2 e g3 a g|a2 d g3 x2|a2 e f g2 b a|f2 d3 x2 f")
        at(15, "E2 D b D2 b a|a4 x2 d a")
        pop = "x b D2 b a g a|b2 G3 x E D|E2 D b g2 a b|a4 x2 a b"
        at(17, pop + "|x b D2 b a g a|b2 G3 F E D|C2 b a g2 a b|g4 x2 d f")
        at(30, "a2 d g3 x2|C2 a b a2 g f|g4 x2 d f")
        at(38, "D2 b a3 x2|b2 a g e2 f g|a4 x2 a b")
        at(48, "D3 F x4")
        at(49, pop + "|x b D2 b a g a|b2 A3 G F E|D2 b a g2 a b|g4 x2 D E")
        at(60, "a4 x2 a b")
        at(62, "b2 G3 F E D|C2 a f d2 e f|g8")
    if p.idx == "tidal":
        p.guide = "每小节两次轻摇。过门收细，右手尾音要给下一句留出安静。"
        p.description = "右手的三个上行音从弱拍浮起，副歌由小调转向大调。回声只弹半句，尾音回到海面。"
        at(1, "x2 a D E F|E3 C2 x|b3 a g f|g3 x2 a")
        at(6, "f3 e2 x|d2 f a2 f|g3 x2 a")
        at(13, "f2 g a2 b|C3 a2 x|g2 a b2 C|E3 x3")
        tide = "C2 a D E F|E3 C2 x|a2 C D2 E|D3 x2 g"
        at(17, tide + "|a2 g f2 a|G3 F E D|C2 a g2 e|f4 x2")
        at(25, "C2 a D E F|E3 C2 x|b2 a g2 f|e3 x2 a")
        at(35, "f2 a b2 D|E3 x3")
        at(37, tide + "|a2 C F2 E|G3 F E D|C2 a g2 e|f4 x2")
        at(46, "E3 C2 x")
    if p.idx == "halfbeat":
        p.description = (
            "开头的半拍留给低音。两个同音像试探的问候，最后的长音落下时，伴奏也停下来。"
        )
        at(1, "x e e c3 d e|d2 b, g,3 x2|c2 e g3 e d|d4 x3 g")
        at(7, "e2 g e a2 g e|g4 x2 c d")
        at(11, "a,2 c d3 c d|d4 x3 g")
        at(15, "C3 b a2 g e|d2 e g2 x3")
        smile = "x E E C3 D E|D2 b g3 x2|b D E3 D E G|E3 D C2 x2"
        at(17, smile + "|x E E C3 D E|D2 G3 E D C|a2 g f2 e f a|g4 x4")
        at(25, "x E E C3 x2|D2 b g3 d e")
        at(32, "g4 x2 e g")
        at(35, "E2 C a3 g e|d2 e g2 x3")
        at(37, smile + "|x E E C3 D E|D2 G3 E A G|F2 E D2 C a b|C6 x2")
        at(45, "x E E C3 D E|D2 b g3 x2|x e e c3 d e|c8")
    if p.idx == "headwind":
        p.description = (
            "短短两拍的助跑接一个高音。第一遍让长音飞出去，第二遍再加一次向上的冲刺。"
        )
        at(8, "b4 x2 g f")
        at(11, "d2 f g3 a b|a4 x2 d e")
        at(14, "a2 b D3 x2|E2 D b g2 a b|b3 a f2 x2")
        at(19, "G2 F E3 D E|F4 x2 b D")
        fly = "E2 b D G3 F|E2 D b a2 x2|E2 b D G2 A2|F3 D x2 b D"
        at(21, fly + "|E2 b D G3 F|E2 D C A3 G|F2 E D b2 a D|E6 x2")
        at(31, "E2 F G E2 D b|a4 x2 b D")
        at(39, "b2 a g b2 D E|F4 x2 b a")
        at(47, "G3 F E2 D C|b2 D# F2 x3")
        at(49, fly + "|E2 b D G3 F|G2 A B A3 G|F2 E D b2 a D|E4 x2 D E")
        at(60, "a4 x2 b D|E2 b D G3 F|E2 D b a2 x2|b2 D# F3 E D#|E8")
    if p.idx == "snowfall":
        p.description = (
            "第一拍提问，第二拍舒展开，三次回答一路往下走。尾段又回到最初的六度。"
        )
        at(6, "a2 f2 x2")
        at(10, "a3 b2 f|g2 e f2 g|f4 x2")
        at(16, "f3 x2 g")
        arc = "b2 G3 F|a2 F3 E|g2 E2 D C|D4 x2"
        at(17, arc + "|b2 G3 F|a2 F3 E|g2 C3 D|b4 x2")
        at(
            25,
            "d2 f b D2|E2 C2 a2|g2 b D2 G|F3 D2 x|e2 g b E2|C2 a2 f2|g2 e c2 d|f4 x2",
        )
        at(34, "a2 f2 x2")
        at(47, "D2 C b2 g|a4 x2")
        at(49, arc + "|b2 G3 F|C2 A3 G|F2 E2 C D|B4 x2")
        at(60, "D4 x2|g2 b3 g|f2 d2 c2|e3 d c2|b,6")

    if p.idx == "osmanthus":
        p.description = (
            "两遍小转音保留笛声的俏皮。问句的末尾落在低处，第二句才跃向高音。"
        )
        at(6, "g3 e2 x|e2 g a2 g|d3 x d e")
        at(11, "e2 g a2 g|a3 x2 e")
        at(16, "a3 x3")
        turn = "g a!b! D b2 a|g2 e d2 x|g a!b! D E2 D|b3 x d e"
        at(17, turn + "|g a!b! D b2 a|g2 e d2 x|a2 g e g a|g4 x2")
        at(26, "D2 b a2 x")
        at(36, "a3 x3")
        at(37, turn + "|g a!b! D E2 G|A2 G E2 D|b2 a g a b|G4 x2")
        at(46, "g2 e d2 x")
    if p.idx == "catwalk":
        p.description = "两下短音，一次停顿，再跳上去。把活泼的空拍交给右手，左手像走路一样稳稳地落地。"
        at(5, "f2 x a g f d2|x f a c3 x2|g2 x b a g e2|x g b e3 x2")
        at(11, "b g x f a2 g f|e2 c2 x4")
        at(15, "e2 g b C2 D E|C2 g2 x4")
        leap = "a C x a x C D2|x C a f g2 x2|g b x g x b C2|x b g e f2 x2"
        at(17, leap + "|a C x a x C D2|x F E C a2 x2|g2 b a g2 e g|f4 x4")
        at(25, "A2 F D x4|g b D2 x2 d e|G2 E C x4|f a C2 x2 e f")
        at(35, "C2 A2 G F E D|C2 g2 x4")
        at(37, leap + "|a C x a x C F2|x A G F D2 x C|b2 a g e2 C D|C2 a2 x4")
        at(46, "x C a f g2 x2")
    if p.idx == "unread":
        p.description = "同音轻叩三次，像发出去的消息。停顿逐句加长，最后不再追问。"
        at(2, "b2 a g3 x2")
        at(6, "x c2 d e2 x2|b,2 d e2 g e d|c3 a, x4")
        at(10, "x e2 g a2 x2|f2 e d3 c d|e3 d b,2 x2")
        at(15, "a2 C D2 b a g|e4 x4")
        taps = "C C x C2 b a g|a3 b D2 x2|b b x b2 a g e|g3 e x4"
        at(17, taps + "|C C x C2 b a g|a3 b D2 E D|C2 b a3 g f|e4 x4")
        at(27, "f2 e d3 c d|e3 b, x4")
        at(30, "x c2 d e2 x2")
        at(36, "g#2 e b,3 x2")
        at(37, taps + "|E E x E2 D C a|D3 E G2 E D|C2 b a3 g# b|a6 x2")
        at(46, "a3 b D2 x2")
    if p.idx == "whale":
        p.description = (
            "长音像水面上的灯。三个音一组的回声只在空下来的地方出现，结尾留下一个高音。"
        )
        at(2, "x g b E2 x|x f a D2 a|b3 x2 e")
        at(6, "g2 e b2 x")
        at(10, "b2 a e2 f|g2 a b2 C|b4 x2")
        at(13, "a C E A2 E|g b D G2 D|f a C F2 C|e g b E2 x")
        at(19, "b2 C D2 F|E3 x3")
        light = "E3 a C E|F2 E C2 x|D3 g b D|E2 D b2 x"
        at(21, light + "|E3 a C E|F2 E A2 G|F2 D C2 b|a4 x2")
        at(29, "a C E A2 E|g b E G2 E|f a C F2 C|b D E G2 x")
        at(34, "g2 e b2 x")
        at(45, "f a D F2 D|g b E G2 E|D2 E F2 D|G3 x3")
        at(49, light + "|E3 C E A|B2 A F2 E|D2 B G2 B|A4 x2")
        at(57, "D F A F2 D|C E A E2 C|D F A F2 D|G2 E D2 x")
        at(62, "F2 E C2 x")
    if p.idx == "windows":
        p.description = (
            "一句长音，两次回答。副歌的最后半句走上高处，尾声再回到低处轻轻唱。"
        )
        at(2, "d3 b, c2 x2")
        at(6, "a2 f d3 x2|e2 g b3 a g|f4 x2 e f")
        at(10, "b2 a g3 x2|C3 b a2 g e|f4 x2 c d")
        at(15, "g2 b E3 D C|D4 x4")
        long = "G4 F G E2|D3 b C2 x2|F4 E F D2|C3 g a2 x2"
        at(17, long + "|G4 F G E2|D3 b C2 D E|F2 C b3 a f|e6 x2")
        at(26, "D2 b f3 x2")
        at(32, "E4 x2 b C")
        at(35, "a2 C E2 F G A|F4 x4")
        at(37, long + "|G4 F G B2|A3 G E2 F G|A2 F E3 D F|E6 x2")
        at(46, "d3 b, c2 x2")


for p in pieces:
    edit(p)


# 1 bass / 2 fifth or root / 3 upper chord tone / 4 connecting note.
# The running line always stays below the singer. A slash bass can be a third.
voicings = {
    "A": [33, 40, 49, 45],
    "Am": [33, 40, 48, 45],
    "A7sus": [33, 40, 50, 45],
    "Ab": [32, 39, 48, 44],
    "A/G": [43, 49, 52, 45],
    "A/C#": [37, 45, 52, 49],
    "B": [35, 42, 51, 47],
    "Bm": [35, 42, 50, 47],
    "Bb": [34, 41, 50, 46],
    "Bb/D": [38, 46, 53, 50],
    "Bb/F": [41, 46, 50, 53],
    "Bb7sus": [34, 41, 51, 46],
    "C": [36, 43, 52, 48],
    "Cm": [36, 43, 51, 48],
    "C/E": [40, 48, 55, 52],
    "C#m": [37, 44, 52, 49],
    "D": [38, 45, 54, 50],
    "D/F#": [42, 50, 57, 54],
    "D7sus": [38, 45, 55, 50],
    "Dm": [38, 45, 53, 50],
    "E": [40, 47, 56, 52],
    "Em": [40, 47, 55, 52],
    "E/G#": [44, 52, 59, 56],
    "E7sus": [40, 47, 57, 52],
    "Eb": [39, 46, 55, 51],
    "Eb/G": [43, 51, 58, 55],
    "Ebm": [39, 46, 54, 51],
    "F": [41, 48, 57, 53],
    "F/A": [33, 41, 48, 45],
    "F/C": [36, 41, 45, 48],
    "Fm": [41, 48, 56, 53],
    "F#m": [42, 49, 57, 54],
    "G": [31, 38, 47, 43],
    "Gm": [31, 38, 46, 43],
    "G7sus": [31, 38, 48, 43],
    "G/B": [35, 43, 50, 47],
}

# Each string describes one bar. - is silence, . holds the preceding note;
# 'h' is a quiet two-note voicing. One clear pulse per style, with a small
# response in the second bar. The last phrase has its own bass motion.
textures = {
    "halfbeat": ("1...3...", "1..2 3...", "1.2. 3..2", "1.2. 3.42", "1.2. 3..4"),
    "headwind": ("1..2 4...", "1.2. 4.2.", "1.24 3.2.", "1.2. 342.", "1.24 3.42"),
    "snowfall": ("1.3...", "1.3.2.", "1.h.2.", "1.h.3.", "1.3.h."),
    "osmanthus": ("1..2..", "1..3..", "1.23..", "1.23.2", "1.23.."),
    "catwalk": ("1.-. 2.-.", "1.h- 2.--", "1.h- 2.h-", "1.h- 2.h-", "1.h- 2.h-"),
    "unread": ("1...3...", "1..h ....", "1..3 ..2.", "1..h ..4.", "1..h ..43"),
    "whale": ("1..3..", "12.3..", "1243..", "1243.2", "12.342"),
    "windows": ("1... 3...", "1.2. 3...", "1.24 3...", "1.2. 3.4.", "1.24 3.42"),
    "letters": ("1.2. 3...", "1.2. 3..2", "1.24 3...", "1.24 3.2.", "1.24 3.42"),
    "soda": ("1.3- 2.--", "1.3- 2.h-", "1.h- 2.3-", "1.h- 2.3-", "1.h- 2.h-"),
    "tidal": ("1..3..", "12.3..", "1.23.2", "12.3.2", "1243.2"),
}


def harmony(sym):
    if sym in voicings:
        return sym
    return re.sub(r"(?:maj9|maj7|add9|6|7|9)$", "", sym)


def arrange(p):
    short = p.idx in ("soda", "headwind", "osmanthus", "catwalk")
    p.bpm = {
        "halfbeat": 86,
        "headwind": 138,
        "snowfall": 82,
        "osmanthus": 103,
        "catwalk": 114,
        "unread": 75,
        "whale": 108,
        "windows": 72,
        "letters": 76,
        "soda": 110,
        "tidal": 82,
    }[p.idx]
    for k, m in enumerate(p.bars):
        part = m["part"]
        i = m["num"]
        peak = part == "副歌再现"
        chorus = part.startswith("副歌")
        still = part in [
            "深蓝",
            "远灯",
            "桥段",
            "小猫踮脚",
            "序奏",
            "前奏",
            "尾声",
            "引子",
            "序句",
            "回声",
            "间奏",
        ]
        last = k == len(p.bars) - 1
        before = (
            k + 1 < len(p.bars)
            and p.bars[k + 1]["label"] == "副歌"
            or k + 1 < len(p.bars)
            and p.bars[k + 1]["label"] == "副歌再现"
        )
        lift = part in ["预副歌", "雪光", "再起", "渐近", "合奏", "尾奏"]
        stage = 4 if peak else 3 if chorus else 0 if still else 2 if lift else 1
        pattern = textures[p.idx][stage].replace(" ", "")
        # Reserve the answer for the gap after a phrase, not for every beat.
        if i % 2 and stage in (3, 4):
            pattern = {
                "soda": "1.3-2.--",
                "catwalk": "1.h-2.--",
                "osmanthus": "1..32.",
                "halfbeat": "1..23...",
                "headwind": "1.2.4.2.",
                "letters": "1.2.3.4.",
                "whale": "12.34.",
                "snowfall": "1.h.2.",
                "tidal": "12.3..",
                "windows": "1.2.3..2",
                "unread": "1..3..2.",
            }[p.idx]
        # Each reply fits into a breath, leaving the next attack unaccompanied above it.
        if chorus:
            if p.idx == "windows":
                pattern = ["1.243.2.", "1.2.3.42", "1.243.2.", "1.2.3.42"][i % 4]
                if i == 7:
                    pattern = "1.2.3..."
            elif p.idx == "letters" and i in (1, 3, 5):
                pattern = "1.2.3.42" if i == 1 else "1.243.2."
            elif p.idx == "halfbeat" and i in (1, 3, 5):
                pattern = "1..23.42" if i == 1 else "1.2.3.4."
            elif p.idx == "headwind" and i in (1, 5):
                pattern = "1.243.24"
            elif p.idx == "unread" and i in (1, 3):
                pattern = "1..3..42" if i == 1 else "1..h..4."
            elif p.idx == "soda" and i in (1, 3, 5):
                pattern = "1.h-2.3-"
        if p.idx == "snowfall" and part == "小圆舞曲":
            pattern = "1.h.2."
        if p.idx == "catwalk" and part == "间奏":
            pattern = "1.h-2342" if i % 2 == 0 else "1.h-2.--"
        if p.idx == "whale" and part in ("潮涌", "星流", "灯塔"):
            pattern = "1..4.."
        if p.idx == "headwind" and part in ("引子", "合奏", "尾奏"):
            pattern = "1.243.2."
        if stage == 1 and i % 4 == 3 and not short:
            pattern = "1.2.3..." if p.total == 8 else "1..3.."
        if before:
            pattern = "1.2.3.--" if p.total == 8 else "1.23.-"
        if p.idx == "unread" and k in (15, 35):
            pattern = "1..3..--"
        if p.idx == "letters" and k == 33:
            pattern = "1.2.3.4."
        if p.idx == "unread" and stage == 1 and i % 2:
            pattern = "1..3..2."
        if p.idx == "windows" and stage == 1 and i % 4 == 1:
            pattern = "1.2.3.4."
        if last:
            pattern = "1.2.3..." if p.total == 8 else "1.3..."
        if p.idx == "snowfall" and last:
            pattern = "1....."
        if p.idx == "catwalk" and last:
            pattern = "1.h....."
        if p.idx == "tidal" and k == 34:
            m["symbol"] = "Bbmaj7"
        if p.idx == "letters" and k == 39:
            m["symbol"] = "A6"
        if p.idx == "headwind" and k in (25, 53):
            m["symbol"] = "Am7"
        if p.idx == "snowfall" and k == 45:
            m["symbol"] = "Ebm6"
        # Use simple triads as the bed. Added tones belong to the tune.
        m["symbol"] = "+".join(
            sym
            if sym.endswith("7sus")
            or sym in ["B7", "A7", "G7", "F7", "C7", "E7", "Bb7", "Gm6", "Fm6", "Ebm6"]
            else harmony(sym)
            for sym in m["symbol"].split("+")
        )
        ch = m["symbol"].split("+")
        half = p.total // 2
        if len(ch) == 2:
            unit = "1.3." if half == 4 else "1.3"
            if p.idx in ["soda", "catwalk"]:
                unit = "1.h-"
            pattern = unit * 2
        assert len(pattern) == p.total
        # A different response on the second pass, with no blanket doubling.
        lead = m["melody"]
        low = min(v[-1] for v, d in lead if v)
        left = []
        for position, s in enumerate(pattern):
            if s == ".":
                v, d = left[-1]
                left[-1] = (v, d + 1)
                continue
            sym = ch[int(len(ch) > 1 and position >= half)]
            a, b, c, d = voicings[harmony(sym)]
            limit = low - 4
            if c > limit:
                candidates = [
                    v for v in [c - 12, d, b, a + 12] if a < v <= limit and v != b
                ]
                c = next(iter(candidates), b)
            if d > limit:
                d = b
            if b > limit:
                b = a + 7 if a + 7 <= limit else a
            if s == "h":
                v = sorted({b, c})
                if len(v) > 1 and v[1] - v[0] < 3:
                    v = [c]
            elif s == "-":
                v = []
            else:
                v = [(a, b, c, d)[int(s) - 1]]
            if v and left and left[-1][0] == v and len(v) == 1 and not short:
                left[-1] = (v, left[-1][1] + 1)
                continue
            left.append((v, 1))
        m["left"] = left
        # Split a sustained note if joining two equal tones produced an unnotatable value.
        for j in reversed(range(len(left))):
            v, d = left[j]
            if d in [5, 7]:
                left[j : j + 1] = [(v, 4), ([], d - 4)]
        top = max(n for v, _ in left for n in v)
        if last:
            n = lead[0][0][-1]
            pc = {v % 12 for v in voicings[harmony(ch[0])]}
            notes = [v for v in range(max(n - 9, top + 3), n - 2) if v % 12 in pc]
            if notes:
                lead[0][0].insert(0, notes[0])
        elif (
            peak
            and i == 0
            and p.idx in ("windows", "headwind", "whale", "letters", "tidal")
        ):
            # One quiet chord tone below the first held note, then return to a single voice.
            for v, d in lead:
                if v and d >= 2:
                    tone = {
                        "windows": 75,
                        "headwind": 72,
                        "whale": 73,
                        "letters": 71,
                        "tidal": 69,
                    }[p.idx]
                    if 3 <= v[0] - tone <= 9:
                        v.insert(0, tone)
                    break
        elif (
            peak and i in (4, 5, 7) and p.idx not in ["catwalk", "osmanthus", "unread"]
        ):
            pc = {v % 12 for v in voicings[harmony(ch[0])]}
            for v, d in lead:
                if v and d >= 2 and v[0] >= 72 and v[0] % 12 in pc:
                    tone = next(
                        (
                            v[0] - z
                            for z in [4, 3, 8, 9]
                            if (v[0] - z) % 12 in pc and v[0] - z > top + 2
                        ),
                        None,
                    )
                    if tone:
                        v.insert(0, tone)
                    break
        assert all(sum(d for _, d in l) == p.total for l in (lead, left))
        m["stage"] = stage
        m["last"] = last
        m["dyn"] = ["p", "mp", "mp", "mf", "mf"][stage] if not last else "pp"
        motion = (
            0.98 if still and not short else 1.019 if chorus else 1.008 if lift else 1
        )
        if part == "尾声":
            motion = 0.947
        if k >= len(p.bars) - 2:
            motion *= 0.958 if short else (0.897 if not last else 0.773)
        if k == 0:
            motion = 1
        m["tempo"] = round(p.bpm * motion, 2)


def play(p):
    ppq = 480
    tracks = [[], [], []]

    def put(tr, t, msg, priority=0):
        tracks[tr].append((round(ppq * t / 2), priority, msg))

    key = {"headwind": "Em", "unread": "Am", "tidal": "Dm"}.get(
        p.idx, {-3: "Eb", -2: "Bb", -1: "F", 0: "C", 1: "G", 2: "D", 3: "A"}[p.key]
    )
    put(0, 0, MetaMessage("key_signature", key=key))
    put(
        0,
        0,
        MetaMessage(
            "time_signature", numerator=int(p.meter[0]), denominator=int(p.meter[-1])
        ),
    )
    for bar, m in enumerate(p.bars):
        home = bar * p.total
        last = m["last"]
        i = m["num"]
        stage = m["stage"]
        if m["label"]:
            put(0, home, MetaMessage("marker", text=m["label"]))

        def tempo(pos, scale):
            put(
                0,
                home + pos,
                MetaMessage("set_tempo", tempo=mido.bpm2tempo(m["tempo"] * scale)),
            )

        if p.idx in ["catwalk", "unread", "soda"] and not last:
            lilt = {"catwalk": 0.155, "unread": 0.035, "soda": 0.024}[p.idx]
            for j in range(8):
                tempo(j, 1 / (1 + (lilt if j % 2 == 0 else -lilt)))
        else:
            tempo(0, 1)
            if i % 4 == 3 and not last and p.idx not in ["headwind", "osmanthus"]:
                tempo(p.total - 2, 0.942 if stage < 3 else 0.97)
        # CC64 is scoped to the accompaniment channel. Clear the bass before
        # each harmony. A moving top line is connected by the fingers alone.
        dry = p.idx in ("catwalk", "soda")
        short = p.idx in ("catwalk", "soda", "osmanthus", "headwind")
        if not dry or last:
            span = p.total // 2 if "+" in m["symbol"] else p.total
            for pos in range(0, p.total, span):
                hold = (
                    span - 0.18
                    if last
                    else span * 0.53
                    if short
                    else span * 0.61
                    if p.idx in ["whale", "snowfall", "halfbeat", "tidal", "unread"]
                    else span * 0.74
                )
                if pos + span == p.total and m["left"][-1][0] == []:
                    hold = min(hold, span - m["left"][-1][1] - 0.08)
                for dt, val in [(0.08, 84), (hold, 0)]:
                    put(
                        2,
                        home + pos + dt,
                        Message("control_change", channel=1, control=64, value=val),
                    )
        # Phrase shapes are independent of jitter. The second half of the
        # refrain blooms without a new chord on every important attack.
        main = [51, 59, 60, 68, 71][stage]
        if stage == 2:
            main += 1.7 * (i % 4)
        if stage == 4 and i in [4, 5]:
            main += 3
        if p.idx in ["headwind", "catwalk", "soda"]:
            main += 2
        if m["part"] == "尾声":
            main -= 2 * (i % 4)
        if last:
            main = 51 if short else 45
        for tr, part in [(1, m["melody"]), (2, m["left"])]:
            t = 0
            for j, (notes, d) in enumerate(part):
                rest = (j + 1 < len(part) and not part[j + 1][0]) or (
                    j == len(part) - 1 and i % 2 == 1
                )
                pulse = (
                    2.6 * math.sin(math.pi * ((i % 2 + t / p.total) / 2))
                    + [0, 1, 2, -1][i % 4]
                )
                for index, n in enumerate(notes):
                    if tr == 1:
                        voice = (
                            main
                            + pulse
                            + (2 if d >= 3 else -2 if d <= 1 else 0)
                            - (3 if rest else 0)
                        )
                        if p.idx == "unread" and stage >= 3 and t <= 3 and i % 2 == 0:
                            voice += (t - 1.5) * 2
                        if p.idx == "halfbeat" and stage >= 3 and i % 4 == 0 and t < 3:
                            voice -= 3
                        if d < 1:
                            voice -= 6
                        if index < len(notes) - 1:
                            voice -= 24
                        repeated = j < len(part) - 1 and n in part[j + 1][0]
                        leg = 0.972 if d >= 2 else 0.989
                        if d == 1 and short:
                            leg = 0.72 if p.idx == "catwalk" else 0.887
                        if repeated:
                            leg = 0.785
                        if rest:
                            leg *= 0.94
                    else:
                        voice = (
                            main
                            * (
                                0.657
                                if p.idx in ("soda", "headwind", "catwalk")
                                else 0.612
                                if short
                                else 0.58
                            )
                            + pulse * 0.55
                        )
                        voice += 5 if t == 0 else 1 if t == p.total / 2 else -1.5
                        if len(notes) > 1:
                            voice -= 3
                        leg = 0.93
                        if dry:
                            leg = 0.52 if len(notes) > 1 else 0.82
                        if p.idx == "headwind":
                            leg = 0.79
                        if p.idx == "snowfall" and t > 0:
                            leg = 0.765
                    if last:
                        leg = 0.996
                    put(
                        tr,
                        home + t,
                        Message(
                            "note_on",
                            channel=tr - 1,
                            note=n,
                            velocity=round(max(23, voice)),
                        ),
                        1,
                    )
                    put(
                        tr,
                        home + t + d * leg,
                        Message("note_off", channel=tr - 1, note=n, velocity=0),
                    )
                t += d
    mid = mido.MidiFile(type=1, ticks_per_beat=ppq, charset="utf8")
    for side, lane in enumerate(tracks):
        tr = mido.MidiTrack()
        tr.name = ["Sections", "Melody", "Accompaniment"][side]
        now = 0
        for at, _, e in sorted(lane, key=lambda x: x[:2]):
            tr.append(e.copy(time=at - now))
            now = at
        tr.append(
            MetaMessage(
                "end_of_track", time=round(len(p.bars) * p.total / 2 * ppq) - now
            )
        )
        mid.tracks.append(tr)
    buf = io.BytesIO()
    mid.save(file=buf)
    return buf.getvalue()


if __name__ == "__main__":
    for p in pieces:
        arrange(p)
        raw = play(p)
        Path(p.idx + ".mid").write_bytes(raw)
        print(p.name, len(p.bars), len(raw))
