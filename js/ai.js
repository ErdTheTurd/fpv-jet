// Arcade dogfight steering. Each bandit pulls for the tail, breaks when you
// sit on theirs, and only shoots with a lead when the nose is actually on.
import * as THREE from "../vendor/three/three.module.min.js";
import { bodyAxes } from "./flight.js";
import { surfaceY } from "./terrain.js";
import { clamp } from "./util.js";
import { deltaWrap, wrapVec3XZ, WORLD_D, WORLD_W } from "./wrap.js";

export const BANDIT_NAMES = ["RAKE", "NIB", "VULT", "HOOK", "SPAR", "GULL"];

const NOSE = new THREE.Vector3();
const UP = new THREE.Vector3();
const RIGHT = new THREE.Vector3();
const DES = new THREE.Vector3();
const TO = new THREE.Vector3();
const PF = new THREE.Vector3();
const PU = new THREE.Vector3();
const PR = new THREE.Vector3();
const AIM = new THREE.Vector3();
const TMP = new THREE.Vector3();
const WORLD_UP = new THREE.Vector3(0, 1, 0);
const _x = new THREE.Vector3();
const _y = new THREE.Vector3();
const _z = new THREE.Vector3();
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const GUN_SPEED = 760;

export function waveCount(wave) {
  return Math.min(6, 2 + Math.max(1, wave | 0));
}

export function skillFor(index, wave) {
  const base = [0.42, 0.6, 0.76, 0.52, 0.88, 0.68][index % 6];
  return clamp(base + (wave - 1) * 0.05, 0.35, 0.95);
}

function rel(out, from, to) {
  out.x = deltaWrap(from.x, to.x, WORLD_W);
  out.y = to.y - from.y;
  out.z = deltaWrap(from.z, to.z, WORLD_D);
  return out;
}

function face(out, dir, up) {
  _z.copy(dir).negate();
  if (_z.lengthSq() < 1e-8) _z.set(0, 0, 1);
  _z.normalize();
  _x.crossVectors(up, _z);
  if (_x.lengthSq() < 1e-6) {
    _x.set(0, 0, 1).cross(_z);
    if (_x.lengthSq() < 1e-6) _x.set(1, 0, 0);
  }
  _x.normalize();
  _y.crossVectors(_z, _x).normalize();
  _m.makeBasis(_x, _y, _z);
  out.setFromRotationMatrix(_m);
}

export function placeBandit(e, player, index, count) {
  const n = Math.max(1, count);
  const ang = (index / n) * Math.PI * 2 + 0.55;
  const ring = 112 + (index % 3) * 28;
  const ox = Math.cos(ang) * ring;
  const oz = Math.sin(ang) * ring;
  const floor = surfaceY(player.pos.x + ox, player.pos.z + oz);
  e.pos.set(
    player.pos.x + ox,
    Math.max(floor + 58, player.pos.y + (index - (n - 1) / 2) * 16),
    player.pos.z + oz,
  );
  wrapVec3XZ(e.pos);
  rel(DES, e.pos, player.pos);
  if (DES.lengthSq() < 1e-4) DES.set(0, 0, -1);
  DES.normalize();
  face(e.quat, DES, WORLD_UP);
  e.speed = 128 + e.skill * 28;
  bodyAxes(e.quat, NOSE, UP, RIGHT);
  e.vel.copy(NOSE).multiplyScalar(e.speed);
  e.hp = e.maxHp;
  e.alive = true;
  e.state = "pursue";
  e.stateT = 0;
  e.threat = 0;
  e.cool = 0.45 + index * 0.32;
  e.burst = 0;
  e.burstGap = 0;
  e.mslT = 0;
  e.mslCool = 1.6 + index * 0.85;
  e.missiles = 2;
  e.flares = 4;
  e.chaff = 4;
  e.flareT = 0;
  e.chaffT = 0;
  e.ram = 0;
}

export function separate(list) {
  for (const e of list) {
    if (!e.alive) continue;
    for (const o of list) {
      if (o === e || !o.alive) continue;
      rel(TMP, o.pos, e.pos);
      const d = TMP.length();
      if (d < 22 && d > 0.05) e.pos.addScaledVector(TMP, ((22 - d) / d) * 0.35);
    }
  }
}

// Returns { gun: {origin, dir} | null, missile: {origin, dir} | null }.
export function stepBandit(e, player, dt) {
  e.cool -= dt;
  e.mslCool = Math.max(0, (e.mslCool || 0) - dt);
  e.stateT = (e.stateT || 0) + dt;
  e.ram = Math.max(0, (e.ram || 0) - dt);
  e.burstGap = (e.burstGap || 0) + dt;
  if (e.burstGap > 0.5) e.burst = 0;

  bodyAxes(player.quat, PF, PU, PR);
  rel(TO, e.pos, player.pos);
  const dist = TO.length() || 1;
  TO.multiplyScalar(1 / dist);
  bodyAxes(e.quat, NOSE, UP, RIGHT);

  const noseOn = NOSE.dot(TO);
  const playerOn = PF.dot(TMP.copy(TO).negate());
  const onTail = noseOn > 0.84 && dist < 520 && dist > 36;
  const threatened = playerOn > 0.58 && dist < 380 && noseOn < 0.32;

  if (e.state !== "break" && e.state !== "extend" && threatened) {
    e.threat = (e.threat || 0) + dt;
    if (e.threat > 0.1 + (1 - e.skill) * 0.42) {
      e.state = "break";
      e.stateT = 0;
      e.threat = 0;
    }
  } else if (!threatened) {
    e.threat = Math.max(0, (e.threat || 0) - dt);
  }

  if (e.state === "break" && e.stateT > 1.05 + (1 - e.skill) * 0.85) {
    e.state = "extend";
    e.stateT = 0;
  } else if (e.state === "extend" && (dist > 300 || e.stateT > 2.15)) {
    e.state = "pursue";
    e.stateT = 0;
  } else if ((e.state === "attack" || e.state === "pursue") && dist < 50) {
    e.state = "extend";
    e.stateT = 0;
  } else if ((e.state === "pursue" || e.state === "attack") && onTail) {
    e.state = "attack";
  } else if (e.state === "attack" && e.stateT > 0.35 && !onTail) {
    e.state = "pursue";
    e.stateT = 0;
  }
  if (!e.state) e.state = "pursue";

  const side = e.side || 1;
  if (e.state === "break") {
    DES.copy(RIGHT).multiplyScalar(side).addScaledVector(WORLD_UP, 0.55).addScaledVector(NOSE, 0.25);
  } else if (e.state === "extend") {
    DES.copy(TO).negate().addScaledVector(WORLD_UP, 0.08).addScaledVector(RIGHT, side * 0.45);
  } else if (e.state === "attack") {
    DES.copy(TO).multiplyScalar(dist).addScaledVector(PF, -42).addScaledVector(PR, side * 10);
  } else if (dist > 360) {
    DES.copy(TO);
  } else {
    const back = 52 + (1 - e.skill) * 36;
    DES.copy(TO).multiplyScalar(dist).addScaledVector(PF, -back).addScaledVector(PR, side * 26);
  }

  const floor = surfaceY(e.pos.x, e.pos.z) + 28;
  if (e.pos.y < floor + 22) DES.y += (floor + 36 - e.pos.y) * 0.09;
  if (e.pos.y > 820) DES.y -= 0.85;
  if (DES.lengthSq() < 1e-6) DES.copy(NOSE);
  DES.normalize();

  const yaw = clamp(RIGHT.dot(DES), -1, 1);
  TMP.copy(WORLD_UP).addScaledVector(RIGHT, -yaw * 0.9);
  if (TMP.y < 0.2) TMP.y = 0.2;
  TMP.normalize();
  face(_q, DES, TMP);
  const rate = (e.state === "break" ? 2.6 : 1.45) + e.skill * 2.05;
  e.quat.slerp(_q, 1 - Math.exp(-rate * dt));

  let want = 158;
  if (e.state === "attack") want = clamp(player.speed + 10, 120, 186);
  else if (e.state === "break") want = 172 + e.skill * 24;
  else if (e.state === "extend") want = 196;
  else want = dist > 240 ? 184 : 150;
  e.speed += (want - e.speed) * Math.min(1, dt * (1.15 + e.skill));
  bodyAxes(e.quat, NOSE, UP, RIGHT);
  e.vel.copy(NOSE).multiplyScalar(e.speed);
  e.pos.addScaledVector(e.vel, dt);
  if (e.pos.y < floor) {
    e.pos.y = floor;
    if (e.vel.y < 0) e.vel.y = 0;
  }
  if (e.pos.y > 920) {
    e.pos.y = 920;
    if (e.vel.y > 0) e.vel.y = 0;
  }

  let gun = null;
  const lining = e.state === "attack" || (e.state === "pursue" && dist < 680);
  if (lining && e.cool <= 0 && dist > 40 && dist < 760 && noseOn > 0.78 && player.alive) {
    let t = dist / GUN_SPEED;
    const lead = 0.45 + e.skill * 0.55;
    AIM.copy(TO).multiplyScalar(dist).addScaledVector(player.vel, t * lead).addScaledVector(e.vel, -t * lead);
    t = (AIM.length() || 1) / GUN_SPEED;
    AIM.copy(TO).multiplyScalar(dist).addScaledVector(player.vel, t * lead).addScaledVector(e.vel, -t * lead);
    const spread = (1 - e.skill) * 0.04;
    AIM.x += (Math.random() - 0.5) * spread * dist;
    AIM.y += (Math.random() - 0.5) * spread * dist * 0.6;
    AIM.z += (Math.random() - 0.5) * spread * dist;
    AIM.normalize();
    const gate = 0.955 - e.skill * 0.035;
    if (NOSE.dot(AIM) > gate) {
      e.burst = (e.burst || 0) + 1;
      e.burstGap = 0;
      e.cool = 0.13 + (1 - e.skill) * 0.22;
      if (e.burst >= 4 + Math.round(e.skill * 2)) {
        e.cool += 0.55 + (1 - e.skill) * 0.45;
        e.burst = 0;
      }
      gun = {
        origin: e.pos.clone().addScaledVector(NOSE, 7.2),
        dir: AIM.clone(),
      };
    }
  }

  let missile = null;
  const seek = e.missiles > 0 && e.mslCool <= 0 && player.alive && dist > 180 && dist < 1100 && noseOn > 0.9;
  const seeking = seek && (e.state === "attack" || e.state === "pursue");
  if (seeking) {
    e.mslT = (e.mslT || 0) + dt;
    const need = 0.8 + (1 - e.skill) * 0.45;
    if (e.mslT >= need) {
      e.mslT = 0;
      e.missiles -= 1;
      e.mslCool = 8.5 - e.skill * 3.5;
      missile = {
        origin: e.pos.clone().addScaledVector(NOSE, 7.5),
        dir: NOSE.clone(),
        seek: e.id % 2 === 0 ? "radar" : "ir",
      };
    }
  } else {
    e.mslT = Math.max(0, (e.mslT || 0) - dt * 0.65);
  }

  return { gun, missile };
}
