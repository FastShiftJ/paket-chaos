import { Vector3 } from 'three';
import { ALL, GROUP, RAPIER, SimEvent, Tracked, groups } from './world';
import type { PropDef } from './track';

/** Umwerfbare Gegenstände: Hütchen und Baustellen-Absperrungen */
export class Prop {
  readonly tracked: Tracked;
  private lastHit = 0;
  private prevSpeed = 0;
  constructor(world: RAPIER.World, readonly def: PropDef) {
    const y = def.kind === 'cone' ? 0.36 : 0.5;
    const body = world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic().setTranslation(def.x, y, def.z)
        .setRotation({ x: 0, y: Math.sin(def.yaw / 2), z: 0, w: Math.cos(def.yaw / 2) })
        .setAngularDamping(0.6),
    );
    const g = groups(GROUP.PROP, ALL);
    if (def.kind === 'cone') {
      world.createCollider(RAPIER.ColliderDesc.cuboid(0.26, 0.05, 0.26).setTranslation(0, -0.31, 0).setMass(3).setCollisionGroups(g).setRestitution(0.3), body);
      world.createCollider(RAPIER.ColliderDesc.cone(0.32, 0.2).setTranslation(0, 0.04, 0).setMass(0.7).setCollisionGroups(g).setRestitution(0.3), body);
    } else {
      world.createCollider(RAPIER.ColliderDesc.cuboid(0.8, 0.5, 0.2).setMass(22).setCollisionGroups(g).setRestitution(0.1), body);
    }
    this.tracked = new Tracked(body);
  }
  postStep(time: number, emit: (e: SimEvent) => void) {
    const b = this.tracked.body;
    this.tracked.push();
    if (b.isSleeping()) { this.prevSpeed = 0; return; }
    const v = b.linvel(), s = Math.hypot(v.x, v.y, v.z);
    if (s - this.prevSpeed > 2.5 && time - this.lastHit > 0.8) {
      this.lastHit = time;
      const t = b.translation();
      emit({ type: 'propHit', pos: new Vector3(t.x, t.y + 0.4, t.z), speed: s });
    }
    this.prevSpeed = s;
  }
  reset() {
    const b = this.tracked.body, d = this.def;
    b.setTranslation({ x: d.x, y: d.kind === 'cone' ? 0.36 : 0.5, z: d.z }, true);
    b.setRotation({ x: 0, y: Math.sin(d.yaw / 2), z: 0, w: Math.cos(d.yaw / 2) }, true);
    b.setLinvel({ x: 0, y: 0, z: 0 }, true); b.setAngvel({ x: 0, y: 0, z: 0 }, true);
    this.prevSpeed = 0; this.tracked.snap();
  }
}
