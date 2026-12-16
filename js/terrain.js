import { PALETTE } from "./palette.js";
import { clamp01 } from "./util.js";

export const WATER = 14;
export const AIR_H = 22;
export const GEAR = 0.96;
export const MAP_LIMIT = 3400;

export const AIRFIELD = { x: 0, z: 140, halfW: 190, halfL: 520 };
export const RUNWAY = { x: 0, z: 140, halfW: 16, halfL: 250 };

// South threshold, nose pointed north (-Z).
export const SPAWN = { x: 0, z: 355 };

// Air start sits over the valley mouth, already inside the fight.
export const AIR_SPAWN = { x: 180, y: 190, z: -280 };
export const COMBAT = { x: 220, y: 200, z: -420 };
export const TOWER = { x: 42, z: 250, r: 3.1, h: 34 };

// Named places. The height field below is built around these, not around noise.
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

// West of this line is open water. The curve is a drawn shore, not a noise field.
export function shoreX(z) {
  return -520
    + Math.sin(z * 0.00105) * 150
    + Math.sin(z * 0.00041 + 0.8) * 70;
}

export function hash2(ix, iz) {
  let n = Math.imul(ix | 0, 374761393) + Math.imul(iz | 0, 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

export function onAirfield(x, z) {
  return Math.abs(x - AIRFIELD.x) <= AIRFIELD.halfW && Math.abs(z - AIRFIELD.z) <= AIRFIELD.halfL;
}

export function onRunway(x, z) {
  return Math.abs(x - RUNWAY.x) <= RUNWAY.halfW && Math.abs(z - RUNWAY.z) <= RUNWAY.halfL;
}

function flattenAirfield(h, x, z) {
  const dx = Math.abs(x - AIRFIELD.x);
  const dz = Math.abs(z - AIRFIELD.z);
  const fw = 150;
  const fl = 170;
  if (dx > AIRFIELD.halfW + fw || dz > AIRFIELD.halfL + fl) return h;
  const kx = dx <= AIRFIELD.halfW ? 1 : 1 - (dx - AIRFIELD.halfW) / fw;
  const kz = dz <= AIRFIELD.halfL ? 1 : 1 - (dz - AIRFIELD.halfL) / fl;
  const k = clamp01(Math.min(kx, kz));
  const s = k * k * (3 - 2 * k);
  return h * (1 - s) + AIR_H * s;
}

function smooth01(t) {
  const u = clamp01(t);
  return u * u * (3 - 2 * u);
}

function blob(x, z, cx, cz, rx, rz) {
  const d = ((x - cx) / rx) ** 2 + ((z - cz) / rz) ** 2;
  return clamp01(1 - d);
}

export function terrainHeight(x, z) {
  const shore = shoreX(z);
  const inland = x - shore;
  let h = inland < 0 ? 2.4 + inland * 0.015 : 8 + smooth01(Math.min(1, inland / 220)) * 18;

  h += blob(x, z, -300, 200, 180, 140) * 10 * (inland > -40 ? 1 : 0);

  const valley = Math.exp(-((z + 260) ** 2) / (2 * 78 * 78));
  const valleyOn = smooth01(clamp01((x + 200) / 180)) * smooth01(clamp01((1280 - x) / 220));
  h -= valley * valleyOn * 16;

  const inSlot = smooth01(clamp01((-z - 280) / 220)) * smooth01(clamp01((1680 + z) / 260));
  const floor = Math.exp(-((x - CANYON.x) ** 2) / (2 * 70 * 70));
  h = h * (1 - floor * inSlot * 0.92) + 14 * floor * inSlot * 0.92;
  h += Math.exp(-((x - (CANYON.x - 150)) ** 2) / (2 * 55 * 55)) * inSlot * 120;
  h += Math.exp(-((x - (CANYON.x + 160)) ** 2) / (2 * 64 * 64)) * inSlot * 150;

  const anvil = blob(x, z, ANVIL.x, ANVIL.z, 200, 150);
  h += smooth01(Math.min(1, anvil * 1.35)) * 210;

  const ridge = Math.exp(-((z + 1480) ** 2) / (2 * 160 * 160));
  const ridgeOn = smooth01(clamp01((x + 80) / 300)) * smooth01(clamp01((1900 - x) / 300));
  h += ridge * ridgeOn * 170;

  h += blob(x, z, -980, 40, 90, 70) * 42;

  h = flattenAirfield(h, x, z);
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
  if (Math.abs(x - CANYON.x) < 80 && z < -300 && z > -1600 && h < 40) return PALETTE.rockDark;
  if (h > 200) return PALETTE.rock;
  if (h > 120) return PALETTE.rockDark;
  if (Math.hypot(x - TOWN.x, z - TOWN.z) < 140) return PALETTE.sandDeep;
  if (h < 36) return PALETTE.scrub;
  return PALETTE.scrubDeep;
}
