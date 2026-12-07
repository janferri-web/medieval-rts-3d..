import * as THREE from 'three';

/**
 * Carregamento de texturas. Imagens com dados no canal alfa (altura, AO) precisam ser
 * decodificadas SEM pré-multiplicação; por isso usamos um pequeno contexto WebGL2
 * dedicado para ler os pixels exatos (canvas 2D pré-multiplica e destrói os dados).
 */
const BASE = import.meta.env.BASE_URL;
export const texUrl = (name: string) => `${BASE}textures/${name}`;

let decoder: { gl: WebGL2RenderingContext; tex: WebGLTexture; fb: WebGLFramebuffer } | null = null;

function getDecoder() {
  if (decoder) return decoder;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1;
  const gl = canvas.getContext('webgl2', { premultipliedAlpha: false });
  if (!gl) throw new Error('WebGL2 indisponível');
  const tex = gl.createTexture()!;
  const fb = gl.createFramebuffer()!;
  decoder = { gl, tex, fb };
  return decoder;
}

async function fetchBitmap(url: string): Promise<ImageBitmap> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Falha ao carregar ${url}: ${res.status}`);
  const blob = await res.blob();
  return createImageBitmap(blob, { premultiplyAlpha: 'none', colorSpaceConversion: 'none', imageOrientation: 'flipY' });
}

/** Lê os pixels RGBA exatos (linha 0 = base da imagem, convenção UV do WebGL). */
function readPixels(bmp: ImageBitmap): Uint8Array {
  const { gl, tex, fb } = getDecoder();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, bmp);
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  const out = new Uint8Array(bmp.width * bmp.height * 4);
  gl.readPixels(0, 0, bmp.width, bmp.height, gl.RGBA, gl.UNSIGNED_BYTE, out);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  return out;
}

/** Redução 2x (box filter) para perfis de baixa qualidade. */
function downsample(src: Uint8Array, w: number, h: number): Uint8Array {
  const w2 = w >> 1;
  const h2 = h >> 1;
  const out = new Uint8Array(w2 * h2 * 4);
  for (let y = 0; y < h2; y++)
    for (let x = 0; x < w2; x++)
      for (let c = 0; c < 4; c++) {
        const a = src[((2 * y) * w + 2 * x) * 4 + c];
        const b = src[((2 * y) * w + 2 * x + 1) * 4 + c];
        const d = src[((2 * y + 1) * w + 2 * x) * 4 + c];
        const e = src[((2 * y + 1) * w + 2 * x + 1) * 4 + c];
        out[(y * w2 + x) * 4 + c] = (a + b + d + e + 2) >> 2;
      }
  return out;
}

/** Monta um DataArrayTexture a partir de várias imagens do mesmo tamanho. */
export async function loadArrayTexture(
  names: string[],
  opts: { srgb: boolean; scale: number; anisotropy: number },
): Promise<THREE.DataArrayTexture> {
  const bitmaps = await Promise.all(names.map((n) => fetchBitmap(texUrl(n))));
  let w = bitmaps[0].width;
  let h = bitmaps[0].height;
  const layers = bitmaps.map((b) => {
    let px = readPixels(b);
    b.close();
    return px;
  });
  let lw = w;
  let lh = h;
  let scaled = layers;
  if (opts.scale < 1) {
    scaled = layers.map((px) => downsample(px, w, h));
    lw = w >> 1;
    lh = h >> 1;
  }
  w = lw;
  h = lh;
  const data = new Uint8Array(w * h * 4 * scaled.length);
  scaled.forEach((px, i) => data.set(px, i * w * h * 4));
  const tex = new THREE.DataArrayTexture(data, w, h, scaled.length);
  tex.format = THREE.RGBAFormat;
  tex.type = THREE.UnsignedByteType;
  tex.colorSpace = opts.srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = opts.anisotropy;
  tex.needsUpdate = true;
  return tex;
}

const loader = new THREE.TextureLoader();

export async function loadTexture(
  name: string,
  opts: { srgb: boolean; anisotropy: number; repeat?: boolean },
): Promise<THREE.Texture> {
  const tex = await loader.loadAsync(texUrl(name));
  tex.colorSpace = opts.srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = opts.anisotropy;
  if (opts.repeat !== false) tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  return tex;
}

export interface GameTextures {
  terrainAlbedo: THREE.DataArrayTexture;
  terrainNormal: THREE.DataArrayTexture;
  terrainAlbedo2: THREE.DataArrayTexture;
  terrainNormal2: THREE.DataArrayTexture;
  /** Chapada: terceira array (capim do cerrado, laterito, quartzito, areia quartzosa) */
  terrainAlbedo3: THREE.DataArrayTexture;
  terrainNormal3: THREE.DataArrayTexture;
  /** Chapada: atlas da vegetação do cerrado */
  cerrado: THREE.Texture;
  /** folhagem cultivada do País do Vento (tamareira, painço, sorgo) */
  wind: THREE.Texture;
  foliage: THREE.Texture;
  /** etapa 4: vegetação andina e cultivos */
  andes: THREE.Texture;
  barkAlbedo: THREE.Texture;
  barkNormal: THREE.Texture;
  waterNormal: THREE.Texture;
  noise: THREE.Texture;
  castle: Record<'stone' | 'roof' | 'wood' | 'plaster', [THREE.Texture, THREE.Texture]>;
}

export const TERRAIN_LAYERS = ['grass', 'forest', 'rock', 'sand', 'mud'] as const;
/** etapa 4: segunda array (512²) */
export const TERRAIN_LAYERS2 = ['puna', 'bofedal', 'path', 'snow', 'tilled'] as const;
/** Chapada: terceira array (512²) */
/** Chapada (4 primeiras) + Areias do Norte (areia das dunas, praia, turfa, arenito): terceira array (512²) */
export const TERRAIN_LAYERS3 = ['cerrado', 'laterite', 'quartzite', 'qsand', 'dune', 'beach', 'peat', 'sandstone'] as const;

export async function loadGameTextures(
  q: { textureScale: number; anisotropy: number },
  onProgress: (p: number) => void,
): Promise<GameTextures> {
  let done = 0;
  const total = 13;
  const tick = <T>(p: Promise<T>) =>
    p.then((v) => {
      onProgress(++done / total);
      return v;
    });
  const [terrainAlbedo, terrainNormal, terrainAlbedo2, terrainNormal2, foliage, andes, barkAlbedo, barkNormal, waterNormal, noise, terrainAlbedo3, terrainNormal3, cerrado, wind] = await Promise.all([
    tick(loadArrayTexture(TERRAIN_LAYERS.map((l) => `terrain_${l}_albedo.webp`), { srgb: true, scale: q.textureScale, anisotropy: q.anisotropy })),
    tick(loadArrayTexture(TERRAIN_LAYERS.map((l) => `terrain_${l}_normal.webp`), { srgb: false, scale: q.textureScale, anisotropy: q.anisotropy })),
    tick(loadArrayTexture(TERRAIN_LAYERS2.map((l) => `terrain_${l}_albedo.webp`), { srgb: true, scale: q.textureScale, anisotropy: q.anisotropy })),
    tick(loadArrayTexture(TERRAIN_LAYERS2.map((l) => `terrain_${l}_normal.webp`), { srgb: false, scale: q.textureScale, anisotropy: q.anisotropy })),
    tick(loadTexture('foliage_atlas.webp', { srgb: true, anisotropy: Math.min(4, q.anisotropy), repeat: false })),
    tick(loadTexture('andes_atlas.webp', { srgb: true, anisotropy: Math.min(4, q.anisotropy), repeat: false })),
    tick(loadTexture('bark_albedo.webp', { srgb: true, anisotropy: q.anisotropy })),
    tick(loadTexture('bark_normal.webp', { srgb: false, anisotropy: q.anisotropy })),
    tick(loadTexture('water_normal.webp', { srgb: false, anisotropy: 2 })),
    tick(loadTexture('noise.png', { srgb: false, anisotropy: 1 })),
    tick(loadArrayTexture(TERRAIN_LAYERS3.map((l) => `terrain_${l}_albedo.webp`), { srgb: true, scale: q.textureScale, anisotropy: q.anisotropy })),
    tick(loadArrayTexture(TERRAIN_LAYERS3.map((l) => `terrain_${l}_normal.webp`), { srgb: false, scale: q.textureScale, anisotropy: q.anisotropy })),
    tick(loadTexture('cerrado_atlas.webp', { srgb: true, anisotropy: Math.min(4, q.anisotropy), repeat: false })),
    tick(loadTexture('wind_atlas.webp', { srgb: true, anisotropy: Math.min(4, q.anisotropy), repeat: false })),
  ]);
  wind.wrapS = wind.wrapT = THREE.ClampToEdgeWrapping;
  cerrado.wrapS = cerrado.wrapT = THREE.ClampToEdgeWrapping;
  foliage.wrapS = foliage.wrapT = THREE.ClampToEdgeWrapping;
  andes.wrapS = andes.wrapT = THREE.ClampToEdgeWrapping;
  const castle = {} as GameTextures['castle'];
  await Promise.all(
    (['stone', 'roof', 'wood', 'plaster'] as const).map(async (k) => {
      castle[k] = await Promise.all([
        loadTexture(`castle_${k}_albedo.webp`, { srgb: true, anisotropy: q.anisotropy }),
        loadTexture(`castle_${k}_normal.webp`, { srgb: false, anisotropy: q.anisotropy }),
      ]);
    }),
  );
  return { terrainAlbedo, terrainNormal, terrainAlbedo2, terrainNormal2, terrainAlbedo3, terrainNormal3, cerrado, wind, foliage, andes, barkAlbedo, barkNormal, waterNormal, noise, castle };
}
