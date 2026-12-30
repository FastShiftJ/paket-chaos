import { RAPIER, rng } from './world';
import { Level, Rect } from './level';

export const ROAD_WIDTH = 10;

/** Teststrecke: Rundkurs plus Hof in der Mitte */
export class Track extends Level {
  readonly name = 'track';
  readonly bounds = { x: 99, z: 52 };
  readonly length: number;
  readonly yards: Rect[] = [
    { x0: -34, z0: -17, x1: 42, z1: 17 },
    { x0: -36, z0: -31, x1: -26, z1: -16 },
    { x0: 40, z0: -14, x1: 41, z1: 14 },
    { x0: 28, z0: 16, x1: 38, z1: 31 },
  ];
  readonly spawn = { x: -46, z: -35, yaw: Math.PI / 2 };

  constructor(world: RAPIER.World) {
    super();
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

  private buildGrid() {
    const r = ROAD_WIDTH / 2 + 0.3;
    for (const p of this.path) this.pave((x, z) => Math.hypot(x - p.x, z - p.z) <= r, { x0: p.x - 6, x1: p.x + 6, z0: p.z - 6, z1: p.z + 6 });
    for (const y of this.yards) this.pave(() => true, { ...y, x1: y.x1 - 1, z1: y.z1 - 1 });
  }

  private buildFeatures() {
    const hole = (x: number, z: number, r: number, depth = 0.3) => this.potholes.push({ x, z, r, depth });
    // Schlaglochpiste auf der Startgeraden
    hole(-22, -37.4, 0.95); hole(-17, -33.2, 1.1); hole(-13, -36.2, 0.85); hole(-8, -38, 1.0);
    hole(-6.5, -32.4, 0.9); hole(-2, -35.2, 1.2, 0.36); hole(3, -37.6, 0.9); hole(5, -32.6, 1.05);

    this.addBump(20, -35, Math.PI / 2, 0.17, 1.7, ROAD_WIDTH);
    this.addBump(30, -35, Math.PI / 2, 0.17, 1.7, ROAD_WIDTH);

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
    this.addArch(-14, 0, Math.PI / 2, 2.3, 25.2, 6.5);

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
      const x = (r() * 2 - 1) * (this.bounds.x - 4), z = (r() * 2 - 1) * (this.bounds.z - 4);
      let ok = true;
      for (const p of this.path) if (Math.hypot(p.x - x, p.z - z) < 9.5) { ok = false; break; }
      if (ok) for (const y of this.yards) if (x > y.x0 - 4 && x < y.x1 + 4 && z > y.z0 - 4 && z < y.z1 + 4) { ok = false; break; }
      if (ok) for (const t of this.trees) if (Math.hypot(t.x - x, t.z - z) < 4.5) { ok = false; break; }
      if (ok) this.trees.push({ x, z, scale: 0.8 + r() * 0.6, kind: Math.floor(r() * 3) });
    }
  }
}
