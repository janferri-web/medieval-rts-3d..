"""Roupas novas para corpos que ja existem (Arco 01): o encapuzado vira um
assassino de rosto coberto e o ronin vira o capitao. Le a malha do .glb, descobre
que ponto do corpo cada pixel da textura cobre e repinta por ali.
Uso: python3 tools/missoes/pintar.py   (na raiz do projeto; numpy e Pillow)"""
import io, json, struct
import numpy as np
from PIL import Image, ImageFilter

N = 1024
OUT = "assets/missoes/"


def glb(path):
    b = open(path, "rb").read()
    n = struct.unpack("<I", b[12:16])[0]
    j = json.loads(b[20:20 + n])
    raw = b[28 + n:]

    def view(i):
        v = j["bufferViews"][i]
        o = v.get("byteOffset", 0)
        return raw[o:o + v["byteLength"]]

    def acc(i, t, w):
        a = j["accessors"][i]
        return np.frombuffer(view(a["bufferView"])[a.get("byteOffset", 0):], t, a["count"] * w).reshape(-1, w)
    p = j["meshes"][0]["primitives"][0]
    at = p["attributes"]
    mat = j["materials"][0]["pbrMetallicRoughness"]
    img = j["images"][j["textures"][mat["baseColorTexture"]["index"]]["source"]]
    tex = Image.open(io.BytesIO(view(img["bufferView"]))).convert("RGB").resize((N, N), Image.LANCZOS)
    kind = {5123: "<u2", 5125: "<u4"}[j["accessors"][p["indices"]]["componentType"]]
    return acc(at["POSITION"], "<f4", 3), acc(at["NORMAL"], "<f4", 3), acc(at["TEXCOORD_0"], "<f4", 2), acc(p["indices"], kind, 1).reshape(-1, 3), tex


def spread(pos, nor, uv, tri):
    """Mapa pixel -> ponto e normal do corpo parado."""
    out = np.full((N, N, 6), np.nan, np.float32)
    data = np.hstack([pos, nor])
    px = uv * N - 0.5
    for t in tri:
        a, b, c = px[t]
        x0, y0 = np.floor(np.minimum(np.minimum(a, b), c)).astype(int) - 1
        x1, y1 = np.ceil(np.maximum(np.maximum(a, b), c)).astype(int) + 1
        x0, y0, x1, y1 = max(x0, 0), max(y0, 0), min(x1, N - 1), min(y1, N - 1)
        det = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
        if abs(det) < 1e-9 or x1 < x0 or y1 < y0:
            continue
        gx, gy = np.meshgrid(np.arange(x0, x1 + 1), np.arange(y0, y1 + 1))
        u = ((gx - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (gy - a[1])) / det
        v = ((b[0] - a[0]) * (gy - a[1]) - (gx - a[0]) * (b[1] - a[1])) / det
        e = 1.2 / max(1.0, abs(det) ** 0.5)
        ok = (u >= -e) & (v >= -e) & (u + v <= 1 + e)
        w = np.stack([1 - u - v, u, v], -1)[ok].astype(np.float32)
        out[gy[ok], gx[ok]] = w @ data[t]
    return out


def step(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def mix(a, b, m):
    return a + (b - a) * m[..., None]


def weave(p):
    """Trama do pano: fios cruzados e dobras largas."""
    f = np.sin(p[..., 0] * 900) * np.sin(p[..., 1] * 900) * 0.05
    return 1 + f + 0.10 * np.sin(p[..., 1] * 95 + np.sin(p[..., 0] * 40) * 1.6)


def save(rgb, name):
    Image.fromarray((np.clip(np.nan_to_num(rgb), 0, 1) * 255).astype(np.uint8)).save(OUT + name, quality=90)


def soft(tex, r):
    return np.asarray(tex.filter(ImageFilter.GaussianBlur(r)), np.float32) / 255


def hood(m):
    """O capuz passa por fora do rosto: a borda dele em cada altura."""
    x, y = np.abs(m[..., 0]), m[..., 1]
    return x > np.interp(y, [1.49, 1.53, 1.60, 1.66, 1.71], [0.052, 0.066, 0.070, 0.060, 0.020])


def assassino():
    pos, nor, uv, tri, tex = glb("assets/characters/enemies/shinobi/shinobi.glb")
    m = spread(pos, nor, uv, tri)
    c = np.asarray(tex, np.float32) / 255
    x, y, z = m[..., 0], m[..., 1], m[..., 2]
    g = c @ np.array([0.3, 0.55, 0.15], np.float32)
    c0 = g
    # tudo mais escuro e frio; so o couro guarda a cor
    c = mix(c, np.stack([g * 0.62, g * 0.62, g * 0.7], -1), np.full_like(g, 0.7))
    face = (np.abs(x) < 0.088) & (y > 1.49) & (y < 1.71) & (z > -0.03) & (c0 > 0.02) & ~hood(m)
    cloth = 0.05 * weave(m) * (0.7 + 0.5 * np.clip(m[..., 5], 0, 1))
    cloth = np.stack([cloth * 1.25, cloth * 0.9, cloth * 0.95], -1)
    c = np.where(face[..., None], cloth, c)
    # fresta dos olhos: pele na sombra e dois olhos sem brilho
    EY, EX = 1.633, 0.034
    slit = face & (np.abs(y - EY) < 0.019)
    skin = np.array([0.34, 0.215, 0.15]) * (0.45 + 0.6 * step(0.019, 0.006, np.abs(y - EY)))[..., None]
    c = np.where(slit[..., None], skin, c)
    for s in (-1, 1):
        lid = np.hypot((x - s * EX) / 1.9, y - EY)
        c = np.where((face & (lid < 0.0085))[..., None], np.array([0.10, 0.06, 0.045]), c)
        c = np.where((face & (np.hypot((x - s * EX) / 2.1, (y - EY + 0.001) * 1.25) < 0.0058))[..., None], np.array([0.30, 0.26, 0.22]), c)
        c = np.where((face & (y < EY + 0.0045) & (np.hypot(x - s * EX, y - EY) < 0.0058))[..., None], np.array([0.025, 0.018, 0.015]), c)
    save(c, "assassino_cor.jpg")


def capitao():
    pos, nor, uv, tri, tex = glb("assets/characters/enemies/ronin/ronin.glb")
    m = spread(pos, nor, uv, tri)
    c = np.asarray(tex, np.float32) / 255
    x, y, z = m[..., 0], m[..., 1], m[..., 2]
    g = c @ np.array([0.3, 0.55, 0.15], np.float32)
    wide = soft(tex, 3)
    brown = (wide[..., 0] - wide[..., 2]) / np.maximum(wide[..., 0], 0.05)  # pano puxa para o marrom; a pele morta, para o roxo
    rope = (y > 0.87) & (y < 1.11) & (np.abs(x) < 0.17) & (g > 0.27) & (c[..., 0] - c[..., 2] > 0.11)
    straw = (y < 0.115) & (c[..., 0] - c[..., 2] > 0.1)
    head = (y > 1.485) & (np.abs(x) < 0.2)
    hair = head & (((y > 1.53) & (g < 0.13)) | (np.abs(x) > 0.098) | (z < -0.055) | (y > 1.685))
    neck = (y > 1.2) & (y <= 1.485) & (np.abs(x) < np.interp(y, [1.2, 1.30, 1.42, 1.485], [0.02, 0.05, 0.068, 0.075])) & (m[..., 5] > -0.2)
    bare = (x > 0.17) & (y > 0.88) & (y < 1.42) & (x - 0.17 > (1.36 - y) * 0.35)
    hand = (x < -0.40) & (y < 1.135)
    legs = (y < 0.55) & (np.abs(x) > 0.06)
    pale = step(0.30, 0.20, brown)
    skin = np.where(head, 1, np.where(hand | (bare & (x > 0.24)), 1, np.where(bare | neck, step(0.36, 0.26, brown), np.where(legs, step(0.068, 0.058, np.hypot(np.abs(x) - (0.165 + (0.3 - y) * 0.06), (z + 0.01) * 0.8)) * (y < 0.33), 0))))
    skin = skin * ~hair * ~rope * ~straw
    skin = np.asarray(Image.fromarray((np.nan_to_num(skin) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.6)), np.float32) / 255
    # pele viva: as veias somem no borrao; sobra a sombra larga dos musculos
    big = soft(tex, 7) @ np.array([0.3, 0.55, 0.15], np.float32)
    fine = soft(tex, 1) @ np.array([0.3, 0.55, 0.15], np.float32)
    tone = np.where(head, 0.6 * big + 0.4 * fine, 0.85 * big + 0.15 * fine)
    alive = np.stack([tone * 1.12 + 0.03, tone * 0.80 + 0.01, tone * 0.60], -1)
    # roupa quase preta, faixa cor de vinho
    dark = np.stack([g * 0.34, g * 0.31, g * 0.34], -1)
    wine = np.stack([g * 0.50, g * 0.10, g * 0.13], -1)
    out = mix(dark, wine, rope.astype(np.float32))
    out = np.where(hair[..., None], c * 0.8, out)
    out = mix(out, alive, skin)
    # olhos: sem o vermelho dos mortos
    red = head & (c[..., 0] > 0.28) & (c[..., 0] > 1.9 * np.maximum(c[..., 1], 0.02))
    out = np.where(red[..., None], np.array([0.33, 0.29, 0.25]), out)
    for s in (-1, 1):
        out = np.where((head & (z > 0) & (np.hypot(x - s * 0.026, y - 1.613) < 0.0055))[..., None], np.array([0.03, 0.02, 0.015]), out)
    # meia-mascara de laca preta com a serpente de jade subindo pela face esquerda
    up = 1.588 - 0.35 * np.maximum(np.abs(x) - 0.02, 0) * (x < 0) + 0.45 * np.maximum(x - 0.02, 0)
    mask = head & (y > 1.508) & (y < up) & (np.abs(x) < 0.085) & (z > 0.0) & (m[..., 5] > -0.1)
    out = np.where(mask[..., None], np.stack([0.07 + tone * 0.12, 0.055 + tone * 0.11, 0.06 + tone * 0.12], -1), out)
    edge = head & (np.abs(y - up) < 0.0022) & (np.abs(x) < 0.085) & (z > 0.0)
    out = np.where(edge[..., None], np.array([0.45, 0.33, 0.14]), out)
    t = np.clip((y - 1.525) / 0.115, 0, 1)
    snake = head & (z > -0.02) & (x > 0) & (y > 1.525) & (y < 1.64) & (np.abs(x - (0.040 + 0.028 * t + 0.0085 * np.sin(t * 15))) < 0.0052 * (1.1 - 0.6 * t))
    out = np.where(snake[..., None], np.stack([0.10 + 0 * t, 0.42 + 0.06 * np.sin(y * 2500), 0.28 + 0 * t], -1), out)
    # bracal de ferro no antebraco esquerdo: placas presas por tiras cor de vinho
    along = (x - 0.17) * 0.75 + (1.40 - y) * 0.65
    brace = (x > 0.30) & (along > 0.265) & (along < 0.405) & (y > 0.9)
    plate = np.abs(((along - 0.265) / 0.035) % 1 - 0.5) * 2
    iron = (0.13 + 0.12 * plate + 0.25 * g)[..., None] * np.array([0.93, 0.97, 1.05])
    strap = brace & ((np.abs(along - 0.283) < 0.006) | (np.abs(along - 0.388) < 0.006))
    out = np.where(brace[..., None], iron, out)
    out = np.where(strap[..., None], np.array([0.26, 0.05, 0.065]), out)
    save(out, "capitao_cor.jpg")


def lamina():
    """Katana do capitao: o vermelho vira jade, o cabo vira vinho escuro."""
    for src, name in (("katana_0.jpg", "katana_serpente_cor.jpg"), ("katana_Hamon_Emissive_2K.png", "katana_serpente_brilho.jpg")):
        c = np.asarray(Image.open("assets/weapons/" + src).convert("RGB").resize((N, N), Image.LANCZOS), np.float32) / 255
        r = np.clip((c[..., 0] - np.maximum(c[..., 1], c[..., 2])) * 3, 0, 1)
        v = c.max(-1)
        jade = np.stack([v * 0.36, v * 0.78, v * 0.56], -1)
        save(mix(c, jade, r), name)


assassino()
capitao()
lamina()
