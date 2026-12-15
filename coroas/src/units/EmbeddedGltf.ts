import type { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

/**
 * Carrega um glTF JSON com buffers embutidos em base64 SEM pedir ao navegador para abrir
 * URLs `data:` (bloqueadas por políticas de segurança em alguns hospedeiros, como artefatos):
 * decodifica o base64 em JavaScript e monta um GLB em memória.
 */
export async function loadEmbeddedGltf(loader: GLTFLoader, url: string) {
  const res = await fetch((window as any).assetPath?.(url)??url);
  if (!res.ok) throw new Error(`Falha ao carregar ${url}: ${res.status}`);
  const json = await res.json();
  const buffers = json.buffers as { uri?: string; byteLength: number }[];
  if (buffers.length !== 1 || !buffers[0].uri?.startsWith('data:')) throw new Error('glTF inesperado: ' + url);
  const b64 = buffers[0].uri.slice(buffers[0].uri.indexOf(',') + 1);
  const bin = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  delete buffers[0].uri;
  const enc = new TextEncoder().encode(JSON.stringify(json));
  const jsonLen = Math.ceil(enc.length / 4) * 4;
  const binLen = Math.ceil(bin.length / 4) * 4;
  const glb = new Uint8Array(12 + 8 + jsonLen + 8 + binLen);
  const dv = new DataView(glb.buffer);
  dv.setUint32(0, 0x46546c67, true); // 'glTF'
  dv.setUint32(4, 2, true);
  dv.setUint32(8, glb.length, true);
  dv.setUint32(12, jsonLen, true);
  dv.setUint32(16, 0x4e4f534a, true); // 'JSON'
  glb.fill(0x20, 20, 20 + jsonLen);
  glb.set(enc, 20);
  const o = 20 + jsonLen;
  dv.setUint32(o, binLen, true);
  dv.setUint32(o + 4, 0x004e4942, true); // 'BIN'
  glb.set(bin, o + 8);
  return loader.parseAsync(glb.buffer, url.slice(0, url.lastIndexOf('/') + 1));
}
