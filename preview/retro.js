import * as THREE from "../vendor/three/three.module.min.js";
import { applyRenderer, BAYER, createMaterials, createRig, createSky, RETRO_PAL } from "../js/style.js";
import { drawDogfightHud } from "./hud.js";
import { applyShot, createStage, positionPreviewTiles, readShot } from "./stage.js";

const IW = 320;
const IH = 240;
const SCALE = 4;

function nearestPal(r, g, b, x, y) {
  const t = (BAYER[(y & 3) * 4 + (x & 3)] + 0.5) / 16 - 0.5;
  r = Math.min(1, Math.max(0, r + t * 0.09));
  g = Math.min(1, Math.max(0, g + t * 0.09));
  b = Math.min(1, Math.max(0, b + t * 0.09));
  let best = 1e9;
  let pick = RETRO_PAL[0];
  for (const p of RETRO_PAL) {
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

  const make = createMaterials("retro").make;
  const stage = createStage(make, { smooth: false, sides: 7 });
  const { scene, camera } = stage;
  scene.add(createSky("retro"));
  scene.add(createRig("retro").group);
  applyRenderer(renderer, "retro");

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