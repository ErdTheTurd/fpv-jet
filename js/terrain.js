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

export const AIR_SPAWN = { x: 30, y: 200, z: -480 };
export const COMBAT = { x: 160, y: 220, z: -1080 };
export const TOWER = { x: 42, z: 250, r: 3.1, h: 34 };

export const PYLONS = [
  { x: 520, z: -760 },
  { x: 760, z: -980 },
  { x: 460, z: -1240 },
  { x: 680, z: -540 },
  { x: 900, z: -820 },
];

export function bridgeSpec() {
  const x = -500;
  const z = -920;
  return { x, z, deck: 23.5, halfAcross: 100, halfWide: 5.5, thick: 1.1 };
}

export function hash2(ix, iz) {
  let n = Math.imul(ix | 0, 374761393) + Math.imul(iz | 0, 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function noise(x, z) {
  const x0 = Math.floor(x);
  const z0 = Math.floor(z);
  const tx = x - x0;
  const tz = z - z0;
  const sx = tx * tx * (3 - 2 * tx);
  const sz = tz * tz * (3 - 2 * tz);
  const a = hash2(x0, z0);
  const b = hash2(x0 + 1, z0);
  const c = hash2(x0, z0 + 1);
  const d = hash2(x0 + 1, z0 + 1);
  return a + (b - a) * sx + (c - a) * sz + (a - b - c + d) * sx * sz;
}

function fbm(x, z) {
  let f = 0;
  let a = 0.5;
  let s = 0;
  for (let i = 0; i < 5; i++) {
    f += a * noise(x, z);
    s += a;
    x = x * 2.03 + 1.7;
    z = z * 2.03 - 2.1;
    a *= 0.5;
  }
  return f / s;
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

export function terrainHeight(x, z) {
  const n = fbm(x * 0.00042, z * 0.00042);
  const n2 = fbm(x * 0.0011 + 12, z * 0.0011 - 6);
  let h = 18 + n * 30 + n2 * 12;

  const mtn = Math.exp(-((x - 1900) * (x - 1900)) / (2 * 700 * 700));
  const rid = fbm(x * 0.0013 + 4, z * 0.0013);
  h += mtn * (36 + rid * 230);

  const north = Math.exp(-((z + 1900) * (z + 1900)) / (2 * 520 * 520))
    * Math.exp(-((x - 200) * (x - 200)) / (2 * 900 * 900));
  h += north * 100 * fbm(x * 0.002 + 2, z * 0.002);

  const isle = Math.exp(-((x + 1580) * (x + 1580) + (z + 220) * (z + 220)) / (2 * 170 * 170));

  const bay = Math.exp(-((x + 1600) * (x + 1600)) / (2 * 820 * 820) - ((z + 80) * (z + 80)) / (2 * 980 * 980));
  h = h * (1 - bay * 0.96) + 3.2 * bay * 0.96;
  h += isle * 34;

  // East-west river at z = -920, opening into the western bay.
  const along = clamp01((x + 1750) / 200) * clamp01((280 - x) / 200);
  const across = Math.exp(-((z + 920) * (z + 920)) / (2 * 62 * 62));
  const depth = 15 + 12 * clamp01(-x / 900);
  h -= across * along * depth;

  // Shore just south of the field, so the strip looks onto open water.
  const south = clamp01((z - 690) / 150);
  if (south > 0) {
    const shelf = 3.2 + Math.sin(x * 0.007) * 1.3;
    h = h * (1 - south) + shelf * south;
  }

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
  if (Math.abs(h - AIR_H) < 1.6) return PALETTE.sand;
  if (h < WATER + 0.4) return PALETTE.waterDeep;
  const slope = Math.hypot(terrainHeight(x + 18, z) - h, terrainHeight(x, z + 18) - h) / 18;
  if (h < WATER + 3.1 && slope < 0.35) return PALETTE.sand;
  if (h > 190 || slope > 0.62) return PALETTE.rock;
  if (slope > 0.34 || h > 110) return PALETTE.rockDark;
  if (h < 42) return PALETTE.scrub;
  return PALETTE.scrubDeep;
}
