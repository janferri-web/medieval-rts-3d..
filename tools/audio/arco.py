"""Sons do arco (yumi): sintese propria, sem gravacoes. Uso: python3 tools/audio/arco.py"""
import importlib.util
import numpy as np

spec = importlib.util.spec_from_file_location("base", "tools/audio/sintese.py")
s = importlib.util.module_from_spec(spec); spec.loader.exec_module(s)
R = s.R
g = np.random.default_rng(7)


def pluck(f, sec, damp, seed):
    """Corda dedilhada (Karplus-Strong), abafada como a de um arco."""
    r = np.random.default_rng(seed); n = int(R / f); buf = r.uniform(-1, 1, n); out = np.zeros(int(sec * R))
    for i in range(len(out)):
        out[i] = buf[i % n]; buf[i % n] = damp * .5 * (buf[i % n] + buf[(i + 1) % n])
    return out


for i in range(1, 4):  # solta: estalo da corda, vibracao dos bracos do arco e o sopro da flecha
    sec = .55; t = np.arange(int(sec * R)) / R
    cord = pluck(118 + 9 * i, sec, .972, i) * np.exp(-t / .07)
    wood = sum(np.sin(2 * np.pi * f * t + p) * np.exp(-t / d) for f, p, d in [(186 + 6 * i, 0, .05), (411, 1, .03), (742 + 20 * i, 2, .016)]) * .4
    snap = s.band(g.normal(0, 1, len(t)) * np.exp(-t / .004), 900, 9000)
    air = s.band(g.normal(0, 1, len(t)), 1400, 7000) * np.exp(-((t - .06) / .055) ** 2) * .30
    s.save(f"arco_solta_{i}", s.band(cord * .8 + wood + snap * .5 + air, 80, 10000), .8)
for i in range(1, 4):  # puxa: rangido de madeira e couro, estalinhos cada vez mais juntos
    sec = .62; t = np.arange(int(sec * R)) / R; x = np.zeros(len(t)); at = .02
    while at < .56:
        j = int(at * R); m = int(.02 * R); tt = np.arange(m) / R
        f = g.uniform(520, 900) * (1 + .5 * at)
        x[j:j + m] += np.sin(2 * np.pi * f * tt) * np.exp(-tt / .0035) * g.uniform(.3, 1) * (.4 + at)
        at += g.uniform(.008, .03) * (1.3 - at)
    rub = s.band(g.normal(0, 1, len(t)), 300, 2600) * np.sin(np.pi * t / sec) ** 2 * .10
    s.save(f"arco_puxa_{i}", s.band(x + rub, 200, 6000), .6)
