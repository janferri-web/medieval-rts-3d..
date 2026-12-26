"""Sons das cobras de invocacao (sintese propria). Uso: python3 tools/audio/cobra.py"""
import os, sys
sys.path.insert(0, os.path.dirname(__file__))
from sintese import *  # noqa


def rumble(sec, lo, hi, a, d):
    return band(noise(sec), lo, hi) * env(int(sec * R), a, d)


def rocks(sec, n, lo=300, hi=3500):
    x = np.zeros(int(sec * R))
    for _ in range(n):
        i = int(rng.uniform(0, sec * .75) * R); m = min(len(x) - i, int(rng.uniform(.02, .07) * R))
        x[i:i + m] += rng.standard_normal(m) * np.exp(-np.arange(m) / (m / 5)) * rng.uniform(.3, 1)
    return band(x, lo, hi)


def sweep(sec, f0, f1, width, a, d):
    """ar cortado: ruido numa faixa que sobe ou desce"""
    n = int(sec * R); t = np.arange(n) / R
    f = np.geomspace(f0, f1, n)
    ph = np.cumsum(2 * np.pi * f / R)
    lowp = band(noise(sec), 1, width)
    q = band(noise(sec), 1, width)
    return (lowp * np.cos(ph) + q * np.sin(ph)) * env(n, a, d)


for i in (1, 2):
    v = 1 + .08 * (i - 1.5)
    save(f"cobra_surge_{i}", mix(rumble(2.2, 25, 160, .12, .8) * 1.0, rumble(2.2, 60, 500, .04, .45), rocks(2.2, 46), hiss(2.0, .25, .5, 900, 6000)), .9)
    r = growl(1.7, 78 * v, 44, .10, .55)
    save(f"cobra_rugido_{i}", mix(r, r, hiss(1.7, .06, .55, 1500, 8000), growl(1.3, 190 * v, 90, .06, .35), rumble(1.7, 30, 120, .05, .6)), .9)
    save(f"cobra_bote_{i}", mix(sweep(.42, 260 * v, 1500, 260, .10, .09), hiss(.42, .03, .12, 2200, 9000), growl(.42, 120 * v, 70, .02, .12)))
    x = np.zeros(int(.35 * R)); m = int(.012 * R)
    x[:m] += rng.standard_normal(m) * np.linspace(1, 0, m)
    x[int(.018 * R):int(.018 * R) + m] += rng.standard_normal(m) * np.linspace(.7, 0, m)
    save(f"cobra_morde_{i}", mix(band(x, 500, 5000), growl(.35, 150 * v, 55, .003, .07), rumble(.35, 200, 1400, .004, .05)))
    # couro esticando: estalos lentos dentro de um gemido grave
    save(f"cobra_aperta_{i}", mix(rattle(.75, 34 * v, 180, 1500), growl(.75, 62 * v, 50, .12, .3), band(noise(.75), 250, 1100) * env(int(.75 * R), .2, .2)))
    x = np.zeros(int(.7 * R))
    for k, t0 in enumerate((0, .035, .06, .11)):
        s = int(t0 * R); t = np.arange(len(x) - s) / R
        x[s:] += (np.sin(2 * np.pi * rng.uniform(500, 1500) * t) * np.exp(-t / .012) + rng.standard_normal(len(t)) * np.exp(-t / .006)) * rng.uniform(.5, 1)
    save(f"cobra_quebra_{i}", mix(x, x, growl(.7, 80, 34, .003, .16), rumble(.7, 40, 220, .003, .18)), .95)
    n = int(2.6 * R); t = np.arange(n) / R
    w = .55 + .45 * np.sin(2 * np.pi * (3.0 * t + .5 * t ** 2))
    save(f"cobra_rolo_{i}", mix(rumble(2.6, 35, 240, .35, 1.6) * w, sweep(2.6, 180, 420, 200, .5, 1.6) * w, rocks(2.6, 60, 400, 2600)), .9)
    save(f"cobra_chicote_{i}", mix(sweep(.5, 180, 900 * v, 200, .16, .08), rumble(.5, 60, 300, .15, .12)))
