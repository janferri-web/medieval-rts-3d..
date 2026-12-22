#!/usr/bin/env python3
"""Prepara os sons do jogo a partir das gravacoes livres (CC0) baixadas.

Uso: python3 pack.py <pasta com os pacotes> <assets/audio>
Corta o silencio, separa gravacoes com varias tomadas, nivela o volume e
fecha os loops sem emenda. Fontes e autores: assets/audio/CREDITOS.md
"""
import glob
import os
import subprocess
import sys
import numpy as np

SR = 44100
SRC, OUT = sys.argv[1], sys.argv[2]


def read(path, ch=1, start=0.0, dur=None):
    cmd = ["ffmpeg", "-v", "error", "-ss", str(start)] + (["-t", str(dur)] if dur else [])
    cmd += ["-i", path, "-ac", str(ch), "-ar", str(SR), "-f", "f32le", "-"]
    x = np.frombuffer(subprocess.run(cmd, capture_output=True, check=True).stdout, np.float32)
    return x.reshape(-1, ch).copy()


def env(x, n=441):
    m = max(1, len(x) // n)
    y = np.pad(x[:m * n, 0], (0, max(0, m * n - len(x)))).reshape(m, n)
    return np.sqrt((y ** 2).mean(1) + 1e-12)


def trim(x, th=0.05):
    e = env(x)
    on = np.nonzero(e > e.max() * th)[0]
    a, b = max(0, on[0] - 1) * 441, min(len(x), (on[-1] + 6) * 441)
    return x[a:b]


def takes(x, th=0.12, gap=0.22, lo=0.12, hi=9.0):
    """Separa as tomadas por silencio."""
    e = env(x) > env(x).max() * th
    out, a, quiet = [], None, 0
    g = int(gap * 100)
    for i, on in enumerate(np.append(e, np.zeros(g + 1, bool))):
        if on:
            a = i if a is None else a
            quiet = 0
        elif a is not None:
            quiet += 1
            if quiet >= g:
                d = (i - quiet - a) / 100
                if lo <= d <= hi:
                    out.append(x[max(0, a - 2) * 441:(i - quiet + 8) * 441])
                a = None
    return out


def hits(x, n=8, dur=0.45):
    """Corta pedacos a partir dos golpes mais fortes de uma gravacao continua."""
    e = env(x)
    out, used = [], np.zeros(len(e), bool)
    for i in np.argsort(-e):
        if not used[max(0, i - 40):i + 40].any() and i + dur * 100 < len(e):
            used[i] = True
            out.append(x[max(0, i - 4) * 441:int((i + dur * 100)) * 441])
        if len(out) == n:
            break
    return out


def level(x, db):
    """Nivela pelo trecho mais forte (50 ms), sem passar do limite."""
    x = x - x.mean(0)
    e = env(x, 2205).max()
    x = x * (10 ** (db / 20) / max(e, 1e-6))
    return np.tanh(x * 0.9) / 0.9 * 0.98 if np.abs(x).max() > 0.95 else x


def fades(x, a=0.002, b=0.03):
    n, m = int(a * SR), min(int(b * SR), len(x) // 2)
    x[:n] *= np.linspace(0, 1, n)[:, None]
    x[-m:] *= np.linspace(1, 0, m)[:, None]
    return x


def save(x, name, q=None):
    raw = np.clip(x, -1, 1).astype(np.float32).tobytes()
    cmd = ["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(SR), "-ac", str(x.shape[1]), "-i", "-"]
    if q is None and len(x) > 2.5 * SR:
        cmd += ["-c:a", "libvorbis", "-q:a", "3", f"{OUT}/sfx/{name}.ogg"]
    elif q is None:
        cmd += ["-c:a", "pcm_s16le", f"{OUT}/sfx/{name}.wav"]
    else:
        cmd += ["-c:a", "libvorbis", "-q:a", str(q), f"{OUT}/loops/{name}.ogg"]
    subprocess.run(cmd, input=raw, check=True)


def many(name, xs, db, limit=6, maxlen=4.0):
    xs = xs[:limit]
    assert xs, name
    for i, x in enumerate(xs):
        x = trim(x)[:int(maxlen * SR)]
        save(fades(level(x, db)), f"{name}_{i + 1}")
    print(name, len(xs), "%.1fs" % max(len(x) / SR for x in xs))


def files(pat, idx=None):
    fs = sorted(glob.glob(f"{SRC}/{pat}", recursive=True))
    fs = [f for f in fs if "__MACOSX" not in f]
    return [read(f) for f in (fs if idx is None else [fs[i] for i in idx])]


def loop(name, path, db, start=0.0, dur=None, fade=2.0, q=2, ch=2, ready=False):
    """ready: a musica ja fecha sozinha. Senao, o fim e misturado no comeco."""
    x = read(path if os.path.exists(path) else f"{SRC}/{path}", ch, start, dur)
    if not ready:
        n = int(fade * SR)
        k = np.linspace(0, 1, n)[:, None]
        x[:n] = x[:n] * np.sqrt(k) + x[-n:] * np.sqrt(1 - k)
        x = x[:-n]
    r = np.sqrt((x ** 2).mean())
    x = x * (10 ** (db / 20) / r)
    if np.abs(x).max() > 0.95:
        x = np.tanh(x)
    save(x, name, q)
    print(name, "%.1fs" % (len(x) / SR))


# ------------------------------------------------------------------ passos
many("passo_terra", files("steps1/x/**/ogg/Fantozzi-Sand*.ogg"), -20)
many("passo_pedra", files("steps1/x/**/ogg/Fantozzi-Stone*.ogg"), -20)
many("passo_madeira", files("weap/x/sfx/boots-leather-step-*.wav"), -19)
many("passo_grama", takes(read(f"{SRC}/naturewind/x/AustralWaves_CC0_Ambience_Pack/11_Footsteps_In_Forest.mp3", start=5, dur=55), 0.1, 0.12, 0.1, 0.9), -22)
many("armadura", takes(read(f"{SRC}/fs/511503.ogg"), 0.15, 0.1, 0.1, 0.9), -22)
many("pouso", files("weap/x/sfx/boots-leather-jump-*.wav"), -16)
many("roupa", files("rpg/x/**/inventory/cloth*.wav"), -20)
many("cota", files("rpg/x/**/inventory/chainmail*.wav"), -20)
# ------------------------------------------------------------------ espada
many("corte_ar", files("swish/x/swishes/swish-*.wav"), -17, 13)
many("espada_choque", files("clash/x/**/sword_clash.*.ogg"), -13, 8)
many("aparo", files("weap/x/sfx/sword-knife-clash-0[4-8].wav") + files("fs/760636.ogg"), -11)
many("saca", files("weap/x/sfx/seax-unsheathe-0[13].wav"), -18)
many("guarda", files("weap/x/sfx/seax-sheathe-0[1-3].wav"), -19)
many("carne", hits(read(f"{SRC}/meat/rippingintomeat_0.mp3")), -14, 8)
many("impacto", files("impact/x/**/impact.*.ogg"), -13, 6)
many("madeira", files("wood/x/wood_impact/impactwood1[0-4]*.flac"), -15, 4, 1.5)
many("tombo", files("fs/614064.ogg"), -14)
many("estrondo", files("distant/*.wav"), -8)
many("magia", files("rpg/x/**/battle/magic1.wav") + files("rpg/x/**/battle/spell.wav"), -17)
many("agua", files("splash/x/**/water_splash-04.flac") + files("splash/x/**/water_splash-01.flac"), -14)
many("metal", files("rpg/x/**/inventory/metal-small*.wav"), -18)
# ------------------------------------------------------------------ vozes
V = "voice/x/*/"
many("samurai_dor", files(V + "humanYell[1-5].wav"), -17)
many("samurai_morte", files(V + "humanDeath*.wav"), -15)
many("morto_ataque", files("zombies/x/zombies/zombie-*.wav", [0, 4, 7, 9, 12, 16, 20, 23]), -15, 8)
many("morto_dor", files(V + "zombieYell*.wav"), -16, 8)
many("morto_morte", files(V + "zombieDeath*.wav"), -15)
many("morto_geme", takes(read(f"{SRC}/fs/847400.ogg"), 0.08, 0.3, 0.6, 5.0) + files("undead/x/**/undead-*.ogg"), -20, 9)
many("dama_dor", takes(read(f"{SRC}/female/female_hurt_grunts_groans_1.ogg"), 0.1, 0.2, 0.2, 2.0), -16)
many("sopro", files("ghostbreath/*.flac"), -17)
# ------------------------------------------------------------------ mundo
many("coruja", [read(f"{SRC}/fs/735744.ogg")], -20, 1, 13.0)
many("corvo", [read(f"{SRC}/crow2/Crows.ogg")] + files("crow1/*.wav"), -20, 2, 9.0)
many("rangido", files("fs/683416.ogg") + files("wood/x/wood_impact/crack0[1389]*.flac"), -20)
many("portao", [read(f"{SRC}/fs/336888.ogg")], -13, 1, 9.0)
many("gongo", files("sfx100/x/**/gong_0*.ogg"), -15)
many("susto", files("fs/684805.ogg"), -13, 1, 9.0)
many("flauta", [t for t in takes(read(f"{SRC}/fs/500765.ogg"), 0.12, 0.15, 0.8, 12.0)] + files("fs/588270.ogg"), -17, 6, 12.0)
if os.path.exists(f"{SRC}/fs/824588.ogg"):
    many("sino", [read(f"{SRC}/fs/824588.ogg")], -20, 1, 20.0)
# ------------------------------------------------------------------ loops
N = "naturewind/x/AustralWaves_CC0_Ambience_Pack/"
loop("vento", "fs/852822.ogg", -25, 10, 62)
loop("noite", N + "09_Night_River_Crickets_Frogs.mp3", -30, 20, 47)
loop("rio", N + "02_River_High_Flow.mp3", -26, 60, 32)
loop("fogo", N + "07_Fire_After_Rain_Forest.mp3", -24, 40, 27, ch=1)
loop("coracao", "heart/heartbeat_slow_reverb.wav", -20, ready=True, ch=1)
loop("dama_canto", "fs/816686.ogg", -24, ch=1, fade=3.0)
loop("musica_ruinas", glob.glob(f"{SRC}/horroratm/*.ogg")[0], -23, ready=True, q=1)
loop("musica_nevoa", "ps2/amb.mp3", -23, fade=3.0, q=1)
loop("musica_abismo", "lost/lost_2.ogg", -23, ready=True, q=1)
loop("tensao", "ghostloops/x/atmosmoody/atmoseerie02.mp3.flac", -25, fade=3.0)
loop("batalha", "fs/527829.ogg", -19, ready=True)
loop("general", "fs/459561.ogg", -18, ready=True)
loop("chefe", glob.glob(f"{SRC}/bossmus/*.wav")[0], -18, ready=True)
