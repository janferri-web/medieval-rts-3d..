"""Sons do Torneio dos Tres Sinos, sintetizados do zero (nenhuma gravacao):
sino de bronze, torcida (vozes por formantes e palmas) e o aro da Voz do Sino.
Uso: python tools/audio/torneio.py   (numpy, scipy, soundfile)"""
import numpy as np, soundfile as sf
from scipy.signal import lfilter, butter, sosfilt
SR = 32000
OUT = "assets/audio/"
rng = np.random.default_rng(16)

def bp(x, lo, hi, o=2):
    return sosfilt(butter(o, [lo, min(hi, SR / 2 - 100)], "band", fs=SR, output="sos"), x)

def save(path, x, peak=0.8):
    x = x - x.mean()
    x = x / np.abs(x).max() * peak
    n = int(0.004 * SR)
    if "loops" not in path:
        x[:n] *= np.linspace(0, 1, n)
        m = int(0.05 * SR); x[-m:] *= np.linspace(1, 0, m)
    # em pedacos: o codificador vorbis do libsndfile quebra com blocos grandes
    with sf.SoundFile(OUT + path, "w", SR, 1, format="OGG", subtype="VORBIS") as f:
        for i in range(0, len(x), 4096):
            f.write(x[i:i + 4096])

def bell(f0, dur, k):
    t = np.arange(int(dur * SR)) / SR
    x = np.zeros_like(t)
    # zumbido, prima, terca menor, quinta, nominal e as de cima
    for r, a, d in [(0.5, .55, 1.0), (1, .8, .75), (1.19, .6, .6), (1.51, .3, .45), (2.0, 1.0, .5), (2.52, .35, .3), (3.01, .4, .24), (4.17, .28, .15), (5.43, .2, .1), (6.8, .13, .07)]:
        f = f0 * r * (1 + rng.uniform(-.002, .002))
        for beat in (0, rng.uniform(.4, 1.1)):  # cada parcial bate consigo mesma
            x += a * .5 * np.sin(2 * np.pi * (f + beat) * t + rng.uniform(0, 6)) * np.exp(-t / (d * dur * .38))
    hit = bp(rng.normal(size=len(t)), 900, 5200) * np.exp(-t / .012) * 1.6
    return x + hit * k

def tract(src, fs, bw):
    y = np.zeros_like(src)
    for f, b, g in zip(fs, bw, (1, .75, .4, .22)):
        r = np.exp(-np.pi * b / SR); w = 2 * np.pi * f / SR
        y += g * lfilter([1 - r], [1, -2 * r * np.cos(w), r * r], src)
    return y

VOWEL = {"a": (760, 1250, 2550, 3500), "e": (480, 1850, 2550, 3500), "o": (500, 900, 2450, 3300), "u": (340, 800, 2300, 3300)}
def voice(dur, pitch, vowel, contour, breath=.12, rough=.02):
    n = int(dur * SR); t = np.linspace(0, 1, n)
    f = pitch * np.interp(t, *contour) * (1 + .012 * np.sin(2 * np.pi * rng.uniform(4, 6) * t * dur + rng.uniform(0, 6)))
    f *= 1 + rough * lfilter([.02], [1, -.98], rng.normal(size=n))
    ph = np.cumsum(f) / SR + rng.uniform()
    p = ph % 1
    g = np.where(p < .6, np.sin(np.pi * p / .6) ** 2, 0)  # sopro da glote
    g = np.diff(g, prepend=0) * 14 + breath * rng.normal(size=n) * (.3 + g)
    k = rng.uniform(.94, 1.06) * (1.12 if pitch > 190 else 1)
    v1 = VOWEL[vowel[0]]; y = tract(g, [q * k for q in v1], (90, 110, 160, 220))
    if len(vowel) > 1:
        y2 = tract(g, [q * k for q in VOWEL[vowel[1]]], (90, 110, 160, 220))
        m = np.clip((t - .25) / .3, 0, 1); y = y * (1 - m) + y2 * m
    return y / (np.abs(y).max() + 1e-9)

def crowd(dur, n, vowels, contour, att, rel, spread, lens=(.6, 1.0)):
    x = np.zeros(int((dur + .6) * SR))
    for _ in range(n):
        d = dur * rng.uniform(*lens)
        y = voice(d, rng.choice([rng.uniform(105, 170), rng.uniform(190, 290)]), vowels[rng.integers(len(vowels))], contour)
        m = len(y); e = np.minimum(np.linspace(0, 1, m) / att, 1) * np.minimum(np.linspace(1, 0, m) / rel, 1)
        y = y * e ** 1.2 * rng.uniform(.4, 1)
        far = rng.uniform(1800, 6000)  # quem esta longe perde o agudo
        y = lfilter([1 - np.exp(-2 * np.pi * far / SR)], [1, -np.exp(-2 * np.pi * far / SR)], y)
        i = int(rng.exponential(spread) * SR); i = min(i, len(x) - m - 1) if len(x) > m + 1 else 0
        x[max(i, 0):max(i, 0) + m] += y[:len(x) - max(i, 0)]
    return room(x)

def room(x):  # muro redondo: reflexos curtos
    y = x.copy()
    for d, g in [(.019, .35), (.031, .3), (.047, .24), (.071, .18), (.103, .12), (.149, .08)]:
        k = int(d * SR); y[k:] += g * x[:-k]
    return y

def claps(dur, n, rate=4.2):
    x = np.zeros(int((dur + .3) * SR))
    for _ in range(n):
        r = rate * rng.uniform(.8, 1.25); t = rng.uniform(0, .35); stop = dur * rng.uniform(.55, 1)
        fc = rng.uniform(900, 2100); g = rng.uniform(.35, 1)
        while t < stop:
            m = int(.03 * SR); e = np.exp(-np.arange(m) / (rng.uniform(.004, .008) * SR))
            c = bp(rng.normal(size=m), fc * .7, fc * 1.7) * e * g * min(1, (stop - t) * 2.5)
            i = int(t * SR); x[i:i + m] += c[:len(x) - i]
            t += rng.normal(1 / r, .012)
    return room(x)

for i, f in enumerate((262, 260)):
    save(f"sfx/sino_arena_{i+1}.ogg", bell(f, 4.6, 1.0), .85)
up = ([0, .2, .7, 1], [.9, 1.25, 1.2, .95]); ooh = ([0, .3, 1], [1.05, 1.15, .8]); down = ([0, .15, 1], [1.1, 1.2, .72])
for i in range(3):
    save(f"sfx/torcida_viva_{i+1}.ogg", crowd(1.9, 26, ["e", "a", "ea", "e"], up, .08, .5, .12), .8)
    save(f"sfx/torcida_oh_{i+1}.ogg", crowd(1.15, 16, ["o", "uo", "o"], ooh, .12, .6, .07), .7)
    save(f"sfx/torcida_ai_{i+1}.ogg", crowd(.8, 12, ["u", "o", "a"], down, .05, .7, .05), .6)
for i in range(2):
    save(f"sfx/torcida_palmas_{i+1}.ogg", claps(2.6, 22), .6)
    x = crowd(3.4, 34, ["e", "a", "ea", "o"], up, .06, .4, .5, (.35, .75)); c = claps(3.6, 26)
    n = min(len(x), len(c)); save(f"sfx/torcida_festa_{i+1}.ogg", x[:n] / np.abs(x).max() + .8 * c[:n] / np.abs(c).max(), .85)
# murmurio: conversa sem palavras, em volta fechada
L = int(11 * SR); X = np.zeros(L)
for _ in range(210):
    d = rng.uniform(.12, .4); p = rng.choice([rng.uniform(95, 150), rng.uniform(175, 240)])
    y = voice(d, p, ["a", "e", "o", "u", "oa", "eo"][rng.integers(6)], ([0, .4, 1], [1, rng.uniform(.95, 1.15), .88]), .2)
    e = np.sin(np.linspace(0, np.pi, len(y))) ** .8
    y = y * e * rng.uniform(.15, .8); fc = rng.uniform(500, 1700)
    y = lfilter([1 - np.exp(-2 * np.pi * fc / SR)], [1, -np.exp(-2 * np.pi * fc / SR)], y)
    i = rng.integers(L); idx = (np.arange(len(y)) + i) % L; X[idx] += y
Y = X.copy()
for d, g in [(.023, .4), (.041, .3), (.077, .25), (.131, .15)]:
    Y += g * np.roll(X, int(d * SR))
save("loops/torcida.ogg", Y, .5)
t = np.arange(int(1.5 * SR)) / SR  # aro discreto ao desembainhar
r = sum(a * np.sin(2 * np.pi * f * t) * np.exp(-t / d) for f, a, d in [(1046, .5, .5), (2093, 1, .35), (2512, .4, .25), (3140, .5, .2), (4390, .3, .1)])
save("sfx/sino_bainha_1.ogg", r + bp(rng.normal(size=len(t)), 3000, 9000) * np.exp(-t / .05) * .5, .5)
