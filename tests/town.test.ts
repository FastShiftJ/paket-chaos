import { expect, test } from 'vitest';
import { Simulation } from '../src/sim/sim';
import { JOBS, rate } from '../src/sim/jobs';
import { PLACES, TARGETS } from '../src/sim/town';
import { STEP } from '../src/sim/tuning';
const idle = { steer: 0, throttle: 0, brake: 0, analog: true };

test('Navi findet von überall zu jedem Ziel', async () => {
  const { town } = await Simulation.create(1, 'town');
  for (const id of TARGETS) for (const p of town.path) { const r = town.route(p.x, p.z, id); expect(r.length).toBeLessThan(700); const e = r.points.at(-1)!; expect(Math.hypot(e.x - PLACES[id].x, e.z - PLACES[id].z)).toBeLessThan(0.1); }
});
test('kaputte Brücke: mit Schwung drüber, langsam ins Wasser und wieder heraus', async () => {
  const s = await Simulation.create(1, 'town');
  const go = (v: number) => {
    s.toDepot(); s.packages.load(['normal', 'normal']); for (let i = 0; i < 240; i++) s.step({ ...idle, hold: true });
    s.van.place(-14, 0.5, 78, Math.PI / 2); s.van.body.setLinvel({ x: v, y: 0, z: 0 }, true); s.drainEvents();
    let wet = false; for (let i = 0; i < 480; i++) { s.step({ ...idle, throttle: !wet && s.van.forwardSpeed < v ? 1 : 0 }); wet ||= s.drainEvents().some(e => e.type === 'splash' && e.big); }
    return { wet, x: s.van.pos.x, y: s.van.pos.y };
  };
  const fast = go(18); expect(fast.wet).toBe(false); expect(fast.x).toBeGreaterThan(14);
  const slow = go(8); expect(slow.wet).toBe(true); expect(s.level.inWater(slow.x, 78)).toBe(false); expect(slow.y).toBeGreaterThan(0.2);
});
test('Zünder zählt herunter, explodiert und schadet den Nachbarn', async () => {
  const s = await Simulation.create(1, 'town'); s.startJob({ ...JOBS[4], fuse: 3 });
  for (let i = 0; i < 8 / STEP && s.delivery.phase !== 'done'; i++) s.step(idle);
  const [bomb, a] = s.packages.list; expect(bomb.state).toBe('gone'); expect(a.health).toBeLessThan(100);
  expect(s.drainEvents().some(e => e.type === 'explosion')).toBe(true); expect(s.van.up.y).toBeGreaterThan(0.8);
});
test('Bewertung: nur Heiles zählt, Gänse kosten, nie unter null', () => {
  const j = JOBS[0], it = (d: boolean, h: number) => ({ kind: 'normal' as const, delivered: d, health: h });
  expect(rate(j, 10, [it(true, 100), it(true, 80)], 0)).toMatchObject({ stars: 3, wage: 2 * j.pay });
  expect(rate(j, 10, [it(true, 100), it(false, 100)], 0)).toMatchObject({ stars: 1, wage: j.pay });
  expect(rate(j, 999, [it(true, 100), it(true, 100)], 0).stars).toBe(1);
  expect(rate(j, 10, [it(true, 0), it(false, 0)], 9)).toMatchObject({ stars: 0, total: 0 });
});
