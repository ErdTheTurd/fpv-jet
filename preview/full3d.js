import * as THREE from "../vendor/three/three.module.min.js";
import { SUN_DIR } from "../js/palette.js";
import { drawDogfightHud } from "./hud.js";
import { applyShot, createStage, positionPreviewTiles, readShot } from "./stage.js";

const sun = new THREE.Vector3().fromArray(SUN_DIR).normalize();

function makeMaterial(cache) {
  return (name, opts = {}) => {
    const key = name + JSON.stringify(opts);
    if (cache.has(key)) return cache.get(key);
    const color = opts.color != null ? new THREE.Color(opts.color) : new THREE.Color(0xffffff);
    const mat = new THREE.MeshStandardMaterial({
      color,
      roughness: opts.rough ?? 0.55,
      metalness: opts.metal ?? 0.12,
      vertexColors: !!opts.vertex,
      emissive: opts.emit ? color.clone().multiplyScalar(opts.emit) : new THREE.Color(0),
      emissiveIntensity: opts.emit ? 1 : 0,
      transparent: (opts.opacity ?? 1) < 1,
      opacity: opts.opacity ?? 1,
    });
    cache.set(key, mat);
    return mat;
  };
}

function buildSky(scene) {
  const geo = new THREE.SphereGeometry(6500, 48, 32);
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
    `,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = -5;
  scene.add(mesh);
}

function addPanelLines(jet, color = 0x1a2224) {
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.7, metalness: 0.1 });
  const lines = [
    [0, 0.12, -2.2, 0.92, 0.01, 0.02],
    [0, 0.05, -0.5, 0.88, 0.01, 0.02],
    [0.28, 0.02, 1.2, 0.01, 0.55, 0.22],
    [-0.28, 0.02, 1.2, 0.01, 0.55, 0.22],
  ];
  for (const [x, y, z, sx, sy, sz] of lines) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat);
    m.position.set(x, y, z);
    jet.add(m);
  }
}

async function main() {
  const canvas = document.querySelector("#view");
  const hud = document.querySelector("#hud");
  const shot = readShot();
  const W = 1280;
  const H = 720;

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    preserveDrawingBuffer: true,
    failIfMajorPerformanceCaveat: false,
    powerPreference: "low-power",
  });
  renderer.setSize(W, H, false);
  renderer.setPixelRatio(1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  const heavy = shot === "dogfight";
  renderer.shadowMap.enabled = heavy;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const cache = new Map();
  const make = makeMaterial(cache);
  const stage = createStage(make, { smooth: true, sides: shot === "wide" ? 8 : 14 });
  const { scene, camera } = stage;

  scene.fog = new THREE.Fog(0xb8c0c8, 280, 4200);
  buildSky(scene);

  const hemi = new THREE.HemisphereLight(0xc8e0f0, 0x5a4838, 0.55);
  scene.add(hemi);
  const key = new THREE.DirectionalLight(0xfff4e0, 1.35);
  key.position.copy(sun.clone().multiplyScalar(1200));
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.camera.near = 40;
  key.shadow.camera.far = 2000;
  key.shadow.camera.left = -400;
  key.shadow.camera.right = 400;
  key.shadow.camera.top = 400;
  key.shadow.camera.bottom = -400;
  scene.add(key);

  addPanelLines(stage.playerMesh);
  addPanelLines(stage.enemyLead, 0x2a2018);
  addPanelLines(stage.enemyTrail, 0x2a2018);

  applyShot(stage, shot);
  if (shot !== "pilot") positionPreviewTiles(stage, stage.player.position.x, stage.player.position.z);
  camera.aspect = W / H;
  camera.updateProjectionMatrix();

  renderer.render(scene, camera);

  if (shot === "dogfight") {
    hud.width = W;
    hud.height = H;
    const hctx = hud.getContext("2d");
    await drawDogfightHud(hctx, W, H, { retro: false });
  } else {
    hud.width = 0;
    hud.height = 0;
  }

  window.__FPV_PREVIEW_READY = true;
}

main().catch((err) => {
  console.error(err);
  document.body.textContent = String(err);
});