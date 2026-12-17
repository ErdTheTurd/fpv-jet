import * as THREE from "../vendor/three/three.module.min.js";
import { BOX, CONE, CYL, Painter, compose } from "./geom.js";
import { PALETTE } from "./palette.js";
import { assignRole, SHADOW } from "./style.js";
import {
  AIR_H,
  ANVIL,
  BRIDGES,
  HARBORS,
  STRIPS,
  TOWER,
  TOWNS,
  WATER,
  WORLD_D,
  WORLD_W,
  onRunway,
  shoreX,
  terrainHeight,
  terrainTint,
} from "./terrain.js";

const PATCH = 14000;
const PATCH_SEG = 112;

function put(painter, x, y, z, sx, sy, sz, color, rx = 0, ry = 0, rz = 0) {
  painter.add(BOX, compose(x, y, z, sx, sy, sz, rx, ry, rz), color);
}

function solid(geo, material, role) {
  const mesh = new THREE.Mesh(geo, material);
  assignRole(mesh, role, SHADOW[role] || SHADOW.none);
  return mesh;
}

export function buildWorld(mats) {
  const root = new THREE.Group();
  const terrain = buildTerrain(mats.ground);
  root.add(terrain.mesh);

  const props = new Painter();
  const lights = new Painter();
  for (const strip of STRIPS) addStrip(props, strip);
  addTowns(props);
  addTower(props, lights);
  for (const bridge of BRIDGES) addBridge(props, bridge);
  addWreck(props);
  addScatter(props);
  root.add(solid(props.geometry(), mats.prop, "prop"));
  root.add(solid(lights.geometry(), mats.unlit, "unlit"));

  const socks = [];
  for (const strip of STRIPS) {
    const sock = buildWindsock(mats, strip);
    root.add(sock);
    socks.push(sock);
  }

  const water = buildWater(mats.water);
  root.add(water.mesh);
  return {
    root,
    water,
    windsock: socks[0],
    socks,
    terrain,
    tiles: null,
    tileSize: [WORLD_W, WORLD_D],
  };
}

function samplePatch(geo, originX, originZ) {
  const pos = geo.attributes.position;
  const colors = geo.attributes.color;
  const tint = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = originX + pos.getX(i);
    const z = originZ + pos.getZ(i);
    const h = terrainHeight(x, z);
    pos.setY(i, onRunway(x, z) ? AIR_H - 0.55 : h < WATER ? WATER - 0.35 : h);
    tint.set(terrainTint(x, z, h));
    colors.setXYZ(i, tint.r, tint.g, tint.b);
  }
  pos.needsUpdate = true;
  colors.needsUpdate = true;
  geo.computeVertexNormals();
  geo.attributes.normal.needsUpdate = true;
}

function buildTerrain(material) {
  const geo = new THREE.PlaneGeometry(PATCH, PATCH, PATCH_SEG, PATCH_SEG);
  geo.rotateX(-Math.PI / 2);
  const colors = new Float32Array(geo.attributes.position.count * 3);
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  samplePatch(geo, 0, 0);
  const mesh = solid(geo, material, "ground");
  mesh.position.set(0, 0, 0);
  return { mesh, geo, originX: 0, originZ: 0 };
}

function stripWorld(strip, lx, lz) {
  const c = Math.cos(strip.heading);
  const s = Math.sin(strip.heading);
  return [strip.x + lx * c - lz * s, strip.z + lx * s + lz * c];
}

function addStrip(p, strip) {
  const y = AIR_H + 0.08;
  const ry = strip.heading;
  const slab = (lx, lz, sx, sy, sz, color) => {
    const [x, z] = stripWorld(strip, lx, lz);
    put(p, x, y, z, sx, sy, sz, color, 0, ry, 0);
  };
  slab(0, 0, strip.halfW * 2, 0.22, strip.halfL * 2, PALETTE.slate);
  slab(-strip.halfW + 1.2, 0, 0.35, 0.06, strip.halfL * 2 - 16, PALETTE.ink);
  slab(strip.halfW - 1.2, 0, 0.35, 0.06, strip.halfL * 2 - 16, PALETTE.ink);
  const dashes = Math.floor(strip.halfL / 18);
  for (let i = -dashes; i <= dashes; i++) slab(0, i * 18, 0.55, 0.05, 7, PALETTE.ink);
  for (const end of [-1, 1]) {
    for (let i = 0; i < 5; i++) slab(-10 + i * 5, end * (strip.halfL - 8), 2.1, 0.05, 1.1, PALETTE.ink);
  }
  slab(34, 40, 5.2, 2.2, 4, PALETTE.rockDark);
  slab(34, 42, 1.1, 1.5, 0.12, PALETTE.brass);
}

function addTowns(p) {
  const blocks = [
    [0, 0, 9, 6, 11, PALETTE.sandDeep],
    [16, 8, 6, 11, 7, PALETTE.hullDeep],
    [-14, 10, 7, 4, 8, PALETTE.slate],
    [8, -16, 5, 8, 5, PALETTE.rockDark],
    [-8, -14, 4, 14, 4, PALETTE.field],
    [22, -6, 8, 3, 6, PALETTE.sand],
  ];
  for (const town of TOWNS) {
    for (const [dx, dz, w, h, d, color] of blocks) {
      const x = town.x + dx;
      const z = town.z + dz;
      const ground = Math.max(terrainHeight(x, z), WATER);
      put(p, x, ground + h * 0.5, z, w, h, d, color);
      put(p, x, ground + h + 0.2, z, w + 0.6, 0.4, d + 0.6, PALETTE.slate);
    }
  }
  for (const harbor of HARBORS) {
    const hy = Math.max(terrainHeight(harbor.x, harbor.z), WATER);
    put(p, harbor.x, hy + 0.4, harbor.z, 8, 0.5, 36, PALETTE.slate);
    put(p, harbor.x - 6, WATER + 1.2, harbor.z + 20, 4, 1.4, 18, PALETTE.hullDeep, 0.04, 0.2, 0);
    put(p, harbor.x + 10, WATER + 0.9, harbor.z - 16, 3.2, 1.1, 12, PALETTE.sandDeep, -0.03, -0.3, 0);
  }
  const beacons = [[shoreX(2400) + 40, 2400], [shoreX(-5100) + 50, -5100], [shoreX(7000) + 36, 7000]];
  for (const [lx, lz] of beacons) {
    const lh = terrainHeight(lx, lz);
    put(p, lx, lh + 7, lz, 2.2, 14, 2.2, PALETTE.ink);
    put(p, lx, lh + 14.4, lz, 3.4, 0.6, 3.4, PALETTE.signal);
  }
  put(p, ANVIL.x, terrainHeight(ANVIL.x, ANVIL.z) + 1.2, ANVIL.z, 6, 2.2, 6, PALETTE.sand);
}

function addTower(p, lights) {
  const base = terrainHeight(TOWER.x, TOWER.z);
  put(p, TOWER.x, base + 16, TOWER.z, 1.3, 32, 1.3, PALETTE.slate);
  put(p, TOWER.x, base + 26, TOWER.z, 8, 0.35, 0.35, PALETTE.hullDeep);
  put(p, TOWER.x, base + 20, TOWER.z, 5.5, 0.28, 0.28, PALETTE.hullDeep);
  put(p, TOWER.x, base + 8, TOWER.z, 3.2, 2.4, 3.2, PALETTE.rockDark);
  lights.add(BOX, compose(TOWER.x, base + 32.6, TOWER.z, 1.5, 1.3, 1.5), PALETTE.signal);
}

function addBridge(p, b) {
  const deck = b.deck;
  put(p, b.x, deck, b.z, b.halfWide * 2, b.thick, b.halfAcross * 2, PALETTE.slate);
  put(p, b.x - b.halfWide, deck + 0.7, b.z, 0.25, 0.7, b.halfAcross * 2, PALETTE.hullDeep);
  put(p, b.x + b.halfWide, deck + 0.7, b.z, 0.25, 0.7, b.halfAcross * 2, PALETTE.hullDeep);
  const plant = (z, sx, sz) => {
    const ground = Math.max(terrainHeight(b.x, z), WATER);
    const top = deck - b.thick * 0.5;
    const h = Math.max(1.2, top - ground);
    put(p, b.x, ground + h * 0.5, z, sx, h, sz, PALETTE.rockDark);
  };
  for (const side of [-1, 1]) plant(b.z + side * 40, 1.6, 1.6);
  for (const side of [-1, 1]) plant(b.z + side * (b.halfAcross - 3), b.halfWide * 2, 6);
  put(p, b.x, deck + 1.3, b.z, 0.4, 0.35, 8, PALETTE.brass);
}

function addWreck(p) {
  const x = shoreX(40) - 80;
  const z = 40;
  put(p, x, WATER - 0.1, z, 4.2, 1.5, 14, PALETTE.hullDeep, 0.1, 0.6, 0.15);
  put(p, x + 1, WATER + 1.3, z - 2, 0.28, 2.2, 0.28, PALETTE.rockDark);
}

function addScatter(p) {
  const grove = [
    [520, 180], [548, 210], [500, 230], [560, 160], [490, 150],
    [700, 200], [730, 240], [680, 260],
  ];
  for (const [x, z] of grove) {
    const h = terrainHeight(x, z);
    if (h < WATER + 2) continue;
    put(p, x, h + 0.5, z, 0.22, 0.9, 0.22, PALETTE.rockDark);
    p.add(CONE, compose(x, h + 1.5, z, 0.7, 1.4, 0.7), PALETTE.scrub);
  }
  const rocks = [
    [900, -500], [1120, -700], [980, -1100], [1200, -1400], [860, -900],
  ];
  for (const [x, z] of rocks) {
    const h = terrainHeight(x, z);
    put(p, x, h + 0.8, z, 2.4, 1.6, 1.8, PALETTE.rock, 0.15, 0.4, 0.08);
  }
}

function buildWindsock(mats, strip) {
  const group = new THREE.Group();
  const y = AIR_H;
  const [px, pz] = stripWorld(strip, -28, 90);
  const pole = new Painter();
  put(pole, px, y + 3.4, pz, 0.18, 6.8, 0.18, PALETTE.slate);
  group.add(solid(pole.geometry(), mats.prop, "prop"));
  const wag = new THREE.Group();
  wag.position.set(px, y + 6.7, pz);
  const cloth = new Painter();
  cloth.add(CONE, compose(0, 0, -0.7, 0.28, 1.3, 0.28, -Math.PI / 2, 0, 0), PALETTE.signal);
  wag.add(solid(cloth.geometry(), mats.prop, "prop"));
  group.add(wag);
  group.userData.wag = wag;
  return group;
}

function buildWater(material) {
  const seg = 28;
  const size = 11000;
  const geo = new THREE.PlaneGeometry(size, size, seg, seg);
  geo.rotateX(-Math.PI / 2);
  const flat = geo.toNonIndexed();
  geo.dispose();
  flat.computeVertexNormals();
  const pos = flat.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const c = new THREE.Color(PALETTE.water);
  for (let i = 0; i < pos.count; i++) {
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }
  flat.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  const mesh = solid(flat, material, "water");
  mesh.frustumCulled = false;
  mesh.position.y = WATER;
  return {
    mesh,
    geo: flat,
    update(time, x, z) {
      mesh.position.x = x;
      mesh.position.z = z;
      const arr = flat.attributes.position;
      for (let i = 0; i < arr.count; i++) {
        const wx = arr.getX(i) + x;
        const wz = arr.getZ(i) + z;
        const wave = Math.sin(wx * 0.09 + time * 1.1) * 0.22 + Math.cos(wz * 0.07 - time * 0.8) * 0.16;
        arr.setY(i, wave);
      }
      arr.needsUpdate = true;
    },
  };
}

export function buildHangar(mats) {
  const group = new THREE.Group();
  const p = new Painter();
  put(p, 0, -0.08, 0.4, 7.2, 0.16, 6.2, PALETTE.rockDark);
  put(p, 0, -0.01, 0.4, 0.08, 0.02, 5.4, PALETTE.brass);
  put(p, 0, 1.85, -2.15, 7.4, 3.7, 0.16, PALETTE.slate);
  for (let i = -3; i <= 3; i++) {
    put(p, i * 0.95, 1.85, -2.04, 0.06, 3.5, 0.06, i % 2 ? PALETTE.rockDark : PALETTE.enemyDeep);
  }
  put(p, 0, 3.35, -1.94, 7.4, 0.1, 0.08, PALETTE.brass);
  put(p, -3.55, 1.7, -0.6, 0.14, 3.2, 2.8, PALETTE.slate);
  group.add(solid(p.geometry(), mats.prop, "prop"));
  const stand = new Painter();
  stand.add(CYL, compose(0, 0.09, 0, 0.48, 0.18, 0.48), PALETTE.slate);
  stand.add(CYL, compose(0, 0.19, 0, 0.56, 0.025, 0.56), PALETTE.brass);
  const standMesh = solid(stand.geometry(), mats.prop, "prop");
  group.add(standMesh);
  return group;
}

export function updateWorld(world, time, x, z) {
  if (world.terrain) {
    const dx = x - world.terrain.originX;
    const dz = z - world.terrain.originZ;
    if (dx * dx + dz * dz > 380 * 380) {
      world.terrain.originX = x;
      world.terrain.originZ = z;
      world.terrain.mesh.position.set(x, 0, z);
      samplePatch(world.terrain.geo, x, z);
    }
  }
  world.water.update(time, x, z);
  const socks = world.socks || (world.windsock ? [world.windsock] : []);
  for (const sock of socks) {
    const wag = sock.userData.wag;
    if (wag) wag.rotation.y = Math.sin(time * 0.9 + sock.position.x) * 0.35 + 0.2;
  }
}
