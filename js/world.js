import * as THREE from "../vendor/three/three.module.min.js";
import { BOX, CONE, CYL, Painter, compose } from "./geom.js";
import { createSky } from "./materials.js";
import { PALETTE } from "./palette.js";
import {
  AIR_H,
  SPAWN,
  TOWER,
  WATER,
  bridgeSpec,
  hash2,
  onAirfield,
  onRunway,
  terrainHeight,
  terrainTint,
} from "./terrain.js";

function put(painter, x, y, z, sx, sy, sz, color, rx = 0, ry = 0, rz = 0) {
  painter.add(BOX, compose(x, y, z, sx, sy, sz, rx, ry, rz), color);
}

export function buildWorld(mats) {
  const root = new THREE.Group();
  const sky = createSky();

  const terrain = buildTerrain(mats.lit);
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
  root.add(new THREE.Mesh(props.geometry(), mats.lit));
  root.add(new THREE.Mesh(lights.geometry(), mats.unlit));

  const windsock = buildWindsock(mats);
  root.add(windsock);

  const water = buildWater(mats.lit);
  root.add(water.mesh);

  const clouds = buildClouds(mats.lit);
  root.add(clouds);

  return { root, sky, water, clouds, windsock };
}

function buildTerrain(material) {
  const seg = 200;
  const size = 10000;
  const geo = new THREE.PlaneGeometry(size, size, seg, seg);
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
  const mesh = new THREE.Mesh(flat, material);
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
  const spots = [
    [-980, 80, 6, 4, 8],
    [-940, 120, 4, 7, 5],
    [-1010, 40, 5, 3, 6],
    [-900, 20, 8, 5, 10],
    [-860, -40, 3, 6, 4],
  ];
  for (const [x, z, w, h, d] of spots) {
    const ground = Math.max(terrainHeight(x, z), WATER);
    if (ground > 40) continue;
    put(p, x, ground + h * 0.5, z, w, h, d, h > 5 ? PALETTE.sandDeep : PALETTE.hullDeep);
    put(p, x, ground + h + 0.15, z, w * 1.05, 0.3, d * 1.05, PALETTE.field);
  }
  put(p, -1100, WATER + 0.4, -40, 3, 0.8, 14, PALETTE.hullDeep, 0.05, 0.4, 0);
  put(p, -1096, WATER + 1.6, -34, 0.2, 2.2, 0.2, PALETTE.slate);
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
  const x = -1720;
  const z = -360;
  if (terrainHeight(x, z) > WATER + 1) return;
  put(p, x, WATER - 0.2, z, 4.5, 1.6, 16, PALETTE.hullDeep, 0.08, 0.5, 0.2);
  put(p, x + 1, WATER + 1.4, z - 3, 0.3, 2.4, 0.3, PALETTE.rockDark);
}

function addScatter(p) {
  let trees = 0;
  let rocks = 0;
  const bridge = bridgeSpec();
  for (let iz = -16; iz <= 16; iz++) {
    for (let ix = -16; ix <= 16; ix++) {
      const jx = hash2(ix, iz);
      const jz = hash2(iz + 4, ix - 2);
      const x = ix * 230 + (jx - 0.5) * 170;
      const z = iz * 230 + (jz - 0.5) * 170;
      if (onAirfield(x, z)) continue;
      if (Math.hypot(x - TOWER.x, z - TOWER.z) < 22) continue;
      if (Math.abs(x - bridge.x) < 30 && Math.abs(z - bridge.z) < bridge.halfAcross + 10) continue;
      const h = terrainHeight(x, z);
      if (h < WATER + 2) continue;
      const slope = Math.hypot(terrainHeight(x + 16, z) - h, terrainHeight(x, z + 16) - h) / 16;
      if (trees < 200 && slope < 0.33 && h < 78 && jx > 0.55) {
        const s = 0.75 + jz * 0.7;
        const trunk = h + 0.35 * s;
        put(p, x, trunk, z, 0.18 * s, 0.7 * s, 0.18 * s, PALETTE.rockDark);
        p.add(CONE, compose(x, h + 1.15 * s, z, 0.62 * s, 1.25 * s, 0.62 * s), jx > 0.78 ? PALETTE.scrubDeep : PALETTE.scrub);
        trees++;
      } else if (rocks < 70 && (slope > 0.38 || h > 120) && jz > 0.4) {
        const s = 0.8 + jx * 1.6;
        put(p, x, h + 0.4 * s, z, 1.1 * s, 0.7 * s, 0.9 * s, PALETTE.rock, jx, jz * 2, jx * 1.4);
        if (jx > 0.7) put(p, x + 0.6, h + 0.7 * s, z - 0.3, 0.6 * s, 0.5 * s, 0.55 * s, PALETTE.rockDark, jz, 0.4, 0);
        rocks++;
      }
    }
  }
}

function buildWindsock(mats) {
  const group = new THREE.Group();
  const y = AIR_H;
  const pole = new Painter();
  put(pole, -26, y + 3.4, 338, 0.18, 6.8, 0.18, PALETTE.slate);
  group.add(new THREE.Mesh(pole.geometry(), mats.lit));
  const wag = new THREE.Group();
  wag.position.set(-26, y + 6.7, 338);
  const cloth = new Painter();
  cloth.add(CONE, compose(0, 0, -0.7, 0.28, 1.3, 0.28, -Math.PI / 2, 0, 0), PALETTE.signal);
  wag.add(new THREE.Mesh(cloth.geometry(), mats.lit));
  group.add(wag);
  group.userData.wag = wag;
  return group;
}

function buildWater(material) {
  const seg = 36;
  const size = 7000;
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
  const mesh = new THREE.Mesh(flat, material);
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
  return new THREE.Mesh(p.geometry(), material);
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
  group.add(new THREE.Mesh(p.geometry(), mats.lit));
  const stand = new Painter();
  stand.add(CYL, compose(0, 0.09, 0, 0.48, 0.18, 0.48), PALETTE.slate);
  stand.add(CYL, compose(0, 0.19, 0, 0.56, 0.025, 0.56), PALETTE.brass);
  const standMesh = new THREE.Mesh(stand.geometry(), mats.lit);
  group.add(standMesh);
  return group;
}

export function updateWorld(world, time, x, z) {
  world.water.update(time, x, z);
  world.clouds.position.x = Math.sin(time * 0.05) * 36;
  world.clouds.position.z = Math.cos(time * 0.04) * 24;
  const wag = world.windsock.userData.wag;
  if (wag) wag.rotation.y = Math.sin(time * 0.9) * 0.35 + 0.2;
}
