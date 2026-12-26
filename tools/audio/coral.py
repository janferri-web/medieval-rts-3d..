"""Sons da Cobra-coral (sintese propria). Uso: python3 tools/audio/coral.py"""
import os, sys
sys.path.insert(0, os.path.dirname(__file__))
from sintese import *  # noqa


def ticks(sec, f0, f1, lo, hi, a, d):
    """guizo: estalos secos que aceleram de f0 a f1 por segundo"""
    n = int(sec * R); x = np.zeros(n); p = 0.0
    while p < sec - .02:
        i = int(p * R); m = min(n - i, int(.018 * R))
        x[i:i + m] += band(noise(.018), lo, hi)[:m] * np.exp(-np.arange(m) / R / .004) * rng.uniform(.6, 1)
        p += 1 / (f0 + (f1 - f0) * p / sec) * rng.uniform(.9, 1.1)
    return x * env(n, a, d)


for i in (1, 2):
    v = 1 + .10 * (i - 1.5)
    save(f"coral_guizo_{i}", mix(ticks(.95, 26, 60, 2200 * v, 9000, .05, .55) * 1.4, hiss(.95, .04, .28, 3200 * v, 10000) * .7, growl(.95, 260 * v, 170, .03, .14) * .6), .85)
    # cinco furos no chao, um atras do outro, com silvos finos
    n = int(1.1 * R); x = np.zeros(n)
    for k in range(5):
        j = int(k * .09 * R)
        for y in (band(noise(.35), 90, 700) * env(int(.35 * R), .004, .07) * 1.2, hiss(.45, .03, .12, 4200 * v * (1 + .08 * k), 11000) * .5):
            m = min(len(y), n - j); x[j:j + m] += y[:m]
    save(f"coral_ninhada_{i}", x, .85)
    n = int(2.6 * R); t = np.arange(n) / R
    turn = (.55 + .45 * np.sin(2 * np.pi * 3.8 * v * t)) ** 2  # uma batida por volta
    save(f"coral_roda_{i}", mix(band(noise(2.6), 140, 900) * turn, ticks(2.6, 30, 42, 1500, 6000, .05, 3) * .35, band(noise(2.6), 900, 3200) * turn * .3) * np.minimum(1, t / .12) * np.clip((2.6 - t) / .5, 0, 1), .75)
