#!/usr/bin/env python3
"""Segunda leva de sons (Val Cinerea). Roda depois do pack.py.

Uso: python3 -I cinerea.py <kit extraido> <pacotes antigos> <pacotes novos> <assets/audio>
1. Copia os arquivos aprovados do kit sem mudar um byte (confere o SHA-256) e
   escreve assets/audio/cinerea.csv com a procedencia de cada um.
2. Faz com gravacoes CC0 o que faltava no kit: vozes por inimigo, avisos,
   galhos, pedras, portas, agua do lago e da fonte.
Fontes e autores: assets/audio/CREDITOS.md
"""
import csv
import hashlib
import json
import os
import shutil
import sys

KIT, OLD, NEW, OUT = sys.argv[1:5]
here = os.path.dirname(os.path.abspath(__file__))
code = open(os.path.join(here, "pack.py")).read().split("# ---", 1)[0]
sys.argv = ["pack.py", OLD, OUT]
exec(compile(code, "pack.py", "exec"))
W = OUT + "/sfx/"
REF = -15.0  # volume percebido (50 ms) dos arquivos do kit; os novos seguem o mesmo

# ------------------------------------------------------------------ 1. kit
USE = ("lady_in lady_out gate_drop gate_hit gate_open gate_lock church scare swing heavy parry slam gong victory "
       "body kunai shuriken kamai fury splash step_wet cloth ghost bridge_creak ui_accept ui_back ui_deny "
       "ui_equip pier_reply chapel_reply tension").split()
rows = []
for o in json.load(open(KIT + "/origens.json")):
    if o["id"] not in USE:
        continue
    src = f"{KIT}/{o['file']}"
    raw = open(src, "rb").read()
    assert hashlib.sha256(raw).hexdigest() == o["sha256"], src
    n = int(o["file"].rsplit("_", 1)[1].split(".")[0])
    dst = "loops/tension.ogg" if o["id"] == "tension" else f"sfx/{o['id']}_{n}.wav"
    shutil.copyfile(src, f"{OUT}/{dst}")
    rows.append([dst, o["author"], o["original"], o["source"], o["license"], o["edit"], o["sha256"]])
with open(OUT + "/cinerea.csv", "w", newline="") as f:
    w = csv.writer(f)
    w.writerow(["arquivo", "autor", "original", "fonte", "licenca", "edicao", "sha256"])
    w.writerows(sorted(rows))
print("kit:", len(rows), "arquivos")


# ------------------------------------------------------------------ 2. lacunas
def kw(x):
    """Peso aproximado do ouvido (corta grave, realca agudo)."""
    f = np.fft.rfftfreq(len(x), 1 / SR)
    g = (f / 60) ** 2 / (1 + (f / 60) ** 2) * (1 + 0.585 * (f / 1500) ** 2 / (1 + (f / 1500) ** 2))
    return np.fft.irfft(np.fft.rfft(x[:, 0]) * g, len(x))


def band(x, lo=0.0, hi=20000.0):
    f = np.fft.rfftfreq(len(x), 1 / SR)
    g = (1 / (1 + (lo / np.maximum(f, 1)) ** 4)) * (1 / (1 + (f / hi) ** 4))
    return np.stack([np.fft.irfft(np.fft.rfft(c) * g, len(x)) for c in x.T], 1)


def norm(x, peak=-6.0):
    """Mesmo volume percebido do kit, sem passar do pico dele."""
    k = kw(x)
    m = max(1, len(k) // 441)
    e = np.sqrt(np.convolve(np.add.reduceat(k[:m * 441] ** 2, np.arange(0, m * 441, 441)) / 441, np.ones(5) / 5).max())
    x = x * 10 ** (REF / 20) / max(e, 1e-6)
    top = 10 ** (peak / 20)
    p = np.abs(x).max()
    return x if p <= top else np.tanh(x / top) * top if p < top * 2.5 else x * top / p


def slow(x, k):
    """Toca mais devagar e mais grave (k < 1)."""
    t = np.arange(0, len(x) - 1, k)
    return np.interp(t, np.arange(len(x)), x[:, 0])[:, None]


def room(x, sec, wet, seed=3, lo=250.0, hi=5000.0, pre=0.018):
    """Eco de patio de pedra, para a cauda nao morrer cortada."""
    r = np.random.default_rng(seed)
    n = int(sec * SR)
    ir = r.standard_normal(n) * 10 ** (-3 * np.arange(n) / n)
    m = len(x) + n + int(pre * SR)
    y = np.fft.irfft(np.fft.rfft(x[:, 0], m) * np.fft.rfft(np.pad(ir, (int(pre * SR), 0)), m), m)
    y = band(y[:, None], lo, hi)
    y *= wet * np.abs(x).max() / max(np.abs(y).max(), 1e-6)
    y[:len(x)] += x
    return y


def put(name, xs, peak=-6.0, tail=0.03, th=0.02, reverb=None):
    for i, x in enumerate(xs):
        x = trim(x - x.mean(0), th)
        if reverb:
            x = room(x, *reverb, seed=i + 3)
        x = fades(norm(x, peak), 0.002, tail)
        raw = np.clip(x, -1, 1).astype(np.float32).tobytes()
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(SR), "-ac", "1", "-i", "-",
                        "-c:a", "pcm_s16le", f"{W}{name}_{i + 1}.wav"], input=raw, check=True)
    print(name, len(xs), "%.1f-%.1fs" % (min(len(x) for x in xs) / SR, max(len(x) for x in xs) / SR))


def cr(*names):
    """Banco de criaturas do rubberduck (1 e 2)."""
    out = []
    for n in names:
        p = [q for d in ("crea", "crea2") for q in glob.glob(f"{NEW}/{d}/x/**/{n}.ogg", recursive=True)]
        out.append(read(p[0]))
    return out


def one(pat, base=None):
    return read(sorted(glob.glob(f"{base or OLD}/{pat}", recursive=True))[0])


Z = [one(f"zombies/x/zombies/zombie-{i}.wav") for i in range(1, 25)]
Y = [one(f"voice/x/*/zombieYell{i}.wav") for i in range(1, 11)]
D = [one(f"voice/x/*/zombieDeath{i}.wav") for i in range(1, 5)]
G = takes(one("fs/847400.ogg"), 0.08, 0.3, 0.6, 5.0) + [one(f"undead/x/**/undead-{i}.ogg") for i in range(1, 5)]
M = takes(one("male/*.wav"), 0.08, 0.2, 0.15, 4.0)
F = takes(one("female/*_1.ogg"), 0.1, 0.2, 0.2, 3.0)


def z(*i):
    return [Z[n - 1] for n in i]


# --- vozes: cada inimigo com o seu banco, separado pelo timbre
# Ashigaru: as mais agudas e roucas
put("ashi_attack", z(9, 11, 13, 19, 12))
put("ashi_alert", z(10, 16))
put("ashi_pain", [Y[i] for i in (4, 5, 6, 0)])
put("ashi_death", [D[1], D[3]], reverb=(0.5, 0.12))
put("ashi_idle", [G[i] for i in (1, 4, 5)])
# Ronin: medias, curtas
put("ronin_attack", z(24, 22, 2, 14, 23))
put("ronin_alert", z(8, 6))
put("ronin_pain", [Y[i] for i in (1, 2, 7, 8)])
put("ronin_death", [D[0], D[2]], reverb=(0.5, 0.12))
put("ronin_idle", [G[i] for i in (3, 6, 7)])
# Samurai Blindado: graves, abafadas pelo elmo
elmo = lambda x: band(x, 160, 1800) + 0.35 * band(np.pad(x, ((int(0.006 * SR), 0), (0, 0)))[:len(x)], 500, 1100)
put("tank_attack", [elmo(x) for x in z(5, 7, 4, 18, 17)])
put("tank_alert", [elmo(x) for x in cr("roar_05", "roar_06")])
put("tank_pain", [elmo(x) for x in cr("troll_01", "troll_02", "troll_03", "grunt_03")])
put("tank_death", [elmo(x) for x in cr("roar_04", "monster_03")], reverb=(0.6, 0.15))
put("tank_idle", [elmo(x) for x in (G[8], G[9], slow(Z[14], 0.8))])
# Shinobi: homem vivo e seco, outra pessoa (nao a voz do samurai)
put("shin_attack", [band(M[i], 200) for i in (2, 10, 16)])
put("shin_pain", [band(M[i], 200) for i in (3, 15, 17)])
put("shin_death", [band(M[i], 200) for i in (0, 12)])
# Dama: sempre no mesmo patio vazio, com a queda de quarta que anuncia ela
ghost = (1.7, 0.42)
put("lady_attack", [F[2], F[1]], reverb=(1.1, 0.3))
put("lady_pain", [F[0], F[4], F[6]], reverb=ghost)
fall = lambda x: np.concatenate([x[:len(x) // 2], slow(x[len(x) // 2:], 0.75)])
put("lady_death", [fall(F[3]), fall(F[5])], reverb=(3.0, 0.6))

# --- combate
# raspada curta da faca saindo da bainha (so o trecho mais forte)
put("shinobi_warn", [slow(hits(band(one(f"weap/x/sfx/knife-unsheathe-0{i}.wav"), 1200), 1, 0.25)[0], 0.55) for i in range(1, 5)], tail=0.12)


def placa(i, a):
    """Lamina na placa: o aco por cima e o corpo surdo da armadura por baixo."""
    b = one("**/sfx100v2_hit_01.ogg", NEW + "/v2")
    n = max(len(a), len(b))
    return np.pad(norm(a), ((0, n - len(a)), (0, 0))) * 0.8 + np.pad(norm(b), ((0, n - len(b)), (0, 0)))


put("armor_hit", [placa(i, a) for i, a in enumerate([one(f"**/sfx100v2_metal_0{i}.ogg", NEW + "/v2") for i in (1, 2, 5)]
                  + [one("rpg80/**/metal_02.ogg"), one("rpg80/**/metal_03.ogg")])])
put("arrow_stone", [slow(one(f"rpg80/**/item_stone_0{i}.ogg"), 0.6) for i in (2, 3, 4)])

# --- lugares
put("twig", [one(f"rpg80/**/wood_0{i}.ogg") for i in (1, 2, 3, 5)])
put("fence", [one(f"**/sfx100v2_wood_0{i}.ogg", NEW + "/v2") for i in (1, 2, 3)])
put("rubble", [one(f"rpg80/**/stones_0{i}.ogg") for i in (1, 2, 3, 4)])
put("door", [one(f"**/{n}.ogg", NEW + "/rpgk") for n in ("doorOpen_1", "doorOpen_2", "creak1", "creak2")])
put("barn", [slow(one(f"wood/x/wood_impact/crack{n}*.flac"), 0.75)[:int(2.4 * SR)] for n in ("07", "08", "10")], reverb=(0.8, 0.2))
put("bridge_far", [slow(one(f"wood/x/wood_impact/crack{n}*.flac"), 0.55)[:int(3.2 * SR)] for n in ("02", "04")], reverb=(1.4, 0.3))
put("wing", [one("**/wings_flap_large.flac", NEW + "/wings")])
put("owl", [band(t, 300) for t in takes(one("fs/735744.ogg"), 0.12, 0.4, 0.2, 9)], reverb=(1.6, 0.25))
put("crow", takes(one("crow2/Crows.ogg"), 0.12, 0.12, 0.15, 4) + [one("crow1/*.wav")], reverb=(1.2, 0.18))
put("torch_snap", [band(x, 400) for x in hits(one("naturewind/x/**/07_*.mp3"), 5, 0.3)])
# passo na grama: as 4 tomadas tinham volumes muito diferentes
put("passo_grama", [np.tanh(norm(band(t, 350), 6.0) * 2.0) / 2.0 for t in takes(read(f"{OLD}/naturewind/x/AustralWaves_CC0_Ambience_Pack/11_Footsteps_In_Forest.mp3", start=5, dur=55), 0.1, 0.12, 0.1, 0.9)[:4]])

# --- musica curta
flauta = [t for t in takes(one("fs/500765.ogg"), 0.12, 0.15, 0.8, 12.0)]
put("respawn", [min(flauta, key=len)], reverb=(1.6, 0.3))
taiko = one("fs/459561.ogg")
a = int(np.argmax(np.abs(taiko[:, 0])))
taiko = fades(taiko[max(0, a - 400):a + int(0.7 * SR)], 0.002, 0.4)
queda = slow(max(flauta, key=len), 0.67)[:int(2.6 * SR)]
x = np.zeros((int(3.4 * SR), 1))
x[:len(taiko)] += norm(taiko)
x[int(0.35 * SR):int(0.35 * SR) + len(queda)] += norm(fades(queda, 0.05, 1.2)) * 0.6
put("death", [x], reverb=(2.0, 0.35))

# --- fundos
# coracao: o original e tao grave que o alto-falante do celular nao toca; soma os harmonicos dele
x = one("heart/heartbeat_slow_reverb.wav")
x = x / np.abs(x).max()
x = 0.4 * x + 3.0 * band(np.tanh(8 * x), 170, 900)
x *= 10 ** (-20 / 20) / np.sqrt((x ** 2).mean())
save(np.tanh(x), "coracao", 3)
loop("fogo", "naturewind/x/AustralWaves_CC0_Ambience_Pack/07_Fire_After_Rain_Forest.mp3", -24, 40, 64, ch=1)
loop("noite", "naturewind/x/AustralWaves_CC0_Ambience_Pack/09_Night_River_Crickets_Frogs.mp3", -30, 20, 92)
loop("rio", "naturewind/x/AustralWaves_CC0_Ambience_Pack/02_River_High_Flow.mp3", -26, 60, 78, ch=1)
loop("lago", f"{NEW}/sea/VistulaShort_0.mp3", -26, 60, 84, ch=1, fade=4.0)
loop("pinheiros", "naturewind/x/AustralWaves_CC0_Ambience_Pack/08_Autumn_Forest_Morasko.mp3", -27, 50, 92, fade=4.0)
# fonte: tres gravacoes curtas de agua corrente emendadas em ordem variada
w = [band(one(f"**/sfx100v2_loop_water_0{i}.ogg", NEW + "/v2"), 200) for i in (1, 2, 3)]
r = np.random.default_rng(5)
y = np.zeros((0, 1))
n = int(1.2 * SR)
for i in [0, 1, 2, 1, 0, 2, 0, 1, 2]:
    b = norm(w[i])
    s = int(r.integers(0, len(b) - 5 * SR))
    b = b[s:].copy()
    k = np.linspace(0, 1, n)[:, None]
    b[:n] *= np.sqrt(k)
    b[-n:] *= np.sqrt(1 - k)
    y = b if not len(y) else np.concatenate([y[:-n], y[-n:] + b[:n], b[n:]])
y[:n] += y[-n:]
y = y[:-n]
y *= 10 ** (-26 / 20) / np.sqrt((y ** 2).mean())
save(y, "fonte", 2)
print("fonte %.1fs" % (len(y) / SR))
