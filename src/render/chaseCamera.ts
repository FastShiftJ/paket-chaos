import * as THREE from 'three';
import type { Van } from '../sim/van';
import { damp } from '../sim/world';

/** Verfolgerkamera: hoch genug, dass man die Ladung immer sieht */
export class ChaseCamera {
  readonly camera = new THREE.PerspectiveCamera(55, 1, 0.5, 420);
  private yaw = 0;
  private pos = new THREE.Vector3();
  private look = new THREE.Vector3();
  private trauma = 0;
  private speed = 0;
  private portrait = 0;

  /** Freier Anteil der Strecke zwischen zwei Punkten (1 = nichts im Weg) */
  clearance: (a: THREE.Vector3, b: THREE.Vector3) => number = () => 1;
  private free = 1;

  resize(w: number, h: number) {
    this.camera.aspect = w / h;
    this.portrait = THREE.MathUtils.clamp((1.25 - w / h) / 0.75, 0, 1);
    this.camera.updateProjectionMatrix();
  }
  shake(s: number) { this.trauma = Math.min(1, this.trauma + s); }
  snap(van: Van) { this.yaw = Math.atan2(van.fwd.x, van.fwd.z); this.speed = 0; this.update(van, van.pos, 0, 0, true); }

  /** Werkstatt: Kamera pendelt vor dem Wagen; der freie Platz neben der Tafel bestimmt die Bildmitte */
  showcase(van: Van, time: number, w: number, h: number, panel: { w: number; h: number } | null) {
    const cam = this.camera;
    if (!panel) { cam.clearViewOffset(); return; }
    const a = Math.atan2(van.fwd.x, van.fwd.z) + 0.75 + Math.sin(time * 0.4) * 0.75, d = panel.w ? 8.6 : 11.5;
    cam.position.set(van.pos.x + Math.sin(a) * d, van.pos.y + 3.4, van.pos.z + Math.cos(a) * d);
    cam.lookAt(van.pos.x, van.pos.y + 0.7, van.pos.z);
    cam.setViewOffset(w, h, panel.w / 2, panel.h / 2, w, h);
  }

  update(van: Van, p: THREE.Vector3, dt: number, time: number, snap = false) {
    const target = Math.atan2(van.fwd.x, van.fwd.z);
    if (van.up.y > 0.3) {
      const d = Math.atan2(Math.sin(target - this.yaw), Math.cos(target - this.yaw));
      this.yaw += d * (snap ? 1 : damp(4.2, dt));
    }
    this.speed += (Math.max(0, van.forwardSpeed) - this.speed) * damp(3, dt);
    const k = this.speed / 19;
    const dist = 8.2 + k * 1.6 + this.portrait * 2.5, h = 5.1 + k * 0.3 + this.portrait * 1.8;
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw);
    this.pos.set(p.x - s * dist, Math.max(p.y, 0.3) * 0.7 + h, p.z - c * dist);
    // Häuser nicht durchfahren: näher heran und dafür höher
    const eye = new THREE.Vector3(p.x, p.y + 2.2, p.z), f = Math.max(0.22, this.clearance(eye, this.pos) - 0.06);
    this.free = f < this.free || snap ? f : this.free + (f - this.free) * damp(3, dt);
    if (this.free < 0.93) { this.pos.lerpVectors(eye, this.pos, this.free); this.pos.y += (1 - this.free) * 3.4; }
    const ahead = 2.4 + k * 1.4;
    this.look.lerp(new THREE.Vector3(p.x + s * ahead, p.y * 0.7 + 0.9, p.z + c * ahead), snap ? 1 : damp(16, dt));
    const cam = this.camera;
    if (snap) cam.position.copy(this.pos); else cam.position.lerp(this.pos, damp(this.free < 0.93 ? 22 : 14, dt));
    this.trauma = Math.max(0, this.trauma - dt * 1.9);
    const q = this.trauma * this.trauma;
    cam.lookAt(this.look);
    cam.rotateZ(Math.sin(time * 43) * q * 0.035);
    cam.rotateX(Math.sin(time * 51 + 1) * q * 0.02);
    const fov = 52 + k * 9 + this.portrait * 8;
    if (Math.abs(fov - cam.fov) > 0.05) { cam.fov = fov; cam.updateProjectionMatrix(); }
  }
}
