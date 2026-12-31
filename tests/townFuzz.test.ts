import { expect, test } from 'vitest';
import { Simulation } from '../src/sim/sim';
import { JOBS } from '../src/sim/jobs';
import { rng } from '../src/sim/world';
/** Je 3 Minuten Chaos in der Stadt */
test.concurrent.each([4, 5, 6])('Zufallsfahrer in der Stadt %i', async seed => {
  const s = await Simulation.create(seed, 'town'), r = rng(seed), B = s.level.bounds; s.startJob(JOBS[(seed * 11) % JOBS.length]);
  let inp = { steer: 0, throttle: 1, brake: 0, analog: false }, bad = 0, worst = 0;
  for (let i = 0; i < 120 * 180; i++) {
    if (i % 70 === 0) { const k = r(); inp = { steer: Math.round(r() * 2 - 1), throttle: k < 0.75 ? 1 : 0, brake: k > 0.82 ? 1 : 0, analog: false }; }
    if (i % 600 === 0) s.packages.pickUp();
    s.step(inp); if (i % 120 === 0) s.drainEvents();
    if (s.delivery.phase === 'done') s.startJob(JOBS[Math.floor(r() * JOBS.length)]);
    const p = s.van.pos; if (!(Math.abs(p.x) < B.x + 3 && Math.abs(p.z) < B.z + 3 && p.y > -1 && p.y < 15 && s.van.speed < 40)) throw new Error(`raus: ${p.toArray()} v=${s.van.speed} i=${i}`);
    bad = s.van.wheels.filter(w => w.grounded).length < 2 || s.level.inWater(p.x, p.z) && p.y < 0.75 ? bad + 1 : 0; worst = Math.max(worst, bad / 120);
  }
  expect(worst).toBeLessThan(6);
});
