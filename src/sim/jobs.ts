import type { PackageKind } from './tuning';
import type { PlaceId } from './town';

export interface Job {
  id: string; to: PlaceId; title: string; text: string;
  items: PackageKind[];
  /** Zeit für 3 Sterne in Sekunden */
  par: number;
  /** Zünder der tickenden Pakete in Sekunden */
  fuse?: number;
  /** Lohn je heilem Paket */
  pay: number;
  /** so viele Sterne insgesamt braucht man */
  unlock: number;
}

const rep = (k: PackageKind, n: number) => Array<PackageKind>(n).fill(k);

export const JOBS: Job[] = [
  { id: 'mehl', to: 'bakery', title: 'Mehl für Bert', text: 'Vier Kartons Mehl. Bert staubt schon vor Ungeduld.', items: rep('normal', 4), par: 16, pay: 15, unlock: 0 },
  { id: 'service', to: 'villa', title: 'Omas gutes Service', text: 'Das Porzellan hat zwei Kriege überlebt. Deine Fahrt bitte auch.', items: ['fragile', 'fragile', 'normal'], par: 25, pay: 26, unlock: 0 },
  { id: 'hanteln', to: 'site', title: 'Ganz leichte Fracht', text: 'Horst sagt, das sei nicht schwer. Horst lügt.', items: ['heavy', 'heavy', 'heavy'], par: 27, pay: 28, unlock: 1 },
  { id: 'flummis', to: 'circus', title: 'Flummi-Alarm', text: 'Die Clowns warten auf ihre Hüpfkisten. Die Kisten warten auf niemanden.', items: rep('bouncy', 4), par: 28, pay: 26, unlock: 2 },
  { id: 'probe', to: 'lab', title: 'Eilige Probe', text: 'Es tickt. Dr. Knall findet das völlig normal.', items: ['ticking', 'normal', 'normal'], par: 32, fuse: 44, pay: 32, unlock: 4 },
  { id: 'torte', to: 'bakery', title: 'Hochzeitstorte', text: 'Fünf Stockwerke Sahne, einzeln verpackt. Wackeln verboten.', items: rep('fragile', 5), par: 17, pay: 24, unlock: 6 },
  { id: 'umzug', to: 'villa', title: 'Oma sortiert aus', text: 'Klavier, Vasen und ein Karton, der sich bewegt.', items: ['heavy', 'fragile', 'fragile', 'bouncy', 'normal', 'normal'], par: 27, pay: 22, unlock: 8 },
  { id: 'kanone', to: 'circus', title: 'Die lebende Kanonenkugel', text: 'Zwei Zünder, zwei Kugeln, eine Vorstellung um acht.', items: ['ticking', 'heavy', 'ticking', 'heavy'], par: 28, fuse: 38, pay: 38, unlock: 10 },
  { id: 'dynamit', to: 'site', title: 'Sprengung um zwölf', text: 'Horst braucht das pünktlich. Und an einem Stück.', items: ['ticking', 'ticking', 'ticking', 'normal'], par: 27, fuse: 37, pay: 42, unlock: 13 },
  { id: 'chaos', to: 'lab', title: 'Das volle Chaos', text: 'Alles auf einmal. Dr. Knall nennt es Wissenschaft.', items: ['heavy', 'ticking', 'fragile', 'bouncy', 'fragile', 'bouncy', 'normal', 'normal'], par: 34, fuse: 46, pay: 36, unlock: 16 },
];

export type Condition = 'heil' | 'zerbeult' | 'schrott' | 'fehlt';
/** Bezahlt wird nur, was heil ankommt. Zerbeultes bringt den halben Preis. */
export function condition(delivered: boolean, health: number): Condition {
  if (health <= 0) return 'schrott';
  if (!delivered) return 'fehlt';
  return health >= 70 ? 'heil' : health >= 25 ? 'zerbeult' : 'schrott';
}

export interface JobResult {
  stars: 0 | 1 | 2 | 3; time: number; par: number;
  items: { kind: PackageKind; condition: Condition; pay: number }[];
  wage: number; tip: number; fine: number; total: number; quality: number;
}

export const GOOSE_FINE = 5;

export function rate(job: Job, time: number, items: { kind: PackageKind; delivered: boolean; health: number }[], geese: number): JobResult {
  const list = items.map(i => {
    const c = condition(i.delivered, i.health);
    return { kind: i.kind, condition: c, pay: c === 'heil' ? job.pay : c === 'zerbeult' ? Math.round(job.pay / 2) : 0 };
  });
  const quality = list.reduce((a, i) => a + (i.condition === 'heil' ? 1 : i.condition === 'zerbeult' ? 0.5 : 0), 0) / Math.max(1, list.length);
  let stars: 0 | 1 | 2 | 3 = 0;
  if (quality > 0) stars = 1;
  if (quality >= 0.6 && time <= job.par * 1.6) stars = 2;
  if (quality >= 0.99 && time <= job.par) stars = 3;
  const wage = list.reduce((a, i) => a + i.pay, 0);
  const tip = stars === 3 ? Math.round(wage * 0.3) : 0;
  const fine = Math.min(wage + tip, geese * GOOSE_FINE);
  return { stars, time, par: job.par, items: list, wage, tip, fine, total: wage + tip - fine, quality };
}
