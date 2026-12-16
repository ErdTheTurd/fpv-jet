import * as THREE from "../vendor/three/three.module.min.js";
import { SUN_DIR } from "../js/palette.js";
import { drawDogfightHud } from "./hud.js";
import { applyShot, createStage, positionPreviewTiles, readShot } from "./stage.js";

const PAL = [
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

const BAYER = [
  0, 8, 2, 10,
  12, 4, 14, 6,
  3, 11, 1, 9,
  15, 7, 13, 5,
];

const IW = 320;
const IH = 240;
const SCALE = 4;

const sun = new THREE.Vector3().fromArray(SUN_DIR).normalize();

function makeMaterial() {
  const cache = new Map();
  return (name, opts = {}) => {
    const key = name + JSON.stringify(opts);
    if (cache.has(key)) return cache.get(key);
    const color = opts.color != null ? new THREE.Color(opts.color) : new THREE.Color(0xffffff);
    const mat = new THREE.MeshLambertMaterial({
      color,
      vertexColors: !!opts.vertex,
    });
    cache.set(key, mat);
    return mat;
  };
}

function addSky(scene) {
  const geo = new THREE.SphereGeometry(5000, 24, 16);
  const steps = [
    [0x0a1420, -0.5],
    [0x1a3050, 0.0],
    [0x3a6890, 0.22],
    [0x6a98b0, 0.4],
    [0xa8c8d8, 0.62],
    [0xe8d8b0, 0.85],
  ];
  const cols = steps.map((s) => new THREE.Color(s[0]));
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uSun: { value: sun },
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec3 vDir;
      uniform vec3 uSun;
      vec3 band(float h) {
        if (h < -0.05) return vec3(0.04, 0.08, 0.12);
        if (h < 0.12) return vec3(0.18, 0.32, 0.24);
        if (h < 0.28) return vec3(0.12, 0.28, 0.42);
        if (h < 0.45) return vec3(0.28, 0.52, 0.62);
        if (h < 0.62) return vec3(0.55, 0.72, 0.68);
        if (h < 0.78) return vec3(0.88, 0.78, 0.52);
        return vec3(0.95, 0.88, 0.72);
      }
      void main() {
        float h = vDir.y;
        vec3 col = band(h);
        float sun = smoothstep(0.997, 0.9995, dot(normalize(vDir), normalize(uSun)));
        col = mix(col, vec3(1.0, 0.86, 0.55), sun);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = -3;
  scene.add(mesh);
  return mesh;
}

function nearestPal(r, g, b, x, y) {
  const t = (BAYER[(y & 3) * 4 + (x & 3)] + 0.5) / 16 - 0.5;
  r = Math.min(1, Math.max(0, r + t * 0.09));
  g = Math.min(1, Math.max(0, g + t * 0.09));
  b = Math.min(1, Math.max(0, b + t * 0.09));
  let best = 1e9;
  let pick = PAL[0];
  for (const p of PAL) {
    const d = (p[0] - r) ** 2 + (p[1] - g) ** 2 + (p[2] - b) ** 2;
    if (d < best) {
      best = d;
      pick = p;
    }
  }
  return pick;
}

function ditherTo(ctx, pixels, w, h) {
  const out = ctx.createImageData(w * SCALE, h * SCALE);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const c = nearestPal(pixels[i] / 255, pixels[i + 1] / 255, pixels[i + 2] / 255, x, y);
      const R = (c[0] * 255) | 0;
      const G = (c[1] * 255) | 0;
      const B = (c[2] * 255) | 0;
      for (let sy = 0; sy < SCALE; sy++) {
        for (let sx = 0; sx < SCALE; sx++) {
          const o = ((y * SCALE + sy) * w * SCALE + (x * SCALE + sx)) * 4;
          out.data[o] = R;
          out.data[o + 1] = G;
          out.data[o + 2] = B;
          out.data[o + 3] = 255;
        }
      }
    }
  }
  ctx.putImageData(out, 0, 0);
}

async function main() {
  const canvas = document.querySelector("#view");
  const hud = document.querySelector("#hud");
  const shot = readShot();
  const glCanvas = document.createElement("canvas");

  const renderer = new THREE.WebGLRenderer({
    canvas: glCanvas,
    antialias: false,
    preserveDrawingBuffer: true,
    failIfMajorPerformanceCaveat: false,
    powerPreference: "low-power",
  });
  renderer.setSize(IW, IH, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setPixelRatio(1);

  const make = makeMaterial();
  const stage = createStage(make, { smooth: false, sides: 7 });
  const { scene, camera } = stage;
  addSky(scene);

  scene.add(new THREE.AmbientLight(0xb8c8d0, 0.55));
  const key = new THREE.DirectionalLight(0xfff0d8, 1.05);
  key.position.copy(sun.clone().multiplyScalar(800));
  scene.add(key);
  const fill = new THREE.DirectionalLight(0x88a8c8, 0.35);
  fill.position.set(-200, 120, 300);
  scene.add(fill);

  applyShot(stage, shot);
  if (shot !== "pilot") positionPreviewTiles(stage, stage.player.position.x, stage.player.position.z);
  camera.aspect = IW / IH;
  camera.updateProjectionMatrix();

  renderer.render(scene, camera);

  const pixels = new Uint8Array(IW * IH * 4);
  const gl = renderer.getContext();
  gl.readPixels(0, 0, IW, IH, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
  // WebGL origin is bottom-left; flip.
  const flipped = new Uint8Array(pixels.length);
  for (let y = 0; y < IH; y++) {
    const src = (IH - 1 - y) * IW * 4;
    flipped.set(pixels.subarray(src, src + IW * 4), y * IW * 4);
  }

  renderer.setSize(IW * SCALE, IH * SCALE, false);
  canvas.width = IW * SCALE;
  canvas.height = IH * SCALE;
  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingEnabled = false;
  ditherTo(ctx, flipped, IW, IH);

  if (shot === "dogfight") {
    hud.width = IW * SCALE;
    hud.height = IH * SCALE;
    const hctx = hud.getContext("2d");
    hctx.imageSmoothingEnabled = false;
    await drawDogfightHud(hctx, hud.width, hud.height, { retro: true });
    ctx.drawImage(hud, 0, 0);
  }

  window.__FPV_PREVIEW_READY = true;
}

main().catch((err) => {
  console.error(err);
  document.body.textContent = String(err);
});