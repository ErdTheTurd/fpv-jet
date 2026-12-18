// Arcade dogfight. Bandits take turns pressing an attack, then they have to
// extend. Turn rate and speed change are capped so a hard turn, a brake, or a
// boost can force an overshoot.
import * as THREE from "../vendor/three/three.module.min.js";
import { bodyAxes } from "./flight.js";
import { surfaceY } from "./terrain.js";
import { clamp, lerp } from "./util.js";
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

let pressSerial = 1;

export function waveCount(wave) {
  return Math.min(6, 2 + Math.max(1, wave | 0));
}

export function skillFor(index, wave) {
  const base = [0.42, 0.6, 0.76, 0.52, 0.88, 0.68][index % 6];
  return clamp(base + (wave - 1) * 0.05, 0.35, 0.95);
}

// unit is 0 (easy) .. 1 (ace). Wave skill still stacks on top of this.
export function combatTune(unit) {
  const d = clamp(unit, 0, 1);
  return {
    unit: d,
    turnRate: lerp(0.4, 0.98, d),
    breakRate: lerp(0.52, 1.12, d),
    accel: lerp(8, 20, d),
    attackHold: lerp(2.6, 3.6, d),
    pressGap: lerp(8.2, 3.4, d),
    openCool: lerp(5.4, 2.1, d),
    coolGap: lerp(1.7, 0.7, d),
    lockRange: lerp(620, 1380, d),
    lockMin: lerp(300, 170, d),
    lockDot: lerp(0.975, 0.9, d),
    lockTime: lerp(2.5, 0.8, d),
    mslCool: lerp(15, 6.2, d),
    gunRange: lerp(640, 780, d),
    gunSpread: lerp(0.1, 0.012, d),
    gunLead: lerp(0.18, 0.95, d),
    gunCool: lerp(0.36, 0.12, d),
    attackers: d >= 0.75 ? 2 : 1,
    speedCap: lerp(198, 228, d),
    wave: 1,
  };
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

function steerToward(e, dir, up, dt, rate) {
  if (dir.lengthSq() < 1e-8) return;
  face(_q, dir, up);
  if (e.quat.dot(_q) < 0) _q.set(-_q.x, -_q.y, -_q.z, -_q.w);
  const ang = e.quat.angleTo(_q);
  const alpha = ang < 1e-4 ? 1 : Math.min(1, (rate * dt) / ang);
  e.quat.slerp(_q, alpha);
}

export function placeBandit(e, player, index, count, tune) {
  const n = Math.max(1, count);
  const ang = (index / n) * Math.PI * 2 + 0.7;
  const ring = 860 + (index % 4) * 160;
  const ox = Math.cos(ang) * ring;
  const oz = Math.sin(ang) * ring;
  const floor = surfaceY(player.pos.x + ox, player.pos.z + oz);
  const stack = 90 + (index % 3) * 36;
  e.pos.set(
    player.pos.x + ox,
    Math.max(floor + stack, player.pos.y + 70 + (index - (n - 1) / 2) * 22),
    player.pos.z + oz,
  );
  wrapVec3XZ(e.pos);
  rel(DES, e.pos, player.pos);
  if (DES.lengthSq() < 1e-4) DES.set(0, 0, -1);
  DES.normalize();
  face(e.quat, DES, WORLD_UP);
  const skill = e.skill || 0.5;
  e.speed = 142 + skill * 16;
  bodyAxes(e.quat, NOSE, UP, RIGHT);
  e.vel.copy(NOSE).multiplyScalar(e.speed);
  e.hp = e.maxHp;
  e.alive = true;
  e.state = "perch";
  e.stateT = 0;
  e.threat = 0;
  e.cool = 0.8 + index * 0.35;
  e.burst = 0;
  e.burstGap = 0;
  e.mslT = 0;
  e.mslNeed = 2;
  e.mslCool = (tune ? tune.openCool : 4.8) + index * (tune ? tune.coolGap : 1.3);
  e.missiles = 2;
  e.flares = 4;
  e.chaff = 4;
  e.flareT = 0;
  e.chaffT = 0;
  e.ram = 0;
  e.orbit = ang;
  e.pressAt = 1.4 + index * 2.1;
  e.pressOrder = 0;
}

// Only `attackers` bandits may be inbound. The rest perch, flank, or extend.
export function planBandits(list, dt, tune, hold) {
  const alive = [];
  for (const e of list) if (e.alive) alive.push(e);
  if (!alive.length) return;
  if (hold) {
    for (const e of alive) {
      if (e.state === "attack" || e.state === "approach") {
        e.state = "perch";
        e.stateT = 0;
        e.mslT = 0;
      }
      e.pressAt = Math.max(0.4, e.pressAt || 0);
    }
    return;
  }
  const pressing = [];
  for (const e of alive) {
    e.pressAt = Math.max(0, (e.pressAt || 0) - dt);
    if (e.state === "approach" || e.state === "attack") pressing.push(e);
  }
  let cap = tune.attackers || 1;
  if ((tune.wave || 1) >= 4 && tune.unit >= 0.5 && alive.length >= 4) cap = Math.max(cap, 2);
  cap = Math.min(cap, alive.length);
  if (pressing.length > cap) {
    pressing.sort((a, b) => (a.pressOrder || 0) - (b.pressOrder || 0));
    while (pressing.length > cap) {
      const drop = pressing.pop();
      drop.state = "extend";
      drop.stateT = 0;
      drop.pressAt = Math.max(drop.pressAt || 0, tune.pressGap * 0.6);
    }
  }
  let room = cap - Math.min(pressing.length, cap);
  if (room <= 0) return;
  const ready = [];
  for (const e of alive) {
    if (e.state === "perch" || (e.state === "loop" && (e.stateT || 0) > 1.3)) ready.push(e);
  }
  ready.sort((a, b) => (a.pressAt - b.pressAt) || (a.id - b.id));
  for (const e of ready) {
    if (room <= 0) break;
    if (e.pressAt > 0) continue;
    e.state = "approach";
    e.stateT = 0;
    e.pressOrder = pressSerial++;
    room -= 1;
  }
}

export function separate(list) {
  for (const e of list) {
    if (!e.alive) continue;
    for (const o of list) {
      if (o === e || !o.alive) continue;
      rel(TMP, o.pos, e.pos);
      const d = TMP.length();
      if (d < 28 && d > 0.05) e.pos.addScaledVector(TMP, ((28 - d) / d) * 0.35);
    }
  }
}

function leave(e, tune, scale) {
  e.state = "extend";
  e.stateT = 0;
  e.pressAt = Math.max(e.pressAt || 0, tune.pressGap * scale);
}

// Returns { gun: {origin, dir} | null, missile: {origin, dir, seek} | null }.
export function stepBandit(e, player, dt, tune, weapons) {
  if (!tune) tune = combatTune(0.35);
  e.cool -= dt;
  e.mslCool = Math.max(0, (e.mslCool || 0) - dt);
  e.stateT = (e.stateT || 0) + dt;
  e.ram = Math.max(0, (e.ram || 0) - dt);
  e.burstGap = (e.burstGap || 0) + dt;
  if (e.burstGap > 0.5) e.burst = 0;
  if (!e.orbit && e.orbit !== 0) e.orbit = (e.id || 0) * 1.7;
  const side = e.side || 1;

  bodyAxes(player.quat, PF, PU, PR);
  rel(TO, e.pos, player.pos);
  const dist = TO.length() || 1;
  TO.multiplyScalar(1 / dist);
  bodyAxes(e.quat, NOSE, UP, RIGHT);

  const noseOn = NOSE.dot(TO);
  const playerOn = PF.dot(TMP.copy(TO).negate());
  const closing = e.vel.dot(TO) - player.vel.dot(TO);
  const threatened = playerOn > 0.72 && dist < 300 && dist > 36 && noseOn < 0.22;

  if (!e.state) e.state = "perch";

  if (e.state === "attack") {
    const held = tune.attackHold * (0.72 + e.skill * 0.32);
    const lost = e.stateT > 0.6 && noseOn < 0.1;
    if (e.stateT > held || dist < 64 || lost || (dist < 130 && closing > 42)) leave(e, tune, 0.85);
  } else if (e.state === "approach") {
    const rear = playerOn < 0.12 && noseOn > 0.55 && dist < 540 && dist > 60;
    const tracking = noseOn > 0.78 && dist < 460 && dist > 70;
    if (rear || tracking) {
      e.state = "attack";
      e.stateT = 0;
    } else if (dist < 76 || (dist < 150 && closing > 46)) leave(e, tune, 0.7);
    else if (e.stateT > 14 && closing < 8 && dist > 650) leave(e, tune, 0.5);
  } else if (e.state === "extend") {
    if (dist > 720 || e.stateT > 2.5 + (1 - tune.unit) * 1.7) {
      e.state = Math.random() < 0.24 ? "loop" : "perch";
      e.stateT = 0;
    }
  } else if (e.state === "break") {
    if (e.stateT > 1.2 + (1 - e.skill) * 0.55) leave(e, tune, 0.9);
  } else if (e.state === "loop") {
    if (e.stateT > 1.9) {
      e.state = "perch";
      e.stateT = 0;
    }
  } else {
    e.state = "perch";
    if (dist < 360) {
      e.state = "extend";
      e.stateT = 0;
    }
  }

  if (e.state !== "break" && e.state !== "extend" && threatened) {
    e.threat = (e.threat || 0) + dt;
    const need = 0.9 + (1 - tune.unit) * 1.15 + (1 - e.skill) * 0.4;
    if (e.threat > need) {
      e.state = "break";
      e.stateT = 0;
      e.threat = 0;
      e.pressAt = Math.max(e.pressAt || 0, tune.pressGap * 0.75);
    }
  } else if (!threatened) e.threat = Math.max(0, (e.threat || 0) - dt * 0.5);

  if (e.state === "perch" || e.state === "loop") e.orbit += dt * side * (0.16 + tune.unit * 0.1);

  if (e.state === "break") {
    DES.copy(RIGHT).multiplyScalar(side).addScaledVector(WORLD_UP, 0.7).addScaledVector(NOSE, 0.2);
  } else if (e.state === "loop") {
    DES.copy(WORLD_UP).multiplyScalar(1.15).addScaledVector(NOSE, 0.28).addScaledVector(RIGHT, side * 0.42);
  } else if (e.state === "extend") {
    DES.copy(TO).negate().addScaledVector(WORLD_UP, 0.32).addScaledVector(RIGHT, side * 0.7);
  } else if (e.state === "attack") {
    const lag = 16 + (1 - tune.unit) * 40;
    DES.copy(TO).multiplyScalar(dist).addScaledVector(PF, -lag).addScaledVector(PR, side * 14);
  } else if (e.state === "approach") {
    const flank = side * Math.min(160, 36 + dist * 0.1);
    const lead = Math.min(90, 24 + dist * 0.06);
    DES.copy(TO).multiplyScalar(dist).addScaledVector(PF, lead).addScaledVector(PR, flank);
    DES.y += 12;
  } else {
    const radius = 620 + (1 - tune.unit) * 160 + (e.id % 3) * 50;
    const ox = Math.cos(e.orbit) * radius;
    const oz = Math.sin(e.orbit) * radius;
    const oy = 40 + (e.id % 4) * 32;
    DES.set(TO.x * dist + ox, oy + (player.pos.y - e.pos.y) * 0.2, TO.z * dist + oz);
  }

  const floor = surfaceY(e.pos.x, e.pos.z) + 32;
  if (e.pos.y < floor + 24) DES.y += (floor + 48 - e.pos.y) * 0.08;
  if (e.pos.y > 860) DES.y -= 0.9;
  if (DES.lengthSq() < 1e-6) DES.copy(NOSE);
  DES.normalize();

  const yaw = clamp(RIGHT.dot(DES), -1, 1);
  TMP.copy(WORLD_UP).addScaledVector(RIGHT, -yaw * 0.55);
  if (TMP.y < 0.28) TMP.y = 0.28;
  TMP.normalize();
  const rate = (e.state === "break" ? tune.breakRate : tune.turnRate) * (0.84 + e.skill * 0.22);
  steerToward(e, DES, TMP, dt, rate);

  let want = 156;
  if (e.state === "approach") want = dist > 260 ? tune.speedCap : tune.speedCap - 12;
  else if (e.state === "attack") {
    // Match the jet slowly. A brake or a boost then carries them through the pass.
    const chase = dist > 300 ? player.speed + 36 : player.speed + 8;
    want = clamp(chase, 124, tune.speedCap);
  }
  else if (e.state === "extend" || e.state === "break") want = 180 + tune.unit * 18;
  else if (e.state === "loop") want = 148;
  else want = 154 + (e.id % 2) * 8;
  const step = tune.accel * dt;
  e.speed += clamp(want - e.speed, -step, step);
  e.speed = clamp(e.speed, 104, tune.speedCap);
  bodyAxes(e.quat, NOSE, UP, RIGHT);
  e.vel.copy(NOSE).multiplyScalar(e.speed);
  e.pos.addScaledVector(e.vel, dt);
  if (e.pos.y < floor) {
    e.pos.y = floor;
    if (e.vel.y < 0) e.vel.y = 0;
  }
  if (e.pos.y > 940) {
    e.pos.y = 940;
    if (e.vel.y > 0) e.vel.y = 0;
  }

  let gun = null;
  let missile = null;
  if (!weapons || !player.alive) {
    e.mslT = Math.max(0, (e.mslT || 0) - dt * 2);
    return { gun, missile };
  }

  if (e.state === "attack" && e.cool <= 0 && dist > 48 && dist < tune.gunRange && noseOn > 0.8) {
    let t = dist / GUN_SPEED;
    const lead = tune.gunLead * (0.55 + e.skill * 0.45);
    AIM.copy(TO).multiplyScalar(dist).addScaledVector(player.vel, t * lead).addScaledVector(e.vel, -t * lead);
    t = (AIM.length() || 1) / GUN_SPEED;
    AIM.copy(TO).multiplyScalar(dist).addScaledVector(player.vel, t * lead).addScaledVector(e.vel, -t * lead);
    const spread = tune.gunSpread * (1.15 - e.skill * 0.35);
    AIM.x += (Math.random() - 0.5) * spread * dist;
    AIM.y += (Math.random() - 0.5) * spread * dist * 0.55;
    AIM.z += (Math.random() - 0.5) * spread * dist;
    AIM.normalize();
    if (NOSE.dot(AIM) > 0.9) {
      e.burst = (e.burst || 0) + 1;
      e.burstGap = 0;
      e.cool = tune.gunCool + (1 - e.skill) * 0.08;
      if (e.burst >= 3 + Math.round(e.skill * 3)) {
        e.cool += 0.7 + (1 - tune.unit) * 0.55;
        e.burst = 0;
      }
      gun = {
        origin: e.pos.clone().addScaledVector(NOSE, 7.2),
        dir: AIM.clone(),
      };
    }
  }

  const need = tune.lockTime * (1.22 - e.skill * 0.38);
  e.mslNeed = need;
  const seek = e.state === "attack" && e.missiles > 0 && e.mslCool <= 0 && dist > tune.lockMin && dist < tune.lockRange && noseOn > tune.lockDot;
  if (seek) {
    e.mslT = (e.mslT || 0) + dt;
    if (e.mslT >= need) {
      e.mslT = 0;
      e.missiles -= 1;
      e.mslCool = tune.mslCool - e.skill * (1.2 + tune.unit * 1.6);
      missile = {
        origin: e.pos.clone().addScaledVector(NOSE, 7.5),
        dir: NOSE.clone(),
        seek: e.id % 2 === 0 ? "radar" : "ir",
      };
    }
  } else e.mslT = Math.max(0, (e.mslT || 0) - dt * 0.45);

  return { gun, missile };
}
