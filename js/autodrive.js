// Autopilot for the player's jet. It uses the same arcade inputs as the
// stick: bank to turn, pitch onto a lead point, then throttle, boost, and brake.
import * as THREE from "../vendor/three/three.module.min.js";
import { bankAngle, bodyAxes } from "./flight.js";
import { AIR_H, surfaceY } from "./terrain.js";
import { clamp } from "./util.js";
import { deltaWrap, WORLD_D, WORLD_W } from "./wrap.js";

const F = new THREE.Vector3();
const U = new THREE.Vector3();
const R = new THREE.Vector3();
const AIM = new THREE.Vector3();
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
  // The jet cannot out-turn a bandit, so a target already in front beats a nearer one behind.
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
  const bank = bankAngle(p.quat);
  let pitch = 0;
  let roll = 0;
  let yaw = 0;
  let dist = 0;
  let ahead = 1;
  let fine = false;

  const nose = Math.asin(clamp(F.y, -1, 1));
  if (danger) {
    // Climb, but stop short of vertical so a bank can still turn the jet.
    pitch = nose < 0.42 ? 1.15 : nose < 0.62 ? 0.1 : -0.55;
    roll = clamp(-bank * 5, -2.2, 2.2);
    yaw = 0;
  } else if (target) {
    dist = leadOffset(p.pos, p.vel, target.pos, target.vel);
    const floor = surfaceY(p.pos.x + AIM.x, p.pos.z + AIM.z) + 26;
    if (p.pos.y + AIM.y < floor) AIM.y += floor - (p.pos.y + AIM.y);
    if (AIM.lengthSq() < 1e-8) AIM.copy(F);
    AIM.normalize();
    const ex = R.dot(AIM);
    const ey = U.dot(AIM);
    const ez = F.dot(AIM);
    ahead = ez;
    // Signed heading error. Positive means the lead is to the right.
    const yawErr = Math.atan2(ex, ez);
    const pitchErr = Math.atan2(ey, Math.max(0.3, ez));
    fine = ez > 0.9 && Math.abs(yawErr) < 0.28 && Math.abs(pitchErr) < 0.28;
    if (fine) {
      yaw = clamp(yawErr * 4.8, -1.25, 1.25);
      pitch = clamp(pitchErr * 4.8, -1.35, 1.35);
      roll = clamp(-bank * 8 + yawErr * 1.4, -2.6, 2.6);
    } else {
      yaw = clamp(yawErr * 1.15, -1.25, 1.25);
      const desired = clamp(yawErr * 0.95, -1.15, 1.15);
      roll = clamp((desired - bank) * 5.4, -2.6, 2.6);
      pitch = clamp(pitchErr * (ez > 0.25 ? 3.1 : 0.8), -1.35, 1.25);
    }
    if (nose > 0.42) pitch = Math.min(pitch, (0.16 - nose) * 2.8);
    if (nose < -0.38) pitch = Math.max(pitch, (-0.12 - nose) * 2.4);
    if (p.pos.y > 820 && pitch > 0) pitch = Math.min(pitch, -0.25);
  } else {
    const pad = surfaceY(p.pos.x, p.pos.z) + 190;
    const altErr = pad - p.pos.y;
    pitch = clamp(altErr * 0.012 - F.y * 0.9, -0.8, 0.9);
    roll = clamp(-bank * 4.5, -2.6, 2.6);
    yaw = 0;
    if (p.pos.y > 860) pitch = Math.min(pitch, -0.4);
  }

  if (!game.autoSmooth) game.autoSmooth = { pitch: 0, roll: 0, yaw: 0 };
  const blend = danger || fine ? 0.8 : 1 - Math.exp(-8 * dt);
  const sm = game.autoSmooth;
  sm.pitch += (pitch - sm.pitch) * blend;
  sm.roll += (roll - sm.roll) * blend;
  sm.yaw += (yaw - sm.yaw) * blend;

  if (!stickPitch) input.pitchRate = sm.pitch;
  if (!stickRoll) input.rollRate = sm.roll;
  if (!stickYaw) input.yawRate = sm.yaw;

  let wantSpeed = 176;
  if (danger) wantSpeed = 230;
  else if (!target) wantSpeed = 156;
  else if (dist > 640) wantSpeed = 214;
  else if (dist < 36 && ahead > 0.4) wantSpeed = 130;

  const wantThrottle = danger || (target && dist > 500) ? 1 : clamp((wantSpeed - 62) / 128, 0.42, 1);
  if (!stickThrottle) p.throttle = slew(p.throttle, wantThrottle, dt, 0.85, 0.6);

  const lowTank = !game.god && p.boostTank < (danger ? 0.06 : 0.18);
  let wantBoost = !lowTank && (danger || (p.speed + 8 < wantSpeed && wantSpeed > 190));
  if (!danger && target && dist > 460 && p.speed < 200 && !lowTank) wantBoost = true;
  if (p.speed < 88 && !lowTank) wantBoost = true;

  const wantBrake = !danger && !!target && dist < 130 && p.speed > 158 && ahead > 0.55;

  if (!stickBrake) input.brake = wantBrake;
  if (!stickBoost) input.boosting = wantBoost && !input.brake;
}

export function autodriveGun(game) {
  const e = game.autoTarget;
  const p = game.player;
  if (!e || e.kind === "strip" || !e.alive || !p.alive || !p.airborne) return false;
  const dist = leadOffset(p.pos, p.vel, e.pos, e.vel);
  if (dist < 24 || dist > 820) return false;
  if (AIM.lengthSq() < 1e-8) return false;
  AIM.normalize();
  bodyAxes(p.quat, F, U, R);
  return F.dot(AIM) > 0.996;
}
