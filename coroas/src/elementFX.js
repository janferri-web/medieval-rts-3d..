import { dist } from "./world.js";
const pos = (p) => ({ x: p.x, z: p.z });
const ponto = (a, b, k) => ({
  x: a.x + (b.x - a.x) * k,
  z: a.z + (b.z - a.z) * k,
});
const limite = (x) => Math.max(0, Math.min(1, x));

// Textura periódica com cinco escalas de turbulência, calculada uma vez por cena.
function turbulencia(T) {
  const size = 128,
    data = new Uint8Array(size * size * 4);
  let seed = 543231;
  function rand() {
    seed = (1664525 * seed + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  const grids = [4, 8, 16, 32, 64].map((n) =>
    Float32Array.from({ length: n * n }, rand),
  );
  function sample(x, y, index) {
    const n = 4 << index,
      grid = grids[index];
    const a = (x * n) / size,
      b = (y * n) / size,
      i = Math.floor(a),
      j = Math.floor(b);
    const ease = (u) => u * u * (3 - 2 * u),
      u = ease(a - i),
      v = ease(b - j);
    const at = (a, b) => grid[(b % n) * n + (a % n)];
    return (
      (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) +
      (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v
    );
  }
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const i = 4 * (x + size * y);
      let a = 0,
        b = 0;
      for (let j = 0; j < 5; j++) {
        a += sample(x, y, j) * 0.47 ** j;
        b += sample(y + 29, x + 54, j) * 0.6 ** j;
      }
      data[i] = a * 135;
      data[i + 1] = b * 109;
      data[i + 2] = rand() * 255;
      data[i + 3] = 255;
    }
  const tex = new T.DataTexture(data, size, size, T.RGBAFormat);
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  tex.generateMipmaps = true;
  tex.minFilter = T.LinearMipMapLinearFilter;
  tex.magFilter = T.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

// As nuvens se orientam para a câmera. Fios usam extremos em 3D, com
// espessura em metros, para seguir o movimento mesmo em órbita e no zoom.
const vert = `
 varying vec2 vUv;
 varying vec4 paint;
 varying vec3 detail;
 varying float freeHeight;
 void main(){
   vec3 a=instanceMatrix[0].xyz;
   float w=instanceMatrix[0].w;
   vec3 b=instanceMatrix[1].xyz;
   float h=instanceMatrix[1].w;
   paint=instanceMatrix[2];
   detail=instanceMatrix[3].xyz;
   vec2 p=position.xy*2.;
   vUv=p;freeHeight=2.;
   vec4 point=modelViewMatrix*vec4(a,1.);
   if(detail.x>3.5){
     float c=cos(detail.y),s=sin(detail.y);
     vec2 o=mat2(c,s,-s,c)*(p*vec2(w,h));
     point=modelViewMatrix*vec4(a+vec3(o.x,0.,-o.y),1.);
   }else if(detail.x<1.5){
     float c=cos(detail.y),s=sin(detail.y);
     vec2 offset=mat2(c,s,-s,c)*(p*vec2(w,h));
     point.xy+=offset;
     freeHeight=instanceMatrix[3].w+offset.y*viewMatrix[1].y;
   }else{
     vec4 other=modelViewMatrix*vec4(b,1.);
     vec2 tangent=other.xy-point.xy;
     float len=length(tangent);
     vec2 d=len>.0001?tangent/len:vec2(0.,1.);
     point=mix(point,other,uv.x);
     point.xy+=d*p.x*w*.42+vec2(-d.y,d.x)*p.y*w;
   }
   gl_Position=projectionMatrix*point;
 }`;
const frag = `
 uniform sampler2D mist;
 uniform float clock;
 varying vec2 vUv;
 varying vec4 paint;
 varying vec3 detail;
 varying float freeHeight;
 void main(){
   vec2 p=vUv;
   float mode=detail.x;
   vec3 c=paint.rgb;
   float alpha=paint.a;
   if(mode<.5){
     vec2 q=p*.36+vec2(detail.z,-clock*.32+detail.z*.31);
     vec3 wind=texture2D(mist,q*.63).rgb;
     vec3 f=texture2D(mist,q+wind.rg*.34).rgb;
     float m=length(p+(wind.rg-.5)*.26);
     float field=1.-m+(f.r-.5)*.86+(f.g-.5)*.41;
     alpha*=smoothstep(.02,.76,freeHeight)*smoothstep(.08,.67,field)*(1.-smoothstep(.72,1.,m));
     float rim=1.-smoothstep(.05,.28,field);
     c*=.57+.51*f.r+.43*f.g+.23*p.y+rim*.8;
     c+=vec3(.14,.112,.08)*max(0.,p.y+.25)*field;
   }else if(mode<1.5){
     float k=dot(p,p);
     alpha*=exp(-k*4.6)*(1.-smoothstep(.63,1.,k));
   }else if(mode>3.5){
     vec2 q=p*.42+vec2(detail.z,detail.z*.71);
     vec3 f=texture2D(mist,q).rgb;
     vec3 g=texture2D(mist,q*2.3+f.rg*.2).rgb;
     float m=length(p);
     float field=1.-m+(f.r-.5)*.95+(g.g-.5)*.38;
     alpha*=smoothstep(0.,.42,field);
     c*=.74+.42*f.g+.3*g.r;
   }else{
     float d=abs(p.y);
     float endFade=1.-smoothstep(.57,1.,abs(p.x));
     if(mode<2.5){
       alpha*=endFade*(.9*exp(-d*d*32.)+.35*exp(-d*d*4.));
       c=mix(c,vec3(1.),detail.z*exp(-d*d*95.));
     }else{
       vec3 f=texture2D(mist,vec2(p.x*.32+detail.z-clock*.43,p.y*.5)).rgb;
       float flow=abs(p.y+(f.g-.5)*.4);
       alpha*=endFade*(1.-smoothstep(.08,.61,flow))*smoothstep(.18,.48,f.r+.18);
       c+=.52*vec3(.6,.95,1.)*smoothstep(.44,.7,f.g);
     }
   }
   if(alpha<.006) discard;
   gl_FragColor=vec4(c,clamp(alpha,0.,1.));
   #include <colorspace_fragment>
 }`;
// Limite por camada. A partida mais carregada (sepulcro evoluído, veneno em
// três alvos, clone e raio ao mesmo tempo) fica abaixo de 520 instâncias.
const CAPACIDADE = 640;
const AGUA = new Set([0x51dcff, 0x138fcb, 0x239ace, 0x86fff5, 0x2f7fb4]);

// Cada técnica tem três tempos legíveis: reunião do elemento (carga),
// clímax no instante exato do impacto e dissipação. O chão nunca recebe
// anéis ou setas: a área real aparece como matéria (água, areia, névoa,
// reflexo) com borda irregular, dentro do raio da regra.
export function criarCena(
  T,
  scene,
  altura,
  mostrar = () => true,
  arma = () => null,
  corpo = () => null,
) {
  const tex = turbulencia(T),
    clock = { value: 0 };
  const lotes = [0, 1, 2].map((i) => {
    const mat = new T.ShaderMaterial({
      uniforms: { clock, mist: { value: tex } },
      vertexShader: vert,
      fragmentShader: frag,
      transparent: true,
      depthWrite: false,
      blending: i === 2 ? T.AdditiveBlending : T.NormalBlending,
      toneMapped: false,
    });
    const l = new T.InstancedMesh(
      new T.PlaneGeometry(1, 1),
      mat,
      CAPACIDADE + 1,
    );
    l.count = 0;
    l.frustumCulled = false;
    l.renderOrder = 5 + i;
    l.instanceMatrix.setUsage(T.DynamicDrawUsage);
    scene.add(l);
    return l;
  });
  const color = new T.Color();
  function pincel(layer, p, q, w, h, tom, opacity, mode, rot, seed) {
    if (!(opacity >= 0.004) || !(w > 0) || !(h > 0)) return;
    const l = lotes[layer];
    if (l.count >= CAPACIDADE) return;
    const i = l.count++ * 16,
      d = l.instanceMatrix.array;
    color.setHex(tom);
    d[i] = p.x;
    d[i + 1] = p.y;
    d[i + 2] = p.z;
    d[i + 3] = w;
    d[i + 4] = q.x;
    d[i + 5] = q.y;
    d[i + 6] = q.z;
    d[i + 7] = h;
    d[i + 8] = color.r;
    d[i + 9] = color.g;
    d[i + 10] = color.b;
    d[i + 11] = Math.min(1, opacity);
    d[i + 12] = mode;
    d[i + 13] = rot;
    d[i + 14] = seed;
    d[i + 15] = p.lift ?? 2;
  }
  const nuvem = (p, w, h, tom, op, rot, seed) =>
    pincel(0, p, p, w, h, tom, op, 0, rot, seed);
  const grao = (p, r, col, k = 1) =>
    pincel(1, p, p, r * 1.5, r * 1.5, col, k, 1, 0, 0);
  const aura = (p, r, col, k) => pincel(2, p, p, r, r, col, k, 1, 0, 0);
  // Mancha deitada no terreno, com borda corroída pela turbulência.
  const mancha = (p, rx, rz, tom, op, rot, seed, brilho = false) =>
    pincel(brilho ? 2 : 0, p, p, rx, rz, tom, op, 4, rot, seed);
  // Fios de luz: `branco` controla quanto o centro clareia. Galhos e arcos
  // finos guardam a cor do elemento; só o canal principal fica branco.
  function fio(p, q, r, tom, k = 0.94, branco = 0.87) {
    if (r <= 0) return;
    if (AGUA.has(tom))
      pincel(1, p, q, r * 2.15, r, tom, 0.86 * k, 3, 0, p.x * 0.13 + p.z * 0.06);
    else pincel(2, p, q, Math.max(0.05, r * 3.1), r, tom, k, 2, 0, branco);
  }
  const noise = (i, s) => {
    const a = Math.sin(i * 91.731 + s * 18.4) * 813.31;
    return a - Math.floor(a);
  };
  const acima = (p, y) => ({ ...pos(p), lift: y, y: altura(p.x, p.z) + y });
  const lado = (p, a, r, y) =>
    acima({ x: p.x + Math.sin(a) * r, z: p.z + Math.cos(a) * r }, y);
  const curva = (x) => {
    const n = limite(x);
    return n * n * (3 - 2 * n);
  };
  const saida = (x) => 1 - (1 - limite(x)) ** 3;
  const misturar = (a, b, k) => ({
    x: a.x + (b.x - a.x) * k,
    y: a.y + (b.y - a.y) * k,
    z: a.z + (b.z - a.z) * k,
  });
  // Área real coberta por manchas menores, cada uma na altura do terreno.
  function cobrir(c, raio, n, seed, tom, op, tamanho, brilho = false, k = 1) {
    for (let i = 0; i < n; i++) {
      const a = noise(i, seed) * 6.283,
        d = raio * k * Math.sqrt(noise(i, seed + 3)) * 0.82;
      const r = tamanho * (0.75 + 0.5 * noise(i, seed + 5)) * (0.4 + 0.6 * k);
      mancha(
        lado(c, a, d, 0.07),
        r,
        r * (0.7 + 0.5 * noise(i, seed + 7)),
        tom,
        op,
        a,
        seed * 0.37 + i * 0.61,
        brilho,
      );
    }
  }
  // Gotas e grãos em parábolas próprias: nenhuma desenha um círculo.
  function gotas(p, n, raio, u, seed, tom, alto = 2.4, tam = 0.1) {
    if (u <= 0 || u >= 1) return;
    for (let i = 0; i < n; i++) {
      const ang = noise(i, seed) * 6.283;
      const v = limite(u * (0.85 + 0.4 * noise(i, seed + 2)));
      const r = raio * (0.25 + 0.75 * noise(i, seed + 8)) * saida(v);
      const h = alto * (0.4 + noise(i, seed + 1)) * 4 * v * (1 - v);
      grao(lado(p, ang, r, 0.12 + h), tam * (1.2 - v), tom, 1 - v * v);
    }
  }
  function faiscas(p, n, raio, u, seed, tom, alto = 3) {
    if (u <= 0 || u >= 1) return;
    for (let i = 0; i < n; i++) {
      const ang = noise(i, seed) * 6.283;
      const r = raio * (0.2 + 0.8 * noise(i, seed + 8));
      const h = alto * (0.45 + noise(i, seed + 1));
      const q = (k) => lado(p, ang, r * k, 0.23 + h * 4 * k * (1 - k));
      fio(q(u * 0.91), q(u), 0.07 * (1 - u) + 0.02, tom);
    }
  }
  // Espiral de água subindo em volta de um ponto (corpo ou coluna).
  function espiral(c, voltas, alto, raio, fios, t, seed, k, largura = 0.15) {
    for (let j = 0; j < fios; j++) {
      const fase = (j / fios) * 6.283 + seed;
      let antes = null;
      for (let i = 0; i <= 7; i++) {
        const v = i / 7;
        const a = fase + v * voltas * 6.283 + t * 6.5;
        const r = raio * (1 - 0.35 * v) * (0.9 + 0.2 * noise(i + j * 9, seed));
        const q = lado(c, a, r, 0.1 + alto * v);
        if (antes)
          fio(
            antes,
            q,
            largura * (1 - 0.55 * v) * k,
            i % 3 ? 0x239ace : 0x86fff5,
            k,
          );
        antes = q;
      }
    }
  }

  // ÁGUA — Salto da Maré: a água sobe em espiral pelo corpo de Aurel,
  // ele se desfaz na origem e irrompe no destino com cristas e gotas.
  function salto(f, t) {
    const dt = t - f.at,
      seed = f.n;
    const corpoAgora = f.vDe ? corpo(f.owner) : null;
    if (dt < 0) {
      const k = curva((t - f.inicio) / (f.at - f.inicio));
      if (f.vDe) {
        mancha(acima(f.de, 0.06), 0.8 + 1.1 * k, 0.7 + k, 0x0f4f74, 0.42 * k, seed, seed);
        mancha(acima(f.de, 0.07), 0.5 + 0.9 * k, 0.5 + 0.8 * k, 0x2b9fd6, 0.2 * k, seed + 1, seed + 0.5, true);
        espiral(f.de, 1.1, 0.4 + 1.9 * k, 1.05 - 0.25 * k, 3, t, seed, k, 0.24);
        for (const m of [corpoAgora?.maoE, corpoAgora?.maoD])
          if (m)
            for (let i = 0; i < 4; i++) {
              const a = t * 9 + i * 1.57;
              grao(
                { x: m.x + Math.sin(a) * 0.22, y: m.y + Math.cos(a * 1.3) * 0.12, z: m.z + Math.cos(a) * 0.22 },
                0.07,
                0x9ef6ff,
                k,
              );
            }
      }
      if (f.vPara) {
        mancha(acima(f.para, 0.06), 0.4 + 1.6 * k, 0.4 + 1.4 * k, 0x1a6a94, 0.3 * k, -seed, seed + 2);
        mancha(acima(f.para, 0.07), 0.3 + 1.1 * k, 0.3 + k, 0x2b9fd6, 0.16 * k, seed, seed + 3, true);
      }
      return;
    }
    const u = limite(dt / (f.fim - f.at));
    // Origem: o corpo vira água e desaba em gotas.
    if (f.vDe && dt < 0.5) {
      const w = dt / 0.5;
      gotas(f.de, 14, 1.3, w, seed + 3, 0x86fff5, 1.8, 0.11);
      nuvem(acima(f.de, 1.2 - w), 1.4 + w, 1.6, 0xb7faff, 0.5 * (1 - w), 0, seed);
      mancha(acima(f.de, 0.06), 2 + w, 1.8 + w, 0x0f4f74, 0.42 * (1 - w), seed, seed);
    }
    // Trajeto: risco de água rápido, só nos primeiros quadros.
    if (dt < 0.16) {
      const w = dt / 0.16;
      for (let j = 0; j < 7; j++) {
        const a = limite(w - 0.07 * j),
          b = limite(a + 0.08);
        const arco = (x) => acima(ponto(f.de, f.para, x), 0.9 + Math.sin(x * Math.PI) * 2.2);
        if (b > a) fio(arco(a), arco(b), (0.3 - j * 0.03) * (1 - w * 0.6), j % 2 ? 0x86fff5 : 0x239ace);
      }
    }
    if (!f.vPara) return;
    const alcance = f.raio || 4;
    // Destino: espuma cobrindo a área real, cristas e gotas.
    cobrir(f.para, alcance, 8, seed + 11, 0x0f4f74, 0.4 * (1 - u), 1.7, false, saida(u * 3));
    cobrir(f.para, alcance, 6, seed + 12, 0xd4fbff, 0.36 * (1 - u) * (1 - u), 1.1, false, saida(u * 3));
    cobrir(f.para, alcance * 0.8, 4, seed + 13, 0x2b9fd6, 0.28 * (1 - u), 1.3, true, saida(u * 4));
    for (let i = 0; i < 16; i++) {
      const a = noise(i, f.n) * Math.PI * 2;
      const raio = alcance * (0.55 + 0.4 * noise(i, 44));
      const alturaMax = 1.4 + 2.4 * noise(i, 6);
      const ponta = (k) =>
        lado(f.para, a + 0.25 * k, raio * k, 0.15 + alturaMax * 4 * k * (1 - k));
      const k = limite(u * (1.6 + 0.4 * noise(i, 30)));
      const r = (0.3 + 0.24 * noise(i, 7)) * (1 - 0.8 * k);
      fio(ponta(k * 0.4), ponta(k * 0.73), r, 0x138fcb);
      fio(ponta(k * 0.73), ponta(k), r * 0.64, 0x51dcff);
      fio(ponta(k), ponta(limite(k + 0.048)), r * 0.53, 0x86fff5);
    }
    // Coroa de água: parede baixa que sobe na borda e desaba para fora,
    // marcando o alcance real do impacto sem anel desenhado no chão.
    if (u < 0.7) {
      const c = limite(u / 0.7),
        R = alcance * (0.45 + 0.55 * Math.sqrt(c)),
        queda = Math.pow(1 - c, 1.4);
      for (let i = 0; i < 22; i++) {
        const a = (i / 22) * Math.PI * 2 + 0.3 * noise(i, f.n + 3);
        const H = (1.1 + 1.3 * noise(i, f.n + 9)) * queda;
        const pe = lado(f.para, a, R, 0.08),
          meio = lado(f.para, a + 0.03, R * 1.04, H * 0.7),
          topo = lado(f.para, a + 0.05, R * 1.12, H);
        fio(pe, meio, 0.34 * queda + 0.05, 0x1a7fb8, 0.9, 0.2);
        fio(meio, topo, 0.24 * queda + 0.04, 0x51dcff, 0.9, 0.5);
        fio(topo, lado(f.para, a + 0.06, R * 1.2, H * 0.92), 0.14 * queda + 0.03, 0xd8fdff);
      }
    }
    gotas(f.para, 26, alcance, limite(u * 1.4), seed + 5, 0xc8fdff, 2.6, 0.12);
    for (let k = 0; k < 7; k++) {
      const a = noise(k, f.n) * 6.28;
      nuvem(
        lado(f.para, a, alcance * (0.3 + noise(k, f.n + 6) * 0.5) * Math.sqrt(u), 0.4 + u * 1.2),
        1.5,
        0.95,
        k % 2 ? 0x5ad4ff : 0xd8fdff,
        0.42 * (1 - u),
        a,
        k * 0.29,
      );
    }
  }

  // ÁGUA — Clone: as mãos puxam a água, uma coluna da altura de um
  // homem sobe no destino e se rompe em gotas quando o clone nasce.
  function duplo(f, t) {
    const dt = t - f.at,
      seed = f.n;
    if (dt < 0) {
      const k = curva((t - f.inicio) / (f.at - f.inicio));
      const c = f.vDe ? corpo(f.owner) : null;
      for (const m of [c?.maoE, c?.maoD])
        if (m)
          for (let i = 0; i < 6; i++) {
            const v = (t * 1.6 + i / 6) % 1,
              a = i * 1.05 + t * 5;
            const r = 0.9 * (1 - v);
            grao(
              { x: m.x + Math.sin(a) * r, y: m.y - 0.6 * (1 - v), z: m.z + Math.cos(a) * r },
              0.06 + 0.05 * v,
              0x9ef6ff,
              k,
            );
          }
      if (!f.vPara) return;
      mancha(acima(f.para, 0.06), 0.5 + 1.1 * k, 0.5 + k, 0x0f4f74, 0.44 * k, seed, seed);
      espiral(f.para, 1.4, 0.3 + 3.3 * k, 0.75, 4, t, seed, k, 0.17);
      aura(acima(f.para, 0.3 + 3.2 * k), 0.9, 0x2b9fd6, 0.35 * k);
      return;
    }
    if (!f.vPara) return;
    const u = limite(dt / (f.fim - f.at));
    // A casca de água se abre de cima para baixo e revela o clone.
    for (let j = 0; j < 4; j++) {
      const fase = (j / 4) * 6.283 + seed;
      let antes = null;
      for (let i = 0; i <= 6; i++) {
        const v = i / 6;
        const a = fase + v * 8.8;
        const r = 0.75 + saida(u) * (1.3 + v * 0.8);
        const q = lado(f.para, a, r, 0.1 + 3.6 * v * (1 - u * 0.85));
        if (antes) fio(antes, q, 0.16 * (1 - u), i % 3 ? 0x239ace : 0x86fff5, 1 - u);
        antes = q;
      }
    }
    gotas(f.para, 22, 2.4, u, seed + 4, 0xc8fdff, 3.2, 0.11);
    mancha(acima(f.para, 0.06), 1.6 + u, 1.5 + u, 0x0f4f74, 0.42 * (1 - u), seed, seed);
    nuvem(acima(f.para, 1.6), 1.6 + u, 2.2, 0xd8fdff, 0.38 * (1 - u), 0, seed);
  }
  // O clone desfeito escorre de cima para baixo e vira poça.
  function dissolver(f, t) {
    const u = limite((t - f.at) / (f.fim - f.at));
    for (let j = 0; j < 9; j++) {
      const a = j * 0.698 + noise(j, 2) * 0.5;
      const topo = 3.3 * (1 - saida(u)) + 0.15,
        r = 0.45 + u * 0.9 * noise(j, 4);
      fio(lado(f.para, a, r, topo), lado(f.para, a + 0.2, r + 0.25 * u, 0.12), 0.12 * (1 - u), j % 2 ? 0x86fff5 : 0x239ace, 1 - u);
    }
    gotas(f.para, 12, 1.6, u, 21, 0xc8fdff, 1.2, 0.1);
    mancha(acima(f.para, 0.06), 0.8 + 1.6 * saida(u), 0.7 + 1.5 * saida(u), 0x0f4f74, 0.5 * (1 - u), 1, 7);
    mancha(acima(f.para, 0.07), 0.6 + 1.2 * saida(u), 0.6 + 1.1 * saida(u), 0x2b9fd6, 0.22 * (1 - u), 2, 8, true);
  }

  // AREIA — Manto: grãos sobem do chão pelas mãos e fecham uma casca de
  // faixas que gira em volta de Nadir. A densidade segue a resistência que
  // ainda resta, a borda se esfarela e o golpe recebido faz a casca tremer.
  const mantos = new Map();
  function manto(f, t, h, ativo) {
    const seed = f.n,
      ultimo = mantos.get(f.owner);
    if (ativo && h) mantos.set(f.owner, { t, x: h.x, z: h.z, dens: 1 });
    const fim = ativo ? null : ultimo;
    const c = ativo ? h : fim;
    if (!c) return;
    if (!ativo) {
      const w = (t - fim.t) / 0.6;
      if (w >= 1 || w < 0) return;
      // Queda: a areia perde sustentação e assenta em pó baixo.
      for (let i = 0; i < 18; i++) {
        const a = noise(i, seed) * 6.283;
        const y = (0.5 + 1.8 * noise(i, seed + 2)) * (1 - w * w);
        grao(lado(c, a, 1.3 + w * 0.6, y), 0.1, i % 2 ? 0xf1cc82 : 0x9a5a28, 1 - w);
      }
      for (let i = 0; i < 6; i++) {
        const a = i * 1.047 + seed;
        nuvem(lado(c, a, 1.4 + w, 0.45), 1.3 + w, 0.8, 0xc89a62, 0.42 * (1 - w), a, i);
      }
      mancha(acima(c, 0.06), 1.8 + w, 1.7 + w, 0xa4733e, 0.3 * (1 - w), seed, seed);
      return;
    }
    const carga = curva((t - f.inicio) / Math.max(0.05, f.at - f.inicio));
    const dens = f.at > t ? 1 : limite(h.sandHP / (f.valor || 65));
    const golpe = h.damageAt != null ? limite(1 - (f.agora - h.damageAt) / 0.35) : 0;
    if (t < f.at) {
      // Reunião: grãos sobem do chão até as mãos.
      const b = corpo(f.owner);
      for (let i = 0; i < 16; i++) {
        const a = noise(i, seed) * 6.283,
          v = (t * 2.2 + noise(i, 3)) % 1;
        const de = lado(h, a, 1.6 * (1 - v * 0.5), 0.1);
        const mao = (i % 2 ? b?.maoD : b?.maoE) || acima(h, 1.2);
        grao(misturar(de, mao, v * v), 0.07 + 0.05 * noise(i, 9), i % 3 ? 0xf1cc82 : 0x9a5a28, carga);
      }
      mancha(acima(h, 0.06), 0.8 + 0.8 * carga, 0.8 + 0.8 * carga, 0xa4733e, 0.3 * carga, seed, seed);
      return;
    }
    const entrada = curva((t - f.at) / 0.22);
    // Três faixas inclinadas em órbitas cruzadas: lê-se como casca que gira,
    // mas com vãos por onde o corpo de Nadir continua visível.
    const faixas = [
      { y: 0.55, r: 1.4, v: 2.3, inc: 0.35, f: 0.2 },
      { y: 1.2, r: 1.3, v: -2.9, inc: 0.45, f: 2.3 },
      { y: 1.85, r: 1.15, v: 3.5, inc: 0.3, f: 4.1 },
    ];
    for (const [j, fx] of faixas.entries()) {
      const n = 15;
      for (let i = 0; i < n; i++) {
        const s = seed + i * 7 + j * 31;
        const a = (i / n) * 6.283 + t * fx.v;
        // Vãos que viajam com a faixa e se alargam quando a resistência cai.
        const vao = Math.sin((i / n) * 6.283 * 2 + fx.f);
        if (vao > 0.55 + 0.45 * dens || noise(i, j + 5) > dens * 1.1) continue;
        const r = (fx.r + 0.42 * golpe * (0.5 + noise(i, 2))) * (0.55 + 0.45 * entrada);
        const y = (fx.y + fx.inc * Math.sin(a + fx.f)) * entrada;
        nuvem(lado(h, a, r, y), 0.78, 0.5, [0x7a4220, 0xb06a30, 0xd8a060][j], 0.66 * entrada, a, s * 0.13);
        // Grãos em fila: o sentido do giro fica visível em cada faixa.
        for (let g = 0; g < 3; g++)
          grao(
            lado(h, a - Math.sign(fx.v) * (0.08 + g * 0.09), r + 0.1, y + 0.08 * noise(i, g + j) + fx.inc * 0.2 * Math.cos(a)),
            0.1 - g * 0.02,
            g ? 0x8a4b29 : 0xffe1a0,
            entrada * (1 - g * 0.25),
          );
      }
    }
    // Borda que esfarela: grãos caindo da faixa inferior.
    const queda = 4 + Math.round((1 - dens) * 10);
    for (let i = 0; i < queda; i++) {
      const v = (t * 1.3 + noise(i, seed)) % 1,
        a = noise(i, seed + 1) * 6.283 + t;
      grao(lado(h, a, 1.4 + v * 0.2, 1.6 * (1 - v)), 0.07, 0xc88c4a, entrada * (1 - v));
    }
    if (golpe > 0) gotas(h, 10, 1.9, 1 - golpe, seed + Math.floor(h.damageAt * 4), 0xf1cc82, 1.4, 0.1);
    mancha(acima(h, 0.06), 1.5, 1.4, 0xa4733e, 0.22 * entrada, seed, seed);
  }

  // AREIA — Sepulcro: filetes rastejam de Nadir até o alvo, a areia sobe só
  // dentro do raio, duas massas se erguem nos lados, fecham sobre o centro
  // no impacto e desabam em pó baixo.
  function sepulcro(f, t) {
    const p = f.para,
      dt = t - f.at,
      u = limite((t - f.inicio) / (f.at - f.inicio));
    const ladoA = Math.atan2(p.x - f.de.x, p.z - f.de.z) + Math.PI / 2;
    const longe = dist(f.de, p);
    if (dt < 0 && u < 0.62) {
      // Filetes sobre o chão: chegam ao alvo em 45% da carga.
      const frente = saida(u / 0.45);
      for (let j = 0; j < 4; j++) {
        for (let i = 0; i < 10; i++) {
          const k = (i / 10) * frente;
          if (k < 0.04) continue;
          const sway = Math.sin(k * longe * 0.55 + j * 1.7 + t * 6) * (0.5 + j * 0.25);
          const base = ponto(f.de, p, k);
          const q = lado(base, ladoA, sway + (j - 1.5) * 0.45, 0.12);
          if (!(f.vPara || k < 0.5)) continue;
          const vida = limite((1 - u) * 1.6);
          grao(q, 0.15 + 0.06 * noise(i, j), j % 2 ? 0xe0a85c : 0x7a4220, vida);
          mancha(q, 0.62, 0.36, j % 2 ? 0x8c5a2c : 0x6e4320, 0.5 * vida, ladoA - Math.PI / 2, i + j * 3);
        }
      }
    }
    if (!f.vPara) return;
    if (dt < 0) {
      const k = curva((u - 0.3) / 0.7);
      cobrir(p, f.raio, 10, f.n + 4, 0xa4733e, 0.34 * k, 1.9, false, k);
      for (let i = 0; i < 26; i++) {
        const a = noise(i, f.n + 2) * 6.283,
          d = f.raio * 0.9 * Math.sqrt(noise(i, f.n + 6));
        const v = (t * (0.9 + noise(i, 5)) + noise(i, 7)) % 1;
        grao(lado(p, a, d, 0.1 + v * 1.3 * k), 0.09, i % 3 ? 0xf1cc82 : 0x8a4b29, k * (1 - v));
      }
    }
    const pressao = curva((dt + 0.43) / 0.43),
      queda = curva(dt / 0.55);
    const subir = curva((u - 0.35) / 0.45),
      onda = subir * (1 - queda);
    if (onda > 0.01)
      for (let side of [-1, 1]) {
        for (let i = 0; i < 11; i++) {
          const v = (i - 5) / 5,
            s = f.n + i * 18 + side * 34;
          const along = lado(p, ladoA + Math.PI / 2, v * f.raio * 0.78, 0);
          const base = f.raio * (0.82 - v * v * 0.43);
          const alturaDuna = (3.5 - 1.8 * v * v + noise(s, 2) * 0.8) * onda;
          const r = (1 - pressao) * base + 0.47 + queda * 1.9;
          nuvem(lado(along, ladoA, side * r, 0.53), 1.9, 1.1, 0x633419, 0.5 * onda, 0, s);
          for (let j = 0; j < 3; j++) {
            const k = (j + 0.4) / 3;
            const x =
              r + 0.45 - k * k * (0.52 + u * 0.85) * (1 + pressao * 0.6) +
              0.28 * Math.sin(v * 7 + 3 * t + k * 4);
            nuvem(
              lado(along, ladoA, x * side, alturaDuna * k),
              1.6 - 0.38 * k,
              1.76 - 0.36 * k,
              [0x975122, 0xca823e, 0xffd282][j],
              onda * (0.69 + 0.19 * noise(s, 1)),
              side * (k - 0.45) * 1.6,
              s * 0.17 + k * 0.22,
            );
          }
          for (let j = 0; j < 4; j++) {
            const k = (noise(i + side * 7, j) + t * (0.52 + 0.44 * noise(j, 2))) % 1;
            const q = lado(along, ladoA, side * (r + noise(j, s) * 2.1 - 1 - k * k * 1.44), alturaDuna * k + 0.33 * noise(j, s));
            grao(q, 0.08 + noise(j, s) * 0.15, j % 3 ? 0xffda84 : 0x8a4b29, onda * 0.95);
          }
        }
      }
    if (dt >= -0.08) {
      const a = limite((dt + 0.08) / 0.8);
      for (let i = 0; i < 18; i++) {
        const angle = noise(i, f.n) * 6.283;
        nuvem(
          lado(p, angle, (0.4 + 0.6 * noise(i, 3)) * f.raio * curva(a), 0.42 + Math.sin(Math.PI * a) * noise(i, 4) * 1.4),
          2.2,
          1.3,
          0xe0b27a,
          0.5 * (1 - a),
          angle * 0.45,
          i * 0.43,
        );
      }
      cobrir(p, f.raio, 10, f.n + 4, 0xa4733e, 0.34 * (1 - a), 1.9);
      gotas(p, 18, f.raio * 0.8, a, f.n + 9, 0xf1cc82, 1.2, 0.1);
    }
  }
  // Quem ficou preso afunda os pés num monte de areia até o fim do atordoamento.
  function preso(u, t, fimStun) {
    const k = limite((fimStun - t) / 0.2) * curva((t - (fimStun - 0.75)) / 0.12);
    for (let i = 0; i < 7; i++) {
      const a = i * 0.9 + noise(u.id, i);
      nuvem(lado(u, a, 0.55, 0.32 + 0.2 * noise(i, 3)), 0.75, 0.55, i % 2 ? 0xca823e : 0x975122, 0.7 * k, a, i);
    }
    for (let i = 0; i < 5; i++) {
      const v = (t * 1.8 + i / 5) % 1,
        a = i * 1.3 + t * 3;
      grao(lado(u, a, 0.65 - v * 0.3, 0.2 + v * 0.9), 0.07, 0xf1cc82, k * (1 - v));
    }
    mancha(acima(u, 0.06), 0.95, 0.9, 0xa4733e, 0.45 * k, u.id, u.id);
  }

  // VENENO — Elara reúne a toxina na ponta da flecha, o rastro sai do arco
  // real e, no impacto, uma névoa baixa e irregular cobre o raio e some.
  const saidas = new Map();
  function veneno(f, t) {
    const dt = t - f.at,
      soltar = f.soltar;
    if (t < soltar) {
      if (!f.vDe) return;
      const k = curva((t - f.inicio) / (soltar - f.inicio));
      const b = corpo(f.owner),
        ponta = b?.arco;
      if (!ponta) return;
      aura(ponta, 0.25 + 0.4 * k, 0x7dff2a, 0.5 * k);
      for (let i = 0; i < 5; i++) {
        const v = (t * 1.7 + i / 5) % 1,
          a = i * 1.26 + t * 4;
        grao(
          { x: ponta.x + Math.sin(a) * 0.35 * (1 - v), y: ponta.y - 0.5 * v * v, z: ponta.z + Math.cos(a) * 0.35 * (1 - v) },
          0.05 + 0.03 * k,
          i % 2 ? 0xb7ed4b : 0x4f8a1d,
          k * (1 - v * 0.6),
        );
      }
      saidas.set(f.n, { x: ponta.x, y: ponta.y, z: ponta.z });
      return;
    }
    if (dt < 0) {
      const origem = saidas.get(f.n) || acima(f.de, 1.45);
      const u = limite((t - soltar) / (f.at - soltar));
      const fim = acima(f.para, 0.35),
        arco = 0.9 + 0.08 * dist(f.de, f.para);
      const caminho = (k) => {
        const q = misturar(origem, fim, k);
        q.y += arco * 4 * k * (1 - k);
        return q;
      };
      const cauda = limite(u - 2.2 / Math.max(6, dist(f.de, f.para)));
      if (!(f.vDe || f.vPara)) return;
      aura(caminho(u), 0.75, 0x7dff2a, 0.7);
      fio(caminho(cauda), caminho(u), 0.09, 0x97f135, 0.94, 0.35);
      for (let i = 1; i < 5; i++) {
        const z = u - i * 0.045;
        if (z > 0) grao(caminho(z), 0.08 * (1 - i / 5), 0xb7ed4b, 0.7 * (1 - i / 5));
      }
      return;
    }
    saidas.delete(f.n);
    if (!f.vPara) return;
    const u = limite(dt / (f.fim - f.at));
    const abre = saida(u * 3);
    cobrir(f.para, f.raio, 9, f.n + 2, 0x3f6e17, 0.42 * (1 - u), 1.6, false, abre);
    cobrir(f.para, f.raio, 5, f.n + 3, 0x8fe03a, 0.16 * (1 - u), 1.2, true, abre);
    for (let i = 0; i < 12; i++) {
      const a = noise(i, f.n + 1) * 6.283 + u * 0.4;
      const d = f.raio * 0.75 * Math.sqrt(noise(i, f.n + 2)) * abre;
      nuvem(lado(f.para, a, d, 0.35 + 0.5 * u * noise(i, 6)), 1.5, 0.75, i % 2 ? 0x5c8f22 : 0xa9e04a, 0.5 * (1 - u) * (1 - u), a, i * 0.7);
    }
    gotas(f.para, 14, f.raio * 0.7, limite(u * 2), f.n + 7, 0xd2fa61, 1.1, 0.09);
  }
  // Pulso de toxina sincronizado com o tique de dano real.
  function pulso(u, q, t) {
    const dano = q.next - 1,
      w = (t - dano) / 0.45;
    if (w >= 0 && w < 1)
      for (let i = 0; i < 6; i++) {
        const a = i * 1.047 + noise(u.id, q.left);
        nuvem(lado(u, a, 0.3 + 0.5 * saida(w), 0.9 + 0.5 * w), 0.6, 0.45, i % 2 ? 0x5c8f22 : 0xa9e04a, 0.55 * (1 - w), a, i);
      }
    const v = (t * 0.9 + noise(u.id, 3)) % 1;
    grao(lado(u, v * 6, 0.35, 1.9 - v * 1.4), 0.07, 0xabed46, 0.8 * (1 - v));
  }

  // TEMPESTADE — Raio: arcos correm pela lâmina na carga; o golpe desce
  // do céu com núcleo branco por um instante, galhos azul-violeta dentro
  // do raio e reflexo azul no chão, que se apaga junto com as faíscas.
  function descarga(p, q, r, cor, seed, amp, k = 0.94, branco = 0.5) {
    if (r <= 0) return;
    function ramo(a, b, n, j, w, variacao) {
      if (!n) {
        fio(a, b, w, cor, k, branco);
        return;
      }
      const m = {
        x: (a.x + b.x) * 0.5 + (noise(j, seed) - 0.5) * variacao,
        y: (a.y + b.y) * 0.5 + (noise(j + 2, seed) - 0.5) * variacao * 0.46,
        z: (a.z + b.z) * 0.5 + (noise(j + 4, seed) - 0.5) * variacao,
      };
      ramo(a, m, n - 1, j * 2, w, variacao * 0.57);
      ramo(m, b, n - 1, j * 2 + 1, w * 0.86, variacao * 0.57);
      if (n === 2 && noise(j, seed) > 0.48) {
        const outro = {
          x: m.x + (noise(j, 2) - 0.5) * amp * 1.6,
          y: (b.y + m.y) * 0.5,
          z: m.z + (noise(j, 4) - 0.5) * amp * 1.6,
        };
        ramo(m, outro, 1, j + 48, w * 0.48, variacao * 0.73);
      }
    }
    ramo(p, q, r > 0.2 ? 5 : 3, 1, r, amp);
  }
  function tormenta(f, t) {
    const p = f.para,
      dt = t - f.at,
      seed = f.n + Math.floor(t * 21);
    const a = Math.atan2(p.x - f.de.x, p.z - f.de.z);
    if (dt < 0) {
      if (f.vDe) {
        const k = limite(1 + dt / 0.75);
        const sword = arma(f.owner);
        const mao = sword?.base ?? lado(f.de, a + 0.24, 0.6, 1.3);
        const ponta = sword?.tip ?? lado(f.de, a + 0.24, 0.9, 2.2);
        aura(ponta, 0.35 + 0.6 * k, 0x3f6bff, 0.45 * k);
        // Arcos que rastejam pela lâmina, mais densos perto do clímax.
        for (let i = 0; i < 2 + Math.round(3 * k); i++) {
          const x = noise(i, seed),
            y = limite(x + 0.25 + 0.2 * noise(i, seed + 1));
          descarga(misturar(mao, ponta, x), misturar(mao, ponta, y), 0.035 + 0.03 * k, i % 2 ? 0xd3fbff : 0x8f8bff, seed + i, 0.25);
        }
        if (k > 0.55)
          descarga(ponta, lado(f.de, a, 0.5, 4 + 6 * k), 0.05, 0x729bfa, seed, 0.9, (k - 0.55) * 2);
      }
      if (!f.vPara) return;
      // Céu se carregando: brilho fraco e descendentes finos.
      const k = limite(1 + dt / 0.75);
      aura(acima(p, 14), 2.5 + 2.5 * k, 0x3a3fae, 0.22 * k);
      if (dt > -0.17) {
        const y = limite(-dt / 0.17);
        descarga(acima(p, 16), acima(p, 0.4 + 12 * y), 0.06, 0x9fb6ff, seed, 1.6);
      }
      return;
    }
    if (!f.vPara) return;
    const u = limite(dt / (f.fim - f.at));
    const b = acima(p, 0.3),
      nucleo = dt < 0.07;
    // Canal principal: núcleo branco grosso por ~0,06 s, depois fino e azul.
    descarga(acima(p, 22), b, nucleo ? 0.22 : 0.1 * (1 - u), nucleo ? 0xf2f6ff : 0x6f8cff, seed, 2.2, nucleo ? 1 : 0.9 * (1 - u), nucleo ? 0.9 : 0.3);
    // Galhos que se soltam do próprio canal no meio da descida.
    if (dt < 0.3) {
      for (const j of [-1, 1])
        descarga(acima(p, 5 + 2 * noise(j, f.n)), lado(p, a + j * 1.1, f.raio * 0.6, 0.3), 0.07 * (1 - u), j > 0 ? 0xa08aff : 0x8fd8ff, seed + j, 1.2, 0.9, 0.3);
    }
    // Galhos rasteiros dentro do raio real.
    for (let i = 0; i < 7; i++) {
      const extremo = lado(p, noise(i, f.n) * 6.28, f.raio * (0.5 + noise(i, f.n + 4) * 0.45), 0.25);
      descarga(b, extremo, 0.1 * (1 - u), i % 2 ? 0xadfaff : 0x8971ff, seed + i, 1.1, 1 - u * 0.6);
    }
    aura(acima(p, 0.6), 2.4 * (1 - u) + 0.6, 0x4a6bff, 0.55 * (1 - u));
    cobrir(p, f.raio * 0.8, 5, f.n + 6, 0x1f3cff, 0.24 * (1 - u) * (1 - u), 1.8, true);
    cobrir(p, f.raio * 0.5, 4, f.n + 8, 0x1a1c26, 0.3 * (1 - u), 1.1);
    faiscas(p, 18, f.raio, u, f.n, 0xb9f7ff, 2.2);
  }

  // DEFESA — bloqueio normal: poucas faíscas quentes no escudo, sem brilho.
  // Bloqueio perfeito: estrela fria curta, lascas mais longas e clarão breve.
  function defesa(u, t) {
    const perfeito = t - u.parried,
      comum = t - u.hurt;
    const b = corpo(u.id);
    const a = u.angle || 0;
    const escudo = b?.escudo || lado(u, a + 0.5, 0.45, 1.25);
    if (perfeito >= 0 && perfeito < 0.35) {
      const w = perfeito / 0.35;
      aura(escudo, 0.5 + 1.3 * saida(w), 0xbff6ff, 0.9 * (1 - w) * (1 - w));
      if (perfeito < 0.08) aura(escudo, 0.35, 0xffffff, 1);
      for (let i = 0; i < 9; i++) {
        const ang = a + (i / 9) * 6.283 + noise(i, u.id) * 0.4,
          sobe = (noise(i, 3) - 0.35) * 1.1;
        const r0 = 0.15 + 1.1 * saida(w),
          r1 = r0 + 0.45 * (1 - w);
        const ponta = (r) => ({ x: escudo.x + Math.sin(ang) * r, y: escudo.y + sobe * r, z: escudo.z + Math.cos(ang) * r });
        fio(ponta(r0), ponta(r1), 0.05 * (1 - w) + 0.01, i % 2 ? 0xe9fdff : 0x7fe8ff);
      }
      return;
    }
    if (u.block && comum >= 0 && comum < 0.24) {
      const w = comum / 0.24;
      for (let i = 0; i < 6; i++) {
        const ang = a + (noise(i, u.id + Math.floor(u.hurt * 4)) - 0.5) * 2.2;
        const v = saida(w) * (0.5 + 0.6 * noise(i, 7));
        const q = (k) => ({ x: escudo.x + Math.sin(ang) * k, y: escudo.y + 0.5 * k - 1.6 * k * k, z: escudo.z + Math.cos(ang) * k });
        fio(q(v * 0.7), q(v), 0.025 * (1 - w) + 0.008, i % 2 ? 0xffd27a : 0xff9a3a);
      }
      aura(escudo, 0.32, 0xffb45a, 0.5 * (1 - w));
    }
  }

  // VARKOR — o sopro aquece o chão dentro da área real (brasas que
  // ganham força até o instante do jato) e deixa marca queimada; a mordida
  // acende um brilho curto sob a presa e solta fagulhas no fechamento.
  function varkor(g, s, t) {
    const fogo = g.cast || g.blast;
    if (fogo) {
      const falta = fogo.at - t;
      if (falta > 0) {
        const k = curva(1 - falta / 2);
        cobrir(fogo, fogo.r, 9, 71, 0xff4a12, 0.1 + 0.3 * k * k, 1.6, true, 0.6 + 0.4 * k);
        cobrir(fogo, fogo.r * 0.7, 5, 72, 0xffb23a, 0.2 * k * k, 1.1, true, 0.6 + 0.4 * k);
        for (let i = 0; i < 6 + Math.round(12 * k); i++) {
          const a = noise(i, 73) * 6.283,
            d = fogo.r * 0.9 * Math.sqrt(noise(i, 74));
          const v = (t * (0.7 + noise(i, 75)) + noise(i, 76)) % 1;
          grao(lado(fogo, a, d, 0.1 + v * 1.6), 0.07, i % 3 ? 0xffa13a : 0xffe08a, k * (1 - v));
        }
      } else if (falta > -2.2) {
        const w = -falta / 2.2;
        cobrir(fogo, fogo.r, 8, 77, 0x1c0f09, 0.45 * (1 - w), 1.7);
        cobrir(fogo, fogo.r * 0.6, 4, 78, 0xff5a1a, 0.3 * (1 - w) * (1 - w), 1.1, true);
        for (let i = 0; i < 6; i++) {
          const a = noise(i, 79) * 6.283;
          nuvem(lado(fogo, a, fogo.r * 0.5 * noise(i, 80), 0.6 + w * 2.5), 1.8, 1.3, 0x3a2e2a, 0.35 * (1 - w), a, i);
        }
      }
    }
    const mordida = t - g.bite;
    if (mordida >= 0 && mordida < 0.8) {
      const presa = s.units.find((u) => u.id === g.prey);
      if (presa) {
        if (mordida < 0.5) {
          const k = mordida / 0.5;
          mancha(acima(presa, 0.07), 0.9 + 0.7 * k, 0.9 + 0.7 * k, 0xff3a12, 0.3 + 0.5 * k, 0, 81, true);
          aura(acima(presa, 1.1), 0.4 + 0.5 * k, 0xff6a2a, 0.35 * k);
        } else {
          const w = (mordida - 0.5) / 0.3;
          aura(acima(presa, 1.2), 1.1 * (1 - w) + 0.3, 0xffa040, 0.7 * (1 - w));
          gotas(presa, 10, 1.4, w, 82 + Math.floor(g.bite), 0xffc060, 1.4, 0.09);
        }
      }
    }
  }

  function desenhar(s, t = s.time) {
    clock.value = t;
    for (const l of lotes) l.count = 0;
    const meu = (team) => s.player != null && team === s.player;
    const fx = [];
    const vivos = new Set();
    for (const m of s.magic || []) {
      if (!m.elemental) continue;
      const h = s.units.find((u) => u.id === m.id && u.hp > 0);
      const alvo = m.key === "duplo" || m.key === "salto" ? m.landing : m.end;
      const f = {
        key: m.key,
        owner: m.id,
        at: m.at,
        soltar: m.release,
        para: alvo,
        de: m.start,
        inicio: m.born,
        fim:
          m.at +
          ({ manto: m.duration || 4, veneno: 1, salto: 0.9, duplo: 0.7, sepulcro: 0.85, raio: 0.6 }[m.key] ?? 0.6),
        n: m.id + Math.round(m.born * 4),
        raio: m.r,
        valor: m.damage,
        agora: s.time,
        // Neblina: o inimigo só aparece onde a visão alcança.
        vDe: meu(m.team) || mostrar(m.start, m),
        vPara: meu(m.team) || mostrar(alvo, m),
      };
      if (m.key === "manto") {
        vivos.add(m.id);
        const ativo = !!h && (!m.done || (h.sandHP > 0 && h.sandWard > t));
        if (f.vDe || (h && (meu(m.team) || mostrar(h, m))))
          manto(f, t, h, ativo);
        continue;
      }
      fx.push(f);
      if (m.key === "sepulcro" && m.done && t < m.at + (m.duration || 0.75) + 0.2)
        for (const u of s.units)
          if (u.hp > 0 && u.stun > t && u.stun <= m.at + (m.duration || 0.75) + 0.01 && dist(u, m.end) <= m.r + 0.6 && (meu(u.team) || mostrar(u, m)))
            preso(u, t, u.stun);
    }
    // Manto que acabou de se romper ainda desaba por 0,6 s.
    for (const [id, last] of mantos)
      if (!vivos.has(id)) {
        if (t - last.t > 0.6 || t < last.t) mantos.delete(id);
        else manto({ owner: id, n: id }, t, null, false);
      }
    if (s.splash && s.splash.at + 0.7 > t)
      fx.push({
        key: "dissolver",
        para: s.splash,
        de: s.splash,
        at: s.splash.at,
        inicio: s.splash.at,
        fim: s.splash.at + 0.7,
        n: -15,
        vDe: mostrar(s.splash, {}),
        vPara: mostrar(s.splash, {}),
      });

    for (const f of fx) {
      if (t < f.inicio || t >= f.fim || !(f.vDe || f.vPara)) continue;
      if (f.key === "sepulcro") sepulcro(f, t);
      else if (f.key === "raio") tormenta(f, t);
      else if (f.key === "veneno") veneno(f, t);
      else if (f.key === "salto") salto(f, t);
      else if (f.key === "duplo") duplo(f, t);
      else if (f.key === "dissolver") {
        if (f.vPara) dissolver(f, t);
      }
    }
    for (const u of s.units || [])
      if (
        u.kind === "hero" &&
        u.hp > 0 &&
        (t - u.parried < 0.35 || (u.block && t - u.hurt < 0.24)) &&
        (meu(u.team) || mostrar(u, u))
      )
        defesa(u, t);
    const dragao = s.events?.[6]?.guard;
    if (dragao?.kind === "dragon" && dragao.hp > 0 && mostrar(s.events[6], dragao))
      varkor(dragao, s, t);
    for (const q of s.poison || []) {
      const u = s.units.find((x) => x.id === q.id && x.hp > 0);
      if (!u || !(meu(u.team) || mostrar(u, q))) continue;
      pulso(u, q, t);
    }
    for (const l of lotes) {
      l.visible = l.count > 0;
      if (l.count) l.instanceMatrix.needsUpdate = true;
    }
  }
  function dispose() {
    tex.dispose();
    for (const l of lotes) {
      scene.remove(l);
      l.dispose();
      l.geometry.dispose();
      l.material.dispose();
    }
  }
  return { desenhar, dispose };
}
