// Expedition bookkeeping: the log, contracts and their progress, discoveries,
// and the win/lose accounting of the Grand Survey.
import { EXPEDITION, SCORE, PLANET_KINDS, DISCOVERIES } from './config.js';
import { pick, intRange } from './random.js';
import { planetsOf } from './galaxy.js';

export function solNow(state) {
  return Math.min(EXPEDITION.solLimit, Math.floor(state.sol) + 1);
}

export function logEvent(state, text) {
  state.log.push({ sol: solNow(state), text });
  if (state.log.length > 60) state.log.shift();
}

export function showBanner(state, title, sub, color) {
  state.banner = { title, sub, color: color || '#57e6ff', t: 0, life: 4.2 };
}

export function mappedCount(state) {
  return planetsOf(state.galaxy).filter((p) => p.scanned && p.surveys > 0).length;
}

export function cargoValue(state) {
  return state.samples.reduce((sum, s) => sum + s.value, 0);
}

export function finalScore(state) {
  return Math.round(
    state.scrip +
    cargoValue(state) +
    SCORE.perPlanet * mappedCount(state) +
    SCORE.perRelic * state.relics.length +
    SCORE.perSol * Math.floor(state.sol),
  );
}

export function grandSurveyDone(state) {
  return mappedCount(state) >= 7 && state.relics.length >= 3;
}

// ---- contracts -----------------------------------------------------------

const CONTRACT_BUILDERS = [
  function chartContract(state) {
    const open = planetsOf(state.galaxy).filter(
      (p) => !(p.scanned && p.surveys > 0) && !state.contracts.some((c) => c.type === 'chart' && c.planetId === p.id),
    );
    if (open.length === 0) return null;
    const planet = pick(state.rng, open);
    return {
      type: 'chart', planetId: planet.id,
      title: `Chart ${planet.name}`,
      detail: `Scan and survey ${planet.name} (${planet.tier.toLowerCase()})`,
      reward: 40 + planet.richness * 12,
      progress: 0, goal: 2,
    };
  },
  function deliverContract(state) {
    const n = intRange(state.rng, 3, 5);
    return {
      type: 'deliver', title: `Deliver ${n} samples`,
      detail: `Sell ${n} samples at any station`,
      reward: 30 + n * 9, progress: 0, goal: n,
    };
  },
  function relicContract(state) {
    const missing = ['Vesper black box', 'Umbral obelisk shard', 'Auric heart-crystal']
      .filter((r) => !state.relics.includes(r));
    if (missing.length === 0) return null;
    const relic = pick(state.rng, missing);
    return {
      type: 'relic', relic, title: `Recover the ${relic}`,
      detail: relicHint(relic),
      reward: 110, progress: 0, goal: 1,
    };
  },
  function distressContract() {
    return {
      type: 'distress', title: 'Answer the distress beacon',
      detail: 'Fly to the drifting beacon marker',
      reward: 55, progress: 0, goal: 1,
    };
  },
  function photoContract(state) {
    if (state.contracts.some((c) => c.type === 'photo')) return null;
    return {
      type: 'photo', planetId: 'halcyon-ring', title: 'Photograph the Halcyon ring',
      detail: 'Hold orbit at Halcyon Ring for 5 seconds',
      reward: 65, progress: 0, goal: 5,
    };
  },
];

function relicHint(relic) {
  if (relic === 'Vesper black box') return 'Salvage the derelict SS Vesper';
  if (relic === 'Umbral obelisk shard') return 'Deep-survey Umbral (survey twice)';
  return 'Survey Auric Prime in the deep';
}

/** Three fresh offers for a station board; accepting moves one to active. */
export function rollContractBoard(state) {
  const board = [];
  const order = [...CONTRACT_BUILDERS].sort(() => state.rng() - 0.5);
  for (const build of order) {
    if (board.length >= 3) break;
    const offer = build(state);
    if (offer && !board.some((b) => b.title === offer.title)) board.push(offer);
  }
  return board;
}

export function acceptContract(state, offer) {
  if (state.contracts.length >= EXPEDITION.contractsMax) return false;
  state.contracts.push({ ...offer });
  logEvent(state, `Contract taken: ${offer.title} (${offer.reward} scrip).`);
  return true;
}

function completeContract(state, contract) {
  state.scrip += contract.reward;
  logEvent(state, `Contract complete: ${contract.title}. +${contract.reward} scrip.`);
  showBanner(state, 'CONTRACT COMPLETE', `${contract.title} — +${contract.reward} scrip`, '#7dffb0');
  state.contracts = state.contracts.filter((c) => c !== contract);
}

/** Recompute progress from world facts; pays out anything finished. */
export function updateContracts(state, dt, inOrbitOf) {
  for (const c of [...state.contracts]) {
    if (c.type === 'chart') {
      const p = state.galaxy.bodies.find((b) => b.id === c.planetId);
      c.progress = (p.scanned ? 1 : 0) + (p.surveys > 0 ? 1 : 0);
      if (c.progress >= 2) completeContract(state, c);
    } else if (c.type === 'relic') {
      if (state.relics.includes(c.relic)) completeContract(state, c);
    } else if (c.type === 'photo') {
      if (inOrbitOf && inOrbitOf.id === 'halcyon-ring') {
        c.progress = Math.min(c.goal, c.progress + dt);
        if (c.progress >= c.goal) completeContract(state, c);
      }
    } else if (c.type === 'distress') {
      const b = state.galaxy.beacon;
      if (!b.answered && Math.hypot(b.x - state.ship.x, b.y - state.ship.y) < 70) {
        b.answered = true;
        logEvent(state, 'Distress beacon reached: a stranded skiff, crew safe, cargo shared.');
        state.scrip += 20;
        completeContract(state, c);
      }
    }
  }
}

export function noteSamplesSold(state, count) {
  for (const c of [...state.contracts]) {
    if (c.type !== 'deliver') continue;
    c.progress += count;
    if (c.progress >= c.goal) completeContract(state, c);
  }
}

// ---- discoveries ---------------------------------------------------------

export function rollDiscovery(state, planet) {
  if (state.rng() > 0.3 + planet.richness * 0.05) return null;
  const text = pick(state.rng, DISCOVERIES);
  const bonus = 10 + planet.richness * 6;
  state.scrip += bonus;
  logEvent(state, `Discovery at ${planet.name}: ${text}. +${bonus} scrip.`);
  showBanner(state, 'DISCOVERY', `${planet.name}: ${text}`, '#ffb454');
  return text;
}

export function awardRelic(state, relic, where) {
  if (state.relics.includes(relic)) return;
  state.relics.push(relic);
  logEvent(state, `Relic recovered: ${relic} (${where}).`);
  showBanner(state, 'RELIC RECOVERED', relic, '#ffd76a');
}

export function sampleFor(planet) {
  const kind = PLANET_KINDS[planet.planetKind];
  return { planet: planet.name, name: kind.sample, value: kind.value };
}
