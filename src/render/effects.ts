import * as THREE from 'three';
import { C, Shape, ToonInstances } from './toon';

interface Puff { p: THREE.Vector3; v: THREE.Vector3; life: number; max: number; size: number; spin: number }

/** Comic-Staubwölkchen: wachsen schnell, schrumpfen weg */
export class Puffs {
  private list: Puff[] = [];
  private inst: ToonInstances;
  private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private s = new THREE.Vector3();
  private axis = new THREE.Vector3(0.3, 1, 0.2).normalize();
  constructor(scene: THREE.Scene, private max = 48) {
    const g = new Shape().ball(0.5, C.white, {}, 1).ball(0.33, C.cream, { p: [0.36, 0.12, 0.1] }, 1).ball(0.3, C.white, { p: [-0.32, 0.05, -0.14] }, 1).merge();
    this.inst = new ToonInstances(scene, g, max, false);
  }
  emit(p: THREE.Vector3, n: number, size: number, speed: number, up = 1.5, life = 0.55) {
    for (let i = 0; i < n; i++) {
      if (this.list.length >= this.max) this.list.shift();
      const a = Math.random() * Math.PI * 2;
      this.list.push({
        p: p.clone(), v: new THREE.Vector3(Math.cos(a) * speed, up * (0.5 + Math.random()), Math.sin(a) * speed),
        life: 0, max: life * (0.7 + Math.random() * 0.6), size: size * (0.7 + Math.random() * 0.6), spin: Math.random() * 6,
      });
    }
  }
  update(dt: number) {
    this.list = this.list.filter(p => (p.life += dt) < p.max);
    for (let i = 0; i < this.max; i++) {
      const p = this.list[i];
      if (!p) { this.inst.set(i, this.m.makeScale(0, 0, 0)); continue; }
      p.v.multiplyScalar(Math.exp(-3 * dt)); p.p.addScaledVector(p.v, dt);
      const t = p.life / p.max, k = p.size * Math.min(1, t * 6) * (1 - t * t);
      this.inst.set(i, this.m.compose(p.p, this.q.setFromAxisAngle(this.axis, p.spin + t * 2), this.s.setScalar(Math.max(k, 0.001))));
    }
    this.inst.commit();
  }
}
