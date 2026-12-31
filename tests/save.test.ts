import { beforeEach, expect, test } from 'vitest';
import { Save, parseSave } from '../src/save';

const store = new Map<string, string>();
beforeEach(() => { store.clear(); (globalThis as Record<string, unknown>).localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) }; });

test('Spielstand aus Schritt 2 bleibt erhalten', () => {
  const d = parseSave('{"v":1,"money":78,"jobs":{"mehl":{"stars":3,"time":14.8}}}');
  expect(d.money).toBe(78); expect(d.jobs.mehl.stars).toBe(3); expect(d.upgrades).toEqual({ straps: 0, springs: 0, engine: 0 }); expect(d.paint).toBe('orange');
});
test('Kaputte Stände führen nie zum Absturz oder zu unmöglichen Werten', () => {
  for (const t of [null, '', '{', '[]', '7', '"x"', '{"jobs":7}', '{"jobs":{"a":null}}', '{"money":"viel"}', '{"money":-5}', '{"upgrades":{"engine":99,"straps":"x"},"paint":"constructor","owned":["__proto__","gold",3]}']) {
    const d = parseSave(t); expect(d.money).toBeGreaterThanOrEqual(0); expect(d.upgrades.engine).toBeLessThanOrEqual(3); expect(d.upgrades.straps).toBe(0); expect(d.owned).toContain(d.paint);
  }
  expect(parseSave('{"paint":"gold"}').paint).toBe('orange');
});
test('Kaufen kostet genau den Preis und geht nie ins Minus', () => {
  const s = new Save(); expect(s.buyUpgrade('engine')).toBe(false); expect(s.choosePaint('gurke')).toBe(false);
  s.record('mehl', 3, 12, 1300);
  for (let i = 0; i < 5; i++) s.buyUpgrade('engine');
  expect(s.data.upgrades.engine).toBe(3); expect(s.data.money).toBe(1300 - 120 - 300 - 560); expect(s.price('engine')).toBeNull();
  expect(s.choosePaint('gurke')).toBe(true); s.choosePaint('orange'); s.choosePaint('gurke'); expect(s.data.money).toBe(240);
  const again = new Save(); expect(again.data).toEqual(s.data);
  s.data.music = 0; s.wipe(); expect(s.data.money).toBe(0); expect(s.data.upgrades.engine).toBe(0); expect(new Save().data.music).toBe(0);
});
test('Gesperrter Speicher stört nicht', () => {
  (globalThis as Record<string, unknown>).localStorage = { getItem() { throw new Error('nein'); }, setItem() { throw new Error('nein'); } };
  const s = new Save(); s.record('mehl', 1, 20, 50); expect(s.data.money).toBe(50);
});
