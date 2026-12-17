import * as THREE from "../vendor/three/three.module.min.js";
import { BOX, CYL, Painter, compose } from "./geom.js";
import { PALETTE, SUIT } from "./palette.js";
import { livery, sanitizePilot } from "./pilot.js";
import { assignRole, SHADOW } from "./style.js";

export const EYE = new THREE.Vector3(0, 0.78, -0.95);

function put(painter, spec, color) {
  painter.add(BOX, compose(spec[0], spec[1], spec[2], spec[3], spec[4], spec[5], spec[6] || 0, spec[7] || 0, spec[8] || 0), color);
}

function part(geo, material, role, shadow) {
  if (!geo || !geo.getAttribute("position") || geo.getAttribute("position").count === 0) return null;
  const mesh = new THREE.Mesh(geo, material);
  assignRole(mesh, role, shadow);
  return mesh;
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
  const canopy = new Painter();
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
    canopy.loft([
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
      { x: 0, y: -0.02, z: -2.3, rx: 0.055, ry: 0.018 },
      { x: 0, y: -0.04, z: -3.2, rx: 0.03, ry: 0.012 },
      { x: 0, y: -0.05, z: -4.05, rx: 0.008, ry: 0.005 },
    ], 5, PALETTE.slate, true, "z");
    lit.loft([
      { x: 0, y: -0.045, z: -3.5, rx: 0.016, ry: 0.008 },
      { x: 0, y: -0.05, z: -4.12, rx: 0.005, ry: 0.004 },
    ], 4, nose, true, "z");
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

  return { lit: lit.geometry(), unlit: unlit.geometry(), canopy: canopy.geometry() };
}

export function kiteMeshes(pilot, view, mats) {
  const built = buildKite(pilot, view);
  const group = new THREE.Group();
  const bodyShadow = view === "exterior" ? SHADOW.lit : SHADOW.none;
  const pieces = [
    [built.lit, mats.lit, "lit", bodyShadow],
    [built.unlit, mats.unlit, "unlit", SHADOW.none],
    [built.canopy, mats.canopy, "canopy", view === "exterior" ? SHADOW.canopy : SHADOW.none],
  ];
  for (const [geo, material, role, shadow] of pieces) {
    const mesh = part(geo, material, role, shadow);
    if (mesh) group.add(mesh);
  }
  group.traverse((obj) => {
    obj.frustumCulled = false;
  });
  return group;
}

export function buildLancetGeos() {
  const lit = new Painter();
  const unlit = new Painter();
  const canopy = new Painter();
  const hull = PALETTE.enemy;
  lit.loft([
    { x: 0, y: 0.04, z: -6.1, rx: 0.05, ry: 0.05 },
    { x: 0, y: 0.06, z: -4.4, rx: 0.32, ry: 0.24 },
    { x: 0, y: 0.04, z: -1.5, rx: 0.52, ry: 0.38 },
    { x: 0, y: 0.02, z: 1.6, rx: 0.56, ry: 0.4 },
    { x: 0, y: 0.04, z: 4.2, rx: 0.34, ry: 0.28 },
    { x: 0, y: 0.06, z: 5.5, rx: 0.2, ry: 0.16 },
  ], 8, hull, true, "z");
  lit.loft([
    { x: 0, y: 0.08, z: -4.8, rx: 0.14, ry: 0.1 },
    { x: 0, y: 0.08, z: -5.9, rx: 0.04, ry: 0.03 },
  ], 6, PALETTE.signal, true, "z");
  canopy.loft([
    { x: 0, y: 0.48, z: -2.2, rx: 0.18, ry: 0.24 },
    { x: 0, y: 0.62, z: -0.95, rx: 0.28, ry: 0.32 },
    { x: 0, y: 0.36, z: 0.25, rx: 0.14, ry: 0.12 },
  ], 6, PALETTE.canopy, true, "z");
  lit.loft([
    { x: 0, y: -0.16, z: -2.6, rx: 0.22, ry: 0.08 },
    { x: 0, y: -0.22, z: 0.6, rx: 0.36, ry: 0.1 },
    { x: 0, y: -0.12, z: 3.4, rx: 0.18, ry: 0.07 },
  ], 6, PALETTE.hull, true, "z");
  for (const side of [-1, 1]) {
    lit.loft([
      { x: side * 0.5, y: 0.06, z: -0.2, ry: 0.2, rz: 1.2 },
      { x: side * 2.4, y: 0.42, z: 0.75, ry: 0.16, rz: 0.9 },
      { x: side * 4.9, y: 1.05, z: 1.75, ry: 0.12, rz: 0.32 },
    ], 4, PALETTE.hullDeep, true, "x");
    lit.loft([
      { x: side * 1.1, y: 0.1, z: 0.15, ry: 0.02, rz: 0.28 },
      { x: side * 3.3, y: 0.12, z: 0.95, ry: 0.016, rz: 0.16 },
    ], 4, PALETTE.signal, false, "x");
    lit.loft([
      { x: side * 0.55, y: 0.4, z: 3.4, rx: 0.16, ry: 0.5 },
      { x: side * 0.85, y: 2.05, z: 4.4, rx: 0.12, ry: 0.85 },
      { x: side * 0.95, y: 2.55, z: 4.85, rx: 0.08, ry: 0.22 },
    ], 4, hull, true, "y");
    lit.add(BOX, compose(side * 0.9, 1.7, 4.05, 0.07, 0.42, 0.24), PALETTE.brass);
    unlit.add(BOX, compose(side * 4.65, 0.12, 1.8, 0.18, 0.12, 0.18), side < 0 ? PALETTE.signal : PALETTE.brass);
  }
  lit.add(CYL, compose(-0.24, 0.02, 5.05, 0.18, 0.6, 0.18, Math.PI / 2, 0, 0), PALETTE.field);
  lit.add(CYL, compose(0.24, 0.02, 5.05, 0.18, 0.6, 0.18, Math.PI / 2, 0, 0), PALETTE.field);
  unlit.add(CYL, compose(-0.24, 0.02, 5.42, 0.1, 0.18, 0.1, Math.PI / 2, 0, 0), PALETTE.signal);
  unlit.add(CYL, compose(0.24, 0.02, 5.42, 0.1, 0.18, 0.1, Math.PI / 2, 0, 0), PALETTE.signal);
  return { lit: lit.geometry(), unlit: unlit.geometry(), canopy: canopy.geometry() };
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
  group.add(part(base.geometry(), mats.prop, "prop", SHADOW.prop));
  const dish = new THREE.Group();
  const d = new Painter();
  d.loft([
    { x: 0, y: 0, z: -0.05, rx: 0.2, ry: 0.2 },
    { x: 0, y: 0, z: 0.08, rx: 1.05, ry: 1.05 },
    { x: 0, y: 0, z: 0.16, rx: 1.15, ry: 0.2 },
  ], 7, PALETTE.brass, true, "z");
  d.add(BOX, compose(0, 0, 0.2, 0.22, 0.22, 0.08), PALETTE.signal);
  dish.add(part(d.geometry(), mats.prop, "prop", SHADOW.prop));
  dish.position.set(0, 2.45, 0.15);
  group.add(dish);
  group.traverse((obj) => {
    obj.frustumCulled = false;
  });
  return { group, dish };
}

export function buildRig(pilot, mats) {
  const p = sanitizePilot(pilot);
  const suit = SUIT[p.suit].hex;
  const glove = PALETTE.rockDark;
  const lit = new Painter();
  const unlit = new Painter();
  const group = new THREE.Group();
  const frame = PALETTE.slate;

  // Thick canopy bow that runs down into both rails. One piece, not a floating line.
  const arch = [[-0.28, -0.02], [-0.2, 0.1], [-0.1, 0.18], [0, 0.21], [0.1, 0.18], [0.2, 0.1], [0.28, -0.02]];
  for (let i = 0; i < arch.length - 1; i++) {
    lit.loft([
      { x: arch[i][0], y: arch[i][1], z: -0.55, rx: 0.022, ry: 0.018 },
      { x: arch[i + 1][0], y: arch[i + 1][1], z: -0.55, rx: 0.022, ry: 0.018 },
    ], 4, frame, true, "z");
  }
  for (const side of [-1, 1]) {
    lit.loft([
      { x: side * 0.28, y: -0.02, z: -0.55, rx: 0.02, ry: 0.016 },
      { x: side * 0.3, y: -0.1, z: -0.42, rx: 0.018, ry: 0.02 },
      { x: side * 0.26, y: -0.16, z: -0.34, rx: 0.016, ry: 0.014 },
    ], 4, frame, true, "z");
    for (let k = 0; k < 3; k++) {
      lit.add(BOX, compose(side * 0.3, -0.04 + k * 0.04, -0.5, 0.01, 0.01, 0.01), PALETTE.hullDeep);
    }
  }

  // Low center panel and a glare shield. Hands sit in front of it.
  lit.add(BOX, compose(0.02, -0.18, -0.46, 0.22, 0.055, 0.06), frame);
  lit.add(BOX, compose(0.02, -0.175, -0.425, 0.06, 0.03, 0.012), PALETTE.field);
  lit.loft([
    { x: 0, y: -0.12, z: -0.38, rx: 0.18, ry: 0.01 },
    { x: 0, y: -0.15, z: -0.52, rx: 0.14, ry: 0.016 },
  ], 4, PALETTE.hullDeep, true, "z");
  for (const gx of [-0.06, 0.02, 0.1]) {
    lit.add(CYL, compose(gx, -0.175, -0.42, 0.028, 0.01, 0.028, Math.PI / 2, 0, 0), PALETTE.field);
    unlit.add(BOX, compose(gx, -0.17, -0.412, 0.004, 0.016, 0.006), PALETTE.sand);
  }
  unlit.add(BOX, compose(0.1, -0.166, -0.412, 0.014, 0.007, 0.006), PALETTE.signal);
  lit.add(BOX, compose(-0.22, -0.04, -0.5, 0.04, 0.02, 0.05), PALETTE.sandDeep);

  for (let i = 0; i < arch.length; i += 2) {
    lit.add(BOX, compose(arch[i][0], arch[i][1], -0.54, 0.012, 0.012, 0.012), PALETTE.hullDeep);
  }

  lit.loft([
    { x: 0.1, y: -0.26, z: -0.34, rx: 0.012, ry: 0.012 },
    { x: 0.1, y: -0.12, z: -0.32, rx: 0.014, ry: 0.014 },
  ], 6, PALETTE.field, true, "y");
  gloveOn(lit, 0.1, -0.1, -0.3, suit, glove, 1);
  lit.loft([
    { x: -0.2, y: -0.2, z: -0.48, rx: 0.012, ry: 0.018 },
    { x: -0.18, y: -0.12, z: -0.34, rx: 0.014, ry: 0.014 },
  ], 5, PALETTE.hullDeep, true, "z");
  gloveOn(lit, -0.18, -0.1, -0.3, suit, glove, -1);

  group.add(part(lit.geometry(), mats.lit, "lit", SHADOW.none));
  group.add(part(unlit.geometry(), mats.unlit, "unlit", SHADOW.none));
  group.traverse((obj) => {
    obj.frustumCulled = false;
  });
  return group;
}

function gloveOn(painter, x, y, z, suit, glove, side) {
  painter.loft([
    { x: x - side * 0.02, y: y - 0.06, z: z + 0.04, rx: 0.02, rz: 0.018 },
    { x, y: y - 0.01, z, rx: 0.024, rz: 0.02 },
  ], 5, suit, true, "y");
  painter.loft([
    { x, y, z, rx: 0.026, rz: 0.02 },
    { x: x + side * 0.008, y: y + 0.008, z: z - 0.028, rx: 0.02, rz: 0.014 },
  ], 5, glove, true, "z");
  painter.add(BOX, compose(x + side * 0.02, y + 0.01, z - 0.008, 0.014, 0.014, 0.022), glove);
}
