"""Sons do cavalo: gravacoes CC0 do Freesound recortadas, mais um baque proprio nos
cascos. Uso: python3 tools/audio/cavalo.py <pasta com 437110.wav, 437111.wav, 564628.wav, 481831.wav>"""
import importlib.util
import sys
import wave
import numpy as np

spec = importlib.util.spec_from_file_location("base", "tools/audio/sintese.py")
s = importlib.util.module_from_spec(spec); spec.loader.exec_module(s)
R = s.R


def load(i):
    w = wave.open(f"{sys.argv[1]}/{i}.wav")
    return np.frombuffer(w.readframes(w.getnframes()), np.int16) / 32768


def cut(x, a, b, fade=.04):
    y = x[int(a * R):int(b * R)].copy()
    n = int(.006 * R); m = int(fade * R)
    y[:n] *= np.linspace(0, 1, n); y[-m:] *= np.linspace(1, 0, m)
    return y


n = load(437110)
s.save("relincho_1", s.band(cut(n, 10.95, 12.65, .25), 180, 9000), .8)
s.save("relincho_2", s.band(cut(n, .15, .62, .15), 180, 9000), .75)
b = load(437111)
for i, (p, q) in enumerate([(.45, 1.45), (4.4, 5.2), (8.1, 8.75)], 1):
    s.save(f"bufo_{i}", s.band(cut(b, p, q, .15), 70, 8000), .75)
# cascos: as batidas mais limpas do galope, com o peso do corpo por baixo
g = load(564628)
k = int(.004 * R); e = np.sqrt(np.convolve(g ** 2, np.ones(k) / k, "same"))
hits = []
order = np.argsort(-(e[int(.02 * R):-int(.2 * R)] - e[:-int(.22 * R)] * 1.5))
for i in order[::1]:
    t = i / R
    if .2 < t < 11 and all(abs(t - h) > .19 for h in hits): hits.append(t)
    if len(hits) == 5: break
for i, t in enumerate(hits, 1):
    hit = s.band(cut(g, t + .008, t + .15, .07), 120, 5200)
    n_ = int(.2 * R); tt = np.arange(n_) / R
    thud = np.sin(2 * np.pi * (78 * tt - 90 * tt * tt)) * np.exp(-tt / .035) * np.minimum(tt / .003, 1)
    s.save(f"casco_{i}", s.mix(hit, thud * .9), .8)
c = load(481831)
for i, (p, q) in enumerate([(1.35, 1.95), (2.9, 3.5), (3.5, 4.1)], 1):
    s.save(f"sela_{i}", s.band(cut(c, p, q, .2), 150, 7000), .7)
