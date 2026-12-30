import * as THREE from 'three';
import { C, INK, Shape, ToonInstances, toonObject } from './toon';
import { LevelView, blobs, buffer, rects, signTexture } from './levelView';
import { ROAD_WIDTH, Track } from '../sim/track';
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
export class TrackView extends LevelView {
  constructor(scene: THREE.Scene, private track: Track, props: Prop[]) {
    super(scene, track, props);
    this.ground();
    this.scenery();
  }

  private ground() {
    const t = this.track, W = ROAD_WIDTH / 2, big = rects([{ x0: -260, z0: -200, x1: 260, z1: 200 }]);
    const add = (g: THREE.BufferGeometry, c: string) => this.paint(g, c);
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
    this.paintPotholes();
  }

  private scenery() {
    const scene = this.scene, B = this.track.bounds, m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
    // Reifenstapel als Streckenbegrenzung
    const spots: [number, number][] = [];
    for (let x = -B.x; x <= B.x; x += 3) spots.push([x, -B.z], [x, B.z]);
    for (let z = -B.z + 3; z < B.z; z += 3) spots.push([-B.x, z], [B.x, z]);
    const stack = (c: string) => new Shape().cyl(0.85, 0.85, 0.42, '#332e40', { p: [0, 0.21, 0] }, 10).cyl(0.85, 0.85, 0.42, c, { p: [0.1, 0.63, 0.05] }, 10).cyl(0.85, 0.85, 0.42, '#332e40', { p: [-0.05, 1.05, 0] }, 10).merge();
    [C.white, C.red].forEach((c, k) => {
      const list = spots.filter((_, i) => i % 2 === k), inst = new ToonInstances(scene, stack(c), list.length);
      list.forEach(([x, z], i) => inst.set(i, m.compose(new THREE.Vector3(x, 0, z), q.setFromAxisAngle(up, x + z), new THREE.Vector3(1, 1, 1))));
      inst.commit();
    });
    // Startbogen
    const arch = new Shape();
    for (const z of [-41.6, -28.4]) {
      arch.cyl(0.3, 0.3, 6.2, C.cream, { p: [-40, 3.1, z] }, 12);
      arch.cyl(0.32, 0.32, 0.7, C.red, { p: [-40, 1.6, z] }, 12).cyl(0.32, 0.32, 0.7, C.red, { p: [-40, 3.6, z] }, 12);
      arch.ball(0.45, C.yellow, { p: [-40, 6.4, z] });
    }
    arch.box(0.4, 1.5, 13.8, C.orange, { p: [-40, 5.4, -35] }, 0.15);
    scene.add(toonObject(arch.merge()));
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(12.5, 1.3), new THREE.MeshBasicMaterial({ map: signTexture('TESTSTRECKE'), transparent: true }));
    sign.position.set(-40.23, 5.4, -35); sign.rotation.y = -Math.PI / 2;
    scene.add(sign);
  }
}
