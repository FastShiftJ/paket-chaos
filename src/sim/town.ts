import { Level, PathPoint, Rect, inRect, overlaps, rectAt } from './level';
import { RAPIER, rng } from './world';

export const HALF_ROAD = 5;
export const WALK = 2.6;
export type PlaceId = 'depot' | 'bakery' | 'villa' | 'circus' | 'site' | 'lab';

export interface Place {
  id: PlaceId; name: string; client: string;
  /** Parkfläche zum Be- und Entladen */
  pad: Rect; x: number; z: number;
  /** Hierhin fliegen die Pakete */
  door: { x: number; y: number; z: number };
  /** Grundfläche des Gebäudes, front = Richtung zur Straße */
  building: Rect; front: number; height: number;
  color: string;
}
export interface House extends Rect { front: number; h: number; style: number; color: number; seed: number }
export interface GooseTrail { ax: number; az: number; bx: number; bz: number; count: number }

const E = Math.PI / 2;
const place = (id: PlaceId, name: string, client: string, x: number, z: number, w: number, d: number, building: Rect, front: number, height: number, color: string): Place => {
  const mx = (building.x0 + building.x1) / 2, mz = (building.z0 + building.z1) / 2;
  const door = { x: front === E ? building.x1 : front === -E ? building.x0 : mx, y: 1.3, z: front === 0 ? building.z1 : front === Math.PI ? building.z0 : mz };
  return { id, name, client, x, z, pad: rectAt(x, z, w, d), building, front, height, color, door };
};

/** front: Blickrichtung der Fassade als Gierwinkel (0 = +z, E = +x) */
export const PLACES: Record<PlaceId, Place> = {
  depot: place('depot', 'Paket-Depot', 'Chefin Olga', -23, -40, 12, 9, rectAt(-10.8, -40, 6.8, 24), -E, 6.5, '#ff7a1a'),
  bakery: place('bakery', 'Bäckerei Krümel', 'Bäcker Bert', -72, 8.8, 11, 6.2, rectAt(-72, 18, 14, 10), Math.PI, 6, '#ff5fa2'),
  villa: place('villa', 'Villa Schief', 'Oma Erna', -106.9, 46, 6.2, 11, rectAt(-116, 46, 10, 12), E, 9, '#9b6bff'),
  circus: place('circus', 'Zirkus Kuddelmuddel', 'Direktor Zack', 58.9, 44, 6.2, 11, rectAt(74, 44, 19, 19), -E, 9, '#f0412f'),
  site: place('site', 'Murks & Söhne', 'Polier Horst', 82, -69.2, 11, 6.2, rectAt(82, -54, 18, 12), Math.PI, 8, '#ffd02e'),
  lab: place('lab', 'Labor Dr. Knall', 'Dr. Knall', 114.9, -34, 6.2, 11, rectAt(124.5, -34, 10, 14), -E, 7, '#1fb8a6'),
};
export const TARGETS: PlaceId[] = ['bakery', 'villa', 'circus', 'site', 'lab'];

export const STREETS_X = [-98, -38, 50, 106];
export const STREETS_Z = [-78, 0, 78];
export const RIVER: Rect = { x0: 0, x1: 12, z0: -110, z1: 110 };
export const ROUNDABOUT = { x: -38, z: 0, outer: 17, inner: 6.6 };
/** Straßenflächen (ohne Kreisel) */
export const ROADS: Rect[] = [
  ...STREETS_X.map(x => ({ x0: x - HALF_ROAD, x1: x + HALF_ROAD, z0: -83, z1: 83 })),
  ...STREETS_Z.map(z => ({ x0: -103, x1: 111, z0: z - HALF_ROAD, z1: z + HALF_ROAD })),
];
export const POND = { x: 31, z: -40, r: 7 };
/** Rand der kaputten Brücke */
const GAP = { from: 1.4, to: 10.6 };

interface Node { x: number; z: number; links: { to: number; d: number }[] }

export class Town extends Level {
  readonly name = 'town';
  readonly bounds = { x: 134, z: 102 };
  readonly spawn = { x: PLACES.depot.x + 0.5, z: PLACES.depot.z, yaw: -E };
  readonly depotYard: Rect = { x0: -33, x1: -14.2, z0: -53, z1: -27 };
  readonly houses: House[] = [];
  readonly geese: GooseTrail[] = [
    { ax: 40, az: -38, bx: 61, bz: -42, count: 5 },
    { ax: -85, az: -9, bx: -87, bz: 9, count: 4 },
    { ax: 42, az: 29, bx: 59, bz: 26, count: 5 },
    { ax: 88, az: 9, bx: 86, bz: -9, count: 5 },
    { ax: -16, az: -87, bx: -19, bz: -69, count: 4 },
    { ax: -89, az: 62, bx: -107, bz: 64, count: 4 },
  ];
  /** Zusätzliche Scharen in Leveln mit Gänsealarm; laufen nur von Gehweg zu Gehweg */
  readonly moreGeese: GooseTrail[] = [
    [-98, -30, 0], [-38, 30, 0], [50, 60, 0], [106, 22, 0], [106, -44, 0], [-70, -78, 1], [30, -78, 1], [-64, 0, 1], [27, 0, 1], [92, -78, 1],
  ].map(([x, z, alongX], i) => ({ ax: alongX ? x : x - 6.5, az: alongX ? z - 6.5 : z, bx: alongX ? x + 1 : x + 6.5, bz: alongX ? z + 6.5 : z + 1, count: 3 + (i % 3) }));
  private nodes: Node[] = [];
  private edges: [number, number][] = [];
  private placeNode = {} as Record<PlaceId, number>;
  private distTo = new Map<PlaceId, Float64Array>();

  constructor(world: RAPIER.World) {
    super();
    this.water.push(RIVER);
    this.buildPaths();
    this.buildGraph();
    this.buildObstacles();
    this.buildBuildings();
    this.buildGreen();
    this.buildColliders(world);
  }

  private get pads() { return Object.values(PLACES).map(p => p.pad); }

  private buildPaths() {
    for (const r of ROADS) this.pave(() => true, { x0: r.x0 - WALK, x1: r.x1 + WALK - 1, z0: r.z0 - WALK, z1: r.z1 + WALK - 1 });
    for (const r of [...this.pads, this.depotYard]) this.pave(() => true, { ...r, x1: r.x1 - 1, z1: r.z1 - 1 });
    const c = ROUNDABOUT;
    this.pave((x, z) => Math.hypot(x - c.x, z - c.z) < c.outer + WALK, rectAt(c.x, c.z, 42, 42));
    let s = 0;
    const add = (x: number, z: number, yaw: number) => { if (Math.hypot(x - c.x, z - c.z) > c.outer) this.path.push({ x, z, yaw, s: s++ } as PathPoint); };
    for (const x of STREETS_X) for (let z = -75; z <= 75; z += 3) add(x, z, 0);
    for (const z of STREETS_Z) for (let x = -95; x <= 103; x += 3) add(x, z, E);
  }

  private buildGraph() {
    const node = (x: number, z: number) => {
      const f = this.nodes.findIndex(n => Math.hypot(n.x - x, n.z - z) < 0.5);
      return f >= 0 ? f : this.nodes.push({ x, z, links: [] }) - 1;
    };
    const link = (a: number, b: number) => {
      const d = Math.hypot(this.nodes[a].x - this.nodes[b].x, this.nodes[a].z - this.nodes[b].z);
      this.nodes[a].links.push({ to: b, d }); this.nodes[b].links.push({ to: a, d }); this.edges.push([a, b]);
    };
    const chain = (pts: [number, number][]) => { for (let i = 0; i + 1 < pts.length; i++) link(node(...pts[i]), node(...pts[i + 1])); };
    const P = PLACES, R = 11.8;
    const [A, B, C, D] = STREETS_X, [S, M, T] = STREETS_Z;
    chain([[A, S], [A, M], [A, P.villa.z], [A, T]]);
    chain([[B, S], [B, P.depot.z], [B, -R]]); chain([[B, R], [B, T]]);
    chain([[C, S], [C, M], [C, P.circus.z], [C, T]]);
    chain([[D, S], [D, P.lab.z], [D, M], [D, T]]);
    chain([[A, S], [B, S], [C, S], [P.site.x, S], [D, S]]);
    chain([[A, M], [P.bakery.x, M], [B - R, M]]); chain([[B + R, M], [C, M], [D, M]]);
    // Die kaputte Brücke im Norden kennt das Navi absichtlich nicht
    chain([[A, T], [B, T]]); chain([[C, T], [D, T]]);
    const ring: [number, number][] = [];
    for (let i = 0; i <= 8; i++) ring.push([ROUNDABOUT.x + Math.cos((i % 8) * Math.PI / 4) * R, Math.sin((i % 8) * Math.PI / 4) * R]);
    chain(ring);
    const at: Record<PlaceId, [number, number]> = { depot: [B, P.depot.z], bakery: [P.bakery.x, M], villa: [A, P.villa.z], circus: [C, P.circus.z], site: [P.site.x, S], lab: [D, P.lab.z] };
    for (const id of Object.keys(P) as PlaceId[]) {
      const n = this.nodes.push({ x: P[id].x, z: P[id].z, links: [] }) - 1;
      link(n, node(...at[id])); this.placeNode[id] = n;
    }
    for (const id of Object.keys(P) as PlaceId[]) {
      const dist = new Float64Array(this.nodes.length).fill(Infinity), open = new Set([this.placeNode[id]]);
      dist[this.placeNode[id]] = 0;
      while (open.size) {
        let u = -1; for (const i of open) if (u < 0 || dist[i] < dist[u]) u = i;
        open.delete(u);
        for (const l of this.nodes[u].links) if (dist[u] + l.d < dist[l.to]) { dist[l.to] = dist[u] + l.d; open.add(l.to); }
      }
      this.distTo.set(id, dist);
    }
  }

  /** Kürzester Weg über die Straßen als Punktfolge, beginnend neben dem Wagen */
  route(x: number, z: number, to: PlaceId, heading?: { x: number; z: number }) {
    const dist = this.distTo.get(to)!, N = this.nodes;
    let near = Infinity, px = x, pz = z, start = 0;
    let cand: [number, number, number, number] = [0, 0, x, z];
    for (const [a, b] of this.edges) {
      const A = N[a], B = N[b], dx = B.x - A.x, dz = B.z - A.z;
      const t = Math.max(0, Math.min(1, ((x - A.x) * dx + (z - A.z) * dz) / (dx * dx + dz * dz)));
      const qx = A.x + dx * t, qz = A.z + dz * t, d = Math.hypot(qx - x, qz - z);
      if (d < near) { near = d; cand = [a, b, qx, qz]; }
    }
    [px, pz] = [cand[2], cand[3]];
    let best = Infinity;
    for (const i of [cand[0], cand[1]]) {
      const dx = N[i].x - px, dz = N[i].z - pz, l = Math.hypot(dx, dz);
      const behind = heading && l > 1 && (dx * heading.x + dz * heading.z) / l < -0.3 ? 14 : 0;
      if (l + dist[i] + behind < best) { best = l + dist[i] + behind; start = i; }
    }
    const pts = [{ x: px, z: pz }];
    for (let u = start; ;) {
      pts.push({ x: N[u].x, z: N[u].z });
      if (dist[u] === 0) break;
      let next = -1; for (const l of N[u].links) if (Math.abs(dist[l.to] + l.d - dist[u]) < 1e-6) { next = l.to; break; }
      if (next < 0) break;
      u = next;
    }
    let length = Math.hypot(px - x, pz - z);
    for (let i = 0; i + 1 < pts.length; i++) length += Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].z - pts[i].z);
    return { points: pts, length };
  }

  private buildObstacles() {
    const hole = (x: number, z: number, r: number, depth = 0.3) => this.potholes.push({ x, z, r, depth });
    // Schlaglöcher und Bodenwellen auf allen Lieferwegen
    hole(-36.4, -22, 0.95); hole(-39.8, -26, 0.9);
    hole(-56.5, 1.6, 1); hole(-62, -1.8, 1.05); hole(-90, 1.4, 1);
    hole(-96.4, 24, 1); hole(-99.6, 29, 1.1); hole(-96.8, 34, 0.95);
    hole(25, 1.7, 1); hole(30, -1.6, 1.1); hole(35.5, 1.2, 0.95); hole(48.6, 33, 1); hole(51.6, 37, 0.9);
    hole(64, -1.6, 1); hole(69, 1.6, 1.1); hole(75, -1.2, 1); hole(104.4, -24, 0.95);
    hole(-30, -79.6, 1); hole(26, -76.3, 1.1); hole(31, -79.8, 1); hole(36, -76.6, 0.95); hole(66, -79.6, 1.05); hole(71, -76.6, 1);
    hole(-60, 76.4, 1); hole(-55, 80, 1.1); hole(104, 40, 1); hole(108, 47, 1.1); hole(48, 62, 1); hole(-40, 40, 1);
    this.addBump(-52, 0, E, 0.17, 1.7, 10);
    this.addBump(-98, 15, 0, 0.17, 1.7, 10);
    this.addBump(50, 17, 0, 0.17, 1.7, 10);
    this.addBump(106, -14, 0, 0.17, 1.7, 10);
    this.addBump(42, -78, E, 0.17, 1.7, 10);
    this.addBump(-38, -62, 0, 0.17, 1.7, 10);

    // Zwei Buckelbrücken und eine kaputte: über die kann man springen
    for (const z of [-78, 0]) {
      this.addArch(6, z, E, 2, 26, 10);
      for (const sz of [-1, 1]) for (let i = 0; i < 9; i++) {
        const x = -6 + i * 3, h = this.heightAt(x, z), slope = Math.atan2(this.heightAt(x + 0.5, z) - this.heightAt(x - 0.5, z), 1);
        this.solids.push({ x, y: h + 0.32, z: z + sz * 4.8, hx: 1.42, hy: 0.36, hz: 0.18, rz: slope, color: i % 2 ? '#ffffff' : '#ff7a1a' });
      }
    }
    const jump: [number, number][] = [[-7.2, 0.005], [-5.8, 0.16], [-4.4, 0.42], [-2.6, 0.84], [-0.8, 1.32], [0.4, 1.66]];
    this.extrusions.push({ kind: 'ramp', x: GAP.from - 0.4, z: 78, yaw: E, width: 9, profile: jump });
    this.extrusions.push({ kind: 'ramp', x: GAP.to + 0.4, z: 78, yaw: -E, width: 9, profile: jump });

    // Kaimauern, unterbrochen an den Brücken
    const seg = [[-102, -83.2], [-72.8, -5.2], [5.2, 73.2], [82.8, 102]];
    for (const [a, b] of seg) for (const x of [-0.35, 12.35]) {
      const n = Math.max(1, Math.round((b - a) / 10)), l = (b - a) / n;
      for (let i = 0; i < n; i++) this.solids.push({ x, y: 0.4, z: a + l * (i + 0.5), hx: 0.3, hy: 0.45, hz: l / 2 - 0.04, color: '#a7a2bd' });
    }
    // Kreiselinsel
    for (let i = 0; i < 4; i++) this.solids.push({ x: ROUNDABOUT.x, y: 0.25, z: ROUNDABOUT.z, hx: 6.1, hy: 0.3, hz: 2.6, ry: (i * Math.PI) / 4 });
    this.solids.push({ x: ROUNDABOUT.x, y: 2, z: ROUNDABOUT.z, hx: 1.6, hy: 2, hz: 1.6 });

    // Baustelle: eine Spur gesperrt
    const P = this.props;
    P.push({ kind: 'barrier', x: 108.6, z: -49, yaw: 0 }, { kind: 'barrier', x: 108.6, z: -66, yaw: 0 }, { kind: 'barrier', x: 108.8, z: -57, yaw: 1.2 });
    for (let i = 0; i < 7; i++) P.push({ kind: 'cone', x: 106.5, z: -50 - i * 2.5, yaw: 0 });
    P.push({ kind: 'barrier', x: 57, z: -80.8, yaw: E }, { kind: 'barrier', x: 72, z: -80.8, yaw: E }); for (let i = 0; i < 6; i++) P.push({ kind: 'cone', x: 58.5 + i * 2.5, z: -78.6, yaw: 0 });
    P.push({ kind: 'barrier', x: -80.5, z: -2.8, yaw: E }); for (let i = 0; i < 4; i++) P.push({ kind: 'cone', x: -79 + i * 2.4, z: -0.6, yaw: 0 });
    // Warnhütchen an der kaputten Brücke
    for (const x of [-9, 21]) for (const z of [74.2, 81.8]) P.push({ kind: 'cone', x, z, yaw: 0 });
    // Geparkte Autos, halb auf dem Gehweg
    const car = (x: number, z: number, yaw: number) => P.push({ kind: 'car', x, z, yaw });
    car(-92.4, -40, 0); car(-92.4, -24, 0.06); car(-43.8, -62, Math.PI); car(-103.7, 22, 0); car(-32.4, 54, 0.05);
    car(55.8, -18, 0); car(100.2, 26, Math.PI); car(-60, -83.7, E); car(70, 5.9, E); car(32, -83.8, -E); car(55.7, 64, 0); car(-58, -5.8, E); car(28, 5.8, -E);
  }

  private blocked(r: Rect, grow = 0) {
    const roads = ROADS.some(q => overlaps(r, q, WALK + 0.4 + grow));
    return roads || this.pads.some(q => overlaps(r, q, 1.2 + grow)) || Object.values(PLACES).some(p => overlaps(r, p.building, 1 + grow))
      || overlaps(r, this.depotYard, 0.6 + grow) || overlaps(r, RIVER, 3.4 + grow) || overlaps(r, rectAt(ROUNDABOUT.x, ROUNDABOUT.z, 38, 38), grow)
      || overlaps(r, rectAt(POND.x, POND.z, 20, 32), grow)
      || Object.values(PLACES).some(p => p.id !== 'depot' && overlaps(r, { x0: Math.min(p.pad.x0, p.building.x0), x1: Math.max(p.pad.x1, p.building.x1), z0: Math.min(p.pad.z0, p.building.z0), z1: Math.max(p.pad.z1, p.building.z1) }, 0.5 + grow));
  }

  private buildBuildings() {
    const r = rng(42);
    for (const p of Object.values(PLACES)) {
      const b = p.building, x = (b.x0 + b.x1) / 2, z = (b.z0 + b.z1) / 2, hx = (b.x1 - b.x0) / 2, hz = (b.z1 - b.z0) / 2;
      if (p.id === 'circus') for (let i = 0; i < 4; i++) this.solids.push({ x, y: 4, z, hx: 9.2, hy: 4, hz: 3.8, ry: (i * Math.PI) / 4, building: true });
      else this.solids.push({ x, y: p.height / 2, z, hx, hy: p.height / 2, hz, building: true });
    }
    const lot = (x: number, z: number, front: number, w: number, d: number) => {
      const alongX = front === 0 || front === Math.PI;
      const rect = rectAt(x, z, alongX ? w : d, alongX ? d : w);
      if (Math.abs(x) > this.bounds.x - 3 || Math.abs(z) > this.bounds.z - 3) return;
      if (this.blocked(rect) || this.houses.some(h => overlaps(rect, h, 0.9))) return;
      const h = 4.6 + r() * 4.4;
      this.houses.push({ ...rect, front, h, style: Math.floor(r() * 4), color: Math.floor(r() * 7), seed: Math.floor(r() * 1e6) });
      this.solids.push({ x, y: h / 2, z, hx: (rect.x1 - rect.x0) / 2, hy: h / 2, hz: (rect.z1 - rect.z0) / 2, building: true });
    };
    const off = HALF_ROAD + WALK + 0.9;
    for (const x of STREETS_X) for (const side of [-1, 1]) for (let z = -96; z < 98;) {
      const w = 8 + r() * 3.5, d = 8 + r() * 1.5;
      if (r() > 0.1) lot(x + side * (off + d / 2), z + w / 2, side > 0 ? -E : E, w, d);
      z += w + 1.2 + r() * 1.4;
    }
    for (const z of STREETS_Z) for (const side of [-1, 1]) for (let x = -126; x < 128;) {
      const w = 8 + r() * 3.5, d = 8 + r() * 1.5;
      if (r() > 0.1) lot(x + w / 2, z + side * (off + d / 2), side > 0 ? Math.PI : 0, w, d);
      x += w + 1.2 + r() * 1.4;
    }
  }

  private buildGreen() {
    const r = rng(17);
    const free = (x: number, z: number, g: number) => {
      const q = rectAt(x, z, g, g);
      return !ROADS.some(p => overlaps(q, p, WALK + 0.6)) && !this.houses.some(h => overlaps(q, h, 0.6)) && !this.pads.some(p => overlaps(q, p, 1))
        && !Object.values(PLACES).some(p => overlaps(q, p.building, 1.5)) && !overlaps(q, this.depotYard, 0.5) && !overlaps(q, RIVER, 1.2)
        && Math.hypot(x - POND.x, z - POND.z) > POND.r + 1.6 && Math.hypot(x - ROUNDABOUT.x, z - ROUNDABOUT.z) > 21
        && !this.geese.some(t => { const dx = t.bx - t.ax, dz = t.bz - t.az, k = Math.max(0, Math.min(1, ((x - t.ax) * dx + (z - t.az) * dz) / (dx * dx + dz * dz))); return Math.hypot(t.ax + dx * k - x, t.az + dz * k - z) < 3; });
    };
    for (let i = 0; this.trees.length < 130 && i < 9000; i++) {
      const x = (r() * 2 - 1) * (this.bounds.x - 4), z = (r() * 2 - 1) * (this.bounds.z - 4), scale = 0.7 + r() * 0.5;
      if (free(x, z, 1.4) && !this.trees.some(t => Math.hypot(t.x - x, t.z - z) < 4)) this.trees.push({ x, z, scale, kind: Math.floor(r() * 3) });
    }
    // Laternen und Mülltonnen am Gehweg
    const spot = (x: number, z: number, kind: 'lamp' | 'bin') => {
      const cross = (v: number, list: number[]) => list.some(s => Math.abs(v - s) < HALF_ROAD + WALK + 1);
      if (cross(x, STREETS_X) && cross(z, STREETS_Z)) return;
      if (this.pads.some(p => inRect(p, x, z, 1.6)) || inRect(this.depotYard, x, z, 2) || inRect(RIVER, x, z, 9)) return;
      if (Math.hypot(x - ROUNDABOUT.x, z - ROUNDABOUT.z) < 21 || this.props.some(p => Math.hypot(p.x - x, p.z - z) < 4)) return;
      if (this.geese.some(t => Math.hypot((t.ax + t.bx) / 2 - x, (t.az + t.bz) / 2 - z) < 9)) return;
      this.props.push({ kind, x, z, yaw: 0 });
    };
    let k = 0;
    for (const x of STREETS_X) for (let z = -66; z <= 66; z += 13) { spot(x + (k % 2 ? 6.7 : -6.7), z, k % 3 === 2 ? 'bin' : 'lamp'); k++; }
    for (const z of STREETS_Z) for (let x = -88; x <= 98; x += 13) { spot(x, z + (k % 2 ? 6.7 : -6.7), k % 3 === 2 ? 'bin' : 'lamp'); k++; }
  }
}
