// Single source for every color in FPV Jet.
// favicon.svg duplicates field #14181c, signal #c4502c, and ink #e7e1d4.

export const PALETTE = {
  field: 0x14181c,
  ink: 0xe7e1d4,
  slate: 0x3e474f,
  haze: 0x8e8172,
  skyZenith: 0x1c3c4e,
  skyHigh: 0x3e6a76,
  skyHorizon: 0xe39a52,
  sun: 0xf2c48a,
  sand: 0xc6a56f,
  sandDeep: 0x8d6c43,
  rock: 0x6a5e53,
  rockDark: 0x443e38,
  scrub: 0x5a6a3c,
  scrubDeep: 0x3d4a2a,
  water: 0x2b6c78,
  waterDeep: 0x143e49,
  hull: 0xd9d3c6,
  hullDeep: 0xb5afa2,
  enemy: 0x4c5660,
  enemyDeep: 0x2e353c,
  signal: 0xc4502c,
  brass: 0xc9a227,
  sea: 0x7ba3a8,
  canopy: 0x16343a,
  cloud: 0xe5d4c0,
  cloudDeep: 0xcdb89f,
};

// World-space sun. Shared by the sky disc and the facet lighting.
export const SUN_DIR = [0.58, 0.46, -0.42];

export const SKIN = [
  { name: "PORCELAIN", hex: 0xf0d2b4 },
  { name: "SAND", hex: 0xe0b08a },
  { name: "AMBER", hex: 0xc48a62 },
  { name: "CHESTNUT", hex: 0x8d5a3c },
  { name: "UMBER", hex: 0x5c3a2a },
  { name: "DEEP", hex: 0x3a241c },
];

export const HAIR = [
  { name: "JET", hex: 0x1c1916 },
  { name: "BROWN", hex: 0x4a3428 },
  { name: "STRAW", hex: 0xc6a56f },
  { name: "ASH", hex: 0x8e8a84 },
  { name: "RUST", hex: 0x8d3f2e },
];

export const VISOR = [
  { name: "NIGHT", hex: 0x1c3c4e },
  { name: "SEA", hex: 0x7ba3a8 },
  { name: "SIGNAL", hex: 0xc4502c },
  { name: "BRASS", hex: 0xc9a227 },
  { name: "SMOKE", hex: 0x443e38 },
];

export const SUIT = [
  { name: "SLATE", hex: 0x3e474f },
  { name: "OLIVE", hex: 0x5a6a3c },
  { name: "BRICK", hex: 0x8d3f2e },
  { name: "NAVY", hex: 0x1c3c4e },
  { name: "KHAKI", hex: 0xc6a56f },
  { name: "BLACK", hex: 0x14181c },
];

export const PATCH_COLOR = [
  { name: "SIGNAL", hex: 0xc4502c },
  { name: "BRASS", hex: 0xc9a227 },
  { name: "SEA", hex: 0x7ba3a8 },
];

export function hexToCss(hex) {
  return "#" + hex.toString(16).padStart(6, "0");
}

export function applyPalette(root = document.documentElement) {
  for (const [name, hex] of Object.entries(PALETTE)) {
    root.style.setProperty("--" + name, hexToCss(hex));
  }
}
