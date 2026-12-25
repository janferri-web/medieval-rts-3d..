"""Moedas caindo na mesa (sintese propria). Uso: python3 tools/audio/moedas.py"""
import importlib.util
import numpy as np

spec = importlib.util.spec_from_file_location("base", "tools/audio/sintese.py")
s = importlib.util.module_from_spec(spec); spec.loader.exec_module(s)
R = s.R


def coin(f, sec=.34):
    """Um disco de metal: parciais que nao sao multiplos, com o agudo morrendo antes."""
    t = np.arange(int(sec * R)) / R
    x = np.zeros(len(t))
    for k, a, d in ((1, 1, .085), (1.52, .7, .06), (2.31, .5, .04), (2.94, .35, .028), (4.1, .2, .016)):
        x += a * np.sin(2 * np.pi * f * k * t + s.rng.uniform(0, 6)) * np.exp(-t / d)
    return x * np.minimum(t / .0006, 1)


def spill(n, sec):
    x = np.zeros(int((sec + .5) * R))
    at = 0.0
    for i in range(n):
        c = coin(s.rng.uniform(2500, 4300)) * s.rng.uniform(.45, 1)
        k = int(at * R)
        x[k:k + len(c)] += c[:len(x) - k]
        at += s.rng.uniform(.35, 1.3) * sec / n
        if at > sec:
            break
    return x


for i, (n, sec) in enumerate(((5, .3), (6, .34), (7, .38)), 1):
    s.save(f"moedas_{i}", spill(n, sec), .7)
