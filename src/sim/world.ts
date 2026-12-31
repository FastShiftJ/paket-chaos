import RAPIER from '@dimforge/rapier3d-compat';
import { Quaternion, Vector3 } from 'three';
import { GRAVITY, STEP } from './tuning';

export { RAPIER };

export const GROUP = { STATIC: 1, VAN: 2, PACKAGE: 4, PROP: 8, BUILDING: 16 } as const;
export const groups = (member: number, filter: number) => ((member << 16) | filter) >>> 0;
export const ALL = 0xffff;

export type SimEvent =
  | { type: 'vanHit'; pos: Vector3; speed: number }
  | { type: 'vanLand'; pos: Vector3; speed: number; airTime: number }
  | { type: 'pothole'; pos: Vector3; speed: number }
  | { type: 'packageHit'; pos: Vector3; speed: number; id: number; damage: number }
  | { type: 'packageBroken'; pos: Vector3; id: number }
  | { type: 'packageHop'; pos: Vector3; id: number }
  | { type: 'packageLost'; pos: Vector3; id: number }
  | { type: 'packageLoaded'; pos: Vector3; id: number }
  | { type: 'propHit'; pos: Vector3; speed: number }
  | { type: 'packageDelivered'; pos: Vector3; id: number }
  | { type: 'explosion'; pos: Vector3; id: number }
  | { type: 'splash'; pos: Vector3; big: boolean }
  | { type: 'gooseHit'; pos: Vector3 }
  | { type: 'gooseScare'; pos: Vector3 }
  | { type: 'gust'; pos: Vector3 }
  | { type: 'righted'; pos: Vector3 };

export interface Pose { p: Vector3; q: Quaternion }

/** Merkt sich die letzten zwei Physikposen, damit die Grafik dazwischen interpolieren kann. */
export class Tracked {
  readonly prev: Pose = { p: new Vector3(), q: new Quaternion() };
  readonly cur: Pose = { p: new Vector3(), q: new Quaternion() };
  constructor(readonly body: RAPIER.RigidBody) { this.snap(); }
  read() {
    const t = this.body.translation(), r = this.body.rotation();
    this.cur.p.set(t.x, t.y, t.z);
    this.cur.q.set(r.x, r.y, r.z, r.w);
  }
  push() { this.prev.p.copy(this.cur.p); this.prev.q.copy(this.cur.q); this.read(); }
  snap() { this.read(); this.prev.p.copy(this.cur.p); this.prev.q.copy(this.cur.q); }
  lerp(alpha: number, p: Vector3, q: Quaternion) {
    p.lerpVectors(this.prev.p, this.cur.p, alpha);
    q.slerpQuaternions(this.prev.q, this.cur.q, alpha);
  }
}

export function createWorld() {
  const world = new RAPIER.World({ x: 0, y: -GRAVITY, z: 0 });
  world.timestep = STEP;
  world.integrationParameters.numSolverIterations = 6;
  return world;
}

/** Kleiner, reproduzierbarer Zufallsgenerator (mulberry32) */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
export const damp = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);
