import * as THREE from "../vendor/three/three.module.min.js";
import {
  AIR_H,
  ANVIL,
  CANYON,
  HARBOR,
  TOWN,
  WATER,
  WORLD_D,
  WORLD_W,
  shoreX,
  terrainHeight,
} from "../js/terrain.js";
import { EYE } from "../js/jets.js";
import { jetGeos, loft, pilotGeos, smoothCopy, terrainGeometry } from "./build.js";

export const SHOTS = ["dogfight", "wide", "pilot"];

/** Player jet anchor in world space for preview framing (over the valley mouth). */
export const PLAYER_ANCHOR = new THREE.Vector3(210, 196, -310);
/** Nose points toward -Z. */
export const PLAYER_QUAT = new THREE.Quaternion();

function landColor(x, z, h) {
  if (h < WATER + 0.25) return [0.08, 0.22, 0.26];
  if (h < WATER + 2.4) return [0.74, 0.62, 0.42];
  if (Math.abs(x - CANYON.x) < 90 && z < -320 && z > -1500 && h < 45) return [0.22, 0.2, 0.18];
  if (h > 200) return [0.52, 0.48, 0.42];
  if (h > 110) return [0.34, 0.3, 0.26];
  if (Math.hypot(x - TOWN.x, z - TOWN.z) < 150) return [0.58, 0.44, 0.28];
  if (h < 40) return [0.38, 0.48, 0.28];
  return [0.32, 0.42, 0.24];
}

function addMesh(group, geo, mat, opts = {}) {
  const mesh = new THREE.Mesh(opts.smooth ? smoothCopy(geo) : geo, mat);
  mesh.castShadow = opts.shadow !== false;
  mesh.receiveShadow = true;
  if (opts.color) mesh.material = mat.clone?.() || mat;
  group.add(mesh);
  return mesh;
}

function placeJet(parent, make, geos, smooth, hull, stripe, enemy = false) {
  const g = new THREE.Group();
  const hullMat = make("hull", { color: hull, rough: enemy ? 0.62 : 0.38, metal: enemy ? 0.15 : 0.48 });
  addMesh(g, geos.fuse, hullMat, { smooth, shadow: true });
  addMesh(g, geos.wingL, make("wing", { color: hull, rough: 0.48, metal: 0.35 }));
  addMesh(g, geos.wingR, make("wing", { color: hull, rough: 0.48, metal: 0.35 }));
  addMesh(g, geos.canopy, make("glass", { color: enemy ? 0x1a2428 : 0x254a52, rough: 0.08, metal: 0.85 }));
  addMesh(g, geos.tail, make("tail", { color: hull, rough: 0.42, metal: 0.3 }), { smooth });
  addMesh(g, geos.stripe, make("stripe", { color: stripe, rough: 0.4, metal: 0.25 }));
  addMesh(g, geos.burn, make("burn", { color: 0xff7a3a, emit: 2.2, rough: 0.35 }), { shadow: false });
  if (!enemy) {
    const nose = new THREE.Mesh(
      new THREE.BoxGeometry(0.9, 0.35, 1.8),
      make("nose", { color: 0xb8432c, rough: 0.35, metal: 0.55 }),
    );
    nose.position.set(0, -0.02, -3.05);
    g.add(nose);
    for (const z of [-1.2, 0.8]) {
      const intake = new THREE.Mesh(
        new THREE.BoxGeometry(0.22, 0.14, 0.55),
        make("intake", { color: 0x1c2426, rough: 0.7, metal: 0.2 }),
      );
      intake.position.set(0.34, -0.08, z);
      g.add(intake);
      const intake2 = intake.clone();
      intake2.position.x = -0.34;
      g.add(intake2);
    }
  }
  parent.add(g);
  return g;
}

function canopyFrame(make) {
  const g = new THREE.Group();
  const mat = make("frame", { color: 0x1a2224, rough: 0.55, metal: 0.35 });
  const posts = [
    [-0.5, 0.1, -0.75, 0.06, 0.34, 0.06],
    [0.5, 0.1, -0.75, 0.06, 0.34, 0.06],
    [-0.42, 0.36, -0.72, 0.05, 0.05, 0.38],
    [0.42, 0.36, -0.72, 0.05, 0.05, 0.38],
    [0, -0.12, -0.82, 0.72, 0.08, 0.1],
  ];
  for (const [x, y, z, sx, sy, sz] of posts) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat);
    m.position.set(x, y, z);
    g.add(m);
  }
  const rail = loft([
    { x: -0.44, y: 0.08, z: -0.78, rx: 0.012, ry: 0.008 },
    { x: -0.18, y: 0.3, z: -0.78, rx: 0.01, ry: 0.008 },
    { x: 0, y: 0.36, z: -0.78, rx: 0.01, ry: 0.007 },
    { x: 0.18, y: 0.3, z: -0.78, rx: 0.01, ry: 0.008 },
    { x: 0.44, y: 0.08, z: -0.78, rx: 0.012, ry: 0.008 },
  ], 5, "z");
  g.add(new THREE.Mesh(rail, mat));
  return g;
}

function buildPilot(parent, make, smooth) {
  const g = new THREE.Group();
  const parts = pilotGeos(smooth ? 12 : 6);
  const suit = make("suit", { color: 0x2f6f78, rough: 0.55, metal: 0.05 });
  const skin = make("skin", { color: 0xc47a52, rough: 0.6 });
  const shell = make("shell", { color: 0x8a7048, rough: 0.45, metal: 0.2 });
  const glass = make("visor", { color: 0xb8432c, rough: 0.12, metal: 0.55 });
  addMesh(g, parts.torso, suit, { smooth });
  addMesh(g, parts.legL, suit, { smooth });
  addMesh(g, parts.legR, suit, { smooth });
  addMesh(g, parts.armL, suit, { smooth });
  addMesh(g, parts.armR, suit, { smooth });
  addMesh(g, parts.neck, skin, { smooth });
  addMesh(g, parts.head, skin, { smooth });
  addMesh(g, parts.helmet, shell, { smooth });
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.05, 0.025), glass);
  visor.position.set(0, 1.52, 0.14);
  g.add(visor);
  const patch = new THREE.Mesh(
    new THREE.BoxGeometry(0.12, 0.12, 0.02),
    make("patch", { color: 0xb8432c, rough: 0.4, metal: 0.1 }),
  );
  patch.position.set(0.08, 1.24, 0.2);
  g.add(patch);
  parent.add(g);
  return g;
}

function addClouds(parent, make, fluffy = true) {
  const specs = [
    { x: -120, y: 210, z: -180, s: 44 },
    { x: 80, y: 248, z: -420, s: 68 },
    { x: -260, y: 188, z: 40, s: 36 },
    { x: 340, y: 265, z: -80, s: 52 },
    { x: 520, y: 290, z: -560, s: 84 },
  ];
  for (const c of specs) {
    const puff = new THREE.Group();
    const mat = make("cloud", { color: fluffy ? 0xe8dfd0 : 0xd8d0c0, rough: 0.95, metal: 0 });
    const n = fluffy ? 5 : 3;
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(
        new THREE.SphereGeometry(c.s * (0.35 + i * 0.12), fluffy ? 10 : 6, 8),
        mat,
      );
      m.position.set((i - 2) * c.s * 0.22, (i % 2) * c.s * 0.08, (i - 1) * c.s * 0.15);
      puff.add(m);
    }
    puff.position.set(c.x, c.y, c.z);
    parent.add(puff);
  }
}

function placeTown(parent, make) {
  const blocks = [
    [0, 0, 10, 7, 12, 0xc6a56a],
    [18, 6, 7, 14, 8, 0x8a6238],
    [-16, 8, 8, 5, 9, 0x2c383c],
    [6, -18, 5, 18, 5, 0xb8432c],
    [-8, -12, 4, 6, 6, 0x5a4e42],
  ];
  for (const [dx, dz, w, h, d, color] of blocks) {
    const x = TOWN.x + dx;
    const z = TOWN.z + dz;
    const y = terrainHeight(x, z);
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), make("block", { color, rough: 0.78 }));
    mesh.position.set(x, y + h * 0.5, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
  }
  const y = Math.max(terrainHeight(HARBOR.x, HARBOR.z), WATER);
  const pier = new THREE.Mesh(new THREE.BoxGeometry(8, 0.45, 42), make("pier", { color: 0x3a403c, rough: 0.82 }));
  pier.position.set(HARBOR.x, y + 0.35, HARBOR.z);
  parent.add(pier);
  const cap = new THREE.Mesh(new THREE.BoxGeometry(7, 2.8, 7), make("anvil", { color: 0xc6a56a, rough: 0.72 }));
  cap.position.set(ANVIL.x, terrainHeight(ANVIL.x, ANVIL.z) + 1.4, ANVIL.z);
  parent.add(cap);
  const lx = shoreX(-640) + 30;
  const lh = terrainHeight(lx, -640);
  const tower = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.5, 16, 6), make("lt", { color: 0xe4dccb, rough: 0.5 }));
  tower.position.set(lx, lh + 8, -640);
  tower.castShadow = true;
  parent.add(tower);
}

function addRunway(parent, make) {
  const strip = new THREE.Mesh(
    new THREE.BoxGeometry(34, 0.35, 520),
    make("asphalt", { color: 0x2a3336, rough: 0.92 }),
  );
  strip.position.set(0, AIR_H + 0.12, 140);
  strip.receiveShadow = true;
  parent.add(strip);
}

function buildMapTile(make, smooth) {
  const tile = new THREE.Group();
  const ground = new THREE.Mesh(
    terrainGeometry(
      (x, z) => (terrainHeight(x, z) < WATER ? WATER - 0.35 : terrainHeight(x, z)),
      landColor,
      WORLD_W,
      WORLD_D,
      120,
    ),
    make("ground", { vertex: true, rough: 0.94 }),
  );
  ground.receiveShadow = true;
  tile.add(ground);

  const sea = new THREE.Mesh(
    new THREE.PlaneGeometry(WORLD_W + 80, WORLD_D + 80),
    make("sea", { color: 0x1a4a52, rough: 0.32, metal: 0.12 }),
  );
  sea.rotation.x = -Math.PI / 2;
  sea.position.y = WATER;
  sea.receiveShadow = true;
  tile.add(sea);

  const world = new THREE.Group();
  addRunway(world, make);
  placeTown(world, make);
  addClouds(world, make, smooth);
  tile.add(world);
  return { tile, ground, sea, world };
}

export function positionPreviewTiles(stage, x, z) {
  if (!stage.tiles) return;
  const anchorX = Math.round(x / WORLD_W) * WORLD_W;
  const anchorZ = Math.round(z / WORLD_D) * WORLD_D;
  for (const tile of stage.tiles) {
    const [ix, iz] = tile.userData.tile;
    tile.position.set(anchorX + ix * WORLD_W, 0, anchorZ + iz * WORLD_D);
  }
}

export function createStage(make, { smooth = true, sides = 14 } = {}) {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(48, 16 / 9, 0.05, 12000);
  const geos = jetGeos(smooth ? sides : 7);

  const template = buildMapTile(make, smooth);
  const tilesRoot = new THREE.Group();
  const tiles = [];
  for (let iz = -1; iz <= 1; iz++) {
    for (let ix = -1; ix <= 1; ix++) {
      const inst = template.tile.clone(true);
      inst.userData.tile = [ix, iz];
      tilesRoot.add(inst);
      tiles.push(inst);
    }
  }
  scene.add(tilesRoot);
  positionPreviewTiles({ tiles }, 0, 0);

  const ground = template.ground;
  const sea = template.sea;
  const world = template.world;

  const player = new THREE.Group();
  player.position.copy(PLAYER_ANCHOR);
  player.quaternion.copy(PLAYER_QUAT);
  const playerMesh = placeJet(player, make, geos, smooth, 0xc6a56a, 0xb8432c, false);
  playerMesh.visible = false;
  scene.add(player);

  const enemyLead = placeJet(scene, make, geos, smooth, 0x8a5238, 0x8a2820, true);
  const enemyTrail = placeJet(scene, make, geos, smooth, 0x9a6848, 0x1c2426, true);

  const rig = new THREE.Object3D();
  rig.position.copy(PLAYER_ANCHOR);
  rig.quaternion.copy(PLAYER_QUAT);
  scene.add(rig);

  const cockpit = new THREE.Object3D();
  cockpit.position.copy(EYE);
  rig.add(cockpit);
  const canopy = canopyFrame(make);
  cockpit.add(canopy);

  const pilotRoot = new THREE.Group();
  const backdrop = new THREE.Group();
  const wall = new THREE.Mesh(new THREE.BoxGeometry(8, 4.2, 0.22), make("wall", { color: 0x243034, rough: 0.82 }));
  wall.position.set(0, 1.65, -1.35);
  const floor = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.1, 4.2), make("floor", { color: 0x6a5538, rough: 0.72 }));
  floor.position.set(0, 0, 0.5);
  const board = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.9, 0.06), make("board", { color: 0x2a383c, rough: 0.6 }));
  board.position.set(-1.8, 1.55, -0.5);
  backdrop.add(wall, floor, board);
  pilotRoot.add(backdrop);
  buildPilot(pilotRoot, make, smooth);
  scene.add(pilotRoot);

  return {
    scene,
    camera,
    rig,
    cockpit,
    canopy,
    ground,
    sea,
    world,
    player,
    playerMesh,
    enemyLead,
    enemyTrail,
    pilotRoot,
    tiles,
    tilesRoot,
  };
}

/** Lay out enemies + cameras for each marketing shot. */
export function applyShot(stage, name) {
  const cam = stage.camera;
  const forward = new THREE.Vector3(0, 0, -1);
  const up = new THREE.Vector3(0, 1, 0);
  const playerPos = PLAYER_ANCHOR;

  stage.pilotRoot.visible = name === "pilot";
  if (stage.tilesRoot) stage.tilesRoot.visible = name !== "pilot";
  stage.playerMesh.visible = name === "wide";
  if (name === "dogfight") {
    if (stage.canopy.parent !== cam) {
      cam.add(stage.canopy);
      stage.canopy.position.set(0, -0.05, -0.35);
      stage.canopy.rotation.set(0, 0, 0);
    }
    stage.canopy.visible = true;
  } else {
    if (stage.canopy.parent === cam) cam.remove(stage.canopy);
    stage.canopy.visible = false;
  }

  stage.enemyLead.visible = name !== "pilot";
  stage.enemyTrail.visible = name !== "pilot";

  if (name === "dogfight") {
    stage.enemyLead.position.set(playerPos.x + 32, playerPos.y + 10, playerPos.z - 92);
    stage.enemyLead.rotation.set(0.1, 0.18, -0.82);
    stage.enemyTrail.position.set(playerPos.x - 52, playerPos.y + 22, playerPos.z - 168);
    stage.enemyTrail.rotation.set(-0.06, -0.18, 0.42);
    stage.enemyLead.scale.setScalar(1.95);
    stage.enemyTrail.scale.setScalar(1.25);
    stage.canopy.scale.setScalar(0.72);

    stage.rig.position.copy(playerPos);
    stage.rig.quaternion.copy(PLAYER_QUAT);
    stage.rig.updateMatrixWorld(true);
    stage.cockpit.getWorldPosition(cam.position);
    const look = playerPos.clone().add(forward.clone().multiplyScalar(400));
    look.y = playerPos.y - 6;
    cam.up.copy(up);
    cam.lookAt(look);
    cam.fov = 72;
  } else if (name === "wide") {
    const seamX = WORLD_W * 0.5 - 60;
    const seamZ = -220;
    positionPreviewTiles(stage, seamX, seamZ);

    stage.enemyLead.position.set(seamX + 220, 230, seamZ - 480);
    stage.enemyLead.rotation.set(0, 0.35, -0.25);
    stage.enemyTrail.position.set(seamX - 200, 250, seamZ - 620);
    stage.enemyTrail.rotation.set(0, -0.2, 0.18);
    stage.enemyLead.scale.setScalar(1);
    stage.enemyTrail.scale.setScalar(1);

    stage.player.position.set(seamX + 40, 188, seamZ + 30);
    stage.playerMesh.visible = true;
    cam.position.set(seamX - 140, 248, seamZ + 160);
    cam.up.set(0, 1, 0);
    cam.lookAt(seamX + 320, 36, seamZ - 180);
    cam.fov = 48;
  } else {
    cam.position.set(1.15, 1.42, 3.05);
    cam.up.set(0, 1, 0);
    cam.lookAt(0, 1.18, 0.05);
    cam.fov = 32;
  }

  cam.updateProjectionMatrix();
}

export function readShot() {
  const q = new URLSearchParams(location.search).get("shot");
  return SHOTS.includes(q) ? q : "dogfight";
}