import { PALETTE } from "./palette.js";
import { clamp01 } from "./util.js";
import { WORLD_D, WORLD_W, deltaWrap, wrapAxis } from "./wrap.js";

export { WORLD_W, WORLD_D } from "./wrap.js";
export const WATER = 14;
export const AIR_H = 22;
export const GEAR = 0.96;

export const AIRFIELD = { x: 0, z: 140, halfW: 190, halfL: 520 };
export const RUNWAY = { x: 0, z: 140, halfW: 16, halfL: 250 };

export const SPAWN = { x: 0, z: 355 };
export const AIR_SPAWN = { x: 180, y: 190, z: -280 };
export const COMBAT = { x: 220, y: 200, z: -420 };
export const TOWER = { x: 42, z: 250, r: 3.1, h: 34 };

export const TOWN = { x: 640, z: 70 };
export const CANYON = { x: 1040, z: -880 };
export const ANVIL = { x: 1560, z: -240 };
export const HARBOR = { x: -390, z: 220 };

export const PYLONS = [
  { x: 660, z: 40 },
  { x: 980, z: -420 },
  { x: 1500, z: -220 },
  { x: 260, z: -980 },
  { x: -180, z: 80 },
];

export function bridgeSpec() {
  return { x: 420, z: -260, deck: 36, halfAcross: 80, halfWide: 6, thick: 1.2 };
}

export function shoreX(z) {
  const wz = wrapAxis(z, WORLD_D);
  return -520
    + Math.sin(wz * 0.00105) * 150
    + Math.sin(wz * 0.00041 + 0.8) * 70;
}

export function hash2(ix, iz) {
  let n = Math.imul(ix | 0, 374761393) + Math.imul(iz | 0, 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function smooth01(t) {
  const u = clamp01(t);
  return u * u * (3 - 2 * u);
}

function tBlob(x, z, cx, cz, rx, rz) {
  const dx = deltaWrap(cx, x, WORLD_W);
  const dz = deltaWrap(cz, z, WORLD_D);
  const d = (dx / rx) ** 2 + (dz / rz) ** 2;
  return clamp01(1 - d);
}

function tGaussX(x, cx, sigma) {
  const dx = deltaWrap(cx, x, WORLD_W);
  return Math.exp(-(dx * dx) / (2 * sigma * sigma));
}

function tGaussZ(z, cz, sigma) {
  const dz = deltaWrap(cz, z, WORLD_D);
  return Math.exp(-(dz * dz) / (2 * sigma * sigma));
}

export function onAirfield(x, z) {
  const dx = Math.abs(deltaWrap(AIRFIELD.x, x, WORLD_W));
  const dz = Math.abs(deltaWrap(AIRFIELD.z, z, WORLD_D));
  return dx <= AIRFIELD.halfW && dz <= AIRFIELD.halfL;
}

export function onRunway(x, z) {
  const dx = Math.abs(deltaWrap(RUNWAY.x, x, WORLD_W));
  const dz = Math.abs(deltaWrap(RUNWAY.z, z, WORLD_D));
  return dx <= RUNWAY.halfW && dz <= RUNWAY.halfL;
}

function flattenAirfield(h, x, z) {
  const dx = Math.abs(deltaWrap(AIRFIELD.x, x, WORLD_W));
  const dz = Math.abs(deltaWrap(AIRFIELD.z, z, WORLD_D));
  const fw = 150;
  const fl = 170;
  if (dx > AIRFIELD.halfW + fw || dz > AIRFIELD.halfL + fl) return h;
  const kx = dx <= AIRFIELD.halfW ? 1 : 1 - (dx - AIRFIELD.halfW) / fw;
  const kz = dz <= AIRFIELD.halfL ? 1 : 1 - (dz - AIRFIELD.halfL) / fl;
  const k = clamp01(Math.min(kx, kz));
  const s = k * k * (3 - 2 * k);
  return h * (1 - s) + AIR_H * s;
}

export function terrainHeight(x, z) {
  const wx = wrapAxis(x, WORLD_W);
  const wz = wrapAxis(z, WORLD_D);
  const shore = shoreX(wz);
  const inland = wx - shore;
  let h = inland < 0 ? 2.4 + inland * 0.015 : 8 + smooth01(Math.min(1, inland / 220)) * 18;

  h += tBlob(wx, wz, -300, 200, 180, 140) * 10 * (inland > -40 ? 1 : 0);

  const valley = tGaussZ(wz, -260, 78);
  const valleyOn = smooth01(clamp01((wx + 200) / 180)) * smooth01(clamp01((1280 - wx) / 220));
  h -= valley * valleyOn * 16;

  const inSlot = smooth01(clamp01((-wz - 280) / 220)) * smooth01(clamp01((1680 + wz) / 260));
  const floor = tGaussX(wx, CANYON.x, 70);
  h = h * (1 - floor * inSlot * 0.92) + 14 * floor * inSlot * 0.92;
  h += tGaussX(wx, CANYON.x - 150, 55) * inSlot * 120;
  h += tGaussX(wx, CANYON.x + 160, 64) * inSlot * 150;

  h += smooth01(Math.min(1, tBlob(wx, wz, ANVIL.x, ANVIL.z, 200, 150) * 1.35)) * 210;

  const ridge = tGaussZ(wz, -1480, 160);
  const ridgeOn = smooth01(clamp01((wx + 80) / 300)) * smooth01(clamp01((1900 - wx) / 300));
  h += ridge * ridgeOn * 170;

  h += tBlob(wx, wz, -980, 40, 90, 70) * 42;

  h = flattenAirfield(h, wx, wz);
  return h;
}

export function surfaceY(x, z) {
  const h = terrainHeight(x, z);
  return h < WATER ? WATER : h;
}

export function overSea(x, z) {
  return terrainHeight(x, z) < WATER - 0.4;
}

export function terrainTint(x, z, h) {
  if (onAirfield(x, z)) return PALETTE.sand;
  if (h < WATER + 0.35) return PALETTE.waterDeep;
  if (h < WATER + 2.4) return PALETTE.sand;
  if (Math.abs(deltaWrap(CANYON.x, x, WORLD_W)) < 80 && wrapAxis(z, WORLD_D) < -300 && wrapAxis(z, WORLD_D) > -1600 && h < 40) {
    return PALETTE.rockDark;
  }
  if (h > 200) return PALETTE.rock;
  if (h > 120) return PALETTE.rockDark;
  if (Math.hypot(deltaWrap(TOWN.x, x, WORLD_W), deltaWrap(TOWN.z, z, WORLD_D)) < 140) return PALETTE.sandDeep;
  if (h < 36) return PALETTE.scrub;
  return PALETTE.scrubDeep;
}