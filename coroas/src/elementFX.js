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
   if(detail.x<1.5){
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
   }else{
     float d=abs(p.y);
     float endFade=1.-smoothstep(.57,1.,abs(p.x));
     if(mode<2.5){
       alpha*=endFade*(.9*exp(-d*d*32.)+.35*exp(-d*d*4.));
       c=mix(c,vec3(1.),.87*exp(-d*d*95.));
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
export function criarCena(
  T,
  scene,
  altura,
  mostrar = () => true,
  arma = () => null,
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
    const l = new T.InstancedMesh(new T.PlaneGeometry(1, 1), mat, 384);
    l.count = 0;
    l.frustumCulled = false;
    l.renderOrder = 5 + i;
    l.instanceMatrix.setUsage(T.DynamicDrawUsage);
    scene.add(l);
    return l;
  });
  const color = new T.Color();
  function pincel(layer, p, q, w, h, tom, opacity, mode, rot, seed) {
    if (opacity < 0.004 || w <= 0 || h <= 0) return;
    const l = lotes[layer];
    if (l.count >= 384) return;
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
    d[i + 11] = opacity;
    d[i + 12] = mode;
    d[i + 13] = rot;
    d[i + 14] = seed;
    d[i + 15] = p.lift ?? 2;
  }
  const nuvem = (p, w, h, tom, op, rot, seed) =>
    pincel(0, p, p, w, h, tom, op, 0, rot, seed);
  const grao = (p, r, col, k = 1) => pincel(1, p, p, r, r, col, k, 1, 0, 0);
  const aura = (p, r, col, k) => pincel(2, p, p, r, r, col, k, 1, 0, 0);
  function fio(p, q, r, tom) {
    if (r <= 0) return;
    const agua =
      tom === 0x51dcff ||
      tom === 0x138fcb ||
      tom === 0x239ace ||
      tom === 0x86fff5;
    if (agua)
      pincel(1, p, q, r * 2.15, r, tom, 0.86, 3, 0, p.x * 0.13 + p.z * 0.06);
    else pincel(2, p, q, Math.max(0.14, r * 3.1), r, tom, 0.94, 2, 0, 0);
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
  const tons = [0x91532d, 0xb6743c, 0xc88c4a, 0xeab45c, 0xf1cc82];
  function faiscas(p, n, raio, u, seed, tom, alto = 3) {
    if (u <= 0 || u >= 1) return;
    for (let i = 0; i < n; i++) {
      const ang = noise(i, seed) * 6.283;
      const r = raio * (0.2 + 0.8 * noise(i, seed + 8));
      const h = alto * (0.45 + noise(i, seed + 1));
      const q = (k) => lado(p, ang, r * k, 0.23 + h * 4 * k * (1 - k));
      fio(q(u * 0.91), q(u), 0.09 * (1 - u) + 0.025, tom);
    }
  }
  // A areia ganha altura nas bordas, dobra sobre o alvo e perde sustentação.
  function dunas(f, t) {
    const p = f.para,
      dt = t - f.at,
      u = limite((t - f.inicio) / (f.at - f.inicio));
    const ladoA = Math.atan2(p.x - f.de.x, p.z - f.de.z) + Math.PI / 2;
    const pressao = curva((dt + 0.43) / 0.43),
      queda = curva(dt / 0.55);
    const subir = curva(u / 0.64),
      onda = subir * (1 - queda);
    for (let side of [-1, 1]) {
      for (let i = 0; i < 15; i++) {
        const v = (i - 7) / 7,
          s = f.n + i * 18 + side * 34;
        const along = lado(p, ladoA + Math.PI / 2, v * f.raio * 0.78, 0);
        const base = f.raio * (0.82 - v * v * 0.43);
        const alturaDuna = (3.65 - 1.85 * v * v + noise(s, 2) * 0.8) * onda;
        const r = (1 - pressao) * base + 0.47 + queda * 1.9;
        const l = lado(along, ladoA, side * r, 0.53);
        nuvem(l, 1.9, 1.1, 0x633419, 0.51 * onda, 0, s);
        for (let j = 0; j < 3; j++) {
          const k = (j + 0.4) / 3;
          const x =
            r +
            0.28 * Math.sin(i * 3.741 + t * 1.4) +
            0.45 -
            k * k * (0.52 + u * 0.85) +
            0.29 * Math.sin(v * 7 + 3 * t + k * 4);
          const y = alturaDuna * k;
          const q = lado(along, ladoA, x * side, y);
          nuvem(
            q,
            1.58 - 0.38 * k,
            1.76 - 0.36 * k,
            [0x975122, 0xca823e, 0xffd282][j],
            onda * (0.69 + 0.19 * noise(s, 1)),
            side * (k - 0.45) * 1.6,
            s * 0.17 + k * 0.22,
          );
        }
        for (let j = 0; j < 7; j++) {
          const k =
            (noise(i + side * 7, j) + t * (0.52 + 0.44 * noise(j, 2))) % 1;
          const h = alturaDuna * k + 0.33 * noise(j, s);
          const q = lado(
            along,
            ladoA,
            side * (r + noise(j, s) * 2.1 - 1 - k * k * 1.44),
            h,
          );
          grao(
            q,
            0.08 + noise(j, s) * 0.15,
            j % 3 ? 0xffda84 : 0x8a4b29,
            onda * 0.95,
          );
        }
      }
    }
    if (dt >= -0.08) {
      const a = limite((dt + 0.08) / 0.68);
      for (let i = 0; i < 25; i++) {
        const angle = noise(i, f.n) * 6.283;
        const q = lado(
          p,
          angle,
          (0.4 + 0.6 * noise(i, 3)) * f.raio * curva(a),
          0.48 + Math.sin(Math.PI * a) * noise(i, 4) * 2.2,
        );
        nuvem(q, 2.2, 1.5, 0xf4c587, 0.55 * (1 - a), angle * 0.45, i * 0.43);
      }
    }
  }
  function manto(f, t, h) {
    if (!h) return;
    const k =
      curva((t - f.inicio) / 0.29) * (1 - curva((t - f.fim + 0.29) / 0.29));
    const a = h.angle || 0;
    for (let i = 0; i < 21; i++) {
      const v = i / 10 - 1,
        b = a + v * 1.65;
      const alto =
        (2.95 - 1.68 * v * v + 0.26 * Math.sin(4 * t + i * 0.75)) * k;
      const r = 2.18 + 0.18 * Math.sin(t * 3 + 4 * v);
      nuvem(lado(h, b, r, 0.48), 0.98, 1.18, 0x955021, k * 0.74, v * 0.5, i);
      nuvem(
        lado(h, b, r - 0.3, alto * 0.55),
        0.87,
        1.31,
        0xe19d50,
        k * 0.81,
        v * 0.9,
        1 + i * 0.12,
      );
      nuvem(
        lado(h, b, r - 0.65, alto * 0.88),
        0.68,
        0.74,
        0xffdf9a,
        k * 0.67,
        v * 0.8,
        2 + i * 0.12,
      );
      for (let j = 0; j < 5; j++) {
        const u = (t * (0.56 + 0.5 * noise(i, j)) + noise(j, i)) % 1;
        grao(
          lado(h, b + u * 0.22, r + 0.49 - 0.85 * u * u, alto * u * 1.25),
          0.09 + noise(i, j) * 0.11,
          j % 2 ? 0xffdc88 : 0xb96c2c,
          k,
        );
      }
    }
  }
  // Subdivisão recursiva com ramificações finas e pulsos de luz.
  function descarga(p, q, r, cor, seed, amp) {
    if (r <= 0) return;
    function ramo(a, b, n, j, w, variacao) {
      if (!n) {
        fio(a, b, w, cor);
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
      const k = limite(1 + dt / 0.75);
      const sword = arma(f.owner);
      const mao = sword?.base ?? lado(f.de, a + 0.24, 1.45, 2.3);
      const ponta = sword?.tip ?? lado(f.de, a + 0.24, 1.45 + k * 1.3, 3.5 + k);
      aura(ponta, 0.7 + 1.5 * k, 0x236bff, 0.56);
      descarga(mao, ponta, 0.16, 0xd3fbff, seed, 1.05);
      if (k > 0.42) descarga(ponta, acima(p, 11), 0.09, 0x729bfa, seed, 1.1);
      if (dt < -0.17) return;
    }
    const b = acima(p, 0.38),
      u = limite(dt / 0.53);
    if (dt < 0.31) {
      const y = limite(-dt / 0.17);
      const base = acima(p, 0.4 + 10 * y);
      const celeste = lado(p, a + 1.52, 4.5, 15);
      descarga(
        lado(p, a + 1.52, 7, 32),
        celeste,
        0.32 * (1 - u),
        0x62b4ff,
        seed + 11,
        4.5,
      );
      aura(celeste, 5.2, 0x396dff, 0.37 * (1 - u));
      for (let j of [-1, 1]) {
        const origem = lado(p, a + 1.52, 4.5, 15);
        const meio = lado(p, a + j * 1.15, 1.5, 8 + 2 * y);
        descarga(origem, meio, 0.088 * (1 - u), 0xadfaff, seed + j, 1.15);
        descarga(
          meio,
          lado(p, a + j * 1.2, 3.35, 3.2 + 7 * y),
          0.11 * (1 - u),
          0x729bfa,
          seed + j,
          1.6,
        );
      }
      descarga(
        lado(p, a + 1.52, 4.5, 15),
        base,
        0.34 * (1 - u),
        0x579aff,
        seed,
        2.2,
      );
    }
    if (dt >= 0) {
      aura(b, 6.4 * (1 - u), 0x538cff, 0.86 * (1 - u));
      aura(acima(p, 2.8), 3.2 * (1 - u), 0xe2eeff, 0.88 * (1 - u));

      for (let i = 0; i < 7; i++) {
        const extremo = lado(
          p,
          noise(i, f.n) * 6.28,
          f.raio * (0.55 + noise(i, f.n + 4) * 0.45),
          0.3,
        );
        descarga(
          b,
          extremo,
          0.155 * (1 - u),
          i % 2 ? 0xadfaff : 0x8971ff,
          seed + i,
          1.2,
        );
      }
      faiscas(p, 25, f.raio, u, f.n, 0xb9f7ff, 3);
    }
  }
  function veneno(f, t) {
    const dt = t - f.at,
      soltar = f.soltar;
    if (t < soltar) return;
    if (dt < 0) {
      const u = limite((t - soltar) / (f.at - soltar));
      const caminho = (k) =>
        acima(ponto(f.de, f.para, k), 2.3 * (1 - k) + 4.5 * k * (1 - k) + 0.26);
      const cabeca = caminho(u);
      aura(cabeca, 1.6, 0x96ff22, 0.82);
      const cauda = caminho(u - 1.8 / Math.max(4, dist(f.de, f.para)));
      fio(cauda, cabeca, 0.12, 0x97f135);
      fio(cabeca, caminho(u + 0.06), 0.27, 0xcfed73);
      for (let i = 1; i < 7; i++) {
        const z = u - i * 0.031;
        if (z <= 0) continue;
        fio(caminho(z), caminho(z + 0.012), 0.25 * (1 - i / 7), 0x97f135);
      }
    } else {
      faiscas(f.para, 31, f.raio, dt, f.n, 0xabed46, 1.45);
      for (let i = 0; i < 18; i++) {
        const p = lado(
          f.para,
          noise(i, 3) * 6.28,
          noise(i, 4) * f.raio * curva(dt * 4),
          0.41 + dt * noise(i, 6) * 2,
        );
        const a = 0.48 * (1 - dt);
        nuvem(
          p,
          1.66,
          1.43,
          i % 2 ? 0x609e24 : 0xb7ed4b,
          a * 1.16,
          i * 0.35 + dt,
          i,
        );
        grao(p, 0.26, 0xd2fa61, 1 - dt);
      }
    }
  }
  function agua(f, t) {
    const delta = t - f.at;
    if (f.key === "salto" && delta < 0) {
      for (let j = 0; j < 8; j++) {
        const k = limite((t - f.inicio) / (f.at - f.inicio) - 0.026 * j);
        const d = acima(
          ponto(f.de, f.para, k),
          0.6 + Math.sin(k * Math.PI) * 2,
        );
        fio(
          d,
          acima(
            ponto(f.de, f.para, limite(k - 0.04)),
            d.y - altura(d.x, d.z) + 0.04,
          ),
          0.32 - j * 0.034,
          j % 2 ? 0x86fff5 : 0x239ace,
        );
      }
    }
    if (f.key === "duplo" && delta < 0) {
      for (let j = 0; j < 12; j++) {
        const k = (t * 1.75 + j * 0.063) % 1;
        const p = lado(f.para, j * 2.4, 1 - k * 0.6, 0.1 + k * 3.6);
        fio(p, { ...p, y: p.y + 0.48 }, 0.14, 0x8efaf3);
      }
    }
    if (delta < 0) return;
    const u = limite(delta / (f.fim - f.at));
    const alcance = f.raio || 2.5;
    for (let k = 0; k < 15; k++) {
      const a = noise(k, f.n) * 6.28;
      const p = lado(
        f.para,
        a,
        alcance * (0.3 + noise(k, f.n + 6) * 0.7) * Math.sqrt(u),
        0.3 + Math.sin(u * 3.14) * 1.5,
      );
      nuvem(
        p,
        1.45,
        0.92,
        k % 2 ? 0x37cfff : 0xb7faff,
        0.56 * (1 - u),
        a,
        k * 0.29,
      );
    }
    if (f.key === "salto") {
      // Cristas que se abrem e se desfazem em gotas, com trajetórias irregulares.
      for (let i = 0; i < 16; i++) {
        const a = noise(i, f.n) * Math.PI * 2;
        const raio = alcance * (0.6 + 0.4 * noise(i, 44));
        const alturaMax = 1.6 + 2.6 * noise(i, 6);
        const ponta = (k) =>
          lado(
            f.para,
            a + 0.25 * k,
            raio * k,
            0.15 + alturaMax * 4 * k * (1 - k),
          );
        const k = limite(u * (1.05 + 0.32 * noise(i, 30)));
        const r = (0.22 + 0.23 * noise(i, 7)) * (1 - u);
        fio(ponta(k * 0.4), ponta(k * 0.73), r, 0x138fcb);
        fio(ponta(k * 0.73), ponta(k), r * 0.64, 0x51dcff);
        fio(ponta(k), ponta(limite(k + 0.048)), r * 0.53, 0xddffff);
      }
    }
    faiscas(f.para, 32, alcance, u, f.n, 0x91f9ff, 2.7);
  }
  function desenhar(s, t = s.time) {
    clock.value = t;
    for (const l of lotes) l.count = 0;
    const fx = [];
    for (const m of s.magic || []) {
      if (!m.elemental) continue;
      const h = s.units.find((u) => u.id === m.id && u.hp > 0);
      if (
        m.key === "manto" &&
        (!h || (m.done && !(h.sandHP > 0 && h.sandWard > t)))
      )
        continue;
      fx.push({
        key: m.key,
        owner: m.id,
        at: m.at,
        soltar: m.release,
        para: m.key === "duplo" || m.key === "salto" ? m.landing : m.end,
        de: m.start,
        inicio: m.born,
        fim: m.at + (m.key === "manto" ? 4 : m.key === "veneno" ? 1 : 0.6),
        n: m.id + Math.round(m.born * 4),
        raio: m.r,
      });
    }
    if (s.splash && s.splash.at + 0.44 > t)
      fx.push({
        key: "dissolver",
        para: s.splash,
        at: s.splash.at,
        inicio: s.splash.at,
        fim: s.splash.at + 0.44,
        n: -15,
      });

    for (const f of fx) {
      if (t < f.inicio || t >= f.fim || !mostrar(f.para, f)) continue;
      if (f.key === "sepulcro") dunas(f, t);
      else if (f.key === "manto")
        manto(
          f,
          t,
          s.units.find((x) => x.id === f.owner && x.hp > 0),
        );
      else if (f.key === "raio") tormenta(f, t);
      else if (f.key === "veneno") veneno(f, t);
      else agua(f, t);
    }
    for (const q of s.poison || []) {
      const u = s.units.find((x) => x.id === q.id && x.hp > 0);
      if (!u || !mostrar(u, q)) continue;
      const v = (t + noise(u.id, 3)) % 1,
        p = lado(u, v * 3, 1, 2 + v * 1.5);
      fio(p, { ...p, y: p.y + 0.27 }, 0.165, 0xabed46);
    }
    for (const l of lotes) {
      l.visible = l.count > 0;
      if (l.count) {
        l.instanceMatrix.needsUpdate = true;
      }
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
