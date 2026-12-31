import { Quaternion, Vector3 } from 'three';
import { BED, GRAVITY, STEP, VAN } from './tuning';
import { ALL, GROUP, RAPIER, SimEvent, Tracked, clamp, groups } from './world';
import type { Level } from './level';
import { NO_UPGRADES, tuneVan } from './upgrades';

export interface DriveInput {
  /** -1 = links, +1 = rechts */
  steer: number;
  throttle: number;
  brake: number;
  analog: boolean;
  /** Handbremse: hält den Wagen beim Be- und Entladen */
  hold?: boolean;
}

export interface Wheel {
  mount: Vector3;
  front: boolean;
  right: boolean;
  len: number;
  prevLen: number;
  grounded: boolean;
  load: number;
  spin: number;
  slip: number;
  depth: number;
}

const UP = new Vector3(0, 1, 0);

export class Van {
  readonly body: RAPIER.RigidBody;
  readonly tracked: Tracked;
  readonly wheels: Wheel[];
  steer = 0;
  /** Vorwärtsgeschwindigkeit in m/s, negativ = rückwärts */
  forwardSpeed = 0;
  speed = 0;
  airTime = 0;
  upsideDown = 0;
  reversing = false;
  inWater = 0;
  tune = tuneVan(NO_UPGRADES);
  /** Haftung der Straße: 1 = trocken */
  wet = 1;
  /** Wird vor einer Rettung gerufen; die Rückgabe danach. So reist die Ladung mit. */
  onRescue?: () => () => void;
  /** geglättete lokale Beschleunigung, nur für die Optik */
  readonly accel = new Vector3();

  readonly pos = new Vector3();
  readonly quat = new Quaternion();
  readonly vel = new Vector3();
  readonly up = new Vector3();
  readonly fwd = new Vector3();
  readonly rightDir = new Vector3();

  private prevVel = new Vector3();
  private skipHit = 10;
  private ray = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 });

  constructor(private world: RAPIER.World, private level: Level, private emit: (e: SimEvent) => void) {
    const s = level.spawn;
    this.body = world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(s.x, 0.62, s.z)
        .setRotation({ x: 0, y: Math.sin(s.yaw / 2), z: 0, w: Math.cos(s.yaw / 2) })
        .setAdditionalMassProperties(
          VAN.mass, VAN.com, { x: 1500, y: 1650, z: 520 }, { x: 0, y: 0, z: 0, w: 1 },
        )
        .setAngularDamping(0.25)
        .setCanSleep(false)
        .setCcdEnabled(true),
    );
    const g = groups(GROUP.VAN, ALL);
    const box = (hx: number, hy: number, hz: number, x: number, y: number, z: number, friction: number) =>
      world.createCollider(
        RAPIER.ColliderDesc.cuboid(hx, hy, hz).setTranslation(x, y, z)
          .setDensity(0).setFriction(friction).setRestitution(0).setCollisionGroups(g),
        this.body,
      );
    const bedLen = BED.zMax - BED.zMin, bedMid = (BED.zMax + BED.zMin) / 2;
    const f = BED.floorY, w = 0.07;
    // Boden der Ladefläche und Rahmen
    box(BED.halfWidth + 2 * w, 0.14, bedLen / 2 + w, 0, f - 0.14, bedMid, BED.friction);
    // Bordwände: links, rechts, hinten
    const wy = f + BED.wallHeight / 2, wh = BED.wallHeight / 2;
    box(w, wh, bedLen / 2 + w, BED.halfWidth + w, wy, bedMid, 0.35);
    box(w, wh, bedLen / 2 + w, -BED.halfWidth - w, wy, bedMid, 0.35);
    box(BED.halfWidth, wh, w, 0, wy, BED.zMin - w, 0.35);
    // Fahrerhaus
    box(1.05, 0.82, 0.86, 0, f + 0.62, BED.zMax + 0.9, 0.3);
    box(1.05, 0.2, 0.12, 0, 0.32, 2.43, 0.2);

    const wheel = (x: number, z: number): Wheel => ({
      mount: new Vector3(x, 0.42, z), front: z > 0, right: x < 0,
      len: 0.48, prevLen: 0.48, grounded: true, load: 0, spin: 0, slip: 0, depth: 0,
    });
    this.wheels = [wheel(0.95, 1.62), wheel(-0.95, 1.62), wheel(0.95, -1.58), wheel(-0.95, -1.58)];
    this.tracked = new Tracked(this.body);
    this.refresh();
  }

  private refresh() {
    const t = this.body.translation(), r = this.body.rotation(), v = this.body.linvel();
    this.pos.set(t.x, t.y, t.z);
    this.quat.set(r.x, r.y, r.z, r.w);
    this.vel.set(v.x, v.y, v.z);
    this.up.set(0, 1, 0).applyQuaternion(this.quat);
    this.fwd.set(0, 0, 1).applyQuaternion(this.quat);
    this.rightDir.set(-1, 0, 0).applyQuaternion(this.quat);
    this.speed = this.vel.length();
    this.forwardSpeed = this.vel.dot(this.fwd);
  }

  toWorld(local: Vector3, out: Vector3) { return out.copy(local).applyQuaternion(this.quat).add(this.pos); }

  /** Aufrecht hinstellen: am Startpunkt oder an Ort und Stelle */
  place(x: number, y: number, z: number, yaw: number) {
    this.body.setTranslation({ x, y, z }, true);
    this.body.setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) }, true);
    this.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    this.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    this.steer = 0; this.upsideDown = 0; this.airTime = 0; this.skipHit = 60;
    this.prevVel.set(0, 0, 0);
    for (const w of this.wheels) { w.len = w.prevLen = 0.48; w.spin = 0; }
    this.tracked.snap();
    this.refresh();
  }

  private updateSteer(input: DriveInput) {
    const v = Math.max(Math.abs(this.forwardSpeed), 0.1);
    const limit = Math.min(VAN.maxSteer, Math.atan((VAN.wheelBase * VAN.maxLateralAccel) / (v * v)));
    const target = clamp(input.steer, -1, 1) * limit;
    const returning = Math.abs(target) < Math.abs(this.steer) || target * this.steer < 0;
    const rate = input.analog ? VAN.steerSpeedAnalog : returning ? VAN.steerReturn : VAN.steerSpeedKeyboard;
    const max = rate * limit * STEP;
    this.steer += clamp(target - this.steer, -max, max);
  }

  /** Vor world.step() aufrufen: berechnet Federung, Reifen und Antrieb. */
  preStep(input: DriveInput) {
    this.refresh();
    this.updateSteer(input);
    const b = this.body, dt = STEP;
    const quarter = VAN.mass / 4;
    const w0 = 2 * Math.PI * VAN.suspFreq;
    const k = quarter * w0 * w0;
    const cBump = 2 * this.tune.bump * quarter * w0;
    const cReb = 2 * this.tune.rebound * quarter * w0;
    const down = { x: -this.up.x, y: -this.up.y, z: -this.up.z };
    const p = new Vector3(), n = new Vector3(), contact = new Vector3();

    // 1) Räder abtasten
    for (const wh of this.wheels) {
      this.toWorld(wh.mount, p);
      this.ray.origin = { x: p.x, y: p.y, z: p.z };
      this.ray.dir = down;
      const reach = VAN.suspRest + VAN.wheelRadius;
      const hit = this.up.y > 0.2
        ? this.world.castRayAndGetNormal(this.ray, reach, true, undefined, groups(ALL, GROUP.STATIC), undefined, b)
        : null;
      wh.prevLen = wh.len;
      let len = VAN.suspRest;
      wh.grounded = false;
      if (hit) {
        const hy = p.y + down.y * hit.timeOfImpact;
        const depth = hy < 0.05 ? this.level.potholeDepth(p.x, p.z) * this.tune.pothole : 0;
        if (depth > 0.1 * this.tune.pothole && wh.depth <= 0.1 * this.tune.pothole && Math.abs(this.forwardSpeed) > 3) {
          this.emit({ type: 'pothole', pos: contact.set(p.x, 0, p.z).clone(), speed: Math.abs(this.forwardSpeed) });
        }
        wh.depth = depth;
        len = hit.timeOfImpact + depth - VAN.wheelRadius;
        if (len < VAN.suspRest) wh.grounded = true; else len = VAN.suspRest;
      } else wh.depth = 0;
      // ausfedern darf nicht unendlich schnell gehen, einfedern schon
      wh.len = Math.min(len, wh.prevLen + 5 * dt);
      if (wh.len < len - 0.02) wh.grounded = false;
    }

    // 2) Feder- und Dämpferkräfte, Stabilisator pro Achse
    let groundedCount = 0;
    for (let i = 0; i < 4; i++) {
      const wh = this.wheels[i];
      wh.load = 0;
      if (!wh.grounded) continue;
      groundedCount++;
      const other = this.wheels[i ^ 1];
      const compress = VAN.suspRest - wh.len;
      const rate = clamp((wh.prevLen - wh.len) / dt, -4, 7);
      let F = k * compress + (rate > 0 ? cBump : cReb) * rate;
      F += this.tune.antiRoll * k * (other.len - wh.len);
      if (wh.len < VAN.suspMin) F += k * 7 * (VAN.suspMin - wh.len);
      F = clamp(F, 0, quarter * GRAVITY * 7);
      wh.load = F;
      this.toWorld(wh.mount, p);
      const j = F * dt;
      b.applyImpulseAtPoint({ x: this.up.x * j, y: this.up.y * j, z: this.up.z * j }, p, true);
    }

    // 3) Antrieb und Bremse
    const v = this.forwardSpeed;
    let drive = 0, brake = 0;
    if (input.throttle > 0) {
      if (v < -0.4) brake = input.throttle;
      else drive = input.throttle * this.tune.accel * clamp(1 - (v / this.tune.top) ** 3, 0, 1) * (1 + 0.4 * clamp(1 - v / 7, 0, 1));
    }
    if (input.brake > 0) {
      if (v > 0.5) { brake = input.brake; drive = 0; }
      else if (input.throttle === 0) drive = -input.brake * VAN.engineAccel * 0.75 * clamp(1 - (v / -VAN.reverseSpeed) ** 2, 0, 1);
    }
    if (input.hold) { drive = 0; brake = 1; }
    this.reversing = v < -0.3 && input.brake > 0;
    const mass = VAN.mass / Math.max(groundedCount, 1);
    const cs = Math.cos(this.steer), sn = Math.sin(this.steer);
    const wf = new Vector3(), ws = new Vector3(), imp = new Vector3();
    const comY = this.pos.y + VAN.com.y;

    for (const wh of this.wheels) {
      if (!wh.grounded) {
        wh.spin += (wh.spin * -0.3 + (drive > 0 ? 40 : 0)) * dt;
        wh.slip = 0;
        continue;
      }
      n.copy(this.up);
      wf.copy(this.fwd);
      if (wh.front) wf.multiplyScalar(cs).addScaledVector(this.rightDir, sn).normalize();
      ws.crossVectors(wf, n).normalize();
      this.toWorld(wh.mount, contact).addScaledVector(this.up, -(wh.len + VAN.wheelRadius));
      const pv = b.velocityAtPoint(contact);
      const vLong = pv.x * wf.x + pv.y * wf.y + pv.z * wf.z;
      const vLat = pv.x * ws.x + pv.y * ws.y + pv.z * ws.z;

      let jLong = drive * mass * dt;
      if (brake > 0) jLong = -clamp(vLong * mass, -brake * VAN.brakeDecel * mass * dt, brake * VAN.brakeDecel * mass * dt);
      else if (drive === 0) jLong = -clamp(vLong * mass * 0.5, -VAN.coastDecel * mass * dt, VAN.coastDecel * mass * dt);
      let jLat = -vLat * mass * 0.22;

      // Reibungskreis: Gesamtkraft ist durch Radlast begrenzt
      const offroad = this.level.isOffroad(contact.x, contact.z) ? 0.82 : 1;
      const mu = VAN.grip * this.wet * offroad * (!wh.front && brake > 0.6 ? VAN.gripRearBrake : 1);
      const maxJ = mu * Math.max(wh.load, quarter * GRAVITY * 0.35) * dt;
      const total = Math.hypot(jLong, jLat);
      wh.slip = total > maxJ ? clamp(Math.abs(vLat) / 4 + (brake > 0.6 ? 0.4 : 0), 0, 1) : 0;
      if (total > maxJ) { jLong *= maxJ / total; jLat *= maxJ / total; }

      const h = Math.max(comY - contact.y, 0);
      imp.copy(ws).multiplyScalar(jLat);
      b.applyImpulseAtPoint(imp, { x: contact.x, y: contact.y + h * this.tune.rollCompensation, z: contact.z }, true);
      imp.copy(wf).multiplyScalar(jLong);
      b.applyImpulseAtPoint(imp, { x: contact.x, y: contact.y + h * VAN.pitchCompensation, z: contact.z }, true);
      const blocked = brake > 0.9 && wh.slip > 0;
      wh.spin = blocked ? 0 : vLong / VAN.wheelRadius;
    }

    // 4) Hilfen in der Luft und kurz vorm Umkippen
    const av = b.angvel();
    const tilt = this.up.y;
    if (groundedCount === 0 || tilt < 0.8) {
      const axis = p.crossVectors(this.up, UP);
      const s = (groundedCount === 0 ? 9 : 16) * dt * VAN.mass;
      if (tilt > -0.2) b.applyTorqueImpulse({
        x: axis.x * s - av.x * 1.6 * VAN.mass * dt,
        y: 0,
        z: axis.z * s - av.z * 1.6 * VAN.mass * dt,
      }, true);
    }

    // 5) Landung erkennen
    if (groundedCount === 0) this.airTime += dt;
    else {
      if (this.airTime > 0.22) {
        this.emit({ type: 'vanLand', pos: this.pos.clone(), speed: Math.max(0, -this.vel.y), airTime: this.airTime });
      }
      this.airTime = 0;
    }
    this.prevVel.copy(this.vel);
  }

  postStep() {
    this.tracked.push();
    this.refresh();
    const d = new Vector3().subVectors(this.vel, this.prevVel);
    const dv = Math.hypot(d.x, d.z);
    if (this.skipHit > 0) this.skipHit--;
    else if (dv > 0.9) {
      const dir = d.clone().setY(0).normalize();
      const at = this.pos.clone().addScaledVector(dir, -2).setY(this.pos.y + 0.6);
      this.emit({ type: 'vanHit', pos: at, speed: dv });
      this.skipHit = 24;
    }
    d.multiplyScalar(1 / STEP).applyQuaternion(this.quat.clone().invert());
    this.accel.lerp(d, 0.06);

    // Umgekippt oder aufgesessen (Räder in der Luft): nach kurzer Zeit retten
    const helpless = this.up.y < 0.35 || this.wheels.filter(w => w.grounded).length < 2;
    this.upsideDown = helpless && this.speed < 1.5 ? this.upsideDown + STEP : 0;
    if (this.upsideDown > 1.4) this.rightUp();
    this.swim();
  }

  private swim() {
    if (!this.level.inWater(this.pos.x, this.pos.z) || this.pos.y > 0.75) { this.inWater = 0; return; }
    if (this.inWater === 0) this.emit({ type: 'splash', pos: this.pos.clone().setY(0.2), big: true });
    this.inWater += STEP;
    this.body.setLinvel({ x: this.vel.x * 0.97, y: this.vel.y, z: this.vel.z * 0.97 }, true);
    if (this.inWater > 0.9) this.rightUp();
  }

  /** Auf den nächsten freien Punkt der Straße stellen, Blick in Fahrtrichtung */
  rightUp() {
    const s = this.level.safeSpot(this.pos.x, this.pos.z, Math.atan2(this.fwd.x, this.fwd.z));
    const after = this.onRescue?.();
    this.inWater = 0;
    this.place(s.x, 0.75, s.z, s.yaw);
    after?.();
    this.emit({ type: 'righted', pos: this.pos.clone() });
  }
}
