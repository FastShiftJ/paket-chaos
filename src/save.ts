import { Levels, MAX_LEVEL, NO_UPGRADES, PAINTS, PaintId, UPGRADES, UpgradeId } from './sim/upgrades';
import type { Volume } from './audio/sound';

/** Spielstand im Browser. Fehlt der Speicher (privater Modus), läuft das Spiel trotzdem. */
export interface SaveData {
  v: 1; money: number; jobs: Record<string, { stars: number; time: number }>;
  upgrades: Levels; paint: PaintId; owned: PaintId[]; sound: Volume; music: Volume;
}
const KEY = 'paket-chaos';
const fresh = (): SaveData => ({ v: 1, money: 0, jobs: {}, upgrades: { ...NO_UPGRADES }, paint: 'orange', owned: ['orange'], sound: 2, music: 1 });
const int = (v: unknown, max: number, or: number) => typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(0, Math.round(v))) : or;
const isPaint = (p: unknown): p is PaintId => typeof p === 'string' && Object.hasOwn(PAINTS, p);

/** Liest auch ältere oder beschädigte Stände; Unbrauchbares wird durch Startwerte ersetzt. */
export function parseSave(text: string | null): SaveData {
  const out = fresh();
  try {
    const d = JSON.parse(text ?? 'null') as Record<string, unknown> | null;
    if (!d || typeof d !== 'object') return out;
    out.money = int(d.money, 1e7, 0);
    for (const [id, j] of Object.entries((d.jobs ?? {}) as Record<string, { stars: number; time: number }>)) if (j && Number.isFinite(j.stars) && Number.isFinite(j.time)) out.jobs[id] = { stars: Math.min(3, Math.max(0, Math.floor(j.stars))), time: j.time };
    const u = (d.upgrades ?? {}) as Partial<Levels>;
    for (const k of Object.keys(UPGRADES) as UpgradeId[]) out.upgrades[k] = int(u[k], MAX_LEVEL, 0);
    if (Array.isArray(d.owned)) out.owned = [...new Set<PaintId>(['orange', ...d.owned.filter(isPaint)])];
    if (isPaint(d.paint) && out.owned.includes(d.paint)) out.paint = d.paint;
    out.sound = int(d.sound, 2, 2) as Volume; out.music = int(d.music, 2, 1) as Volume;
  } catch { /* kaputter Stand: frisch anfangen */ }
  return out;
}

export class Save {
  data: SaveData;
  constructor() {
    let text: string | null = null;
    try { text = localStorage.getItem(KEY); } catch { /* gesperrter Speicher */ }
    this.data = parseSave(text);
  }
  get stars() { return Object.values(this.data.jobs).reduce((a, j) => a + j.stars, 0); }
  get started() { return Object.keys(this.data.jobs).length > 0 || this.data.money > 0; }
  store() { try { localStorage.setItem(KEY, JSON.stringify(this.data)); } catch { /* siehe oben */ } }
  /** Fortschritt löschen, Lautstärke behalten */
  wipe() { const { sound, music } = this.data; this.data = { ...fresh(), sound, music }; this.store(); }

  /** Bucht einen Auftrag; true = neue Bestleistung */
  record(id: string, stars: number, time: number, money: number) {
    this.data.money += money;
    const old = this.data.jobs[id], better = stars > 0 && (!old || stars > old.stars || (stars === old.stars && time < old.time));
    if (better) this.data.jobs[id] = { stars, time };
    this.store();
    return better;
  }

  /** Preis der nächsten Stufe, null = fertig ausgebaut */
  price(id: UpgradeId) { return UPGRADES[id].cost[this.data.upgrades[id]] ?? null; }
  buyUpgrade(id: UpgradeId) {
    const cost = this.price(id); if (cost === null || cost > this.data.money) return false;
    this.data.money -= cost; this.data.upgrades[id]++; this.store(); return true;
  }
  /** Eigene Farbe auftragen oder neue kaufen */
  choosePaint(id: PaintId) {
    if (!this.data.owned.includes(id)) {
      if (PAINTS[id].cost > this.data.money) return false;
      this.data.money -= PAINTS[id].cost; this.data.owned.push(id);
    }
    this.data.paint = id; this.store(); return true;
  }
  get canUpgrade() { return (Object.keys(UPGRADES) as UpgradeId[]).some(k => { const p = this.price(k); return p !== null && p <= this.data.money; }); }
}
