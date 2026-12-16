import * as THREE from "../vendor/three/three.module.min.js";

function pushTri(pos, nor, a, b, c) {
  const ux = b[0] - a[0];
  const uy = b[1] - a[1];
  const uz = b[2] - a[2];
  const vx = c[0] - a[0];
  const vy = c[1] - a[1];
  const vz = c[2] - a[2];
  let nx = uy * vz - uz * vy;
  let ny = uz * vx - ux * vz;
  let nz = ux * vy - uy * vx;
  const len = Math.hypot(nx, ny, nz) || 1;
  nx /= len;
  ny /= len;
  nz /= len;
  pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
  nor.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
}

function ringPoint(s, a, axis) {
  const c = Math.cos(a);
  const n = Math.sin(a);
  if (axis === "x") return [s.x, s.y + c * s.ry, s.z + n * s.rz];
  if (axis === "y") return [s.x + c * s.rx, s.y, s.z + n * s.rz];
  return [s.x + c * s.rx, s.y + n * s.ry, s.z];
}

export function loft(sections, sides, axis = "z") {
  const pos = [];
  const nor = [];
  const rings = sections.map((s) => {
    const ring = [];
    for (let i = 0; i < sides; i++) ring.push(ringPoint(s, (i / sides) * Math.PI * 2 - Math.PI / 2, axis));
    return ring;
  });
  for (let r = 0; r < rings.length - 1; r++) {
    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides;
      pushTri(pos, nor, rings[r][i], rings[r][j], rings[r + 1][j]);
      pushTri(pos, nor, rings[r][i], rings[r + 1][j], rings[r + 1][i]);
    }
  }
  const a = rings[0];
  const b = rings[rings.length - 1];
  const c0 = [sections[0].x, sections[0].y, sections[0].z];
  const c1 = [sections[sections.length - 1].x, sections[sections.length - 1].y, sections[sections.length - 1].z];
  for (let i = 0; i < sides; i++) {
    const j = (i + 1) % sides;
    pushTri(pos, nor, c0, a[j], a[i]);
    pushTri(pos, nor, c1, b[i], b[j]);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  return geo;
}

export function smoothCopy(geo) {
  const copy = geo.clone();
  copy.deleteAttribute("normal");
  copy.computeVertexNormals();
  return copy;
}

const FUSE = [
  { x: 0, y: 0.02, z: -4.3, rx: 0.04, ry: 0.04 },
  { x: 0, y: 0.05, z: -3.1, rx: 0.26, ry: 0.2 },
  { x: 0, y: 0.02, z: -1.2, rx: 0.42, ry: 0.3 },
  { x: 0, y: 0.0, z: 0.6, rx: 0.46, ry: 0.34 },
  { x: 0, y: 0.02, z: 2.2, rx: 0.32, ry: 0.26 },
  { x: 0, y: 0.04, z: 3.6, rx: 0.14, ry: 0.12 },
];

function wingSections(sign) {
  const s = sign;
  return [
    { x: s * 0.35, y: 0.02, z: -0.15, ry: 0.045, rz: 0.85 },
    { x: s * 2.1, y: 0.06, z: 0.35, ry: 0.028, rz: 0.48 },
    { x: s * 4.6, y: 0.1, z: 0.95, ry: 0.01, rz: 0.07 },
  ];
}

export function jetGeos(sides) {
  return {
    fuse: loft(FUSE, sides, "z"),
    wingL: loft(wingSections(-1), Math.max(4, sides >> 1), "x"),
    wingR: loft(wingSections(1), Math.max(4, sides >> 1), "x"),
    canopy: loft([
      { x: 0, y: 0.28, z: -1.35, rx: 0.12, ry: 0.08 },
      { x: 0, y: 0.48, z: -0.55, rx: 0.22, ry: 0.16 },
      { x: 0, y: 0.3, z: 0.15, rx: 0.1, ry: 0.06 },
    ], Math.max(6, sides), "z"),
    tail: loft([
      { x: 0, y: 0.2, z: 2.7, rx: 0.03, rz: 0.08 },
      { x: 0, y: 1.15, z: 3.15, rx: 0.02, rz: 0.36 },
      { x: 0, y: 1.55, z: 3.35, rx: 0.012, rz: 0.05 },
    ], 4, "y"),
    stripe: loft([
      { x: 0, y: 0.08, z: -2.4, rx: 0.08, ry: 0.05 },
      { x: 0, y: 0.1, z: -1.5, rx: 0.05, ry: 0.03 },
    ], Math.max(5, sides >> 1), "z"),
    burn: loft([
      { x: 0, y: 0.02, z: 3.45, rx: 0.1, ry: 0.1 },
      { x: 0, y: 0.02, z: 3.9, rx: 0.16, ry: 0.16 },
    ], Math.max(6, sides), "z"),
  };
}

export function pilotGeos(sides) {
  const body = Math.max(6, sides);
  return {
    torso: loft([
      { x: 0, y: 0.78, z: 0, rx: 0.2, rz: 0.12 },
      { x: 0, y: 1.0, z: 0.02, rx: 0.16, rz: 0.1 },
      { x: 0, y: 1.22, z: 0.01, rx: 0.22, rz: 0.12 },
    ], body, "y"),
    neck: loft([
      { x: 0, y: 1.18, z: 0.02, rx: 0.08, rz: 0.07 },
      { x: 0, y: 1.4, z: 0.02, rx: 0.07, rz: 0.065 },
    ], Math.max(6, sides - 2), "y"),
    head: loft([
      { x: 0, y: 1.42, z: 0.02, rx: 0.09, rz: 0.1 },
      { x: 0, y: 1.52, z: 0.02, rx: 0.1, rz: 0.11 },
      { x: 0, y: 1.62, z: 0.0, rx: 0.07, rz: 0.08 },
    ], body, "y"),
    helmet: loft([
      { x: 0, y: 1.4, z: 0.0, rx: 0.13, rz: 0.14 },
      { x: 0, y: 1.54, z: -0.01, rx: 0.145, rz: 0.15 },
      { x: 0, y: 1.66, z: -0.02, rx: 0.06, rz: 0.07 },
    ], body, "y"),
    legL: loft([
      { x: -0.1, y: 0.08, z: 0.02, rx: 0.07, rz: 0.08 },
      { x: -0.11, y: 0.42, z: 0, rx: 0.08, rz: 0.09 },
      { x: -0.12, y: 0.78, z: 0, rx: 0.09, rz: 0.1 },
    ], body, "y"),
    legR: loft([
      { x: 0.1, y: 0.08, z: 0.02, rx: 0.07, rz: 0.08 },
      { x: 0.11, y: 0.42, z: 0, rx: 0.08, rz: 0.09 },
      { x: 0.12, y: 0.78, z: 0, rx: 0.09, rz: 0.1 },
    ], body, "y"),
    armL: loft([
      { x: -0.24, y: 1.2, z: 0.04, rx: 0.06, rz: 0.055 },
      { x: -0.32, y: 0.95, z: 0.1, rx: 0.045, rz: 0.04 },
      { x: -0.22, y: 0.78, z: 0.16, rx: 0.04, rz: 0.035 },
    ], Math.max(5, body - 2), "y"),
    armR: loft([
      { x: 0.24, y: 1.2, z: 0.04, rx: 0.06, rz: 0.055 },
      { x: 0.32, y: 0.95, z: 0.1, rx: 0.045, rz: 0.04 },
      { x: 0.22, y: 0.78, z: 0.16, rx: 0.04, rz: 0.035 },
    ], Math.max(5, body - 2), "y"),
  };
}

export function terrainGeometry(heightAt, colorAt, size = 6400, seg = 150) {
  const geo = new THREE.PlaneGeometry(size, size, seg, seg);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const h = heightAt(x, z);
    pos.setY(i, h);
    const c = colorAt(x, z, h);
    colors[i * 3] = c[0];
    colors[i * 3 + 1] = c[1];
    colors[i * 3 + 2] = c[2];
  }
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}
