// Jornada — o lado visual que não é a cena: projéteis inimigos (flechas, kunai, a lâmina fantasma do
// mestre), brilho dos itens no chão, avisos (pegar/descansar, nome do lugar, itens, técnicas,
// morte), fôlego, minimapa, e a bolsa (examinar, comparar e equipar armas e vestes; técnicas; mapa).
import * as T from "three";
import "./jornada.css";
import { criarFloresta, TRILHAS, RIO, RIACHO_ALTO, LIMITES, ESCADARIA } from "./regioes/floresta.js";
import { criarCena } from "./cena.js";
import { itemDef, carga, comparar, mobilidade, armaDerivada } from "./equipamento.js";
import { ARMAS, RARIDADE, TIPOS } from "./dados/armas.js";
import { ARMADURAS, TECNICAS } from "./dados/equipamentos.js";
import { BALANCO } from "./equipamento.js";
import { criarIconeArma } from "./kit/trajes.js";

const $ = (s) => document.querySelector(s);
const el = (tag, attrs = {}, html = "") => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  if (html) e.innerHTML = html;
  return e;
};
const COR_KIND = { arma: [0.75, 0.85, 1], armadura: [0.95, 0.8, 0.55], tecnica: [1, 0.8, 0.35], outro: [0.6, 1, 0.5] };
const ICONE_KIND = { armadura: "衣", tecnica: "巻", outro: "草" };

/** textura de brilho redondo (aditiva) */
function texBrilho() {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d");
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, "rgba(255,255,255,1)");
  gr.addColorStop(0.25, "rgba(255,255,255,.55)");
  gr.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = gr;
  g.fillRect(0, 0, 64, 64);
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  return t;
}

// ------------------------------------------------------------------------------- projéteis
function malhaFlecha() {
  const g = new T.Group();
  const haste = new T.Mesh(new T.CylinderGeometry(0.008, 0.008, 0.78, 5).rotateX(Math.PI / 2), new T.MeshStandardMaterial({ color: 0x8a6a42, roughness: 0.8 }));
  const ponta = new T.Mesh(new T.ConeGeometry(0.018, 0.08, 5).rotateX(Math.PI / 2).translate(0, 0, 0.43), new T.MeshStandardMaterial({ color: 0x3a3a3e, metalness: 0.7, roughness: 0.4 }));
  const penas = new T.Mesh(new T.PlaneGeometry(0.05, 0.14).rotateY(Math.PI / 2).translate(0, 0, -0.33), new T.MeshStandardMaterial({ color: 0xe8e2d4, side: T.DoubleSide, roughness: 1 }));
  const penas2 = penas.clone();
  penas2.rotation.z = Math.PI / 2;
  const rastro = new T.Mesh(new T.PlaneGeometry(0.03, 1.4).rotateX(-Math.PI / 2).translate(0, 0, -0.9), new T.MeshBasicMaterial({ color: 0xfff0d8, transparent: true, opacity: 0.22, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide }));
  g.add(haste, ponta, penas, penas2, rastro);
  return g;
}
function malhaKunai() {
  const g = new T.Group();
  const aco = new T.MeshStandardMaterial({ color: 0x2c2e33, metalness: 0.85, roughness: 0.3 });
  const lam = new T.Mesh(new T.ConeGeometry(0.03, 0.16, 4).rotateX(Math.PI / 2).scale(1, 0.3, 1).translate(0, 0, 0.08), aco);
  const cabo = new T.Mesh(new T.CylinderGeometry(0.008, 0.008, 0.1, 5).rotateX(Math.PI / 2).translate(0, 0, -0.05), new T.MeshStandardMaterial({ color: 0x2a1c14 }));
  const anel = new T.Mesh(new T.TorusGeometry(0.018, 0.004, 4, 10).translate(0, 0, -0.11), aco);
  const brilho = new T.Mesh(new T.PlaneGeometry(0.02, 0.6).rotateX(-Math.PI / 2).translate(0, 0, -0.35), new T.MeshBasicMaterial({ color: 0xc8d8ff, transparent: true, opacity: 0.35, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide }));
  g.add(lam, cabo, anel, brilho);
  return g;
}
function malhaOnda(largura) {
  // lâmina de energia fantasma: um crescente vermelho deitado, aberto para trás
  const g = new T.Group();
  const r = Math.max(0.6, largura * 0.9);
  const arco = new T.TorusGeometry(r, 0.06, 6, 28, Math.PI * 0.95).rotateX(-Math.PI / 2).rotateY(Math.PI / 2 + Math.PI * 0.025).scale(1, 3.2, 0.55);
  const mat = new T.MeshBasicMaterial({ color: 0xff2a20, transparent: true, opacity: 0.85, blending: T.AdditiveBlending, depthWrite: false });
  const nucleo = new T.MeshBasicMaterial({ color: 0xffe0d0, transparent: true, opacity: 0.9, blending: T.AdditiveBlending, depthWrite: false });
  const a = new T.Mesh(arco, mat);
  const b = new T.Mesh(arco.clone().scale(0.98, 0.35, 0.5), nucleo);
  a.position.z = b.position.z = -r * 0.55;
  g.add(a, b);
  g.userData.mat = mat;
  return g;
}

export class JornadaVista {
  constructor({ scene, fx, sound, callout, banner, pausar, equipar, input }) {
    Object.assign(this, { scene, fx, sound, callout, banner, pausar, equipar, input });
    this.R = null;
    this.cena = null;
    this.ativo = false;
    this.proj = new Map();
    this.marcas = new Map();
    this.brilho = texBrilho();
    this.icones = new Map();
    this.invAberto = false;
    this.aba = "armas";
    this.sel = null;
    this.mapaT = 0;
    this._hud();
  }

  /** altura do chão (absoluta) */
  H(x, z) {
    return this.R ? this.R.terreno.alturaEm(x, z) : 0;
  }

  async preparar(quality, anisotropy, onProgress) {
    if (this.cena) return this.R;
    onProgress?.("Erguendo a floresta…");
    await new Promise((r) => setTimeout(r, 30));
    this.R = criarFloresta();
    onProgress?.("Plantando árvores e água…");
    await new Promise((r) => setTimeout(r, 30));
    this.cena = await criarCena(this.scene, this.R, { quality, anisotropy, onProgress: (t) => onProgress?.(t) });
    this._mapaBase();
    return this.R;
  }

  ativar(on) {
    this.ativo = on;
    this.cena?.ativar(on);
    document.body.classList.toggle("jornada", on);
    if (!on) {
      this.fecharInv();
      for (const m of this.proj.values()) m.removeFromParent();
      this.proj.clear();
      for (const m of this.marcas.values()) m.removeFromParent();
      this.marcas.clear();
      this.hud.morte.classList.remove("on");
      this.hud.prompt.classList.remove("on");
      this.hud.local.classList.remove("on");
    }
  }

  // ----------------------------------------------------------------------------- HUD
  _hud() {
    const vit = $("#vitals");
    const stamina = el("div", { class: "bar stamina" }, "<b></b>");
    vit.querySelector(".posture").after(stamina);
    const bolsa = el("div", { id: "jBolsa" }, `<span class="erva">Ervas <b>0</b></span><span class="mon">Mon <b>0</b></span>`);
    vit.appendChild(bolsa);
    const root = $("#hud");
    const prompt = el("div", { id: "jPrompt" }, "<kbd>G</kbd><span></span>");
    const local = el("div", { id: "jLocal" }, "<small>A Floresta dos Antigos</small><b></b><i></i>");
    const toasts = el("div", { id: "jToasts" });
    const morte = el("div", { id: "jMorte" }, "<b>Morte</b><small>O caminho recomeça no último santuário</small>");
    const mapa = el("canvas", { id: "jMapa", width: 300, height: 300 });
    const lugar = el("div", { id: "jLugar" });
    root.append(prompt, local, toasts, mapa, lugar);
    document.body.appendChild(morte);
    prompt.addEventListener("click", () => this.input?.press?.("interact"));
    prompt.addEventListener("touchstart", (e) => {
      e.stopPropagation();
      e.preventDefault();
      this.input?.press?.("interact");
    }, { passive: false });
    // bolsa
    const inv = el("div", { id: "jInv", hidden: "" }, `
      <header><h2>Bolsa</h2>
        <button data-aba="armas" class="sel">Armas</button><button data-aba="vestes">Vestes</button><button data-aba="tecnicas">Técnicas</button><button data-aba="itens">Itens</button><button data-aba="mapa">Mapa</button>
        <button class="fechar">Fechar ✕</button></header>
      <div class="corpo"><div class="lista"></div><div class="det"></div></div>
      <footer><span class="cargaTxt"></span><div class="carga"><b></b></div><span class="mobTxt"></span></footer>`);
    document.body.appendChild(inv);
    inv.querySelector(".fechar").addEventListener("click", () => this.fecharInv());
    for (const b of inv.querySelectorAll("header button[data-aba]"))
      b.addEventListener("click", () => {
        this.aba = b.dataset.aba;
        this.sel = null;
        this.render();
      });
    addEventListener("keydown", (e) => {
      if (!this.invAberto) return;
      if (e.code === "Escape" || e.code === "KeyI" || e.code === "KeyB" || e.code === "KeyM") {
        e.stopImmediatePropagation();
        this.fecharInv();
      } else if (e.code === "Enter" || e.code === "KeyE") this._acaoPrincipal();
      else if (["ArrowRight", "ArrowLeft", "ArrowUp", "ArrowDown", "KeyA", "KeyD", "KeyW", "KeyS"].includes(e.code)) {
        const d = e.code === "ArrowRight" || e.code === "KeyD" ? 1 : e.code === "ArrowLeft" || e.code === "KeyA" ? -1 : e.code === "ArrowDown" || e.code === "KeyS" ? 3 : -3;
        this._mover(d);
      } else if (e.code === "KeyQ" || e.code === "KeyE" || e.code === "Tab") {
        e.preventDefault();
        const abas = ["armas", "vestes", "tecnicas", "itens", "mapa"];
        this.aba = abas[(abas.indexOf(this.aba) + (e.code === "KeyQ" ? 4 : 1)) % 5];
        this.sel = null;
        this.render();
      }
    }, true);
    this.hud = { stamina, staminaB: stamina.querySelector("b"), bolsa, ervas: bolsa.querySelector(".erva b"), mon: bolsa.querySelector(".mon b"), prompt, promptTxt: prompt.querySelector("span"), local, localB: local.querySelector("b"), toasts, morte, mapa, mapaG: mapa.getContext("2d"), lugar, inv };
  }

  toast(html, icone = null, cor = null) {
    const d = el("div", {}, `${icone ? icone : ""}<div>${html}</div>`);
    if (cor) d.style.borderRight = `3px solid ${cor}`;
    this.hud.toasts.appendChild(d);
    setTimeout(() => d.remove(), 4300);
    while (this.hud.toasts.children.length > 5) this.hud.toasts.firstChild.remove();
  }

  icone(id) {
    if (this.icones.has(id)) return this.icones.get(id);
    let url = null;
    const def = itemDef(id);
    if (def?.kind === "arma") {
      try {
        const ic = criarIconeArma(ARMAS[id], 96);
        url = typeof ic === "string" ? ic : ic?.toDataURL?.() ?? null;
      } catch (e) {
        console.warn("ícone", e);
      }
    }
    this.icones.set(id, url);
    return url;
  }
  iconeHtml(id, cls = "ic") {
    const url = this.icone(id);
    if (url) return `<img src="${url}" alt="">`;
    const def = itemDef(id);
    const cor = def?.cor ?? (def?.kind === "tecnica" ? "#e7c37a" : "#a8d88a");
    const ch = def?.moeda ? "銭" : ICONE_KIND[def?.kind] ?? "?";
    return `<span class="${cls}" style="color:${def?.moeda ? "#f0cd7a" : cor}">${ch}</span>`;
  }

  local(nome) {
    this.hud.localB.textContent = nome;
    this.hud.local.classList.remove("on");
    void this.hud.local.offsetWidth;
    this.hud.local.classList.add("on");
    clearTimeout(this._localT);
    this._localT = setTimeout(() => this.hud.local.classList.remove("on"), 4200);
  }

  // ----------------------------------------------------------------------------- eventos
  /** trata os eventos da jornada; devolve true se o evento era só dela */
  event(e, w, views) {
    const fx = this.fx, H = (x, z) => this.H(x, z);
    switch (e.type) {
      case "local":
        this.local(e.nome);
        this.sound.play("wave", 0.5);
        return true;
      case "encontro":
        return true;
      case "chefe":
        this.banner(e.nome);
        this.sound.play("wave");
        return true;
      case "desistem":
        this.callout("Eles desistiram de te seguir", "#c9b9a0");
        return true;
      case "encontroVencido":
        if (e.chefe) this.callout("Vitória", "#ffd9a0");
        return true;
      case "recompensa":
        this.callout(`${e.nome ?? "Recompensa"} caiu no chão`, "#ffd98f");
        fx.ring(e.x, e.z, 2.2, 0xffd98f, 0.9, H(e.x, e.z) + 0.05);
        return true;
      case "regiaoVencida":
        setTimeout(() => this.banner(`${e.nome} — libertada`), 1500);
        return true;
      case "pegou": {
        const def = itemDef(e.item);
        const rar = RARIDADE[e.raridade ?? def?.raridade ?? "comum"];
        this.sound.play("glint");
        if (e.kind === "tecnica") return true;
        const qtd = e.qtd > 1 ? ` ×${e.qtd}` : "";
        const tipo = def?.kind === "arma" ? TIPOS[def.tipo]?.nome ?? "Arma" : def?.kind === "armadura" ? "Veste" : def?.moeda ? "Moedas" : "Item";
        this.toast(`${e.nome ?? e.item}${qtd}<small>${tipo}${def?.kind === "arma" || def?.kind === "armadura" ? " · " + rar.nome + " · abra a bolsa (I) para equipar" : ""}</small>`, this.iconeHtml(e.item), rar.cor);
        return true;
      }
      case "aprendeu":
        this.sound.play("charge");
        this.toast(`Técnica aprendida: <b>${e.nome}</b><small>${e.descricao ?? ""}</small>`, `<span class="ic" style="color:#e7c37a">巻</span>`, "#e7c37a");
        this.callout(e.nome, "#ffd98f");
        return true;
      case "descanso":
        this.sound.play("heal");
        fx.ring(e.x, e.z, 3.2, 0xffb070, 1.2, H(e.x, e.z) + 0.05);
        this.banner(e.novo ? "Santuário aceso" : "Descanso");
        setTimeout(() => this.callout("Os grupos não vencidos voltaram ao posto", "#d8c0a0"), 1700);
        return true;
      case "morte":
        this.hud.morte.classList.add("on");
        this.sound.play("wave", 0.4);
        return true;
      case "renascer":
        setTimeout(() => this.hud.morte.classList.remove("on"), 250);
        return true;
      case "assassinato": {
        this.callout("Assassinato", "#ff6a5a");
        this.sound.play("heavyHit");
        return false; // o golpe em si vem como "hit"
      }
      case "projetil":
        this.sound.play(e.tipo === "onda" ? "danger" : "swing", e.tipo === "onda" ? 1 : 0.5);
        if (e.tipo === "onda") this.fx.burst({ x: e.x, y: H(e.x, e.z) + 1.2, z: e.z }, [1, 0.2, 0.15], 18, 0.08, 3, 0);
        return true;
      case "projetilBate":
        if (e.tipo !== "onda") {
          this.fx.dust(e.x, H(e.x, e.z) + 1.1, e.z, 4);
          this.sound.play("glint", 0.4);
        }
        return true;
      case "projetilAcerta":
        if (e.defendido) {
          this.fx.sparksAt({ x: e.x, y: H(e.x, e.z) + 1.25, z: e.z }, new T.Vector3(0, 0, 0), 8, 0.6);
          this.sound.play("block");
        }
        return true;
      case "fumaca":
      case "reaparece": {
        const y = H(e.x ?? w.player.x, e.z ?? w.player.z);
        const a = e.who !== undefined ? w.actors.find((k) => k.id === e.who) : null;
        const x = e.x ?? a?.x ?? 0, z = e.z ?? a?.z ?? 0;
        const fy = a ? H(a.x, a.z) : y;
        this.fx.mist(a?.x ?? x, fy + 0.2, a?.z ?? z, [0.55, 0.55, 0.58], 34, 0.9, 1.4, 0.9);
        this.sound.play("swing", 0.6);
        return true;
      }
      case "grito": {
        this.callout("Reforços!", "#ff9a7a");
        this.fx.shake(0.3);
        this.sound.play("wave", 0.6);
        return true;
      }
      case "reforco":
        if (e.x !== undefined) this.fx.mist(e.x, H(e.x, e.z) + 0.1, e.z, [0.5, 0.45, 0.4], 14, 0.8, 0.6, 0.7);
        return true;
      case "golpeChao": {
        const y = H(e.x, e.z);
        this.fx.shake(0.7);
        this.fx.ring(e.x, e.z, e.r, 0xff6a40, 0.55, y + 0.06);
        for (let i = 0; i < 3; i++) this.fx.dust(e.x + (Math.random() - 0.5) * e.r, y, e.z + (Math.random() - 0.5) * e.r, 10);
        this.sound.play("heavyHit");
        return true;
      }
      case "exausto":
        this.hud.stamina.classList.remove("out");
        void this.hud.stamina.offsetWidth;
        this.hud.stamina.classList.add("out");
        return true;
      case "semFolego":
        if (!this.hud.stamina.classList.contains("out")) {
          this.hud.stamina.classList.add("out");
          setTimeout(() => this.hud.stamina.classList.remove("out"), 700);
        }
        return true;
      case "removidos":
        for (const id of e.ids) {
          const v = views.get(id);
          if (!v) continue;
          v.a.root.removeFromParent();
          v.trail?.mesh.removeFromParent();
          v.ice?.removeFromParent();
          views.delete(id);
        }
        return true;
      case "equip":
        return true;
    }
    return false;
  }

  // ----------------------------------------------------------------------------- quadro
  frame(w, simDt, rdt, now, camera) {
    if (!this.ativo || !w.jornada) return;
    const J = w.jornada, p = w.player;
    const hy = this.H(p.x, p.z) + (p.y ?? 0);
    this.cena.update(now / 1000, Math.max(simDt, 0.001), camera, { x: p.x, y: hy, z: p.z });
    // passos na água rasa
    if (simDt > 0 && p.speed > 1.5 && this.R.aguaEm(p.x, p.z) && Math.random() < p.speed * 0.05) this.cena.pisarAgua(p.x, p.z, 4);
    this._projeteis(J, simDt);
    this._marcas(J, now / 1000);
    this._hudQuadro(w, rdt);
    if ((this.mapaT -= rdt) <= 0) {
      this.mapaT = 0.1;
      this._minimapa(w, camera);
    }
  }

  _projeteis(J, dt) {
    const vivos = new Set();
    for (const pr of J.projeteis) {
      vivos.add(pr.id);
      let m = this.proj.get(pr.id);
      if (!m) {
        m = pr.tipo === "flecha" ? malhaFlecha() : pr.tipo === "kunai" ? malhaKunai() : malhaOnda(pr.largura);
        this.scene.add(m);
        this.proj.set(pr.id, m);
      }
      m.position.set(pr.x, pr.y0 + pr.y, pr.z);
      m.rotation.set(0, pr.yaw, 0);
      if (pr.tipo === "onda") {
        const k = 0.75 + 0.25 * Math.sin(pr.t * 40);
        m.userData.mat.opacity = 0.85 * k;
        m.scale.setScalar(1 + Math.min(0.4, pr.t * 0.6));
        if (dt > 0 && Math.random() < 0.8) this.fx.burst({ x: pr.x, y: pr.y0 + pr.y, z: pr.z }, [1, 0.18, 0.12], 2, 0.07, 1.2, -0.2);
      }
    }
    for (const [id, m] of this.proj)
      if (!vivos.has(id)) {
        m.removeFromParent();
        this.proj.delete(id);
      }
  }

  /** brilho dos itens no chão (como uma alma presa ao objeto) */
  _marcas(J, t) {
    for (const it of J.itens) {
      let m = this.marcas.get(it.id);
      if (it.pego) {
        if (m) {
          m.removeFromParent();
          this.marcas.delete(it.id);
        }
        continue;
      }
      if (!m) {
        const def = itemDef(it.item);
        const c = COR_KIND[def?.kind] ?? [1, 1, 1];
        const cor = new T.Color(c[0], c[1], c[2]);
        m = new T.Group();
        const mat = new T.SpriteMaterial({ map: this.brilho, color: cor, blending: T.AdditiveBlending, depthWrite: false, transparent: true, fog: false });
        const s = new T.Sprite(mat);
        s.scale.setScalar(it.recompensa ? 1.4 : 0.9);
        const s2 = new T.Sprite(mat.clone());
        s2.scale.set(0.18, 1.6, 1);
        s2.position.y = 0.7;
        s2.material.opacity = 0.5;
        m.add(s, s2);
        m.userData = { s, s2, fase: (it.x * 7 + it.z) % 6.28 };
        m.position.set(it.x, this.H(it.x, it.z) + 0.35, it.z);
        this.scene.add(m);
        this.marcas.set(it.id, m);
      }
      const k = 0.75 + 0.25 * Math.sin(t * 2.4 + m.userData.fase);
      m.userData.s.material.opacity = 0.85 * k;
      m.userData.s.position.y = 0.06 * Math.sin(t * 1.7 + m.userData.fase);
    }
  }

  _hudQuadro(w, rdt) {
    const J = w.jornada, p = w.player, h = this.hud;
    const st = (p.stamina ?? 0) / (p.maxStamina || 1);
    h.staminaB.style.transform = `scaleX(${Math.max(0, st)})`;
    h.stamina.classList.toggle("low", st < 0.3);
    h.ervas.textContent = p.inv?.ervas ?? 0;
    h.mon.textContent = p.inv?.moedas ?? 0;
    const pr = J.prompt;
    if (pr && p.alive && !this.invAberto) {
      h.prompt.classList.add("on");
      h.prompt.classList.toggle("off", !!pr.bloqueado);
      h.prompt.querySelector("kbd").textContent = this.input?.touchMode ? "Usar" : "G";
      if (h.promptTxt.textContent !== pr.texto) h.promptTxt.textContent = pr.texto;
    } else h.prompt.classList.remove("on");
    const lugar = J.local ?? "";
    if (h.lugar.textContent !== lugar) h.lugar.textContent = lugar;
    void rdt;
  }

  // ----------------------------------------------------------------------------- mapa
  _mapaBase() {
    const R = this.R, Tr = R.terreno;
    const { x0, z0, x1, z1 } = LIMITES;
    const S = 2; // px por metro
    const W = Math.ceil((x1 - x0) / 2), Hh = Math.ceil((z1 - z0) / 2); // uma amostra a cada 2 m
    const c = document.createElement("canvas");
    c.width = W * 2 * S;
    c.height = Hh * 2 * S;
    const g = c.getContext("2d");
    const img = g.createImageData(W, Hh);
    // relevo sombreado (amostra a cada 2 m)
    for (let j = 0; j < Hh; j++)
      for (let i = 0; i < W; i++) {
        // norte (z maior) para cima
        const x = x0 + (i + 0.5) * 2, z = z1 - (j + 0.5) * 2;
        const y = Tr.chao(x, z);
        const sx = Tr.chao(x + 2, z) - y, sz = Tr.chao(x, z + 2) - y;
        const luz = Math.max(0.72, Math.min(1.18, 1 - (sx * 0.12 - sz * 0.12)));
        const b = R.bioma(x, z, y);
        let r = 62, gg = 78, bb = 52;
        if (b.bam > 0.4) (r = 74), (gg = 92), (bb = 50);
        if (b.alt > 0.5) (r = 96), (gg = 92), (bb = 72);
        const alto = Math.min(1, Math.max(0, y / 30));
        r += alto * 40;
        gg += alto * 30;
        bb += alto * 26;
        const k = (j * W + i) * 4;
        img.data[k] = r * luz;
        img.data[k + 1] = gg * luz;
        img.data[k + 2] = bb * luz;
        img.data[k + 3] = 255;
      }
    const tmp = document.createElement("canvas");
    tmp.width = W;
    tmp.height = Hh;
    tmp.getContext("2d").putImageData(img, 0, 0);
    g.imageSmoothingEnabled = true;
    g.drawImage(tmp, 0, 0, c.width, c.height);
    const P = (x, z) => [(x - x0) * S, (z1 - z) * S];
    const linha = (nos, cor, larg) => {
      g.strokeStyle = cor;
      g.lineWidth = larg;
      g.lineCap = g.lineJoin = "round";
      g.beginPath();
      nos.forEach((n, i) => {
        const [px, py] = P(n.x, n.z);
        if (i) g.lineTo(px, py);
        else g.moveTo(px, py);
      });
      g.stroke();
    };
    for (const nos of [RIO, RIACHO_ALTO]) {
      g.strokeStyle = "rgba(90,150,190,.95)";
      g.lineCap = g.lineJoin = "round";
      for (let i = 1; i < nos.length; i++) {
        const a = nos[i - 1], b = nos[i];
        g.lineWidth = ((a.w + b.w) / 2) * S * 0.8;
        g.beginPath();
        g.moveTo(...P(a.x, a.z));
        g.lineTo(...P(b.x, b.z));
        g.stroke();
      }
    }
    for (const nos of Object.values(TRILHAS)) linha(nos, "rgba(196,170,120,.85)", 3);
    linha(ESCADARIA, "rgba(200,190,170,.9)", 4);
    g.fillStyle = "rgba(40,30,24,.85)";
    for (const cst of R.construcoes) {
      if (!["templeHall", "minkaHouse", "dojo", "bellTower", "gate", "pagoda"].includes(cst.tipo)) continue;
      const [px, py] = P(cst.x, cst.z);
      g.fillRect(px - 8, py - 6, 16, 12);
    }
    this.mapa = { c, S, P };
  }

  _minimapa(w, camera) {
    if (!this.mapa) return;
    const g = this.hud.mapaG, p = w.player, J = w.jornada;
    const D = 300, Rm = 55; // raio mostrado (m)
    const { c, S, P } = this.mapa;
    const k = D / 2 / (Rm * S);
    g.save();
    g.clearRect(0, 0, D, D);
    g.beginPath();
    g.arc(D / 2, D / 2, D / 2, 0, Math.PI * 2);
    g.clip();
    g.fillStyle = "#1a1c16";
    g.fillRect(0, 0, D, D);
    // gira com a câmera: para onde ela olha fica para cima
    const fwd = Math.atan2(-(camera.position.x - p.x), -(camera.position.z - p.z));
    g.translate(D / 2, D / 2);
    g.rotate(fwd - Math.PI);
    g.scale(-k, k);
    const [px, py] = P(p.x, p.z);
    g.scale(-1, 1);
    g.translate(-px, -py);
    g.globalAlpha = 0.9;
    g.drawImage(c, 0, 0);
    g.globalAlpha = 1;
    const ponto = (x, z, cor, r) => {
      const [qx, qy] = P(x, z);
      g.fillStyle = cor;
      g.beginPath();
      g.arc(qx, qy, r / k, 0, Math.PI * 2);
      g.fill();
    };
    for (const s of J.santuarios) ponto(s.x, s.z, s.aceso ? "#ffb060" : "#8a7a66", 7);
    for (const it of J.itens) if (!it.pego && (it.x - p.x) ** 2 + (it.z - p.z) ** 2 < 70 * 70) ponto(it.x, it.z, it.recompensa ? "#ffd98f" : "#e8e0c0", 4);
    for (const a of w.actors) if (a.team === "enemy" && a.alive && !a.hidden && !a.dormente) ponto(a.x, a.z, a.F?.boss ? "#ff3020" : "#e05040", a.F?.boss ? 6 : 4);
    for (const E of J.encontros)
      if (!E.vencido && E.def.chefe && J.descobertos.size) {
        const [qx, qy] = P(E.def.x, E.def.z);
        g.strokeStyle = "#ff5040";
        g.lineWidth = 2 / k;
        g.beginPath();
        g.arc(qx, qy, 8 / k, 0, Math.PI * 2);
        g.stroke();
      }
    g.restore();
    // o herói: seta no centro
    g.save();
    g.translate(D / 2, D / 2);
    g.rotate(fwd - p.yaw);
    g.fillStyle = "#fff4d8";
    g.strokeStyle = "#000";
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(0, -13);
    g.lineTo(9, 10);
    g.lineTo(0, 5);
    g.lineTo(-9, 10);
    g.closePath();
    g.fill();
    g.stroke();
    g.restore();
    g.strokeStyle = "rgba(230,200,150,.6)";
    g.lineWidth = 3;
    g.beginPath();
    g.arc(D / 2, D / 2, D / 2 - 2, 0, Math.PI * 2);
    g.stroke();
    g.fillStyle = "#f3d9ae";
    g.font = "bold 22px Georgia";
    g.textAlign = "center";
    const ny = D / 2 - Math.cos(fwd - Math.PI) * (D / 2 - 18), nx = D / 2 - Math.sin(fwd - Math.PI) * (D / 2 - 18);
    g.fillText("N", nx, ny + 8);
  }

  // ----------------------------------------------------------------------------- bolsa
  abrirInv(w) {
    if (!w?.player?.inv) return;
    this.w = w;
    this.invAberto = true;
    this.hud.inv.hidden = false;
    this.pausar?.(true);
    w.player.inv.novos.length = 0;
    this.render();
  }
  fecharInv() {
    if (!this.invAberto) return;
    this.invAberto = false;
    this.hud.inv.hidden = true;
    this.pausar?.(false);
  }

  _itensAba() {
    const inv = this.w.player.inv;
    if (this.aba === "armas") return inv.itens.filter((i) => ARMAS[i.id]).map((i) => i.id);
    if (this.aba === "vestes") return inv.itens.filter((i) => ARMADURAS[i.id]).map((i) => i.id);
    if (this.aba === "tecnicas") return Object.keys(TECNICAS);
    if (this.aba === "itens") return [...(inv.ervas ? ["ervas"] : []), ...(inv.moedas ? ["moedas"] : [])];
    return [];
  }

  _mover(d) {
    const lst = this._itensAba();
    if (!lst.length) return;
    const i = Math.max(0, lst.indexOf(this.sel));
    this.sel = lst[Math.max(0, Math.min(lst.length - 1, i + d))];
    this.render();
  }

  _acaoPrincipal() {
    const id = this.sel;
    if (!id) return;
    if (ARMAS[id] || ARMADURAS[id]) {
      this.equipar?.(id, "arma");
      this.render();
    }
  }

  render() {
    const w = this.w, inv = w.player.inv, box = this.hud.inv;
    for (const b of box.querySelectorAll("header button[data-aba]")) b.classList.toggle("sel", b.dataset.aba === this.aba);
    const lista = box.querySelector(".lista"), det = box.querySelector(".det"), corpo = box.querySelector(".corpo");
    corpo.querySelector(".mapaBox")?.remove();
    lista.style.display = det.style.display = this.aba === "mapa" ? "none" : "";
    // carga
    const c = carga(inv), mob = mobilidade(inv);
    box.querySelector(".cargaTxt").textContent = `Carga ${c.total.toFixed(1)} / ${BALANCO.capacidade} kg`;
    box.querySelector(".carga b").style.width = `${Math.min(100, c.fracao * 100)}%`;
    box.querySelector(".mobTxt").textContent = c.fracao < 0.3 ? "Leve: esquiva longa e rápida" : c.fracao < 0.6 ? "Média: esquiva normal" : c.fracao < 0.85 ? "Pesada: esquiva curta, fôlego lento" : "Sobrecarregado: rola mal e cansa rápido";
    void mob;
    if (this.aba === "mapa") {
      const mb = el("div", { class: "mapaBox" });
      mb.appendChild(this._mapaInteiro(w));
      corpo.appendChild(mb);
      return;
    }
    const ids = this._itensAba();
    if (!this.sel || !ids.includes(this.sel)) this.sel = ids[0] ?? null;
    lista.innerHTML = ids.length ? "" : `<div class="vazio">Nada aqui ainda.</div>`;
    for (const id of ids) {
      const def = itemDef(id);
      const aprendida = def.kind === "tecnica" ? inv.tecnicas.has(id) : true;
      const eq = inv.equip.arma === id ? "1ª" : inv.equip.secundaria === id ? "2ª" : inv.equip.armadura === id ? "Veste" : def.kind === "tecnica" && aprendida ? "✓" : "";
      const d = el("div", { class: "it" + (id === this.sel ? " sel" : "") }, `${this.iconeHtml(id)}${eq ? `<span class="eq">${eq}</span>` : ""}<span class="rar" style="background:${RARIDADE[def.raridade]?.cor ?? "#555"}"></span>`);
      if (!aprendida) d.style.opacity = 0.35;
      d.title = def.nome;
      d.addEventListener("click", () => {
        this.sel = id;
        this.render();
      });
      d.addEventListener("dblclick", () => {
        this.sel = id;
        this._acaoPrincipal();
      });
      lista.appendChild(d);
    }
    det.innerHTML = "";
    const id = this.sel;
    if (!id) return;
    const def = itemDef(id);
    const rar = RARIDADE[def.raridade] ?? RARIDADE.comum;
    if (def.kind === "arma") {
      const atual = inv.equip.arma;
      const linhas = comparar(id, atual !== id ? atual : null);
      const d = armaDerivada(id);
      det.innerHTML = `<h3 style="color:${rar.cor}">${def.nome}</h3><div class="tipo">${TIPOS[def.tipo]?.nome ?? ""} · ${rar.nome}</div><p>${def.descricao}</p>
        ${def.especial ? `<div class="esp"><b>${def.especial.nome}</b> — ${def.especial.descricao}<br><small>Segure ○ e aperte △ para usar (gasta foco).</small></div>` : ""}
        <table><tr><th></th><th>Esta</th><th>${atual !== id ? "Equipada" : ""}</th></tr>${linhas
          .map((L) => {
            let cls = "";
            if (L.b !== null && Math.abs(L.a - L.b) > 1e-6) cls = (L.a > L.b) !== L.menor ? "melhor" : "pior";
            return `<tr><td>${L.nome}</td><td class="${cls}">${L.fmt(L.a)}${cls ? (cls === "melhor" ? " ▲" : " ▼") : ""}</td><td>${L.b !== null ? L.fmt(L.b) : ""}</td></tr>`;
          })
          .join("")}</table>
        <p><small>Golpes: ${def.golpes === "duas" ? "duas espadas (ritmo próprio)" : "katana"} · Equilíbrio ${(d.arma.equilibrio * 100).toFixed(0)}%</small></p>
        <div class="acoes"><button class="eq1" ${atual === id ? "disabled" : ""}>Empunhar</button><button class="eq2" ${inv.equip.secundaria === id || atual === id ? "disabled" : ""}>Levar na cintura (2ª)</button></div>`;
      det.querySelector(".eq1").addEventListener("click", () => {
        this.equipar?.(id, "arma");
        this.render();
      });
      det.querySelector(".eq2").addEventListener("click", () => {
        this.equipar?.(id, "secundaria");
        this.render();
      });
    } else if (def.kind === "armadura") {
      const atual = ARMADURAS[inv.equip.armadura];
      const cmp = (nome, a, b, menor, f) => {
        const cls = b === undefined || Math.abs(a - b) < 1e-6 ? "" : (a > b) !== menor ? "melhor" : "pior";
        return `<tr><td>${nome}</td><td class="${cls}">${f(a)}${cls ? (cls === "melhor" ? " ▲" : " ▼") : ""}</td><td>${b !== undefined ? f(b) : ""}</td></tr>`;
      };
      const o = atual.id !== id ? atual : null;
      const pct = (x) => (x * 100).toFixed(0) + "%";
      det.innerHTML = `<h3 style="color:${rar.cor}">${def.nome}</h3><div class="tipo">Veste · ${rar.nome}</div><p>${def.descricao}</p>
        <table><tr><th></th><th>Esta</th><th>${o ? "Vestida" : ""}</th></tr>
        ${cmp("Proteção", def.protecao, o?.protecao, false, pct)}
        ${cmp("Firmeza (postura)", 2 - def.firmeza, o ? 2 - o.firmeza : undefined, false, (x) => pct(x - 1 + 1))}
        ${cmp("Recuperação do fôlego", def.folego, o?.folego, false, pct)}
        ${cmp("Peso (kg)", def.peso, o?.peso, true, (x) => x.toFixed(1))}</table>
        <div class="acoes"><button class="eq1" ${inv.equip.armadura === id ? "disabled" : ""}>Vestir</button></div>`;
      det.querySelector(".eq1").addEventListener("click", () => {
        this.equipar?.(id, "armadura");
        this.render();
      });
    } else if (def.kind === "tecnica") {
      const ok = inv.tecnicas.has(id);
      det.innerHTML = `<h3 style="color:#e7c37a">${def.nome}</h3><div class="tipo">Técnica · ${ok ? "aprendida" : "ainda não encontrada"}</div><p>${ok ? def.descricao : "Um pergaminho perdido na floresta ensina esta técnica."}</p>`;
    } else {
      const n = id === "ervas" ? inv.ervas : inv.moedas;
      det.innerHTML = `<h3>${def.nome} <small>×${n}</small></h3><p>${def.descricao}</p>`;
    }
  }

  _mapaInteiro(w) {
    const { c, P } = this.mapa;
    const out = document.createElement("canvas");
    out.width = c.width;
    out.height = c.height;
    const g = out.getContext("2d");
    g.drawImage(c, 0, 0);
    const J = w.jornada, p = w.player;
    g.textAlign = "center";
    for (const L of J.regiao.locais) {
      const [x, y] = P(L.x, L.z);
      const ok = J.descobertos.has(L.n);
      g.font = "bold 15px Georgia";
      g.fillStyle = ok ? "#fff3dc" : "rgba(255,255,255,.35)";
      g.strokeStyle = "rgba(0,0,0,.8)";
      g.lineWidth = 4;
      const t = ok ? L.nome : "?";
      g.strokeText(t, x, y);
      g.fillText(t, x, y);
    }
    for (const s of J.santuarios) {
      const [x, y] = P(s.x, s.z);
      g.fillStyle = s.aceso ? "#ffb060" : "#7a6a58";
      g.beginPath();
      g.arc(x, y, 7, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = "#000";
      g.lineWidth = 2;
      g.stroke();
    }
    for (const E of J.encontros) {
      if (!E.def.chefe) continue;
      const [x, y] = P(E.def.x, E.def.z);
      g.strokeStyle = E.vencido ? "rgba(160,160,160,.7)" : "#ff4a3a";
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(x - 7, y - 7);
      g.lineTo(x + 7, y + 7);
      g.moveTo(x + 7, y - 7);
      g.lineTo(x - 7, y + 7);
      g.stroke();
    }
    const [hx, hy] = P(p.x, p.z);
    g.fillStyle = "#fff";
    g.strokeStyle = "#000";
    g.lineWidth = 3;
    g.beginPath();
    g.arc(hx, hy, 8, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    return out;
  }
}
