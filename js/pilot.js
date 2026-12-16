import * as THREE from "../vendor/three/three.module.min.js";
import { BOX, CYL, TORUS, Painter, compose, meshFrom } from "./geom.js";
import { PALETTE, SKIN, HAIR, VISOR, SUIT, PATCH_COLOR } from "./palette.js";
import { assignRole, SHADOW } from "./style.js";
import { storageGet, storageSet } from "./util.js";

export const FACES = ["BROAD", "NARROW", "KEEN"];
export const HAIR_STYLES = ["NONE", "BUZZ", "CROP", "SWEPT"];
export const HELMETS = ["BUCKET", "RIDGE", "OPEN"];
export const PATCHES = ["CHEVRON", "DIAMOND", "BARS", "RING"];

const KEY = "fpvjet.pilot.v1";

export function defaultPilot() {
  return {
    callsign: "MARLIN",
    face: 0,
    skin: 2,
    hair: 2,
    hairColor: 1,
    helmet: 0,
    visor: 2,
    suit: 1,
    patch: 0,
    patchColor: 1,
  };
}

export function cleanCallsign(value) {
  return String(value || "").toUpperCase().replace(/[^A-Z0-9 ]/g, "").slice(0, 12);
}

export function finalizeCallsign(value) {
  const text = cleanCallsign(value).trim();
  return text || "MARLIN";
}

function pick(n, len) {
  const i = n | 0;
  return i >= 0 && i < len ? i : 0;
}

export function sanitizePilot(raw) {
  const d = defaultPilot();
  const p = raw && typeof raw === "object" ? raw : {};
  return {
    callsign: finalizeCallsign(p.callsign ?? d.callsign),
    face: pick(p.face, FACES.length),
    skin: pick(p.skin, SKIN.length),
    hair: pick(p.hair, HAIR_STYLES.length),
    hairColor: pick(p.hairColor, HAIR.length),
    helmet: pick(p.helmet, HELMETS.length),
    visor: pick(p.visor, VISOR.length),
    suit: pick(p.suit, SUIT.length),
    patch: pick(p.patch, PATCHES.length),
    patchColor: pick(p.patchColor, PATCH_COLOR.length),
  };
}

export function loadPilot() {
  const raw = storageGet(KEY);
  if (!raw) return defaultPilot();
  try {
    return sanitizePilot(JSON.parse(raw));
  } catch {
    return defaultPilot();
  }
}

export function savePilot(pilot) {
  storageSet(KEY, JSON.stringify(sanitizePilot(pilot)));
}

// Faceted figure, feet at y = 0, face toward +Z. Proportions are a standing adult, not a stack of cubes.
export function buildPilot(pilot, mats) {
  const p = sanitizePilot(pilot);
  const skin = SKIN[p.skin].hex;
  const hair = HAIR[p.hairColor].hex;
  const suit = SUIT[p.suit].hex;
  const visor = VISOR[p.visor].hex;
  const patch = PATCH_COLOR[p.patchColor].hex;
  const body = new Painter();
  const glass = new Painter();
  const face = FACE[p.face];

  for (const side of [-1, 1]) {
    boot(body, side, PALETTE.rockDark, suit);
    leg(body, side, suit);
    arm(body, side, suit);
  }
  torso(body, suit);
  harness(body);
  neck(body, skin, suit);
  head(body, skin, face);
  eyes(body, face);
  if (p.helmet === 2 && p.hair) hairCap(body, hair, p.hair, face);
  helmet(body, glass, p.helmet, visor, face);
  insignia(body, p.patch, patch);

  const group = new THREE.Group();
  const bodyMesh = meshFrom(body, mats.lit);
  assignRole(bodyMesh, "lit", SHADOW.lit);
  group.add(bodyMesh);
  const vis = meshFrom(glass, mats.glass);
  assignRole(vis, "glass", SHADOW.glass);
  vis.renderOrder = 3;
  group.add(vis);
  return group;
}

const FACE = [
  { rx: 0.105, ry: 0.12, rz: 0.1, jaw: 0.09, brow: 0.02 },
  { rx: 0.082, ry: 0.132, rz: 0.09, jaw: 0.062, brow: 0.012 },
  { rx: 0.096, ry: 0.118, rz: 0.118, jaw: 0.07, brow: 0.028 },
];

function boot(p, side, sole, suit) {
  const x = side * 0.13;
  p.loft([
    { x, y: 0.02, z: 0.04, rx: 0.075, rz: 0.15 },
    { x, y: 0.1, z: 0.02, rx: 0.065, rz: 0.11 },
  ], 6, sole, true, "y");
  p.add(BOX, compose(x, 0.03, 0.1, 0.13, 0.035, 0.2), PALETTE.field);
  p.loft([
    { x, y: 0.08, z: 0, rx: 0.064, rz: 0.075 },
    { x, y: 0.2, z: 0, rx: 0.058, rz: 0.065 },
  ], 6, suit, true, "y");
}

function leg(p, side, suit) {
  const x = side * 0.13;
  p.loft([
    { x, y: 0.16, z: 0, rx: 0.066, rz: 0.075 },
    { x: side * 0.135, y: 0.36, z: 0.012, rx: 0.078, rz: 0.085 },
  ], 6, suit, true, "y");
  p.loft([
    { x: side * 0.135, y: 0.32, z: 0.01, rx: 0.085, rz: 0.09 },
    { x: side * 0.15, y: 0.54, z: 0, rx: 0.098, rz: 0.105 },
    { x: side * 0.155, y: 0.78, z: -0.01, rx: 0.12, rz: 0.12 },
  ], 6, suit, true, "y");
  p.add(BOX, compose(side * 0.135, 0.36, 0.08, 0.11, 0.05, 0.03), PALETTE.hullDeep);
  p.add(BOX, compose(x, 0.26, -0.045, 0.016, 0.1, 0.012), PALETTE.field);
}

function torso(p, suit) {
  p.loft([
    { x: 0, y: 0.58, z: 0, rx: 0.26, rz: 0.15 },
    { x: 0, y: 0.84, z: 0.012, rx: 0.18, rz: 0.115 },
    { x: 0, y: 1.0, z: 0.016, rx: 0.21, rz: 0.13 },
    { x: 0, y: 1.16, z: 0, rx: 0.27, rz: 0.135 },
  ], 8, suit, true, "y");
  p.add(BOX, compose(0, 0.94, 0.125, 0.012, 0.3, 0.012), PALETTE.field);
  p.add(BOX, compose(-0.1, 0.86, 0.122, 0.05, 0.06, 0.016), PALETTE.sandDeep);
  p.add(BOX, compose(0.12, 1.02, 0.12, 0.045, 0.05, 0.014), PALETTE.sandDeep);
}

function harness(p) {
  p.add(BOX, compose(0, 0.78, 0.06, 0.34, 0.045, 0.18), PALETTE.sand);
  p.loft([
    { x: -0.1, y: 1.12, z: 0.1, rx: 0.014, rz: 0.012 },
    { x: -0.04, y: 0.76, z: 0.13, rx: 0.014, rz: 0.012 },
  ], 4, PALETTE.sand, true, "y");
  p.loft([
    { x: 0.11, y: 1.12, z: 0.08, rx: 0.014, rz: 0.012 },
    { x: 0.05, y: 0.76, z: 0.13, rx: 0.014, rz: 0.012 },
  ], 4, PALETTE.sand, true, "y");
  p.add(BOX, compose(0.16, 0.72, 0.08, 0.07, 0.09, 0.06), PALETTE.rockDark);
}

function arm(p, side, suit) {
  const s = side;
  const glove = PALETTE.rockDark;
  p.loft([
    { x: s * 0.28, y: 1.14, z: 0.02, rx: 0.07, rz: 0.062 },
    { x: s * 0.34, y: 0.96, z: 0.07, rx: 0.055, rz: 0.05 },
  ], 6, suit, true, "y");
  p.loft([
    { x: s * 0.34, y: 0.98, z: 0.07, rx: 0.052, rz: 0.048 },
    { x: s * 0.28, y: 0.82, z: 0.15, rx: 0.044, rz: 0.04 },
    { x: s * 0.22, y: 0.7, z: 0.2, rx: 0.04, rz: 0.034 },
  ], 6, suit, true, "y");
  p.loft([
    { x: s * 0.26, y: 0.76, z: 0.16, rx: 0.046, rz: 0.038 },
    { x: s * 0.2, y: 0.66, z: 0.22, rx: 0.042, rz: 0.03 },
  ], 5, glove, true, "y");
  p.add(BOX, compose(s * 0.16, 0.67, 0.24, 0.022, 0.02, 0.034), glove);
}

function neck(p, skin, suit) {
  p.loft([
    { x: 0, y: 1.12, z: 0.01, rx: 0.095, rz: 0.085 },
    { x: 0, y: 1.24, z: 0.02, rx: 0.08, rz: 0.072 },
  ], 6, suit, true, "y");
  p.loft([
    { x: 0, y: 1.2, z: 0.02, rx: 0.078, rz: 0.072 },
    { x: 0, y: 1.34, z: 0.025, rx: 0.07, rz: 0.064 },
  ], 6, skin, true, "y");
}

function head(p, skin, face) {
  p.revolve(0, 1.44, 0.02, [
    [-0.08, face.jaw * 1.15, face.rz * 0.95],
    [0.0, face.rx * 1.08, face.rz * 1.1],
    [0.06, face.rx, face.rz],
    [0.11, face.rx * 0.5, face.rz * 0.5],
  ], 8, skin, 0);
  const z = 0.02 + face.rz * 0.9;
  p.add(BOX, compose(0, 1.44, z, 0.032, 0.05, 0.05), skin);
  p.add(BOX, compose(0, 1.52, z - 0.02, face.rx * 1.55, 0.016, 0.022), PALETTE.rockDark);
}

function eyes(p, face) {
  const z = 0.02 + face.rz * 0.95;
  for (const side of [-1, 1]) {
    p.add(BOX, compose(side * face.rx * 0.38, 1.48, z, 0.03, 0.016, 0.012), PALETTE.ink);
    p.add(BOX, compose(side * face.rx * 0.38, 1.48, z + 0.008, 0.012, 0.012, 0.008), PALETTE.field);
  }
  p.add(BOX, compose(0, 1.4, z, face.jaw * 0.7, 0.012, 0.012), PALETTE.rockDark);
}

function hairCap(p, hair, style, face) {
  if (style === 1) {
    p.revolve(0, 1.5, 0, [
      [0.05, face.rx * 1.05, face.rz * 0.9],
      [0.09, face.rx * 0.7, face.rz * 0.55],
    ], 8, hair, 1.2);
  } else if (style === 2) {
    p.revolve(0, 1.48, 0.01, [
      [0.04, face.rx * 1.1, face.rz],
      [0.1, face.rx * 0.85, face.rz * 0.75],
      [0.14, face.rx * 0.35, face.rz * 0.3],
    ], 8, hair, 0.8);
  } else if (style === 3) {
    p.revolve(0.02, 1.48, 0, [
      [0.04, face.rx * 1.08, face.rz * 0.95],
      [0.11, face.rx * 0.8, face.rz * 0.65],
    ], 8, hair, 0.9);
    p.loft([
      { x: 0.02, y: 1.56, z: 0.02, rx: 0.035, rz: 0.04 },
      { x: 0.08, y: 1.52, z: 0.05, rx: 0.03, rz: 0.05 },
    ], 5, hair, true, "z");
  }
}

function helmet(body, glass, kind, visor, face) {
  const shell = PALETTE.sandDeep;
  if (kind === 2) {
    body.revolve(0, 1.5, -0.01, [
      [0.0, face.rx * 1.2, 0.035],
      [0.028, face.rx * 1.25, 0.04],
    ], 8, shell, 1.3);
    body.add(CYL, compose(-0.11, 1.42, 0, 0.042, 0.04, 0.042, 0, 0, Math.PI / 2), shell);
    body.add(CYL, compose(0.11, 1.42, 0, 0.042, 0.04, 0.042, 0, 0, Math.PI / 2), shell);
    glass.add(BOX, compose(-0.04, 1.44, 0.12, 0.05, 0.028, 0.016), visor);
    glass.add(BOX, compose(0.04, 1.44, 0.12, 0.05, 0.028, 0.016), visor);
    return;
  }
  body.revolve(0, 1.42, 0.01, [
    [-0.1, face.rx * 1.5, face.rz * 1.3],
    [0.0, face.rx * 1.62, face.rz * 1.4],
    [0.08, face.rx * 1.28, face.rz * 1.1],
    [0.14, face.rx * 0.42, face.rz * 0.38],
  ], 10, shell, 2.1);
  glass.add(BOX, compose(0, 1.44, 0.14, face.rx * 1.85, 0.06, 0.035), visor);
  body.add(BOX, compose(0, 1.5, 0.125, face.rx * 2.05, 0.022, 0.04), shell);
  body.add(BOX, compose(-0.1, 1.44, 0.13, 0.012, 0.05, 0.02), PALETTE.hullDeep);
  if (kind === 1) body.add(BOX, compose(0, 1.55, -0.01, 0.028, 0.028, 0.16), PALETTE.sand);
}

function insignia(p, kind, color) {
  const x = 0.12;
  const y = 1.0;
  const z = 0.14;
  p.add(BOX, compose(x, y, z, 0.07, 0.08, 0.012), PALETTE.field);
  if (kind === 0) {
    p.add(BOX, compose(x, y + 0.012, z + 0.01, 0.05, 0.012, 0.01, 0, 0, 0.5), color);
    p.add(BOX, compose(x, y - 0.012, z + 0.01, 0.05, 0.012, 0.01, 0, 0, -0.5), color);
  } else if (kind === 1) {
    p.add(BOX, compose(x, y, z + 0.01, 0.04, 0.04, 0.01, 0, 0, Math.PI / 4), color);
  } else if (kind === 2) {
    p.add(BOX, compose(x, y + 0.014, z + 0.01, 0.05, 0.01, 0.01), color);
    p.add(BOX, compose(x, y - 0.014, z + 0.01, 0.05, 0.01, 0.01), color);
  } else {
    p.add(TORUS, compose(x, y, z + 0.01, 0.028, 0.028, 0.028, Math.PI / 2, 0, 0), color);
  }
}

export function livery(pilot) {
  const p = sanitizePilot(pilot);
  return {
    accent: PATCH_COLOR[p.patchColor].hex,
    nose: VISOR[p.visor].hex,
  };
}
