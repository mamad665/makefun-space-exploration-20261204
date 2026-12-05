// The ISV Lantern under thrust: rotation, main drive, retro brake, real drift,
// a whisper of planetary gravity, and hull-scraping collisions.
import { SHIP, WORLD } from './config.js';
import { clamp, angleDelta } from './random.js';

export function makeShip(x, y) {
  return {
    x, y, vx: 0, vy: 0,
    angle: -Math.PI / 2,
    fuel: SHIP.maxFuel,
    hull: SHIP.maxHull,
    thrusting: false,
    braking: false,
    flame: 0,           // 0..1 engine glow, eased for the renderer
    hurtFlash: 0,
  };
}

export function shipSpeed(ship) {
  return Math.hypot(ship.vx, ship.vy);
}

/**
 * Advance the ship one step. `controls` is {turn:-1..1, thrust:bool, brake:bool};
 * `onHurt(amount, why)` reports collision damage to the caller.
 */
export function stepShip(state, controls, dt, onHurt) {
  const ship = state.ship;
  ship.angle += controls.turn * SHIP.turnRate * dt;

  const fx = Math.cos(ship.angle);
  const fy = Math.sin(ship.angle);
  ship.thrusting = false;
  ship.braking = false;

  if (controls.thrust && ship.fuel > 0) {
    ship.vx += fx * SHIP.thrustAccel * dt;
    ship.vy += fy * SHIP.thrustAccel * dt;
    ship.fuel = Math.max(0, ship.fuel - SHIP.thrustBurn * dt);
    ship.thrusting = true;
    spawnThrustParticles(state, dt);
  }
  if (controls.brake && ship.fuel > 0) {
    ship.vx -= fx * SHIP.retroAccel * dt;
    ship.vy -= fy * SHIP.retroAccel * dt;
    ship.fuel = Math.max(0, ship.fuel - SHIP.retroBurn * dt);
    ship.braking = true;
  }
  ship.flame += ((ship.thrusting ? 1 : 0) - ship.flame) * Math.min(1, dt * 10);

  // Gentle gravity from any body we pass close to.
  for (const body of state.galaxy.bodies) {
    const dx = body.x - ship.x;
    const dy = body.y - ship.y;
    const d = Math.hypot(dx, dy);
    const reach = body.radius * 3.2;
    if (d > 1 && d < reach) {
      const pull = 16 * (1 - d / reach) * dt;
      ship.vx += (dx / d) * pull;
      ship.vy += (dy / d) * pull;
    }
  }

  // Drift: almost no drag, so a burn keeps paying out.
  const drag = Math.exp(-SHIP.damping * dt);
  ship.vx *= drag;
  ship.vy *= drag;
  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;
  ship.x = clamp(ship.x, 30, WORLD.width - 30);
  ship.y = clamp(ship.y, 30, WORLD.height - 30);

  collideBodies(state, onHurt);
  collideAsteroids(state, onHurt);
  if (ship.hurtFlash > 0) ship.hurtFlash -= dt;
}

function collideBodies(state, onHurt) {
  const ship = state.ship;
  for (const body of state.galaxy.bodies) {
    const dx = ship.x - body.x;
    const dy = ship.y - body.y;
    const d = Math.hypot(dx, dy);
    const minD = body.radius + SHIP.radius;
    if (d > 0.01 && d < minD) {
      const nx = dx / d;
      const ny = dy / d;
      ship.x = body.x + nx * minD;
      ship.y = body.y + ny * minD;
      const vn = ship.vx * nx + ship.vy * ny;
      if (vn < 0) {
        ship.vx -= 1.6 * vn * nx;
        ship.vy -= 1.6 * vn * ny;
        const impact = -vn;
        if (impact > 26) onHurt(Math.min(14, Math.round((impact - 20) * 0.22)), `hull scrape at ${body.name}`);
      }
    }
  }
}

function collideAsteroids(state, onHurt) {
  const ship = state.ship;
  for (const rock of state.galaxy.asteroids) {
    const dx = ship.x - rock.x;
    const dy = ship.y - rock.y;
    const d = Math.hypot(dx, dy);
    const minD = rock.radius + SHIP.radius;
    if (d > 0.01 && d < minD) {
      const nx = dx / d;
      const ny = dy / d;
      ship.x = rock.x + nx * minD;
      ship.y = rock.y + ny * minD;
      const vn = ship.vx * nx + ship.vy * ny;
      if (vn < 0) {
        ship.vx -= 1.7 * vn * nx;
        ship.vy -= 1.7 * vn * ny;
        const impact = -vn;
        if (impact > 18) onHurt(Math.min(16, Math.round(2 + (impact - 18) * 0.18)), 'asteroid strike');
        burst(state, ship.x, ship.y, '#ffb454', 8, 90);
      }
    }
  }
}

export function spawnThrustParticles(state, dt) {
  const ship = state.ship;
  const back = ship.angle + Math.PI;
  const count = state.rng() < dt * 60 ? 2 : 1;
  for (let i = 0; i < count; i += 1) {
    const spread = (state.rng() - 0.5) * 0.35;
    const speed = 120 + state.rng() * 90;
    state.particles.push({
      x: ship.x + Math.cos(back) * 16,
      y: ship.y + Math.sin(back) * 16,
      vx: ship.vx * 0.4 + Math.cos(back + spread) * speed,
      vy: ship.vy * 0.4 + Math.sin(back + spread) * speed,
      life: 0.45 + state.rng() * 0.3,
      maxLife: 0.75,
      color: state.rng() < 0.6 ? '#57e6ff' : '#ffb454',
      size: 2 + state.rng() * 2.5,
    });
  }
}

export function burst(state, x, y, color, count, speed) {
  for (let i = 0; i < count; i += 1) {
    const a = state.rng() * Math.PI * 2;
    const v = speed * (0.3 + state.rng() * 0.7);
    state.particles.push({
      x, y,
      vx: Math.cos(a) * v, vy: Math.sin(a) * v,
      life: 0.6 + state.rng() * 0.7, maxLife: 1.3,
      color, size: 1.6 + state.rng() * 2.4,
    });
  }
}

export function stepParticles(state, dt) {
  const list = state.particles;
  for (let i = list.length - 1; i >= 0; i -= 1) {
    const p = list[i];
    p.life -= dt;
    if (p.life <= 0) { list.splice(i, 1); continue; }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 0.985;
    p.vy *= 0.985;
  }
}

/** The body the ship is in orbit of, or null. Orbit needs closeness and a slow pass. */
export function orbitBody(state) {
  const ship = state.ship;
  if (shipSpeed(ship) > SHIP.orbitSpeed) return null;
  for (const body of state.galaxy.bodies) {
    const d = Math.hypot(body.x - ship.x, body.y - ship.y);
    if (d < body.radius + SHIP.orbitBand) return body;
  }
  return null;
}

export function turnToward(ship, targetAngle) {
  const d = angleDelta(ship.angle, targetAngle);
  return clamp(d * 3.2, -1, 1);
}
