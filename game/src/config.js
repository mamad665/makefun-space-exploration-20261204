// LANTERN DRIFT — shared constants: world size, ship tuning, economy, palette.
export const WORLD = { width: 5400, height: 4000 };

export const SHIP = {
  radius: 14,
  turnRate: 2.7,          // rad per second
  thrustAccel: 95,        // units per second squared
  retroAccel: 62,
  thrustBurn: 2.2,        // fuel per second while thrusting
  retroBurn: 1.2,
  damping: 0.018,         // tiny drag: drift is real
  maxFuel: 100,
  maxHull: 100,
  cargoMax: 12,
  orbitBand: 95,          // orbit when within radius + this
  orbitSpeed: 58,         // and slower than this
};

export const EXPEDITION = {
  solSeconds: 45,         // one sol of game time
  solLimit: 40,
  surveySolCost: 0.4,
  rescueCost: 25,
  startScrip: 60,
  contractsMax: 3,
};

export const SCORE = { perPlanet: 25, perRelic: 60, perSol: -2 };

// Fuel model used by the course plotter: burn to accelerate, cruise, and brake.
export const FUEL_PER_UNIT = 0.006;
export const FUEL_MANEUVER = 7;
export function estimateFuel(distance) {
  return distance * FUEL_PER_UNIT + FUEL_MANEUVER;
}

export const PALETTE = {
  ink: '#dce9f7',
  dim: '#8fa8c4',
  cyan: '#57e6ff',
  amber: '#ffb454',
  red: '#ff6b6b',
  green: '#7dffb0',
  panel: 'rgba(8, 18, 34, 0.86)',
  panelEdge: 'rgba(87, 230, 255, 0.35)',
};

// Planet kinds: how a world looks and what a survey there is worth.
export const PLANET_KINDS = {
  ocean:    { label: 'Ocean world',    base: '#2e7fd9', deep: '#123a6e', glow: '#7fd0ff', sample: 'Brine pearls',       value: 6 },
  volcanic: { label: 'Volcanic world', base: '#4a3230', deep: '#1d1214', glow: '#ff8a3d', sample: 'Ember glass',        value: 9 },
  jungle:   { label: 'Jungle world',   base: '#2f9e5f', deep: '#0f3d26', glow: '#b6ff9e', sample: 'Verdance spores',    value: 11 },
  gas:      { label: 'Gas giant',      base: '#d9a35f', deep: '#7a4a22', glow: '#ffe3a8', sample: 'Ring ice',           value: 14 },
  ice:      { label: 'Ice world',      base: '#bfe6f5', deep: '#4a7d9e', glow: '#ffffff', sample: 'Frostmere crystals', value: 18 },
  umbral:   { label: 'Umbral world',   base: '#5b3a8e', deep: '#160a2e', glow: '#c99aff', sample: 'Umbral shards',      value: 26 },
  crystal:  { label: 'Crystal world',  base: '#e8b64c', deep: '#7a5210', glow: '#fff3c4', sample: 'Auric heartcrystals', value: 40 },
};

export const TRAITS = [
  'phosphor reefs glow at the terminator',
  'old impact craters ring the equator',
  'thin auroras ripple over the poles',
  'a slow storm turns in the southern sea',
  'bright mineral veins cross the highlands',
  'tidal pools steam under a low sun',
  'frost feathers the night side',
  'a faint ring of dust catches the light',
];

export const DISCOVERIES = [
  'a buried beacon still pulses under the regolith',
  'crystal growths hum at a steady pitch',
  'a fossil reef older than the sector charts',
  'geysers vent in a perfect slow rhythm',
  'a mirror-smooth lake reflects no sky',
  'standing stones older than any survey',
];
