"""Pecas de sintese de som usadas por aranha.py e pesca.py."""
import wave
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
