import { JOBS, Job, JobResult } from '../sim/jobs';
import { PLACES } from '../sim/town';
import type { Save } from '../save';
import { packageIcon, stars } from './icons';

const $ = (id: string) => document.getElementById(id)!;
const open = (id: string, on: boolean) => { $(id).hidden = !on; };

/** Auftragstafel. Texte stammen alle aus jobs.ts, nichts von außen. */
export function showBoard(save: Save, pick: (j: Job) => void) {
  $('board-sum').innerHTML = `${save.stars} ${stars(3).replace(/<svg.*?<\/svg>/, '').replace(/<svg.*?<\/svg>/, '')}`;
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
export function showResult(job: Job, r: JobResult, best: boolean) {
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
  open('result', true); $('res-next').focus();
}
export const hide = (id: 'board' | 'result' | 'pause') => open(id, false);
export const isOpen = (id: 'board' | 'result' | 'pause') => !$(id).hidden;
export function showPause(town: boolean, job: boolean) {
  $('p-abort').hidden = !job; $('p-level').textContent = town ? 'Zur Teststrecke' : 'In die Stadt';
  open('pause', true); $('p-resume').focus();
}
