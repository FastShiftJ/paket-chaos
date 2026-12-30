import { Simulation } from '../src/sim/sim';
import { JOBS } from '../src/sim/jobs';
import { DRIVERS, runJob } from './townBot';
const name = process.argv[2] as keyof typeof DRIVERS;
const sim = await Simulation.create(5, 'town');
if (name === 'sanft') console.log('Häuser', sim.town.houses.length, 'Bäume', sim.town.trees.length, 'Requisiten', sim.props.length, JOBS.map(j => j.to + ' ' + sim.town.route(-17.5, -31, j.to).length.toFixed(0) + 'm').slice(0, 5).join(', '));
for (const j of JOBS) {
  const { result: r, trace, ev } = runJob(sim, j, DRIVERS[name]);
  console.log(name.padEnd(6), j.id.padEnd(9), r ? `${r.stars}* ${r.time.toFixed(0)}s/${r.par} ${r.total}€ ${r.items.map(i => i.condition[0]).join('')}` : 'NICHT FERTIG', JSON.stringify(ev).replace(/"/g, ''), r ? '' : trace.slice(-25).join(' '));
}
