// One look definition for Full 3D and Retro. The game, the title, the seat builder,
// and the preview stills all build materials, sky, and lights from here.
import * as THREE from "../vendor/three/three.module.min.js";
import { applyPalette, SUN_DIR } from "./palette.js";

export const LOOK_KEY = "fpvjet.look.v1";

export const RETRO_PAL = [
  [0.05, 0.07, 0.12],
  [0.08, 0.14, 0.22],
  [0.12, 0.24, 0.36],
  [0.22, 0.42, 0.52],
  [0.38, 0.58, 0.62],
  [0.55, 0.72, 0.68],
  [0.14, 0.22, 0.12],
  [0.24, 0.36, 0.18],
  [0.34, 0.48, 0.22],
  [0.48, 0.58, 0.28],
  [0.38, 0.28, 0.16],
  [0.55, 0.4, 0.22],
  [0.72, 0.56, 0.32],
  [0.88, 0.74, 0.48],
  [0.42, 0.12, 0.1],
  [0.72, 0.28, 0.16],
  [0.92, 0.48, 0.22],
  [0.18, 0.16, 0.14],
  [0.32, 0.28, 0.24],
  [0.5, 0.46, 0.4],
  [0.78, 0.74, 0.66],
  [0.95, 0.92, 0.84],
];

export const BAYER = [
  0, 8, 2, 10,
  12, 4, 14, 6,
  3, 11, 1, 9,
  15, 7, 13, 5,
];

export const SHADOW = {
  ground: { cast: true, receive: true },
  prop: { cast: true, receive: true },
  lit: { cast: true, receive: true },
  canopy: { cast: true, receive: false },
  water: { cast: false, receive: true },
  cloud: { cast: false, receive: false },
  glass: { cast: false, receive: false },
  unlit: { cast: false, receive: false },
  none: { cast: false, receive: false },
};

const RETRO_CHROME = {
  "--ink": "#e8e0d0",
  "--brass": "#d4a84a",
  "--signal": "#d04830",
  "--field": "#0d1218",
  "--slate": "#243038",
  "--sand": "#c4a060",
  "--haze": "#8a6848",
};

let smoothOn = true;

export function loadLook() {
  try {
    return localStorage.getItem(LOOK_KEY) === "retro" ? "retro" : "full";
  } catch {
    return "full";
  }
}

export function saveLook(id) {
  try {
    localStorage.setItem(LOOK_KEY, id === "retro" ? "retro" : "full");
  } catch {
    /* private mode */
  }
}

export function setSmoothShading(on) {
  smoothOn = !!on;
}

export function applyLookChrome(id) {
  const root = document.documentElement;
  const retro = id === "retro";
  root.dataset.look = retro ? "retro" : "full";
  if (!retro) {
    applyPalette(root);
    return;
  }
  for (const [name, value] of Object.entries(RETRO_CHROME)) {
    root.style.setProperty(name, value);
  }
}

export function clearHex(id, mode) {
  if (mode === "creator") return id === "retro" ? 0x161410 : 0x243034;
  return id === "retro" ? 0x1a3050 : 0xb8c0c8;
}

export function createFog(id) {
  if (id === "retro") return null;
  return new THREE.Fog(0xb8c0c8, 280, 4200);
}

export function applyRenderer(renderer, id, opts = {}) {
  const full = id !== "retro";
  renderer.toneMapping = full ? THREE.ACESFilmicToneMapping : THREE.NoToneMapping;
  renderer.toneMappingExposure = full ? 1.12 : 1;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const shadows = full && opts.shadows !== false;
  renderer.shadowMap.enabled = shadows;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.needsUpdate = true;
}

export function createMaterials(id) {
  const retro = id === "retro";
  const cache = new Map();

  function make(role, opts = {}) {
    const key = role + JSON.stringify(opts);
    if (cache.has(key)) return cache.get(key);
    const color = opts.color != null ? new THREE.Color(opts.color) : new THREE.Color(0xffffff);
    const opacity = opts.opacity ?? 1;
    const vertex = !!opts.vertex;
    const tint = vertex ? new THREE.Color(0xffffff) : color;
    let mat;
    if (opts.basic) {
      mat = new THREE.MeshBasicMaterial({
        color: tint,
        vertexColors: vertex,
        transparent: opacity < 1,
        opacity,
        depthWrite: opacity >= 1,
      });
    } else if (retro) {
      mat = new THREE.MeshLambertMaterial({
        color: tint,
        vertexColors: vertex,
        transparent: opacity < 1,
        opacity,
        depthWrite: opacity >= 1,
      });
    } else {
      const emit = opts.emit || 0;
      mat = new THREE.MeshStandardMaterial({
        color: tint,
        vertexColors: vertex,
        roughness: opts.rough ?? 0.55,
        metalness: opts.metal ?? 0.12,
        emissive: emit ? color.clone() : new THREE.Color(0),
        emissiveIntensity: emit ? emit : 0,
        transparent: opacity < 1,
        opacity,
        depthWrite: opacity >= 1,
      });
    }
    cache.set(key, mat);
    return mat;
  }

  return {
    make,
    lit: make("lit", { vertex: true, rough: 0.46, metal: 0.28 }),
    prop: make("prop", { vertex: true, rough: 0.78, metal: 0.05 }),
    ground: make("ground", { vertex: true, rough: 0.94, metal: 0.02 }),
    water: make("water", { vertex: true, rough: 0.3, metal: 0.16 }),
    cloud: make("cloud", { vertex: true, rough: 0.96, metal: 0 }),
    canopy: make("canopy", { vertex: true, rough: 0.12, metal: 0.34 }),
    glass: make("glass", { vertex: true, rough: 0.16, metal: 0.4, opacity: 0.62 }),
    unlit: make("unlit", { vertex: true, basic: true }),
  };
}

const SKY_VERT = `
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const FULL_SKY_FRAG = `
  varying vec3 vDir;
  uniform vec3 uSun;
  void main() {
    float h = vDir.y;
    vec3 zen = vec3(0.08, 0.18, 0.32);
    vec3 high = vec3(0.35, 0.58, 0.72);
    vec3 hor = vec3(0.82, 0.72, 0.55);
    vec3 ground = vec3(0.42, 0.36, 0.28);
    vec3 col = mix(ground, hor, smoothstep(-0.35, 0.05, h));
    col = mix(col, high, smoothstep(0.05, 0.35, h));
    col = mix(col, zen, smoothstep(0.28, 0.85, h));
    float sunDisk = smoothstep(0.9982, 0.9996, dot(normalize(vDir), normalize(uSun)));
    col = mix(col, vec3(1.0, 0.9, 0.7), sunDisk);
    float sunGlow = pow(max(dot(normalize(vDir), normalize(uSun)), 0.0), 64.0) * 0.35;
    col += vec3(1.0, 0.82, 0.55) * sunGlow;
    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

// Band colors are the display swatches. Written as linear so the canvas encode
// (and the retro present pass) puts the same swatches on screen.
const RETRO_SKY_FRAG = `
  varying vec3 vDir;
  uniform vec3 uSun;
  vec3 srgbToLin(vec3 c) {
    return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c));
  }
  vec3 band(float h) {
    if (h < -0.05) return srgbToLin(vec3(0.04, 0.08, 0.12));
    if (h < 0.12) return srgbToLin(vec3(0.18, 0.32, 0.24));
    if (h < 0.28) return srgbToLin(vec3(0.12, 0.28, 0.42));
    if (h < 0.45) return srgbToLin(vec3(0.28, 0.52, 0.62));
    if (h < 0.62) return srgbToLin(vec3(0.55, 0.72, 0.68));
    if (h < 0.78) return srgbToLin(vec3(0.88, 0.78, 0.52));
    return srgbToLin(vec3(0.95, 0.88, 0.72));
  }
  void main() {
    float h = vDir.y;
    vec3 col = band(h);
    float sun = smoothstep(0.997, 0.9995, dot(normalize(vDir), normalize(uSun)));
    col = mix(col, srgbToLin(vec3(1.0, 0.86, 0.55)), sun);
    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }
`;

let sharedSkyGeo = null;

function skyGeometry() {
  if (!sharedSkyGeo) sharedSkyGeo = new THREE.SphereGeometry(6800, 32, 24);
  return sharedSkyGeo;
}

export function skyMaterial(id) {
  const sun = new THREE.Vector3().fromArray(SUN_DIR).normalize();
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    toneMapped: id !== "retro",
    uniforms: { uSun: { value: sun } },
    vertexShader: SKY_VERT,
    fragmentShader: id === "retro" ? RETRO_SKY_FRAG : FULL_SKY_FRAG,
  });
  return mat;
}

export function createSky(id) {
  const mesh = new THREE.Mesh(skyGeometry(), skyMaterial(id));
  mesh.frustumCulled = false;
  mesh.renderOrder = -2;
  return mesh;
}

export function createRig(id, opts = {}) {
  const group = new THREE.Group();
  const sun = new THREE.Vector3().fromArray(SUN_DIR).normalize();
  if (id === "retro") {
    group.add(new THREE.AmbientLight(0xb8c8d0, 0.55));
    const key = new THREE.DirectionalLight(0xfff0d8, 1.05);
    key.position.copy(sun).multiplyScalar(800);
    group.add(key);
    const fill = new THREE.DirectionalLight(0x88a8c8, 0.35);
    fill.position.set(-200, 120, 300);
    group.add(fill);
    return { group, key, sun, shadows: false };
  }
  group.add(new THREE.HemisphereLight(0xc8e0f0, 0x5a4838, 0.55));
  const key = new THREE.DirectionalLight(0xfff4e0, 1.35);
  const distance = opts.distance ?? 900;
  key.position.copy(sun).multiplyScalar(distance);
  const shadows = opts.shadows !== false;
  key.castShadow = shadows;
  const extent = opts.extent ?? 780;
  const map = opts.mapSize ?? 1024;
  key.shadow.mapSize.set(map, map);
  key.shadow.camera.near = 30;
  key.shadow.camera.far = distance + extent * 2.2;
  key.shadow.camera.left = -extent;
  key.shadow.camera.right = extent;
  key.shadow.camera.top = extent;
  key.shadow.camera.bottom = -extent;
  key.shadow.bias = opts.bias ?? -0.0004;
  key.shadow.normalBias = opts.normalBias ?? 0.25;
  key.shadow.camera.updateProjectionMatrix();
  group.add(key);
  group.add(key.target);
  return { group, key, sun, shadows, distance };
}

export function aimRig(rig, target) {
  if (!rig || !rig.shadows) return;
  const distance = rig.distance || 900;
  rig.key.position.copy(target).addScaledVector(rig.sun, distance);
  rig.key.target.position.copy(target);
  rig.key.target.updateMatrixWorld();
}

function weldSmooth(pos, nor) {
  const out = new Float32Array(nor.array.length);
  const buckets = new Map();
  const count = pos.count;
  for (let i = 0; i < count; i++) {
    const x = Math.round(pos.getX(i) * 10000);
    const y = Math.round(pos.getY(i) * 10000);
    const z = Math.round(pos.getZ(i) * 10000);
    const key = x + "," + y + "," + z;
    let b = buckets.get(key);
    if (!b) {
      b = { nx: 0, ny: 0, nz: 0, ids: [] };
      buckets.set(key, b);
    }
    b.nx += nor.getX(i);
    b.ny += nor.getY(i);
    b.nz += nor.getZ(i);
    b.ids.push(i);
  }
  for (const b of buckets.values()) {
    const len = Math.hypot(b.nx, b.ny, b.nz) || 1;
    const nx = b.nx / len;
    const ny = b.ny / len;
    const nz = b.nz / len;
    for (const i of b.ids) {
      out[i * 3] = nx;
      out[i * 3 + 1] = ny;
      out[i * 3 + 2] = nz;
    }
  }
  return out;
}

export function shadeGeometry(geo, smooth) {
  const pos = geo && geo.getAttribute("position");
  const nor = geo && geo.getAttribute("normal");
  if (!pos || !nor || !nor.array) return;
  if (!geo.userData.shadeReady) {
    geo.userData.flatArr = new Float32Array(nor.array);
    geo.userData.smoothArr = weldSmooth(pos, nor);
    geo.userData.shadeReady = true;
    geo.userData.shadeMode = "";
  }
  const mode = smooth ? "s" : "f";
  if (geo.userData.shadeMode === mode) return;
  const src = smooth ? geo.userData.smoothArr : geo.userData.flatArr;
  if (src.length !== nor.array.length) return;
  nor.array.set(src);
  nor.needsUpdate = true;
  geo.userData.shadeMode = mode;
}

export function shadeScene(root, smooth) {
  const seen = new Set();
  root.traverse((node) => {
    const geo = node.geometry;
    if (!geo || seen.has(geo)) return;
    seen.add(geo);
    shadeGeometry(geo, smooth);
  });
}

export function assignRole(mesh, role, shadow = SHADOW.none) {
  mesh.userData.role = role;
  mesh.castShadow = !!shadow.cast;
  mesh.receiveShadow = !!shadow.receive;
  if (mesh.geometry) shadeGeometry(mesh.geometry, smoothOn);
  return mesh;
}

export function bindMaterials(root, materials) {
  root.traverse((node) => {
    const role = node.userData && node.userData.role;
    if (!role || !materials[role] || !node.isMesh) return;
    node.material = materials[role];
  });
}

const PRESENT_VERT = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const PRESENT_FRAG = `
  precision highp float;
  varying vec2 vUv;
  uniform sampler2D tDiffuse;
  uniform vec2 uLow;
  uniform vec3 uPal[22];
  vec3 toSrgb(vec3 c) {
    return mix(c * 12.92, 1.055 * pow(max(c, 0.0), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
  }
  float bayer(vec2 p) {
    float x = mod(p.x, 4.0);
    float y = mod(p.y, 4.0);
    float v = 0.0;
    if (y < 1.0) v = x < 1.0 ? 0.0 : x < 2.0 ? 8.0 : x < 3.0 ? 2.0 : 10.0;
    else if (y < 2.0) v = x < 1.0 ? 12.0 : x < 2.0 ? 4.0 : x < 3.0 ? 14.0 : 6.0;
    else if (y < 3.0) v = x < 1.0 ? 3.0 : x < 2.0 ? 11.0 : x < 3.0 ? 1.0 : 9.0;
    else v = x < 1.0 ? 15.0 : x < 2.0 ? 7.0 : x < 3.0 ? 13.0 : 5.0;
    return (v + 0.5) / 16.0;
  }
  vec3 nearest(vec3 c) {
    float best = 1e9;
    vec3 pick = uPal[0];
    for (int i = 0; i < 22; i++) {
      vec3 d = uPal[i] - c;
      float dist = dot(d, d);
      if (dist < best) {
        best = dist;
        pick = uPal[i];
      }
    }
    return pick;
  }
  void main() {
    vec2 ip = floor(vUv * uLow);
    vec2 uv = (ip + 0.5) / uLow;
    vec3 col = toSrgb(texture2D(tDiffuse, uv).rgb);
    float t = bayer(ip) - 0.5;
    col = clamp(col + t * 0.09, 0.0, 1.0);
    gl_FragColor = vec4(nearest(col), 1.0);
  }
`;

export function createRetroPresent(renderer) {
  const target = new THREE.WebGLRenderTarget(320, 180, {
    depthBuffer: true,
    stencilBuffer: false,
    magFilter: THREE.NearestFilter,
    minFilter: THREE.NearestFilter,
    generateMipmaps: false,
  });
  target.texture.colorSpace = THREE.LinearSRGBColorSpace;
  const palette = RETRO_PAL.map((p) => new THREE.Vector3(p[0], p[1], p[2]));
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      tDiffuse: { value: target.texture },
      uLow: { value: new THREE.Vector2(320, 180) },
      uPal: { value: palette },
    },
    vertexShader: PRESENT_VERT,
    fragmentShader: PRESENT_FRAG,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
  const scene = new THREE.Scene();
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
  mesh.frustumCulled = false;
  scene.add(mesh);
  const camera = new THREE.Camera();
  return {
    render(world, worldCamera) {
      const bufW = renderer.domElement.width || 320;
      const bufH = renderer.domElement.height || 180;
      const lowW = Math.max(160, bufW >> 2);
      const lowH = Math.max(120, bufH >> 2);
      if (target.width !== lowW || target.height !== lowH) target.setSize(lowW, lowH);
      mat.uniforms.uLow.value.set(lowW, lowH);
      renderer.setRenderTarget(target);
      renderer.render(world, worldCamera);
      renderer.setRenderTarget(null);
      renderer.render(scene, camera);
    },
  };
}
