"""《第六滴雨》· 第三版。Python 3.10+，只用标准库，离线生成。"""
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
STATEMENT, CLIMAX = 5, 41
FORM = [
    (1, '引子'), (STATEMENT, '初唱'), (13, '应答'), (21, '低回'),
    (29, '渐强'), (CLIMAX, '开窗'), (49, '尾声'),
]

# 第一版 5b00265 的 45–52 小节，按 JSON 的右手高音线和每拍内声抄录。
# 音名后的 :n 表示 n 个八分音符。每行还记录基准力度和两个内声音高。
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
# 从原 JSON 单独提取的指纹。仅去掉全曲时间偏移，保留和弦、速度、
# 每次起音的相对 tick、键长、音高、力度、手别和踏板。无须 Git 即可复验。
ORIGINAL_HASH = '6ac07ffd4fdf86ee86b4b11f27d5ddc6bc420cd0d8b42de4bb83875c5db69fc9'


def melody(text, shift=0):
    result = []
    for token in text.split():
        note, _, count = token.partition(':')
        pitch = None if note == '-' else 12 * (int(note[-1]) + 1) + SCALE[note[:-1]] + shift
        result.append((pitch, int(count or 1)))
    assert sum(n for _, n in result) == 6, text
    return tuple(result)


def phrase(lines):
    return [(ch, melody(tune), level, bpm) for ch, tune, level, bpm in lines]


# 和声、旋律、基准力度、每分钟附点四分音符数。两次完整主题共用同一份谱。
BARS = (
    phrase([
        ('Dadd9',     'F#3:2 A3 E4:2 D4',  39, 40),
        ('A/C#',      'C#4:3 A3:2 -',      36, 41),
        ('Gadd9',     'B3:2 D4 A4:2 G4',   44, 44),
        ('A7sus4-A7', 'E4:2 D4 C#4:2 E4',  49, 46),
    ])
    + [(ch, melody(tune, -12), level, bpm)
       for (ch, tune, _, _), level, bpm in zip(
           WINDOW, (57, 51, 60, 52, 54, 57, 64, 56),
           (48, 48, 49, 49, 49, 50, 50, 48), strict=True)]
    + phrase([
        # 13–20 · 把向上的五度拆开，先唱进 D5，再把句顶推到 A5。
        ('Dadd9',    'F#4 A4 D5 E5:2 F#5', 60, 49),
        ('A/C#',     'E5:3 C#5:2 A4',      56, 49),
        ('Bm9',      'B4 C#5 D5 F#5:2 A5', 67, 51),
        ('Aadd9',    'E5:3 C#5 B4 A4',     59, 51),
        ('Gmaj9',    'G4:2 B4 D5:2 A4',    57, 50),
        ('D/F#',     'F#4:2 A4 D5:3',      54, 49),
        ('Em9',      'B4 A4 G4 F#4:2 E4',  51, 47),
        ('F#m7/A',   'C#4:2 E4 F#4:3',     46, 44),
        # 21–28 · 两个短音折向一个跨过第二大拍的长音。左手从拍后应答。
        ('Bm7',      'F#4 D4 B3:4',        43, 44),
        ('Dmaj7/A',  'C#4:2 D4 F#4:2 E4',  46, 44),
        ('G',        'D4 B3 G3:4',         40, 43),
        ('D/F#',     'A3:2 D4 E4:2 F#4',   45, 44),
        ('Em9',      'G4 E4 B3:4',         48, 45),
        ('Bm7/D',    'D4:2 F#4 A4:2 B4',   52, 46),
        ('Gmaj7',    'B4 G4 D4:2 E4 F#4',  55, 47),
        ('A7sus4-A7','G4:2 E4 C#4:2 E4',   56, 48),
        # 29–32 · 沿 D 大调模进。每小节保留“上三度，再上五度”。
        ('Dadd9',    'F#4:2 A4 E5 D5 A4',  59, 49),
        ('Gmaj7',    'G4:2 B4 F#5 E5 D5',  62, 50),
        ('A7',       'A4:2 C#5 G5 F#5 E5', 66, 51),
        ('Bm7',      'B4:2 D5 A5:2 F#5',   71, 52),
        # 33–40 · 先让出半句呼吸，再从熟悉的收尾抬高到属和弦。
        ('Gmaj7',    'D5:3 B4:2 D5',       62, 51),
        ('D/F#',     'A4:2 D5 F#5:2 D5',   64, 51),
        ('Em9',      'G4:2 B4 F#5:2 E5',   69, 52),
        ('A7',       'C#5:3 B4 A4 G4',     63, 51),
        ('Dadd9/F#', 'F#4 A4 D5 E5:2 F#5', 68, 52),
        ('Gmaj7',    'G5:2 F#5 D5:2 B4',   72, 53),
        ('Em9',      'B4 E5 G5 B5:2 A5',   78, 54),
        ('A7sus4-A7','G5:2 D5 C#5 E5:2',   71, 50),
    ])
    + [(ch, melody(tune), level, 53) for ch, tune, level, _ in WINDOW]
    + phrase([
        # 49–56 · A7 上的 G5 下行解决，保留内声一拍，再逐层收去伴奏。
        ('Dadd9',    'F#5:3 E5 D5:2',       70, 51),
        ('A/C#',     'C#5:2 A4 E5:2 C#5',   62, 50),
        ('Bm7',      'D5:3 B4:2 A4',        57, 48),
        ('D/F#',     'F#4:3 E4:2 D4',       52, 47),
        ('Gmaj7',    'D4:2 G4 B4:2 A4',     48, 45),
        ('Dadd9/F#', 'F#4:2 A4 E5:2 D5',    46, 43),
        ('A7',       'C#5:3 A4 E4:2',       40, 39),
        ('D',        'D4:6',                34, 33),
    ])
)
END = len(BARS) * T
TEMPO = {i + 1: bpm for i, (_, _, _, bpm) in enumerate(BARS)
         if not i or bpm != BARS[i - 1][3]}
speeds = [round(40_000_000 / bpm) for _, _, _, bpm in BARS]
clock = list(accumulate((3 * us for us in speeds), initial=0))

# 左手分解和弦，斜线后的音在低声部。高潮沿用第一版的五个实际音位。
VOICES = {
    'Dadd9':     (38, 45, 50, 54, 57),
    'A/C#':      (37, 45, 49, 52, 57),
    'Bm7':       (35, 42, 50, 54, 57),
    'F#m7/A':    (33, 40, 49, 54, 57),
    'Gmaj7':     (31, 38, 47, 50, 54),
    'D/F#':      (42, 45, 50, 54, 57),
    'Em9':       (40, 47, 50, 55, 59),
    'A7':        (33, 40, 49, 52, 55),
    'Gadd9':     (31, 38, 47, 50, 57),
    'Aadd9':     (33, 40, 45, 49, 52),
    'A7sus4-A7': (33, 40, 50, 49, 55),
    'D':         (38, 45, 50, 54, 57),
}
VOICES['Dadd9/F#'] = VOICES['D/F#']
VOICES['Gmaj9'] = VOICES['Gmaj7']
VOICES['Bm9'] = VOICES['Bm7']
# 每拍晚一格的两个和声音程，中间空出第二拍的拍头。
REPLIES = {
    'Bm7':     (35, (42, 50), (45, 54)),
    'Dmaj7/A': (33, (45, 50), (45, 54)),
    'G':       (31, (38, 47), (43, 50)),
    'D/F#':    (42, (45, 50), (50, 57)),
    'Em9':     (40, (47, 55), (50, 54)),
    'Bm7/D':   (38, (42, 47), (45, 54)),
    'Gmaj7':   (31, (38, 47), (47, 54)),
}
# 进入高潮前逐渐出现的右手内声。键为小节号、格数（从 0 开始）。
INNER = {(33, 0): 71, (35, 3): 71, (37, 3): 69, (38, 0): 71,
         (39, 3): 79, (40, 0): 74, (49, 0): 74}
notes, pedals = [], []


def sec(t):
    i, j = divmod(t, T)
    return round((clock[i] + (j * speeds[i] / PPQ if j else 0)) / 1e6, 6)


def add(hand, at, pitch, length, velocity):
    notes.append(dict(
        start=sec(at), duration=round(sec(at + length) - sec(at), 6),
        midi=pitch, velocity=velocity, hand=hand, tick=at, ticks=length,
    ))


def accompaniment(m, chord):
    """依次给出格数、实际音高、占用格数。相同格数为同时弹奏。"""
    if 21 <= m <= 27:
        bass, first, second = REPLIES[chord]
        yield 0, bass, 1
        for j, pair in ((1, first), (4, second)):
            for p in pair:
                yield j, p, 2
        if m == 27:
            yield 3, 38, 1
        return

    if m <= 2:
        pattern = [(0, 0, 2), (2, 1, 1), (3, 2, 2)]
    elif m == 3:
        pattern = [(0, 0, 2), (2, 1, 1), (3, 3, 2), (5, 2, 1)]
    elif m == 4:
        pattern = [(0, 0, 2), (2, 2, 1), (3, 3, 2), (5, 4, 1)]
    elif m in (28, 40):
        pattern = [(0, 0, 1), (1, 1, 1), (2, 2, 1),
                   (3, 3, 1), (4, 4, 1), (5, 1, 1)]
    elif m == 48:
        pattern = [(0, 0, 2), (2, 2, 1), (3, 3, 2), (3, 4, 2)]
    elif m in (12, 16, 20, 36, 50, 51):
        pattern = [(0, 0, 1), (1, 1, 2), (3, 3, 1), (4, 4, 2)]
    elif 52 <= m <= 54:
        pattern = [(0, 0, 2), (2, 1, 1), (3, 4, 2)]
    elif m == 55:
        yield 0, 45, 3
        yield 3, 55, 2
        return
    elif m == 56:
        pattern = [(0, 0, 2), (2, 1, 1), (3, 3, 2)]
    else:
        if 37 <= m <= 47:
            order = (0, 1, 2, 3, 4, 2)
        elif 29 <= m <= 35:
            order = (0, 1, 2, 4, 3, 2)
        else:
            order = (0, 1, 2, 4, 3, 1) if m % 2 or m == 8 else (0, 1, 3, 4, 2, 1)
        pattern = [(i, k, 1) for i, k in enumerate(order)]
    for j, k, n in pattern:
        yield j, VOICES[chord][k], n


def compose():
    notes.clear()
    pedals.clear()
    for m, (chord, tune, v, _) in enumerate(BARS, 1):
        base = (m - 1) * T
        peak = CLIMAX <= m < CLIMAX + len(WINDOW)
        j = 0
        for p, n in tune:
            if p is not None:
                gain = v + (3, -3, -1, 5, -1, -5)[j] + (3 if p >= 84 else 0)
                length = n * E - (16 if n > 1 else 24)
                add('right', base + j * E, p, length, gain)
                inner = INNER.get((m, j))
                if peak and j in (0, 3):
                    inner = WINDOW[m - CLIMAX][3][j // 3]
                if inner is not None:
                    assert 2 <= p - inner <= 12
                    add('right', base + j * E + 8, inner, length - 18, gain - 17)
            j += n

        # 在宽跳前提前松键，余音交给踏板。原段保留原按键时长。
        left = list(accompaniment(m, chord))
        next_bass = next(accompaniment(m + 1, BARS[m][0]))[1] if m < len(BARS) else None
        for j, pitch, n in left:
            gain = v - 17 + (6, -2, 0, 3, 0, -3)[j]
            following = [p for k, p, _ in left if k == j + n]
            if j + n == 6 and next_bass is not None:
                following.append(next_bass)
            reach = max((abs(p - pitch) for p in following), default=0)
            release = 30 if peak or reach <= 12 else min(120, 60 + 6 * (reach - 12))
            add('left', base + j * E, pitch, n * E - release, gain)

        # 密集处每大拍清踏板。低回段长音上留出空隙，曲尾一踏到底。
        step = 6 if m in (1, 2, 3, 21, 23, 25, 51, 52, 53, 56) else 3
        for k in range(0, 6, step):
            a = base + k * E + 12
            b = base + (k + step) * E - (0 if m == len(BARS) else 34)
            pedals.append(dict(start=sec(a), end=sec(b), tick=a, endTick=b))

    notes.sort(key=lambda n: (n['tick'], n['hand'], n['midi']))
    return dict(
        title=TITLE, slug=SLUG, ppq=PPQ, meter='6/8', key='D', duration=sec(END),
        sections=[dict(name=name, bar=m, start=sec((m - 1) * T)) for m, name in FORM],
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
    """从反读的 MIDI 提取每格最高音，微错开的内声也归入同一格。"""
    tops = {}
    outside = []
    for at, length, p, _, hand in actual:
        if p % 12 not in SCALE.values():
            outside.append((at // T + 1, at % T, pitch_name(p), hand))
        if hand == 'right':
            key = at // E
            if key not in tops or p > tops[key][2]:
                tops[key] = (at, length, p)
    line = sorted(tops.values())
    pitches = [p for _, _, p in line]
    jumps = [abs(a - b) for a, b in zip(pitches, pitches[1:])]
    print('调外音', len(outside), '（小节、小节内 tick、音名、手别）', outside)
    assert not outside

    # 原版八小节的高音线，要求相对起拍、键长、音高全部匹配。
    reference = []
    for i, (_, tune, _, _) in enumerate(WINDOW):
        pos = i * T
        for pitch, n in melody(tune):
            reference.append((pos, n * E - (16 if n > 1 else 24), pitch))
            pos += n * E
    size = len(WINDOW) * T
    def excerpt(m):
        base = (m - 1) * T
        return [(at - base, length, p) for at, length, p in line if base <= at < base + size]

    assert len(reference) == 30 and excerpt(CLIMAX) == reference
    matches = []
    for m in range(1, len(BARS) - len(WINDOW) + 2):
        sub = excerpt(m)
        if sub:
            shift = sub[0][2] - reference[0][2]
            if shift % 12 == 0 and sub == [(t, d, p + shift) for t, d, p in reference]:
                matches.append((m, shift))
    assert matches == [(STATEMENT, -12), (CLIMAX, 0)], matches
    assert len(pitches) == sum(p is not None for _, tune, _, _ in BARS for p, _ in tune)
    assert max(jumps) == 7 and (min(pitches), max(pitches)) == (54, 90)
    assert pitches[-1] == 62
    print('主题完整出现', len(matches), '次（起始小节、移调半音）', matches,
          '· 高音线', len(line), '音', pitch_name(min(pitches)), '–', pitch_name(max(pitches)),
          '· 最大跳进', max(jumps), '半音')

    # 跳进留在乐句内。单独检查每次换段前后的实际旋律音，避免内声干扰。
    joins = []
    for m, _ in FORM[1:]:
        boundary = (m - 1) * T
        prev = next(p for t, _, p in reversed(line) if t < boundary)
        curr = next(p for t, _, p in line if t >= boundary)
        assert abs(curr - prev) <= 2, (m, prev, curr)
        joins.append(f'{m} {pitch_name(prev)}→{pitch_name(curr)}')
    print('段首衔接 ·', ' / '.join(joins))

    # 另与第一版的固化指纹比对，防止主旋律和参照一起改动而漏报。
    base = (CLIMAX - 1) * T
    events = sorted((at - base, n, p, v, h) for at, n, p, v, h in actual
                    if base <= at < base + size)
    pedal_times = [(a['tick'] - base, a['endTick'] - base) for a in song['pedals']
                   if base <= a['tick'] < base + size]
    bars = [(b['chord'], b['tempo']) for b in song['bars'][CLIMAX - 1:CLIMAX - 1 + len(WINDOW)]]
    raw = json.dumps([bars, events, pedal_times], separators=(',', ':')).encode()
    assert sha256(raw).hexdigest() == ORIGINAL_HASH, '第一版开窗段的演奏数据发生变化'
    print('PASS 5b00265 第 45–52 → 第 41–48 小节 · 旋律 30/30 ·',
          len(events), '次起音、', len(pedal_times), '次踏板、和弦和速度逐项一致')
    for a, b, name in sections():
        part = [e for e in actual if (a - 1) * T <= e[0] < b * T]
        gains = [x[3] for x in part]
        high = [p for t, _, p in line if (a - 1) * T <= t < b * T]
        print(f'{name} {a}–{b} · 双手力度 {min(gains)}–{max(gains)} · '
              f'旋律 {pitch_name(min(high))}–{pitch_name(max(high))} · 起音 {len(part)}')


def sections():
    ends = [m - 1 for m, _ in FORM[1:]] + [len(BARS)]
    return [(a, b, name) for (a, name), b in zip(FORM, ends, strict=True)]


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
    assert 120 <= song['duration'] <= 160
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
    assert counts == [236, 290] and len(actual) == 526
    assert len({t // T for t, *_ in actual}) == len(BARS) == 56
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


FEEDBACK = (
    '第一版把太多技巧挤在一起，所有者听到的是段落割裂、转折突兀。第二版把起伏也收掉了，'
    '所有者觉得单调，明确否决了整版。第三版从第一版里重新找起点，选的就是所有者喜欢的 1:44–2:00。'
)
ORIGIN = (
    '这段音乐从第一版第 45 小节开始。2:00 正好走到第 52 小节的门口，'
    '为唱完最后一句，保留到第 52 小节结束（约 2:02.3）。'
    '这八小节在第三版第 41–48 小节原样响起，段名仍叫「开窗」。'
)
INTRO = (
    '低处的 F♯ 先走到 A，再跳上 E。它在第六格落回 D。'
    '记住这一下跳跃，等到窗打开时，同一句话会在高处响起。'
)
LISTEN = (
    '先从头听到尾。第二遍把第 5 小节的「初唱」和第 41 小节的「开窗」连着比较。'
    '再从第 37 小节往后听，留意那次跳上高音的感觉是怎样一点点积累起来的。'
)
BRIDGES = (
    '这次把大跳放在乐句里面。六处换段，右手都以同音、半音或全音接到下一句。'
    '例如第 40 小节末的 E5 只上行一步到 F♯5，随后才从 A5 跳上 E6。'
)
GUIDE = [
    '只露出主题的前几个音。F♯3 到 A3，再跳到 E4。第六格落到 D4，第二小节末留了一口气。',
    '第一次完整听见八小节。右手比「开窗」低一个八度，左手铺开连续的八分音符。听第 11 小节第一次冲上 F♯5。',
    '开头仍从 F♯4 到 A4，这次经过 D5 再到 E5。第 15 小节唱到 A5，随后逐步收低，第 20 小节停在 F♯4。',
    '留意左手落在拍子后面的双音。第 21、23、25 小节的右手都是两个短音落到一个长音，给低处留出空间。',
    '第 29–32 小节的起音依次是 F♯、G、A、B。每次都先上行三度，再上行五度。第 37 小节起，内声和低音一起把旋律托高。',
    '这是第一版保留的八小节。听第 41 小节的 A5 跳向 E6，再听第 47 小节 B5 跳向全曲最高的 F♯6。',
    '第 48 小节末的 G5 向下走半音到 F♯5。第 54 小节又唱出开头四个音，最后在 D4 上停住。',
]
LESSONS = [
    (1, '为什么叫第六滴雨',
     '每小节数「一二三，四五六」。开头的四个音占两格、一格、两格、一格。'
     '从 A3 跳到 E4 后，D4 在第六格才落下。引子把这一个小节放在比高潮低两个八度的位置。'),
    (5, '先把八小节唱完整',
     '初唱的第一句从 F♯4、A4 跳上 E5，在第 6 小节的 C♯5 上停满一个大拍。'
     '第 7 小节再从 F♯4、A4 起步，这次只跳到 D5。同样的开头，第二次把句顶放低了一步。'),
    (13, '多走一步再起跳',
     '第 13 小节把原来 A4 到 E5 的五度大跳拆开，中间经过 D5。'
     '第 15 小节一路唱到 A5，形成第一次小高潮。随后的低音从 A、G、F♯ 走到 E，旋律也跟着往回收。'),
    (20, '同一个音带进暗处',
     '第 20 小节末和第 21 小节初都是 F♯4，和声从 F♯m7/A 转到 Bm7。'
     '第 21–26 小节的左手在第一格弹低音，第二、第五格用双音应答。右手的长音跨过第四格，'
     '原来的两大拍还在，重心却移到了拍后。'),
    (29, '把三颗雨点推高',
     '第 29–32 小节把主题前三音依次移高，起音从 F♯4 走到 B4。'
     '第 31 小节的 C♯5 到 G5 是属七和弦里的减五度，G5 随即下行到 F♯5。'
     '第 33 小节先用长音放松，再借第 35–36 小节熟悉的主题句尾重新出发。'),
    (37, '从第 37 小节听进高潮',
     '第 37 小节重用第 13 小节的旋律，左手把低音换成 F♯。第 39 小节右手升至 B5。'
     '第 40 小节稍放慢，挂留的 D5 落到 C♯5，随后 E5 迈到 F♯5，属和弦 A7 引出 Dadd9。'),
    (41, '同一段旋律，窗开了',
     '第 41–48 小节沿用第一版「开窗」的音高、节奏、速度、力度、内声、左手和踏板。'
     '前七小节左手每格弹一个音。第 47 小节的 F♯6 是 Em9 的九音，也是全曲力度最强的一音。'
     '第 48 小节左手收成双音，让高音线从 C♯6 走回 G5。'),
    (48, '让最后一口气落下来',
     '第 48 小节的 A7 留下 G5，第 49 小节用 Dadd9 的 F♯5 接住。'
     '第 54–55 小节在中音区重唱主题开头两小节，低音与和声已有变化。'
     '最后 E4 下行到 D4，速度放到每分钟 33 个附点四分音符。'),
]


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


def explanation(song):
    out = [
        '# 第六滴雨 · 第三版「开窗」',
        '[打开自包含试听页](sixth-raindrop.html) · [MIDI](sixth-raindrop.mid) · [演奏数据](sixth-raindrop.json)',
        metadata(song), INTRO, '## 为什么重新写', FEEDBACK, ORIGIN, BRIDGES, LISTEN,
        '## 听同一段旋律如何起伏',
        '6/8 拍的每小节有两个大拍，每大拍三格。表中的速度以每分钟附点四分音符计，'
        '力度取双手 MIDI 起音力度的最小值和最大值。时间按实际变速换算。',
    ]
    rows = ['| 小节 | 段落 | 起点 | 速度 | 力度 | 听什么 |', '| --- | --- | --- | --- | --- | --- |']
    for (a, b, name), guide in zip(sections(), GUIDE, strict=True):
        bpms = [bar['tempo'] for bar in song['bars'][a-1:b]]
        gains = [n['velocity'] for n in song['notes'] if (a-1)*T <= n['tick'] < b*T]
        rows.append(f'| {a}–{b} | {name} | {bar_time(song, a)} | {min(bpms)}–{max(bpms)} | '
                    f'{min(gains)}–{max(gains)} | {guide} |')
    out += ['\n'.join(rows), '## 从第一版保留的八小节',
            '第一版的主旋律高音线有 30 个音。第 5–12 小节把它降低一个八度，保留相对起拍和谱面时值。'
            '第 41–48 小节保留原音区，另有 16 个右手内声和 46 个左手音。'
            '下表每个 × 后是八分音符格数，格数合计为六。内声与踏板另记在 MIDI 和 JSON 中。']
    rows = ['| 第一版 | 初唱 | 开窗 | 和弦 | 开窗的右手高音线 × 格数 |', '| --- | --- | --- | --- | --- |']
    for i in range(len(WINDOW)):
        ch, tune, _, _ = BARS[CLIMAX - 1 + i]
        rows.append(f'| {45+i} | {STATEMENT+i} | {CLIMAX+i} | {chord_name(ch)} | {phrase_text(tune)} |')
    out += ['\n'.join(rows),
            '两遍完整主题之外，第 1 小节预示开头，第 29–32 小节抽出三个音模进，'
            '第 35–36 小节借用句尾，第 54–55 小节留下回声。全曲主旋律从 F♯3 到 F♯6，'
            '最大跳进为纯五度。两手的音均在 D 大调音阶内。',
            '## 八处听辨']
    out += [f'**{bar_time(song, m)} · 第 {m} 小节 · {title}**　{body}' for m, title, body in LESSONS]
    out += ['## 和声地图',
            '每格一小节。斜线标明低音，如 A/C♯ 以 C♯ 为低音。Dadd9 的 E 和 Em9 的 F♯ '
            '都来自 D 大调音阶，它们分别出现在开窗段开始和句顶。']
    rows = ['| 小节 | ① | ② | ③ | ④ |', '| --- | --- | --- | --- | --- |']
    for i in range(0, len(BARS), 4):
        rows.append(f'| {i+1}–{i+4} | ' + ' | '.join(chord_name(c) for c, *_ in BARS[i:i+4]) + ' |')
    out += ['\n'.join(rows),
        '## 重新生成与验证',
        '在项目根目录用 Python 3.10 或更新版本运行。生成会覆盖四个作品文件。单独使用 `--check` 不写入。',
        '```sh\npython3 scripts/creative/sixth-raindrop.py\n'
        'python3 scripts/creative/sixth-raindrop.py --check\n```',
        'MIDI 格式 1，480 PPQ，左手第一轨、右手第二轨。JSON 中 tick 和 ticks 是起点及按键时长，'
        'start 和 duration 是按速度变化换算的秒数。踏板单独记录为 pedals 和双通道 CC64。',
        '脚本从 MIDI 反读两轨，逐格提取右手最高音，按相对起点、按键时长及音高扫描完整主题，允许整体移八度。'
        '另以第一版提交 `5b00265` 的 JSON 为参照，去掉全曲起点偏移后，核对八小节和弦、速度、'
        '92 次起音的相对时刻、手别、音高、时长、力度和 16 次踏板的指纹。'
        '最后核对 MIDI、JSON 与页面内嵌数据。试听页以 Web Audio 合成钢琴音色。',
        '## 以后接入弦间',
        '作品仍独立保存在 `docs/creative/`。可先导入 MIDI 用项目采样复听。入库前制作双谱表 PDF，'
        '对照内声、分解和弦、踏板和分页。将同 ID 的 MIDI 与 PDF 放入 `public/scores/`，'
        '在 `src/library/editions.json` 补手别 `lr`、版本与摘要，在 `src/library/originals.json` 记录七段。'
        '先让 `scripts/catalog.ts` 支持器乐曲式，再按 PDF 检查 `src/library/series.ts` 的每页 16 小节假设。'
        '之后生成 stats，同步 CSV、事件参照和数量断言，复核 56 小节与 526 次起音。本轮曲库保持原样。',
    ]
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

function voice(n,now){
  if(mode!=='both'&&mode!==n.hand)return;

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
const melody=song.notes.filter(n=>n.hand==='right'&&n.tick%(song.ppq/2)===0);
const low=Math.min(...notes.map(n=>n.midi)),high=Math.max(...notes.map(n=>n.midi));
const startPitch=Math.min(...melody.map(n=>n.midi));
const onTheme=new Set(measures.map(m=>+m.dataset.bar));

function drawArc(t){
  const w=arc.width,h=arc.height;
  const x=s=>s/L*w,y=p=>h-13-(p-startPitch)*(h-26)/(high-startPitch);
  plot.fillStyle='#fffefb';
  plot.fillRect(0,0,w,h);
  for(const section of sections){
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

  if(s!==part){
    part=s;
    $('tip').textContent=song.guide[s];
    $('name').textContent=sections[s].name;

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
    ctx.fillStyle=n.hand==='right'?'#ffbe74':'#78daca';

    const muted=mode!=='both'&&mode!==n.hand;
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
    cards = ''.join(
        f'<article><button data-bar="{m}">{bar_time(song, m)} · 第 {m} 小节</button>'
        f'<h3>{title}</h3><p>{body}</p></article>'
        for m, title, body in LESSONS
    )
    harmony = ''.join(
        f'<button class="chord" data-bar="{m}"><span>{m:02}</span>{chord_name(ch)}</button>'
        for m, (ch, *_) in enumerate(BARS, 1)
    )
    # 两遍主题并排对照。各自以最低的 D 为零，纵向每格一个半音。
    phrases = ''
    for half in (0, 4):
        for origin, name, low in ((STATEMENT, '初唱', 62), (CLIMAX, '开窗', 74)):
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

    return document(TITLE + ' · 第三版「开窗」', f"""
<header>
  <div aria-hidden="true" class="art">{art}</div>
  <small>弦间　/　原创钢琴手记　01　·　第三版「开窗」</small>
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
      <span style="color:#ffbe74">● 右手</span>　浅色尾部为延音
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
    </select>
    <input type="range" id="progress" min="0" max="{song['duration']}"
           step="0.001" value="0" aria-label="进度">
    <span id="time"></span>
  </div>
  <div class="line compare">
    <strong>直接试听</strong>
    <button data-listen="{STATEMENT}">初唱 · {bar_time(song, STATEMENT)}</button>
    <button data-listen="37">从铺垫听起 · {bar_time(song, 37)}</button>
    <button data-listen="{CLIMAX}">开窗 · {bar_time(song, CLIMAX)}</button>
  </div>
</div>

<h2>从低处到窗外</h2>
<p>{LISTEN}</p>
<p class="feedback">下图是全曲的主旋律。越高，音越高。线越粗，触键越强。金色标出两遍完整主题。
点击曲线、段落、小节或卷帘可定位，暂停时定位后按「播放」。</p>
<canvas id="arc" width="1160" height="142" aria-label="主旋律的音高、力度和播放位置"></canvas>
<div class="flow">{timeline}</div>
<div class="tip"><b id="name"></b><div id="tip"></div></div>

<h2>第一版留下的八小节</h2>
<p>{FEEDBACK}</p>
<p>{ORIGIN}</p>
<p>{BRIDGES}</p>
<p class="feedback">两行一组，分别以 D4 和 D5 为底。每小节六格，色条越长，音越长。
金色标出两次向上跳纯五度的落点。可点击任一小节对照试听。</p>
<div class="score">{phrases}</div>

<h2>八处听辨</h2>
<div class="grid">{cards}</div>
<h2>和声地图</h2>
<p>每格一小节。斜线后是低音。第 40 小节的 A7sus4 先悬着 D，再落到 A7 的 C♯，把下一小节的 Dadd9 引出来。</p>
<div class="chords">{harmony}</div>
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
        assert json.loads(a.raw)==music and not a.refs
        assert len(music['sections']) == len(music['guide']) == len(FORM)
        for role, expected in (
            ('section', [a for a, _ in FORM]),
            ('chord', list(range(1, len(BARS) + 1))),
            ('measure', sorted(m + i for m in (STATEMENT, CLIMAX) for i in range(len(WINDOW)))),
        ):
            bar_ids = re.findall(f'class="{role}" data-bar="([0-9]+)"', page)
            assert sorted(map(int, bar_ids)) == expected, role
        assert all(title in page and body in page for _, title, body in LESSONS)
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
