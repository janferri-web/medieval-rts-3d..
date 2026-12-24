"""Sons da Aranha Ametista (sintese propria, sem gravacoes de terceiros) e
mascara de brilho do cristal/olhos. Uso: python3 tools/audio/aranha.py"""
import wave, sys
import numpy as np

R = 44100
OUT = "assets/audio/sfx/"
rng = np.random.default_rng(7)


def band(x, lo, hi):
    f = np.fft.rfftfreq(len(x), 1 / R)
    g = 1 / (1 + (lo / np.maximum(f, 1)) ** 4) / (1 + (f / hi) ** 4)
    return np.fft.irfft(np.fft.rfft(x) * g, len(x))


def env(n, a, d):
    t = np.arange(n) / R
    return np.minimum(t / a, 1) * np.exp(-np.maximum(t - a, 0) / d)


def noise(sec):
    return rng.standard_normal(int(sec * R))


def rattle(sec, rate, lo, hi):
    """estalos rapidos das pecas da boca"""
    n = int(sec * R)
    x = np.zeros(n)
    t = 0.0
    while t < sec - 0.02:
        i = int(t * R)
        m = min(n - i, 700)
        x[i:i + m] += rng.standard_normal(m) * np.exp(-np.arange(m) / 90) * rng.uniform(0.4, 1)
        t += rng.uniform(0.6, 1.4) / rate
    return band(x, lo, hi)


def hiss(sec, a, d, lo=1800, hi=7500):
    return band(noise(sec), lo, hi) * env(int(sec * R), a, d)


def growl(sec, f0, f1, a, d):
    n = int(sec * R)
    f = np.linspace(f0, f1, n) * (1 + 0.05 * band(noise(sec), 5, 40) * 6)
    ph = np.cumsum(2 * np.pi * f / R)
    x = np.sign(np.sin(ph)) * 0.5 + np.sin(ph * 2.01) * 0.4
    return band(x * (1 + band(noise(sec), 20, 90) * 3), 90, 2400) * env(n, a, d)


def mix(*parts):
    n = max(len(p) for p in parts)
    x = np.zeros(n)
    for p in parts:
        x[:len(p)] += p / (np.abs(p).max() + 1e-9)
    return x


def save(name, x, peak=0.8):
    x = x / np.abs(x).max() * peak
    k = int(0.02 * R)
    x[-k:] *= np.linspace(1, 0, k)
    with wave.open(OUT + name + ".wav", "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(R)
        w.writeframes((x * 32767).astype("<i2").tobytes())


for i in range(1, 4):
    v = 1 + 0.1 * (i - 2)
    save(f"aranha_attack_{i}", mix(hiss(.5, .03, .14), rattle(.45, 45 * v, 900, 5000) * 1, growl(.5, 130 * v, 80, .03, .16)))
    save(f"aranha_pain_{i}", mix(hiss(.4, .01, .1, 2200, 9000), growl(.4, 420 * v, 180, .01, .1)))
    save(f"aranha_idle_{i}", mix(rattle(.9, 22 * v, 1200, 6000), hiss(.9, .3, .25) * 1))
    save(f"teia_{i}", mix(hiss(.35, .005, .07, 700, 5200), band(noise(.35), 100, 500) * env(int(.35 * R), .003, .05)))
    x = np.zeros(int(.9 * R))
    for f in rng.uniform(1700, 6200, 9):  # pedacos de vidro
        s = int(rng.uniform(0, .12) * R); t = np.arange(len(x) - s) / R
        x[s:] += np.sin(2 * np.pi * f * t) * np.exp(-t / rng.uniform(.05, .22)) * rng.uniform(.3, 1)
    save(f"cristal_{i}", mix(x, hiss(.5, .002, .06, 1500, 9000), growl(.5, 90, 45, .004, .12)))
for i in range(1, 3):
    save(f"aranha_alert_{i}", mix(hiss(1.5, .12, .5), rattle(1.4, 60, 700, 5000), growl(1.5, 95 + 20 * i, 60, .15, .5), growl(1.2, 620, 240, .08, .35)))
save("aranha_death_1", mix(hiss(2.0, .05, .6), growl(2.0, 520, 60, .03, .7), rattle(1.8, 30, 700, 4500)))
save("veneno_1", mix(hiss(.7, .02, .2, 500, 2600), rattle(.7, 30, 300, 1500)))
save("veneno_2", mix(hiss(.7, .02, .2, 400, 2200), rattle(.7, 24, 250, 1300)))
