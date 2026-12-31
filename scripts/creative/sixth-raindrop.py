"""《第六滴雨》· 第四版。Python 3.10+，只用标准库，离线生成。"""
from hashlib import sha256
from html import escape
from html.parser import HTMLParser
from io import BytesIO
from itertools import accumulate
from pathlib import Path
import json
import re
import struct
import sys

SLUG = 'sixth-raindrop'
TITLE = '第六滴雨'
PPQ, E = 480, 240
T = 6 * E
SCALE = {'D': 2, 'E': 4, 'F#': 6, 'G': 7, 'A': 9, 'B': 11, 'C#': 1}
# 第一次录入后对照 5b00265 的 JSON，保留第一版主旋律、和声和力度。
WINDOW = (
    ('Dadd9',  'F#5:2 A5 E6:2 D6',  82, (74, 81)),
    ('A/C#',   'C#6:3 A5 E5:2',     76, (81, 73)),
    ('Bm7',    'F#5:2 A5 D6:2 C#6', 85, (74, 78)),
    ('F#m7/A', 'A5:3 F#5:2 E5',     78, (73, 73)),
    ('Gmaj7',  'D5:2 G5 B5:2 A5',   80, (71, 78)),
    ('D/F#',   'F#5:2 A5 D5:2 F#5', 82, (74, 69)),
    ('Em9',    'G5:2 B5 F#6:2 E6',  88, (71, 83)),
    ('A7',     'C#6:3 B5 A5 G5',    80, (79, 79)),
)
# 第一版第 45–52 小节和弦及 30 个高音的相对 tick、时长、音高。
ORIGINAL_HASH = '6f2523e0d0db717e41fb348252ce65d815b0844ae0fe711af3660210525f5c56'


def melody(text, shift=0):
    result = []
    for token in text.split():
        note, _, count = token.partition(':')
        pitch = None if note == '-' else 12 * (int(note[-1]) + 1) + SCALE[note[:-1]] + shift
        result.append((pitch, int(count or 1)))
    assert sum(n for _, n in result) == 6, text
    return tuple(result)


# 故事先于谱面。水珠先独自敲窗，与同伴汇流，卡在窗栓下，
# 第二股水把它推过木棱，窗被推开，最后一滴终于从檐下落地。
# 每个节点尾部有两小节专写给下一段，最后一段以独奏收束。
STATEMENT, CLIMAX = 9, 55
STORY = [
    (1, '叩窗', '第一滴雨敲在玻璃上，隔了一会儿，远处才传来第二声。',
     '开头只有右手。第 3 小节低音第一次回答，第 5 小节左手才把空隙连起来。',
     '第 7–8 小节低音守住 A，左手从三次起音增加到五次，预告连续的水声。'),
    (9, '汇流', '几滴雨沿同一条水痕滑下，先后追上了彼此。',
     '主题在中音区唱完整。第 10 小节把三音拉成等长的两格，下一小节又把重心推到第二个音上。',
     '第 17–18 小节让低音从 D 经过 C♯ 走向 A，右手内声先接住长音，下一句才开始独立行走。'),
    (19, '两道水痕', '两道水痕一高一低，一道往上扬，另一道从旁边滑过。',
     '第 19–20、23–24 小节，主线向上伸展时，第二条旋律从 A 依次落到 F♯、E、C♯、A。',
     '第 29–30 小节撤去连续分解，左手接管旋律。两个短音之后留一格空白，预示窗栓下的停顿。'),
    (31, '受阻', '水珠撞在木窗栓上，试了三次，都被挡了回来。',
     '原来 F♯、A 之后能跳到 E，现在只碰到 B。三次尝试的起音从 F♯4 降到 D4、B3。低音还在往前走。',
     '第 39–40 小节在 A 低音上先悬住 D，再落到 C♯。先前断开的八分音符重新连起来。'),
    (41, '越过木棱', '后面的水追上来，托着受阻的那一滴越过木棱。',
     '第 41–44 小节把三音开头逐级抬高。第 45–46 小节由左手接唱副旋律。第 49–52 小节右手从三音加到六音。',
     '第 53–54 小节持续 A 低音，先冲到 B5，随后挂留音 D5 解决到 C♯5。踏板松开，空一格再进高潮。'),
    (55, '开窗', '窗被推开，积在玻璃上的水一齐落下，光从外面照进来。',
     '第 55–62 小节保留第一版高音线。八度托起句头，副旋律在高处回来，第 59–61 小节左手接唱右手的三个音。',
     '第 63–64 小节从 A7 回到 Dadd9。高声部 G5 落到 F♯5，先撤八度，再撤内声，左手也逐渐疏开。'),
    (65, '檐下', '雨停后，最后一滴沿窗沿滚到檐下，终于落地。',
     '第 68 小节把主题开头拉长，第 69 小节才落到 D。低音最后一次靠近，最后一小节只留右手的 D4。',
     ''),
]
FORM = [(m, name) for m, name, *_ in STORY]
BRIDGES = [(m - 2, m - 1) for m, _ in FORM[1:]]
LAYERS = {'lead': '主旋律', 'flow': '分解伴奏', 'inner': '右手内声',
          'bass': '低音旋律', 'reply': '副旋律', 'octave': '八度叠加', 'echo': '左手回声'}


def score(lines):
    """每行依次为和弦、触键基准、速度和旋律。短横线为休止。"""
    result = []
    for line in lines.strip().splitlines():
        chord, level, bpm, text = line.split(maxsplit=3)
        result.append((chord, melody(text), int(level), int(bpm)))
    return result


# 第一次完整陈述保留高音线的音序，重新分配各音的时值。
RHYTHMS = ((2, 1, 2, 1), (2, 2, 2), (1, 2, 2, 1), (2, 2, 2),
           (2, 1, 2, 1), (1, 2, 2, 1), (2, 1, 2, 1), (2, 1, 2, 1))


def first_statement():
    for i, ((ch, line, _, _), lengths) in enumerate(zip(WINDOW, RHYTHMS, strict=True)):
        pitches = [p for p, _ in melody(line, -12)]
        assert sum(lengths) == 6
        yield (ch, tuple(zip(pitches, lengths, strict=True)),
               (54, 51, 57, 52, 55, 58, 64, 56)[i], (48, 48, 49, 49, 50, 50, 51, 48)[i])


BARS = (
    score("""
Dadd9 38 41 F#4:2 A4 E5:2 D5
A/C# 35 40 C#5:3 A4:2 -
Bm7 40 41 F#4:2 A4 D5:3
D/F# 38 42 A4:3 F#4:2 -
Gmaj7 44 43 D4:2 G4 B4:2 A4
Em9 45 44 G4:2 B4 F#4:2 E4
A7sus4 46 45 E4:2 A4 D5:2 B4
A7 49 47 C#5:2 A4 G4 E4:2
""")
    + list(first_statement())
    + score("""
Dadd9 55 48 F#4:2 A4 E5:3
A/C# 52 47 C#5:2 A4 E4:3
""")
    + score("""
Dadd9 62 49 F#4 A4 D5 F#5:2 E5
A/C# 56 49 C#5:3 A4 E4:2
Gmaj9 67 51 G4 B4 D5 A5:2 G5
D/F# 59 50 F#5:2 D5 A4:2 F#4
Bm11 63 51 B4 C#5 D5 E5:2 D5
A/C# 55 50 C#5:3 A4 E4:2
Gmaj7 64 51 G4 B4 D5 F#5:2 D5
Em9 57 50 B4 G4:2 F#4 E4:2
D/F# 54 49 F#4:2 A4 D5:2 A4
Gmaj7 52 48 B4:2 A4 G4:2 F#4
Em9 48 46 E4:2 G4 B4:3
F#m7/A 44 43 A4 F#4 E4 F#4:2 -
""")
    + score("""
Bm7 46 44 F#4 A4 B4:4
Dmaj7/A 42 43 A4 F#4 D4:3 -
Gmaj7 41 42 D4 F#4 G4:4
D/F# 38 41 F#4 D4 A3:3 -
Em7 37 40 B3 D4 E4:4
Bm7/D 32 37 D4 B3 F#3:3 -
Gmaj7 40 41 G3:2 B3 D4:2 B3
Em7 44 43 G3:2 B3 E4:3
A7sus4 48 45 E4:2 A4 D5:2 B4
A7 51 47 C#5:2 A4 E4:2 -
""")
    + score("""
Dadd9 56 48 F#4:2 A4 E5 D5 A4
Gmaj7 60 49 G4:2 B4 F#5 E5 D5
A7 63 50 A4:2 C#5 G5 F#5 E5
Bm7 66 51 B4:2 D5 F#5 D5 A4
Dadd9 62 50 F#4:2 A4 E5:2 D5
A/E 58 49 C#5:3 A4 E4:2
Gmaj9 64 50 G4:2 B4 F#5:2 D5
A7 57 48 C#5:2 A4 G4:3
D/F# 59 49 F#4:3 A4 D5:2
Gmaj7 64 51 G4:2 B4 D5:2 F#5
Bm7 68 53 B4:2 D5 F#5 A5 F#5
Em9 73 55 G5 F#5 E5 B4 D5 E5
A7sus4 78 56 D5 E5 G5 A5 B5 A5
A7 72 47 G5:2 D5 C#5 E5 -
""")
    + [(ch, melody(tune), level, 53) for ch, tune, level, _ in WINDOW]
    + score("""
Dadd9 69 51 F#5:3 E5 D5:2
A/C# 61 48 C#5:2 A4 C#5:2 -
""")
    + score("""
Bm7 57 47 D5:3 B4 A4:2
D/F# 52 46 F#4:3 E4:2 D4
Gmaj7 50 45 D4:2 G4 B4:2 A4
Dadd9/F# 47 44 F#4:2 A4 E5:3
Dadd9 44 43 D5:3 A4:2 F#4
Em7 40 41 G4:2 E4 D4:3
A7 36 38 C#4:3 E4:2 -
D 30 33 D4:6
""")
)
END = len(BARS) * T
TEMPO = {i + 1: bpm for i, (_, _, _, bpm) in enumerate(BARS)
         if not i or bpm != BARS[i - 1][3]}
speeds = [round(40_000_000 / bpm) for _, _, _, bpm in BARS]
clock = list(accumulate((3 * us for us in speeds), initial=0))

# 低音线与分解型分开写。低回处的低音跨越两个大拍，填上右手长音的空隙。
BASS = {
    3: 'B2:3 F#3:3', 4: 'F#2:2 A2 D3:2 -',
    17: 'D3:2 E3 F#3:2 D3', 18: 'C#3:2 E3 C#3:2 A2',
    29: 'E3:2 F#3 G3:2 B2', 30: 'A2 C#3 E3 F#3:2 -',
    31: 'B2:2 D3 F#3:2 E3', 32: 'A2:2 C#3 D3:2 -',
    33: 'G2:2 B2 D3:2 C#3', 34: 'F#2:2 A2 D3:2 -',
    35: 'E2:2 G2 B2:2 A2', 36: 'D2:2 F#2 A2:2 -',
    37: 'G2:2 B2 D3:2 B2', 38: 'E2:2 G2 B2:2 D3',
    69: 'D3:2 E3 F#3:2 A2', 70: 'E3:2 D3 B2:3', 71: 'A2:2 E3 G3:2 -',
}
# 一个独立的五音下行答句。每次从第二大拍进入，跨小节落下。
# 音程与节奏不变，第 45 小节交给左手，高潮移高八度。
ANSWERS = {19: ('right', 0), 23: ('right', 0), 45: ('left', -12),
           55: ('right', 12), 61: ('right', 12)}
ANSWER = ((3, 69, 2), (5, 66, 1), (6, 64, 3), (9, 61, 1), (10, 57, 2))
# 和声内声只在指定的长音下进入。与副旋律分配不同的时段。
INNER = {
    13: {3: 66}, 15: {3: 71}, 17: {3: 69}, 18: {0: 69},
    21: {3: 78}, 22: {0: 74}, 25: {3: 71}, 27: {3: 66}, 29: {3: 64},
    38: {3: 59}, 39: {3: 69}, 40: {0: 67},
    42: {3: 71}, 43: {3: 73}, 44: {3: 71}, 47: {3: 71}, 48: {0: 67},
    50: {3: 67}, 51: {3: 74}, 52: {0: 71}, 53: {3: 74}, 54: {0: 74},
    58: {3: 73}, 59: {3: 78}, 60: {3: 69}, 63: {0: 74}, 65: {0: 66},
}
OCTAVES = {55: (0,), 57: (0, 3), 58: (0,), 59: (0,), 60: (0,), 61: (0,)}
# 右手前三个音唱到第三音时，左手把它们压缩成三个八分音符。
ECHOES = {59: (50, 55, 59), 60: (54, 57, 50), 61: (43, 47, 54)}
BREATHS = {30, 32, 34, 36, 40, 54, 64, 71}
VOICES = {
    'Dadd9': (38, 45, 50, 54, 57), 'D/F#': (42, 45, 50, 54, 57),
    'A/C#': (37, 45, 49, 52, 57), 'A7': (33, 40, 49, 52, 55),
    'Gmaj7': (31, 38, 47, 50, 54), 'Bm7': (35, 42, 50, 54, 57),
    'F#m7/A': (33, 40, 49, 54, 57), 'Em9': (40, 47, 50, 55, 59),
    'A7sus4': (33, 40, 45, 50, 55),
}
VOICES['Dadd9/F#'] = VOICES['D/F#']
VOICES['Gmaj9'] = VOICES['Gmaj7']
VOICES['Bm11'] = VOICES['Bm7']
notes, pedals = [], []


def sec(t):
    i, j = divmod(t, T)
    return round((clock[i] + (j * speeds[i] / PPQ if j else 0)) / 1e6, 6)


def add(hand, role, at, pitch, length, velocity):
    notes.append(dict(
        start=sec(at), duration=round(sec(at + length) - sec(at), 6),
        midi=pitch, velocity=velocity, hand=hand, role=role, tick=at, ticks=length,
    ))


def flow(m, chord):
    """按段落渐次填入或抽走弱位。副旋律与回声占用的格子留给对应声部。"""
    voices = VOICES[chord]
    if m in (5, 6, 7, 39, 68):
        pattern = {0: 0, 2: 1, 3: 3}
    elif m == 54:
        voices = (33, 40, 45, 49, 55)
        pattern = dict(enumerate(range(5)))
    elif m in (8, 40, 64):
        pattern = {0: 0, 1: 1, 2: 2, 3: 4, 4: 3}
    elif m in (16, 26, 28, 48, 49, 66, 67):
        pattern = {0: 0, 2: 1, 3: 4, 5: 2}
    elif m in (20, 24):
        pattern = {0: 0, 1: 1, 2: 2, 3: 3, 4: 2, 5: 1}
    elif m in (45, 59, 60, 61):
        pattern = {0: 0, 1: 1, 2: 2}
    elif m == 62:
        pattern = {0: 0, 2: 2, 3: 3}
    elif m == 50:
        pattern = {0: 0, 1: 1, 2: 2, 3: 4, 5: 2}
    else:
        order = (0, 1, 2, 3, 4, 2) if 51 <= m <= 63 else (0, 1, 2, 4, 3, 1)
        pattern = dict(enumerate(order))
    stop = 3 if m in ECHOES or m == 45 else 5 if m in BREATHS or m == 62 else 6
    for j, k in pattern.items():
        end = next((u for u in pattern if u > j), stop)
        yield j, voices[k], end - j
    if m == 62:
        yield 3, voices[4], 2


def write_bar(m, chord, tune, v):
    base = (m - 1) * T
    j = 0
    for p, n in tune:
        if p is not None:
            gain = v + (3, -3, -1, 5, -1, -5)[j] + (3 if p >= 84 else 0)
            length = n * E - (16 if n > 1 else 24)
            at = base + j * E
            add('right', 'lead', at, p, length, gain)
            if j in OCTAVES.get(m, ()):
                add('right', 'octave', at + 8, p - 12, length - 18, gain - 14)
            if j in INNER.get(m, {}):
                add('right', 'inner', at + 8, INNER[m][j], length - 18, gain - 17)
        j += n

    if m in ANSWERS:
        hand, shift = ANSWERS[m]
        for i, (pos, pitch, n) in enumerate(ANSWER):
            level = BARS[m - 1 + pos // 6][2]
            add(hand, 'reply', base + pos * E + 8, pitch + shift,
                n * E - 40, level - (7, 10, 8, 11, 13)[i])
    if m in BASS:
        j = 0
        for pitch, n in melody(BASS[m]):
            if pitch is not None:
                add('left', 'bass', base + j * E, pitch, n * E - 36,
                    v - 9 + (3 if j in (0, 3) else 0))
            j += n
    elif m not in (1, 2, 46, 72):
        for j, pitch, n in flow(m, chord):
            vel = v - 17 + (6, -2, 0, 3, 0, -3)[j]
            add('left', 'flow', base + j * E, pitch, n * E - 40, vel)
    if m in ECHOES:
        for i, p in enumerate(ECHOES[m]):
            add('left', 'echo', base + (3 + i) * E, p, E - 38, v - 9 - i)

    # 留白小节最后一格松开双手与踏板，休止也占时间。
    stop = 5 if m in BREATHS else 6
    for j in (0, 3):
        a = base + j * E + 12
        b = base + min(j + 3, stop) * E - 34
        if m == len(BARS) and j == 3:
            b = END
        pedals.append(dict(start=sec(a), end=sec(b), tick=a, endTick=b))


def sections():
    ends = [m - 1 for m, _ in FORM[1:]] + [len(BARS)]
    return [(a, b, name) for (a, name), b in zip(FORM, ends, strict=True)]


def compose():
    notes.clear()
    pedals.clear()
    for m, (chord, tune, level, _) in enumerate(BARS, 1):
        write_bar(m, chord, tune, level)
    notes.sort(key=lambda n: (n['tick'], n['hand'], n['midi']))
    nodes = []
    for (a, b, name), (_, _, scene, guide, link) in zip(sections(), STORY, strict=True):
        active = {n['role'] for n in notes if (a-1)*T <= n['tick'] < b*T}
        nodes.append(dict(name=name, bar=a, start=sec((a-1)*T), scene=scene, endBar=b,
                          layers=[LAYERS[k] for k in LAYERS if k in active],
                          transition=[b-1, b] if link else [], bridge=link))
    return dict(
        title=TITLE, slug=SLUG, ppq=PPQ, meter='6/8', key='D', duration=sec(END),
        sections=nodes, guide=[x[3] for x in STORY], roles=LAYERS,
        bars=[dict(bar=i + 1, chord=ch, start=sec(i * T), tempo=bpm)
              for i, (ch, _, _, bpm) in enumerate(BARS)],
        notes=notes, pedals=pedals,
    )


def vlq(n):
    out=[n&127]
    while n>127:
        n>>=7
        out.insert(0,(n&127)|128)
    return bytes(out)


def track(hand,c):
    events=[]

    def ev(t,b,priority=0):
        events.append((t,priority,b))

    def meta(t,k,b):
        ev(t,bytes([255,k])+vlq(len(b))+b)

    meta(0,3,(hand.title()+' Piano').encode())
    ev(0,bytes([192+c,0]))

    if c==0:
        meta(0,88,bytes([6,3,36,8]))
        meta(0,89,bytes([2,0]))
        for m in TEMPO:
            meta((m-1)*T,81,speeds[m-1].to_bytes(3,'big'))
        for m,name in FORM:
            meta((m-1)*T,6,name.encode())

    for a in notes:
        if a['hand']!=hand:
            continue
        ev(a['tick'],bytes([144+c,a['midi'],a['velocity']]),3)
        ev(a['tick']+a['ticks'],bytes([128+c,a['midi'],0]),1)

    for a in pedals:
        ev(a['tick'],bytes([176+c,64,100]),2)
        ev(a['endTick'],bytes([176+c,64,0]),1)

    ev(END,b'\xff\x2f\0',5)
    data=bytearray()
    last=0
    for t,_,b in sorted(events,key=lambda x:x[:2]):
        data+=vlq(t-last)+b
        last=t
    return b'MTrk'+struct.pack('>I',len(data))+data


def midi_bytes():
    return (
        struct.pack('>4sIHHH',b'MThd',6,1,2,PPQ)
        +track('left',0)+track('right',1)
    )


def pitch_name(pitch):
    names = ('C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B')
    return names[pitch % 12] + str(pitch // 12 - 1)


def verify_theme(actual, song):
    """以 MIDI 每格最高的右手音反查旋律，逐项检查声部标注是否属实。"""
    top = {}
    outside = []
    for at, length, p, vel, hand in actual:
        if p % 12 not in SCALE.values():
            outside.append((at // T + 1, at % T, pitch_name(p), hand))
        if hand == 'right' and (at // E not in top or p > top[at // E][2]):
            top[at // E] = (at, length, p)
    print('调外音', len(outside), outside, '· 无需解决' if not outside else '')
    assert not outside
    line = sorted(top.values())
    tagged = [(n['tick'], n['ticks'], n['midi']) for n in song['notes'] if n['role'] == 'lead']
    assert tagged == line
    pitches = [p for _, _, p in line]
    jumps = [abs(a-b) for a, b in zip(pitches, pitches[1:])]
    print('主旋律', len(line), '音', pitch_name(min(pitches)), '–', pitch_name(max(pitches)),
          '· 最大跳进', max(jumps), '半音')
    assert pitches[-1] == 62 and max(jumps) <= 7
    by_bar = {m: [p for t, _, p in line if t // T == m - 1] for m in range(1, len(BARS)+1)}
    ref = []
    for i, (_, tune, _, _) in enumerate(WINDOW):
        j = i * T
        for p, n in melody(tune):
            ref.append((j, n * E - (16 if n > 1 else 24), p))
            j += n * E

    def extract(m):
        start = (m-1)*T
        return [(t-start, d, p) for t, d, p in line if start <= t < start+8*T]

    def contour(notes):
        return [p - notes[0][2] for _, _, p in notes]

    exact = extract(CLIMAX)
    chords = [b['chord'] for b in song['bars'][CLIMAX-1:CLIMAX+7]]
    assert len(exact) == 30 and exact == ref
    assert chords == [x[0] for x in WINDOW]
    assert sha256(json.dumps([chords, exact], separators=(',', ':')).encode()).hexdigest() == ORIGINAL_HASH
    matches = [m for m in range(1, len(BARS)-6) if contour(extract(m)) == contour(ref)]
    assert matches == [STATEMENT, CLIMAX]
    assert [p for _, _, p in extract(STATEMENT)] == [p-12 for _, _, p in ref]
    assert [t for t, _, _ in extract(STATEMENT)] != [t for t, _, _ in ref]
    print('PASS 第一版 45–52 → 55–62 · 高音线 30/30，和声 8/8 · 按完整音序计主题', len(matches), '次', matches)

    for (a, b, name), node in zip(sections(), song['sections'], strict=True):
        part = [n for n in song['notes'] if a <= n['tick']//T+1 <= b]
        roles = {n['role'] for n in part}
        assert node['layers'] == [LAYERS[k] for k in LAYERS if k in roles]
        v = [n['velocity'] for n in part]
        bpms = [bar['tempo'] for bar in song['bars'][a-1:b]]
        print(f'{name} {a}–{b} · {len(roles)} 层 {"、".join(node["layers"])} · '
              f'力度 {min(v)}–{max(v)} · 速度 {min(bpms)}–{max(bpms)}')
    assert set(n['role'] for n in song['notes']) == set(LAYERS)
    for a, b in BRIDGES:
        before, after = by_bar[b][-1], by_bar[b+1][0]
        assert abs(after - before) <= 2 and abs(by_bar[a][0] - by_bar[a-1][-1]) <= 2
        print(f'过渡 {a}–{b} → {b+1} · {pitch_name(before)}→{pitch_name(after)}')
    replies = [(n['tick'], n['ticks'], n['midi'], n['hand']) for n in song['notes'] if n['role']=='reply']
    assert replies == [((m-1)*T + pos*E + 8, d*E-40, p+shift, h)
                       for m, (h, shift) in ANSWERS.items() for pos, p, d in ANSWER]
    for m, pitches in ECHOES.items():
        assert all((p - q) % 12 == 0 for p, q in zip(pitches, by_bar[m][:3], strict=True))
    print('副旋律', ' / '.join(f'{m}–{m+1} {"左" if h=="left" else "右"}手' for m, (h, _) in ANSWERS.items()))
    for m in BREATHS:
        t = m*T-E
        assert all(n['tick']+n['ticks'] <= t for n in song['notes'] if (m-1)*T <= n['tick'] < m*T)
        assert all(x['endTick'] <= t for x in song['pedals'] if (m-1)*T <= x['tick'] < m*T)
    levels = {m: max(n['velocity'] for n in song['notes']
                     if n['role']=='lead' and n['tick']//T==m-1) for m in by_bar}
    assert [len(by_bar[m]) for m in range(49, 53)] == [3, 4, 5, 6]
    assert all(levels[m] < levels[m+1] and BARS[m-1][3] < BARS[m][3] for m in range(49, 53))
    assert max(levels, key=levels.get) == 61 and min(range(31,39), key=levels.get) == 36
    print('主线峰值力度/速度', ' '.join(f'{m}={levels[m]}/{BARS[m-1][3]}' for m in
          (1, 19, 36, 49, 50, 51, 52, 53, 54, 55, 61, 72)), '· 末格呼吸', sorted(BREATHS))


def verify(blob,song):
    # 独立反向读取 MIDI，不调用写入端的 VLQ 与时钟转换。
    f=BytesIO(blob)
    head=struct.unpack('>4sIHHH',f.read(14))
    assert head==(b'MThd',6,1,2,480)
    ppq=head[-1]

    meter=key=None
    times=[]
    markers=[]
    actual=[]
    ends=[]
    cc=[[],[]]

    for tr in range(2):
        assert f.read(4)==b'MTrk'
        size=int.from_bytes(f.read(4),'big')
        buf=BytesIO(f.read(size))

        def byte():
            return buf.read(1)[0]

        def delta():
            value=0
            for _ in range(4):
                b=byte()
                value=value*128+(b&127)
                if b<128:
                    return value
            raise ValueError('bad VLQ')

        t=0
        active={}
        while buf.tell()<size:
            t+=delta()
            op=byte()

            if op==255:
                kind=byte()
                payload=buf.read(delta())
                if kind==81:
                    times.append((t,int.from_bytes(payload,'big')))
                if kind==88:
                    meter=tuple(payload)
                if kind==89:
                    key=tuple(payload)
                if kind==6:
                    markers.append((t,payload.decode()))
                if kind==47:
                    assert not active and buf.tell()==size
                    ends.append(t)
                continue

            assert op%16==tr
            p=byte()

            if op>>4==12:
                assert p==0
                continue

            v=byte()
            if op>>4==11:
                assert p==64
                cc[tr].append((t,v))
            elif op>>4==9 and v:
                assert p not in active
                active[p]=(t,v)
            else:
                assert op>>4==8
                t0,vel=active.pop(p)
                actual.append((t0,t-t0,p,vel,['left','right'][tr]))

    assert not f.read()
    assert meter==(6,3,36,8) and key==(2,0)
    assert ends == [len(BARS) * ppq * 3] * 2
    assert times == [((m - 1) * T, round(40_000_000 / bpm)) for m, bpm in TEMPO.items()]

    def seconds(t):
        total=sum(
            (min(t,b)-a)*us
            for (a,us),(b,_) in zip(times,times[1:]+[(ends[0],0)])
            if t>a
        )
        return round(total/(ppq*1000000),6)

    assert seconds(ends[0])==song['duration']
    assert 160 <= song['duration'] <= 200
    assert song['meter']=='6/8'
    assert song['ppq']==ppq and song['key']=='D'
    assert markers==[
        ((x['bar']-1)*ppq*3,x['name']) for x in song['sections']
    ]
    assert [x['bar'] for x in song['sections']] == [m for m, _ in FORM]
    assert [seconds(t) for t,_ in markers]==[
        x['start'] for x in song['sections']
    ]

    assert len(song['bars']) == len(BARS)
    for i,b in enumerate(song['bars']):
        t=i*ppq*3
        assert b['bar']==i+1 and b['start']==seconds(t)
        assert b['tempo']==round(40000000/[u for a,u in times if a<=t][-1])

    wanted=[]
    for p in song['pedals']:
        a,b=p['tick'],p['endTick']
        assert a<b
        assert (p['start'],p['end'])==(seconds(a),seconds(b))
        wanted.extend([(a,100),(b,0)])

    assert cc[0] == cc[1] == wanted and wanted[-1] == (ends[0], 0)

    expected=[]
    for n in song['notes']:
        t,d=n['tick'],n['ticks']
        assert d>0 and n['start']==seconds(t)
        assert n['duration']==round(seconds(t+d)-seconds(t),6)
        assert 21<=n['midi']<=108 and 0<n['velocity']<=127
        expected.append((t,d,n['midi'],n['velocity'],n['hand']))

    assert sorted(expected) == sorted(actual)
    counts = [sum(e[-1] == h for e in actual) for h in ('right', 'left')]
    assert sum(counts) == len(actual)
    assert len({t // T for t, *_ in actual}) == len(BARS) == 72
    verify_theme(actual, song)

    # 按实际按键区间检查手型；踏板延音无需按住琴键。
    widths = []
    for t, _, _, _, hand in actual:
        held = [p for a, d, p, _, h in actual if h == hand and a <= t < a + d]
        widths.append(max(held) - min(held))
        assert len(set(held)) == len(held) <= 2 and widths[-1] <= 12
    print('PASS SMF 1, 2 tracks, PPQ', ppq, '6/8 D major, bars', len(BARS),
          'sections', len(markers), 'duration', song['duration'], 's, notes', len(actual),
          'RH/LH', counts,
          'pedals', len(wanted) // 2, 'max span', max(widths))


def stamp(t):
    minutes, tenths = divmod(round(t * 10), 600)
    return f'{minutes}:{tenths // 10:02}.{tenths % 10}'


def phrase_text(bar):
    return ' '.join(f'{pitch_name(p) if p is not None else "休"}×{n}' for p, n in bar)


def chord_name(ch):
    return ch.replace('#', '♯').replace('sus4-A7', 'sus4→A7')


def metadata(song):
    return (f'D 大调 · 6/8 拍 · {len(song["bars"])} 小节 · {stamp(song["duration"])}'
            f' · {len(song["notes"])} 次起音')


def bar_time(song, bar):
    return stamp(song['bars'][bar - 1]['start'])


GUIDE = [guide for _, _, _, guide, _ in STORY]
INTRO = '一滴雨敲响玻璃。两道水痕汇到窗栓前，试了三次也没能越过去。直到身后的水追上来，窗终于开了。'
ITERATIONS = (
    '第一版的技巧过多，听起来割裂。第二版收掉了跳跃，也失去了起伏，所有者否决了整版。'
    '第三版找回了「开窗」，但各段接得生硬，声部缺少对话，听不出前因后果。'
    '第四版给这滴雨写了一个难关，让第二条旋律帮它越过去。'
)
SOURCE = (
    '所有者喜欢的是第一版 1:44–2:00。为唱完整句，保留到第一版第 52 小节结束，约 2:02.3。'
    '第四版第 55–62 小节保留那八小节的 30 个高音及和声，重新编排了八度、内声、左手和副旋律。'
)
COUNTER = (
    '副旋律是 A–F♯–E–C♯–A。它总在第二大拍进入，以两格、一格、三格、一格、两格的节奏跨过小节线。'
    '第 19–20、23–24 小节藏在右手主旋律下方，第 45–46 小节移给左手。'
    '第 55–56、61–62 小节回到高处。五次回答都唱同一条下行线。'
)
BUILD = (
    '第 49–52 小节，右手主线每小节依次弹 3、4、5、6 个音。第 53 小节让低音停在 A 上，'
    '把速度推到每分钟 56 个附点四分音符。第 54 小节退到 47，末格双手和踏板同时留白。'
    '第 55 小节恢复原段速度 53，直到第 61 小节才响起最强的 F♯6。'
)


def brief(song):
    return (f'全曲为 D 大调、6/8 拍，72 小节，时长 {stamp(song["duration"])}，'
            f'双手共 {len(song["notes"])} 次起音，调外音为 0。完整主题按音序出现两次。'
            '第 9–16 小节先在中音区改变节奏，第 55–62 小节才唱出第一版原来的高音线。')


def story_rows(song):
    rows = [('小节', '起点', '故事节点', '声部与衔接')]
    for n, guide in zip(song['sections'], song['guide'], strict=True):
        a, b = n['bar'], n['endBar']
        last = b-2 if n['transition'] else b
        rows.append((f'{a}–{last}', bar_time(song, a), n['name'], n['scene'] + guide))
        if n['transition']:
            rows.append((f'{b-1}–{b}', bar_time(song, b-1), '过渡', n['bridge']))
    return rows


def mdtable(rows):
    lines = ['| ' + ' | '.join(row) + ' |' for row in rows]
    lines.insert(1, '| ' + ' | '.join(['---'] * len(rows[0])) + ' |')
    return '\n'.join(lines)


def explanation(song):
    out = [
        '# 第六滴雨 · 第四版',
        '[打开故事试听页](sixth-raindrop.html) · [MIDI](sixth-raindrop.mid) · [演奏数据](sixth-raindrop.json)',
        INTRO, brief(song), '## 从第一滴到最后一滴', mdtable(story_rows(song)),
        '## 哪些声部在说话',
        '表内列出一个节点及其过渡中实际出现的声部。它们轮流进入和退出。'
        '速度以每分钟附点四分音符计，力度是双手 MIDI 起音力度。建议在试听页先听「主旋律与副旋律」，再换到「双手合听」。',
    ]
    rows = [('节点', '声部', '力度', '速度')]
    for node in song['sections']:
        a, b = node['bar'], node['endBar']
        v = [n['velocity'] for n in song['notes'] if a <= n['tick']//T+1 <= b]
        bpm = [x['tempo'] for x in song['bars'][a-1:b]]
        rows.append((node['name'], '、'.join(node['layers']), f'{min(v)}–{max(v)}', f'{min(bpm)}–{max(bpm)}'))
    out += [
        mdtable(rows), COUNTER,
        '第 31 小节本该从 A4 跳到 E5，旋律却只到 B4。第 33、35 小节把同一节奏压得更低，'
        '第 36 小节落到 F♯3，最后一格静下来。右手受阻的几小节里，左手用 B2、D3、F♯3、E3 开始自己的低音线。',
        BUILD,
        '第 59–61 小节右手先唱三个音，左手从每小节第四格起把它们缩成三个八分音符回答。'
        '例如第 59 小节的 D5、G5、B5，在左手变成 D3、G3、B3。'
        '第 68 小节把最初的 E5 拉长，原来落在第六格的 D5 终于在下一小节第一格落地。',
        '## 同一条主题的两种唱法', SOURCE,
        '每个 × 后面的数字是八分音符格数。两遍音序相同，重音和停留位置有变化。'
        '第 10 小节是 2＋2＋2，第 56 小节是 3＋1＋2。',
    ]
    rows = [('第一版', '和声', '汇流 · 第 9–16 小节', '开窗 · 第 55–62 小节')]
    for i in range(8):
        rows.append((str(45+i), chord_name(WINDOW[i][0]),
                     phrase_text(BARS[STATEMENT-1+i][1]), phrase_text(BARS[CLIMAX-1+i][1])))
    out += [mdtable(rows), '## 和声地图',
            '每格是一小节。开头和结尾的独奏也标明旋律暗示的和声。斜线后是低音。']
    rows = [('小节', '①', '②', '③', '④')]
    for i in range(0, len(BARS), 4):
        rows.append((f'{i+1}–{i+4}', *(chord_name(c) for c, *_ in BARS[i:i+4])))
    out += [mdtable(rows), '## 四次创作', ITERATIONS, '## 重新生成与验证',
            '用 Python 3.10 或更新版本在项目根目录运行。只用标准库。生成命令覆盖四份作品文件，单用 `--check` 不写入。',
            '```sh\npython3 scripts/creative/sixth-raindrop.py\npython3 scripts/creative/sixth-raindrop.py --check\n```',
            'MIDI 格式 1，480 PPQ，左手第一轨，右手第二轨。JSON 以 role 标出声部，tick、ticks 记录起点与按键时长，'
            'start、duration 按变速换算成秒。两轨 CC64 记录踏板。'
            '生成器反读 MIDI 的最高声部，与第一版 `5b00265` 第 45–52 小节的和弦、音高、相对起拍和键长指纹比对。'
            '另检查两遍主题、六处过渡、副旋律、留白、力度和速度，核对 JSON 与网页内嵌数据。',
            '## 以后接入弦间',
            '作品独立保存在 `docs/creative/`。可先导入 MIDI 用项目采样复听。入库前请制作双谱表 PDF，'
            '对照副旋律换手、八度、呼吸、踏板与分页，先让 `scripts/catalog.ts` 支持器乐曲式，再按实际页码检查跟页。'
            '后续补齐版本和摘要、七个故事节点与六处过渡，重算统计并核对清单。本轮曲库保持原样。']
    return '\n\n'.join(out) + '\n'


CSS = r'''
*{box-sizing:border-box}
:root{
  --ink:#173343;--sea:#18615b;--sun:#ffd598;
  --line:#d7dfd9;--paper:#f7f5ee
}
body{
  margin:0 auto;max-width:1130px;padding:40px 28px 60px;
  background:var(--paper);color:var(--ink);
  font:16px/1.8 system-ui,"Microsoft YaHei",sans-serif;
  font-variant-numeric:tabular-nums
}
h1,h2,h3,p{margin:0 0 .75em}
h1,h2{font-family:"Songti SC",STSong,serif;line-height:1.35}
h1{font-size:clamp(38px,6vw,66px);margin:.2em 0}
h2{font-size:27px;margin-top:1.45em}
h3{font-size:18px;margin:1.1em 0 .4em}
a{color:var(--sea);text-underline-offset:4px}
small,.eyebrow{
  font:600 13px/1.6 ui-monospace,monospace;
  letter-spacing:.09em;color:var(--sea)
}
header{
  position:relative;overflow:hidden;padding:33px 38px;
  border-radius:22px 22px 0 0;
  background:radial-gradient(ellipse at 90% 0,#29626b,transparent 65%),#102637;
  color:white
}
header p{max-width:72%;line-height:1.9;color:#e1efee}
header small,.panel strong{color:var(--sun)}
#home{position:relative;z-index:1;color:#e1efee;display:inline-block;margin:0 18px 10px 0;font-size:14px}
#home[hidden]{display:none}
#home:hover{color:var(--sun)}
.art{
  position:absolute;width:23%;right:3%;top:0;height:100%;
  display:flex;gap:12px;align-items:flex-start;transform:skew(-12deg)
}
.art i{
  flex:1;background:linear-gradient(#9ddfcd00,#9ddfcd);
  border-radius:0 0 40px 40px
}
.art i:nth-child(3n){background:linear-gradient(#ffcb8100,#ffcb81)}
.panel{
  background:#102637;color:#f2f4ef;
  border-radius:0 0 22px 22px;padding:0 32px 24px
}
.line{display:flex;align-items:center;flex-wrap:wrap;gap:12px}
canvas{
  display:block;width:100%;height:auto;cursor:crosshair;
  border-block:1px solid #345062;margin:12px 0
}
button,select{
  font:inherit;border:1px solid #c9d8d3;color:var(--ink);
  background:#fffefb;padding:7px 14px;cursor:pointer;border-radius:9px
}
button:hover,select:hover{border-color:var(--sea);background:#ecf4ed}
button:focus-visible,select:focus-visible,input:focus-visible,a:focus-visible{
  outline:3px solid #d87e45;outline-offset:3px
}
.panel button,.panel select{border:0;font-weight:600}
#play{background:var(--sun);min-width:90px}
#progress{flex:1;min-width:165px;accent-color:#f3b56c}
#time{font:15px ui-monospace,monospace}
#harmony{font:700 22px ui-monospace,monospace;color:var(--sun)}
#beats{display:flex;gap:5px}
#beats i{width:9px;height:9px;border-radius:50%;background:#647987}
#beats i:nth-child(4){margin-left:6px}
#beats i.on{background:var(--sun);box-shadow:0 0 9px #efb968}
.legend{margin-left:auto;font-size:13px;color:#cee0e0}
.flow{display:flex;gap:6px;flex-wrap:wrap}
.section{flex-grow:var(--bars);flex-basis:70px;padding:12px 5px;font-size:17px}
.section span{display:block;font:12px/1.8 monospace}
button.on{background:var(--sea);border-color:var(--sea);color:white}
.tip{
  background:#e4eee8;padding:18px 22px;border-radius:12px;
  margin-top:14px;display:flex;align-items:baseline;gap:18px
}
#name{white-space:nowrap;color:var(--sea);font-size:20px}
.grid{display:grid;grid-template-columns:repeat(2,1fr);gap:15px}
article{
  border-radius:14px;border:1px solid var(--line);
  background:#fffefb;padding:20px 22px
}
article button{font-size:14px;color:var(--sea);padding:4px 10px}
article p{margin:0}
.chords{display:grid;grid-template-columns:repeat(8,1fr);gap:6px}
.chord{font-size:15px;padding:8px 3px;overflow-wrap:anywhere}
.chord span{display:block;font:12px/1.4 monospace;opacity:.78}
footer{
  margin-top:30px;border-top:1px solid var(--line);
  padding-top:18px;color:#46616c
}
table{
  border-collapse:collapse;width:100%;background:#fffefb;font-size:15px
}
td,th{
  padding:12px;border:1px solid var(--line);text-align:left;
  vertical-align:top;overflow-wrap:anywhere
}
th{background:#e4eee8}
code,pre{font-family:ui-monospace,monospace;overflow-wrap:anywhere}
pre{
  background:#102637;color:white;white-space:pre-wrap;
  padding:18px;border-radius:10px
}

.art i:last-child{background:linear-gradient(#ffca7700,#ffca77);box-shadow:0 12px 24px #ffca7722}
.art i:nth-child(3){background:linear-gradient(#9ddfcd00,#9ddfcd)}
.score{overflow-x:auto;background:#fffefb;border:1px solid var(--line);border-radius:14px;padding:12px}
.phrase{display:grid;grid-template-columns:54px repeat(4,minmax(180px,1fr));min-width:795px;gap:5px;align-items:center}
.phrase b{color:var(--sea);text-align:center}
.phrase+.phrase{margin-top:8px}
.phrase:nth-child(3){padding-top:16px;margin-top:16px;border-top:1px solid var(--line)}
.compare{border-top:1px solid #345062;margin-top:15px;padding-top:15px}
.compare button{font-size:15px;background:#d6eee9}
.compare button:last-child{background:var(--sun)}
.compare button:hover{background:white}
#arc{border:1px solid var(--line);border-radius:12px}
#time{white-space:nowrap}
.measure{padding:6px;text-align:left;border:1px solid transparent;background:#f4f7f3}
.measure small{padding-left:4px}
.measure.active{background:#e3f1ed;border-color:#13736d}
.contour{
  display:block;position:relative;background:linear-gradient(to right,#16675c12 1px,transparent 1px);
  background-size:16.666667% 100%;height:116px
}
.contour>span{
  position:absolute;bottom:calc(5px + var(--step)*5px);
  left:calc(var(--start)*100%/6);width:calc(var(--len)*100%/6 - 2px);
  font:600 11px/19px ui-monospace,monospace;text-align:center;
  color:#195b55;border-bottom:5px solid #589d90;border-radius:3px
}
.measure[data-leap="1"] .contour>span:nth-child(3){border-color:#be7621;color:#94550d}
.contour>span.sounding{background:#155e57;color:white!important;border-color:#155e57!important}
.feedback{font-size:14px;margin-top:14px;color:#516562}
#beats i:nth-child(6).on{background:white;box-shadow:0 0 7px #ffce8e}
.chapters{margin-top:16px}
.chapters article:last-child{grid-column:1/-1}
.chapters p+p{margin-top:.55em}
.layers{font-size:14px;color:#18615b}
.bridge{margin-top:14px;border-top:1px solid var(--line);padding-top:14px}
.bridge p{margin-top:6px;color:#48606a}
.bridge button{background:#e4eee8}
@media(max-width:950px){.section{min-width:24%}}
@media(max-width:760px){
  body{padding:14px}
  header,.panel{padding:18px}
  header p{max-width:none}
  .art{opacity:.1}
  .chords{grid-template-columns:repeat(4,1fr)}
  .grid{grid-template-columns:1fr}
  .section{min-width:25%}
  .legend{margin-left:0}
  td,th{padding:6px;font-size:13px}
  .tip{display:block}
}
@media print{
  body{padding:0;background:white}
  header,.panel,pre{background:white;color:black}
  header p,header small{color:black}
  canvas,.art,.panel{display:none}
  h2{break-after:avoid}
  tr,article{break-inside:avoid}
}
'''

JS = r'''
const $=id=>document.getElementById(id);
if(location.protocol==='http:'||location.protocol==='https:')$('home').hidden=false;
const song=JSON.parse($('music').textContent);
const sections=song.sections,bars=song.bars,L=song.duration;
const pos=(a,t)=>Math.max(0,a.findLastIndex(x=>x.start<=t));
function fmt(t){
  const k=Math.round(10*t);
  return Math.floor(k/600)+':'+String(Math.floor(k/10)%60).padStart(2,'0')+'.'+(k%10);
}

const notes=song.notes.map(n=>{
  const t=n.start+n.duration;
  const p=song.pedals.find(x=>x.start<t&&t<x.end);
  return {...n,end:p?p.end:t};
});

let ac,master,bus,anchor=0,offset=0,playing=false;
let idx=0,clock=0,raf=0,mode='both';
const samples=new Map();

function init(){
  ac=new AudioContext({latencyHint:'interactive'});
  master=ac.createGain();
  master.gain.value=.78;

  const limiter=ac.createDynamicsCompressor();
  limiter.threshold.value=-9;
  limiter.ratio.value=6;
  master.connect(limiter);
  limiter.connect(ac.destination);

  const room=ac.createConvolver();
  const wet=ac.createGain();
  const ir=ac.createBuffer(2,Math.floor(ac.sampleRate*1.65),ac.sampleRate);
  let seed=573;

  for(let c=0;c<2;c++){
    const a=ir.getChannelData(c);
    for(let i=0;i<a.length;i++){
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      a[i]=i<ac.sampleRate*.017
        ?0
        :(seed/2147483648-1)*Math.exp(-6*i/a.length);
    }
  }
  room.buffer=ir;
  wet.gain.value=.16;
  master.connect(room);
  room.connect(wet);
  wet.connect(limiter);
}

// 每个音高只合成一次。
// 独立衰减的分音、轻微非谐性和偏调的弦共同产生击弦音色。
function sample(p){
  if(samples.has(p))return samples.get(p);

  const hz=440*2**((p-69)/12),sr=ac.sampleRate;
  const b=ac.createBuffer(1,Math.floor(6*sr),sr);
  const a=b.getChannelData(0);
  const life=Math.min(2.1,1.27*(220/hz)**.28);
  const amps=[1,.48,.24,.14,.098,.068,.051,.03,.018,.012];

  function wave(f,amp,tau){
    if(f>=.47*sr)return;
    const w=2*Math.PI*f/sr;
    const r=Math.exp(-1/(sr*tau));
    const k=2*Math.cos(w)*r,q=r*r;
    let x=0,y=-amp*Math.sin(w)/r;
    const end=Math.min(a.length,Math.floor(sr*tau*8));

    for(let i=0;i<end;i++){
      a[i]+=x;
      const z=k*x-q*y;
      y=x;x=z;
    }
  }

  amps.forEach((gain,j)=>{
    const h=j+1;
    wave(
      hz*h*Math.sqrt(1+.00015*(h*h-1)),
      gain,
      life/(1+.37*j+.06*j*j)
    );
  });

  wave(hz*1.0014,.24,life*.83);
  wave(hz*.9991,.2,life*.9);

  for(let i=0;i<a.length;i++)
    a[i]*=.34*Math.min(1,i/(sr*.003),(a.length-i)/(sr*.17));

  samples.set(p,b);
  return b;
}

function audible(n){
  if(mode==='duet')return n.role==='lead'||n.role==='reply';
  return mode==='both'||mode===n.hand||mode===n.role;
}
function voice(n,now){
  if(!audible(n))return;

  const source=ac.createBufferSource();
  const g=ac.createGain();
  const filter=ac.createBiquadFilter();
  const pan=ac.createStereoPanner();

  source.buffer=sample(n.midi);

  const t=Math.max(now,ac.currentTime,anchor+n.start);
  const cut=Math.max(0,t-anchor-n.start);
  const off=anchor+n.end;

  if(off<t+.004||cut>=source.buffer.duration)return;

  const v=n.velocity/100;
  filter.frequency.value=Math.min(
    15000,700+8200*v*v+30*Math.max(0,n.midi-55)
  );
  filter.Q.value=.2;
  pan.pan=(n.midi-60)/110;

  g.gain.setValueAtTime(0,t);
  g.gain.linearRampToValueAtTime(
    .44*v**1.5,
    Math.min(t+(cut>.02 ? .012 : .003),off)
  );
  g.gain.setTargetAtTime(.00001,off,n.midi<48 ? .125 : .072);

  source.connect(filter);
  filter.connect(g);
  g.connect(pan);
  pan.connect(bus);

  source.start(t,cut);
  source.stop(off+.85);
}

function time(){
  return playing
    ?Math.min(L,Math.max(offset,ac.currentTime-anchor))
    :offset;
}

function plan(){
  const now=ac.currentTime;
  while(idx<notes.length&&anchor+notes[idx].start<now+.24){
    const n=notes[idx++];
    if(n.end>offset)voice(n,now);
  }
}

function halt(){
  offset=time();
  playing=false;
  clearInterval(clock);
  cancelAnimationFrame(raf);

  if(bus){
    const old=bus;
    bus=null;
    old.gain.setTargetAtTime(0,ac.currentTime,.008);
    setTimeout(()=>old.disconnect(),90);
  }
  $('play').textContent=offset>=L?'从头听':'播放';
}

function go(){
  if(offset>=L)offset=0;
  bus=ac.createGain();
  bus.connect(master);
  idx=0;
  anchor=ac.currentTime+.055-offset;
  playing=true;

  $('play').textContent='暂停';
  plan();
  clock=setInterval(plan,25);
  frame();
}

function seek(t){
  const was=playing;
  if(was)halt();
  offset=Math.min(L,Math.max(0,t));
  if(was&&offset<L)go();
  else paint();
}

$('play').onclick=async()=>{
  if(playing){
    halt();paint();return;
  }

  $('play').disabled=true;
  try{
    if(!ac)init();
    await ac.resume();
    go();
  }catch(e){
    halt();
    $('tip').textContent='声音启动失败，请在桌面 Chrome 中允许播放后重试。';
  }finally{
    $('play').disabled=false;
  }
};

$('progress').max=L;
$('progress').oninput=e=>seek(Number(e.target.value));
$('part').onchange=e=>{mode=e.target.value;seek(time())};
$('again').onclick=()=>seek(0);

function frame(){
  if(time()>=L)halt();
  paint();
  if(playing)raf=requestAnimationFrame(frame);
}

document.addEventListener('visibilitychange',()=>{
  if(document.hidden&&playing){
    halt();
    paint();
  }
});

for(const button of document.querySelectorAll('[data-listen]')){
  button.onclick=()=>{
    seek(bars[Number(button.dataset.listen)-1].start);
    if(!playing&&!$('play').disabled)$('play').click();
  };
}

const parts=[...document.querySelectorAll('[data-bar]')];
for(const button of parts)
  button.onclick=()=>seek(bars[Number(button.dataset.bar)-1].start);

const measures=[...document.querySelectorAll('.measure')];
const roll=$('roll');
const ctx=roll.getContext('2d');
const arc=$('arc'),plot=arc.getContext('2d');
const melody=song.notes.filter(n=>n.role==='lead');
const low=Math.min(...notes.map(n=>n.midi)),high=Math.max(...notes.map(n=>n.midi));
const startPitch=Math.min(...melody.map(n=>n.midi));
const onTheme=new Set(measures.map(m=>+m.dataset.bar));

function drawArc(t){
  const w=arc.width,h=arc.height;
  const x=s=>s/L*w,y=p=>h-13-(p-startPitch)*(h-26)/(high-startPitch);
  plot.fillStyle='#fffefb';
  plot.fillRect(0,0,w,h);
  for(const section of sections){
    if(section.transition.length){
      const [a,b]=section.transition;
      plot.fillStyle='#e3f2eb';
      plot.fillRect(x(bars[a-1].start),0,x(bars[b].start-bars[a-1].start),h);
    }
    plot.fillStyle='#dae5df';
    plot.fillRect(x(section.start),0,1,h);
  }
  for(const n of melody){
    const bar=1+Math.floor(n.tick/(song.ppq*3));
    plot.fillStyle=onTheme.has(bar)?'#b3671a':'#18615b';
    const thickness=2+6*(n.velocity/100)**2;
    plot.fillRect(x(n.start),y(n.midi)-thickness/2,Math.max(2,x(n.duration)-1),thickness);
  }
  plot.fillStyle='#b14038';
  plot.fillRect(Math.min(w-2,x(t)),0,2,h);
}
arc.onclick=e=>{
  const r=arc.getBoundingClientRect();
  seek(L*(e.clientX-r.left)/r.width);
};
let last='',part=-1;

function paint(){
  const t=time();
  const b=pos(bars,t);
  const s=pos(sections,t);
  const bar=bars[b];
  const next=bars[b+1]?.start??L;
  const beat=Math.min(5,Math.floor(6*(t-bar.start)/(next-bar.start)+1e-5));

  $('progress').value=t;
  if(!playing)$('play').textContent=t>=L?'从头听':'播放';
  drawArc(t);
  const label=fmt(t)+' / '+fmt(L);
  if($('time').textContent!==label)$('time').textContent=label;

  const transition=sections[s].transition.includes(b+1);
  const chapter=2*s+Number(transition);
  if(chapter!==part){
    part=chapter;
    $('tip').textContent=transition?sections[s].bridge:sections[s].scene+song.guide[s];
    $('name').textContent=sections[s].name+(transition?' · 过渡':'');

    for(const x of document.querySelectorAll('.section'))
      x.classList.toggle('on',Number(x.dataset.bar)===sections[s].bar);
  }

  const mark=b+'-'+beat+'-'+(t===L);
  if(mark!==last){
    last=mark;
    $('bar').textContent='第 '+(b+1)+' / '+bars.length+' 小节';
    measures.forEach(button=>{
      const active=Number(button.dataset.bar)===b+1;
      button.classList.toggle('active',active);
      const tones=[...button.querySelectorAll('[data-step]')];
      const at=active ? tones.findLastIndex(x=>+x.dataset.step<=beat) : -1;
      tones.forEach((x,j)=>x.classList.toggle('sounding',j===at&&t<L));
    });
    $('harmony').textContent=bar.chord.replace('#','♯').replace('sus4-A7','sus4→A7');
    $('speed').textContent='附点四分音符 = '+bar.tempo;

    [...$('beats').children].forEach(
      (x,i)=>x.classList.toggle('on',i===beat&&t<L)
    );

    for(const x of document.querySelectorAll('.chord'))
      x.classList.toggle('on',+x.dataset.bar===b+1);
  }

  $('pedal').textContent=song.pedals.some(x=>x.start<=t&&t<x.end)
    ?'踏板 ↓':'踏板 ↑';

  const w=roll.width,h=roll.height,x0=w*.22,dx=w/8;
  ctx.fillStyle='#102637';
  ctx.fillRect(0,0,w,h);

  const y=p=>h-14-(p-low)*(h-40)/(high-low);
  ctx.font='14px monospace';

  for(let p=36;p<=high;p+=12){
    ctx.fillStyle='#294152';
    ctx.fillRect(0,y(p)+3,w,1);
    ctx.fillStyle='#98acb7';
    ctx.fillText('C'+(p/12-1),6,y(p));
  }

  for(const m of bars){
    const x=x0+(m.start-t)*dx;
    if(x<0||x>w)continue;
    ctx.fillStyle='#294152';
    ctx.fillRect(x,0,1,h);
    ctx.fillStyle='#98acb7';
    ctx.fillText(m.bar+'',x+6,18);
  }

  for(const n of notes){
    if(n.start>t+6.3)break;
    if(n.end<t-1.9)continue;

    const x=x0+(n.start-t)*dx,yy=y(n.midi);
    ctx.fillStyle=n.role==='reply'?'#d8afff':n.hand==='right'?'#ffbe74':'#78daca';

    const muted=!audible(n);
    ctx.globalAlpha=muted ? .08 : .26;
    ctx.fillRect(x,yy,dx*(n.end-n.start),6);

    ctx.globalAlpha=muted ? .14 : n.start<=t&&t<n.end?1:.78;
    ctx.fillRect(x,yy,Math.max(3,dx*n.duration-1),6);
    ctx.globalAlpha=1;
  }

  ctx.fillStyle='#fff3d5';
  ctx.fillRect(x0,0,2,h);
}

roll.onclick=e=>{
  const r=roll.getBoundingClientRect();
  seek(time()+((e.clientX-r.left)/r.width-.22)*8);
};

paint();
'''


def document(title,body):
    return (
        '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">'
        '<meta name="viewport" content="width=device-width,initial-scale=1">'
        '<title>'+escape(title)+'</title><style>'+CSS+'</style></head>'
        '<body>'+body+'</body></html>\n'
    )


def studio(song, raw):
    art = ''.join(f'<i style="height:{x}%"></i>' for x in (36, 54, 32, 66, 84, 41))
    timeline = ''.join(
        f'<button class="section" data-bar="{a}" style="--bars:{b-a+1}">'
        f'<span>{bar_time(song, a)}</span>{name}<span>{a}–{b} 小节</span></button>'
        for a, b, name in sections()
    )
    cards = ''
    for n, guide in zip(song['sections'], song['guide'], strict=True):
        a, b = n['bar'], n['endBar']
        stop = b-2 if n['transition'] else b
        cards += (f'<article><button data-bar="{a}">{bar_time(song,a)} · 第 {a}–{stop} 小节</button>'
                  f'<h3>{n["name"]}</h3><p>{n["scene"]}</p><p>{guide}</p>'
                  f'<p class="layers">{" · ".join(n["layers"])}</p>')
        if n['transition']:
            cards += (f'<div class="bridge"><button data-bar="{b-1}">'
                      f'{bar_time(song,b-1)} · 过渡 {b-1}–{b}</button><p>{n["bridge"]}</p></div>')
        cards += '</article>'
    harmony = ''.join(
        f'<button class="chord" data-bar="{m}"><span>{m:02}</span>{chord_name(ch)}</button>'
        for m, (ch, *_) in enumerate(BARS, 1)
    )
    # 两遍主题并排对照。各自以最低的 D 为零，纵向每格一个半音。
    phrases = ''
    for half in (0, 4):
        for origin, name, low in ((STATEMENT, '汇流', 62), (CLIMAX, '开窗', 74)):
            phrases += f'<div class="phrase"><b>{name}</b>'
            for i in range(half, half + 4):
                m = origin + i
                chord, tune, _, _ = BARS[m - 1]
                j = 0
                glyphs = ''
                for p, length in tune:
                    glyphs += (f'<span style="--step:{p-low};--start:{j};--len:{length}" '
                               f'data-step="{j}">{pitch_name(p)}</span>')
                    j += length
                phrases += (
                    f'<button class="measure" data-bar="{m}" data-leap="{int(i in (0, 6))}" '
                    f'aria-label="第 {m} 小节 {phrase_text(tune)}">'
                    f'<small>{m:02}　{chord_name(chord)}</small>'
                    f'<span class="contour">{glyphs}</span></button>'
                )
            phrases += '</div>'
    beats = '<i></i>' * 6
    reply_buttons = ''.join(
        f'<button data-listen="{m}">{m}–{m+1} · {"左手" if h=="left" else "右手"}</button>'
        for m, (h, _) in ANSWERS.items()
    )

    return document(TITLE + ' · 第四版', f"""
<header>
  <div aria-hidden="true" class="art">{art}</div>
  <a id="home" href="../" hidden>← 返回弦间钢琴</a>
  <small>弦间　/　原创钢琴手记　01　·　第四版</small>
  <h1>{TITLE}</h1>
  <p>{INTRO}</p>
  <small>{metadata(song)}</small>
</header>
<main>
<div class="panel">
  <div class="line">
    <b id="bar"></b><strong id="harmony"></strong><span id="speed"></span>
    <div id="beats">{beats}</div><span id="pedal"></span>
    <span class="legend">
      <span style="color:#78daca">● 左手</span>　
      <span style="color:#ffbe74">● 右手</span>　<span style="color:#d8afff">● 副旋律</span>　浅色尾部为延音
    </span>
  </div>
  <canvas id="roll" width="1160" height="242"
          aria-label="钢琴卷帘，横向为时间，纵向为音高"></canvas>
  <div class="line">
    <button id="play">播放</button><button id="again">回到开头</button>
    <select id="part" aria-label="声部">
      <option value="both">双手合听</option>
      <option value="left">只听左手</option>
      <option value="right">只听右手</option>
      <option value="lead">只听主旋律</option>
      <option value="reply">只听副旋律</option>
      <option value="duet">主旋律与副旋律</option>
      <option value="bass">只听低音旋律</option>
    </select>
    <input type="range" id="progress" min="0" max="{song['duration']}"
           step="0.001" value="0" aria-label="进度">
    <span id="time"></span>
  </div>
  <div class="line compare">
    <strong>直接试听</strong>
    <button data-listen="{STATEMENT}">汇流 · {bar_time(song, STATEMENT)}</button>
    <button data-listen="49">从铺垫听起 · {bar_time(song, 49)}</button>
    <button data-listen="{CLIMAX}">开窗 · {bar_time(song, CLIMAX)}</button>
  </div>
</div>

<h2>沿着这一滴雨听</h2>
<p>点击下方七个故事节点定位。每张卡片还可以跳到通往下一幕的两小节。暂停时定位后按「播放」。</p>
<p class="feedback">曲线越高，音越高。线越粗，触键越强。金色是两遍主题，淡绿色底纹是六处过渡。</p>
<canvas id="arc" width="1160" height="142" aria-label="主旋律的音高、力度和过渡位置"></canvas>
<div class="flow">{timeline}</div>
<div class="tip"><b id="name"></b><div id="tip"></div></div>
<div class="grid chapters">{cards}</div>

<h2>听另一条旋律</h2>
<p>{COUNTER}</p>
<p>先选「只听副旋律」，点击下面任一入口。再换成「主旋律与副旋律」听两条线怎样交错。独听时，没有该声部的小节会安静下来。</p>
<div class="line">{reply_buttons}</div>
<h2>水怎样越过窗沿</h2>
<p>{BUILD}</p>
<p>{SOURCE}</p>
<p class="feedback">两行一组。每小节六格，横条越长，唱得越久。试着比较第 10 和 56 小节的停顿位置。</p>
<div class="score">{phrases}</div>
<h2>和声地图</h2>
<p>每格一小节。斜线后是低音。第 53 小节悬住的 D，在第 54 小节走向 C♯，引出「开窗」的 Dadd9。</p>
<div class="chords">{harmony}</div>
<h2>四次创作</h2>
<p>{ITERATIONS}</p>
<footer>
全曲数据内嵌，断网也能听。网页用 Web Audio 合成钢琴音色，按 MIDI 的 CC64 还原延音。
导入弦间后可用项目钢琴采样复听。
</footer>
</main>
<script type="application/json" id="music">{raw}</script>
<script>{JS}</script>
""")


class Check(HTMLParser):
    def __init__(self):
        super().__init__()
        self.raw=''
        self.stack=[]
        self.ids=set()
        self.refs=[]

    def handle_starttag(self,tag,attrs):
        d=dict(attrs)
        assert tag not in ('link','iframe','object','embed','base')
        assert not set(d).intersection(('src','srcset','poster','action','data'))

        if 'id' in d:
            assert d['id'] not in self.ids
            self.ids.add(d['id'])

        if 'href' in d:
            assert tag=='a'
            assert d['href'] in (
                '../',
                'creative/sixth-raindrop.html',
                'creative/sixth-raindrop.md'
            )
            self.refs.append(d['href'])

        if tag not in ('input','meta','br','hr'):
            self.stack.append((tag,d.get('id')))

    def handle_endtag(self,tag):
        assert self.stack.pop()[0]==tag

    def handle_data(self,s):
        if self.stack and self.stack[-1]==('script','music'):
            self.raw+=s


def check_page(page,music=None):
    a=Check()
    a.feed(page)
    a.close()

    assert not a.stack
    assert not re.search(
        r'(?i)@import|url\s*\(|https?://|\bfetch\s*\(|XMLHttpRequest|WebSocket',
        page
    )

    if music is not None:
        assert json.loads(a.raw)==music and a.refs == ['../']
        assert len(music['sections']) == len(music['guide']) == len(FORM)
        for role, expected in (
            ('section', [a for a, _ in FORM]),
            ('chord', list(range(1, len(BARS) + 1))),
            ('measure', sorted(m + i for m in (STATEMENT, CLIMAX) for i in range(len(WINDOW)))),
        ):
            bar_ids = re.findall(f'class="{role}" data-bar="([0-9]+)"', page)
            assert sorted(map(int, bar_ids)) == expected, role
        assert all(node['scene'] in page and node['bridge'] in page for node in music['sections'])
        assert all(f'data-listen="{m}"' in page for m in ANSWERS)
        assert set(re.findall(r"\$\('([a-z]+)'\)",JS))<=a.ids
    else:
        assert len(a.refs)==4

    print(
        'HTML PASS · external references 0 · local links',len(a.refs),
        '· embedded notes',len(music['notes']) if music else 0
    )


def create():
    song=compose()
    song["guide"]=GUIDE

    raw=json.dumps(song,ensure_ascii=False,separators=(',',':'))
    page=studio(song,raw)

    files={
        '.mid':midi_bytes(),
        '.json':(raw+'\n').encode(),
        '.html':page.encode(),
        '.md':explanation(song).encode()
    }

    verify(files[".mid"],json.loads(files[".json"]))
    check_page(page,song)
    return files


def main():
    if not __debug__:
        raise RuntimeError('请勿使用 -O 关闭自检')

    out=Path(__file__).resolve().parents[2]/'docs'/'creative'
    data=create()

    for ext,buf in data.items():
        path=out/(SLUG+ext)

        if '--check' in sys.argv:
            assert path.read_bytes()==buf,path
        else:
            out.mkdir(parents=True,exist_ok=True)
            path.write_bytes(buf)

        print(path.name,len(buf),'bytes')


if __name__=='__main__':
    main()
