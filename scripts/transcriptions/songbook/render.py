"""1.4 public-domain readings. One group per beat, one harmony per bar.
For gongche, successive characters inside a beat divide its time equally.
For staff notation lower-case c is middle C. A dot means an eighth,
slash a sixteenth, ! a thirty-second, ~ an eighth-note triplet, : a dotted quarter, ; a dotted eighth. x is a rest.
"""

from pathlib import Path
import hashlib, io, json, math, re
import mido
from mido import MidiFile, MidiTrack, Message, MetaMessage

pulses = 480


def notes(s, key):
    scale = dict(zip("cdefgab", [60, 62, 64, 65, 67, 69, 71]))
    for x in "fcgdaeb"[:key] if key >= 0 else "beadgcf"[:-key]:
        scale[x] += 1 if key > 0 else -1
    parts = s.replace(" ", "")
    rx = re.compile(r"([a-gA-Gx])([,#_n']*)([.:;/~!2345678]?)")
    assert "".join(m.group() for m in rx.finditer(parts)) == parts, parts
    seq = []
    for a, mod, val in rx.findall(parts):
        l = a.lower()
        pitch = (
            0
            if l == "x"
            else (60 + "c d ef g a b".index(l) if "n" in mod else scale[l])
            + 12 * (a.isupper() + mod.count("'") - mod.count(","))
            + mod.count("#")
            - mod.count("_")
        )
        length = {"~": 1 / 3, "!": 0.125, ".": 0.5, "/": 0.25, ":": 1.5, ";": 0.75}.get(
            val, int(val) if val.isdigit() else 1
        )
        seq.append((pitch, length))
    return seq


def gong(tokens, shift):
    scale = dict(
        zip(
            "合四乙上尺工凡六五亿仕伬仜",
            [55, 57, 59, 60, 62, 64, 65, 67, 69, 71, 72, 74, 76],
        )
    )
    out = []
    for word in tokens:
        assert len(word) in (1, 2, 3, 4), word
        for c in word:
            if c == "-":
                out[-1] = (out[-1][0], out[-1][1] + 1 / len(word))
            else:
                out.append((scale[c] + shift if c != "休" else 0, 1 / len(word)))
    return out


def harmony(sym):
    root = 36 + "C D EF G A B".index(sym[0]) + sym.count("#") - sym.count("b")
    if root < 40:
        root += 12
    third = 2 if "2" in sym else 5 if "4" in sym else 3 if "m" in sym else 4
    return [
        root,
        root + 7,
        root + 12,
        root + 12 + third,
        root + 19,
        root + third,
        root + (11 if "M" in sym else 10),
    ]


def perform(seq, chords, bpm, key, meter, feel, twice=False, exact=None):
    assert len(seq) == len(chords), (len(seq), len(chords))
    lanes = [[], [], []]

    def send(lane, t, m, o=1):
        lanes[lane].append((round(t * pulses), o, m))

    def note(h, t, p, d, v):
        if not p:
            return
        assert 21 <= p <= 108 and d > 0, (p, t, d)
        send(h, t, Message("note_on", channel=h - 1, note=p, velocity=round(v)))
        send(h, t + d, Message("note_off", channel=h - 1, note=p, velocity=0), 0)

    send(0, 0, MetaMessage("time_signature", numerator=meter, denominator=4))
    send(
        0,
        0,
        MetaMessage(
            "key_signature",
            key="Cb Gb Db Ab Eb Bb F C G D A E B F# C#".split()[key + 7],
        ),
    )
    t = 0
    for turn in range(1 + twice):
        for i, (bar, h) in enumerate(zip(seq, chords)):
            L = sum(d for _, d in bar)
            assert abs(L - meter) < 0.0001 or (i in [0, len(seq) - 1] and L < meter), (
                i + 1,
                L,
                meter,
            )
            last = i == len(seq) - 1 and turn == twice
            swell = math.sin(math.pi * (i % 8) / 8)
            pace = 0.83 if last else (0.965 if i % 4 == 3 else 1 + 0.018 * swell)
            send(0, t, MetaMessage("set_tempo", tempo=mido.bpm2tempo(bpm * pace)))
            now = t
            for n, d in bar:
                v = (
                    (60 if feel in ["soft", "mist"] else 68)
                    + swell * 7
                    + 3 * math.sin(now * 0.84)
                    + (4 if now == t else -3 if d < 0.5 else 0)
                    + turn * 2
                )
                note(
                    1,
                    now,
                    n,
                    d
                    * (0.8 if feel == "bounce" and d < 1 else 0.94 if d < 1 else 0.981),
                    v,
                )
                now += d
            for j, symbol in enumerate(h.split("+")):
                if symbol == "-":
                    continue
                beats = L / len(h.split("+"))
                start = t + beats * j
                if exact:
                    for dt, ns, d, vol in exact[i]:
                        for p in ns:
                            note(2, start + dt, p, d, vol + swell * 3)
                    continue
                c = harmony(symbol)
                limit = min([n for n, d in bar if n] + [79])
                while c[1] >= limit - 1 and c[0] >= 34:
                    c = [p - 12 for p in c]

                def down(a, k, length, v=40):
                    p = c[k]
                    while p >= limit - 1:
                        p -= 12
                    note(2, start + a, p, length, v + swell * 3)

                if last and j == len(h.split("+")) - 1:
                    for l, k in enumerate([0, 1, 3]):
                        down(l * 0.022, k, beats * 0.96 - l * 0.022, 46 - 3 * l)
                elif feel == "habanera":
                    if beats == 2:
                        for dt, k, d, v in [
                            (0, 0, 0.69, 48),
                            (0.75, 1, 0.2, 39),
                            (1, 5, 0.4, 44),
                            (1.5, 1, 0.37, 39),
                        ]:
                            down(dt, k, d, v)
                    else:
                        down(0, 0, 0.9, 43)
                elif feel in ["bounce", "waltz"] and beats < 2:
                    down(0, 0, beats * 0.8, 42)
                elif feel in ["bounce", "waltz"] and beats >= 2:
                    down(0, 0, 0.86, 51)
                    for l in range(1, int(beats)):
                        if l == 2 and beats == 4:
                            down(l, 1, 0.77, 46)
                        else:
                            down(l, 5, 0.67 if feel == "waltz" else 0.45)
                            down(l, 1, 0.68 if feel == "waltz" else 0.46, 37)
                else:
                    patterns = {
                        "bamboo": [0, 1, 2, 1, 3, 2, 1, 2],
                        "water": [0, 2, 1, 3, 2, 1, 3, 1],
                        "mist": [0, 1, 3, 2, 1, 5, 1, 2],
                        "soft": [0, 1, 2, 3, 1, 2, 3, 2],
                        "pulse": [0, 5, 1, 2, 0, 5, 1, 3],
                    }
                    pattern = patterns[feel]
                    if turn or i // 4 % 2:
                        pattern = (
                            [0, 1, 3, 1, 2, 1, 3, 2]
                            if feel in ["bamboo", "soft", "mist"]
                            else [0, 1, 2, 1, 5, 1, 3, 1]
                        )
                    unit = (
                        1
                        if beats >= 2
                        and not turn
                        and ((i % 4 in [0, 3] and feel != "pulse") or bpm > 130)
                        else 0.5
                    )
                    if beats % 1:
                        unit = 0.5
                    for l in range(round(beats / unit)):
                        down(
                            l * unit,
                            pattern[l % len(pattern)],
                            unit * 0.95,
                            (47 if not l else 36) + turn * 2 + 2 * math.cos(l),
                        )
                if feel not in ["bounce", "pulse", "habanera"] and beats >= 1:
                    for dt, val in [(0, 86), (beats - 0.1, 0)]:
                        send(
                            2,
                            start + dt,
                            Message("control_change", channel=1, control=64, value=val),
                            0,
                        )
            t += L
    mid = MidiFile(type=1, ticks_per_beat=pulses)
    for i, lane in enumerate(lanes):
        track = MidiTrack()
        track.name = ["Tempo", "Melody", "Accompaniment"][i]
        prev = 0
        for at, _, msg in sorted(lane, key=lambda x: x[:2]):
            assert at >= prev
            track.append(msg.copy(time=at - prev))
            prev = at
        track.append(MetaMessage("end_of_track", time=round(t * pulses) - prev))
        mid.tracks.append(track)
    buf = io.BytesIO()
    mid.save(file=buf)
    onset = [min(t for t, o, m in lane if m.type == "note_on") for lane in lanes[1:]]
    return buf.getvalue(), "rl" if onset[0] <= onset[1] else "lr"


def build(x):
    if "special" in x:
        return gymno(x)
    if x.get("gongche"):
        g = x["gongche"].split()
        assert len(g) % 2 == 0, len(g)
        seq = [gong(g[i : i + 2], x["transpose"]) for i in range(0, len(g), 2)]
    else:
        seq = [notes(v, x["key"]) for v in x["melody"].split("|")]
    return perform(
        seq,
        x["harmony"].split(),
        x["bpm"],
        x["key"],
        x["meter"],
        x["feel"],
        x["repeat"],
    )


def gymno(x):
    """Satie, 1re Gymnopédie. Paris deposit print, 1895, pp.1-4.
    The bass and the inner voices are grouped together for practice.
    Durations over barlines are entered as a single held note.
    """
    # Bass, inner voices on beat two, then upper voice. Middle C is 60.
    bars = []

    def add(b, inner, top=None):
        left = [(0, [b], 2.94, 44), (1, inner, 1.87, 39)]
        bars.append((left, top or []))

    def lead(*p):
        return [(i, z, 0.978) for i, z in enumerate(p) if z]

    def hold(p, d=3):
        return [(0, p, d - 0.035)]

    for repeat in (False, True):
        for i in range(18):
            themes = {
                4: lead(0, 78, 81),
                5: lead(79, 78, 73),
                6: lead(71, 73, 74),
                7: hold(69),
                8: hold(66, 12),
                12: lead(0, 78, 81),
                13: lead(79, 78, 73),
                14: lead(71, 73, 74),
                15: hold(69),
                16: hold(73),
                17: hold(78),
            }
            if 8 <= i < 12:
                add(
                    38 if i % 2 else 43,
                    [54, 57, 61] if i % 2 else [55, 59, 62],
                    themes.get(i),
                )
            elif i == 17:
                add(35, [59, 62, 66], themes[i])
            elif i % 2:
                add(38, [57, 61, 66], themes.get(i))
            else:
                add(43, [59, 62, 66], themes.get(i))
        add(40, [55, 59], hold(64, 9))
        add(40, [59, 62, 66])
        add(38, [53, 57, 62])
        add(33, [57, 60, 64], lead(69, 71, 72))
        add(38, [55, 59, 64], lead(74, 73, 71))
        add(38, [50, 55, 59, 64], lead(73, 72, 71))
        add(38, [48, 52, 57, 62], hold(74, 5))
        add(38, [48, 52, 57, 62], lead(0, 0, 74))
        add(38, [57, 60, 65], lead(76, 77, 79))
        add(38, [57, 60, 64], lead(81, 72, 74))
        add(38, [50, 55, 59, 64], lead(76, 74, 71))
        add(38, [48, 52, 57, 62], hold(74, 5))
        add(38, [48, 52, 57, 62], lead(0, 0, 74))
        add(40, [59, 64, 67], hold(79))
        if not repeat:
            add(42, [57, 61, 66], hold(78))
            add(35, [59, 62, 66], lead(71, 69, 71))
            add(40, [59, 61, 64, 67], lead(73, 74, 76))
            add(40, [59, 61, 66, 69], lead(73, 74, 76))
        else:
            add(40, [57, 62, 65, 69], hold(77))
            add(40, [57, 60, 65], lead(71, 72, 77))
            add(40, [60, 64, 69], lead(76, 74, 72))
            add(40, [60, 65, 69], lead(76, 74, 72))
        bars.append(
            (
                [
                    (0, [40], 2.97, 43),
                    (1, [47, 59, 62], 0.94, 40),
                    (2, [52, 60, 62, 67], 0.92, 38),
                ],
                hold(65 if repeat else 66),
            )
        )
        bars.append(
            ([(0, [45, 55, 60, 64] + ([69] if repeat else []), 2.92, 40)], hold(72))
        )
        bars.append(
            ([(0, [38, 45, 50, 62, 65 if repeat else 66, 69], 2.95, 40)], hold(74))
        )
    assert len(bars) == 78
    seq = []
    left = []
    for part, r in bars:
        # A negative duration is not needed. A long note consumes only the
        # current measure's time. Sounding length is restored at the end.
        line = []
        t = 0
        for at, n, d in r:
            if at > t:
                line.append((0, at - t))
            line.append((n, min(3 - at, round(d))))
            t = at + round(d)
        if t < 3:
            line.append((0, 3 - t))
        seq.append(line)
        left.append(part)
    buf, hands = perform(seq, ["-gym"] * 78, x["bpm"], 2, 3, "soft", exact=left)
    f = MidiFile(file=io.BytesIO(buf))
    tr = f.tracks[1]
    times = [
        int(round((3 * j + at + d) * pulses))
        for j, (_, row) in enumerate(bars)
        for at, n, d in row
    ]
    t = 0
    prev = 0
    count = 0
    for event in tr:
        t += event.time
        at = t
        if event.type == "note_off":
            at = times[count]
            count += 1
        assert at >= prev
        event.time = at - prev
        prev = at
    assert count == len(times)
    out = io.BytesIO()
    f.save(file=out)
    return out.getvalue(), hands


if __name__ == "__main__":
    folder = Path(__file__).resolve().parent
    public = folder.parents[2] / "public/scores"
    for item in json.loads((folder / "readings.json").read_text()):
        data, hands = build(item)
        target = public / (item["id"] + ".mid")
        if target.read_bytes() != data:
            raise ValueError(str(target))
        print(target.name, hands, hashlib.sha256(data).hexdigest())
