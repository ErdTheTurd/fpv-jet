import * as THREE from "../vendor/three/three.module.min.js";

const _e = new THREE.Euler(0, 0, 0, "XYZ");
const _q = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();

export const BOX = new THREE.BoxGeometry(1, 1, 1);
export const CONE = new THREE.ConeGeometry(1, 1, 4);
export const CYL = new THREE.CylinderGeometry(1, 1, 1, 6, 1);
export const TORUS = new THREE.TorusGeometry(1, 0.32, 4, 7);

export function compose(x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0) {
  _e.set(rx, ry, rz, "XYZ");
  _q.setFromEuler(_e);
  _p.set(x, y, z);
  _s.set(sx, sy, sz);
  return new THREE.Matrix4().compose(_p, _q, _s);
}

export class Painter {
  constructor() {
    this.parts = [];
  }

  add(src, matrix, colorHex) {
    const g = src.clone();
    g.applyMatrix4(matrix);
    const non = g.index ? g.toNonIndexed() : g;
    if (non !== g) g.dispose();
    non.computeVertexNormals();
    const c = new THREE.Color(colorHex);
    const count = non.getAttribute("position").count;
    const col = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      col[i * 3] = c.r;
      col[i * 3 + 1] = c.g;
      col[i * 3 + 2] = c.b;
    }
    non.setAttribute("color", new THREE.BufferAttribute(col, 3));
    this.parts.push(non);
  }

  geometry() {
    let count = 0;
    for (const g of this.parts) count += g.getAttribute("position").count;
    const pos = new Float32Array(count * 3);
    const nor = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    let o = 0;
    for (const g of this.parts) {
      const p = g.getAttribute("position");
      const n = g.getAttribute("normal");
      const c = g.getAttribute("color");
      pos.set(p.array, o * 3);
      nor.set(n.array, o * 3);
      col.set(c.array, o * 3);
      o += p.count;
      g.dispose();
    }
    this.parts.length = 0;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
    geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
    return geo;
  }
}

export function meshFrom(painter, material) {
  return new THREE.Mesh(painter.geometry(), material);
}
