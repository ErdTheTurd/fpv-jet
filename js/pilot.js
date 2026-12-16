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

// Chunky toy proportions: big head, wide shoulders, short legs. Feet at y = 0, face toward +Z.
export function buildPilot(pilot, mats) {
  const p = sanitizePilot(pilot);
  const skin = SKIN[p.skin].hex;
  const hair = HAIR[p.hairColor].hex;
  const suit = SUIT[p.suit].hex;
  const visor = VISOR[p.visor].hex;
  const patch = PATCH_COLOR[p.patchColor].hex;
  const body = new Painter();
  const glass = new Painter();

  body.add(BOX, compose(-0.12, 0.07, 0.03, 0.16, 0.14, 0.28), PALETTE.rockDark);
  body.add(BOX, compose(0.12, 0.07, 0.03, 0.16, 0.14, 0.28), PALETTE.rockDark);
  body.add(BOX, compose(-0.11, 0.46, 0, 0.16, 0.68, 0.18), suit);
  body.add(BOX, compose(0.11, 0.46, 0, 0.16, 0.68, 0.18), suit);
  body.add(BOX, compose(0, 0.84, 0, 0.4, 0.2, 0.22), suit);
  body.add(BOX, compose(0, 1.16, 0, 0.48, 0.5, 0.26), suit);
  body.add(BOX, compose(0, 1.02, 0.12, 0.22, 0.06, 0.04), PALETTE.brass);
  body.add(BOX, compose(-0.32, 1.32, 0, 0.2, 0.14, 0.22), suit);
  body.add(BOX, compose(0.32, 1.32, 0, 0.2, 0.14, 0.22), suit);
  body.add(BOX, compose(-0.4, 1.08, 0.02, 0.14, 0.36, 0.14), suit);
  body.add(BOX, compose(0.4, 1.08, 0.02, 0.14, 0.36, 0.14), suit);
  body.add(BOX, compose(-0.46, 0.82, 0.06, 0.12, 0.28, 0.12), suit);
  body.add(BOX, compose(0.46, 0.82, 0.06, 0.12, 0.28, 0.12), suit);
  body.add(BOX, compose(-0.48, 0.66, 0.08, 0.11, 0.1, 0.1), skin);
  body.add(BOX, compose(0.48, 0.66, 0.08, 0.11, 0.1, 0.1), skin);
  body.add(BOX, compose(0, 1.46, 0.01, 0.12, 0.1, 0.12), skin);
  body.add(BOX, compose(0, 1.4, 0.02, 0.22, 0.08, 0.16), suit);

  const face = p.face;
  let eyeY = 1.68;
  let eyeZ = 0.14;
  let eyeX = 0.07;
  let top = 1.78;
  if (face === 0) {
    body.add(BOX, compose(0, 1.66, 0, 0.3, 0.24, 0.24), skin);
    body.add(BOX, compose(0, 1.52, 0.02, 0.28, 0.1, 0.22), skin);
    eyeY = 1.68;
    eyeZ = 0.135;
    eyeX = 0.075;
    top = 1.78;
  } else if (face === 1) {
    body.add(BOX, compose(0, 1.68, 0, 0.2, 0.32, 0.22), skin);
    body.add(BOX, compose(0, 1.5, 0.02, 0.16, 0.1, 0.18), skin);
    eyeY = 1.7;
    eyeZ = 0.125;
    eyeX = 0.05;
    top = 1.84;
  } else {
    body.add(BOX, compose(0, 1.7, -0.01, 0.24, 0.2, 0.24), skin);
    body.add(BOX, compose(0, 1.56, 0.03, 0.15, 0.12, 0.2), skin);
    body.add(BOX, compose(-0.1, 1.64, 0.06, 0.06, 0.06, 0.08), skin);
    body.add(BOX, compose(0.1, 1.64, 0.06, 0.06, 0.06, 0.08), skin);
    eyeY = 1.68;
    eyeZ = 0.14;
    eyeX = 0.06;
    top = 1.8;
  }

  for (const side of [-1, 1]) {
    body.add(BOX, compose(side * eyeX, eyeY, eyeZ, 0.05, 0.03, 0.02), PALETTE.ink);
    body.add(BOX, compose(side * eyeX, eyeY, eyeZ + 0.012, 0.02, 0.018, 0.012), PALETTE.field);
  }
  body.add(BOX, compose(0, eyeY - 0.1, eyeZ, 0.07, 0.015, 0.015), PALETTE.rockDark);

  if (p.hair === 1) {
    body.add(BOX, compose(0, top + 0.015, -0.01, face === 1 ? 0.2 : 0.3, 0.04, 0.24), hair);
  } else if (p.hair === 2) {
    body.add(BOX, compose(0, top + 0.05, 0.02, face === 1 ? 0.22 : 0.32, 0.1, 0.26), hair);
  } else if (p.hair === 3) {
    body.add(BOX, compose(0.04, top + 0.04, 0, 0.3, 0.08, 0.24, 0, 0, -0.15), hair);
    body.add(BOX, compose(0.16, top - 0.02, 0.02, 0.1, 0.12, 0.2, 0, 0, -0.4), hair);
  }

  if (p.helmet === 0 || p.helmet === 1) {
    const shell = PALETTE.slate;
    body.add(BOX, compose(0, top + 0.02, -0.02, 0.36, 0.1, 0.3), shell);
    body.add(BOX, compose(-0.16, eyeY, -0.02, 0.06, 0.28, 0.28), shell);
    body.add(BOX, compose(0.16, eyeY, -0.02, 0.06, 0.28, 0.28), shell);
    body.add(BOX, compose(0, eyeY, -0.12, 0.3, 0.3, 0.08), shell);
    body.add(BOX, compose(0, eyeY + 0.1, eyeZ - 0.02, 0.28, 0.05, 0.08), shell);
    glass.add(BOX, compose(0, eyeY - 0.01, eyeZ + 0.02, 0.24, 0.1, 0.03), visor);
    if (p.helmet === 1) {
      body.add(BOX, compose(0, top + 0.12, -0.02, 0.06, 0.16, 0.22), PALETTE.slate);
      body.add(BOX, compose(0, top + 0.16, 0.02, 0.08, 0.05, 0.08), PALETTE.brass);
    }
  } else {
    body.add(CYL, compose(-0.14, eyeY, 0, 0.06, 0.08, 0.06, 0, 0, Math.PI / 2), PALETTE.slate);
    body.add(CYL, compose(0.14, eyeY, 0, 0.06, 0.08, 0.06, 0, 0, Math.PI / 2), PALETTE.slate);
    body.add(BOX, compose(0, eyeY + 0.08, 0.02, 0.28, 0.05, 0.16), PALETTE.slate);
    glass.add(BOX, compose(-eyeX, eyeY, eyeZ + 0.02, 0.07, 0.045, 0.025), visor);
    glass.add(BOX, compose(eyeX, eyeY, eyeZ + 0.02, 0.07, 0.045, 0.025), visor);
  }

  addPatch(body, p.patch, patch);

  const group = new THREE.Group();
  group.add(meshFrom(body, mats.lit));
  if (glass.parts.length) {
    const vis = meshFrom(glass, mats.glass);
    vis.renderOrder = 3;
    group.add(vis);
  }
  return group;
}

function addPatch(body, kind, color) {
  const x = 0.44;
  const y = 1.28;
  const z = 0.02;
  body.add(BOX, compose(x, y, z, 0.02, 0.12, 0.12), PALETTE.field);
  if (kind === 0) {
    body.add(BOX, compose(x + 0.02, y + 0.02, z, 0.016, 0.018, 0.07, 0, 0.6, 0), color);
    body.add(BOX, compose(x + 0.02, y - 0.02, z, 0.016, 0.018, 0.07, 0, -0.6, 0), color);
  } else if (kind === 1) {
    body.add(BOX, compose(x + 0.02, y, z, 0.016, 0.07, 0.07, Math.PI / 4, 0, 0), color);
  } else if (kind === 2) {
    body.add(BOX, compose(x + 0.02, y + 0.02, z, 0.016, 0.016, 0.08), color);
    body.add(BOX, compose(x + 0.02, y - 0.02, z, 0.016, 0.016, 0.08), color);
  } else {
    body.add(TORUS, compose(x + 0.02, y, z, 0.045, 0.045, 0.045, 0, Math.PI / 2, 0), color);
  }
}

export function livery(pilot) {
  const p = sanitizePilot(pilot);
  return {
    accent: PATCH_COLOR[p.patchColor].hex,
    nose: VISOR[p.visor].hex,
  };
}
