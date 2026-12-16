/** Draw dogfight HUD in a retro pixel style (for preview pages). */

const fontUrl = "../fonts/big-shoulders-display-latin-700-normal.woff2";

let fontReady = null;

function ensureFont() {
  if (!fontReady) {
    fontReady = document.fonts.load("700 14px 'Big Shoulders Display'").catch(() => {});
  }
  return fontReady;
}

export async function drawDogfightHud(ctx, w, h, { retro = false } = {}) {
  await ensureFont();
  const scale = retro ? 1 : Math.min(w / 320, h / 240);
  ctx.save();
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  const W = retro ? 320 : w / scale;
  const H = retro ? 240 : h / scale;

  const ink = retro ? "#e8e0d0" : "#e7e1d4";
  const brass = retro ? "#d4a84a" : "#c6a56a";
  const signal = retro ? "#d04830" : "#b8432c";

  ctx.fillStyle = ink;
  ctx.font = retro ? "700 11px 'Big Shoulders Display', monospace" : "700 15px 'Big Shoulders Display', sans-serif";
  ctx.textBaseline = "top";
  ctx.fillText("SPD 186", 10, 8);
  ctx.fillText("ALT 066", 10, retro ? 22 : 26);

  ctx.fillText("GUN 36", 10, H - (retro ? 28 : 34));
  ctx.fillStyle = brass;
  ctx.fillText("MSL 4", W - (retro ? 52 : 58), H - (retro ? 28 : 34));

  ctx.strokeStyle = ink;
  ctx.lineWidth = retro ? 1 : 1.5;
  const cx = W * 0.5;
  const cy = H * 0.52;
  const s = retro ? 9 : 12;
  ctx.strokeRect(cx - s, cy - s, s * 2, s * 2);
  ctx.beginPath();
  ctx.moveTo(cx - s * 2, cy);
  ctx.lineTo(cx - s - 4, cy);
  ctx.moveTo(cx + s + 4, cy);
  ctx.lineTo(cx + s * 2, cy);
  ctx.moveTo(cx, cy - s * 2);
  ctx.lineTo(cx, cy - s - 4);
  ctx.moveTo(cx, cy + s + 4);
  ctx.lineTo(cx, cy + s * 2);
  ctx.stroke();

  ctx.strokeStyle = signal;
  ctx.strokeRect(cx + 38, cy - 14, 28, 18);
  ctx.fillStyle = signal;
  ctx.font = retro ? "700 9px 'Big Shoulders Display', monospace" : "700 11px 'Big Shoulders Display', sans-serif";
  ctx.fillText("LANCET 108", cx + 40, cy - 11);

  ctx.fillStyle = brass;
  ctx.font = retro ? "700 10px 'Big Shoulders Display', monospace" : "700 12px 'Big Shoulders Display', sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("042", cx, 8);
  ctx.textAlign = "left";
  ctx.restore();
}