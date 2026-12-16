import * as THREE from "../vendor/three/three.module.min.js";
import { BOX, CONE, CYL, Painter, compose } from "./geom.js";
import { PALETTE } from "./palette.js";
import { livery, sanitizePilot } from "./pilot.js";
import { SKIN, SUIT, VISOR } from "./palette.js";

export const EYE = new THREE.Vector3(0, 0.56, -1.62);

const WING_L = [-2.5, 0.0, 0.2, 4.4, 0.07, 1.4, 0, 0.36, -0.08];
const WING_R = [2.5, 0.0, 0.2, 4.4, 0.07, 1.4, 0, -0.36, 0.08];
const CAN_L = [-1.0, 0.14, -2.05, 1.5, 0.05, 0.46, 0, 0.42, 0];
const CAN_R = [1.0, 0.14, -2.05, 1.5, 0.05, 0.46, 0, -0.42, 0];

function put(painter, spec, color) {
  painter.add(BOX, compose(spec[0], spec[1], spec[2], spec[3], spec[4], spec[5], spec[6] || 0, spec[7] || 0, spec[8] || 0), color);
}

export function buildKite(pilot, view) {
  const { accent, nose } = livery(pilot);
  const lit = new Painter();
  const unlit = new Painter();
  const hull = PALETTE.hull;
  const deep = PALETTE.hullDeep;
  const slate = PALETTE.slate;

  if (view === "exterior") {
    put(lit, [0, -0.06, 0.25, 1.05, 0.74, 5.5], hull);
    put(lit, [0, 0.02, -2.55, 0.78, 0.52, 1.15], hull);
    put(lit, [0, 0.04, 3.15, 0.7, 0.58, 1.35], deep);
    put(lit, [0, -0.38, 0.4, 0.62, 0.18, 3.6], slate);
    lit.add(CONE, compose(0, 0.02, -3.7, 0.34, 1.25, 0.34, -Math.PI / 2, 0, Math.PI / 4), nose);
    put(lit, [0, 0.5, -1.05, 0.62, 0.32, 1.2], PALETTE.canopy);
    put(lit, [0, 0.68, -1.62, 0.68, 0.06, 0.06], slate);
    put(lit, [0, 0.66, -0.48, 0.66, 0.05, 0.05], slate);
    put(lit, [-0.62, -0.16, 1.05, 0.28, 0.36, 1.55], slate);
    put(lit, [0.62, -0.16, 1.05, 0.28, 0.36, 1.55], slate);
    lit.add(CYL, compose(0, -0.02, 4.05, 0.26, 0.46, 0.26, Math.PI / 2, 0, 0), slate);
    unlit.add(CYL, compose(0, -0.02, 4.32, 0.16, 0.18, 0.16, Math.PI / 2, 0, 0), PALETTE.signal);
    put(lit, [0, 1.05, 3.45, 0.07, 1.45, 1.15], hull);
    put(lit, [0, 1.55, 3.25, 0.09, 0.4, 0.42], accent);
    put(lit, [-1.15, 0.32, 3.7, 1.7, 0.06, 0.72, 0, 0.2, 0], deep);
    put(lit, [1.15, 0.32, 3.7, 1.7, 0.06, 0.72, 0, -0.2, 0], deep);
    put(lit, [0, -0.58, -1.7, 0.07, 0.36, 0.07], slate);
    put(lit, [-0.72, -0.58, 0.85, 0.07, 0.34, 0.07], slate);
    put(lit, [0.72, -0.58, 0.85, 0.07, 0.34, 0.07], slate);
    put(lit, [0, -0.78, -1.7, 0.1, 0.16, 0.24], PALETTE.rockDark);
    put(lit, [-0.72, -0.78, 0.85, 0.12, 0.16, 0.28], PALETTE.rockDark);
    put(lit, [0.72, -0.78, 0.85, 0.12, 0.16, 0.28], PALETTE.rockDark);
  } else {
    put(lit, [0, 0.18, -2.85, 0.34, 0.04, 1.35], nose);
    lit.add(CONE, compose(0, 0.18, -3.7, 0.16, 0.55, 0.16, -Math.PI / 2, 0, Math.PI / 4), nose);
    put(lit, [0, 0.95, -2.35, 0.62, 0.03, 0.03], slate);
    put(lit, [-0.58, 0.62, -2.35, 0.028, 0.16, 0.55], slate);
    put(lit, [0.58, 0.62, -2.35, 0.028, 0.16, 0.55], slate);
  }

  put(lit, WING_L, hull);
  put(lit, WING_R, hull);
  put(lit, [-2.15, 0.06, 0.05, 1.7, 0.03, 0.22, 0, 0.36, -0.08], accent);
  put(lit, [2.15, 0.06, 0.05, 1.7, 0.03, 0.22, 0, -0.36, 0.08], accent);
  put(lit, CAN_L, deep);
  put(lit, CAN_R, deep);
  unlit.add(BOX, compose(-4.35, 0.08, 0.7, 0.12, 0.1, 0.12), PALETTE.sea);
  unlit.add(BOX, compose(4.35, 0.08, 0.7, 0.12, 0.1, 0.12), PALETTE.signal);

  return { lit: lit.geometry(), unlit: unlit.geometry() };
}

export function kiteMeshes(pilot, view, mats) {
  const built = buildKite(pilot, view);
  const group = new THREE.Group();
  group.add(new THREE.Mesh(built.lit, mats.lit));
  group.add(new THREE.Mesh(built.unlit, mats.unlit));
  group.traverse((obj) => {
    obj.frustumCulled = false;
  });
  return group;
}

export function buildLancetGeos() {
  const lit = new Painter();
  const unlit = new Painter();
  const hull = PALETTE.enemy;
  const deep = PALETTE.enemyDeep;
  put(lit, [0, 0, 0.2, 0.82, 0.62, 6.3], hull);
  put(lit, [0, 0.06, -2.85, 0.58, 0.42, 1.2], deep);
  lit.add(CONE, compose(0, 0.02, -3.85, 0.26, 1.15, 0.26, -Math.PI / 2, 0, 0), PALETTE.signal);
  put(lit, [0, 0.38, -1.15, 0.48, 0.24, 1.15], PALETTE.canopy);
  put(lit, [-2.35, -0.08, 0.85, 4.1, 0.06, 1.15, 0, 0.62, -0.04], deep);
  put(lit, [2.35, -0.08, 0.85, 4.1, 0.06, 1.15, 0, -0.62, 0.04], deep);
  put(lit, [0, 0.42, 0.4, 0.16, 0.16, 3.2], hull);
  put(lit, [-0.48, 0.85, 3.15, 0.07, 1.15, 1.05], hull);
  put(lit, [0.48, 0.85, 3.15, 0.07, 1.15, 1.05], hull);
  put(lit, [-0.48, 1.25, 2.95, 0.09, 0.28, 0.32], PALETTE.brass);
  put(lit, [0.48, 1.25, 2.95, 0.09, 0.28, 0.32], PALETTE.brass);
  put(lit, [0, 0.1, 2.4, 1.5, 0.06, 0.7], deep);
  lit.add(CYL, compose(-0.22, 0, 3.55, 0.14, 0.28, 0.14, Math.PI / 2, 0, 0), PALETTE.field);
  lit.add(CYL, compose(0.22, 0, 3.55, 0.14, 0.28, 0.14, Math.PI / 2, 0, 0), PALETTE.field);
  unlit.add(BOX, compose(0, 0.02, -4.15, 0.1, 0.1, 0.18), PALETTE.signal);
  return { lit: lit.geometry(), unlit: unlit.geometry() };
}

export function buildPylon(mats) {
  const group = new THREE.Group();
  const base = new Painter();
  put(base, [0, 0.7, 0, 3.6, 1.4, 5], PALETTE.rockDark);
  put(base, [0, 1.65, -0.2, 1.5, 0.7, 1.6], PALETTE.slate);
  put(base, [0, 1.2, 2.15, 0.35, 0.28, 0.9], PALETTE.signal);
  put(base, [0, 2.15, 0, 0.28, 1.1, 0.28], PALETTE.slate);
  group.add(new THREE.Mesh(base.geometry(), mats.lit));
  const dish = new THREE.Group();
  const d = new Painter();
  d.add(CYL, compose(0, 0, 0, 1.15, 0.14, 1.15, Math.PI / 2, 0, 0), PALETTE.brass);
  d.add(BOX, compose(0, 0, 0.12, 0.28, 0.28, 0.1), PALETTE.signal);
  dish.add(new THREE.Mesh(d.geometry(), mats.lit));
  dish.position.set(0, 2.7, 0);
  group.add(dish);
  group.traverse((obj) => {
    obj.frustumCulled = false;
  });
  return { group, dish };
}

export function buildRig(pilot, mats) {
  const p = sanitizePilot(pilot);
  const skin = SKIN[p.skin].hex;
  const suit = SUIT[p.suit].hex;
  const visor = VISOR[p.visor].hex;
  const lit = new Painter();
  const unlit = new Painter();
  const group = new THREE.Group();

  put(lit, [0, -0.2, -0.42, 0.16, 0.012, 0.05], PALETTE.slate);
  unlit.add(BOX, compose(0.02, -0.19, -0.44, 0.04, 0.008, 0.008), PALETTE.signal);
  put(lit, [0, -0.175, -0.36, 0.01, 0.05, 0.01], PALETTE.rockDark);
  put(lit, [-0.07, -0.175, -0.36, 0.03, 0.016, 0.028], skin);
  put(lit, [0.055, -0.175, -0.36, 0.03, 0.016, 0.028], skin);
  put(lit, [-0.1, -0.185, -0.32, 0.035, 0.02, 0.04], suit);
  put(lit, [0.09, -0.185, -0.32, 0.035, 0.02, 0.04], suit);

  if (p.helmet === 2) {
    unlit.add(BOX, compose(0, 0.145, -0.34, 0.12, 0.008, 0.008), visor);
  } else {
    put(lit, [0, -0.155, -0.3, 0.18, 0.01, 0.01], PALETTE.slate);
    unlit.add(BOX, compose(0, -0.148, -0.3, 0.12, 0.006, 0.006), visor);
    if (p.helmet === 1) put(lit, [0, 0.15, -0.32, 0.016, 0.03, 0.012], PALETTE.slate);
  }

  group.add(new THREE.Mesh(lit.geometry(), mats.lit));
  group.add(new THREE.Mesh(unlit.geometry(), mats.unlit));
  group.traverse((obj) => {
    obj.frustumCulled = false;
  });
  return group;
}
