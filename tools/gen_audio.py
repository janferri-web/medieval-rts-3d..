#!/usr/bin/env python3
"""Gera todos os efeitos sonoros e musicas do Dragon Souls por sintese (numpy).

Uso: python3 tools/gen_audio.py   ->  escreve arquivos .wav em audio/
Tudo e gerado por codigo, entao nao ha licencas de terceiros envolvidas.
"""
import os
import wave

import numpy as np

SR = 22050
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "audio")
rng = np.random.default_rng(7)


def t_axis(dur):
    return np.arange(int(SR * dur)) / SR


def env(dur, attack=0.005, decay=None, curve=4.0):
    t = t_axis(dur)
    a = np.clip(t / max(attack, 1e-4), 0, 1)
    d = np.exp(-curve * t / (decay if decay else dur))
    return a * d


def noise(dur):
    return rng.uniform(-1, 1, int(SR * dur))


def lowpass(x, cutoff):
    """Filtro passa-baixa de 1 polo; `cutoff` pode ser escalar ou array (varredura)."""
    cut = np.broadcast_to(np.asarray(cutoff, dtype=float), x.shape)
    alpha = 1 - np.exp(-2 * np.pi * cut / SR)
    y = np.zeros_like(x)
    acc = 0.0
    for i in range(len(x)):
        acc += alpha[i] * (x[i] - acc)
        y[i] = acc
    return y


def highpass(x, cutoff):
    return x - lowpass(x, cutoff)


def sine(freq, dur, phase=0.0):
    t = t_axis(dur)
    f = np.broadcast_to(np.asarray(freq, dtype=float), t.shape)
    return np.sin(2 * np.pi * np.cumsum(f) / SR + phase)


def saw(freq, dur):
    t = t_axis(dur)
    f = np.broadcast_to(np.asarray(freq, dtype=float), t.shape)
    ph = np.cumsum(f) / SR
    return 2 * (ph - np.floor(ph + 0.5))


def norm(x, peak=0.9):
    m = np.max(np.abs(x)) + 1e-9
    return x / m * peak


def save(name, x, peak=0.9):
    x = norm(x, peak)
    data = (np.clip(x, -1, 1) * 32767).astype(np.int16)
    os.makedirs(OUT, exist_ok=True)
    with wave.open(os.path.join(OUT, name + ".wav"), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(data.tobytes())
    print("ok", name, f"{len(x) / SR:.2f}s")


def pad(x, dur):
    n = int(SR * dur)
    return np.pad(x, (0, max(0, n - len(x))))[:n]


def whoosh(dur, f0, f1, amount=1.0):
    n = noise(dur)
    sweep = np.linspace(f0, f1, len(n))
    bell = np.sin(np.linspace(0, np.pi, len(n))) ** 1.5
    return lowpass(highpass(n, 300), sweep) * bell * amount


def thump(dur, f0, f1, decay=0.12):
    return sine(np.linspace(f0, f1, int(SR * dur)), dur) * env(dur, 0.002, decay, 1.0)


def metal(dur, freqs, decay):
    x = sum(sine(f, dur, rng.uniform(0, 6)) * (1.0 / (i + 1)) for i, f in enumerate(freqs))
    return x * env(dur, 0.001, decay, 1.0)


def sfx():
    save("swing", whoosh(0.28, 700, 3500))
    save("swing_heavy", whoosh(0.45, 300, 1800) + 0.3 * thump(0.45, 90, 60, 0.3))
    save("throw", whoosh(0.2, 1500, 4500))
    save("jump", whoosh(0.18, 400, 1400) * 0.7)
    save("roll", lowpass(noise(0.38), 900) * env(0.38, 0.03, 0.2, 1.5))
    save("hit", thump(0.2, 160, 60, 0.06) + 0.6 * lowpass(noise(0.2), 2500) * env(0.2, 0.001, 0.04, 1.0))
    save("hit_heavy", thump(0.35, 120, 40, 0.12) + 0.7 * lowpass(noise(0.35), 1800) * env(0.35, 0.001, 0.08, 1.0))
    save("land", thump(0.16, 110, 50, 0.05) + 0.3 * lowpass(noise(0.16), 600) * env(0.16, 0.001, 0.05, 1.0))
    save("step", lowpass(noise(0.08), 500) * env(0.08, 0.001, 0.02, 1.0))
    save("block", metal(0.45, [523, 1307, 2131, 3389], 0.12) + 0.4 * highpass(noise(0.45), 2000) * env(0.45, 0.001, 0.015, 1.0))
    parry = metal(1.0, [880, 1763, 2793, 4100], 0.35) + 0.4 * sine(np.linspace(1200, 2400, int(SR)), 1.0) * env(1.0, 0.01, 0.3, 1.0)
    save("parry", parry)
    save("spikes", metal(0.3, [1900, 3100, 4400], 0.06) + 0.5 * highpass(noise(0.3), 3000) * env(0.3, 0.001, 0.05, 1.0))
    # Ossos chacoalhando: varios cliques curtos.
    bones = np.zeros(int(SR * 0.6))
    for _ in range(14):
        p = rng.integers(0, len(bones) - 800)
        c = highpass(noise(0.03), 1500) * env(0.03, 0.0005, 0.006, 1.0) * rng.uniform(0.4, 1.0)
        bones[p:p + len(c)] += c
    save("bones", bones + 0.4 * thump(0.6, 140, 70, 0.1))
    grunt = lowpass(saw(np.linspace(180, 110, int(SR * 0.28)), 0.28), 900) * env(0.28, 0.01, 0.12, 1.0)
    save("hurt", grunt + 0.5 * thump(0.28, 130, 60, 0.06))
    heal = np.zeros(int(SR * 1.1))
    for i, f in enumerate([523, 659, 784, 1046]):
        s = sine(f * (1 + 0.004 * np.sin(np.linspace(0, 30, int(SR * 0.8)))), 0.8) * env(0.8, 0.02, 0.35, 1.0)
        o = int(i * 0.07 * SR)
        heal[o:o + len(s)] += s
    save("heal", heal)
    souls = sine(np.linspace(880, 1320, int(SR * 0.7)), 0.7) + 0.5 * sine(np.linspace(1320, 1980, int(SR * 0.7)), 0.7)
    save("souls", souls * env(0.7, 0.03, 0.3, 1.0))
    crack = np.zeros(int(SR * 0.5))
    for _ in range(10):
        p = rng.integers(0, len(crack) - 400)
        crack[p:p + 300] += highpass(noise(300 / SR), 2000) * np.exp(-np.arange(300) / 40)
    save("fire_cast", whoosh(0.5, 200, 2500) + 0.5 * crack)
    boom = lowpass(noise(1.3), np.linspace(2500, 150, int(SR * 1.3))) * env(1.3, 0.002, 0.45, 1.0)
    save("explosion", boom + 0.9 * thump(1.3, 70, 30, 0.35))
    bf = whoosh(1.2, 150, 1200) + 0.4 * pad(crack, 1.2) + 0.3 * lowpass(noise(1.2), 400) * env(1.2, 0.2, 0.8, 1.0)
    save("bonfire", bf)
    growl_f = 62 + 6 * np.sin(np.linspace(0, 25, int(SR * 2.0)))
    growl = lowpass(saw(growl_f, 2.0) * (0.6 + 0.4 * lowpass(noise(2.0), 30) * 6), 700)
    save("roar", growl * env(2.0, 0.15, 1.2, 1.0) + 0.5 * lowpass(noise(2.0), 300) * env(2.0, 0.1, 1.0, 1.0))
    spin = np.zeros(int(SR * 0.9))
    for i in range(3):
        w = whoosh(0.28, 600, 3000)
        o = int(i * 0.25 * SR)
        spin[o:o + len(w)] += w
    save("spin", spin)
    save("slam", thump(1.1, 90, 28, 0.4) + 0.7 * lowpass(noise(1.1), np.linspace(1500, 100, int(SR * 1.1))) * env(1.1, 0.002, 0.4, 1.0))
    death = pad(metal(0.5, [400, 950, 1700], 0.08), 0.9) + 0.8 * thump(0.9, 90, 35, 0.25)
    save("death", death)
    save("ui", sine(1200, 0.06) * env(0.06, 0.001, 0.03, 1.0))
    creak = lowpass(saw(220 + 80 * np.sin(np.linspace(0, 9, int(SR * 0.6))), 0.6), 1200) * env(0.6, 0.05, 0.4, 1.0)
    save("chest", creak * 0.6 + pad(metal(0.3, [700, 1500], 0.05), 0.6))


def adsr_note(freq, dur, kind="pad"):
    n = int(SR * dur)
    if kind == "pad":
        x = saw(freq, dur) + saw(freq * 1.004, dur) + 0.5 * saw(freq * 0.5, dur)
        x = lowpass(x, 700)
        a = np.minimum(1, np.arange(n) / (SR * 0.6))
        r = np.minimum(1, (n - np.arange(n)) / (SR * 0.8))
        return x * a * r
    x = saw(freq, dur) + 0.6 * saw(freq * 2.003, dur)
    x = lowpass(x, 1100)
    return x * env(dur, 0.03, dur * 0.8, 1.2)


def music_ambient():
    dur = 24.0
    n = int(SR * dur)
    out = np.zeros(n)
    # Acordes lentos em Re menor (D - Bb - F - A).
    chords = [[73.4, 110.0, 174.6], [58.3, 87.3, 146.8], [87.3, 130.8, 220.0], [55.0, 110.0, 138.6]]
    seg = dur / len(chords)
    for i, ch in enumerate(chords):
        o = int(i * seg * SR)
        for f in ch:
            note = adsr_note(f, seg + 1.0, "pad") * 0.35
            end = min(n, o + len(note))
            out[o:end] += note[:end - o]
    # Vento.
    wind = lowpass(noise(dur), 350 + 250 * np.sin(np.linspace(0, 2 * np.pi * 3, n))) * 0.8
    out += wind
    # Loop sem emenda: crossfade do fim com o comeco.
    fade = int(SR * 1.0)
    out[:fade] = out[:fade] * np.linspace(0, 1, fade) + out[-fade:] * np.linspace(1, 0, fade)
    save("music_ambient", out[:-fade], 0.6)


def drum(kind):
    if kind == "kick":
        return thump(0.35, 110, 40, 0.12) + 0.2 * lowpass(noise(0.35), 800) * env(0.35, 0.001, 0.02, 1.0)
    if kind == "tom":
        return thump(0.4, 150, 90, 0.15) + 0.3 * lowpass(noise(0.4), 1500) * env(0.4, 0.001, 0.05, 1.0)
    return highpass(noise(0.12), 4000) * env(0.12, 0.001, 0.03, 1.0) * 0.4


def music_boss():
    bpm = 132
    beat = 60.0 / bpm
    bars = 8
    dur = bars * 4 * beat
    n = int(SR * dur)
    out = np.zeros(n)
    k, tm, hh = drum("kick"), drum("tom"), drum("hat")
    pattern = ["k", "h", "t", "h", "k", "k", "t", "h"]
    for b in range(bars * 8):
        o = int(b * beat / 2 * SR)
        s = {"k": k, "t": tm, "h": hh}[pattern[b % 8]]
        end = min(n, o + len(s))
        out[o:end] += s[:end - o]
        if b % 16 == 15:
            for j in range(4):
                oo = int((b * beat / 2 + j * beat / 8) * SR)
                e2 = min(n, oo + len(tm))
                out[oo:e2] += tm[:e2 - oo] * 0.7
    # Metais graves: Dm - Bb - C - A
    prog = [[146.8, 220.0, 293.7], [116.5, 174.6, 233.1], [130.8, 196.0, 261.6], [110.0, 164.8, 277.2]]
    for bar in range(bars):
        ch = prog[bar % 4]
        for hit in [0, 1.5, 3]:
            o = int((bar * 4 + hit) * beat * SR)
            ln = beat * (1.4 if hit < 3 else 0.9)
            for f in ch:
                note = adsr_note(f, ln, "brass") * 0.22
                end = min(n, o + len(note))
                out[o:end] += note[:end - o]
    # Pulso grave.
    bass = lowpass(saw(np.repeat([73.4, 58.3, 65.4, 55.0], n // 4 + 1)[:n], dur), 300) * 0.35
    out += bass
    save("music_boss", out, 0.7)


if __name__ == "__main__":
    sfx()
    music_ambient()
    music_boss()
