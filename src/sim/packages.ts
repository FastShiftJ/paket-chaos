import { Quaternion, Vector3 } from 'three';
import { BED, GRAVITY, PACKAGES, PackageKind, PackageSpec, STEP } from './tuning';
import { ALL, GROUP, RAPIER, SimEvent, Tracked, clamp, groups } from './world';
import type { Van } from './van';

export type PackageState = 'flying' | 'loaded' | 'loose';

export class Package {
  readonly tracked: Tracked;
  readonly spec: PackageSpec;
  state: PackageState = 'flying';
  health = 100;
  /** kurzer optischer Stauch-Impuls, klingt in der Grafik ab */
  squash = 0;
  readonly prevVel = new Vector3();
  grace = 0;
  hopTimer = 2;
  hopping = 0;
  offTime = 0;
  // Flug auf die Ladefläche
  t = 0; dur = 0.7; delay = 0;
  readonly from = new Vector3();
  readonly fromQ = new Quaternion();
  readonly slot = new Vector3();

  constructor(world: RAPIER.World, readonly id: number, kind: PackageKind) {
    this.spec = PACKAGES[kind];
    const { size, mass, friction, restitution } = this.spec;
    const body = world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic().setTranslation(0, 50, 0).setCcdEnabled(true).setAngularDamping(0.4).setLinearDamping(0.02),
    );
    world.createCollider(
      RAPIER.ColliderDesc.cuboid(size.x / 2, size.y / 2, size.z / 2)
        .setMass(mass).setFriction(friction).setRestitution(restitution)
        .setRestitutionCombineRule(kind === 'bouncy' ? RAPIER.CoefficientCombineRule.Max : RAPIER.CoefficientCombineRule.Average)
        .setCollisionGroups(groups(GROUP.PACKAGE, ALL)),
      body,
    );
    body.setEnabled(false);
    this.tracked = new Tracked(body);
  }
  get broken() { return this.health <= 0; }
}

export const PICKUP_RADIUS = 7;
export const PICKUP_SPEED = 3;

export class PackageManager {
  readonly list: Package[] = [];
  private nextId = 1;
  private inv = new Quaternion();
  private tmp = new Vector3();

  constructor(
    private world: RAPIER.World,
    private van: Van,
    private emit: (e: SimEvent) => void,
    private random: () => number,
  ) {}

  clear() {
    for (const p of this.list) this.world.removeRigidBody(p.tracked.body);
    this.list.length = 0;
  }

  /** Neue Ladung: Pakete plumpsen nacheinander auf die Ladefläche */
  load(kinds: PackageKind[]) {
    this.clear();
    kinds.forEach((k, i) => {
      const p = new Package(this.world, this.nextId++, k);
      this.list.push(p);
      this.findSlot(p);
      p.from.copy(p.slot).add(this.tmp.set((this.random() - 0.5) * 2, 7, -1.5));
      this.van.toWorld(p.from, p.from);
      p.delay = 0.12 * i;
      p.tracked.body.setTranslation(p.from, false);
      p.tracked.snap();
    });
  }

  local(p: Package, out = new Vector3()) {
    this.inv.copy(this.van.quat).invert();
    return out.copy(p.tracked.cur.p).sub(this.van.pos).applyQuaternion(this.inv);
  }

  isOnBed(p: Package) {
    const l = this.local(p);
    return Math.abs(l.x) < BED.halfWidth + 0.3 && l.z > BED.zMin - 0.3 && l.z < BED.zMax + 1.6
      && l.y > BED.floorY && l.y < 3.6 && this.van.up.y > 0.3;
  }

  /** Sucht den niedrigsten freien Platz auf der Ladefläche */
  private findSlot(p: Package) {
    const s = p.spec.size;
    let best = Infinity;
    const others = this.list.filter(o => o !== p && (o.state === 'loaded' || o.state === 'flying'));
    for (let iz = 0; iz < 4; iz++) for (const x of [0.48, -0.48]) {
      const z = 0.2 - iz * 0.76;
      let top = BED.floorY;
      for (const o of others) {
        const l = o.state === 'flying' ? o.slot : this.local(o);
        const os = o.spec.size;
        if (Math.abs(l.x - x) < (os.x + s.x) / 2 - 0.04 && Math.abs(l.z - z) < (os.z + s.z) / 2 - 0.04) {
          top = Math.max(top, l.y + os.y / 2);
        }
      }
      if (top < best - 0.05) { best = top; p.slot.set(x, top + s.y / 2, z); }
    }
  }

  pickable(p: Package) {
    if (p.state !== 'loose') return false;
    return p.tracked.cur.p.distanceTo(this.van.pos) < PICKUP_RADIUS;
  }

  canPickUp() {
    return this.van.speed < PICKUP_SPEED && this.van.up.y > 0.7 && this.list.some(p => this.pickable(p));
  }

  pickUp() {
    if (!this.canPickUp()) return 0;
    let n = 0;
    for (const p of this.list) if (this.pickable(p)) {
      this.findSlot(p);
      p.state = 'flying'; p.t = 0; p.delay = n * 0.14;
      p.from.copy(p.tracked.cur.p); p.fromQ.copy(p.tracked.cur.q);
      p.tracked.body.setEnabled(false);
      n++;
    }
    return n;
  }

  preStep() {
    for (const p of this.list) {
      const b = p.tracked.body;
      if (p.state === 'flying') { this.fly(p); continue; }
      if (p.spec.kind === 'bouncy' && !p.broken) this.hop(p);
      const v = b.linvel();
      p.prevVel.set(v.x, v.y - GRAVITY * STEP, v.z);
    }
  }

  private fly(p: Package) {
    if (p.delay > 0) { p.delay -= STEP; return; }
    p.t = Math.min(1, p.t + STEP / p.dur);
    const b = p.tracked.body, e = p.t * p.t * (3 - 2 * p.t);
    // Ziel liegt etwas über dem Stellplatz, damit das Paket sichtbar hineinplumpst
    const target = this.van.toWorld(this.tmp.copy(p.slot).setY(p.slot.y + 0.25), new Vector3());
    const pos = new Vector3().lerpVectors(p.from, target, e);
    pos.y += Math.sin(p.t * Math.PI) * 2.2;
    const q = p.fromQ.clone().slerp(this.van.quat, e);
    b.setTranslation(pos, false); b.setRotation(q, false);
    if (p.t >= 1) {
      b.setEnabled(true);
      const vv = this.van.body.velocityAtPoint(pos);
      b.setLinvel({ x: vv.x, y: vv.y - 0.6, z: vv.z }, true);
      b.setAngvel(this.van.body.angvel(), true);
      p.state = 'loaded'; p.grace = 0.6; p.squash = 1; p.offTime = 0;
      p.hopTimer = 2 + this.random() * 2;
      this.emit({ type: 'packageLoaded', pos, id: p.id });
    }
  }

  /** Hüpfpakete haben ein Eigenleben */
  private hop(p: Package) {
    p.hopTimer -= STEP;
    p.hopping = Math.max(0, p.hopping - STEP);
    if (p.hopTimer > 0) return;
    p.hopTimer = 1.4 + this.random() * 2.2;
    const b = p.tracked.body, m = p.spec.mass;
    const ref = p.state === 'loaded' ? this.van.body.velocityAtPoint(p.tracked.cur.p) : { x: 0, y: 0, z: 0 };
    if (Math.abs(b.linvel().y - ref.y) > 0.8) return; // gerade in der Luft
    const up = 1.9 + this.random() * 0.9;
    b.applyImpulse({ x: (this.random() - 0.5) * 0.9 * m, y: up * m, z: (this.random() - 0.5) * 0.9 * m }, true);
    b.applyTorqueImpulse({ x: (this.random() - 0.5) * 0.5, y: (this.random() - 0.5) * 0.6, z: (this.random() - 0.5) * 0.5 }, true);
    p.squash = 0.8; p.hopping = 0.15;
    this.emit({ type: 'packageHop', pos: p.tracked.cur.p.clone(), id: p.id });
  }

  postStep() {
    const d = new Vector3();
    for (const p of this.list) {
      p.tracked.push();
      if (p.state === 'flying') continue;
      const b = p.tracked.body;
      p.grace = Math.max(0, p.grace - STEP);
      if (!b.isSleeping()) {
        const v = b.linvel();
        const dv = d.set(v.x, v.y, v.z).sub(p.prevVel).length();
        if (dv > p.spec.damageFrom && p.grace === 0) {
          const before = p.health;
          p.health = clamp(p.health - (dv - p.spec.damageFrom) * p.spec.damagePerSpeed, 0, 100);
          this.emit({ type: 'packageHit', pos: p.tracked.cur.p.clone(), speed: dv, id: p.id, damage: before - p.health });
          if (before > 0 && p.health <= 0) this.emit({ type: 'packageBroken', pos: p.tracked.cur.p.clone(), id: p.id });
          p.grace = 0.05;
        }
        if (dv > 1.2) p.squash = Math.max(p.squash, clamp(dv / 5, 0, 1));
      }
      if (p.state === 'loaded') {
        p.offTime = this.isOnBed(p) ? 0 : p.offTime + STEP;
        if (p.offTime > 0.25) {
          p.state = 'loose';
          this.emit({ type: 'packageLost', pos: p.tracked.cur.p.clone(), id: p.id });
        }
      } else if (this.isOnBed(p)) {
        // zufällig selbst wieder auf der Ladefläche gelandet
        p.offTime -= STEP;
        if (p.offTime < -0.6) p.state = 'loaded', p.offTime = 0;
      }
      if (p.tracked.cur.p.y < -10) b.setTranslation({ x: 0, y: 3, z: -35 }, true);
    }
  }
}
