import * as THREE from "../vendor/three/three.module.min.js";
import { BOX, CONE, CYL, Painter, compose } from "./geom.js";
import { PALETTE } from "./palette.js";
import { assignRole, SHADOW } from "./style.js";
import {
  AIR_H,
  ANVIL,
  HARBOR,
  SPAWN,
  TOWER,
  TOWN,
  WATER,
  WORLD_D,
  WORLD_W,
  bridgeSpec,
  hash2,
  onRunway,
  shoreX,
  terrainHeight,
  terrainTint,
} from "./terrain.js";

function put(painter, x, y, z, sx, sy, sz, color, rx = 0, ry = 0, rz = 0) {
  painter.add(BOX, compose(x, y, z, sx, sy, sz, rx, ry, rz), color);
}

function solid(geo, material, role) {
  const mesh = new THREE.Mesh(geo, material);
  assignRole(mesh, role, SHADOW[role] || SHADOW.none);
  return mesh;
}

function buildWorldTile(mats) {
  const root = new THREE.Group();
  const terrain = buildTerrain(mats.ground);
  root.add(terrain);

  const props = new Painter();
  const lights = new Painter();
  addRunway(props);
  addTown(props);
  addTower(props, lights);
  addBridge(props);
  addShack(props);
  addWreck(props);
  addScatter(props);
  root.add(solid(props.geometry(), mats.prop, "prop"));
  root.add(solid(lights.geometry(), mats.unlit, "unlit"));

  const windsock = buildWindsock(mats);
  root.add(windsock);

  const water = buildWater(mats.water);
  root.add(water.mesh);

  const clouds = buildClouds(mats.cloud);
  root.add(clouds);
  return { root, water, clouds, windsock };
}

export function buildWorld(mats) {
  const template = buildWorldTile(mats);
  const tiles = new THREE.Group();
  const tileInstances = [];
  for (let iz = -1; iz <= 1; iz++) {
    for (let ix = -1; ix <= 1; ix++) {
      const tile = template.root.clone(true);
      tile.userData.tile = [ix, iz];
      tiles.add(tile);
      tileInstances.push(tile);
    }
  }
  const root = tiles;
  return {
    root,
    water: template.water,
    clouds: template.clouds,
    windsock: template.windsock,
    tiles: tileInstances,
    tileSize: [WORLD_W, WORLD_D],
  };
}

function buildTerrain(material) {
  const seg = 128;
  const sizeX = WORLD_W;
  const sizeZ = WORLD_D;
  const geo = new THREE.PlaneGeometry(sizeX, sizeZ, seg, seg);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const tint = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const h = terrainHeight(x, z);
    pos.setY(i, onRunway(x, z) ? AIR_H - 0.7 : h);
    tint.set(terrainTint(x, z, h));
    colors[i * 3] = tint.r;
    colors[i * 3 + 1] = tint.g;
    colors[i * 3 + 2] = tint.b;
  }
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  const flat = geo.toNonIndexed();
  geo.dispose();
  flat.computeVertexNormals();
  const mesh = solid(flat, material, "ground");
  mesh.matrixAutoUpdate = false;
  mesh.updateMatrix();
  return mesh;
}

function addRunway(p) {
  const y = AIR_H + 0.06;
  put(p, RUNWAY_CENTER.x, y - 0.12, RUNWAY_CENTER.z, 36, 0.24, 520, PALETTE.slate);
  put(p, -15.5, y + 0.04, RUNWAY_CENTER.z, 0.35, 0.04, 500, PALETTE.ink);
  put(p, 15.5, y + 0.04, RUNWAY_CENTER.z, 0.35, 0.04, 500, PALETTE.ink);
  for (let i = -14; i <= 14; i++) {
    put(p, 0, y + 0.05, RUNWAY_CENTER.z + i * 16, 0.55, 0.04, 7, PALETTE.ink);
  }
  for (const end of [-250, 250]) {
    for (let i = 0; i < 6; i++) {
      put(p, -12 + i * 4.6, y + 0.05, RUNWAY_CENTER.z + end, 2.2, 0.04, 1.1, PALETTE.ink);
    }
  }
  put(p, 0, y + 0.06, SPAWN.z - 18, 4, 0.04, 4, PALETTE.sand);
  put(p, 7.5, y + 0.07, SPAWN.z + 40, 3.2, 0.03, 8, PALETTE.rockDark);
  put(p, -9, y + 0.07, 40, 2.4, 0.03, 14, PALETTE.field);
}

function addTown(p) {
  const blocks = [
    [0, 0, 9, 6, 11, PALETTE.sandDeep],
    [16, 8, 6, 11, 7, PALETTE.hullDeep],
    [-14, 10, 7, 4, 8, PALETTE.slate],
    [8, -16, 5, 8, 5, PALETTE.rockDark],
    [-8, -14, 4, 14, 4, PALETTE.field],
    [22, -6, 8, 3, 6, PALETTE.sand],
  ];
  for (const [dx, dz, w, h, d, color] of blocks) {
    const x = TOWN.x + dx;
    const z = TOWN.z + dz;
    const ground = terrainHeight(x, z);
    put(p, x, ground + h * 0.5, z, w, h, d, color);
    put(p, x, ground + h + 0.2, z, w + 0.6, 0.4, d + 0.6, PALETTE.slate);
  }
  const hx = HARBOR.x;
  const hz = HARBOR.z;
  const hy = Math.max(terrainHeight(hx, hz), WATER);
  put(p, hx, hy + 0.4, hz, 8, 0.5, 36, PALETTE.slate);
  put(p, hx - 6, WATER + 1.2, hz + 20, 4, 1.4, 18, PALETTE.hullDeep, 0.04, 0.2, 0);
  put(p, hx + 10, WATER + 0.9, hz - 16, 3.2, 1.1, 12, PALETTE.sandDeep, -0.03, -0.3, 0);
  const lx = shoreX(-640) + 28;
  const lz = -640;
  const lh = terrainHeight(lx, lz);
  put(p, lx, lh + 7, lz, 2.2, 14, 2.2, PALETTE.ink);
  put(p, lx, lh + 14.4, lz, 3.4, 0.6, 3.4, PALETTE.signal);
  put(p, ANVIL.x, terrainHeight(ANVIL.x, ANVIL.z) + 1.2, ANVIL.z, 6, 2.2, 6, PALETTE.sand);
}

const RUNWAY_CENTER = { x: 0, z: 140 };

function addTower(p, lights) {
  const base = terrainHeight(TOWER.x, TOWER.z);
  put(p, TOWER.x, base + 16, TOWER.z, 1.3, 32, 1.3, PALETTE.slate);
  put(p, TOWER.x, base + 26, TOWER.z, 8, 0.35, 0.35, PALETTE.hullDeep);
  put(p, TOWER.x, base + 20, TOWER.z, 5.5, 0.28, 0.28, PALETTE.hullDeep);
  put(p, TOWER.x, base + 8, TOWER.z, 3.2, 2.4, 3.2, PALETTE.rockDark);
  lights.add(BOX, compose(TOWER.x, base + 32.6, TOWER.z, 1.5, 1.3, 1.5), PALETTE.signal);
}

function addBridge(p) {
  const b = bridgeSpec();
  const deck = b.deck;
  put(p, b.x, deck, b.z, b.halfWide * 2, b.thick, b.halfAcross * 2, PALETTE.slate);
  put(p, b.x - b.halfWide, deck + 0.7, b.z, 0.25, 0.7, b.halfAcross * 2, PALETTE.hullDeep);
  put(p, b.x + b.halfWide, deck + 0.7, b.z, 0.25, 0.7, b.halfAcross * 2, PALETTE.hullDeep);
  for (const side of [-1, 1]) {
    put(p, b.x, deck - 3.2, b.z + side * 40, 1.4, 6, 1.4, PALETTE.rockDark);
  }
  put(p, b.x, deck + 1.3, b.z, 0.4, 0.35, 8, PALETTE.brass);
}

function addShack(p) {
  const y = AIR_H;
  put(p, 30, y + 1.15, 292, 5.5, 2.3, 4.2, PALETTE.rockDark);
  put(p, 30, y + 1.15, 294.3, 1.2, 1.6, 0.12, PALETTE.brass);
  put(p, 26, y + 0.45, 300, 0.7, 0.9, 0.7, PALETTE.signal);
  put(p, 34, y + 0.45, 300, 0.7, 0.9, 0.7, PALETTE.slate);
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
    put(p, x, h + 1.1, z, 2.4, 1.6, 1.8, PALETTE.rock, 0.2, 0.4, 0.1);
  }
}

function buildWindsock(mats) {
  const group = new THREE.Group();
  const y = AIR_H;
  const pole = new Painter();
  put(pole, -26, y + 3.4, 338, 0.18, 6.8, 0.18, PALETTE.slate);
  group.add(solid(pole.geometry(), mats.prop, "prop"));
  const wag = new THREE.Group();
  wag.position.set(-26, y + 6.7, 338);
  const cloth = new Painter();
  cloth.add(CONE, compose(0, 0, -0.7, 0.28, 1.3, 0.28, -Math.PI / 2, 0, 0), PALETTE.signal);
  wag.add(solid(cloth.geometry(), mats.prop, "prop"));
  group.add(wag);
  group.userData.wag = wag;
  return group;
}

function buildWater(material) {
  const seg = 28;
  const size = Math.max(WORLD_W, WORLD_D) + 120;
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

function buildClouds(material) {
  const p = new Painter();
  for (let i = 0; i < 8; i++) {
    const x = (hash2(i, 3) - 0.5) * 3400;
    const z = (hash2(3, i) - 0.5) * 3400;
    const y = 380 + hash2(i, 8) * 160;
    const blobs = 3 + (i % 3);
    for (let k = 0; k < blobs; k++) {
      const ox = (hash2(i + k, k) - 0.5) * 36;
      const oz = (hash2(k, i + 2) - 0.5) * 22;
      const oy = (hash2(k + 5, i) - 0.5) * 8;
      const rx = 10 + hash2(k, i + 9) * 16;
      const rz = rx * (0.55 + hash2(i, k) * 0.35);
      const ry = 3.2 + (k % 2) * 1.4;
      p.loft([
        { x: x + ox, y: y + oy, z: z + oz - rz, rx: rx * 0.35, ry: ry * 0.4 },
        { x: x + ox, y: y + oy + ry * 0.3, z: z + oz, rx, ry },
        { x: x + ox, y: y + oy, z: z + oz + rz * 0.8, rx: rx * 0.3, ry: ry * 0.35 },
      ], 7, k % 2 ? PALETTE.cloud : PALETTE.cloudDeep, true, "z");
    }
  }
  return solid(p.geometry(), material, "cloud");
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
  const [w, d] = world.tileSize || [WORLD_W, WORLD_D];
  const anchorX = Math.round(x / w) * w;
  const anchorZ = Math.round(z / d) * d;
  if (world.tiles) {
    for (const tile of world.tiles) {
      const [ix, iz] = tile.userData.tile;
      tile.position.set(anchorX + ix * w, 0, anchorZ + iz * d);
    }
  }
  world.water.update(time, x, z);
  world.clouds.position.x = Math.sin(time * 0.05) * 36;
  world.clouds.position.z = Math.cos(time * 0.04) * 24;
  const wag = world.windsock.userData.wag;
  if (wag) wag.rotation.y = Math.sin(time * 0.9) * 0.35 + 0.2;
}
