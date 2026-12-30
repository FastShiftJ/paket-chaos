import { ALL, GROUP, RAPIER, clamp, groups } from './world';

export interface PathPoint { x: number; z: number; yaw: number; s: number }
export interface Pothole { x: number; z: number; r: number; depth: number }
/** Entlang der Fahrtrichtung extrudiertes Höhenprofil (Rampe, Brücke, Bodenwelle ...) */
export interface Extrusion {
  kind: 'ramp' | 'bridge' | 'bump' | 'waves';
  x: number; z: number; yaw: number; width: number;
  profile: [number, number][];
}
export type PropKind = 'cone' | 'barrier' | 'lamp' | 'bin' | 'car';
export interface PropDef { kind: PropKind; x: number; z: number; yaw: number }
export interface TreeDef { x: number; z: number; scale: number; kind: number }
export interface Rect { x0: number; z0: number; x1: number; z1: number }
/** Unbeweglicher Quader. Ohne Farbe unsichtbar (z. B. Kollisionskörper eines Hauses). */
export interface Solid { x: number; y: number; z: number; hx: number; hy: number; hz: number; ry?: number; rz?: number; color?: string; building?: boolean }

export const rectAt = (x: number, z: number, w: number, d: number): Rect => ({ x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2 });
export const inRect = (r: Rect, x: number, z: number, grow = 0) => x > r.x0 - grow && x < r.x1 + grow && z > r.z0 - grow && z < r.z1 + grow;
export const overlaps = (a: Rect, b: Rect, grow = 0) => a.x0 < b.x1 + grow && a.x1 > b.x0 - grow && a.z0 < b.z1 + grow && a.z1 > b.z0 - grow;

/** Gemeinsame Grundlage von Teststrecke und Stadt: Daten, Abfragen und Kollisionskörper, keine Grafik. */
export abstract class Level {
  abstract readonly name: 'track' | 'town';
  abstract readonly bounds: { x: number; z: number };
  abstract readonly spawn: { x: number; z: number; yaw: number };
  /** Punkte auf der Straße mit Fahrtrichtung, zum Zurücksetzen */
  readonly path: PathPoint[] = [];
  readonly potholes: Pothole[] = [];
  readonly extrusions: Extrusion[] = [];
  readonly props: PropDef[] = [];
  readonly trees: TreeDef[] = [];
  readonly solids: Solid[] = [];
  readonly water: Rect[] = [];
  private paved = new Set<number>();

  private cell(x: number, z: number) { return (Math.floor(x) + 512) * 1024 + Math.floor(z) + 512; }
  protected pave(test: (x: number, z: number) => boolean, area: Rect) {
    for (let x = Math.floor(area.x0); x <= area.x1; x++) for (let z = Math.floor(area.z0); z <= area.z1; z++) {
      if (test(x + 0.5, z + 0.5)) this.paved.add(this.cell(x, z));
    }
  }
  isOffroad(x: number, z: number) { return !this.paved.has(this.cell(x, z)); }
  inWater(x: number, z: number) { return this.water.some(w => inRect(w, x, z, -0.3)); }

  /** Nächster Straßenpunkt mit genug Abstand zu Rampen und Brücken; yaw hilft, die Richtung zu behalten */
  safeSpot(x: number, z: number, yaw?: number) {
    let best = this.path[0], bd = Infinity;
    for (const p of this.path) {
      const d = (p.x - x) ** 2 + (p.z - z) ** 2;
      if (d >= bd) continue;
      if (this.extrusions.some(e => (e.kind === 'ramp' || e.kind === 'bridge') && Math.hypot(e.x - p.x, e.z - p.z) < (e.kind === 'ramp' ? 10 : 17))) continue;
      if (this.water.some(w => inRect(w, p.x, p.z, 4))) continue;
      bd = d; best = p;
    }
    if (yaw !== undefined && this.name === 'town' && Math.cos(yaw - best.yaw) < 0) return { ...best, yaw: best.yaw + Math.PI };
    return best;
  }

  potholeDepth(x: number, z: number) {
    let d = 0;
    for (const p of this.potholes) {
      const dx = x - p.x, dz = z - p.z;
      if (Math.abs(dx) > p.r || Math.abs(dz) > p.r) continue;
      const q = Math.hypot(dx, dz) / p.r;
      if (q < 1) { const t = clamp((1 - q) / 0.35, 0, 1); d = Math.max(d, p.depth * t * t * (3 - 2 * t)); }
    }
    return d;
  }

  /** Bodenhöhe inklusive Rampen und Brücken */
  heightAt(x: number, z: number) {
    let h = 0;
    for (const e of this.extrusions) {
      const dx = x - e.x, dz = z - e.z, s = Math.sin(e.yaw), c = Math.cos(e.yaw);
      const along = dx * s + dz * c, side = dx * c - dz * s;
      if (Math.abs(side) > e.width / 2) continue;
      for (let i = 0; i + 1 < e.profile.length; i++) {
        const [a, ha] = e.profile[i], [b, hb] = e.profile[i + 1];
        if (along >= a && along <= b) h = Math.max(h, ha + ((hb - ha) * (along - a)) / (b - a));
      }
    }
    return h;
  }

  protected addBump(x: number, z: number, yaw: number, h: number, len: number, width: number) {
    const profile: [number, number][] = [];
    for (let i = 0; i <= 8; i++) profile.push([(i / 8 - 0.5) * len, h * Math.sin((i / 8) * Math.PI) + 0.005]);
    this.extrusions.push({ kind: 'bump', x, z, yaw, width, profile });
  }
  protected addArch(x: number, z: number, yaw: number, h: number, len: number, width: number) {
    const profile: [number, number][] = [], n = 18;
    for (let i = 0; i <= n; i++) profile.push([(i / n - 0.5) * len, 0.005 + (h / 2) * (1 - Math.cos((i / n) * Math.PI * 2))]);
    this.extrusions.push({ kind: 'bridge', x, z, yaw, width, profile });
  }

  protected buildColliders(world: RAPIER.World) {
    const g = groups(GROUP.STATIC, ALL), gb = groups(GROUP.STATIC | GROUP.BUILDING, ALL), B = this.bounds;
    const fixed = world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
    const add = (d: RAPIER.ColliderDesc, friction = 0.8, group = g) => world.createCollider(d.setFriction(friction).setCollisionGroups(group), fixed);
    add(RAPIER.ColliderDesc.cuboid(B.x + 60, 2, B.z + 60).setTranslation(0, -2, 0));
    for (const sx of [-1, 1]) add(RAPIER.ColliderDesc.cuboid(1, 6, B.z + 4).setTranslation(sx * (B.x + 1), 5, 0), 0.1);
    for (const sz of [-1, 1]) add(RAPIER.ColliderDesc.cuboid(B.x + 4, 6, 1).setTranslation(0, 5, sz * (B.z + 1)), 0.1);
    for (const t of this.trees) add(RAPIER.ColliderDesc.cylinder(2, 0.38 * t.scale).setTranslation(t.x, 2, t.z), 0.3);
    for (const s of this.solids) {
      const cy = Math.cos((s.ry ?? 0) / 2), sy = Math.sin((s.ry ?? 0) / 2), cz = Math.cos((s.rz ?? 0) / 2), sz = Math.sin((s.rz ?? 0) / 2);
      add(RAPIER.ColliderDesc.cuboid(s.hx, s.hy, s.hz).setTranslation(s.x, s.y, s.z)
        .setRotation({ x: sy * sz, y: sy * cz, z: cy * sz, w: cy * cz }), 0.2, s.building ? gb : g);
    }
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
