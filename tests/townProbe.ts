import { Simulation } from '../src/sim/sim';
import { JOBS } from '../src/sim/jobs';
import { DRIVERS, runJob } from './townBot';
const name = process.argv[2] as keyof typeof DRIVERS;
const lv = Number(process.argv[3] ?? 0), only = process.argv[4];
const sim = await Simulation.create(5, 'town');
if (name === 'sanft') console.log('Häuser', sim.town.houses.length, 'Bäume', sim.town.trees.length, 'Requisiten', sim.props.length, JOBS.length);
const u = (k: string) => !only || only === k || only === 'all' ? lv : 0;
sim.setUpgrades({ straps: u("straps"), springs: u("springs"), engine: u("engine") });
const [a, b] = (process.argv[5] ?? '0-50').split('-').map(Number);
for (const j of JOBS.slice(a, b)) {
  const { result: r, trace, ev } = runJob(sim, j, DRIVERS[name]);
  console.log(name.padEnd(6), lv, j.id.padEnd(9), r ? `${r.stars}* ${r.time.toFixed(0)}s/${r.par} ${r.total}€ ${r.items.map(i => i.condition[0]).join('')}` : 'NICHT FERTIG', JSON.stringify(ev).replace(/"/g, ''), r ? '' : trace.slice(-25).join(' '));
}
