// The Kestrel Reach: seven planets worth the trip, two stations, one derelict,
// two asteroid belts and a drifting distress beacon. Layout is fixed by design
// (near worlds teach the loop, far worlds pay), jittered a little by the seed.
import { WORLD } from './config.js';
import { mulberry32, range, intRange, pick } from './random.js';
import { TRAITS } from './config.js';

const PLANET_PLAN = [
  // name, kind, x, y, radius, richness 1..5, hazard 0..3, tier label
  ['Brine',       'ocean',    1150, 3050, 62, 2, 0, 'Near reach'],
  ['Cinder',      'volcanic', 1750, 2050, 55, 3, 2, 'Near reach'],
  ['Verdance',    'jungle',   2350, 3150, 68, 3, 1, 'Mid reach'],
  ['Halcyon Ring','gas',      2750, 1650, 105, 3, 1, 'Mid reach'],
  ['Frostmere',   'ice',      3650, 2650, 60, 4, 1, 'Far reach'],
  ['Umbral',      'umbral',   4250, 1150, 66, 4, 2, 'Far reach'],
  ['Auric Prime', 'crystal',  4850, 2950, 58, 5, 2, 'The deep'],
];

// Two asteroid belts: a broken arc mid-sector and a sparse far ring. The belt
// geometry is exported so the screenshot autopilot can route around arc ends.
export const BELTS = [
  { cx: 2400, cy: 2000, r: 900, a0: -0.9, a1: 0.1, band: 120 },
  { cx: 3900, cy: 1900, r: 620, a0: 3.4, a1: 5.2, band: 115 },
];

export function buildGalaxy(seed) {
  const rng = mulberry32(seed * 7919 + 13);
  const bodies = [];

  for (const [name, kind, x, y, radius, richness, hazard, tier] of PLANET_PLAN) {
    bodies.push({
      id: name.toLowerCase().replace(/[^a-z]+/g, '-'),
      kind: 'planet',
      planetKind: kind,
      name,
      x: x + range(rng, -70, 70),
      y: y + range(rng, -70, 70),
      radius,
      richness,
      hazard,
      tier,
      trait: pick(rng, TRAITS),
      artSeed: intRange(rng, 1, 999999),
      scanned: false,
      surveys: 0,
      harvested: 0,
    });
  }

  bodies.push({
    id: 'port-meridian', kind: 'station', name: 'Port Meridian',
    x: 520, y: 3400, radius: 34, home: true,
    fuelPrice: 0.5, repairPrice: 0.6, sampleRate: 1.0,
    artSeed: 4242,
  });
  bodies.push({
    id: 'waystation-kite', kind: 'station', name: 'Waystation Kite',
    x: 3350, y: 700, radius: 30, home: false,
    fuelPrice: 0.9, repairPrice: 1.0, sampleRate: 1.3,
    artSeed: 777,
  });
  bodies.push({
    id: 'ss-vesper', kind: 'derelict', name: 'SS Vesper',
    x: 3150, y: 2350, radius: 26, salvaged: false,
    artSeed: 1911,
  });

  // Two asteroid belts: a broken arc mid-sector and a sparse far ring.
  const asteroids = [];
  const beltArc = (cx, cy, r, a0, a1, count, spread) => {
    for (let i = 0; i < count; i += 1) {
      const a = range(rng, a0, a1);
      const rr = r + range(rng, -spread, spread);
      asteroids.push({
        x: cx + Math.cos(a) * rr,
        y: cy + Math.sin(a) * rr,
        radius: range(rng, 9, 26),
        spin: range(rng, -0.4, 0.4),
        angle: range(rng, 0, Math.PI * 2),
        seed: intRange(rng, 1, 999999),
        vx: range(rng, -3, 3),
        vy: range(rng, -3, 3),
      });
    }
  };
  for (const belt of BELTS) beltArc(belt.cx, belt.cy, belt.r, belt.a0, belt.a1, 30, 90);

  // Drifting pickups: fuel caches and a distress beacon that moves slowly.
  const caches = [];
  for (let i = 0; i < 5; i += 1) {
    caches.push({
      x: range(rng, 700, WORLD.width - 700),
      y: range(rng, 500, WORLD.height - 500),
      kind: i % 2 === 0 ? 'fuel' : 'scrip',
      taken: false,
      pulse: range(rng, 0, Math.PI * 2),
    });
  }
  const beacon = {
    x: range(rng, 1800, 3200), y: range(rng, 900, 1500),
    vx: range(rng, -6, 6), vy: range(rng, -4, 4),
    answered: false,
  };

  // Nebula washes anchored in the world, drawn with parallax.
  const nebulae = [];
  const nebulaColors = ['#1d3a6e', '#3a1d5e', '#0e4a4a', '#5e2a1d', '#243a7a'];
  for (let i = 0; i < 7; i += 1) {
    nebulae.push({
      x: range(rng, 0, WORLD.width),
      y: range(rng, 0, WORLD.height),
      radius: range(rng, 500, 1100),
      color: nebulaColors[i % nebulaColors.length],
    });
  }

  return { bodies, asteroids, caches, beacon, nebulae };
}

export function bodyById(galaxy, id) {
  return galaxy.bodies.find((b) => b.id === id) || null;
}

export function planetsOf(galaxy) {
  return galaxy.bodies.filter((b) => b.kind === 'planet');
}

export function stationsOf(galaxy) {
  return galaxy.bodies.filter((b) => b.kind === 'station');
}

export function nearestStation(galaxy, x, y) {
  let best = null;
  let bestD = Infinity;
  for (const s of stationsOf(galaxy)) {
    const d = Math.hypot(s.x - x, s.y - y);
    if (d < bestD) { bestD = d; best = s; }
  }
  return best;
}
