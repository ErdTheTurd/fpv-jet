import { PALETTE } from "./palette.js";
import { clamp01 } from "./util.js";
import { WORLD_D, WORLD_W, deltaWrap, wrapAxis } from "./wrap.js";

export { WORLD_W, WORLD_D } from "./wrap.js";
export const WATER = 14;
export const AIR_H = 22;
export const GEAR = 0.96;

// Eight strips spread along the coast. Heading 0 runs the pavement along Z.
export const STRIPS = [
  { id: "HOME", x: 40, z: 180, heading: 0, halfW: 18, halfL: 280 },
  { id: "NORTH", x: 2500, z: 4600, heading: -0.35, halfW: 16, halfL: 250 },
  { id: "CAPE", x: 2400, z: -2800, heading: 0.2, halfW: 16, halfL: 250 },
  { id: "RIDGE", x: 5400, z: 900, heading: 1.15, halfW: 16, halfL: 240 },
  { id: "BAY", x: 4100, z: -6400, heading: 0.45, halfW: 16, halfL: 250 },
  { id: "WEST", x: 200, z: -5600, heading: 0.85, halfW: 16, halfL: 240 },
  { id: "DUNE", x: 6900, z: 3800, heading: -0.15, halfW: 16, halfL: 250 },
  { id: "SOUTH", x: 3100, z: 8200, heading: 0.65, halfW: 16, halfL: 240 },
];

export const AIRFIELD = { x: STRIPS[0].x, z: STRIPS[0].z, halfW: 190, halfL: 520 };
export const RUNWAY = { x: STRIPS[0].x, z: STRIPS[0].z, halfW: STRIPS[0].halfW, halfL: STRIPS[0].halfL };

export const SPAWN = { x: 40, z: 400 };
export const AIR_SPAWN = { x: 260, y: 190, z: -240 };
export const COMBAT = { x: 320, y: 200, z: -480 };
export const TOWER = { x: 110, z: 250, r: 3.1, h: 34 };

export const TOWNS = [
  { x: 980, z: 60 },
  { x: 3600, z: 2400 },
  { x: 2200, z: -4700 },
  { x: 6100, z: -1800 },
];
export const TOWN = TOWNS[0];
export const HARBORS = [
  { x: -700, z: 420 },
  { x: 900, z: -3900 },
  { x: 4800, z: 2100 },
];
export const HARBOR = HARBORS[0];
export const PEAKS = [
  { x: 2100, z: -900, rx: 220, rz: 160, h: 230 },
  { x: 4700, z: -4200, rx: 260, rz: 180, h: 280 },
  { x: 1500, z: 6400, rx: 200, rz: 150, h: 190 },
  { x: 7200, z: 900, rx: 180, rz: 140, h: 160 },
];
export const CANYON = { x: 3200, z: -2100 };
export const ANVIL = PEAKS[0];

export const PYLONS = [
  { x: 760, z: -80 },
  { x: 1400, z: -900 },
  { x: 2900, z: 1400 },
  { x: 3600, z: -900 },
  { x: 5200, z: -300 },
  { x: 1800, z: 3000 },
  { x: 800, z: -3200 },
  { x: 4500, z: 5200 },
];

export const BRIDGES = [
  { x: 620, z: -420, deck: 36, halfAcross: 70, halfWide: 6, thick: 1.2 },
  { x: 2500, z: 2100, deck: 42, halfAcross: 64, halfWide: 6, thick: 1.2 },
];

export function bridgeSpec() {
  return BRIDGES[0];
}

export function shoreX(z) {
  const wz = wrapAxis(z, WORLD_D);
  return -1100
    + Math.sin(wz * 0.00026) * 2100
    + Math.sin(wz * 0.00009 + 0.6) * 980;
}

function localStrip(strip, x, z) {
  const dx = deltaWrap(strip.x, x, WORLD_W);
  const dz = deltaWrap(strip.z, z, WORLD_D);
  const c = Math.cos(strip.heading);
  const s = Math.sin(strip.heading);
  return {
    lx: dx * c + dz * s,
    lz: -dx * s + dz * c,
  };
}

export function stripAt(x, z, tight) {
  for (const strip of STRIPS) {
    const { lx, lz } = localStrip(strip, x, z);
    const extraW = tight ? 0 : 70;
    const extraL = tight ? 0 : 50;
    if (Math.abs(lx) <= strip.halfW + extraW && Math.abs(lz) <= strip.halfL + extraL) return strip;
  }
  return null;
}

export function nearestStrip(x, z) {
  let best = STRIPS[0];
  let bestD = Infinity;
  for (const strip of STRIPS) {
    const dx = deltaWrap(strip.x, x, WORLD_W);
    const dz = deltaWrap(strip.z, z, WORLD_D);
    const d = Math.hypot(dx, dz);
    if (d < bestD) {
      best = strip;
      bestD = d;
    }
  }
  return { strip: best, dist: bestD };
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

export function onRunway(x, z) {
  return stripAt(x, z, true);
}

export function onPad(x, z) {
  return stripAt(x, z, false);
}

export function onAirfield(x, z) {
  return !!onPad(x, z);
}

function hill(x, z, scale) {
  const ix = Math.floor(x / scale);
  const iz = Math.floor(z / scale);
  const fx = x / scale - ix;
  const fz = z / scale - iz;
  const sx = fx * fx * (3 - 2 * fx);
  const sz = fz * fz * (3 - 2 * fz);
  const n = (a, b) => hash2(a, b) * 2 - 1;
  const ab = n(ix, iz) + (n(ix + 1, iz) - n(ix, iz)) * sx;
  const cd = n(ix, iz + 1) + (n(ix + 1, iz + 1) - n(ix, iz + 1)) * sx;
  return ab + (cd - ab) * sz;
}

function flattenStrips(h, x, z) {
  let out = h;
  for (const strip of STRIPS) {
    const { lx, lz } = localStrip(strip, x, z);
    const fw = 90;
    const fl = 70;
    if (Math.abs(lx) > strip.halfW + fw || Math.abs(lz) > strip.halfL + fl) continue;
    const kx = Math.abs(lx) <= strip.halfW ? 1 : 1 - (Math.abs(lx) - strip.halfW) / fw;
    const kz = Math.abs(lz) <= strip.halfL ? 1 : 1 - (Math.abs(lz) - strip.halfL) / fl;
    const s = smooth01(Math.min(kx, kz));
    out = out * (1 - s) + AIR_H * s;
  }
  return out;
}

export function terrainHeight(x, z) {
  const wx = wrapAxis(x, WORLD_W);
  const wz = wrapAxis(z, WORLD_D);
  const shore = shoreX(wz);
  const inland = wx - shore;
  let h = inland < 0 ? 2.2 + Math.max(-40, inland) * 0.012 : 7 + smooth01(Math.min(1, inland / 340)) * 20;

  if (inland > -30) {
    const big = hill(wx, wz, 520) * 0.5 + 0.5;
    const small = hill(wx + 90, wz - 40, 210) * 0.5 + 0.5;
    const coastFade = smooth01(clamp01((inland + 10) / 240));
    h += (big * 38 + small * 14) * coastFade;
  }

  for (const peak of PEAKS) {
    h += smooth01(Math.min(1, tBlob(wx, wz, peak.x, peak.z, peak.rx, peak.rz) * 1.25)) * peak.h;
  }

  const slot = tGaussZ(wz, CANYON.z, 90) * tGaussX(wx, CANYON.x, 420);
  h = h * (1 - slot * 0.72) + 16 * slot * 0.72;
  h += tGaussX(wx, CANYON.x - 180, 70) * tGaussZ(wz, CANYON.z, 220) * 90;
  h += tGaussX(wx, CANYON.x + 200, 80) * tGaussZ(wz, CANYON.z, 240) * 110;

  const ridge = tGaussZ(wz, 5100, 220) * smooth01(clamp01((wx - 800) / 600));
  h += ridge * 140;

  h = flattenStrips(h, wx, wz);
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
  if (onPad(x, z)) return PALETTE.sand;
  if (onRunway(x, z)) return PALETTE.slate;
  if (h < WATER + 0.35) return PALETTE.waterDeep;
  if (h < WATER + 2.4) return PALETTE.sand;
  if (Math.abs(deltaWrap(CANYON.x, x, WORLD_W)) < 120 && Math.abs(deltaWrap(CANYON.z, z, WORLD_D)) < 500 && h < 48) {
    return PALETTE.rockDark;
  }
  if (h > 200) return PALETTE.rock;
  if (h > 120) return PALETTE.rockDark;
  for (const town of TOWNS) {
    if (Math.hypot(deltaWrap(town.x, x, WORLD_W), deltaWrap(town.z, z, WORLD_D)) < 150) return PALETTE.sandDeep;
  }
  if (h < 36) return PALETTE.scrub;
  return PALETTE.scrubDeep;
}