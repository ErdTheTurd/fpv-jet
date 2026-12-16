import * as THREE from "../vendor/three/three.module.min.js";
import { applyShot, createStage, readShot } from "./stage.js";

const canvas = document.getElementById("view");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
renderer.setSize(window.innerWidth, window.innerHeight, false);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.82;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.autoClear = false;

function makeMat(kind, opts = {}) {
  const mat = new THREE.MeshStandardMaterial({
    color: opts.color == null ? 0xffffff : opts.color,
    roughness: opts.rough == null ? 0.6 : opts.rough,
    metalness: opts.metal == null ? 0.08 : opts.metal,
    vertexColors: !!opts.vertex,
    emissive: opts.emit ? opts.color || 0xff6a2a : 0x000000,
    emissiveIntensity: opts.emit || 0,
    flatShading: kind === "wing" || kind === "block",
  });
  return mat;
}

const stage = createStage(makeMat, true);
const fog = new THREE.FogExp2(0xcbb892, 0.00028);
stage.scene.fog = fog;
stage.scene.background = new THREE.Color(0x87b4c4);

const sun = new THREE.DirectionalLight(0xfff1dc, 1.65);
sun.position.set(140, 220, 80);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.bias = -0.0004;
const hemi = new THREE.HemisphereLight(0x9ec4d4, 0x6a5434, 0.42);
stage.scene.add(sun, hemi);

const sky = new THREE.Mesh(new THREE.SphereGeometry(6000, 32, 24), new THREE.ShaderMaterial({
  side: THREE.BackSide,
  depthWrite: false,
  fog: false,
  uniforms: { uSun: { value: sun.position.clone().normalize() } },
  vertexShader: `varying vec3 vDir; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vDir = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
  fragmentShader: `
    uniform vec3 uSun;
    varying vec3 vDir;
    void main(){
      vec3 d = normalize(vDir);
      float h = clamp(d.y, -0.05, 1.0);
      vec3 ray = exp(-vec3(5.5, 12.2, 28.0) * (0.045 / (h + 0.12)));
      vec3 zen = vec3(0.10, 0.22, 0.42);
      vec3 sky = mix(vec3(0.93, 0.72, 0.48), mix(zen, ray, 0.65), smoothstep(0.0, 0.45, h));
      float sunDisk = pow(max(dot(d, normalize(uSun)), 0.0), 900.0);
      float glow = pow(max(dot(d, normalize(uSun)), 0.0), 8.0);
      sky += vec3(1.0, 0.85, 0.55) * sunDisk + vec3(1.0, 0.7, 0.4) * glow * 0.35;
      if (d.y < 0.0) sky = mix(sky, vec3(0.45, 0.36, 0.24), clamp(-d.y * 4.0, 0.0, 1.0));
      gl_FragColor = vec4(sky, 1.0);
    }
  `,
}));
stage.scene.add(sky);

const cloudMat = new THREE.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  uniforms: { uShade: { value: 1 } },
  vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
  fragmentShader: `
    varying vec3 vW;
    float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float noise(vec2 p){
      vec2 i = floor(p); vec2 f = fract(p);
      float a = hash(i); float b = hash(i + vec2(1.0, 0.0));
      float c = hash(i + vec2(0.0, 1.0)); float d = hash(i + vec2(1.0, 1.0));
      vec2 u = f * f * (3.0 - 2.0 * f);
      return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
    }
    void main(){
      float n = noise(vW.xz * 0.008) * 0.6 + noise(vW.xz * 0.02 + 4.0) * 0.4;
      if (n < 0.48) discard;
      float a = smoothstep(0.48, 0.72, n) * 0.55;
      vec3 col = mix(vec3(0.72, 0.7, 0.66), vec3(0.97, 0.95, 0.9), n);
      gl_FragColor = vec4(col, a);
    }
  `,
});
for (const c of stage.clouds) {
  for (let layer = 0; layer < 4; layer++) {
    const q = new THREE.Mesh(new THREE.PlaneGeometry(c.s * 2.2, c.s * 1.4), cloudMat);
    q.rotation.x = -Math.PI / 2;
    q.position.set(c.x + layer * 6, c.y + layer * 8, c.z - layer * 4);
    stage.flight.add(q);
  }
}

const rt = new THREE.WebGLRenderTarget(1, 1);
const blurTarget = new THREE.WebGLRenderTarget(1, 1);
const quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
  transparent: true,
  depthTest: false,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  uniforms: { tMap: { value: blurTarget.texture } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
  fragmentShader: `uniform sampler2D tMap; varying vec2 vUv; void main(){ gl_FragColor = texture2D(tMap, vUv); }`,
}));
const quadScene = new THREE.Scene();
quadScene.add(quad);
const blurMat = new THREE.ShaderMaterial({
  uniforms: {
    tMap: { value: rt.texture },
    uDir: { value: new THREE.Vector2(1, 0) },
  },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
  fragmentShader: `
    uniform sampler2D tMap; uniform vec2 uDir; varying vec2 vUv;
    void main(){
      vec2 px = uDir * 0.004;
      vec4 c = texture2D(tMap, vUv) * 0.4;
      c += texture2D(tMap, vUv + px * 1.5) * 0.2;
      c += texture2D(tMap, vUv - px * 1.5) * 0.2;
      c += texture2D(tMap, vUv + px * 3.0) * 0.1;
      c += texture2D(tMap, vUv - px * 3.0) * 0.1;
      gl_FragColor = c;
    }
  `,
});
const blurScene = new THREE.Scene();
const blurQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), blurMat);
blurScene.add(blurQuad);

function resize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  renderer.setSize(w, h, false);
  stage.camera.aspect = w / Math.max(1, h);
  stage.camera.updateProjectionMatrix();
  rt.setSize(Math.floor(w / 2), Math.floor(h / 2));
  blurTarget.setSize(Math.floor(w / 2), Math.floor(h / 2));
}
window.addEventListener("resize", resize);
resize();

function fitShadow() {
  const cam = sun.shadow.camera;
  cam.near = 20;
  cam.far = shot === "wide" ? 2200 : 500;
  const span = shot === "wide" ? 900 : 180;
  cam.left = -span;
  cam.right = span;
  cam.top = span;
  cam.bottom = -span;
  cam.updateProjectionMatrix();
  sun.target.position.copy(stage.camera.position);
  sun.target.position.add(stage.camera.getWorldDirection(new THREE.Vector3()).multiplyScalar(40));
  if (!sun.target.parent) stage.scene.add(sun.target);
  sun.position.copy(sun.target.position).add(new THREE.Vector3(140, 220, 80));
}

let shot = readShot();
function showShot(name) {
  shot = name;
  applyShot(stage, shot);
  sky.visible = shot !== "pilot";
  stage.scene.fog = shot === "pilot" ? null : fog;
  fitShadow();
  const label = document.getElementById("readout");
  label.textContent = shot === "pilot" ? "RED KITE" : shot === "wide" ? "COAST RANGE" : "186 M/S    ALT 66";
}
showShot(shot);
window.addEventListener("keydown", (e) => {
  if (e.key === "1") showShot("dogfight");
  if (e.key === "2") showShot("wide");
  if (e.key === "3") showShot("pilot");
});

function renderBloom() {
  const prev = stage.camera.layers.mask;
  renderer.setRenderTarget(rt);
  renderer.setClearColor(0x000000, 1);
  renderer.clear();
  stage.camera.layers.set(1);
  renderer.render(stage.scene, stage.camera);
  stage.camera.layers.mask = prev;
  blurMat.uniforms.tMap.value = rt.texture;
  blurMat.uniforms.uDir.value.set(1, 0);
  renderer.setRenderTarget(blurTarget);
  renderer.clear();
  renderer.render(blurScene, quadCam);
  blurMat.uniforms.tMap.value = blurTarget.texture;
  blurMat.uniforms.uDir.value.set(0, 1);
  renderer.setRenderTarget(rt);
  renderer.clear();
  renderer.render(blurScene, quadCam);
  quad.material.uniforms.tMap.value = rt.texture;
  renderer.setRenderTarget(null);
  renderer.render(quadScene, quadCam);
}

function frame() {
  renderer.setRenderTarget(null);
  renderer.setClearColor(0x87b4c4, 1);
  renderer.clear();
  renderer.render(stage.scene, stage.camera);
  renderBloom();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
window.__PREVIEW_READY = true;
