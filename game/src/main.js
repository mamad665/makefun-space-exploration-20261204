// LANTERN DRIFT — state machine and main loop. Screens: title, play (with
// orbit/dock panels), pause, end. The simulation step is shared with the
// screenshot staging in shots.js so staged frames play the real rules.
import { EXPEDITION } from './config.js';
import { mulberry32, clamp } from './random.js';
import { buildGalaxy, bodyById } from './galaxy.js';
import { makeShip, stepShip, stepParticles, orbitBody } from './ship.js';
import {
  scanBody, surveyBody, harvestBody, salvageDerelict, refuel, repair,
  sellSamples, hurtShip, rescueTow, collectPickups, stranded,
} from './actions.js';
import {
  logEvent, showBanner, updateContracts, rollContractBoard, acceptContract,
  grandSurveyDone, mappedCount,
} from './contracts.js';
import { drawWorld } from './render.js';
import { updateHud, renderPanel, renderEnd } from './hud.js';
import { makeInput, clickToWorld, pickBody } from './input.js';
import { makeSfx } from './audio.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const view = { w: 1280, h: 720 };

function resize() {
  view.w = window.innerWidth;
  view.h = window.innerHeight;
  canvas.width = view.w;
  canvas.height = view.h;
}
window.addEventListener('resize', resize);
resize();

export function createState(seed) {
  const galaxy = buildGalaxy(seed);
  const home = bodyById(galaxy, 'port-meridian');
  const state = {
    seed,
    rng: mulberry32(seed * 31 + 7),
    galaxy,
    ship: makeShip(home.x + home.radius + 70, home.y - 20),
    camera: { x: home.x + 120, y: home.y - 40 },
    screen: 'title',
    won: false,
    endReason: '',
    time: 0,
    sol: 0,
    scrip: EXPEDITION.startScrip,
    samples: [],
    relics: [],
    contracts: [],
    board: null,
    log: [],
    banner: null,
    target: null,
    orbit: null,
    panel: null,
    dockedAt: null,
    particles: [],
    scanFx: null,
    flare: { next: 140, warn: 0 },
    signalsSeen: new Set(),
    sfx: makeSfx(),
    launched: false,
  };
  state.ship.angle = -0.5;
  return state;
}

function launch(state) {
  state.screen = 'play';
  state.launched = true;
  logEvent(state, 'The Lantern clears Port Meridian. Charter: map 7 worlds, recover 3 relics, 40 sols.');
  logEvent(state, 'Brine is close and kind. The deep pays better. Mind the fuel gauge.');
  state.sfx.start();
}

function endExpedition(state, won, reason) {
  if (state.screen === 'end') return;
  state.screen = 'end';
  state.won = won;
  state.endReason = reason;
  state.panel = null;
  state.dockedAt = null;
  renderEnd(state);
  if (won) state.sfx.relic();
}

function openPanel(state, body) {
  if (state.screen !== 'play') return;
  state.panel = { body };
  if (body.kind === 'station') {
    state.dockedAt = body;
    state.board = rollContractBoard(state);
    state.sfx.dock();
    logEvent(state, `Docked at ${body.name}.`);
  } else {
    state.sfx.click();
  }
}

function closePanel(state) {
  if (state.dockedAt) logEvent(state, `Undocked from ${state.dockedAt.name}.`);
  state.panel = null;
  state.dockedAt = null;
  state.board = null;
}

export function panelAction(state, action, arg) {
  if (state.screen !== 'play') return;
  const body = state.panel ? state.panel.body : null;
  if (!body && action !== 'close') return;
  switch (action) {
    case 'close': closePanel(state); break;
    case 'scan': scanBody(state, body); break;
    case 'survey': surveyBody(state, body); break;
    case 'harvest': harvestBody(state, body); break;
    case 'salvage': salvageDerelict(state, body); break;
    case 'refuel25': refuel(state, body, 25); break;
    case 'refuelFull': refuel(state, body, 999); break;
    case 'repair25': repair(state, body, 25); break;
    case 'repairFull': repair(state, body, 999); break;
    case 'sell': sellSamples(state, body); break;
    case 'accept': {
      const offer = state.board && state.board[Number(arg)];
      if (offer && acceptContract(state, offer)) {
        state.board = state.board.filter((o) => o !== offer);
        state.sfx.sell();
      }
      break;
    }
    default: break;
  }
  checkEnd(state);
}

function checkEnd(state) {
  if (state.screen !== 'play') return;
  if (grandSurveyDone(state)) {
    endExpedition(state, true, `All seven worlds mapped and three relics aboard with ${EXPEDITION.solLimit - Math.floor(state.sol)} sols to spare. The Reach is charted.`);
  } else if (state.ship.hull <= 0) {
    endExpedition(state, false, 'The Lantern broke up under the strain. The Reach keeps its secrets.');
  } else if (state.sol >= EXPEDITION.solLimit) {
    endExpedition(state, false, `The charter expired at sol ${EXPEDITION.solLimit} with ${mappedCount(state)}/7 worlds mapped and ${state.relics.length}/3 relics.`);
  } else if (stranded(state) && state.scrip < EXPEDITION.rescueCost) {
    endExpedition(state, false, 'Stranded in the dark: no fuel, and not enough scrip for a tow.');
  }
}

function stepEvents(state, dt) {
  // Solar flares: a warning wash, then hull damage unless docked.
  const flare = state.flare;
  if (flare.warn > 0) {
    flare.warn -= dt;
    if (flare.warn <= 0) {
      if (!state.dockedAt) hurtShip(state, 5 + Math.floor(state.rng() * 5), 'solar flare');
      else logEvent(state, 'Solar flare washed over the station. Docked hulls ride it out.');
      flare.next = state.time + 150 + state.rng() * 160;
    }
  } else if (state.time >= flare.next) {
    flare.warn = 8;
    logEvent(state, 'Solar flare inbound — dock or take the hit in 8 seconds.');
    showBanner(state, 'SOLAR FLARE INBOUND', 'Dock to ride it out, or brace the hull.', '#ffb454');
  }

  // Micrometeorites inside the belts.
  const ship = state.ship;
  const inBelt = state.galaxy.asteroids.some((r) => Math.hypot(r.x - ship.x, r.y - ship.y) < 150);
  if (inBelt && state.rng() < dt * 0.05) {
    hurtShip(state, 1 + Math.floor(state.rng() * 3), 'micrometeorite');
  }

  // A mystery signal the first time the deep worlds come near.
  for (const id of ['umbral', 'auric-prime']) {
    if (state.signalsSeen.has(id)) continue;
    const body = bodyById(state.galaxy, id);
    if (Math.hypot(body.x - ship.x, body.y - ship.y) < 520) {
      state.signalsSeen.add(id);
      state.scrip += 15;
      logEvent(state, `A mystery signal resolves near ${body.name}: an old survey cache. +15 scrip.`);
      showBanner(state, 'SIGNAL FOUND', `An old survey cache near ${body.name}. +15 scrip.`, '#c99aff');
    }
  }

  // The beacon drifts.
  const beacon = state.galaxy.beacon;
  beacon.x += beacon.vx * dt;
  beacon.y += beacon.vy * dt;
  if (beacon.x < 1500 || beacon.x > 3400) beacon.vx *= -1;
  if (beacon.y < 700 || beacon.y > 1700) beacon.vy *= -1;

  for (const rock of state.galaxy.asteroids) {
    rock.x += rock.vx * dt;
    rock.y += rock.vy * dt;
    rock.angle += rock.spin * dt;
  }
}

/** One simulation step. Shared by live play and the screenshot autopilot. */
export function tick(state, dt, controls) {
  state.time += dt;
  if (state.banner) state.banner.t += dt;
  if (state.scanFx) {
    state.scanFx.t += dt;
    if (state.scanFx.t > state.scanFx.life) state.scanFx = null;
  }
  stepParticles(state, dt);
  if (state.screen !== 'play') return;

  if (!state.panel) {
    state.sol += dt / EXPEDITION.solSeconds;
    stepShip(state, controls, dt, (amount, why) => hurtShip(state, amount, why));
    stepEvents(state, dt);
    collectPickups(state);
  }
  state.orbit = orbitBody(state);
  updateContracts(state, dt, state.orbit);

  // Camera follows with velocity lookahead.
  const ship = state.ship;
  const lookX = clamp(ship.vx * 0.45, -170, 170);
  const lookY = clamp(ship.vy * 0.45, -170, 170);
  const k = Math.min(1, dt * 3.2);
  state.camera.x += (ship.x + lookX - state.camera.x) * k;
  state.camera.y += (ship.y + lookY - state.camera.y) * k;

  state.sfx.setThrust(ship.thrusting && !state.panel);
  if (ship.hull < 25 || ship.fuel < 15) state.sfx.alarm(state.time);
  checkEnd(state);
}

function handleInput(state, input) {
  const pressed = input.pressed;
  if (state.screen === 'title') {
    if (pressed.has('enter') || pressed.has(' ') || input.click) launch(state);
  } else if (state.screen === 'end') {
    if (pressed.has('r')) restart(state.seed + 1);
  } else if (state.screen === 'pause') {
    if (pressed.has('p') || pressed.has('escape')) state.screen = 'play';
  } else if (state.screen === 'play') {
    if (pressed.has('p')) state.screen = 'pause';
    if (pressed.has('m')) state.sfx.toggleMute();
    if (state.panel) {
      if (pressed.has('escape')) closePanel(state);
      const digit = [...pressed].find((k) => /^[1-9]$/.test(k));
      if (digit) {
        const buttons = document.querySelectorAll('#panel [data-action]:not([disabled])');
        const btn = buttons[Number(digit) - 1];
        if (btn) panelAction(state, btn.dataset.action, btn.dataset.arg);
      }
    } else {
      if (pressed.has('e') && state.orbit) openPanel(state, state.orbit);
      if (pressed.has('t') && stranded(state)) rescueTow(state);
      if (input.click) {
        const world = clickToWorld(input.click, state.camera, view);
        const body = pickBody(state, world);
        state.target = body;
        if (body) {
          state.sfx.click();
          logEvent(state, `Course plotted to ${body.name}.`);
        }
      }
    }
  }
  input.pressed.clear();
  input.click = null;
}

function frame(state) {
  drawWorld(ctx, state, view);
  document.getElementById('title-screen').style.display = state.screen === 'title' ? 'flex' : 'none';
  document.getElementById('end-screen').style.display = state.screen === 'end' ? 'flex' : 'none';
  document.getElementById('pause-screen').style.display = state.screen === 'pause' ? 'flex' : 'none';
  document.getElementById('hud').style.display = (state.screen === 'title' || state.screen === 'end') ? 'none' : 'block';
  if (state.screen === 'play' || state.screen === 'pause') {
    updateHud(state);
    renderPanel(state, (action, arg) => panelAction(state, action, arg));
  }
}

let state = null;
let input = null;
let lastTime = 0;

function loop(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000 || 0.016);
  lastTime = now;
  handleInput(state, input);
  if (state.screen === 'title') {
    state.time += dt;
    const home = bodyById(state.galaxy, 'port-meridian');
    state.camera.x = home.x + 260 + Math.sin(state.time * 0.07) * 120;
    state.camera.y = home.y - 60 + Math.cos(state.time * 0.05) * 60;
    stepParticles(state, dt);
  } else if (state.screen === 'play') {
    tick(state, dt, input.controls);
  } else {
    state.time += dt;
  }
  frame(state);
  requestAnimationFrame(loop);
}

function restart(seed) {
  state = createState(seed);
  launch(state);
}

// ---- boot ------------------------------------------------------------------

const params = new URLSearchParams(window.location.search);
const seed = Number(params.get('seed')) || 20261204;
state = createState(seed);
input = makeInput(canvas, { onAnyInput: () => state.sfx.start() });

const shot = params.get('shot');
if (shot) {
  stageShot(state, shot, {
    tick,
    launch,
    openPanel,
    closePanel,
    panelAction,
    frame: () => frame(state),
  });
  frame(state);
  window.__shotReady = true;
} else {
  requestAnimationFrame(loop);
}
