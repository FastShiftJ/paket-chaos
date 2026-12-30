/** Spielstand im Browser. Fehlt der Speicher (privater Modus), läuft das Spiel trotzdem. */
export interface SaveData { v: 1; money: number; jobs: Record<string, { stars: number; time: number }> }
const KEY = 'paket-chaos';

export class Save {
  data: SaveData = { v: 1, money: 0, jobs: {} };
  constructor() {
    try {
      const d = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<SaveData> | null;
      if (d && typeof d === 'object') {
        if (Number.isFinite(d.money)) this.data.money = Math.max(0, Math.round(d.money!));
        for (const [id, j] of Object.entries(d.jobs ?? {})) if (j && Number.isFinite(j.stars) && Number.isFinite(j.time)) this.data.jobs[id] = { stars: Math.min(3, Math.max(0, Math.floor(j.stars))), time: j.time };
      }
    } catch { /* kaputter oder gesperrter Speicher: frisch anfangen */ }
  }
  get stars() { return Object.values(this.data.jobs).reduce((a, j) => a + j.stars, 0); }
  /** Bucht einen Auftrag; true = neue Bestleistung */
  record(id: string, stars: number, time: number, money: number) {
    this.data.money += money;
    const old = this.data.jobs[id], better = stars > 0 && (!old || stars > old.stars || (stars === old.stars && time < old.time));
    if (better) this.data.jobs[id] = { stars, time };
    try { localStorage.setItem(KEY, JSON.stringify(this.data)); } catch { /* siehe oben */ }
    return better;
  }
}
