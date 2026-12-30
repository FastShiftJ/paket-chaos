import * as THREE from 'three';
import { C, INK, Shape } from './toon';
import { rng } from '../sim/world';
import type { House, PlaceId } from '../sim/town';

const WALLS = ['#ffb84d', '#ff8f70', '#7cc8ff', '#ffe27a', '#b59cff', '#8fe0b0', '#ff9ec4'];
const ROOFS = ['#d6452f', '#3f6fd1', '#8a4fd0', '#2f9e8f', '#c9562a'];
const X90 = Math.PI / 2;

/** Schiefes Comic-Haus. Lokal: Front zeigt nach +z, Mitte bei x = z = 0. */
export function house(h: House): Shape {
  const r = rng(h.seed), s = new Shape();
  const alongX = h.front === 0 || h.front === Math.PI;
  const W = (alongX ? h.x1 - h.x0 : h.z1 - h.z0) - 0.5, D = (alongX ? h.z1 - h.z0 : h.x1 - h.x0) - 0.5, H = h.h;
  const wall = WALLS[h.color], roof = ROOFS[Math.floor(r() * ROOFS.length)], trim = C.cream;
  s.box(W, H, D, wall, { p: [0, H / 2, 0] }, 0.25);
  s.box(W + 0.24, 0.5, D + 0.24, '#8d86a8', { p: [0, 0.25, 0] }, 0.08);
  const window = (x: number, y: number, z: number, yaw: number, w = 1.15, t = 1.35) => {
    const n: [number, number] = [Math.sin(yaw), Math.cos(yaw)];
    s.slab(w + 0.3, t + 0.3, 0.14, trim, { p: [x + n[0] * 0.02, y, z + n[1] * 0.02], r: [0, yaw, 0] });
    s.slab(w, t, 0.14, C.glass, { p: [x + n[0] * 0.08, y, z + n[1] * 0.08], r: [0, yaw, 0] });
    s.slab(0.1, t, 0.14, trim, { p: [x + n[0] * 0.11, y, z + n[1] * 0.11], r: [0, yaw, 0] });
  };
  const floors = Math.max(1, Math.floor((H - 1) / 2.6)), cols = Math.max(2, Math.floor(W / 2.7)), doorCol = Math.floor(r() * cols);
  for (let f = 0; f < floors; f++) for (let c = 0; c < cols; c++) {
    const x = ((c + 0.5) / cols - 0.5) * (W - 0.6), y = 1.75 + f * 2.6;
    if (f === 0 && c === doorCol) {
      s.box(1.5, 2.4, 0.16, trim, { p: [x, 1.2, D / 2 + 0.04] }, 0.06).box(1.15, 2.1, 0.16, roof, { p: [x, 1.05, D / 2 + 0.1] }, 0.06).ball(0.09, C.yellow, { p: [x + 0.38, 1.05, D / 2 + 0.22] }, 1);
    } else if (h.style === 2 && f === 0) window(x, 1.55, D / 2, 0, 1.7, 1.7);
    else window(x, y, D / 2, 0);
  }
  for (const side of [-1, 1]) for (let f = 0; f < floors; f++) window(side * W / 2, 1.75 + f * 2.6, r() * 2 - 1, side * X90);
  if (h.style === 0 || h.style === 2) {
    s.gable(W + 0.9, 2.1 + r(), D + 0.9, roof, { p: [0, H - 0.05, 0] });
    s.box(0.7, 1.9, 0.7, '#b5583c', { p: [W * 0.27, H + 1.3, -D * 0.18] }, 0.06).box(0.9, 0.24, 0.9, C.cream, { p: [W * 0.27, H + 2.3, -D * 0.18] }, 0.05);
  } else if (h.style === 1) {
    s.box(W + 0.5, 0.5, D + 0.5, trim, { p: [0, H + 0.1, 0] }, 0.1);
    s.cyl(0.9, 0.9, 1.3, C.wood, { p: [-W * 0.2, H + 1.4, -D * 0.1] }, 10).cyl(0.05, 1.1, 0.7, roof, { p: [-W * 0.2, H + 2.4, -D * 0.1] }, 10);
    s.cyl(0.05, 0.05, 1.8, INK, { p: [W * 0.3, H + 1.2, 0] }, 5).slab(1.1, 0.08, 0.08, INK, { p: [W * 0.3, H + 1.9, 0] });
  } else {
    s.add(new THREE.ConeGeometry(0.75, 1, 4), roof, { p: [0, H + 1.8, 0], r: [0, Math.PI / 4, 0], s: [W + 0.6, 3.8, D + 0.6] });
    s.ball(0.24, C.yellow, { p: [0, H + 3.85, 0] }, 1);
  }
  if (h.style === 2) for (let i = 0; i < 6; i++) s.box(W / 6 - 0.02, 0.14, 1.5, i % 2 ? C.white : roof, { p: [((i + 0.5) / 6 - 0.5) * W, 2.95, D / 2 + 0.65], r: [0.42, 0, 0] }, 0.04);
  // Verbiegen: neigen, bauchig werden, oben breiter
  const lean = (r() - 0.5) * 0.16, bulge = (r() - 0.35) * 0.12, top = (r() - 0.4) * 0.018, twist = (r() - 0.5) * 0.02;
  s.warp(v => {
    const k = 1 + bulge * Math.sin(Math.min(1, v.y / H) * Math.PI) + top * v.y, a = twist * v.y;
    const x = v.x * k, z = v.z * (1 + (k - 1) * 0.5);
    v.x = x * Math.cos(a) + z * Math.sin(a) + lean * v.y; v.z = -x * Math.sin(a) + z * Math.cos(a);
  });
  return s;
}

const torus = (r: number, t: number) => new THREE.TorusGeometry(r, t, 9, 20);

/** Gebäude der Kunden, lokal wie oben; W = Breite der Front, D = Tiefe */
export function landmark(id: PlaceId, W: number, D: number, H: number): Shape {
  const s = new Shape(), f = D / 2;
  if (id === 'depot') {
    s.box(W, H, D, C.orange, { p: [0, H / 2, 0] }, 0.2).box(W + 0.5, 0.6, D + 0.6, C.cream, { p: [0, H, 0] }, 0.12);
    for (const x of [-7, 0, 7]) {
      s.box(5.2, 4.2, 0.2, INK, { p: [x, 2.1, f] }, 0.05);
      for (let i = 0; i < 6; i++) s.box(4.8, 0.56, 0.14, i % 2 ? '#c8cede' : C.metal, { p: [x, (x === 0 ? 2.7 : 0.4) + i * (x === 0 ? 0.27 : 0.66), f + 0.12] }, 0.04);
    }
    // Riesenpaket auf dem Dach
    s.box(4.4, 3.4, 4, C.cardboard, { p: [6.4, H + 2, 0], r: [0, 0.3, 0.06] }, 0.15).box(1, 3.5, 4.1, C.tape, { p: [6.4, H + 2, 0], r: [0, 0.3, 0.06] }, 0.1);
    for (const [x, y, z] of [[-10.2, 0.6, f + 1.2], [-10.4, 1.7, f + 1.1], [10.4, 0.6, f + 1.2]]) s.box(1.3, 1.1, 1.2, C.cardboard, { p: [x, y, z], r: [0, x * 0.1, 0] }, 0.08);
  } else if (id === 'bakery') {
    s.box(W, H, D, '#ffe3ef', { p: [0, H / 2, 0] }, 0.3).box(W + 0.5, 0.7, D + 0.5, C.pink, { p: [0, H, 0] }, 0.2);
    for (let i = 0; i < 9; i++) s.ball(0.5, C.pink, { p: [((i + 0.5) / 9 - 0.5) * W, H - 0.45, f + 0.12], s: [1.4, 1 + (i % 3) * 0.45, 0.5] }, 1);
    for (const x of [-4.3, 4.3]) s.box(3.9, 2.2, 0.16, C.cream, { p: [x, 1.9, f] }, 0.06).box(3.4, 1.8, 0.16, C.glass, { p: [x, 1.9, f + 0.08] }, 0.06);
    s.box(2, 2.9, 0.16, C.woodDark, { p: [0, 1.45, f + 0.02] }, 0.08);
    for (let i = 0; i < 8; i++) s.box(W / 8, 0.16, 1.7, i % 2 ? C.white : C.pink, { p: [((i + 0.5) / 8 - 0.5) * W, 3.5, f + 0.75], r: [0.4, 0, 0] }, 0.04);
    s.add(torus(2.1, 1), '#e0a052', { p: [0, H + 3.2, 0], r: [-0.12, 0, 0.1] }).add(torus(2.1, 0.98), C.pink, { p: [0, H + 3.24, 0.24], r: [-0.12, 0, 0.1], s: [1.02, 1.02, 0.9] });
    const r = rng(3); for (let i = 0; i < 22; i++) { const a = r() * 6.28, q = 1.6 + r() * 1.1; s.box(0.4, 0.14, 0.14, [C.white, C.yellow, C.sky, C.green][i % 4], { p: [Math.cos(a) * q, H + 3.25 + Math.sin(a) * q, 1.02 + (q > 1.7 && q < 2.5 ? 0.12 : -0.1)], r: [0, 0, r() * 3] }, 0.05); }
  } else if (id === 'villa') {
    s.box(W * 0.8, 5.2, D * 0.9, '#b48cff', { p: [0.6, 2.6, 0] }, 0.25).gable(W * 0.8 + 1, 3.2, D * 0.9 + 1, '#5b3fa8', { p: [0.6, 5.1, 0] });
    s.box(3.4, 9, 3.4, '#caa8ff', { p: [-W * 0.33, 4.5, f - 2] }, 0.2).add(new THREE.ConeGeometry(2.7, 4, 8), '#5b3fa8', { p: [-W * 0.33, 11, f - 2] }).ball(0.3, C.yellow, { p: [-W * 0.33, 13.1, f - 2] }, 1);
    const win = (x: number, y: number, z: number, t: number) => s.cyl(0.75, 0.75, 0.16, C.cream, { p: [x, y, z], r: [X90, t, 0] }, 14).cyl(0.55, 0.55, 0.2, '#ffe27a', { p: [x, y, z + 0.04], r: [X90, 0, 0] }, 12);
    win(-W * 0.33, 7, f - 0.28, 0); win(-W * 0.33, 4, f - 0.28, 0); win(3, 3.6, D * 0.45, 0); win(0.4, 4, D * 0.45, 0);
    s.box(1.7, 2.7, 0.2, C.cream, { p: [1.6, 1.35, D * 0.45] }, 0.08).box(1.3, 2.4, 0.2, C.red, { p: [1.6, 1.2, D * 0.45 + 0.07] }, 0.08);
    for (let i = 0; i < 9; i++) if (Math.abs(i - 5.2) > 1) s.box(0.24, 1.1, 0.14, C.white, { p: [-5.4 + i * 1.35, 0.55, f + 0.2], r: [0, 0, ((i * 7) % 5 - 2) * 0.05] }, 0.05);
    s.warp(v => { v.x += Math.sin(v.y * 0.32) * 0.95 + v.y * 0.05; v.z += v.y * 0.03; });
  } else if (id === 'circus') {
    const n = 16, R = 9, seg = (2 * Math.PI) / n;
    for (let i = 0; i < n; i++) {
      const c = i % 2 ? C.white : C.red;
      s.add(new THREE.CylinderGeometry(R, R, 4, 1, 1, false, i * seg, seg), c, { p: [0, 2, 0] });
      s.add(new THREE.CylinderGeometry(0.5, R + 0.9, 5.4, 1, 1, false, i * seg, seg), c, { p: [0, 6.6, 0] });
    }
    s.cyl(0.09, 0.09, 2.6, INK, { p: [0, 10.4, 0] }, 6).box(1.9, 1, 0.1, C.yellow, { p: [1, 11.2, 0], r: [0, 0, -0.08] }, 0.04);
    s.box(3.4, 3.2, 0.5, INK, { p: [0, 1.6, R - 0.15] }, 0.3).box(1.1, 3.4, 0.4, C.yellow, { p: [-1.7, 1.7, R + 0.05], r: [0, 0, 0.18] }, 0.2).box(1.1, 3.4, 0.4, C.yellow, { p: [1.7, 1.7, R + 0.05], r: [0, 0, -0.18] }, 0.2);
    for (const x of [-5.5, 5.5]) s.cyl(0.8, 1.05, 1.1, '#2f8dff', { p: [x, 0.55, R - 0.4] }, 12).ball(0.7, x > 0 ? C.pink : C.yellow, { p: [x, 1.75, R - 0.4] }, 2);
  } else if (id === 'site') {
    s.box(W, 0.6, D, '#a7a2bd', { p: [0, 0.3, 0] }, 0.08);
    for (let y = 0; y < 2; y++) {
      for (const x of [-W / 2 + 0.5, -W / 6, W / 6, W / 2 - 0.5]) for (const z of [-D / 2 + 0.5, D / 2 - 0.5]) s.box(0.6, 3, 0.6, '#c3bfd4', { p: [x, 2 + y * 3.4, z] }, 0.06);
      if (y < 1) s.box(W, 0.45, D, '#b4afc8', { p: [0, 3.7, 0] }, 0.08);
    }
    for (let i = 0; i < 14; i++) s.box(1.15, 0.5, 0.5, i % 3 ? '#d6452f' : '#b93a26', { p: [-W / 2 + 0.9 + (i % 7) * 1.22 + (i > 6 ? 0.5 : 0), 4.2 + Math.floor(i / 7) * 0.54, f - 0.5] }, 0.05);
    // Kran
    s.box(1, 15, 1, C.yellow, { p: [W / 2 - 2, 7.5, -D / 2 + 1.5] }, 0.1).box(14, 0.8, 0.8, C.yellow, { p: [W / 2 - 6, 15, -D / 2 + 1.5] }, 0.1).box(1.8, 1.4, 1.4, '#6b7389', { p: [W / 2 + 0.6, 14.6, -D / 2 + 1.5] }, 0.1);
    for (let i = 0; i < 6; i++) s.box(1.3, 0.16, 0.12, INK, { p: [W / 2 - 2, 2 + i * 2.2, -D / 2 + 2.05], r: [0, 0, i % 2 ? 0.7 : -0.7] }, 0.03);
    s.slab(0.08, 5.4, 0.08, INK, { p: [W / 2 - 11, 12, -D / 2 + 1.5] }).box(1.5, 1.5, 1.5, C.wood, { p: [W / 2 - 11, 8.7, -D / 2 + 1.5], r: [0, 0.4, 0.1] }, 0.1);
    s.add(new THREE.ConeGeometry(1.8, 1.7, 9), '#e8c06a', { p: [-W / 2 - 0.2, 0.85, f + 1.6] });
  } else {
    s.box(W, 4.4, D, '#d8f5ef', { p: [0, 2.2, 0] }, 0.3).box(W + 0.4, 0.5, D + 0.4, C.teal, { p: [0, 4.4, 0] }, 0.12);
    s.ball(4.2, C.teal, { p: [-2, 4.5, -0.6], s: [1, 0.9, 1] }, 2).box(0.7, 3.8, 0.4, INK, { p: [-2, 7, 2.9], r: [-0.62, 0, 0] }, 0.1);
    s.cyl(0.35, 0.45, 5, '#6b7389', { p: [-2.4, 7.6, 1], r: [0.8, 0, 0] }, 10);
    // Riesenkolben mit blubberndem Inhalt
    s.ball(1.9, '#8dff6a', { p: [4.4, 6.4, 0.6] }, 2).cyl(0.65, 0.65, 2.6, C.glass, { p: [4.4, 8.9, 0.6] }, 12).cyl(0.85, 0.85, 0.3, C.white, { p: [4.4, 10.2, 0.6] }, 12);
    s.ball(0.5, '#c9ffb5', { p: [3.5, 7, 1.9] }, 1).ball(0.35, '#c9ffb5', { p: [5, 6.2, 2.3] }, 1);
    for (const x of [-4.4, 4.4]) s.box(3, 1.7, 0.16, C.white, { p: [x, 2.3, f] }, 0.06).box(2.6, 1.3, 0.16, '#b7ff9e', { p: [x, 2.3, f + 0.08] }, 0.06);
    s.box(2.3, 3, 0.2, INK, { p: [0, 1.5, f + 0.02] }, 0.08);
    for (let i = 0; i < 4; i++) s.box(1.9, 0.36, 0.12, i % 2 ? C.yellow : INK, { p: [0, 0.5 + i * 0.66, f + 0.12], r: [0, 0, 0.25] }, 0.04);
  }
  return s;
}

/** Kunde: Bohnenfigur mit Hut. Blick nach +z, Füße bei y = 0 */
export function client(id: PlaceId): Shape {
  const s = new Shape(), c = { depot: C.orange, bakery: C.white, villa: '#9b6bff', circus: C.red, site: '#2f8dff', lab: C.white }[id];
  s.ball(0.55, c, { p: [0, 0.72, 0], s: [1, 1.25, 0.9] }).ball(0.42, '#ffcf9e', { p: [0, 1.62, 0.02] });
  for (const x of [-1, 1]) {
    s.ball(0.13, C.white, { p: [x * 0.16, 1.7, 0.36] }, 1).ball(0.065, INK, { p: [x * 0.15, 1.7, 0.47] }, 1);
    s.box(0.16, 0.62, 0.16, c, { p: [x * 0.62, 1.12, 0], r: [0, 0, x * -2.5] }, 0.07).ball(0.13, '#ffcf9e', { p: [x * 0.82, 1.42, 0] }, 1);
    s.box(0.24, 0.24, 0.4, INK, { p: [x * 0.22, 0.1, 0.05] }, 0.08);
  }
  s.ball(0.09, '#ff9b7a', { p: [0, 1.58, 0.43] }, 1).box(0.22, 0.06, 0.05, INK, { p: [0, 1.42, 0.38] }, 0.02);
  if (id === 'bakery') s.cyl(0.4, 0.33, 0.35, C.white, { p: [0, 2.08, 0] }, 12).ball(0.46, C.white, { p: [0, 2.36, 0], s: [1, 0.6, 1] }, 1);
  else if (id === 'villa') s.ball(0.46, '#d9d5e6', { p: [0, 1.84, -0.1], s: [1, 0.8, 1] }, 1).ball(0.25, '#d9d5e6', { p: [0, 2.25, -0.12] }, 1);
  else if (id === 'circus') s.cyl(0.52, 0.52, 0.07, INK, { p: [0, 1.96, 0] }, 14).cyl(0.36, 0.32, 0.55, INK, { p: [0, 2.24, 0] }, 14).cyl(0.35, 0.34, 0.12, C.yellow, { p: [0, 2.05, 0], s: [1.03, 1, 1.03] }, 14);
  else if (id === 'site') s.ball(0.47, C.yellow, { p: [0, 1.84, 0], s: [1, 0.75, 1] }, 2).cyl(0.56, 0.56, 0.07, C.yellow, { p: [0, 1.84, 0.06] }, 14);
  else if (id === 'lab') for (let i = 0; i < 7; i++) s.add(new THREE.ConeGeometry(0.13, 0.55, 5), '#8dff6a', { p: [Math.sin((i - 3) * 0.5) * 0.36, 1.98 + Math.cos((i - 3) * 0.5) * 0.14, -0.08], r: [0, 0, -(i - 3) * 0.42] });
  else s.cyl(0.45, 0.45, 0.24, C.orangeDark, { p: [0, 2, 0] }, 14).box(0.5, 0.06, 0.34, C.orangeDark, { p: [0, 1.92, 0.44] }, 0.03);
  return s;
}

export function goose(): Shape {
  const s = new Shape();
  s.ball(0.36, C.white, { p: [0, 0.52, -0.05], s: [0.85, 0.8, 1.25] }, 2).cyl(0.085, 0.12, 0.6, C.white, { p: [0, 0.94, 0.3], r: [0.12, 0, 0] }, 8).ball(0.17, C.white, { p: [0, 1.26, 0.36] }, 1);
  s.add(new THREE.ConeGeometry(0.1, 0.3, 6), C.orange, { p: [0, 1.23, 0.62], r: [X90, 0, 0] });
  s.add(new THREE.ConeGeometry(0.16, 0.34, 5), C.white, { p: [0, 0.68, -0.55], r: [-2.1, 0, 0] });
  for (const x of [-1, 1]) s.ball(0.045, INK, { p: [x * 0.13, 1.31, 0.45] }, 0).box(0.1, 0.36, 0.52, '#e6e2f0', { p: [x * 0.32, 0.56, -0.06], r: [0, 0, x * 0.18] }, 0.05).cyl(0.035, 0.035, 0.3, C.orange, { p: [x * 0.12, 0.15, 0] }, 5).box(0.16, 0.05, 0.24, C.orange, { p: [x * 0.12, 0.03, 0.06] }, 0.02);
  return s;
}
