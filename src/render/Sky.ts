import * as THREE from 'three';
import { globalUniforms } from './GlobalUniforms';
import { IN_FALCON } from '../world/Region';

/** Direção (normalizada) para o sol: oeste-noroeste, ~49° de elevação (tarde de verão no Alasca). */
export const SUN_DIRECTION = new THREE.Vector3(-0.6, 0.78, -0.42).normalize();

export const SKY_COLORS = {
  zenith: new THREE.Color(0.21, 0.4, 0.72),
  horizon: new THREE.Color(0.66, 0.76, 0.86),
  ground: new THREE.Color(0.32, 0.36, 0.34),
};

/**
 * Reino do Falcão: fim de tarde — sol baixo a oeste (~25° de elevação), horizonte e névoa mais quentes.
 * Os vetores/cores são os mesmos objetos usados por referência em todos os materiais (mudança antes de
 * qualquer material ser criado).
 */
export const LATE_AFTERNOON = IN_FALCON;
if (LATE_AFTERNOON) {
  SUN_DIRECTION.set(-0.86, 0.42, -0.24).normalize();
  SKY_COLORS.zenith.setRGB(0.24, 0.39, 0.64);
  SKY_COLORS.horizon.setRGB(0.8, 0.76, 0.7);
}

/**
 * Clima dramático (Fúria Celestial): `storm` 0..1 escurece o céu e fecha as nuvens; `flash` 0..1
 * acende as nuvens (relâmpagos dentro delas). Compartilhado com a iluminação pelo jogo.
 */
export const skyMood = { storm: { value: 0 }, flash: { value: 0 }, center: { value: new THREE.Vector2() } };

/** Cúpula do céu procedural com gradiente atmosférico, brilho solar e nuvens esparsas. */
export function createSkyDome(radius = 1800): THREE.Mesh {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uSunDir: { value: SUN_DIRECTION },
      uZenith: { value: SKY_COLORS.zenith },
      uHorizon: { value: SKY_COLORS.horizon },
      uGround: { value: SKY_COLORS.ground },
      uNoise: globalUniforms.uNoise,
      uTime: globalUniforms.uTime,
      uStorm: skyMood.storm,
      uFlash: skyMood.flash,
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = position;
        vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_Position = p.xyww;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uSunDir; uniform vec3 uZenith; uniform vec3 uHorizon; uniform vec3 uGround;
      uniform sampler2D uNoise; uniform float uTime; uniform float uStorm; uniform float uFlash;
      varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir);
        float h = d.y;
        vec3 col = mix(uHorizon, uZenith, pow(clamp(h, 0.0, 1.0), 0.5));
        col = mix(col, uGround, smoothstep(0.0, -0.08, h));
        float sd = max(dot(d, uSunDir), 0.0);
        col += vec3(1.0, 0.92, 0.75) * (pow(sd, 6.0) * 0.18 + pow(sd, 64.0) * 0.4);
        col += vec3(1.0, 0.95, 0.85) * smoothstep(0.9993, 0.9997, sd) * 12.0;
        if (h > 0.0) {
          vec2 uv = d.xz / (h + 0.1) * 0.18 + vec2(uTime * 0.0018, uTime * 0.0009);
          float c = texture2D(uNoise, uv).b * 0.7 + texture2D(uNoise, uv * 3.3 + 0.2).r * 0.3;
          float cov = smoothstep(0.52, 0.72, c) * smoothstep(0.0, 0.12, h);
          float lit = smoothstep(0.45, 0.85, c);
          vec3 cloud = mix(vec3(0.58, 0.62, 0.68), vec3(1.05, 1.03, 1.0), lit);
          cloud += vec3(0.25, 0.2, 0.12) * pow(sd, 8.0);
          col = mix(col, cloud, cov * 0.92);
          if (uStorm > 0.001) {
            // nuvens de tempestade: cobertura fechada, base escura, clarões internos
            float c2 = texture2D(uNoise, uv * 0.7 + vec2(uTime * 0.01, 0.0)).g * 0.6 + c * 0.4;
            float sc = smoothstep(0.25, 0.6, c2) * smoothstep(-0.02, 0.1, h);
            vec3 storm = mix(vec3(0.12, 0.13, 0.17), vec3(0.3, 0.32, 0.38), c2);
            storm += vec3(0.55, 0.65, 1.0) * uFlash * (0.4 + c2) * 1.6;
            col = mix(col, storm, uStorm * mix(0.75, 1.0, sc));
          }
        } else col *= 1.0 - 0.6 * uStorm;
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 48, 24), mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = -1000;
  mesh.name = 'sky';
  return mesh;
}

/** Gera o mapa de ambiente (IBL) a partir do céu, para iluminação difusa/especular indireta. */
export function createEnvironment(renderer: THREE.WebGLRenderer): THREE.Texture {
  const scene = new THREE.Scene();
  const sky = createSkyDome(100);
  (sky.material as THREE.ShaderMaterial).toneMapped = false;
  scene.add(sky);
  // "chão" escuro esverdeado para luz refletida do solo
  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(90, 32).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(0.11, 0.13, 0.08) }),
  );
  ground.position.y = -2;
  scene.add(ground);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const rt = pmrem.fromScene(scene, 0.02);
  pmrem.dispose();
  return rt.texture;
}
