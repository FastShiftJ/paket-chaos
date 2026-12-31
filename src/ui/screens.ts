import { CHAPTERS, JOBS, Job, JobResult, PER_CHAPTER, Twist } from '../sim/jobs';
import { PLACES, PlaceId } from '../sim/town';
import type { Save } from '../save';
import { packageIcon, star, stars } from './icons';

const $ = (id: string) => document.getElementById(id)!;
const open = (id: string, on: boolean) => { $(id).hidden = !on; };

/** Lautstärke-Knöpfe in Start- und Pausenmenü */
export function drawVolume(save: Save) {
  for (const b of document.querySelectorAll<HTMLElement>('[data-vol]')) {
    const k = b.dataset.vol as 'sound' | 'music', v = save.data[k];
    b.textContent = `${k === 'sound' ? 'Geräusche' : 'Musik'}: ${['aus', 'leise', 'laut'][v]}`; b.classList.toggle('off', v === 0);
  }
}
export function drawStart(save: Save) {
  const p = $('progress'); p.hidden = !save.started; $('lead').hidden = save.started;
  p.innerHTML = `${save.stars} von ${JOBS.length * 3} ${star(true)} und ${save.data.money} € in der Kasse`;
  $('go').textContent = save.started ? 'Weiter!' : 'Los!';
}
function confetti(box: HTMLElement) {
  for (let i = 0; i < 46; i++) {
    const b = document.createElement('i'), r = Math.random; b.className = 'bit';
    b.style.cssText = `left:${r() * 100}%;background:${['#ff7a1a', '#ffd02e', '#ff5fa2', '#6fd143', '#2f8dff'][i % 5]};--d:${1.6 + r() * 1.6}s;--w:${0.7 + r() * 0.9}s;--x:${r() * 160 - 80}px;--r:${r() * 1400 - 700}deg`;
    b.addEventListener('animationend', () => b.remove()); box.append(b);
  }
}

const SHORT: Record<PlaceId, string> = { depot: 'Depot', bakery: 'Bäckerei', villa: 'Villa', circus: 'Zirkus', site: 'Baustelle', lab: 'Labor' };
const TWIST: Record<Twist, string> = { regen: 'Regen', sturm: 'Sturm', nacht: 'Nacht', gaense: 'Gänse' };
const unlocked = (save: Save, j: Job) => save.stars >= j.unlock;

/** Auftragstafel mit Kapiteln. Texte stammen alle aus jobs.ts, nichts von außen. */
export function showBoard(save: Save, pick: (j: Job) => void, chapter = -1) {
  $('board-sum').innerHTML = `${save.stars} ${star(true)}`; $('board-shop').classList.toggle('new', save.canUpgrade);
  // von selbst dort aufschlagen, wo es weitergeht
  const next = JOBS.find(j => unlocked(save, j) && !save.data.jobs[j.id]) ?? JOBS.find(j => unlocked(save, j) && save.data.jobs[j.id].stars < 3) ?? JOBS[0];
  if (chapter < 0) chapter = Math.floor(JOBS.indexOf(next) / PER_CHAPTER);
  const tabs = $('board-tabs'); tabs.replaceChildren(...CHAPTERS.map((c, i) => {
    const jobs = JOBS.slice(i * PER_CHAPTER, (i + 1) * PER_CHAPTER), got = jobs.reduce((a, j) => a + (save.data.jobs[j.id]?.stars ?? 0), 0), b = document.createElement('button');
    b.className = `tab${i === chapter ? ' on' : ''}${jobs.some(j => unlocked(save, j)) ? '' : ' shut'}`; b.dataset.tab = String(i); b.setAttribute('aria-pressed', String(i === chapter));
    b.innerHTML = `<b>${i + 1}<span>. ${c.name}</span></b><small>${got}/${PER_CHAPTER * 3} ${star(got > 0)}</small>`;
    b.addEventListener('click', () => showBoard(save, pick, i)); return b;
  }));
  $('board-text').textContent = `${CHAPTERS[chapter].name}: ${CHAPTERS[chapter].text}`;
  const list = $('board-list'); list.replaceChildren();
  let first: HTMLButtonElement | null = null;
  JOBS.slice(chapter * PER_CHAPTER, (chapter + 1) * PER_CHAPTER).forEach((j, i) => {
    const p = PLACES[j.stops[0].to], best = save.data.jobs[j.id], locked = !unlocked(save, j), b = document.createElement('button');
    b.className = 'offer'; b.disabled = locked; b.style.setProperty('--c', p.color); b.dataset.job = j.id;
    const way = [...(j.from === 'depot' ? [] : [j.from]), ...j.stops.map(s => s.to)], goal = way.length === 1 ? p.name : way.length > 4 ? `Tour mit ${j.stops.length} Kunden` : way.map(x => SHORT[x]).join(' › ');
    b.innerHTML = `<span class="to"><span><b>${chapter * PER_CHAPTER + i + 1}</b> ${goal}</span>${stars(best?.stars ?? 0)}</span><span class="t">${j.title}</span>`
      + `<span class="d">${locked ? `Noch gesperrt. Du brauchst ${j.unlock} ${j.unlock === 1 ? 'Stern' : 'Sterne'}.` : j.text}</span>`
      + `<span class="i">${j.items.map(packageIcon).join('')}</span>${j.twists.length ? `<span class="w">${j.twists.map(t => `<em class="${t}">${TWIST[t]}</em>`).join('')}</span>` : ''}`
      + `<span class="f"><b>bis ${Math.round(j.items.length * j.pay * 1.3)} €</b><b>${j.par} s</b></span>`;
    b.addEventListener('click', () => pick(j));
    list.append(b);
    if (j === next) first = b;
  });
  open('board', true); list.scrollTop = 0;
  const f = first as HTMLButtonElement | null; f?.focus({ preventScroll: true }); f?.scrollIntoView({ block: 'nearest' });
}

const TITLES = ['Totalschaden!', 'Geschafft!', 'Gut gemacht!', 'Perfekt!'];
export function showResult(job: Job, r: JobResult, best: boolean, before: number, save: Save) {
  const tour = job.stops.length > 1, who = tour ? 'Alle' : PLACES[job.stops[0].to].client, [is, gets, pays] = tour ? ['sind', 'bekommen', 'zahlen'] : ['ist', 'bekommt', 'zahlt'];
  $('res-title').textContent = TITLES[r.stars];
  $('res-stars').innerHTML = stars(r.stars);
  const time = `${r.time.toFixed(1).replace('.', ',')} s`;
  $('res-text').textContent = r.stars === 3 ? `${who} ${is} begeistert: alles heil, und das in ${time}.`
    : r.stars === 0 ? `${who} ${gets} nichts Brauchbares und ${pays} auch nichts.`
    : r.quality < 0.99 ? `${time} unterwegs. Für drei Sterne muss alles heil ankommen, in höchstens ${r.par} s.`
    : `Alles heil, aber ${time} gebraucht. Drei Sterne gibt es bis ${r.par} s.`;
  $('res-items').classList.toggle('many', r.items.length > 8);
  $('res-items').innerHTML = r.items.map(i => `<div class="${i.condition}">${packageIcon(i.kind)}${i.condition}<br>${i.pay} €</div>`).join('');
  const line = (a: string, b: string, c = '') => `<div class="${c}"><dt>${a}</dt><dd>${b}</dd></div>`;
  $('res-sum').innerHTML = line('Lohn', `${r.wage} €`) + (r.tip ? line('Trinkgeld', `+${r.tip} €`) : '') + (r.fine ? line('Gänse-Bußgeld', `−${r.fine} €`) : '') + line(best ? 'Neue Bestleistung' : 'Verdient', `${r.total} €`, 'sum');
  const fresh = JOBS.filter(j => j.unlock > before && j.unlock <= save.stars), all = best && save.stars === JOBS.length * 3, n = $('res-new');
  n.hidden = !fresh.length && !all;
  n.textContent = all ? 'Alle Sterne gesammelt! Du bist die Paket-Legende.' : `Neu freigeschaltet: ${fresh.map(j => j.title).join(', ')}`;
  for (const b of document.querySelectorAll('.bit')) b.remove();
  if (r.stars === 3) confetti($('result'));
  open('result', true); $('res-next').focus();
}
type Screen = 'board' | 'result' | 'pause' | 'shop';
export const show = (id: Screen) => open(id, true);
export const hide = (id: Screen) => open(id, false);
export const isOpen = (id: Screen) => !$(id).hidden;
export function showPause(town: boolean, job: boolean) {
  $('p-abort').hidden = !job; $('p-level').textContent = town ? 'Zur Teststrecke' : 'In die Stadt';
  const w = $('p-wipe'); w.textContent = 'Spielstand löschen'; w.classList.remove('sure');
  open('pause', true); $('p-resume').focus();
}
