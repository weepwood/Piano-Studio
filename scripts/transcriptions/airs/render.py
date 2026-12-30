"""Piano readings of named 19th and early 20th century public-domain printings.
c = middle C, C = upper C, comma lowers a note. A quarter is unmarked.
Dot=eighth, slash=sixteenth, tilde=thirty-second. Colon and semicolon indicate dotted quarters and eighths.
Each | separates one bar. Chord symbols are the accompaniment for this edition.
"""

import argparse
import hashlib
import json
import math
import re
import tempfile
from pathlib import Path

import mido
from mido import Message, MetaMessage, MidiFile, MidiTrack

base = Path(__file__).resolve().parent
root = base.parents[2]
out: Path


def notes(s, key):
    scale = dict(zip("cdefgab", [60, 62, 64, 65, 67, 69, 71]))
    for x in "fcgdaeb"[:key] if key >= 0 else "beadgcf"[:-key]:
        scale[x] += 1 if key > 0 else -1
    events = []
    rx = re.compile(r"([a-gA-Gx])([,#_=n']*)([.:;/~2345678]?)")
    assert "".join(x.group() for x in rx.finditer(s)) == s, s
    for a, mod, value in rx.findall(s):
        l = a.lower()
        n = (
            0
            if l == "x"
            else scale[l] + 12 * a.isupper() + 12 * (mod.count("'") - mod.count(","))
        )
        if "n" in mod:
            n = 60 + "c d ef g a b".index(l) + 12 * a.isupper() - 12 * mod.count(",")
        n += mod.count("#") - mod.count("_")
        d = {"": 1, ".": 0.5, "~": 0.125, "/": 0.25, ":": 1.5, ";": 0.75}.get(
            value, int(value) if value.isdigit() else 1
        )
        events.append((n, d))
    return events


def harmony(sym):
    root = 36 + "C D EF G A B".index(sym[0]) + sym.count("#") - sym.count("b")
    if root < 40:
        root += 12
    third = 3 if "m" in sym else 4
    return [
        root,
        root + 7,
        root + 12,
        root + 12 + third,
        root + 19,
        root + third,
        root + 10,
    ]


def create(
    name, title, key, bpm, melody, chords, meter=4, times=1, feel="song", bottom=4
):
    seq = [notes(x.strip(), key) for x in melody.strip().split("|")]
    lengths = [sum(v for _, v in b) for b in seq]
    span = meter * 4 / bottom
    for i, t in enumerate(lengths):
        assert t == span or (i in (0, len(seq) - 1) and t < span), (
            name,
            i + 1,
            t,
            melody.split("|")[i],
        )
    harmonyNames = chords.split()
    assert len(seq) == len(harmonyNames), (name, len(seq), len(harmonyNames))
    pick = lengths[0] if lengths[0] < span else 0
    if pick and times != 1:
        assert lengths[-1] + pick == span
    ticks = 480
    lanes = [[], [], []]

    def send(voice, t, msg, order=1):
        lanes[voice].append((round(t * ticks), order, msg))

    def sound(lane, t, n, d, v):
        if n:
            send(lane, t, Message("note_on", channel=lane - 1, note=n, velocity=int(v)))
            send(
                lane,
                t + d,
                Message("note_off", channel=lane - 1, note=n, velocity=0),
                0,
            )

    send(0, 0, MetaMessage("time_signature", numerator=meter, denominator=bottom))
    send(
        0,
        0,
        MetaMessage(
            "key_signature",
            key=["Cb", "Gb", "Db", "Ab", "Eb", "Bb", "F", "C", "G", "D", "A", "E", "B", "F#", "C#"][key + 7],
        ),
    )
    t = 0
    for turn in range(times):
        for i, (bar, chord, L) in enumerate(zip(seq, harmonyNames, lengths)):
            last = turn == times - 1 and i == len(seq) - 1
            pulse = math.sin(math.pi * (i % 4) / 4)
            send(
                0,
                t,
                MetaMessage(
                    "set_tempo",
                    tempo=mido.bpm2tempo(
                        round(
                            bpm
                            * (
                                0.82
                                if last
                                else 0.95
                                if i % 4 == 3
                                else 1 + 0.018 * pulse
                            ),
                            3,
                        )
                    ),
                ),
            )
            now = t
            for j, (n, d) in enumerate(bar):
                accent = 4 if j == 0 else -3 if d < 1 else 0
                strength = 68 + accent + 5 * pulse + 3 * math.sin(now * 1.3) + turn * 4
                sound(1, now, n, d * (0.9 if d < 1 else 0.97), strength)
                now += d
            for j, symbol in enumerate(chord.split("+")):
                if symbol == "-":
                    continue
                beats = L / len(chord.split("+"))
                start = t + beats * j
                voicing = harmony(symbol)
                if last and j == len(chord.split("+")) - 1:
                    for k, z in enumerate([0, 1, 3]):
                        sound(
                            2,
                            start + 0.025 * k,
                            voicing[z],
                            beats * 0.96 - 0.025 * k,
                            43 - 2 * k,
                        )
                    continue
                # Lower notes move more slowly in the first phrase. The return opens the texture.
                pattern = (
                    [0, 1, 2, 3, 4, 3, 2, 1]
                    if feel == "song"
                    else [0, 1, 2, 1, 3, 2, 1, 2]
                )
                if feel == "dance":
                    pattern = [0, 5, 1, 5, 2, 5, 1, 5]
                if (turn + i // 4) % 2:
                    pattern = (
                        [0, 1, 3, 2, 1, 2, 3, 1]
                        if feel != "dance"
                        else [0, 5, 2, 5, 1, 5, 2, 5]
                    )
                unit = (
                    0.5
                    if (
                        turn
                        or (i % 4 in [1, 2] and bpm < 115)
                        or meter == 2
                        or bottom == 8
                    )
                    else 1
                )
                if beats % 1:
                    unit = 0.5
                for k in range(round(beats / unit)):
                    z = pattern[k % 8]
                    n = voicing[z]
                    if n >= min([x for x, d in bar if x] + [80]) - 1:
                        n -= 12
                    sound(
                        2,
                        start + k * unit,
                        n,
                        min(
                            beats - k * unit, unit * (1.25 if feel != "dance" else 0.77)
                        ),
                        (47 if not k else 37) + 3 * turn + 3 * pulse + 2 * math.cos(k),
                    )
                if feel != "dance" and beats >= 1:
                    for dt, v in [(0, 90), (beats - 0.08, 0)]:
                        send(
                            2,
                            start + dt,
                            Message("control_change", control=64, value=v, channel=1),
                            0,
                        )
            t += L
    f = MidiFile(type=1, ticks_per_beat=ticks)
    for ix, lane in enumerate(lanes):
        tr = MidiTrack()
        tr.name = ["Tempo", "Melody", "Accompaniment"][ix]
        prev = 0
        for at, _, msg in sorted(lane, key=lambda row: row[:2]):
            msg.time = at - prev
            prev = at
            tr.append(msg)
        tr.append(MetaMessage("end_of_track", time=round(t * ticks) - prev))
        f.tracks.append(tr)
    f.save(out / (name + ".mid"))


def canon():
    # Keyboard reduction of the opening of the 19th-century copy. Second
    # and third entrances are offset by two and four bars; soft octaves support the bass.
    theme = "FEDC|baba|gfgd|ed e f|d.f.a.g.f.d.f.e.|d.b,.d.a.g.b.a.g.|f.d.e.C.D.F.A.a.|b.g.a.f.d.D.D.C.|D/C/D/d/c/a,/e/f/g/f/e/d/b,/a,/g,/a,/|g,/a,/b,/d/a,/b,/c/d/e/d/c/b,/a,/g,/f,/e,/|d/e/f/g/a/e/a/g/f/b/a/g/a/g/f/e/|d/b,/b/C/D/C/b/a/g/f/e/b,/a,/b,/d/c/".replace(
        " ", ""
    )
    bars = [notes(b, 2) for b in theme.split("|")]
    assert all(sum(d for n, d in b) == 4 for b in bars)
    raw = [[], [], []]

    def put(i, t, m, p=1):
        raw[i].append((round(t * 480), p, m))

    def note(i, t, n, d, v):
        put(i, t, Message("note_on", channel=i - 1, note=n, velocity=v))
        put(i, t + d, Message("note_off", channel=i - 1, note=n, velocity=0), 0)

    put(0, 0, MetaMessage("time_signature", numerator=4, denominator=4))
    put(0, 0, MetaMessage("key_signature", key="D"))
    upper = {}
    for delay, level in [(2, 74), (4, 55), (6, 49)]:
        for j, b in enumerate(bars):
            now = (delay + j) * 4
            for p, d in b:
                # Avoid the wide gap of the violin scoring in the keyboard reduction.
                if p < 60:
                    p += 12
                if p > 83:
                    p -= 12
                v = level + round(5 * math.sin(now * 0.31)) + (3 if now % 2 == 0 else 0)
                upper.setdefault((now, p), (d, v))
                now += d
    for i in range(20):
        put(
            0,
            i * 4,
            MetaMessage(
                "set_tempo",
                tempo=mido.bpm2tempo(
                    69 if i < 5 else 76 if i < 16 else [70, 66, 63, 55][i - 16]
                ),
            ),
        )
        for j in range(4):
            n = [50, 45, 47, 42, 43, 38, 43, 45][4 * (i % 2) + j]
            note(2, i * 4 + j, n, 0.985, 50 if j % 2 == 0 else 44)
            if i in (0, 1, 18, 19):
                note(2, i * 4 + j + 0.48, n + 12, 0.48, 37)
            elif i % 2 == 0 and j % 2 == 0:
                note(2, i * 4 + j, n - 12, 0.98, 30)
    for i, n in enumerate([78, 76, 74, 73, 71, 69, 67, 69]):
        upper[(72 + i, n)] = (1, 65 - i)
    for n in [62, 66, 69, 74]:
        upper[(80, n)] = (3.9, 56)
    note(2, 80, 38, 3.9, 44)
    note(2, 80, 50, 3.95, 40)
    nxt = {}
    for (at, n), (d, v) in sorted(upper.items(), reverse=True):
        note(1, at, n, min(d * 0.95, nxt.get(n, 100) - at - 0.012), v)
        nxt[n] = at
    f = MidiFile(type=1, ticks_per_beat=480)
    for i, lane in enumerate(raw):
        tr = MidiTrack()
        tr.name = ["Tempo", "Canon", "Bass"][i]
        t = 0
        for at, o, m in sorted(lane, key=lambda v: v[:2]):
            m.time = at - t
            t = at
            tr.append(m)
        tr.append(MetaMessage("end_of_track", time=84 * 480 - t))
        f.tracks.append(tr)
    f.save(out / "canon.mid")


def render():
    rows = json.loads((base / "arrangements.json").read_text(encoding="utf-8"))
    canon()
    for row in rows:
        create(**row)
    return ["canon"] + [x["name"] for x in rows]


if __name__ == "__main__":
    parser = argparse.ArgumentParser(
        description="Rebuild the 30 piano arrangements and check the historical edition manifest"
    )
    parser.add_argument(
        "--output",
        type=Path,
        help="Write MIDI to a separate directory. The default uses temporary files.",
    )
    options = parser.parse_args()
    with tempfile.TemporaryDirectory() as tmp:
        out = options.output or Path(tmp)
        out.mkdir(parents=True, exist_ok=True)
        manifest = json.loads(
            (root / "src/library/editions.json").read_text(encoding="utf-8")
        )
        expected = {x["id"]: x.get("midHash") for x in manifest}
        ids = render()
        if len(set(ids)) != 30:
            raise ValueError("Expected 30 unique arrangements")
        for name in ids:
            data = (out / (name + ".mid")).read_bytes()
            digest = hashlib.sha256(data).hexdigest()
            if (
                digest != expected[name]
                or data != (root / "public/scores" / (name + ".mid")).read_bytes()
            ):
                raise ValueError("Edition mismatch: " + name)
        print("30/30 arrangements match the bundled MIDI files and edition manifest")
