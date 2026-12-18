import * as THREE from "../vendor/three/three.module.min.js";
import { AudioBus } from "./audio.js";
import { Painter, BOX, compose } from "./geom.js";
import { BANDIT_NAMES, combatTune, placeBandit, planBandits, separate, skillFor, stepBandit, waveCount } from "./ai.js";
import { autodriveGun, steerAutodrive } from "./autodrive.js";
import { bodyAxes, createPlayer, refill, rotateBody, stepFlight, CHAFF, FLARES, MAG, MISSILES, RESERVE } from "./flight.js";
import { buildLancetGeos, buildPylon, buildRig, kiteMeshes, EYE } from "./jets.js";
import { PALETTE } from "./palette.js";
import {
  aimRig,
  applyLookChrome,
  applyRenderer,
  assignRole,
  bindMaterials,
  clearHex,
  createFog,
  createMaterials,
  createRetroPresent,
  createRig,
  createSky,
  loadLook,
  saveLook,
  setSmoothShading,
  shadeScene,
  SHADOW,
  skyMaterial,
} from "./style.js";
import { buildPilot, defaultPilot, loadPilot, sanitizePilot, savePilot } from "./pilot.js";
import { cleanRoom, openRoom, pilotId, roomCode } from "./net.js";
import {
  AIR_H,
  AIR_SPAWN,
  GEAR,
  PYLONS,
  SPAWN,
  STRIPS,
  TOWER,
  nearestStrip,
  onRunway,
  bridgeSpec,
  surfaceY,
  terrainHeight,
  WORLD_D,
  WORLD_W,
} from "./terrain.js";
import { clamp, storageGet, storageSet } from "./util.js";
import { deltaWrap, dist3Wrap, nearestOnTorus, wrapVec3XZ } from "./wrap.js";
import { buildHangar, buildWorld, updateWorld } from "./world.js";

const A = new THREE.Vector3();
const B = new THREE.Vector3();
const C = new THREE.Vector3();
const D = new THREE.Vector3();
const E = new THREE.Vector3();
const LOCK_TIME = 1;
const BEST_KEY = "fpvjet.best.v1";
const MUTE_KEY = "fpvjet.mute.v1";
const DIFF_KEY = "fpvjet.diff.v1";
const DIFF_DEFAULT = 35;
const SIGHT_CONE = 0.62;

const REASON = {
  GROUND: "TERRAIN",
  SEA: "SEA",
  GUN: "GUNFIRE",
  FLAK: "FLAK",
  MISSILE: "MISSILE",
  RAM: "COLLISION",
  GEAR: "GEAR UP",
  STRUCTURE: "STRUCTURE",
};

export class Game {
  constructor(canvas, ui) {
    this.canvas = canvas;
    this.ui = ui;
    this.mode = "title";
    this.time = 0;
    this.last = 0;
    this.score = 0;
    this.best = Number(storageGet(BEST_KEY)) || 0;
    this.muted = storageGet(MUTE_KEY) === "1";
    this.difficulty = loadDifficulty();
    this.safeT = 0;
    this.awaitLiftoff = false;
    this.audio = new AudioBus();
    this.audio.setMuted(this.muted);
    this.pilot = loadPilot();
    this.keys = new Set();
    this.firing = false;
    this.nudge = 0;
    this.mousePitch = 0;
    this.mouseRoll = 0;
    this.steerT = 1;
    this.gSmooth = new THREE.Vector3();
    this.wave = 1;
    this.breather = 0;
    this.waveWaiting = false;
    this.fighting = false;
    this.shake = 0;
    this.kick = 0;
    this.warning = false;
    this.warnBeep = 0;
    this.gunTarget = null;
    this.dragging = false;
    this.dragCool = 0;
    this.pilotYaw = 0.55;
    this.pilotPitch = 0;
    this.lastX = 0;
    this.lastY = 0;
    this.wasLocked = false;
    this.lock = null;
    this.lockT = 0;
    this.designated = null;
    this.seeker = "ir";
    this.rwr = 0;
    this.threat = null;
    this.paintStage = "";
    this.paintAge = 1;
    this.paintedBy = "";
    this.lockSendT = 0;
    this.lockBeep = 0;
    this.hadLock = false;
    this.toast = "";
    this.toastAge = 2;
    this.hurt = 0;
    this.hitMark = 0;
    this.muzzleT = 0;
    this.deathReason = "";
    this.freezeAi = false;
    this.holdPose = false;
    this.boosting = false;
    this.cmdOn = false;
    this.cmd = "";
    this.ignoreUnlock = false;
    const params = new URLSearchParams(location.search);
    this.pendingRoom = cleanRoom(params.get("room"));
    this.god = this.pendingRoom ? false : params.get("god") === "1";
    this.auto = this.pendingRoom ? false : params.get("autodrive") === "1";
    this.selfId = pilotId();
    this.online = false;
    this.room = null;
    this.roster = [];
    this.amHost = false;
    this.remotes = new Map();
    this.kills = new Map();
    this.deaths = new Map();
    this.seenHits = new Set();
    this.hitSeq = 0;
    this.shotSeq = 0;
    this.downT = 0;
    this.lastHitBy = "";
    this.netSendT = 0;
    this.botSendT = 0;
    this.autoFire = false;
    this.autoTarget = null;
    this.autoMslCd = 0;
    this.w = window.innerWidth;
    this.h = window.innerHeight;
    this.bridge = bridgeSpec();

    this.lookId = loadLook();
    setSmoothShading(this.lookId === "full");
    this.kits = {
      full: createMaterials("full"),
      retro: createMaterials("retro"),
    };
    this.mats = this.kits[this.lookId];
    this.skyMats = {
      full: skyMaterial("full"),
      retro: skyMaterial("retro"),
    };
    applyLookChrome(this.lookId);

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: "high-performance",
      failIfMajorPerformanceCaveat: false,
      stencil: false,
    });
    this.renderer.setPixelRatio(this.lookId === "retro" ? 1 : Math.min(window.devicePixelRatio || 1, 1.25));
    applyRenderer(this.renderer, this.lookId);
    this.present = createRetroPresent(this.renderer);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(clearHex(this.lookId, "title"));
    this.fogFull = createFog("full");
    this.scene.fog = this.lookId === "full" ? this.fogFull : null;
    this.camera = new THREE.PerspectiveCamera(48, 1, 0.05, 14000);
    this.scene.add(this.camera);
    this.rigs = {
      full: createRig("full", { shadows: true, mapSize: 1024, extent: 780 }),
      retro: createRig("retro"),
    };
    this.scene.add(this.rigs.full.group);
    this.scene.add(this.rigs.retro.group);
    this.rigs.full.group.visible = this.lookId === "full";
    this.rigs.retro.group.visible = this.lookId === "retro";

    this.world = buildWorld(this.mats);
    this.world.sky = createSky(this.lookId);
    this.world.sky.material = this.skyMats[this.lookId];
    this.scene.add(this.world.root);
    this.scene.add(this.world.sky);

    this.player = createPlayer();
    this.jetRoot = new THREE.Group();
    this.exterior = new THREE.Group();
    this.fpvRoot = new THREE.Group();
    this.jetRoot.add(this.exterior);
    this.jetRoot.add(this.fpvRoot);
    this.gear = makeGear(this.mats);
    this.jetRoot.add(this.gear);
    this.scene.add(this.jetRoot);
    this.servicing = false;
    this.serviceT = 0;
    this.serviceFrom = null;
    this.divertStrip = null;
    this.muzzle = painted(0.2, 0.2, 0.5, PALETTE.signal, this.mats.unlit);
    this.muzzle.position.set(0, 0.2, -3.6);
    this.muzzle.visible = false;
    this.muzzle.frustumCulled = false;
    this.fpvRoot.add(this.muzzle);
    this.rig = null;

    this.enemies = [];
    this.pylons = [];
    this.spawnActors();
    this.makePools();
    this.makeBursts();

    this.pilotRoot = new THREE.Group();
    this.pilotRoot.add(buildHangar(this.mats));
    this.figure = new THREE.Group();
    this.figure.position.y = 0.2;
    this.pilotRoot.add(this.figure);
    this.scene.add(this.pilotRoot);
    this.figureMesh = null;

    this.applyLivery(this.pilot);
    this.refreshPilot();
    this.bind();
    this.resize();
    this.setMode("title");
    this.syncCheats();

    this.viewLock = null;
    this.debug = new URLSearchParams(location.search).has("debug");
    window.__FPV_READY = true;
    if (this.debug) window.__fpv = this;
    if (this.pendingRoom.length === 4) this.joinRoom(this.pendingRoom);
  }

  start() {
    this.last = performance.now();
    this.frame = (now) => {
      const dt = Math.min(0.05, Math.max(0, (now - this.last) / 1000));
      this.last = now;
      this.time += dt;
      if (this.mode === "play") this.updatePlay(dt);
      else if (this.mode === "title") this.updateTitle(dt);
      else if (this.mode === "creator") this.updateCreator(dt);
      this.applyVisibility();
      this.aimSun();
      if (this.lookId === "retro") this.present.render(this.scene, this.camera);
      else {
        this.renderer.setRenderTarget(null);
        this.renderer.render(this.scene, this.camera);
      }
      requestAnimationFrame(this.frame);
    };
    requestAnimationFrame(this.frame);
  }

  resize() {
    this.w = window.innerWidth;
    this.h = window.innerHeight;
    this.renderer.setSize(this.w, this.h, false);
    this.camera.aspect = this.w / Math.max(1, this.h);
    this.camera.updateProjectionMatrix();
  }

  bind() {
    window.addEventListener("resize", () => this.resize());
    window.addEventListener("keydown", (e) => this.onCommandKey(e), true);
    window.addEventListener("keyup", (e) => this.onCommandUp(e), true);
    window.addEventListener("keydown", (e) => this.onKey(e, true));
    window.addEventListener("keyup", (e) => this.onKey(e, false));
    window.addEventListener("blur", () => {
      this.keys.clear();
      this.firing = false;
      if (this.mode === "play" && this.player.alive) this.setMode("pause");
    });
    document.addEventListener("visibilitychange", () => {
      if (document.hidden && this.mode === "play" && this.player.alive) this.setMode("pause");
    });
    window.addEventListener("wheel", (e) => {
      if (this.mode !== "play") return;
      e.preventDefault();
      this.nudge += -Math.sign(e.deltaY) * 0.07;
    }, { passive: false });
    window.addEventListener("mousemove", (e) => {
      if (document.pointerLockElement !== this.canvas) return;
      this.mouseRoll += e.movementX * 0.0038;
      this.mousePitch += -e.movementY * 0.0032;
      this.steerT = 0;
    });
    this.canvas.addEventListener("contextmenu", (e) => e.preventDefault());
    this.canvas.addEventListener("pointerdown", (e) => {
      if (this.mode !== "play" || !this.player.alive) return;
      if (document.pointerLockElement !== this.canvas) {
        this.lockPointer();
        return;
      }
      if (e.button === 0) this.firing = true;
      if (e.button === 2) this.tryMissile();
      if (e.button === 1) {
        e.preventDefault();
        this.designateAt(e.clientX, e.clientY);
      }
    });
    const trackbox = document.querySelector("#trackbox");
    if (trackbox) {
      trackbox.addEventListener("pointerdown", (e) => {
        if (this.mode !== "play") return;
        e.preventDefault();
        e.stopPropagation();
        const tgt = this.designated && this.designated.alive ? this.designated : this.gunTarget;
        if (tgt) this.designate(tgt);
      });
    }
    window.addEventListener("pointerdown", (e) => {
      if (this.mode !== "creator") return;
      if (e.target.closest && e.target.closest("button, input, .plate, a")) return;
      this.dragging = true;
      this.dragCool = 1;
      this.lastX = e.clientX;
      this.lastY = e.clientY;
    });
    window.addEventListener("pointermove", (e) => {
      if (!this.dragging || this.mode !== "creator") return;
      this.pilotYaw += (e.clientX - this.lastX) * 0.01;
      this.pilotPitch = clamp(this.pilotPitch + (e.clientY - this.lastY) * 0.004, -0.4, 0.5);
      this.lastX = e.clientX;
      this.lastY = e.clientY;
    });
    window.addEventListener("pointerup", (e) => {
      this.dragging = false;
      if (e.button === 0) this.firing = false;
    });
    document.addEventListener("pointerlockchange", () => {
      const locked = document.pointerLockElement === this.canvas;
      const skip = this.cmdOn || this.ignoreUnlock;
      if (!locked && this.wasLocked && this.mode === "play" && this.player.alive && !skip) this.setMode("pause");
      this.ignoreUnlock = false;
      this.wasLocked = locked;
    });
  }

  fieldTarget(e) {
    const t = e.target;
    return t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement;
  }

  onCommandKey(e) {
    if (this.cmdOn) {
      e.preventDefault();
      e.stopPropagation();
      this.typeCmd(e);
      return;
    }
    if (this.fieldTarget(e) || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key !== "/") return;
    e.preventDefault();
    e.stopPropagation();
    this.openCmd();
  }

  onCommandUp(e) {
    if (!this.cmdOn) return;
    e.preventDefault();
    e.stopPropagation();
    this.keys.delete(e.code);
    if (e.code === "Space") this.firing = false;
  }

  openCmd() {
    this.cmdOn = true;
    this.cmd = "";
    this.paintCmd();
  }

  closeCmd() {
    this.cmdOn = false;
    this.cmd = "";
    this.paintCmd();
  }

  paintCmd() {
    this.ui.command(this.cmdOn, "/" + this.cmd);
  }

  typeCmd(e) {
    if (e.code === "Escape") {
      if (document.pointerLockElement === this.canvas) this.ignoreUnlock = true;
      this.closeCmd();
      return;
    }
    if (e.code === "Enter" || e.code === "NumpadEnter") {
      this.submitCmd();
      return;
    }
    if (e.code === "Backspace") {
      this.cmd = this.cmd.slice(0, -1);
      this.paintCmd();
      return;
    }
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    const ch = e.key === "_" ? "-" : e.key;
    if (!ch || ch.length !== 1 || !/[a-z0-9\- ]/i.test(ch)) return;
    if (this.cmd.length >= 24) return;
    this.cmd += ch.toLowerCase();
    this.paintCmd();
  }

  submitCmd() {
    const line = this.cmd.trim().toLowerCase().replace(/\s+/g, "").replace(/^\//, "");
    this.closeCmd();
    if (line === "god-mode") this.toggleGod();
    else if (line === "autodrive") this.toggleAuto();
    else if (line) this.say("NO CMD");
  }

  toggleGod() {
    if (this.online) {
      this.say("SOLO ONLY");
      return;
    }
    this.god = !this.god;
    if (this.god) this.fillGod();
    this.syncCheats();
    this.say(this.god ? "GOD MODE" : "GOD OFF");
  }

  toggleAuto() {
    if (this.online) {
      this.say("SOLO ONLY");
      return;
    }
    this.auto = !this.auto;
    this.autoFire = false;
    this.autoTarget = null;
    this.autoMslCd = 0;
    this.autoSmooth = null;
    this.autoBank = null;
    this.autoTurn = 0;
    this.syncCheats();
    this.say(this.auto ? "AUTODRIVE" : "AUTO OFF");
  }

  fillGod() {
    const p = this.player;
    p.health = 100;
    p.mag = MAG;
    p.reserve = RESERVE;
    p.reload = 0;
    p.missiles = MISSILES;
    p.flares = FLARES;
    p.chaff = CHAFF;
    p.flareT = 0;
    p.chaffT = 0;
    p.boostTank = 1;
    p.fuel = 1;
    this.hurt = 0;
  }

  syncCheats() {
    this.ui.cheats(this.god, this.auto);
  }

  keepAirborne() {
    const p = this.player;
    const floor = surfaceY(p.pos.x, p.pos.z) + 12;
    if (p.pos.y < floor) p.pos.y = floor;
    if (p.vel.y < 14) p.vel.y = 20;
    rotateBody(p.quat, 0.42, 0, 0);
    p.speed = Math.max(p.speed, 110);
    p.airborne = true;
    p.clearOfGround = true;
  }

  onKey(e, down) {
    const field = e.target instanceof Element ? e.target : null;
    if (field && field.closest("input, textarea")) return;
    if (field && e.code !== "Escape" && field.closest(".diff")) return;
    if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.code)) e.preventDefault();
    if (e.code === "Escape" && down) {
      if (this.mode === "creator" || (this.mode === "play" && !this.player.alive && !this.online)) this.setMode("title");
      else if (this.mode === "play") this.setMode("pause");
      return;
    }
    if (down && this.mode === "play" && !this.player.alive && !this.online && !e.repeat) {
      if (e.code === "Enter" || e.code === "Space") this.startSortie("air");
      return;
    }
    if (down && e.repeat && (e.code === "KeyF" || e.code === "KeyX" || e.code === "KeyZ" || e.code === "KeyR" || e.code === "KeyM" || e.code === "KeyT" || e.code === "KeyN" || e.code === "KeyQ")) return;
    if (down) this.keys.add(e.code);
    else this.keys.delete(e.code);
    if (!down) {
      if (e.code === "Space") this.firing = false;
      return;
    }
    if (e.code === "Space") this.firing = true;
    if (e.code === "KeyF") this.tryMissile();
    if (e.code === "KeyX") this.tryFlare();
    if (e.code === "KeyZ") this.tryChaff();
    if (e.code === "KeyT") this.cycleTarget();
    if (e.code === "KeyQ") this.designateSight();
    if (e.code === "KeyN") this.toggleSeeker();
    if (e.code === "KeyR") this.requestReload();
    if (e.code === "KeyM") this.toggleMute();
    if (e.code === "KeyV" && !e.repeat) this.toggleLook();
    if (e.code === "KeyG" && !e.repeat) this.toggleGear();
  }

  handle(action, payload) {
    if (action === "diff") {
      this.setDifficulty(payload);
      return;
    }
    if (action !== "draft") {
      this.audio.resume();
      this.audio.ui();
    }
    if (action === "draft") {
      this.pilot = sanitizePilot(payload);
      savePilot(this.pilot);
      if (this.mode === "creator") this.refreshPilot();
      return;
    }
    if (action === "stock") {
      this.pilot = defaultPilot();
      savePilot(this.pilot);
      this.ui.fill(this.pilot);
      this.refreshPilot();
      return;
    }
    if (action === "mute") {
      this.toggleMute();
      return;
    }
    if (action === "look") {
      this.toggleLook();
      return;
    }
    if (action === "pilot") {
      this.commitBest();
      this.setMode("creator");
      return;
    }
    if (action === "title") {
      this.commitBest();
      this.setMode("title");
      return;
    }
    if (action === "resume") {
      if (this.mode === "pause") {
        this.setMode("play");
        this.lockPointer();
      }
      return;
    }
    if (action === "restart") {
      this.startSortie("air");
      return;
    }
    if (action === "room-make") {
      this.joinRoom(roomCode());
      return;
    }
    if (action === "room-join") {
      this.joinRoom(this.ui.roomCode());
      return;
    }
    if (action === "room-leave") {
      this.leaveRoom();
      return;
    }
    if (action === "fly" || action === "air") {
      this.startSortie(action === "air" ? "air" : "runway");
    }
  }

  lockPointer() {
    if (document.pointerLockElement === this.canvas) return;
    const pending = this.canvas.requestPointerLock();
    if (pending && typeof pending.catch === "function") pending.catch(() => {});
  }

  toggleMute() {
    this.muted = !this.muted;
    this.audio.setMuted(this.muted);
    storageSet(MUTE_KEY, this.muted ? "1" : "0");
    this.ui.setMode(this.mode, this.meta());
  }

  meta() {
    return {
      callsign: this.pilot.callsign,
      best: this.best,
      muted: this.muted,
      pilot: this.pilot,
      score: this.score,
      look: this.lookId,
      difficulty: this.difficulty,
    };
  }

  setDifficulty(value) {
    const n = Math.round(Number(value) / 5) * 5;
    if (!Number.isFinite(n)) return;
    this.difficulty = clamp(n, 0, 100);
    storageSet(DIFF_KEY, String(this.difficulty));
    if (this.ui && this.ui.diff) this.ui.diff(this.difficulty);
  }

  tuneNow() {
    const tune = combatTune(clamp(this.difficulty / 100, 0, 1));
    tune.wave = this.wave || 1;
    return tune;
  }

  weaponsFree() {
    return this.safeT <= 0 && !this.awaitLiftoff;
  }

  graceFor(kind) {
    const d = clamp(this.difficulty / 100, 0, 1);
    if (kind === "liftoff") return 14 - d * 8;
    return 10 - d * 6;
  }

  armGrace(kind) {
    this.safeT = this.graceFor(kind);
    this.awaitLiftoff = false;
    this.quietBandits(true);
  }

  quietBandits(resetPress) {
    const tune = this.tuneNow();
    for (const e of this.enemies) {
      e.mslT = 0;
      e.mslCool = Math.max(e.mslCool || 0, tune.openCool + (e.id || 0) * tune.coolGap);
      if (e.state === "attack" || e.state === "approach" || e.state === "break") {
        e.state = "perch";
        e.stateT = 0;
      }
      if (resetPress) e.pressAt = Math.max(e.pressAt || 0, 0.7 + (e.id || 0) * (1.5 + (1 - tune.unit)));
    }
  }

  toggleLook() {
    this.applyLook(this.lookId === "retro" ? "full" : "retro");
  }

  applyLook(id) {
    const next = id === "retro" ? "retro" : "full";
    this.lookId = next;
    this.mats = this.kits[next];
    setSmoothShading(next === "full");
    saveLook(next);
    bindMaterials(this.scene, this.mats);
    shadeScene(this.scene, next === "full");
    if (this.world && this.world.sky) this.world.sky.material = this.skyMats[next];
    this.rigs.full.group.visible = next === "full";
    this.rigs.retro.group.visible = next === "retro";
    this.scene.fog = next === "full" ? this.fogFull : null;
    applyRenderer(this.renderer, next);
    this.renderer.setPixelRatio(next === "retro" ? 1 : Math.min(window.devicePixelRatio || 1, 1.25));
    this.resize();
    applyLookChrome(next);
    this.applyClear();
    if (this.ui && this.ui.syncLook) this.ui.syncLook(next);
    if (this.mode === "play" && this.player && this.player.alive) {
      this.say(next === "retro" ? "RETRO" : "FULL 3D");
    }
  }

  applyClear() {
    const hex = clearHex(this.lookId, this.mode);
    this.scene.background.set(hex);
    this.renderer.setClearColor(hex, 1);
  }

  aimSun() {
    if (this.lookId !== "full") return;
    aimRig(this.rigs.full, this.camera.position);
  }

  setMode(mode) {
    if (mode !== this.mode && this.cmdOn) this.closeCmd();
    this.mode = mode;
    if (mode === "play") this.ui.flash("");
    if (mode !== "play") {
      this.firing = false;
      this.hideTransient();
    }
    if (mode === "pause" && document.pointerLockElement) document.exitPointerLock();
    if (mode === "title") {
      this.placeRunway();
      this.applyLivery(this.pilot);
      this.setFov(48);
    } else if (mode === "creator") {
      this.setFov(36);
      this.refreshPilot();
    }
    this.applyClear();
    this.ui.setMode(mode, this.meta());
    this.ui.showRoom(mode === "title");
    if (mode !== "play") {
      this.ui.board(false, []);
      this.ui.callers([]);
    }
    this.applyVisibility();
  }

  setFov(fov) {
    if (this.camera.fov === fov) return;
    this.camera.fov = fov;
    this.camera.updateProjectionMatrix();
  }

  startSortie(kind) {
    this.score = this.online ? this.kills.get(this.selfId) * 100 || 0 : 0;
    this.wave = 1;
    this.breather = 0;
    this.waveWaiting = false;
    this.fighting = false;
    this.toast = "";
    this.lock = null;
    this.lockT = 0;
    this.designated = null;
    this.gunTarget = null;
    this.warning = false;
    this.safeT = 0;
    this.awaitLiftoff = false;
    this.shake = 0;
    this.kick = 0;
    this.freezeAi = false;
    this.holdPose = false;
    this.firing = false;
    refill(this.player, 0);
    this.hideTransient();
    this.applyLivery(this.pilot);
    if (kind === "air") this.placeAir();
    else this.placeRunway();
    this.placeWithFriends();
    if (this.online) {
      if (this.amHost) {
        this.spawnWave();
        this.keepRoomAi(1);
      } else {
        for (const e of this.enemies) {
          e.alive = false;
          e.mesh.visible = false;
        }
      }
      if (this.room) this.room.retack(this.selfCard());
    } else this.spawnWave();
    this.fighting = true;
    if (!this.player.airborne) this.awaitLiftoff = true;
    else this.armGrace("air");
    this.say("WAVE  1");
    this.setMode("play");
    this.lockPointer();
    this.audio.resume();
  }

  placeRunway() {
    const p = this.player;
    p.pos.set(SPAWN.x, AIR_H + GEAR, SPAWN.z);
    p.quat.identity();
    p.vel.set(0, 0, 0);
    p.speed = 0;
    p.throttle = 0;
    p.airborne = false;
    p.clearOfGround = false;
    this.syncJet();
  }

  placeAir() {
    const p = this.player;
    p.pos.set(AIR_SPAWN.x, AIR_SPAWN.y, AIR_SPAWN.z);
    p.quat.identity();
    p.speed = 136;
    p.throttle = 0.78;
    p.airborne = true;
    p.clearOfGround = true;
    bodyAxes(p.quat, A, B, C);
    p.vel.copy(A).multiplyScalar(p.speed);
    this.syncJet();
  }

  killPlayer(reason) {
    const p = this.player;
    if (this.god || !p.alive) return;
    p.alive = false;
    p.health = 0;
    this.firing = false;
    if (!this.online) this.fighting = false;
    this.deathReason = REASON[reason] || "LOST";
    this.burst(p.pos, 1.8);
    this.audio.explosion();
    this.lock = null;
    this.gunTarget = null;
    this.warning = false;
    this.commitBest();
    if (this.online) {
      this.downT = 2.5;
      this.mousePitch = 0;
      this.mouseRoll = 0;
      this.noteDown(reason);
    } else if (document.pointerLockElement) document.exitPointerLock();
  }

  commitBest() {
    if (this.score > this.best) {
      this.best = this.score;
      storageSet(BEST_KEY, String(this.best));
    }
  }

  say(text) {
    this.toast = text;
    this.toastAge = 0;
    if (this.mode !== "play") this.ui.flash(text);
  }

  updatePlay(dt) {
    this.frameDt = dt;
    const p = this.player;
    this.toastAge += dt;
    this.hurt = Math.max(0, this.hurt - dt * 1.6);
    this.hitMark = Math.max(0, this.hitMark - dt);
    if (this.muzzleT > 0) {
      this.muzzleT -= dt;
      this.muzzle.visible = this.muzzleT > 0 && p.alive;
    }

    if (this.holdPose && p.alive) {
      this.toastAge += dt;
      this.syncJet();
      this.presentActors();
      this.updateCamera(dt);
      this.followWorld();
      this.audio.engine(p.throttle, false, true);
      this.pushHud();
      return;
    }

    if (!p.alive) {
      rotateBody(p.quat, 0.2 * dt, 0.75 * dt, 0.08 * dt);
      p.vel.y -= 14 * dt;
      p.pos.addScaledVector(p.vel, dt);
      const floor = surfaceY(p.pos.x, p.pos.z) + 1.2;
      if (p.pos.y < floor) {
        p.pos.y = floor;
        p.vel.multiplyScalar(0.45);
      }
      if (this.online) {
        this.downT -= dt;
        if (this.downT <= 0) {
          this.respawnOnline();
          this.stepRemotes();
          this.pumpNet(0.1);
          this.syncJet();
          this.updateCamera(dt);
          this.followWorld();
          this.pushHud();
          return;
        }
      }
      this.syncJet();
      this.updateBursts(dt);
      this.updateProjectiles(dt);
      this.updateFlares(dt);
      this.stepPylons(dt, false);
      if (!this.online || this.amHost) this.stepEnemies(dt, false);
      else this.presentActors();
      this.stepRemotes();
      this.pumpNet(dt);
      this.audio.engine(0, false, false);
      this.updateCamera(dt);
      this.followWorld();
      this.pushHud();
      return;
    }

    const input = this.gather(dt);
    this.divertStrip = null;
    if (this.auto && !this.online && !this.god && p.fuel < 0.24 && p.airborne) {
      this.divertStrip = nearestStrip(p.pos.x, p.pos.z).strip;
      if (nearestStrip(p.pos.x, p.pos.z).dist < 900) p.gearDown = true;
    }
    const wasAir = p.airborne;
    if (this.auto && !this.online) steerAutodrive(this, input, dt);
    else this.autoFire = false;
    if (this.auto && !this.online && this.autoTarget && this.autoTarget.alive && this.autoTarget.kind === "jet") {
      this.designate(this.autoTarget);
    }
    this.boosting = input.boosting;
    if (this.god && !this.online) this.fillGod();
    else if (input.boosting) p.boostTank = Math.max(0, p.boostTank - dt * 0.34);
    else p.boostTank = Math.min(1, p.boostTank + dt * 0.16);
    if (p.flareCd > 0) p.flareCd -= dt;
    if (p.chaffCd > 0) p.chaffCd -= dt;
    if (p.flareT > 0) p.flareT -= dt;
    if (p.chaffT > 0) p.chaffT -= dt;
    this.paintAge += dt;
    if (p.invuln > 0) p.invuln -= dt;
    if (this.god) p.fuel = 1;
    else if (p.airborne || p.throttle > 0.05 || input.boosting) {
      const burn = 0.0032 + p.throttle * 0.0054 + (input.boosting ? 0.018 : 0);
      p.fuel = Math.max(0, p.fuel - burn * dt);
    }
    input.dry = !this.god && p.fuel <= 0;
    if (input.dry) input.boosting = false;
    input.gearDown = p.gearDown;

    const crash = stepFlight(p, input, dt);
    if (this.awaitLiftoff && !wasAir && p.airborne) this.armGrace("liftoff");
    else if (this.safeT > 0) {
      this.safeT = Math.max(0, this.safeT - dt);
      if (this.safeT === 0) this.quietBandits(false);
    }
    if (crash === "LAND") this.say("LAND");
    else if (crash) {
      if (this.god) this.keepAirborne();
      else this.killPlayer(crash);
    } else if (p.alive && p.speed > 30 && this.hitStructure() && !this.god) this.killPlayer("STRUCTURE");
    this.updateService(dt);
    if (this.gear) this.gear.visible = !!p.gearDown;

    if (p.alive) {
      if (this.god && !this.online) this.fillGod();
      this.autoFire = this.auto && !this.online && autodriveGun(this);
      this.fireGun(dt);
      this.updateLock(dt);
      if (this.auto && !this.online) this.autodriveOrdnance(dt);
      if (this.god && !this.online) this.fillGod();
      if (!this.online || this.amHost) this.stepEnemies(dt, !this.freezeAi);
      else this.presentActors();
      this.stepPylons(dt, !this.freezeAi && !this.online);
      this.resolveRams();
    }
    this.stepRemotes();
    this.pumpNet(dt);
    this.updateProjectiles(dt);
    this.updateBursts(dt);
    this.updateFlares(dt);
    this.syncJet();
    this.updateCamera(dt);
    this.followWorld();
    this.audio.engine(p.throttle, this.boosting, p.alive && this.mode === "play");
    this.pushHud();
  }

  gather(dt) {
    const k = this.keys;
    let pitchRate = 0;
    let rollRate = 0;
    let yawRate = 0;
    if (k.has("ArrowUp")) pitchRate += 1.7;
    if (k.has("ArrowDown")) pitchRate -= 1.7;
    if (k.has("ArrowLeft")) rollRate -= 2.6;
    if (k.has("ArrowRight")) rollRate += 2.6;
    if (k.has("KeyA")) yawRate -= 1.25;
    if (k.has("KeyD")) yawRate += 1.25;
    const pitchStep = this.mousePitch;
    const rollStep = this.mouseRoll;
    const steered = pitchStep !== 0 || rollStep !== 0 || pitchRate !== 0 || rollRate !== 0;
    if (steered) this.steerT = 0;
    else this.steerT += dt;
    this.mousePitch = 0;
    this.mouseRoll = 0;
    const p = this.player;
    if (k.has("KeyW")) p.throttle = Math.min(1, p.throttle + dt * 0.45);
    if (k.has("KeyS")) p.throttle = Math.max(0, p.throttle - dt * 0.55);
    p.throttle = clamp(p.throttle + this.nudge, 0, 1);
    this.nudge = 0;
    const boosting = (k.has("ShiftLeft") || k.has("ShiftRight")) && (this.god || p.boostTank > 0.03) && p.airborne;
    return {
      pitchRate,
      rollRate,
      yawRate,
      pitchStep,
      rollStep,
      boosting,
      brake: k.has("KeyC"),
      pull: pitchRate > 0.2 || pitchStep > 0.01,
      level: this.steerT > 0.18 && p.airborne,
    };
  }

  fireGun(dt) {
    const p = this.player;
    p.fireCd = Math.max(0, p.fireCd - dt);
    if (p.reload > 0) {
      p.reload -= dt;
      if (p.reload <= 0) {
        const take = Math.min(MAG - p.mag, p.reserve);
        p.mag += take;
        p.reserve -= take;
        p.reload = 0;
      }
    }
    if ((!this.firing && !this.autoFire) || p.fireCd > 0) return;
    if (!this.god && p.mag <= 0) {
      this.requestReload();
      return;
    }
    if (!this.god) p.mag -= 1;
    p.fireCd = 0.08;
    this.muzzleT = 0.05;
    this.muzzle.visible = true;
    this.kick = Math.min(1, this.kick + 0.45);
    bodyAxes(p.quat, A, B, C);
    D.set(0, 0.18, -4.15).applyQuaternion(p.quat).add(p.pos);
    A.x += (Math.random() - 0.5) * 0.005;
    A.y += (Math.random() - 0.5) * 0.004;
    A.z += (Math.random() - 0.5) * 0.005;
    const gunShot = this.launch("gun", "player", D, A, 880, { inherit: p.vel, dmg: 6, life: 1.15, radius: 6.2 });
    this.announceShot(gunShot, null);
    this.audio.cannon();
    if (!this.god && p.mag <= 0) this.requestReload();
  }

  requestReload() {
    const p = this.player;
    if (this.god) return;
    if (p.reload > 0 || p.mag >= MAG || p.reserve <= 0) return;
    p.reload = 0.8;
  }

  tryMissile() {
    if (this.mode !== "play" || !this.player.alive) return;
    const locked = this.lock && this.lock.alive && this.lockT >= LOCK_TIME;
    if (!locked) {
      this.say("NO LOCK");
      this.audio.ui();
      return;
    }
    if (!this.god && this.player.missiles <= 0) {
      this.say("MSL DRY");
      this.audio.ui();
      return;
    }
    if (!this.god) this.player.missiles -= 1;
    bodyAxes(this.player.quat, A, B, C);
    D.set(0, 0.12, -4.4).applyQuaternion(this.player.quat).add(this.player.pos);
    const missile = this.launch("missile", "player", D, A, 170, {
      inherit: this.player.vel,
      dmg: 50,
      life: 5.6,
      radius: this.lock.kind === "pylon" ? 10 : 7.5,
      target: this.lock,
      turn: 3.1,
      accel: 160,
      cap: 340,
      seek: this.seeker,
    });
    const tg = this.lock.kind === "pilot" ? this.lock.id : this.lock.kind === "jet" ? "ai:" + this.lock.id : null;
    this.announceShot(missile, tg);
    this.audio.missile();
  }

  tryFlare() {
    if (this.mode !== "play" || !this.player.alive) return;
    const p = this.player;
    if (p.flareCd > 0) return;
    if (!this.god && p.flares <= 0) {
      this.say("FLR DRY");
      this.audio.ui();
      return;
    }
    if (!this.god) p.flares -= 1;
    p.flareCd = 0.28;
    const spoofed = this.dropFlares();
    this.audio.flare();
    if (spoofed) this.say("SPOOF");
    if (this.online && this.room) this.room.send("flare", { id: this.selfId });
  }

  tryChaff() {
    if (this.mode !== "play" || !this.player.alive) return;
    const p = this.player;
    if (p.chaffCd > 0) return;
    if (!this.god && p.chaff <= 0) {
      this.say("CHF DRY");
      this.audio.ui();
      return;
    }
    if (!this.god) p.chaff -= 1;
    p.chaffCd = 0.45;
    p.chaffT = 2;
    const spoofed = this.dropChaff();
    this.audio.chaff();
    if (spoofed) this.say("CHAFF");
    if (this.online && this.room) this.room.send("chaff", { id: this.selfId });
  }

  toggleSeeker() {
    this.seeker = this.seeker === "radar" ? "ir" : "radar";
    this.say(this.seeker === "radar" ? "RADAR" : "HEAT");
  }

  designate(ent) {
    if (!ent || !ent.alive) return;
    if (this.designated !== ent) {
      this.designated = ent;
      this.lock = ent;
      this.lockT = 0;
      this.hadLock = false;
    }
    this.say("DESIG  " + (ent.name || "TGT"));
  }

  designateAt(x, y) {
    let best = null;
    let bestD = 78;
    const list = [...this.enemies];
    if (this.online) list.push(...this.remotes.values());
    for (const ent of list) {
      if (!ent.alive) continue;
      const view = this.project(ent.pos);
      if (!view.on) continue;
      const d = Math.hypot(view.x - x, view.y - y);
      if (d < bestD) {
        bestD = d;
        best = ent;
      }
    }
    if (best) this.designate(best);
    else this.say("NO TGT");
  }

  cycleTarget() {
    const list = [];
    for (const ent of this.enemies) if (ent.alive) list.push(ent);
    if (this.online) for (const ent of this.remotes.values()) if (ent.alive) list.push(ent);
    if (!list.length) {
      this.say("NO TGT");
      return;
    }
    const p = this.player;
    bodyAxes(p.quat, A, B, C);
    const ang = (ent) => {
      D.x = deltaWrap(p.pos.x, ent.pos.x, WORLD_W);
      D.y = ent.pos.y - p.pos.y;
      D.z = deltaWrap(p.pos.z, ent.pos.z, WORLD_D);
      const len = D.length() || 1;
      D.multiplyScalar(1 / len);
      return Math.acos(clamp(A.dot(D), -1, 1));
    };
    list.sort((a, b) => ang(a) - ang(b));
    let idx = this.designated ? list.indexOf(this.designated) : -1;
    idx = (idx + 1) % list.length;
    this.designate(list[idx]);
  }

  designateSight() {
    if (this.mode !== "play" || !this.player.alive) return;
    const p = this.player;
    bodyAxes(p.quat, A, B, C);
    let best = null;
    let bestAng = SIGHT_CONE;
    const list = [...this.enemies];
    if (this.online) list.push(...this.remotes.values());
    for (const ent of list) {
      if (!ent.alive || (ent.kind !== "jet" && ent.kind !== "pilot")) continue;
      D.x = deltaWrap(p.pos.x, ent.pos.x, WORLD_W);
      D.y = ent.pos.y - p.pos.y;
      D.z = deltaWrap(p.pos.z, ent.pos.z, WORLD_D);
      const dist = D.length();
      if (dist < 24 || dist > 2400) continue;
      D.multiplyScalar(1 / dist);
      const ang = Math.acos(clamp(A.dot(D), -1, 1));
      if (ang < bestAng) {
        bestAng = ang;
        best = ent;
      }
    }
    if (best) this.designate(best);
    else this.say("NO TGT");
  }

  autodriveOrdnance(dt) {
    const p = this.player;
    this.autoMslCd = Math.max(0, this.autoMslCd - dt);
    let wantFlare = false;
    let wantChaff = false;
    for (const pr of this.shots) {
      if (!pr.on || pr.kind !== "missile" || pr.team === "player" || pr.target !== p) continue;
      if (pr.seek === "radar") wantChaff = true;
      else wantFlare = true;
    }
    if (wantFlare && (this.god || p.flares > 0)) this.tryFlare();
    if (wantChaff && (this.god || p.chaff > 0)) this.tryChaff();
    if (this.autoMslCd > 0) return;
    const locked = this.lock && this.lock.alive && this.lock.kind === "jet" && this.lockT >= LOCK_TIME;
    if (!locked) return;
    const dist = dist3Wrap(p.pos, this.lock.pos);
    if (dist < 90 || dist > 1550) return;
    if (!this.god && p.missiles <= 0) return;
    const before = p.missiles;
    this.tryMissile();
    if (this.god || p.missiles < before) this.autoMslCd = 1.45;
  }

  updateLock(dt) {
    const p = this.player;
    bodyAxes(p.quat, A, B, C);
    let best = null;
    let bestAng = 0.22;
    let gunBest = null;
    let gunAng = 0.5;
    const consider = (ent, maxAng, range, gun) => {
      if (!ent.alive) return;
      D.x = deltaWrap(p.pos.x, ent.pos.x, WORLD_W);
      D.y = ent.pos.y - p.pos.y;
      D.z = deltaWrap(p.pos.z, ent.pos.z, WORLD_D);
      const dist = D.length();
      if (dist < 18 || dist > range) return;
      D.multiplyScalar(1 / dist);
      const ang = Math.acos(clamp(A.dot(D), -1, 1));
      if (gun && ang < gunAng) {
        gunAng = ang;
        gunBest = ent;
      }
      if (ang < maxAng && ang < bestAng) {
        bestAng = ang;
        best = ent;
      }
    };
    const pinned = this.designated && this.designated.alive ? this.designated : null;
    if (!pinned) this.designated = null;
    let inCone = false;
    if (pinned) {
      consider(pinned, 0.42, 1900, true);
      inCone = best === pinned;
      best = pinned;
      gunBest = pinned;
    } else {
      for (const ent of this.enemies) consider(ent, 0.2, 1700, true);
      if (this.online) for (const ent of this.remotes.values()) consider(ent, 0.2, 1700, true);
    }
    if (!best) for (const ent of this.pylons) consider(ent, 0.24, 1400, false);
    if (!gunBest) {
      for (const ent of this.pylons) consider(ent, 0.24, 1400, true);
    }
    if (best !== this.lock) {
      this.lock = best;
      this.lockT = 0;
      this.hadLock = false;
    } else if (best && (!pinned || inCone)) this.lockT += dt;
    else if (pinned) this.lockT = Math.max(0, this.lockT - dt);
    this.gunTarget = (this.lock && this.lock.alive) ? this.lock : gunBest;
    const locked = !!(this.lock && this.lockT >= LOCK_TIME && (!pinned || inCone));
    if (locked && !this.hadLock) this.audio.locked();
    this.hadLock = locked;
    if (this.lock && !locked && (!pinned || inCone)) {
      this.lockBeep -= dt;
      if (this.lockBeep <= 0) {
        this.audio.lock();
        const u = clamp(this.lockT / LOCK_TIME, 0, 1);
        this.lockBeep = 0.24 - u * 0.15;
      }
    }
    this.broadcastLock(locked, pinned && inCone);
  }

  stepEnemies(dt, think) {
    const p = this.player;
    let alive = 0;
    let enemyMissiles = 0;
    for (const pr of this.shots) {
      if (pr.on && pr.kind === "missile" && pr.team === "enemy") enemyMissiles += 1;
    }
    const tune = this.tuneNow();
    const weapons = think && p.alive && this.weaponsFree() && p.invuln <= 0;
    if (think) planBandits(this.enemies, dt, tune, !weapons);
    for (const e of this.enemies) {
      if (!e.alive) continue;
      alive += 1;
      if (think && p.alive) {
        const shot = stepBandit(e, p, dt, tune, weapons);
        if (shot.gun && p.invuln <= 0) {
          const dmg = 5 + Math.min(3, (this.wave - 1) * 0.45);
          this.launch("egun", "enemy", shot.gun.origin, shot.gun.dir, 760, {
            inherit: e.vel,
            dmg,
            life: 1.2,
            radius: 4.6,
          });
        }
        if (shot.missile) {
          if (enemyMissiles < 2 && p.invuln <= 0) {
            enemyMissiles += 1;
            this.launch("missile", "enemy", shot.missile.origin, shot.missile.dir, 130, {
              inherit: e.vel,
              dmg: 26,
              life: 7,
              radius: 7,
              target: p,
              turn: 2.1,
              accel: 68,
              cap: 230,
              seek: shot.missile.seek || "ir",
            });
          } else {
            e.missiles += 1;
            e.mslCool = Math.max(1.2, tune.openCool * 0.45);
          }
        }
        if (e.flareT > 0) e.flareT -= dt;
        if (e.chaffT > 0) e.chaffT -= dt;
        this.banditCounter(e);
      } else {
        e.pos.addScaledVector(e.vel, dt);
      }
    }
    if (think) separate(this.enemies);
    for (const e of this.enemies) {
      if (!e.alive) continue;
      const floor = surfaceY(e.pos.x, e.pos.z) + 26;
      if (e.pos.y < floor) e.pos.y = floor;
      wrapVec3XZ(e.pos);
    }
    this.presentActors();
    if (this.online) {
      if (this.amHost) this.keepRoomAi(dt);
      return;
    }
    if (!think || !p.alive || !this.fighting) return;
    if (alive === 0 && this.breather <= 0 && !this.waveWaiting) {
      this.waveWaiting = true;
      this.breather = 3.5;
      const bonus = 25 * this.wave;
      this.score += bonus;
      this.commitBest();
      this.say("WAVE CLEAR  +" + bonus);
      p.missiles = MISSILES;
      p.flares = FLARES;
      p.flareCd = 0;
      const need = MAG - p.mag;
      const take = Math.min(need, p.reserve);
      p.mag += take;
      p.reserve -= take;
      p.reload = 0;
    }
    if (this.breather > 0) {
      this.breather -= dt;
      if (this.breather <= 0) {
        this.wave += 1;
        this.waveWaiting = false;
        this.say("WAVE  " + this.wave);
        this.spawnWave();
      }
    }
  }

  stepPylons(dt, think) {
    for (const t of this.pylons) {
      if (!t.alive) {
        t.respawn -= dt;
        if (t.respawn <= 0) {
          t.alive = true;
          t.hp = t.maxHp;
          t.mesh.visible = true;
          t.respawn = 0;
        }
        continue;
      }
      t.cool -= dt;
      const p = this.player;
      D.x = deltaWrap(t.pos.x, p.pos.x, WORLD_W);
      D.z = deltaWrap(t.pos.z, p.pos.z, WORLD_D);
      D.y = 0;
      if (D.lengthSq() > 1) t.dish.rotation.y = Math.atan2(D.x, D.z);
      nearestOnTorus(B, t.pos, p.pos);
      t.mesh.position.set(B.x, terrainHeight(t.pos.x, t.pos.z), B.z);
      if (!think || !p.alive || p.invuln > 0 || !this.weaponsFree()) continue;
      const dist = dist3Wrap(p.pos, t.pos);
      if (t.cool <= 0 && dist < 880 && p.pos.y > t.pos.y + 12) {
        t.cool = 2.7;
        A.x = deltaWrap(t.pos.x, p.pos.x, WORLD_W);
        A.y = p.pos.y - t.pos.y + dist * 0.06;
        A.z = deltaWrap(t.pos.z, p.pos.z, WORLD_D);
        D.set(t.pos.x, t.pos.y + 3.2, t.pos.z);
        this.launch("flak", "enemy", D, A, 230, { dmg: 11, life: 3.2, radius: 3.2 });
      }
    }
  }

  resolveRams() {
    const p = this.player;
    if (!p.alive || p.invuln > 0 || !this.weaponsFree()) return;
    for (const e of this.enemies) {
      if (!e.alive || e.ram > 0) continue;
      if (dist3Wrap(e.pos, p.pos) < 11) {
        e.ram = 1.2;
        this.damage(p, 34, "RAM");
        this.damage(e, 80, "RAM");
        this.burst(p.pos, 1);
      }
    }
  }

  updateProjectiles(dt) {
    for (const pr of this.shots) {
      if (!pr.on) continue;
      if (pr.kind === "missile" && pr.target && pr.target.alive && !pr.spoofed) {
        const ir = pr.seek !== "radar";
        if (ir && pr.target.flareT > 0) {
          pr.spoofed = true;
          pr.target = this.nearestDecoy(pr.pos, true);
        } else if (!ir && pr.target.chaffT > 0) {
          pr.spoofed = true;
          pr.target = this.nearestDecoy(pr.pos, false);
        }
      }
      if (pr.kind === "missile" && pr.target && pr.target.alive) {
        E.x = deltaWrap(pr.pos.x, pr.target.pos.x, WORLD_W);
        E.y = pr.target.pos.y - pr.pos.y;
        E.z = deltaWrap(pr.pos.z, pr.target.pos.z, WORLD_D);
        const dist = E.length() || 1;
        E.multiplyScalar(1 / dist);
        const sp = Math.max(pr.vel.length(), 1);
        D.copy(pr.vel).multiplyScalar(1 / sp);
        D.lerp(E, Math.min(1, (pr.turn || 2.7) * dt)).normalize();
        pr.speed = Math.min(pr.cap || 320, sp + (pr.accel || 150) * dt);
        pr.vel.copy(D).multiplyScalar(pr.speed);
        const irHit = pr.seek !== "radar" && pr.target.flare;
        const radarHit = pr.seek === "radar" && pr.target.chaff;
        if ((irHit || radarHit) && dist3Wrap(pr.pos, pr.target.pos) < 16) {
          this.burst(pr.pos, 0.45);
          pr.on = false;
          pr.mesh.visible = false;
          continue;
        }
      }
      if (pr.kind === "flak") pr.vel.y -= 7 * dt;
      pr.pos.addScaledVector(pr.vel, dt);
      wrapVec3XZ(pr.pos);
      pr.life -= dt;
      if (pr.life <= 0 || pr.pos.y < surfaceY(pr.pos.x, pr.pos.z)) {
        if (pr.pos.y < surfaceY(pr.pos.x, pr.pos.z)) this.burst(pr.pos, 0.28);
        pr.on = false;
        pr.mesh.visible = false;
        continue;
      }
      let hit = false;
      if (pr.team === "player") {
        const aiLocal = !(this.online && !this.amHost);
        if (aiLocal) {
          for (const ent of this.enemies) {
            if (ent.alive && dist3Wrap(pr.pos, ent.pos) < pr.radius) {
              this.damage(ent, pr.dmg, "GUN");
              hit = true;
              break;
            }
          }
        } else {
          for (const ent of this.enemies) {
            if (ent.alive && dist3Wrap(pr.pos, ent.pos) < pr.radius + 4) {
              if (this.room) this.room.send("aihit", { i: ent.id, s: this.selfId, dmg: pr.dmg });
              hit = true;
              break;
            }
          }
        }
        if (!hit && this.online) {
          for (const ent of this.remotes.values()) {
            if (ent.alive && !ent.invuln && dist3Wrap(pr.pos, ent.pos) < pr.radius + 6) {
              this.declareHit(ent.id, pr);
              hit = true;
              break;
            }
          }
        }
        if (!hit && !this.online) {
          const radius = pr.kind === "missile" ? Math.max(pr.radius, 9) : 8;
          for (const ent of this.pylons) {
            if (ent.alive && dist3Wrap(pr.pos, ent.pos) < radius) {
              this.damage(ent, pr.dmg, "GUN");
              hit = true;
              break;
            }
          }
        }
        if (hit) this.hitMark = 0.09;
      } else if (this.online && this.amHost && pr.team === "enemy" && !pr.harmless) {
        for (const ent of this.remotes.values()) {
          if (ent.alive && !ent.invuln && dist3Wrap(pr.pos, ent.pos) < pr.radius + 6) {
            this.declareHit(ent.id, pr);
            hit = true;
            break;
          }
        }
        if (!hit && this.player.alive && this.player.invuln <= 0 && dist3Wrap(pr.pos, this.player.pos) < pr.radius) {
          const cause = pr.kind === "flak" ? "FLAK" : pr.kind === "missile" ? "MISSILE" : "GUN";
          this.damage(this.player, pr.dmg, cause);
          hit = true;
        }
      } else if (!pr.harmless && this.player.alive && this.player.invuln <= 0 && dist3Wrap(pr.pos, this.player.pos) < pr.radius) {
        const cause = pr.kind === "flak" ? "FLAK" : pr.kind === "missile" ? "MISSILE" : "GUN";
        this.damage(this.player, pr.dmg, cause);
        hit = true;
      }
      if (hit) {
        this.burst(pr.pos, pr.kind === "missile" ? 1.15 : 0.32);
        if (pr.kind === "missile" || pr.kind === "flak") this.audio.explosion();
        pr.on = false;
        pr.mesh.visible = false;
        continue;
      }
      nearestOnTorus(B, pr.pos, this.player.pos);
      pr.mesh.position.copy(B);
      if (pr.vel.lengthSq() > 4) {
        E.copy(pr.pos).add(pr.vel);
        pr.mesh.lookAt(E);
      }
    }
  }

  damage(ent, amount, cause, killer) {
    if (!ent || !ent.alive) return;
    if (ent === this.player) {
      if (this.god || this.player.invuln > 0) return;
      this.player.health -= amount;
      this.hurt = 1;
      this.shake = 1;
      this.audio.hit();
      if (this.player.health <= 0) this.killPlayer(cause);
      return;
    }
    ent.hp -= amount;
    if (ent.hp > 0) return;
    ent.alive = false;
    ent.mesh.visible = false;
    ent.respawn = ent.kind === "jet" ? 2.4 : 24;
    this.burst(ent.pos, ent.kind === "jet" ? 1.7 : 1.25);
    this.audio.explosion();
    const pts = ent.kind === "jet" ? 100 : 50;
    if (this.online && ent.kind === "jet") this.noteAiDown(killer || this.selfId, ent.name);
    else {
      this.score += pts;
      this.commitBest();
      this.say("KILL  " + ent.name + "  +" + pts);
    }
    if (this.lock === ent) {
      this.lock = null;
      this.lockT = 0;
      this.hadLock = false;
    }
  }

  hitStructure() {
    const p = this.player;
    const dx = deltaWrap(TOWER.x, p.pos.x, WORLD_W);
    const dz = deltaWrap(TOWER.z, p.pos.z, WORLD_D);
    const base = terrainHeight(TOWER.x, TOWER.z);
    if (dx * dx + dz * dz < TOWER.r * TOWER.r && p.pos.y < base + TOWER.h + 1 && p.pos.y > base - 1) return true;
    const b = this.bridge;
    if (
      Math.abs(deltaWrap(b.x, p.pos.x, WORLD_W)) < b.halfWide + 1.5 &&
      Math.abs(deltaWrap(b.z, p.pos.z, WORLD_D)) < b.halfAcross &&
      Math.abs(p.pos.y - b.deck) < 2.2
    ) return true;
    return false;
  }

  updateTitle(dt) {
    this.placeRunway();
    const bob = Math.sin(this.time * 0.15);
    this.camera.up.set(0, 1, 0);
    this.camera.position.set(-16 + bob * 0.35, AIR_H + 6, SPAWN.z - 18);
    this.camera.lookAt(6, AIR_H + 1.3, SPAWN.z + 2);
    this.setFov(38);
    this.followWorld();
    this.audio.engine(0, false, false);
    this.dragCool = Math.max(0, this.dragCool - dt);
  }

  updateCreator(dt) {
    if (!this.dragging && this.dragCool <= 0) this.pilotYaw += dt * 0.35;
    this.dragCool = Math.max(0, this.dragCool - dt);
    this.figure.rotation.y = this.pilotYaw;
    this.figure.rotation.x = this.pilotPitch;
    this.camera.up.set(0, 1, 0);
    this.camera.position.set(1.15, 1.42, 3.15);
    this.camera.lookAt(0, 1.2, 0);
    this.setFov(32);
    this.audio.engine(0, false, false);
  }

  updateCamera(dt = 0.016) {
    const p = this.player;
    if (this.viewLock) {
      const v = this.viewLock;
      this.camera.position.set(v.x, v.y, v.z);
      this.camera.up.set(0, 1, 0);
      this.camera.lookAt(v.lx, v.ly, v.lz);
      this.setFov(v.fov || 48);
      return;
    }
    if (!p.alive) {
      A.set(0, 0.4, 1).applyQuaternion(p.quat);
      this.camera.position.copy(p.pos).addScaledVector(A, 16);
      this.camera.position.y += 4.2;
      this.camera.up.set(0, 1, 0);
      this.camera.lookAt(p.pos);
      this.setFov(50);
      return;
    }
    A.copy(EYE).applyQuaternion(p.quat);
    this.gSmooth.lerp(p.vel, 1 - Math.exp(-7 * (dt || 0.016)));
    D.copy(p.vel).sub(this.gSmooth);
    this.camera.position.copy(p.pos).add(A).addScaledVector(D, -0.014);
    this.camera.quaternion.copy(p.quat);
    this.camera.up.set(0, 1, 0).applyQuaternion(p.quat);
    this.shake = Math.max(0, this.shake - dt * 5.2);
    this.kick = Math.max(0, this.kick - dt * 8);
    if (this.shake > 0.01 || this.kick > 0.01) {
      this.camera.position.x += Math.sin(this.time * 79) * (this.shake * 0.22 + this.kick * 0.012);
      this.camera.position.y += Math.cos(this.time * 97) * (this.shake * 0.16 + this.kick * 0.01);
    }
    const rush = p.airborne ? clamp((p.speed - 90) / 140, 0, 1) : 0;
    const low = p.airborne ? clamp(1 - Math.max(0, p.pos.y - surfaceY(p.pos.x, p.pos.z)) / 90, 0, 1) : 0;
    this.setFov(76 + rush * 10 + low * rush * 6 + (this.boosting ? 4 : 0));
  }

  followWorld() {
    if (this.mode === "creator") return;
    updateWorld(this.world, this.time, this.camera.position.x, this.camera.position.z);
    this.world.sky.position.copy(this.camera.position);
  }

  syncJet() {
    this.jetRoot.position.copy(this.player.pos);
    this.jetRoot.quaternion.copy(this.player.quat);
  }

  pushHud() {
    const p = this.player;
    const dead = this.mode === "play" && !p.alive && !this.online;
    if (this.mode !== "play") {
      this.ui.hud({ show: false, dead: false });
      this.ui.board(false, []);
      this.ui.callers([]);
      return;
    }
    bodyAxes(p.quat, A, B, C);
    let deg = Math.atan2(A.x, -A.z) * 180 / Math.PI;
    deg = (deg % 360 + 360) % 360;
    const cards = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
    const card = cards[Math.round(deg / 45) % 8];
    const agl = Math.max(0, p.pos.y - surfaceY(p.pos.x, p.pos.z));
    const pitch = Math.asin(clamp(A.y, -1, 1));
    let hint = "";
    if (p.alive) {
      if (document.pointerLockElement !== this.canvas) hint = "CLICK FOR MOUSE";
      if (!p.airborne && p.speed < 30) hint = "W   THROTTLE";
      else if (!p.airborne && p.speed > 72) hint = "PULL UP";
      if (p.airborne && p.speed < 64) hint = "STALL";
      if (p.airborne && agl < 34 && p.vel.y < -6) hint = "TERRAIN";
      if (p.airborne && pitch > 0.45 && agl > 70) hint = "NOSE DOWN";
      if (!p.gearDown && p.airborne && agl < 90 && p.vel.y < -4) hint = "GEAR";
      if (p.fuel <= 0 && !this.god) hint = "FLAMEOUT";
      if (!p.airborne && onRunway(p.pos.x, p.pos.z) && p.speed > 16) hint = "BRAKE";
      if (this.servicing) hint = "";
    }
    this.scanWarning();
    if (this.warning && p.alive) {
      this.warnBeep -= this.frameDt || 0.016;
      if (this.warnBeep <= 0) {
        this.audio.warning();
        this.warnBeep = 0.28;
      }
    } else this.warnBeep = 0;
    const seeking = !!(p.alive && this.lock && this.lock.alive);
    const locked = seeking && this.lockT >= LOCK_TIME;
    const aim = p.alive && this.gunTarget && this.gunTarget.alive ? this.gunTarget : null;
    let track = { show: false };
    let lead = { show: false };
    let edge = { show: false };
    if (aim) {
      const dist = dist3Wrap(aim.pos, p.pos);
      const view = this.project(aim.pos);
      const size = clamp(11000 / Math.max(30, dist), 48, 180);
      if (view.on) track = { show: true, x: view.x, y: view.y, size, label: aim.name + "  " + Math.round(dist) };
      nearestOnTorus(C, aim.pos, p.pos);
      let t = Math.max(0.02, dist / 880);
      const vel = aim.vel || E.set(0, 0, 0);
      for (let i = 0; i < 2; i++) {
        D.copy(C).addScaledVector(vel, t).addScaledVector(p.vel, -t);
        t = Math.max(0.02, D.distanceTo(p.pos) / 880);
      }
      const pip = this.project(D);
      if (pip.on) lead = { show: true, x: pip.x, y: pip.y, ang: 0 };
    }
    let nearest = null;
    let nearestD = 1e9;
    const threats = this.online ? [...this.enemies, ...this.remotes.values()] : this.enemies;
    for (const ent of threats) {
      if (!ent.alive) continue;
      const d = dist3Wrap(ent.pos, p.pos);
      if (d < nearestD) {
        nearestD = d;
        nearest = ent;
      }
    }
    if (nearest) {
      const view = this.project(nearest.pos);
      if (!view.on) {
        edge = { show: true, x: view.x, y: view.y, ang: Math.atan2(view.y - this.h * 0.5, view.x - this.w * 0.5) + Math.PI / 2 };
      }
    }
    let rwrEdge = { show: false };
    if (this.rwr > 0 && this.threat) {
      const view = this.project(this.threat);
      if (!view.on) {
        rwrEdge = { show: true, x: view.x, y: view.y, ang: Math.atan2(view.y - this.h * 0.5, view.x - this.w * 0.5) + Math.PI / 2 };
      }
    }
    const blips = [];
    for (const e of this.remotes.values()) {
      if (e.alive) {
        blips.push({
          x: deltaWrap(p.pos.x, e.pos.x, WORLD_W),
          z: deltaWrap(p.pos.z, e.pos.z, WORLD_D),
          k: "bandit",
        });
      }
    }
    for (const e of this.enemies) {
      if (e.alive) {
        blips.push({
          x: deltaWrap(p.pos.x, e.pos.x, WORLD_W),
          z: deltaWrap(p.pos.z, e.pos.z, WORLD_D),
          k: "bandit",
        });
      }
    }
    for (const t of this.pylons) {
      if (t.alive) {
        blips.push({
          x: deltaWrap(p.pos.x, t.pos.x, WORLD_W),
          z: deltaWrap(p.pos.z, t.pos.z, WORLD_D),
          k: "ground",
        });
      }
    }
    blips.push({
      x: deltaWrap(p.pos.x, SPAWN.x, WORLD_W),
      z: deltaWrap(p.pos.z, SPAWN.z, WORLD_D),
      k: "home",
    });
    let stripEdge = { show: false };
    const pad = nearestStrip(p.pos.x, p.pos.z);
    if (pad.dist > 280) {
      const mark = { x: pad.strip.x, y: AIR_H + 4, z: pad.strip.z };
      const view = this.project(mark);
      if (!view.on) {
        stripEdge = {
          show: true,
          x: view.x,
          y: view.y,
          ang: Math.atan2(view.y - this.h * 0.5, view.x - this.w * 0.5) + Math.PI / 2,
        };
      }
    }
    for (const strip of STRIPS) {
      const dx = deltaWrap(p.pos.x, strip.x, WORLD_W);
      const dz = deltaWrap(p.pos.z, strip.z, WORLD_D);
      if (Math.hypot(dx, dz) > 2200) continue;
      blips.push({ x: dx, z: dz, k: "strip" });
    }
    const toastOn = this.toast && this.toastAge < 2;
    this.ui.hud({
      show: p.alive || (this.online && this.mode === "play"),
      dead,
      callsign: this.pilot.callsign,
      reason: this.deathReason,
      wave: this.wave,
      score: this.score,
      best: this.best,
      speed: Math.round(p.speed),
      alt: Math.round(p.pos.y),
      agl: Math.round(agl),
      vsi: Math.round(p.vel.y),
      throttle: p.throttle,
      boost: p.boostTank,
      heading: Math.atan2(A.x, -A.z),
      headingDeg: deg,
      headingText: String(Math.round(deg)).padStart(3, "0"),
      card,
      health: clamp(p.health, 0, 100),
      mag: p.mag,
      reserve: p.reserve,
      reload: p.reload,
      missiles: p.missiles,
      flares: p.flares,
      chaff: p.chaff,
      seeker: this.seeker,
      god: this.god,
      rwr: this.rwr,
      warn: this.rwr === 2,
      hitMark: this.hitMark,
      tracking: seeking,
      locked,
      lockPct: clamp(this.lockT / LOCK_TIME, 0, 1),
      track,
      lead,
      edge,
      rwrEdge,
      stripEdge,
      hint,
      toast: toastOn ? this.toast : "",
      toastAlpha: toastOn ? 1 - this.toastAge / 2 : 0,
      hurt: Math.max(this.hurt, p.health < 30 && p.alive ? 0.45 : 0),
      blips,
      fuel: this.god ? 1 : p.fuel,
      gearDown: p.gearDown,
      service: this.servicing ? Math.min(1, this.serviceT / 4.2) : 0,
      nav: this.navText(p),
    });
    this.paintBoard();
    this.paintCallers();
  }

  project(pos) {
    nearestOnTorus(B, pos, this.player.pos);
    D.copy(B).project(this.camera);
    const behind = D.z > 1;
    let x = D.x;
    let y = D.y;
    if (behind) {
      x = -x;
      y = -y;
    }
    const on = !behind && Math.abs(x) <= 1 && Math.abs(y) <= 1;
    if (!on) {
      const m = Math.max(Math.abs(x), Math.abs(y), 0.001);
      x = (x / m) * 0.88;
      y = (y / m) * 0.88;
    }
    return {
      on,
      x: (x * 0.5 + 0.5) * this.w,
      y: (-y * 0.5 + 0.5) * this.h,
    };
  }

  spawnActors() {
    const geos = buildLancetGeos();
    this.lancetGeos = geos;
    for (let i = 0; i < 6; i++) {
      const mesh = new THREE.Group();
      mesh.add(mark(geos.lit, this.mats.lit, "lit", SHADOW.lit));
      mesh.add(mark(geos.unlit, this.mats.unlit, "unlit", SHADOW.unlit));
      mesh.add(mark(geos.canopy, this.mats.canopy, "canopy", SHADOW.canopy));
      mesh.visible = false;
      mesh.scale.setScalar(1.35);
      this.scene.add(mesh);
      this.enemies.push({
        kind: "jet",
        name: BANDIT_NAMES[i],
        id: i,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        quat: new THREE.Quaternion(),
        alive: false,
        hp: 70,
        maxHp: 70,
        radius: 8,
        mesh,
        cool: 0,
        respawn: 0,
        ram: 0,
        speed: 140,
        side: i % 2 === 0 ? 1 : -1,
        skill: skillFor(i, 1),
        state: "pursue",
        stateT: 0,
        threat: 0,
        burst: 0,
        burstGap: 0,
        mslT: 0,
        mslCool: 2,
        missiles: 2,
      });
    }
    PYLONS.forEach((site, i) => {
      const y = terrainHeight(site.x, site.z);
      const built = buildPylon(this.mats);
      built.group.position.set(site.x, y, site.z);
      this.scene.add(built.group);
      this.pylons.push({
        kind: "pylon",
        name: "PYLON",
        id: i,
        pos: new THREE.Vector3(site.x, y, site.z),
        vel: new THREE.Vector3(),
        alive: true,
        hp: 36,
        maxHp: 36,
        radius: 8,
        mesh: built.group,
        dish: built.dish,
        cool: 0.8 + i * 0.35,
        respawn: 0,
      });
    });
  }

  spawnWave() {
    const n = waveCount(this.wave);
    this.enemies.forEach((e, i) => {
      e.skill = skillFor(i, this.wave);
      e.name = BANDIT_NAMES[i];
      e.maxHp = 70 + Math.min(30, (this.wave - 1) * 8);
      if (i < n) {
        placeBandit(e, this.player, i, n, this.tuneNow());
        e.mesh.visible = this.mode === "play";
      } else {
        e.alive = false;
        e.missiles = 0;
        e.mesh.visible = false;
      }
    });
    this.presentActors();
    for (const t of this.pylons) {
      if (!t.alive) continue;
      t.mesh.visible = this.mode !== "creator";
    }
  }

  presentActors() {
    for (const e of this.enemies) {
      if (!e.alive) {
        e.mesh.visible = false;
        continue;
      }
      nearestOnTorus(B, e.pos, this.player.pos);
      e.mesh.position.copy(B);
      e.mesh.quaternion.copy(e.quat);
      e.mesh.visible = this.mode === "play";
    }
  }

  scanWarning() {
    const p = this.player;
    let level = 0;
    let threat = null;
    for (const pr of this.shots || []) {
      if (pr.on && pr.kind === "missile" && pr.target === p && pr.team !== "player") {
        level = 2;
        threat = pr.pos;
        break;
      }
    }
    if (level < 2) {
      for (const e of this.enemies) {
        if (!e.alive || (e.mslT || 0) < 0.12) continue;
        const need = e.mslNeed || 1;
        const stage = e.mslT > need * 0.92 ? 2 : 1;
        if (stage > level) {
          level = stage;
          threat = e.pos;
        }
      }
    }
    if (this.paintAge < 0.4 && this.paintStage) {
      const stage = this.paintStage === "lock" ? 2 : 1;
      if (stage > level) level = stage;
      const who = this.remotes.get(this.paintedBy);
      if (who && who.alive) threat = who.pos;
    }
    this.rwr = p.alive ? level : 0;
    this.warning = this.rwr === 2;
    this.threat = threat;
    this.audio.rwr(this.rwr);
  }

  dropFlares() {
    const p = this.player;
    p.flareT = 1.8;
    bodyAxes(p.quat, A, B, C);
    let decoy = null;
    let spoofed = 0;
    for (let i = 0; i < 4; i++) {
      const slot = this.flarePool.find((item) => !item.on);
      if (!slot) break;
      slot.on = true;
      slot.alive = true;
      slot.flare = true;
      slot.chaff = false;
      slot.life = 1.8;
      slot.pos.copy(p.pos).addScaledVector(A, -4.5);
      slot.pos.x += (Math.random() - 0.5) * 1.5;
      slot.pos.y += (Math.random() - 0.5) * 0.6;
      slot.pos.z += (Math.random() - 0.5) * 1.5;
      slot.vel.copy(p.vel).multiplyScalar(0.3).addScaledVector(A, -28 - i * 6);
      slot.vel.y -= 8 + i * 5;
      slot.vel.addScaledVector(C, (i - 1.5) * 10);
      slot.mesh.scale.setScalar(2.4);
      if (!decoy) decoy = slot;
    }
    if (!decoy) return 0;
    for (const pr of this.shots) {
      if (pr.on && pr.kind === "missile" && pr.target === p && pr.seek !== "radar") {
        pr.target = decoy;
        pr.spoofed = true;
        spoofed += 1;
      }
    }
    return spoofed;
  }

  dropChaff() {
    const p = this.player;
    bodyAxes(p.quat, A, B, C);
    let decoy = null;
    let spoofed = 0;
    for (let i = 0; i < 6; i++) {
      const slot = this.flarePool.find((item) => !item.on);
      if (!slot) break;
      slot.on = true;
      slot.alive = true;
      slot.flare = false;
      slot.chaff = true;
      slot.life = 2.4;
      slot.pos.copy(p.pos).addScaledVector(A, -3);
      slot.pos.x += (Math.random() - 0.5) * 4;
      slot.pos.y += (Math.random() - 0.5) * 2;
      slot.pos.z += (Math.random() - 0.5) * 4;
      slot.vel.copy(p.vel).multiplyScalar(0.15);
      slot.vel.y -= 2 + i;
      slot.vel.x += (Math.random() - 0.5) * 14;
      slot.vel.z += (Math.random() - 0.5) * 14;
      slot.mesh.scale.setScalar(0.7);
      if (!decoy) decoy = slot;
    }
    if (!decoy) return 0;
    for (const pr of this.shots) {
      if (pr.on && pr.kind === "missile" && pr.target === p && pr.seek === "radar") {
        pr.target = decoy;
        pr.spoofed = true;
        spoofed += 1;
      }
    }
    return spoofed;
  }

  updateFlares(dt) {
    for (const f of this.flarePool || []) {
      if (!f.on) continue;
      f.life -= dt;
      f.vel.y -= (f.chaff ? 3 : 14) * dt;
      f.pos.addScaledVector(f.vel, dt);
      wrapVec3XZ(f.pos);
      if (f.life <= 0 || f.pos.y < surfaceY(f.pos.x, f.pos.z)) {
        f.on = false;
        f.alive = false;
        f.mesh.visible = false;
        continue;
      }
      nearestOnTorus(B, f.pos, this.player.pos);
      f.mesh.position.copy(B);
      f.mesh.visible = this.mode === "play";
    }
  }

  makePools() {
    const missile = new Painter();
    missile.add(BOX, compose(0, 0, 0, 0.14, 0.14, 1.15), PALETTE.signal);
    missile.add(BOX, compose(0, 0, 0.42, 0.46, 0.04, 0.18), PALETTE.brass);
    missile.add(BOX, compose(0, 0, 0.42, 0.04, 0.46, 0.18), PALETTE.brass);
    this.pools = {
      gun: this.pool(paintedGeo(0.07, 0.07, 0.85, PALETTE.signal), 36, "gun"),
      egun: this.pool(paintedGeo(0.07, 0.07, 0.75, PALETTE.brass), 28, "egun"),
      missile: this.pool(missile.geometry(), 18, "missile"),
      flak: this.pool(paintedGeo(0.08, 0.08, 1.5, PALETTE.brass), 10, "flak"),
    };
    this.shots = [...this.pools.gun, ...this.pools.egun, ...this.pools.missile, ...this.pools.flak];
    this.makeFlares();
  }

  makeFlares() {
    const geo = paintedGeo(0.16, 0.16, 0.42, PALETTE.signal);
    this.flarePool = [];
    for (let i = 0; i < 16; i++) {
      const mesh = mark(geo, this.mats.unlit, "unlit", SHADOW.none);
      mesh.visible = false;
      mesh.frustumCulled = false;
      this.scene.add(mesh);
      this.flarePool.push({
        mesh,
        on: false,
        alive: false,
        flare: true,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        life: 0,
      });
    }
  }

  pool(geo, count, kind) {
    const list = [];
    for (let i = 0; i < count; i++) {
      const mesh = mark(geo, this.mats.unlit, "unlit", SHADOW.none);
      mesh.visible = false;
      mesh.frustumCulled = false;
      this.scene.add(mesh);
      list.push({
        mesh,
        on: false,
        kind,
        team: "player",
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        life: 0,
        dmg: 0,
        radius: 2,
        speed: 0,
        target: null,
      });
    }
    return list;
  }

  launch(name, team, pos, dir, speed, extra) {
    const pr = this.pools[name].find((item) => !item.on);
    if (!pr) return null;
    pr.on = true;
    pr.team = team;
    pr.pos.copy(pos);
    pr.vel.copy(dir);
    if (pr.vel.lengthSq() < 1e-8) pr.vel.set(0, 0, -1);
    pr.vel.normalize().multiplyScalar(speed);
    if (extra.inherit) pr.vel.add(extra.inherit);
    pr.life = extra.life;
    pr.dmg = extra.dmg;
    pr.radius = extra.radius;
    pr.speed = speed;
    pr.target = extra.target || null;
    pr.turn = extra.turn || 0;
    pr.accel = extra.accel || 0;
    pr.cap = extra.cap || 0;
    pr.seek = extra.seek || (name === "missile" ? "ir" : null);
    pr.spoofed = false;
    pr.harmless = false;
    pr.mesh.visible = this.mode === "play";
    pr.mesh.position.copy(pos);
    return pr;
  }

  makeBursts() {
    const p = new Painter();
    const cols = [PALETTE.signal, PALETTE.brass, PALETTE.ink, PALETTE.signal, PALETTE.sand];
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      p.add(BOX, compose(Math.cos(a) * 0.55, (i - 2) * 0.16, Math.sin(a) * 0.55, 0.34, 0.34, 0.34, a, i * 0.2, 0.4), cols[i]);
    }
    const geo = p.geometry();
    this.bursts = [];
    for (let i = 0; i < 8; i++) {
      const mesh = mark(geo, this.mats.unlit, "unlit", SHADOW.none);
      mesh.visible = false;
      mesh.frustumCulled = false;
      this.scene.add(mesh);
      this.bursts.push({ mesh, on: false, age: 0, life: 0.4, base: 1 });
    }
  }

  burst(pos, scale) {
    let slot = this.bursts.find((item) => !item.on);
    if (!slot) slot = this.bursts.reduce((a, c) => (c.age > a.age ? c : a));
    slot.on = true;
    slot.age = 0;
    slot.life = 0.42;
    slot.base = scale;
    slot.mesh.visible = true;
    slot.mesh.position.copy(pos);
    slot.mesh.scale.setScalar(scale);
    slot.mesh.rotation.y = Math.random() * Math.PI;
  }

  updateBursts(dt) {
    for (const b of this.bursts) {
      if (!b.on) continue;
      b.age += dt;
      const u = b.age / b.life;
      b.mesh.scale.setScalar(b.base * (1 + u * 2.4));
      if (b.age >= b.life) {
        b.on = false;
        b.mesh.visible = false;
      }
    }
  }

  hideTransient() {
    for (const pr of this.shots || []) {
      pr.on = false;
      pr.mesh.visible = false;
    }
    for (const b of this.bursts || []) {
      b.on = false;
      b.mesh.visible = false;
    }
    for (const f of this.flarePool || []) {
      f.on = false;
      f.alive = false;
      f.mesh.visible = false;
    }
  }

  applyLivery(pilot) {
    this.clearGroup(this.exterior);
    this.clearGroup(this.fpvRoot, this.muzzle);
    this.exterior.add(kiteMeshes(pilot, "exterior", this.mats));
    this.fpvRoot.add(kiteMeshes(pilot, "cockpit", this.mats));
    if (this.muzzle.parent !== this.fpvRoot) this.fpvRoot.add(this.muzzle);
    if (this.rig) {
      this.camera.remove(this.rig);
      disposeObj(this.rig);
    }
    this.rig = buildRig(pilot, this.mats);
    this.camera.add(this.rig);
  }

  refreshPilot() {
    if (this.figureMesh) {
      this.figure.remove(this.figureMesh);
      disposeObj(this.figureMesh);
    }
    this.figureMesh = buildPilot(this.pilot, this.mats);
    this.figure.add(this.figureMesh);
  }

  clearGroup(group, keep = null) {
    for (const child of [...group.children]) {
      if (child === keep) continue;
      group.remove(child);
      disposeObj(child);
    }
  }

  applyVisibility() {
    const play = this.mode === "play";
    const creator = this.mode === "creator";
    const dead = play && !this.player.alive;
    const blink = this.player.invuln > 0 && ((this.time * 14) | 0) % 2 === 0;
    this.world.root.visible = !creator;
    this.world.sky.visible = !creator;
    this.pilotRoot.visible = creator;
    this.jetRoot.visible = !creator;
    this.exterior.visible = !play || dead;
    this.fpvRoot.visible = play && this.player.alive && !blink;
    if (this.rig) this.rig.visible = play && this.player.alive;
    for (const e of this.enemies) e.mesh.visible = play && e.alive;
    for (const t of this.pylons) t.mesh.visible = !creator && t.alive;
    if (this.viewLock && this.viewLock.external && !creator) {
      this.exterior.visible = true;
      this.fpvRoot.visible = false;
      if (this.rig) this.rig.visible = false;
    }
  }

  frameCombat() {
    this.freezeAi = true;
    const p = this.player;
    p.pos.set(12, 210, -700);
    p.quat.identity();
    p.speed = 120;
    p.throttle = 0.72;
    p.airborne = true;
    p.clearOfGround = true;
    p.alive = true;
    p.health = 82;
    bodyAxes(p.quat, A, B, C);
    p.vel.copy(A).multiplyScalar(p.speed);
    const e = this.enemies[0];
    e.alive = true;
    e.hp = 400;
    e.pos.set(6, 214, -758);
    e.quat.identity();
    e.speed = 108;
    e.vel.set(0, 0, -108);
    e.mesh.visible = true;
    e.mesh.position.copy(e.pos);
    e.mesh.quaternion.copy(e.quat);
    this.lock = e;
    this.lockT = 1;
    this.hadLock = true;
    this.gunTarget = e;
    this.holdPose = true;
    this.score = Math.max(this.score, 150);
    this.commitBest();
    this.syncJet();
  }

  selfCard() {
    const p = this.pilot;
    return {
      id: this.selfId,
      callsign: p.callsign,
      pilot: {
        callsign: p.callsign,
        face: p.face,
        skin: p.skin,
        hair: p.hair,
        hairColor: p.hairColor,
        helmet: p.helmet,
        visor: p.visor,
        suit: p.suit,
        patch: p.patch,
        patchColor: p.patchColor,
      },
    };
  }

  async joinRoom(code) {
    const clean = cleanRoom(code);
    if (clean.length !== 4) {
      this.say("BAD CODE");
      this.ui.setRoom({ phase: "idle", error: "NEED 4" });
      return;
    }
    if (this.room) await this.leaveRoom(false);
    this.ui.setRoom({ phase: "wait", code: clean, pilots: [] });
    try {
      this.room = await openRoom(
        clean,
        this.selfCard(),
        (list) => this.onRoster(list),
        (event, payload) => this.onNet(event, payload),
      );
    } catch (err) {
      this.room = null;
      this.online = false;
      this.ui.setRoom({ phase: "idle", error: "NO LINK" });
      this.say("NO LINK");
      return;
    }
    this.online = true;
    this.dropCheats();
    const url = new URL(location.href);
    url.searchParams.set("room", clean);
    history.replaceState(null, "", url);
    this.ui.setRoom({ phase: "in", code: clean, pilots: this.roster });
    this.say("ROOM  " + clean);
    try {
      await navigator.clipboard.writeText(url.toString());
    } catch {
      /* the code is on the plate */
    }
  }

  async leaveRoom(speak = true) {
    const room = this.room;
    this.room = null;
    this.online = false;
    this.amHost = false;
    this.roster = [];
    for (const id of [...this.remotes.keys()]) this.dropRemote(id);
    if (room) {
      try {
        await room.close();
      } catch {
        /* channel already closed */
      }
    }
    const url = new URL(location.href);
    url.searchParams.delete("room");
    history.replaceState(null, "", url);
    this.ui.setRoom({ phase: "idle", pilots: [] });
    this.paintBoard();
    if (speak) this.say("SOLO");
  }

  dropCheats() {
    if (!this.god && !this.auto) return;
    this.god = false;
    this.auto = false;
    this.autoFire = false;
    this.autoTarget = null;
    this.syncCheats();
  }

  onRoster(list) {
    this.roster = list;
    const ids = new Set(list.map((item) => item.id));
    for (const item of list) {
      if (item.id === this.selfId) continue;
      this.ensureRemote(item);
    }
    for (const id of [...this.remotes.keys()]) {
      if (!ids.has(id)) this.dropRemote(id);
    }
    this.amHost = list.length > 0 && list[0].id === this.selfId;
    if (this.ui) this.ui.setRoom({ phase: this.online ? "in" : "idle", code: this.room && this.room.code, pilots: list });
    this.paintBoard();
    if (this.online && this.amHost && this.mode === "play") this.keepRoomAi(1);
  }

  ensureRemote(info) {
    let remote = this.remotes.get(info.id);
    const pilot = sanitizePilot({ ...(info.pilot || {}), callsign: info.callsign });
    const key = JSON.stringify(pilot);
    if (!remote) {
      remote = {
        id: info.id,
        name: pilot.callsign,
        kind: "pilot",
        pos: new THREE.Vector3(),
        quat: new THREE.Quaternion(),
        vel: new THREE.Vector3(),
        alive: false,
        hp: 100,
        invuln: false,
        buf: [],
        mesh: null,
        pilotKey: "",
      };
      this.remotes.set(info.id, remote);
    }
    remote.name = pilot.callsign;
    if (remote.pilotKey !== key) {
      if (remote.mesh) {
        this.scene.remove(remote.mesh);
        disposeObj(remote.mesh);
      }
      remote.mesh = kiteMeshes(pilot, "exterior", this.mats);
      remote.gear = makeGear(this.mats);
      remote.mesh.add(remote.gear);
      remote.mesh.visible = false;
      this.scene.add(remote.mesh);
      remote.pilotKey = key;
    }
  }

  dropRemote(id) {
    const remote = this.remotes.get(id);
    if (!remote) return;
    if (remote.mesh) {
      this.scene.remove(remote.mesh);
      disposeObj(remote.mesh);
    }
    this.remotes.delete(id);
  }

  onNet(event, msg) {
    if (!this.online || !msg) return;
    if (event === "state") this.onState(msg);
    else if (event === "shot") this.spawnNetShot(msg);
    else if (event === "hit") this.onHit(msg);
    else if (event === "down") this.onDown(msg);
    else if (event === "flare") this.onFlare(msg);
    else if (event === "chaff") this.onChaff(msg);
    else if (event === "lock") this.onLock(msg);
    else if (event === "bots") this.onBots(msg);
    else if (event === "aihit") this.onAiHit(msg);
  }

  onState(msg) {
    if (msg.bots) this.onBots(msg);
    const remote = this.remotes.get(msg.id);
    if (!remote || !msg.p || !msg.q || !msg.v) return;
    const sample = {
      t: performance.now() / 1000,
      p: new THREE.Vector3(msg.p[0], msg.p[1], msg.p[2]),
      q: new THREE.Quaternion(msg.q[0], msg.q[1], msg.q[2], msg.q[3]).normalize(),
      v: new THREE.Vector3(msg.v[0], msg.v[1], msg.v[2]),
    };
    const prev = remote.buf[remote.buf.length - 1];
    if (prev && dist3Wrap(prev.p, sample.p) > 180) remote.buf.length = 0;
    remote.buf.push(sample);
    if (remote.buf.length > 8) remote.buf.shift();
    remote.alive = !!msg.a;
    remote.hp = msg.h | 0;
    remote.invuln = !!msg.u;
    if (msg.g != null) remote.gearDown = !!msg.g;
    remote.service = !!msg.sv;
  }

  stepRemotes() {
    const now = performance.now() / 1000 - 0.1;
    for (const remote of this.remotes.values()) {
      const buf = remote.buf;
      if (!buf.length) continue;
      while (buf.length > 2 && buf[1].t <= now) buf.shift();
      const a = buf[0];
      const b = buf[1];
      if (!b || now <= a.t) {
        remote.pos.copy(a.p);
        remote.quat.copy(a.q);
        remote.vel.copy(a.v);
      } else {
        const u = clamp((now - a.t) / Math.max(0.016, b.t - a.t), 0, 1);
        C.set(
          a.p.x + deltaWrap(a.p.x, b.p.x, WORLD_W),
          b.p.y,
          a.p.z + deltaWrap(a.p.z, b.p.z, WORLD_D),
        );
        remote.pos.lerpVectors(a.p, C, u);
        wrapVec3XZ(remote.pos);
        remote.quat.copy(a.q).slerp(b.q, u);
        remote.vel.lerpVectors(a.v, b.v, u);
      }
    }
    this.presentRemotes();
  }

  presentRemotes() {
    const play = this.mode === "play";
    for (const remote of this.remotes.values()) {
      if (!remote.mesh) continue;
      if (!remote.alive || !play) {
        remote.mesh.visible = false;
        continue;
      }
      nearestOnTorus(B, remote.pos, this.player.pos);
      remote.mesh.position.copy(B);
      remote.mesh.quaternion.copy(remote.quat);
      remote.mesh.visible = true;
      if (remote.gear) remote.gear.visible = remote.gearDown !== false;
    }
  }

  pumpNet(dt) {
    if (!this.room || !this.online || this.mode !== "play") return;
    this.netSendT += dt;
    if (this.netSendT < 0.08) return;
    this.netSendT = 0;
    const p = this.player;
    const q = p.quat.toArray();
    const payload = {
      id: this.selfId,
      p: [round1(p.pos.x), round1(p.pos.y), round1(p.pos.z)],
      q: [round3(q[0]), round3(q[1]), round3(q[2]), round3(q[3])],
      v: [round1(p.vel.x), round1(p.vel.y), round1(p.vel.z)],
        h: Math.round(p.health),
        a: p.alive ? 1 : 0,
        u: p.invuln > 0 ? 1 : 0,
        g: p.gearDown ? 1 : 0,
        sv: this.servicing ? 1 : 0,
      };
    if (this.amHost) {
      payload.bots = this.enemies.map((e) => {
        const eq = e.quat.toArray();
        return {
          i: e.id,
          p: [round1(e.pos.x), round1(e.pos.y), round1(e.pos.z)],
          q: [round3(eq[0]), round3(eq[1]), round3(eq[2]), round3(eq[3])],
          v: [round1(e.vel.x), round1(e.vel.y), round1(e.vel.z)],
          a: e.alive ? 1 : 0,
          h: Math.round(e.hp),
        };
      });
    }
    this.room.send("state", payload);
  }

  announceShot(pr, targetId) {
    if (!this.online || !this.room || !pr) return;
    this.room.send("shot", {
      id: this.selfId + ":" + (++this.shotSeq),
      from: this.selfId,
      k: pr.kind,
      p: [round1(pr.pos.x), round1(pr.pos.y), round1(pr.pos.z)],
      v: [round1(pr.vel.x), round1(pr.vel.y), round1(pr.vel.z)],
      dmg: pr.dmg,
      life: pr.life,
      rad: pr.radius,
      tg: targetId,
      seek: pr.seek || "ir",
    });
  }

  spawnNetShot(msg) {
    if (!msg || msg.from === this.selfId || !msg.p || !msg.v) return;
    const speed = Math.hypot(msg.v[0], msg.v[1], msg.v[2]) || 1;
    D.set(msg.p[0], msg.p[1], msg.p[2]);
    A.set(msg.v[0], msg.v[1], msg.v[2]);
    const pr = this.launch(msg.k === "missile" ? "missile" : "gun", "remote", D, A, speed, {
      dmg: 0,
      life: msg.life || 1,
      radius: msg.rad || 4,
    });
    if (!pr) return;
    pr.team = "remote";
    pr.harmless = true;
    pr.kind = msg.k === "missile" ? "missile" : "gun";
    pr.seek = msg.seek || "ir";
    pr.pos.set(msg.p[0], msg.p[1], msg.p[2]);
    pr.vel.set(msg.v[0], msg.v[1], msg.v[2]);
    if (pr.kind === "missile") {
      pr.turn = 2.4;
      pr.accel = 120;
      pr.cap = 320;
      if (msg.tg === this.selfId) pr.target = this.player;
      else if (this.remotes.has(msg.tg)) pr.target = this.remotes.get(msg.tg);
      else if (typeof msg.tg === "string" && msg.tg.startsWith("ai:")) {
        const bandit = this.enemies[Number(msg.tg.slice(3))];
        if (bandit) pr.target = bandit;
      }
    }
  }

  declareHit(victimId, pr) {
    if (!this.room) return;
    const remote = this.remotes.get(victimId);
    if (remote && remote.invuln) return;
    this.room.send("hit", {
      id: this.selfId + ":" + (++this.hitSeq),
      s: this.selfId,
      v: victimId,
      dmg: pr.dmg,
      c: pr.kind === "missile" ? "MISSILE" : "GUN",
    });
    this.hitMark = 0.09;
  }

  onHit(msg) {
    if (!msg || !msg.id || this.seenHits.has(msg.id)) return;
    this.seenHits.add(msg.id);
    if (this.seenHits.size > 80) this.seenHits.delete(this.seenHits.values().next().value);
    if (msg.v !== this.selfId) return;
    if (!this.player.alive || this.player.invuln > 0) return;
    this.lastHitBy = msg.s || "";
    this.damage(this.player, Math.min(60, msg.dmg || 6), msg.c || "GUN");
  }

  noteDown(reason) {
    const credited = reason === "GUN" || reason === "MISSILE" || reason === "FLAK";
    const msg = {
      s: credited ? (this.lastHitBy || "") : "",
      v: this.selfId,
      n: this.pilot.callsign,
      c: reason || "GUN",
    };
    this.applyDown(msg);
    if (this.room) this.room.send("down", msg);
    this.lastHitBy = "";
  }

  onDown(msg) {
    if (!msg || msg.v === this.selfId) return;
    this.applyDown(msg);
  }

  applyDown(msg) {
    if (msg.s) this.kills.set(msg.s, (this.kills.get(msg.s) || 0) + 1);
    if (msg.v) this.deaths.set(msg.v, (this.deaths.get(msg.v) || 0) + 1);
    if (msg.s === this.selfId) {
      this.score += 100;
      this.commitBest();
      this.say("KILL  " + (msg.n || "PILOT") + "  +100");
    }
    this.paintBoard();
  }

  noteAiDown(shooter, name) {
    const msg = { s: shooter || this.selfId, v: "", n: name || "BANDIT", ai: 1 };
    if (msg.s) this.kills.set(msg.s, (this.kills.get(msg.s) || 0) + 1);
    if (msg.s === this.selfId) {
      this.score += 100;
      this.commitBest();
      this.say("KILL  " + msg.n + "  +100");
    }
    if (this.room) this.room.send("down", msg);
    this.paintBoard();
  }

  banditCounter(e) {
    let ir = false;
    let radar = false;
    for (const pr of this.shots) {
      if (!pr.on || pr.kind !== "missile" || pr.target !== e) continue;
      if (pr.seek === "radar") radar = true;
      else ir = true;
    }
    if (ir && e.flareT <= 0 && e.flares > 0) {
      e.flares -= 1;
      e.flareT = 1.7;
      this.spawnDecoy(e, true);
    }
    if (radar && e.chaffT <= 0 && e.chaff > 0) {
      e.chaff -= 1;
      e.chaffT = 2;
      this.spawnDecoy(e, false);
    }
  }

  spawnDecoy(ent, flare) {
    const n = flare ? 3 : 5;
    for (let i = 0; i < n; i++) {
      const slot = this.flarePool.find((item) => !item.on);
      if (!slot) return;
      slot.on = true;
      slot.alive = true;
      slot.flare = flare;
      slot.chaff = !flare;
      slot.life = flare ? 1.6 : 2.2;
      slot.pos.copy(ent.pos);
      slot.pos.x += (Math.random() - 0.5) * 3;
      slot.pos.y += (Math.random() - 0.5) * 2;
      slot.pos.z += (Math.random() - 0.5) * 3;
      slot.vel.set((Math.random() - 0.5) * (flare ? 10 : 16), flare ? -6 : -2, (Math.random() - 0.5) * (flare ? 10 : 16));
      slot.mesh.scale.setScalar(flare ? 2.2 : 0.65);
    }
  }

  nearestDecoy(pos, flare) {
    let best = null;
    let bestD = 1e9;
    for (const slot of this.flarePool) {
      if (!slot.on) continue;
      if (flare ? !slot.flare : !slot.chaff) continue;
      const d = dist3Wrap(pos, slot.pos);
      if (d < bestD) {
        bestD = d;
        best = slot;
      }
    }
    return best;
  }

  broadcastLock(locked, painting) {
    if (!this.online || !this.room) return;
    const tgt = this.lock && this.lock.kind === "pilot" ? this.lock : null;
    this.lockSendT -= this.frameDt || 0.016;
    const stage = !tgt || (!locked && !painting) ? "off" : locked ? "lock" : "paint";
    if (stage === this.lastLockStage && this.lockSendT > 0) return;
    this.lastLockStage = stage;
    this.lockSendT = stage === "off" ? 0 : 0.2;
    this.room.send("lock", { from: this.selfId, to: tgt ? tgt.id : "", stage });
  }

  onLock(msg) {
    if (!msg || msg.to !== this.selfId) return;
    this.paintedBy = msg.from || "";
    this.paintStage = msg.stage === "off" ? "" : msg.stage;
    this.paintAge = 0;
  }

  onChaff(msg) {
    if (!msg || msg.id === this.selfId) return;
    const remote = this.remotes.get(msg.id);
    if (remote) remote.chaffT = 2;
    for (const pr of this.shots) {
      if (pr.on && pr.kind === "missile" && pr.seek === "radar" && pr.team === "player" && pr.target && pr.target.id === msg.id) {
        pr.target = null;
        pr.spoofed = true;
      }
    }
    if (!remote) return;
    this.spawnDecoy(remote, false);
  }

  onFlare(msg) {
    if (!msg || msg.id === this.selfId) return;
    const remote = this.remotes.get(msg.id);
    for (const pr of this.shots) {
      if (pr.on && pr.kind === "missile" && pr.seek !== "radar" && pr.team === "player" && pr.target && pr.target.id === msg.id) {
        pr.target = null;
        pr.spoofed = true;
      }
    }
    if (remote) remote.flareT = 1.8;
    if (!remote) return;
    const slot = this.flarePool.find((item) => !item.on);
    if (!slot) return;
    slot.on = true;
    slot.alive = true;
    slot.life = 1.4;
    slot.pos.copy(remote.pos);
    slot.vel.set((Math.random() - 0.5) * 8, 6, (Math.random() - 0.5) * 8);
    slot.mesh.scale.setScalar(2.4);
  }

  onBots(msg) {
    if (!this.online || this.amHost || !msg || !msg.bots) return;
    for (const bot of msg.bots) {
      const e = this.enemies[bot.i];
      if (!e || !bot.p || !bot.q) continue;
      e.pos.set(bot.p[0], bot.p[1], bot.p[2]);
      e.quat.set(bot.q[0], bot.q[1], bot.q[2], bot.q[3]).normalize();
      if (bot.v) e.vel.set(bot.v[0], bot.v[1], bot.v[2]);
      e.alive = !!bot.a;
      e.hp = bot.h | 0;
      e.mesh.visible = this.mode === "play" && e.alive;
    }
    this.presentActors();
  }

  onAiHit(msg) {
    if (!this.amHost || !this.room || !msg) return;
    const e = this.enemies[msg.i];
    const who = this.remotes.get(msg.s);
    if (!e || !e.alive || !who || !who.alive) return;
    if (dist3Wrap(who.pos, e.pos) > 980) return;
    this.damage(e, Math.min(50, msg.dmg || 6), "GUN", msg.s);
  }

  roomAiCount() {
    const humans = Math.max(1, this.roster.length);
    if (humans >= 3) return 0;
    if (humans === 2) return 2;
    return 3;
  }

  keepRoomAi(dt) {
    if (!this.amHost) return;
    const want = this.roomAiCount();
    let alive = 0;
    for (const e of this.enemies) if (e.alive) alive += 1;
    for (const e of this.enemies) {
      if (e.alive) {
        if (alive > want) {
          e.alive = false;
          e.mesh.visible = false;
          alive -= 1;
        }
        continue;
      }
      if (alive >= want) continue;
      e.respawn = (e.respawn || 0) - dt;
      if (e.respawn <= 0) {
        placeBandit(e, this.player, alive, Math.max(1, want), this.tuneNow());
        e.name = BANDIT_NAMES[e.id] || e.name;
        e.respawn = 0;
        alive += 1;
      }
    }
  }

  toggleGear() {
    const p = this.player;
    if (!p.alive || this.mode !== "play") return;
    if (!p.airborne) {
      p.gearDown = true;
      this.say("GEAR DOWN");
      return;
    }
    p.gearDown = !p.gearDown;
    this.say(p.gearDown ? "GEAR DOWN" : "GEAR UP");
  }

  updateService(dt) {
    const p = this.player;
    const parked = p.alive && !p.airborne && onRunway(p.pos.x, p.pos.z) && p.gearDown && p.speed < 14;
    const needs = p.health < 99.5 || p.fuel < 0.995 || p.missiles < MISSILES || p.flares < FLARES || p.chaff < CHAFF || p.mag < MAG;
    if (!parked || !needs) {
      if (this.servicing && this.serviceT >= 4.2) this.say("READY");
      this.servicing = false;
      return;
    }
    if (!this.servicing) {
      this.servicing = true;
      this.serviceT = 0;
      this.serviceFrom = {
        health: p.health,
        fuel: p.fuel,
        missiles: p.missiles,
        flares: p.flares,
        chaff: p.chaff,
        mag: p.mag,
      };
      this.say("SERVICE");
    }
    this.serviceT += dt;
    const u = Math.min(1, this.serviceT / 4.2);
    const from = this.serviceFrom;
    p.health = from.health + (100 - from.health) * u;
    if (!this.god) p.fuel = from.fuel + (1 - from.fuel) * u;
    p.missiles = Math.min(MISSILES, Math.round(from.missiles + (MISSILES - from.missiles) * u));
    p.flares = Math.min(FLARES, Math.round(from.flares + (FLARES - from.flares) * u));
    p.chaff = Math.min(CHAFF, Math.round((from.chaff ?? 0) + (CHAFF - (from.chaff ?? 0)) * u));
    p.mag = Math.min(MAG, Math.round(from.mag + (MAG - from.mag) * u));
    if (u >= 1) {
      p.reserve = RESERVE;
      p.reload = 0;
      p.health = 100;
      if (!this.god) p.fuel = 1;
      this.servicing = false;
      this.serviceT = 4.2;
      this.say("READY");
    }
  }

  placeWithFriends() {
    if (!this.online) return;
    let nearest = null;
    let best = 1e9;
    for (const remote of this.remotes.values()) {
      if (!remote.alive || remote.buf.length === 0) continue;
      const d = dist3Wrap(remote.pos, this.player.pos);
      if (d < best) {
        best = d;
        nearest = remote;
      }
    }
    if (!nearest) return;
    const ang = Math.random() * Math.PI * 2;
    const p = this.player;
    p.pos.set(
      nearest.pos.x + Math.cos(ang) * 120,
      Math.max(surfaceY(nearest.pos.x, nearest.pos.z) + 50, nearest.pos.y + 16),
      nearest.pos.z + Math.sin(ang) * 120,
    );
    wrapVec3XZ(p.pos);
    p.quat.copy(nearest.quat);
    p.airborne = true;
    p.clearOfGround = true;
    p.speed = 130;
    p.throttle = 0.72;
    p.gearDown = true;
    bodyAxes(p.quat, A, B, C);
    p.vel.copy(A).multiplyScalar(p.speed);
  }

  navText(p) {
    const pad = nearestStrip(p.pos.x, p.pos.z);
    const parts = ["STRIP  " + (pad.dist / 1000).toFixed(1)];
    if (this.online) {
      let best = Infinity;
      for (const remote of this.remotes.values()) {
        if (!remote.alive) continue;
        const d = dist3Wrap(remote.pos, p.pos);
        if (d < best) best = d;
      }
      if (best < 1e8) parts.push("WING  " + (best / 1000).toFixed(1));
    }
    return parts.join("   ");
  }

  respawnOnline() {
    const p = this.player;
    const ang = Math.random() * Math.PI * 2;
    const spread = 220 + Math.random() * 80;
    p.pos.x += Math.cos(ang) * spread;
    p.pos.z += Math.sin(ang) * spread;
    wrapVec3XZ(p.pos);
    const floor = surfaceY(p.pos.x, p.pos.z);
    p.pos.y = Math.max(floor + 70, 180);
    p.quat.identity();
    refill(p, 2.2);
    p.airborne = true;
    p.clearOfGround = true;
    p.speed = 140;
    p.throttle = 0.75;
    bodyAxes(p.quat, A, B, C);
    p.vel.copy(A).multiplyScalar(p.speed);
    this.downT = 0;
    this.fighting = true;
    this.armGrace("air");
    this.firing = false;
    this.say("UP");
    this.syncJet();
    this.lockPointer();
  }

  paintBoard() {
    if (!this.ui) return;
    if (!this.online || this.mode !== "play") {
      this.ui.board(false, []);
      return;
    }
    const rows = [];
    const seen = new Set();
    const add = (id, name) => {
      if (!id || seen.has(id)) return;
      seen.add(id);
      rows.push({
        name: name || "PILOT",
        k: this.kills.get(id) || 0,
        d: this.deaths.get(id) || 0,
        me: id === this.selfId,
      });
    };
    add(this.selfId, this.pilot.callsign);
    for (const item of this.roster) add(item.id, item.callsign);
    rows.sort((a, b) => b.k - a.k || a.name.localeCompare(b.name));
    this.ui.board(true, rows, this.room ? this.room.code : "");
  }

  paintCallers() {
    if (!this.ui) return;
    if (!this.online || this.mode !== "play") {
      this.ui.callers([]);
      return;
    }
    const tags = [];
    for (const remote of this.remotes.values()) {
      if (!remote.alive) continue;
      const view = this.project(remote.pos);
      if (!view.on) continue;
      tags.push({ id: remote.id, name: remote.name, x: view.x, y: view.y });
    }
    this.ui.callers(tags);
  }
}

function makeGear(mats) {
  const group = new THREE.Group();
  const legGeo = new THREE.BoxGeometry(0.12, 0.62, 0.12);
  const wheelGeo = new THREE.BoxGeometry(0.2, 0.16, 0.3);
  const leg = (x, z) => {
    const strut = new THREE.Mesh(legGeo, mats.unlit);
    strut.position.set(x, -0.28, z);
    assignRole(strut, "unlit", SHADOW.none);
    group.add(strut);
    const wheel = new THREE.Mesh(wheelGeo, mats.unlit);
    wheel.position.set(x, -0.62, z);
    assignRole(wheel, "unlit", SHADOW.none);
    group.add(wheel);
  };
  leg(-0.72, 0.35);
  leg(0.72, 0.35);
  leg(0, -1.35);
  return group;
}

function round1(n) {
  return Math.round(n * 10) / 10;
}

function round3(n) {
  return Math.round(n * 1000) / 1000;
}

function loadDifficulty() {
  const raw = storageGet(DIFF_KEY);
  if (raw == null || raw === "") return DIFF_DEFAULT;
  const n = Number(raw);
  if (!Number.isFinite(n)) return DIFF_DEFAULT;
  return clamp(Math.round(n / 5) * 5, 0, 100);
}

function mark(geo, material, role, shadow) {
  const mesh = new THREE.Mesh(geo, material);
  assignRole(mesh, role, shadow);
  return mesh;
}

function painted(sx, sy, sz, color, material) {
  return mark(paintedGeo(sx, sy, sz, color), material, "unlit", SHADOW.none);
}

function paintedGeo(sx, sy, sz, color) {
  const p = new Painter();
  p.add(BOX, compose(0, 0, 0, sx, sy, sz), color);
  return p.geometry();
}

function disposeObj(obj) {
  obj.traverse((node) => {
    if (node.geometry && !node.userData.keep) node.geometry.dispose();
  });
}
