import * as THREE from 'three';
import { C, INK, Shape, ToonInstances, scatter, toonMaterial, toonObject } from './toon';
import { LevelView, blobs, buffer, rects, signTexture } from './levelView';
import { client, goose, house, landmark } from './buildings';
import type { Prop } from '../sim/props';
import type { Simulation } from '../sim/sim';
import { PLACES, POND, PlaceId, RIVER, ROADS, ROUNDABOUT, STREETS_X, STREETS_Z, Town, WALK } from '../sim/town';
import { Rect, inRect, rectAt } from '../sim/level';
import { rng } from '../sim/world';

function disc(x: number, z: number, r: number, n = 36) {
  const pos: number[] = [], nor: number[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, b = ((i + 1) / n) * Math.PI * 2;
    pos.push(x, 0, z, x + Math.sin(a) * r, 0, z + Math.cos(a) * r, x + Math.sin(b) * r, 0, z + Math.cos(b) * r); nor.push(0, 1, 0, 0, 1, 0, 0, 1, 0);
  }
  return buffer(pos, nor);
}

export class TownView extends LevelView {
  private town: Town;
  private clients = {} as Record<PlaceId, THREE.Group>;
  private geese: ToonInstances;
  private glow = new THREE.MeshBasicMaterial({ vertexColors: true });
  private lamps: Prop[];
  private pools: THREE.InstancedMesh;
  private nav: ToonInstances;
  private beacon: THREE.Group;
  private route: { x: number; z: number }[] = [];
  private routeTimer = 0;
  /** Reststrecke zum Ziel in Metern */
  distance = 0;

  constructor(scene: THREE.Scene, private sim: Simulation, props: Prop[]) {
    super(scene, sim.level, props);
    this.town = sim.town;
    this.ground(); this.buildings(); this.landmarks(); this.scenery();
    this.geese = new ToonInstances(scene, goose().merge(), sim.town.geese.concat(sim.town.moreGeese).reduce((a, t) => a + t.count, 0));
    // Lichtkreise unter den Laternen, nur nachts
    this.lamps = sim.props.filter(p => p.def.kind === 'lamp');
    this.pools = new THREE.InstancedMesh(new THREE.CircleGeometry(4.2, 18).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffd76a', transparent: true, opacity: 0.42, blending: THREE.AdditiveBlending, depthWrite: false }), this.lamps.length);
    this.pools.frustumCulled = false; this.pools.visible = false; scene.add(this.pools);
    const chev = new Shape();
    for (const x of [-1, 1]) chev.box(1.15, 0.14, 0.42, C.orange, { p: [x * 0.38, 0, 0], r: [0, x * 0.72, 0] }, 0.05);
    this.nav = new ToonInstances(scene, chev.merge(), 16, false);
    const b = new Shape().cyl(0.5, 0.5, 2.2, C.yellow, { p: [0, 2.3, 0] }, 14).cyl(1.35, 0.02, 1.7, C.yellow, { p: [0, 0.4, 0] }, 16);
    this.beacon = toonObject(b.merge(), false);
    scene.add(this.beacon);
  }

  private ground() {
    const add = (g: THREE.BufferGeometry, c: string) => this.paint(g, c), R = ROUNDABOUT, T = this.town;
    add(rects([{ x0: -320, z0: -260, x1: 320, z1: 260 }]), '#7bd455');
    const r = rng(5), spots: { x: number; z: number; r: number }[] = [];
    for (let i = 0; i < 170; i++) spots.push({ x: (r() * 2 - 1) * 170, z: (r() * 2 - 1) * 130, r: 1.5 + r() * 3.5 });
    add(blobs(spots, 1, 3, 0.35), '#6bc646');
    const grow = (q: Rect, g: number): Rect => ({ x0: q.x0 - g, x1: q.x1 + g, z0: q.z0 - g, z1: q.z1 + g });
    const pads = Object.values(PLACES).map(p => p.pad);
    // Uferweg, Gehwege, Bordstein, Asphalt: immer erst Tusche, dann Farbe
    const walks = [...ROADS.map(q => grow(q, WALK)), T.depotYard, ...pads.map(p => grow(p, 0.8))];
    add(rects(walks, 0.22), INK); add(disc(R.x, R.z, R.outer + WALK + 0.22), INK);
    add(rects(walks), '#e9d9bd'); add(disc(R.x, R.z, R.outer + WALK), '#e9d9bd');
    // Gehwegplatten
    const tiles: Rect[] = [];
    for (const q of ROADS) {
      const alongX = q.x1 - q.x0 > q.z1 - q.z0;
      if (alongX) for (let x = q.x0; x < q.x1; x += 4) tiles.push({ x0: x, x1: x + 0.09, z0: q.z0 - WALK, z1: q.z1 + WALK });
      else for (let z = q.z0; z < q.z1; z += 4) tiles.push({ x0: q.x0 - WALK, x1: q.x1 + WALK, z0: z, z1: z + 0.09 });
    }
    add(rects(tiles), '#cbb894');
    add(rects(ROADS, 0.24), INK); add(disc(R.x, R.z, R.outer + 0.24), INK);
    add(rects(ROADS), C.asphalt); add(disc(R.x, R.z, R.outer), C.asphalt);
    add(rects([T.depotYard]), '#6d6a84');
    add(rects([{ x0: -33.4, x1: -32, z0: T.depotYard.z0 + 1, z1: T.depotYard.z1 - 1 }]), C.asphalt);
    const pat: { x: number; z: number; r: number }[] = [];
    for (let i = 0; i < 70; i++) { const p = T.path[Math.floor(r() * T.path.length)]; pat.push({ x: p.x + (r() - 0.5) * 6, z: p.z + (r() - 0.5) * 6, r: 0.5 + r() * 1.1 }); }
    add(blobs(pat, 1, 11, 0.5), C.asphaltDark);
    // Mittelstreifen und Zebrastreifen
    const dash: Rect[] = [], zebra: Rect[] = [];
    const near = (v: number, list: number[], d: number) => list.some(s => Math.abs(v - s) < d);
    const inRing = (x: number, z: number) => Math.hypot(x - R.x, z - R.z) < R.outer + 5;
    for (const x of STREETS_X) for (let z = -76; z < 78; z += 6) if (!near(z + 1.4, STREETS_Z, 11) && !inRing(x, z)) dash.push({ x0: x - 0.13, x1: x + 0.13, z0: z, z1: z + 2.8 });
    for (const z of STREETS_Z) for (let x = -96; x < 106; x += 6) if (!near(x + 1.4, STREETS_X, 11) && !inRing(x, z) && !inRect(RIVER, x, z, 8)) dash.push({ x0: x, x1: x + 2.8, z0: z - 0.13, z1: z + 0.13 });
    for (const x of STREETS_X) for (const z of STREETS_Z) {
      if (Math.hypot(x - R.x, z - R.z) < 1) continue;
      for (const e of [-1, 1]) for (let i = 0; i < 5; i++) {
        const o = -4 + i * 1.8;
        if (Math.abs(z + e * 7) < 78) zebra.push({ x0: x + o, x1: x + o + 0.9, z0: z + e * 7.6 - 1.2, z1: z + e * 7.6 + 1.2 });
        if (x + e * 7 > -98 && x + e * 7 < 106) zebra.push({ x0: x + e * 7.6 - 1.2, x1: x + e * 7.6 + 1.2, z0: z + o, z1: z + o + 0.9 });
      }
    }
    add(rects(dash), C.yellow); add(rects(zebra), C.white);
    // Kreisel
    add(disc(R.x, R.z, R.inner + 0.7), INK); add(disc(R.x, R.z, R.inner + 0.45), C.white); add(disc(R.x, R.z, R.inner), INK);
    // Ladeflächen der Kunden
    for (const p of Object.values(PLACES)) {
      add(rects([p.pad], 0.2), INK); add(rects([p.pad]), p.color); add(rects([p.pad], -0.45), C.cream);
      const w = p.pad.x1 - p.pad.x0, d = p.pad.z1 - p.pad.z0, bars: Rect[] = [];
      const alongX = w > d, n = 4;
      for (let i = 0; i < n; i++) { const k = ((i + 0.5) / n - 0.5) * ((alongX ? w : d) - 1.4); bars.push(alongX ? rectAt(p.x + k, p.z, 0.8, d - 1.8) : rectAt(p.x, p.z + k, w - 1.8, 0.8)); }
      add(rects(bars), p.color);
    }
    this.paintPotholes();
    // Teich und Fluss zuletzt: Der Fluss unterbricht auch die Straße an der kaputten Brücke
    add(disc(POND.x, POND.z, POND.r + 1.2, 20), INK); add(disc(POND.x, POND.z, POND.r + 0.95, 20), '#f0dca4'); add(disc(POND.x, POND.z, POND.r, 20), '#38b6ff');
    add(rects([{ ...RIVER, z0: -260, z1: 260 }]), '#2fa4f5');
    const waves: Rect[] = [];
    for (let i = 0; i < 90; i++) { const x = RIVER.x0 + 1 + r() * 8, z = (r() * 2 - 1) * 130; waves.push({ x0: x, x1: x + 1.2 + r() * 1.6, z0: z, z1: z + 0.22 }); }
    for (let i = 0; i < 7; i++) { const x = POND.x - 4 + r() * 6, z = POND.z - 4 + r() * 8; waves.push({ x0: x, x1: x + 1.4, z0: z, z1: z + 0.2 }); }
    add(rects(waves), '#9fdcff');
  }

  private buildings() {
    // Nach Kacheln zusammenfassen: wenige Draw-Calls und trotzdem Sichtprüfung
    const tiles = new Map<string, Shape>();
    for (const h of this.town.houses) {
      const x = (h.x0 + h.x1) / 2, z = (h.z0 + h.z1) / 2, k = `${Math.floor((x + 200) / 58)},${Math.floor((z + 200) / 58)}`;
      let t = tiles.get(k); if (!t) tiles.set(k, (t = new Shape()));
      t.append(house(h), x, 0, z, h.front);
    }
    for (const t of tiles.values()) this.scene.add(toonObject(t.merge()));
  }

  private landmarks() {
    for (const p of Object.values(PLACES)) {
      const b = p.building, alongX = p.front === 0 || p.front === Math.PI;
      const W = alongX ? b.x1 - b.x0 : b.z1 - b.z0, D = alongX ? b.z1 - b.z0 : b.x1 - b.x0, x = (b.x0 + b.x1) / 2, z = (b.z0 + b.z1) / 2;
      const s = new Shape().append(landmark(p.id, W, D, p.height), x, 0, z, p.front);
      this.scene.add(toonObject(s.merge()));
      // Schild mit Rückwand, damit es sich abhebt
      const y = { depot: 5.4, bakery: 4.85, villa: 6.1, circus: 5, site: 5.7, lab: 3.95 }[p.id], out = { depot: 0.25, bakery: 0.4, villa: 0.5, circus: 0.6, site: 0.3, lab: 0.35 }[p.id];
      const w = Math.min(W + 1, 1.6 + p.name.length * 0.62), g = new THREE.Group();
      g.add(toonObject(new Shape().box(w, 1.5, 0.22, p.id === 'depot' ? INK : p.color, {}, 0.12).merge()));
      const tex = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.96, 1.25), new THREE.MeshBasicMaterial({ map: signTexture(p.name.toUpperCase(), (w * 0.96) / 1.25), transparent: true }));
      tex.position.z = 0.13; g.add(tex);
      g.position.set(x + Math.sin(p.front) * (D / 2 + out), y, z + Math.cos(p.front) * (D / 2 + out)); g.rotation.set(0, p.front, 0); g.rotateZ(p.id === 'depot' ? 0 : 0.035);
      this.scene.add(g);
      const c = toonObject(client(p.id).merge()), side = alongX ? [p.x + 4.2, p.door.z + Math.cos(p.front) * 0.9] : [p.door.x + Math.sin(p.front) * 0.9, p.z + 4.2];
      c.position.set(side[0], 0, side[1]); c.rotation.y = p.front; this.clients[p.id] = c; this.scene.add(c);
    }
  }

  private scenery() {
    // Gänse-Denkmal auf dem Kreisel
    const R = ROUNDABOUT, s = new Shape();
    s.cyl(6.1, 6.4, 0.55, '#7bd455', { p: [0, 0.27, 0] }, 24).cyl(1.7, 2, 1.9, '#a7a2bd', { p: [0, 1.4, 0] }, 12).cyl(1.95, 1.95, 0.35, '#c3bfd4', { p: [0, 2.45, 0] }, 12);
    for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.283; s.ball(0.34, [C.red, C.yellow, C.pink][i % 3], { p: [Math.cos(a) * 4.6, 0.75, Math.sin(a) * 4.6] }, 1); }
    this.scene.add(Object.assign(toonObject(s.merge()), {}).translateX(R.x).translateZ(R.z));
    const statue = toonObject(goose().merge()); statue.position.set(R.x, 2.6, R.z); statue.scale.setScalar(2.7); statue.rotation.y = 2.4; this.scene.add(statue);
    // Hecke rundum
    const B = this.town.bounds, spots: [number, number, number][] = [];
    for (let x = -B.x; x < B.x; x += 6) for (const z of [-B.z, B.z]) if (!inRect(RIVER, x + 3, z, 2.6)) spots.push([x + 3, z, 0]);
    for (let z = -B.z; z < B.z; z += 6) for (const x of [-B.x, B.x]) spots.push([x, z + 3, Math.PI / 2]);
    const hedge = new Shape().box(6.1, 1.8, 1.5, C.greenDark, { p: [0, 0.9, 0] }, 0.35).ball(0.6, '#57bd3f', { p: [-1.6, 1.6, 0.3], s: [1.5, 0.7, 1] }, 1).ball(0.5, '#57bd3f', { p: [1.4, 1.65, -0.2], s: [1.6, 0.7, 1] }, 1).merge();
    scatter(this.scene, hedge, spots.map(([x, z, a]) => new THREE.Matrix4().makeRotationY(a).setPosition(x, 0, z)));
    // Entenboot im Teich, Warnschilder an der kaputten Brücke
    const misc = new Shape();
    for (const [x, f] of [[-10.5, -Math.PI / 2], [22.5, Math.PI / 2]] as const) {
      const w = new Shape().cyl(0.09, 0.09, 3, '#3b3550', { p: [0, 1.5, 0] }, 7).box(3, 1.4, 0.14, C.yellow, { p: [0, 3, 0], r: [0, 0, 0.06] }, 0.08);
      misc.append(w, x, 0, 71.6, f); misc.append(new Shape().cyl(0.09, 0.09, 1, '#3b3550', { p: [0, 0.5, 0] }, 7), x, 0, 84.4, f);
      const t = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 1.1), new THREE.MeshBasicMaterial({ map: signTexture('HOPPLA!', 2.55), transparent: true }));
      t.position.set(x + Math.sin(f) * 0.12, 3, 71.6); t.rotation.set(0, f, 0); t.rotateZ(0.06); this.scene.add(t);
    }
    misc.append(new Shape().ball(1, C.yellow, { p: [0, 0.6, 0], s: [1, 0.7, 1.4] }).ball(0.55, C.yellow, { p: [0, 1.6, 0.9] }).add(new THREE.ConeGeometry(0.25, 0.6, 7), C.orange, { p: [0, 1.55, 1.6], r: [Math.PI / 2, 0, 0] }), POND.x + 1.5, 0, POND.z - 1, 0.7);
    this.scene.add(toonObject(misc.merge()));
  }

  private mat = new THREE.Matrix4(); private pos = new THREE.Vector3(); private quat = new THREE.Quaternion(); private eul = new THREE.Euler(); private scl = new THREE.Vector3();

  /** target = wohin die Pfeile zeigen, null = keine */
  updateTown(dt: number, time: number, target: PlaceId | null, party: boolean) {
    const van = this.sim.van;
    const night = this.sim.twists.has('nacht');
    // Navi leuchtet im Dunkeln von selbst
    if (night !== this.pools.visible) { this.nav.fill.material = night ? this.glow : toonMaterial; (this.beacon.children[0] as THREE.Mesh).material = night ? this.glow : toonMaterial; }
    this.pools.visible = night;
    if (this.pools.visible) {
      // umgefahrene Laternen gehen aus
      this.lamps.forEach((l, i) => { const p = l.tracked.cur.p, up = this.pos.set(0, 1, 0).applyQuaternion(l.tracked.cur.q).y; this.pools.setMatrixAt(i, up > 0.8 ? this.mat.makeTranslation(p.x, 0.05, p.z) : this.mat.makeScale(0, 0, 0)); });
      this.pools.instanceMatrix.needsUpdate = true;
    }
    let shown = 0;
    this.sim.flocks!.list.forEach((g, i) => {
      // Ferne oder verdeckte Gänse sieht man nicht: gar nicht erst zeichnen
      const ex = g.pos.x - van.pos.x, ez = g.pos.z - van.pos.z, far = ex * ex + ez * ez;
      if (far > 65 * 65 || (far > 18 * 18 && ex * van.fwd.x + ez * van.fwd.z < 0 && !party)) return;
      const w = Math.sin(g.walk * 7), p = g.state === 'panic' || g.state === 'fly', f = p ? Math.sin(time * 40 + i) : 0;
      this.eul.set(p ? -0.35 : 0, g.yaw, g.state === 'walk' ? w * 0.13 : f * 0.2);
      this.pos.copy(g.pos); this.pos.y += g.state === 'walk' ? Math.abs(w) * 0.05 : p && g.state === 'panic' ? Math.abs(f) * 0.25 : 0;
      this.geese.set(shown++, this.mat.compose(this.pos, this.quat.setFromEuler(this.eul), this.scl.set(1.15 + Math.abs(f) * 0.45, 1.15, 1.15)));
    });
    this.geese.count = shown; this.geese.commit();
    for (const id of Object.keys(this.clients) as PlaceId[]) {
      const c = this.clients[id], near = target === id && van.pos.distanceTo(c.position) < 30, k = target === id && party ? 1 : near ? 0.45 : 0.08;
      const j = Math.abs(Math.sin(time * (k > 0.3 ? 8 : 3) + id.length));
      c.position.y = j * k * 0.8; c.scale.set(1.15 - j * k * 0.1, 1.15 + (j - 0.5) * k * 0.3, 1.15 - j * k * 0.1); c.rotation.z = Math.sin(time * 6) * k * 0.15;
    }
    this.beacon.visible = !!target && !party;
    this.routeTimer -= dt;
    if (target && this.routeTimer <= 0) {
      this.routeTimer = 0.2;
      const r = this.town.route(van.pos.x, van.pos.z, target, van.fwd); this.route = r.points; this.distance = r.length;
    }
    if (target) {
      const p = PLACES[target], bob = Math.abs(Math.sin(time * 3.6));
      this.beacon.position.set(p.x, 3 + bob * 1.3, p.z); this.beacon.rotation.y = time * 1.6; this.beacon.scale.set(1 + (1 - bob) * 0.12, 1 - (1 - bob) * 0.14, 1 + (1 - bob) * 0.12);
    }
    this.chevrons(target && !party ? this.route : [], time);
  }

  private chevrons(pts: { x: number; z: number }[], time: number) {
    const step = 5, n = this.nav.fill.count; let i = 0, need = 6 + ((time * 3.2) % step), acc = 0;
    for (let k = 0; k + 1 < pts.length && i < n; k++) {
      const a = pts[k], b = pts[k + 1], l = Math.hypot(b.x - a.x, b.z - a.z); if (l < 0.01) continue;
      while (need <= acc + l && i < n) {
        const t = (need - acc) / l, x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t, d = 0.8;
        const dx = (b.x - a.x) / l, dz = (b.z - a.z) / l, h = this.town.heightAt(x, z), slope = Math.atan2(this.town.heightAt(x + dx * d, z + dz * d) - h, d);
        this.eul.set(-slope, Math.atan2(dx, dz), 0, 'YXZ');
        const size = Math.min(1, (need - 5) / 5, (n * step + 2 - need) / 12);
        this.nav.set(i++, this.mat.compose(this.pos.set(x, h + 0.22, z), this.quat.setFromEuler(this.eul), this.scl.setScalar(Math.max(size, 0.01))));
        need += step;
      }
      acc += l;
    }
    for (; i < n; i++) this.nav.set(i, this.mat.makeScale(0, 0, 0));
    this.nav.commit();
  }
}
