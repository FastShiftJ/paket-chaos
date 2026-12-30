import { ALL, GROUP, RAPIER, clamp, groups, rng } from './world';

export interface PathPoint { x: number; z: number; yaw: number; s: number }
export interface Pothole { x: number; z: number; r: number; depth: number }
/** Entlang der Fahrtrichtung extrudiertes Höhenprofil (Rampe, Brücke, Bodenwelle ...) */
export interface Extrusion {
  kind: 'ramp' | 'bridge' | 'bump' | 'waves';
  x: number; z: number; yaw: number; width: number;
  profile: [number, number][];
}
export interface PropDef { kind: 'cone' | 'barrier'; x: number; z: number; yaw: number }
export interface TreeDef { x: number; z: number; scale: number; kind: number }
export interface Rect { x0: number; z0: number; x1: number; z1: number }

export const ROAD_WIDTH = 10;
export const BOUNDS = { x: 99, z: 52 };

/** Teststrecke: Rundkurs plus Hof in der Mitte. Reine Daten + Kollisionskörper, keine Grafik. */
export class Track {
  readonly path: PathPoint[] = [];
  readonly length: number;
  readonly potholes: Pothole[] = [];
  readonly extrusions: Extrusion[] = [];
  readonly props: PropDef[] = [];
  readonly trees: TreeDef[] = [];
  readonly yards: Rect[] = [
    { x0: -34, z0: -17, x1: 42, z1: 17 },
    { x0: -36, z0: -31, x1: -26, z1: -16 },
    { x0: 40, z0: -14, x1: 41, z1: 14 },
    { x0: 28, z0: 16, x1: 38, z1: 31 },
  ];
  readonly spawn = { x: -46, z: -35, yaw: Math.PI / 2 };
  private grid = new Uint8Array(220 * 120);

  constructor(world: RAPIER.World) {
    this.length = this.buildPath();
    this.buildGrid();
    this.buildFeatures();
    this.buildTrees();
    this.buildColliders(world);
  }

  private buildPath() {
    let x = -50, z = -35, yaw = Math.PI / 2, s = 0;
    const ds = 1;
    const line = (len: number) => {
      const n = Math.round(len / ds);
      for (let i = 0; i < n; i++) {
        this.path.push({ x, z, yaw, s });
        x += Math.sin(yaw) * (len / n); z += Math.cos(yaw) * (len / n); s += len / n;
      }
    };
    // positiver Winkel = Rechtskurve
    const arc = (r: number, deg: number) => {
      const a = (deg * Math.PI) / 180, len = r * Math.abs(a), n = Math.round(len / ds), d = a / n;
      const chord = 2 * r * Math.sin(Math.abs(d) / 2);
      for (let i = 0; i < n; i++) {
        this.path.push({ x, z, yaw, s });
        const mid = yaw - d / 2;
        x += Math.sin(mid) * chord; z += Math.cos(mid) * chord;
        yaw -= d; s += len / n;
      }
    };
    line(100); arc(35, 180); line(100);
    arc(12, 90); arc(11.5, -90); arc(11.5, 180); arc(11.5, -90); arc(12, 90);
    return s;
  }

  private cell(x: number, z: number) {
    const i = Math.floor(x + 110), j = Math.floor(z + 60);
    return i < 0 || j < 0 || i >= 220 || j >= 120 ? -1 : j * 220 + i;
  }

  private buildGrid() {
    const r = ROAD_WIDTH / 2;
    for (const p of this.path) for (let dx = -6; dx <= 6; dx++) for (let dz = -6; dz <= 6; dz++) {
      const cx = Math.floor(p.x + dx) + 0.5, cz = Math.floor(p.z + dz) + 0.5;
      if (Math.hypot(cx - p.x, cz - p.z) <= r + 0.3) { const c = this.cell(cx, cz); if (c >= 0) this.grid[c] = 1; }
    }
    for (const y of this.yards) for (let x = y.x0; x < y.x1; x++) for (let z = y.z0; z < y.z1; z++) {
      const c = this.cell(x + 0.5, z + 0.5); if (c >= 0) this.grid[c] = 1;
    }
  }

  isOffroad(x: number, z: number) {
    const c = this.cell(x, z);
    return c < 0 || this.grid[c] === 0;
  }

  /** Nächster Straßenpunkt mit genug Abstand zu Rampen */
  safeSpot(x: number, z: number) {
    let best = this.path[0], bd = Infinity;
    for (const p of this.path) {
      const d = (p.x - x) ** 2 + (p.z - z) ** 2;
      if (d < bd && !this.extrusions.some(e => e.kind === 'ramp' && Math.hypot(e.x - p.x, e.z - p.z) < 10)) { bd = d; best = p; }
    }
    return best;
  }

  potholeDepth(x: number, z: number) {
    let d = 0;
    for (const p of this.potholes) {
      const q = Math.hypot(x - p.x, z - p.z) / p.r;
      if (q < 1) { const t = clamp((1 - q) / 0.35, 0, 1); d = Math.max(d, p.depth * t * t * (3 - 2 * t)); }
    }
    return d;
  }

  private buildFeatures() {
    const hole = (x: number, z: number, r: number, depth = 0.3) => this.potholes.push({ x, z, r, depth });
    // Schlaglochpiste auf der Startgeraden
    hole(-22, -37.4, 0.95); hole(-17, -33.2, 1.1); hole(-13, -36.2, 0.85); hole(-8, -38, 1.0);
    hole(-6.5, -32.4, 0.9); hole(-2, -35.2, 1.2, 0.36); hole(3, -37.6, 0.9); hole(5, -32.6, 1.05);

    const bump = (x: number, z: number, yaw: number, h: number, len: number, width: number) => {
      const profile: [number, number][] = [];
      for (let i = 0; i <= 8; i++) profile.push([(i / 8 - 0.5) * len, h * Math.sin((i / 8) * Math.PI) + 0.005]);
      this.extrusions.push({ kind: 'bump', x, z, yaw, width, profile });
    };
    bump(20, -35, Math.PI / 2, 0.17, 1.7, ROAD_WIDTH);
    bump(30, -35, Math.PI / 2, 0.17, 1.7, ROAD_WIDTH);

    // Sprungschanze auf der Gegengeraden, linke Spur (rechts kommt man vorbei)
    this.extrusions.push({
      kind: 'ramp', x: 6, z: 37, yaw: -Math.PI / 2, width: 5.6,
      profile: [[-5, 0.005], [-3.6, 0.16], [-2.2, 0.42], [-0.6, 0.8], [1.2, 1.25], [2.2, 1.5]],
    });
    // Rüttelpiste
    const waves: [number, number][] = [];
    for (let i = 0; i <= 48; i++) waves.push([i * 0.25 - 6, 0.005 + 0.055 * (1 - Math.cos((i / 48) * Math.PI * 2 * 6))]);
    this.extrusions.push({ kind: 'waves', x: -34, z: 35, yaw: -Math.PI / 2, width: ROAD_WIDTH, profile: waves });

    // Buckelbrücke im Hof
    const arch: [number, number][] = [];
    for (let i = 0; i <= 18; i++) arch.push([i * 1.4 - 12.6, 0.005 + 1.15 * (1 - Math.cos((i / 18) * Math.PI * 2))]);
    this.extrusions.push({ kind: 'bridge', x: -14, z: 0, yaw: Math.PI / 2, width: 6.5, profile: arch });

    // Slalom im Hof
    for (let i = 0; i < 5; i++) this.props.push({ kind: 'cone', x: 8 + i * 7, z: 0, yaw: 0 });
    // Baustelle: linke Spur der Gegengeraden gesperrt
    for (let i = 0; i < 3; i++) this.props.push({ kind: 'barrier', x: 40, z: 36.2 + i * 1.7 - 0.4, yaw: Math.PI / 2 });
    for (let i = 0; i < 7; i++) this.props.push({ kind: 'cone', x: 38.5 - i * 2.4, z: 35, yaw: 0 });
    for (let i = 0; i < 2; i++) this.props.push({ kind: 'barrier', x: 34 - i * 6, z: 37.8, yaw: 0.4 + i });
    // Hütchen am Kurveneingang
    for (let i = 0; i < 4; i++) this.props.push({ kind: 'cone', x: 47 + i * 2.2, z: -40.6, yaw: 0 });
  }

  private buildTrees() {
    const r = rng(7);
    for (let tries = 0; this.trees.length < 60 && tries < 4000; tries++) {
      const x = (r() * 2 - 1) * (BOUNDS.x - 4), z = (r() * 2 - 1) * (BOUNDS.z - 4);
      let ok = true;
      for (const p of this.path) if (Math.hypot(p.x - x, p.z - z) < 9.5) { ok = false; break; }
      if (ok) for (const y of this.yards) if (x > y.x0 - 4 && x < y.x1 + 4 && z > y.z0 - 4 && z < y.z1 + 4) { ok = false; break; }
      if (ok) for (const t of this.trees) if (Math.hypot(t.x - x, t.z - z) < 4.5) { ok = false; break; }
      if (ok) this.trees.push({ x, z, scale: 0.8 + r() * 0.6, kind: Math.floor(r() * 3) });
    }
  }

  private buildColliders(world: RAPIER.World) {
    const g = groups(GROUP.STATIC, ALL);
    const fixed = world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
    const add = (d: RAPIER.ColliderDesc, friction = 0.8) => world.createCollider(d.setFriction(friction).setCollisionGroups(g), fixed);
    add(RAPIER.ColliderDesc.cuboid(160, 2, 120).setTranslation(0, -2, 0));
    for (const sx of [-1, 1]) add(RAPIER.ColliderDesc.cuboid(1, 6, BOUNDS.z + 4).setTranslation(sx * (BOUNDS.x + 1), 5, 0), 0.1);
    for (const sz of [-1, 1]) add(RAPIER.ColliderDesc.cuboid(BOUNDS.x + 4, 6, 1).setTranslation(0, 5, sz * (BOUNDS.z + 1)), 0.1);
    for (const t of this.trees) add(RAPIER.ColliderDesc.cylinder(2, 0.38 * t.scale).setTranslation(t.x, 2, t.z), 0.3);
    for (const e of this.extrusions) {
      const s = Math.sin(e.yaw), c = Math.cos(e.yaw), hw = e.width / 2;
      for (let i = 0; i + 1 < e.profile.length; i++) {
        const pts: number[] = [];
        for (const [d, h] of [e.profile[i], e.profile[i + 1]]) for (const side of [-hw, hw]) for (const y of [-0.4, h]) {
          pts.push(e.x + s * d + c * side, y, e.z + c * d - s * side);
        }
        const hull = RAPIER.ColliderDesc.convexHull(new Float32Array(pts));
        if (hull) add(hull);
      }
    }
  }
}
