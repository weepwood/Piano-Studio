"""《第六滴雨》· 原创六八拍钢琴小品。Python 3.10+ 标准库。"""
from pathlib import Path
from io import BytesIO
from html import escape
from html.parser import HTMLParser
import re
import json
import struct
import sys

SLUG = 'sixth-raindrop'
TITLE = '第六滴雨'
PPQ, E = 480, 240
T = E * 6
# 以 D4 为 1。每个 (音级, 格数) 占用相应数量的八分音符，None 留白。
# 一直使用 D 大调。同一音型在音阶上移位时，自然保留全音和半音。
SCALE = (0, 2, 4, 5, 7, 9, 11)
TONIC = 62


def degree_pitch(degree):
    octave, i = divmod(degree - 1, len(SCALE))
    return TONIC + 12 * octave + SCALE[i]


def sequence(phrase, steps):
    return tuple(
        tuple((d + steps if d is not None else None, length) for d, length in bar)
        for bar in phrase
    )


HOOK = ((3, 2), (5, 1), (4, 2), (3, 1))
QUESTION = (
    HOOK,
    ((2, 3), (2, 2), (3, 1)),
    ((4, 2), (5, 1), (6, 1), (7, 1), (8, 1)),
    ((7, 2), (6, 1), (5, 2), (4, 1)),
)
ANSWER = (
    HOOK,
    ((3, 3), (2, 2), (1, 1)),
    ((2, 2), (1, 1), (0, 3)),
    ((1, 5), (None, 1)),
)
THEME = QUESTION + ANSWER
MIDDLE = (
    QUESTION[:2] + sequence(QUESTION[:2], 1)
    + sequence(QUESTION[:2], 2) + QUESTION[2:]
)

# 各段由同一个问答句派生。轻变奏只改变左手与触键。
CHORDS = ('D', 'A/C#', 'G', 'A7', 'D', 'Bm', 'A', 'D')
FORM = [
    (1, '引子'), (5, '主题'), (13, '轻变奏'),
    (21, '模进'), (29, '回归'), (37, '尾声'),
]
MELODY = QUESTION + THEME + THEME + MIDDLE + THEME + ANSWER
HARMONY = (
    CHORDS[:4] + CHORDS * 2
    + ('D', 'A/C#', 'G', 'Bm', 'A', 'G', 'G', 'A7')
    + CHORDS + CHORDS[4:]
)
BARS = list(zip(HARMONY, MELODY, strict=True))
END = len(BARS) * T

# 从低到高的四个位置，按相同的弧线上行再返回。避免左手压住第六格。
# 第四格尽量回到和弦根音。D 和弦在此处避开 F♯，让 G4 平稳落向 F♯4。
VOICES = {
    'D':    (38, 42, 45, 50),
    'A/C#': (37, 45, 49, 52),
    'G':    (43, 47, 50, 55),
    'A7':   (45, 49, 52, 55),
    'Bm':   (35, 42, 47, 50),
    'A':    (45, 49, 52, 57),
}
ARCH = (0, 1, 2, 3, 2, 1)
# 删去弱位，保留每组的脉搏。最后一小节留足余响。
POSITIONS = {
    3: (0, 1, 3),
    4: (0, 1, 3, 5),
    5: (0, 1, 2, 3, 5),
    6: (0, 1, 2, 3, 4, 5),
}
DENSITY = (
    [3, 3, 4, 4]
    + [4, 4, 5, 4, 4, 4, 5, 4]
    + [5, 5, 6, 5, 5, 5, 6, 5]
    + [5, 5, 6, 6, 6, 6, 5, 5]
    + [5, 5, 5, 4, 4, 4, 4, 4]
    + [4, 3, 4, 3]
)
# 小节的基准力度，最高点在模进段最后一对移位音型。
LEVEL = (
    [47, 48, 51, 52]
    + [54, 53, 56, 55, 54, 52, 51, 49]
    + [52, 54, 57, 56, 55, 54, 53, 52]
    + [54, 55, 57, 59, 62, 61, 59, 57]
    + [56, 54, 55, 54, 52, 50, 48, 46]
    + [45, 43, 41, 38]
)
# 每分钟 40 个附点四分音符，MIDI 速度以每四分音符的微秒数表示。
TEMPO = {1: 40}
speeds = [1_000_000] * len(BARS)
notes = []
pedals = []


def sec(t):
    return round(t * speeds[0] / (PPQ * 1_000_000), 6)


def add(hand, at, pitch, length, velocity):
    notes.append(dict(
        start=sec(at), duration=round(sec(at + length) - sec(at), 6),
        midi=pitch, velocity=velocity, hand=hand, tick=at, ticks=length,
    ))


def compose():
    notes.clear()
    pedals.clear()
    assert len(LEVEL) == len(BARS) == len(DENSITY) == 40
    for m, (chord, tune) in enumerate(BARS, 1):
        base = (m - 1) * T
        v = LEVEL[m - 1]
        j = 0
        for d, n in tune:
            if d is not None:
                # 抬键留出很小的换指空隙。第六格的主音型落点比经过音稍突出。
                accent = (3, -3, 0, 1, -3, 0)[j]
                if tune == HOOK and j == 5:
                    accent += 2
                length = n * E - 12
                if m == len(BARS):
                    length = T - 36
                add('right', base + j * E, degree_pitch(d), length, v + accent)
            j += n
        assert j == 6, (m, tune)

        top = VOICES[chord]
        slots = POSITIONS[DENSITY[m - 1]]
        for i, j in enumerate(slots):
            until = slots[i + 1] if i + 1 < len(slots) else 6
            velocity = v - 17 + (2, -3, -4, 0, -3, -6)[j]
            voice = min(ARCH[j], len(slots) - 1)
            add('left', base + j * E, top[voice], (until - j) * E - 28, velocity)

        # 每个大拍一次轻踏。第五格结束前清掉经过音，末格单独唱清。
        for k in (0, 3):
            a = base + k * E + 14
            b = base + (k + 2) * E - 18
            if m == len(BARS) and k == 3:
                b = END
            pedals.append(dict(start=sec(a), end=sec(b), tick=a, endTick=b))

    notes.sort(key=lambda n: (n['tick'], n['hand'], n['midi']))
    return dict(
        title=TITLE, slug=SLUG, ppq=PPQ, meter='6/8', key='D',
        duration=sec(END),
        sections=[dict(name=name, bar=m, start=sec((m - 1) * T)) for m, name in FORM],
        bars=[dict(bar=i + 1, chord=ch, start=sec(i * T), tempo=TEMPO[1])
              for i, (ch, _) in enumerate(BARS)],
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


def verify_melody(actual, song, ticks_per_bar):
    """按反读的 MIDI 右手音高、相对起点和时长滑窗查找，不依赖段落标签计数。"""
    right = sorted((at, duration, p) for at, duration, p, _, h in actual if h == 'right')
    assert all(a + n <= b for (a, n, _), (b, _, _) in zip(right, right[1:]))
    outside = [(t // ticks_per_bar + 1, pitch_name(p), hand) for t, _, p, _, hand in actual
               if (p - TONIC) % 12 not in SCALE]

    def window(bar, size=8):
        start = (bar - 1) * ticks_per_bar
        return [(t - start, d, p) for t, d, p in right if start <= t < start + size * ticks_per_bar]

    reference = window(5)
    melody = [p for _, _, p in reference]
    matches = [m for m in range(1, 40 - 8 + 2) if window(m) == reference]
    line = [p for _, _, p in right]
    steps = [abs(b - a) for a, b in zip(melody, melody[1:])]
    jumps = [abs(b - a) for a, b in zip(line, line[1:])]
    print('主题完整出现', len(matches), '次，起始小节', matches, '· 调外音', len(outside), outside)
    print('主题', len(melody), '音，级进', sum(0 < d <= 2 for d in steps), '次，同音', steps.count(0),
          '次，最大跳进', max(steps), '半音')
    print('全曲主旋律最大跳进', max(jumps), '半音，音域', pitch_name(min(line)), '–',
          pitch_name(max(line)), '共', max(line) - min(line), '半音')
    print('段落', ' / '.join(f"{s['name']} {s['bar']}–{end}" for s, end in
                             zip(song['sections'], (4, 12, 20, 28, 36, 40), strict=True)))
    assert not outside and matches == [5, 13, 29]
    assert len(melody) == 27 and max(steps) == 3 and sum(d > 2 for d in steps) == 2
    assert (min(melody), max(melody)) == (61, 74) == (min(line), max(line))
    assert max(jumps) <= 4 and melody[-1] == line[-1] == TONIC
    assert window(1, 4) == window(5, 4) and window(27, 2) == window(7, 2)
    assert window(37, 4)[:-1] == window(9, 4)[:-1]
    for i in range(3):
        shifted = window(21 + 2 * i, 2)
        base = window(5, 2)
        assert [(t, d) for t, d, _ in shifted] == [(t, d) for t, d, _ in base]
        scale = [degree_pitch(k) for k in range(0, 9)]
        assert all(scale.index(q) - scale.index(p) == i
                   for (_, _, p), (_, _, q) in zip(base, shifted, strict=True))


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
    assert ends==[40*ppq*3]*2 and times==[(0, 1_000_000)]

    def seconds(t):
        total=sum(
            (min(t,b)-a)*us
            for (a,us),(b,_) in zip(times,times[1:]+[(ends[0],0)])
            if t>a
        )
        return round(total/(ppq*1000000),6)

    assert seconds(ends[0])==song['duration']
    assert 100 <= song['duration'] <= 140 and song['duration'] == 120
    assert song['meter']=='6/8'
    assert song['ppq']==ppq and song['key']=='D'
    assert markers==[
        ((x['bar']-1)*ppq*3,x['name']) for x in song['sections']
    ]
    assert [x['bar'] for x in song['sections']]==[1,5,13,21,29,37]
    assert [seconds(t) for t,_ in markers]==[
        x['start'] for x in song['sections']
    ]

    assert len(song['bars'])==40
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

    assert cc[0]==cc[1]==wanted and len(wanted) == 160

    expected=[]
    for n in song['notes']:
        t,d=n['tick'],n['ticks']
        assert d>0 and n['start']==seconds(t)
        assert n['duration']==round(seconds(t+d)-seconds(t),6)
        assert 21<=n['midi']<=108 and 0<n['velocity']<=127
        expected.append((t,d,n['midi'],n['velocity'],n['hand']))

    assert sorted(expected)==sorted(actual)
    assert len(actual) == 321
    assert len({t//(ppq*3) for t,*_ in actual}) == 40
    verify_melody(actual, song, ppq * 3)

    widths=[]
    for t,d,p,v,h in actual:
        held=[q for a,l,q,_,side in actual if side==h and a<=t<a+l]
        widths.append(max(held)-min(held))

    assert max(widths) == 0  # 各手单线演奏，踏板只负责音响延续
    left = [p for t, _, p, _, h in sorted(actual) if h == 'left']
    assert max(abs(a-b) for a,b in zip(left, left[1:])) <= 12
    print(
        'PASS SMF 1, 2 tracks, PPQ',ppq,
        '6/8 D major, bars 40, sections',len(markers),
        'duration',song['duration'],'s, notes',len(actual),
        'RH/LH',[sum(x[-1]==h for x in actual) for h in ['right','left']],
        'range',min(x[2] for x in actual),max(x[2] for x in actual),
        'pedals',len(wanted)//2,'max span',max(widths)
    )


FEEDBACK = (
    '这首曲子根据所有者的试听反馈重写。上一版用了太多技巧，主旋律很难记住。'
    '原本舒缓的旋律突然换了走向，前后听起来很割裂。新版让同一段八小节问答完整出现三次，'
    '中段也沿用它的前两小节。'
)
INTRO = (
    '跟着雨点数「一二三，四五六」。第一滴从 F♯ 出发，第三滴抬到 A，'
    '第四滴落到 G，第六滴回到 F♯。把这四个音哼成「长、短，长、短」。'
)
LISTEN = (
    '先选「只听右手」，点「主题」（0:12）后播放。到「轻变奏」（0:36）时暂停，试着哼出开头四个音。'
    '再选「双手合听」，从「模进」（1:00）往后听。进入「回归」（1:24）时，留意第 28、29 小节之间的衔接。'
)
THEME_FACTS = (
    '八小节主题在第 5、13、29 小节开始，三遍的右手音高、节奏和音区相同。'
    '每遍有 27 次起音，相邻两音之间有 22 次级进、2 次同音重复、2 次小三度跳进。'
    '全曲主旋律的音域是 C♯4–D5，最大的跳进是模进中的大三度。双手都只用 D 大调音阶内的音，调外音为 0。'
)
GUIDE = [
    '引子先唱四小节问句。试着跟唱 F♯–A–G–F♯，听最后的 G 怎样引出下一句。',
    '第 5、9 小节用同样的四个音开头。问句停在 A7 上，答句落回 D 大调主音。试着提前唱出最后一个音。',
    '第二遍的右手仍唱原来的 27 个音。左手每小节多弹一次，听听两大拍的律动有没有变。',
    '第 21、23、25 小节依次从 F♯、G、A 唱起。每两小节沿音阶上移一级，节奏不变。第 27–28 小节接回原来的问句结尾。',
    '第三遍完整主题从第 29 小节开始。左手渐渐稀疏，听第 35 小节的 C♯ 怎样走到第 36 小节的 D。',
    '尾声只唱答句。和第 12 小节比一比，最后的 D 多留了一格，踏板把余音送到曲尾。',
]
LESSONS = [
    (5, '第六滴落在哪里',
     '数「一二三、四五六」。第 5、9 小节的右手在一、三、四、六起音。F♯4 向上跳一个小三度到 A4，'
     '再经 G4 一步步走回 F♯4。'
     '先不看屏幕，试着在第六格补唱最后一音。'),
    (8, '同样开头，两种句尾',
     '第 5–8 小节是问句，末尾的 G4 悬在属七和弦 A7 上。'
     '它向下走半音到 F♯4，第 9 小节的答句就从这里开始。第 11–12 小节左手低音从 A 到 D，'
     '右手从 C♯4 上行半音到 D4，属和弦回到主和弦，答句才停稳。'),
    (13, '第二遍，听左手',
     '切到「只听左手」，比较第 5 和第 13 小节。第 5 小节在一、二、四、六弹奏，'
     '第 13 小节在第三格多弹了一个音。第 13–20 小节比第一遍共多八次左手起音，'
     '双手的触键力度也有变化。'),
    (21, '模进时，哪几个音变了',
     '第 21–22 小节取主题的前两小节。第 23–24、25–26 小节各沿 D 大调音阶再上移一级。'
     '开头依次是 F♯–A–G–F♯、G–B–A–G、A–C♯–B–A。向上跳的距离从小三度变成大三度，'
     '节奏和旋律的走向都保留了。第 27–28 小节重用第 7–8 小节，把问句接回主题。'),
    (29, '伴奏渐疏，拍子怎样保持',
     '左手始终弹分解和弦，在第一、第四格起音，托住 6/8 拍的两个大拍。'
     '第 15 小节弹满六格，第 31 小节省掉第五格，第 38 小节只在第一、二、四格起音。'
     '每个大拍换一次踏板，让第六格的旋律听得清。'),
    (37, '用答句说再见',
     '第 37–40 小节重唱第 9–12 小节的答句。第 12 小节的 D4 唱满五格，留一格换气。'
     '第 40 小节的 D4 延续到第六格，松键后由踏板接住余音，直到曲尾。'),
]


def stamp(t):
    return '%d:%02d' % divmod(int(t), 60)


def phrase_text(bar):
    return ' '.join(f'{pitch_name(degree_pitch(d)) if d is not None else "休"}×{n}'
                    for d, n in bar)


def metadata(song):
    return (f'D 大调 · 6/8 拍 · {len(song["bars"])} 小节 · {stamp(song["duration"])}'
            f' · {len(song["notes"])} 次起音')


def explanation(song):
    out = [
        '# 第六滴雨 · 钢琴小品',
        '[打开自包含试听页](sixth-raindrop.html) · [MIDI](sixth-raindrop.mid) · [演奏数据](sixth-raindrop.json)',
        FEEDBACK, INTRO, metadata(song),
        '## 先听一问一答',
        '问句和答句都从 F♯–A–G–F♯ 唱起。问句往上展开，在属七和弦上悬住。'
        '答句从同一处出发，落回低处的主音 D。引子先唱问句，尾声只唱答句。',
        LISTEN,
        '## 八小节主题',
        '每格是一个八分音符，× 后的数字是所占格数。每小节六格，按 3＋3 数。'
        '附点四分音符每分钟 40 拍，每小节 3 秒。演奏时各音稍提前松键，数字表示谱面时值。',
    ]
    rows = ['| 句子 | 第一遍主题的小节号 | 和弦 | 右手音高 × 格数 |', '| --- | --- | --- | --- |']
    for i, bar in enumerate(THEME):
        chord = CHORDS[i].replace('#', '♯')
        rows.append(f'| {"问" if i < 4 else "答"} | {i + 5} | {chord} | {phrase_text(bar)} |')
    out += ['\n'.join(rows), THEME_FACTS, '## 结构与听觉线索']
    rows = ['| 小节 | 段落 | 起点 | 听什么 |', '| --- | --- | --- | --- |']
    bounds = [m for m, _ in FORM] + [len(BARS) + 1]
    for i, (b, name) in enumerate(FORM):
        rows.append(f'| {b}–{bounds[i+1]-1} | {name} | {stamp(song["sections"][i]["start"])} | {GUIDE[i]} |')
    out += ['\n'.join(rows), '## 和声地图',
            '每格为一小节。A/C♯ 是以 C♯ 作低音的 A 大三和弦。A7 中的 G 回到 D 和弦的 F♯。']
    rows = ['| 小节 | ① | ② | ③ | ④ |', '| --- | --- | --- | --- | --- |']
    for i in range(0, len(BARS), 4):
        rows.append(f'| {i+1}–{i+4} | ' + ' | '.join(HARMONY[i:i+4]).replace('#', '♯') + ' |')
    out += ['\n'.join(rows), '## 六处听辨']
    out += [f'**从第 {m} 小节听 · {title}**　{body}' for m, title, body in LESSONS]
    out += [
        '## 重新生成与验证',
        '在项目根目录使用 Python 3.10 或更新版本。只依赖标准库，生成会覆盖四个作品文件。'
        '单独使用 `--check` 只比较，不写入。',
        '```sh\npython3 scripts/creative/sixth-raindrop.py\n'
        'python3 scripts/creative/sixth-raindrop.py --check\n```',
        'MIDI 格式 1，480 PPQ。左手第一轨、通道 1，右手第二轨、通道 2。'
        'JSON 的 start 和 duration 分别为起音秒数和按键秒数，tick 与 ticks 保存精确时值。'
        '踏板由 pedals 和双通道 CC64 单独描述。脚本反读两轨的速度、拍号、调号、段落、'
        '踏板与音符，按音高、相对起点和按键时长滑窗查找主题，核对网页内嵌数据。'
        '试听页用 Web Audio 合成音色，导入弦间后使用项目钢琴采样。',
        '## 以后接入弦间',
        '先在现有导入入口试听 MIDI。入库前制作双谱表 PDF，对照问答句、踏板、换气和分页。'
        '将同 ID 的 MIDI 与 PDF 放入 `public/scores/`，按 `src/library/editions.json` 补手别 '
        '`lr`、版本与摘要，在 `src/library/originals.json` 记录六段。'
        '`scripts/catalog.ts` 现要求两次副歌，需先让它支持器乐曲式。'
        '`src/library/series.ts` 每页 16 小节的规则须按实际 PDF 检查。'
        '之后生成 stats，同步 CSV、事件参照和数量断言，复核 40 小节与 321 次起音。'
        '本轮曲库保持原样。',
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
.measure{padding:6px;text-align:left;border:1px solid transparent;background:#f4f7f3}
.measure small{padding-left:4px}
.measure.active{background:#e3f1ed;border-color:#13736d}
.contour{
  display:block;position:relative;background:linear-gradient(to right,#16675c12 1px,transparent 1px);
  background-size:16.666667% 100%;height:104px
}
.contour>span{
  position:absolute;bottom:calc(5px + var(--step)*9px);
  left:calc(var(--start)*100%/6);width:calc(var(--len)*100%/6 - 2px);
  font:600 11px/19px ui-monospace,monospace;text-align:center;
  color:#195b55;border-bottom:5px solid #589d90;border-radius:3px
}
.measure:first-of-type .contour>span:last-child{border-color:#be7621;color:#94550d}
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
const fmt=t=>Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0');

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

const parts=[...document.querySelectorAll('[data-bar]')];
for(const button of parts)
  button.onclick=()=>seek(bars[Number(button.dataset.bar)-1].start);

const measures=[...document.querySelectorAll('.measure')];
const roll=$('roll');
const ctx=roll.getContext('2d');
let last='',part=-1;

function paint(){
  const t=time();
  const b=pos(bars,t);
  const s=pos(sections,t);
  const bar=bars[b];
  const next=bars[b+1]?.start??L;
  const beat=Math.min(5,Math.floor(6*(t-bar.start)/(next-bar.start)));

  $('progress').value=t;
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
    const origin=[5,13,29].find(m=>b+1>=m&&b+1<m+8);
    measures.forEach((button,i)=>{
      const active=origin!==undefined&&b+1===origin+i;
      button.classList.toggle('active',active);
      const tones=[...button.querySelectorAll('[data-step]')];
      const at=active ? tones.findLastIndex(x=>+x.dataset.step<=beat) : -1;
      tones.forEach((x,j)=>x.classList.toggle('sounding',
        j===at && !(i===7 && beat===5) && t<L));
    });
    $('harmony').textContent=bar.chord.replace('#','♯');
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

  const y=p=>h-14-(p-34)*(h-39)/41;
  ctx.font='14px monospace';

  for(let p=36;p<=72;p+=12){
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
    art = ''.join(f'<i style="height:{x}%"></i>' for x in (44, 61, 37, 52, 72, 52))
    timeline = ''
    for i, s in enumerate(song['sections']):
        a = s['bar']
        b = FORM[i + 1][0] - 1 if i + 1 < len(FORM) else len(BARS)
        timeline += (
            f'<button class="section" data-bar="{a}" style="--bars:{b-a+1}">'
            f'<span>{stamp(s["start"])}</span>{s["name"]}'
            f'<span>{a}–{b} 小节</span></button>'
        )

    cards = ''.join(
        f'<article><button data-bar="{m}">定位第 {m} 小节</button>'
        f'<h3>{h}</h3><p>{body}</p></article>'
        for m, h, body in LESSONS
    )
    harmony = ''.join(
        f'<button class="chord" data-bar="{m}"><span>{m:02}</span>{ch.replace("#","♯")}</button>'
        for m, ch in enumerate(HARMONY, 1)
    )
    # 八小节的可点击旋律图。横向单位是一个八分音符，高度按音级。
    phrases = ''
    for row, name in enumerate(('问句', '答句')):
        phrases += f'<div class="phrase"><b>{name}</b>'
        for i in range(4 * row, 4 * row + 4):
            j = 0
            glyphs = ''
            for d, length in THEME[i]:
                if d is not None:
                    note = pitch_name(degree_pitch(d))
                    glyphs += (f'<span style="--step:{d};--start:{j};--len:{length}" '
                               f'data-step="{j}">{note}</span>')
                j += length
            phrases += (
                f'<button class="measure" data-bar="{i + 5}" aria-label="第 {i + 5} 小节 {phrase_text(THEME[i])}">'
                f'<small>{i + 5:02}　{CHORDS[i].replace("#","♯")}</small>'
                f'<span class="contour">{glyphs}</span></button>'
            )
        phrases += '</div>'
    beats = '<i></i>' * 6

    return document(TITLE + ' · 听见乐理', f"""
<header>
  <div aria-hidden="true" class="art">{art}</div>
  <small>弦间　/　原创钢琴手记　01　·　旋律重写版</small>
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
  <canvas id="roll" width="1160" height="226"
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
</div>

<h2>同一段主题，三次出现</h2>
<p>{FEEDBACK}</p>
<p>{LISTEN}</p>
<p class="feedback">点击段落、小节或钢琴卷帘可定位。暂停时定位后按「播放」，播放中可直接跳转。</p>
<div class="flow">{timeline}</div>
<div class="tip"><b id="name"></b><div id="tip"></div></div>

<h2>八小节，一问一答</h2>
<p>每小节六格，按「三加三」数。色条越高，音越高。越长，唱得越久。
金色标出问句和答句开头的「第六滴」。三次主题播放时，下图都会跟着亮起。
点击图中的小节可跳到第一遍主题的对应位置。</p>
<div class="score">{phrases}</div>
<p class="feedback">{THEME_FACTS}</p>

<h2>六处听辨</h2>
<div class="grid">{cards}</div>
<h2>和声地图</h2>
<p>每格一小节。A/C♯ 表示用 C♯ 作低音的 A 和弦。
听第 8 小节的 A7 怎样把你带进答句，再听第 11–12 小节的 A 到 D 怎样让旋律安定下来。</p>
<div class="chords">{harmony}</div>
<footer>
本页用 Web Audio 合成钢琴音色。每个分音独立衰减，偏调的弦产生轻微拍频。
延音按 MIDI 的 CC64 还原。导入弦间后可用项目采样试听。全曲数据内嵌，断网也能听。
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
        assert len(re.findall('class="section"',page))==6
        assert len(re.findall('class="chord"',page))==40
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
