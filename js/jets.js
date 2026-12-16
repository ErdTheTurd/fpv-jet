import * as THREE from "../vendor/three/three.module.min.js";
import { BOX, CYL, Painter, compose } from "./geom.js";
import { PALETTE, SKIN, SUIT, VISOR } from "./palette.js";
import { livery, sanitizePilot } from "./pilot.js";

export const EYE = new THREE.Vector3(0, 0.78, -0.95);

function put(painter, spec, color) {
  painter.add(BOX, compose(spec[0], spec[1], spec[2], spec[3], spec[4], spec[5], spec[6] || 0, spec[7] || 0, spec[8] || 0), color);
}

function wing(painter, side, color, accent) {
  const s = side;
  painter.loft([
    { x: s * 0.42, y: 0.02, z: -0.2, ry: 0.028, rz: 0.62 },
    { x: s * 1.7, y: 0.05, z: 0.2, ry: 0.02, rz: 0.4 },
    { x: s * 3.2, y: 0.08, z: 0.7, ry: 0.014, rz: 0.18 },
    { x: s * 4.15, y: 0.1, z: 0.95, ry: 0.008, rz: 0.05 },
  ], 4, color, true, "x");
  painter.loft([
    { x: s * 1.4, y: 0.06, z: 0.05, ry: 0.01, rz: 0.12 },
    { x: s * 2.7, y: 0.075, z: 0.4, ry: 0.008, rz: 0.07 },
  ], 4, accent, false, "x");
}

export function buildKite(pilot, view) {
  const { accent, nose } = livery(pilot);
  const lit = new Painter();
  const unlit = new Painter();
  const hull = PALETTE.hull;
  const deep = PALETTE.hullDeep;

  if (view === "exterior") {
    lit.loft([
      { x: 0, y: 0.05, z: -4.15, rx: 0.02, ry: 0.02 },
      { x: 0, y: 0.06, z: -3.35, rx: 0.16, ry: 0.14 },
      { x: 0, y: 0.08, z: -2.2, rx: 0.32, ry: 0.26 },
      { x: 0, y: 0.06, z: -0.4, rx: 0.46, ry: 0.34 },
      { x: 0, y: 0.02, z: 1.6, rx: 0.42, ry: 0.32 },
      { x: 0, y: 0.04, z: 3.3, rx: 0.26, ry: 0.24 },
      { x: 0, y: 0.02, z: 4.25, rx: 0.16, ry: 0.15 },
    ], 8, hull, true, "z");
    lit.loft([
      { x: 0, y: 0.08, z: -3.5, rx: 0.1, ry: 0.08 },
      { x: 0, y: 0.1, z: -2.6, rx: 0.05, ry: 0.04 },
    ], 6, nose, true, "z");
    lit.loft([
      { x: 0, y: 0.42, z: -1.7, rx: 0.16, ry: 0.22 },
      { x: 0, y: 0.5, z: -1.05, rx: 0.28, ry: 0.32 },
      { x: 0, y: 0.4, z: -0.35, rx: 0.2, ry: 0.16 },
    ], 6, PALETTE.canopy, true, "z");
    wing(lit, -1, hull, accent);
    wing(lit, 1, hull, accent);
    lit.loft([
      { x: -0.2, y: 0.16, z: -2.15, ry: 0.012, rz: 0.14 },
      { x: -0.95, y: 0.18, z: -1.85, ry: 0.008, rz: 0.08 },
    ], 4, deep, true, "x");
    lit.loft([
      { x: 0.2, y: 0.16, z: -2.15, ry: 0.012, rz: 0.14 },
      { x: 0.95, y: 0.18, z: -1.85, ry: 0.008, rz: 0.08 },
    ], 4, deep, true, "x");
    lit.loft([
      { x: 0, y: 0.55, z: 3.15, rx: 0.03, ry: 0.28 },
      { x: 0, y: 1.15, z: 3.45, rx: 0.025, ry: 0.42 },
      { x: 0, y: 1.55, z: 3.7, rx: 0.015, ry: 0.12 },
    ], 4, hull, true, "y");
    lit.add(BOX, compose(0, 1.35, 3.35, 0.05, 0.28, 0.22), accent);
    lit.loft([
      { x: 0, y: 0.28, z: 3.55, rx: 0.05, ry: 0.12 },
      { x: -1.15, y: 0.32, z: 3.85, rx: 0.02, ry: 0.28 },
    ], 4, deep, true, "z");
    lit.loft([
      { x: 0, y: 0.28, z: 3.55, rx: 0.05, ry: 0.12 },
      { x: 1.15, y: 0.32, z: 3.85, rx: 0.02, ry: 0.28 },
    ], 4, deep, true, "z");
    lit.add(CYL, compose(-0.55, -0.05, 1.15, 0.16, 0.9, 0.22, 0, 0, Math.PI / 2), PALETTE.slate);
    lit.add(CYL, compose(0.55, -0.05, 1.15, 0.16, 0.9, 0.22, 0, 0, Math.PI / 2), PALETTE.slate);
    lit.add(CYL, compose(0, 0.0, 4.15, 0.18, 0.42, 0.18, Math.PI / 2, 0, 0), PALETTE.slate);
    unlit.add(CYL, compose(0, 0.0, 4.38, 0.1, 0.16, 0.1, Math.PI / 2, 0, 0), PALETTE.signal);
    put(lit, [0, -0.55, -1.55, 0.06, 0.32, 0.06], PALETTE.slate);
    put(lit, [-0.7, -0.52, 0.7, 0.06, 0.28, 0.06], PALETTE.slate);
    put(lit, [0.7, -0.52, 0.7, 0.06, 0.28, 0.06], PALETTE.slate);
    put(lit, [0, -0.74, -1.55, 0.09, 0.14, 0.2], PALETTE.rockDark);
    put(lit, [-0.7, -0.7, 0.7, 0.1, 0.14, 0.24], PALETTE.rockDark);
    put(lit, [0.7, -0.7, 0.7, 0.1, 0.14, 0.24], PALETTE.rockDark);
    unlit.add(BOX, compose(-4.05, 0.12, 0.9, 0.08, 0.06, 0.08), PALETTE.sea);
    unlit.add(BOX, compose(4.05, 0.12, 0.9, 0.08, 0.06, 0.08), PALETTE.signal);
  } else {
    // Only the deck and nose, kept below the sight line. Wings stay on the exterior mesh.
    lit.loft([
      { x: 0, y: 0.1, z: -1.7, rx: 0.1, ry: 0.035 },
      { x: 0, y: 0.08, z: -2.5, rx: 0.08, ry: 0.03 },
      { x: 0, y: 0.05, z: -3.4, rx: 0.04, ry: 0.02 },
      { x: 0, y: 0.03, z: -4.1, rx: 0.01, ry: 0.008 },
    ], 6, nose, true, "z");
    lit.loft([
      { x: 0, y: 0.12, z: -2.2, rx: 0.02, ry: 0.012 },
      { x: 0, y: 0.07, z: -3.2, rx: 0.012, ry: 0.008 },
    ], 4, PALETTE.field, true, "z");
    lit.loft([
      { x: -0.2, y: 0.2, z: -1.7, rx: 0.02, ry: 0.08 },
      { x: -0.55, y: 0.16, z: -2.15, rx: 0.015, ry: 0.1 },
    ], 4, PALETTE.slate, true, "z");
    lit.loft([
      { x: 0.2, y: 0.2, z: -1.7, rx: 0.02, ry: 0.08 },
      { x: 0.55, y: 0.16, z: -2.15, rx: 0.015, ry: 0.1 },
    ], 4, PALETTE.slate, true, "z");
  }

  return { lit: lit.geometry(), unlit: unlit.geometry() };
}

export function kiteMeshes(pilot, view, mats) {
  const built = buildKite(pilot, view);
  const group = new THREE.Group();
  if (built.lit.getAttribute("position").count) group.add(new THREE.Mesh(built.lit, mats.lit));
  if (built.unlit.getAttribute("position").count) group.add(new THREE.Mesh(built.unlit, mats.unlit));
  group.traverse((obj) => {
    obj.frustumCulled = false;
  });
  return group;
}

export function buildLancetGeos() {
  const lit = new Painter();
  const unlit = new Painter();
  lit.loft([
    { x: 0, y: 0.02, z: -4.3, rx: 0.02, ry: 0.02 },
    { x: 0, y: 0.04, z: -3.3, rx: 0.14, ry: 0.1 },
    { x: 0, y: 0.02, z: -1.2, rx: 0.28, ry: 0.2 },
    { x: 0, y: 0.0, z: 1.4, rx: 0.32, ry: 0.22 },
    { x: 0, y: 0.02, z: 3.4, rx: 0.16, ry: 0.14 },
  ], 8, PALETTE.enemy, true, "z");
  lit.loft([
    { x: 0, y: 0.05, z: -3.6, rx: 0.06, ry: 0.04 },
    { x: 0, y: 0.06, z: -4.15, rx: 0.015, ry: 0.012 },
  ], 5, PALETTE.signal, true, "z");
  lit.loft([
    { x: 0, y: 0.28, z: -1.55, rx: 0.1, ry: 0.16 },
    { x: 0, y: 0.34, z: -0.7, rx: 0.16, ry: 0.2 },
    { x: 0, y: 0.22, z: 0.05, rx: 0.08, ry: 0.08 },
  ], 5, PALETTE.canopy, true, "z");
  for (const side of [-1, 1]) {
    lit.loft([
      { x: side * 0.28, y: -0.02, z: -0.15, ry: 0.02, rz: 0.48 },
      { x: side * 1.55, y: -0.03, z: 0.55, ry: 0.014, rz: 0.28 },
      { x: side * 3.1, y: 0.0, z: 1.45, ry: 0.008, rz: 0.07 },
    ], 4, PALETTE.enemyDeep, true, "x");
    lit.loft([
      { x: side * 0.42, y: 0.35, z: 2.7, rx: 0.02, ry: 0.16 },
      { x: side * 0.7, y: 1.15, z: 3.15, rx: 0.016, ry: 0.38 },
      { x: side * 0.82, y: 1.45, z: 3.35, rx: 0.01, ry: 0.08 },
    ], 4, PALETTE.enemy, true, "y");
    lit.add(BOX, compose(side * 0.7, 1.2, 3.05, 0.04, 0.22, 0.16), PALETTE.brass);
  }
  lit.add(CYL, compose(-0.18, 0, 3.45, 0.1, 0.28, 0.1, Math.PI / 2, 0, 0), PALETTE.field);
  lit.add(CYL, compose(0.18, 0, 3.45, 0.1, 0.28, 0.1, Math.PI / 2, 0, 0), PALETTE.field);
  unlit.add(BOX, compose(0, 0.04, -4.25, 0.06, 0.05, 0.1), PALETTE.signal);
  return { lit: lit.geometry(), unlit: unlit.geometry() };
}

export function buildPylon(mats) {
  const group = new THREE.Group();
  const base = new Painter();
  base.loft([
    { x: 0, y: 0.35, z: 0, rx: 1.5, rz: 2.1 },
    { x: 0, y: 0.9, z: 0, rx: 1.1, rz: 1.5 },
    { x: 0, y: 1.35, z: -0.1, rx: 0.55, rz: 0.6 },
  ], 6, PALETTE.rockDark, true, "y");
  base.loft([
    { x: 0, y: 1.4, z: 0, rx: 0.12, rz: 0.12 },
    { x: 0, y: 2.35, z: 0.1, rx: 0.1, rz: 0.1 },
  ], 6, PALETTE.slate, true, "y");
  base.add(BOX, compose(0, 1.05, 1.7, 0.22, 0.16, 0.7), PALETTE.signal);
  group.add(new THREE.Mesh(base.geometry(), mats.lit));
  const dish = new THREE.Group();
  const d = new Painter();
  d.loft([
    { x: 0, y: 0, z: -0.05, rx: 0.2, ry: 0.2 },
    { x: 0, y: 0, z: 0.08, rx: 1.05, ry: 1.05 },
    { x: 0, y: 0, z: 0.16, rx: 1.15, ry: 0.2 },
  ], 7, PALETTE.brass, true, "z");
  d.add(BOX, compose(0, 0, 0.2, 0.22, 0.22, 0.08), PALETTE.signal);
  dish.add(new THREE.Mesh(d.geometry(), mats.lit));
  dish.position.set(0, 2.45, 0.15);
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

  // Glare shield: a low wedge, not a wall.
  lit.loft([
    { x: 0, y: -0.145, z: -0.32, rx: 0.16, ry: 0.02 },
    { x: 0, y: -0.175, z: -0.48, rx: 0.2, ry: 0.028 },
  ], 6, PALETTE.slate, true, "z");
  unlit.add(BOX, compose(-0.06, -0.132, -0.4, 0.03, 0.006, 0.006), PALETTE.brass);
  unlit.add(BOX, compose(0.02, -0.132, -0.4, 0.045, 0.006, 0.006), PALETTE.signal);
  unlit.add(BOX, compose(0.07, -0.132, -0.4, 0.014, 0.006, 0.006), PALETTE.sea);

  // Canopy bow: an arch of short facets, open in the middle. No center post.
  const arch = [
    [-0.2, 0.16],
    [-0.12, 0.22],
    [-0.04, 0.25],
    [0.04, 0.25],
    [0.12, 0.22],
    [0.2, 0.16],
  ];
  for (let i = 0; i < arch.length - 1; i++) {
    const a = arch[i];
    const b = arch[i + 1];
    lit.loft([
      { x: a[0], y: a[1], z: -0.48, rx: 0.014, ry: 0.012 },
      { x: b[0], y: b[1], z: -0.48, rx: 0.014, ry: 0.012 },
    ], 4, PALETTE.slate, true, "z");
  }
  lit.loft([
    { x: -0.2, y: 0.16, z: -0.48, rx: 0.014, ry: 0.012 },
    { x: -0.3, y: 0.05, z: -0.52, rx: 0.012, ry: 0.016 },
  ], 4, PALETTE.slate, true, "z");
  lit.loft([
    { x: 0.2, y: 0.16, z: -0.48, rx: 0.014, ry: 0.012 },
    { x: 0.3, y: 0.05, z: -0.52, rx: 0.012, ry: 0.016 },
  ], 4, PALETTE.slate, true, "z");

  // Side rails, short and faceted, kept out of the sight picture.
  for (const side of [-1, 1]) {
    lit.loft([
      { x: side * 0.22, y: -0.04, z: -0.34, rx: 0.012, ry: 0.02 },
      { x: side * 0.3, y: 0.04, z: -0.5, rx: 0.01, ry: 0.028 },
      { x: side * 0.34, y: 0.12, z: -0.62, rx: 0.008, ry: 0.016 },
    ], 4, PALETTE.slate, true, "z");
    lit.add(BOX, compose(side * 0.28, 0.0, -0.42, 0.012, 0.012, 0.04), PALETTE.hullDeep);
  }
  if (p.helmet !== 2) {
    unlit.add(BOX, compose(0, -0.12, -0.3, 0.1, 0.005, 0.006), visor);
  }

  // Right hand on the stick, left on the throttle. Mittens with a thumb, not blocks.
  lit.loft([
    { x: 0.0, y: -0.2, z: -0.34, rx: 0.006, ry: 0.006 },
    { x: 0.0, y: -0.145, z: -0.36, rx: 0.008, ry: 0.008 },
  ], 5, PALETTE.rockDark, true, "y");
  hand(lit, 0.02, -0.145, -0.36, skin, suit, 1);
  hand(lit, -0.12, -0.155, -0.4, skin, suit, -1);
  lit.loft([
    { x: -0.12, y: -0.17, z: -0.46, rx: 0.006, ry: 0.012 },
    { x: -0.12, y: -0.15, z: -0.4, rx: 0.008, ry: 0.008 },
  ], 4, PALETTE.hullDeep, true, "z");

  group.add(new THREE.Mesh(lit.geometry(), mats.lit));
  group.add(new THREE.Mesh(unlit.geometry(), mats.unlit));
  group.traverse((obj) => {
    obj.frustumCulled = false;
  });
  return group;
}

function hand(painter, x, y, z, skin, suit, side) {
  painter.loft([
    { x: x - side * 0.03, y: y - 0.02, z: z + 0.03, rx: 0.018, rz: 0.016 },
    { x, y, z, rx: 0.022, rz: 0.016 },
  ], 5, suit, true, "y");
  painter.loft([
    { x, y: y + 0.005, z, rx: 0.02, rz: 0.014 },
    { x: x + side * 0.01, y: y + 0.01, z: z - 0.03, rx: 0.016, rz: 0.012 },
  ], 5, skin, true, "z");
  painter.add(BOX, compose(x + side * 0.02, y + 0.012, z - 0.01, 0.012, 0.012, 0.02), skin);
}
