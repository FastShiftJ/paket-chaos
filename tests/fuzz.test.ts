import { expect, test } from 'vitest';
import { Simulation } from '../src/sim/sim';
import { rng } from '../src/sim/world';
import { BOUNDS } from '../src/sim/track';
/** Je 4 Spielminuten wildes Herumgedrücke: nichts darf explodieren, im Boden versinken oder dauerhaft festhängen. */
test.concurrent.each([11, 22, 33])('Zufallsfahrer %i', async seed => {
  const s = await Simulation.create(seed), r = rng(seed); s.reset(seed % 5);
  let inp = { steer: 0, throttle: 1, brake: 0, analog: false }, beached = 0, worst = 0;
  for (let i = 0; i < 120 * 240; i++) {
    if (i % 60 === 0) { const k = r(); inp = { steer: Math.round(r() * 2 - 1), throttle: k < 0.75 ? 1 : 0, brake: k > 0.82 ? 1 : 0, analog: r() < 0.5 }; }
    if (i % 600 === 0) s.packages.pickUp();
    s.step(inp); if (i % 120 === 0) s.drainEvents();
    const p = s.van.pos;
    if (!Number.isFinite(p.x + p.y + p.z + s.van.speed)) throw new Error('NaN bei ' + i);
    expect(Math.abs(p.x) < BOUNDS.x + 3 && Math.abs(p.z) < BOUNDS.z + 3 && p.y > -1 && p.y < 15 && s.van.speed < 35).toBe(true);
    beached = s.van.wheels.filter(w => w.grounded).length < 2 ? beached + 1 : 0; worst = Math.max(worst, beached / 120);
  }
  for (const p of s.packages.list) { const c = p.tracked.cur.p; expect(c.y).toBeGreaterThan(-1); expect(Math.abs(c.x)).toBeLessThan(BOUNDS.x + 5); }
  expect(worst).toBeLessThan(6);
});
