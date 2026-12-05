// Drawing the Kestrel Reach: parallax starfield and nebulae, planets that read
// as places, stations, the derelict, asteroid belts, the Lantern with its
// engine flame and drift trail, course lines and scan rings.
import { PLANET_KINDS, PALETTE } from './config.js';
import { mulberry32, range } from './random.js';
import { shipSpeed } from './ship.js';

const STAR_TILE = 1400;
const starLayers = [0.25, 0.5, 0.8].map((parallax, li) => {
  const rng = mulberry32(1000 + li * 77);
  const stars = [];
  const count = 90 + li * 40;
  for (let i = 0; i < count; i += 1) {
    stars.push({
      x: rng() * STAR_TILE, y: rng() * STAR_TILE,
      r: 0.6 + rng() * (li === 2 ? 1.7 : 1.1),
      tw: rng() * Math.PI * 2,
      warm: rng() < 0.25,
    });
  }
  return { parallax, stars };
});

function toScreen(state, view, x, y) {
  return [x - state.camera.x + view.w / 2, y - state.camera.y + view.h / 2];
}

function onScreen(view, sx, sy, margin) {
  return sx > -margin && sx < view.w + margin && sy > -margin && sy < view.h + margin;
}

function drawSky(ctx, state, view) {
  const grad = ctx.createLinearGradient(0, 0, 0, view.h);
  grad.addColorStop(0, '#050b1c');
  grad.addColorStop(0.55, '#081228');
  grad.addColorStop(1, '#0a0d24');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, view.w, view.h);

  // Nebula washes drift slower than the world.
  for (const neb of state.galaxy.nebulae) {
    const sx = neb.x - state.camera.x * 0.86 + view.w / 2;
    const sy = neb.y - state.camera.y * 0.86 + view.h / 2;
    if (!onScreen(view, sx, sy, neb.radius)) continue;
    const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, neb.radius);
    g.addColorStop(0, neb.color + '55');
    g.addColorStop(1, neb.color + '00');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(sx, sy, neb.radius, 0, Math.PI * 2);
    ctx.fill();
  }

  for (const layer of starLayers) {
    const ox = -state.camera.x * layer.parallax;
    const oy = -state.camera.y * layer.parallax;
    const baseX = ((ox % STAR_TILE) + STAR_TILE) % STAR_TILE;
    const baseY = ((oy % STAR_TILE) + STAR_TILE) % STAR_TILE;
    for (let tx = -1; tx <= Math.ceil(view.w / STAR_TILE); tx += 1) {
      for (let ty = -1; ty <= Math.ceil(view.h / STAR_TILE); ty += 1) {
        for (const star of layer.stars) {
          const sx = baseX + tx * STAR_TILE + star.x;
          const sy = baseY + ty * STAR_TILE + star.y;
          if (sx < -4 || sx > view.w + 4 || sy < -4 || sy > view.h + 4) continue;
          const tw = 0.65 + 0.35 * Math.sin(state.time * 1.7 + star.tw);
          ctx.fillStyle = star.warm ? `rgba(255,224,178,${tw})` : `rgba(210,230,255,${tw})`;
          ctx.beginPath();
          ctx.arc(sx, sy, star.r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }
}

function planetArt(body) {
  if (body._art) return body._art;
  const rng = mulberry32(body.artSeed);
  const art = { blobs: [], cracks: [], facets: [], bands: [] };
  for (let i = 0; i < 9; i += 1) {
    art.blobs.push({ a: rng() * Math.PI * 2, d: rng() * 0.62, r: 0.14 + rng() * 0.3, squish: 0.5 + rng() * 0.6 });
  }
  for (let i = 0; i < 7; i += 1) {
    const pts = [];
    let a = rng() * Math.PI * 2;
    let d = rng() * 0.3;
    for (let j = 0; j < 5; j += 1) {
      pts.push([Math.cos(a) * d, Math.sin(a) * d]);
      a += range(rng, -0.7, 0.7);
      d += range(rng, 0.08, 0.2);
    }
    art.cracks.push(pts);
  }
  for (let i = 0; i < 12; i += 1) {
    art.facets.push({ a: rng() * Math.PI * 2, d: rng() * 0.7, s: 0.12 + rng() * 0.22, rot: rng() * Math.PI });
  }
  for (let i = 0; i < 7; i += 1) art.bands.push({ y: -0.85 + i * 0.28 + rng() * 0.08, h: 0.1 + rng() * 0.12, light: rng() < 0.5 });
  body._art = art;
  return art;
}

function drawPlanet(ctx, state, view, body) {
  const [sx, sy] = toScreen(state, view, body.x, body.y);
  const r = body.radius;
  if (!onScreen(view, sx, sy, r * 2.4)) return;
  const kind = PLANET_KINDS[body.planetKind];
  const art = planetArt(body);

  // Soft atmosphere halo.
  const halo = ctx.createRadialGradient(sx, sy, r * 0.9, sx, sy, r * 1.35);
  halo.addColorStop(0, kind.glow + '38');
  halo.addColorStop(1, kind.glow + '00');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(sx, sy, r * 1.35, 0, Math.PI * 2);
  ctx.fill();

  if (body.planetKind === 'gas') drawRing(ctx, sx, sy, r, true);

  ctx.save();
  ctx.beginPath();
  ctx.arc(sx, sy, r, 0, Math.PI * 2);
  ctx.clip();
  const bodyGrad = ctx.createRadialGradient(sx - r * 0.45, sy - r * 0.45, r * 0.1, sx, sy, r * 1.15);
  bodyGrad.addColorStop(0, kind.glow);
  bodyGrad.addColorStop(0.35, kind.base);
  bodyGrad.addColorStop(1, kind.deep);
  ctx.fillStyle = bodyGrad;
  ctx.fillRect(sx - r, sy - r, r * 2, r * 2);

  if (body.planetKind === 'ocean' || body.planetKind === 'jungle') {
    ctx.fillStyle = body.planetKind === 'ocean' ? 'rgba(64,190,120,0.85)' : 'rgba(16,80,44,0.8)';
    for (const blob of art.blobs) {
      const bx = sx + Math.cos(blob.a) * blob.d * r;
      const by = sy + Math.sin(blob.a) * blob.d * r;
      ctx.beginPath();
      ctx.ellipse(bx, by, blob.r * r, blob.r * r * blob.squish, blob.a, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath();
    ctx.ellipse(sx, sy - r * 0.88, r * 0.34, r * 0.12, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (body.planetKind === 'volcanic') {
    ctx.strokeStyle = '#ff8a3d';
    ctx.lineWidth = 2;
    ctx.shadowColor = '#ff6a1d';
    ctx.shadowBlur = 6;
    for (const crack of art.cracks) {
      ctx.beginPath();
      crack.forEach(([px, py], i) => {
        if (i === 0) ctx.moveTo(sx + px * r, sy + py * r);
        else ctx.lineTo(sx + px * r, sy + py * r);
      });
      ctx.stroke();
    }
    ctx.shadowBlur = 0;
  } else if (body.planetKind === 'gas') {
    for (const band of art.bands) {
      ctx.fillStyle = band.light ? 'rgba(255,227,168,0.5)' : 'rgba(122,74,34,0.45)';
      ctx.fillRect(sx - r, sy + band.y * r, r * 2, band.h * r);
    }
    ctx.fillStyle = 'rgba(214,90,50,0.8)';
    ctx.beginPath();
    ctx.ellipse(sx + r * 0.3, sy + r * 0.25, r * 0.22, r * 0.11, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (body.planetKind === 'ice') {
    ctx.strokeStyle = 'rgba(90,150,190,0.8)';
    ctx.lineWidth = 1.4;
    for (const crack of art.cracks.slice(0, 5)) {
      ctx.beginPath();
      crack.forEach(([px, py], i) => {
        if (i === 0) ctx.moveTo(sx + px * r, sy + py * r);
        else ctx.lineTo(sx + px * r, sy + py * r);
      });
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.beginPath();
    ctx.ellipse(sx, sy - r * 0.9, r * 0.4, r * 0.14, 0, 0, Math.PI * 2);
    ctx.ellipse(sx, sy + r * 0.9, r * 0.4, r * 0.14, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (body.planetKind === 'umbral') {
    const aurora = 0.35 + 0.25 * Math.sin(state.time * 1.3);
    ctx.strokeStyle = `rgba(120,255,190,${aurora})`;
    ctx.lineWidth = 3;
    for (let i = 0; i < 3; i += 1) {
      ctx.beginPath();
      ctx.ellipse(sx, sy - r * (0.55 + i * 0.14), r * (0.75 - i * 0.12), r * 0.2, 0, Math.PI * 1.05, Math.PI * 1.95);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(201,154,255,0.5)';
    for (const blob of art.blobs.slice(0, 4)) {
      ctx.beginPath();
      ctx.arc(sx + Math.cos(blob.a) * blob.d * r, sy + Math.sin(blob.a) * blob.d * r, blob.r * r * 0.5, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (body.planetKind === 'crystal') {
    for (const facet of art.facets) {
      const fx = sx + Math.cos(facet.a) * facet.d * r;
      const fy = sy + Math.sin(facet.a) * facet.d * r;
      const s = facet.s * r;
      ctx.fillStyle = 'rgba(255,243,196,0.75)';
      ctx.beginPath();
      ctx.moveTo(fx, fy - s);
      ctx.lineTo(fx + s * 0.7, fy + s * 0.6);
      ctx.lineTo(fx - s * 0.7, fy + s * 0.6);
      ctx.closePath();
      ctx.fill();
    }
  }

  // Terminator: light falls from the upper left.
  const shade = ctx.createLinearGradient(sx - r, sy - r, sx + r, sy + r);
  shade.addColorStop(0.45, 'rgba(2,4,14,0)');
  shade.addColorStop(1, 'rgba(2,4,14,0.62)');
  ctx.fillStyle = shade;
  ctx.fillRect(sx - r, sy - r, r * 2, r * 2);
  ctx.restore();

  if (body.planetKind === 'gas') drawRing(ctx, sx, sy, r, false);

  ctx.strokeStyle = 'rgba(220,233,247,0.25)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(sx, sy, r, 0, Math.PI * 2);
  ctx.stroke();
}

function drawRing(ctx, sx, sy, r, back) {
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(-0.22);
  ctx.strokeStyle = 'rgba(255,227,168,0.75)';
  ctx.lineWidth = r * 0.16;
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 1.85, r * 0.42, 0, back ? Math.PI : 0, back ? Math.PI * 2 : Math.PI);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(217,163,95,0.5)';
  ctx.lineWidth = r * 0.07;
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 2.15, r * 0.5, 0, back ? Math.PI : 0, back ? Math.PI * 2 : Math.PI);
  ctx.stroke();
  ctx.restore();
}

function drawStation(ctx, state, view, body) {
  const [sx, sy] = toScreen(state, view, body.x, body.y);
  const r = body.radius;
  if (!onScreen(view, sx, sy, r * 3)) return;
  const spin = state.time * 0.15;
  ctx.save();
  ctx.translate(sx, sy);
  // Docking ring.
  ctx.strokeStyle = '#9db8d8';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(87,230,255,0.6)';
  ctx.lineWidth = 1.5;
  ctx.setLineDash([6, 8]);
  ctx.beginPath();
  ctx.arc(0, 0, r + 9, spin, spin + Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  // Spokes and hub.
  ctx.strokeStyle = '#c7d8ee';
  ctx.lineWidth = 3;
  for (let i = 0; i < 4; i += 1) {
    const a = spin + (i * Math.PI) / 2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    ctx.stroke();
  }
  const hub = ctx.createRadialGradient(-4, -4, 2, 0, 0, 14);
  hub.addColorStop(0, '#e8f2ff');
  hub.addColorStop(1, '#5a7aa8');
  ctx.fillStyle = hub;
  ctx.beginPath();
  ctx.arc(0, 0, 13, 0, Math.PI * 2);
  ctx.fill();
  // Blinking nav lights.
  for (let i = 0; i < 4; i += 1) {
    const a = spin + (i * Math.PI) / 2 + 0.4;
    const on = Math.sin(state.time * 2.4 + i * 1.7) > 0;
    ctx.fillStyle = on ? '#ffd76a' : 'rgba(255,215,106,0.25)';
    ctx.beginPath();
    ctx.arc(Math.cos(a) * r, Math.sin(a) * r, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawDerelict(ctx, state, view, body) {
  const [sx, sy] = toScreen(state, view, body.x, body.y);
  if (!onScreen(view, sx, sy, 140)) return;
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(0.7 + Math.sin(state.time * 0.1) * 0.03);
  ctx.fillStyle = '#6b7686';
  ctx.beginPath();
  ctx.moveTo(-34, -8);
  ctx.lineTo(10, -12);
  ctx.lineTo(26, -4);
  ctx.lineTo(18, 6);
  ctx.lineTo(-6, 10);
  ctx.lineTo(-30, 6);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#454e5e';
  ctx.fillRect(-24, -16, 16, 7);
  ctx.fillRect(2, 6, 20, 5);
  ctx.strokeStyle = '#39424f';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(10, -10);
  ctx.lineTo(30, -20);
  ctx.stroke();
  if (!body.salvaged && Math.sin(state.time * 3) > 0.4) {
    ctx.fillStyle = '#ff6b6b';
    ctx.beginPath();
    ctx.arc(-18, 0, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  // Debris.
  ctx.fillStyle = 'rgba(150,160,175,0.7)';
  for (let i = 0; i < 7; i += 1) {
    const a = i * 0.9 + state.time * 0.05;
    ctx.fillRect(sx + Math.cos(a) * (42 + i * 5), sy + Math.sin(a) * (30 + i * 4), 3, 3);
  }
}

function drawAsteroid(ctx, state, view, rock) {
  const [sx, sy] = toScreen(state, view, rock.x, rock.y);
  if (!onScreen(view, sx, sy, 60)) return;
  const rng = mulberry32(rock.seed);
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(rock.angle);
  ctx.fillStyle = '#7a6a58';
  ctx.strokeStyle = '#4c4136';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  const points = 8;
  for (let i = 0; i < points; i += 1) {
    const a = (i / points) * Math.PI * 2;
    const rr = rock.radius * (0.7 + rng() * 0.45);
    if (i === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
    else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = 'rgba(60,50,40,0.6)';
  ctx.beginPath();
  ctx.arc(-rock.radius * 0.2, rock.radius * 0.15, rock.radius * 0.22, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawShip(ctx, state, view) {
  const ship = state.ship;
  const [sx, sy] = toScreen(state, view, ship.x, ship.y);
  // Drift vector: where momentum is carrying the Lantern.
  const speed = shipSpeed(ship);
  if (speed > 12) {
    ctx.strokeStyle = 'rgba(87,230,255,0.35)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([3, 5]);
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + ship.vx * 0.55, sy + ship.vy * 0.55);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(ship.angle);
  // Lantern glow at the nose.
  const glow = ctx.createRadialGradient(16, 0, 2, 16, 0, 46);
  glow.addColorStop(0, 'rgba(255,214,120,0.5)');
  glow.addColorStop(1, 'rgba(255,214,120,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(16, 0, 46, 0, Math.PI * 2);
  ctx.fill();
  // Engine flame.
  if (ship.flame > 0.05) {
    const flicker = 0.8 + state.rng() * 0.45;
    const len = 30 * ship.flame * flicker;
    const flameGrad = ctx.createLinearGradient(-14, 0, -14 - len, 0);
    flameGrad.addColorStop(0, 'rgba(160,240,255,0.95)');
    flameGrad.addColorStop(0.4, 'rgba(87,180,255,0.8)');
    flameGrad.addColorStop(1, 'rgba(87,120,255,0)');
    ctx.fillStyle = flameGrad;
    ctx.beginPath();
    ctx.moveTo(-13, -5);
    ctx.lineTo(-14 - len, 0);
    ctx.lineTo(-13, 5);
    ctx.closePath();
    ctx.fill();
  }
  // Hull: a long survey dart with swept wings.
  const hullGrad = ctx.createLinearGradient(0, -12, 0, 12);
  hullGrad.addColorStop(0, '#e9f3ff');
  hullGrad.addColorStop(0.5, '#9fc3e8');
  hullGrad.addColorStop(1, '#5a7fa8');
  ctx.fillStyle = hullGrad;
  ctx.strokeStyle = '#2c4a70';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(24, 0);
  ctx.lineTo(6, -6);
  ctx.lineTo(-8, -15);
  ctx.lineTo(-15, -14);
  ctx.lineTo(-12, -4);
  ctx.lineTo(-15, 0);
  ctx.lineTo(-12, 4);
  ctx.lineTo(-15, 14);
  ctx.lineTo(-8, 15);
  ctx.lineTo(6, 6);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Canopy and lantern lamp.
  ctx.fillStyle = '#57e6ff';
  ctx.beginPath();
  ctx.ellipse(9, 0, 6, 3.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffe9a8';
  ctx.beginPath();
  ctx.arc(20, 0, 2.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#ffb454';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-10, -12);
  ctx.lineTo(-3, -5);
  ctx.moveTo(-10, 12);
  ctx.lineTo(-3, 5);
  ctx.stroke();
  if (ship.hurtFlash > 0) {
    ctx.fillStyle = `rgba(255,80,80,${Math.min(0.6, ship.hurtFlash)})`;
    ctx.beginPath();
    ctx.arc(0, 0, 20, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawRouteAndMarkers(ctx, state, view) {
  const ship = state.ship;
  const [sx, sy] = toScreen(state, view, ship.x, ship.y);
  // Orbit rings.
  for (const body of state.galaxy.bodies) {
    const [bx, by] = toScreen(state, view, body.x, body.y);
    if (!onScreen(view, bx, by, body.radius + 160)) continue;
    const targeted = state.target === body;
    const inOrbit = state.orbit === body;
    ctx.strokeStyle = inOrbit ? 'rgba(125,255,176,0.75)' : targeted ? 'rgba(87,230,255,0.55)' : 'rgba(143,168,196,0.22)';
    ctx.lineWidth = inOrbit || targeted ? 1.6 : 1;
    ctx.setLineDash([5, 7]);
    ctx.beginPath();
    ctx.arc(bx, by, body.radius + 55, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  // Course line to the plotted target.
  if (state.target) {
    const t = state.target;
    const [tx, ty] = toScreen(state, view, t.x, t.y);
    ctx.strokeStyle = 'rgba(87,230,255,0.8)';
    ctx.lineWidth = 2;
    ctx.setLineDash([10, 8]);
    ctx.lineDashOffset = -state.time * 30;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(tx, ty);
    ctx.stroke();
    ctx.setLineDash([]);
    const pulse = 6 + Math.sin(state.time * 4) * 2;
    ctx.strokeStyle = PALETTE.cyan;
    ctx.beginPath();
    ctx.arc(tx, ty, t.radius + 14 + pulse, 0, Math.PI * 2);
    ctx.stroke();
    // Edge arrow when the target is off-screen.
    if (!onScreen(view, tx, ty, 0)) {
      const cx = view.w / 2;
      const cy = view.h / 2;
      const a = Math.atan2(ty - cy, tx - cx);
      const ex = cx + Math.cos(a) * (Math.min(view.w, view.h) / 2 - 46);
      const ey = cy + Math.sin(a) * (Math.min(view.w, view.h) / 2 - 46);
      ctx.save();
      ctx.translate(ex, ey);
      ctx.rotate(a);
      ctx.fillStyle = PALETTE.cyan;
      ctx.beginPath();
      ctx.moveTo(14, 0);
      ctx.lineTo(-8, -8);
      ctx.lineTo(-8, 8);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }
  // Distress beacon marker.
  const beacon = state.galaxy.beacon;
  if (!beacon.answered) {
    const [bx, by] = toScreen(state, view, beacon.x, beacon.y);
    if (onScreen(view, bx, by, 60)) {
      const pulse = 10 + Math.sin(state.time * 5) * 4;
      ctx.strokeStyle = 'rgba(255,180,84,0.9)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(bx, by, pulse, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#ffb454';
      ctx.beginPath();
      ctx.arc(bx, by, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Drifting caches.
  for (const cache of state.galaxy.caches) {
    if (cache.taken) continue;
    const [cx, cy] = toScreen(state, view, cache.x, cache.y);
    if (!onScreen(view, cx, cy, 40)) continue;
    const bob = Math.sin(state.time * 2 + cache.pulse) * 3;
    ctx.fillStyle = cache.kind === 'fuel' ? '#57e6ff' : '#ffd76a';
    ctx.save();
    ctx.translate(cx, cy + bob);
    ctx.rotate(state.time * 0.8 + cache.pulse);
    ctx.fillRect(-6, -6, 12, 12);
    ctx.restore();
    ctx.strokeStyle = 'rgba(220,233,247,0.5)';
    ctx.beginPath();
    ctx.arc(cx, cy + bob, 12 + Math.sin(state.time * 3 + cache.pulse) * 2, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawScanFx(ctx, state, view) {
  const fx = state.scanFx;
  if (!fx) return;
  const [sx, sy] = toScreen(state, view, fx.body.x, fx.body.y);
  const r = fx.body.radius;
  for (let i = 0; i < 3; i += 1) {
    const phase = (fx.t * 0.9 + i / 3) % 1;
    ctx.strokeStyle = `rgba(87,230,255,${0.8 * (1 - phase)})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(sx, sy, r + 10 + phase * 130, 0, Math.PI * 2);
    ctx.stroke();
  }
  const sweep = fx.t * 3.2;
  const grad = ctx.createConicGradient ? null : null;
  ctx.strokeStyle = 'rgba(87,230,255,0.85)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(sx, sy);
  ctx.lineTo(sx + Math.cos(sweep) * (r + 120), sy + Math.sin(sweep) * (r + 120));
  ctx.stroke();
  void grad;
}

function drawParticles(ctx, state, view) {
  for (const p of state.particles) {
    const [sx, sy] = toScreen(state, view, p.x, p.y);
    if (!onScreen(view, sx, sy, 20)) continue;
    const alpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.arc(sx, sy, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawLabels(ctx, state, view) {
  ctx.textAlign = 'center';
  for (const body of state.galaxy.bodies) {
    const [sx, sy] = toScreen(state, view, body.x, body.y);
    if (!onScreen(view, sx, sy, body.radius + 80)) continue;
    const targeted = state.target === body;
    const y = sy - body.radius - 16;
    ctx.font = targeted ? '700 15px system-ui, sans-serif' : '600 13px system-ui, sans-serif';
    ctx.fillStyle = targeted ? PALETTE.cyan : 'rgba(220,233,247,0.92)';
    ctx.shadowColor = 'rgba(0,0,0,0.8)';
    ctx.shadowBlur = 4;
    ctx.fillText(body.name.toUpperCase(), sx, y);
    ctx.font = '11px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(143,168,196,0.95)';
    let sub = '';
    if (body.kind === 'planet') {
      sub = body.scanned ? `${PLANET_KINDS[body.planetKind].label} · R${body.richness} H${body.hazard}` : body.tier;
      if (body.scanned && body.surveys > 0) sub += ' · MAPPED';
    } else if (body.kind === 'station') sub = body.home ? 'Home port' : 'Far station';
    else sub = body.salvaged ? 'Salvaged' : 'Derelict — salvage?';
    ctx.fillText(sub, sx, y + 15);
    if (targeted) {
      const d = Math.round(Math.hypot(body.x - state.ship.x, body.y - state.ship.y));
      ctx.fillStyle = PALETTE.amber;
      ctx.font = '700 12px system-ui, sans-serif';
      ctx.fillText(`${d} u`, sx, y + 30);
    }
    ctx.shadowBlur = 0;
  }
}

export function drawWorld(ctx, state, view) {
  drawSky(ctx, state, view);
  drawRouteAndMarkers(ctx, state, view);
  for (const rock of state.galaxy.asteroids) drawAsteroid(ctx, state, view, rock);
  for (const body of state.galaxy.bodies) {
    if (body.kind === 'planet') drawPlanet(ctx, state, view, body);
    else if (body.kind === 'station') drawStation(ctx, state, view, body);
    else drawDerelict(ctx, state, view, body);
  }
  drawScanFx(ctx, state, view);
  drawParticles(ctx, state, view);
  drawShip(ctx, state, view);
  drawLabels(ctx, state, view);

  // Solar flare warning wash.
  if (state.flare && state.flare.warn > 0) {
    const a = 0.08 + 0.05 * Math.sin(state.time * 8);
    ctx.fillStyle = `rgba(255,170,60,${a})`;
    ctx.fillRect(0, 0, view.w, view.h);
  }
  // Vignette.
  const vig = ctx.createRadialGradient(view.w / 2, view.h / 2, view.h * 0.45, view.w / 2, view.h / 2, view.h * 0.95);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(0,0,0,0.4)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, view.w, view.h);
}
