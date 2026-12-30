import { Simulation } from '../src/sim/sim';
import { JOBS } from '../src/sim/jobs';
import { TownBot } from './townBot';
for (const lv of ['track', 'town'] as const) {
  const s = await Simulation.create(1, lv); if (lv === 'town') s.startJob(JOBS[9]); else s.reset(0);
  const i = { steer: 0.1, throttle: 0.6, brake: 0, analog: true }; for (let k = 0; k < 600; k++) s.step(i);
  const parts: Record<string, number> = {}; const wrap = (o: any, m: string, n: string) => { const f = o[m].bind(o); o[m] = (...a: any[]) => { const t = performance.now(); f(...a); parts[n] = (parts[n] ?? 0) + performance.now() - t; }; };
  wrap(s.world, 'step', 'rapier'); wrap(s.van, 'preStep', 'van'); wrap(s.packages, 'postStep', 'pkg'); if (s.flocks) wrap(s.flocks, 'postStep', 'geese');
  const N = 3600, t = performance.now(); for (let k = 0; k < N; k++) s.step(i);
  console.log(lv, ((performance.now() - t) / N).toFixed(3), 'ms/Schritt', Object.entries(parts).map(([a, b]) => a + ' ' + (b / N).toFixed(3)).join(', '), 'Körper', s.world.bodies.len(), 'Kollider', s.world.colliders.len());
}
void TownBot;
