import { Quaternion, Vector3 } from 'three';
import { BED, GRAVITY, PACKAGES, PackageKind, PackageSpec, STEP } from './tuning';
import { ALL, GROUP, RAPIER, SimEvent, Tracked, clamp, groups } from './world';
import type { Van } from './van';
import type { Level } from './level';
import { STRAPS } from './upgrades';

export type PackageState = 'flying' | 'loaded' | 'loose' | 'delivered' | 'gone';

export class Package {
  readonly tracked: Tracked;
  readonly spec: PackageSpec;
  state: PackageState = 'flying';
  health = 100;
  /** kurzer optischer Stauch-Impuls, klingt in der Grafik ab */
  squash = 0;
  readonly prevVel = new Vector3();
  grace = 0;
  /** Nummer des Kunden auf der Tour */
  stop = 0;
  hopTimer = 2;
  hopping = 0;
  offTime = 0;
  // Flug auf die Ladefläche
  t = 0; dur = 0.7; delay = 0;
  readonly from = new Vector3();
  readonly fromQ = new Quaternion();
  readonly slot = new Vector3();
  /** gesetzt = fliegt zum Kunden statt auf die Ladefläche */
  dest: Vector3 | null = null;
  /** Restzeit des Zünders in Sekunden, null = tickt nicht */
  fuse: number | null = null;

  constructor(world: RAPIER.World, readonly id: number, kind: PackageKind, slip = 1) {
    this.spec = PACKAGES[kind];
    const { size, mass, friction, restitution } = this.spec;
    const body = world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic().setTranslation(0, 50, 0).setCcdEnabled(true).setAngularDamping(0.4).setLinearDamping(0.02),
    );
    world.createCollider(
      RAPIER.ColliderDesc.cuboid(size.x / 2, size.y / 2, size.z / 2)
        .setMass(mass).setFriction(friction * slip).setRestitution(restitution)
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
  /** Zünder laufen nur während der Fahrt */
  ticking = true;
  /** Stufe der Spanngurte, 0 = keine */
  straps = 0;
  /** Bei Regen rutschen die Pakete leichter */
  slip = 1;
  private nextId = 1;
  private inv = new Quaternion();
  private tmp = new Vector3();

  constructor(
    private world: RAPIER.World,
    private van: Van,
    private level: Level,
    private emit: (e: SimEvent) => void,
    private random: () => number,
  ) { van.onRescue = () => this.carry(); }

  clear() {
    for (const p of this.list) this.world.removeRigidBody(p.tracked.body);
    this.list.length = 0;
  }

  /** Neue Ladung: Pakete plumpsen nacheinander auf die Ladefläche */
  load(kinds: PackageKind[], fuse = 45) {
    this.clear();
    kinds.forEach((k, i) => {
      const p = new Package(this.world, this.nextId++, k, this.slip);
      if (k === 'ticking') p.fuse = fuse;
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
    if (p.state !== 'loose' || p.broken) return false;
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
      p.state = 'flying'; p.dest = null; p.t = 0; p.delay = n * 0.14;
      p.from.copy(p.tracked.cur.p); p.fromQ.copy(p.tracked.cur.q);
      p.tracked.body.setEnabled(false);
      n++;
    }
    return n;
  }

  /** Alles von der Ladefläche zum Kunden werfen */
  deliver(door: { x: number; y: number; z: number }, stop = 0) {
    let n = 0;
    for (const p of this.list) if (p.state === 'loaded' && p.stop === stop) {
      p.state = 'flying'; p.dest = new Vector3(door.x, door.y, door.z); p.t = 0; p.delay = 0.25 + n * 0.32;
      p.from.copy(p.tracked.cur.p); p.fromQ.copy(p.tracked.cur.q);
      p.tracked.body.setEnabled(false); n++;
    }
    return n;
  }

  /** Ladung bleibt bei einer Rettung relativ zum Wagen liegen */
  private carry() {
    const inv = this.van.quat.clone().invert();
    const keep = this.van.up.y > 0.5 ? this.list.filter(p => p.state === 'loaded').map(p => ({ p, l: this.local(p), q: inv.clone().multiply(p.tracked.cur.q) })) : [];
    return () => {
      for (const { p, l, q } of keep) {
        const b = p.tracked.body;
        b.setTranslation(this.van.toWorld(l, new Vector3()), true); b.setRotation(this.van.quat.clone().multiply(q), true);
        b.setLinvel({ x: 0, y: 0, z: 0 }, true); b.setAngvel({ x: 0, y: 0, z: 0 }, true);
        p.tracked.snap(); p.grace = 0.8;
      }
    };
  }

  private burn(p: Package) {
    if (p.fuse === null || p.state === 'flying') return;
    p.fuse -= STEP;
    if (p.fuse <= 0) this.explode(p);
  }

  explode(p: Package) {
    const c = p.tracked.cur.p.clone(), R = 4.6;
    p.fuse = null; p.health = 0; p.state = 'gone'; p.tracked.body.setEnabled(false);
    for (const o of this.list) {
      if (o.state !== 'loaded' && o.state !== 'loose') continue;
      const d = o.tracked.cur.p.clone().sub(c), k = 1 - d.length() / R;
      if (k <= 0) continue;
      d.normalize().multiplyScalar(4.5 * k); d.y = 3 + 4 * k;
      const m = o.spec.mass; o.tracked.body.applyImpulse({ x: d.x * m, y: d.y * m, z: d.z * m }, true);
      o.health = clamp(o.health - 55 * k, 0, 100); o.grace = 0.1; o.squash = 1;
      if (o.health <= 0) this.emit({ type: 'packageBroken', pos: o.tracked.cur.p.clone(), id: o.id });
    }
    const k = 1 - this.van.pos.distanceTo(c) / R;
    if (k > 0) { const m = this.van.body.mass(); this.van.body.applyImpulseAtPoint({ x: 0, y: -2.6 * k * m * 0.4, z: 0 }, c, true); this.van.body.applyImpulse({ x: 0, y: 3.2 * k * m, z: 0 }, true); }
    this.emit({ type: 'explosion', pos: c, id: p.id });
  }

  private splash(p: Package) {
    const c = p.tracked.cur.p;
    if (c.y > 0.55 || !this.level.inWater(c.x, c.z)) return;
    this.emit({ type: 'splash', pos: c.clone(), big: false });
    const s = this.level.safeSpot(c.x, c.z), b = p.tracked.body;
    b.setTranslation({ x: s.x + (this.random() - 0.5) * 3, y: 1.4, z: s.z + (this.random() - 0.5) * 3 }, true);
    b.setLinvel({ x: 0, y: 1, z: 0 }, true); b.setAngvel({ x: 1, y: 2, z: 0 }, true);
    p.tracked.snap(); p.health = clamp(p.health - 20, 0, 100); p.grace = 0.6; p.squash = 1;
    if (p.state === 'loaded') p.state = 'loose', this.emit({ type: 'packageLost', pos: p.tracked.cur.p.clone(), id: p.id });
  }

  preStep() {
    for (const p of this.list) {
      if (p.state === 'delivered' || p.state === 'gone') continue;
      const b = p.tracked.body;
      if (p.state === 'flying') { this.fly(p); continue; }
      if (p.spec.kind === 'bouncy' && !p.broken) this.hop(p);
      if (this.straps && p.state === 'loaded' && p.offTime === 0 && p.grace === 0) this.strap(p);
      const v = b.linvel();
      p.prevVel.set(v.x, v.y - GRAVITY * STEP, v.z);
    }
  }

  /** Gurt drückt das Paket auf die Ladefläche und bremst Rutschen. Innere Kraft: der Wagen spürt das Gegenteil. */
  private strap(p: Package) {
    const { down, hold } = STRAPS[this.straps], b = p.tracked.body, van = this.van.body, at = p.tracked.cur.p, m = p.spec.mass;
    const v = b.linvel(), w = van.velocityAtPoint(at), j = this.tmp.set(w.x - v.x, w.y - v.y, w.z - v.z);
    j.clampLength(0, hold * STEP).addScaledVector(this.van.up, -down * STEP).multiplyScalar(m);
    b.applyImpulse(j, true); van.applyImpulseAtPoint({ x: -j.x, y: -j.y, z: -j.z }, at, true);
  }

  private fly(p: Package) {
    if (p.delay > 0) { p.delay -= STEP; return; }
    p.t = Math.min(1, p.t + STEP / p.dur);
    const b = p.tracked.body, e = p.t * p.t * (3 - 2 * p.t);
    // Ziel liegt etwas über dem Stellplatz, damit das Paket sichtbar hineinplumpst
    const target = p.dest ?? this.van.toWorld(this.tmp.copy(p.slot).setY(p.slot.y + 0.25), new Vector3());
    const pos = new Vector3().lerpVectors(p.from, target, e);
    pos.y += Math.sin(p.t * Math.PI) * 2.2;
    const q = p.fromQ.clone().slerp(this.van.quat, e);
    b.setTranslation(pos, false); b.setRotation(q, false);
    if (p.t >= 1 && p.dest) { p.state = 'delivered'; p.fuse = null; this.emit({ type: 'packageDelivered', pos, id: p.id }); return; }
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
      if (p.state === 'delivered' || p.state === 'gone') continue;
      p.tracked.push();
      if (this.ticking) this.burn(p);
      if (p.state === 'flying' || !p.tracked.body.isEnabled()) continue;
      this.splash(p);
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
      if (p.tracked.cur.p.y < -10) { const s = this.level.safeSpot(p.tracked.cur.p.x, p.tracked.cur.p.z); b.setTranslation({ x: s.x, y: 2, z: s.z }, true); };
    }
  }
}
