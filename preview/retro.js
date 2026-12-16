import * as THREE from "../vendor/three/three.module.min.js";
import { loft } from "./build.js";
import { applyShot, createStage, readShot } from "./stage.js";

const PAL = [
  [0.10, 0.07, 0.05],
  [0.18, 0.13, 0.09],
  [0.29, 0.22, 0.14],
  [0.45, 0.32, 0.18],
  [0.62, 0.46, 0.24],
  [0.78, 0.62, 0.36],
  [0.89, 0.78, 0.55],
  [0.95, 0.90, 0.78],
  [0.08, 0.16, 0.18],
  [0.12, 0.28, 0.32],
  [0.20, 0.42, 0.46],
  [0.45, 0.66, 0.62],
  [0.42, 0.14, 0.10],
  [0.70, 0.28, 0.14],
  [0.86, 0.48, 0.20],
  [0.93, 0.72, 0.32],
  [0.12, 0.16, 0.12],
  [0.24, 0.32, 0.22],
  [0.40, 0.48, 0.30],
  [0.16, 0.18, 0.20],
  [0.28, 0.32, 0.34],
  [0.55, 0.56, 0.54],
  [0.78, 0.76, 0.70],
  [0.05, 0.06, 0.07],
];

const VERT = `
uniform float uTime;
uniform vec3 uColor;
varying vec3 vCol;
varying vec3 vWorld;
varying vec3 vNorm;
void main() {
  vec3 p = position;
  p += normal * sin(position.y * 3.0 + uTime) * 0.012;
  vec4 w = modelMatrix * vec4(p, 1.0);
  vWorld = w.xyz;
  vNorm = normalize(mat3(modelMatrix) * normal);
  #ifdef USE_COLOR
    vCol = color;
  #else
    vCol = uColor;
  #endif
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}
`;

const FRAG = `
uniform vec3 uSun;
uniform vec3 uFog;
uniform float uFogNear;
uniform float uFogFar;
uniform sampler2D uBayer;
uniform sampler2D uPal;
varying vec3 vCol;
varying vec3 vWorld;
varying vec3 vNorm;
vec3 snap(vec3 c) {
  float best = 100.0;
  vec3 pick = c;
  for (int i = 0; i < 24; i++) {
    vec3 p = texture2D(uPal, vec2((float(i) + 0.5) / 24.0, 0.5)).rgb;
    float d = dot(c - p, c - p);
    if (d < best) { best = d; pick = p; }
  }
  return pick;
}
void main() {
  float ndl = dot(normalize(vNorm), uSun);
  float shade = 0.42 + 0.7 * clamp(ndl * 0.5 + 0.5, 0.0, 1.0);
  vec3 lit = vCol * shade;
  float fog = clamp((length(vWorld - cameraPosition) - uFogNear) / (uFogFar - uFogNear), 0.0, 1.0);
  lit = mix(lit, uFog, fog);
  float d = texture2D(uBayer, gl_FragCoord.xy / 4.0).r - 0.5;
  lit += d * 0.16;
  gl_FragColor = vec4(snap(clamp(lit, 0.0, 1.0)), 1.0);
}
`;

function palTexture() {
  const data = new Uint8Array(24 * 4);
  PAL.forEach((c, i) => {
    data[i * 4] = Math.round(c[0] * 255);
    data[i * 4 + 1] = Math.round(c[1] * 255);
    data[i * 4 + 2] = Math.round(c[2] * 255);
    data[i * 4 + 3] = 255;
  });
  const tex = new THREE.DataTexture(data, 24, 1, THREE.RGBAFormat);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.colorSpace = THREE.LinearSRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function bayerTexture() {
  const B = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  const data = new Uint8Array(16);
  for (let i = 0; i < 16; i++) data[i] = Math.round((B[i] / 15) * 255);
  const tex = new THREE.DataTexture(data, 4, 4, THREE.RedFormat);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.LinearSRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

const bayer = bayerTexture();
const pal = palTexture();
const sun = new THREE.Vector3(0.45, 0.75, 0.25).normalize();

function makeMat(kind, opts = {}) {
  const color = new THREE.Color(opts.color == null ? 0xffffff : opts.color);
  return new THREE.ShaderMaterial({
    uniforms: {
      uSun: { value: sun },
      uFog: { value: new THREE.Color(0xc6a56a) },
      uFogNear: { value: 160 },
      uFogFar: { value: 2800 },
      uBayer: { value: bayer },
      uPal: { value: pal },
      uTime: { value: 0 },
      uColor: { value: color },
    },
    vertexShader: VERT,
    fragmentShader: FRAG,
    vertexColors: !!opts.vertex,
  });
}

const GLYPH = {
  A: ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
  B: ["11110", "10001", "11110", "10001", "10001", "10001", "11110"],
  C: ["01111", "10000", "10000", "10000", "10000", "10000", "01111"],
  D: ["11110", "10001", "10001", "10001", "10001", "10001", "11110"],
  E: ["11111", "10000", "11110", "10000", "10000", "10000", "11111"],
  F: ["11111", "10000", "11110", "10000", "10000", "10000", "10000"],
  G: ["01111", "10000", "10000", "10111", "10001", "10001", "01111"],
  H: ["10001", "10001", "11111", "10001", "10001", "10001", "10001"],
  I: ["11111", "00100", "00100", "00100", "00100", "00100", "11111"],
  K: ["10001", "10010", "10100", "11000", "10100", "10010", "10001"],
  L: ["10000", "10000", "10000", "10000", "10000", "10000", "11111"],
  M: ["10001", "11011", "10101", "10001", "10001", "10001", "10001"],
  N: ["10001", "11001", "10101", "10011", "10001", "10001", "10001"],
  O: ["01110", "10001", "10001", "10001", "10001", "10001", "01110"],
  P: ["11110", "10001", "10001", "11110", "10000", "10000", "10000"],
  R: ["11110", "10001", "10001", "11110", "10100", "10010", "10001"],
  S: ["01111", "10000", "10000", "01110", "00001", "00001", "11110"],
  T: ["11111", "00100", "00100", "00100", "00100", "00100", "00100"],
  U: ["10001", "10001", "10001", "10001", "10001", "10001", "01110"],
  W: ["10001", "10001", "10001", "10101", "10101", "10101", "01010"],
  "0": ["01110", "10001", "10011", "10101", "11001", "10001", "01110"],
  "1": ["00100", "01100", "00100", "00100", "00100", "00100", "01110"],
  "2": ["01110", "10001", "00001", "00010", "00100", "01000", "11111"],
  "3": ["11110", "00001", "00001", "01110", "00001", "00001", "11110"],
  "4": ["00010", "00110", "01010", "10010", "11111", "00010", "00010"],
  "5": ["11111", "10000", "11110", "00001", "00001", "10001", "01110"],
  "6": ["00110", "01000", "10000", "11110", "10001", "10001", "01110"],
  "7": ["11111", "00001", "00010", "00100", "01000", "01000", "01000"],
  "8": ["01110", "10001", "10001", "01110", "10001", "10001", "01110"],
  "9": ["01110", "10001", "10001", "01111", "00001", "00010", "01100"],
  " ": ["00000", "00000", "00000", "00000", "00000", "00000", "00000"],
  "/": ["00001", "00010", "00010", "00100", "01000", "01000", "10000"],
  "-": ["00000", "00000", "00000", "11111", "00000", "00000", "00000"],
};

function blit(ctx, text, x, y, scale, rgb) {
  ctx.fillStyle = rgb;
  let cx = x;
  for (const ch of text) {
    const rows = GLYPH[ch] || GLYPH[" "];
    for (let row = 0; row < rows.length; row++) {
      for (let col = 0; col < rows[row].length; col++) {
        if (rows[row][col] === "1") ctx.fillRect(cx + col * scale, y + row * scale, scale, scale);
      }
    }
    cx += 6 * scale;
  }
}

const W = 360;
const H = 216;
const canvas = document.getElementById("view");
const hud = document.getElementById("hud");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false });
renderer.setSize(W, H, false);
renderer.setPixelRatio(1);
renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
renderer.setClearColor(0x8a6238, 1);

const stage = createStage(makeMat, false);
const skyGeo = new THREE.SphereGeometry(4200, 12, 8);
const skyPos = skyGeo.attributes.position;
const skyCol = new Float32Array(skyPos.count * 3);
for (let i = 0; i < skyPos.count; i++) {
  const y = skyPos.getY(i);
  const t = Math.max(0, Math.min(1, y / 4200 + 0.15));
  skyCol[i * 3] = 0.55 + t * 0.1;
  skyCol[i * 3 + 1] = 0.4 + t * 0.15;
  skyCol[i * 3 + 2] = 0.22 + t * 0.2;
}
skyGeo.setAttribute("color", new THREE.BufferAttribute(skyCol, 3));
const sky = new THREE.Mesh(skyGeo, makeMat("sky", { vertex: true }));
sky.material.side = THREE.BackSide;
stage.scene.add(sky);
const cloudMat = makeMat("cloud", { color: 0xe4dccb });
for (const c of stage.clouds) {
  const mesh = new THREE.Mesh(loft([
    { x: 0, y: 0, z: -c.s, rx: c.s * 0.35, ry: c.s * 0.12 },
    { x: 0, y: c.s * 0.08, z: 0, rx: c.s, ry: c.s * 0.28 },
    { x: c.s * 0.2, y: 0, z: c.s * 0.7, rx: c.s * 0.3, ry: c.s * 0.1 },
  ], 5, "z"), cloudMat);
  mesh.position.set(c.x, c.y, c.z);
  stage.flight.add(mesh);
}

let shot = readShot();
applyShot(stage, shot);
window.addEventListener("keydown", (e) => {
  if (e.key === "1") shot = "dogfight";
  if (e.key === "2") shot = "wide";
  if (e.key === "3") shot = "pilot";
  applyShot(stage, shot);
});

const ctx = hud.getContext("2d");
hud.width = W;
hud.height = H;

function drawHud() {
  ctx.clearRect(0, 0, W, H);
  const ink = "#f2e6cf";
  const rust = "#e08a32";
  if (shot === "pilot") {
    blit(ctx, "RED KITE", 8, 8, 2, ink);
    blit(ctx, "SEAT", 8, 28, 2, rust);
    return;
  }
  if (shot === "wide") {
    blit(ctx, "COAST RANGE", 8, 8, 2, ink);
    blit(ctx, "HARBOR  TOWN  CANYON", 8, 28, 1, rust);
    return;
  }
  blit(ctx, "SPD 186", 6, 6, 2, ink);
  blit(ctx, "ALT 066", 6, 26, 2, ink);
  blit(ctx, "GUN 36", 6, H - 22, 2, ink);
  blit(ctx, "MSL 4", W - 70, H - 22, 2, rust);
  ctx.strokeStyle = ink;
  ctx.strokeRect(W / 2 - 8, H / 2 - 6, 16, 12);
  ctx.fillStyle = rust;
  ctx.fillRect(W / 2 - 1, H / 2 - 1, 2, 2);
}

function frame(t) {
  stage.scene.traverse((obj) => {
    if (obj.material && obj.material.uniforms && obj.material.uniforms.uTime) obj.material.uniforms.uTime.value = t * 0.001;
  });
  renderer.render(stage.scene, stage.camera);
  drawHud();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
window.__PREVIEW_READY = true;
