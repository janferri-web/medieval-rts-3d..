"""Sons da pesca debaixo d'agua (sintese propria). Uso: python3 tools/audio/pesca.py"""
import importlib.util
import numpy as np

spec = importlib.util.spec_from_file_location("base", "tools/audio/sintese.py")
s = importlib.util.module_from_spec(spec); spec.loader.exec_module(s)
R = s.R


def bubbles(sec, n, lo, hi):
    x = np.zeros(int(sec * R))
    for _ in range(n):
        i = int(s.rng.uniform(0, sec * .7) * R)
        t = np.arange(min(len(x) - i, int(.09 * R))) / R
        f = s.rng.uniform(lo, hi)
        x[i:i + len(t)] += np.sin(2 * np.pi * (f * t + f * 2.4 * t * t)) * np.exp(-t / .022) * s.rng.uniform(.3, 1)
    return x


for i in range(1, 4):
    s.save(f"estocada_{i}", s.mix(s.band(s.noise(.4), 90, 850) * s.env(int(.4 * R), .03, .09), bubbles(.5, 9, 500, 1300) * 1) , .8)
    s.save(f"fisgou_{i}", s.mix(s.band(s.noise(.25), 60, 1400) * s.env(int(.25 * R), .002, .035), s.growl(.3, 110, 60, .003, .06), bubbles(.8, 16, 420, 1500)), .8)
