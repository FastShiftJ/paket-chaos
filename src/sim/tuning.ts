/**
 * Alle Stellschrauben für Fahrgefühl und Paketphysik an einem Ort.
 * Einheiten: Meter, Sekunden, Kilogramm. Schwerkraft ist absichtlich höher als
 * in echt, damit sich alles knackig statt schwebend anfühlt.
 */
export const GRAVITY = 14;
export const STEP = 1 / 120;

export const VAN = {
  mass: 950,
  /** Schwerpunkt relativ zum Fahrzeugursprung (Unterkante Ladefläche) */
  com: { x: 0, y: 0.12, z: 0.1 },

  // Antrieb
  engineAccel: 6.2,
  maxSpeed: 19,
  reverseSpeed: 6,
  brakeDecel: 10.5,
  coastDecel: 1.6,

  // Lenkung
  wheelBase: 3.2,
  maxSteer: 0.6,
  /** Querbeschleunigung bei Volleinschlag: bewusst über der Haftung der Pakete */
  maxLateralAccel: 10.5,
  steerSpeedKeyboard: 3.2,
  steerSpeedAnalog: 9,
  steerReturn: 6,

  // Federung
  suspRest: 0.62,
  suspMin: 0.24,
  suspFreq: 1.6,
  suspDampBump: 0.34,
  suspDampRebound: 0.2,
  wheelRadius: 0.42,
  antiRoll: 0.05,

  // Reifen
  grip: 1.15,
  gripRearBrake: 0.72,
  /** 0 = Kräfte am Boden (kippelig), 1 = auf Schwerpunkthöhe (kein Wanken) */
  rollCompensation: 0.12,
  pitchCompensation: 0.2,
};

/** Ladefläche im lokalen Koordinatensystem des Wagens (+z = vorn) */
export const BED = {
  halfWidth: 0.98,
  zMin: -2.45,
  zMax: 0.62,
  floorY: 0.25,
  wallHeight: 0.22,
  friction: 0.5,
};

export type PackageKind = 'normal' | 'fragile' | 'heavy' | 'bouncy' | 'ticking';

export interface PackageSpec {
  kind: PackageKind;
  label: string;
  size: { x: number; y: number; z: number };
  mass: number;
  friction: number;
  restitution: number;
  /** Aufprall in m/s, ab dem Schaden entsteht */
  damageFrom: number;
  /** Schaden in Prozent pro m/s über der Schwelle */
  damagePerSpeed: number;
}

export const PACKAGES: Record<PackageKind, PackageSpec> = {
  normal: {
    kind: 'normal', label: 'Normal',
    size: { x: 0.74, y: 0.6, z: 0.66 },
    mass: 14, friction: 0.45, restitution: 0.12,
    damageFrom: 2.6, damagePerSpeed: 8,
  },
  fragile: {
    kind: 'fragile', label: 'Zerbrechlich',
    size: { x: 0.6, y: 0.78, z: 0.6 },
    mass: 9, friction: 0.45, restitution: 0.08,
    damageFrom: 1.7, damagePerSpeed: 22,
  },
  heavy: {
    kind: 'heavy', label: 'Schwer',
    size: { x: 0.78, y: 0.7, z: 0.78 },
    mass: 95, friction: 0.6, restitution: 0.02,
    damageFrom: 4, damagePerSpeed: 4,
  },
  bouncy: {
    kind: 'bouncy', label: 'Hüpfend',
    size: { x: 0.64, y: 0.64, z: 0.64 },
    mass: 8, friction: 0.5, restitution: 0.78,
    damageFrom: 5.5, damagePerSpeed: 5,
  },
  ticking: {
    kind: 'ticking', label: 'Tickend',
    size: { x: 0.68, y: 0.62, z: 0.68 },
    mass: 18, friction: 0.45, restitution: 0.1,
    damageFrom: 2.6, damagePerSpeed: 7,
  },
};

export const LOADS: { name: string; items: PackageKind[] }[] = [
  { name: 'Bunt gemischt', items: ['heavy', 'normal', 'fragile', 'bouncy', 'normal', 'normal'] },
  { name: 'Nur Kartons', items: ['normal', 'normal', 'normal', 'normal', 'normal', 'normal'] },
  { name: 'Porzellan', items: ['fragile', 'fragile', 'fragile', 'fragile'] },
  { name: 'Hüpfburg', items: ['bouncy', 'bouncy', 'bouncy', 'bouncy', 'bouncy'] },
  { name: 'Schwertransport', items: ['heavy', 'heavy', 'heavy', 'heavy'] },
  { name: 'Zeitbomben', items: ['ticking', 'ticking', 'normal', 'normal'] },
  { name: 'Leer', items: [] },
];
