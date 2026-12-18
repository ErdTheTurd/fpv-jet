import { HAIR, PATCH_COLOR, SKIN, SUIT, VISOR, hexToCss } from "./palette.js";
import { FACES, HAIR_STYLES, HELMETS, PATCHES, cleanCallsign, defaultPilot, finalizeCallsign } from "./pilot.js";

export function createUI(onAction) {
  const callsign = document.querySelector("#callsign");
  const tape = document.querySelector("#tape");
  const radar = document.querySelector("#radar");
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  prepCanvas(tape, 420, 44, dpr);
  prepCanvas(radar, 168, 168, dpr);
  const tapeCtx = tape.getContext("2d");
  const radarCtx = radar.getContext("2d");

  buildChoices("opt-face", FACES, false);
  buildChoices("opt-skin", SKIN, true);
  buildChoices("opt-hair", HAIR_STYLES, false);
  buildChoices("opt-hair-color", HAIR, true);
  buildChoices("opt-helmet", HELMETS, false);
  buildChoices("opt-visor", VISOR, true);
  buildChoices("opt-suit", SUIT, true);
  buildChoices("opt-patch", PATCHES, false);
  buildChoices("opt-patch-color", PATCH_COLOR, true);

  function emit() {
    onAction("draft", readForm());
  }

  function readForm() {
    return {
      callsign: callsign.value,
      face: selected("opt-face"),
      skin: selected("opt-skin"),
      hair: selected("opt-hair"),
      hairColor: selected("opt-hair-color"),
      helmet: selected("opt-helmet"),
      visor: selected("opt-visor"),
      suit: selected("opt-suit"),
      patch: selected("opt-patch"),
      patchColor: selected("opt-patch-color"),
    };
  }

  callsign.addEventListener("input", () => {
    const next = cleanCallsign(callsign.value);
    if (next !== callsign.value) callsign.value = next;
    emit();
  });
  callsign.addEventListener("blur", () => {
    callsign.value = finalizeCallsign(callsign.value);
    emit();
  });

  document.querySelector("#ui").addEventListener("click", (event) => {
    const btn = event.target.closest("[data-act]");
    if (!btn) return;
    const creatorOpen = !document.getElementById("creator").classList.contains("hidden");
    if (btn.dataset.act === "fly" && creatorOpen) {
      callsign.value = finalizeCallsign(callsign.value);
      emit();
    }
    onAction(btn.dataset.act);
  });

  function fill(pilot) {
    callsign.value = pilot.callsign;
    press("opt-face", pilot.face);
    press("opt-skin", pilot.skin);
    press("opt-hair", pilot.hair);
    press("opt-hair-color", pilot.hairColor);
    press("opt-helmet", pilot.helmet);
    press("opt-visor", pilot.visor);
    press("opt-suit", pilot.suit);
    press("opt-patch", pilot.patch);
    press("opt-patch-color", pilot.patchColor);
  }

  function setMode(mode, meta) {
    show("title", mode === "title");
    show("creator", mode === "creator");
    show("pause", mode === "pause");
    if (mode !== "play") show("hud", false);
    if (mode !== "play") show("death", false);
    if (meta && meta.difficulty != null) paintDiff(meta.difficulty);
    const seat = document.querySelector("#title-seat");
    const best = document.querySelector("#title-best");
    seat.textContent = "SEAT  " + meta.callsign;
    best.textContent = meta.best > 0 ? "BEST  " + meta.best : "BEST  NONE";
    document.querySelector("#pause-call").textContent = meta.callsign;
    document.querySelector("#mute-btn").textContent = meta.muted ? "SOUND" : "MUTE";
    syncLook(meta.look);
    if (mode === "creator") fill(meta.pilot || defaultPilot());
  }

  function syncLook(id) {
    const label = id === "retro" ? "STYLE  RETRO" : "STYLE  FULL";
    for (const el of document.querySelectorAll("[data-act='look']")) el.textContent = label;
  }

  function hud(h) {
    show("hud", !!h.show);
    show("death", !!h.dead);
    if (h.dead) {
      text("#death-call", h.callsign);
      text("#death-reason", h.reason || "LOST");
      text("#death-score", "SCORE  " + h.score);
      text("#death-wave", "WAVE  " + (h.wave || 1));
      text("#death-best", "BEST  " + h.best);
    }
    if (!h.show) return;
    text("#hud-call", h.callsign);
    text("#hud-score", String(h.score));
    text("#hud-best", "BEST  " + h.best);
    text("#hdg-num", h.headingText);
    text("#hdg-card", h.card);
    text("#spd", String(h.speed));
    text("#alt", String(h.alt));
    text("#agl", String(h.agl));
    text("#vsi", (h.vsi > 0 ? "+" : "") + h.vsi);
    text("#gun", h.god ? "INF" : h.reload > 0 ? "CYCLING" : h.mag + " / " + h.reserve);
    const hp = document.querySelector("#hp");
    hp.classList.toggle("low", h.health <= 35);
    hp.classList.toggle("mid", h.health > 35 && h.health <= 65);
    hp.querySelector("i").style.transform = "scaleX(" + Math.max(0, h.health) / 100 + ")";
    document.querySelector("#throttle i").style.height = Math.round(h.throttle * 100) + "%";
    document.querySelector("#boost i").style.height = Math.round(h.boost * 100) + "%";
    const pips = document.querySelectorAll("#pips b");
    pips.forEach((pip, i) => pip.classList.toggle("on", !!h.god || i < h.missiles));
    const flares = document.querySelector("#flares");
    flares.textContent = h.god ? "INF" : String(h.flares ?? 0);
    flares.classList.toggle("dry", !h.god && (h.flares ?? 0) <= 0);
    const fuel = document.querySelector("#fuel");
    if (fuel) {
      const pct = Math.round((h.fuel ?? 1) * 100);
      fuel.textContent = h.god ? "INF" : String(pct);
      fuel.classList.toggle("dry", !h.god && pct <= 12);
    }
    const gear = document.querySelector("#gear");
    if (gear) {
      gear.textContent = h.gearDown === false ? "UP" : "DOWN";
      gear.classList.toggle("up", h.gearDown === false);
    }
    const service = document.querySelector("#service");
    if (service) {
      const on = (h.service || 0) > 0 && (h.service || 0) < 1;
      service.classList.toggle("hidden", !on);
      const bar = service.querySelector("i");
      if (bar) bar.style.width = Math.round((h.service || 0) * 84) + "px";
    }
    const nav = document.querySelector("#nav");
    if (nav) nav.textContent = h.nav || "";
    text("#hud-wave", "WAVE  " + (h.wave || 1));
    text("#dmg", h.health <= 20 ? "CRITICAL" : h.health <= 45 ? "DAMAGE" : "");
    text("#seek", h.seeker === "radar" ? "RDR" : "HEAT");
    const chaff = document.querySelector("#chaff");
    if (chaff) {
      chaff.textContent = h.god ? "INF" : String(h.chaff ?? 0);
      chaff.classList.toggle("dry", !h.god && (h.chaff ?? 0) <= 0);
    }
    document.querySelector("#cross").classList.toggle("hit", h.hitMark > 0);
    const meter = document.querySelector("#lockmeter");
    const lockText = document.querySelector("#locktext");
    meter.classList.toggle("hidden", !h.tracking);
    lockText.classList.toggle("hidden", !h.tracking);
    lockText.textContent = h.locked ? "LOCKED" : "LOCK";
    lockText.classList.toggle("on", !!h.locked);
    if (h.tracking) {
      meter.querySelector("i").style.width = Math.round(h.lockPct * 100) + "%";
    }
    place("#trackbox", h.track);
    place("#lead", h.lead);
    place("#edge", h.edge);
    place("#rwr-edge", h.rwrEdge);
    place("#strip-edge", h.stripEdge);
    const warn = document.querySelector("#warn");
    warn.classList.toggle("hidden", !h.rwr);
    warn.textContent = h.rwr === 2 ? "MISSILE" : "LOCK";
    warn.classList.toggle("paint", h.rwr === 1);
    const track = document.querySelector("#trackbox");
    track.classList.toggle("on", !!h.locked);
    if (h.track && h.track.show) track.querySelector("span").textContent = h.track.label;
    text("#hint", h.hint || "");
    const toast = document.querySelector("#toast");
    toast.textContent = h.toast || "";
    toast.style.opacity = h.toast ? String(h.toastAlpha) : "0";
    document.querySelector("#hurt").style.opacity = String(h.hurt || 0);
    drawTape(tapeCtx, h.headingDeg);
    drawRadar(radarCtx, h.heading, h.blips);
  }

  function cheats(god, auto) {
    show("god", !!god);
    show("auto", !!auto);
  }

  function command(open, text) {
    const el = document.getElementById("cmd");
    el.classList.toggle("hidden", !open);
    if (open) document.getElementById("cmd-line").textContent = text;
  }

  function flash(text) {
    const el = document.getElementById("note");
    el.textContent = text || "";
    el.classList.toggle("hidden", !text);
    clearTimeout(flash.timer);
    if (text) {
      flash.timer = setTimeout(() => {
        el.textContent = "";
        el.classList.add("hidden");
      }, 1700);
    }
  }

  const roomCodeInput = document.querySelector("#room-code");
  if (roomCodeInput) {
    roomCodeInput.addEventListener("input", () => {
      const next = roomCodeInput.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 4);
      if (next !== roomCodeInput.value) roomCodeInput.value = next;
    });
    roomCodeInput.addEventListener("keydown", (event) => {
      if (event.key === "Enter") {
        event.preventDefault();
        onAction("room-join");
      }
    });
  }

  function roomCodeValue() {
    return roomCodeInput ? roomCodeInput.value : "";
  }

  function showRoom(on) {
    const el = document.getElementById("roombox");
    if (el) el.classList.toggle("hidden", !on);
  }

  function setRoom(state) {
    const idle = document.getElementById("room-idle");
    const live = document.getElementById("room-live");
    const err = document.getElementById("room-error");
    if (!idle || !live) return;
    const waiting = state.phase === "wait";
    const inside = state.phase === "in";
    idle.classList.toggle("hidden", inside || waiting);
    live.classList.toggle("hidden", !inside && !waiting);
    text("#room-name", waiting ? "LINKING" : (state.code || ""));
    const pilots = state.pilots || [];
    text("#room-count", waiting ? "" : pilots.length ? pilots.length + (pilots.length === 1 ? " PILOT" : " PILOTS") : "");
    const list = document.getElementById("room-pilots");
    if (list) {
      list.replaceChildren();
      for (const pilot of pilots) {
        const li = document.createElement("li");
        li.textContent = pilot.callsign || "PILOT";
        list.appendChild(li);
      }
    }
    if (err) err.textContent = state.error || "";
    if (state.phase === "idle" && roomCodeInput && state.code) roomCodeInput.value = state.code;
  }

  function board(on, rows, code) {
    const el = document.getElementById("board");
    if (!el) return;
    el.classList.toggle("hidden", !on);
    if (!on) return;
    text("#board-code", code || "");
    const list = document.getElementById("board-list");
    list.replaceChildren();
    for (const row of rows) {
      const li = document.createElement("li");
      if (row.me) li.className = "me";
      const name = document.createElement("span");
      name.textContent = row.name;
      const score = document.createElement("b");
      score.textContent = row.k + "  " + row.d;
      li.append(name, score);
      list.appendChild(li);
    }
  }

  function callers(tags) {
    const host = document.getElementById("callers");
    if (!host) return;
    const keep = new Set();
    for (const tag of tags) {
      keep.add(tag.id);
      let el = host.querySelector("[data-id='" + tag.id + "']");
      if (!el) {
        el = document.createElement("b");
        el.dataset.id = tag.id;
        host.appendChild(el);
      }
      el.textContent = tag.name;
      el.style.left = tag.x + "px";
      el.style.top = tag.y + "px";
    }
    for (const child of [...host.children]) {
      if (!keep.has(child.dataset.id)) child.remove();
    }
  }

  bindDiff(onAction);

  return { fill, setMode, hud, readForm, syncLook, cheats, command, flash, roomCode: roomCodeValue, showRoom, setRoom, board, callers, diff: paintDiff };
}

const DIFF_STEP = 5;

function diffName(value) {
  if (value < 25) return "EASY";
  if (value < 50) return "NORMAL";
  if (value < 75) return "HARD";
  return "ACE";
}

function paintDiff(value) {
  const v = Math.max(0, Math.min(100, Math.round(Number(value) / DIFF_STEP) * DIFF_STEP || 0));
  const label = diffName(v) + "  " + v;
  for (const root of document.querySelectorAll(".diff")) {
    const read = root.querySelector("[data-read]");
    const fill = root.querySelector(".diff-fill");
    const knob = root.querySelector(".diff-knob");
    const rail = root.querySelector(".diff-rail");
    if (read) read.textContent = label;
    if (fill) fill.style.width = v + "%";
    if (knob) knob.style.left = v + "%";
    if (rail) {
      rail.setAttribute("aria-valuenow", String(v));
      rail.setAttribute("aria-valuetext", label);
    }
  }
}

function bindDiff(onAction) {
  const valueFrom = (rail, clientX) => {
    const rect = rail.getBoundingClientRect();
    const t = rect.width > 0 ? (clientX - rect.left) / rect.width : 0;
    const raw = Math.max(0, Math.min(100, t * 100));
    return Math.round(raw / DIFF_STEP) * DIFF_STEP;
  };
  let drag = null;
  for (const rail of document.querySelectorAll(".diff-rail")) {
    rail.addEventListener("pointerdown", (event) => {
      if (rail.closest(".hidden")) return;
      event.preventDefault();
      event.stopPropagation();
      rail.focus();
      drag = rail;
      if (rail.setPointerCapture) rail.setPointerCapture(event.pointerId);
      onAction("diff", valueFrom(rail, event.clientX));
    });
    rail.addEventListener("pointermove", (event) => {
      if (drag !== rail) return;
      event.preventDefault();
      onAction("diff", valueFrom(rail, event.clientX));
    });
    const end = () => {
      drag = null;
    };
    rail.addEventListener("pointerup", end);
    rail.addEventListener("pointercancel", end);
    rail.addEventListener("keydown", (event) => {
      const now = Number(rail.getAttribute("aria-valuenow"));
      let next = null;
      if (event.key === "ArrowRight" || event.key === "ArrowUp") next = Math.min(100, now + DIFF_STEP);
      else if (event.key === "ArrowLeft" || event.key === "ArrowDown") next = Math.max(0, now - DIFF_STEP);
      else if (event.key === "Home") next = 0;
      else if (event.key === "End") next = 100;
      if (next == null) return;
      event.preventDefault();
      event.stopPropagation();
      onAction("diff", next);
    });
  }
}

function prepCanvas(canvas, w, h, dpr) {
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  canvas.style.width = w + "px";
  canvas.style.height = h + "px";
  canvas.getContext("2d").setTransform(dpr, 0, 0, dpr, 0, 0);
}

function buildChoices(id, items, swatch) {
  const host = document.getElementById(id);
  items.forEach((item, i) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.dataset.index = String(i);
    btn.setAttribute("aria-pressed", "false");
    if (swatch) {
      btn.className = "swatch";
      btn.style.background = hexToCss(item.hex);
      btn.title = item.name;
      btn.setAttribute("aria-label", item.name);
    } else {
      btn.className = "opt";
      btn.textContent = typeof item === "string" ? item : item.name;
    }
    btn.addEventListener("click", () => {
      for (const child of host.children) child.setAttribute("aria-pressed", "false");
      btn.setAttribute("aria-pressed", "true");
      btn.dispatchEvent(new CustomEvent("choice", { bubbles: true }));
    });
    host.appendChild(btn);
  });
  host.addEventListener("choice", () => {
    host.dispatchEvent(new CustomEvent("pilot-edit", { bubbles: true }));
  });
}

document.addEventListener("pilot-edit", () => {
  const input = document.querySelector("#callsign");
  input.dispatchEvent(new Event("input"));
});

function selected(id) {
  const el = document.querySelector("#" + id + " [aria-pressed='true']");
  return el ? Number(el.dataset.index) : 0;
}

function press(id, index) {
  const host = document.getElementById(id);
  for (const child of host.children) {
    child.setAttribute("aria-pressed", child.dataset.index === String(index) ? "true" : "false");
  }
}

function show(id, on) {
  document.getElementById(id).classList.toggle("hidden", !on);
}

function text(sel, value) {
  const el = document.querySelector(sel);
  if (el.textContent !== value) el.textContent = value;
}

function place(sel, item) {
  const el = document.querySelector(sel);
  const on = !!(item && item.show);
  el.classList.toggle("hidden", !on);
  if (!on) return;
  el.style.left = item.x + "px";
  el.style.top = item.y + "px";
  if (item.size) {
    el.style.width = item.size + "px";
    el.style.height = item.size + "px";
  }
  if (item.ang != null) el.style.transform = `translate(-50%, -50%) rotate(${item.ang}rad)`;
  else el.style.transform = "translate(-50%, -50%) rotate(45deg)";
}

function cssVar(name) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || "#e7e1d4";
}

function lookRetro() {
  return document.documentElement.dataset.look === "retro";
}

function drawTape(ctx, deg) {
  const w = 420;
  const h = 44;
  const retro = lookRetro();
  ctx.clearRect(0, 0, w, h);
  ctx.strokeStyle = cssVar("--ink");
  ctx.fillStyle = cssVar("--ink");
  ctx.lineWidth = retro ? 2 : 1;
  ctx.font = "700 14px 'Big Shoulders Display'";
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  const px = 4.2;
  for (let mark = -360; mark <= 720; mark += 10) {
    const x = w / 2 + (mark - deg) * px;
    if (x < -20 || x > w + 20) continue;
    const major = mark % 30 === 0;
    ctx.beginPath();
    ctx.moveTo(x, major ? 4 : 10);
    ctx.lineTo(x, major ? 18 : 16);
    ctx.stroke();
    if (major) {
      const label = ((mark % 360) + 360) % 360;
      const name = label === 0 ? "N" : label === 90 ? "E" : label === 180 ? "S" : label === 270 ? "W" : String(label);
      ctx.fillStyle = name.length === 1 ? cssVar("--brass") : cssVar("--ink");
      ctx.fillText(name, x, 20);
    }
  }
  ctx.fillStyle = cssVar("--signal");
  ctx.fillRect(w / 2 - 1, 0, 2, 16);
}

function drawRadar(ctx, heading, blips) {
  const s = 168;
  const c = s / 2;
  const ink = cssVar("--ink");
  const slate = cssVar("--slate");
  const brass = cssVar("--brass");
  const signal = cssVar("--signal");
  const sea = cssVar("--sea");
  ctx.clearRect(0, 0, s, s);
  const retro = lookRetro();
  ctx.strokeStyle = slate;
  ctx.lineWidth = retro ? 2 : 1;
  ctx.beginPath();
  ctx.arc(c, c, c - 2, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(c, c, (c - 2) * 0.5, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = ink;
  ctx.beginPath();
  ctx.moveTo(c, 8);
  ctx.lineTo(c, 16);
  ctx.stroke();
  const range = 1800;
  const scale = (c - 12) / range;
  const cos = Math.cos(heading);
  const sin = Math.sin(heading);
  for (const blip of blips) {
    let right = blip.x * cos + blip.z * sin;
    let ahead = blip.x * sin - blip.z * cos;
    const mag = Math.hypot(right, ahead);
    const limit = c - 12;
    if (mag * scale > limit) {
      right = (right / mag) * (limit / scale);
      ahead = (ahead / mag) * (limit / scale);
    }
    const x = c + right * scale;
    const y = c - ahead * scale;
    ctx.fillStyle = blip.k === "bandit" ? signal : blip.k === "home" ? sea : brass;
    const s = retro ? 4 : 3;
    if (blip.k === "home") {
      ctx.fillRect(x - s, y - s, s * 2, s * 2);
    } else if (blip.k === "bandit") {
      ctx.fillRect(x - s, y - s, s * 2, s * 2);
    } else if (blip.k === "strip") {
      ctx.fillStyle = brass;
      ctx.fillRect(x - 1, y - 5, 2, 10);
      ctx.fillRect(x - 5, y - 1, 10, 2);
    } else {
      ctx.strokeStyle = brass;
      ctx.strokeRect(x - s, y - s, s * 2, s * 2);
    }
  }
  ctx.fillStyle = ink;
  ctx.beginPath();
  ctx.moveTo(c, c - 7);
  ctx.lineTo(c + 5, c + 6);
  ctx.lineTo(c - 5, c + 6);
  ctx.closePath();
  ctx.fill();
}

