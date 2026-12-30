import * as THREE from 'three';
import { C, INK, Shape, Spring, toonObject } from './toon';
import type { Package } from '../sim/packages';
import { PACKAGES, PackageKind } from '../sim/tuning';

const cache = new Map<string, THREE.BufferGeometry>();

function build(kind: PackageKind, broken: boolean) {
  const key = kind + broken;
  const hit = cache.get(key);
  if (hit) return hit;
  const { x, y, z } = PACKAGES[kind].size, s = new Shape();
  const o = 0.012;
  if (kind === 'normal') {
    s.box(x, y, z, C.cardboard, {}, 0.05);
    s.box(0.16, y + o * 2, z + o * 2, C.tape, {}, 0.05);
    s.box(0.2, 0.15, 0.03, C.white, { p: [0.22, 0.08, z / 2] }, 0.01);
    s.box(0.2, 0.15, 0.03, C.white, { p: [-0.22, 0.08, -z / 2] }, 0.01);
    s.box(0.03, 0.18, 0.22, C.orange, { p: [x / 2, 0, 0.12] }, 0.01);
    s.box(0.03, 0.18, 0.22, C.orange, { p: [-x / 2, 0, -0.12] }, 0.01);
  } else if (kind === 'fragile') {
    s.box(x, y, z, '#dff4ff', {}, 0.05);
    s.box(x + o * 2, 0.13, z + o * 2, C.red, { p: [0, y * 0.3, 0] }, 0.03);
    s.box(x + o * 2, 0.13, z + o * 2, C.red, { p: [0, -y * 0.36, 0] }, 0.03);
    // Weinglas-Symbol auf allen vier Seiten und Schleife oben
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2, dx = Math.sin(a), dz = Math.cos(a), r = x / 2 + 0.006;
      s.cyl(0.11, 0.03, 0.15, C.red, { p: [dx * r, 0.03, dz * r], r: [0, a, 0], s: [1, 1, 0.16] }, 10);
      s.box(0.035, 0.12, 0.03, C.red, { p: [dx * r, -0.08, dz * r], r: [0, a, 0] }, 0.01);
      s.box(0.15, 0.03, 0.03, C.red, { p: [dx * r, -0.14, dz * r], r: [0, a, 0] }, 0.01);
    }
    s.ball(0.09, C.red, { p: [0.09, y / 2 + 0.03, 0], s: [1.3, 0.6, 0.8] }, 1);
    s.ball(0.09, C.red, { p: [-0.09, y / 2 + 0.03, 0], s: [1.3, 0.6, 0.8] }, 1);
  } else if (kind === 'heavy') {
    s.box(x, y, z, C.metalDark, {}, 0.07);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) s.box(0.17, y + 0.03, 0.17, C.metal, { p: [sx * (x / 2 - 0.075), 0, sz * (z / 2 - 0.075)] }, 0.03);
    s.box(0.44, 0.09, 0.09, C.yellow, { p: [0, y / 2 + 0.09, 0] }, 0.04);
    for (const sx of [-1, 1]) s.box(0.09, 0.13, 0.09, C.yellow, { p: [sx * 0.2, y / 2 + 0.04, 0] }, 0.03);
    // Gewichtssymbol
    for (const sz of [-1, 1]) {
      s.cyl(0.1, 0.17, 0.22, C.yellow, { p: [0, -0.05, sz * (z / 2)], s: [1, 1, 0.16] }, 4);
      s.cyl(0.05, 0.05, 0.06, C.yellow, { p: [0, 0.12, sz * (z / 2)], r: [Math.PI / 2, 0, 0], s: [1, 1, 1] }, 10);
    }
  } else if (kind === 'ticking') {
    // Dynamitstangen, gelbe Gurte, Wecker obendrauf und an den Seiten
    for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) s.cyl(0.095, 0.095, x, i % 2 ? '#e8352a' : '#ff5a48', { p: [0, -y / 2 + 0.11 + j * 0.2, -z / 2 + 0.115 + i * 0.15], r: [0, 0, Math.PI / 2] }, 8);
    for (const e of [-1, 1]) s.box(0.1, y + 0.02, z + 0.02, C.yellow, { p: [e * 0.2, 0, 0] }, 0.03);
    s.cyl(0.24, 0.24, 0.1, INK, { p: [0, y / 2 + 0.03, 0] }, 16).cyl(0.2, 0.2, 0.12, C.white, { p: [0, y / 2 + 0.04, 0] }, 16);
    s.box(0.04, 0.03, 0.17, INK, { p: [0, y / 2 + 0.11, -0.07] }, 0.01).box(0.13, 0.03, 0.04, C.red, { p: [0.05, y / 2 + 0.11, 0] }, 0.01);
    for (const e of [-1, 1]) {
      s.ball(0.09, C.yellow, { p: [e * 0.17, y / 2 + 0.07, 0.2] }, 1);
      s.cyl(0.2, 0.2, 0.05, INK, { p: [0, 0.02, e * z / 2], r: [Math.PI / 2, 0, 0] }, 14).cyl(0.16, 0.16, 0.08, C.white, { p: [0, 0.02, e * z / 2], r: [Math.PI / 2, 0, 0] }, 14).box(0.03, 0.13, 0.09, INK, { p: [0, 0.07, e * z / 2] }, 0.01);
    }
  } else {
    s.box(x, y, z, C.pink, {}, 0.17);
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2, dx = Math.sin(a), dz = Math.cos(a), r = x / 2 - 0.005;
      for (const e of [-1, 1]) {
        s.ball(0.095, C.white, { p: [dx * r + dz * 0.12 * e, 0.1, dz * r - dx * 0.12 * e], r: [0, a, 0], s: [1, 1.15, 0.45] }, 2);
        s.ball(0.045, INK, { p: [dx * (r + 0.035) + dz * 0.11 * e, 0.1, dz * (r + 0.035) - dx * 0.11 * e], r: [0, a, 0], s: [1, 1.1, 0.5] }, 1);
      }
      s.box(0.2, 0.055, 0.03, INK, { p: [dx * r, -0.1, dz * r], r: [0, a, 0] }, 0.02);
    }
    // Gesicht auch oben, damit man es aus der Verfolgerkamera sieht
    for (const e of [-1, 1]) {
      s.ball(0.095, C.white, { p: [e * 0.13, y / 2 - 0.005, 0.05], s: [1, 0.45, 1.15] }, 2);
      s.ball(0.045, INK, { p: [e * 0.12, y / 2 + 0.03, 0.04], s: [1, 0.5, 1.1] }, 1);
    }
    s.box(0.2, 0.03, 0.055, INK, { p: [0, y / 2, -0.13] }, 0.02);
  }
  if (broken) {
    // Zerstört: Pflaster kreuz und quer
    s.box(0.55, 0.12, 0.03, C.tape, { p: [0, 0.02, z / 2 + 0.015], r: [0, 0, 0.7] }, 0.01);
    s.box(0.55, 0.12, 0.03, C.tape, { p: [0, 0.02, z / 2 + 0.02], r: [0, 0, -0.7] }, 0.01);
    s.box(0.55, 0.03, 0.12, C.tape, { p: [0, y / 2 + 0.015, 0], r: [0, 0.7, 0] }, 0.01);
    s.box(0.55, 0.03, 0.12, C.tape, { p: [0, y / 2 + 0.02, 0], r: [0, -0.7, 0] }, 0.01);
    s.box(0.03, 0.12, 0.5, C.tape, { p: [x / 2 + 0.015, 0, 0], r: [0.7, 0, 0] }, 0.01);
    s.box(0.03, 0.12, 0.5, C.tape, { p: [x / 2 + 0.02, 0, 0], r: [-0.7, 0, 0] }, 0.01);
    const g = s.merge();
    // Karton verbeulen: Ecken reproduzierbar eindrücken
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const px = p.getX(i), py = p.getY(i), pz = p.getZ(i);
      const d = 0.09 * Math.sin(px * 9 + pz * 7) * (py > 0 ? 1.4 : 0.3);
      p.setXYZ(i, px + 0.07 * Math.sin(py * 8 + pz * 5), py * (py > 0 ? 0.8 : 1) + d, pz + 0.06 * Math.sin(py * 9 + px * 6));
    }
    g.computeVertexNormals();
    cache.set(key, g);
    return g;
  }
  const g = s.merge();
  cache.set(key, g);
  return g;
}

export class PackageView {
  readonly root = new THREE.Group();
  private body: THREE.Group;
  private spring = new Spring(5, 0.18);
  private broken = false;
  private seen = 0;
  private beat = 0;

  constructor(readonly pkg: Package) {
    this.body = toonObject(build(pkg.spec.kind, false));
    this.root.add(this.body);
  }
  update(alpha: number, dt: number) {
    const p = this.pkg;
    p.tracked.lerp(alpha, this.root.position, this.root.quaternion);
    this.root.visible = p.state !== 'delivered' && p.state !== 'gone' && !(p.state === 'flying' && p.delay > 0 && p.t === 0 && p.tracked.cur.p.y > 5);
    if (p.broken !== this.broken) {
      this.broken = p.broken;
      this.root.remove(this.body);
      this.body = toonObject(build(p.spec.kind, this.broken));
      this.root.add(this.body);
    }
    // Tickt sichtbar, zum Schluss immer hektischer
    if (p.fuse !== null && p.state !== 'flying') {
      const beat = Math.floor(p.fuse * (p.fuse < 5 ? 4 : p.fuse < 12 ? 2 : 1));
      if (beat !== this.beat) { this.beat = beat; this.spring.v += p.fuse < 12 ? 4.5 : 2.2; }
    }
    if (p.dest) this.root.scale.setScalar(1 - 0.75 * p.t * p.t);
    if (p.squash > this.seen) this.spring.v -= p.squash * (p.spec.kind === 'heavy' ? 1.6 : p.spec.kind === 'bouncy' ? 9 : 5);
    p.squash *= Math.exp(-14 * dt); if (p.squash < 0.05) p.squash = 0;
    this.seen = p.squash;
    const q = THREE.MathUtils.clamp(this.spring.step(0, dt), -0.35, 0.35);
    this.body.scale.set(1 - q * 0.5, 1 + q, 1 - q * 0.5);
    // beim Stauchen unten bleiben statt im Bett zu schweben
    this.body.position.y = (q * p.spec.size.y) / 2;
  }
}
