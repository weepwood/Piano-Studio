"""Music for the eight original piano pieces of Sunshowers.
Durations are in eighth notes, ! denotes a sixteenth, x a rest. Plain c is
middle C, upper-case C is the octave above. Accidentals follow the key.
The vertical bars in the melody align one-to-one with the harmonies.
"""

from pathlib import Path
import math, re, io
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


def halfbeat():
    p = Piece(
        "halfbeat",
        "慢半拍的喜欢",
        "Half a Beat Late",
        0,
        89,
        "4/4",
        "Con sorriso · 带着笑意",
        "#ac4f44",
        "副歌先空半拍，接着两个同音落在一个长音上。最后一次把这句唱高，再轻轻说一遍。",
    )
    p.guide = "第一拍留半拍给左手。右手重复的两个短音要轻，第三个音唱足。"
    p.style = "华语流行"
    p.feel = "pop"
    hook = "x E E C3 DE|D2b g3 ga|bD E2 xD EG|E3D C2 ga"
    p.section(
        "前奏",
        "p",
        "hint",
        0.975,
        "x e e c3 de|d2b, g,3 g,a,|c2eg3ed|d3eg2xg",
        "Fmaj9 G6 Am7 G7sus",
    )
    p.section(
        "主歌",
        "mp",
        "verse",
        1,
        "x e g2 x e d c|d3g, x2cd|e2ge a2ge|g3d x2cd|e2xc e2ga|g3e d2cg,|a,2c d2x cd|e3d d2x g,",
        "Cadd9 G/B Am7 Em7 Fmaj9 C/E Dm7 G7sus",
    )
    p.section(
        "预副歌",
        "mp",
        "climb",
        1.01,
        "a2g e3ga|b2a g2xab|C3b a2ge|d2e g2x g b",
        "Fmaj9 Em7 Dm9 G7",
    )
    p.section(
        "副歌",
        "mf",
        "sing",
        1.025,
        hook + "|x E E C3 DE|D2 G3 FED|C2a g2e ga|g3 e d2x g",
        "Fmaj9 G6 Em7 Am7 Fmaj9 Em7+A7 Dm7 G7sus",
    )
    p.section(
        "间奏",
        "mp",
        "hint",
        1,
        "x E E C3 ga|D2b g3de|f2aC3ba|g3ed2xg",
        "Cadd9 G/B Dm9 G7",
    )
    p.section(
        "第二主歌",
        "mp",
        "verse",
        1,
        "x e g2 x e d c|d3g, x2cd|e2ga C2ba|g3e x2de",
        "Cadd9 G/B Am7 Em7",
    )
    p.section(
        "桥段",
        "mp",
        "climb",
        0.985,
        "a2C D3 Ca|a_2 C D3 E F|E2Ca3ge|d3e g2xb",
        "Fmaj9 Fm6 C/E G7",
    )
    p.section(
        "副歌再现",
        "f",
        "soar",
        1.027,
        hook + "|x E E C3 DE|D2G3 EA G|F2E D2C a b|C4x2g a",
        "Fmaj9 G6 Em7 Am7 Fmaj9 Em7+A7 Dm7+G7 Cadd9",
    )
    p.section(
        "尾声",
        "p",
        "fade",
        0.94,
        "x E E C3 DE|D2 b g3xg|x e e c3de|c8",
        "Fmaj9 Em7 Dm7+G7 Cadd9",
    )
    return p


def headwind():
    p = Piece(
        "headwind",
        "逆风飞行社",
        "Headwind Flyers",
        1,
        148,
        "4/4",
        "Con fuoco · 迎风而起",
        "#215c93",
        "一长两短的上行音像助跑，落在突然拉长的高音上。桥段收起低音，最后一遍用八度把旋律推回来。",
    )
    p.guide = "八分音符要稳。左手保持向前的动力，高音落下时可以稍微放宽。"
    p.style = "热血动漫"
    p.feel = "rock"
    rise = "E2 b D G3 F|E2 D b a2 b D|E2 b D G2 A2|F3 D x b D F"
    p.section(
        "引子",
        "mf",
        "riff",
        1.01,
        "e2b D E3 D|b2ag a2b d|e2bD E2F2|D2ba xg a b",
        "Em7 Cmaj9 G6 D9",
    )
    p.section(
        "主歌",
        "mp",
        "verse",
        1,
        "e2ef g2xb|a3g f2de|g2gb D2ba|b4x2gf|e2eg b2xg|a3b a2gf|d2fg2agb|a3f x2de",
        "Em7 D/F# G6 Bm7 Cmaj9 Am7 G/B D9",
    )
    p.section(
        "预副歌",
        "mp",
        "climb",
        1.008,
        "g2ba g2dg|a2ba2abD|E2D b g2ab|b3a f2df|g2a b E2 D b|a2b D F2 E D|b2D E F2G A|F3D x b D F",
        "Cmaj9 G/B Am7 Bm7 Cmaj9 D9 Em7 D9",
    )
    p.section(
        "副歌",
        "mf",
        "sing",
        1.035,
        rise + "|E2 b D G3 F|E2 D b A3G|F2E D b2 a D|E4 x b D E",
        "Cmaj9 G/B Em7 D9 Cmaj9 Am9 Bm7+D Em7",
    )
    p.section(
        "合奏",
        "mf",
        "riff",
        1.024,
        "G2D E D2b a|b2a g x g b D|E2F G E2Db|a3f x b D F",
        "Cmaj9 G/B Am9 D9",
    )
    p.section(
        "第二主歌",
        "mp",
        "verse",
        1,
        "e2ef g2xb|a3g f2de|g2gb D2EF|D4x2ba|g2be g2xg|a3b C2ba|b2ga b2DE|F3D x2ba",
        "Em7 D/F# G6 Bm7 Cmaj9 Am7 G/B D9",
    )
    p.section(
        "桥段",
        "p",
        "hush",
        0.955,
        "g4 e2fg|a3g f2de|b4 a2gb|D4x2ab",
        "Cmaj9 D9 Em7 G/B",
    )
    p.section(
        "再起",
        "mp",
        "climb",
        1,
        "C2b a g2 a b|D2b g D2 E F|G3F E2DF|F3D# x b D# F",
        "Am7 G/B Cmaj9 B7",
    )
    p.section(
        "副歌再现",
        "f",
        "soar",
        1.046,
        rise + "|G2 D E B3 A|G2F E A3G|F2E D b2 a D|E4 x b D E",
        "Cmaj9 G/B Em7 D9 Cmaj9 Am9 Bm7+D Em7",
    )
    p.section(
        "尾奏",
        "mf",
        "riff",
        1.023,
        "G2D E D2b a|b2a g x g b D|E2F G E2Db|a3f x b D F|E2 b D G3 F|E2 D b a2 b D|F2b D# F2E D#|E8",
        "Cmaj9 G/B Am9 D9 Cmaj9 D9 B7 Em7",
    )
    return p


def snowfall():
    p = Piece(
        "snowfall",
        "在雪停以前",
        "Before the Snow Stops",
        -2,
        84,
        "3/4",
        "Valse tendre · 温柔圆舞曲",
        "#525887",
        "先是一个向上张开的六度，接着让同一句一层一层落下。圆舞曲的第二拍藏着另一条旋律。",
    )
    p.guide = "每小节只强调第一拍。第二、三拍轻如脚尖，右手长音间不要换气太早。"
    p.style = "浪漫抒情"
    p.feel = "waltz"
    arc = "b2 G3F|a2 F3E|g2 E2 D C|D4x f"
    p.section(
        "序奏",
        "pp",
        "hint",
        0.916,
        "x2 b2 DC|a3 f2d|g2ed2c|f4x f",
        "Bbmaj7 F/A Ebmaj7 F7",
    )
    p.section(
        "主歌",
        "p",
        "verse",
        0.994,
        "d3 f b2|a2 f2 c2|d3 g f2|c4x d|e2 g2 b2|a3 b2 f|g2 e f2 g|f4x f",
        "Bbmaj7 F/A Gm7 Dm7 Ebmaj7 Bb/D Cm7 F7",
    )
    p.section(
        "渐近",
        "mp",
        "climb",
        1,
        "b2 a g2 f|a2 b C2a|b2 a g2d|f4x g",
        "Gm7 F/A Ebmaj7 F7",
    )
    p.section(
        "副歌",
        "mf",
        "sing",
        1.03,
        arc + "|b2 G3F|a2 F3E|g2 C3 D|b4x2",
        "Ebmaj7 Dm7 Cm9 Bb/D Ebmaj7 Bb/D Cm7+F7 Bbmaj7",
    )
    p.section(
        "小圆舞曲",
        "mp",
        "dance",
        1.04,
        "d2 f b D F|E2 C2 a2|g2 b D F G|F4D2|e2 g b E D|C2 a f2e|d2b a g e|f4 x f",
        "Bbmaj7 F7 Gm7 Dm7 Ebmaj7 F7 Cm7 F7",
    )
    p.section(
        "第二主歌",
        "p",
        "verse",
        0.988,
        "d3 f b2|a2 f2 c2|d3 f b2|C4x b|a2 C3 b|g2 b3 a|g2 e c2 d|f4 x f",
        "Bbmaj7 F/A Gm7 Dm7 F/A Ebmaj7 Cm7 F7",
    )
    p.section(
        "桥段",
        "mp",
        "hush",
        0.946,
        "g3 d2 b,|c2 e g2 a|b3 a2 g|f4x d",
        "Gm9 Cm9 Ebmaj7 Bb/D",
    )
    p.section(
        "雪光",
        "mp",
        "climb",
        1,
        "e2 b2DC|g_2 b2EC|D2 C b2g|a4x f",
        "Ebmaj7 Ebm6 Bb/F F7",
    )
    p.section(
        "副歌再现",
        "f",
        "soar",
        1.034,
        arc + "|D2 B3 A|C2 A3 G|F2 E2 C D|B4x2",
        "Ebmaj7 Dm7 Cm9 Bb/D Gm7 Dm7 Cm7+F7 Bbmaj7",
    )
    p.section(
        "尾声",
        "p",
        "fade",
        0.932,
        "b2 G3F|a2 F3E|g2 E2 D C|D3 x d f|g2 b3g|f2 d2 c2|e3d c2|b,6",
        "Ebmaj7 Dm7 Cm9 Bb/D Ebmaj7 Bb/F Cm7+F7 Bbmaj7",
    )
    return p


def osmanthus():
    p = Piece(
        "osmanthus",
        "巷口的桂花糖",
        "Sweet Osmanthus",
        1,
        106,
        "6/8",
        "Grazioso · 灵动如笛",
        "#886221",
        "五声音阶里绕一个小弯，短短一句连问两次。第二次多挑高一个音，左手才接过话来。",
    )
    p.guide = "将六个八分音符分成两组。小装饰音像笛声一样带过，别抢走主音的重心。"
    p.style = "华语国风流行"
    p.feel = "folk"
    turn = "g a!b! D b2a|g2 e d2e|g a!b! D E2D|b3 x d e"
    p.section(
        "引子",
        "mp",
        "hint",
        0.965,
        "g a!b! D b2a|g3 xde|g2e d2b,|d3 xde",
        "G6 Em7 Cadd9 D7sus",
    )
    p.section(
        "主歌",
        "mp",
        "verse",
        1,
        "g2a b2a|g3 e2d|e2g a2g|d3x de|g2 a b2D|b2a g2d|e2g a b g|a3 x d e",
        "G6 G/B Cadd9 D7sus G6 Em7 Am7 D7sus",
    )
    p.section(
        "预副歌",
        "mp",
        "climb",
        1.019,
        "g2a b D b|a2b D2E|G2E D2b|a3 x d e",
        "Cmaj9 D7sus Em7 D7sus",
    )
    p.section(
        "副歌",
        "mf",
        "sing",
        1.034,
        turn + "|g a!b! D b2a|g2 e d2e|a2g e g a|g3 x2d",
        "G6 Cadd9 Em7 G/B Cmaj9 G/B Am7+D7sus G6",
    )
    p.section(
        "过门",
        "mp",
        "dance",
        1.015,
        "E2D b g b|D2b a2g|e2g b2a|a3x de",
        "Cmaj9 G6 Em7 D7sus",
    )
    p.section(
        "第二主歌",
        "mp",
        "verse",
        1,
        "g2a b2a|g3 e2d|e2g a b D|E3 x D b",
        "G6 G/B Cadd9 Em7",
    )
    p.section(
        "桥段",
        "p",
        "hush",
        0.93,
        "a3 g2 e|g3 b2D|E2 G E2D|a3x de",
        "Am7 Em7 Cmaj9 D7sus",
    )
    p.section(
        "副歌再现",
        "f",
        "soar",
        1.038,
        turn + "|g a!b! D E2 G|A2G E2D|b2a g a b|G3 x D E",
        "G6 Cadd9 Em7 G/B Cmaj9 Em7 Am7+D7sus G6",
    )
    p.section(
        "尾声",
        "mp",
        "fade",
        0.955,
        "g a!b! D b2a|g2 e d2e|g2 a b a e|g6",
        "Cadd9 G/B Am7+D7sus G6",
    )
    return p


def zero_g():
    p = Piece(
        "catwalk",
        "猫咪失重了",
        "Cat in Zero G",
        -1,
        122,
        "4/4",
        "Giocoso · 跳着走",
        "#9e4833",
        "猫爪似的两个短音，停一下，再突然蹦到高处。间奏让左右手一问一答，最后一个低音才落地。",
    )
    p.guide = "八分音符成对时长短交替。空拍要留干净，左手的和弦短而轻。"
    p.feel = "swing"
    p.style = "轻喜剧动漫"
    bounce = "a C x a x C D2|x C a f g2 x f|g b x g x b C2|x b g e f2x c"
    p.section(
        "前奏",
        "mp",
        "hint",
        0.99,
        "x2 a C x a x C|D2 C a g2x f|g2 x g b a gf|e2c2x2cd",
        "F6 Dm7 Gm7 C7",
    )
    p.section(
        "主歌",
        "mp",
        "verse",
        1,
        "f2x a g f d2|x f a c2x e f|g2 x b a g e2|x g b e2x e g|a2 x C D C a g|f2 c2x f g a|b g x f a2g f|e2c2x2 cf",
        "F6 Dm7 Gm7 C7 Am7 Dm7 Gm7 C7",
    )
    p.section(
        "预副歌",
        "mp",
        "climb",
        1,
        "d2 f a D2x a|b g x d g2 x g|e2 g b C2 D E|C2 g2 x2 e g",
        "Dm7 Gm7 C7 C7",
    )
    p.section(
        "副歌",
        "mf",
        "sing",
        1.022,
        bounce + "|a C x a x C D2|x F E C a2 x f|g a g f e2 g b|a2 f2x2 c e",
        "F6 Dm7 Gm7 C7 F6 Dm7 Gm7+C7 F6",
    )
    p.section(
        "间奏",
        "mp",
        "dance",
        1,
        "A2 F D x2 x2|g b D2 x2 d e|G2 E C x2 x2|f a C2 x2 e f",
        "Dm7 Gm7 C7 F6",
    )
    p.section(
        "第二主歌",
        "mp",
        "verse",
        1,
        "f2x a g f d2|x f a c2x e f|g2 x b D C a2|x g b C2x e g",
        "F6 Dm7 Gm7 C7",
    )
    p.section(
        "小猫踮脚",
        "p",
        "hush",
        0.97,
        "a3f x2 a C|b3g x2 b D|C2 A2 G F E D|C2 g2 x2 g e",
        "F/A Bb6 F/C C7",
    )
    p.section(
        "副歌再现",
        "f",
        "soar",
        1.034,
        bounce + "|a C x a x C F2|x A G F D2 x C|b g B G E2 C D|C2 a2x2 cf",
        "F6 Dm7 Gm7 C7 F6 Dm7 Gm7+C7 F6",
    )
    p.section(
        "尾奏",
        "mf",
        "fade",
        0.994,
        "a C x a x C D2|x C a f g2 x f|b2 g e C2x c|f8",
        "F6 Dm7 Gm7+C7 F6",
    )
    return p


def unread():
    p = Piece(
        "unread",
        "第七封未读",
        "Unread No. 7",
        0,
        76,
        "4/4",
        "Sotto voce · 像在耳语",
        "#436572",
        "主歌像有人断断续续地说话。副歌将同一个音轻叩三次，中间留一小口气，最后一个字才唱长。",
    )
    p.style = "华语流行 · R&B"
    p.feel = "soul"
    p.guide = "伴奏要松，给切分留空隙。副歌同音的三次触键逐渐加重，再放松手腕。"
    knock = "C C x C2 b a g|a3b D2 x C|b b x b2 a g e|g3e x2 e g"
    p.section(
        "序句",
        "p",
        "hint",
        0.97,
        "x2 e g a3 g|b2a g3 x e|f2 e d2x c d|e4 x2 c d",
        "Am9 Em7 Dm9 E7",
    )
    p.section(
        "主歌",
        "mp",
        "verse",
        1,
        "e2 x e g2 e d|x c2d e2x c|b,2 d e2 g e d|c3a, x2c d|e2 x e g2 a g|x e2 g a2x g|f2e d3 c d|e3d b,2 x d",
        "Am9 Fmaj9 G6 Am7 Fmaj9 C/E Dm9 E7",
    )
    p.section(
        "预副歌",
        "mp",
        "climb",
        1.01,
        "f2a C3ba|g2 e g3 e g|a2 C D2 b a g|e3d e2x g#",
        "Dm9 Em7 Fmaj9 E7",
    )
    p.section(
        "副歌",
        "mf",
        "sing",
        1.023,
        knock + "|C C x C2 b a g|a3 b D2 E D|C2 b a3 g e|e4x2e g",
        "Fmaj9 G6 Em7 Am9 Fmaj9 G6 Dm9 E7",
    )
    p.section(
        "间奏",
        "mp",
        "hint",
        0.97,
        "a2 e g3 x d|f2 a C3 b a|g3 e d2 c d|e3b, x2 c d",
        "Am9 Fmaj9 Dm9 E7",
    )
    p.section(
        "第二主歌",
        "mp",
        "verse",
        1,
        "e2 x e g2 e d|x c2d e2x c|d2 g b2 a g e|a4 x2 e g",
        "Am9 Fmaj9 G6 Am9",
    )
    p.section(
        "桥段",
        "p",
        "hush",
        0.972,
        "a2 f a C2 x a|b2 g e3 x e|f2a D3 C b|g#2 e b,2x e g#",
        "Dm9 Em7 Fmaj9 E7",
    )
    p.section(
        "副歌再现",
        "f",
        "soar",
        1.022,
        knock + "|E E x E2 D C a|D3 E G2 E D|C2 b a3 g# b|a4 x2e g",
        "Fmaj9 G6 Em7 Am9 Fmaj9 G6 Dm9+E7 Am9",
    )
    p.section(
        "尾声",
        "pp",
        "fade",
        0.936,
        "C C x C2 b a g|a3b D2 x C|b b x b2 a g# b|a8",
        "Fmaj9 G6 Em7+E7 Am9",
    )
    return p


def beacon():
    p = Piece(
        "whale",
        "鲸背上的灯塔",
        "The Whale and the Beacon",
        3,
        114,
        "6/8",
        "Luminoso · 透亮而流动",
        "#216a79",
        "短句一开始就在高低两个音区之间摇晃。副歌的长音像灯光停在水面，下面是一串连绵的分解和弦。",
    )
    p.style = "幻想动漫"
    p.feel = "fantasy"
    p.guide = "每小节数两拍，两个三音组连成一道弧线。右手唱长音时左手仍要向前。"
    beacon = "E3 a C E|F2 E C2b|D3 g b D|E2 D b2a"
    p.section(
        "远灯",
        "pp",
        "hint",
        0.949,
        "x a C E2 C|x g b E2 b|x f a D2 a|b3 x2 e",
        "Aadd9 E/G# Dmaj9 E7sus",
    )
    p.section(
        "主歌",
        "p",
        "verse",
        1,
        "a3 C b a|g2 e b2g|f2 a C2 a|g3x2 e|f2 a D2 C|b2 a e2f|g2a b2C|b3x e g",
        "Aadd9 E/G# F#m7 C#m7 Dmaj9 A/C# Bm9 E7",
    )
    p.section(
        "潮涌",
        "mp",
        "dance",
        1.014,
        "a C E A E C|g b D G D b|f a C F C a|e g b E b g",
        "Aadd9 E7 F#m7 C#m7",
    )
    p.section(
        "预副歌",
        "mp",
        "climb",
        1.02,
        "a2 f D2C|b3 a g a|b2 C D2F|E3 x C D",
        "Dmaj9 A/C# Bm9 E7sus",
    )
    p.section(
        "副歌",
        "mf",
        "sing",
        1.036,
        beacon + "|E3 a C E|F2 E A2 G|F2D C2 b|a3 x e g",
        "Aadd9 Dmaj9 E7 A/C# F#m7 Dmaj9 Bm7+E7 Aadd9",
    )
    p.section(
        "星流",
        "mp",
        "dance",
        1.02,
        "a C E A E C|g b E G E b|f a C F C a|b D E G E D",
        "Aadd9 E/G# F#m7 E7",
    )
    p.section(
        "第二主歌",
        "mp",
        "verse",
        1,
        "a3 C b a|g2 e b2g|f2 a C2 a|g3x2 e|f2a D2E|F2E C2a|b2 C D2F|E3x2C",
        "Aadd9 E/G# F#m7 C#m7 Dmaj9 F#m7 Bm9 E7",
    )
    p.section(
        "深蓝", "p", "hush", 0.938, "a3 f2 e|g3 e2 a|D2C b2a|g3x2 e", "F#m7 C#m7 Bm9 E7"
    )
    p.section(
        "再起",
        "mp",
        "climb",
        1.01,
        "f a D F D a|g b E G E b|D E F D E F|G3 x C D",
        "Dmaj9 E7 Bm9 E7",
    )
    p.section(
        "副歌再现",
        "f",
        "soar",
        1.045,
        beacon + "|A3 E F A|B2 A F2 E|D2 B G2 B|A3 x E C",
        "Aadd9 Dmaj9 E7 A/C# F#m7 Dmaj9 Bm7+E7 Aadd9",
    )
    p.section(
        "灯塔",
        "mp",
        "dance",
        0.998,
        "D F A F D a|C E A E C a|D F A F D b|G E D b g e",
        "Dmaj9 A/C# Bm9 E7",
    )
    p.section(
        "尾声",
        "pp",
        "fade",
        0.905,
        "E3 a C E|F2 E C2b|D3 g b D|A6",
        "Aadd9 Dmaj9 E7 Aadd9",
    )
    return p


def windows():
    p = Piece(
        "windows",
        "等到灯都亮了",
        "Every Window Alight",
        -3,
        73,
        "4/4",
        "Espressivo · 渐渐铺开",
        "#885071",
        "主歌压低音域，副歌先唱一个长音，再用两句一高一低的旋律互相回答。尾声回到最初的四个音。",
    )
    p.style = "浪漫抒情"
    p.feel = "cinema"
    p.guide = "注意长音的呼吸。左手经过最高音时减轻力度，最后四小节慢慢收住。"
    hymn = "G4 F G E2|D3 b C2 D E|F4 E F D2|C3g a2 b C"
    p.section(
        "前奏",
        "pp",
        "hint",
        0.93,
        "g4 f g e2|d3 b, c2 d e|f3 g a2 c d|e4 x2 f g",
        "Abmaj9 Eb/G Fm9 Ebadd9",
    )
    p.section(
        "主歌",
        "p",
        "verse",
        1,
        "b3 g e2 g b|a2 f d3 x d|e2 g b3 a g|f4 x2 e f|g3 f e2 f g|b2 a g3 x b|C3 b a2g e|f4 x2 c d",
        "Ebadd9 Bb/D Cm9 Gm7 Abmaj9 Eb/G Fm9 Bb7sus",
    )
    p.section(
        "预副歌",
        "mp",
        "climb",
        1.01,
        "e2 a C2 b a g|b3 C D2 b a|g2 b E3 D C|D4 x2 D F",
        "Fm9 Gm7 Abmaj9 Bb7",
    )
    p.section(
        "副歌",
        "mf",
        "sing",
        1.034,
        hymn + "|G4 F G E2|D3 b C2 D E|F2 C b3 a f|e4 x2 f g",
        "Abmaj9 Eb/G Bb/D Cm7 Abmaj9 Gm7 Fm7+Bb7 Ebadd9",
    )
    p.section(
        "间奏",
        "mp",
        "hint",
        0.976,
        "b3 C E2 D C|D2 b f3 x g|a2 f C3 b a|g4 x2 f g",
        "Cm7 Gm7 Fm9 Eb/G",
    )
    p.section(
        "第二主歌",
        "mp",
        "verse",
        1,
        "b3 g e2 g b|a2 f d3 x d|e2 g b3 C D|E4x2 b C",
        "Ebadd9 Bb/D Cm9 Eb/G",
    )
    p.section(
        "桥段",
        "mp",
        "climb",
        0.988,
        "C3 b a2 g f|b2 g e3 x g|a2 C E2 F G A|F4 x2 D F",
        "Fm9 Cm7 Abmaj9 Bb7",
    )
    p.section(
        "副歌再现",
        "f",
        "soar",
        1.041,
        hymn + "|B4 A B G2|F3 D E2 F G|A2 F E3 D F|E4x2 g a",
        "Abmaj9 Eb/G Bb/D Cm7 Abmaj9 Cm7 Fm7+Bb7 Ebadd9",
    )
    p.section(
        "尾声",
        "pp",
        "fade",
        0.901,
        "g4 f g e2|d3 b, c2 d e|f3 g a2 f d|e8",
        "Abmaj9 Eb/G Fm7+Bb7 Ebadd9",
    )
    return p


pieces = [
    halfbeat(),
    headwind(),
    snowfall(),
    osmanthus(),
    zero_g(),
    unread(),
    beacon(),
    windows(),
]


# From bass to treble. Intervals used as simultaneous attacks fit within an octave.
chords = {
    "A/C#": [37, 45, 49, 52, 57, 61],
    "A7": [33, 40, 45, 49, 55, 57],
    "Aadd9": [33, 40, 45, 49, 52, 59],
    "Abmaj9": [32, 39, 44, 48, 55, 58],
    "Am7": [33, 40, 45, 48, 55, 57],
    "Am9": [33, 40, 43, 48, 52, 59],
    "B7": [35, 42, 47, 51, 57, 59],
    "Bb/D": [38, 46, 50, 53, 58, 62],
    "Bb/F": [41, 46, 53, 58, 62, 65],
    "Bb6": [34, 41, 46, 50, 55, 58],
    "Bb7": [34, 41, 46, 50, 56, 58],
    "Bb7sus": [34, 41, 46, 51, 56, 58],
    "Bbmaj7": [34, 41, 46, 50, 53, 57],
    "Bm7": [35, 42, 47, 50, 57, 59],
    "Bm9": [35, 42, 45, 50, 54, 61],
    "C#m7": [37, 44, 49, 52, 59, 61],
    "C/E": [40, 43, 48, 52, 55, 60],
    "C7": [36, 43, 48, 52, 58, 60],
    "Cadd9": [36, 43, 48, 52, 55, 62],
    "Cm7": [36, 43, 48, 51, 58, 60],
    "Cm9": [36, 43, 46, 51, 55, 62],
    "Cmaj9": [36, 43, 47, 52, 55, 62],
    "D": [38, 45, 50, 54, 57, 62],
    "D/F#": [42, 45, 50, 54, 57, 62],
    "D7": [38, 45, 50, 54, 60, 62],
    "D7sus": [38, 45, 50, 55, 60, 62],
    "D9": [38, 45, 48, 54, 57, 64],
    "Dm7": [38, 45, 50, 53, 57, 60],
    "Dm9": [38, 45, 48, 53, 57, 64],
    "Dmaj9": [38, 45, 49, 54, 57, 64],
    "E/G#": [44, 47, 52, 56, 59, 64],
    "E7": [40, 47, 50, 56, 59, 64],
    "E7sus": [40, 47, 50, 57, 59, 64],
    "Eb/G": [43, 46, 51, 55, 58, 63],
    "Ebadd9": [39, 46, 51, 55, 58, 65],
    "Ebm6": [39, 46, 51, 54, 58, 60],
    "Ebmaj7": [39, 46, 51, 55, 58, 62],
    "Em7": [40, 47, 50, 55, 59, 64],
    "F#m7": [42, 49, 52, 57, 61, 64],
    "F/A": [33, 41, 45, 48, 53, 57],
    "F/C": [36, 41, 48, 53, 57, 60],
    "F6": [41, 48, 50, 53, 57, 60],
    "F7": [41, 48, 51, 53, 57, 60],
    "Fm6": [41, 48, 50, 53, 56, 60],
    "Fm7": [41, 48, 51, 56, 60, 65],
    "Fm9": [41, 48, 51, 56, 60, 67],
    "Fmaj9": [41, 48, 52, 57, 60, 67],
    "G/B": [35, 43, 47, 50, 55, 59],
    "G6": [31, 38, 43, 47, 52, 55],
    "G7": [31, 38, 43, 47, 53, 55],
    "G7sus": [31, 38, 43, 48, 53, 55],
    "Gm7": [31, 38, 43, 46, 50, 53],
    "Gm9": [31, 38, 41, 46, 50, 57],
}

# Each token names chord tones in a single left-hand attack. A colon extends
# that attack for a number of eighths. A dash leaves space for the right hand.
patterns = {
    "pop": {
        "hint": ["0:2 23:2 - 1 3 2", "0:3 23 1:2 24 -"],
        "verse": [
            "0:2 23 - 1 24:2 -",
            "0:2 13 2 - 34:2 1",
            "0 1 23:2 - 2 34 -",
            "0:2 23 1 2:2 13 -",
        ],
        "climb": [
            "0 1 2 3 4:2 2 3",
            "0:2 13 2 4 3 2 1",
            "0 1 2 4 3 1 2 3",
            "0:2 23 1 24:2 - -",
        ],
        "sing": [
            "0 1 23:2 1 3 2 4",
            "0:2 23 1 2 34:2 2",
            "0 1 2 3 - 24 1 3",
            "0:2 23 1 24:2 - 1",
        ],
        "soar": [
            "o 1 23 1 2 34:2 1",
            "0 1 2 4 3 1 24 3",
            "o 1 2 3 4 23 2 1",
            "0 1 23 1 24:2 - 1",
        ],
    },
    "rock": {
        "riff": [
            "o 1 2 0 24 1 2 1",
            "0 1 24 1 o 1 24 2",
            "o 1 23 1 0 1 24 1",
            "0 1 23 1 24:2 - 1",
        ],
        "verse": [
            "0:2 1 - 23 1 0 1",
            "0:2 13 1 - 2 34 1",
            "0 1 24 1 0:2 13 2",
            "0:2 1 2 13:2 1 -",
        ],
        "climb": [
            "0 1 2 1 23 1 2 1",
            "0 1 24 1 2 1 23 1",
            "0 1 2 3 4 2 3 4",
            "0 1 24 1 o:2 - -",
        ],
        "sing": [
            "o 1 2 1 24 2 1 2",
            "0 1 23 1 0 1 24 1",
            "o 1 2 4 3 1 24 1",
            "0 1 23 1 24:2 - 1",
        ],
        "soar": [
            "o 1 24 1 o 1 23 1",
            "0 1 2 3 24 1 23 1",
            "o 1 2 3 o 1 24 1",
            "0 1 2 4 23:2 - 1",
        ],
    },
    "waltz": {
        "hint": ["0:2 23:2 4:2", "0:2 13:2 2 -"],
        "verse": ["0:2 23:2 24:2", "0:2 23:2 1 2", "0:2 13:2 24:2", "0:2 23:2 1 -"],
        "climb": ["0 1 23:2 4 3", "0 1 23 1 24:2"],
        "sing": ["0:2 23 4 5 3", "0:2 24:2 23:2", "0:2 23 4 3 1", "0 1 23:2 4 3"],
        "dance": ["0:2 23:2 34:2", "0:2 34 2 13:2", "0 1 24:2 23:2", "0:2 23:2 24 -"],
        "soar": ["o 1 23 4 5 3", "0 1 24:2 23 1", "0 1 23 4 3 1", "0 1 2 3 24:2"],
    },
    "folk": {
        "hint": ["0:2 1 2:2 -", "0 1 2 34:2 -"],
        "verse": ["0:2 1 23:2 1", "0 1 2 3:2 2", "0:2 1 23 1 2", "0 1 2 13:2 -"],
        "climb": ["0 1 2 4 2 1", "0 1 3 2 4 1", "0 1 2 34 2 1", "0 1 2 13:2 -"],
        "sing": ["0 1 2 34:2 1", "0 1 3 2 1 3", "0 1 23 4:2 2", "0 1 2 23:2 -"],
        "dance": ["0 1 2 4 3 2", "0 1 2 34 1 3"],
        "soar": ["o 1 23 4:2 2", "0 1 3 24 1 3", "o 1 2 34 3 1", "0 1 3 2:2 1"],
    },
    "swing": {
        "hint": ["0:2 34 - 1:2 23 -", "0 - 23 - 1 - 34 -"],
        "verse": [
            "0:2 34 - 1 - 23 -",
            "0:2 34 - 1 2 34 -",
            "0 - 23 - 1:2 34 -",
            "0:2 34 1 - 23:2 -",
        ],
        "climb": ["0 1 34 - 1 2 34 -", "0:2 34 - 1 - 23 1"],
        "sing": [
            "0:2 34 - 1:2 24 -",
            "0 - 23 1 - 34 1 2",
            "0:2 34 - 1:2 23 -",
            "0 - 34 1 - 2 34 -",
        ],
        "dance": [
            "0 - 34 - 2 3 4 5",
            "0 - 23:2 1 - 34 -",
            "0 - 34 - 4 3 2 1",
            "0 - 23 - 1 2 34 -",
        ],
        "soar": [
            "o - 34 1 - 2 34 -",
            "0 1 23 - 1 - 34 1",
            "0 - 34 1 - 2 34 -",
            "0 1 34 - 1 2 34 -",
        ],
    },
    "soul": {
        "hint": ["0:3 23 - 34:2 -", "0 1 23:2 - 1 34 -"],
        "verse": [
            "0:3 23 1:2 34 -",
            "0:2 - 34:2 2 13 -",
            "0:2 23 1 - 34:2 -",
            "0:2 13:2 2:2 34 -",
        ],
        "climb": ["0 1 2 34:2 3 2 1", "0:2 23 1 2 34:2 -"],
        "sing": [
            "0:2 34 1 - 2 34 1",
            "0 1 23:2 1 34:2 -",
            "0:2 34 1 - 2 34 1",
            "0 1 23:2 - 4 3 1",
        ],
        "soar": [
            "o 1 34 1 - 2 34 1",
            "0 1 23 4 1 34:2 1",
            "o 1 34 1 - 2 34 1",
            "0 1 2 3 24 3 2 1",
        ],
    },
    "fantasy": {
        "hint": ["0 1 2 4:2 3", "0 1 3 2:2 1"],
        "verse": ["0 1 2 4 3 2", "0 1 3 4:2 1", "0 1 2 3 1 2", "0 1 3 2:2 1"],
        "dance": ["0:2 2 34:2 1", "0 1 3 24:2 1"],
        "climb": ["0 1 2 4 3 2", "0 1 3 4 2 3", "0 1 2 34 1 2", "0 1 2 34:2 -"],
        "sing": ["0 1 2 4 5 3", "0 1 3 4 2 1", "0 1 2 3 4 2", "0 1 2 4 3 1"],
        "soar": ["o 1 2 34 5 3", "0 1 3 24 3 1", "o 1 2 34 5 2", "0 1 2 4 3 1"],
    },
    "cinema": {
        "hint": ["0:2 1 2 3 4 3 1", "0:2 1 2 34:3 1"],
        "verse": [
            "0 1 2 3 4:2 1:2",
            "0 1 2 3 4 3 1 2",
            "0:2 1 2 3 4 3 1",
            "0 1 2 3 24:3 1",
        ],
        "climb": [
            "0 1 2 3 4 1 2 3",
            "0 1 2 4 3 2 1 3",
            "0 1 2 3 4 3 2 1",
            "0 1 2 3 24:2 - -",
        ],
        "sing": [
            "0 1 2 3 4 5 3 2",
            "0 1 2 4 3 1 2 3",
            "0 1 2 3 4 3 2 1",
            "0 1 2 4 3 1 2 3",
        ],
        "soar": [
            "o 1 2 3 4 5 34 2",
            "0 1 2 4 3 1 24 3",
            "o 1 2 3 4 3 24 1",
            "0 1 2 4 3 1 2 3",
        ],
    },
}


def arrange(p):
    for k, m in enumerate(p.bars):
        style = m["style"]
        i = m["num"]
        syms = m["symbol"].split("+")
        assert sum(d for _, d in m["melody"]) == p.total, (p.name, k + 1)
        last = k == len(p.bars) - 1
        bottom = min(v[-1] for v, _ in m["melody"] if v)
        left = []
        for sym in syms:
            if last:
                pat = "0 1 2 34:3" if p.total == 6 else "0 1 2 3 24:4"
            elif len(syms) > 1:
                pat = (
                    "0 1 3"
                    if p.total == 6
                    else ("0 - 34 -" if p.feel == "swing" else "0 1 2 3")
                )
            elif style in ["hush", "fade"]:
                pat = (
                    ("0:2 1 23:3" if p.total == 6 else "0:2 1 2 34:3 -")
                    if p.feel != "swing"
                    else "0:2 34 - 1:2 23 -"
                )
            else:
                opts = patterns[p.feel][style]
                pat = opts[i % len(opts)]
            notes = chords[sym]
            ceiling = min(64, bottom - 2)
            for token in pat.split():
                keys, _, d = token.partition(":")
                dur = int(d or 1)
                vals = (
                    [notes[0], notes[0] + 12]
                    if keys == "o"
                    else []
                    if keys == "-"
                    else [notes[int(ch)] for ch in keys]
                )
                vals = [n for n in vals if n <= ceiling]
                if keys != "-" and not vals:
                    vals = [
                        max(
                            n
                            for n in notes
                            if n <= ceiling and (not left or left[-1][0] != [n])
                        )
                    ]
                if len(vals) > 1 and vals[-1] - vals[0] > 12:
                    vals = vals[1:]
                left.append((vals, dur))
        assert sum(d for _, d in left) == p.total, (p.idx, k + 1)
        m["left"] = left
        top = max(n for v, _ in left for n in v)
        t = 0
        for v, d in m["melody"]:
            if v:
                n = v[-1]
                sym = syms[int(len(syms) > 1 and t >= p.total / 2)]
                pcs = {n % 12 for n in chords[sym]}
                if last:
                    v[:] = [
                        a
                        for a in range(max(top + 1, n - 10), n)
                        if a % 12 in pcs and 2 < n - a < 10
                    ][:2] + [n]
                elif (
                    (
                        style == "soar"
                        and (d >= 2 or (t == 0 and p.feel in ["rock", "soul"]))
                    )
                    or (style == "sing" and d >= 2 and (t == 0 or d >= 3))
                    or (style in ["dance", "climb"] and d >= 3)
                ):
                    if n % 12 in pcs:
                        below = next(
                            (
                                n - z
                                for z in [3, 4, 8, 9, 7, 5]
                                if n - z > max(top + 1, 58) and (n - z) % 12 in pcs
                            ),
                            None,
                        )
                        if below:
                            v.insert(0, below)
                        if (
                            style == "soar"
                            and n - 12 > top + 1
                            and n >= 74
                            and (d >= 3 or (t == 0 and p.feel == "rock"))
                            and v[0] > n - 10
                        ):
                            v.insert(0, n - 12)
                assert min(v) > top and max(v) - min(v) <= 12, (p.name, k + 1, v, top)
            t += d
        paces = (
            [1, 1.006, 1.012, 0.989]
            if p.feel in ["rock", "swing", "folk"]
            else [0.995, 1.007, 1.015, 0.971]
        )
        m["tempo"] = round(p.bpm * m["pace"] * paces[i % 4], 2)
        if k >= len(p.bars) - 2:
            m["tempo"] *= (
                (0.95 if not last else 0.88)
                if p.feel in ["rock", "swing"]
                else (0.895 if not last else 0.71)
            )
        if k == 0:
            m["tempo"] = p.bpm


def play(p):
    tracks = [[], [], []]

    def put(tr, t, message, priority=0):
        tracks[tr].append((round(PPQ * t / 2), priority, message))

    key = {"headwind": "Em", "unread": "Am"}.get(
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
    for i, m in enumerate(p.bars):
        home = i * p.total
        last = i == len(p.bars) - 1
        crisp = (
            p.feel in ("swing", "rock", "folk") and m["style"] != "hush" and not last
        )
        if m["label"]:
            put(0, home, MetaMessage("marker", text=m["label"]))

        def tempo(dt, speed):
            put(
                0,
                home + dt,
                MetaMessage("set_tempo", tempo=mido.bpm2tempo(m["tempo"] * speed)),
            )

        if p.feel in ["swing", "soul"] and not last:
            lilt = 0.195 if p.feel == "swing" else 0.068
            for j in range(8):
                tempo(j, 1 / (1 + (lilt if j % 2 == 0 else -lilt)))
        elif p.feel == "waltz" and not last:
            tempo(0, 1.032)
            tempo(2, 1.005)
            tempo(4, 0.936 if m["num"] % 4 == 3 else 0.966)
        else:
            tempo(0, 1)
            if not crisp and not last:
                tempo(
                    p.total - 2,
                    0.938
                    if m["num"] % 4 == 3
                    else (0.977 if m["num"] % 4 == 1 else 1.018),
                )
        for side in (1, 2):
            lead = side == 1
            channel = side - 1
            line = m["melody"] if lead else m["left"]
            t = 0
            if not (lead and crisp):
                steps = (
                    1
                    if last
                    else 4
                    if p.feel == "swing"
                    else 2
                    if "+" in m["symbol"]
                    or p.feel in ("pop", "soul", "rock", "folk")
                    or lead
                    and p.feel == "cinema"
                    else 1
                )
                span = p.total / steps
                for pedal in range(steps):
                    a = home + span * pedal
                    for dt, v in [(0.046, 96), (span - (0.54 if crisp else 0.09), 0)]:
                        put(
                            side,
                            a + dt,
                            Message(
                                "control_change", channel=channel, control=64, value=v
                            ),
                        )
            strength = {"pp": 46, "p": 54, "mp": 63, "mf": 73, "f": 78}[m["dyn"]]
            if m["style"] == "climb":
                strength += 2.2 * (m["num"] % 4)
            for ns, d in line:
                volume = (
                    strength
                    + 3.6 * math.sin((m["num"] % 4 + t / p.total) * 0.82)
                    + 1.9 * math.sin((home + t) * 0.91)
                )
                if last and not lead:
                    volume -= t * 2.7
                if (
                    p.feel == "soul"
                    and m["style"] in ["sing", "soar"]
                    and m["num"] % 2 == 0
                    and t < 4
                ):
                    volume += 3 * t - 5
                for k, n in enumerate(ns):
                    if lead:
                        v = (
                            volume
                            + (
                                3
                                if d >= 3
                                else 1.5
                                if t == 0
                                else -5
                                if d < 1
                                else -2
                                if d == 1
                                else 0
                            )
                            - (0 if k == len(ns) - 1 else 21)
                        )
                        leg = (
                            0.62
                            if crisp and d == 1 and p.feel == "swing"
                            else 0.862
                            if crisp and d == 1
                            else 0.984
                            if d >= 2
                            else 0.955
                        )
                    else:
                        v = (
                            volume
                            * (
                                0.665
                                if p.feel in ["swing"]
                                else 0.714
                                if p.feel == "rock"
                                else 0.601
                            )
                            + (8 if t == 0 else 1.5 if t == p.total / 2 else -2)
                            - (4 if len(ns) > 1 else 0)
                        )
                        leg = (0.48 if len(ns) > 1 else 0.745) if crisp else 0.938
                    if last:
                        leg = 0.993
                    put(
                        side,
                        home + t,
                        Message(
                            "note_on",
                            channel=channel,
                            note=n,
                            velocity=round(max(25, v)),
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
    for p in pieces:
        arrange(p)
        raw = play(p)
        Path(p.idx + ".mid").write_bytes(raw)
        print(p.name, len(p.bars), len(raw))
