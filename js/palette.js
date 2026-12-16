// Five cores for the dusk coast. Every other swatch is a lighter or darker mix of these.
// favicon.svg uses night #1c2426, rust #b8432c, paper #e4dccb.

export const CORE = {
  night: 0x1c2426,
  sand: 0xc6a56a,
  rust: 0xb8432c,
  sea: 0x2c6670,
  paper: 0xe4dccb,
};

export const PALETTE = {
  field: 0x1c2426,
  ink: 0xe4dccb,
  slate: 0x2a383c,
  haze: 0x8d7350,
  skyZenith: 0x1c2426,
  skyHigh: 0x2c6670,
  skyHorizon: 0xc6a56a,
  sun: 0xd4894a,
  sand: 0xc6a56a,
  sandDeep: 0x7a6240,
  rock: 0x5a4e42,
  rockDark: 0x3a322c,
  scrub: 0x5c4a32,
  scrubDeep: 0x3e3428,
  water: 0x2c6670,
  waterDeep: 0x1a3c42,
  hull: 0xe4dccb,
  hullDeep: 0xc4b8a4,
  enemy: 0x3a4548,
  enemyDeep: 0x242c2e,
  signal: 0xb8432c,
  brass: 0xc6a56a,
  sea: 0x2c6670,
  canopy: 0x1c2426,
  cloud: 0xe4dccb,
  cloudDeep: 0xc4b8a4,
};

// World-space sun. Shared by the sky disc and the facet lighting.
export const SUN_DIR = [0.58, 0.46, -0.42];

export const SKIN = [
  { name: "PAPER", hex: 0xe4dccb },
  { name: "SAND", hex: 0xc6a56a },
  { name: "RUST", hex: 0xc47a52 },
  { name: "CLAY", hex: 0x8a5a3a },
  { name: "UMBER", hex: 0x5c3a2c },
  { name: "NIGHT", hex: 0x3a2822 },
];

export const HAIR = [
  { name: "NIGHT", hex: 0x1c2426 },
  { name: "UMBER", hex: 0x5c3a2c },
  { name: "SAND", hex: 0xc6a56a },
  { name: "ASH", hex: 0xc4b8a4 },
  { name: "RUST", hex: 0xb8432c },
];

export const VISOR = [
  { name: "NIGHT", hex: 0x1c2426 },
  { name: "SEA", hex: 0x2c6670 },
  { name: "RUST", hex: 0xb8432c },
  { name: "SAND", hex: 0xc6a56a },
  { name: "SMOKE", hex: 0x3a322c },
];

export const SUIT = [
  { name: "SLATE", hex: 0x2a383c },
  { name: "DUNE", hex: 0x5c4a32 },
  { name: "RUST", hex: 0x8a3a28 },
  { name: "SEA", hex: 0x1a3c42 },
  { name: "KHAKI", hex: 0xc6a56a },
  { name: "NIGHT", hex: 0x1c2426 },
];

export const PATCH_COLOR = [
  { name: "RUST", hex: 0xb8432c },
  { name: "SAND", hex: 0xc6a56a },
  { name: "SEA", hex: 0x2c6670 },
];

export function hexToCss(hex) {
  return "#" + hex.toString(16).padStart(6, "0");
}

export function applyPalette(root = document.documentElement) {
  for (const [name, hex] of Object.entries(PALETTE)) {
    root.style.setProperty("--" + name, hexToCss(hex));
  }
}
