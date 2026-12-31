import type { Save } from '../save';
import { MAX_LEVEL, PAINTS, PaintId, UPGRADES, UpgradeId } from '../sim/upgrades';

const $ = (id: string) => document.getElementById(id)!;
const ICON: Record<UpgradeId, string> = {
  straps: '<rect x="5" y="13" width="34" height="23" rx="3" fill="#dca564"/><path d="M15 9v31M29 9v31" stroke="#ffd02e" stroke-width="6"/><path d="M12 9v31M18 9v31M26 9v31M32 9v31" stroke-width="2.500"/>',
  springs: '<path d="M10 6h24M10 38h24" stroke-width="5"/><path d="M13 10l18 5-18 5 18 5-18 5 18 5" stroke="#15101c" stroke-width="8"/><path d="M13 10l18 5-18 5 18 5-18 5 18 5" stroke="#6fd3ff" stroke-width="3.500"/>',
  engine: '<path d="M8 16h7l4-5h10v5h5v5h5v12h-6l-4 4H15l-4-5H8z" fill="#a9b4c9"/><path d="M21 17l-3 7h7l-4 8" fill="none" stroke="#f0412f" stroke-width="4"/>',
};

/** Werkstatt neu zeichnen. Nach jedem Kauf erneut aufrufen. */
export function drawShop(save: Save, buy: (id: UpgradeId) => void, paint: (id: PaintId) => void) {
  $('shop-money').textContent = `${save.data.money} €`;
  const list = $('shop-list'); list.replaceChildren();
  for (const id of Object.keys(UPGRADES) as UpgradeId[]) {
    const u = UPGRADES[id], lv = save.data.upgrades[id], cost = save.price(id), row = document.createElement('div');
    row.className = 'part';
    row.innerHTML = `<svg viewBox="0 0 44 44" fill="none" stroke="#15101c" stroke-width="3" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">${ICON[id]}</svg>
      <div><b>${u.name}</b><span class="pips" role="img" aria-label="Stufe ${lv} von ${MAX_LEVEL}">${Array.from({ length: MAX_LEVEL }, (_, i) => `<i class="${i < lv ? 'on' : ''}"></i>`).join('')}</span><small>${u.steps[lv]}</small></div>`;
    const b = document.createElement('button'); b.className = 'chip buy'; b.dataset.buy = id;
    b.textContent = cost === null ? 'Fertig!' : `${cost} €`; b.disabled = cost === null || cost > save.data.money;
    if (cost !== null) b.setAttribute('aria-label', `${u.name} verbessern für ${cost} Euro`);
    b.addEventListener('click', () => buy(id)); row.append(b); list.append(row);
  }
  const box = $('shop-paint'); box.replaceChildren();
  for (const id of Object.keys(PAINTS) as PaintId[]) {
    const p = PAINTS[id], own = save.data.owned.includes(id), b = document.createElement('button');
    b.className = `paint${save.data.paint === id ? ' on' : ''}`; b.dataset.paint = id; b.style.setProperty('--p', p.body); b.style.setProperty('--q', p.dark);
    b.innerHTML = `<i></i>${p.name}<small>${save.data.paint === id ? 'aufgetragen' : own ? 'gehört dir' : `${p.cost} €`}</small>`;
    b.disabled = !own && p.cost > save.data.money; b.setAttribute('aria-pressed', String(save.data.paint === id));
    b.addEventListener('click', () => paint(id)); box.append(b);
  }
}
