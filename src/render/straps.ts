import * as THREE from 'three';
import { INK } from './toon';
import { BED } from '../sim/tuning';
import type { PackageManager } from '../sim/packages';

const N = 15, HALF = BED.halfWidth + 0.13, WALL = BED.floorY + BED.wallHeight + 0.05;
const ROWS = [[], [-0.55], [-0.2, -1.1], [0.15, -0.65, -1.45]];

/** Spanngurte: Bänder, die sich straff über die Ladung legen */
export class Straps {
  readonly root = new THREE.Group();
  private rows: { z: number; y: Float32Array; band: THREE.BufferGeometry; edge: THREE.BufferGeometry }[] = [];
  private q = new THREE.Quaternion(); private m = new THREE.Matrix4();

  setLevel(level: number) {
    this.dispose(); this.root.clear();
    this.rows = ROWS[level].map(z => {
      const make = (color: string) => {
        const g = new THREE.BufferGeometry(), idx: number[] = [];
        g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 6), 3));
        for (let i = 0; i < N - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
        g.setIndex(idx);
        const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide })); mesh.frustumCulled = false; this.root.add(mesh); return g;
      };
      return { z, y: new Float32Array(N).fill(WALL), edge: make(INK), band: make('#ffe23a') };
    });
  }
  dispose() { this.root.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); } }); }

  update(packages: PackageManager, van: THREE.Quaternion, dt: number) {
    if (!this.rows.length) return;
    this.q.copy(van).invert();
    const boxes = packages.list.filter(p => p.state === 'loaded' && p.offTime === 0).map(p => {
      const e = this.m.makeRotationFromQuaternion(this.q.clone().multiply(p.tracked.cur.q)).elements, s = p.spec.size, c = packages.local(p);
      const ext = (r: number) => (Math.abs(e[r]) * s.x + Math.abs(e[r + 4]) * s.y + Math.abs(e[r + 8]) * s.z) / 2;
      return { x: c.x, z: c.z, hx: ext(0), hz: ext(2), top: c.y + ext(1) + 0.03 };
    }).filter(b => b.top < 2.4);
    const X = (i: number) => (i / (N - 1) * 2 - 1) * HALF;
    for (const row of this.rows) {
      const h = Array.from({ length: N }, (_, i) => {
        let y = WALL; if (i > 0 && i < N - 1) for (const b of boxes) if (Math.abs(X(i) - b.x) < b.hx + 0.02 && Math.abs(row.z - b.z) < b.hz + 0.06) y = Math.max(y, b.top);
        return y;
      });
      // straff gezogen: obere konvexe Hülle der Stützpunkte
      const hull: number[] = [];
      for (let i = 0; i < N; i++) { while (hull.length > 1) { const a = hull[hull.length - 2], b = hull[hull.length - 1]; if ((h[b] - h[a]) * (i - a) <= (h[i] - h[a]) * (b - a)) hull.pop(); else break; } hull.push(i); }
      let k = 0;
      for (let i = 0; i < N; i++) {
        while (k < hull.length - 2 && hull[k + 1] < i) k++;
        const a = hull[k], b = hull[Math.min(k + 1, hull.length - 1)], y = a === b ? h[a] : h[a] + (h[b] - h[a]) * (i - a) / (b - a);
        row.y[i] += (y - row.y[i]) * (y > row.y[i] ? 1 : 1 - Math.exp(-14 * dt));
      }
      for (const [g, w, up] of [[row.edge, 0.085, 0], [row.band, 0.05, 0.014]] as const) {
        const p = g.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < N; i++) { p.setXYZ(i * 2, X(i), row.y[i] + up, row.z - w); p.setXYZ(i * 2 + 1, X(i), row.y[i] + up, row.z + w); }
        p.needsUpdate = true;
      }
    }
  }
}
