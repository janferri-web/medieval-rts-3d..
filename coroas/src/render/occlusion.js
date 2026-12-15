// Recorte de oclusão do herói (direção visual, bloco A).
// Copas, telhados e torres que ficam ENTRE a câmera e o herói do jogador são
// pontilhados numa elipse suave em volta dele. Só o que está mais perto da
// câmera que o herói é afetado. O passe de sombra usa outro material, então as
// sombras continuam inteiras. Capim de emboscada, névoa e unidades não usam
// este recorte, e personagens ocultos pela visão nem são desenhados: nada
// escondido é revelado.
import * as T from "three";
// x, y: centro em pixels do buffer; z: raio em pixels (0 desliga); w: profundidade do herói
export const occlusion = { value: new T.Vector4(0, 0, 0, 0) };
const chunkVertex = `#include <project_vertex>
vOcclDepth = -mvPosition.z;`;
const chunkFragment = `{
  if (uOccl.z > 0. && vOcclDepth < uOccl.w - 2.6) {
    vec2 d = gl_FragCoord.xy - uOccl.xy;
    d /= vec2(uOccl.z * .85, uOccl.z * (d.y > 0. ? 1.35 : .95));
    float r = length(d);
    if (r < 1.) {
      ivec2 q = ivec2(mod(gl_FragCoord.xy, 4.));
      int i = q.x + q.y * 4;
      float m[16] = float[16](0.,8.,2.,10.,12.,4.,14.,6.,3.,11.,1.,9.,15.,7.,13.,5.);
      float keep = mix(.16, 1., smoothstep(.38, 1., r));
      if ((m[i] + .5) / 16. > keep) discard;
    }
  }
}
#include <clipping_planes_fragment>`;
// O recorte só existe no Modo Herói: fora dele o shader não leva o discard,
// que desliga o teste de profundidade antecipado mesmo quando não é usado.
const registered = new Set();
let enabled = false;
export function occlusionMode(on) {
  if (on === enabled) return;
  enabled = on;
  for (const m of registered) m.needsUpdate = true;
}
export function seeThrough(material) {
  if (material.userData.seeThrough) return material;
  const before = material.onBeforeCompile;
  const key = material.customProgramCacheKey();
  material.userData.seeThrough = true;
  registered.add(material);
  const dispose = material.dispose.bind(material);
  material.dispose = () => {
    registered.delete(material);
    dispose();
  };
  material.onBeforeCompile = function (shader, renderer) {
    if (before) before.call(this, shader, renderer);
    if (!enabled) return;
    shader.uniforms.uOccl = occlusion;
    shader.vertexShader =
      "varying float vOcclDepth;\n" +
      shader.vertexShader.replace("#include <project_vertex>", chunkVertex);
    shader.fragmentShader =
      "uniform vec4 uOccl;\nvarying float vOcclDepth;\n" +
      shader.fragmentShader.replace(
        "#include <clipping_planes_fragment>",
        chunkFragment,
      );
  };
  material.customProgramCacheKey = () => key + (enabled ? "|occl1" : "|occl0");
  material.needsUpdate = true;
  return material;
}
const _v = new T.Vector3();
// Atualiza o recorte a partir da posição visual do herói (null desliga).
export function aimOcclusion(renderer, camera, point, heightPx) {
  if (!point) {
    occlusion.value.z = 0;
    return;
  }
  const size = renderer.getDrawingBufferSize(new T.Vector2());
  _v.copy(point).applyMatrix4(camera.matrixWorldInverse);
  const depth = -_v.z;
  _v.copy(point).project(camera);
  if (_v.z > 1 || Math.abs(_v.x) > 1.1 || Math.abs(_v.y) > 1.1) {
    occlusion.value.z = 0;
    return;
  }
  const scale = size.y / innerHeight;
  occlusion.value.set(
    ((_v.x + 1) / 2) * size.x,
    ((_v.y + 1) / 2) * size.y,
    Math.max(22, heightPx) * scale,
    depth,
  );
}
