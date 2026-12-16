import * as THREE from "../vendor/three/three.module.min.js";
import { BOX, CYL, TORUS, Painter, compose, meshFrom } from "./geom.js";
import { PALETTE, SKIN, HAIR, VISOR, SUIT, PATCH_COLOR } from "./palette.js";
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
    arm(body, side, suit, skin);
  }
  torso(body, suit);
  harness(body, suit);
  neck(body, skin);
  head(body, skin, face);
  eyes(body, face);
  helmet(body, glass, p.helmet, visor, face);
  if (p.helmet === 2 && p.hair) hairCap(body, hair, p.hair, face);
  else if (p.hair) nape(body, hair, face);
  insignia(body, p.patch, patch);

  const group = new THREE.Group();
  group.add(meshFrom(body, mats.lit));
  const vis = meshFrom(glass, mats.glass);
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
  const x = side * 0.1;
  p.loft([
    { x, y: 0.02, z: 0.03, rx: 0.055, rz: 0.11 },
    { x, y: 0.07, z: 0.02, rx: 0.048, rz: 0.09 },
    { x, y: 0.13, z: 0.0, rx: 0.042, rz: 0.06 },
  ], 6, sole, true, "y");
  p.loft([
    { x, y: 0.045, z: 0.1, rx: 0.04, rz: 0.035 },
    { x, y: 0.07, z: 0.055, rx: 0.046, rz: 0.04 },
  ], 5, sole, true, "z");
  p.add(BOX, compose(x, 0.012, 0.02, 0.1, 0.02, 0.22), PALETTE.field);
  p.add(BOX, compose(x, 0.1, 0.0, 0.07, 0.04, 0.05), suit);
}

function leg(p, side, suit) {
  const x = side * 0.1;
  p.loft([
    { x, y: 0.14, z: 0.0, rx: 0.05, rz: 0.055 },
    { x: side * 0.105, y: 0.46, z: 0.015, rx: 0.062, rz: 0.07 },
    { x: side * 0.12, y: 0.92, z: 0.0, rx: 0.09, rz: 0.095 },
  ], 6, suit, true, "y");
  p.add(BOX, compose(side * 0.11, 0.46, 0.055, 0.07, 0.035, 0.03), PALETTE.hullDeep);
}

function torso(p, suit) {
  p.loft([
    { x: 0, y: 0.8, z: 0, rx: 0.17, rz: 0.12 },
    { x: 0, y: 1.02, z: 0.01, rx: 0.145, rz: 0.1 },
    { x: 0, y: 1.22, z: 0.015, rx: 0.18, rz: 0.12 },
    { x: 0, y: 1.4, z: 0.0, rx: 0.2, rz: 0.11 },
  ], 8, suit, true, "y");
  p.loft([
    { x: -0.2, y: 1.38, z: 0, rx: 0.06, rz: 0.07 },
    { x: 0, y: 1.4, z: 0, rx: 0.08, rz: 0.08 },
    { x: 0.2, y: 1.38, z: 0, rx: 0.06, rz: 0.07 },
  ], 6, suit, true, "z");
}

function harness(p, suit) {
  p.add(BOX, compose(0, 1.02, 0.1, 0.22, 0.035, 0.025), PALETTE.brass);
  p.add(BOX, compose(-0.07, 1.18, 0.105, 0.028, 0.32, 0.02), PALETTE.hullDeep);
  p.add(BOX, compose(0.07, 1.18, 0.105, 0.028, 0.32, 0.02), PALETTE.hullDeep);
  p.add(BOX, compose(-0.14, 1.05, 0.09, 0.07, 0.09, 0.03), suit);
  p.add(BOX, compose(0.15, 1.16, 0.09, 0.055, 0.07, 0.025), PALETTE.hullDeep);
  p.add(BOX, compose(0.15, 0.9, 0.08, 0.06, 0.05, 0.03), PALETTE.hullDeep);
}

function arm(p, side, suit, skin) {
  const s = side;
  p.loft([
    { x: s * 0.22, y: 1.36, z: 0.02, rx: 0.055, rz: 0.05 },
    { x: s * 0.3, y: 1.12, z: 0.03, rx: 0.048, rz: 0.045 },
    { x: s * 0.34, y: 0.92, z: 0.05, rx: 0.04, rz: 0.038 },
  ], 6, suit, true, "y");
  p.loft([
    { x: s * 0.34, y: 0.9, z: 0.05, rx: 0.038, rz: 0.036 },
    { x: s * 0.36, y: 0.72, z: 0.07, rx: 0.034, rz: 0.032 },
    { x: s * 0.37, y: 0.58, z: 0.08, rx: 0.032, rz: 0.03 },
  ], 6, suit, true, "y");
  p.loft([
    { x: s * 0.37, y: 0.6, z: 0.08, rx: 0.034, rz: 0.03 },
    { x: s * 0.375, y: 0.54, z: 0.1, rx: 0.038, rz: 0.024 },
    { x: s * 0.38, y: 0.5, z: 0.125, rx: 0.03, rz: 0.018 },
  ], 5, skin, true, "y");
  p.add(BOX, compose(s * 0.4, 0.53, 0.11, 0.016, 0.018, 0.03), skin);
}

function neck(p, skin) {
  p.loft([
    { x: 0, y: 1.4, z: 0.01, rx: 0.05, rz: 0.046 },
    { x: 0, y: 1.58, z: 0.02, rx: 0.042, rz: 0.04 },
  ], 6, skin, true, "y");
}

function head(p, skin, face) {
  p.revolve(0, 1.66, 0.01, [
    [-0.1, face.jaw, face.rz * 0.85],
    [-0.04, face.rx * 0.95, face.rz],
    [0.04, face.rx, face.rz * 0.95],
    [0.1, face.rx * 0.72, face.rz * 0.7],
    [0.14, 0.02, 0.02],
  ], 8, skin, 0);
  p.add(BOX, compose(0, 1.7, 0.02 + face.rz, face.rx * 1.3, 0.02, 0.02), PALETTE.rockDark);
}

function eyes(p, face) {
  const z = 0.02 + face.rz * 0.92;
  for (const side of [-1, 1]) {
    p.add(BOX, compose(side * face.rx * 0.38, 1.68, z, 0.028, 0.016, 0.012), PALETTE.ink);
    p.add(BOX, compose(side * face.rx * 0.38, 1.68, z + 0.008, 0.012, 0.012, 0.008), PALETTE.field);
  }
  p.add(BOX, compose(0, 1.6, z, face.jaw * 0.7, 0.01, 0.01), PALETTE.rockDark);
}

function nape(p, hair, face) {
  p.loft([
    { x: 0, y: 1.58, z: -0.04, rx: face.rx * 0.7, rz: 0.03 },
    { x: 0, y: 1.66, z: -0.05, rx: face.rx * 0.55, rz: 0.025 },
  ], 6, hair, true, "y");
}

function hairCap(p, hair, style, face) {
  if (style === 1) {
    p.revolve(0, 1.7, 0, [
      [0.06, face.rx * 1.02, face.rz * 0.9],
      [0.1, face.rx * 0.7, face.rz * 0.55],
    ], 8, hair, 1.2);
  } else if (style === 2) {
    p.revolve(0, 1.7, 0.01, [
      [0.05, face.rx * 1.08, face.rz],
      [0.12, face.rx * 0.9, face.rz * 0.8],
      [0.16, face.rx * 0.4, face.rz * 0.35],
    ], 8, hair, 0.8);
  } else if (style === 3) {
    p.revolve(0.03, 1.7, 0, [
      [0.05, face.rx * 1.05, face.rz * 0.95],
      [0.13, face.rx * 0.85, face.rz * 0.7],
    ], 8, hair, 0.9);
    p.loft([
      { x: 0.02, y: 1.78, z: 0.02, rx: 0.04, rz: 0.05 },
      { x: 0.1, y: 1.74, z: 0.04, rx: 0.035, rz: 0.06 },
    ], 5, hair, true, "z");
  }
}

function helmet(body, glass, kind, visor, face) {
  const shell = PALETTE.slate;
  if (kind === 2) {
    body.revolve(0, 1.74, -0.01, [
      [0.0, face.rx * 1.15, 0.04],
      [0.035, face.rx * 1.2, 0.045],
    ], 8, shell, 1.4);
    body.add(CYL, compose(-0.12, 1.66, 0, 0.045, 0.05, 0.045, 0, 0, Math.PI / 2), shell);
    body.add(CYL, compose(0.12, 1.66, 0, 0.045, 0.05, 0.045, 0, 0, Math.PI / 2), shell);
    glass.add(BOX, compose(-0.045, 1.68, 0.12, 0.055, 0.032, 0.012), visor);
    glass.add(BOX, compose(0.045, 1.68, 0.12, 0.055, 0.032, 0.012), visor);
    return;
  }
  body.revolve(0, 1.66, -0.01, [
    [-0.08, face.rx * 1.15, face.rz * 0.95],
    [0.0, face.rx * 1.22, face.rz * 1.05],
    [0.08, face.rx * 1.05, face.rz * 0.85],
    [0.14, face.rx * 0.45, face.rz * 0.4],
  ], 10, shell, 1.15);
  body.add(BOX, compose(0, 1.74, 0.06, face.rx * 1.6, 0.025, 0.04), shell);
  glass.add(BOX, compose(0, 1.66, 0.115, face.rx * 1.35, 0.07, 0.015), visor);
  if (kind === 1) {
    body.loft([
      { x: 0, y: 1.78, z: -0.02, rx: 0.02, rz: 0.06 },
      { x: 0, y: 1.9, z: -0.01, rx: 0.018, rz: 0.045 },
      { x: 0, y: 1.78, z: 0.04, rx: 0.016, rz: 0.03 },
    ], 4, PALETTE.brass, true, "y");
  }
}

function insignia(p, kind, color) {
  const x = 0.2;
  const y = 1.28;
  const z = 0.12;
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
