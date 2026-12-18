// Autopilot for the player's jet. It uses the same arcade inputs as the
// stick: bank to turn, pitch onto a lead point, then throttle, boost, and brake.
import * as THREE from "../vendor/three/three.module.min.js";
import { bodyAxes } from "./flight.js";
import { AIR_H, surfaceY } from "./terrain.js";
import { clamp } from "./util.js";
import { deltaWrap, WORLD_D, WORLD_W } from "./wrap.js";

const F = new THREE.Vector3();
const U = new THREE.Vector3();
const R = new THREE.Vector3();
const AIM = new THREE.Vector3();
const RAW = new THREE.Vector3();
const NOSE = new THREE.Vector3();
const GUN_SPEED = 880;
const STRIP_POS = new THREE.Vector3();
const STRIP_VEL = new THREE.Vector3();

function rel(out, from, to) {
  out.x = deltaWrap(from.x, to.x, WORLD_W);
  out.y = to.y - from.y;
  out.z = deltaWrap(from.z, to.z, WORLD_D);
  return out;
}

// Offset from `from` to where a gun round meets `target`. Leaves AIM un-normalized.
function leadOffset(fromPos, fromVel, targetPos, targetVel) {
  rel(AIM, fromPos, targetPos);
  let dist = AIM.length() || 1;
  let t = dist / GUN_SPEED;
  for (let i = 0; i < 3; i++) {
    AIM.copy(rel(NOSE, fromPos, targetPos));
    AIM.addScaledVector(targetVel, t);
    AIM.addScaledVector(fromVel, -t);
    dist = AIM.length() || 1;
    t = Math.max(0.02, dist / GUN_SPEED);
  }
  return dist;
}

function banditScore(p, e, forward) {
  rel(AIM, p.pos, e.pos);
  const dist = AIM.length() || 1;
  const ahead = (AIM.x * forward.x + AIM.y * forward.y + AIM.z * forward.z) / dist;
  NOSE.set(0, 0, -1).applyQuaternion(e.quat);
  const threat = Math.max(0, -(AIM.x * NOSE.x + AIM.y * NOSE.y + AIM.z * NOSE.z) / dist);
  // A bandit already in front is the one the nose can settle on.
  const face = ahead > 0.12 ? 2.6 + ahead * 2.2 : 0.28 + (ahead + 1) * 0.22;
  let score = face * 1500 / Math.max(55, dist) + threat * 0.35;
  if (e.maxHp > 0) score += (1 - e.hp / e.maxHp) * 0.12;
  return { score, ahead };
}

function pickTarget(game) {
  const p = game.player;
  F.set(0, 0, -1).applyQuaternion(p.quat);
  const current = game.autoTarget;
  let best = null;
  let bestScore = -Infinity;
  let currentInfo = null;
  for (const e of game.enemies) {
    if (!e.alive || e.kind !== "jet") continue;
    const info = banditScore(p, e, F);
    if (e === current) currentInfo = info;
    if (info.score > bestScore) {
      bestScore = info.score;
      best = e;
    }
  }
  if (current && current.alive && currentInfo) {
    const onNose = currentInfo.ahead > 0.2;
    if (onNose && bestScore < currentInfo.score * 1.35) return current;
    if ((game.autoHold || 0) > 0 && bestScore < currentInfo.score * 1.55) return current;
  }
  return best;
}

function terrainDanger(p) {
  bodyAxes(p.quat, F, U, R);
  const here = p.pos.y - surfaceY(p.pos.x, p.pos.z);
  if (here < 52) return true;
  if (p.vel.y < -10 && here < 120) return true;
  const samples = [90, 200, 380, 620];
  for (const dist of samples) {
    const x = p.pos.x + F.x * dist;
    const y = p.pos.y + F.y * dist;
    const z = p.pos.z + F.z * dist;
    const need = dist < 220 ? 48 : 78;
    if (y - surfaceY(x, z) < need) return true;
  }
  return false;
}

function slew(current, want, dt, up, down) {
  if (current < want) return Math.min(want, current + up * dt);
  return Math.max(want, current - down * dt);
}

// Positive bank lowers the right wing. Full range, so an inverted jet can roll back.
function signedBank() {
  return Math.atan2(-R.y, U.y);
}

// Heading error in the horizontal plane. Positive means the aim is to the right.
function headingError(aim) {
  const fH = Math.hypot(F.x, F.z);
  if (fH < 0.2) return null;
  const fwdX = F.x / fH;
  const fwdZ = F.z / fH;
  const rightX = -F.z / fH;
  const rightZ = F.x / fH;
  return Math.atan2(aim.x * rightX + aim.z * rightZ, aim.x * fwdX + aim.z * fwdZ);
}

function smooth(game, pitch, roll, yaw, dt, gain) {
  if (!game.autoSmooth) game.autoSmooth = { pitch: 0, roll: 0, yaw: 0 };
  const blend = 1 - Math.exp(-gain * dt);
  const sm = game.autoSmooth;
  sm.pitch += (pitch - sm.pitch) * blend;
  sm.roll += (roll - sm.roll) * blend;
  sm.yaw += (yaw - sm.yaw) * blend;
  return sm;
}

// Writes stick, throttle, boost, and brake onto `input`. Manual axes win for that frame.
export function steerAutodrive(game, input, dt) {
  const p = game.player;
  const keys = game.keys;
  const stickPitch = input.pitchRate !== 0 || input.pitchStep !== 0;
  const stickRoll = input.rollRate !== 0 || input.rollStep !== 0;
  const stickYaw = input.yawRate !== 0;
  const stickThrottle = keys.has("KeyW") || keys.has("KeyS");
  const stickBoost = keys.has("ShiftLeft") || keys.has("ShiftRight");
  const stickBrake = keys.has("KeyC");

  input.level = false;
  if (!p.airborne) {
    if (!stickThrottle) p.throttle = slew(p.throttle, 1, dt, 0.8, 0.4);
    if (!stickBoost) input.boosting = false;
    if (!stickBrake) input.brake = false;
    if (!stickPitch) input.pitchRate = p.speed > 52 ? 1.45 : 0;
    if (!stickRoll) input.rollRate = 0;
    if (!stickYaw) input.yawRate = 0;
    game.autoTarget = null;
    return;
  }

  const danger = terrainDanger(p);
  if ((game.autoHold || 0) > 0) game.autoHold -= dt;
  const prev = game.autoTarget;
  let target = null;
  if (game.divertStrip) {
    const s = game.divertStrip;
    const dx = deltaWrap(p.pos.x, s.x, WORLD_W);
    const dz = deltaWrap(p.pos.z, s.z, WORLD_D);
    const far = Math.hypot(dx, dz) > 700;
    STRIP_POS.set(s.x, AIR_H + (far ? 70 : 18), s.z);
    target = { alive: true, kind: "strip", pos: STRIP_POS, vel: STRIP_VEL, id: -1, hp: 1, maxHp: 1 };
  } else target = pickTarget(game);
  if (target !== prev) game.autoHold = 2;
  game.autoTarget = target;

  bodyAxes(p.quat, F, U, R);
  const bank = signedBank();
  const nose = Math.asin(clamp(F.y, -1, 1));
  let pitch = 0;
  let roll = 0;
  let yaw = 0;
  let dist = 0;
  let yawAbs = 0;
  let tracking = false;
  const safeDt = Math.max(dt, 1e-4);
  const bankRate = game.autoBank == null ? 0 : (bank - game.autoBank) / safeDt;
  game.autoBank = bank;

  if (U.y < 0.15) {
    // Inverted bank used to read as wings-level, so the stick kept rolling.
    roll = clamp(-bank * 2.4, -1.6, 1.6);
    pitch = nose > 0 ? -0.55 : 0.45;
    yaw = 0;
  } else if (danger) {
    pitch = nose < 0.38 ? 1.05 : nose < 0.58 ? 0.05 : -0.45;
    roll = clamp(-bank * 3.2 - bankRate * 0.15, -1.7, 1.7);
    yaw = 0;
  } else if (target) {
    rel(RAW, p.pos, target.pos);
    dist = leadOffset(p.pos, p.vel, target.pos, target.vel || STRIP_VEL);
    if (RAW.lengthSq() > 1e-8) RAW.normalize();
    else RAW.copy(F);
    if (AIM.lengthSq() < 1e-8) AIM.copy(RAW);
    else AIM.normalize();
    const floor = surfaceY(p.pos.x + AIM.x * 80, p.pos.z + AIM.z * 80) + 36;
    if (p.pos.y + AIM.y * Math.min(dist, 240) < floor) {
      AIM.y += 0.22;
      AIM.normalize();
    }
    let yawErr = headingError(AIM);
    if (yawErr == null) yawErr = 0;
    if (Math.abs(yawErr) > 2.45) {
      const prefer = game.autoTurn || (yawErr >= 0 ? 1 : -1);
      yawErr = prefer * Math.abs(yawErr);
    }
    if (Math.abs(yawErr) > 0.35) game.autoTurn = Math.sign(yawErr) || game.autoTurn || 1;
    yawAbs = Math.abs(yawErr);
    const aimPitch = Math.asin(clamp(AIM.y, -1, 1));
    const pitchErr = aimPitch - nose;
    const fine = yawAbs < 0.4 && Math.abs(pitchErr) < 0.4 && F.dot(AIM) > 0.75;
    tracking = fine;
    const bankCmd = fine ? clamp(yawErr * 1.2, -0.8, 0.8) : clamp(yawErr * 0.72, -0.92, 0.92);
    roll = clamp((bankCmd - bank) * (fine ? 3.6 : 2.15) - bankRate * 0.28, -1.7, 1.7);
    if (Math.abs(bank) > 1.15) roll = clamp(-bank * 2.2, -1.7, 1.7);
    const pitchScale = fine ? 1 : yawAbs < 0.8 ? 0.55 : 0.2;
    pitch = clamp(pitchErr * (fine ? 5.2 : 2.2) * pitchScale, -1.2, 1.2);
    yaw = clamp(yawErr * (fine ? 16 : 0.55), fine ? -1.25 : -0.45, fine ? 1.25 : 0.45);
    if (nose > 0.5) pitch = Math.min(pitch, (0.32 - nose) * 3.2);
    if (nose < -0.42) pitch = Math.max(pitch, (-0.18 - nose) * 2.8);
    if (p.pos.y > 860 && pitch > 0) pitch = Math.min(pitch, -0.3);
    const agl = p.pos.y - surfaceY(p.pos.x, p.pos.z);
    if (agl < 90 && pitch < 0) pitch = Math.max(pitch, (80 - agl) * 0.015);
    const facing = RAW.lengthSq() > 1e-6 ? F.dot(RAW) : 1;
    if (game.autoExtend > 0) game.autoExtend = Math.max(0, game.autoExtend - dt);
    else if ((facing < 0.05 && dist < 420) || (yawAbs < 0.4 && dist < 85)) game.autoExtend = 1.8;
    if (game.autoExtend > 0 && dist < 620) {
      // Fly out of the turn circle, then come back. Turning now is what made it orbit.
      pitch = nose < 0.1 ? 0.32 : nose > 0.26 ? -0.2 : 0.02;
      roll = clamp(-bank * 2.8 - bankRate * 0.16, -1.45, 1.45);
      yaw = 0;
      game.autoExtendHold = true;
    } else game.autoExtendHold = false;
  } else {
    const pad = surfaceY(p.pos.x, p.pos.z) + 190;
    const altErr = pad - p.pos.y;
    pitch = clamp(altErr * 0.012 - nose * 0.8, -0.8, 0.9);
    roll = clamp(-bank * 3.2 - bankRate * 0.15, -1.6, 1.6);
    yaw = 0;
    if (p.pos.y > 860) pitch = Math.min(pitch, -0.4);
  }

    const sm = smooth(game, pitch, roll, yaw, dt, tracking ? 40 : 14);
  if (!stickPitch) input.pitchRate = sm.pitch;
  if (!stickRoll) input.rollRate = sm.roll;
  if (!stickYaw) input.yawRate = sm.yaw;

  const extending = !!game.autoExtendHold;
  let wantSpeed = 168;
  if (danger) wantSpeed = 214;
  else if (extending) wantSpeed = 210;
  else if (!target) wantSpeed = 156;
  else if (yawAbs > 0.85) wantSpeed = 112;
  else if (yawAbs > 0.35) wantSpeed = 140;
  else if (dist > 115) wantSpeed = 206;
  else wantSpeed = 138;

  const wantThrottle = danger || extending || (target && dist > 620 && yawAbs < 0.35) ? 1 : clamp((wantSpeed - 62) / 128, 0.28, 1);
  if (!stickThrottle) p.throttle = slew(p.throttle, wantThrottle, dt, 0.85, 0.7);

  const lowTank = !game.god && p.boostTank < (danger ? 0.06 : 0.18);
  let wantBoost = !lowTank && (danger || extending || (p.speed + 12 < wantSpeed && wantSpeed > 190));
  if (!danger && !extending && target && dist > 140 && yawAbs < 0.4 && p.speed < 220 && !lowTank) wantBoost = true;
  if (p.speed < 90 && !lowTank) wantBoost = true;

  let wantBrake = !danger && !extending && !!target && yawAbs < 0.45 && dist < 150 && p.speed > 168;

  if (!stickBrake) input.brake = wantBrake;
  if (!stickBoost) input.boosting = wantBoost && !input.brake;
}

export function autodriveGun(game) {
  const e = game.autoTarget;
  const p = game.player;
  if (!e || e.kind === "strip" || !e.alive || !p.alive || !p.airborne) return false;
  const dist = leadOffset(p.pos, p.vel, e.pos, e.vel);
  if (dist < 36 || dist > 160) return false;
  if (AIM.lengthSq() < 1e-8) return false;
  AIM.normalize();
  bodyAxes(p.quat, F, U, R);
  // Rounds only connect if they pass within the shell radius, about 6 m.
  const need = Math.cos(Math.atan(5.4 / dist));
  return F.dot(AIM) > need;
}
