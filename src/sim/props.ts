import { Vector3 } from 'three';
import { ALL, GROUP, RAPIER, SimEvent, Tracked, groups } from './world';
import type { PropDef, PropKind } from './level';

/** Halbe Höhe = Abstand vom Ursprung zum Boden */
export const PROP_BASE: Record<PropKind, number> = { cone: 0.36, barrier: 0.5, lamp: 1.9, bin: 0.5, car: 0.72 };

/** Umwerfbare Gegenstände. Schlafen, bis sie jemand anfährt. */
export class Prop {
  readonly tracked: Tracked;
  private lastHit = 0;
  private prevSpeed = 0;
  constructor(world: RAPIER.World, readonly def: PropDef) {
    const y = PROP_BASE[def.kind], g = groups(GROUP.PROP, ALL);
    const body = world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic().setTranslation(def.x, y, def.z)
        .setRotation({ x: 0, y: Math.sin(def.yaw / 2), z: 0, w: Math.cos(def.yaw / 2) })
        .setAngularDamping(0.6),
    );
    const C = RAPIER.ColliderDesc;
    const add = (d: RAPIER.ColliderDesc, mass: number, bounce = 0.1, friction = 0.6) => world.createCollider(d.setMass(mass).setCollisionGroups(g).setRestitution(bounce).setFriction(friction), body);
    if (def.kind === 'cone') {
      add(C.cuboid(0.26, 0.05, 0.26).setTranslation(0, -0.31, 0), 3, 0.3);
      add(C.cone(0.32, 0.2).setTranslation(0, 0.04, 0), 0.7, 0.3);
    } else if (def.kind === 'barrier') add(C.cuboid(0.8, 0.5, 0.2), 22);
    else if (def.kind === 'bin') add(C.cylinder(0.5, 0.32), 9, 0.25);
    else if (def.kind === 'lamp') {
      add(C.cylinder(0.12, 0.34).setTranslation(0, -1.78, 0), 26);
      add(C.cylinder(1.8, 0.08).setTranslation(0, 0, 0), 4);
      add(C.ball(0.26).setTranslation(0, 1.9, 0), 1.5, 0.3);
    } else {
      add(C.cuboid(0.85, 0.36, 1.85).setTranslation(0, -0.18, 0), 420, 0.1, 0.75);
      add(C.cuboid(0.7, 0.3, 0.95).setTranslation(0, 0.45, -0.1), 60);
    }
    this.tracked = new Tracked(body);
  }
  postStep(time: number, emit: (e: SimEvent) => void) {
    const b = this.tracked.body;
    if (b.isSleeping()) { if (this.prevSpeed !== 0) { this.tracked.snap(); this.prevSpeed = 0; } return; }
    this.tracked.push();
    const v = b.linvel(), s = Math.hypot(v.x, v.y, v.z);
    if (s - this.prevSpeed > (this.def.kind === 'car' ? 0.7 : 2.5) && time - this.lastHit > 0.8) {
      this.lastHit = time;
      const t = b.translation();
      emit({ type: 'propHit', pos: new Vector3(t.x, t.y + 0.4, t.z), speed: s });
    }
    this.prevSpeed = Math.max(s, 1e-6);
  }
  reset() {
    const b = this.tracked.body, d = this.def;
    b.setTranslation({ x: d.x, y: PROP_BASE[d.kind], z: d.z }, true);
    b.setRotation({ x: 0, y: Math.sin(d.yaw / 2), z: 0, w: Math.cos(d.yaw / 2) }, true);
    b.setLinvel({ x: 0, y: 0, z: 0 }, true); b.setAngvel({ x: 0, y: 0, z: 0 }, true);
    this.prevSpeed = 0; this.tracked.snap();
  }
}
