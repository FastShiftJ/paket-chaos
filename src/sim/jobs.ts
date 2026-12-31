import type { PackageKind } from './tuning';
import type { PlaceId } from './town';

/** Was ein Level besonders macht */
export type Twist = 'regen' | 'sturm' | 'nacht' | 'gaense';
export interface Stop { to: PlaceId; items: PackageKind[] }
export interface Job {
  id: string; title: string; text: string;
  /** Hier wird beladen */
  from: PlaceId;
  /** Kunden in der Reihenfolge der Tour */
  stops: Stop[];
  /** Alle Pakete, in der Reihenfolge der Stopps */
  items: PackageKind[];
  twists: Twist[];
  /** Zeit für 3 Sterne in Sekunden */
  par: number;
  /** Zünder der tickenden Pakete in Sekunden */
  fuse?: number;
  /** Lohn je heilem Paket */
  pay: number;
  /** so viele Sterne insgesamt braucht man */
  unlock: number;
}

const KIND: Record<string, PackageKind> = { n: 'normal', f: 'fragile', h: 'heavy', b: 'bouncy', t: 'ticking' };
/** Route kurz geschrieben: 'depot>bakery:nn>villa:ff' = am Depot laden, zwei Kartons zur Bäckerei, zwei Gläser zur Villa */
function level(id: string, route: string, title: string, text: string, par: number, pay: number, unlock: number, fuse = 0, ...twists: Twist[]): Job {
  const [from, ...rest] = route.split('>');
  const stops = rest.map(r => { const [to, k] = r.split(':'); return { to: to as PlaceId, items: [...k].map(c => KIND[c]) }; });
  return { id, from: from as PlaceId, stops, items: stops.flatMap(s => s.items), title, text, par, pay, unlock, twists, ...(fuse ? { fuse } : {}) };
}

export const CHAPTERS = [
  { name: 'Probezeit', text: 'Olga schaut noch genau hin.' },
  { name: 'Querfahrer', text: 'Abholen beim einen, abliefern beim anderen.' },
  { name: 'Sauwetter', text: 'Nasse Straßen, Sturmböen und sehr viele Gänse.' },
  { name: 'Große Tour', text: 'Mehrere Kunden, eine Ladefläche.' },
  { name: 'Nachtschicht', text: 'Alles auf einmal, nur im Dunkeln.' },
];
export const PER_CHAPTER = 10;

export const JOBS: Job[] = [
  // Kapitel 1
  level('mehl', 'depot>bakery:nnnn', 'Mehl für Bert', 'Vier Kartons Mehl. Bert staubt schon vor Ungeduld.', 16, 15, 0),
  level('service', 'depot>villa:ffn', 'Omas gutes Service', 'Das Porzellan hat zwei Kriege überlebt. Deine Fahrt bitte auch.', 25, 26, 0),
  level('hanteln', 'depot>site:hhh', 'Ganz leichte Fracht', 'Horst sagt, das sei nicht schwer. Horst lügt.', 27, 28, 1),
  level('flummis', 'depot>circus:bbbb', 'Flummi-Alarm', 'Die Clowns warten auf ihre Hüpfkisten. Die Kisten warten auf niemanden.', 28, 26, 2),
  level('probe', 'depot>lab:tnn', 'Eilige Probe', 'Es tickt. Dr. Knall findet das völlig normal.', 32, 32, 4, 44),
  level('torte', 'depot>bakery:fffff', 'Hochzeitstorte', 'Fünf Stockwerke Sahne, einzeln verpackt. Wackeln verboten.', 17, 24, 6),
  level('umzug', 'depot>villa:hffbnn', 'Oma sortiert aus', 'Klavier, Vasen und ein Karton, der sich bewegt.', 27, 22, 8),
  level('kanone', 'depot>circus:thth', 'Die lebende Kanonenkugel', 'Zwei Zünder, zwei Kugeln, eine Vorstellung um acht.', 28, 38, 10, 38),
  level('dynamit', 'depot>site:tttn', 'Sprengung um zwölf', 'Horst braucht das pünktlich. Und an einem Stück.', 27, 42, 13, 37),
  level('chaos', 'depot>lab:htfbfbnn', 'Das volle Chaos', 'Alles auf einmal. Dr. Knall nennt es Wissenschaft.', 34, 36, 16, 46),
  // Kapitel 2
  level('kraenzchen', 'bakery>villa:ffffn', 'Kaffeekränzchen', 'Vier Torten für Ernas Runde. Die Damen sind streng.', 18, 28, 18),
  level('gurken', 'villa>lab:fffnn', 'Gurken von 1974', 'Ernas Einmachgläser. Dr. Knall will sie lieber untersuchen als essen.', 47, 30, 20),
  level('hunger', 'circus>bakery:nnnnnn', 'Der Löwe hat Hunger', 'Leere Brotkörbe zurück zu Bert. Bitte zügig, sagt der Löwe.', 31, 20, 22),
  level('manege', 'site>circus:hhhh', 'Eine neue Manege', 'Beton für die Arena. Zack wollte eigentlich Sägemehl.', 31, 32, 24),
  level('beton', 'lab>site:tnh', 'Flüssiger Beton', 'Härtet in Sekunden. Oder explodiert. Dr. Knall war sich nicht sicher.', 16, 42, 26, 24),
  level('popcorn', 'bakery>circus:bbbbb', 'Lebendes Popcorn', 'Fertig gepoppt, aber noch nicht fertig gehüpft.', 31, 30, 28),
  level('klavier', 'villa>site:hhhff', 'Ernas Klavier', 'In fünf Teilen. Horst will es wieder zusammennageln.', 50, 34, 29),
  level('kaninchen', 'circus>villa:bnbnbn', 'Der Zaubertrick', 'Das Kaninchen ist im Karton. Oder im anderen.', 42, 28, 31),
  level('hefe', 'lab>bakery:ttff', 'Superhefe', 'Nicht schütteln, nicht erwärmen, nicht trödeln.', 36, 42, 33, 47),
  level('grossprojekt', 'site>circus:hhnnffbt', 'Großprojekt Zirkuszelt', 'Acht Kisten, keine Bauanleitung, ein Countdown.', 29, 34, 35, 38),
  // Kapitel 3
  level('schirme', 'depot>bakery:nnnnf', 'Regenschirme', 'Natürlich erst jetzt, wo es schon schüttet.', 15, 26, 37, 0, 'regen'),
  level('drachen', 'depot>villa:nnnnb', 'Drachen steigen lassen', 'Erna hat Drachen bestellt. Das Wetter passt schon mal.', 25, 28, 39, 0, 'sturm'),
  level('brotzeit', 'bakery>site:nnnnn', 'Brotzeit', 'Horst wartet auf seine Brezeln. Die Gänse auch.', 36, 28, 41, 0, 'gaense'),
  level('seife', 'depot>circus:hhbbf', 'Seifenblasen', 'Zwei Fässer Seife, nasse Straße. Was soll da schiefgehen?', 27, 32, 43, 0, 'regen'),
  level('huete', 'villa>bakery:fffff', 'Ernas Sonntagshüte', 'Leicht, teuer und flugfähig.', 16, 32, 45, 0, 'sturm'),
  level('futter', 'lab>circus:nnntt', 'Gänsefutter XXL', 'Davon werden sie angeblich ganz zahm. Angeblich.', 24, 38, 46, 34, 'regen', 'gaense'),
  level('messgeraet', 'depot>lab:ffnnh', 'Windmessgeräte', 'Zum Einschalten einfach ins Freie halten.', 33, 34, 48, 0, 'sturm'),
  level('dach', 'site>villa:hhnnnf', 'Ein neues Dach', 'Bei Erna tropft es. Genau aufs Klavier.', 47, 34, 50, 0, 'regen'),
  level('ballon', 'circus>lab:bbbbbb', 'Ballontiere', 'Sechs Dackel, ein Windstoß.', 23, 32, 52, 0, 'sturm', 'gaense'),
  level('blitz', 'lab>villa:ththff', 'Blitzableiter', 'Erna will ihn unbedingt vor dem Gewitter haben. Das Gewitter ist da.', 46, 42, 54, 61, 'regen', 'sturm'),
  // Kapitel 4
  level('streich', 'depot>bakery:nn>villa:ff', 'Zwei auf einen Streich', 'Erst Mehl für Bert, dann Porzellan für Erna. Nicht umgekehrt.', 36, 34, 56),
  level('flussseite', 'depot>circus:bb>lab:nn', 'Andere Flussseite', 'Zack bekommt die hüpfenden. Dr. Knall die harmlosen. Zur Abwechslung.', 54, 34, 58),
  level('broetchen', 'bakery>villa:nn>circus:nn>site:nn', 'Brötchenrunde', 'Noch warm. Also los, bevor sie es nicht mehr sind.', 90, 28, 60),
  level('zuender', 'depot>site:hh>lab:tt', 'Material und Zünder', 'Das eine zu Horst, das andere zu Dr. Knall. Bitte nicht verwechseln.', 41, 46, 62, 56),
  level('versuch', 'lab>circus:bb>bakery:ff', 'Versuch geglückt', 'Dr. Knall verschenkt seine Ergebnisse. Freiwillig nimmt sie keiner.', 54, 38, 64, 0, 'regen'),
  level('erbe', 'villa>site:h>lab:ff>circus:nn', 'Ernas Erbe', 'Sie ist kerngesund. Sie will nur sehen, wer sich freut.', 101, 38, 66),
  level('dreier', 'depot>bakery:nn>villa:ff>circus:bb', 'Dreierpack', 'Drei Kunden, sechs Pakete und Windstärke acht.', 79, 34, 67, 0, 'sturm'),
  level('gastspiel', 'circus>bakery:bb>villa:nn>lab:tt', 'Zirkus auf Reisen', 'Die Hauptnummer kommt zum Schluss. Mit Knalleffekt.', 99, 44, 69, 130),
  level('reste', 'site>lab:hh>circus:nn>bakery:ff', 'Resterampe', 'Horst räumt auf. Die Gänse schauen zu, mitten auf der Straße.', 70, 36, 71, 0, 'gaense'),
  level('alle', 'depot>bakery:n>villa:ff>circus:bb>lab:h>site:t', 'Einmal alle, bitte', 'Fünf Kunden, null Geduld.', 125, 50, 73, 160),
  // Kapitel 5
  level('fruehschicht', 'depot>bakery:nnnnff', 'Frühschicht', 'Bert backt ab drei Uhr. Du fährst um halb drei.', 14, 28, 75, 0, 'nacht'),
  level('vorstellung', 'villa>circus:bbbff', 'Nachtvorstellung', 'Erna leiht Zack ihre Vasen. Zum Jonglieren.', 37, 36, 77, 0, 'nacht'),
  level('schlaflos', 'lab>villa:tttn', 'Schlaflos', 'Ein Schlafmittel für Erna. Und drei Wecker, falls es wirkt.', 43, 50, 79, 59, 'nacht', 'regen'),
  level('nachtwache', 'site>bakery:hhnnn', 'Nachtwache', 'Gänse schlafen nicht. Nie.', 33, 38, 81, 0, 'nacht', 'gaense'),
  level('stromausfall', 'depot>site:hh>lab:ff', 'Stromausfall', 'Horst hat das Kabel gefunden. Mit dem Bagger.', 39, 42, 83, 0, 'nacht', 'sturm'),
  level('mondschein', 'circus>lab:fffffb', 'Mondscheintransport', 'Fünf Kristallkugeln und eine, die von selbst rollt.', 22, 38, 84, 0, 'nacht', 'sturm'),
  level('buffet', 'bakery>villa:ff>site:nn>circus:bb', 'Mitternachtsbuffet', 'Drei Gänge, alle verschüttbar.', 91, 42, 86, 0, 'nacht', 'regen'),
  level('glas', 'depot>lab:ffffffff', 'Ganz dünnes Glas', 'Acht Stück. Dr. Knall hat extra keine Ersatzgläser bestellt.', 30, 36, 88, 0, 'nacht', 'regen', 'sturm'),
  level('wecker', 'lab>site:tt>bakery:tt', 'Vier Wecker', 'Alle auf dieselbe Zeit gestellt. Vermutlich.', 53, 52, 90, 74, 'nacht', 'gaense'),
  level('finale', 'depot>bakery:nn>villa:ff>circus:bb>lab:hh>site:tt', 'Die letzte Schicht', 'Alles, überall, auf einmal. Olga glaubt an dich. Ein bisschen.', 122, 60, 92, 161, 'nacht', 'regen', 'sturm', 'gaense'),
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
