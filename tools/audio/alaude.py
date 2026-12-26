"""Musica do alaude da vila: corda dedilhada calculada (Karplus-Strong), melodia
propria em re dorico, sem gravacao nem musica de terceiros.
Uso: python3 tools/audio/alaude.py   (grava assets/audio/loops/alaude.ogg)"""
import subprocess

import numpy as np

SR = 32000
BEAT = 60 / 104
rng = np.random.default_rng(7)
NOTE = {n: i for i, n in enumerate(["c", "c#", "d", "d#", "e", "f", "f#", "g", "g#", "a", "a#", "b"])}


def hz(n):
    return 440 * 2 ** ((NOTE[n[:-1]] + 12 * int(n[-1]) - 57) / 12)


def pluck(f, sec, soft):
    n = int(SR / f)
    buf = rng.uniform(-1, 1, n)
    for _ in range(soft):
        buf = (buf + np.roll(buf, 1)) / 2
    out = np.empty(int(sec * SR))
    # um periodo de cada vez: a media com o vizinho amacia a corda
    for i in range(0, len(out), n):
        k = min(n, len(out) - i)
        out[i:i + k] = buf[:k]
        buf = 0.9965 * (0.5 * buf + 0.5 * np.roll(buf, 1))
    return out * np.minimum(1, np.arange(len(out))[::-1] / (0.05 * SR)) * np.minimum(1, np.arange(len(out)) / 40)


# (nota, tempos); compasso de 3
A = [("a4", 1), ("d5", 1), ("e5", 1), ("f5", 1.5), ("e5", .5), ("d5", 1), ("c5", 1), ("a4", 1), ("b4", 1), ("c5", 1.5), ("b4", .5), ("a4", 1),
     ("g4", 1), ("a4", 1), ("b4", 1), ("c5", 1), ("b4", .5), ("a4", .5), ("g4", 1), ("a4", 1), ("f4", 1), ("e4", 1), ("d4", 3)]
B = [("d5", 1.5), ("e5", .5), ("f5", 1), ("g5", 1), ("f5", .5), ("e5", .5), ("d5", 1), ("e5", 1.5), ("d5", .5), ("c5", 1), ("a4", 2), ("c5", 1),
     ("b4", 1), ("d5", 1), ("b4", 1), ("a4", 1), ("g4", .5), ("f4", .5), ("e4", 1), ("f4", 1), ("e4", 1), ("c#4", 1), ("d4", 3)]
BASS_A = ["d3", "d3", "a2", "a2", "g2", "c3", "a2", "d3"]
BASS_B = ["d3", "g2", "c3", "a2", "g2", "c3", "a2", "d3"]
CHORD = {"d3": ["a3", "d4"], "a2": ["e3", "a3"], "g2": ["d3", "b3"], "c3": ["g3", "c4"]}
total = int(24 * 4 * BEAT * SR)
mix = np.zeros(total)


def put(at, sound, gain):
    i = (int(at * SR) + np.arange(len(sound))) % total  # a cauda volta ao comeco: o laco nao tem emenda
    np.add.at(mix, i, sound * gain)


t = 0.0
for k, (tune, bass) in enumerate([(A, BASS_A), (A, BASS_A), (B, BASS_B), (A, BASS_A)]):
    at = t
    for n, d in tune:
        put((at + rng.normal(0, .008)) * BEAT if at else 0, pluck(hz(n), 1.6, 2), .5 * rng.uniform(.85, 1))
        if d >= 3:  # enfeite no fim da frase
            put((at + 1.5) * BEAT, pluck(hz("a4"), 1, 3), .2)
        at += d
    for b, n in enumerate(bass):
        put((t + b * 3) * BEAT, pluck(hz(n), 2, 4), .5)
        for j, c in enumerate(CHORD[n]):
            put((t + b * 3 + 1 + j) * BEAT, pluck(hz(c), 1.1, 3), .22)
    t += 24
# caixa de madeira: poucas repeticoes curtas
for ms, g in [(7, .3), (13, .22), (23, .15), (41, .1)]:
    mix = mix + np.roll(mix, int(ms * SR / 1000)) * g
mix = mix / np.abs(mix).max() * .8
pcm = (mix * 32767).astype("<i2").tobytes()
subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "s16le", "-ar", str(SR), "-ac", "1", "-i", "-", "-c:a", "libvorbis", "-q:a", "3",
                "-fflags", "+bitexact", "-flags:a", "+bitexact", "assets/audio/loops/alaude.ogg"], input=pcm, check=True)
print("%.1f s" % (total / SR))
