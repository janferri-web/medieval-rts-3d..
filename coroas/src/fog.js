import * as T from "three";
import { Vision } from "./vision";
export function fog(scene) {
  const vision = new Vision();
  const tex = new T.DataTexture(vision.data, 320, 320, T.RedFormat);
  tex.magFilter = tex.minFilter = T.LinearFilter;
  tex.needsUpdate = true;
  const enabled = { value: false },
    patched = new Set();
  scene.traverse((o) => {
    const m = o.material;
    if (!m || patched.has(m)) return;
    patched.add(m);
    const prev = m.onBeforeCompile,
      key = m.customProgramCacheKey();
    m.customProgramCacheKey = () => key + "night";
    m.onBeforeCompile = function (shader, renderer) {
      prev.call(this, shader, renderer);
      shader.uniforms.night = { value: tex };
      shader.uniforms.useNight = enabled;
      shader.vertexShader =
        "varying vec2 vMapXZ;\n" +
        shader.vertexShader.replace(
          "#include <project_vertex>",
          `#include <project_vertex>
 vec4 fp=vec4(transformed,1.);
 #ifdef USE_INSTANCING
 fp=instanceMatrix*fp;
 #endif
 vMapXZ=(modelMatrix*fp).xz/640.+.5;`,
        );
      shader.fragmentShader =
        "varying vec2 vMapXZ;uniform sampler2D night;uniform bool useNight;\n" +
        shader.fragmentShader.replace(
          "#include <fog_fragment>",
          `#include <fog_fragment>
 if(useNight){
 float l=texture2D(night,vMapXZ).r;
 gl_FragColor.rgb=mix(vec3(.009,.012,.022),gl_FragColor.rgb,l);
 }`,
        );
    };
  });
  const overlay = document.createElement("canvas");
  overlay.width = overlay.height = 320;
  const c = overlay.getContext("2d"),
    buf = c.createImageData(320, 320);
  function refresh(s, intro = false) {
    enabled.value = !intro;
    if (!intro && vision.refresh(s)) {
      tex.needsUpdate = true;
      for (let i = 0; i < vision.data.length; i++)
        buf.data[i * 4 + 3] = 255 - vision.data[i];
      c.putImageData(buf, 0, 0);
    }
  }
  return { vision, overlay, refresh };
}
