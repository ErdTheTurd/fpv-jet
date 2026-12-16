import * as THREE from "../vendor/three/three.module.min.js";
import { clamp } from "./util.js";
import {
  AIR_H,
  GEAR,
  MAP_LIMIT,
  onAirfield,
  overSea,
  surfaceY,
} from "./terrain.js";

const _x = new THREE.Vector3(1, 0, 0);
const _y = new THREE.Vector3(0, 1, 0);
const _z = new THREE.Vector3(0, 0, 1);
const _qx = new THREE.Quaternion();
const _qy = new THREE.Quaternion();
const _qz = new THREE.Quaternion();
const _f = new THREE.Vector3();
const _u = new THREE.Vector3();
const _r = new THREE.Vector3();

export const MAG = 36;
export const RESERVE = 180;
export const MISSILES = 4;

export function createPlayer() {
  return {
    pos: new THREE.Vector3(),
    vel: new THREE.Vector3(),
    quat: new THREE.Quaternion(),
    speed: 0,
    throttle: 0,
    airborne: false,
    clearOfGround: false,
    alive: true,
    health: 100,
    invuln: 0,
    boostTank: 1,
    mag: MAG,
    reserve: RESERVE,
    reload: 0,
    missiles: MISSILES,
    missileTimer: 0,
    fireCd: 0,
    atEdge: false,
  };
}

export function refill(p, invuln) {
  p.health = 100;
  p.mag = MAG;
  p.reserve = RESERVE;
  p.reload = 0;
  p.missiles = MISSILES;
  p.missileTimer = 0;
  p.fireCd = 0;
  p.boostTank = 1;
  p.invuln = invuln;
  p.alive = true;
  p.atEdge = false;
}

// Positive pitch lifts the nose, positive roll drops the right wing, positive yaw noses right.
export function rotateBody(q, pitch, roll, yaw) {
  _qx.setFromAxisAngle(_x, pitch);
  _qy.setFromAxisAngle(_y, -yaw);
  _qz.setFromAxisAngle(_z, -roll);
  q.multiply(_qy).multiply(_qx).multiply(_qz).normalize();
}

export function bodyAxes(q, f, u, r) {
  f.set(0, 0, -1).applyQuaternion(q);
  u.set(0, 1, 0).applyQuaternion(q);
  r.set(1, 0, 0).applyQuaternion(q);
}

export function bankAngle(q) {
  bodyAxes(q, _f, _u, _r);
  return Math.atan2(-_r.y, Math.max(0.15, _u.y));
}

function readPitch(q) {
  bodyAxes(q, _f, _u, _r);
  return Math.asin(clamp(_f.y, -1, 1));
}

// Arcade flight: velocity follows the nose. A held bank yaws the nose, so turns stick until you level the wings.
export function stepFlight(p, input, dt) {
  rotateBody(
    p.quat,
    input.pitchRate * dt + input.pitchStep,
    input.rollRate * dt + input.rollStep,
    input.yawRate * dt,
  );

  if (!p.airborne) {
    const bank = bankAngle(p.quat);
    if (Math.abs(bank) > 0.0008) rotateBody(p.quat, 0, -bank, 0);
    const pitch = readPitch(p.quat);
    if (pitch > 0.34) rotateBody(p.quat, -(pitch - 0.34), 0, 0);
    else if (pitch < -0.02) rotateBody(p.quat, -(pitch + 0.02), 0, 0);
  } else {
    bodyAxes(p.quat, _f, _u, _r);
    const bank = Math.atan2(-_r.y, Math.max(0.15, _u.y));
    if (Math.abs(_f.y) < 0.9) {
      // World-vertical yaw so a bank turns without dumping the nose.
      const turn = Math.sin(bank) * 0.85 * Math.min(1, p.speed / 78);
      _qy.setFromAxisAngle(_y, -turn * dt);
      p.quat.premultiply(_qy).normalize();
    }
    if (p.speed < 60) {
      const stall = (60 - p.speed) / 60;
      rotateBody(p.quat, -stall * 0.9 * dt, 0, 0);
    }
    bodyAxes(p.quat, _f, _u, _r);
    const steep = Math.abs(Math.atan2(-_r.y, Math.max(0.15, _u.y)));
    if (steep > 0.5) p.speed = Math.max(55, p.speed - (steep - 0.5) * 8 * dt);
  }

  let want = 62 + p.throttle * 128;
  if (!p.airborne) want = p.throttle * 108;
  if (input.boosting && p.airborne) want += 78;
  if (input.brake) want = Math.min(want, p.airborne ? 70 : 0);
  const accel = input.brake ? 70 : input.boosting ? 62 : 48;
  if (p.speed < want) p.speed = Math.min(want, p.speed + accel * dt);
  else p.speed = Math.max(want, p.speed - (input.brake ? 64 : 22) * dt);
  p.speed = clamp(p.speed, 0, 290);

  if (p.airborne && input.level) {
    const bankNow = bankAngle(p.quat);
    if (Math.abs(bankNow) > 0.03) rotateBody(p.quat, 0, -clamp(bankNow, -1.2, 1.2) * Math.min(1, dt * 3.4), 0);
    const hold = readPitch(p.quat);
    const aim = 0.05;
    if (Math.abs(hold - aim) > 0.03) rotateBody(p.quat, clamp(aim - hold, -0.9, 0.9) * Math.min(1, dt * 1.8), 0, 0);
  }

  bodyAxes(p.quat, _f, _u, _r);
  const pitch = Math.asin(clamp(_f.y, -1, 1));

  if (!p.airborne && onAirfield(p.pos.x, p.pos.z) && p.speed > 76 && pitch > 0.15) {
    p.airborne = true;
    p.clearOfGround = false;
  }

  if (!p.airborne) {
    const flat = Math.hypot(_f.x, _f.z) || 1;
    p.vel.set((_f.x / flat) * p.speed, 0, (_f.z / flat) * p.speed);
  } else {
    p.vel.copy(_f).multiplyScalar(p.speed);
    const stallSink = p.speed < 62 ? (62 - p.speed) * 0.5 : 0;
    const bank = Math.abs(Math.atan2(-_r.y, Math.max(0.15, _u.y)));
    const bankSink = Math.max(0, 1 - Math.cos(bank)) * 16;
    p.vel.y -= stallSink + bankSink;
  }

  p.pos.addScaledVector(p.vel, dt);

  if (p.pos.y > 1250) {
    p.pos.y = 1250;
    p.vel.y = Math.min(p.vel.y, -8);
    rotateBody(p.quat, -0.6 * dt, 0, 0);
  }

  p.atEdge = false;
  if (Math.abs(p.pos.x) > MAP_LIMIT || Math.abs(p.pos.z) > MAP_LIMIT) {
    p.atEdge = true;
    p.pos.x = clamp(p.pos.x, -MAP_LIMIT, MAP_LIMIT);
    p.pos.z = clamp(p.pos.z, -MAP_LIMIT, MAP_LIMIT);
    bodyAxes(p.quat, _f, _u, _r);
    const homeX = -p.pos.x;
    const homeZ = -p.pos.z;
    const cross = _f.x * homeZ - _f.z * homeX;
    const dot = _f.x * homeX + _f.z * homeZ;
    if (dot < 0) rotateBody(p.quat, 0, 0, clamp(cross, -1, 1) * 1.4 * dt);
  }

  const surface = surfaceY(p.pos.x, p.pos.z);
  const sea = overSea(p.pos.x, p.pos.z);
  const field = onAirfield(p.pos.x, p.pos.z) && !sea;

  if (!p.airborne) {
    if (field) {
      p.pos.y = AIR_H + GEAR;
      p.vel.y = 0;
      return null;
    }
    if (sea || p.speed > 44) return sea ? "SEA" : "GROUND";
    p.pos.y = surface + GEAR;
    p.vel.y = 0;
    return null;
  }

  if (!p.clearOfGround) {
    if (p.pos.y < surface + GEAR) p.pos.y = surface + GEAR;
    if (p.pos.y > surface + GEAR + 1.6) p.clearOfGround = true;
    if (!field && (sea || p.pos.y <= surface + GEAR + 0.05)) return sea ? "SEA" : "GROUND";
    return null;
  }

  if (p.pos.y <= surface + GEAR) {
    bodyAxes(p.quat, _f, _u, _r);
    const bank = Math.abs(Math.atan2(-_r.y, Math.max(0.15, _u.y)));
    const gentle = p.vel.y > -22 && bank < 0.7 && Math.abs(pitch) < 0.62 && p.speed < 188;
    if (field && gentle) {
      p.airborne = false;
      p.clearOfGround = false;
      const sink = p.vel.y;
      p.pos.y = AIR_H + GEAR;
      p.vel.y = 0;
      if (sink < -8) p.speed *= 0.92;
      return null;
    }
    p.pos.y = surface + 1;
    return sea ? "SEA" : "GROUND";
  }
  return null;
}
