"""Sons da forja e das moedas: sintese propria, sem gravacoes. Uso: python3 tools/audio/forja.py"""
import importlib.util
import numpy as np

spec = importlib.util.spec_from_file_location("base", "tools/audio/sintese.py")
s = importlib.util.module_from_spec(spec); spec.loader.exec_module(s)
R = s.R
g = np.random.default_rng(11)


def ring(parts, t):
    return sum(a * np.sin(2 * np.pi * f * t + p) * np.exp(-t / d) for f, a, d, p in parts)


for i in range(1, 5):  # martelo na bigorna: pancada surda do ferro quente e o canto da bigorna
    sec = 1.1; t = np.arange(int(sec * R)) / R; k = 1 + .012 * i
    bell = ring([(1480 * k, .5, .30, 0), (2310 * k, .42, .22, 1), (3270 * k, .3, .16, 2), (4680 * k, .22, .10, .5), (6120 * k, .12, .06, 1.5), (742 * k, .22, .12, .3)], t)
    thud = ring([(165, 1.0, .035, 0), (92, .8, .05, .4)], t)
    hit = s.band(g.normal(0, 1, len(t)) * np.exp(-t / .006), 700, 9000)
    s.save(f"martelo_{i}", s.band(bell * .55 + thud * .9 + hit * .8, 60, 11000), .8)
for i in range(1, 4):  # moedas: dois ou tres tinidos curtos
    sec = .42; t = np.arange(int(sec * R)) / R; x = np.zeros(len(t)); at = 0
    for n in range(3):
        j = int(at * R); tt = t[:len(t) - j]; f = g.uniform(3600, 5200)
        x[j:] += ring([(f, .6, .06, 0), (f * 1.53, .4, .045, 1), (f * 2.3, .2, .02, 2)], tt) * (1 - .25 * n)
        at += g.uniform(.035, .08)
    s.save(f"moeda_{i}", s.band(x, 1500, 14000), .55)
sec = 1.0; t = np.arange(int(sec * R)) / R  # ferro quente na agua
s.save("tempera_1", s.band(g.normal(0, 1, len(t)), 1800, 9000) * np.minimum(t / .03, 1) * np.exp(-t / .32), .6)
for i in range(1, 3):  # fole
    sec = 1.3; t = np.arange(int(sec * R)) / R
    s.save(f"fole_{i}", s.band(g.normal(0, 1, len(t)), 160, 1100 + 200 * i) * np.sin(np.pi * np.minimum(t / 1.2, 1)) ** 2, .5)
