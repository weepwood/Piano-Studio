"""《第六滴雨》· 原创六八拍钢琴小品。Python 3.10+ 标准库。"""
from pathlib import Path
from itertools import accumulate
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
END = 64 * T

# 一格为八分音符。f、c 分别为 F# 和 C#。
# 大写高一组，^ 再高一组，x=Bb4，h=A#4，u=G#4。
# r 表示休止。数字表示占用多少格。
PITCH = dict(d=62,e=64,f=66,g=67,a=69,b=71,c=61,x=70,u=68,h=70)

# 每行四小节，冒号前为和声，后为旋律。
SCORE = """
Dadd9:r3a2e A/C#:r2ea2e Gmaj7:r2gb2f A7sus-A7:d2ec2a
Dadd9:f2aE2D A/C#:C3ae2 Bm7:f2aD2C F#m7/A:a3f2e
Gmaj7:d2gb2a D/F#:f2ad2f Em7:g2be2g A7:a3gfe
Dadd9:f2aEFD A/C#:C2ab2C Gmaj7:D2bF2E D/F#:D3a2f
G:g2bD2b Gm6:g2xD2x D/A:f2aD2a A7:g2ea3
Bm9:d2fC2b F#m/A:a3f2e Gmaj7:d2gb2a D/F#:f3d2a
Em9:g2bF2E Bm/D:D2ba2f C#m7b5:e2gb2g F#7:h3C2h
Bm:b2DF2E Bm/A:D3C2b Gmaj7:a2bD2F D/F#:E2DF3
Em7:G2FE2D E7/G#:E2Db2u A7sus:a2bD3 A7:C3a2e
D/F#:f2a2D2 Gmaj7:g2b2F2 A7:a2C2G2 Bm7:b2D2A2
Gmaj7:GFEDba E7/G#:buEbDE A7sus:aDEGFE A7:C2EG2E
Dadd9:F2A^E2^D A/C#:^C3AE2 Bm7:F2A^D2^C F#m7/A:A3F2E
Gmaj7:D2GB2A D/F#:F2AD2F Em9:G2B^F2^E A7:^C3BAG
Gmaj7:F2ED2b Gm6:G2ED2x D/A:F2ED2a A7:g2ec2e
Dadd9:f2aE2D A/C#:C3a2e Gmaj7:b2aF2D Gm6:x2gE2D
D/F#:a3f2e Em7:g2be3 A7sus-A7:D3C3 D:D6
"""

# 左手各和弦的低音、支点及上方音候选。
VOICES = {
    'Dadd9':[38,45,50,54,57],
    'A/C#':[37,45,49,52,57],
    'Gmaj7':[31,38,47,50,54],
    'A7sus-A7':[33,40,50,49,55],
    'Bm7':[35,42,50,54,57],
    'F#m7/A':[33,40,49,54,57],
    'D/F#':[42,45,50,54,57],
    'Em7':[40,47,50,55,59],
    'A7':[33,40,49,52,55],
    'G':[31,38,43,47,50],
    'Gm6':[31,38,46,50,52],
    'D/A':[33,45,50,54,57],
    'Bm9':[35,42,50,54,57],
    'F#m/A':[33,40,49,54,57],
    'Em9':[40,47,50,55,59],
    'Bm/D':[38,42,47,50,54],
    'C#m7b5':[37,43,47,52,55],
    'F#7':[30,37,46,49,52],
    'Bm':[35,42,47,50,54],
    'Bm/A':[33,42,47,50,54],
    'E7/G#':[32,40,47,50,52],
    'A7sus':[33,40,50,52,55],
    'D':[38,45,50,54,57],
}

FORM = [
    (1,'窗沿'),(5,'雨点'),(21,'倒影'),
    (37,'逆流'),(45,'开窗'),(57,'余光')
]

# 速度单位为每分钟附点四分音符数。
TEMPO = {
    1:44,5:50,13:52,20:46,21:49,29:52,
    37:56,41:58,44:49,45:53,53:50,56:43,
    57:46,61:42,63:36,64:32
}

LEVEL = [
    42,44,49,52,58,55,61,52,54,56,60,56,63,59,66,57,
    58,53,51,47,54,48,52,55,60,55,57,62,65,62,67,70,
    71,68,63,56,62,66,70,74,73,76,81,72,82,76,85,78,
    80,82,88,80,72,68,61,53,50,46,49,44,42,39,36,34
]

BARS = [t.split(':') for t in SCORE.split()]
speeds = []
for i in range(1,65):
    if i in TEMPO:
        us = round(40000000 / TEMPO[i])
    speeds.append(us)

clock = list(accumulate((3*u for u in speeds), initial=0))
notes = []
pedals = []


def sec(t):
    i,j = divmod(t,T)
    return round((clock[i]+(j*speeds[i]/PPQ if j else 0))/1e6,6)


def add(hand,at,p,length,v):
    notes.append(dict(
        start=sec(at),
        duration=round(sec(at+length)-sec(at),6),
        midi=p,velocity=v,hand=hand,tick=at,ticks=length
    ))


def compose():
    notes.clear()
    pedals.clear()
    assert len(LEVEL)==len(BARS)==64

    for m,(ch,tune) in enumerate(BARS,1):
        base=(m-1)*T
        v=LEVEL[m-1]
        j=0

        # 右手主旋律和高潮的较弱内声部。
        for high,key,num in re.findall(r'(\^?)([a-zA-Z])(\d?)',tune):
            n=int(num or 1)
            if key!='r':
                p=PITCH[key.lower()]+12*(key.isupper()+bool(high))
                gain=v+[3,-3,-1,5,-1,-5][j]+(3 if p>=84 else 0)
                length=n*E-(16 if n>1 else 24)
                add('right',base+j*E,p,length,gain)

                if 45<=m<=52 and j in (0,3):
                    inner=[
                        (74,81),(81,73),(74,78),(73,73),
                        (71,78),(74,69),(71,83),(79,79)
                    ][m-45][j//3]
                    if 2<=p-inner<=12:
                        add('right',base+j*E+8,inner,length-18,gain-17)
            j+=n
        assert j==6,(m,tune)

        # 左手模板。三元组为位置、和弦索引、长度。
        if m==64:
            pat=[(0,0,2),(1,1,3),(2,3,4),(3,4,3)]
        elif ch=='A7sus-A7':
            pat=[(0,0,2),(2,2,1),(3,3,2),(5,4,1)]
        elif m<=3 or m>=57:
            pat=[(0,0,2),(2,1,1),(3,2 if m in (61,62) else 3,2)]
            if m==60:
                pat=[(0,0,2),(2,2,1),(3,4,2)]
        elif 37<=m<=40:
            pat=[(0,0,2)]
            add('left',base+3*E,[62,59,57,54][m-37],2*E-32,v-9)
        elif m in (8,12,16,20,24,28,32,36,44,52,56):
            pat=[(0,0,2),(2,2,1),(3,3,2),(3,4,2)]
        elif 21<=m<=28:
            pat=[(0,0,2),(2,2,1),(3,3,2),(5,4,1)]
        else:
            order=[0,1,2,4,3,1] if m%2 else [0,1,3,4,2,1]
            if 41<=m<=52:
                order=[0,1,2,3,4,2]
            pat=[(k,z,1) for k,z in enumerate(order)]

        for j,k,n in pat:
            add('left',base+j*E,VOICES[ch][k],
                n*E-30,v-17+[6,-2,0,3,0,-3][j])

        # 延音踏板。交错重音段干奏，密集段分组换踏板。
        if not 37<=m<=40:
            step=3 if m in (4,18,20,28,34,54,60,63) or 41<=m<=52 else 6
            for k in range(0,6,step):
                a=base+k*E+12
                b=base+(k+step)*E-(0 if m==64 else 34)
                pedals.append(dict(start=sec(a),end=sec(b),tick=a,endTick=b))

    notes.sort(key=lambda n:(n['tick'],n['hand'],n['midi']))

    return dict(
        title=TITLE,slug=SLUG,ppq=PPQ,meter='6/8',key='D',
        duration=sec(END),
        sections=[
            dict(name=name,bar=m,start=sec((m-1)*T))
            for m,name in FORM
        ],
        bars=[
            dict(bar=i+1,chord=ch,start=sec(i*T),
                 tempo=round(40000000/speeds[i]))
            for i,(ch,_) in enumerate(BARS)
        ],
        notes=notes,pedals=pedals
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
    assert ends==[64*ppq*3]*2 and times[0][0]==0

    def seconds(t):
        total=sum(
            (min(t,b)-a)*us
            for (a,us),(b,_) in zip(times,times[1:]+[(ends[0],0)])
            if t>a
        )
        return round(total/(ppq*1000000),6)

    assert seconds(ends[0])==song['duration']
    assert 120<=song['duration']<=180
    assert song['meter']=='6/8'
    assert song['ppq']==ppq and song['key']=='D'
    assert markers==[
        ((x['bar']-1)*ppq*3,x['name']) for x in song['sections']
    ]
    assert [x['bar'] for x in song['sections']]==[1,5,21,37,45,57]
    assert [seconds(t) for t,_ in markers]==[
        x['start'] for x in song['sections']
    ]

    assert len(song['bars'])==64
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

    assert cc[0]==cc[1]==wanted and len(wanted)==160

    expected=[]
    for n in song['notes']:
        t,d=n['tick'],n['ticks']
        assert d>0 and n['start']==seconds(t)
        assert n['duration']==round(seconds(t+d)-seconds(t),6)
        assert 21<=n['midi']<=108 and 0<n['velocity']<=127
        expected.append((t,d,n['midi'],n['velocity'],n['hand']))

    assert sorted(expected)==sorted(actual)
    assert len(actual)==551
    assert len({t//(ppq*3) for t,*_ in actual})==64

    widths=[]
    for t,d,p,v,h in actual:
        held=[q for a,l,q,_,side in actual if side==h and a<=t<a+l]
        widths.append(max(held)-min(held))

    assert max(widths)<=12
    print(
        'PASS SMF 1, 2 tracks, PPQ',ppq,
        '6/8 D major, bars 64, sections',len(markers),
        'duration',song['duration'],'s, notes',len(actual),
        'RH/LH',[sum(x[-1]==h for x in actual) for h in ['right','left']],
        'range',min(x[2] for x in actual),max(x[2] for x in actual),
        'pedals',len(wanted)//2,'max span',max(widths)
    )


INTRO = (
    '想象雨快停的那一分钟。屋檐每次攒够六滴才肯放晴。'
    '右手先唱两个平常的音，忽然向上跳五度，等到第六格才落下来。'
    '中段的雨密了，开窗时，原先很小的声音高了整整一个八度。'
    '最后只留下一束长音。'
)

GUIDE = [
    '先听左手的距离。第 1 小节前三格，右手沉默。'
    '第 4 格才出现 A4，末格的 E4 是 D 和弦上的九度，'
    '像一个尚未说完的问题。',

    '第 5 小节唱 F♯4、A4、E5、D5，时值为 2、1、2、1 格。'
    'A 到 E 跳纯五度，E 到 D 回落大二度。'
    '第 13 小节在 E 与 D 之间插入 F♯，最后的落点没有变。',

    '第 21 小节把轮廓移到关系小调 B 小调，唱 D4、F♯4、C♯5、B4。'
    '第 27–29 小节用 C♯ø7 → F♯7 → Bm 收紧方向，'
    '听第 28 小节末的 A♯4 如何向上走半音到 B4。',

    '第 37–40 小节不踩踏板。左手落在第 1、4 格，'
    '右手落在第 1、3、5 格。左手第二次落点从 D4 经 B3、A3 '
    '降到 F♯3，右手每小节首音 F♯4、G4、A4、B4 反向上行。'
    '第 41 小节两手突然铺满六格。',

    '第 45 小节复现主题，高八度，强拍下方加入较轻的和声音。'
    '第 51 小节到达全曲最高音 F♯6。第 53–55 小节又看见降 B，'
    '先前的阴影没有消失。',

    '第 57 小节回到最初音区，左手退回稀疏的三个落点。'
    '第 63 小节 D5 留在属和弦上，再下行至 C♯5。'
    '第 64 小节回到 D5，左手依次送出 D、A、F♯、A，'
    '让踏板替手指接住低音。'
]

LESSONS = [
    (5,'动机的骨架',
     '对照第 5、13、21、45、57 小节。'
     '保留跳进与回落，可以改音区、调性或节奏。'
     '先哼第 5 小节，再试着在第 13 小节唱出多出来的那个音。'),

    (17,'同主音小调借和弦',
     '第 17–19 小节 G → Gm6 → D/A 是 IV → iv 加六度 → I 的第二转位。'
     'Gm6 包含 G、B♭、D、E。借自 D 小调的 B♭ 改变了色彩。'
     '单听右手第 3 格与第 6 格，两处都从 B4 经 B♭4 降到 A4。'),

    (27,'让一个音指明调性',
     '第 27–29 小节是 B 小调的 iiø7 → V7 → i。'
     '这里的 A♯ 与前面的 B♭ 在琴上同键，前者向 B 上行，'
     '后者向 A 下行。第 34–36 小节 E7/G♯ → A7sus → A7 '
     '用副属和弦带回 D 大调的属音。'),

    (37,'同一小节的两种重音',
     '第 37–40 小节左手按 3+3、右手按 2+2+2 分组，'
     '形成交错的三对二。拍号仍是 6/8。'
     '用左手敲两次、右手敲三次，注意第 4 格只有左手落下。'),

    (37,'反向声部进行',
     '第 37–40 小节先只听左手每小节的第二个音，'
     '再只听右手每小节的第一个音。'
     '把它们连成两条线，一条向下、一条向上。'
     '两条线错开进入，彼此留出了呼吸。'),

    (41,'踏板和分层',
     '第 37–40 小节清空踏板，第 41–52 小节每三个八分音符换一次。'
     '第 45–52 小节右手和声音比旋律轻 17 级力度，并稍晚 8 tick。'
     '第 64 小节用一整小节的踏板让末音汇合。')
]


def stamp(t):
    return '%d:%02d'%(int(t)//60,int(t)%60)


def explanation(song):
    out=[
        '# '+TITLE+' · 钢琴小品',
        INTRO,
        'D 大调 · 6/8 拍 · 64 小节 · 155.49 秒 · 551 次起音。'
        '每小节六格，每格代表一个八分音符。'
        '速度单位为每分钟附点四分音符数。',
        '## 结构与听觉线索'
    ]

    rows=[
        '| 小节 | 段落 | 进入时间 | 听什么 |',
        '| --- | --- | --- | --- |'
    ]

    bounds=[a for a,_ in FORM]+[65]
    for i,(b,name) in enumerate(FORM):
        rows.append(
            f'| {b}–{bounds[i+1]-1} | {name} | '
            f'{stamp(song["sections"][i]["start"])} | {GUIDE[i]} |'
        )

    out+=[
        '\n'.join(rows),
        '## 和声地图',
        '每格一个小节。斜线右侧是低音，sus 表示悬挂音。'
        'A7sus-A7 表示小节内先挂四再解决。'
        '和弦符号概括骨架，旋律可含经过音或延伸音。'
    ]

    rows=[
        '| 小节 | ① | ② | ③ | ④ |',
        '| --- | --- | --- | --- | --- |'
    ]

    for i in range(0,64,4):
        rows.append(
            '| %d–%d | '%(i+1,i+4)
            +' | '.join(c for c,_ in BARS[i:i+4])+' |'
        )

    out+=['\n'.join(rows),'## 六个耳朵练习']
    out+=[
        f'**第 {m} 小节 · {title}**　{body}'
        for m,title,body in LESSONS
    ]

    out+=[
        '## 重新生成与核验',
        '在项目根目录用 Python 3.10 或更新版本运行 '
        '`python3 scripts/creative/sixth-raindrop.py`，'
        '以 `--check` 复核。只依赖标准库。'
        '改谱后须复查固定的曲长、起音数、段落和声及讲解。',

        'MIDI 为格式 1，480 PPQ，左手在轨道 1、通道 1，'
        '右手在轨道 2、通道 2。JSON 的 start 与 duration '
        '用秒表示起音与按键时长，tick 与 ticks 保存精确时值。'
        '延音另由 pedals 与双通道 CC64 表示。'
        '脚本反读音符、拍号、调号、速度、踏板和段落，与 JSON 逐项核对。'
        '键号范围 30–90。网页使用合成音色，MIDI 导入项目后由项目音源发声。',

        '## 以后接入弦间',
        '可以先用现有 MIDI 导入试听。正式入库前先制作并校对双谱表 PDF，'
        '核对连线、踏板、三对二和翻页。将同 ID 的 MIDI 与 PDF 放入 '
        'public/scores/，按 src/library/editions.json 格式补元数据、'
        '摘要和手别 lr，按实际小节补段落。'
        'scripts/catalog.ts 对原创曲要求两次副歌，本曲是六段器乐曲，'
        '需先支持独立曲式校验。src/library/series.ts 的每页 16 小节假设'
        '也要按排版核对。再重算 stats、同步 CSV 和事件参照、'
        '更新数量断言及声明，验证 64 小节、551 次起音。此轮未接入。'
    ]
    return '\n\n'.join(out)+'\n'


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

  const mark=b+'-'+beat;
  if(mark!==last){
    last=mark;
    $('bar').textContent='第 '+(b+1)+' / 64 小节';
    $('harmony').textContent=bar.chord;
    $('speed').textContent='附点四分音符 = '+bar.tempo;

    [...$('beats').children].forEach(
      (x,i)=>x.classList.toggle('on',i===beat)
    );

    for(const x of document.querySelectorAll('.chord'))
      x.classList.toggle('on',+x.dataset.bar===b+1);
  }

  $('pedal').textContent=song.pedals.some(x=>x.start<=t&&t<x.end)
    ?'踏板 ↓':'踏板 ↑';

  const w=roll.width,h=roll.height,x0=w*.22,dx=w/8;
  ctx.fillStyle='#102637';
  ctx.fillRect(0,0,w,h);

  const y=p=>h-14-(p-28)*(h-28)/64;
  ctx.font='14px monospace';

  for(let p=36;p<=84;p+=12){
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


def studio(song,raw):
    art=''.join(
        f'<i style="height:{x}%"></i>'
        for x in [28,59,39,72,47,88,62,77,38,68,49,84]
    )

    timeline=''
    for i,s in enumerate(song['sections']):
        a=s['bar']
        b=FORM[i+1][0]-1 if i+1<len(FORM) else 64
        timeline+=(
            f'<button class="section" data-bar="{a}" style="--bars:{b-a+1}">'
            f'<span>{stamp(s["start"])}</span>{s["name"]}'
            f'<span>{a}–{b}</span></button>'
        )

    cards=''.join(
        f'<article><button data-bar="{m}">定位第 {m} 小节</button>'
        f'<h3>{h}</h3><p>{p}</p></article>'
        for m,h,p in LESSONS
    )

    harmony=''.join(
        f'<button class="chord" data-bar="{m}">'
        f'<span>{m:02}</span>{h}</button>'
        for m,(h,_) in enumerate(BARS,1)
    )

    beats='<i></i>'*6

    return document(TITLE+' · 听见乐理',f"""
<header>
  <div aria-hidden="true" class="art">{art}</div>
  <small>弦间　/　原创钢琴手记　01</small>
  <h1>{TITLE}</h1>
  <p>{INTRO}</p>
  <small>D 大调　·　6/8　·　64 小节　·　02:35　·　551 次起音</small>
</header>

<main>
<div class="panel">
  <div class="line">
    <b id="bar"></b>
    <strong id="harmony"></strong>
    <span id="speed"></span>
    <div id="beats">{beats}</div>
    <span id="pedal"></span>
    <span class="legend">
      <span style="color:#78daca">● 左手</span>　
      <span style="color:#ffbe74">● 右手</span>　
      浅色尾部为延音
    </span>
  </div>

  <canvas id="roll" width="1160" height="260"
          aria-label="钢琴卷帘，横向为时间，纵向为音高"></canvas>

  <div class="line">
    <button id="play">播放</button>
    <button id="again">回到开头</button>
    <select id="part" aria-label="声部">
      <option value="both">双手合听</option>
      <option value="left">只听左手</option>
      <option value="right">只听右手</option>
    </select>
    <input type="range" id="progress" min="0" max="156"
           step="0.001" value="0" aria-label="进度">
    <span id="time"></span>
  </div>
</div>

<h2>六段，六次改变光线</h2>
<p>先点播放。点下方段落、小节或卷帘可定位，暂停时定位会停在所选位置。
竖线标记现在，每小节六格，速度以附点四分音符计。</p>

<div class="flow">{timeline}</div>
<div class="tip"><b id="name"></b><div id="tip"></div></div>

<h2>六个耳朵练习</h2>
<div class="grid">{cards}</div>

<h2>和声地图</h2>
<p>一格一小节。斜线指定低音，sus 表示悬挂，
A7sus-A7 表示小节内从挂四解决到三音。
点击任意和弦，从这里听起。</p>

<div class="chords">{harmony}</div>

<footer>
本页用 Web Audio 合成击弦音色。
每个谐波独立衰减，轻微偏调的弦产生拍频。
强音保留更多高频。MIDI 中的 CC64 控制延音，
导入弦间后可听到另一种采样音色。
所有音符均内嵌，离线可用。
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
        assert len(re.findall('class="chord"',page))==64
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
