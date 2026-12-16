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
    this.rawPos = [];
    this.rawNor = [];
    this.rawCol = [];
  }

  tri(a, b, c, colorHex) {
    const color = new THREE.Color(colorHex);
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
    this.rawPos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    this.rawNor.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
    this.rawCol.push(color.r, color.g, color.b, color.r, color.g, color.b, color.r, color.g, color.b);
  }

  quad(a, b, c, d, colorHex) {
    this.tri(a, b, c, colorHex);
    this.tri(a, c, d, colorHex);
  }

  // Elliptical tube. sections: {x,y,z,rx,ry}. axis "z" extrudes in section order with the ellipse in XY.
  // axis "y" stands the tube up: ellipse in XZ, section order is vertical.
  loft(sections, sides, colorHex, cap = true, axis = "z") {
    const rings = sections.map((s) => {
      const pts = [];
      const ry = s.ry ?? s.rx;
      const rz = s.rz ?? ry;
      for (let i = 0; i < sides; i++) {
        const a = (i / sides) * Math.PI * 2 - Math.PI / 2;
        const c = Math.cos(a);
        const n = Math.sin(a);
        if (axis === "y") pts.push([s.x + c * s.rx, s.y, s.z + n * rz]);
        else if (axis === "x") pts.push([s.x, s.y + c * ry, s.z + n * rz]);
        else pts.push([s.x + c * s.rx, s.y + n * ry, s.z]);
      }
      return pts;
    });
    for (let r = 0; r < rings.length - 1; r++) {
      for (let i = 0; i < sides; i++) {
        const j = (i + 1) % sides;
        this.quad(rings[r][i], rings[r][j], rings[r + 1][j], rings[r + 1][i], colorHex);
      }
    }
    if (!cap || rings.length < 2) return;
    const c0 = sections[0];
    const c1 = sections[sections.length - 1];
    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides;
      this.tri([c0.x, c0.y, c0.z], rings[0][j], rings[0][i], colorHex);
      this.tri([c1.x, c1.y, c1.z], rings[rings.length - 1][i], rings[rings.length - 1][j], colorHex);
    }
  }

  // Profile is [[y, rx, rz], ...] revolved around Y. Front opens if `open` is a radian gap centered on +Z.
  revolve(x, y, z, profile, sides, colorHex, open = 0) {
    const gap = Math.max(0, Math.min(sides - 3, Math.round((open / (Math.PI * 2)) * sides)));
    const start = gap ? Math.floor(sides * 0.5) - Math.floor(gap / 2) : 0;
    const count = sides - gap;
    const rings = profile.map(([py, rx, rz]) => {
      const pts = [];
      for (let i = 0; i < count; i++) {
        const a = ((start + i) / sides) * Math.PI * 2;
        pts.push([x + Math.sin(a) * rx, y + py, z + Math.cos(a) * (rz ?? rx)]);
      }
      return pts;
    });
    for (let r = 0; r < rings.length - 1; r++) {
      for (let i = 0; i < count - (gap ? 1 : 0); i++) {
        const j = (i + 1) % rings[r].length;
        if (gap && j === 0) continue;
        this.quad(rings[r][i], rings[r][j], rings[r + 1][j], rings[r + 1][i], colorHex);
      }
    }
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
    if (this.rawPos.length) {
      const pos2 = new Float32Array(count * 3 + this.rawPos.length);
      const nor2 = new Float32Array(count * 3 + this.rawNor.length);
      const col2 = new Float32Array(count * 3 + this.rawCol.length);
      pos2.set(pos);
      nor2.set(nor);
      col2.set(col);
      pos2.set(this.rawPos, count * 3);
      nor2.set(this.rawNor, count * 3);
      col2.set(this.rawCol, count * 3);
      this.rawPos = [];
      this.rawNor = [];
      this.rawCol = [];
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(pos2, 3));
      geo.setAttribute("normal", new THREE.BufferAttribute(nor2, 3));
      geo.setAttribute("color", new THREE.BufferAttribute(col2, 3));
      return geo;
    }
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
