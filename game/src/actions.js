// What the Lantern can do in orbit: scan, survey, harvest, salvage, and the
// station trades — refuel, repair, sell, take contracts — plus the rescue tow.
import { SHIP, EXPEDITION } from './config.js';
import { burst } from './ship.js';
import {
  logEvent, showBanner, rollDiscovery, awardRelic, sampleFor, noteSamplesSold,
} from './contracts.js';
import { nearestStation } from './galaxy.js';

export function scanBody(state, body) {
  if (body.kind !== 'planet') return false;
  state.scanFx = { body, t: 0, life: 2.6 };
  state.sfx.scan();
  if (body.scanned) {
    logEvent(state, `${body.name} re-scanned: ${body.trait}.`);
    return true;
  }
  body.scanned = true;
  logEvent(state, `${body.name} scanned: richness ${body.richness}/5, hazard ${body.hazard}/3 — ${body.trait}.`);
  burst(state, body.x, body.y, '#57e6ff', 14, 60);
  return true;
}

export function surveyBody(state, body) {
  if (body.kind !== 'planet') return false;
  state.sol += EXPEDITION.surveySolCost;
  body.surveys += 1;
  const space = SHIP.cargoMax - state.samples.length;
  const wanted = 1 + Math.floor(state.rng() * body.richness * 0.7);
  const gained = Math.max(0, Math.min(space, wanted));
  for (let i = 0; i < gained; i += 1) state.samples.push(sampleFor(body));
  const sample = sampleFor(body);
  if (gained > 0) {
    logEvent(state, `${body.name} surveyed: +${gained} ${sample.name} (${sample.value} scrip each).`);
  } else {
    logEvent(state, `${body.name} surveyed, but the cargo hold is full.`);
  }
  state.sfx.survey();
  burst(state, state.ship.x, state.ship.y, '#7dffb0', 10, 70);

  // Hazard bites on some surveys.
  if (body.hazard > 0 && state.rng() < body.hazard * 0.14) {
    const dmg = 2 + body.hazard * 2;
    hurtShip(state, dmg, `${body.name} survey hazard`);
  }
  rollDiscovery(state, body);

  // Relics hide in the far places.
  if (body.id === 'umbral' && body.surveys >= 2) {
    awardRelic(state, 'Umbral obelisk shard', 'deep survey of Umbral');
    burst(state, state.ship.x, state.ship.y, '#ffd76a', 26, 120);
    state.sfx.relic();
  }
  if (body.id === 'auric-prime') {
    awardRelic(state, 'Auric heart-crystal', 'first survey of Auric Prime');
    burst(state, state.ship.x, state.ship.y, '#ffd76a', 26, 120);
    state.sfx.relic();
  }
  return true;
}

export function harvestBody(state, body) {
  if (body.kind !== 'planet') return false;
  body.harvested += 1;
  const gain = Math.min(SHIP.maxFuel - state.ship.fuel, 10 + state.rng() * 9);
  state.ship.fuel += gain;
  logEvent(state, `Harvested volatiles at ${body.name}: +${gain.toFixed(0)} fuel.`);
  state.sfx.harvest();
  if (body.hazard > 0 && state.rng() < body.hazard * 0.22) {
    hurtShip(state, 3 + body.hazard * 2, `volatile flare at ${body.name}`);
  }
  return true;
}

export function salvageDerelict(state, body) {
  if (body.kind !== 'derelict' || body.salvaged) return false;
  body.salvaged = true;
  awardRelic(state, 'Vesper black box', 'the wreck of the SS Vesper');
  state.scrip += 25;
  logEvent(state, 'SS Vesper salvaged: black box recovered, +25 scrip in parts.');
  burst(state, body.x, body.y, '#ffd76a', 22, 100);
  state.sfx.relic();
  return true;
}

// ---- station trades ------------------------------------------------------

export function refuel(state, station, units) {
  const want = Math.min(units, SHIP.maxFuel - state.ship.fuel);
  const cost = Math.ceil(want * station.fuelPrice);
  if (want <= 0.5 || state.scrip < cost) return false;
  state.scrip -= cost;
  state.ship.fuel += want;
  logEvent(state, `Refuelled at ${station.name}: +${want.toFixed(0)} fuel for ${cost} scrip.`);
  state.sfx.dock();
  return true;
}

export function repair(state, station, units) {
  const want = Math.min(units, SHIP.maxHull - state.ship.hull);
  const cost = Math.ceil(want * station.repairPrice);
  if (want <= 0.5 || state.scrip < cost) return false;
  state.scrip -= cost;
  state.ship.hull += want;
  logEvent(state, `Repaired at ${station.name}: +${want.toFixed(0)} hull for ${cost} scrip.`);
  state.sfx.dock();
  return true;
}

export function sellSamples(state, station) {
  if (state.samples.length === 0) return 0;
  const count = state.samples.length;
  const gross = state.samples.reduce((sum, s) => sum + s.value, 0);
  const paid = Math.round(gross * station.sampleRate);
  state.samples = [];
  state.scrip += paid;
  logEvent(state, `Sold ${count} samples at ${station.name} for ${paid} scrip.`);
  noteSamplesSold(state, count);
  state.sfx.sell();
  return paid;
}

// ---- damage, rescue, pickups ---------------------------------------------

export function hurtShip(state, amount, why) {
  if (amount <= 0 || state.screen === 'end') return;
  state.ship.hull = Math.max(0, state.ship.hull - amount);
  state.ship.hurtFlash = 0.35;
  logEvent(state, `Hull -${amount}: ${why}. Hull at ${Math.round(state.ship.hull)}.`);
  state.sfx.hurt();
  burst(state, state.ship.x, state.ship.y, '#ff6b6b', 8, 80);
}

export function stranded(state) {
  return state.ship.fuel <= 0.01 && !state.dockedAt;
}

export function rescueTow(state) {
  if (!stranded(state) || state.scrip < EXPEDITION.rescueCost) return false;
  const station = nearestStation(state.galaxy, state.ship.x, state.ship.y);
  state.scrip -= EXPEDITION.rescueCost;
  state.sol += 1;
  state.ship.x = station.x + station.radius + 60;
  state.ship.y = station.y;
  state.ship.vx = 0;
  state.ship.vy = 0;
  state.ship.fuel = 30;
  logEvent(state, `Rescue tow to ${station.name}: -${EXPEDITION.rescueCost} scrip, one sol lost.`);
  showBanner(state, 'RESCUE TOW', `${station.name} has you. Mind the gauges.`, '#ffb454');
  return true;
}

export function collectPickups(state) {
  const ship = state.ship;
  for (const cache of state.galaxy.caches) {
    if (cache.taken) continue;
    if (Math.hypot(cache.x - ship.x, cache.y - ship.y) < 34) {
      cache.taken = true;
      if (cache.kind === 'fuel') {
        ship.fuel = Math.min(SHIP.maxFuel, ship.fuel + 22);
        logEvent(state, 'Drifting cache recovered: +22 fuel.');
      } else {
        state.scrip += 30;
        logEvent(state, 'Drifting cache recovered: +30 scrip in salvage.');
      }
      burst(state, cache.x, cache.y, '#7dffb0', 12, 80);
      state.sfx.sell();
    }
  }
}
