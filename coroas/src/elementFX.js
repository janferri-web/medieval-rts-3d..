import { dist } from "./world.js";
import { VARKOR } from "./config/melhorias.js";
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
     }else if(mode<3.2){
       vec3 f=texture2D(mist,vec2(p.x*.32+detail.z-clock*.43,p.y*.5)).rgb;
       float flow=abs(p.y+(f.g-.5)*.4);
       alpha*=endFade*(1.-smoothstep(.08,.61,flow))*smoothstep(.18,.48,f.r+.18);
       c+=.52*vec3(.6,.95,1.)*smoothstep(.44,.7,f.g);
     }else{
       // Massa sólida (areia, corpo de água): cilindro sombreado com
       // contorno escuro, para ler a forma a distância de jogo.
       float n=sqrt(max(0.,1.-d*d));
       vec3 f=texture2D(mist,vec2(p.x*.7+detail.z*.37,p.y*.45+detail.z*.11)).rgb;
       alpha*=(1.-smoothstep(.72,1.,abs(p.x)))*(1.-smoothstep(.84,1.,d));
       c*=.46+.62*n+.42*(f.r-.5)+.2*(f.g-.5);
       c=mix(c,c*.3,fract(detail.z)*smoothstep(.66,.94,d));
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
  // Tubo sólido de raio `r` metros; `contorno` (0 a 0,99) escurece a borda.
  const massa = (p, q, r, tom, k = 1, contorno = 0.6) =>
    pincel(1, p, q, r, r, tom, k, 3.25, 0, Math.min(0.99, contorno));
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

  // ÁGUA — Dragão d'água (inspirado nos jutsus de água): os selos juntam
  // gotas nas mãos, uma poça se abre à frente de Aurel e dela sai um dragão
  // de água em corpo serpentino que persegue o alvo na mesma rota da
  // simulação, morde e estoura numa coroa de espuma do tamanho do respingo.
  const AZUL = [0x138fcb, 0x239ace, 0x2f7fb4, 0x51dcff];
  function cabecaDragao(m, t) {
    const trail = m.trail || [];
    if (!trail.length) return null;
    if (t <= trail[0].t) return { ...pos(trail[0]) };
    for (let i = 1; i < trail.length; i++)
      if (t <= trail[i].t) {
        const a = trail[i - 1],
          b = trail[i];
        return ponto(a, b, limite((t - a.t) / Math.max(1e-3, b.t - a.t)));
      }
    // Entre dois passos da simulação, a cabeça segue até o alvo a 24 m/s.
    const last = trail.at(-1);
    if (m.done) return pos(last);
    const alvo = m.end,
      d = dist(last, alvo),
      ir = Math.min(d, 24 * (t - last.t));
    return d > 1e-3 ? ponto(last, alvo, ir / d) : pos(last);
  }
  function dragaoAgua(f, t) {
    const m = f.m,
      seed = f.n;
    const boca = { x: f.de.x + m.dx * 1.2, z: f.de.z + m.dz * 1.2 };
    // Carga: selos, gotas orbitando as mãos e a poça que se abre.
    if (t < f.soltar) {
      if (!f.vDe) return;
      const k = curva((t - f.inicio) / (f.soltar - f.inicio));
      const c = corpo(f.owner);
      for (const mao of [c?.maoE, c?.maoD])
        if (mao)
          for (let i = 0; i < 7; i++) {
            const a = t * 11 + i * 0.9,
              r = 0.18 + 0.3 * (1 - k);
            grao(
              { x: mao.x + Math.sin(a) * r, y: mao.y + Math.cos(a * 1.7) * 0.14, z: mao.z + Math.cos(a) * r },
              0.06 + 0.03 * k,
              i % 2 ? 0x9ef6ff : 0x51dcff,
              0.4 + 0.6 * k,
            );
          }
      mancha(acima(boca, 0.06), 0.4 + 1.5 * k, 0.4 + 1.2 * k, 0x0f4f74, 0.5 * k, seed, seed);
      mancha(acima(boca, 0.07), 0.3 + 1.1 * k, 0.3 + 0.9 * k, 0x2b9fd6, 0.25 * k, seed + 1, seed + 0.5, true);
      if (k > 0.55) {
        const e = (k - 0.55) / 0.45;
        espiral(boca, 1.2, 0.3 + 1.6 * e, 0.7, 3, t, seed, e, 0.2);
        gotas(boca, 10, 0.9, (t * 2.3) % 1, seed + 2, 0xc8fdff, 1.2 * e, 0.08);
      }
      return;
    }
    const head = cabecaDragao(m, t);
    if (!head) return;
    const fim = m.done ? t - m.at : -1;
    // Voo: corpo serpentino que sai da poça e segue a rota da cabeça.
    if (fim < 0.18 && (f.vDe || f.vPara || mostrar(head, m) || f.meu)) {
      const rota = [boca, ...(m.trail || []).map(pos)].filter(
        (p, i, a) => !i || dist(p, a[i - 1]) > 0.05,
      );
      // Polilinha da poça até a cabeça (só os pontos já percorridos).
      const pts = [];
      for (const p of rota) if (!pts.length || dist(p, head) > 0.05) pts.push(p);
      pts.push(head);
      let total = 0;
      const seg = [];
      for (let i = pts.length - 1; i > 0; i--) {
        const l = dist(pts[i], pts[i - 1]);
        seg.push([pts[i], pts[i - 1], l]);
        total += l;
      }
      const L = Math.min(11, total + 1.2),
        N = 28,
        some = fim > 0 ? 1 - fim / 0.18 : 1;
      const back = (sDist) => {
        let r = sDist;
        for (const [a, b, l] of seg) {
          if (r <= l) return ponto(a, b, l > 0 ? r / l : 0);
          r -= l;
        }
        return pos(boca);
      };
      const dirAt = (sDist) => {
        const a = back(Math.max(0, sDist - 0.4)),
          b = back(sDist + 0.4);
        const l = dist(a, b) || 1;
        return { x: (a.x - b.x) / l, z: (a.z - b.z) / l };
      };
      const corpoPts = [];
      for (let i = 0; i <= N; i++) {
        const sd = (i / N) * L;
        const p = back(sd),
          d = dirAt(sd);
        const fora = Math.min(total + 1.2 - sd, sd + 0.6); // perto da poça desce
        const onda = Math.sin(sd * 1.25 - t * 14 + seed);
        const lat = onda * 0.55 * Math.min(1, sd / 2);
        const y =
          Math.max(0.05, Math.min(1, fora / 2.6)) *
          (2.3 + 0.6 * Math.sin(sd * 0.9 - t * 9 + seed * 0.3));
        corpoPts.push(acima({ x: p.x - d.z * lat, z: p.z + d.x * lat }, y));
      }
      for (let i = 0; i < N; i++) {
        const a = corpoPts[i],
          b = corpoPts[i + 1],
          k = i / N;
        const r = (0.82 - 0.62 * k) * some;
        // Núcleo translúcido dá volume; o fio de corrente corre por cima.
        massa(a, b, r * 0.95, i % 2 ? 0x1f86c4 : 0x2a96d2, 0.7 * some, 0.5);
        massa(a, b, r * 0.32, 0x9ff3ff, 0.35 * some, 0);
        fio(a, b, r * 0.7, AZUL[i % 4], 0.85 * some);
        if (i % 2 === 0) {
          const top = { ...a, y: a.y + r * 0.45 },
            top2 = { ...b, y: b.y + r * 0.45 };
          fio(top, top2, r * 0.35, 0x86fff5, 0.9 * some);
        }
        // Escamas de espuma e gotas que se soltam do corpo.
        if (i % 3 === 1)
          grao({ ...a, y: a.y - 0.25 - ((t * 3 + i * 0.37) % 1) * 1.1 }, 0.07, 0xc8fdff, 0.7 * some);
        // Barbatana dorsal: crista fina a cada poucos segmentos.
        if (i % 4 === 2 && i < N - 3)
          fio(a, { ...a, y: a.y + 0.85 * (1 - k) + 0.2 }, 0.1 * some, 0xd8fdff, 0.85 * some);
        mancha(acima(a, 0.05), 0.55 * (1 - k * 0.6), 0.4, 0x0f4f74, 0.18 * some * (1 - k), i, seed + i);
      }
      // Fitas de água em espiral em volta do corpo.
      for (let j = 0; j < 2; j++) {
        let antes = null;
        for (let i = 0; i <= 14; i++) {
          const q = corpoPts[Math.min(N, Math.round((i / 14) * N * 0.7))];
          const a = i * 1.3 + t * 12 + j * Math.PI;
          const r = 0.55 * (1 - i / 18);
          const p = { x: q.x + Math.sin(a) * r, y: q.y + Math.cos(a) * r * 0.8, z: q.z + Math.cos(a) * r };
          if (antes) fio(antes, p, 0.06 * some, j ? 0x86fff5 : 0x51dcff, 0.8 * some);
          antes = p;
        }
      }
      // Cabeça: crânio, focinho, mandíbulas abertas, chifres, juba de
      // espuma, bigodes longos e olhos claros.
      const H = corpoPts[0],
        d = dirAt(0),
        px = -d.z,
        pz = d.x;
      const G = 1.35; // a cabeça é maior que o pescoço
      const frente = (k, y, l = 0) => ({ x: H.x + (d.x * k + px * l) * G, y: H.y + y * G, z: H.z + (d.z * k + pz * l) * G });
      const abre = 0.35 + 0.25 * Math.sin(t * 9);
      // Crânio e focinho (maxila), com dorso claro.
      massa(frente(-0.7, 0.1), frente(0.35, 0.28), 0.936 * some, 0x1f86c4, 0.85 * some, 0.55);
      massa(frente(0.2, 0.25), frente(1.75, 0.18 + abre * 0.35), 0.546 * some, 0x2a96d2, 0.9 * some, 0.55);
      massa(frente(-0.4, 0.62), frente(1.5, 0.42 + abre * 0.35), 0.182 * some, 0xbff8ff, 0.6 * some, 0);
      // Mandíbula inferior.
      massa(frente(-0.1, -0.22), frente(1.45, -0.42 - abre * 0.75), 0.39 * some, 0x166fa8, 0.9 * some, 0.6);
      // Dentes de espuma nas duas arcadas.
      for (let i = 0; i < 4; i++) {
        const k = 0.6 + i * 0.3;
        fio(frente(k, 0.0 + abre * 0.2 * (k / 1.75)), frente(k + 0.05, -0.2 + abre * 0.1), 0.05 * some, 0xf2ffff, some);
        fio(frente(k - 0.1, -0.35 - abre * 0.6 * (k / 1.45)), frente(k - 0.05, -0.15 - abre * 0.45 * (k / 1.45)), 0.045 * some, 0xf2ffff, some);
      }
      fio(frente(-0.3, 0.05), frente(1.75, 0.18 + abre * 0.35), 0.3 * some, 0x239ace, 0.8 * some);
      for (const lado2 of [-1, 1]) {
        // Chifres longos para trás e juba de espuma.
        massa(frente(-0.35, 0.65, 0.32 * lado2), frente(-1.1, 1.25, 0.5 * lado2), 0.169 * some, 0x9ff3ff, 0.95 * some, 0.4);
        massa(frente(-1.1, 1.25, 0.5 * lado2), frente(-1.9, 1.55, 0.58 * lado2), 0.104 * some, 0xd8fdff, 0.9 * some, 0.3);
        for (let i = 0; i < 3; i++)
          fio(frente(-0.6 - i * 0.35, 0.45, 0.45 * lado2), frente(-1.3 - i * 0.4, 0.9 + 0.3 * Math.sin(t * 8 + i), 0.95 * lado2), 0.09 * some, 0xd8fdff, 0.8 * some);
        // Bigodes que ondulam ao longo do voo.
        let antes = frente(1.45, 0.15, 0.3 * lado2);
        for (let i = 1; i <= 4; i++) {
          const q = frente(1.45 - i * 0.55, -0.3 - i * 0.12 + Math.sin(t * 7 + i) * 0.18, (0.3 + i * 0.32) * lado2);
          fio(antes, q, 0.05 * some * (1 - i * 0.15), 0xd8fdff, 0.85 * some);
          antes = q;
        }
        // Olho: brilho claro com pupila escura.
        aura(frente(0.45, 0.55, 0.36 * lado2), 0.55, 0xe8ffff, 0.95 * some);
        grao(frente(0.48, 0.56, 0.38 * lado2), 0.1, 0x0b3550, 0.9 * some);
      }
      gotas(frente(1.6, 0), 8, 1.1, (t * 3.1) % 1, seed + 9, 0xd8fdff, 1, 0.1);
      nuvem(frente(-0.6, 0.3), 1.8, 1.1, 0xb7faff, 0.28 * some, 0, seed);
    }
    if (fim < 0 || !f.vPara) return;
    // Impacto: a cabeça estoura numa coroa de espuma no raio do respingo.
    const u = limite(fim / (f.fim - m.at)),
      R0 = f.raio || 3,
      alvo = m.end;
    cobrir(alvo, R0, 8, seed + 11, 0x0f4f74, 0.42 * (1 - u), 1.6, false, saida(u * 3));
    cobrir(alvo, R0, 6, seed + 12, 0xd4fbff, 0.36 * (1 - u) * (1 - u), 1.05, false, saida(u * 3));
    if (u < 0.7) {
      const c = limite(u / 0.7),
        R = R0 * (0.45 + 0.55 * Math.sqrt(c)),
        queda = Math.pow(1 - c, 1.4);
      for (let i = 0; i < 20; i++) {
        const a = (i / 20) * Math.PI * 2 + 0.3 * noise(i, seed + 3);
        const H = (1.3 + 1.6 * noise(i, seed + 9)) * queda;
        const pe = lado(alvo, a, R, 0.08),
          meio = lado(alvo, a + 0.03, R * 1.05, H * 0.7),
          topo = lado(alvo, a + 0.05, R * 1.14, H);
        fio(pe, meio, 0.34 * queda + 0.05, 0x1a7fb8, 0.9, 0.2);
        fio(meio, topo, 0.24 * queda + 0.04, 0x51dcff, 0.9, 0.5);
        fio(topo, lado(alvo, a + 0.06, R * 1.22, H * 0.9), 0.13 * queda + 0.03, 0xd8fdff);
      }
    }
    // Jato que segue a direção do empurrão.
    const ex = m.push || { x: m.dx, z: m.dz };
    for (let i = 0; i < 9; i++) {
      const k = limite(u * 1.8 - i * 0.04);
      const a0 = acima({ x: alvo.x + ex.x * k * 2.6, z: alvo.z + ex.z * k * 2.6 }, 0.5 + 1.4 * k * (1 - k));
      const a1 = acima({ x: alvo.x + ex.x * (k * 2.6 + 0.6), z: alvo.z + ex.z * (k * 2.6 + 0.6) }, 0.4 + 1.2 * k * (1 - k));
      fio(lado(a0, i * 0.7, 0.25 * noise(i, seed), a0.lift), lado(a1, i * 0.7, 0.25 * noise(i, seed), a1.lift), 0.16 * (1 - u), i % 2 ? 0x86fff5 : 0x239ace, 1 - u);
    }
    gotas(alvo, 28, R0 * 1.1, limite(u * 1.3), seed + 5, 0xc8fdff, 2.8, 0.12);
    for (let k = 0; k < 6; k++) {
      const a = noise(k, seed) * 6.28;
      nuvem(lado(alvo, a, R0 * (0.3 + noise(k, seed + 6) * 0.5) * Math.sqrt(u), 0.4 + u * 1.2), 1.5, 0.95, k % 2 ? 0x5ad4ff : 0xd8fdff, 0.42 * (1 - u), a, k * 0.29);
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
    // Esmagamento: no fim da prisão a areia aperta de novo e estoura.
    const esm = dt - (f.m?.duration || 1.2);
    if (f.m?.sealMode && esm > -0.25 && esm < 0.6) {
      const w2 = limite((esm + 0.25) / 0.85),
        aperto = curva(w2 * 2.2);
      for (let i = 0; i < 16; i++) {
        const a = noise(i, f.n + 50) * 6.283;
        const r = f.raio * (0.95 - 0.75 * aperto) + 0.3;
        nuvem(
          lado(p, a, r, 0.5 + 1.8 * (1 - aperto) + 0.6 * noise(i, 3)),
          1.9,
          1.3,
          [0x975122, 0xca823e, 0xffd282][i % 3],
          0.75 * (1 - curva((w2 - 0.55) / 0.45)),
          a,
          i * 0.3,
        );
      }
      if (w2 > 0.45) {
        const q = (w2 - 0.45) / 0.55;
        gotas(p, 24, f.raio * 0.9, q, f.n + 60, 0xf1cc82, 2.4, 0.12);
        cobrir(p, f.raio * 0.8, 8, f.n + 61, 0x6e4320, 0.4 * (1 - q), 1.7);
        for (let i = 0; i < 8; i++) {
          const a = noise(i, f.n + 62) * 6.283;
          nuvem(lado(p, a, f.raio * 0.6 * saida(q), 0.5 + q * 1.8), 2.2, 1.4, 0xe0b27a, 0.5 * (1 - q), a, i);
        }
      }
    }
  }
  // Quem ficou preso afunda os pés num monte de areia até o fim do atordoamento.
  function preso(u, t, fimStun, dura = 1.2) {
    const k = limite((fimStun - t) / 0.2) * curva((t - (fimStun - dura)) / 0.12);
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

  // AREIA — Mão do deserto (inspirada no caixão de areia): a areia corre de
  // Nadir até o alvo e ferve sob ele durante a carga; no impacto uma mão
  // gigante emerge, fecha os dedos sobre o alvo, arrasta-o pelo chão até
  // Nadir deixando um sulco e desaba em grãos. Errou: fecha no vazio.
  function mao(f, t) {
    const m = f.m,
      seed = f.n,
      alvo = m.end,
      dt = t - m.at;
    const de = f.de;
    const ang = Math.atan2(alvo.x - de.x, alvo.z - de.z); // de Nadir ao alvo
    if (dt < 0) {
      const u = limite((t - f.inicio) / (m.at - f.inicio));
      // Fios de areia rastejando de Nadir até o alvo.
      if (f.vDe || f.vPara) {
        const frente = saida(u / 0.5),
          longe = dist(de, alvo);
        for (let j = 0; j < 3; j++)
          for (let i = 0; i < 9; i++) {
            const k = (i / 9) * frente;
            if (k < 0.05) continue;
            const base = ponto(de, alvo, k);
            const sway = Math.sin(k * longe * 0.6 + j * 2 + t * 7) * (0.35 + 0.2 * j);
            const q = lado(base, ang + Math.PI / 2, sway, 0.1);
            grao(q, 0.13, j % 2 ? 0xe0a85c : 0x7a4220, 1 - u * 0.5);
            mancha(q, 0.5, 0.3, 0x8c5a2c, 0.4 * (1 - u * 0.4), ang, i + j * 5);
          }
      }
      if (!f.vPara) return;
      // A areia ferve sob o alvo: aviso legível para esquivar.
      const k = curva((u - 0.25) / 0.75);
      cobrir(alvo, f.raio * 1.05, 9, seed + 4, 0x8a5a2b, 0.4 * k, 1.5, false, 0.4 + 0.6 * k);
      cobrir(alvo, f.raio * 0.6, 5, seed + 5, 0xd9a45a, 0.22 * k, 1.1, false, k);
      for (let i = 0; i < 16; i++) {
        const a = noise(i, seed + 2) * 6.283 + t * 1.5,
          d = f.raio * Math.sqrt(noise(i, seed + 6));
        const v = (t * (1.1 + noise(i, 5)) + noise(i, 7)) % 1;
        grao(lado(alvo, a, d * (1 - 0.4 * v), 0.1 + v * 1.4 * k), 0.08, i % 3 ? 0xf1cc82 : 0x8a4b29, k * (1 - v));
      }
      // Rachaduras escuras se abrindo do centro.
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * 6.283 + noise(i, seed) * 0.6;
        fio(lado(alvo, a, 0.2, 0.06), lado(alvo, a + 0.2 * noise(i, 3), f.raio * k, 0.06), 0.05, 0x3a2212, 0.7 * k, 0);
      }
      return;
    }
    if (!f.vPara && !f.vDe) return;
    const total = f.fim - m.at;
    // Emergência (0 a 0,25 s), arrasto (0,1 a 0,6 s) e desmoronamento (até o fim).
    const e = curva((dt + 0.12) / 0.3),
      c = curva((dt - ((m.grabbed ?? m.at) - m.at) + 0.18) / 0.22),
      agarra = (m.grabbed ?? m.at) - m.at,
      soltaDe = m.missed ? 0.4 : agarra + 0.82,
      solta = curva((dt - soltaDe) / (total - soltaDe));
    let centro = alvo;
    if (m.pullTo && !m.missed) {
      // As unidades aparecem com um tique de atraso: a mão arrasta junto.
      const k = limite((dt - agarra - 0.25) / 0.5);
      centro = ponto(alvo, m.pullTo, k * (2 - k));
      // Sulco deixado pelo punho arrastado.
      for (let i = 0; i < 8; i++) {
        const q = ponto(alvo, centro, i / 7);
        mancha(acima(q, 0.06), 0.9, 0.55, 0x5e3a1c, 0.45 * (1 - solta), ang, seed + i);
      }
    }
    // Mão gigante: antebraço sai do chão atrás do alvo, a palma se ergue
    // e quatro dedos de três falanges (mais o polegar) fecham sobre ele.
    const F = { x: -Math.sin(ang), z: -Math.cos(ang) }, // do alvo para Nadir
      S = { x: Math.cos(ang), z: -Math.sin(ang) };
    const vivo = e * (1 - solta);
    const ergue = (y, i) =>
      y * e - (1 - e) * 1.4 - solta * (0.6 + 0.9 * noise(i, seed + 50)) * y * 0.6;
    const P = (fk, sk, y, i = 0) =>
      acima(
        { x: centro.x + F.x * fk + S.x * sk, z: centro.z + F.z * fk + S.z * sk },
        ergue(y, i),
      );
    const tons = [0x9a5f2a, 0xb57537, 0xcf9149, 0xe7b264];
    // Erupção do chão: anel de areia rachada em volta do antebraço.
    const raiz = P(-1.55, 0, 0);
    cobrir(raiz, 2.1, 8, seed + 60, 0x6b4321, 0.5 * vivo, 1.3);
    gotas(raiz, 16, 2.2, limite((dt + 0.12) / 0.55), seed + 61, 0xe7b264, 2.4, 0.13);
    // Antebraço e pulso.
    const pulso = [P(-1.25, 0, 1.25), P(-1.15, 0, 1.35)];
    massa(P(-1.7, 0, -0.4), pulso[0], 0.62, tons[1], vivo, 0.55);
    massa(P(-1.65, 0.12, 0.2), P(-1.3, 0.1, 1.2), 0.3, tons[3], 0.55 * vivo, 0.1);
    // Palma: quatro faixas do pulso até os nós dos dedos.
    const dedos = [-0.66, -0.22, 0.22, 0.66];
    const nos = dedos.map((sk) => [-0.95, sk * 1.05, 2.55]);
    for (let j = 0; j < 4; j++) {
      const n = nos[j];
      massa(P(-1.22, dedos[j] * 0.6, 1.25, j), P(n[0], n[1], n[2], j), 0.36, tons[1 + (j % 2)], vivo, 0.5);
    }
    massa(P(-1.15, 0, 1.6), P(-0.98, 0, 2.35), 0.55, tons[2], vivo, 0.25);
    // Dedos: o ângulo de cada falange cresce com o fechamento `c`.
    const tamanhos = [1.05, 0.9, 0.75];
    const pontas = [];
    for (let j = 0; j < 4; j++) {
      const comp = j === 0 || j === 3 ? 0.88 : 1;
      let [fk, sk, y] = nos[j];
      let th = 0.35 + 0.15 * (1 - c) + c * 0.55 + Math.sin(t * 6 + j) * 0.04 * (1 - c);
      const curvar = 0.2 + c * 0.82;
      let antes = P(fk, sk, y, j);
      for (let k = 0; k < 3; k++) {
        th += k ? curvar : 0;
        const l = tamanhos[k] * comp;
        fk += Math.sin(th) * l;
        y += Math.cos(th) * l;
        sk *= 0.96 - 0.06 * c;
        const q = P(fk, sk, y, j + k);
        const r = (0.27 - 0.045 * k) * comp;
        massa(antes, q, r, tons[1 + ((j + k) % 3)], vivo, 0.6);
        massa(antes, q, r * 0.38, tons[3], 0.5 * vivo, 0.05);
        if (k < 2) massa(q, { ...q, y: q.y + 0.02 }, r * 1.05, tons[2], vivo, 0.5);
        antes = q;
      }
      pontas.push(antes);
    }
    // Polegar do lado de fora, fechando contra os dedos.
    {
      const lado2 = 1;
      const b0 = P(-1.05, 0.82 * lado2, 1.6),
        b1 = P(-0.55 + 0.75 * c, (1.25 - 0.35 * c) * lado2, 2.3 - 0.6 * c),
        b2 = P(0.0 + 0.6 * c, (1.35 - 1.05 * c) * lado2, 3.0 - 1.65 * c);
      massa(b0, b1, 0.32, tons[1], vivo, 0.6);
      massa(b1, b2, 0.25, tons[2], vivo, 0.6);
      massa(b1, { ...b1, y: b1.y + 0.02 }, 0.33, tons[2], vivo, 0.5);
    }
    // Areia escorrendo das pontas e dos nós.
    for (let j = 0; j < pontas.length; j++)
      for (let i = 0; i < 2; i++) {
        const v = (t * 1.8 + j * 0.27 + i * 0.5) % 1;
        const q = pontas[j];
        grao({ ...q, y: q.y - v * Math.max(0.3, q.lift) }, 0.1, i ? 0xf1cc82 : 0xc88a48, 0.85 * vivo * (1 - v));
      }
    nuvem(P(-1.4, 0, 0.5), 2.6, 1.3, 0xd2a066, 0.35 * vivo, ang, seed * 0.2);
    // Poeira do arrasto e queda final.
    gotas(centro, 18, 2.4, limite(dt / 0.6), seed + 9, 0xf1cc82, 1.6, 0.11);
    if (solta > 0) {
      for (let i = 0; i < 10; i++) {
        const a = noise(i, seed + 31) * 6.283;
        nuvem(lado(centro, a, 1.6 * solta * noise(i, 4), 0.4 + (1 - solta) * 1.6), 2, 1.2, 0xe0b27a, 0.45 * (1 - solta), a, i * 0.4);
      }
      cobrir(centro, 2.2, 7, seed + 40, 0xa4733e, 0.35 * (1 - solta), 1.6);
    }
  }

  // RAIO — Investida relâmpago: arcos correm pela lâmina na carga; no
  // avanço um traço branco-azulado acompanha Elara, com descargas entre o
  // corpo e o chão; no fim, o caminho fica riscado por arcos e chamuscado.
  function investida(f, t) {
    const m = f.m,
      seed = f.n + Math.floor(t * 24);
    const a0 = m.start,
      a1 = m.landing || m.end;
    const ang = Math.atan2(m.dx, m.dz);
    const parte = m.born + (m.charge || 0.25);
    if (t < parte) {
      if (!f.vDe) return;
      const k = limite((t - f.inicio) / (parte - f.inicio));
      const sword = arma(f.owner);
      const base = sword?.base ?? lado(a0, ang + 2.6, 0.5, 0.9);
      const ponta = sword?.tip ?? lado(a0, ang + 2.9, 1.2, 0.6);
      aura(ponta, 0.3 + 0.7 * k, 0x5f8bff, 0.55 * k);
      aura(misturar(base, ponta, 0.5), 0.5 + 0.4 * k, 0x9fb6ff, 0.3 * k);
      for (let i = 0; i < 3 + Math.round(4 * k); i++) {
        const x = noise(i, seed),
          y = limite(x + 0.2 + 0.25 * noise(i, seed + 1));
        descarga(misturar(base, ponta, x), misturar(base, ponta, y), 0.03 + 0.035 * k, i % 2 ? 0xd3fbff : 0x8f8bff, seed + i, 0.3);
      }
      // Estalos no chão em volta dos pés.
      for (let i = 0; i < 3; i++) {
        const q = lado(a0, noise(i, seed) * 6.28, 0.4 + 0.8 * noise(i, seed + 2), 0.05);
        descarga(acima(a0, 0.3), q, 0.03 * k, 0xadfaff, seed + 7 + i, 0.4, k);
      }
      return;
    }
    const corrida = t < m.release;
    const u = corrida ? 0 : limite((t - m.release) / (f.fim - m.release));
    const k = corrida
      ? curva((t - parte) / Math.max(0.05, m.release - parte))
      : 1;
    const frente = ponto(a0, a1, k);
    if (!(f.vDe || f.vPara)) return;
    // Rastro: núcleo branco do início até Elara e fantasmas de luz.
    const brilho = corrida ? 1 : 1 - u;
    descarga(acima(a0, 1.0), acima(frente, 1.0), (corrida ? 0.24 : 0.11) * brilho, corrida ? 0xeaf3ff : 0x7f9bff, seed, 0.55, brilho, corrida ? 0.9 : 0.4);
    descarga(acima(a0, 0.5), acima(frente, 0.7), 0.1 * brilho, 0x8971ff, seed + 3, 0.9, brilho * 0.9, 0.3);
    descarga(acima(a0, 1.5), acima(frente, 1.3), 0.07 * brilho, 0xadfaff, seed + 5, 0.7, brilho * 0.8, 0.5);
    // Imagens residuais de Elara: colunas de luz que ficam no caminho.
    for (let i = 1; i <= 5; i++) {
      const q = ponto(a0, frente, Math.max(0, 1 - i * 0.14));
      const k2 = brilho * (1 - i * 0.16);
      aura(acima(q, 1.1), 1.2 - i * 0.12, 0x6a8cff, 0.4 * k2);
      fio(acima(q, 0.15), acima(q, 1.75), 0.26 * k2, 0x8fb0ff, 0.55 * k2, 0.6);
    }
    // Galhos que saltam do traço para o chão e para os lados.
    for (let i = 0; i < 8; i++) {
      const q = ponto(a0, frente, noise(i, f.n));
      const ponta = lado(q, ang + (noise(i, f.n + 2) > 0.5 ? 1.6 : -1.6), f.raio * (0.35 + 0.65 * noise(i, f.n + 3)), 0.1);
      descarga(acima(q, 0.9), ponta, 0.05 * brilho, i % 2 ? 0xadfaff : 0x8f8bff, seed + i, 0.6, brilho);
    }
    // Chão chamuscado ao longo do caminho.
    const passos = Math.max(2, Math.round(dist(a0, frente) / 1.2));
    for (let i = 0; i <= passos; i++) {
      const q = ponto(a0, frente, i / passos);
      mancha(acima(q, 0.05), 1.0, 0.5, 0x1a1c26, 0.42 * (1 - u), ang, f.n + i);
      if (i % 2 === 0) mancha(acima(q, 0.06), 0.85, 0.32, 0x2f5bff, 0.3 * (1 - u) * (1 - u), ang, f.n + i, true);
    }
    if (corrida) {
      aura(acima(frente, 1.0), 2.0, 0xbfd4ff, 0.7);
      aura(acima(frente, 1.0), 0.9, 0xffffff, 0.6);
      faiscas(frente, 10, f.raio, (t * 4) % 1, f.n + 11, 0xd3fbff, 1.8);
      return;
    }
    // Clarão final no ponto de chegada.
    if (u < 0.35) aura(acima(a1, 1.0), 3.2 * (1 - u), 0xd8e6ff, 0.8 * (1 - u / 0.35));
    faiscas(a1, 18, 2.4, u, f.n + 12, 0xb9f7ff, 2.4);
  }
  // Quem levou o choque treme com pequenos arcos até o fim da paralisia.
  function choque(u, t, fim) {
    const k = limite((fim - t) / 0.15);
    const s2 = u.id * 7 + Math.floor(t * 20);
    for (let i = 0; i < 3; i++) {
      const a = noise(i, s2) * 6.28;
      descarga(acima(u, 0.4 + 1.2 * noise(i, s2 + 1)), lado(u, a, 0.5, 0.3 + 1.4 * noise(i, s2 + 2)), 0.03, i % 2 ? 0xd3fbff : 0x8f8bff, s2 + i, 0.3, k);
    }
    aura(acima(u, 1.0), 0.6, 0x6a8cff, 0.3 * k);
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

  // Raio secundário (Senhora da Tempestade), gota que salta (Caçadora
  // Venenosa) e descarga em área (Espadachim Elétrica).
  function encadear(s, a, dt, t) {
    const k = 1 - dt / 0.45,
      seed = Math.round(a.at * 4) * 31 + Math.floor(t * 24);
    if (a.burst) {
      if (!(meu2(s, a.team) || mostrar(a.burst, a))) return;
      const w = saida(dt / 0.3);
      aura(acima(a.burst, 0.9), 0.8 + 3.2 * w, 0x7a9bff, 0.55 * k);
      aura(acima(a.burst, 0.9), 0.5, 0xf2f6ff, dt < 0.08 ? 0.9 : 0);
      for (let i = 0; i < 8; i++) {
        const ang = i * 0.785 + noise(i, seed) * 0.5;
        descarga(acima(a.burst, 0.7), lado(a.burst, ang, 1 + 3 * w, 0.15), 0.07 * k, i % 2 ? 0xd3fbff : 0x8f8bff, seed + i, 0.7, k, 0.6);
      }
      mancha(acima(a.burst, 0.05), 3.6 * w + 0.4, 3.6 * w + 0.4, 0x24306a, 0.32 * k, 0, seed);
      return;
    }
    for (const l of a.links || []) {
      const u = s.units.find((x) => x.id === l.to);
      if (!u) continue;
      if (!(meu2(s, a.team) || mostrar(u, a) || mostrar(l.from, a))) continue;
      const de = acima(l.from, 1.1),
        para = acima(u, 1.0);
      if (a.venom) {
        const w = limite(dt / 0.35),
          m = misturar(de, para, w);
        m.y += Math.sin(w * Math.PI) * 1.8;
        grao(m, 0.18, 0xabed46, k);
        aura(m, 0.45, 0x6fbf2a, 0.45 * k);
        if (w >= 1) nuvem(acima(u, 1.1), 0.9, 0.6, 0x7fbf2a, 0.5 * k, seed, 1);
      } else {
        descarga(de, para, (dt < 0.08 ? 0.12 : 0.07) * k, dt < 0.08 ? 0xf2f6ff : 0xa9c4ff, seed, 0.9, k, dt < 0.08 ? 0.9 : 0.4);
        aura(para, 0.6, 0x6a8cff, 0.45 * k);
      }
    }
  }
  // Cargas da espada: uma faísca por golpe; na carga máxima a lâmina brilha
  // (o rival sabe que a próxima espadada descarrega).
  function cargas(u, t) {
    const sword = arma(u.id);
    if (!sword) return;
    const n = Math.min(4, u.charge),
      cheia = n >= 4,
      seed = u.id * 5 + Math.floor(t * 16);
    for (let i = 0; i < n; i++) {
      const x = (i + 1) / 5;
      aura(misturar(sword.base, sword.tip, x), cheia ? 0.2 : 0.13, 0xbfd8ff, 0.75);
    }
    if (cheia) {
      aura(sword.tip, 0.45 + 0.1 * Math.sin(t * 18), 0x5f86ff, 0.5);
      descarga(sword.base, sword.tip, 0.03, 0xd3fbff, seed, 0.25, 0.9);
    }
  }
  const meu2 = (s, team) => s.player != null && team === s.player;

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
    // Asas (segundo despertar): anel que se fecha até a varredura; depois,
    // poeira para fora e as escamas abertas brilham enquanto expostas.
    if (g.wing) {
      const k = curva(1 - (g.wing.at - t) / VARKOR.segundo.aviso);
      cobrir(g, g.wing.r, 12, 91, 0xffd27a, 0.08 + 0.28 * k, 1.3, true, 0.75 + 0.25 * k);
      // Borda nítida no raio real e uma segunda borda que se fecha até ela.
      for (let i = 0; i < 44; i++) {
        const a = (i / 44) * 6.283;
        grao(lado(g, a, g.wing.r, 0.2), 0.26, 0xffe07a, 0.55 + 0.45 * k);
        grao(lado(g, a + t * 0.8, g.wing.r * (1.6 - 0.6 * k), 0.3), 0.16, 0xfff6d0, 0.25 + 0.6 * k);
      }
    }
    const rajada = t - g.gust;
    if (rajada >= 0 && rajada < 0.9) {
      for (let i = 0; i < 12; i++) {
        const a = noise(i, 92) * 6.283;
        nuvem(lado(g, a, 2 + 7 * rajada, 0.5), 1.6, 1.1, 0xc9a77a, 0.4 * (1 - rajada / 0.9), a, i);
      }
    }
    if (g.exposed > t && g.hp > 0) {
      aura(acima(g, 2.6), 3.2, 0xfff4c8, 0.3 + 0.12 * Math.sin(t * 10));
      for (let i = 0; i < 10; i++)
        grao(lado(g, noise(i, 93) * 6.283, 1.5 + 2.5 * noise(i, 94), 1 + ((t * 1.5 + noise(i, 95)) % 1) * 3), 0.14, 0xfff8e0, 0.8);
    }
    const mordida = t - g.bite,
      fecha = VARKOR.mordida;
    if (mordida >= 0 && mordida < fecha + 0.3) {
      const presa = s.units.find((u) => u.id === g.prey);
      if (presa) {
        if (mordida < fecha) {
          const k = mordida / fecha;
          mancha(acima(presa, 0.07), 0.9 + 0.7 * k, 0.9 + 0.7 * k, 0xff3a12, 0.3 + 0.5 * k, 0, 81, true);
          aura(acima(presa, 1.1), 0.4 + 0.5 * k, 0xff6a2a, 0.35 * k);
        } else {
          const w = (mordida - fecha) / 0.3;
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
      const alvo = m.key === "duplo" ? m.landing : m.end;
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
          ({
            manto: m.duration || 4,
            dragao: 0.95,
            duplo: 0.7,
            mao: m.missed ? 0.8 : 1.45 + (m.grabbed ?? m.at) - m.at,
            sepulcro: (m.duration || 1.2) + 0.65,
            investida: 0.55,
            raio: 0.6,
          }[m.key] ?? 0.6),
        n: m.id + Math.round(m.born * 4),
        raio: m.r,
        valor: m.damage,
        m,
        meu: meu(m.team),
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
      if (m.key === "investida" && m.done && t < m.at + (m.duration || 0.4))
        for (const u of s.units)
          if (u.hp > 0 && u.stun > t && u.stun <= m.at + (m.duration || 0.4) + 0.01 && (meu(u.team) || mostrar(u, m)))
            choque(u, t, u.stun);
      if (m.key === "sepulcro" && m.done && t < m.at + (m.duration || 0.75) + 0.2)
        for (const u of s.units)
          if (u.hp > 0 && u.stun > t && u.stun <= m.at + (m.duration || 0.75) + 0.01 && dist(u, m.end) <= m.r + 0.6 && (meu(u.team) || mostrar(u, m)))
            preso(u, t, u.stun, m.duration || 0.75);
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
      else if (f.key === "dragao") dragaoAgua(f, t);
      else if (f.key === "mao") mao(f, t);
      else if (f.key === "investida") investida(f, t);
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
    // Retorno (melhoria 8): só o dono vê o canal — não revela herói escondido.
    for (const f of s.teams || []) {
      const r = f.recall;
      if (!r || !meu(f.id)) continue;
      const h = s.units.find((u) => u.id === r.id && u.hp > 0);
      if (!h) continue;
      const k = Math.min(1, Math.max(0, (t - r.at) / (r.until - r.at)));
      const n = 40,
        lit = Math.round(n * k);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * 6.283 - 1.571;
        grao(lado(h, a, 1.6, 0.12), i < lit ? 0.17 : 0.1, i < lit ? 0xffd77a : 0x8fb7c4, i < lit ? 0.95 : 0.45);
      }
      for (let i = 0; i < 8; i++) {
        const v = (t * 0.8 + noise(i, 96)) % 1;
        grao(lado(h, noise(i, 97) * 6.283, 0.9 * noise(i, 98), 0.2 + v * (1.5 + 2 * k)), 0.1, 0xfff2c0, (0.3 + 0.6 * k) * (1 - v));
      }
      aura(acima(h, 0.9), 0.8 + 0.5 * k, 0xffd77a, 0.12 + 0.25 * k);
    }
    for (const q of s.poison || []) {
      const u = s.units.find((x) => x.id === q.id && x.hp > 0);
      if (!u || !(meu(u.team) || mostrar(u, q))) continue;
      pulso(u, q, t);
    }
    // Especializações: raios encadeados, salto do veneno, descarga da espada.
    for (const a of s.arcs || []) {
      const dt = t - a.at;
      if (dt < 0 || dt > 0.45) continue;
      encadear(s, a, dt, t);
    }
    for (const u of s.units || [])
      if (u.kind === "hero" && u.team === 2 && u.hp > 0 && u.charge > 0 && u.blade && (meu(u.team) || mostrar(u, u)))
        cargas(u, t);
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
