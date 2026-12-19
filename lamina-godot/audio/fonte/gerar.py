#!/usr/bin/env python3
"""Lâmina — Missão 1 «A Mata Sem Volta»: síntese procedural de todos os sons.

Tudo aqui é nosso: nenhum sample de terceiros. Os sons nascem de ruído, senos, filtros e
modelos simples (modal para metal/madeira/sino, fonte glotal + formantes para bichos).

Dependências (só ferramentas; o som gerado é nosso):
  numpy  (BSD-3) · scipy (BSD-3) · ffmpeg com libvorbis/libmp3lame (LGPL/GPL, só como conversor)

Uso (a partir da raiz do repositório):
  python3 lamina-godot/audio/fonte/gerar.py              # gera audio/sfx/*.ogg e audio/amb/*.ogg
  python3 lamina-godot/audio/fonte/gerar.py --evidencia  # + folha de escuta mp3 e espectrogramas
  python3 lamina-godot/audio/fonte/gerar.py --so lobo_uivo  # só os sons cujo nome contém o texto

Determinístico: cada som usa uma semente derivada do nome (crc32) + índice da variação.
"""
import argparse
import os
import subprocess
import sys
import tempfile
import zlib

import numpy as np
from scipy import signal
from scipy.io import wavfile

SR = 44100
AQUI = os.path.dirname(os.path.abspath(__file__))
AUDIO = os.path.dirname(AQUI)
RAIZ = os.path.dirname(os.path.dirname(AUDIO))
SFX_DIR = os.path.join(AUDIO, "sfx")
AMB_DIR = os.path.join(AUDIO, "amb")
EVID = os.path.join(RAIZ, "production", "qa", "evidence")

# ---------------------------------------------------------------- utilitários


def amostras(d):
    return int(round(d * SR))


def tempo(d):
    return np.arange(amostras(d)) / SR


def ruido(rng, n):
    return rng.standard_normal(n)


def rosa(rng, n):
    """Ruído rosa (1/f) por moldagem espectral."""
    x = rng.standard_normal(n)
    X = np.fft.rfft(x)
    f = np.fft.rfftfreq(n, 1 / SR)
    f[0] = f[1]
    X /= np.sqrt(f)
    y = np.fft.irfft(X, n)
    return y / (np.std(y) + 1e-12)


def marrom(rng, n):
    y = np.cumsum(rng.standard_normal(n))
    y = passa_alta(y, 20)
    return y / (np.std(y) + 1e-12)


def _sos(tipo, f, ordem=2):
    ny = SR / 2
    if isinstance(f, (list, tuple)):
        w = [max(1.0, min(ny * 0.98, f[0])) / ny, max(1.0, min(ny * 0.99, f[1])) / ny]
    else:
        w = max(1.0, min(ny * 0.98, f)) / ny
    return signal.butter(ordem, w, btype=tipo, output="sos")


def passa_baixa(x, f, ordem=2):
    return signal.sosfilt(_sos("low", f, ordem), x)


def passa_alta(x, f, ordem=2):
    return signal.sosfilt(_sos("high", f, ordem), x)


def passa_banda(x, lo, hi, ordem=2):
    return signal.sosfilt(_sos("band", [lo, hi], ordem), x)


def ressonante(x, fc, q):
    """Banda estreita (pico) em fc com fator q."""
    b, a = signal.iirpeak(min(fc, SR / 2 * 0.95) / (SR / 2), q)
    return signal.lfilter(b, a, x)


def svf_varredura(x, fc, q=1.2, modo="bp"):
    """Filtro de estado variável (Chamberlin) com corte variável no tempo: fc é array."""
    n = len(x)
    fc = np.broadcast_to(np.asarray(fc, dtype=float), (n,))
    f = 2 * np.sin(np.pi * np.clip(fc, 20, SR / 6) / SR)
    damp = 1.0 / q
    lo = bp = 0.0
    y = np.empty(n)
    for i in range(n):
        hi = x[i] - lo - damp * bp
        bp += f[i] * hi
        lo += f[i] * bp
        y[i] = bp if modo == "bp" else (lo if modo == "lp" else hi)
    return y


def env_perc(n, ataque, decai, curva=1.0):
    """Envelope ataque linear + queda exponencial (decai = constante de tempo em s)."""
    t = np.arange(n) / SR
    a = np.clip(t / max(ataque, 1e-4), 0, 1)
    d = np.exp(-np.maximum(t - ataque, 0) / max(decai, 1e-4))
    return (a * d) ** curva


def env_sino(n, pico=0.4, exp=2.0):
    """Envelope em sino (sobe e desce), pico em fração do comprimento."""
    t = np.linspace(0, 1, n)
    up = np.clip(t / pico, 0, 1)
    dn = np.clip((1 - t) / (1 - pico), 0, 1)
    return (np.minimum(up, dn) ** exp) * np.sin(np.pi * np.minimum(up, dn) / 2) ** 0.5


def env_pontos(n, pontos):
    """Envelope por pontos [(t_s, valor), ...] (linear)."""
    t = np.arange(n) / SR
    ts, vs = zip(*pontos)
    return np.interp(t, ts, vs)


def curva(n, pontos):
    return env_pontos(n, pontos)


def suavizar_bordas(x, ini=0.002, fim=0.01):
    x = x.copy()
    a, b = amostras(ini), amostras(fim)
    if a > 0:
        x[:a] *= np.linspace(0, 1, a)
    if b > 0:
        x[-b:] *= np.linspace(1, 0, b)
    return x


def modal(n, freqs, amps, decais, rng=None, fase_aleatoria=True):
    t = np.arange(n) / SR
    y = np.zeros(n)
    for f, a, d in zip(freqs, amps, decais):
        if f >= SR / 2 * 0.95:
            continue
        ph = rng.uniform(0, 2 * np.pi) if (rng is not None and fase_aleatoria) else 0
        y += a * np.sin(2 * np.pi * f * t + ph) * np.exp(-t / d)
    return y


def oscilador(f_curva, forma="seno"):
    """Oscilador de frequência variável (f_curva: array em Hz)."""
    fase = np.cumsum(f_curva) / SR
    if forma == "seno":
        return np.sin(2 * np.pi * fase)
    if forma == "serra":
        return 2 * (fase % 1.0) - 1
    if forma == "pulso":  # trem de pulsos glotais (assimétrico)
        p = fase % 1.0
        return np.where(p < 0.4, np.sin(np.pi * p / 0.4) ** 2, 0.0) - 0.25
    if forma == "triangulo":
        return 2 * np.abs(2 * (fase % 1.0) - 1) - 1
    raise ValueError(forma)


def voz(rng, n, f0, formantes, ruido_amt=0.2, aspereza=0.0, asp_freq=30.0, forma="pulso", q=6.0):
    """Fonte glotal com f0 variável, aspereza (sub-harmônico/AM irregular) e banco de formantes.
    formantes: [(freq, ganho), ...]"""
    fonte = oscilador(f0, forma)
    fonte = passa_baixa(fonte, 6000)
    if aspereza > 0:
        am = passa_baixa(ruido(rng, n), asp_freq, 1)
        am = am / (np.max(np.abs(am)) + 1e-9)
        fonte = fonte * (1 + aspereza * am * 2.5)
        # sub-harmônico: metade da f0, dá o "rosnado"
        fonte += aspereza * 0.6 * oscilador(f0 * 0.5, "pulso")
    fonte = fonte / (np.std(fonte) + 1e-9)
    sopro = passa_alta(ruido(rng, n), 300)
    exc = fonte * (1 - ruido_amt) + sopro * ruido_amt
    y = np.zeros(n)
    for f, g in formantes:
        y += g * ressonante(exc, f, q)
    return y



def ressoador(x, f, bw):
    """Ressoador de 2 polos com frequência e banda variáveis no tempo (f, bw: escalar ou array)."""
    n = len(x)
    f = np.broadcast_to(np.asarray(f, dtype=float), (n,))
    bw = np.broadcast_to(np.asarray(bw, dtype=float), (n,))
    r = np.exp(-np.pi * bw / SR)
    c1 = 2 * r * np.cos(2 * np.pi * np.clip(f, 20, SR * 0.45) / SR)
    c2 = -r * r
    g = 1 - r
    y = np.empty(n)
    y1 = y2 = 0.0
    for i in range(n):
        v = g[i] * x[i] + c1[i] * y1 + c2[i] * y2
        y[i] = v
        y2 = y1
        y1 = v
    return y


def passeio(rng, n, taxa, sigma=1.0):
    """Ruído suave (passeio aleatório filtrado), média 0, desvio ~sigma."""
    v = passa_baixa(rng.standard_normal(n), max(taxa, 0.2), 1)
    return v / (np.std(v) + 1e-12) * sigma


def glote(rng, f0, jitter=0.01, shimmer=0.08, rosnado=0.0, rosnado_hz=40.0, sub=0.0, aberta=0.45):
    """Trem de pulsos glotais (Rosenberg) com jitter (período), shimmer (amplitude por ciclo),
    rosnado (AM irregular em rosnado_hz) e sub-harmônico (ciclos alternados mais fracos).
    Devolve a derivada do fluxo (inclui a radiação dos lábios)."""
    n = len(f0)
    fj = f0 * (1 + jitter * passeio(rng, n, 150.0))
    fase = np.cumsum(fj) / SR
    ciclo = np.floor(fase).astype(int)
    p = fase - ciclo
    tp, tn = aberta * 0.72, aberta * 0.28
    fluxo = np.where(p < tp, 0.5 * (1 - np.cos(np.pi * p / tp)), np.where(p < tp + tn, np.cos(0.5 * np.pi * (p - tp) / tn), 0.0))
    amp_ciclo = 1 + shimmer * rng.standard_normal(ciclo.max() + 2)
    if sub > 0:
        amp_ciclo[1::2] *= 1 - sub
    a = amp_ciclo[ciclo]
    if rosnado > 0:
        am = 0.5 + 0.5 * np.sin(2 * np.pi * np.cumsum(rosnado_hz * (1 + 0.25 * passeio(rng, n, 3.0))) / SR)
        a = a * (1 - rosnado + rosnado * (am + 0.3 * np.abs(passeio(rng, n, rosnado_hz))))
    d = np.diff(fluxo * a, prepend=0.0)
    return d / (np.std(d) + 1e-12)


def trato(rng, f0, formantes, jitter=0.01, shimmer=0.08, sopro=0.15, rosnado=0.0, rosnado_hz=40.0, sub=0.0, aberta=0.45):
    """Voz por fonte-filtro: glote + sopro (aspiração pulsada) por 3–5 formantes em paralelo.
    formantes: [(freq, banda, ganho)] — freq/banda podem ser arrays (formante que desliza)."""
    n = len(f0)
    src = glote(rng, f0, jitter, shimmer, rosnado, rosnado_hz, sub, aberta)
    asp = passa_alta(ruido(rng, n), 400)
    pulso = np.abs(src) / (np.max(np.abs(src)) + 1e-9)
    asp *= 0.4 + 0.6 * passa_baixa(pulso, 400, 1) * 4
    exc = src * (1 - sopro) + asp * sopro * 1.5
    y = np.zeros(n)
    for f, bw, g in formantes:
        y += g * ressoador(exc, f, bw)
    return y / (np.std(y) + 1e-12)


def contorno(rng, n, pontos, deriva=0.04, taxa=2.5):
    """Contorno de altura irregular: pontos [(t, f)] + deriva lenta aleatória."""
    return curva(n, pontos) * (1 + deriva * passeio(rng, n, taxa))


def reverb(x, cauda=1.2, umido=0.25, escuro=4000, rng=None, estereo=False, pre=0.012):
    """Reverberação por convolução com resposta impulsiva sintética (ruído com queda exp)."""
    rng = rng or np.random.default_rng(7)
    n = amostras(cauda)
    t = np.arange(n) / SR

    def ir():
        r = rng.standard_normal(n) * np.exp(-t * 6.9 / cauda)
        r = passa_baixa(r, escuro)
        r[: amostras(pre)] = 0
        return r / (np.sqrt(np.sum(r ** 2)) + 1e-9)

    if not estereo:
        w = np.pad(signal.fftconvolve(x, ir()), (0, 1))[: len(x) + n]
        seco = np.concatenate([x, np.zeros(n)])
        return seco * (1 - umido) + w * umido * 3.0
    L = np.pad(signal.fftconvolve(x, ir()), (0, 1))[: len(x) + n]
    R = np.pad(signal.fftconvolve(x, ir()), (0, 1))[: len(x) + n]
    seco = np.concatenate([x, np.zeros(n)])
    return np.stack([seco * (1 - umido) + L * umido * 3.0, seco * (1 - umido) + R * umido * 3.0], 1)


def colocar(dst, src, pos, ganho=1.0):
    """Soma src em dst a partir da amostra pos (corta o que passa)."""
    if pos >= len(dst):
        return dst
    m = min(len(src), len(dst) - pos)
    dst[pos : pos + m] += src[:m] * ganho
    return dst


def colocar_circular(dst, src, pos, ganho=1.0):
    """Soma com volta ao início (para laços rítmicos sem emenda)."""
    n = len(dst)
    idx = (np.arange(len(src)) + pos) % n
    np.add.at(dst, idx, src * ganho)
    return dst


def normalizar(x, pico_db=-1.0):
    p = np.max(np.abs(x))
    if p < 1e-9:
        return x
    return x * (10 ** (pico_db / 20) / p)


def saturar(x, k=1.5):
    return np.tanh(k * x) / np.tanh(k)


def laco_cruzado(x, cross):
    """x tem L + cross amostras; devolve L amostras cuja emenda fim→início é contínua
    (a cauda é misturada no início com fade de potência igual)."""
    c = amostras(cross) if isinstance(cross, float) else cross
    L = len(x) - c
    out = x[:L].copy()
    th = np.linspace(0, np.pi / 2, c)
    fi, fo = np.sin(th), np.cos(th)
    if out.ndim == 2:
        fi, fo = fi[:, None], fo[:, None]
    out[:c] = x[:c] * fi + x[L : L + c] * fo
    return out


def panorama(x, p):
    """p em [-1, 1] → estéreo de potência igual."""
    a = (p + 1) * np.pi / 4
    return np.stack([x * np.cos(a), x * np.sin(a)], 1)


# ---------------------------------------------------------------- blocos reutilizáveis


def zunido(rng, dur, f_ini, f_meio, f_fim, q=1.4, pico=0.45, grave=0.0):
    """Lâmina cortando o ar: ruído com banda que varre (efeito doppler) e envelope em sino."""
    n = amostras(dur)
    fc = np.concatenate([np.geomspace(f_ini, f_meio, int(n * pico)), np.geomspace(f_meio, f_fim, n - int(n * pico))])
    x = svf_varredura(ruido(rng, n), fc, q)
    # segunda camada mais estreita = "assobio" do fio
    x2 = svf_varredura(ruido(rng, n), fc * 1.9, q * 3.5) * 0.35
    y = (x + x2) * env_sino(n, pico, 1.6)
    if grave > 0:
        g = passa_baixa(ruido(rng, n), 220, 2) * env_sino(n, pico, 1.2) * grave
        y += g
    return y


def baque(rng, dur, f0=110, f1=45, decai=0.07, ruido_amt=0.6, corte=500):
    n = amostras(dur)
    f = curva(n, [(0, f0), (min(dur, 0.06), f1), (dur, f1 * 0.9)])
    tom = oscilador(f) * env_perc(n, 0.002, decai)
    rr = passa_baixa(ruido(rng, n), corte, 2) * env_perc(n, 0.001, decai * 0.6)
    return tom + ruido_amt * rr / (np.std(rr[: amostras(0.03)]) + 1e-9) * 0.3


def brilhos(rng, n, quant, f_lo=5000, f_hi=11000, janela=0.25, amp=0.25):
    """Faíscas: estalinhos agudos curtíssimos espalhados no início."""
    y = np.zeros(n)
    for _ in range(quant):
        p = int(rng.uniform(0, janela) ** 1.5 / janela ** 0.5 * SR)
        d = amostras(rng.uniform(0.006, 0.02))
        f = rng.uniform(f_lo, f_hi)
        t = np.arange(d) / SR
        s = np.sin(2 * np.pi * f * t) * np.exp(-t / (d / SR / 3))
        colocar(y, s, p, amp * rng.uniform(0.3, 1.0))
    return y


def metal(rng, dur, base, brilho=1.0, decai=0.45, parciais=None):
    """Tinido metálico (aço contra aço): parciais inarmônicas de barra/lâmina."""
    n = amostras(dur)
    razoes = parciais or [1.0, 1.506, 2.137, 2.653, 3.512, 4.301, 5.405, 6.79]
    fr, am, de = [], [], []
    for i, r in enumerate(razoes):
        for dt in (-1, 1):  # pares levemente desafinados = batimento ("vibração" do aço)
            fr.append(base * r * (1 + dt * rng.uniform(0.0008, 0.003)))
            am.append((0.9 ** i) * (brilho ** (i / 3)) * rng.uniform(0.6, 1.0) * 0.5)
            de.append(decai * rng.uniform(0.6, 1.0) / (1 + i * 0.25))
    y = modal(n, fr, am, de, rng)
    ataque = passa_alta(ruido(rng, n), 2500) * env_perc(n, 0.0005, 0.006)
    return y + ataque * 0.8


def sino(rng, dur, base, decai=2.5, batida=0.7, brilho=1.0, teto=10000.0):
    """Sino de templo (grave, com 'uaaa' de batimento). Parciais acima de `teto` são cortados e,
    em sinos graves, um grupo de parciais altos põe energia em 1–5 kHz (alto-falante de celular)."""
    n = amostras(dur)
    razoes = [0.5, 1.0, 1.183, 1.506, 2.0, 2.514, 2.662, 3.011, 4.166, 5.43]
    ganhos = [0.6, 1.0, 0.55, 0.45, 0.4, 0.25, 0.22, 0.18, 0.12, 0.08]
    # parciais altos (anel do bronze) até cobrir ~1,2 kHz mesmo num sino de 100 Hz
    k = 6.79
    while base * k < 2800:
        razoes.append(k)
        ganhos.append(0.22 * (1.0 if base * k > 900 else 0.5))
        k *= 1.31
    fr, am, de = [], [], []
    for r, g, i in zip(razoes, ganhos, range(99)):
        if base * r > teto:
            continue
        for kk in (-1, 1):
            fr.append(base * r + kk * batida * 0.5 * (1 + i * 0.3))
            am.append(g * 0.5 * (brilho ** (i / 4)))
            de.append(decai / (1 + i * 0.35) * (1.4 if r < 1.1 else 1.0))
    y = modal(n, fr, am, de, rng)
    golpe = passa_banda(ruido(rng, n), 600, 4000) * env_perc(n, 0.001, 0.015)
    return y + golpe * 0.3


def tecido(rng, dur, lo=350, hi=1600, pico=0.35):
    """Roupa/manga em movimento: ruído banda média com textura granular."""
    n = amostras(dur)
    x = passa_banda(ruido(rng, n), lo, hi)
    grao = passa_baixa(np.abs(ruido(rng, n)), 60, 1)
    grao /= np.max(grao) + 1e-9
    return x * env_sino(n, pico, 1.4) * (0.6 + 0.8 * grao)


def raspao(rng, dur, lo=1800, hi=7000):
    n = amostras(dur)
    x = passa_banda(ruido(rng, n), lo, hi)
    g = (rng.random(n) < 0.08) * rng.uniform(0.3, 1.0, n)
    g = passa_baixa(g, 900, 1)
    return x * (0.3 + g * 3) * env_perc(n, 0.003, dur / 3)


def estalos(rng, dur, taxa, f_lo, f_hi, dclick=0.0025, amp_var=0.7, mod=None):
    """Trem irregular de cliques (quitina, cascalho, gravetos)."""
    n = amostras(dur)
    y = np.zeros(n)
    t = 0.0
    while t < dur:
        t += rng.exponential(1.0 / taxa)
        if t >= dur:
            break
        d = amostras(dclick * rng.uniform(0.6, 1.6))
        c = passa_banda(ruido(rng, d + 64), f_lo * rng.uniform(0.8, 1.2), f_hi)[:d]
        c *= np.exp(-np.arange(d) / (d / 4))
        a = 1 - amp_var * rng.random()
        if mod is not None:
            a *= mod(t)
        colocar(y, c, int(t * SR), a)
    return y


# ---------------------------------------------------------------- sons: espada


def esp_corte_leve(rng, i):
    d = rng.uniform(0.2, 0.27)
    y = zunido(rng, d, rng.uniform(700, 1000), rng.uniform(2600, 3400), rng.uniform(1200, 1700), q=1.6, pico=rng.uniform(0.4, 0.55))
    return suavizar_bordas(np.concatenate([y, np.zeros(amostras(0.03))]))


def esp_corte_pesado(rng, i):
    d = rng.uniform(0.36, 0.44)
    y = zunido(rng, d, rng.uniform(300, 420), rng.uniform(1300, 1700), rng.uniform(500, 700), q=1.1, pico=0.5, grave=0.9)
    y += tecido(rng, d, 250, 900, 0.45) * 0.4
    return suavizar_bordas(np.concatenate([y, np.zeros(amostras(0.04))]))


def esp_acerto_carne(rng, i):
    n = amostras(0.42)
    y = baque(rng, 0.42, rng.uniform(120, 150), rng.uniform(42, 52), 0.08, 0.8) * 1.1
    # "chop" úmido: ruído em banda média com AM irregular rápida
    w = passa_banda(ruido(rng, n), rng.uniform(250, 400), rng.uniform(1400, 2000))
    am = passa_baixa(np.abs(ruido(rng, n)), 120, 1)
    w *= am / (np.max(am) + 1e-9) * env_perc(n, 0.002, 0.07) * 2.0
    # fio entrando: chiado agudo curto
    s = passa_alta(ruido(rng, n), 3500) * env_perc(n, 0.0008, 0.018) * 0.5
    tapa = passa_banda(ruido(rng, n), 450, 2600) * env_perc(n, 0.0008, 0.035) * 0.9
    y = y + w * 1.1 + s + tapa
    return suavizar_bordas(saturar(normalizar(y, -1), 2.6), 0.0005)


def esp_acerto_armadura(rng, i):
    n = amostras(0.5)
    y = baque(rng, 0.5, 130, 55, 0.06, 0.6) * 0.8
    y += metal(rng, 0.5, rng.uniform(620, 820), 0.8, 0.12) * 0.7
    # placas chacoalhando (lamelas de armadura)
    y += estalos(rng, 0.5, 70, 1500, 4500, 0.003, mod=lambda t: np.exp(-t / 0.1)) * 0.6
    return suavizar_bordas(saturar(normalizar(y, -1), 2.4), 0.0005)


def esp_acerto_madeira(rng, i):
    n = amostras(0.4)
    k = rng.uniform(0.85, 1.15)
    y = modal(n, [190 * k, 430 * k, 720 * k, 1150 * k, 1690 * k], [1, 0.8, 0.55, 0.35, 0.2], [0.11, 0.07, 0.05, 0.035, 0.02], rng)
    y += passa_baixa(ruido(rng, n), 2500) * env_perc(n, 0.0005, 0.01) * 1.2
    y += estalos(rng, 0.4, 40, 800, 3000, 0.003, mod=lambda t: np.exp(-t / 0.06)) * 0.4  # lascas
    return suavizar_bordas(saturar(normalizar(y, -1), 2.4), 0.0005)


def esp_bloqueio(rng, i):
    """Aparo comum (guarda): tinido de aço + faíscas."""
    n = amostras(0.75)
    y = metal(rng, 0.75, rng.uniform(720, 900), 0.95, 0.42)
    y += brilhos(rng, n, 22, 5500, 11000, 0.22, 0.18)
    y += baque(rng, 0.75, 160, 80, 0.03, 0.3) * 0.35
    return suavizar_bordas(saturar(normalizar(y, -1), 1.1), 0.0005, 0.05)


def esp_aparo_perfeito(rng, i):
    """Aparo perfeito: mais brilhante, anel longo, 'shing' e reverberação."""
    n = amostras(1.1)
    y = metal(rng, 1.1, rng.uniform(1050, 1250), 1.25, 0.8)
    t = np.arange(n) / SR
    shing = np.sin(2 * np.pi * (2850 + 12 * np.sin(2 * np.pi * 6 * t)) * t) * np.exp(-t / 0.5) * 0.25
    y += shing + brilhos(rng, n, 40, 6000, 13000, 0.3, 0.22)
    y += baque(rng, 1.1, 180, 90, 0.03, 0.2) * 0.3
    y = reverb(y, 1.3, 0.3, 7000, rng)
    return suavizar_bordas(normalizar(y, -1), 0.0005, 0.08)


def esp_brilho(rng, i):
    """Brilho na lâmina inimiga (aviso de aparo): 'ting' agudo e limpo."""
    n = amostras(0.6)
    y = modal(n, [3150, 4720, 6300, 8100], [1, 0.5, 0.35, 0.2], [0.25, 0.18, 0.12, 0.08], rng)
    y *= np.clip(np.arange(n) / amostras(0.004), 0, 1)
    y += brilhos(rng, n, 8, 7000, 12000, 0.08, 0.15)
    y = reverb(y, 0.7, 0.25, 9000, rng)
    return suavizar_bordas(normalizar(y, -1), 0.0005, 0.05)


def esp_quebra_guarda(rng, i):
    n = amostras(0.9)
    y = metal(rng, 0.9, rng.uniform(430, 500), 0.7, 0.5) * 0.9
    y += baque(rng, 0.9, 95, 38, 0.18, 1.0) * 1.2
    cr = passa_banda(ruido(rng, n), 300, 4000) * env_perc(n, 0.001, 0.05)
    y += saturar(cr * 3, 3) * 0.4
    return suavizar_bordas(saturar(normalizar(y, -1), 1.5), 0.0005, 0.06)


def esp_postura_quebra(rng, i):
    """Postura do inimigo rompida: estalo seco + gongo grave que abre a janela de execução."""
    n = amostras(1.4)
    y = metal(rng, 1.4, rng.uniform(560, 640), 0.8, 0.35) * 0.6
    y += sino(rng, 1.4, rng.uniform(98, 110), 1.1, 0.6, 0.8) * 0.8
    y += baque(rng, 1.4, 90, 40, 0.15) * 0.9
    y = reverb(y, 1.2, 0.2, 5000, rng)
    return suavizar_bordas(normalizar(y, -1), 0.0005, 0.1)


def esp_execucao(rng, i):
    """Golpe de execução: impacto grave profundo + corte + cauda."""
    n = amostras(1.6)
    t = np.arange(n) / SR
    sub = np.sin(2 * np.pi * np.cumsum(curva(n, [(0, 85), (0.25, 34), (1.6, 30)])) / SR) * np.exp(-t / 0.45)
    y = sub * 1.2
    y += baque(rng, 1.6, 140, 50, 0.1, 1.0) * 0.8
    c = zunido(rng, 0.16, 2000, 6000, 3000, 2.0, 0.3)
    y = colocar(y, c, 0, 1.0)
    crunch = saturar(passa_banda(ruido(rng, n), 300, 3000) * env_perc(n, 0.001, 0.09) * 3, 3)
    y += crunch * 0.6
    y = colocar(y, esp_acerto_carne(rng, 0), amostras(0.01), 0.6)
    y = reverb(y, 1.8, 0.25, 3500, rng)
    return suavizar_bordas(saturar(normalizar(y, -1), 1.4), 0.0005, 0.15)


# ---------------------------------------------------------------- corpo


def chute(rng, i):
    n = amostras(0.35)
    y = baque(rng, 0.35, rng.uniform(95, 115), 42, 0.06, 1.0) * 1.2
    colocar(y, tecido(rng, 0.12, 500, 2000, 0.6), 0, 0.3)
    y += passa_banda(ruido(rng, n), 200, 1200) * env_perc(n, 0.001, 0.025) * 0.8  # tapa de couro
    return suavizar_bordas(saturar(normalizar(y, -1), 1.3), 0.0005)


def esquiva(rng, i):
    d = rng.uniform(0.28, 0.34)
    n = amostras(d)
    y = tecido(rng, d, 380, 1500, 0.3) * 1.0
    y += zunido(rng, d, 500, 1300, 600, 0.9, 0.35) * 0.6
    sc = raspao(rng, 0.12)
    y = colocar(y, sc, amostras(d * 0.55), 0.35)
    return suavizar_bordas(normalizar(y, -1))


def esquiva_perfeita(rng, i):
    """Esquiva perfeita (o tempo desacelera): sopro invertido + brilho de vidro."""
    n = amostras(1.2)
    t = np.arange(n) / SR
    sw = passa_banda(ruido(rng, n), 300, 4000) * np.clip(t / 0.35, 0, 1) ** 3 * (t < 0.36)
    tom = modal(n, [1320, 1980, 2640, 3960], [1, 0.6, 0.4, 0.2], [0.9, 0.7, 0.5, 0.3], rng) * 0.35
    tom = np.concatenate([np.zeros(amostras(0.34)), tom])[:n]
    queda = np.sin(2 * np.pi * np.cumsum(curva(n, [(0, 220), (1.2, 110)])) / SR) * env_perc(n, 0.34, 0.4) * 0.25
    y = reverb(sw * 0.5 + tom + queda, 1.4, 0.35, 6000, rng)
    return suavizar_bordas(normalizar(y, -1), 0.01, 0.1)


def pulo(rng, i):
    y = tecido(rng, 0.25, 400, 1800, 0.25) * 0.8
    y = colocar(y, raspao(rng, 0.1, 1000, 5000), 0, 0.5)
    y = colocar(y, baque(rng, 0.2, 90, 50, 0.03, 0.8), 0, 0.3)
    return suavizar_bordas(normalizar(y, -1))


def aterrissar(rng, i):
    n = amostras(0.45)
    y = baque(rng, 0.45, rng.uniform(85, 100), 38, 0.09, 1.2) * 1.2
    y += estalos(rng, 0.45, 120, 1500, 6000, 0.002, mod=lambda t: np.exp(-t / 0.08)) * 0.35  # terra espirrando
    colocar(y, tecido(rng, 0.2, 300, 1200, 0.2), 0, 0.3)
    return suavizar_bordas(saturar(normalizar(y, -1), 1.2), 0.0005)


def grunhido_humano(rng, dur, f0a, f0b, vogal="u"):
    """Grunhido masculino: glote com jitter/shimmer, contorno irregular, vogal por 4 formantes."""
    n = amostras(dur)
    f0 = contorno(rng, n, [(0, f0a), (dur * 0.18, f0a * 1.12), (dur * 0.6, (f0a + f0b) / 2), (dur, f0b * 0.92)], 0.05, 6.0)
    V = {"u": [(420, 90, 1.0), (900, 110, 0.55), (2350, 160, 0.22), (3300, 220, 0.1)],
         "a": [(680, 110, 1.0), (1180, 120, 0.7), (2450, 170, 0.28), (3400, 230, 0.12)],
         "e": [(520, 90, 1.0), (1650, 130, 0.5), (2500, 170, 0.3), (3500, 230, 0.12)]}[vogal]
    y = trato(rng, f0, V, jitter=0.025, shimmer=0.15, sopro=0.3, rosnado=0.25, rosnado_hz=35, aberta=0.5)
    # glote fechando com força no início ("h" glotal) e sopro no fim
    env = env_pontos(n, [(0, 0), (0.012, 1), (dur * 0.35, 0.85), (dur * 0.8, 0.4), (dur, 0)])
    return y * env


def dano_heroi(rng, i):
    n = amostras(0.6)
    y = baque(rng, 0.6, 120, 48, 0.07, 1.0) * 1.0
    # tecido e armadura leve do herói levando o golpe
    colocar(y, tecido(rng, 0.15, 300, 1400, 0.15), 0, 0.35)
    g = grunhido_humano(rng, rng.uniform(0.26, 0.34), rng.uniform(135, 160), rng.uniform(95, 112), "uae"[i % 3])
    y = colocar(y, g, amostras(rng.uniform(0.02, 0.04)), 0.55)
    return suavizar_bordas(saturar(normalizar(y, -1), 1.2), 0.0005)


def respiro(rng, dur, lo, hi, forte):
    n = amostras(dur)
    x = ruido(rng, n)
    y = ressonante(x, rng.uniform(900, 1200), 3) * 0.8 + ressonante(x, rng.uniform(1900, 2400), 4) * 0.4 + passa_banda(x, lo, hi) * 0.5
    return y * env_pontos(n, [(0, 0), (dur * 0.25, forte), (dur * 0.7, forte * 0.8), (dur, 0)])


def respiracao(rng, i):
    """Exaustão de Essência: 3 fôlegos pesados e curtos (~2,4 s)."""
    total = np.zeros(amostras(2.5))
    t = 0.05
    for k in range(3):
        ins = respiro(rng, rng.uniform(0.3, 0.38), 1200, 4000, 0.7)
        colocar(total, ins, amostras(t))
        t += len(ins) / SR + 0.03
        ex = respiro(rng, rng.uniform(0.42, 0.5), 500, 2200, 1.0)
        ex += voz(rng, len(ex), np.full(len(ex), rng.uniform(95, 110)), [(500, 1), (1500, 0.4)], 0.8, 0.2) * env_pontos(len(ex), [(0, 0), (0.05, 0.25), (0.3, 0)]) * 0.5
        colocar(total, ex, amostras(t))
        t += len(ex) / SR + rng.uniform(0.04, 0.1)
    return suavizar_bordas(normalizar(total, -3), 0.01, 0.05)


def morte_heroi(rng, i):
    n = amostras(3.2)
    y = np.zeros(n)
    colocar(y, grunhido_humano(rng, 0.35, 160, 90, "a"), 0, 0.5)
    colocar(y, aterrissar(rng, 0), amostras(0.45), 0.9)
    colocar(y, tecido(rng, 0.5, 250, 1000, 0.2), amostras(0.42), 0.3)
    ex = respiro(rng, 1.1, 300, 1500, 0.6)
    colocar(y, ex, amostras(0.9), 0.5)
    colocar(y, sino(rng, 2.4, 82, 1.6, 0.5, 0.6), amostras(0.8), 0.35)
    y = reverb(y, 1.6, 0.2, 3000, rng)
    return suavizar_bordas(normalizar(y, -1), 0.002, 0.2)


def morte_corpo(rng, i):
    n = amostras(0.9)
    y = np.zeros(n)
    colocar(y, baque(rng, 0.5, 100, 40, 0.08, 1.0), amostras(0.0), 0.8)
    colocar(y, baque(rng, 0.4, 120, 45, 0.06, 1.0), amostras(rng.uniform(0.16, 0.24)), 1.0)
    colocar(y, tecido(rng, 0.4, 250, 1100, 0.2), amostras(0.05), 0.4)
    colocar(y, estalos(rng, 0.4, 60, 1200, 5000, 0.002, mod=lambda t: np.exp(-t / 0.1)), amostras(0.2), 0.3)
    return suavizar_bordas(normalizar(y, -1), 0.0005)


# ---------------------------------------------------------------- passos


def passo_terra(rng, i):
    n = amostras(0.22)
    y = np.zeros(n)
    calc = baque(rng, 0.18, rng.uniform(85, 110), 55, 0.025, 1.5, 350)
    colocar(y, calc, 0, 1.0)
    colocar(y, baque(rng, 0.12, 120, 70, 0.015, 1.5, 600), amostras(rng.uniform(0.035, 0.055)), 0.5)
    y += estalos(rng, 0.22, 90, 2000, 7000, 0.0015, mod=lambda t: np.exp(-t / 0.05)) * 0.12
    return suavizar_bordas(normalizar(y, -1), 0.0005)


def passo_folhas(rng, i):
    n = amostras(0.3)
    y = baque(rng, 0.3, 95, 60, 0.02, 1.0, 300) * 0.5
    y += estalos(rng, 0.3, 380, 1800, 9000, 0.004, 0.8, mod=lambda t: np.exp(-t / 0.07)) * 0.9
    y += passa_alta(ruido(rng, n), 2500) * env_perc(n, 0.004, 0.05) * 0.15
    return suavizar_bordas(normalizar(y, -1), 0.0005)


def passo_agua(rng, i):
    n = amostras(0.4)
    y = passa_banda(ruido(rng, n), 400, 3500) * env_perc(n, 0.004, 0.06) * 0.6
    y += passa_baixa(ruido(rng, n), 400) * env_perc(n, 0.01, 0.09) * 0.5  # massa d'água
    for _ in range(rng.integers(5, 10)):  # bolhas: senos que sobem
        d = amostras(rng.uniform(0.015, 0.04))
        f0 = rng.uniform(450, 1500)
        f = np.linspace(f0, f0 * rng.uniform(1.3, 1.8), d)
        b = oscilador(f) * np.exp(-np.arange(d) / (d / 3))
        colocar(y, b, amostras(rng.uniform(0.01, 0.2)), rng.uniform(0.05, 0.18))
    return suavizar_bordas(normalizar(y, -1), 0.001)


def passo_pedra(rng, i):
    n = amostras(0.2)
    y = baque(rng, 0.2, 140, 90, 0.012, 0.8, 900) * 0.6
    y += passa_banda(ruido(rng, n), 1500, 6000) * env_perc(n, 0.0003, 0.008) * 0.9
    y += modal(n, rng.uniform(1600, 3200, 3), [0.3, 0.2, 0.1], [0.02, 0.015, 0.01], rng)
    y += estalos(rng, 0.2, 60, 3000, 8000, 0.0012, mod=lambda t: np.exp(-t / 0.04)) * 0.25
    return suavizar_bordas(normalizar(y, -1), 0.0005)



def passo_lobo(rng, i):
    """Patas de lobo: quatro toques macios e rápidos + unhas na terra."""
    n = amostras(0.35)
    y = np.zeros(n)
    t = 0.0
    for k in range(4):
        colocar(y, baque(rng, 0.08, 160, 90, 0.012, 1.5, 700), amostras(t), rng.uniform(0.4, 0.8))
        colocar(y, estalos(rng, 0.04, 200, 2500, 7000, 0.001), amostras(t), 0.25)
        t += rng.uniform(0.05, 0.09)
    return suavizar_bordas(normalizar(y, -1), 0.0005)


def passo_urso(rng, i):
    """Passo de urso: peso grave que faz o chão tremer + folhas amassadas."""
    n = amostras(0.6)
    y = saturar(baque(rng, 0.6, rng.uniform(70, 80), 32, 0.13, 1.2, 300) * 1.3, 3.0) * 0.45
    colocar(y, passo_folhas(rng, 0), amostras(0.01), 1.0)
    y += passa_banda(ruido(rng, n), 300, 1400) * env_perc(n, 0.002, 0.07) * 1.2  # terra amassada
    y += passa_baixa(marrom(rng, n), 90) * env_perc(n, 0.01, 0.15) * 0.4
    return suavizar_bordas(saturar(normalizar(y, -1), 1.3), 0.0005)


# ---------------------------------------------------------------- criaturas


def lobo_uivo(rng, i):
    partes = []
    def folego(d, forte):
        m = amostras(d)
        x = ruido(rng, m)
        b = ressoador(x, 1100, 400) * 0.7 + passa_banda(x, 400, 2500) * 0.3
        return b / (np.std(b) + 1e-9) * env_pontos(m, [(0, 0), (d * 0.4, forte), (d, 0)]) * 0.12
    partes.append(folego(rng.uniform(0.3, 0.45), 1.0))
    for frase in range(2):
        dur = rng.uniform(2.0, 2.5) if frase == 0 else rng.uniform(1.0, 1.4)
        n = amostras(dur)
        t = np.arange(n) / SR
        base = rng.uniform(360, 420) * (1.0 if frase == 0 else 1.08)
        topo = base * rng.uniform(1.45, 1.65)
        f0 = contorno(rng, n, [(0, base), (0.4, topo), (dur * 0.7, topo * 0.97), (dur, base * 0.8)], 0.012, 1.5)
        # vibrato com taxa que passeia (4–7 Hz) e entra devagar
        taxa = 5.5 + 1.2 * passeio(rng, n, 0.8)
        vib = np.sin(2 * np.pi * np.cumsum(taxa) / SR) * 0.014 * np.clip((t - 0.35) / 0.4, 0, 1)
        f0 = f0 * (1 + vib)
        F1 = curva(n, [(0, 620), (0.45, 900), (dur * 0.8, 820), (dur, 560)])  # "uu-AA-uu"
        F2 = curva(n, [(0, 1250), (0.45, 1550), (dur, 1150)])
        v = trato(rng, f0, [(F1, 160, 1.0), (F2, 220, 0.45), (2800, 300, 0.1)], jitter=0.006, shimmer=0.05, sopro=0.12, aberta=0.7)
        v *= env_pontos(n, [(0, 0), (0.2, 0.75), (0.55, 1.0), (dur * 0.8, 0.85), (dur, 0)])
        partes.append(v)
        partes.append(folego(rng.uniform(0.35, 0.5), 1.3))
    y = np.concatenate(partes)
    y = reverb(y, 2.0, 0.22, 4000, rng)  # perto: menos eco que antes
    return suavizar_bordas(normalizar(y, -1), 0.01, 0.2)


def lobo_mordida(rng, i):
    dur = rng.uniform(0.38, 0.48)
    n = amostras(dur)
    f0 = curva(n, [(0, rng.uniform(150, 190)), (dur, rng.uniform(110, 140))])
    y = voz(rng, n, f0, [(620, 1.0), (1250, 0.6), (2600, 0.3)], 0.45, 0.9, 35) * env_pontos(n, [(0, 0), (0.04, 1), (dur * 0.7, 0.8), (dur, 0)])
    # estalo dos dentes
    for k, dt in enumerate((dur * 0.72, dur * 0.72 + 0.018)):
        d = amostras(0.008)
        c = passa_banda(ruido(rng, d), 1800, 6000) * np.exp(-np.arange(d) / (d / 4))
        colocar(y, c, amostras(dt), 1.2 / (k + 1))
    return suavizar_bordas(saturar(normalizar(y, -1), 1.6), 0.002)


def lobo_ganido(rng, i):
    dur = rng.uniform(0.6, 0.85)
    n = amostras(dur)
    t = np.arange(n) / SR
    f0 = curva(n, [(0, rng.uniform(750, 850)), (dur * 0.3, rng.uniform(1250, 1400)), (dur, rng.uniform(650, 750))])
    f0 *= 1 + 0.03 * np.sin(2 * np.pi * 9 * t)
    y = voz(rng, n, f0, [(1100, 1.0), (2600, 0.4)], 0.25, 0.1, forma="serra", q=3)
    y *= env_pontos(n, [(0, 0), (0.03, 1), (dur * 0.6, 0.7), (dur, 0)])
    return suavizar_bordas(normalizar(y, -1), 0.003, 0.05)


def javali_grunhido(rng, i):
    """Grunhidos nasais curtos em rajada (formantes baixos, banda estreita), bufo pelo focinho."""
    dur = rng.uniform(0.75, 0.95)
    n = amostras(dur)
    y = np.zeros(n)
    t = 0.0
    for k in range(rng.integers(3, 6)):
        d = rng.uniform(0.07, 0.15)
        m = amostras(d)
        f0 = contorno(rng, m, [(0, rng.uniform(95, 130)), (d, rng.uniform(70, 90))], 0.08, 20)
        nasal = [(260, 70, 1.0), (1050, 140, 0.35), (2300, 200, 0.12)]
        g = trato(rng, f0, nasal, jitter=0.05, shimmer=0.3, sopro=0.35, rosnado=0.5, rosnado_hz=45, sub=0.3, aberta=0.55)
        g *= env_pontos(m, [(0, 0), (0.008, 1), (d * 0.5, 0.75), (d, 0)])
        colocar(y, g, amostras(t), rng.uniform(0.7, 1.0))
        t += d + rng.uniform(0.02, 0.08)
        if t > dur - 0.2:
            break
    # bufo: ar forte pelo focinho
    b = amostras(0.18)
    bufo = passa_banda(ruido(rng, b), 700, 3200) * env_pontos(b, [(0, 0), (0.01, 1), (0.18, 0)])
    colocar(y, bufo, amostras(min(t, dur - 0.2)), 0.35)
    y += baque(rng, dur, 80, 45, 0.05, 0.6)[:n] * 0.25  # peito
    return suavizar_bordas(saturar(normalizar(y, -1), 1.6), 0.002)


def javali_investida(rng, i):
    dur = 1.4
    n = amostras(dur)
    y = np.zeros(n)
    # guincho rouco (trato vocal agudo e áspero)
    m = amostras(0.6)
    f0 = contorno(rng, m, [(0, 420), (0.12, 760), (0.45, 690), (0.6, 520)], 0.05, 8) * rng.uniform(0.9, 1.1)
    gu = trato(rng, f0, [(900, 160, 1.0), (1700, 200, 0.7), (3000, 300, 0.3)], jitter=0.04, shimmer=0.25, sopro=0.3, rosnado=0.45, rosnado_hz=55, aberta=0.4)
    colocar(y, gu * env_pontos(m, [(0, 0), (0.03, 1), (0.45, 0.8), (0.6, 0)]), 0, 0.75)
    colocar(y, javali_grunhido(rng, 0), amostras(0.55), 0.5)
    tc = 0.15
    while tc < dur - 0.15:  # cascos em galope (pares)
        colocar(y, baque(rng, 0.12, 130, 60, 0.02, 1.4, 900), amostras(tc), rng.uniform(0.5, 0.9))
        colocar(y, baque(rng, 0.12, 120, 60, 0.02, 1.4, 900), amostras(tc + 0.045), rng.uniform(0.3, 0.6))
        tc += rng.uniform(0.15, 0.2)
    y += marrom(rng, n) * env_pontos(n, [(0, 0), (0.3, 0.1), (1.2, 0.1), (dur, 0)]) * 0.4
    return suavizar_bordas(saturar(normalizar(y, -1), 1.5), 0.002, 0.08)


def urso_rugido(rng, i):
    dur = rng.uniform(1.6, 2.0)
    n = amostras(dur)
    f0 = contorno(rng, n, [(0, rng.uniform(70, 85)), (0.3, rng.uniform(105, 125)), (dur * 0.65, rng.uniform(90, 105)), (dur, 60)], 0.06, 4)
    # boca abrindo: F1/F2 sobem e voltam
    F1 = curva(n, [(0, 280), (0.35, 420), (dur * 0.75, 380), (dur, 300)])
    F2 = curva(n, [(0, 650), (0.35, 900), (dur, 700)])
    form = [(F1, 110, 1.0), (F2, 140, 0.85), (1500, 200, 0.6), (2400, 260, 0.45), (3300, 320, 0.2)]
    y = trato(rng, f0, form, jitter=0.05, shimmer=0.3, sopro=0.4, rosnado=0.7, rosnado_hz=rng.uniform(32, 50), sub=0.45, aberta=0.6)
    y *= env_pontos(n, [(0, 0), (0.12, 0.85), (0.4, 1.0), (dur * 0.75, 0.8), (dur, 0)])
    y = saturar(y / (np.max(np.abs(y)) + 1e-9), 3.0)
    peito = passa_baixa(marrom(rng, n), 160) * env_pontos(n, [(0, 0), (0.25, 0.35), (dur, 0)])
    y += peito
    colocar(y, baque(rng, 0.5, 90, 38, 0.12, 1.0), 0, 0.5)  # o corpo se joga para a frente
    y = reverb(y, 1.0, 0.15, 3000, rng)
    return suavizar_bordas(normalizar(y, -1), 0.005, 0.15)


def urso_patada(rng, i):
    n = amostras(0.7)
    y = np.zeros(n)
    colocar(y, zunido(rng, 0.32, 200, 900, 300, 0.9, 0.6, 1.2), 0, 0.8)
    colocar(y, baque(rng, 0.4, 100, 36, 0.12, 1.2), amostras(0.28), 1.2)
    colocar(y, estalos(rng, 0.3, 100, 1000, 5000, 0.003, mod=lambda t: np.exp(-t / 0.07)), amostras(0.28), 0.4)
    return suavizar_bordas(saturar(normalizar(y, -1), 1.4), 0.002)


def vibora_sibilo(rng, i):
    dur = rng.uniform(0.8, 1.1)
    n = amostras(dur)
    t = np.arange(n) / SR
    y = passa_banda(ruido(rng, n), 3500, 10000, 3)
    y = ressonante(y, rng.uniform(5500, 6500), 2) + y * 0.6
    y *= 1 + 0.25 * np.sin(2 * np.pi * rng.uniform(12, 18) * t)
    y *= env_pontos(n, [(0, 0), (0.08, 1), (dur * 0.6, 0.8), (dur, 0)])
    return suavizar_bordas(normalizar(y, -1), 0.005, 0.05)


def aranha_passos(rng, i):
    dur = rng.uniform(0.6, 0.8)
    pernas = lambda t: 0.5 + 0.5 * np.sin(2 * np.pi * 14 * t) ** 2
    y = estalos(rng, dur, 70, 2000, 7500, 0.0018, 0.6, pernas)
    y += estalos(rng, dur, 30, 700, 2000, 0.003, 0.6) * 0.5
    n = len(y)
    y *= env_pontos(n, [(0, 0), (0.05, 1), (dur * 0.8, 1), (dur, 0)])
    return suavizar_bordas(saturar(normalizar(y, -1), 4.0))  # cliques: comprime para ganhar corpo


def aranha_cuspe(rng, i):
    n = amostras(0.6)
    y = passa_banda(ruido(rng, n), 900, 3500) * env_perc(n, 0.002, 0.03) * 1.2  # "pt"
    vis = passa_baixa(ruido(rng, n), 900) * (0.5 + 0.5 * np.sin(2 * np.pi * 23 * np.arange(n) / SR)) * env_pontos(n, [(0, 0), (0.05, 0.7), (0.4, 0.3), (0.6, 0)])
    y += vis * 0.6
    y += zunido(rng, 0.6, 2400, 1400, 600, 1.5, 0.15) * 0.5
    return suavizar_bordas(normalizar(y, -1), 0.001)


def centopeia_chocalho(rng, i):
    dur = rng.uniform(1.1, 1.4)
    onda = lambda t: 0.35 + 0.65 * (0.5 + 0.5 * np.sin(2 * np.pi * 5.5 * t)) ** 2
    y = estalos(rng, dur, 160, 900, 3800, 0.003, 0.5, onda)
    n = len(y)
    y += estalos(rng, dur, 60, 300, 900, 0.006, 0.5, onda) * 0.8  # placas grandes
    y += passa_banda(ruido(rng, n), 200, 700) * 0.08
    y *= env_pontos(n, [(0, 0), (0.1, 1), (dur * 0.8, 0.9), (dur, 0)])
    return suavizar_bordas(saturar(normalizar(y, -1), 3.0), 0.002, 0.05)


# ---------------------------------------------------------------- perigos


def pedras_rolando(rng, i):
    dur = 2.4
    n = amostras(dur)
    y = passa_baixa(marrom(rng, n), 250) * env_pontos(n, [(0, 0), (0.3, 0.6), (1.8, 0.7), (dur, 0)]) * 0.6
    t = 0.05
    while t < dur - 0.2:
        g = np.exp(-((t - 1.0) ** 2) / 0.8)
        colocar(y, baque(rng, 0.25, rng.uniform(90, 200), 50, 0.04, 1.5, 1200), amostras(t), 0.3 + 0.7 * g * rng.random())
        colocar(y, passo_pedra(rng, 0), amostras(t + 0.01), 0.25 * rng.random())
        t += rng.exponential(0.09)
    return suavizar_bordas(saturar(normalizar(y, -1), 1.3), 0.005, 0.1)


def enxame_laco(rng, i):
    """Laço 6 s: 12 vespas, cada uma num passeio 3D em volta do vespeiro (ouvinte a 2 m):
    nível ~ 1/d, Doppler pela velocidade radial, AM própria das asas; leito de zumbido baixo."""
    dur, cross = 6.0, 1.0
    n = amostras(dur + cross)
    t = np.arange(n) / SR
    y = np.zeros(n)
    C = 343.0
    for v in range(12):
        # posição: órbita irregular (raio 0,3–2,5 m) + passeio; às vezes passa rente ao ouvinte
        r = 0.8 + 0.9 * np.abs(passeio(rng, n, 0.4))
        ang = np.cumsum(rng.uniform(1.5, 4.0) * (1 + 0.5 * passeio(rng, n, 0.5))) / SR + rng.uniform(0, 6.3)
        alt = 0.6 * passeio(rng, n, 0.5)
        px, pz = r * np.cos(ang), r * np.sin(ang)
        d = np.sqrt((px - 2.0) ** 2 + pz ** 2 + alt ** 2) + 0.15
        vr = np.gradient(d) * SR
        f = rng.uniform(180, 260) * (1 + 0.02 * passeio(rng, n, 3.0)) * C / (C + vr)
        asa = 0.65 + 0.35 * np.sin(2 * np.pi * np.cumsum(rng.uniform(8, 16) * (1 + 0.2 * passeio(rng, n, 1.0))) / SR)
        voz = oscilador(f, "serra") * asa / d
        y += passa_banda(voz, 300, 4000) * rng.uniform(0.5, 1.0)
    leito = passa_banda(ruido(rng, n), 200, 900) * 0.03 + passa_banda(oscilador(np.full(n, 205.0), "serra"), 300, 2500) * 0.03
    y += leito
    y = laco_cruzado(y, amostras(cross))
    return normalizar(y, -2)


def fogo_laco(rng, i):
    dur, cross = 5.0, 1.0
    n = amostras(dur + cross)
    t = np.arange(n) / SR
    ronco = passa_baixa(marrom(rng, n), 150) * (0.75 + 0.25 * np.sin(2 * np.pi * 0.6 * t + 0.4 * passeio(rng, n, 0.5))) * 0.55
    chama = passa_banda(rosa(rng, n), 300, 1200) * (0.5 + 0.5 * np.abs(passeio(rng, n, 2.0))) * 0.25
    chiado = passa_baixa(passa_alta(ruido(rng, n), 1500), 6000, 4) * 0.04
    y = ronco + chama + chiado
    # estalos: impulsos esparsos por ressoadores agudos (seiva estourando), alguns em rajada
    tt = 0.0
    while tt < dur + cross - 0.05:
        tt += rng.exponential(0.11)
        rajada = rng.random() < 0.15
        for k in range(rng.integers(2, 5) if rajada else 1):
            m = amostras(0.03)
            imp = np.zeros(m)
            imp[0] = 1.0
            imp[1:4] = rng.uniform(-0.5, 0.5, 3)
            c = ressonante(imp, rng.uniform(1500, 5000), rng.uniform(4, 10))
            c += passa_banda(ruido(rng, m), 800, 5000) * np.exp(-np.arange(m) / 40) * 0.3
            colocar(y, c, amostras(tt + k * rng.uniform(0.008, 0.03)), rng.uniform(0.2, 1.0) * 1.6)
    for k in range(int(dur)):  # estouros de tronco: graves
        colocar(y, baque(rng, 0.15, 220, 90, 0.02, 1.5, 2500), amostras(rng.uniform(0, dur + cross - 0.2)), 0.35)
    y = passa_baixa(y, 7000, 2)
    y = laco_cruzado(y, amostras(cross))
    return normalizar(y, -2)


def fogo_acende(rng, i):
    n = amostras(1.2)
    t = np.arange(n) / SR
    fc = 200 + 2500 * np.clip(t / 0.25, 0, 1)
    y = svf_varredura(ruido(rng, n), fc, 0.9, "lp") * env_pontos(n, [(0, 0), (0.15, 1), (0.4, 0.5), (1.2, 0)])
    y += baque(rng, 1.2, 80, 40, 0.15, 0.5) * 0.4
    y += estalos(rng, 1.2, 25, 1500, 7000, 0.003, mod=lambda t: np.clip(t / 0.3, 0, 1)) * 0.5
    return suavizar_bordas(normalizar(y, -1), 0.005, 0.1)


def rede(rng, i):
    n = amostras(1.0)
    y = np.zeros(n)
    colocar(y, zunido(rng, 0.35, 400, 1500, 500, 0.8, 0.6), 0, 0.7)
    # cordas rangendo: atrito de baixa freq com AM irregular
    m = amostras(0.6)
    rang = voz(rng, m, curva(m, [(0, 180), (0.6, 140)]) * rng.uniform(0.9, 1.1), [(900, 1), (2200, 0.5)], 0.3, 1.0, 60, "serra", 6)
    colocar(y, rang * env_pontos(m, [(0, 0), (0.05, 1), (0.6, 0)]), amostras(0.3), 0.25)
    colocar(y, baque(rng, 0.3, 110, 50, 0.05, 1.2), amostras(0.32), 0.7)
    colocar(y, tecido(rng, 0.4, 300, 1500, 0.2), amostras(0.32), 0.5)
    return suavizar_bordas(normalizar(y, -1), 0.002)


def estacas(rng, i):
    n = amostras(0.8)
    y = np.zeros(n)
    colocar(y, esp_acerto_madeira(rng, 0), 0, 0.6)  # tampa de folhas e galhos cede
    colocar(y, passo_folhas(rng, 0), 0, 0.6)
    colocar(y, baque(rng, 0.5, 100, 40, 0.1, 1.0), amostras(0.12), 1.0)
    colocar(y, esp_acerto_carne(rng, 0), amostras(0.14), 0.6)
    return suavizar_bordas(normalizar(y, -1), 0.001)


def tora_balanco(rng, i):
    n = amostras(1.3)
    y = np.zeros(n)
    colocar(y, zunido(rng, 1.0, 120, 500, 160, 0.8, 0.55, 1.5), 0, 1.0)
    m = amostras(0.5)
    rang = voz(rng, m, curva(m, [(0, 90), (0.5, 70)]), [(500, 1), (1300, 0.5)], 0.3, 1.0, 40, "serra", 6)
    colocar(y, rang * env_pontos(m, [(0, 0), (0.1, 1), (0.5, 0)]), 0, 0.2)
    return suavizar_bordas(normalizar(y, -1), 0.005, 0.1)


def sininhos(rng, i):
    n = amostras(1.6)
    y = np.zeros(n)
    for k in range(rng.integers(5, 9)):
        f = rng.choice([1980, 2350, 2640, 2960]) * rng.uniform(0.99, 1.01)
        parc = [(f, 1.0, 0.3), (f * 1.52, 0.25, 0.2), (f * 2.76, 0.35, 0.12)]
        parc = [q for q in parc if q[0] < 9500]  # nada acima de ~10 kHz
        s = modal(amostras(0.9), [q[0] for q in parc], [q[1] for q in parc], [q[2] for q in parc], rng)
        s += passa_banda(ruido(rng, amostras(0.9)), 2000, 6000) * env_perc(amostras(0.9), 0.0005, 0.004) * 0.3
        colocar(y, s, amostras(rng.uniform(0, 0.7)), rng.uniform(0.3, 1.0))
    y = reverb(y, 1.0, 0.2, 7000, rng)
    return suavizar_bordas(normalizar(passa_baixa(y, 9500, 4), -2), 0.001, 0.1)


def veneno(rng, i):
    n = amostras(1.4)
    y = passa_banda(ruido(rng, n), 1500, 6000) * env_pontos(n, [(0, 0), (0.2, 0.6), (1.0, 0.4), (1.4, 0)]) * 0.5
    for _ in range(14):
        d = amostras(rng.uniform(0.03, 0.08))
        f0 = rng.uniform(150, 400)
        b = oscilador(np.linspace(f0, f0 * 1.6, d)) * np.exp(-np.arange(d) / (d / 3))
        colocar(y, b, amostras(rng.uniform(0, 1.2)), 0.5)
    return suavizar_bordas(normalizar(y, -2), 0.01, 0.1)


# ---------------------------------------------------------------- interface


def ui_vaga(rng, i):
    """Uma vaga ocupada (uma pena se apaga): sino grave e curto."""
    y = sino(rng, 2.6, 196, 1.2, 0.8, 0.7)
    y = reverb(y, 1.6, 0.25, 4000, rng)
    return suavizar_bordas(normalizar(y, -3), 0.001, 0.2)


def ui_pedra_acesa(rng, i):
    n = amostras(2.6)
    y = np.zeros(n)
    colocar(y, fogo_acende(rng, 0), 0, 0.6)
    colocar(y, sino(rng, 2.2, 392, 1.0, 0.4, 1.1), amostras(0.08), 0.5)
    colocar(y, modal(amostras(2.0), [784, 1175, 1568], [0.4, 0.3, 0.2], [0.8, 0.6, 0.4], rng), amostras(0.25), 0.4)
    y = reverb(y, 1.8, 0.3, 6000, rng)
    return suavizar_bordas(normalizar(y, -2), 0.002, 0.2)


def taiko(rng, f0=95, decai=0.45, forte=1.0):
    d = decai * 3
    n = amostras(d)
    t = np.arange(n) / SR
    f = curva(n, [(0, f0 * 1.5), (0.03, f0), (d, f0 * 0.85)])
    y = oscilador(f) * np.exp(-t / decai)
    y += 0.35 * oscilador(f * 1.59) * np.exp(-t / (decai * 0.35))
    y += 0.2 * oscilador(f * 2.13) * np.exp(-t / (decai * 0.2))
    y += passa_baixa(ruido(rng, n), 1500) * np.exp(-t / 0.012) * 0.5
    y += passa_banda(ruido(rng, n), 500, 2500) * np.exp(-t / 0.02) * 0.35  # couro
    y *= np.clip(t / 0.0015, 0, 1)
    return saturar(y * forte, 1.4)


def ka(rng):
    """Batida na borda do tambor."""
    n = amostras(0.12)
    y = passa_banda(ruido(rng, n), 1500, 5000) * env_perc(n, 0.0004, 0.01)
    y += modal(n, [1250, 2100], [0.4, 0.2], [0.03, 0.02], rng)
    return y


def ui_titulo(rng, i):
    n = amostras(6.0)
    y = np.zeros(n)
    colocar(y, taiko(rng, 70, 0.7, 1.4), 0, 0.55)
    colocar(y, sino(rng, 5.5, 110, 3.0, 0.6, 1.3), amostras(0.02), 0.9)
    colocar(y, sino(rng, 4.5, 220, 2.2, 0.8, 1.2), amostras(0.02), 0.45)  # oitava: o celular ouve o sino
    colocar(y, taiko(rng, 80, 0.5, 1.0), amostras(1.8), 0.3)
    y = reverb(y, 3.0, 0.3, 3500, rng)
    return suavizar_bordas(normalizar(y, -1), 0.001, 0.5)


def ui_chegada(rng, i):
    n = amostras(5.0)
    y = np.zeros(n)
    colocar(y, taiko(rng, 80, 0.6, 1.2), 0, 1.0)
    colocar(y, sino(rng, 4.5, 165, 2.5, 0.6, 1.2), amostras(0.02), 0.8)
    colocar(y, sino(rng, 4.0, 247, 2.0, 0.6, 1.2), amostras(0.6), 0.5)
    y = reverb(y, 3.0, 0.3, 4500, rng)
    return suavizar_bordas(normalizar(y, -1), 0.001, 0.5)


def ui_falha(rng, i):
    n = amostras(5.0)
    y = np.zeros(n)
    colocar(y, sino(rng, 4.5, 98, 2.5, 2.2, 0.6), 0, 0.9)  # batimento largo = desafinado, sombrio
    colocar(y, sino(rng, 4.0, 104, 2.0, 1.5, 0.5), amostras(0.03), 0.5)
    y = reverb(y, 3.0, 0.35, 2500, rng)
    return suavizar_bordas(normalizar(y, -2), 0.001, 0.5)


def ui_coleta(rng, i):
    y = modal(amostras(0.9), [1318, 1975, 2637], [1, 0.5, 0.25], [0.35, 0.25, 0.15], rng)
    y = colocar(y, modal(amostras(0.8), [1760, 2637], [0.8, 0.3], [0.3, 0.2], rng), amostras(0.07), 0.8)
    y = reverb(y, 0.9, 0.2, 8000, rng)
    return suavizar_bordas(normalizar(y, -4), 0.001, 0.1)


def cura(rng, i):
    n = amostras(1.6)
    t = np.arange(n) / SR
    y = np.zeros(n)
    for k, f in enumerate([523, 659, 784, 1046]):
        s = np.sin(2 * np.pi * f * t) * env_pontos(n, [(0, 0), (0.1 + k * 0.12, 0), (0.25 + k * 0.12, 0.5), (1.6, 0)])
        y += s
    y += passa_alta(ruido(rng, n), 4000) * env_pontos(n, [(0, 0), (0.4, 0.08), (1.6, 0)])
    y = reverb(y, 1.4, 0.3, 7000, rng)
    return suavizar_bordas(normalizar(y, -3), 0.005, 0.2)


def enfeiticada(rng, i):
    """Atravessar a névoa 'errada': sopro invertido que cresce e corta, ressoa abafado."""
    n = amostras(2.6)
    t = np.arange(n) / SR
    sw = passa_banda(ruido(rng, n), 200, 2500) * np.clip(t / 1.4, 0, 1) ** 3 * (t < 1.4)
    dr = (np.sin(2 * np.pi * 55 * t) + 0.6 * np.sin(2 * np.pi * 58.27 * t) + 0.3 * np.sin(2 * np.pi * 110.5 * t)) * env_pontos(n, [(0, 0), (1.2, 0.5), (1.45, 0.6), (2.6, 0)])
    y = reverb(sw * 0.8 + dr * 0.4, 2.0, 0.45, 2000, rng)
    return suavizar_bordas(normalizar(y, -2), 0.01, 0.3)


# ---------------------------------------------------------------- ambientes (estéreo, laço)


def passaro(rng, tipo=None):
    """Um canto: 7 tipos (sobe, desce, trinado, duas notas, gorjeio FM, tique-tique, assobio longo)."""
    tipo = rng.integers(0, 7) if tipo is None else tipo
    partes = []
    def nota(f, d, harm=0.15):
        m = len(f)
        return (oscilador(f) + harm * oscilador(f * 2)) * env_sino(m, 0.3, 1.0)
    if tipo in (0, 1):
        for k in range(rng.integers(2, 6)):
            d = rng.uniform(0.05, 0.13)
            m = amostras(d)
            a, b = (rng.uniform(2400, 3000), rng.uniform(3600, 4400)) if tipo == 0 else (rng.uniform(4200, 5000), rng.uniform(2700, 3300))
            partes += [nota(np.linspace(a, b, m), d), np.zeros(amostras(rng.uniform(0.03, 0.12)))]
    elif tipo == 2:  # trinado: AM rápida numa nota que cai
        d = rng.uniform(0.5, 1.0)
        m = amostras(d)
        f = np.linspace(rng.uniform(3800, 4600), rng.uniform(3000, 3500), m)
        tr = 0.5 + 0.5 * np.sign(np.sin(2 * np.pi * rng.uniform(18, 28) * np.arange(m) / SR))
        partes.append(nota(f, d, 0.1) * passa_baixa(tr, 300, 1))
    elif tipo == 3:  # duas notas descendo (chamado)
        f1 = rng.uniform(1100, 1500)
        for k in range(rng.integers(1, 3)):
            for f in (f1, f1 * 0.84):
                m = amostras(0.22)
                partes += [nota(np.full(m, f), 0.22, 0.3), np.zeros(amostras(0.08))]
            partes.append(np.zeros(amostras(0.35)))
    elif tipo == 4:  # gorjeio FM
        d = rng.uniform(0.4, 0.8)
        m = amostras(d)
        f = rng.uniform(2200, 2900) * (1 + 0.18 * np.sin(2 * np.pi * rng.uniform(9, 16) * np.arange(m) / SR)) * np.linspace(1, rng.uniform(0.85, 1.2), m)
        partes.append(nota(f, d, 0.2))
    elif tipo == 5:  # tique-tique seco
        for k in range(rng.integers(4, 9)):
            m = amostras(0.018)
            f = np.full(m, rng.uniform(5000, 6200))
            partes += [nota(f, 0.018, 0.0), np.zeros(amostras(rng.uniform(0.05, 0.09)))]
    else:  # assobio longo que sobe e desce
        d = rng.uniform(0.7, 1.1)
        m = amostras(d)
        f = curva(m, [(0, rng.uniform(1800, 2200)), (d * 0.4, rng.uniform(2700, 3100)), (d, rng.uniform(2000, 2300))])
        partes.append(nota(f, d, 0.25))
    return np.concatenate(partes)


def vento(rng, n, intensidade=1.0):
    """Vento estéreo com rajadas lentas + farfalhar de folhas nas rajadas."""
    raj = passa_baixa(ruido(rng, n), 0.15, 1)
    raj = (raj - raj.min()) / (raj.max() - raj.min() + 1e-9)
    out = []
    comum = rosa(rng, n)
    for lado in range(2):
        r = 0.6 * comum + 0.8 * rosa(rng, n)
        grave = passa_baixa(r, 350) * (0.5 + 0.6 * raj)
        meio = passa_banda(r, 500, 1800) * (0.1 + 0.5 * raj ** 2)
        folhas = passa_alta(ruido(rng, n), 3000)
        g = passa_baixa(np.abs(ruido(rng, n)), 25, 1)
        folhas *= (g / (g.max() + 1e-9)) * raj ** 2 * 0.5
        out.append((grave * 0.8 + meio + folhas * 0.6) * intensidade)
    return np.stack(out, 1)


def riacho(rng, n):
    base = passa_banda(rosa(rng, n), 300, 2200) * 0.25
    y = base.copy()
    t = 0.0
    dur = n / SR
    while t < dur:
        t += rng.exponential(0.012)
        d = amostras(rng.uniform(0.01, 0.03))
        f0 = rng.uniform(500, 1800)
        b = oscilador(np.linspace(f0, f0 * rng.uniform(1.2, 1.6), d)) * np.exp(-np.arange(d) / (d / 3))
        colocar(y, b, int(t * SR), rng.uniform(0.02, 0.08))
    y = passa_baixa(y, 3000)  # distante
    return y


def amb_floresta(rng, i):
    dur, cross = 40.0, 3.0
    n = amostras(dur + cross)
    y = vento(rng, n) * 0.5
    st = riacho(rng, n)
    y += panorama(st, 0.55) * 0.5
    t = 0.5
    while t < dur + cross - 1.5:
        c = passaro(rng)
        dist = rng.uniform(0.0, 1.0)  # 0 = perto, 1 = longe: nível, agudos e eco
        pb = colocar(np.zeros(n), c, amostras(t), 0.7 * (1 - 0.8 * dist))
        pb = passa_baixa(pb, 9000 - dist * 5500)
        ec = reverb(pb[amostras(t): amostras(t) + len(c) + amostras(1.5)], 1.2, 1.0, 4000 - dist * 2000, rng)
        pan = rng.uniform(-0.9, 0.9)
        y += panorama(pb, pan)
        y += panorama(colocar(np.zeros(n), ec, amostras(t), 0.12 + 0.25 * dist), -pan * 0.5)
        t += rng.exponential(1.3) + 0.2
    for c in range(2):  # sem chiado no topo: a mata abafa
        y[:, c] = passa_baixa(y[:, c], 8000, 2)
    y = laco_cruzado(y, amostras(cross))
    return normalizar(y, -4)


def amb_nevoa(rng, i):
    """Névoa enfeitiçada: pássaros calam, drone grave que bate, ar parado."""
    dur, cross = 30.0, 3.0
    n = amostras(dur + cross)
    t = np.arange(n) / SR
    y = vento(rng, n, 0.35) * 0.45
    oscila = 1 + 0.004 * np.sin(2 * np.pi * 0.07 * t)
    dr = np.zeros((n, 2))
    for f, a, p in [(55.0, 1.0, -0.3), (58.27, 0.55, 0.3), (82.4, 0.35, 0.0), (164.8, 0.12, -0.5), (174.6, 0.08, 0.5)]:
        s = np.sin(2 * np.pi * np.cumsum(f * oscila * (1 + rng.uniform(-0.001, 0.001))) / SR) * a
        dr += panorama(s, p)
    dr *= (0.75 + 0.25 * np.sin(2 * np.pi * 0.05 * t))[:, None]
    vidro = np.sin(2 * np.pi * 1760 * t * oscila) * (0.5 + 0.5 * np.sin(2 * np.pi * 0.13 * t)) * 0.015
    y += dr * 0.22 + panorama(vidro, 0.0)
    # sussurros: sopros invertidos esparsos
    tt = 2.0
    while tt < dur + cross - 3:
        m = amostras(rng.uniform(1.2, 2.2))
        s = passa_banda(ruido(rng, m), 600, 2500) * np.linspace(0, 1, m) ** 3
        s = reverb(s, 1.5, 0.5, 2000, rng)
        y += panorama(colocar(np.zeros(n), s, amostras(tt), 0.08), rng.uniform(-1, 1))
        tt += rng.uniform(4, 8)
    y = laco_cruzado(y, amostras(cross))
    return normalizar(y, -5)


BPM = 100.0
COMPASSO = 4 * 60.0 / BPM  # 2,4 s
LACO_MUS = 8 * COMPASSO  # 19,2 s (tensão, drone e taiko têm o mesmo comprimento: ficam em fase)


def amb_tensao(rng, i):
    """Camada de tensão no combate: pulso grave em colcheias + agudos tensos."""
    L = amostras(LACO_MUS)
    n = 2 * L  # gera dois ciclos e fica com o segundo: filtros já em regime, emenda contínua
    t = np.arange(n) / SR
    q = lambda f: round(f * LACO_MUS) / LACO_MUS
    pulso = 0.5 + 0.5 * np.cos(2 * np.pi * (BPM / 60 * 2) * t)  # colcheias
    pulso = pulso ** 3
    grave = oscilador(np.full(n, q(73.42)), "serra") + oscilador(np.full(n, q(73.62)), "serra")
    grave = passa_baixa(grave, 260) * (0.4 + 0.6 * pulso)
    ag = np.zeros((n, 2))
    for f, p in [(587.3, -0.6), (622.3, 0.6), (880.0, 0.0)]:
        v = oscilador(np.full(n, q(f)), "serra")
        v = passa_banda(v, 500, 2500) * (0.5 + 0.5 * np.sin(2 * np.pi * t / LACO_MUS * 2 + p * 3) ** 2)
        ag += panorama(v, p)
    y = panorama(grave, 0) * 0.6 + ag * 0.05
    for c in range(2):
        y[:, c] = passa_baixa(y[:, c], 4500, 2)
    return normalizar(y[L:], -6)


def mus_drone(rng, i):
    L = amostras(LACO_MUS)
    n = 2 * L  # dois ciclos; o filtro tem memória: fica com o segundo (regime, emenda contínua)
    t = np.arange(n) / SR
    # frequências ajustadas para fechar ciclos inteiros em 19,2 s (sem clique na emenda)
    q = lambda f: round(f * LACO_MUS) / LACO_MUS
    y = np.zeros((n, 2))
    lfo = 0.5 + 0.5 * np.sin(2 * np.pi * t / LACO_MUS * 2)
    for f, a, p in [(36.71, 0.8, 0), (73.42, 1.0, -0.4), (73.62, 1.0, 0.4), (110.0, 0.5, -0.2), (110.2, 0.5, 0.2), (146.83, 0.2, 0)]:
        s = oscilador(np.full(n, q(f)), "serra") * a
        y += panorama(s, p)
    for c in range(2):
        y[:, c] = svf_varredura(y[:, c], 220 + 380 * lfo, 1.4, "lp")
    return normalizar(saturar(y[L:] * 0.5, 1.5), -6)


def mus_taiko(rng, i):
    n = amostras(LACO_MUS)
    y = np.zeros((n, 2))
    passo = 60.0 / BPM / 4  # semicolcheia
    # padrões por compasso (16 semicolcheias): 'O' odaiko, 'D' don, 'k' ka (borda)
    pad = [
        "O.......D.......",
        "O.......D...D...",
        "O.......D.......",
        "O...k.k.D...D.k.",
        "O.k.D.k.O.k.D.k.",
        "O.k.D.D.O.k.D.k.",
        "O.k.D.k.O.k.D.D.",
        "O.D.D.k.O.D.DDDD",
    ]
    for c, linha in enumerate(pad):
        for s, ch in enumerate(linha):
            pos = amostras((c * 16 + s) * passo)
            v = rng.uniform(0.85, 1.0)
            if ch == "O":
                y += panorama(colocar_circular(np.zeros(n), taiko(rng, 62, 0.7, 1.3), pos, v), -0.1)
            elif ch == "D":
                y += panorama(colocar_circular(np.zeros(n), taiko(rng, 118, 0.25, 1.0), pos, v * 0.7), 0.35)
            elif ch == "k":
                y += panorama(colocar_circular(np.zeros(n), ka(rng), pos, v * 0.35), -0.45)
    # reverberação circular: a cauda que passaria do fim volta para o início
    rv = reverb(y[:, 0] + y[:, 1], 2.0, 1.0, 4000, rng, estereo=True, pre=0.02)
    cauda = rv[n:]
    rv = rv[:n].copy()
    rv[: len(cauda)] += cauda
    y = y + rv * 0.14
    return normalizar(y, -3)



# ---------------------------------------------------------------- ciclo do dia e zonas (estéreo, laço)


def _cama(rng, n, nivel_vento=0.3):
    """Leito comum: vento fraco estéreo (todas as camadas de hora o têm, para o fade cruzado não 'furar')."""
    return vento(rng, n, nivel_vento) * 0.5


def _espalhar(rng, n, gerador, taxa, nivel, dist=(0.0, 1.0), eco=0.2):
    """Espalha chamadas (gerador(rng) -> mono) com distância (nível/agudos/eco) e pan aleatórios."""
    y = np.zeros((n, 2))
    t = rng.uniform(0.2, 1.0)
    dur = n / SR
    while t < dur - 2.5:
        c = gerador(rng)
        d = rng.uniform(*dist)
        pb = colocar(np.zeros(n), c, amostras(t), nivel * (1 - 0.75 * d))
        pb = passa_baixa(pb, 9000 - d * 5500)
        pan = rng.uniform(-0.95, 0.95)
        y += panorama(pb, pan)
        if eco > 0:
            seg = pb[amostras(t): amostras(t) + len(c) + amostras(1.2)]
            ec = reverb(seg, 1.2, 1.0, 3500, rng)
            y += panorama(colocar(np.zeros(n), ec, amostras(t), eco * (0.4 + d)), -pan * 0.5)
        t += rng.exponential(1.0 / taxa) + 0.15
    return y


def amb_amanhecer(rng, i):
    """Amanhecer: poucos pássaros acordando, cada vez mais; ar parado e úmido."""
    dur, cross = 30.0, 3.0
    n = amostras(dur + cross)
    y = _cama(rng, n, 0.25)
    # chamadas longas e espaçadas (assobios, duas notas, trinado)
    y += _espalhar(rng, n, lambda r: passaro(r, int(r.choice([3, 6, 2, 6]))), 0.35, 0.6, (0.3, 1.0), 0.3)
    y += _espalhar(rng, n, lambda r: passaro(r, int(r.choice([0, 1]))), 0.25, 0.35, (0.5, 1.0), 0.2)
    y = laco_cruzado(y, amostras(cross))
    return normalizar(y, -4)


def cigarra(rng):
    """Cigarra: zumbido de ~4,5 kHz em pulsos rápidos que cresce e corta."""
    d = rng.uniform(2.0, 5.0)
    m = amostras(d)
    t = np.arange(m) / SR
    f = rng.uniform(4000, 5200)
    pulso = (0.5 + 0.5 * np.sign(np.sin(2 * np.pi * rng.uniform(90, 140) * t))) ** 1
    pulso = passa_baixa(pulso, 600, 1)
    s = passa_banda(ruido(rng, m), f * 0.85, f * 1.15) * 0.6 + oscilador(np.full(m, f)) * 0.4
    env = env_pontos(m, [(0, 0), (d * 0.3, 1.0), (d * 0.85, 0.9), (d, 0)])
    return s * pulso * env


def amb_entardecer(rng, i):
    """Entardecer: cigarras em ondas, pássaros raros, vento morno."""
    dur, cross = 30.0, 3.0
    n = amostras(dur + cross)
    y = _cama(rng, n, 0.35)
    y += _espalhar(rng, n, cigarra, 0.5, 0.35, (0.2, 1.0), 0.0)
    y += _espalhar(rng, n, lambda r: passaro(r, int(r.choice([3, 6]))), 0.08, 0.35, (0.6, 1.0), 0.3)
    for c in range(2):
        y[:, c] = passa_baixa(y[:, c], 8000, 2)
    y = laco_cruzado(y, amostras(cross))
    return normalizar(y, -4)


def grilo(rng):
    """Grilo: 3–5 'cri' de 4 kHz com pulsos de 30 Hz."""
    partes = []
    f = rng.uniform(3800, 4600)
    for k in range(rng.integers(3, 6)):
        m = amostras(rng.uniform(0.06, 0.1))
        t = np.arange(m) / SR
        s = oscilador(np.full(m, f)) * (0.5 + 0.5 * np.sin(2 * np.pi * 30 * t)) ** 2 * env_sino(m, 0.3, 1.0)
        partes += [s, np.zeros(amostras(rng.uniform(0.05, 0.12)))]
    return np.concatenate(partes)


def coruja(rng):
    """Coruja: 'hu ... huhu-huuu' grave, seno com leve glissando e sopro."""
    partes = []
    f0 = rng.uniform(330, 420)
    for k, (d, g) in enumerate([(0.35, 1.0), (0.12, 0.6), (0.12, 0.6), (0.55, 1.0)]):
        m = amostras(d)
        f = np.linspace(f0 * 1.03, f0 * 0.95, m)
        s = (oscilador(f) + 0.12 * oscilador(f * 2)) * env_sino(m, 0.35, 1.0) * g
        s += passa_banda(ruido(rng, m), 300, 1200) * env_sino(m, 0.3, 1.0) * 0.05
        partes += [s, np.zeros(amostras(0.25 if k == 0 else 0.07))]
    return np.concatenate(partes)


def amb_noite(rng, i):
    """Noite: tapete de grilos, corujas ao longe, vento baixo e escuro."""
    dur, cross = 30.0, 3.0
    n = amostras(dur + cross)
    y = _cama(rng, n, 0.2)
    for c in range(2):
        y[:, c] = passa_baixa(y[:, c], 2500, 2)  # noite: o vento perde o brilho
    y += _espalhar(rng, n, grilo, 4.0, 0.22, (0.2, 1.0), 0.0)
    y += _espalhar(rng, n, coruja, 0.09, 0.45, (0.5, 1.0), 0.5)
    y = laco_cruzado(y, amostras(cross))
    return normalizar(y, -5)


def sapo(rng):
    """Sapo/rã: coaxar grave em pulsos (trato vocal curto e áspero)."""
    partes = []
    for k in range(rng.integers(2, 5)):
        d = rng.uniform(0.08, 0.16)
        m = amostras(d)
        f0 = np.full(m, rng.uniform(140, 260))
        v = trato(rng, f0, [(500, 120, 1.0), (1400, 200, 0.5)], jitter=0.04, shimmer=0.3, sopro=0.2, rosnado=0.6, rosnado_hz=rng.uniform(25, 45), aberta=0.5)
        partes += [v * env_pontos(m, [(0, 0), (0.01, 1), (d, 0)]), np.zeros(amostras(rng.uniform(0.05, 0.15)))]
    return np.concatenate(partes)


def amb_sapos(rng, i):
    dur, cross = 16.0, 2.0
    n = amostras(dur + cross)
    y = _espalhar(rng, n, sapo, 1.4, 0.5, (0.1, 1.0), 0.15)
    y = laco_cruzado(y, amostras(cross))
    return normalizar(y, -4)


def amb_rio(rng, i):
    """Rio e cachoeira: água corrente larga e chiado de queda d'água."""
    dur, cross = 20.0, 2.0
    n = amostras(dur + cross)
    t = np.arange(n) / SR
    out = []
    for lado in range(2):
        corr = riacho(rng, n) * 1.6
        corr = passa_baixa(corr, 5000)
        queda = passa_banda(rosa(rng, n), 250, 6000) * (0.8 + 0.2 * np.sin(2 * np.pi * 0.13 * t + lado)) * 0.35
        out.append(corr + queda + passa_baixa(marrom(rng, n), 120) * 0.15)
    y = np.stack(out, 1)
    y = laco_cruzado(y, amostras(cross))
    return normalizar(y, -3)


def amb_penhasco(rng, i):
    """Penhasco: vento forte com assobio em rajadas (bordas de pedra)."""
    dur, cross = 20.0, 2.5
    n = amostras(dur + cross)
    t = np.arange(n) / SR
    y = vento(rng, n, 1.0) * 0.8
    raj = passa_baixa(ruido(rng, n), 0.2, 1)
    raj = (raj - raj.min()) / (raj.max() - raj.min() + 1e-9)
    for lado in range(2):
        fc = 500 + 700 * raj + 60 * np.sin(2 * np.pi * 0.3 * t + lado)
        ass = svf_varredura(ruido(rng, n), fc, 12.0) * raj ** 2 * 0.25
        y[:, lado] += ass
    y = laco_cruzado(y, amostras(cross))
    return normalizar(y, -3)


def amb_pedreira(rng, i):
    """Pedreiras: vento seco + pedrinhas caindo com eco longo nas paredes."""
    dur, cross = 24.0, 2.5
    n = amostras(dur + cross)
    y = vento(rng, n, 0.6) * 0.6
    def queda(r):
        m = amostras(0.6)
        z = np.zeros(m)
        tt = 0.0
        for k in range(r.integers(2, 6)):
            colocar(z, passo_pedra(r, 0), amostras(tt), r.uniform(0.3, 1.0) * (0.75 ** k))
            tt += r.uniform(0.05, 0.12)
        return z
    y += _espalhar(rng, n, queda, 0.25, 0.5, (0.3, 1.0), 0.8)
    y = laco_cruzado(y, amostras(cross))
    return normalizar(y, -4)


def amb_batalha(rng, i):
    """Velho campo de batalha: vento, estandartes rasgados batendo, madeira e armaduras rangendo."""
    dur, cross = 24.0, 2.5
    n = amostras(dur + cross)
    y = vento(rng, n, 0.8) * 0.6
    def estandarte(r):
        d = r.uniform(0.8, 1.6)
        m = amostras(d)
        bate = (r.random(m) < 0.0009).astype(float)
        bate = passa_baixa(bate, 40, 1)
        b = passa_banda(ruido(r, m), 250, 2500) * (0.2 + 3 * bate / (bate.max() + 1e-9)) * env_sino(m, 0.5, 0.8)
        return b * 0.5
    def rangido(r):
        d = r.uniform(0.5, 1.1)
        m = amostras(d)
        f0 = contorno(r, m, [(0, r.uniform(90, 160)), (d, r.uniform(70, 120))], 0.1, 6)
        v = trato(r, f0, [(700, 150, 1.0), (1700, 250, 0.5)], jitter=0.08, shimmer=0.5, sopro=0.1, rosnado=0.8, rosnado_hz=r.uniform(15, 30), aberta=0.3)
        return v * env_pontos(m, [(0, 0), (0.1, 1), (d * 0.7, 0.8), (d, 0)]) * 0.4
    def lamelas(r):
        return estalos(r, 0.5, 60, 1500, 4500, 0.003, mod=lambda t: np.exp(-t / 0.15)) * 0.6
    y += _espalhar(rng, n, estandarte, 0.35, 0.6, (0.1, 0.8), 0.1)
    y += _espalhar(rng, n, rangido, 0.18, 0.5, (0.3, 1.0), 0.3)
    y += _espalhar(rng, n, lamelas, 0.12, 0.4, (0.3, 1.0), 0.3)
    y = laco_cruzado(y, amostras(cross))
    return normalizar(y, -4)


# ---------------------------------------------------------------- samurai morto (zumbi)


def gemido_morto(rng, dur, f0a=70, f0b=55):
    """Gemido gutural: glote lenta e muito irregular, rosnado, vogal 'ôô' que escurece."""
    n = amostras(dur)
    f0 = contorno(rng, n, [(0, f0a), (dur * 0.3, f0a * 1.15), (dur, f0b)], 0.08, 3)
    F1 = curva(n, [(0, 450), (dur * 0.4, 520), (dur, 380)])
    v = trato(rng, f0, [(F1, 120, 1.0), (850, 140, 0.7), (2300, 220, 0.3), (3200, 300, 0.15)], jitter=0.08, shimmer=0.4, sopro=0.45, rosnado=0.75, rosnado_hz=rng.uniform(28, 40), sub=0.5, aberta=0.6)
    v = saturar(v / (np.max(np.abs(v)) + 1e-9), 2.5)
    return v * env_pontos(n, [(0, 0), (0.15, 0.8), (dur * 0.5, 1.0), (dur * 0.85, 0.6), (dur, 0)])


def morto_gemido(rng, i):
    y = gemido_morto(rng, rng.uniform(1.2, 1.8), rng.uniform(60, 80), rng.uniform(45, 58))
    y = reverb(y, 0.9, 0.15, 3000, rng)
    return suavizar_bordas(normalizar(y, -1), 0.01, 0.1)


def morto_levanta(rng, i):
    """Saindo da terra: terra rachando, torrões caindo, ossos estalando, armadura sacudindo."""
    n = amostras(2.4)
    y = np.zeros(n)
    y += passa_baixa(marrom(rng, n), 200) * env_pontos(n, [(0, 0), (0.3, 0.8), (1.4, 0.5), (2.4, 0)]) * 0.5
    t = 0.05
    while t < 1.8:  # torrões
        colocar(y, baque(rng, 0.15, rng.uniform(110, 200), 60, 0.02, 1.5, 900), amostras(t), rng.uniform(0.2, 0.6))
        colocar(y, estalos(rng, 0.2, 150, 1200, 6000, 0.002, mod=lambda u: np.exp(-u / 0.06)), amostras(t), 0.3)
        t += rng.exponential(0.12)
    for k in range(5):  # ossos
        m = amostras(0.03)
        c = passa_banda(ruido(rng, m), 1500, 5000) * np.exp(-np.arange(m) / 60)
        colocar(y, c, amostras(rng.uniform(0.3, 1.6)), 1.2)
    colocar(y, morto_armadura(rng, 0), amostras(1.3), 0.8)
    colocar(y, gemido_morto(rng, 1.0, 75, 55), amostras(1.2), 0.5)
    return suavizar_bordas(saturar(normalizar(y, -1), 1.5), 0.005, 0.1)


def morto_armadura(rng, i):
    """Armadura velha chacoalhando (lamelas soltas, ferrugem): passos e movimento do morto."""
    n = amostras(0.5)
    y = estalos(rng, 0.5, 90, 1300, 5000, 0.004, mod=lambda t: np.exp(-t / 0.15))
    y += metal(rng, 0.5, rng.uniform(900, 1200), 0.5, 0.06) * 0.25
    y += baque(rng, 0.5, 110, 55, 0.03, 1.0, 600) * 0.5  # pé arrastando
    y += passa_banda(ruido(rng, n), 300, 1500) * env_pontos(n, [(0, 0), (0.05, 0.3), (0.4, 0)]) * 0.4
    return suavizar_bordas(saturar(normalizar(y, -1), 2.0), 0.001)


def morto_aviso(rng, i):
    """Aviso de agarrão: inspiração rouca que sobe + gemido curto e agudo (tem que furar a música)."""
    n = amostras(0.9)
    y = np.zeros(n)
    m = amostras(0.45)
    ins = passa_banda(ruido(rng, m), 600, 3500) * np.linspace(0, 1, m) ** 2
    ins = ins * (1 + 0.6 * np.sin(2 * np.pi * 35 * np.arange(m) / SR))
    colocar(y, ins, 0, 0.6)
    g = gemido_morto(rng, 0.45, rng.uniform(120, 140), rng.uniform(160, 190))
    colocar(y, g, amostras(0.4), 1.0)
    colocar(y, morto_armadura(rng, 0), amostras(0.38), 0.5)
    return suavizar_bordas(saturar(normalizar(y, -1), 1.6), 0.002, 0.05)


def morto_fim(rng, i):
    """Golpe final: estalo seco de osso + armadura desmontando + poeira."""
    n = amostras(1.4)
    y = np.zeros(n)
    m = amostras(0.06)
    crack = passa_banda(ruido(rng, m), 900, 6000) * np.exp(-np.arange(m) / 250)
    colocar(y, saturar(crack * 3, 3), 0, 1.0)
    colocar(y, esp_acerto_madeira(rng, 0), 0, 0.5)
    colocar(y, baque(rng, 0.5, 100, 40, 0.08, 1.0), amostras(0.02), 0.8)
    colocar(y, morto_armadura(rng, 0), amostras(0.1), 0.6)
    colocar(y, morte_corpo(rng, 0), amostras(0.25), 0.7)
    po = passa_banda(ruido(rng, n), 800, 6000) * env_pontos(n, [(0, 0), (0.2, 0.0), (0.35, 0.25), (1.4, 0)])
    y += po  # poeira assentando
    return suavizar_bordas(normalizar(y, -1), 0.0005, 0.1)


# ---------------------------------------------------------------- catálogo

# nome: (função, variações, pasta, estéreo, categoria do espectrograma)
SONS = {
    "esp_corte_leve": (esp_corte_leve, 4, "sfx", False, "espada"),
    "esp_corte_pesado": (esp_corte_pesado, 3, "sfx", False, "espada"),
    "esp_acerto_carne": (esp_acerto_carne, 4, "sfx", False, "espada"),
    "esp_acerto_armadura": (esp_acerto_armadura, 3, "sfx", False, "espada"),
    "esp_acerto_madeira": (esp_acerto_madeira, 3, "sfx", False, "espada"),
    "esp_bloqueio": (esp_bloqueio, 4, "sfx", False, "espada"),
    "esp_aparo_perfeito": (esp_aparo_perfeito, 3, "sfx", False, "espada"),
    "esp_brilho": (esp_brilho, 2, "sfx", False, "espada"),
    "esp_quebra_guarda": (esp_quebra_guarda, 2, "sfx", False, "espada"),
    "esp_postura_quebra": (esp_postura_quebra, 2, "sfx", False, "espada"),
    "esp_execucao": (esp_execucao, 2, "sfx", False, "espada"),
    "chute": (chute, 3, "sfx", False, "corpo"),
    "esquiva": (esquiva, 3, "sfx", False, "corpo"),
    "esquiva_perfeita": (esquiva_perfeita, 1, "sfx", False, "corpo"),
    "pulo": (pulo, 2, "sfx", False, "corpo"),
    "aterrissar": (aterrissar, 3, "sfx", False, "corpo"),
    "dano_heroi": (dano_heroi, 3, "sfx", False, "corpo"),
    "respiracao": (respiracao, 2, "sfx", False, "corpo"),
    "morte_heroi": (morte_heroi, 1, "sfx", False, "corpo"),
    "morte_corpo": (morte_corpo, 2, "sfx", False, "corpo"),
    "passo_terra": (passo_terra, 4, "sfx", False, "passos"),
    "passo_folhas": (passo_folhas, 4, "sfx", False, "passos"),
    "passo_agua": (passo_agua, 4, "sfx", False, "passos"),
    "passo_pedra": (passo_pedra, 4, "sfx", False, "passos"),
    "passo_lobo": (passo_lobo, 4, "sfx", False, "passos"),
    "passo_urso": (passo_urso, 3, "sfx", False, "passos"),
    "lobo_uivo": (lobo_uivo, 2, "sfx", False, "criaturas"),
    "lobo_mordida": (lobo_mordida, 3, "sfx", False, "criaturas"),
    "lobo_ganido": (lobo_ganido, 2, "sfx", False, "criaturas"),
    "javali_grunhido": (javali_grunhido, 3, "sfx", False, "criaturas"),
    "javali_investida": (javali_investida, 2, "sfx", False, "criaturas"),
    "urso_rugido": (urso_rugido, 2, "sfx", False, "criaturas"),
    "urso_patada": (urso_patada, 2, "sfx", False, "criaturas"),
    "vibora_sibilo": (vibora_sibilo, 2, "sfx", False, "criaturas"),
    "aranha_passos": (aranha_passos, 3, "sfx", False, "criaturas"),
    "aranha_cuspe": (aranha_cuspe, 2, "sfx", False, "criaturas"),
    "centopeia_chocalho": (centopeia_chocalho, 3, "sfx", False, "criaturas"),
    "pedras_rolando": (pedras_rolando, 2, "sfx", False, "perigos"),
    "enxame_laco": (enxame_laco, 1, "sfx", False, "perigos"),
    "fogo_laco": (fogo_laco, 1, "sfx", False, "perigos"),
    "fogo_acende": (fogo_acende, 1, "sfx", False, "perigos"),
    "rede": (rede, 2, "sfx", False, "perigos"),
    "estacas": (estacas, 2, "sfx", False, "perigos"),
    "tora_balanco": (tora_balanco, 2, "sfx", False, "perigos"),
    "sininhos": (sininhos, 2, "sfx", False, "perigos"),
    "veneno": (veneno, 1, "sfx", False, "perigos"),
    "ui_vaga": (ui_vaga, 1, "sfx", False, "interface"),
    "ui_pedra_acesa": (ui_pedra_acesa, 1, "sfx", False, "interface"),
    "ui_titulo": (ui_titulo, 1, "sfx", False, "interface"),
    "ui_chegada": (ui_chegada, 1, "sfx", False, "interface"),
    "ui_falha": (ui_falha, 1, "sfx", False, "interface"),
    "ui_coleta": (ui_coleta, 1, "sfx", False, "interface"),
    "cura": (cura, 1, "sfx", False, "interface"),
    "enfeiticada": (enfeiticada, 1, "sfx", False, "interface"),
    "amb_floresta": (amb_floresta, 1, "amb", True, "ambiente"),
    "amb_nevoa": (amb_nevoa, 1, "amb", True, "ambiente"),
    "amb_amanhecer": (amb_amanhecer, 1, "amb", True, "ambiente"),
    "amb_entardecer": (amb_entardecer, 1, "amb", True, "ambiente"),
    "amb_noite": (amb_noite, 1, "amb", True, "ambiente"),
    "amb_sapos": (amb_sapos, 1, "amb", True, "ambiente"),
    "amb_rio": (amb_rio, 1, "amb", True, "ambiente"),
    "amb_penhasco": (amb_penhasco, 1, "amb", True, "ambiente"),
    "amb_pedreira": (amb_pedreira, 1, "amb", True, "ambiente"),
    "amb_batalha": (amb_batalha, 1, "amb", True, "ambiente"),
    "morto_gemido": (morto_gemido, 3, "sfx", False, "criaturas"),
    "morto_levanta": (morto_levanta, 2, "sfx", False, "criaturas"),
    "morto_armadura": (morto_armadura, 4, "sfx", False, "criaturas"),
    "morto_aviso": (morto_aviso, 2, "sfx", False, "criaturas"),
    "morto_fim": (morto_fim, 2, "sfx", False, "criaturas"),
    "amb_tensao": (amb_tensao, 1, "amb", True, "musica"),
    "mus_drone": (mus_drone, 1, "amb", True, "musica"),
    "mus_taiko": (mus_taiko, 1, "amb", True, "musica"),
}

LACOS = {"enxame_laco", "fogo_laco", "amb_floresta", "amb_nevoa", "amb_amanhecer", "amb_entardecer", "amb_noite",
         "amb_sapos", "amb_rio", "amb_penhasco", "amb_pedreira", "amb_batalha", "amb_tensao", "mus_drone", "mus_taiko"}


def aparar_cauda(y, limiar_db=-60.0):
    """Corta o silêncio do fim (caudas de reverberação abaixo de -60 dB) com fade de 30 ms."""
    m = np.abs(y) if y.ndim == 1 else np.max(np.abs(y), 1)
    lim = np.max(m) * 10 ** (limiar_db / 20)
    acima = np.nonzero(m > lim)[0]
    if len(acima) == 0:
        return y
    fim = min(len(y), acima[-1] + amostras(0.03))
    y = y[:fim].copy()
    f = amostras(0.03)
    rampa = np.linspace(1, 0, f)
    y[-f:] *= rampa if y.ndim == 1 else rampa[:, None]
    return y


CAMADAS_Q2 = {"amb_amanhecer", "amb_entardecer", "amb_noite", "amb_sapos", "amb_rio", "amb_penhasco", "amb_pedreira", "amb_batalha"}


def semente(nome, i):
    return (zlib.crc32(nome.encode()) * 1000 + i) % (2 ** 32)


def arquivo(nome, i, n):
    return f"{nome}_{i + 1}" if n > 1 else nome


def gerar_um(nome, i, tmp):
    fn, n, pasta, estereo, _ = SONS[nome]
    rng = np.random.default_rng(semente(nome, i))
    y = np.asarray(fn(rng, i), dtype=float)
    if estereo and y.ndim == 1:
        y = np.stack([y, y], 1)
    if not estereo and y.ndim == 2:
        y = y.mean(1)
    if nome not in LACOS:
        y = aparar_cauda(y)
    # teto de -2 dBFS antes do Vorbis (o codec passa do pico original em transientes)
    if np.max(np.abs(y)) > 10 ** (-2 / 20):
        y = normalizar(y, -2)
    base = arquivo(nome, i, n)
    wav = os.path.join(tmp, base + ".wav")
    destino = os.path.join(AUDIO, pasta, base + ".ogg")
    q = ("2" if nome in CAMADAS_Q2 else "3") if estereo else "2"
    for _ in range(4):
        wavfile.write(wav, SR, (np.clip(y, -1, 1) * 32767).astype(np.int16))
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", wav, "-c:a", "libvorbis", "-q:a", q, "-ar", str(SR), "-ac", "2" if estereo else "1", destino], check=True)
        if _pico_ogg(destino) < 0.97:
            break
        y = y * 0.9  # ainda passou: abaixa 0,9 dB e codifica de novo
    return wav, destino, y


def _pico_ogg(destino):
    dec = subprocess.run(["ffmpeg", "-loglevel", "error", "-i", destino, "-f", "f32le", "-"], capture_output=True, check=True).stdout
    return float(np.max(np.abs(np.frombuffer(dec, dtype=np.float32))))


def verificar(nome, destino, y):
    """Decodifica o ogg e mede pico (corte) e emenda do laço."""
    pico = _pico_ogg(destino)
    msg = []
    if pico >= 0.999:
        msg.append(f"CORTE pico={pico:.3f}")
    if nome in LACOS:
        m = y.mean(1) if y.ndim == 2 else y
        salto = abs(m[0] - m[-1])
        tipico = np.median(np.abs(np.diff(m))) * 6 + 1e-4
        if salto > max(tipico, 0.02):
            msg.append(f"EMENDA salto={salto:.4f} (típico {tipico:.4f})")
    return pico, msg


def principal():
    ap = argparse.ArgumentParser()
    ap.add_argument("--evidencia", action="store_true")
    ap.add_argument("--so", default="")
    a = ap.parse_args()
    os.makedirs(SFX_DIR, exist_ok=True)
    os.makedirs(AMB_DIR, exist_ok=True)
    tmp = tempfile.mkdtemp(prefix="lamina_som_")
    gerados = []  # (nome, categoria, wav)
    problemas = 0
    for nome, (fn, n, pasta, est, cat) in SONS.items():
        if a.so and a.so not in nome:
            continue
        for i in range(n):
            wav, dst, y = gerar_um(nome, i, tmp)
            pico, msg = verificar(nome, dst, y)
            problemas += len(msg)
            print(f"{os.path.relpath(dst, AUDIO):40s} {len(y) / SR:6.2f}s pico {pico:.3f} {os.path.getsize(dst) / 1024:7.1f} KB {' '.join(msg)}")
            gerados.append((nome, cat, wav))
    total = sum(os.path.getsize(os.path.join(d, f)) for d in (SFX_DIR, AMB_DIR) for f in os.listdir(d) if f.endswith(".ogg"))
    print(f"total ogg: {total / 1024 / 1024:.2f} MB · problemas: {problemas}")
    if a.evidencia:
        evidencia(gerados, tmp)
    return 1 if problemas else 0


def evidencia(gerados, tmp):
    os.makedirs(EVID, exist_ok=True)
    # folha de escuta: todos os sons em sequência (laços longos cortados em 8 s), 0,5 s de silêncio
    lista = os.path.join(tmp, "folha.txt")
    sil = os.path.join(tmp, "silencio.wav")
    wavfile.write(sil, SR, np.zeros((amostras(0.5), 2), dtype=np.int16))
    partes = []
    for nome, cat, wav in gerados:
        sr, d = wavfile.read(wav)
        if d.ndim == 1:
            d = np.stack([d, d], 1)
        if nome in LACOS:
            m = amostras(8.0)
            d = d[:m].astype(float)
            d[-amostras(0.5):] *= np.linspace(1, 0, amostras(0.5))[:, None]
            d = d.astype(np.int16)
        p = os.path.join(tmp, "f_" + os.path.basename(wav))
        wavfile.write(p, SR, d)
        partes.append(p)
    with open(lista, "w") as f:
        for p in partes:
            f.write(f"file '{p}'\nfile '{sil}'\n")
    mp3 = os.path.join(EVID, "som-amostras.mp3")
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", lista, "-c:a", "libmp3lame", "-q:a", "5", mp3], check=True)
    print("folha de escuta:", os.path.relpath(mp3, RAIZ))
    # espectrograma por categoria
    cats = {}
    for nome, cat, wav in gerados:
        cats.setdefault(cat, []).append(wav)
    for cat, wavs in cats.items():
        lst = os.path.join(tmp, f"cat_{cat}.txt")
        with open(lst, "w") as f:
            for w in wavs:
                f.write(f"file '{w}'\n")
        junto = os.path.join(tmp, f"cat_{cat}.wav")
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", lst, "-ac", "1", "-ar", str(SR), junto], check=True)
        png = os.path.join(EVID, f"som-{cat}.png")
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", junto, "-lavfi", "showspectrumpic=s=1600x512:legend=1:color=intensity:scale=log:fscale=lin", png], check=True)
        print("espectrograma:", os.path.relpath(png, RAIZ))


if __name__ == "__main__":
    sys.exit(principal())
