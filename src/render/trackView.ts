import * as THREE from 'three';
import { C, INK, Shape, ToonInstances, groundMesh, toonObject } from './toon';
import { BOUNDS, ROAD_WIDTH, Track } from '../sim/track';
import type { Prop } from '../sim/props';
import { rng } from '../sim/world';

/** Band entlang der Strecke, seitlich versetzt; optional gestrichelt */
function strip(track: Track, inner: number, outer: number, dash?: (i: number) => boolean) {
  const pos: number[] = [], nor: number[] = [], n = track.path.length;
  const pt = (i: number, off: number) => { const p = track.path[i % n]; return [p.x - Math.cos(p.yaw) * off, 0, p.z + Math.sin(p.yaw) * off]; };
  for (let i = 0; i < n; i++) {
    if (dash && !dash(i)) continue;
    const a = pt(i, inner), b = pt(i, outer), c = pt(i + 1, inner), d = pt(i + 1, outer);
    pos.push(...a, ...b, ...c, ...b, ...d, ...c);
    for (let k = 0; k < 6; k++) nor.push(0, 1, 0);
  }
  return buffer(pos, nor);
}
function buffer(pos: number[], nor: number[]) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return g;
}
function rects(list: { x0: number; z0: number; x1: number; z1: number }[], grow = 0) {
  const pos: number[] = [], nor: number[] = [];
  for (const r of list) {
    const a = r.x0 - grow, b = r.x1 + grow, c = r.z0 - grow, d = r.z1 + grow;
    pos.push(a, 0, c, a, 0, d, b, 0, c, b, 0, c, a, 0, d, b, 0, d);
    for (let k = 0; k < 6; k++) nor.push(0, 1, 0);
  }
  return buffer(pos, nor);
}
/** Unregelmäßiger Fleck mit sternförmigem Rand */
function blobs(list: { x: number; z: number; r: number }[], scale: number, seed: number, jag: number) {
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

export class TrackView {
  private cones: ToonInstances;
  private barriers: ToonInstances;
  private coneProps: Prop[];
  private barrierProps: Prop[];

  constructor(scene: THREE.Scene, private track: Track, props: Prop[]) {
    this.ground(scene);
    this.extrusions(scene);
    this.scenery(scene);
    this.coneProps = props.filter(p => p.def.kind === 'cone');
    this.barrierProps = props.filter(p => p.def.kind === 'barrier');
    const cone = new Shape()
      .box(0.56, 0.1, 0.56, C.orangeDark, { p: [0, -0.31, 0] }, 0.04)
      .cyl(0.05, 0.22, 0.66, C.orange, { p: [0, 0.05, 0] }, 12)
      .cyl(0.115, 0.165, 0.18, C.white, { p: [0, 0.08, 0], s: [1.07, 1, 1.07] }, 12).merge();
    this.cones = new ToonInstances(scene, cone, this.coneProps.length);
    const bar = new Shape();
    bar.box(1.6, 0.32, 0.1, C.white, { p: [0, 0.26, 0] }, 0.04);
    for (let i = 0; i < 4; i++) bar.box(0.2, 0.325, 0.12, C.red, { p: [-0.6 + i * 0.4, 0.26, 0], r: [0, 0, -0.0] }, 0.02);
    for (const s of [-1, 1]) {
      bar.box(0.1, 0.8, 0.1, C.metalDark, { p: [s * 0.6, -0.08, 0] }, 0.03);
      bar.box(0.14, 0.1, 0.5, C.metalDark, { p: [s * 0.6, -0.45, 0] }, 0.03);
      bar.ball(0.11, C.yellow, { p: [s * 0.6, 0.5, 0] }, 1);
    }
    this.barriers = new ToonInstances(scene, bar.merge(), this.barrierProps.length);
  }

  private ground(scene: THREE.Scene) {
    const t = this.track, W = ROAD_WIDTH / 2, big = rects([{ x0: -260, z0: -200, x1: 260, z1: 200 }]);
    let o = 0;
    const add = (g: THREE.BufferGeometry, c: string) => scene.add(groundMesh(g, c, o++));
    add(big, C.green);
    // Rasenflecken für Tempogefühl abseits der Straße
    const r = rng(5), spots: { x: number; z: number; r: number }[] = [];
    for (let i = 0; i < 130; i++) spots.push({ x: (r() * 2 - 1) * 130, z: (r() * 2 - 1) * 85, r: 1.2 + r() * 2.8 });
    add(blobs(spots, 1, 3, 0.35), '#62c23a');
    add(rects(t.yards, 0.32), INK);
    add(strip(t, -W - 0.75, W + 0.75), INK);
    // Rot-weiße Randsteine
    add(strip(t, -W - 0.45, W + 0.45, i => i % 4 < 2), C.red);
    add(strip(t, -W - 0.45, W + 0.45, i => i % 4 >= 2), C.white);
    add(strip(t, -W, W), C.asphalt);
    add(rects(t.yards), '#6d6a84');
    const pat: { x: number; z: number; r: number }[] = [];
    for (let i = 0; i < 40; i++) { const p = t.path[Math.floor(r() * t.path.length)], q = (r() - 0.5) * 7; pat.push({ x: p.x + Math.cos(p.yaw) * q, z: p.z - Math.sin(p.yaw) * q, r: 0.5 + r() }); }
    add(blobs(pat, 1, 11, 0.5), C.asphaltDark);
    add(strip(t, -0.13, 0.13, i => i % 7 < 4), C.yellow);
    // Start-Schachbrett
    const chk: { x0: number; z0: number; x1: number; z1: number }[] = [];
    for (let i = 0; i < 10; i++) for (let j = 0; j < 2; j++) if ((i + j) % 2) chk.push({ x0: -41 + j, x1: -40 + j, z0: -40 + i, z1: -39 + i });
    add(rects([{ x0: -41, x1: -39, z0: -40, z1: -30 }]), C.white);
    add(rects(chk), INK);
    // Schlaglöcher: Tuscherand, Bruchkante, Tiefe
    add(blobs(t.potholes, 1.2, 21, 0.5), INK);
    add(blobs(t.potholes, 1.04, 21, 0.45), '#8d88a6');
    add(blobs(t.potholes, 0.86, 21, 0.4), INK);
    add(blobs(t.potholes.map(p => ({ ...p, x: p.x + 0.09, z: p.z + 0.09 })), 0.68, 21, 0.35), '#3a3148');
  }

  private extrusions(scene: THREE.Scene) {
    for (const e of this.track.extrusions) {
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
        for (const sx of [-1, 1]) for (let i = 2; i < P.length - 2; i += 2) {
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
      scene.add(obj);
    }
  }

  private scenery(scene: THREE.Scene) {
    const t = this.track, m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
    const kinds = [
      new Shape().cyl(0.26, 0.4, 2, C.woodDark, { p: [0, 1, 0] }, 8).ball(1.55, C.greenDark, { p: [0, 3, 0] }).ball(1.1, '#57bd3f', { p: [0.75, 3.9, 0.3] }).ball(0.95, C.greenDark, { p: [-0.9, 3.7, -0.3] }),
      new Shape().cyl(0.24, 0.36, 1.6, C.woodDark, { p: [0, 0.8, 0] }, 8).cyl(0.02, 1.7, 2.1, C.greenDark, { p: [0, 2.2, 0] }, 9).cyl(0.02, 1.35, 1.9, '#4cb241', { p: [0, 3.4, 0] }, 9).cyl(0.02, 0.95, 1.6, '#57c244', { p: [0, 4.5, 0] }, 9),
      new Shape().cyl(0.22, 0.32, 2.4, C.woodDark, { p: [0, 1.2, 0] }, 8).ball(1.5, C.orange, { p: [0, 3.5, 0], s: [1, 1.25, 1] }).ball(0.9, C.yellow, { p: [0.6, 4.3, 0.5] }),
    ];
    kinds.forEach((shape, k) => {
      const list = t.trees.filter(x => x.kind === k);
      const inst = new ToonInstances(scene, shape.merge(), list.length);
      list.forEach((tr, i) => inst.set(i, m.compose(new THREE.Vector3(tr.x, 0, tr.z), q.setFromAxisAngle(up, tr.x * 3), new THREE.Vector3(tr.scale, tr.scale, tr.scale))));
      inst.commit();
    });
    // Reifenstapel als Streckenbegrenzung
    const spots: [number, number][] = [];
    for (let x = -BOUNDS.x; x <= BOUNDS.x; x += 3) spots.push([x, -BOUNDS.z], [x, BOUNDS.z]);
    for (let z = -BOUNDS.z + 3; z < BOUNDS.z; z += 3) spots.push([-BOUNDS.x, z], [BOUNDS.x, z]);
    const stack = (c: string) => new Shape().cyl(0.85, 0.85, 0.42, '#332e40', { p: [0, 0.21, 0] }, 10).cyl(0.85, 0.85, 0.42, c, { p: [0.1, 0.63, 0.05] }, 10).cyl(0.85, 0.85, 0.42, '#332e40', { p: [-0.05, 1.05, 0] }, 10).merge();
    [C.white, C.red].forEach((c, k) => {
      const list = spots.filter((_, i) => i % 2 === k), inst = new ToonInstances(scene, stack(c), list.length);
      list.forEach(([x, z], i) => inst.set(i, m.compose(new THREE.Vector3(x, 0, z), q.setFromAxisAngle(up, x + z), new THREE.Vector3(1, 1, 1))));
      inst.commit();
    });
    // Hügel und Wolken als Kulisse
    const r = rng(9), hills = new Shape();
    for (let i = 0; i < 22; i++) {
      const a = (i / 22) * Math.PI * 2, d = 165 + r() * 25, s = 18 + r() * 16;
      hills.ball(1, i % 2 ? '#58b954' : '#7ad05c', { p: [Math.cos(a) * d * 1.1, -4, Math.sin(a) * d * 0.9], s: [s * 1.7, s * 0.62, s] }, 3);
    }
    const hillObj = toonObject(hills.merge(), false);
    (hillObj.children[0] as THREE.Mesh).receiveShadow = false;
    scene.add(hillObj);
    const clouds = new Shape();
    for (let i = 0; i < 11; i++) {
      const a = r() * Math.PI * 2, d = 120 + r() * 60, x = Math.cos(a) * d, z = Math.sin(a) * d, y = 42 + r() * 22, s = 5 + r() * 4;
      clouds.ball(s, C.white, { p: [x, y, z], s: [1.5, 0.75, 1] }).ball(s * 0.75, C.white, { p: [x + s * 1.2, y - s * 0.15, z] }).ball(s * 0.65, C.white, { p: [x - s * 1.25, y - s * 0.1, z + 1] });
    }
    const cloudObj = toonObject(clouds.merge(), false);
    (cloudObj.children[0] as THREE.Mesh).receiveShadow = false;
    scene.add(cloudObj);

    // Startbogen
    const arch = new Shape();
    for (const z of [-41.6, -28.4]) {
      arch.cyl(0.3, 0.3, 6.2, C.cream, { p: [-40, 3.1, z] }, 12);
      arch.cyl(0.32, 0.32, 0.7, C.red, { p: [-40, 1.6, z] }, 12).cyl(0.32, 0.32, 0.7, C.red, { p: [-40, 3.6, z] }, 12);
      arch.ball(0.45, C.yellow, { p: [-40, 6.4, z] });
    }
    arch.box(0.4, 1.5, 13.8, C.orange, { p: [-40, 5.4, -35] }, 0.15);
    scene.add(toonObject(arch.merge()));
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(12.5, 1.3), new THREE.MeshBasicMaterial({ map: this.signTexture('TESTSTRECKE'), transparent: true }));
    sign.position.set(-40.23, 5.4, -35); sign.rotation.y = -Math.PI / 2;
    scene.add(sign);
  }

  private signTexture(text: string) {
    const c = document.createElement('canvas'); c.width = 1024; c.height = 106;
    const g = c.getContext('2d')!;
    g.font = '96px Bangers, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineJoin = 'round'; g.lineWidth = 16; g.strokeStyle = INK; g.fillStyle = C.white;
    g.letterSpacing = '10px';
    g.strokeText(text, 512, 58); g.fillText(text, 512, 58);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    return t;
  }

  private m = new THREE.Matrix4();
  private p = new THREE.Vector3();
  private q = new THREE.Quaternion();
  private one = new THREE.Vector3(1, 1, 1);
  update(alpha: number) {
    for (const [list, inst] of [[this.coneProps, this.cones], [this.barrierProps, this.barriers]] as const) {
      list.forEach((pr, i) => { pr.tracked.lerp(alpha, this.p, this.q); inst.set(i, this.m.compose(this.p, this.q, this.one)); });
      inst.commit();
    }
  }
}
