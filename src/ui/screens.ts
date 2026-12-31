import { JOBS, Job, JobResult } from '../sim/jobs';
import { PLACES } from '../sim/town';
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

/** Auftragstafel. Texte stammen alle aus jobs.ts, nichts von außen. */
export function showBoard(save: Save, pick: (j: Job) => void) {
  $('board-sum').innerHTML = `${save.stars} ${star(true)}`; $('board-shop').classList.toggle('new', save.canUpgrade);
  const list = $('board-list'); list.replaceChildren();
  let first: HTMLButtonElement | null = null;
  for (const j of JOBS) {
    const p = PLACES[j.to], best = save.data.jobs[j.id], locked = save.stars < j.unlock, b = document.createElement('button');
    b.className = 'offer'; b.disabled = locked; b.style.setProperty('--c', p.color); b.dataset.job = j.id;
    b.innerHTML = `<span class="to">${p.name}${stars(best?.stars ?? 0)}</span><span class="t">${j.title}</span><span class="d">${locked ? `Noch gesperrt. Du brauchst ${j.unlock} ${j.unlock === 1 ? 'Stern' : 'Sterne'}.` : j.text}</span>`
      + `<span class="i">${j.items.map(packageIcon).join('')}</span><span class="f"><b>bis ${Math.round(j.items.length * j.pay * 1.3)} €</b><b>${j.par} s</b></span>`;
    b.querySelector('.i')!.classList.add('i');
    b.addEventListener('click', () => pick(j));
    list.append(b);
    if (!locked && (!best || best.stars < 3) && !first) first = b;
  }
  open('board', true); list.scrollTop = 0;
  first?.focus({ preventScroll: true }); first?.scrollIntoView({ block: 'nearest' });
}

const TITLES = ['Totalschaden!', 'Geschafft!', 'Gut gemacht!', 'Perfekt!'];
export function showResult(job: Job, r: JobResult, best: boolean, before: number, save: Save) {
  const p = PLACES[job.to];
  $('res-title').textContent = TITLES[r.stars];
  $('res-stars').innerHTML = stars(r.stars);
  const time = `${r.time.toFixed(1).replace('.', ',')} s`;
  $('res-text').textContent = r.stars === 3 ? `${p.client} ist begeistert: alles heil, und das in ${time}.`
    : r.stars === 0 ? `${p.client} bekommt nichts Brauchbares und zahlt auch nichts.`
    : r.quality < 0.99 ? `${time} unterwegs. Für drei Sterne muss alles heil ankommen, in höchstens ${r.par} s.`
    : `Alles heil, aber ${time} gebraucht. Drei Sterne gibt es bis ${r.par} s.`;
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
