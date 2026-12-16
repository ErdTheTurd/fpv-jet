import * as THREE from "../vendor/three/three.module.min.js";
import { PALETTE, SUN_DIR } from "./palette.js";

const VERT = `
  attribute vec3 color;
  varying vec3 vColor;
  varying vec3 vNormal;
  varying float vDist;
  void main() {
    vColor = color;
    vNormal = normalize(mat3(modelMatrix) * normal);
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vDist = length(mv.xyz);
    gl_Position = projectionMatrix * mv;
  }
`;

const FRAG = `
  varying vec3 vColor;
  varying vec3 vNormal;
  varying float vDist;
  uniform vec3 uSun;
  uniform vec3 uFog;
  uniform float uFogNear;
  uniform float uFogFar;
  uniform float uEmit;
  uniform float uOpacity;
  void main() {
    vec3 n = normalize(vNormal);
    float ndl = dot(n, normalize(uSun));
    float wrap = clamp(ndl * 0.72 + 0.28, 0.0, 1.0);
    float shade = mix(0.46 + wrap * 0.62, 1.0, uEmit);
    vec3 col = vColor * shade;
    float fog = smoothstep(uFogNear, uFogFar, vDist);
    col = mix(col, uFog, fog);
    gl_FragColor = vec4(col, uOpacity);
    #include <colorspace_fragment>
  }
`;

const SKY_VERT = `
  varying vec3 vDir;
  void main() {
    vDir = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SKY_FRAG = `
  varying vec3 vDir;
  uniform vec3 uZenith;
  uniform vec3 uHigh;
  uniform vec3 uHorizon;
  uniform vec3 uGround;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  void main() {
    vec3 dir = normalize(vDir);
    float h = dir.y;
    vec3 col = mix(uGround, uHorizon, smoothstep(-0.45, 0.0, h));
    col = mix(col, uHigh, smoothstep(0.0, 0.22, h));
    col = mix(col, uZenith, smoothstep(0.16, 0.78, h));
    float sun = smoothstep(0.9972, 0.9992, dot(dir, normalize(uSunDir)));
    col = mix(col, uSunColor, sun);
    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }
`;

export function createMaterials() {
  const sun = new THREE.Vector3().fromArray(SUN_DIR).normalize();
  const shared = {
    uSun: { value: sun },
    uFog: { value: new THREE.Color(PALETTE.skyHorizon) },
    uFogNear: { value: 180 },
    uFogFar: { value: 1450 },
  };
  function make(opacity, emit) {
    return new THREE.ShaderMaterial({
      uniforms: {
        uSun: shared.uSun,
        uFog: shared.uFog,
        uFogNear: shared.uFogNear,
        uFogFar: shared.uFogFar,
        uEmit: { value: emit },
        uOpacity: { value: opacity },
      },
      vertexShader: VERT,
      fragmentShader: FRAG,
      transparent: opacity < 1,
      depthWrite: opacity >= 1,
      toneMapped: false,
    });
  }
  return {
    lit: make(1, 0),
    unlit: make(1, 1),
    glass: make(0.58, 0.35),
    shared,
  };
}

export function createSky() {
  const sun = new THREE.Vector3().fromArray(SUN_DIR).normalize();
  const geo = new THREE.SphereGeometry(6800, 48, 32);
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uZenith: { value: new THREE.Color(PALETTE.skyZenith) },
      uHigh: { value: new THREE.Color(PALETTE.skyHigh) },
      uHorizon: { value: new THREE.Color(PALETTE.skyHorizon) },
      uGround: { value: new THREE.Color(PALETTE.sandDeep) },
      uSunDir: { value: sun },
      uSunColor: { value: new THREE.Color(PALETTE.sun) },
    },
    vertexShader: SKY_VERT,
    fragmentShader: SKY_FRAG,
    side: THREE.BackSide,
    depthWrite: false,
    toneMapped: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = -2;
  return mesh;
}
