#!/usr/bin/env python3
"""Mixagem sem ouvido: mede a sonoridade (EBU R128 pelo filtro ebur128 do ffmpeg) de cada evento
de eventos.json e calibra o volume_db para os alvos por categoria. Também simula o alto-falante de
celular (passa-banda 300 Hz–8 kHz, 4ª ordem) e confere se os sons-chave mantêm energia e identidade.

  python3 lamina-godot/audio/fonte/medir_mix.py            # só mede e escreve o relatório
  python3 lamina-godot/audio/fonte/medir_mix.py --aplicar  # + grava volume_db calibrado em eventos.json

Níveis «no jogo» = sonoridade do arquivo + volume_db do evento + volume do bus, a 1 unidade de
distância (a atenuação 3D só abaixa daí). Efeitos curtos (< 3 s) usam o máximo MOMENTÂNEO (janela
de 400 ms): o curto prazo (3 s) dilui um golpe de 0,3 s em ~10 dB e não diria nada.
Relatório: production/qa/evidence/som-mix.md
"""
import json
import os
import subprocess
import sys
import tempfile

import numpy as np
from scipy.io import wavfile

AQUI = os.path.dirname(os.path.abspath(__file__))
AUDIO = os.path.dirname(AQUI)
RAIZ = os.path.dirname(os.path.dirname(AUDIO))
TABELA = os.path.join(AUDIO, "eventos.json")
RELATORIO = os.path.join(RAIZ, "production", "qa", "evidence", "som-mix.md")
CELULAR = "highpass=f=300:poles=2,highpass=f=300:poles=2,lowpass=f=8000:poles=2,lowpass=f=8000:poles=2"

# alvo (LUFS momentâneo máximo no jogo) por categoria; a ordem importa (primeira regra que casa)
CATEGORIAS = [
    ("golpe forte", ["espada.execucao", "espada.quebra_guarda", "espada.postura_quebra"], -11.0),
    ("golpe de espada", ["espada.acerto_", "espada.bloqueio", "espada.aparo_perfeito", "espada.desvio", "corpo.chute"], -13.0),
    ("aviso de criatura", ["javali.investida", "centopeia.investida", "urso.rugido", "aranha.desce", "espada.brilho", "perigo.pedras", "perigo.tora"], -13.5),
    ("herói", ["heroi."], -15.0),
    ("zunido/movimento", ["espada.corte_", "corpo.esquiva", "corpo.pulo"], -19.0),
    ("passos do herói", ["passo.terra", "passo.folhas", "passo.agua", "passo.pedra"], -25.0),
    ("passos de criatura", ["passo."], -22.0),
    ("laço de perigo", ["perigo.fogo$", "perigo.enxame$"], -22.0),
    ("interface suave", ["ui.renascer", "ui.coleta", "ui.cura"], -20.0),
    ("interface", ["ui.", "nevoa."], -16.0),
    ("efeito", [""], -16.0),
]
SONS_CHAVE = ["espada.bloqueio", "espada.aparo_perfeito", "espada.brilho", "espada.acerto_carne", "espada.execucao",
              "heroi.dano", "urso.rugido", "javali.investida", "centopeia.investida", "aranha.desce", "lobo.uivo",
              "perigo.pedras", "ui.titulo", "ui.pedra_acesa", "passo.folhas", "passo.urso", "corpo.esquiva_perfeita"]
ALVO_AMBIENTE = -28.0
ALVO_MUSICA_COMBATE = -22.0
ALVO_MUSICA_EXPLORACAO = -26.0
SILENCIO = -70.0


def medir(caminho, filtro=""):
    """→ dict(M=máx momentâneo, S=máx curto prazo, I=integrado, TP=pico verdadeiro dBTP)."""
    with tempfile.NamedTemporaryFile(suffix=".txt", delete=False) as tf:
        meta = tf.name
    af = (filtro + "," if filtro else "") + f"apad=pad_dur=0.5,ebur128=metadata=1:peak=true,ametadata=print:file={meta}"
    r = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-i", caminho, "-af", af, "-f", "null", "-"], capture_output=True, text=True)
    M, S, TP = [], [], []
    for linha in open(meta):
        if "r128.M=" in linha:
            M.append(float(linha.split("=")[1]))
        elif "r128.S=" in linha:
            S.append(float(linha.split("=")[1]))
        elif "true_peak=" in linha:
            TP.append(float(linha.split("=")[1]))
    os.unlink(meta)
    I = SILENCIO
    for linha in r.stderr.splitlines():
        if linha.strip().startswith("I:"):
            I = float(linha.split()[1])
    tp = max(TP) if TP else 0.0
    return {"M": max(M), "S": max(S), "I": I, "TP": 20 * np.log10(max(tp, 1e-9))}


def media(dicts):
    return {k: float(np.mean([d[k] for d in dicts])) for k in dicts[0]}


def categoria(nome):
    for rot, prefixos, alvo in CATEGORIAS:
        # prefixo terminado em "$" = nome exato
        if any((nome == p[:-1]) if p.endswith("$") else nome.startswith(p) for p in prefixos):
            return rot, alvo
    return "efeito", -16.0


def decodificar(caminho):
    pcm = subprocess.run(["ffmpeg", "-loglevel", "error", "-i", caminho, "-f", "f32le", "-ac", "2", "-ar", "44100", "-"], capture_output=True, check=True).stdout
    return np.frombuffer(pcm, dtype=np.float32).reshape(-1, 2).astype(float)


def mix_musica(camadas, ganhos_db, tmp):
    soma = None
    for nome, db in ganhos_db.items():
        if db <= SILENCIO:
            continue
        x = decodificar(os.path.join(AUDIO, camadas[nome]["arquivo"])) * 10 ** (db / 20)
        soma = x if soma is None else soma[: len(x)] + x[: len(soma)]
    p = os.path.join(tmp, "mix.wav")
    wavfile.write(p, 44100, np.clip(soma, -1, 1).astype(np.float32))
    return medir(p)


def smoothstep(a, b, x):
    if b <= a:
        return 1.0 if x >= b else 0.0
    t = min(1.0, max(0.0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def principal():
    aplicar = "--aplicar" in sys.argv
    D = json.load(open(TABELA))
    bus = D["barramentos"]
    linhas = []
    celular = []
    tmp = tempfile.mkdtemp(prefix="lamina_mix_")
    for nome, e in D["eventos"].items():
        cams = [os.path.join(AUDIO, a) for a in e["arquivos"]]
        m = media([medir(c) for c in cams])
        rot, alvo = categoria(nome)
        b = float(bus.get(e.get("bus", "SFX"), 0.0))
        longo = nome in ("perigo.fogo", "perigo.enxame")
        base = m["S"] if longo else m["M"]
        if aplicar:
            e["volume_db"] = round(float(np.clip(alvo - base - b, -30.0, 6.0)), 1)
        jogo = base + e["volume_db"] + b
        linhas.append((nome, rot, base, e["volume_db"], jogo, alvo, m["TP"]))
        if nome in SONS_CHAVE:
            mb = media([medir(c, CELULAR) for c in cams])
            celular.append((nome, m["M"], mb["M"], m["M"] - mb["M"]))
    # ambiente
    amb = []
    for nome, a in D["ambientes"].items():
        m = medir(os.path.join(AUDIO, a["arquivo"]))
        b = float(bus["Ambiente"])
        if aplicar:
            a["volume_db"] = round(ALVO_AMBIENTE - m["I"] - b, 1)
        amb.append((nome, m["I"], a["volume_db"], m["I"] + a["volume_db"] + b, m["TP"]))
    # música: exploração (intensidade 0,3) e combate pleno (1,0)
    C = D["musica"]["camadas"]

    def ganhos(i):
        g = {}
        for nome, c in C.items():
            k = smoothstep(float(c["de"]), float(c["ate"]), i)
            g[nome] = (float(c["volume_db"]) + 20 * np.log10(k) + float(bus[c["bus"]])) if k > 0.001 else SILENCIO
        return g

    if aplicar:
        for _ in range(6):  # tensão acerta a exploração; drone e taiko acertam o combate
            ex = mix_musica(C, ganhos(0.3), tmp)["I"]
            C["tensao"]["volume_db"] = round(C["tensao"]["volume_db"] + (ALVO_MUSICA_EXPLORACAO - ex), 1)
            co = mix_musica(C, ganhos(1.0), tmp)["I"]
            for k in ("drone", "taiko"):
                C[k]["volume_db"] = round(C[k]["volume_db"] + (ALVO_MUSICA_COMBATE - co), 1)
    mus = [(i, mix_musica(C, ganhos(i), tmp)) for i in (0.3, 0.6, 1.0)]
    if aplicar:
        open(TABELA, "w").write(json.dumps(D, ensure_ascii=False, indent=1) + "\n")
    # relatório
    out = ["# Som — mixagem medida (sem ouvido)", "",
           "Gerado por `lamina-godot/audio/fonte/medir_mix.py`. Nível no jogo = arquivo + `volume_db` + bus, a 1 unidade de distância.",
           "Efeitos: LUFS **momentâneo** máximo (400 ms); laços de perigo: curto prazo (3 s); ambiente e música: integrado.", "",
           "## Efeitos", "", "| Evento | Categoria | Arquivo (LUFS) | volume_db | **No jogo** | Alvo | Pico verdadeiro do arquivo (dBTP) |", "|---|---|---|---|---|---|---|"]
    for n, r, base, v, j, a, tp in linhas:
        out.append(f"| `{n}` | {r} | {base:.1f} | {v:+.1f} | **{j:.1f}** | {a:.1f} | {tp:.1f} |")
    cats = {}
    for n, r, base, v, j, a, tp in linhas:
        cats.setdefault(r, []).append(j)
    out += ["", "## Por categoria (média no jogo)", "", "| Categoria | LUFS M |", "|---|---|"]
    for r, js in sorted(cats.items(), key=lambda kv: -np.mean(kv[1])):
        out.append(f"| {r} | {np.mean(js):.1f} |")
    out += ["", "## Ambiente (integrado, alvo %.0f LUFS)" % ALVO_AMBIENTE, "", "| Leito | Arquivo I | volume_db | No jogo | dBTP |", "|---|---|---|---|---|"]
    for n, i, v, j, tp in amb:
        out.append(f"| {n} | {i:.1f} | {v:+.1f} | **{j:.1f}** | {tp:.1f} |")
    out += ["", "## Música (soma das camadas no jogo; alvo %.0f em exploração, %.0f em combate)" % (ALVO_MUSICA_EXPLORACAO, ALVO_MUSICA_COMBATE), "",
            "| Intensidade | Camadas | LUFS I | dBTP |", "|---|---|---|---|"]
    for i, m in mus:
        cs = ", ".join(n for n, c in C.items() if smoothstep(float(c["de"]), float(c["ate"]), i) > 0.001)
        out.append(f"| {i:.1f} | {cs} | **{m['I']:.1f}** | {m['TP']:.1f} |")
    out += ["", "## Alto-falante de celular (passa-banda 300 Hz–8 kHz)", "",
            "Perda = LUFS M cheio − LUFS M filtrado. Acima de 6 dB o som perde corpo e pode sumir no celular.", "",
            "| Som-chave | Cheio | Celular | Perda | |", "|---|---|---|---|---|"]
    for n, a, b, d in celular:
        out.append(f"| `{n}` | {a:.1f} | {b:.1f} | {d:.1f} dB | {'ok' if d <= 6 else '**ATENÇÃO**'} |")
    open(RELATORIO, "w").write("\n".join(out) + "\n")
    print("\n".join(out))


if __name__ == "__main__":
    principal()
