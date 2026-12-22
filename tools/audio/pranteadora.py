"""Musicas de fundo (enviadas pelo dono do projeto) e a voz da Pranteadora (Freesound, CC0).
Uso: python3 -I tools/audio/pranteadora.py <pasta das musicas> <pasta com NUMERO.ogg do Freesound> [musica|voz]
"""
import subprocess
import sys
from pathlib import Path

import numpy as np

SR = 44100
OUT = Path(__file__).resolve().parents[2] / "assets/audio"


def read(path, ch=1, af=None):
    cmd = ["ffmpeg", "-nostdin", "-v", "error", "-i", str(path)] + (["-af", af] if af else [])
    raw = subprocess.run(cmd + ["-ac", str(ch), "-ar", str(SR), "-f", "f32le", "-"], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).reshape(-1, ch).astype(np.float64)


def write(name, x, af=None, q=2):
    p = OUT / name
    ogg = name.endswith(".ogg")
    cmd = ["ffmpeg", "-nostdin", "-v", "error", "-y", "-f", "f32le", "-ar", str(SR), "-ac", str(x.shape[1]), "-i", "-"]
    cmd += ["-af", af] if af else []
    cmd += ["-map_metadata", "-1", "-fflags", "+bitexact", "-flags:a", "+bitexact"]
    cmd += ["-c:a", "libvorbis", "-q:a", str(q)] if ogg else ["-ar", "32000", "-c:a", "pcm_s16le"]
    subprocess.run(cmd + [str(p)], input=x.astype(np.float32).tobytes(), check=True)
    print(name, "%.1f s" % (len(x) / SR), "%d KB" % (p.stat().st_size // 1024), "%.1f LUFS" % lufs(x))


def lufs(x):
    e = subprocess.run(["ffmpeg", "-nostdin", "-hide_banner", "-nostats", "-f", "f32le", "-ar", str(SR), "-ac", str(x.shape[1]), "-i", "-",
                        "-af", "ebur128", "-f", "null", "-"], input=x.astype(np.float32).tobytes(), capture_output=True).stderr.decode()
    return float([l for l in e.splitlines() if l.strip().startswith("I:")][-1].split()[1])


def loop(x, sec):
    """O fim se mistura com o comeco: a emenda nao aparece."""
    n = int(sec * SR)
    k = np.linspace(0, np.pi / 2, n)[:, None]
    y = x[:-n].copy()
    y[:n] = y[:n] * np.sin(k) + x[-n:] * np.cos(k)
    return y


def speed(x, r):
    t = np.arange(0, len(x) - 1, r)
    return np.stack([np.interp(t, np.arange(len(x)), c) for c in x.T], 1)


def fade(x, a=0.004, z=0.12):
    x = x.copy()
    n, m = int(a * SR), int(z * SR)
    x[:n] *= np.linspace(0, 1, n)[:, None]
    x[-m:] *= (np.linspace(1, 0, m) ** 1.5)[:, None]
    return x


def cut(x, a, b, z=0.12):
    return fade(x[int(a * SR):int(b * SR)], z=z)


def peak(x, db):
    return x * 10 ** (db / 20) / np.abs(x).max()


def add(*xs):
    y = np.zeros((max(len(x) for x in xs), 1))
    for x in xs:
        y[:len(x)] += x
    return y


def room(x, sec=1.1, wet=0.22, seed=5):
    n = int(sec * SR)
    ir = np.random.default_rng(seed).normal(size=n) * np.exp(-np.arange(n) / SR * 6.9 / sec)
    f = np.fft.rfftfreq(n, 1 / SR)
    ir = np.fft.irfft(np.fft.rfft(ir) * ((f > 250) & (f < 4500)), n)
    m = len(x) + n
    w = np.fft.irfft(np.fft.rfft(x[:, 0], m) * np.fft.rfft(ir, m), m)[:, None]
    return np.vstack([x, np.zeros((n, 1))]) + w * wet * np.abs(x).max() / np.abs(w).max()


def music(src):
    # graves aliviados (alto-falante de celular) e trechos fortes contidos: e fundo
    af = "highpass=f=45,bass=g=-4:f=140,treble=g=1.5:f=3500,acompressor=threshold=-24dB:ratio=2.2:attack=60:release=700"
    for name, f, a, b in [("mus_sopro", "Breath in the Dark", 0.0, 168.0), ("mus_selva", "Camata da Selva", 1.0, 228.0),
                          ("mus_casa", "The House That Breathes", 0.0, 177.0)]:
        x = loop(read(src / (f + ".mp3"), 2, af)[int(a * SR):int(b * SR)], 5.0)
        x *= 10 ** ((-20.0 - lufs(x)) / 20)
        write(f"loops/{name}.ogg", np.tanh(x / 0.9) * 0.9)


def voice(src):
    g = lambda n: read(src / f"{n}.ogg", 1, "highpass=f=140")
    # choro: a mesma gravacao em dois tons (a segunda vez mais grave e lenta), emendadas em loop
    w = cut(g(449439), 0.15, 18.3, 0.02)
    a, b = peak(w, -8), peak(speed(w, 0.93), -8.5)
    n = int(1.2 * SR)
    k = np.linspace(0, 1, n)[:, None]
    y = np.vstack([a[:-n], a[-n:] * np.sqrt(1 - k) + b[:n] * np.sqrt(k), b[n:]])
    wet = room(y, 1.4, 0.25)
    wet[:len(wet) - len(y)] += wet[len(y):]
    y = loop(wet[:len(y)], 1.2)
    write("loops/pranto.ogg", y * 10 ** ((-20.0 - lufs(y)) / 20), "alimiter=limit=0.8:level=false", 3)
    # grito do susto: tres vozes juntas, a mais grave por baixo
    sh, ag, sc = g(320740), g(573096), g(671198)
    y = add(peak(cut(sh, 4.62, 6.3, 0.5), -3), peak(cut(speed(ag, 0.72), 5.2, 7.0, 0.5), -7), peak(cut(sc, 1.05, 2.6, 0.5), -8))
    write("sfx/pranto_susto_1.wav", peak(room(np.tanh(y * 1.8), 0.9, 0.2), -2))
    r = g(439518)
    put = lambda kind, xs, db=-5.0: [write(f"sfx/pranto_{kind}_{i + 1}.wav", peak(x, db)) for i, x in enumerate(xs)]
    low = lambda x: add(peak(x, -3), peak(speed(x, 0.75), -9))  # sombra grave: menos humana
    put("attack", [low(cut(r, *t)) for t in [(5.58, 6.2), (16.18, 16.62), (16.83, 17.2), (8.38, 8.72)]])
    put("pain", [low(cut(r, *t)) for t in [(10.26, 10.6), (36.81, 37.25), (33.03, 33.6)]])
    put("alert", [low(cut(sh, 0.5, 2.0, 0.4)), low(cut(g(406088), 1.0, 1.95, 0.3))])
    put("idle", [peak(cut(g(790620), 1.8, 3.4, 0.3), -8), peak(cut(g(790620), 4.6, 6.2, 0.3), -8)], -8.0)
    put("death", [room(low(speed(cut(sh, 0.7, 3.2, 1.2), 0.86)), 1.6, 0.3)])


if __name__ == "__main__":
    only = sys.argv[3] if len(sys.argv) > 3 else ""
    if only != "voz":
        music(Path(sys.argv[1]))
    if only != "musica":
        voice(Path(sys.argv[2]))
