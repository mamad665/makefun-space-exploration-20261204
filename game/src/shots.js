// Screenshot staging behind ?shot=cover|dock|deep|end. An autopilot flies the
// Lantern with the same thrust/drift rules a player uses — steering toward a
// desired velocity, turning into the burn, braking by thrusting against the
// error — and works panels through the same actions, so every frame is a
// moment a real expedition could produce. Fixed 1/60 steps: same seed, same frame.
import { estimateFuel } from './config.js';
import { clamp, angleDelta } from './random.js';
import { bodyById, nearestStation, BELTS } from './galaxy.js';
import { shipSpeed, turnToward } from './ship.js';
import { logEvent, rollContractBoard } from './contracts.js';

const DT = 1 / 60;
const CRUISE = 238;

export function autopilotControls(state, body) {
  const ship = state.ship;
  // Aim at the near point of the body's orbit ring.
  const dx = ship.x - body.x;
  const dy = ship.y - body.y;
  const d = Math.max(1, Math.hypot(dx, dy));
  const aimX = body.x + (dx / d) * (body.radius + 55);
  const aimY = body.y + (dy / d) * (body.radius + 55);
  const toAimX = aimX - ship.x;
  const toAimY = aimY - ship.y;
  const distAim = Math.hypot(toAimX, toAimY);
  const targetGap = d - body.radius;
  const ringHold = targetGap < 150;

  // Rocks: slow a little, bend away, and sidestep anything in the flight path.
  let cruiseCap = CRUISE;
  let avoidX = 0;
  let avoidY = 0;
  const speed = Math.hypot(ship.vx, ship.vy);
  for (const rock of state.galaxy.asteroids) {
    const rx = ship.x - rock.x;
    const ry = ship.y - rock.y;
    const rd = Math.hypot(rx, ry);
    if (ringHold) {
      // In orbit the ring servo rules; only an imminent rock earns a sidestep.
      if (rd > 1 && rd < 100) {
        const push = 130 * (1 - rd / 100);
        avoidX += (rx / rd) * push;
        avoidY += (ry / rd) * push;
      }
      continue;
    }
    if (rd < 380) cruiseCap = Math.min(cruiseCap, rd < 230 ? 125 : 195);
    // Imminent rocks get a radial shove; the rest is handled by sidestepping,
    // so the ship threads the belt instead of bouncing off it.
    if (rd > 1 && rd < 120) {
      const push = 160 * (1 - rd / 120);
      avoidX += (rx / rd) * push;
      avoidY += (ry / rd) * push;
    }
    // Corridor check: a rock ahead of the velocity vector gets a firm sidestep.
    if (speed > 40 && rd < 420) {
      const toRockX = -rx / rd;
      const toRockY = -ry / rd;
      const ahead = (ship.vx * toRockX + ship.vy * toRockY) / speed;
      const perp = Math.abs(ship.vx * toRockY - ship.vy * toRockX) / speed * rd;
      if (ahead > 0.3 && perp < rock.radius + 70) {
        const side = (ship.vx * toRockY - ship.vy * toRockX) >= 0 ? 1 : -1;
        avoidX += (-ship.vy / speed) * side * -300;
        avoidY += (ship.vx / speed) * side * -300;
      }
    }
  }

  // Bodies: never let a departure or a flyby clip a surface. Non-target bodies
  // cancel any inward desired velocity; the target, once close, switches to a
  // ring-hold that servos the orbit radius instead of chasing the aim point.
  let wantVx;
  let wantVy;
  if (ringHold) {
    const outX = dx / d;
    const outY = dy / d;
    const tangentSign = (ship.vx * -outY + ship.vy * outX) >= 0 ? 1 : -1;
    const radial = clamp(((body.radius + 55) - d) * 2.0, -30, 30);
    wantVx = outX * radial + -outY * tangentSign * 10;
    wantVy = outY * radial + outX * tangentSign * 10;
  } else {
    // A gentle braking curve: speed follows distance to the aim point.
    const wantedSpeed = clamp(distAim * 0.38, 12, cruiseCap);
    wantVx = (toAimX / Math.max(1, distAim)) * wantedSpeed;
    wantVy = (toAimY / Math.max(1, distAim)) * wantedSpeed;
  }
  for (const other of state.galaxy.bodies) {
    if (other === body) continue;
    const ox = ship.x - other.x;
    const oy = ship.y - other.y;
    const od = Math.hypot(ox, oy);
    const gap = od - other.radius;
    if (od > 1 && gap < 200) {
      const outX = ox / od;
      const outY = oy / od;
      const radialComp = wantVx * outX + wantVy * outY;
      if (radialComp < 0) {
        wantVx -= outX * radialComp;
        wantVy -= outY * radialComp;
        // Slide around the body toward the target's side instead of hovering.
        const tdx = body.x - ship.x;
        const tdy = body.y - ship.y;
        const td = Math.max(1, Math.hypot(tdx, tdy));
        const side = (outX * (tdy / td) - outY * (tdx / td)) >= 0 ? 1 : -1;
        wantVx += -outY * side * 135;
        wantVy += outX * side * 135;
      }
      const push = 90 * (1 - Math.max(0, gap) / 200);
      avoidX += outX * push;
      avoidY += outY * push;
      const wantSpeed = Math.hypot(wantVx, wantVy);
      if (wantSpeed > 165) {
        wantVx *= 165 / wantSpeed;
        wantVy *= 165 / wantSpeed;
      }
    }
  }
  wantVx += avoidX;
  wantVy += avoidY;

  const dvx = wantVx - ship.vx;
  const dvy = wantVy - ship.vy;
  const dv = Math.hypot(dvx, dvy);
  if (dv < 8) return { turn: 0, thrust: false, brake: false };
  const burnAngle = Math.atan2(dvy, dvx);
  return {
    turn: turnToward(ship, burnAngle),
    thrust: Math.abs(angleDelta(ship.angle, burnAngle)) < 0.32,
    brake: false,
  };
}

/**
 * If the straight line to the target crosses a belt arc, return a waypoint
 * just beyond the nearer arc end; otherwise null. Rock-by-rock avoidance
 * handles sparse edges, but a belt wall needs a route around it.
 */
function segmentBlockedByBelt(from, to, belt) {
  for (let i = 1; i < 40; i += 1) {
    const t = i / 40;
    const x = from.x + (to.x - from.x) * t;
    const y = from.y + (to.y - from.y) * t;
    const d = Math.hypot(x - belt.cx, y - belt.cy);
    if (Math.abs(d - belt.r) > belt.band) continue;
    const rel = (((Math.atan2(y - belt.cy, x - belt.cx) - belt.a0) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
    if (rel <= belt.a1 - belt.a0) return true;
  }
  return false;
}

function beltWaypoint(ship, target) {
  for (const belt of BELTS) {
    if (!segmentBlockedByBelt(ship, target, belt)) continue;
    const candidates = [belt.a0 - 0.35, belt.a1 + 0.35].map((a) => ({
      x: belt.cx + Math.cos(a) * (belt.r + 200),
      y: belt.cy + Math.sin(a) * (belt.r + 200),
      radius: 0,
      name: 'belt waypoint',
    }));
    // Prefer the shorter detour, but penalize a waypoint whose approach or
    // onward leg still crosses a belt — going around the far end beats
    // threading the rocks twice.
    const score = (wp) =>
      Math.hypot(wp.x - ship.x, wp.y - ship.y) +
      Math.hypot(target.x - wp.x, target.y - wp.y) +
      (segmentBlockedByBelt(wp, target, belt) ? 900 : 0) +
      (BELTS.some((b) => segmentBlockedByBelt(ship, wp, b)) ? 900 : 0);
    candidates.sort((p, q) => score(p) - score(q));
    const wp = candidates[0];
    if (Math.hypot(wp.x - ship.x, wp.y - ship.y) > 170) return wp;
  }
  return null;
}

export function flyTo(state, api, body, maxSteps = 14000) {
  state.target = body;
  // Route around belt walls first, then make the final approach.
  for (let hop = 0; hop < 3; hop += 1) {
    const wp = beltWaypoint(state.ship, body);
    if (!wp) break;
    for (let i = 0; i < 5000; i += 1) {
      if (Math.hypot(wp.x - state.ship.x, wp.y - state.ship.y) < 150) break;
      api.tick(state, DT, autopilotControls(state, wp));
      if (state.screen === 'end') return false;
    }
  }
  for (let i = 0; i < maxSteps; i += 1) {
    if (state.orbit === body && shipSpeed(state.ship) < 50) return true;
    api.tick(state, DT, autopilotControls(state, body));
    if (state.screen === 'end') return false;
  }
  return state.orbit === body;
}

function workPanel(state, api, body, actions) {
  api.openPanel(state, body);
  for (const action of actions) api.panelAction(state, action);
  api.closePanel(state);
}

function stationStop(state, api, station) {
  if (!flyTo(state, api, station)) return;
  api.openPanel(state, station);
  if (state.samples.length > 0) api.panelAction(state, 'sell');
  api.panelAction(state, 'refuelFull');
  if (state.ship.hull < 60) api.panelAction(state, 'repairFull');
  api.closePanel(state);
}

/** Refuel (and sell) first when the next leg plus its dock margin needs it. */
function ensureFuel(state, api, nextBody) {
  const ship = state.ship;
  const leg = estimateFuel(Math.hypot(nextBody.x - ship.x, nextBody.y - ship.y));
  const station = nearestStation(state.galaxy, nextBody.x, nextBody.y);
  const dockLeg = nextBody.kind === 'station' ? 0 : estimateFuel(Math.hypot(station.x - nextBody.x, station.y - nextBody.y));
  if (ship.fuel < leg + dockLeg + 14 || state.samples.length >= 8 || ship.hull < 45) {
    stationStop(state, api, nearestStation(state.galaxy, ship.x, ship.y));
  }
}

/**
 * Take contracts at Port Meridian, re-checking the board (a fresh roll, as a
 * player docking again would see) until the wanted kinds appear. Each want is
 * {primary, fallback} predicates over board offers.
 */
function acceptContracts(state, api, wants) {
  const home = bodyById(state.galaxy, 'port-meridian');
  api.openPanel(state, home);
  for (const want of wants) {
    let accepted = false;
    for (let roll = 0; roll < 48 && !accepted; roll += 1) {
      const board = state.board || [];
      const idx = board.findIndex((o) => want.primary(o));
      if (idx >= 0) {
        api.panelAction(state, 'accept', idx);
        accepted = true;
      } else {
        state.board = rollContractBoard(state);
      }
    }
    if (!accepted) {
      const board = state.board || [];
      const idx = board.findIndex((o) => want.fallback(o));
      if (idx >= 0) api.panelAction(state, 'accept', idx);
      else if (board.length > 0) api.panelAction(state, 'accept', 0);
    }
  }
  api.closePanel(state);
}

const chartFor = (planetId) => ({
  primary: (offer) => offer.type === 'chart' && offer.planetId === planetId,
  fallback: (offer) => offer.type === 'chart',
});
const ofType = (type) => ({
  primary: (offer) => offer.type === type,
  fallback: () => true,
});

function surveyStop(state, api, planet, surveys = 1) {
  ensureFuel(state, api, planet);
  if (!flyTo(state, api, planet)) return;
  const actions = ['scan'];
  for (let i = 0; i < surveys; i += 1) actions.push('survey');
  workPanel(state, api, planet, actions);
}

/** Like surveyStop but presses on without refuelling — the deep run's wager. */
function surveyStopRaw(state, api, planet, surveys = 1) {
  if (state.ship.hull < 40) stationStop(state, api, nearestStation(state.galaxy, state.ship.x, state.ship.y));
  if (!flyTo(state, api, planet)) return;
  const actions = ['scan'];
  for (let i = 0; i < surveys; i += 1) actions.push('survey');
  workPanel(state, api, planet, actions);
}

function sceneCover(state, api) {
  api.launch(state);
  acceptContracts(state, api, [chartFor('brine'), ofType('relic')]);
  surveyStop(state, api, bodyById(state.galaxy, 'brine'));
  const cinder = bodyById(state.galaxy, 'cinder');
  ensureFuel(state, api, cinder);
  flyTo(state, api, cinder);
  workPanel(state, api, cinder, ['scan']);
  const halcyon = bodyById(state.galaxy, 'halcyon-ring');
  ensureFuel(state, api, halcyon);
  flyTo(state, api, halcyon);
  workPanel(state, api, halcyon, ['scan']);
  // Plot the next leg and burn toward it while the scan rings still ripple.
  const frostmere = bodyById(state.galaxy, 'frostmere');
  state.target = frostmere;
  logEvent(state, `Course plotted to ${frostmere.name}.`);
  for (let i = 0; i < 52; i += 1) api.tick(state, DT, autopilotControls(state, frostmere));
}

function sceneDock(state, api) {
  api.launch(state);
  acceptContracts(state, api, [ofType('deliver'), chartFor('verdance')]);
  surveyStop(state, api, bodyById(state.galaxy, 'brine'));
  surveyStop(state, api, bodyById(state.galaxy, 'verdance'));
  const kite = bodyById(state.galaxy, 'waystation-kite');
  ensureFuel(state, api, kite);
  flyTo(state, api, kite);
  api.openPanel(state, kite);
  api.panelAction(state, 'refuel25');
  // Leave the dock panel open for the frame, samples still aboard to sell.
  for (let i = 0; i < 20; i += 1) api.tick(state, DT, { turn: 0, thrust: false, brake: false });
  // Frame the station beside the panel instead of behind it.
  state.camera.x = kite.x + 330;
  state.camera.y = kite.y + 120;
}

function sceneDeep(state, api) {
  api.launch(state);
  acceptContracts(state, api, [chartFor('auric-prime'), ofType('deliver')]);
  surveyStopRaw(state, api, bodyById(state.galaxy, 'brine'));
  surveyStopRaw(state, api, bodyById(state.galaxy, 'verdance'));
  surveyStopRaw(state, api, bodyById(state.galaxy, 'cinder'));
  surveyStopRaw(state, api, bodyById(state.galaxy, 'halcyon-ring'));
  surveyStopRaw(state, api, bodyById(state.galaxy, 'frostmere'));
  // A lean stop at the Kite: sell, take only +25 fuel, press on into the deep.
  const kite = bodyById(state.galaxy, 'waystation-kite');
  flyTo(state, api, kite);
  api.openPanel(state, kite);
  api.panelAction(state, 'sell');
  api.panelAction(state, 'refuel25');
  api.panelAction(state, 'refuel25');
  if (state.ship.hull < 55) api.panelAction(state, 'repair25');
  api.closePanel(state);
  const vesper = bodyById(state.galaxy, 'ss-vesper');
  flyTo(state, api, vesper);
  workPanel(state, api, vesper, ['salvage']);
  const umbral = bodyById(state.galaxy, 'umbral');
  flyTo(state, api, umbral);
  workPanel(state, api, umbral, ['scan', 'survey', 'survey']);
  // Drift in the relic banner's glow, next leg already plotted.
  const auric = bodyById(state.galaxy, 'auric-prime');
  state.target = auric;
  logEvent(state, `Course plotted to ${auric.name}.`);
  for (let i = 0; i < 30; i += 1) api.tick(state, DT, { turn: 0, thrust: false, brake: false });
}

function sceneEnd(state, api) {
  api.launch(state);
  acceptContracts(state, api, [chartFor('auric-prime'), ofType('relic'), ofType('deliver')]);
  surveyStop(state, api, bodyById(state.galaxy, 'brine'));
  surveyStop(state, api, bodyById(state.galaxy, 'cinder'));
  surveyStop(state, api, bodyById(state.galaxy, 'verdance'));
  surveyStop(state, api, bodyById(state.galaxy, 'halcyon-ring'));
  surveyStop(state, api, bodyById(state.galaxy, 'frostmere'));
  const vesper = bodyById(state.galaxy, 'ss-vesper');
  ensureFuel(state, api, vesper);
  flyTo(state, api, vesper);
  workPanel(state, api, vesper, ['salvage']);
  surveyStop(state, api, bodyById(state.galaxy, 'umbral'), 2);
  surveyStop(state, api, bodyById(state.galaxy, 'auric-prime'));
  for (let i = 0; i < 30; i += 1) api.tick(state, DT, { turn: 0, thrust: false, brake: false });
}

export function stageShot(state, scene, api) {
  if (scene === 'cover') sceneCover(state, api);
  else if (scene === 'dock') sceneDock(state, api);
  else if (scene === 'deep') sceneDeep(state, api);
  else if (scene === 'end') sceneEnd(state, api);
  api.frame();
}
