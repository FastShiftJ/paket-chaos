import type { Simulation } from '../src/sim/sim';
import type { DriveInput } from '../src/sim/van';
import { clamp } from '../src/sim/world';
import { STEP, VAN } from '../src/sim/tuning';
import type { Job } from '../src/sim/jobs';

/** Folgt der Route aus dem Navi bis auf die Abladefläche. */
export class TownBot {
  private pts: { x: number; z: number }[] = [];
  private n = 0;
  private back = 0; private stuck = 0; private tries = 0; private side = 0; private lx = 0;
  constructor(private sim: Simulation, public cfg: { cruise: number; corner: number; brake: number; lane?: number }) {}
  drive(): DriveInput {
    const { van, town, delivery } = this.sim, t = delivery.target!;
    if (this.back > 0) { this.back -= STEP; return { steer: this.side, throttle: 0, brake: 1, analog: true }; }
    this.stuck = van.speed < 0.7 && !delivery.locked ? this.stuck + STEP : 0;
    if (this.stuck > 1.2) { this.back = 1.2 + 0.4 * (this.tries++ % 4); this.stuck = 0; this.side = (this.tries % 3 ? -1 : 1) * Math.sign(this.lx || 1) * 0.8; }
    if (this.n++ % 12 === 0) this.pts = town.route(van.pos.x, van.pos.z, t.id, van.fwd).points;
    const v = Math.max(van.forwardSpeed, 0), look = 4 + v * 0.35;
    let left = look, aim = this.pts[this.pts.length - 1], total = 0, target = this.cfg.cruise;
    let px = van.pos.x, pz = van.pos.z, found = false, prev = { x: van.fwd.x, z: van.fwd.z };
    for (let i = 1; i < this.pts.length; i++) {
      const q = this.pts[i], dx = q.x - px, dz = q.z - pz, l = Math.hypot(dx, dz);
      if (l > 0.5) {
        const turn = 1 - (dx * prev.x + dz * prev.z) / l;
        if (turn > 0.12) target = Math.min(target, Math.sqrt(this.cfg.corner ** 2 / Math.min(1, Math.max(turn, 0.35)) + 2 * this.cfg.brake * Math.max(0, total - 6)));
        prev = { x: dx / l, z: dz / l };
      }
      if (!found && l >= left) { aim = { x: px + (dx / l) * left, z: pz + (dz / l) * left }; found = true; }
      left -= l; total += l; px = q.x; pz = q.z;
    }
    target = Math.min(target, Math.sqrt(2 * this.cfg.brake * Math.max(0, total - 1.2)));
    if (delivery.atTarget && total < 3.5) target = 0;
    const ax = aim.x - van.pos.x, az = aim.z - van.pos.z;
    const lx = ax * van.rightDir.x + az * van.rightDir.z, lz = ax * van.fwd.x + az * van.fwd.z;
    this.lx = lx;
    // Ziel liegt hinten: wie ein Mensch zurücksetzen und dabei einschlagen
    if (lz < 0 && v < 2 && !delivery.atTarget && this.n > 1) { this.back = 1.1; this.side = -Math.sign(lx || 1); }
    const curv = lz < 0 ? Math.sign(lx || 1) * 0.3 : (2 * lx) / (lx * lx + lz * lz);
    const lim = Math.min(VAN.maxSteer, Math.atan((VAN.wheelBase * VAN.maxLateralAccel) / Math.max(v * v, 1)));
    const e = target - van.forwardSpeed;
    return { steer: clamp(Math.atan(curv * VAN.wheelBase) / lim, -1, 1), throttle: target > 0 ? clamp(e * 0.6, 0, 1) : 0, brake: v > 0.6 && e < -0.4 ? clamp(-e * 0.4, 0.1, 1) : 0, analog: true };
  }
}

export function runJob(sim: Simulation, job: Job, cfg: { cruise: number; corner: number; brake: number }, max = 300) {
  sim.startJob(job); sim.drainEvents();
  const bot = new TownBot(sim, cfg), idle = { steer: 0, throttle: 0, brake: 0, analog: true };
  let t = 0; const trace: string[] = [];
  while (sim.delivery.phase !== 'done' && t < max) {
    // Fehlende Pakete lässt der Testfahrer liegen
    if (sim.delivery.needsConfirm) sim.delivery.deliver();
    sim.step(sim.delivery.locked ? idle : bot.drive()); t += STEP;
    if (Math.round(t / STEP) % 360 === 0) trace.push(`${sim.van.pos.x.toFixed(0)},${sim.van.pos.z.toFixed(0)}@${sim.van.forwardSpeed.toFixed(0)}`);
  }
  const ev: Record<string, number> = {}; for (const e of sim.drainEvents()) ev[e.type] = (ev[e.type] ?? 0) + 1;
  return { result: sim.delivery.result, trace, ev };
}
export const DRIVERS = {
  sanft: { cruise: 9, corner: 4.5, brake: 3 },
  flott: { cruise: 13, corner: 6, brake: 5 },
  wild: { cruise: 18, corner: 8.5, brake: 8 },
};
