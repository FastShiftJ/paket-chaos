import { VAN } from './tuning';

export type UpgradeId = 'straps' | 'springs' | 'engine';
export type Levels = Record<UpgradeId, number>;
export const MAX_LEVEL = 3;
export const NO_UPGRADES: Levels = { straps: 0, springs: 0, engine: 0 };

export interface UpgradeInfo { name: string; steps: string[]; cost: number[] }
export const UPGRADES: Record<UpgradeId, UpgradeInfo> = {
  straps: { name: 'Spanngurte', steps: ['Alles liegt lose herum.', 'Ein Gurt. Besser als keiner.', 'Zwei Gurte. Da rutscht kaum noch was.', 'Drei Gurte. Oma wäre stolz.'], cost: [120, 280, 520] },
  springs: { name: 'Federung', steps: ['Quietscht bei jedem Kiesel.', 'Neue Stoßdämpfer, fast ohne Rost.', 'Schluckt Schlaglöcher weg.', 'Fährt wie auf Pudding.'], cost: [100, 240, 450] },
  engine: { name: 'Motor', steps: ['Hustet, aber läuft.', 'Frische Zündkerzen.', 'Mehr Hubraum, mehr Lärm.', 'Der kommt aus einem Traktor. Aus zwei.'], cost: [120, 300, 560] },
};

/** Lackierungen: Karosserie und dunkler Nebenton */
export const PAINTS = {
  orange: { name: 'Orange', body: '#ff7a1a', dark: '#d9540b', cost: 0 },
  gurke: { name: 'Gurke', body: '#6fd143', dark: '#3fa53c', cost: 80 },
  himmel: { name: 'Himmel', body: '#2f9dff', dark: '#1f6fd0', cost: 80 },
  flamingo: { name: 'Flamingo', body: '#ff5fa2', dark: '#d13a7c', cost: 120 },
  pflaume: { name: 'Pflaume', body: '#9b5cff', dark: '#6f38c9', cost: 120 },
  nacht: { name: 'Nacht', body: '#3f3a57', dark: '#28243b', cost: 180 },
  gold: { name: 'Goldesel', body: '#ffd02e', dark: '#dd9a12', cost: 400 },
} as const;
export type PaintId = keyof typeof PAINTS;

/** Was die Stufen am Wagen ändern. Stufe 0 ist genau der Wagen aus tuning.ts. */
export function tuneVan(l: Levels) {
  const s = l.springs, e = l.engine;
  return {
    accel: VAN.engineAccel * [1, 1.16, 1.32, 1.5][e], top: VAN.maxSpeed + [0, 1.5, 3, 4.5][e],
    bump: VAN.suspDampBump + s * 0.05, rebound: VAN.suspDampRebound + s * 0.1,
    /** Anteil der Schlaglochtiefe, den die Räder noch spüren */
    pothole: [1, 0.72, 0.48, 0.28][s],
    antiRoll: VAN.antiRoll + s * 0.05, rollCompensation: VAN.rollCompensation + s * 0.13,
  };
}
/** Gurte: Anpressdruck und höchste Haltekraft, beides in m/s² */
export const STRAPS = [{ down: 0, hold: 0 }, { down: 2.5, hold: 1.5 }, { down: 5.5, hold: 3 }, { down: 9, hold: 5 }];
