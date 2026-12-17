/** Torus world size (meters). Height and props tile at this period. */
export const WORLD_W = 19200;
export const WORLD_D = 19200;

/** @deprecated Hard edges removed — kept so old imports do not break. */
export const MAP_LIMIT = WORLD_W * 0.5;

/** Shortest signed delta from `from` to `to` on a torus axis. */
export function deltaWrap(from, to, period) {
  let d = to - from;
  d -= Math.round(d / period) * period;
  return d;
}

/** Wrap a scalar into centered range (-period/2, period/2]. */
export function wrapAxis(v, period) {
  const half = period * 0.5;
  let t = ((v + half) % period + period) % period;
  return t - half;
}

export function wrapVec3XZ(v) {
  v.x = wrapAxis(v.x, WORLD_W);
  v.z = wrapAxis(v.z, WORLD_D);
}

/** Copy `pos` into `out`, shifted by whole periods so it sits nearest to `ref`. */
export function nearestOnTorus(out, pos, ref) {
  out.x = ref.x + deltaWrap(ref.x, pos.x, WORLD_W);
  out.y = pos.y;
  out.z = ref.z + deltaWrap(ref.z, pos.z, WORLD_D);
  return out;
}

export function dist3Wrap(a, b) {
  const dx = deltaWrap(a.x, b.x, WORLD_W);
  const dy = b.y - a.y;
  const dz = deltaWrap(a.z, b.z, WORLD_D);
  return Math.hypot(dx, dy, dz);
}

export function dist2WrapXZ(ax, az, bx, bz) {
  const dx = deltaWrap(ax, bx, WORLD_W);
  const dz = deltaWrap(az, bz, WORLD_D);
  return Math.hypot(dx, dz);
}