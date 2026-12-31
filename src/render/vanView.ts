import * as THREE from 'three';
import { C, INK, Shape, Spring, toonObject } from './toon';
import { BED, VAN } from '../sim/tuning';
import type { Van } from '../sim/van';
import { clamp } from '../sim/world';
import { Levels, NO_UPGRADES, PAINTS, PaintId } from '../sim/upgrades';
import type { PackageManager } from '../sim/packages';
import { Straps } from './straps';

/** Der klapprige Lieferwagen. Ladefläche ist starr zur Physik, alles andere wackelt. */
export class VanView {
  readonly root = new THREE.Group();
  readonly exhaust = new THREE.Vector3(0.75, 0.05, -2.7);
  private cab = new THREE.Group();
  private antenna = new THREE.Group();
  private door = new THREE.Group();
  private plate = new THREE.Group();
  private pipe = new THREE.Group();
  private wheels: THREE.Group[] = [];
  private steering: THREE.Group[] = [];
  private brakeMat = new THREE.MeshBasicMaterial({ color: '#8f1a14' });
  private roll = new Spring(3.1, 0.13);
  private pitch = new Spring(3.6, 0.13);
  private heave = new Spring(5, 0.16);
  private ant = new Spring(2.2, 0.06);
  private antSide = new Spring(2.4, 0.06);
  private doorSpring = new Spring(4, 0.08);
  private hit = 0;

  private straps = new Straps();

  constructor(private van: Van, paint: PaintId = 'orange', parts: Levels = NO_UPGRADES) {
    const { body, dark } = PAINTS[paint];
    const f = BED.floorY, len = BED.zMax - BED.zMin, mid = (BED.zMax + BED.zMin) / 2, hw = BED.halfWidth;
    // Rahmen und Ladefläche aus Brettern
    const bed = new Shape();
    bed.box(1.5, 0.2, 4.9, C.metalDark, { p: [0, 0.02, 0] });
    for (let i = 0; i < 5; i++) bed.box(0.42, 0.12, len + 0.1, i % 2 ? C.wood : '#e3a95f', { p: [-0.84 + i * 0.42, f - 0.06, mid] }, 0.03);
    const h = BED.wallHeight;
    for (const sx of [-1, 1]) {
      bed.box(0.13, h + 0.1, len + 0.26, body, { p: [sx * (hw + 0.075), f + h / 2 - 0.05, mid] }, 0.04);
      bed.box(0.05, 0.07, len + 0.1, C.cream, { p: [sx * (hw + 0.14), f + h / 2 - 0.02, mid] }, 0.02);
      for (const z of [-2.35, -0.95, 0.5]) bed.box(0.1, h + 0.2, 0.13, C.woodDark, { p: [sx * (hw + 0.13), f + h / 2 - 0.02, z] }, 0.03);
      // Kotflügel
      for (const z of [1.62, -1.58]) {
        bed.box(0.36, 0.09, 0.62, dark, { p: [sx * 1.21, 0.62, z] }, 0.04);
        bed.box(0.36, 0.09, 0.42, dark, { p: [sx * 1.21, 0.5, z - 0.43], r: [-0.7, 0, 0] }, 0.04);
        bed.box(0.36, 0.09, 0.42, dark, { p: [sx * 1.21, 0.5, z + 0.43], r: [0.7, 0, 0] }, 0.04);
      }
      bed.ball(0.09, C.red, { p: [sx * 0.95, 0.02, -2.62] }, 1);
    }
    bed.box(hw * 2 + 0.26, h + 0.1, 0.13, dark, { p: [0, f + h / 2 - 0.05, BED.zMin - 0.075] }, 0.04);
    bed.box(0.5, 0.26, 0.05, C.rust, { p: [-0.55, f + 0.1, BED.zMin - 0.14], r: [0, 0, 0.08] }, 0.02);
    // Stoßstange, vorn und hinten, leicht schief
    bed.box(2.2, 0.22, 0.2, C.metal, { p: [0, -0.02, 2.66], r: [0, 0, 0.035] }, 0.08);
    bed.box(2.0, 0.16, 0.14, C.metal, { p: [0, -0.1, -2.66], r: [0, 0, -0.04] }, 0.06);
    if (parts.springs) for (const w of van.wheels) for (let i = 0; i < 4; i++) bed.cyl(0.12, 0.12, 0.045, ['', '#6fd3ff', C.yellow, C.pink][parts.springs], { p: [Math.sign(w.mount.x) * 1.21, 0.4 + i * 0.055, w.mount.z], r: [0.12, 0, 0] }, 10);
    this.root.add(toonObject(bed.merge()));
    this.straps.setLevel(parts.straps); this.root.add(this.straps.root);


    for (const sx of [-1, 1]) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.13, 0.05), this.brakeMat);
      m.position.set(sx * 0.82, f + 0.1, BED.zMin - 0.16);
      this.root.add(m);
    }

    // Fahrerhaus
    const cab = new Shape();
    cab.box(2.12, 0.95, 1.78, body, { p: [0, 0.42, 0] }, 0.18);
    cab.box(1.9, 0.86, 1.35, body, { p: [0, 1.16, -0.16], r: [-0.03, 0, 0] }, 0.2);
    cab.box(2.0, 0.14, 1.5, C.cream, { p: [0, 1.62, -0.16], r: [-0.03, 0, 0.012] }, 0.07);
    cab.box(1.62, 0.56, 0.08, C.glass, { p: [0, 1.2, 0.51], r: [-0.05, 0, 0] }, 0.04);
    cab.box(0.12, 0.62, 0.05, C.white, { p: [0.45, 1.2, 0.56], r: [-0.05, 0, -0.5] }, 0.02);
    cab.box(1.3, 0.42, 0.06, C.glass, { p: [0, 1.22, -0.83] }, 0.03);
    for (const sx of [-1, 1]) {
      cab.box(0.06, 0.48, 0.86, C.glass, { p: [sx * 0.95, 1.2, -0.12] }, 0.03);
      // Glubschaugen-Scheinwerfer
      cab.cyl(0.27, 0.27, 0.16, C.cream, { p: [sx * 0.66, 0.5, 0.92], r: [Math.PI / 2, 0, 0] }, 18);
      cab.cyl(0.11, 0.11, 0.07, INK, { p: [sx * 0.62, 0.46, 1.02], r: [Math.PI / 2, 0, 0] }, 12);
      cab.box(0.1, 0.32, 0.2, C.cream, { p: [sx * 1.2, 1.12, 0.42], r: [0, 0, sx * -0.12] }, 0.04);
      cab.box(0.62, 0.09, 0.12, dark, { p: [sx * 0.64, 0.84, 0.9], r: [0, 0, sx * -0.22] }, 0.04);
    }
    // Kühlergrill als Grinsen
    for (let i = 0; i < 4; i++) cab.box(0.13, 0.2, 0.08, C.cream, { p: [-0.255 + i * 0.17, 0.14, 0.89], r: [0, 0, 0.05 * (i - 1.5)] }, 0.03);
    // Klapprig: Flicken, Rost, Pflaster
    cab.box(0.04, 0.34, 0.42, C.metal, { p: [1.06, 0.36, -0.45], r: [0.2, 0, 0] }, 0.02);
    cab.box(0.4, 0.05, 0.3, C.rust, { p: [-0.45, 0.89, 0.72], r: [0.05, 0.3, 0] }, 0.02);
    cab.box(0.05, 0.12, 0.44, C.tape, { p: [-1.07, 0.55, -0.5], r: [0.7, 0, 0] }, 0.02);
    cab.box(0.05, 0.12, 0.44, C.tape, { p: [-1.07, 0.55, -0.5], r: [-0.7, 0, 0] }, 0.02);
    // Motor: Ansaugrohr auf der Haube, ab Stufe 3 mit Auspuffrohren am Fahrerhaus
    if (parts.engine) {
      const e = parts.engine; cab.box(0.34 + e * 0.1, 0.12 + e * 0.06, 0.34, C.metal, { p: [0, 0.94 + e * 0.03, 0.72] }, 0.05);
      for (let i = 0; i < e; i++) cab.cyl(0.07, 0.07, 0.1, INK, { p: [(i - (e - 1) / 2) * 0.17, 1.02 + e * 0.06, 0.72] }, 10);
      if (e > 2) for (const sx of [-1, 1]) cab.cyl(0.09, 0.09, 1.5, C.metal, { p: [sx * 1.14, 1.2, -0.92], r: [0, 0, sx * -0.05] }, 10).cyl(0.13, 0.1, 0.16, C.metalDark, { p: [sx * 1.17, 1.98, -0.92], r: [0, 0, sx * -0.05] }, 10);
    }
    const cabObj = toonObject(cab.merge());
    cabObj.position.y = 0.0;
    this.cab.add(cabObj);
    this.cab.position.set(0, f, 1.62);
    this.root.add(this.cab);

    const ant = new Shape();
    ant.cyl(0.018, 0.025, 1.1, INK, { p: [0, 0.55, 0] }, 6);
    ant.ball(0.12, C.yellow, { p: [0, 1.14, 0] }, 2);
    this.antenna.add(toonObject(ant.merge()));
    this.antenna.position.set(0.72, 1.66, -0.6);
    this.cab.add(this.antenna);

    // Lose Tür links
    const door = new Shape();
    door.box(0.07, 0.62, 0.82, dark, { p: [0, 0, -0.41] }, 0.03);
    door.box(0.05, 0.06, 0.2, C.metal, { p: [0.05, 0.12, -0.66] }, 0.02);
    this.door.add(toonObject(door.merge()));
    this.door.position.set(1.07, 0.48, 0.34);
    this.cab.add(this.door);

    const plate = new Shape();
    plate.box(0.7, 0.2, 0.04, C.white, { p: [0, -0.1, 0] }, 0.02);
    for (let i = 0; i < 5; i++) plate.box(0.06, 0.1, 0.03, INK, { p: [-0.24 + i * 0.12, -0.1, -0.02] }, 0.01);
    this.plate.add(toonObject(plate.merge()));
    this.plate.position.set(0.1, 0.08, -2.75);
    this.root.add(this.plate);

    const pipe = new Shape();
    pipe.cyl(0.09, 0.09, 0.6, C.metal, { p: [0, 0, -0.2], r: [Math.PI / 2, 0, 0] }, 10);
    pipe.cyl(0.055, 0.055, 0.62, INK, { p: [0, 0, -0.2], r: [Math.PI / 2, 0, 0] }, 8);
    this.pipe.add(toonObject(pipe.merge()));
    this.pipe.position.set(0.72, -0.16, -2.45);
    this.root.add(this.pipe);

    const wheel = new Shape();
    const R = VAN.wheelRadius, side: [number, number, number] = [0, 0, Math.PI / 2];
    wheel.cyl(R, R, 0.3, '#2c2838', { r: side }, 18);
    wheel.cyl(0.24, 0.24, 0.34, C.cream, { r: side }, 12);
    wheel.cyl(0.08, 0.08, 0.39, dark, { r: side }, 8);
    for (let i = 0; i < 4; i++) wheel.box(0.36, 0.07, 0.07, C.metalDark, { p: [0, Math.sin(i * Math.PI / 2) * 0.16, Math.cos(i * Math.PI / 2) * 0.16] }, 0.02);
    const geo = wheel.merge();
    for (const w of van.wheels) {
      const steer = new THREE.Group(), spin = toonObject(geo);
      steer.add(spin);
      steer.position.set(w.right ? -1.2 : 1.2, 0, w.mount.z);
      this.root.add(steer);
      this.steering.push(steer); this.wheels.push(spin);
    }
  }

  jolt(strength: number) {
    this.hit = Math.max(this.hit, strength);
    this.roll.v += (Math.random() - 0.5) * strength * 1.6;
    this.pitch.v += (Math.random() - 0.5) * strength * 1.4;
    this.heave.v += strength * 0.9;
    this.doorSpring.v += strength * 2.5;
    this.ant.v += strength * 4;
  }

  dispose() { this.straps.dispose(); this.root.traverse(o => (o as THREE.Mesh).geometry?.dispose()); }
  update(alpha: number, dt: number, packages: PackageManager, braking: boolean, throttle: number, time: number) {
    const van = this.van;
    van.tracked.lerp(alpha, this.root.position, this.root.quaternion);
    this.straps.update(packages, van.quat, dt);
    const a = van.accel;
    // Motorzittern im Stand, Gewackel beim Fahren
    const idle = Math.sin(time * 47) * 0.004 * (1 + throttle);
    const ax = clamp(a.x, -14, 14), az = clamp(a.z, -14, 14), ay = clamp(a.y, -20, 20);
    this.cab.rotation.z = this.roll.step(ax * 0.0075, dt) + idle;
    this.cab.rotation.x = this.pitch.step(-az * 0.0065, dt);
    this.cab.position.y = BED.floorY + clamp(this.heave.step(-ay * 0.003, dt), -0.08, 0.16) + idle;
    this.antenna.rotation.x = clamp(this.ant.step(-az * 0.05, dt), -1.1, 1.1);
    this.antenna.rotation.z = clamp(this.antSide.step(ax * 0.05, dt), -1.1, 1.1);
    this.door.rotation.y = -clamp(Math.abs(this.doorSpring.step(clamp(-ax, 0, 10) * 0.06 + 0.04, dt)), 0.02, 1.0);
    this.plate.rotation.z = 0.16 + this.antSide.x * 0.5;
    this.plate.rotation.x = clamp(-this.ant.x * 0.4, -0.5, 0.1);
    this.pipe.rotation.z = Math.sin(time * 39) * 0.05;
    this.pipe.rotation.y = Math.sin(time * 31) * 0.05 + 0.08;
    this.brakeMat.color.set(braking ? '#ff3a22' : '#8f1a14');
    this.hit *= Math.exp(-6 * dt);

    van.wheels.forEach((w, i) => {
      const s = this.steering[i];
      const y = w.mount.y - w.len;
      s.position.y += (y - s.position.y) * (1 - Math.exp(-45 * dt));
      s.rotation.y = w.front ? -van.steer : 0;
      s.rotation.z = (w.right ? 1 : -1) * 0.05;
      this.wheels[i].rotation.x += w.spin * dt;
    });
  }
}
