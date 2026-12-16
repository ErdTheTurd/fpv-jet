import * as THREE from "../vendor/three/three.module.min.js";
import { AIR_H, ANVIL, HARBOR, TOWN, WATER, shoreX, terrainHeight } from "../js/terrain.js";
import { jetGeos, loft, pilotGeos, smoothCopy, terrainGeometry } from "./build.js";

export const SHOTS = ["dogfight", "wide", "pilot"];

function landColor(x, z, h) {
  if (Math.abs(x) < 200 && z > -400 && z < 700 && h < 30) return [0.76, 0.64, 0.4];
  if (h < WATER + 0.3) return [0.1, 0.24, 0.28];
  if (h < WATER + 2.2) return [0.78, 0.68, 0.46];
  if (h > 190) return [0.62, 0.56, 0.48];
  if (h > 100) return [0.4, 0.34, 0.3];
  if (Math.hypot(x - TOWN.x, z - TOWN.z) < 160) return [0.55, 0.42, 0.28];
  return [0.45, 0.38, 0.24];
}

function addMesh(group, geo, mat, opts = {}) {
  const mesh = new THREE.Mesh(opts.smooth ? smoothCopy(geo) : geo, mat);
  mesh.castShadow = opts.shadow !== false;
  mesh.receiveShadow = true;
  if (opts.hot) mesh.layers.enable(1);
  group.add(mesh);
  return mesh;
}

export function createStage(make, smooth) {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(52, 16 / 9, 0.08, 14000);
  const sides = smooth ? 16 : 7;
  const geos = jetGeos(sides);
  const flight = new THREE.Group();
  const pilotRoot = new THREE.Group();

  const ground = new THREE.Mesh(
    terrainGeometry((x, z) => (terrainHeight(x, z) < WATER ? WATER - 0.4 : terrainHeight(x, z)), landColor),
    make("ground", { vertex: true, rough: 0.96 }),
  );
  ground.receiveShadow = true;
  ground.castShadow = true;
  scene.add(ground);

  const sea = new THREE.Mesh(
    new THREE.PlaneGeometry(9000, 9000),
    make("sea", { color: 0x1d4c56, rough: 0.35, metal: 0.15 }),
  );
  sea.rotation.x = -Math.PI / 2;
  sea.position.y = WATER;
  sea.receiveShadow = true;
  scene.add(sea);

  const runway = new THREE.Mesh(
    new THREE.BoxGeometry(34, 0.3, 520),
    make("asphalt", { color: 0x2a3336, rough: 0.9 }),
  );
  runway.position.set(0, AIR_H + 0.1, 140);
  runway.receiveShadow = true;
  flight.add(runway);

  placeTown(flight, make);
  placeHarbor(flight, make);

  const lead = placeJet(flight, make, geos, smooth, 0x8d7358, 0xb8432c, true);
  lead.position.set(0, 76, -18);
  lead.rotation.set(0.35, 0.2, 0.65);
  lead.scale.setScalar(2.15);

  const second = placeJet(flight, make, geos, smooth, 0xc6a56a, 0x1c2426, false);
  second.position.set(-28, 96, -110);
  second.lookAt(20, 70, 20);
  second.rotateZ(-0.4);

  const third = placeJet(flight, make, geos, smooth, 0x8a3a28, 0xe4dccb, false);
  third.position.set(36, 70, -140);
  third.lookAt(-10, 90, 10);
  third.rotateZ(0.25);

  const canopy = canopyFrame(make);
  camera.add(canopy);

  const pilot = buildPilot(pilotRoot, make, smooth);
  pilot.position.set(0, 0, 0);

  const backdrop = new THREE.Group();
  const wall = new THREE.Mesh(new THREE.BoxGeometry(8, 4, 0.2), make("wall", { color: 0x243034, rough: 0.8 }));
  wall.position.set(0, 1.6, -1.4);
  const floor = new THREE.Mesh(new THREE.BoxGeometry(6, 0.08, 4), make("floor", { color: 0x6a5538, rough: 0.7 }));
  floor.position.set(0, 0, 0.4);
  backdrop.add(wall, floor);
  pilotRoot.add(backdrop);

  scene.add(flight);
  scene.add(pilotRoot);
  scene.add(camera);

  const clouds = [
    { x: -40, y: 180, z: -80, s: 46 },
    { x: 120, y: 210, z: -220, s: 70 },
    { x: -180, y: 160, z: 80, s: 38 },
    { x: 260, y: 240, z: -40, s: 54 },
  ];

  return { scene, camera, flight, pilotRoot, canopy, clouds, lead, ground, sea };
}

function placeJet(parent, make, geos, smooth, hull, stripe, hot) {
  const g = new THREE.Group();
  addMesh(g, geos.fuse, make("hull", { color: hull, metal: 0.55, rough: 0.38 }), { smooth });
  addMesh(g, geos.wingL, make("wing", { color: hull, metal: 0.4, rough: 0.5 }));
  addMesh(g, geos.wingR, make("wing", { color: hull, metal: 0.4, rough: 0.5 }));
  addMesh(g, geos.canopy, make("glass", { color: 0x17343a, metal: 0.8, rough: 0.12 }));
  addMesh(g, geos.tail, make("tail", { color: hull, metal: 0.4, rough: 0.45 }), { smooth });
  addMesh(g, geos.stripe, make("stripe", { color: stripe, metal: 0.3, rough: 0.45 }));
  addMesh(g, geos.burn, make("burn", { color: 0xff6a2a, emit: 4, rough: 0.4 }), { hot });
  parent.add(g);
  return g;
}

function canopyFrame(make) {
  const g = new THREE.Group();
  const mat = make("frame", { color: 0x1a2224, metal: 0.4, rough: 0.55 });
  const arch = loft([
    { x: -0.42, y: -0.08, z: -0.85, rx: 0.012, ry: 0.008 },
    { x: -0.2, y: 0.14, z: -0.85, rx: 0.01, ry: 0.008 },
    { x: 0, y: 0.22, z: -0.85, rx: 0.01, ry: 0.007 },
    { x: 0.2, y: 0.14, z: -0.85, rx: 0.01, ry: 0.008 },
    { x: 0.42, y: -0.08, z: -0.85, rx: 0.012, ry: 0.008 },
  ], 4, "z");
  g.add(new THREE.Mesh(arch, mat));
  return g;
}

function buildPilot(parent, make, smooth) {
  const g = new THREE.Group();
  const parts = pilotGeos(smooth ? 12 : 6);
  const suit = make("suit", { color: 0x2f6f78, rough: 0.55, metal: 0.05 });
  const skin = make("skin", { color: 0xc47a52, rough: 0.6 });
  const shell = make("shell", { color: 0x8a7048, rough: 0.45, metal: 0.2 });
  const glass = make("visor", { color: 0xb8432c, rough: 0.15, metal: 0.4 });
  addMesh(g, parts.torso, suit, { smooth });
  addMesh(g, parts.legL, suit, { smooth });
  addMesh(g, parts.legR, suit, { smooth });
  addMesh(g, parts.armL, suit, { smooth });
  addMesh(g, parts.armR, suit, { smooth });
  addMesh(g, parts.neck, skin, { smooth });
  addMesh(g, parts.head, skin, { smooth });
  addMesh(g, parts.helmet, shell, { smooth });
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.045, 0.02), glass);
  visor.position.set(0, 1.5, 0.13);
  g.add(visor);
  parent.add(g);
  return g;
}

function placeTown(parent, make) {
  const specs = [
    [0, 0, 10, 7, 12, 0xc6a56a],
    [18, 6, 7, 14, 8, 0x8a6238],
    [-16, 8, 8, 5, 9, 0x2c383c],
    [6, -18, 5, 18, 5, 0xb8432c],
  ];
  for (const [dx, dz, w, h, d, color] of specs) {
    const x = TOWN.x + dx;
    const z = TOWN.z + dz;
    const y = terrainHeight(x, z);
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), make("block", { color, rough: 0.75 }));
    mesh.position.set(x, y + h * 0.5, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
  }
}

function placeHarbor(parent, make) {
  const y = Math.max(terrainHeight(HARBOR.x, HARBOR.z), WATER);
  const pier = new THREE.Mesh(new THREE.BoxGeometry(7, 0.4, 40), make("pier", { color: 0x3a403c, rough: 0.8 }));
  pier.position.set(HARBOR.x, y + 0.3, HARBOR.z);
  pier.receiveShadow = true;
  parent.add(pier);
  const boat = new THREE.Mesh(
    loft([
      { x: 0, y: 0.3, z: -8, rx: 1.1, ry: 0.4 },
      { x: 0, y: 0.7, z: 0, rx: 1.6, ry: 0.7 },
      { x: 0, y: 0.4, z: 8, rx: 0.7, ry: 0.35 },
    ], 6, "z"),
    make("boat", { color: 0x8a3a28, rough: 0.6 }),
  );
  boat.position.set(HARBOR.x + 8, WATER, HARBOR.z + 16);
  parent.add(boat);
  const lx = shoreX(-640) + 30;
  const light = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.4, 16, 6), make("light", { color: 0xe4dccb, rough: 0.5 }));
  light.position.set(lx, terrainHeight(lx, -640) + 8, -640);
  light.castShadow = true;
  parent.add(light);
  const cap = new THREE.Mesh(new THREE.BoxGeometry(8, 6, 8), make("anvilcap", { color: 0xc6a56a, rough: 0.7 }));
  cap.position.set(ANVIL.x, terrainHeight(ANVIL.x, ANVIL.z) + 2, ANVIL.z);
  parent.add(cap);
}

export function applyShot(stage, name) {
  const cam = stage.camera;
  stage.flight.visible = name !== "pilot";
  stage.pilotRoot.visible = name === "pilot";
  stage.canopy.visible = name === "dogfight";
  if (stage.ground) stage.ground.visible = name !== "pilot";
  if (stage.sea) stage.sea.visible = name !== "pilot";
  if (name === "dogfight") {
    cam.position.set(10, 102, 16);
    cam.lookAt(0, 76, -22);
    cam.fov = 44;
  } else if (name === "wide") {
    cam.position.set(-620, 280, 460);
    cam.lookAt(280, 30, -180);
    cam.fov = 52;
  } else {
    cam.position.set(1.35, 1.25, 2.7);
    cam.lookAt(0, 1.05, 0);
    cam.fov = 30;
  }
  cam.up.set(0, 1, 0);
  cam.updateProjectionMatrix();
}

export function readShot() {
  const q = new URLSearchParams(location.search).get("shot");
  return SHOTS.includes(q) ? q : "dogfight";
}
