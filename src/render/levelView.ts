import * as THREE from 'three';
import { C, INK, Shape, ToonInstances, groundMesh, scatter, toonObject } from './toon';
import type { Level, PropKind } from '../sim/level';
import type { Prop } from '../sim/props';
import { rng } from '../sim/world';

export function buffer(pos: number[], nor: number[]) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return g;
}
export function rects(list: { x0: number; z0: number; x1: number; z1: number }[], grow = 0) {
  const pos: number[] = [], nor: number[] = [];
  for (const r of list) {
    const a = r.x0 - grow, b = r.x1 + grow, c = r.z0 - grow, d = r.z1 + grow;
    pos.push(a, 0, c, a, 0, d, b, 0, c, b, 0, c, a, 0, d, b, 0, d);
    for (let k = 0; k < 6; k++) nor.push(0, 1, 0);
  }
  return buffer(pos, nor);
}
/** Unregelmäßiger Fleck mit sternförmigem Rand */
export function blobs(list: { x: number; z: number; r: number }[], scale: number, seed: number, jag: number) {
  const pos: number[] = [], nor: number[] = [];
  list.forEach((b, j) => {
    const r = rng(seed + j * 13), N = 13, rad: number[] = [];
    for (let i = 0; i < N; i++) rad.push(b.r * scale * (1 + (r() - 0.5) * jag));
    for (let i = 0; i < N; i++) {
      const a0 = (i / N) * Math.PI * 2, a1 = ((i + 1) / N) * Math.PI * 2, r1 = rad[(i + 1) % N];
      pos.push(b.x, 0, b.z, b.x + Math.sin(a0) * rad[i], 0, b.z + Math.cos(a0) * rad[i], b.x + Math.sin(a1) * r1, 0, b.z + Math.cos(a1) * r1);
      for (let k = 0; k < 3; k++) nor.push(0, 1, 0);
    }
  });
  return buffer(pos, nor);
}

export function signTexture(text: string, aspect = 9.66) {
  const c = document.createElement('canvas'); c.width = Math.round(106 * aspect); c.height = 106;
  const g = c.getContext('2d')!;
  g.font = '96px Bangers, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineJoin = 'round'; g.lineWidth = 16; g.strokeStyle = INK; g.fillStyle = C.white;
  g.letterSpacing = '6px';
  g.strokeText(text, c.width / 2, 58, c.width - 24); g.fillText(text, c.width / 2, 58, c.width - 24);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}


/** Was Teststrecke und Stadt gemeinsam haben: Boden malen, Rampen, Bäume, Kulisse, Requisiten */
export abstract class LevelView {
  private order = 0;
  private propSets: { props: Prop[]; inst: ToonInstances }[] = [];

  constructor(protected scene: THREE.Scene, protected level: Level, props: Prop[]) {
    this.extrusions(); this.trees(); this.backdrop(); this.solids();
    this.buildProps(props);
  }

  /** Nächste Farbschicht auf den Boden malen */
  protected paint(g: THREE.BufferGeometry, color: string) { this.scene.add(groundMesh(g, color, this.order++)); }
  protected paintPotholes() {
    const t = this.level, add = (g: THREE.BufferGeometry, c: string) => this.paint(g, c);
    // Schlaglöcher: Tuscherand, Bruchkante, Tiefe
    add(blobs(t.potholes, 1.2, 21, 0.5), INK);
    add(blobs(t.potholes, 1.04, 21, 0.45), '#8d88a6');
    add(blobs(t.potholes, 0.86, 21, 0.4), INK);
    add(blobs(t.potholes.map(p => ({ ...p, x: p.x + 0.09, z: p.z + 0.09 })), 0.68, 21, 0.35), '#3a3148');
  }

  private extrusions() {
    for (const e of this.level.extrusions) {
      const s = new Shape(), hw = e.width / 2, P = e.profile;
      const color = e.kind === 'ramp' ? C.wood : e.kind === 'bridge' ? '#8b86a8' : C.yellow;
      const alt = e.kind === 'ramp' ? '#e8b36c' : e.kind === 'bridge' ? '#7d789a' : e.kind === 'waves' ? '#ffdf6b' : INK;
      // geschlossener Körper: Deckfläche in Streifen, Seiten, Stirnflächen
      const solid = (from: number, to: number, x0: number, x1: number, col: string) => {
        const pos: number[] = [];
        const quad = (a: number[], b: number[], c: number[], d: number[]) => pos.push(...a, ...b, ...c, ...a, ...c, ...d);
        for (let i = from; i < to; i++) {
          const [d0, h0] = P[i], [d1, h1] = P[i + 1];
          quad([x0, h0, d0], [x0, h1, d1], [x1, h1, d1], [x1, h0, d0]);
          quad([x1, 0, d0], [x1, h0, d0], [x1, h1, d1], [x1, 0, d1]);
          quad([x0, 0, d1], [x0, h1, d1], [x0, h0, d0], [x0, 0, d0]);
        }
        const [da, ha] = P[from], [db, hb] = P[to];
        quad([x1, 0, db], [x1, hb, db], [x0, hb, db], [x0, 0, db]);
        quad([x0, 0, da], [x0, ha, da], [x1, ha, da], [x1, 0, da]);
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        g.computeVertexNormals();
        s.add(g, col);
      };
      if (e.kind === 'waves') for (let i = 0; i < 6; i++) solid(i * 8, i * 8 + 8, -hw, hw, i % 2 ? alt : color);
      else if (e.kind === 'bump') { const n = 10; for (let i = 0; i < n; i++) solid(0, P.length - 1, -hw + (i * e.width) / n, -hw + ((i + 1) * e.width) / n, i % 2 ? alt : color); }
      else if (e.kind === 'ramp') { const n = 6; for (let i = 0; i < n; i++) solid(0, P.length - 1, -hw + (i * e.width) / n, -hw + ((i + 1) * e.width) / n, i % 2 ? alt : color); }
      else {
        solid(0, P.length - 1, -hw, hw, color);
        if (this.level.name === 'town') {
          // Fahrbahn und dunkler Brückenbogen
          s.add(new THREE.CylinderGeometry(4.6, 4.6, e.width + 0.12, 18, 1, false, 0, Math.PI), '#2b2340', { r: [0, 0, Math.PI / 2], s: [0.26, 1, 1] });
        } else for (const sx of [-1, 1]) for (let i = 2; i < P.length - 2; i += 2) {
          s.box(0.24, 0.7, 0.24, C.orange, { p: [sx * (hw - 0.15), P[i][1] + 0.3, P[i][0]] }, 0.05);
        }
      }
      if (e.kind === 'ramp') {
        // Pfeile auf der Schanze
        for (let k = 0; k < 2; k++) for (const sx of [-1, 1]) {
          const d = -2.4 + k * 2, i = P.findIndex(p => p[0] > d), a = P[i - 1], b = P[i], f = (d - a[0]) / (b[0] - a[0]);
          s.box(0.34, 0.05, 1.3, C.red, { p: [sx * 0.42, a[1] + (b[1] - a[1]) * f + 0.05, d], r: [-Math.atan2(b[1] - a[1], b[0] - a[0]), -sx * 0.75, 0] }, 0.02);
        }
      }
      const obj = toonObject(s.merge());
      obj.position.set(e.x, 0, e.z); obj.rotation.y = e.yaw;
      this.scene.add(obj);
    }
  }

  private trees() {
    const t = this.level, scene = this.scene, q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
    const leaf = new THREE.SphereGeometry(1, 12, 9);
    const kinds = [
      new Shape().cyl(0.26, 0.4, 2, C.woodDark, { p: [0, 1, 0] }, 8).add(leaf, C.greenDark, { p: [0, 3, 0], s: 1.55 }).ball(1.1, '#57bd3f', { p: [0.75, 3.9, 0.3] }, 1).ball(0.95, C.greenDark, { p: [-0.9, 3.7, -0.3] }, 1),
      new Shape().cyl(0.24, 0.36, 1.6, C.woodDark, { p: [0, 0.8, 0] }, 8).cyl(0.02, 1.7, 2.1, C.greenDark, { p: [0, 2.2, 0] }, 9).cyl(0.02, 1.35, 1.9, '#4cb241', { p: [0, 3.4, 0] }, 9).cyl(0.02, 0.95, 1.6, '#57c244', { p: [0, 4.5, 0] }, 9),
      new Shape().cyl(0.22, 0.32, 2.4, C.woodDark, { p: [0, 1.2, 0] }, 8).add(leaf, C.orange, { p: [0, 3.5, 0], s: [1.5, 1.87, 1.5] }).ball(0.9, C.yellow, { p: [0.6, 4.3, 0.5] }, 1),
    ];
    kinds.forEach((shape, k) => {
      const list = t.trees.filter(x => x.kind === k);
      scatter(scene, shape.merge(), list.map(tr => new THREE.Matrix4().compose(new THREE.Vector3(tr.x, 0, tr.z), q.setFromAxisAngle(up, tr.x * 3), new THREE.Vector3(tr.scale, tr.scale, tr.scale))));
    });
  }

  private backdrop() {
    const scene = this.scene, B = this.level.bounds;
    // Hügel und Wolken als Kulisse
    const r = rng(9), hills = new Shape();
    for (let i = 0; i < 22; i++) {
      const a = (i / 22) * Math.PI * 2, d = 1 + r() * 0.16, s = 20 + r() * 18;
      hills.ball(1, i % 2 ? '#58b954' : '#7ad05c', { p: [Math.cos(a) * d * (B.x + 72), -4, Math.sin(a) * d * (B.z + 72)], s: [s * 1.7, s * 0.62, s] }, 3);
    }
    // Unterkante plattdrücken: Der Boden hat keine Tiefe, sonst schaut die Kugel durch
    hills.warp(v => { if (v.y < 0) v.y = 0; });
    const hillObj = toonObject(hills.merge(), false);
    (hillObj.children[0] as THREE.Mesh).receiveShadow = false;
    scene.add(hillObj);
    const clouds = new Shape();
    for (let i = 0; i < 11; i++) {
      const a = r() * Math.PI * 2, d = 150 + r() * 60, x = Math.cos(a) * d, z = Math.sin(a) * d, y = 46 + r() * 22, s = 5 + r() * 4;
      clouds.ball(s, C.white, { p: [x, y, z], s: [1.5, 0.75, 1] }).ball(s * 0.75, C.white, { p: [x + s * 1.2, y - s * 0.15, z] }).ball(s * 0.65, C.white, { p: [x - s * 1.25, y - s * 0.1, z + 1] });
    }
    const cloudObj = toonObject(clouds.merge(), false);
    (cloudObj.children[0] as THREE.Mesh).receiveShadow = false;
    scene.add(cloudObj);
  }

  private solids() {
    const s = new Shape();
    for (const b of this.level.solids) if (b.color) {
      const one = new Shape().box(b.hx * 2, b.hy * 2, b.hz * 2, b.color, { r: [0, 0, b.rz ?? 0] }, 0.08);
      s.append(one, b.x, b.y, b.z, b.ry ?? 0);
    }
    if (!s.empty) this.scene.add(toonObject(s.merge()));
  }

  private buildProps(props: Prop[]) {
    const bar = new Shape();
    bar.box(1.6, 0.32, 0.1, C.white, { p: [0, 0.26, 0] }, 0.04);
    for (let i = 0; i < 4; i++) bar.box(0.2, 0.325, 0.12, C.red, { p: [-0.6 + i * 0.4, 0.26, 0] }, 0.02);
    for (const s of [-1, 1]) {
      bar.box(0.1, 0.8, 0.1, C.metalDark, { p: [s * 0.6, -0.08, 0] }, 0.03);
      bar.box(0.14, 0.1, 0.5, C.metalDark, { p: [s * 0.6, -0.45, 0] }, 0.03);
      bar.ball(0.11, C.yellow, { p: [s * 0.6, 0.5, 0] }, 1);
    }
    const shapes: Record<PropKind, () => Shape[]> = {
      cone: () => [new Shape().box(0.56, 0.1, 0.56, C.orangeDark, { p: [0, -0.31, 0] }, 0.04).cyl(0.05, 0.22, 0.66, C.orange, { p: [0, 0.05, 0] }, 12).cyl(0.115, 0.165, 0.18, C.white, { p: [0, 0.08, 0], s: [1.07, 1, 1.07] }, 12)],
      barrier: () => [bar],
      lamp: () => [new Shape().cyl(0.26, 0.34, 0.24, '#3b3550', { p: [0, -1.78, 0] }, 10).cyl(0.07, 0.09, 3.5, '#3b3550', { p: [0, 0, 0] }, 8).ball(0.3, '#fff3a8', { p: [0, 1.92, 0] }, 2).cyl(0.1, 0.34, 0.16, '#3b3550', { p: [0, 2.16, 0] }, 10)],
      bin: () => [new Shape().cyl(0.33, 0.28, 0.84, '#2fae9d', { p: [0, -0.08, 0] }, 12).cyl(0.37, 0.37, 0.1, '#1d8577', { p: [0, 0.38, 0] }, 12).cyl(0.08, 0.08, 0.1, '#1d8577', { p: [0, 0.46, 0] }, 8)],
      car: () => ['#2f8dff', '#ff5fa2', '#ffd02e', '#6fd143'].map(c => {
        const s = new Shape().box(1.7, 0.56, 3.7, c, { p: [0, -0.16, 0] }, 0.2).box(1.44, 0.56, 1.9, c, { p: [0, 0.38, -0.1] }, 0.2)
          .box(1.2, 0.36, 0.08, C.glass, { p: [0, 0.38, 0.84] }, 0.03).box(1.2, 0.36, 0.08, C.glass, { p: [0, 0.38, -1.04] }, 0.03);
        for (const x of [-1, 1]) {
          s.box(0.06, 0.34, 1.4, C.glass, { p: [x * 0.72, 0.38, -0.1] }, 0.02).cyl(0.17, 0.17, 0.1, C.cream, { p: [x * 0.56, -0.08, 1.84], r: [Math.PI / 2, 0, 0] }, 10).slab(0.3, 0.14, 0.08, C.red, { p: [x * 0.58, -0.06, -1.85] });
          for (const z of [-1.15, 1.15]) s.cyl(0.33, 0.33, 0.26, '#2c2838', { p: [x * 0.78, -0.39, z], r: [0, 0, Math.PI / 2] }, 12).cyl(0.17, 0.17, 0.3, C.cream, { p: [x * 0.78, -0.39, z], r: [0, 0, Math.PI / 2] }, 8);
        }
        return s;
      }),
    };
    for (const kind of Object.keys(shapes) as PropKind[]) {
      const all = props.filter(p => p.def.kind === kind); if (!all.length) continue;
      const models = shapes[kind]();
      models.forEach((shape, k) => {
        const list = all.filter((_, i) => i % models.length === k);
        if (list.length) this.propSets.push({ props: list, inst: new ToonInstances(this.scene, shape.merge(), list.length) });
      });
    }
  }

  private m = new THREE.Matrix4();
  private p = new THREE.Vector3();
  private q = new THREE.Quaternion();
  private one = new THREE.Vector3(1, 1, 1);
  private frustum = new THREE.Frustum();
  private ball = new THREE.Sphere(new THREE.Vector3(), 9);
  /** Kamera, für die gezeichnet wird; ohne sie bleibt alles sichtbar */
  eye: THREE.Camera | null = null;
  update(alpha: number, _dt: number, _time: number) {
    if (this.eye) { this.eye.updateMatrixWorld(); this.frustum.setFromProjectionMatrix(this.m.multiplyMatrices(this.eye.projectionMatrix, this.eye.matrixWorldInverse)); }
    for (const { props, inst } of this.propSets) {
      let n = 0;
      for (const pr of props) {
        pr.tracked.lerp(alpha, this.p, this.q);
        // großzügiger Radius, damit Schatten vom Bildrand nicht aufploppen
        this.ball.center.copy(this.p); if (this.eye && !this.frustum.intersectsSphere(this.ball)) continue;
        inst.set(n++, this.m.compose(this.p, this.q, this.one));
      }
      inst.count = n;
      inst.commit();
    }
  }
}
