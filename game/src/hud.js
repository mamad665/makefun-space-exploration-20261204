// The Lantern's bridge displays: top gauges, course plotter readouts, contract
// list, expedition log, minimap, context prompts, banners and the orbit/dock
// panels. DOM text stays sharp at screenshot size.
import { SHIP, EXPEDITION, PLANET_KINDS, WORLD, estimateFuel } from './config.js';
import { fmt } from './random.js';
import { mappedCount, cargoValue, solNow, finalScore } from './contracts.js';
import { nearestStation } from './galaxy.js';

const el = (id) => document.getElementById(id);

export function courseInfo(state) {
  if (!state.target) return null;
  const t = state.target;
  const ship = state.ship;
  const distance = Math.hypot(t.x - ship.x, t.y - ship.y);
  const toTarget = estimateFuel(distance);
  const station = nearestStation(state.galaxy, t.x, t.y);
  const stationLeg = t.kind === 'station' ? 0 : estimateFuel(Math.hypot(station.x - t.x, station.y - t.y));
  const margin = ship.fuel - toTarget - stationLeg;
  return { target: t, distance, toTarget, station, stationLeg, margin };
}

function barClass(value, max) {
  const frac = value / max;
  if (frac < 0.22) return 'bar-fill danger';
  if (frac < 0.42) return 'bar-fill warn';
  return 'bar-fill';
}

const cache = {};
function setText(id, text) {
  if (cache[id] !== text) {
    cache[id] = text;
    el(id).textContent = text;
  }
}
function setBar(id, value, max) {
  const pct = `${Math.max(0, Math.min(100, (value / max) * 100)).toFixed(1)}%`;
  if (cache[id] !== pct) {
    cache[id] = pct;
    const node = el(id);
    node.style.width = pct;
    node.className = barClass(value, max);
  }
}

export function updateHud(state) {
  const ship = state.ship;
  setBar('fuel-fill', ship.fuel, SHIP.maxFuel);
  setText('fuel-num', `${Math.round(ship.fuel)}`);
  setBar('hull-fill', ship.hull, SHIP.maxHull);
  setText('hull-num', `${Math.round(ship.hull)}`);
  setText('scrip-num', fmt(state.scrip));
  setText('samples-num', `${state.samples.length}/${SHIP.cargoMax}`);
  setText('sol-num', `${solNow(state)}/${EXPEDITION.solLimit}`);
  setText('relics-num', `${state.relics.length}/3`);
  setText('mapped-num', `${mappedCount(state)}/7`);
  setText('speed-num', `${Math.round(Math.hypot(ship.vx, ship.vy))} u/s`);

  updateCourse(state);
  updateContracts(state);
  updateLog(state);
  updatePrompt(state);
  updateBanner(state);
  drawMinimap(state);
}

function updateCourse(state) {
  const info = courseInfo(state);
  const box = el('course-body');
  if (!info) {
    const html = '<p class="dim">No course plotted. Click a planet or station.</p>';
    if (cache.course !== html) { cache.course = html; box.innerHTML = html; }
    return;
  }
  const lowFuel = info.margin < 8;
  const html = `
    <p class="course-target">${info.target.name}</p>
    <p>Distance <b>${fmt(info.distance)} u</b> · est. fuel <b>${info.toTarget.toFixed(0)}</b></p>
    <p>Then to ${info.station.name}: <b>${info.stationLeg.toFixed(0)}</b> fuel</p>
    <p class="${lowFuel ? 'warn-text' : 'ok-text'}">Dock margin ${info.margin >= 0 ? '+' : ''}${info.margin.toFixed(0)} fuel${lowFuel ? ' — LOW FUEL RISK' : ''}</p>`;
  if (cache.course !== html) { cache.course = html; box.innerHTML = html; }
}

function updateContracts(state) {
  const box = el('contracts-body');
  let html;
  if (state.contracts.length === 0) {
    html = '<p class="dim">None active. Dock at a station for work.</p>';
  } else {
    html = state.contracts.map((c) => {
      const pct = Math.min(100, (c.progress / c.goal) * 100);
      const prog = c.type === 'photo' ? `${c.progress.toFixed(1)}/${c.goal}s` : `${Math.floor(c.progress)}/${c.goal}`;
      return `<div class="contract"><p><b>${c.title}</b> <span class="reward">${c.reward} scrip</span></p>
        <p class="dim">${c.detail} — ${prog}</p>
        <div class="mini-bar"><div class="mini-fill" style="width:${pct}%"></div></div></div>`;
    }).join('');
  }
  if (cache.contracts !== html) { cache.contracts = html; box.innerHTML = html; }
}

function updateLog(state) {
  const box = el('log-body');
  const entries = state.log.slice(-8);
  const html = entries.map((e) => `<p><span class="log-sol">Sol ${e.sol}</span> ${e.text}</p>`).join('');
  if (cache.log !== html) { cache.log = html; box.innerHTML = html; }
}

function updatePrompt(state) {
  let text = '';
  if (state.screen === 'play') {
    if (state.panel) text = 'Esc — close panel · 1–6 — choose action';
    else if (state.orbit) text = `IN ORBIT — E: open ${state.orbit.name} · click elsewhere to plot a course`;
    else if (state.ship.fuel <= 0.01) text = state.scrip >= EXPEDITION.rescueCost ? `STRANDED — T: rescue tow (${EXPEDITION.rescueCost} scrip)` : 'STRANDED — no fuel, no scrip for a tow…';
    else text = 'W thrust · A/D turn · S retro · click body: plot course · P pause';
  }
  setText('prompt', text);
  el('prompt').style.display = text ? 'block' : 'none';
}

function updateBanner(state) {
  const node = el('banner');
  const banner = state.banner;
  if (!banner || banner.t >= banner.life) {
    if (cache.banner !== 'off') { cache.banner = 'off'; node.style.opacity = '0'; }
    return;
  }
  const key = banner.title + banner.sub;
  if (cache.banner !== key) {
    cache.banner = key;
    el('banner-title').textContent = banner.title;
    el('banner-title').style.color = banner.color;
    el('banner-sub').textContent = banner.sub;
  }
  const fadeIn = Math.min(1, banner.t * 4);
  const fadeOut = Math.min(1, (banner.life - banner.t) * 1.5);
  node.style.opacity = String(Math.min(fadeIn, fadeOut));
}

function drawMinimap(state) {
  const canvas = el('minimap');
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;
  const sx = (x) => (x / WORLD.width) * w;
  const sy = (y) => (y / WORLD.height) * h;
  ctx.fillStyle = 'rgba(5,12,26,0.9)';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = 'rgba(87,230,255,0.3)';
  ctx.strokeRect(0.5, 0.5, w - 1, h - 1);
  if (state.target) {
    ctx.strokeStyle = 'rgba(87,230,255,0.7)';
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(sx(state.ship.x), sy(state.ship.y));
    ctx.lineTo(sx(state.target.x), sy(state.target.y));
    ctx.stroke();
    ctx.setLineDash([]);
  }
  for (const body of state.galaxy.bodies) {
    if (body.kind === 'planet') {
      ctx.fillStyle = PLANET_KINDS[body.planetKind].base;
      ctx.beginPath();
      ctx.arc(sx(body.x), sy(body.y), 3.4, 0, Math.PI * 2);
      ctx.fill();
      if (body.scanned && body.surveys > 0) {
        ctx.strokeStyle = '#7dffb0';
        ctx.beginPath();
        ctx.arc(sx(body.x), sy(body.y), 5.4, 0, Math.PI * 2);
        ctx.stroke();
      }
    } else if (body.kind === 'station') {
      ctx.fillStyle = '#57e6ff';
      ctx.fillRect(sx(body.x) - 3, sy(body.y) - 3, 6, 6);
    } else {
      ctx.fillStyle = '#9aa7b8';
      ctx.fillRect(sx(body.x) - 2.4, sy(body.y) - 2.4, 4.8, 4.8);
    }
  }
  if (!state.galaxy.beacon.answered) {
    ctx.fillStyle = '#ffb454';
    ctx.beginPath();
    ctx.arc(sx(state.galaxy.beacon.x), sy(state.galaxy.beacon.y), 2.6, 0, Math.PI * 2);
    ctx.fill();
  }
  // The Lantern.
  ctx.save();
  ctx.translate(sx(state.ship.x), sy(state.ship.y));
  ctx.rotate(state.ship.angle);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(5, 0);
  ctx.lineTo(-3.4, -3);
  ctx.lineTo(-3.4, 3);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

// ---- panels ---------------------------------------------------------------

let panelSignature = '';

export function renderPanel(state, onAction) {
  const node = el('panel');
  if (!state.panel) {
    if (panelSignature !== 'closed') {
      panelSignature = 'closed';
      node.style.display = 'none';
    }
    return;
  }
  const body = state.panel.body;
  const sig = [
    body.id, Math.round(state.ship.fuel), Math.round(state.ship.hull), state.scrip,
    state.samples.length, body.scanned, body.surveys, body.salvaged,
    state.contracts.length, state.board ? state.board.map((c) => c.title).join('|') : '',
  ].join(':');
  if (sig === panelSignature) return;
  panelSignature = sig;
  node.style.display = 'block';

  let html = '';
  if (body.kind === 'planet') html = planetPanel(state, body);
  else if (body.kind === 'station') html = stationPanel(state, body);
  else html = derelictPanel(state, body);
  node.innerHTML = html;
  node.querySelectorAll('[data-action]').forEach((btn) => {
    btn.addEventListener('click', () => onAction(btn.dataset.action, btn.dataset.arg));
  });
}

function planetPanel(state, body) {
  const kind = PLANET_KINDS[body.planetKind];
  const mapped = body.scanned && body.surveys > 0;
  const facts = body.scanned
    ? `<p>Richness <b>${body.richness}/5</b> · Hazard <b>${body.hazard}/3</b> · Surveys <b>${body.surveys}</b></p>
       <p class="dim">${body.trait}</p>
       <p>Samples: <b>${kind.sample}</b> — ${kind.value} scrip each · cargo ${state.samples.length}/${SHIP.cargoMax}</p>`
    : '<p class="dim">Unscanned. A scan reveals richness, hazards and what a survey might find.</p>';
  return `
    <h2>${body.name} <span class="tag">${kind.label}</span>${mapped ? '<span class="tag mapped">MAPPED</span>' : ''}</h2>
    <p class="dim">${body.tier} · orbit radius ${body.radius + 55} u</p>
    ${facts}
    <div class="actions">
      <button data-action="scan">1 · Scan</button>
      <button data-action="survey" ${body.scanned ? '' : 'disabled'}>2 · Survey (0.4 sol)</button>
      <button data-action="harvest">3 · Harvest volatiles (+fuel)</button>
      <button data-action="close">Esc · Leave</button>
    </div>
    <p class="dim">Surveys fill the hold; far worlds pay more per sample. Harvesting is free fuel with a hazard roll.</p>`;
}

function stationPanel(state, body) {
  const ship = state.ship;
  const sampleGross = cargoValue(state);
  const samplePaid = Math.round(sampleGross * body.sampleRate);
  const board = (state.board || []).map((offer, i) => `
    <div class="offer"><p><b>${offer.title}</b> <span class="reward">${offer.reward} scrip</span></p>
    <p class="dim">${offer.detail}</p>
    <button data-action="accept" data-arg="${i}" ${state.contracts.length >= EXPEDITION.contractsMax ? 'disabled' : ''}>Accept</button></div>`).join('');
  return `
    <h2>${body.name} <span class="tag">${body.home ? 'Home port' : 'Far station'}</span></h2>
    <p>Fuel <b>${Math.round(ship.fuel)}/${SHIP.maxFuel}</b> at ${body.fuelPrice} scrip/u ·
       Hull <b>${Math.round(ship.hull)}/${SHIP.maxHull}</b> at ${body.repairPrice} scrip/u ·
       Scrip <b>${fmt(state.scrip)}</b></p>
    <div class="actions">
      <button data-action="refuel25">1 · Refuel +25</button>
      <button data-action="refuelFull">2 · Refuel full</button>
      <button data-action="repair25">3 · Repair +25</button>
      <button data-action="repairFull">4 · Repair full</button>
      <button data-action="sell" ${state.samples.length === 0 ? 'disabled' : ''}>5 · Sell ${state.samples.length} samples (${samplePaid} scrip)</button>
      <button data-action="close">Esc · Undock</button>
    </div>
    <h3>Contract board (${state.contracts.length}/${EXPEDITION.contractsMax} active)</h3>
    ${board || '<p class="dim">No offers right now.</p>'}`;
}

function derelictPanel(state, body) {
  return `
    <h2>${body.name} <span class="tag">Derelict</span></h2>
    <p class="dim">A survey ship that never came home. Her black box may still be aboard.</p>
    ${body.salvaged
      ? '<p>Salvaged. The Vesper rests quiet now.</p>'
      : '<div class="actions"><button data-action="salvage">1 · Salvage the wreck</button></div>'}
    <div class="actions"><button data-action="close">Esc · Leave</button></div>`;
}

// ---- end screen -----------------------------------------------------------

export function renderEnd(state) {
  const won = state.won;
  el('end-title').textContent = won ? 'GRAND SURVEY COMPLETE' : 'EXPEDITION OVER';
  el('end-title').style.color = won ? '#7dffb0' : '#ff6b6b';
  el('end-reason').textContent = state.endReason;
  const rows = [
    ['Scrip in hand', fmt(state.scrip)],
    ['Cargo value', fmt(cargoValue(state))],
    [`Planets mapped × ${mappedCount(state)}`, fmt(mappedCount(state) * 25)],
    [`Relics recovered × ${state.relics.length}`, fmt(state.relics.length * 60)],
    [`Sols used × ${Math.floor(state.sol)}`, fmt(Math.floor(state.sol) * -2)],
    ['FINAL SCORE', fmt(finalScore(state))],
  ];
  el('end-rows').innerHTML = rows.map(([k, v], i) =>
    `<p class="${i === rows.length - 1 ? 'end-final' : ''}"><span>${k}</span><b>${v}</b></p>`).join('');
  el('end-relics').textContent = state.relics.length
    ? `Relics: ${state.relics.join(' · ')}`
    : 'No relics recovered.';
  el('end-log').innerHTML = state.log.slice(-6).map((e) =>
    `<p><span class="log-sol">Sol ${e.sol}</span> ${e.text}</p>`).join('');
}
