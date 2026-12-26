"""Sons da Mamba-negra e do veneno (sintese propria). Uso: python3 tools/audio/mamba.py"""
import os, sys
sys.path.insert(0, os.path.dirname(__file__))
from sintese import *  # noqa


def bubbles(sec, n, lo, hi):
    """estouros: cada bolha e um tom curto que sobe"""
    x = np.zeros(int(sec * R))
    for _ in range(n):
        i = int(rng.uniform(0, sec * .8) * R); m = min(len(x) - i, int(rng.uniform(.02, .06) * R))
        t = np.arange(m) / R
        f = rng.uniform(lo, hi)
        x[i:i + m] += np.sin(2 * np.pi * (f * t + f * 6 * t ** 2)) * np.exp(-t / .014) * rng.uniform(.3, 1)
    return x


def cut(sec, f0, f1, width, a, d):
    n = int(sec * R); t = np.arange(n) / R
    ph = np.cumsum(2 * np.pi * np.geomspace(f0, f1, n) / R)
    return (band(noise(sec), 1, width) * np.cos(ph) + band(noise(sec), 1, width) * np.sin(ph)) * env(n, a, d)


for i in (1, 2):
    v = 1 + .10 * (i - 1.5)
    # silvo longo que treme e fecha num sopro
    n = int(1.2 * R); t = np.arange(n) / R
    save(f"mamba_silvo_{i}", mix(hiss(1.2, .05, .42, 2600 * v, 9000) * (.8 + .2 * np.sin(2 * np.pi * 31 * t)), hiss(1.2, .02, .10, 1200, 5000), growl(1.2, 210 * v, 120, .03, .18)), .85)
    save(f"mamba_corte_{i}", mix(cut(.26, 700 * v, 3400, 500, .035, .05), hiss(.26, .02, .06, 3000, 10000)), .8)
    save(f"peconha_cospe_{i}", mix(cut(.24, 1500 * v, 420, 420, .008, .05), bubbles(.24, 5, 300, 800)), .8)
    save(f"peconha_ferve_{i}", mix(bubbles(1.0, 34, 260 * v, 1300), hiss(1.0, .01, .30, 2500, 8000)), .7)
    save(f"peconha_choque_{i}", mix(band(noise(.6), 120, 900) * env(int(.6 * R), .004, .09), bubbles(.6, 26, 400, 2000 * v), growl(.6, 90 * v, 45, .004, .16), hiss(.6, .01, .2, 3000, 9000)), .9)
