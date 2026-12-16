import * as THREE from "../vendor/three/three.module.min.js";
import { applyRenderer, createFog, createMaterials, createRig, createSky } from "../js/style.js";
import { drawDogfightHud } from "./hud.js";
import { applyShot, createStage, positionPreviewTiles, readShot } from "./stage.js";

function addPanelLines(jet, make, color = 0x1a2224) {
  const mat = make("panel", { color, rough: 0.7, metal: 0.1 });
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

  const make = createMaterials("full").make;
  const stage = createStage(make, { smooth: true, sides: shot === "wide" ? 8 : 14 });
  const { scene, camera } = stage;

  scene.fog = createFog("full");
  scene.add(createSky("full"));
  const rig = createRig("full", {
    shadows: heavy,
    mapSize: 2048,
    extent: 400,
    distance: 1200,
  });
  scene.add(rig.group);
  applyRenderer(renderer, "full", { shadows: heavy });

  addPanelLines(stage.playerMesh, make);
  addPanelLines(stage.enemyLead, make, 0x2a2018);
  addPanelLines(stage.enemyTrail, make, 0x2a2018);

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